import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret } from "firebase-functions/params";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import nodemailer from "nodemailer";
import crypto from "crypto";

initializeApp();
const db = getFirestore();
const messaging = getMessaging();

// Set these once via:
//   firebase functions:secrets:set GMAIL_USER
//   firebase functions:secrets:set GMAIL_APP_PASSWORD
// (an "App Password" from the sending Gmail account, NOT its normal login
// password - see Google Account -> Security -> App Passwords)
const GMAIL_USER = defineSecret("GMAIL_USER");
const GMAIL_APP_PASSWORD = defineSecret("GMAIL_APP_PASSWORD");

// The deployed app's URL - the reset link points back here.
const APP_URL = "https://baristime-app.web.app";

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const RESET_COOLDOWN_MS = 2 * 60 * 1000; // don't let the same account spam repeated emails

function randomToken() {
  return crypto.randomBytes(32).toString("hex");
}

// Callable from the client with just a username. ALWAYS resolves to the
// same generic { ok: true } response, whether or not that username exists,
// or has an email on file, or is on cooldown - so this endpoint can never be
// used to check which usernames are registered. The actual work (does the
// account exist? do they have an email? send it) all happens silently
// server-side, where the client can't observe which branch was taken.
export const requestPasswordReset = onCall(
  { secrets: [GMAIL_USER, GMAIL_APP_PASSWORD] },
  async (request) => {
    const genericResult = { ok: true };
    const username = (request.data?.username || "").trim();
    if (!username) return genericResult;

    const userSnap = await db.collection("users").doc(username).get();
    if (!userSnap.exists) return genericResult;

    const payrollSnap = await db.collection("payrollInfo").doc(username).get();
    const email = payrollSnap.exists ? payrollSnap.data().email : null;
    if (!email) return genericResult; // no email on file for this account

    // Cooldown - skip creating a new token/email if one was just sent.
    const recentActive = await db
      .collection("passwordResets")
      .where("username", "==", username)
      .where("used", "==", false)
      .orderBy("createdAt", "desc")
      .limit(1)
      .get();
    if (!recentActive.empty) {
      const createdAtMs = recentActive.docs[0].data().createdAt?.toMillis?.() ?? 0;
      if (Date.now() - createdAtMs < RESET_COOLDOWN_MS) return genericResult;
    }

    const token = randomToken();
    await db.collection("passwordResets").doc(token).set({
      username,
      used: false,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    });

    const resetLink = `${APP_URL}/?resetToken=${token}`;

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: GMAIL_USER.value(), pass: GMAIL_APP_PASSWORD.value() },
    });

    await transporter.sendMail({
      from: `BarisTime <${GMAIL_USER.value()}>`,
      to: email,
      subject: "איפוס סיסמה - BarisTime",
      html: `
        <div dir="rtl" style="font-family: Arial, sans-serif; font-size: 15px; color: #3A2A1C; line-height: 1.6;">
          <p>שלום,</p>
          <p>קיבלנו בקשה לאיפוס הסיסמה שלך במערכת <b>BarisTime</b>.</p>
          <p>
            <a href="${resetLink}" style="background:#8e7d34;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block;">
              איפוס סיסמה
            </a>
          </p>
          <p style="color:#8A8171;font-size:13px;">
            הקישור בתוקף ל-30 דקות. אם לא ביקשת איפוס סיסמה, אפשר פשוט להתעלם מהודעה זו.
          </p>
        </div>
      `,
    });

    return genericResult;
  }
);

const USERNAME_REMINDER_COOLDOWN_MS = 5 * 60 * 1000; // per email address

