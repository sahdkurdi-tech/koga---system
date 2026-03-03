// js/dashboard.js
import { db } from './firebase-config.js';
import { 
    collection, 
    addDoc, 
    Timestamp,
    getDocs,
    query,
    orderBy 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import translations from './translations.js';

// ============================================================
// 1. المتغيرات والتهيئة (تم تصحيح الـ IDs لتطابق HTML)
// ============================================================
const nameSelect = document.getElementById('name');
const sourceSelect = document.getElementById('source');
const warehouseSelect = document.getElementById('warehouse');
const statusSelect = document.getElementById('status');
const quantityInput = document.getElementById('quantity');
const productForm = document.getElementById('addProductForm');

// ============================================================
// 2. دالة جلب اللغة الحالية
// ============================================================
function getCurrentLang() {
    return localStorage.getItem('appLang') || 'ar';
}

// ============================================================
// 3. تحميل القوائم عند فتح الصفحة
// ============================================================
document.addEventListener('DOMContentLoaded', async () => {
    await loadDropdowns();
});

async function loadDropdowns() {
    const lang = getCurrentLang();
    const t = translations[lang];

    // 1. تعبئة قائمة أسماء المواد
    const namesRef = collection(db, "item_names");
    const namesSnapshot = await getDocs(query(namesRef, orderBy("name")));
    
    // التأكد من أن العنصر موجود قبل التعديل عليه
    if (nameSelect) {
        nameSelect.innerHTML = `<option value="" selected disabled>${t['opt_select_product'] || 'اختر المنتج...'}</option>`;
        namesSnapshot.forEach(doc => {
            const item = doc.data();
            const option = document.createElement('option');
            option.value = item.name;
            option.textContent = item.name;
            nameSelect.appendChild(option);
        });
    }

    // 2. تعبئة قائمة المصادر
    const sourceRef = collection(db, "source_names");
    const sourceSnapshot = await getDocs(query(sourceRef, orderBy("name")));
    
    if (sourceSelect) {
        sourceSelect.innerHTML = `<option value="" selected disabled>${t['opt_select_source'] || 'اختر المصدر...'}</option>`;
        sourceSnapshot.forEach(doc => {
            const item = doc.data();
            const option = document.createElement('option');
            option.value = item.name;
            option.textContent = item.name;
            sourceSelect.appendChild(option);
        });
    }
}

// ============================================================
// 4. وظيفة إضافة المادة (عند إرسال النموذج)
// ============================================================
if (productForm) {
    productForm.addEventListener('submit', async (e) => {
        e.preventDefault(); // منع إعادة تحميل الصفحة

        const lang = getCurrentLang();
        const t = translations[lang];

        const name = nameSelect.value;
        const qty = parseInt(quantityInput.value);
        const warehouse = warehouseSelect.value;
        const status = statusSelect.value;
        const source = sourceSelect.value;
        
        // توليد باركود تلقائي (لأنه لا يوجد حقل باركود في التصميم الحالي)
        const autoBarcode = "AUTO-" + Date.now().toString().slice(-6);

        // التحقق من صحة المدخلات
        if (!name || isNaN(qty) || qty <= 0 || !warehouse || !source) {
            Swal.fire(t['swal_warning'], t['fill_required'] || "يرجى ملء جميع الحقول", 'warning');
            return;
        }

        // إظهار مؤشر التحميل
        Swal.fire({
            title: t['swal_loading'],
            allowOutsideClick: false,
            didOpen: () => { Swal.showLoading(); }
        });

        try {
            // ---------------------------------------------------------
            // ميزة الأسطر المنفصلة: نستخدم addDoc مباشرة لإنشاء سجل جديد دائماً
            // ---------------------------------------------------------

            // 1. إضافة المنتج للمخزن (سجل جديد)
            await addDoc(collection(db, "products"), {
                name: name,
                quantity: qty,
                warehouse: warehouse,
                status: status,
                source: source,
                barcode: autoBarcode,
                createdAt: Timestamp.now(),
                lastUpdated: Timestamp.now(),
                searchKeywords: generateKeywords(name)
            });

            // 2. تسجيل الحركة في السجلات (Transactions)
            await addDoc(collection(db, "transactions"), {
                type: "in", // إدخال
                productName: name,
                quantity: qty,
                warehouse: warehouse,
                source: source,
                date: Timestamp.now(),
                user: "admin"
            });

            // 3. رسالة النجاح
            let msg = t['msg_added_template'] || 'تمت إضافة [name] بنجاح';
            msg = msg.replace('[name]', name);

            await Swal.fire({
                icon: 'success',
                title: t['swal_success'],
                text: msg,
                timer: 2000,
                showConfirmButton: false
            });

            // 4. تصفير الحقول (إعادة الكمية لـ 1، وتفريغ القوائم)
            quantityInput.value = '1';
            nameSelect.value = "";
            sourceSelect.value = "";
            warehouseSelect.value = "";
            // إبقاء الحالة كما هي أو إعادة تعيينها حسب الرغبة

        } catch (error) {
            console.error(error);
            Swal.fire(t['swal_error'], error.message, 'error');
        }
    });
}

// ============================================================
// 5. أدوات مساعدة
// ============================================================

// توليد كلمات مفتاحية للبحث
function generateKeywords(str) {
    const arr = [];
    let cur = '';
    str.split('').forEach(char => {
        cur += char;
        arr.push(cur.toLowerCase());
    });
    return arr;
}