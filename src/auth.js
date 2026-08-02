import { db } from "./firebase";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";

const INVITE_CODE = "CHAPLIN26";
const DEFAULT_PASSWORD = "1234"; // new users get this, then must change it on first login
const ADMIN_USERNAME = "chaplin";
const ADMIN_DEFAULT_PASSWORD = "chaplin04";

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

// Creates the default admin user once, if it doesn't exist yet.
export async function ensureAdminSeed() {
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
      employeeId: null,
    });
  }
}

export async function loginUser(username, password) {
  const cleanUsername = username.trim();
  if (!cleanUsername || !password) throw new Error("יש למלא שם משתמש וסיסמה");
  const ref = doc(db, "users", cleanUsername);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("שם משתמש או סיסמה שגויים");
  const u = snap.data();
  const hash = await hashPassword(password, u.salt);
  if (hash !== u.hash) throw new Error("שם משתמש או סיסמה שגויים");
  return u; // { username, fullName, role, mustChangePassword, employeeId }
}

// Registers a brand-new regular-user account. Returns the created user record
// (including a fresh employeeId) so the caller can also add a matching
// employee entry to the shared timeclock data.
export async function registerUser(inviteCode, fullName) {
  if ((inviteCode || "").trim() !== INVITE_CODE) throw new Error("קוד הזמנה שגוי");
  const cleanName = (fullName || "").trim();
  if (!cleanName) throw new Error("יש להזין שם מלא");
  if (!/^[\u0590-\u05FF\s'"-]+$/.test(cleanName)) throw new Error("יש להזין שם בעברית");

  const username = cleanName;
  const ref = doc(db, "users", username);
  const existing = await getDoc(ref);
  if (existing.exists()) throw new Error("קיים כבר משתמש עם שם זה, נסה/י להוסיף שם משפחה נוסף או ראשי תיבות");

  const salt = randomSaltHex();
  const hash = await hashPassword(DEFAULT_PASSWORD, salt);
  const employeeId = uid();
  const record = {
    username,
    fullName: cleanName,
    role: "user",
    salt,
    hash,
    mustChangePassword: true,
    employeeId,
  };
  await setDoc(ref, record);
  return record;
}

export async function changePassword(username, oldPassword, newPassword) {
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
  const ref = doc(db, "users", username);
  const snap = await getDoc(ref);
  return snap.exists() ? snap.data() : null;
}

export const SESSION_KEY = "baristime-session-username";
