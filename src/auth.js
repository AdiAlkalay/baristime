import { db, ensureAuthed, auth, functions, addEmployeeToSharedData } from "./firebase";
import { doc, getDoc, setDoc, updateDoc, deleteField } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";

const INVITE_CODE = "CHAPLIN26";
const DEFAULT_PASSWORD = "1234"; // new users get this, then must change it on first login
const ADMIN_USERNAME = "chaplin";
const ADMIN_DEFAULT_PASSWORD = "chaplin04";

// Minimal safety only (Firestore document-id constraints) - no character-set
// or length restrictions beyond that. Per requirement, users may pick any
// username they like.
function isSafeUsername(u) {
  if (!u) return false;
  if (u === "." || u === "..") return false;
  if (u.includes("/")) return false;
  if (u.length > 300) return false; // sanity cap, not a real restriction
  return true;
}

function normalizePhone(raw) {
  const trimmed = (raw || "").trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  return hasPlus ? `+${digits}` : digits;
}

function isValidPhone(normalized) {
  if (normalized.startsWith("+")) return /^\+\d{7,15}$/.test(normalized);
  return /^0\d{7,10}$/.test(normalized);
}

function normalizeEmail(raw) {
  return (raw || "").trim().toLowerCase();
}

function isValidEmail(email) {
  if (!email) return true; // optional field - empty is fine
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

// ---------------------------------------------------------------------------
// Plain-language error reporting.
//
// Raw Firebase errors ("Missing or insufficient permissions.", "internal",
// "Failed to get document because the client is offline.") mean nothing - or
// sound alarming - to the people actually using this app. Everything in this
// block turns them into one short sentence saying what happened and what to
// try next, in the language the UI is currently showing. The technical
// detail is still logged to the browser console for whoever has to debug it.
// ---------------------------------------------------------------------------

// The language the UI is showing right now (i18n.jsx mirrors it into
// localStorage); falls back to Hebrew, the app's default.
function currentLang() {
  try {
    return window.localStorage.getItem("baristime_lang") === "en" ? "en" : "he";
  } catch (e) {
    return "he";
  }
}

function pick(pair) {
  return pair[currentLang()] || pair.he;
}

// Firebase error codes arrive as "permission-denied", "auth/network-request-failed",
// "functions/internal" etc. - strip the product prefix so one check covers all.
function errorCodeOf(e) {
  return String(e?.code || "").replace(/^(auth|functions|storage)\//, "");
}

const NETWORK_ERROR_CODES = new Set(["unavailable", "network-request-failed", "deadline-exceeded"]);

const MSG = {
  network: {
    he: "בעיית תקשורת עם השרת. בדקו את החיבור לאינטרנט ונסו שוב.",
    en: "Couldn't reach the server. Check your internet connection and try again.",
  },
  sessionExpired: {
    he: "ההתחברות למערכת פגה. רעננו את הדף והתחברו מחדש.",
    en: "Your session expired. Refresh the page and log in again.",
  },
  permission: {
    he: "אין הרשאה לבצע את הפעולה. ייתכן שההתחברות פגה – רעננו את הדף והתחברו מחדש. אם הבעיה נמשכת, פנו למנהל.",
    en: "You don't have permission to do that - your session may have expired. Refresh the page and log in again. If it keeps happening, contact your manager.",
  },
  tooMany: {
    he: "יותר מדי ניסיונות בזמן קצר. המתינו רגע ונסו שוב.",
    en: "Too many attempts in a short time. Wait a moment and try again.",
  },
  generic: {
    he: "אירעה שגיאה לא צפויה. נסו שוב, ואם הבעיה נמשכת פנו למנהל.",
    en: "Something unexpected went wrong. Try again, and contact your manager if it keeps happening.",
  },
  invalidEmail: {
    he: "כתובת אימייל לא תקינה",
    en: "That email address isn't valid",
  },
  errorCodeLabel: { he: "קוד שגיאה:", en: "Error code:" },

  // Registration, step by step (see registerUserOnce below).
  connect: {
    he: "לא הצלחנו להתחבר לשרת. בדקו את החיבור לאינטרנט ונסו שוב.",
    en: "Couldn't connect to the server. Check your internet connection and try again.",
  },
  sessionLost: {
    he: "החיבור למערכת פג, ולכן לא ניתן להמשיך. רעננו את הדף ונסו שוב.",
    en: "Your connection to the system expired, so we can't continue. Refresh the page and try again.",
  },
  createDenied: {
    he: "לא הצלחנו ליצור את החשבון. ייתכן שההרשמה כבר בוצעה (למשל בלחיצה כפולה) – נסו להתחבר עם שם המשתמש והסיסמה הראשונית 1234. אם זה לא עוזר, רעננו את הדף ונסו שוב.",
    en: "We couldn't create the account. The registration may have already gone through (for example from a double tap) - try logging in with your username and the initial password 1234. If that doesn't help, refresh the page and try again.",
  },
  createUnsure: {
    he: "לא בטוח שההרשמה הושלמה. נסו להתחבר עם שם המשתמש והסיסמה הראשונית 1234; אם זה לא מצליח, בדקו את החיבור לאינטרנט ונסו להירשם שוב.",
    en: "We're not sure the registration finished. Try logging in with your username and the initial password 1234; if that doesn't work, check your internet connection and register again.",
  },
  createdPartial: {
    he: "החשבון נוצר, אך לא הצלחנו להשלים את ההגדרה. התחברו עם שם המשתמש והסיסמה הראשונית 1234 והמשיכו משם.",
    en: "Your account was created, but setup didn't finish. Log in with your username and the initial password 1234 and continue from there.",
  },
  registrationGeneric: {
    he: "אירעה שגיאה בהרשמה. נסו שוב, ואם הבעיה נמשכת פנו למנהל.",
    en: "Something went wrong during registration. Try again, and contact your manager if it keeps happening.",
  },
  usernameTaken: {
    he: "שם המשתמש הזה כבר תפוס. אם בדיוק נרשמתם ונתקלתם בשגיאה – נסו להתחבר עם שם המשתמש והסיסמה הראשונית 1234. אחרת, בחרו שם אחר.",
    en: "That username is already taken. If you just registered and hit an error, try logging in with your username and the initial password 1234. Otherwise, pick a different username.",
  },
};

// An Error whose message is already a finished, user-ready sentence.
function friendlyMsg(pair) {
  const err = new Error(pick(pair));
  err.friendly = true;
  return err;
}

// Turns ANY error into the sentence a person should see. Never returns raw
// English Firebase text: our own plain-Hebrew validation errors and the
// Hebrew messages the Cloud Functions throw are passed through as written,
// recognised Firebase codes get a specific explanation, and everything else
// falls back to a generic "try again" line.
export function friendlyError(e, fallback) {
  if (e && e.friendly) return e.message;
  const code = errorCodeOf(e);
  if (code === "permission-denied") return pick(MSG.permission);
  if (code === "unauthenticated" || code === "user-token-expired" || code === "requires-recent-login") return pick(MSG.sessionExpired);
  if (NETWORK_ERROR_CODES.has(code)) return pick(MSG.network);
  if (code === "resource-exhausted" || code === "too-many-requests") return pick(MSG.tooMany);
  if (e && e.message && /[\u0590-\u05FF]/.test(e.message)) return e.message;
  return fallback || pick(MSG.generic);
}

function toFriendlyError(e) {
  if (e && e.friendly) return e;
  const err = new Error(friendlyError(e));
  err.friendly = true;
  err.code = e?.code;
  err.cause = e;
  return err;
}

// Wraps an auth function so that whatever it throws reaches the UI as a
// friendly sentence (the original error is still logged to the console).
function guarded(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e && !e.friendly && e.code) console.error(`[auth] ${fn.name} failed`, e);
      throw toFriendlyError(e);
    }
  };
}

