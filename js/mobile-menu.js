document.addEventListener('DOMContentLoaded', () => {
    const toggleBtn = document.querySelector('.navbar-toggler');
    const navMenu = document.getElementById('navbarNav');

    if (toggleBtn && navMenu) {
        toggleBtn.addEventListener('click', (e) => {
            e.preventDefault(); // منع أي سلوك افتراضي
            e.stopPropagation(); // منع انتقال النقرة لعناصر أخرى
            
            // التبديل بين إظهار وإخفاء القائمة باستخدام كلاس 'show' الخاص بـ Bootstrap
            if (navMenu.classList.contains('show')) {
                navMenu.classList.remove('show');
            } else {
                navMenu.classList.add('show');
            }
        });

        // إغلاق القائمة عند الضغط في أي مكان خارجها (اختياري لتحسين التجربة)
        document.addEventListener('click', (e) => {
            if (navMenu.classList.contains('show') && !navMenu.contains(e.target) && !toggleBtn.contains(e.target)) {
                navMenu.classList.remove('show');
            }
        });
    }
});