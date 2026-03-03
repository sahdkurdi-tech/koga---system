// js/settings-manager.js
import { db } from './firebase-config.js';
import { 
    collection, 
    getDocs, 
    addDoc, 
    updateDoc, 
    deleteDoc, 
    doc, 
    query, 
    orderBy,
    setDoc,    // مطلوب للنسخ والاستعادة
    getDoc,    // مطلوب للاستعادة
    Timestamp  // مطلوب للتوثيق الزمني
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import translations from './translations.js';

function getCurrentLang() {
    return localStorage.getItem('appLang') || 'ar';
}

// ============================================================
//  1. تهيئة الصفحة
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
    
    // تطبيق المظهر
    const savedTheme = localStorage.getItem('appTheme') || 'light';
    applyTheme(savedTheme);

    // تطبيق اللغة
    const savedLang = localStorage.getItem('appLang');

    if (!savedLang) {
        showLanguageSelectionModal();
    } else {
        applyLanguage(savedLang);
        updateUI(savedLang);
    }

    setupSettingsPageEvents();

    // --- مودال إدارة البيانات ---
    const dataModal = document.getElementById('dataManagementModal');
    if (dataModal) {
        dataModal.removeAttribute('tabindex'); 

        dataModal.addEventListener('shown.bs.modal', () => {
            if (document.getElementById('tbody-item_names').children.length === 0) {
               loadAllLists();
            }
        });
    }
});

