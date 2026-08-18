import { db, ensureAuthed, auth, addEmployeeToSharedData } from "./firebase";
import { doc, getDoc, setDoc, updateDoc, deleteField } from "firebase/firestore";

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

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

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

export async function loginUser(username, password) {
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
export async function registerUser(inviteCode, username, isFreelancer) {
  await ensureAuthed();
  if ((inviteCode || "").trim() !== INVITE_CODE) throw new Error("קוד הזמנה שגוי");
  const cleanUsername = (username || "").trim();
  if (!cleanUsername) throw new Error("יש להזין שם משתמש");
  if (!isSafeUsername(cleanUsername)) throw new Error("שם משתמש לא תקין");

  const ref = doc(db, "users", cleanUsername);
  const existing = await getDoc(ref);
  if (existing.exists()) throw new Error("שם המשתמש הזה כבר תפוס, נסה/י שם אחר");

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
  await setDoc(ref, record);
  await linkProfile(record);
  // Needs to happen after linkProfile, since payrollInfo's security rule
  // checks ownership via the userProfiles/{uid} link just written above.
  await setDoc(doc(db, "payrollInfo", cleanUsername), {
    username: cleanUsername,
    employeeId,
    isFreelancer: !!isFreelancer,
  });
  // Also happens here, not left to the caller - see the function comment above.
  await addEmployeeToSharedData({ id: employeeId, name: record.fullName, username: cleanUsername, rate: null });
  return record;
}

// Called once, right after the forced first password change, to collect the
// user's full name, phone number, and bank details. Marks profileComplete.
// Bank details + phone are written to a SEPARATE payrollInfo/{username}
// document (not the users/{username} credential doc), because that document
// can be read-by-name by any signed-in visitor to check login credentials -
// bank details must never live there.
export async function completeProfile(username, { fullName, phone, bankDetails }) {
  await ensureAuthed();
  const cleanName = (fullName || "").trim();
  if (!cleanName) throw new Error("יש להזין שם מלא");
  if (!/^[\u0590-\u05FF\s'"-]+$/.test(cleanName)) throw new Error("יש להזין שם בעברית");
  const cleanPhone = normalizePhone(phone);
  if (!isValidPhone(cleanPhone)) throw new Error("מספר טלפון לא תקין (לדוגמה 0501234567 או ‎+972501234567‎)");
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
      ...cleanBankDetails,
    },
    { merge: true }
  );

  const updated = { ...existing, ...userPatch, phone: cleanPhone, bankDetails: cleanBankDetails };
  await linkProfile(updated);
  return updated;
}

// Lets a logged-in user edit their own display name, phone, and bank details
// from the personal page. Does NOT touch username/role/employeeId/password.
export async function updateUserProfile(username, { fullName, phone, bankDetails }) {
  await ensureAuthed();
  const cleanName = (fullName || "").trim();
  if (!cleanName) throw new Error("יש להזין שם מלא");
  if (!/^[\u0590-\u05FF\s'"-]+$/.test(cleanName)) throw new Error("יש להזין שם בעברית");
  const cleanPhone = normalizePhone(phone);
  if (!isValidPhone(cleanPhone)) throw new Error("מספר טלפון לא תקין (לדוגמה 0501234567 או ‎+972501234567‎)");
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
      ...cleanBankDetails,
    },
    { merge: true }
  );

  const updated = { ...existing, ...userPatch, phone: cleanPhone, bankDetails: cleanBankDetails };
  await linkProfile(updated); // keep userProfiles.fullName in sync too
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

export async function changePassword(username, oldPassword, newPassword) {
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
