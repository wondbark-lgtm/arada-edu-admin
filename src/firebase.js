import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY, 
  authDomain: "arada-edu-tech.firebaseapp.com",
  databaseURL: "https://arada-edu-tech-default-rtdb.firebaseio.com",
  projectId: "arada-edu-tech",
  storageBucket: "arada-edu-tech.firebasestorage.app",
  messagingSenderId: "448436012876",
  appId: "1:448436012876:web:0d2636759c3ae35c2e31e9",
  measurementId: "G-92Q3W6BET6"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const realtimeDb = getDatabase(app);