// ============================================================
//  2. نافذة اختيار اللغة (لأول مرة)
// ============================================================
function showLanguageSelectionModal() {
    const modalDiv = document.createElement('div');
    modalDiv.id = 'firstTimeLangModal';
    modalDiv.className = 'modal fade show';
    modalDiv.style.display = 'block';
    modalDiv.style.backgroundColor = 'rgba(0,0,0,0.85)';
    modalDiv.setAttribute('data-bs-backdrop', 'static');
    modalDiv.setAttribute('data-bs-keyboard', 'false');
    modalDiv.removeAttribute('tabindex');

    modalDiv.innerHTML = `
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content shadow-lg border-0">
                <div class="modal-body text-center p-5">
                    <i class="bi bi-translate fs-1 text-primary mb-3"></i>
                    <h3 class="fw-bold mb-2">اختر اللغة / زمانێک هەڵبژێرە</h3>
                    <p class="text-muted mb-4">يرجى تحديد لغة التطبيق<br>تکایە زمانێک هەڵبژێرە بۆ سیستەمەکە</p>
                    
                    <div class="d-grid gap-3">
                        <button class="btn btn-outline-primary btn-lg p-3 fw-bold" id="btnSelectKu">
                            کوردی
                        </button>
                        <button class="btn btn-outline-primary btn-lg p-3 fw-bold" id="btnSelectAr">
                            عربي
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modalDiv);

    document.getElementById('btnSelectKu').onclick = () => selectAndClose('ku');
    document.getElementById('btnSelectAr').onclick = () => selectAndClose('ar');

    function selectAndClose(lang) {
        localStorage.setItem('appLang', lang);
        applyLanguage(lang);
        updateUI(lang);
        
        modalDiv.style.opacity = '0';
        setTimeout(() => {
            modalDiv.remove();
        }, 300);
    }
}

// ============================================================
//  3. تطبيق اللغة وتحديث الواجهة
// ============================================================
function applyLanguage(lang) {
    localStorage.setItem('appLang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = 'rtl';
    updateUI(lang);
}

function updateUI(lang) {
    const t = translations[lang];
    if (!t) return;

    // النصوص العادية
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (t[key]) {
            el.textContent = t[key];
        }
    });

    // العناصر النائبة (Placeholders)
    document.querySelectorAll('[data-i18n-ph]').forEach(el => {
        const key = el.getAttribute('data-i18n-ph');
        if (t[key]) {
            el.placeholder = t[key];
        }
    });

    if (document.getElementById('langKu') && document.getElementById('langAr')) {
        if (lang === 'ku') document.getElementById('langKu').checked = true;
        else document.getElementById('langAr').checked = true;
    }
}

// ============================================================
//  4. المظهر (Dark Mode)
// ============================================================
function applyTheme(theme) {
    if (theme === 'dark') {
        document.body.classList.add('dark-mode');
        document.body.classList.remove('bg-light');
    } else {
        document.body.classList.remove('dark-mode');
        document.body.classList.add('bg-light');
    }
    window.dispatchEvent(new Event('themeChanged'));
}

// ============================================================
//  5. إعداد أحداث الصفحة
// ============================================================
function setupSettingsPageEvents() {
    const langKuBtn = document.getElementById('langKu');
    const langArBtn = document.getElementById('langAr');

    if (langKuBtn && langArBtn) {
        langKuBtn.addEventListener('change', () => {
            if (langKuBtn.checked) applyLanguage('ku');
        });
        langArBtn.addEventListener('change', () => {
            if (langArBtn.checked) applyLanguage('ar');
        });
    }

    const darkModeSwitch = document.getElementById('darkModeSwitch');
    if (darkModeSwitch) {
        const currentTheme = localStorage.getItem('appTheme');
        darkModeSwitch.checked = (currentTheme === 'dark');

        darkModeSwitch.addEventListener('change', () => {
            const newTheme = darkModeSwitch.checked ? 'dark' : 'light';
            localStorage.setItem('appTheme', newTheme);
            applyTheme(newTheme);
        });
    }
}

// ============================================================
//  6. إدارة البيانات (Data Management)
// ============================================================

// تحميل قائمة
async function loadList(collectionName, tableBodyId) {
    const tbody = document.getElementById(tableBodyId);
    if (!tbody) return;

    const lang = getCurrentLang();
    const t = translations[lang];

    tbody.innerHTML = `<tr><td colspan="2" class="text-center text-muted py-3">${t['loading_data'] || 'جاري التحميل...'}</td></tr>`;

    try {
        const q = query(collection(db, collectionName), orderBy("name"));
        const snapshot = await getDocs(q);

        if (snapshot.empty) {
            tbody.innerHTML = `<tr><td colspan="2" class="text-center text-muted py-3">${t['no_data_list'] || 'القائمة فارغة'}</td></tr>`;
            return;
        }

        tbody.innerHTML = '';
        snapshot.forEach(doc => {
            const data = doc.data();
            const safeName = data.name.replace(/'/g, "\\'"); 
            
            const row = document.createElement('tr');
            row.innerHTML = `
                <td class="fw-bold text-dark align-middle">${data.name}</td>
                <td>
                    <button class="btn btn-sm btn-outline-warning me-1" onclick="window.editItem('${collectionName}', '${doc.id}', '${safeName}')">
                        <i class="bi bi-pencil"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" onclick="window.deleteItem('${collectionName}', '${doc.id}', '${safeName}')">
                        <i class="bi bi-trash"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(row);
        });
    } catch (error) {
        console.error("Error loading list: ", error);
        tbody.innerHTML = `<tr><td colspan="2" class="text-danger py-3">${t['error_loading'] || 'خطأ'}</td></tr>`;
    }
}

// تحميل الكل
window.loadAllLists = function() {
    loadList('item_names', 'tbody-item_names');
    loadList('source_names', 'tbody-source_names');
    loadList('participant_names', 'tbody-participant_names');
    loadList('referrer_names', 'tbody-referrer_names');
};

// حذف عنصر
window.deleteItem = async function(collectionName, docId, itemName) {
    const lang = getCurrentLang();
    const t = translations[lang];
    const result = await Swal.fire({
        title: t['confirm_delete_item'] || 'حذف العنصر؟',
        text: `${t['delete_item_msg'] || 'سيتم الحذف نهائياً'} (${itemName})`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: t['btn_yes_delete'] || 'نعم، حذف',
        cancelButtonText: t['btn_cancel'] || 'إلغاء',
        target: document.getElementById('dataManagementModal') || 'body'
    });

    if (result.isConfirmed) {
        try {
            await deleteDoc(doc(db, collectionName, docId));
            Swal.fire({
                title: t['item_deleted'] || 'تم الحذف!', 
                text: t['item_deleted_msg'] || 'تم حذف العنصر بنجاح.', 
                icon: 'success',
                target: document.getElementById('dataManagementModal') || 'body'
            });
            loadList(collectionName, `tbody-${collectionName}`);
        } catch (error) {
            Swal.fire({
                title: t['swal_error'] || 'خطأ',
                text: error.message,
                icon: 'error',
                target: document.getElementById('dataManagementModal') || 'body'
            });
        }
    }
};