// Runs ONE named step of the multi-step registration. On failure it logs the
// technical detail (error code, which step, which anonymous session) and
// throws a step-specific explanation ending with a short code the person can
// quote (e.g. "REG-4"), so the next report says exactly which write failed.
// `explain` maps a Firebase error code to the message to show; `network` and
// `default` are the fallbacks.
async function runStep(stepCode, explain, fn) {
  try {
    return await fn();
  } catch (e) {
    if (e && e.friendly) throw e;
    console.error(`[register] step ${stepCode} failed`, { code: e?.code, message: e?.message, uid: auth.currentUser?.uid || null });
    const code = errorCodeOf(e);
    const pair = explain[code] || (NETWORK_ERROR_CODES.has(code) ? explain.network : null) || explain.default || MSG.registrationGeneric;
    const err = new Error(`${pick(pair)} ${pick(MSG.errorCodeLabel)} ${stepCode}`);
    err.friendly = true;
    err.code = e?.code;
    err.step = stepCode;
    err.cause = e;
    throw err;
  }
}

// The public auth API. Function declarations are hoisted, so these can sit
// here even though the implementations are defined further down the file.
export const loginUser = guarded(loginUserImpl);
export const completeProfile = guarded(completeProfileImpl);
export const updateUserProfile = guarded(updateUserProfileImpl);
export const changePassword = guarded(changePasswordImpl);
export const requestPasswordReset = guarded(requestPasswordResetImpl);
export const requestUsernameReminder = guarded(requestUsernameReminderImpl);

