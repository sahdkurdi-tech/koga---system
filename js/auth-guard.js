import { auth } from './firebase-config.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// التحقق من حالة المستخدم
onAuthStateChanged(auth, (user) => {
    if (!user) {
        // إذا لم يكن هناك مستخدم، طرده لصفحة تسجيل الدخول
        window.location.href = 'index.html';
    }
});

// دالة تسجيل الخروج (يتم استدعاؤها عند ضغط زر الخروج)
window.logoutUser = () => {
    signOut(auth).then(() => {
        window.location.href = 'index.html';
    }).catch((error) => {
        console.error("Error signing out: ", error);
    });
};