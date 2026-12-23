import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBaRg6QlD00ltiLRTfwYDXSuyf0idiZL7Y",
  authDomain: "sekop-f4079.firebaseapp.com",
  projectId: "sekop-f4079",
  storageBucket: "sekop-f4079.firebasestorage.app",
  messagingSenderId: "565282430223",
  appId: "1:565282430223:web:6a2d848cbf85c1c31cf27a"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);