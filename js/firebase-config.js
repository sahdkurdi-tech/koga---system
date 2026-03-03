import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyDzDW5Jmg5MRR8Ss9jiFCJvoYMKoWbDgEU", // تأكد من أن هذا المفتاح صحيح
    authDomain: "storage-systems-cab0c.firebaseapp.com",
    projectId: "storage-systems-cab0c",
    storageBucket: "storage-systems-cab0c.firebasestorage.app",
    messagingSenderId: "422244138488",
    appId: "1:422244138488:web:e943d3361d2619e0e8aa0d"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);