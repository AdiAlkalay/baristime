import { initializeApp } from "firebase/app";
import { getFirestore, doc, collection, getDoc, deleteDoc, onSnapshot, setDoc, runTransaction, addDoc, query, orderBy, arrayUnion } from "firebase/firestore";
import { getAuth, signInAnonymously, onAuthStateChanged } from "firebase/auth";
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { getFunctions } from "firebase/functions";
import { getMessaging, getToken, isSupported as isMessagingSupported } from "firebase/messaging";

// Paste your config from Firebase Console -> Project settings -> Your apps -> Web app
const firebaseConfig = {
  apiKey: "AIzaSyBANW_Yo7F8nABCb37Iz4oa5Iq7sxIp9bs",
  authDomain: "baristime-app.firebaseapp.com",
  projectId: "baristime-app",
  storageBucket: "baristime-app.firebasestorage.app",
  messagingSenderId: "556603681748",
  appId: "1:556603681748:web:b3f5f2829cb4ac94dd4441",
  measurementId: "G-PTL26GJJKP"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const functions = getFunctions(app);

// Every visitor is signed in anonymously behind the scenes. This is what
// gives Firestore security rules a real request.auth to check — without it,
// rules can't conditionally allow/deny anything at all.
let authReadyPromise = null;
export function ensureAuthed() {
  // Already signed in right now - nothing to wait for.
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  if (!authReadyPromise) {
    const p = new Promise((resolve, reject) => {
      const unsub = onAuthStateChanged(auth, (user) => {
        if (user) {
          unsub();
          resolve(user);
        }
      });
      signInAnonymously(auth).catch((err) => {
        unsub();
        reject(err);
      });
    });
    authReadyPromise = p;
    // Never remember the outcome forever. This used to cache the first result
    // for the whole page session - so ONE failed sign-in (e.g. a brief network
    // drop while the app was loading) made every later call fail until a page
    // reload, and a session that was lost mid-visit was never re-established.
    // Now the next call simply tries again (or sees the live currentUser above).
    const reset = () => { if (authReadyPromise === p) authReadyPromise = null; };
    p.then(reset, reset);
  }
  return authReadyPromise;
}

// All data lives in a single document so every device reads/writes the same place
const DOC_REF = doc(db, "app-data", "timeclock");

// Subscribes to live updates. callback receives the parsed {employees, events} object,
// or null if the document doesn't exist yet.
export function subscribeToData(callback) {
  return onSnapshot(
    DOC_REF,
    (snap) => {
      if (snap.exists() && snap.data().value) {
        try {
          callback(JSON.parse(snap.data().value));
        } catch (e) {
          callback(null);
        }
      } else {
        callback(null);
      }
    },
    (error) => {
      console.error("Firestore subscribe error:", error);
      callback(null);
    }
  );
}

// Saves the full {employees, events} object as one JSON blob
export async function saveData(data) {
  await setDoc(DOC_REF, { value: JSON.stringify(data) });
}

// Safely appends one employee to the shared data, without clobbering
// concurrent changes from other devices (used right after a new user registers).
export async function addEmployeeToSharedData(employee) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(DOC_REF);
    let current = { employees: [], events: [] };
    if (snap.exists() && snap.data().value) {
      try {
        current = JSON.parse(snap.data().value);
      } catch (e) {
        // keep default
      }
    }
    const employees = current.employees || [];
    if (!employees.find((e) => e.id === employee.id)) {
      employees.push(employee);
    }
    tx.set(DOC_REF, { value: JSON.stringify({ ...current, employees }) });
  });
}

// Updates just one employee's display name in the shared blob, without
// clobbering concurrent changes from other devices. Used right after a user
// completes their profile (sets their real full name) or edits it later.
export async function updateEmployeeName(employeeId, name) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(DOC_REF);
    let current = { employees: [], events: [] };
    if (snap.exists() && snap.data().value) {
      try {
        current = JSON.parse(snap.data().value);
      } catch (e) {
        // keep default
      }
    }
    const employees = (current.employees || []).map((e) => (e.id === employeeId ? { ...e, name } : e));
    tx.set(DOC_REF, { value: JSON.stringify({ ...current, employees }) });
  });
}