// تعديل عنصر
window.editItem = async function(collectionName, docId, currentName) {
    const lang = getCurrentLang();
    const t = translations[lang];

    const { value: newName } = await Swal.fire({
        title: t['edit_name_title'] || 'تعديل الاسم',
        input: 'text',
        inputValue: currentName,
        showCancelButton: true,
        confirmButtonText: t['save_changes'] || 'حفظ التغييرات',
        cancelButtonText: t['btn_cancel'] || 'إلغاء',
        inputValidator: (value) => {
            if (!value) {
                return t['name_required'] || 'الاسم مطلوب!';
            }
        },
        target: document.getElementById('dataManagementModal') || 'body'
    });

    if (newName && newName !== currentName) {
        try {
            await updateDoc(doc(db, collectionName, docId), {
                name: newName
            });
            Swal.fire({
                title: t['item_updated'] || 'تم التحديث!', 
                text: t['item_updated_msg'] || 'تم تعديل الاسم بنجاح.', 
                icon: 'success',
                target: document.getElementById('dataManagementModal') || 'body'
            });
            loadList(collectionName, `tbody-${collectionName}`);
        } catch (error) {
            Swal.fire({
                title: t['swal_error'] || 'خطأ',
                text: error.message,
                icon: 'error',
                target: document.getElementById('dataManagementModal') || 'body'
            });
        }
    }
};

// إضافة عنصر جديد
window.addNewItem = async function(collectionName) {
    const lang = getCurrentLang();
    const t = translations[lang];

    let title = t['add_new_item_title'] || 'إضافة عنصر جديد';
    if (collectionName === 'item_names') title = t['add_product_title'] || 'إضافة اسم مادة';
    if (collectionName === 'source_names') title = t['add_source_title'] || 'إضافة مصدر';
    if (collectionName === 'participant_names') title = t['add_participant_title'] || 'إضافة مشارك';
    if (collectionName === 'referrer_names') title = t['add_referrer_title'] || 'إضافة معرف';

    const { value: newName } = await Swal.fire({
        title: title,
        input: 'text',
        inputPlaceholder: t['enter_name_ph'] || 'أدخل الاسم هنا...',
        showCancelButton: true,
        confirmButtonText: t['btn_add'] || 'إضافة', 
        cancelButtonText: t['btn_cancel'] || 'إلغاء',
        inputValidator: (value) => {
            if (!value) return t['name_required'] || 'الاسم مطلوب!';
        },
        target: document.getElementById('dataManagementModal') || 'body'
    });

    if (newName) {
        try {
            await addDoc(collection(db, collectionName), { name: newName });
            Swal.fire({
                title: t['item_added'] || 'تمت الإضافة', 
                text: t['item_added_msg'] || 'تمت إضافة العنصر للقائمة', 
                icon: 'success',
                target: document.getElementById('dataManagementModal') || 'body'
            });
            loadList(collectionName, `tbody-${collectionName}`);
        } catch (error) {
            Swal.fire({
                title: t['swal_error'] || 'خطأ',
                text: error.message,
                icon: 'error',
                target: document.getElementById('dataManagementModal') || 'body'
            });
        }
    }
};

// ============================================================
//  7. النسخ الاحتياطي والاستعادة (تم النقل هنا)
// ============================================================

