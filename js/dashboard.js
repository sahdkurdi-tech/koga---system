// js/dashboard.js
import { db } from './firebase-config.js';
import { 
    collection, 
    addDoc, 
    Timestamp,
    getDocs,
    query,
    orderBy,
    deleteDoc,  // تم الإضافة للحذف
    doc,        // تم الإضافة للحذف
    where       // تم الإضافة للحذف
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import translations from './translations.js';

// ============================================================
// 1. المتغيرات والتهيئة
// ============================================================
const nameSelect = document.getElementById('name');
const sourceSelect = document.getElementById('source');
const warehouseSelect = document.getElementById('warehouse');
const statusSelect = document.getElementById('status');
const quantityInput = document.getElementById('quantity');
const productForm = document.getElementById('addProductForm');

// الأزرار الجديدة للإضافة والحذف
const btnAddNewProduct = document.getElementById('btnAddNewProduct');
const btnAddNewSource = document.getElementById('btnAddNewSource');
const btnDeleteProduct = document.getElementById('btnDeleteProduct');
const btnDeleteSource = document.getElementById('btnDeleteSource');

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
// 4. وظيفة إضافة المادة للمخزن (إرسال النموذج)
// ============================================================
if (productForm) {
    productForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const lang = getCurrentLang();
        const t = translations[lang];

        const name = nameSelect.value;
        const qty = parseInt(quantityInput.value);
        const warehouse = warehouseSelect.value;
        const status = statusSelect.value;
        const source = sourceSelect.value;
        
        const autoBarcode = "AUTO-" + Date.now().toString().slice(-6);

        if (!name || isNaN(qty) || qty <= 0 || !warehouse || !source) {
            Swal.fire(t['swal_warning'], t['fill_required'] || "يرجى ملء جميع الحقول", 'warning');
            return;
        }

        Swal.fire({
            title: t['swal_loading'],
            allowOutsideClick: false,
            didOpen: () => { Swal.showLoading(); }
        });

        try {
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

            await addDoc(collection(db, "transactions"), {
                type: "in",
                productName: name,
                quantity: qty,
                warehouse: warehouse,
                source: source,
                date: Timestamp.now(),
                user: "admin"
            });

            let msg = t['msg_added_template'] || 'تمت إضافة [name] بنجاح';
            msg = msg.replace('[name]', name);

            await Swal.fire({
                icon: 'success',
                title: t['swal_success'],
                text: msg,
                timer: 2000,
                showConfirmButton: false
            });

            quantityInput.value = '1';
            nameSelect.value = "";
            sourceSelect.value = "";
            warehouseSelect.value = "";

        } catch (error) {
            console.error(error);
            Swal.fire(t['swal_error'], error.message, 'error');
        }
    });
}

// ============================================================
// 5. الإضافة السريعة عبر أزرار الـ (+)
// ============================================================

// --- إضافة اسم مادة جديد ---
if (btnAddNewProduct) {
    btnAddNewProduct.addEventListener('click', async () => {
        const lang = getCurrentLang();
        const t = translations[lang];
        
        const { value: newName } = await Swal.fire({
            title: t['add_product_title'] || 'إضافة منتج جديد',
            input: 'text',
            inputPlaceholder: t['enter_name_ph'] || 'اكتب الاسم هنا...',
            showCancelButton: true,
            confirmButtonText: t['btn_add'] || 'إضافة',
            cancelButtonText: t['btn_cancel'] || 'إلغاء',
        });

        if (newName && newName.trim() !== '') {
            try {
                await addDoc(collection(db, "item_names"), { name: newName.trim() });
                
                const option = document.createElement('option');
                option.value = newName.trim();
                option.textContent = newName.trim();
                nameSelect.appendChild(option);
                nameSelect.value = newName.trim(); 
                
                Swal.fire({ icon: 'success', title: t['swal_success'], timer: 1500, showConfirmButton: false });
            } catch (error) {
                Swal.fire(t['swal_error'], error.message, 'error');
            }
        }
    });
}

