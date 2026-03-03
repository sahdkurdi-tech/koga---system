import { auth } from './firebase-config.js';
import { 
    signInWithEmailAndPassword, 
    setPersistence, 
    browserLocalPersistence, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// ============================================================
// 1. التحقق التلقائي عند فتح الصفحة (Auto-Login)
// ============================================================
// هذه الدالة تعمل فور تحميل ملف الـ JS. إذا وجد أن المستخدم
// قام بتسجيل الدخول سابقاً (والبيانات محفوظة)، سيحوله فوراً.
onAuthStateChanged(auth, (user) => {
    if (user) {
        window.location.href = 'dashboard.html';
    }
});

// ============================================================
// 2. معالجة عملية تسجيل الدخول اليدوي
// ============================================================
document.getElementById('loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const errorMsg = document.getElementById('errorMsg');

    // ضبط استمرارية الجلسة لتكون "Local" (تبقى محفوظة حتى بعد إغلاق المتصفح)
    setPersistence(auth, browserLocalPersistence)
        .then(() => {
            // بعد ضبط الاستمرارية بنجاح، نقوم بتسجيل الدخول
            return signInWithEmailAndPassword(auth, email, password);
        })
        .then((userCredential) => {
            // عند النجاح، سيتم التوجيه إلى لوحة التحكم
            window.location.href = 'dashboard.html';
        })
        .catch((error) => {
            // التعامل مع الأخطاء
            errorMsg.textContent = "خطأ: البريد الإلكتروني أو كلمة المرور غير صحيحة";
            console.error(error.code, error.message);
        });
});