function randomSaltHex(len = 16) {
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(str) {
  const enc = new TextEncoder().encode(str);
  const buf = await crypto.subtle.digest("SHA-256", enc);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, salt) {
  return sha256Hex(`${salt}:${password}`);
}

function normalizeBankDetails(bankDetails) {
  const bankNumber = String(bankDetails?.bankNumber ?? "").trim();
  const branchNumber = String(bankDetails?.branchNumber ?? "").trim();
  const accountNumber = String(bankDetails?.accountNumber ?? "").trim();

  if (!/^\d{1,2}$/.test(bankNumber)) throw new Error("מספר בנק חייב להכיל ספרה אחת או שתיים");
  if (!/^\d+$/.test(branchNumber)) throw new Error("מספר סניף חייב להיות מספר");
  if (!/^\d+$/.test(accountNumber)) throw new Error("מספר חשבון חייב להיות מספר");

  return { bankNumber, branchNumber, accountNumber };
}

// Writes a small profile keyed by the browser's anonymous Firebase-Auth uid.
// Security rules use this to check "is the current request from an admin?"
// and "does this session belong to username X?" - without it, rules would
// have no way to know who's asking. NOTE: this holds only identity fields
// (username/fullName/role/employeeId), never bank details or phone.
async function linkProfile(user) {
  await ensureAuthed();
  if (!auth.currentUser) return;
  const ref = doc(db, "userProfiles", auth.currentUser.uid);
  await setDoc(ref, {
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    employeeId: user.employeeId,
  });
}

// Creates the default admin user once, if it doesn't exist yet.
// NOTE: once Firestore rules are locked down (see the rules file), this will
// no-op with a permission-denied error - that's expected. Create the admin
// user once by hand in the Firestore console instead (see setup notes).
export async function ensureAdminSeed() {
  await ensureAuthed();
  const ref = doc(db, "users", ADMIN_USERNAME);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const salt = randomSaltHex();
    const hash = await hashPassword(ADMIN_DEFAULT_PASSWORD, salt);
    await setDoc(ref, {
      username: ADMIN_USERNAME,
      fullName: "מנהל",
      role: "admin",
      salt,
      hash,
      mustChangePassword: false,
      profileComplete: true,
      employeeId: null,
    });
  }
}

async function loginUserImpl(username, password) {
  await ensureAuthed();
  const cleanUsername = username.trim();
  if (!cleanUsername || !password) throw new Error("יש למלא שם משתמש וסיסמה");
  const ref = doc(db, "users", cleanUsername);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("שם משתמש או סיסמה שגויים");
  const u = snap.data();
  const hash = await hashPassword(password, u.salt);
  if (hash !== u.hash) throw new Error("שם משתמש או סיסמה שגויים");
  await linkProfile(u);
  scrubLegacyBankFields(cleanUsername).catch(() => {}); // fire-and-forget cleanup, never blocks login
  return u; // { username, fullName, role, mustChangePassword, profileComplete, employeeId }
}