// Hourly rates live in their own collection (NOT inside the shared blob above)
// specifically so Firestore rules can lock them to admins only.
export function subscribeToRates(callback) {
  return onSnapshot(
    collection(db, "employeeRates"),
    (snap) => {
      const rates = {};
      snap.forEach((d) => {
        rates[d.id] = d.data().rate ?? null;
      });
      callback(rates);
    },
    () => {
      // regular users are denied access here by design - just show no rates
      callback({});
    }
  );
}

export async function setEmployeeRate(employeeId, rate) {
  await setDoc(doc(db, "employeeRates", employeeId), { rate: rate === "" || rate == null ? null : Number(rate) });
}

// One-off read of a single employee's current default rate. Used to snapshot
// the rate onto a record the moment it's created. Admins already have the
// live subscription above; this is specifically for a regular user reading
// their OWN rate when they self-join an event (allowed by the security
// rules for that one document, even though they can't list the collection).
export async function fetchEmployeeRate(employeeId) {
  try {
    const snap = await getDoc(doc(db, "employeeRates", employeeId));
    return snap.exists() ? (snap.data().rate ?? null) : null;
  } catch (e) {
    return null;
  }
}

// Phone + bank details, keyed by username, one doc per person. Only that
// person or an admin can read/write it per the security rules. Admins get a
// live map keyed by username (each doc also carries its own employeeId so
// the UI can join it against the employees list without touching the
// separate, non-listable `users` collection at all.
export function subscribeToPayrollInfo(callback) {
  return onSnapshot(
    collection(db, "payrollInfo"),
    (snap) => {
      const map = {};
      snap.forEach((d) => {
        map[d.id] = d.data();
      });
      callback(map);
    },
    () => {
      // non-admins are denied by design - just show nothing
      callback({});
    }
  );
}

// Private, admin-only free-text notes about a worker (e.g. reliability,
// performance, anything worth remembering) - kept in their own collection so
// the security rules can lock BOTH read and write to admins only, unlike
// payrollInfo/employeeRates which the worker themselves can also access.
export function subscribeToEmployeeNotes(callback) {
  return onSnapshot(
    collection(db, "employeeNotes"),
    (snap) => {
      const notes = {};
      snap.forEach((d) => {
        notes[d.id] = d.data().note ?? "";
      });
      callback(notes);
    },
    () => {
      // non-admins are denied by design - just show no notes
      callback({});
    }
  );
}

export async function setEmployeeNote(employeeId, note) {
  const trimmed = (note || "").trim();
  if (!trimmed) {
    await deleteDoc(doc(db, "employeeNotes", employeeId)).catch(() => {});
    return;
  }
  await setDoc(doc(db, "employeeNotes", employeeId), { note: trimmed });
}

// Uploads a worker's signed 101 tax form to Storage, at a single fixed path
// per person (re-uploading replaces the previous file). Returns a download URL.
// Storage rules restrict this path to that person or an admin - see storage.rules.
export async function uploadForm101File(username, file) {
  const path = `form101/${username}`;
  const ref = storageRef(storage, path);
  await uploadBytes(ref, file, { contentType: file.type || "application/octet-stream" });
  return getDownloadURL(ref);
}

// Full cascading delete of a worker's account, called by an admin removing
// someone from the roster. Cleans up every doc/file keyed by their identity
// so nothing orphaned is left behind: the login/credential doc, their bank
// details, their hourly rate doc, and their uploaded 101 form. Each piece is
// attempted independently (a missing doc/file is not an error) so a partial
// failure on one piece doesn't block the others.
export async function deleteUserAccount(username, employeeId) {
  await ensureAuthed();
  const tasks = [];
  if (username) {
    tasks.push(deleteDoc(doc(db, "users", username)).catch(() => {}));
    tasks.push(deleteDoc(doc(db, "payrollInfo", username)).catch(() => {}));
    tasks.push(deleteObject(storageRef(storage, `form101/${username}`)).catch(() => {}));
  }
  if (employeeId) {
    tasks.push(deleteDoc(doc(db, "employeeRates", employeeId)).catch(() => {}));
    tasks.push(deleteDoc(doc(db, "employeeNotes", employeeId)).catch(() => {}));
  }
  await Promise.all(tasks);
}