// --- إضافة مصدر جديد ---
if (btnAddNewSource) {
    btnAddNewSource.addEventListener('click', async () => {
        const lang = getCurrentLang();
        const t = translations[lang];
        
        const { value: newName } = await Swal.fire({
            title: t['add_source_title'] || 'إضافة مصدر جديد',
            input: 'text',
            inputPlaceholder: t['enter_name_ph'] || 'اكتب الاسم هنا...',
            showCancelButton: true,
            confirmButtonText: t['btn_add'] || 'إضافة',
            cancelButtonText: t['btn_cancel'] || 'إلغاء',
        });

        if (newName && newName.trim() !== '') {
            try {
                await addDoc(collection(db, "source_names"), { name: newName.trim() });
                
                const option = document.createElement('option');
                option.value = newName.trim();
                option.textContent = newName.trim();
                sourceSelect.appendChild(option);
                sourceSelect.value = newName.trim(); 
                
                Swal.fire({ icon: 'success', title: t['swal_success'], timer: 1500, showConfirmButton: false });
            } catch (error) {
                Swal.fire(t['swal_error'], error.message, 'error');
            }
        }
    });
}

// ============================================================
// 6. الحذف السريع عبر أزرار الـ (🗑️)
// ============================================================

// دالة مساعدة للحذف من القائمة وقاعدة البيانات
async function deleteSelectedItem(selectElement, collectionName) {
    const lang = getCurrentLang();
    const t = translations[lang];
    const selectedValue = selectElement.value;

    if (!selectedValue) {
        Swal.fire(t['swal_warning'] || 'تنبيه', t['select_item_first'] || 'يرجى اختيار عنصر أولاً للحذفه', 'warning');
        return;
    }

    const confirmResult = await Swal.fire({
        title: t['delete_confirm_title'] || 'هل أنت متأكد؟',
        text: `${t['delete_confirm_msg'] || 'هل أنت متأكد من حذف هذا الاسم:'} ${selectedValue}`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: t['btn_yes_delete'] || 'نعم، احذف',
        cancelButtonText: t['btn_cancel'] || 'إلغاء'
    });

    if (confirmResult.isConfirmed) {
        Swal.fire({ title: t['swal_loading'] || 'جاري الحذف...', allowOutsideClick: false, didOpen: () => { Swal.showLoading(); } });
        
        try {
            // البحث عن المعرف (ID) الخاص بالاسم في قاعدة البيانات
            const q = query(collection(db, collectionName), where("name", "==", selectedValue));
            const snapshot = await getDocs(q);

            if (!snapshot.empty) {
                // مسح جميع النسخ المطابقة من قاعدة البيانات
                const deletePromises = snapshot.docs.map(document => deleteDoc(doc(db, collectionName, document.id)));
                await Promise.all(deletePromises);

                // إزالته من القائمة المنسدلة في الواجهة مباشرة
                const optionToRemove = selectElement.querySelector(`option[value="${selectedValue}"]`);
                if (optionToRemove) optionToRemove.remove();
                selectElement.value = ""; // إعادة تصفير الاختيار

                Swal.fire({ icon: 'success', title: t['item_deleted'] || 'تم الحذف بنجاح!', timer: 1500, showConfirmButton: false });
            } else {
                 Swal.fire('خطأ', 'لم يتم العثور على العنصر في قاعدة البيانات', 'error');
            }
        } catch (error) {
            Swal.fire(t['swal_error'] || 'حدث خطأ', error.message, 'error');
        }
    }
}

// تفعيل زر حذف المادة
if (btnDeleteProduct) {
    btnDeleteProduct.addEventListener('click', () => {
        deleteSelectedItem(nameSelect, "item_names");
    });
}

// تفعيل زر حذف المصدر
if (btnDeleteSource) {
    btnDeleteSource.addEventListener('click', () => {
        deleteSelectedItem(sourceSelect, "source_names");
    });
}

// ============================================================
// 7. أدوات مساعدة
// ============================================================
function generateKeywords(str) {
    const arr = [];
    let cur = '';
    str.split('').forEach(char => {
        cur += char;
        arr.push(cur.toLowerCase());
    });
    return arr;
}