// Registers a brand-new regular-user account using a chosen USERNAME (not
// their full name). Full name, phone, and bank details are collected right
// after the forced first password change, via completeProfile().
// `isFreelancer` is captured right here at registration and stored in
// payrollInfo (merged, never overwritten by later profile-completion writes).
//
// Also creates the matching entry in the shared employees list right here,
// inside this same function - NOT left to the caller as a separate step.
// That used to be a real bug: if the caller's follow-up call ever failed or
// got skipped (closed tab, flaky network), the person ended up with a fully
// working login but was invisible in the Workers tab, with no obvious error.
// Several things can fire registration twice at once: a double tap on the
// button, or Enter plus a click. The two attempts then race: both pass the
// "is the username free?" check, the first creates users/{name}, and the
// second's write lands on an EXISTING document - which the security rules
// treat as an update by a different employeeId, so it is rejected with
// "Missing or insufficient permissions". Whoever loses that race saw a scary
// error even though the account was created. Now a second call while one is
// already running simply joins the first attempt and gets its result.
let registerInFlight = null;
export function registerUser(inviteCode, username, isFreelancer) {
  if (registerInFlight) return registerInFlight;
  registerInFlight = registerUserOnce(inviteCode, username, isFreelancer).finally(() => {
    registerInFlight = null;
  });
  return registerInFlight;
}

async function registerUserOnce(inviteCode, username, isFreelancer) {
  await runStep("REG-1", { default: MSG.connect }, () => ensureAuthed());
  if ((inviteCode || "").trim() !== INVITE_CODE) throw new Error("קוד הזמנה שגוי");
  const cleanUsername = (username || "").trim();
  if (!cleanUsername) throw new Error("יש להזין שם משתמש");
  if (!isSafeUsername(cleanUsername)) throw new Error("שם משתמש לא תקין");

  const ref = doc(db, "users", cleanUsername);
  const existing = await runStep("REG-2", { "permission-denied": MSG.sessionLost, network: MSG.network, default: MSG.registrationGeneric }, () => getDoc(ref));
  if (existing.exists()) throw friendlyMsg(MSG.usernameTaken);

  const salt = randomSaltHex();
  const hash = await hashPassword(DEFAULT_PASSWORD, salt);
  const employeeId = uid();
  const record = {
    username: cleanUsername,
    fullName: cleanUsername, // placeholder display name until completeProfile() runs
    role: "user",
    salt,
    hash,
    mustChangePassword: true,
    profileComplete: false,
    employeeId,
  };
  await runStep("REG-3", { "permission-denied": MSG.createDenied, default: MSG.createUnsure }, () => setDoc(ref, record));
  await runStep("REG-4", { default: MSG.createdPartial }, () => linkProfile(record));
  // Needs to happen after linkProfile, since payrollInfo's security rule
  // checks ownership via the userProfiles/{uid} link just written above.
  await runStep("REG-5", { default: MSG.createdPartial }, () =>
    setDoc(doc(db, "payrollInfo", cleanUsername), {
      username: cleanUsername,
      employeeId,
      isFreelancer: !!isFreelancer,
    })
  );
  // Also happens here, not left to the caller - see the function comment above.
  await runStep("REG-6", { default: MSG.createdPartial }, () =>
    addEmployeeToSharedData({ id: employeeId, name: record.fullName, username: cleanUsername, rate: null })
  );
  return record;
}

