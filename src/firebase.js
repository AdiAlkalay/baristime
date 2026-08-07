import { initializeApp } from "firebase/app";
import { getFirestore, doc, collection, onSnapshot, setDoc, runTransaction } from "firebase/firestore";
import { getAuth, signInAnonymously, onAuthStateChanged } from "firebase/auth";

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

// Every visitor is signed in anonymously behind the scenes. This is what
// gives Firestore security rules a real request.auth to check — without it,
// rules can't conditionally allow/deny anything at all.
let authReadyPromise = null;
export function ensureAuthed() {
  if (!authReadyPromise) {
    authReadyPromise = new Promise((resolve, reject) => {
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