// Admin-published (or automatic, e.g. event reminders) notifications. Any
// signed-in visitor can read the full list per the security rules - the
// CLIENT is responsible for filtering down to only the ones whose audience
// actually applies to the current person (see resolveNotificationAudience
// in App.jsx). Ordered newest-first.
export function subscribeToNotifications(callback) {
  return onSnapshot(
    query(collection(db, "notifications"), orderBy("createdAt", "desc")),
    (snap) => {
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      callback(list);
    },
    () => callback([])
  );
}

// audience: { type: "all" | "workers" | "event" | "users", eventId?, userIds? }
export async function createNotification({ message, audience, sendEmail, automatic, createdBy }) {
  await ensureAuthed();
  await addDoc(collection(db, "notifications"), {
    message,
    audience,
    sendEmail: !!sendEmail,
    automatic: !!automatic,
    createdBy: createdBy || null,
    createdAt: new Date().toISOString(),
  });
}

// Each person's own "which notification ids have I already read" doc - kept
// separate from the notification itself so marking something read never
// needs write access to admin-authored content.
export function subscribeToMyReadIds(username, callback) {
  if (!username) return () => {};
  return onSnapshot(
    doc(db, "notificationReads", username),
    (snap) => callback(snap.exists() ? (snap.data().readIds || []) : []),
    () => callback([])
  );
}

// Global, admin-managed settings (settings/global). Currently just the
// overtime threshold - the number of hours in a single shift after which the
// remaining hours count as "extra hours". Everyone can read it (each person's
// own monthly summary needs it); only an admin can write it (see the rules).
// On a read error (e.g. rules not deployed yet) callers just fall back to
// their built-in default instead of breaking.
export function subscribeToSettings(callback) {
  return onSnapshot(
    doc(db, "settings", "global"),
    (snap) => callback(snap.exists() ? snap.data() : {}),
    () => callback({})
  );
}

export async function saveOvertimeThreshold(hours) {
  await ensureAuthed();
  await setDoc(doc(db, "settings", "global"), { overtimeThreshold: Number(hours) }, { merge: true });
}

// Global pay rules (settings/global.payRules) - an ordered list of
// { id, name, enabled, days, dateFrom, dateTo, fromHour, toHour, percent }.
// The caller (App.jsx) passes an already-cleaned array: Firestore rejects
// `undefined` values, so every optional field is a real null/""/[] there.
export async function savePayRules(rules) {
  await ensureAuthed();
  await setDoc(doc(db, "settings", "global"), { payRules: Array.isArray(rules) ? rules : [] }, { merge: true });
}

export async function markNotificationRead(username, notificationId) {
  await ensureAuthed();
  await setDoc(doc(db, "notificationReads", username), { readIds: arrayUnion(notificationId) }, { merge: true });
}

// Web Push (FCM) - reaches a person even with the app/browser fully closed,
// unlike the client-side Notification() calls used elsewhere in this app
// (those only work while a tab is at least open, even if backgrounded).
// Only ever called after the browser's own Notification permission is
// already "granted" - this just additionally registers this specific
// device for push delivery.
export async function registerForPushNotifications(username) {
  const vapidKey = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_FCM_VAPID_KEY) || null;
  if (!vapidKey || !username) return null;
  try {
    const supported = await isMessagingSupported();
    if (!supported) return null;
    const messaging = getMessaging(app);
    const registration = await navigator.serviceWorker.ready;
    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
    if (!token) return null;
    await ensureAuthed();
    // A person can have more than one device (phone + laptop) - each token
    // just gets added to their own list, de-duplicated automatically since
    // arrayUnion never adds an identical value twice.
    await setDoc(doc(db, "fcmTokens", username), { tokens: arrayUnion(token) }, { merge: true });
    return token;
  } catch (e) {
    return null; // unsupported browser, permission race, etc. - fail silently
  }
}