// "Forgot your username": emails the username(s) registered to the given
// email address. Like requestPasswordReset above, it ALWAYS resolves to the
// same generic { ok: true } - whether or not any account uses that address,
// or it's on cooldown - so it can never be used to discover which addresses
// are registered; only the owner of that inbox ever learns the result. If
// several accounts share one address, every username is listed in a single
// email. A per-address cooldown stops anyone from using this to flood
// someone else's inbox with messages.
export const requestUsernameReminder = onCall(
  { secrets: [GMAIL_USER, GMAIL_APP_PASSWORD] },
  async (request) => {
    const genericResult = { ok: true };
    const email = String(request.data?.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return genericResult;

    // Keyed by a hash of the address (not the address itself). Only written
    // once a real match exists, so arbitrary made-up addresses can't be used
    // to fill the database with junk documents.
    const cooldownRef = db.collection("usernameReminders").doc(crypto.createHash("sha256").update(email).digest("hex"));
    const cooldownSnap = await cooldownRef.get();
    if (cooldownSnap.exists) {
      const lastMs = cooldownSnap.data().lastSentAt?.toMillis?.() ?? 0;
      if (Date.now() - lastMs < USERNAME_REMINDER_COOLDOWN_MS) return genericResult;
    }

    // Emails are saved trimmed + lower-cased (see normalizeEmail in src/auth.js),
    // so an exact match on the normalized address is correct.
    const matches = await db.collection("payrollInfo").where("email", "==", email).get();
    if (matches.empty) return genericResult;
    const usernames = Array.from(new Set(matches.docs.map((d) => d.data().username || d.id)));

    await cooldownRef.set({ lastSentAt: FieldValue.serverTimestamp() });

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: GMAIL_USER.value(), pass: GMAIL_APP_PASSWORD.value() },
    });

    const items = usernames
      .map((u) => `<li style="margin:6px 0;"><b dir="auto" style="font-size:17px;">${escapeHtml(u)}</b></li>`)
      .join("");
    const multiple = usernames.length > 1;

    await transporter.sendMail({
      from: `BarisTime <${GMAIL_USER.value()}>`,
      to: email,
      subject: multiple ? "שמות המשתמש שלך - BarisTime" : "שם המשתמש שלך - BarisTime",
      html: `
        <div dir="rtl" style="font-family: Arial, sans-serif; font-size: 15px; color: #3A2A1C; line-height: 1.6;">
          <p>שלום,</p>
          <p>${multiple ? "נמצאו כמה חשבונות המשויכים לכתובת האימייל הזו במערכת" : "ביקשת לקבל את שם המשתמש שלך במערכת"} <b>BarisTime</b>:</p>
          <ul style="padding-right: 20px;">${items}</ul>
          <p>
            <a href="${APP_URL}" style="background:#8e7d34;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block;">
              למעבר להתחברות
            </a>
          </p>
          <p style="color:#8A8171;font-size:13px;">
            אם לא ביקשת זאת, אפשר פשוט להתעלם מהודעה זו. שכחת גם את הסיסמה? אפשר לאפס אותה במסך ההתחברות.
          </p>
        </div>
      `,
    });

    return genericResult;
  }
);

// Verifies a reset token and writes the new salt+hash directly (via the
// Admin SDK, bypassing Firestore rules entirely - this function is the sole
// trusted authority for this write). The client computes salt+hash itself
// beforehand using the exact same scheme as every other password operation
// in this app (see src/auth.js) - this function never sees a plaintext
// password, consistent with how login/registration/change-password work.
export const confirmPasswordReset = onCall(async (request) => {
  const { token, salt, hash } = request.data || {};
  if (!token || !salt || !hash) {
    throw new HttpsError("invalid-argument", "חסרים נתונים לאיפוס הסיסמה");
  }

  const resetRef = db.collection("passwordResets").doc(token);
  const resetSnap = await resetRef.get();
  if (!resetSnap.exists) {
    throw new HttpsError("not-found", "קישור האיפוס אינו תקין");
  }
  const resetData = resetSnap.data();
  if (resetData.used) {
    throw new HttpsError("failed-precondition", "קישור האיפוס כבר נוצל");
  }
  const expiresAtMs = resetData.expiresAt?.toMillis?.() ?? (resetData.expiresAt ? new Date(resetData.expiresAt).getTime() : 0);
  if (Date.now() > expiresAtMs) {
    throw new HttpsError("deadline-exceeded", "קישור האיפוס פג תוקף - יש לבקש קישור חדש");
  }

  const userRef = db.collection("users").doc(resetData.username);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new HttpsError("not-found", "המשתמש לא נמצא");
  }

  await userRef.update({ salt, hash, mustChangePassword: false });
  await resetRef.update({ used: true });

  return { ok: true, username: resetData.username };
});

