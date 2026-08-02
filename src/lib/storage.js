import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, setDoc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBANW_Yo7F8nABCb37Iz4oa5Iq7sxIp9bs",
  authDomain: "baristime-app.firebaseapp.com",
  projectId: "baristime-app",
  storageBucket: "baristime-app.firebasestorage.app",
  messagingSenderId: "556603681748",
  appId: "1:556603681748:web:b3f5f2829cb4ac94dd4441",
  measurementId: "G-PTL26GJJKP"
};

const db = getFirestore(initializeApp(firebaseConfig));

export async function storageGet(key) {
  const snap = await getDoc(doc(db, "shared", key));
  return snap.exists() ? { key, value: snap.data().value } : null;
}

export async function storageSet(key, value) {
  await setDoc(doc(db, "shared", key), { value });
  return { key, value };
}