// 1. النسخ الاحتياطي
window.backupSystemData = async function() {
    const lang = getCurrentLang();
    const t = translations[lang];

    const result = await Swal.fire({
        title: t["confirm_title"] || 'تأكيد',
        text: t["backup_confirm"],
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: t["btn_confirm"] || "تأكيد",
        cancelButtonText: t["btn_cancel"] || "إلغاء"
    });
    if (!result.isConfirmed) return;

    Swal.fire({
        title: t["swal_loading"],
        text: t["backup_desc"],
        allowOutsideClick: false,
        didOpen: () => { Swal.showLoading(); }
    });

    try {
        const collectionsToBackup = [
            "products", "transactions", "item_names", "participant_names", "referrer_names"
        ];
        const backupData = {};

        const promises = collectionsToBackup.map(async (colName) => {
            const snapshot = await getDocs(collection(db, colName));
            backupData[colName] = [];
            snapshot.forEach(doc => {
                backupData[colName].push({
                    docId: doc.id,
                    ...doc.data()
                });
            });
        });
        await Promise.all(promises);

        backupData.meta = {
            backupDate: new Date().toISOString(),
            note: "Stored inside Firestore (Free Tier)"
        };

        const dataStr = JSON.stringify(backupData);
        if (new Blob([dataStr]).size > 1000000) {
            throw new Error(t["backup_size_err"] || "Data too large");
        }

        await setDoc(doc(db, "system_backups", "latest_backup"), { 
            content: dataStr,
            updatedAt: Timestamp.now()
        });

        Swal.fire({
            icon: 'success',
            title: t["swal_success"],
            text: t["backup_success"]
        });

    } catch (error) {
        console.error("Backup failed:", error);
        Swal.fire({
            icon: 'error',
            title: t["swal_error"],
            text: error.message
        });
    }
};

// 2. استعادة النظام
window.restoreSystemData = async function() {
    const lang = getCurrentLang();
    const t = translations[lang];

    const { value: password } = await Swal.fire({
        title: t["restore_title"],
        text: t["pass_req"],
        input: 'password',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: t["btn_confirm"] || "تأكيد",
        cancelButtonText: t["btn_cancel"] || "إلغاء",
    });
    if (!password) return;

    if (password !== "SAHDkurdi1994") {
        Swal.fire(t["swal_error"], t["pass_wrong"], 'error');
        return;
    }

    const confirmResult = await Swal.fire({
        title: t["restore_title"],
        text: t["restore_confirm"],
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: t["btn_yes_delete"] || "نعم، حذف",
        cancelButtonText: t["btn_cancel"] || "إلغاء"
    });
    if (!confirmResult.isConfirmed) return;

    Swal.fire({
        title: t["swal_loading"],
        text: t["restore_loading"],
        allowOutsideClick: false,
        didOpen: () => { Swal.showLoading(); }
    });

    try {
        const backupDoc = await getDoc(doc(db, "system_backups", "latest_backup"));
        if (!backupDoc.exists()) {
            throw new Error(t["restore_no_data"] || "لا توجد نسخة احتياطية.");
        }

        const rawData = backupDoc.data().content;
        const backupData = JSON.parse(rawData);
        
        const collectionsToRestore = ["products", "transactions", "item_names", "participant_names", "referrer_names"];
        
        // 1. مسح البيانات الحالية
        for (const colName of collectionsToRestore) {
            const snapshot = await getDocs(collection(db, colName));
            const deletePromises = snapshot.docs.map(doc => deleteDoc(doc.ref));
            await Promise.all(deletePromises);
        }

        // 2. استعادة البيانات
        for (const colName of collectionsToRestore) {
            if (backupData[colName] && Array.isArray(backupData[colName])) {
                const restorePromises = backupData[colName].map(item => {
                    const { docId, ...docData } = item;
                    const fixedData = restoreTimestamps(docData);
                    return setDoc(doc(db, colName, docId), fixedData);
                });
                await Promise.all(restorePromises);
            }
        }

        await Swal.fire({
            icon: 'success',
            title: t["swal_success"],
            text: t["restore_success"]
        });
        window.location.reload();

    } catch (error) {
        console.error("Restore failed:", error);
        Swal.fire({
            icon: 'error',
            title: t["swal_error"],
            text: (t["restore_error"] || "") + ": " + error.message
        });
    }
};

// إصلاح التواريخ (Timestamp)
function restoreTimestamps(data) {
    if (data === null || typeof data !== 'object') return data;
    if (data.seconds !== undefined && data.nanoseconds !== undefined && Object.keys(data).length === 2) {
        return new Timestamp(data.seconds, data.nanoseconds);
    }
    for (const key in data) {
        data[key] = restoreTimestamps(data[key]);
    }
    return data;
}

export { applyLanguage, updateUI };