// Resolves an audience down to a plain list of usernames - shared by the
// email trigger (which then looks up payrollInfo emails) and the push
// trigger (which then looks up fcmTokens) below, so the 4 audience types are
// only ever interpreted in one place.
async function resolveAudienceUsernames(audience) {
  if (audience?.type === "all" || audience?.type === "workers") {
    const usersSnap = await db.collection("users").get();
    const usernames = [];
    usersSnap.forEach((d) => {
      const u = d.data();
      if (audience.type === "workers" && u.role !== "user") return;
      usernames.push(d.id);
    });
    return usernames;
  }
  if (audience?.type === "event" && audience.eventId) {
    const appDataSnap = await db.collection("app-data").doc("timeclock").get();
    if (!appDataSnap.exists) return [];
    let data;
    try {
      data = JSON.parse(appDataSnap.data().value || "{}");
    } catch (e) {
      return [];
    }
    const ev = (data.events || []).find((e) => e.id === audience.eventId);
    if (!ev) return [];
    const employeeIds = Array.from(new Set((ev.records || []).filter((r) => r.status !== "pending").map((r) => r.employeeId)));
    const usersSnap = await db.collection("users").get();
    const usernameByEmployeeId = {};
    usersSnap.forEach((d) => {
      const u = d.data();
      if (u.employeeId) usernameByEmployeeId[u.employeeId] = d.id;
    });
    return employeeIds.map((id) => usernameByEmployeeId[id]).filter(Boolean);
  }
  if (audience?.type === "users" && Array.isArray(audience.userIds)) {
    return audience.userIds;
  }
  return [];
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Resolves an admin notification's audience down to a list of
// {username, email} pairs actually worth emailing (i.e. they have an email
// on file).
async function resolveAudienceEmails(audience) {
  const usernames = await resolveAudienceUsernames(audience);
  const results = [];
  await Promise.all(
    usernames.map(async (username) => {
      const p = await db.collection("payrollInfo").doc(username).get();
      const email = p.exists ? p.data().email : null;
      if (email) results.push({ username, email });
    })
  );
  return results;
}

// Fires whenever an admin (or the scheduled reminder function below)
// creates a new notification doc with sendEmail: true. Purely additive to
// the in-app notification, which always exists regardless of this.
export const sendNotificationEmails = onDocumentCreated(
  { document: "notifications/{id}", secrets: [GMAIL_USER, GMAIL_APP_PASSWORD] },
  async (event) => {
    const data = event.data?.data();
    if (!data || !data.sendEmail) return;
    const recipients = await resolveAudienceEmails(data.audience || {});
    if (!recipients.length) return;

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: GMAIL_USER.value(), pass: GMAIL_APP_PASSWORD.value() },
    });

    await Promise.allSettled(
      recipients.map((r) =>
        transporter.sendMail({
          from: `BarisTime <${GMAIL_USER.value()}>`,
          to: r.email,
          subject: "התראה חדשה - BarisTime",
          html: `
            <div dir="rtl" style="font-family: Arial, sans-serif; font-size: 15px; color: #3A2A1C; line-height: 1.6;">
              <p>${escapeHtml(data.message)}</p>
            </div>
          `,
        })
      )
    );
  }
);

// Fires for EVERY new notification (manual or automatic) - unlike email,
// which is an explicit opt-in checkbox, push is always attempted for
// anyone in the audience who has at least one registered device. Cleans up
// any token that fails with an "invalid/unregistered" error (uninstalled
// PWA, cleared browser data, etc.) so the list never grows stale.
export const sendNotificationPush = onDocumentCreated("notifications/{id}", async (event) => {
  const data = event.data?.data();
  if (!data) return;

  const usernames = await resolveAudienceUsernames(data.audience || {});
  if (!usernames.length) return;

  const tokenDocs = await Promise.all(usernames.map((u) => db.collection("fcmTokens").doc(u).get()));
  const tokenOwners = []; // parallel array: which username each token in `tokens` belongs to
  const tokens = [];
  tokenDocs.forEach((snap, i) => {
    const list = snap.exists ? (snap.data().tokens || []) : [];
    list.forEach((tok) => {
      tokens.push(tok);
      tokenOwners.push(usernames[i]);
    });
  });
  if (!tokens.length) return;

  const response = await messaging.sendEachForMulticast({
    tokens,
    data: {
      title: "BarisTime",
      body: data.message || "",
      tag: `baristime-notif-${event.params.id}`,
    },
    webpush: {
      fcmOptions: { link: APP_URL },
    },
  });

  // Remove any token the send reported as no-longer-valid, from that
  // specific person's fcmTokens doc.
  const staleByOwner = {};
  response.responses.forEach((r, i) => {
    if (r.success) return;
    const code = r.error?.code || "";
    if (code.includes("invalid-registration-token") || code.includes("registration-token-not-registered")) {
      const owner = tokenOwners[i];
      if (!staleByOwner[owner]) staleByOwner[owner] = [];
      staleByOwner[owner].push(tokens[i]);
    }
  });
  await Promise.all(
    Object.entries(staleByOwner).map(([username, staleTokens]) =>
      db.collection("fcmTokens").doc(username).update({
        tokens: FieldValue.arrayRemove(...staleTokens),
      }).catch(() => {})
    )
  );
});

