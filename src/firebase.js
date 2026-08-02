import { initializeApp } from "firebase/app";
import { getFirestore, doc, onSnapshot, setDoc } from "firebase/firestore";

// TODO: paste your config from Firebase Console -> Project settings -> Your apps -> Web app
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
const db = getFirestore(app);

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