// Called once, right after the forced first password change, to collect the
// user's full name, phone number, and bank details. Marks profileComplete.
// Bank details + phone are written to a SEPARATE payrollInfo/{username}
// document (not the users/{username} credential doc), because that document
// can be read-by-name by any signed-in visitor to check login credentials -
// bank details must never live there.
async function completeProfileImpl(username, { fullName, phone, email, bankDetails }) {
  await ensureAuthed();
  const cleanName = (fullName || "").trim();
  if (!cleanName) throw new Error("יש להזין שם מלא");
  if (!/^[\u0590-\u05FF\s'"-]+$/.test(cleanName)) throw new Error("יש להזין שם בעברית");
  const cleanPhone = normalizePhone(phone);
  if (!isValidPhone(cleanPhone)) throw new Error("מספר טלפון לא תקין (לדוגמה 0501234567 או ‎+972501234567‎)");
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) throw new Error("כתובת אימייל לא תקינה");
  const cleanBankDetails = normalizeBankDetails(bankDetails);

  const ref = doc(db, "users", username);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("המשתמש לא נמצא");
  const existing = snap.data();

  const userPatch = { fullName: cleanName, profileComplete: true };
  await updateDoc(ref, userPatch);

  await setDoc(
    doc(db, "payrollInfo", username),
    {
      username,
      employeeId: existing.employeeId,
      phone: cleanPhone,
      email: cleanEmail,
      ...cleanBankDetails,
    },
    { merge: true }
  );

  const updated = { ...existing, ...userPatch, phone: cleanPhone, email: cleanEmail, bankDetails: cleanBankDetails };
  await linkProfile(updated);
  return updated;
}

// Lets a logged-in user edit their own display name, phone, and bank details
// from the personal page - OR lets an admin edit someone ELSE's, from the
// Workers-tab edit dialog. Does NOT touch username/role/employeeId/password.
//
// isSelfEdit MUST be true only when the person being edited is the SAME as
// whoever is currently logged in on this browser - it controls whether
// linkProfile() re-syncs THIS session's own identity doc afterward. Getting
// this wrong is a real bug, not just a display quirk: linkProfile() writes
// to userProfiles/{the CURRENT browser's own uid} - if an admin editing a
// DIFFERENT worker ever triggered it, it would silently overwrite the
// admin's own session identity with that worker's (role: "user"), which
// immediately fails every isAdmin()/isOwner() check for the rest of the
// admin's session until they log in again.
async function updateUserProfileImpl(username, { fullName, phone, email, bankDetails, isSelfEdit }) {
  await ensureAuthed();
  const cleanName = (fullName || "").trim();
  if (!cleanName) throw new Error("יש להזין שם מלא");
  if (!/^[\u0590-\u05FF\s'"-]+$/.test(cleanName)) throw new Error("יש להזין שם בעברית");
  const cleanPhone = normalizePhone(phone);
  if (!isValidPhone(cleanPhone)) throw new Error("מספר טלפון לא תקין (לדוגמה 0501234567 או ‎+972501234567‎)");
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) throw new Error("כתובת אימייל לא תקינה");
  const cleanBankDetails = normalizeBankDetails(bankDetails);

  const ref = doc(db, "users", username);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("המשתמש לא נמצא");
  const existing = snap.data();

  const userPatch = { fullName: cleanName };
  await updateDoc(ref, userPatch);

  await setDoc(
    doc(db, "payrollInfo", username),
    {
      username,
      employeeId: existing.employeeId,
      phone: cleanPhone,
      email: cleanEmail,
      ...cleanBankDetails,
    },
    { merge: true }
  );

  const updated = { ...existing, ...userPatch, phone: cleanPhone, email: cleanEmail, bankDetails: cleanBankDetails };
  if (isSelfEdit) {
    await linkProfile(updated); // keep userProfiles.fullName in sync too - ONLY for a genuine self-edit
  }
  return updated;
}

// Reads the current user's own payroll info (phone + bank details), used to
// pre-fill the personal page. Returns null if not saved yet.
export async function fetchMyPayrollInfo(username) {
  await ensureAuthed();
  const snap = await getDoc(doc(db, "payrollInfo", username));
  return snap.exists() ? snap.data() : null;
}

// Records a newly-uploaded 101 form's download URL against this person's
// payroll doc, without touching their bank details (merge: true).
export async function saveForm101(username, { url, fileName }) {
  await ensureAuthed();
  await setDoc(
    doc(db, "payrollInfo", username),
    { form101Url: url, form101FileName: fileName, form101UploadedAt: new Date().toISOString() },
    { merge: true }
  );
}

// Admin-only in practice (security rules also allow the owner, but the app
// only ever calls this from the Workers-tab edit dialog): flips someone's
// עצמאי/freelancer flag without touching any other payroll field.
export async function setFreelancerStatus(username, isFreelancer) {
  await ensureAuthed();
  await setDoc(doc(db, "payrollInfo", username), { isFreelancer: !!isFreelancer }, { merge: true });
}

async function changePasswordImpl(username, oldPassword, newPassword) {
  await ensureAuthed();
  if (!newPassword || newPassword.length < 4) throw new Error("הסיסמה החדשה חייבת להכיל לפחות 4 תווים");
  const ref = doc(db, "users", username);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("המשתמש לא נמצא");
  const u = snap.data();
  const oldHash = await hashPassword(oldPassword, u.salt);
  if (oldHash !== u.hash) throw new Error("הסיסמה הנוכחית שגויה");
  const newSalt = randomSaltHex();
  const newHash = await hashPassword(newPassword, newSalt);
  await updateDoc(ref, { salt: newSalt, hash: newHash, mustChangePassword: false });
}

export async function fetchUser(username) {
  await ensureAuthed();
  const ref = doc(db, "users", username);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const u = snap.data();
  await linkProfile(u);
  return u;
}

// Read-only lookup by username, WITHOUT linking the current session to that
// identity. fetchUser() above deliberately re-links the session on every
// call (that's correct when it's your OWN session being restored) - but an
// admin looking up someone ELSE's record must never call fetchUser(), or it
// would silently hijack the admin's own session into that other identity.
// Used only for admin-side repair/lookup of another person's account.
export async function fetchUserPublic(username) {
  await ensureAuthed();
  const ref = doc(db, "users", username);
  const snap = await getDoc(ref);
  return snap.exists() ? snap.data() : null;
}

// One-time cleanup helper: if this account still has legacy phone/bankDetails
// fields sitting on its users/{username} doc (from before this fix), strip
// them out now that they've been safely copied to payrollInfo/{username}.
export async function scrubLegacyBankFields(username) {
  await ensureAuthed();
  const ref = doc(db, "users", username);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  if (data.bankDetails !== undefined || data.phone !== undefined) {
    await updateDoc(ref, { bankDetails: deleteField(), phone: deleteField() });
  }
}

// Persists the person's chosen UI language ("he" or "en") onto their own
// users/{username} doc, so it follows their account across devices/browsers.
// This is a non-sensitive UI preference, so - unlike bank details/phone - it
// lives directly on the users doc rather than the restricted payrollInfo one.
export async function setUserLanguage(username, lang) {
  await ensureAuthed();
  await updateDoc(doc(db, "users", username), { language: lang === "en" ? "en" : "he" });
}

export const SESSION_KEY = "baristime-session-username";

// "Forgot your username": asks the requestUsernameReminder Cloud Function to
// email the username(s) registered to this address. Like requestPasswordReset
// below, it resolves the same way whether or not any account uses that email
// (see functions/index.js), so the caller must always show a generic "if it's
// linked to an account, we've sent it" message. Only a malformed address is
// rejected here - that reveals nothing about who is registered.
async function requestUsernameReminderImpl(email) {
  const clean = normalizeEmail(email);
  if (!clean || !isValidEmail(clean)) throw friendlyMsg(MSG.invalidEmail);
  const call = httpsCallable(functions, "requestUsernameReminder");
  await call({ email: clean });
}

// Calls the requestPasswordReset Cloud Function. Always resolves - never
// throws for "account doesn't exist" or "no email on file", since the
// function itself deliberately returns the same generic result either way
// (see functions/index.js) so this can never be used to check which
// usernames are registered. The caller should just always show a generic
// "if that account exists, check your email" message.
async function requestPasswordResetImpl(username) {
  const call = httpsCallable(functions, "requestPasswordReset");
  await call({ username: (username || "").trim() });
}

// Completes a password reset started via requestPasswordReset(). Computes
// the new salt+hash CLIENT-SIDE using the exact same scheme as every other
// password operation in this app, and sends only that (never the plaintext
// password) to the confirmPasswordReset Cloud Function, which verifies the
// token and writes it via the Admin SDK.
export async function confirmPasswordReset(token, newPassword) {
  if (!newPassword || newPassword.length < 4) throw new Error("הסיסמה החדשה חייבת להכיל לפחות 4 תווים");
  const salt = randomSaltHex();
  const hash = await hashPassword(newPassword, salt);
  const call = httpsCallable(functions, "confirmPasswordReset");
  try {
    const result = await call({ token, salt, hash });
    return result.data; // { ok: true, username }
  } catch (e) {
    // Firebase wraps HttpsError messages in e.message already in Hebrew
    // (see functions/index.js), so just surface it directly.
    throw new Error(e.message || "אירעה שגיאה באיפוס הסיסמה");
  }
}