// Runs every 15 minutes. Checks every event (and, separately, its optional
// construction phase) for whether it starts in <=8 hours and hasn't already
// had a reminder sent - if so, creates an automatic in-app notification
// addressed to everyone with an approved record on that event, and marks it
// so the next run never re-sends it. Deliberately in-app/push only (no
// email) - a routine reminder emailing everyone every time would get noisy
// fast, unlike a deliberate one-off admin announcement.
const REMINDER_LEAD_HOURS = 8;

export const sendEventReminders = onSchedule("every 15 minutes", async () => {
  const docRef = db.collection("app-data").doc("timeclock");
  const snap = await docRef.get();
  if (!snap.exists) return;

  let data;
  try {
    data = JSON.parse(snap.data().value || "{}");
  } catch (e) {
    return;
  }
  const events = data.events || [];
  const now = Date.now();
  const toNotify = [];
  const eventIdsNeedingFlag = { main: new Set(), construction: new Set() };

  const checkPhase = (ev, dateStr, timeStr, alreadySent, isConstruction) => {
    if (!dateStr || !timeStr || alreadySent) return;
    const startMs = new Date(`${dateStr}T${timeStr}:00`).getTime();
    if (Number.isNaN(startMs)) return;
    const hoursUntil = (startMs - now) / (1000 * 60 * 60);
    if (hoursUntil > 0 && hoursUntil <= REMINDER_LEAD_HOURS) {
      (isConstruction ? eventIdsNeedingFlag.construction : eventIdsNeedingFlag.main).add(ev.id);
      toNotify.push({
        eventId: ev.id,
        message: isConstruction
          ? `שלב ההקמה של האירוע "${ev.name}" מתחיל בעוד כ-${REMINDER_LEAD_HOURS} שעות (בשעה ${timeStr})`
          : `האירוע "${ev.name}" מתחיל בעוד כ-${REMINDER_LEAD_HOURS} שעות (בשעה ${timeStr})`,
      });
    }
  };

  events.forEach((ev) => {
    checkPhase(ev, ev.date, ev.time, ev.reminderSent, false);
    if (ev.construction) checkPhase(ev, ev.construction.date, ev.construction.time, ev.constructionReminderSent, true);
  });

  if (!toNotify.length) return;

  // Mark the flags via a transaction against a FRESH read, so this never
  // clobbers a concurrent client edit made between our first read and now.
  await db.runTransaction(async (tx) => {
    const fresh = await tx.get(docRef);
    if (!fresh.exists) return;
    let freshData;
    try {
      freshData = JSON.parse(fresh.data().value || "{}");
    } catch (e) {
      return;
    }
    (freshData.events || []).forEach((ev) => {
      if (eventIdsNeedingFlag.main.has(ev.id)) ev.reminderSent = true;
      if (eventIdsNeedingFlag.construction.has(ev.id)) ev.constructionReminderSent = true;
    });
    tx.set(docRef, { value: JSON.stringify(freshData) });
  });

  for (const n of toNotify) {
    await db.collection("notifications").add({
      message: n.message,
      audience: { type: "event", eventId: n.eventId },
      sendEmail: false,
      automatic: true,
      createdBy: null,
      createdAt: new Date().toISOString(),
    });
  }
});
