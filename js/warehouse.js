// js/warehouse.js
import { db } from './firebase-config.js';
import { 
    collection, 
    doc, 
    updateDoc, 
    deleteDoc, 
    Timestamp,
    addDoc, 
    query, 
    orderBy, 
    getDocs, 
    limit, 
    startAfter 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import translations from './translations.js';

const tableBody = document.getElementById('inventoryTableBody');
const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');
const dateFilter = document.getElementById('dateFilter');
const warehouseFilter = document.getElementById('warehouseFilter'); 
const loadMoreContainer = document.getElementById('loadMoreContainer');
const btnLoadMore = document.getElementById('btnLoadMore');

let allProducts = [];
let lastVisibleDoc = null;
const PRODUCTS_PER_PAGE = 25; 
let isFetching = false;

function getCurrentLang() {
    return localStorage.getItem('appLang') || 'ar';
}

// دەرخستنی پەنجەرەی بچووک و زیادکردنی ڕاستەوخۆ بۆ فرە هەڵبژاردنەکان (بۆ ئەوەی لێرەش کار بکات)
window.addTempOption = async function(collectionName, inputId, containerId, checkboxClass) {
    const input = document.getElementById(inputId);
    const name = input.value.trim();
    if (!name) return;

    try {
        await addDoc(collection(db, collectionName), { name: name });
        const container = document.getElementById(containerId);
        const newHtml = `
            <div class="d-flex align-items-center border-bottom px-2 py-2 bg-light" 
                 style="cursor: pointer; direction: rtl; gap: 8px;" 
                 onclick="const cb = this.querySelector('input'); cb.checked = !cb.checked;">
                <input type="checkbox" class="form-check-input m-0 ${checkboxClass}" value="${name}" checked 
                       style="cursor: pointer;" onclick="event.stopPropagation()">
                <span class="flex-grow-1 user-select-none text-end fs-6 fw-bold text-success">${name}</span>
            </div>`;
        container.insertAdjacentHTML('afterbegin', newHtml);
        input.value = '';
        input.parentElement.classList.add('d-none');
    } catch (error) {
        console.error("Error adding option:", error);
    }
};

// ==========================================
// 1. Pagination & Loading
// ==========================================

async function loadProducts(isNextPage = false) {
    if (isFetching) return;
    isFetching = true;

    try {
        const productsRef = collection(db, "products");
        let q;
        if (isNextPage && lastVisibleDoc) {
            q = query(
                productsRef,
                orderBy("createdAt", "desc"),
                startAfter(lastVisibleDoc),
                limit(PRODUCTS_PER_PAGE)
            );
        } else {
            if (!isNextPage) {
                allProducts = [];
                tableBody.innerHTML = '';
            }
            q = query(
                productsRef,
                orderBy("createdAt", "desc"),
                limit(PRODUCTS_PER_PAGE)
            );
        }

        const snapshot = await getDocs(q);
        if (snapshot.empty) {
            loadMoreContainer.style.display = 'none';
            if (!isNextPage && allProducts.length === 0) {
                 renderTable([]);
            }
            isFetching = false;
            return;
        }

        lastVisibleDoc = snapshot.docs[snapshot.docs.length - 1];
        if (snapshot.docs.length < PRODUCTS_PER_PAGE) {
            loadMoreContainer.style.display = 'none';
        } else {
            loadMoreContainer.style.display = 'block';
        }

        const newProducts = [];
        snapshot.forEach((doc) => {
            const data = doc.data();
            let fullDateStr = '-';
            let isoDate = ''; 
            
            if (data.createdAt) {
                const d = data.createdAt.toDate();
                fullDateStr = `
                    <div class="text-nowrap">${d.toLocaleDateString('en-GB')}</div>
                    <div class="small text-muted">${d.toLocaleTimeString('en-US', {hour: '2-digit', minute:'2-digit'})}</div>
                `;
                const year = d.getFullYear();
                const month = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                isoDate = `${year}-${month}-${day}`;
            }
            
            newProducts.push({ id: doc.id, ...data, fullDateStr, isoDate });
        });

        allProducts = [...allProducts, ...newProducts];
        filterAndRender();

    } catch (error) {
        console.error("Error loading products:", error);
    } finally {
        isFetching = false;
    }
}

loadProducts();

if (btnLoadMore) {
    btnLoadMore.addEventListener('click', () => {
        const btnText = btnLoadMore.querySelector('span');
        const originalText = btnText.innerText;
        btnText.innerText = "..."; 
        loadProducts(true).then(() => {
             btnText.innerText = originalText;
        });
    });
}

// ==========================================
// 2. Client-Side Filtering
// ==========================================
function filterAndRender() {
    const searchTerm = searchInput.value.toLowerCase().trim();
    const filterValue = statusFilter.value;
    const dateValue = dateFilter.value;
    const warehouseValue = warehouseFilter.value;
    
    const lang = getCurrentLang();
    const t = translations[lang];

    const filtered = allProducts.filter(p => {
        const pName = (p.name || "").toLowerCase();
        const pBarcode = (p.barcode || "").toLowerCase();
        const pSource = (p.source || "").toLowerCase();
        const warehouseName = (t[p.warehouse] || p.warehouse || "").toLowerCase();

        const matchesSearch = pName.includes(searchTerm) || 
                              pBarcode.includes(searchTerm) ||
                              pSource.includes(searchTerm) ||
                              warehouseName.includes(searchTerm);

        let matchesStatus = (filterValue === 'all') || (p.status === filterValue);
        let matchesDate = (!dateValue) || (p.isoDate === dateValue);
        let matchesWarehouse = (warehouseValue === 'all') || (p.warehouse === warehouseValue);
        
        let matchesQuantity = (parseInt(p.quantity) || 0) > 0;
        
        return matchesSearch && matchesStatus && matchesDate && matchesWarehouse && matchesQuantity;
    });
    renderTable(filtered);
}

// ==========================================
// 3. Rendering
// ==========================================
function renderTable(products) {
    const lang = getCurrentLang();
    const t = translations[lang];

    if (products.length === 0) {
        const noDataMsg = t["no_data"] || (lang === 'ar' ? 'لا توجد بيانات' : 'No data'); 
        tableBody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">${noDataMsg}</td></tr>`;
        return;
    }

    const rowsHTML = products.map(product => {
        const lowStockLimit = localStorage.getItem('lowStockLimit') || 5; 
        const lowStockClass = product.quantity < lowStockLimit ? 'table-warning' : '';
        
        let displayStatus = product.status;
        let badgeColor = 'bg-secondary'; 

        if (product.status === 'new' || product.status === '' || product.status === '') {
            displayStatus = t['new'] || "جديد"; 
            badgeColor = 'bg-info';
        } else if (product.status === 'used' || product.status === '') {
            displayStatus = t['used'] || "مستخدم"; 
            badgeColor = 'bg-warning text-dark';
        } else {
            displayStatus = t[product.status] || product.status;
        }

        const displaySource = t[product.source] || product.source || '-';
        const warehouseName = t[product.warehouse] || product.warehouse || '-';

        const txtDonate = t["btn_donate"] || "تبرع (إخراج)";
        const txtTemp = t["btn_temp"] || "سلفة";
        const txtRestock = t["btn_add_qty"] || "إضافة كمية";
        const txtEdit = t["btn_edit"] || "تعديل";
        const txtOptions = t["btn_options"] || "خيارات";
        const txtDelete = t["btn_yes_delete"] || "حذف";

        return `
            <tr class="${lowStockClass}">
                <td>${product.fullDateStr}</td>
                <td class="fw-bold text-nowrap">${product.name}</td>
                <td><span class="badge bg-light text-dark border text-nowrap">${warehouseName}</span></td>
                <td>${displaySource}</td>
                <td><span class="badge bg-secondary fs-6">${product.quantity}</span></td>
                <td><span class="badge ${badgeColor}">${displayStatus}</span></td>
                
                <td class="action-col">
                    <div class="dropdown">
                        <button class="btn btn-light border btn-sm dropdown-toggle shadow-sm" type="button" data-bs-toggle="dropdown" aria-expanded="false">
                            <i class="bi bi-three-dots-vertical"></i> <span class="d-none d-md-inline ms-1">${txtOptions}</span>
                        </button>
                        <ul class="dropdown-menu dropdown-menu-end shadow p-2" style="min-width: 220px;">
                            <li>
                                <button class="dropdown-item donate-btn rounded mb-2 d-flex align-items-center gap-2 fw-bold" 
                                    style="background-color: #d1e7dd; color: #0f5132;"
                                    data-id="${product.id}" 
                                    data-name="${product.name}" 
                                    data-qty="${product.quantity}" 
                                    data-status="${product.status}" 
                                    data-warehouse="${product.warehouse}"
                                    data-source="${product.source || ''}">
                                    <i class="bi bi-gift-fill fs-5"></i>
                                    <span>${txtDonate}</span>
                                </button>
                            </li>
                            <li>
                                <button class="dropdown-item temp-btn rounded mb-2 d-flex align-items-center gap-2 fw-bold"
                                    style="background-color: #fff3cd; color: #664d03;"
                                    data-id="${product.id}" 
                                    data-name="${product.name}" 
                                    data-qty="${product.quantity}" 
                                    data-status="${product.status}"
                                    data-source="${product.source || ''}"> <i class="bi bi-clock-history fs-5"></i>
                                    <span>${txtTemp}</span>
                                </button>
                            </li>
                            <li><hr class="dropdown-divider"></li>
                            <li>
                                <button class="dropdown-item restock-btn d-flex align-items-center gap-2" 
                                    data-id="${product.id}" data-name="${product.name}" data-qty="${product.quantity}">
                                    <i class="bi bi-plus-lg text-primary"></i> ${txtRestock}
                                </button>
                            </li>
                            <li>
                                <button class="dropdown-item edit-btn d-flex align-items-center gap-2" 
                                    data-id="${product.id}" 
                                    data-name="${product.name}" 
                                    data-qty="${product.quantity}" 
                                    data-status="${product.status}"
                                    data-warehouse="${product.warehouse}">
                                    <i class="bi bi-pencil text-warning"></i> ${txtEdit}
                                </button>
                            </li>
                            <li>
                                <button class="dropdown-item delete-btn d-flex align-items-center gap-2 text-danger" 
                                    data-id="${product.id}" data-name="${product.name}">
                                    <i class="bi bi-trash"></i> ${txtDelete}
                                </button>
                            </li>
                        </ul>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    tableBody.innerHTML = rowsHTML;
}

// ==========================================
// 4. Event Delegation
// ==========================================
tableBody.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    const id = btn.dataset.id;
    const name = btn.dataset.name;
    const qty = parseInt(btn.dataset.qty) || 0;
    const status = btn.dataset.status;
    const warehouse = btn.dataset.warehouse;
    const source = btn.dataset.source;

    if (btn.classList.contains('donate-btn')) {
        const productData = { id, name, currentQty: qty, status, warehouse, source };
        showDonateModal(productData);
    }
    else if (btn.classList.contains('temp-btn')) {
        const productData = { id, name, currentQty: qty, status, source }; 
        handleTempLoan(productData);
    }
    else if (btn.classList.contains('edit-btn')) {
        const productData = { id, name, qty, status, warehouse };
        handleEdit(productData);
    }
    else if (btn.classList.contains('restock-btn')) {
        handleRestock(id, name, qty);
    }
    else if (btn.classList.contains('delete-btn')) {
        handleDelete(id, name);
    }
});

searchInput.addEventListener('input', filterAndRender);
statusFilter.addEventListener('change', filterAndRender);
dateFilter.addEventListener('change', filterAndRender);
warehouseFilter.addEventListener('change', filterAndRender);


// ==========================================
// Helper Functions
// ==========================================

function updateLocalProduct(id, newFields) {
    const index = allProducts.findIndex(p => p.id === id);
    if (index !== -1) {
        allProducts[index] = { ...allProducts[index], ...newFields };
        filterAndRender();
    }
}

function removeLocalProduct(id) {
    allProducts = allProducts.filter(p => p.id !== id);
    filterAndRender();
}


// ------------------------------------------
// 1. Donate Modal (تبرع: إخراج نهائي)
// ------------------------------------------
const showDonateModal = async (productData, defaultValues = {}) => {
    const lang = getCurrentLang();
    const t = translations[lang];
    
    const { id, name, currentQty, status, warehouse, source } = productData;
    const defQty = defaultValues.qty || 1;
    const defRecipient = defaultValues.recipient || "";
    const defParticipants = defaultValues.participants || [];

    let participantsHTML = `<div id="donate-participant-list-container" class="border rounded participant-list-container" style="max-height: 150px; overflow-y: auto;">`;
    try {
        const partsRef = collection(db, "participant_names");
        const qParts = query(partsRef, orderBy("name"));
        const partsSnapshot = await getDocs(qParts);
        
        if (partsSnapshot.empty) {
            const noPartsMsg = lang === 'ar' ? "لا يوجد مشاركين" : "No participants";
            participantsHTML += `<div class="text-muted small text-center p-3">${noPartsMsg}</div>`;
        }

        partsSnapshot.forEach((doc) => {
            const pName = doc.data().name;
            const isChecked = defParticipants.includes(pName) ? 'checked' : '';
            participantsHTML += `
                <div class="d-flex align-items-center border-bottom px-2 py-2" 
                     style="cursor: pointer; direction: rtl; gap: 8px;" 
                     onclick="const cb = this.querySelector('input'); cb.checked = !cb.checked;">
                    <input type="checkbox" class="form-check-input m-0 donate-participant-checkbox" value="${pName}" ${isChecked} 
                           style="cursor: pointer;" onclick="event.stopPropagation()">
                    <span class="flex-grow-1 user-select-none text-end fs-6">${pName}</span>
                </div>`;
        });
    } catch (err) { console.error(err); }
    participantsHTML += `</div>`;

    const { value: result } = await Swal.fire({
        title: `<span class="fs-5">${t["title_donate"] || "إخراج مواد"}: ${name}</span>`,
        html: `
            <div class="text-end mb-3">
                <label class="fw-bold mb-1 small">${t["lbl_qty"] || "الكمية"} (Max: ${currentQty})</label>
                <input id="swal-qty" type="number" class="form-control" min="1" max="${currentQty}" value="${defQty}">
            </div>
            <div class="text-end mb-3">
                <label class="fw-bold mb-1 small">${t["lbl_recipient"] || "المستفيد"}</label>
                <input id="swal-recipient" type="text" class="form-control" placeholder="${t["ph_recipient"] || "اسم الجهة المستفيدة..."}" value="${defRecipient}">
            </div>
            <div class="text-end mb-3">
                <div class="d-flex justify-content-between align-items-center mb-1">
                    <label class="fw-bold mb-0 small">${t["lbl_participants"] || "المشاركون"}</label>
                    <button type="button" class="btn btn-sm btn-outline-primary py-0 px-2" onclick="document.getElementById('new-donate-participant-div').classList.toggle('d-none')">
                        <i class="bi bi-plus-lg"></i>
                    </button>
                </div>
                <div id="new-donate-participant-div" class="d-none d-flex gap-1 mb-2">
                     <input type="text" id="new-donate-participant-input" class="form-control form-control-sm" placeholder="اسم جديد / ناوی نوێ...">
                     <button type="button" class="btn btn-sm btn-success px-3" onclick="window.addTempOption('participant_names', 'new-donate-participant-input', 'donate-participant-list-container', 'donate-participant-checkbox')">
                         <i class="bi bi-check-lg"></i>
                     </button>
                </div>
                ${participantsHTML}
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: t["btn_donate_confirm"] || "تأكيد الإخراج",
        cancelButtonText: t["btn_cancel"] || "إلغاء",
        focusConfirm: false,
        preConfirm: () => {
            const qty = document.getElementById('swal-qty').value;
            const recipient = document.getElementById('swal-recipient').value;
            const participants = Array.from(document.querySelectorAll('.donate-participant-checkbox:checked')).map(cb => cb.value);

            if (!qty || qty <= 0 || qty > currentQty) { 
                Swal.showValidationMessage(`الكمية غير صالحة (1-${currentQty})`);
                return false;
            }
            if (!recipient) { 
                Swal.showValidationMessage(t["req_recipient"] || "يرجى إدخال اسم المستفيد");
                return false; 
            }
            
            return { qty: parseInt(qty), recipient, participants };
        }
    });

    if (result) {
        try {
            await updateDoc(doc(db, "products", id), { quantity: currentQty - result.qty });
            await addDoc(collection(db, "transactions"), {
                productId: id, 
                productName: name, 
                quantity: result.qty,
                recipient: result.recipient, 
                participants: result.participants,
                status: status, 
                warehouse: warehouse || "warehouse_1", 
                source: source || "", 
                type: 'donation', 
                date: Timestamp.now()
            });
            updateLocalProduct(id, { quantity: currentQty - result.qty });
            Swal.fire(t["swal_success"] || 'تم!', t["msg_donated"] || 'تم تسجيل العملية بنجاح', 'success');
        } catch (error) { 
            Swal.fire(t["swal_error"], error.message, 'error');
        }
    }
};

// ------------------------------------------
// 2. Temp Loan Modal (سلفة: إعارة)
// ------------------------------------------
const handleTempLoan = async (productData, defaultValues = {}) => {
    const lang = getCurrentLang();
    const t = translations[lang];
    const { id, name, currentQty, source } = productData;

    const defBeneficiary = defaultValues.beneficiary || "";
    const defPhone = defaultValues.phone || "";
    const defNationalId = defaultValues.nationalId || "";
    const defAddress = defaultValues.address || "";
    const defReferrer = defaultValues.referrer || ""; 
    const defAuthorized = defaultValues.authorizedBy || "";
    
    const selectedReferrers = defReferrer ? defReferrer.split(',').map(s => s.trim()) : [];
    const selectedAuths = defAuthorized ? defAuthorized.split(',').map(s => s.trim()) : [];

    let authListHTML = `<div id="auth-list-container" class="border rounded participant-list-container" style="max-height: 150px; overflow-y: auto;">`;
    try {
        const snapshot = await getDocs(query(collection(db, "participant_names"), orderBy("name")));
        snapshot.forEach(doc => { 
            const pName = doc.data().name;
            const isChecked = selectedAuths.includes(pName) ? 'checked' : '';
            authListHTML += `
                <div class="d-flex align-items-center border-bottom px-2 py-2" 
                     style="cursor: pointer; direction: rtl; gap: 8px;" 
                     onclick="const cb = this.querySelector('input'); cb.checked = !cb.checked;">
                    <input type="checkbox" class="form-check-input m-0 auth-checkbox" value="${pName}" ${isChecked} 
                           style="cursor: pointer;" onclick="event.stopPropagation()">
                    <span class="flex-grow-1 user-select-none text-end fs-6">${pName}</span>
                </div>`;
        });
    } catch (e) { console.error(e); }
    authListHTML += `</div>`;

    let referrerListHTML = `<div id="referrer-list-container" class="border rounded participant-list-container" style="max-height: 150px; overflow-y: auto;">`;
    try {
        const refSnapshot = await getDocs(query(collection(db, "referrer_names"), orderBy("name")));
        refSnapshot.forEach(doc => {
            const rName = doc.data().name;
            const isChecked = selectedReferrers.includes(rName) ? 'checked' : '';
            referrerListHTML += `
                <div class="d-flex align-items-center border-bottom px-2 py-2" 
                     style="cursor: pointer; direction: rtl; gap: 8px;" 
                     onclick="const cb = this.querySelector('input'); cb.checked = !cb.checked;">
                    <input type="checkbox" class="form-check-input m-0 referrer-checkbox" value="${rName}" ${isChecked} 
                           style="cursor: pointer;" onclick="event.stopPropagation()">
                    <span class="flex-grow-1 user-select-none text-end fs-6">${rName}</span>
                </div>`;
        });
    } catch (e) { console.error(e); }
    referrerListHTML += `</div>`;

    const { value: formValues } = await Swal.fire({
        title: `${t["temp_title"] || "سلفة مؤقتة"}: ${name}`,
        html: `
            <div class="text-end mb-2">
                <label class="fw-bold small">${t["lbl_full_name"] || "الاسم الكامل"}</label>
                <input id="swal-fullname" class="form-control form-control-sm" value="${defBeneficiary}">
            </div>
            <div class="row g-2">
                <div class="col-6 text-end mb-2">
                    <label class="fw-bold small">${t["lbl_phone"] || "رقم الهاتف"}</label>
                    <input id="swal-phone" type="number" class="form-control form-control-sm" value="${defPhone}">
                </div>
                <div class="col-6 text-end mb-2">
                    <label class="fw-bold small">${t["lbl_national_id"] || "رقم الهوية"}</label>
                    <input id="swal-national-id" class="form-control form-control-sm" value="${defNationalId}">
                </div>
            </div>
            <div class="text-end mb-2">
                <label class="fw-bold small">${t["lbl_address"] || "العنوان"}</label>
                <input id="swal-address" class="form-control form-control-sm" value="${defAddress}">
            </div>

            <div class="text-end mb-2">
                <div class="d-flex justify-content-between align-items-center mb-1">
                    <label class="fw-bold small">${t["lbl_referrer"] || "من طرف من؟"}</label>
                    <button type="button" class="btn btn-sm btn-outline-primary py-0 px-2" onclick="document.getElementById('new-referrer-div').classList.toggle('d-none')">
                        <i class="bi bi-plus-lg"></i>
                    </button>
                </div>
                <div id="new-referrer-div" class="d-none d-flex gap-1 mb-2">
                     <input type="text" id="new-referrer-input" class="form-control form-control-sm" placeholder="اسم جديد / ناوی نوێ...">
                     <button type="button" class="btn btn-sm btn-success px-3" onclick="window.addTempOption('referrer_names', 'new-referrer-input', 'referrer-list-container', 'referrer-checkbox')">
                         <i class="bi bi-check-lg"></i>
                     </button>
                </div>
                ${referrerListHTML}
            </div>
            
            <div class="text-end mb-2">
                <div class="d-flex justify-content-between align-items-center mb-1">
                    <label class="fw-bold small">${t["lbl_authorized"] || "المرخص"}</label>
                    <button type="button" class="btn btn-sm btn-outline-primary py-0 px-2" onclick="document.getElementById('new-auth-div').classList.toggle('d-none')">
                        <i class="bi bi-plus-lg"></i>
                    </button>
                </div>
                <div id="new-auth-div" class="d-none d-flex gap-1 mb-2">
                     <input type="text" id="new-auth-input" class="form-control form-control-sm" placeholder="اسم جديد / ناوی نوێ...">
                     <button type="button" class="btn btn-sm btn-success px-3" onclick="window.addTempOption('participant_names', 'new-auth-input', 'auth-list-container', 'auth-checkbox')">
                         <i class="bi bi-check-lg"></i>
                     </button>
                </div>
                ${authListHTML}
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: t["btn_confirm"] || "تأكيد",
        cancelButtonText: t["btn_cancel"] || "إلغاء",
        preConfirm: () => {
            const selectedAuths = Array.from(document.querySelectorAll('.auth-checkbox:checked')).map(cb => cb.value).join(', ');
            const selectedReferrers = Array.from(document.querySelectorAll('.referrer-checkbox:checked')).map(cb => cb.value).join(', ');
            return {
                beneficiary: document.getElementById('swal-fullname').value,
                phone: document.getElementById('swal-phone').value,
                authorizedBy: selectedAuths, 
                address: document.getElementById('swal-address').value,
                nationalId: document.getElementById('swal-national-id').value,
                referrer: selectedReferrers
            };
        }
    });

    if (formValues) {
        if (!formValues.beneficiary || !formValues.phone || !formValues.authorizedBy) {
            Swal.fire(t["swal_error"], t["fill_required"] || "يرجى ملء الحقول المطلوبة", 'warning');
            return;
        }

        if (currentQty > 0) {
            try {
                const nextMonth = new Date();
                nextMonth.setMonth(nextMonth.getMonth() + 1);

                await updateDoc(doc(db, "products", id), { quantity: currentQty - 1 });
                await addDoc(collection(db, "transactions"), {
                    productId: id, productName: name, quantity: 1, type: 'temporary', loanStatus: 'active',
                    dueDate: Timestamp.fromDate(nextMonth), ...formValues, date: Timestamp.now(),
                    source: source || "" 
                });
                updateLocalProduct(id, { quantity: currentQty - 1 });
                Swal.fire(t["swal_success"], t["msg_saved"], 'success');
            } catch (error) { Swal.fire(t["swal_error"], error.message, 'error');
            }
        } else { Swal.fire(t["swal_error"], "الكمية غير متوفرة", 'error');
        }
    }
};

// ------------------------------------------
// 3. Restock
// ------------------------------------------
const handleRestock = async (id, name, currentQty) => {
    const lang = getCurrentLang();
    const t = translations[lang];
    const { value: addQty } = await Swal.fire({
        title: `${t["restock_title"] || "إعادة تعبئة"}: ${name}`,
        input: 'number',
        inputAttributes: { min: 1 },
        showCancelButton: true,
        confirmButtonText: t["btn_add"] || "إضافة",
        cancelButtonText: t["btn_cancel"] || "إلغاء"
    });
    if (addQty) {
        try {
            const added = parseInt(addQty);
            await updateDoc(doc(db, "products", id), { quantity: currentQty + added, lastUpdated: Timestamp.now() });
            updateLocalProduct(id, { quantity: currentQty + added });
            const msgTemplate = t["msg_restocked"] || `تم إضافة ${addQty} بنجاح.`;
            const msg = msgTemplate.replace('[qty]', addQty);
            Swal.fire(t["swal_success"], msg, 'success');
        } catch (error) { Swal.fire(t["swal_error"], error.message, 'error'); }
    }
};

// ------------------------------------------
// 4. Delete
// ------------------------------------------
const handleDelete = async (id, name) => {
    const lang = getCurrentLang();
    const t = translations[lang];
    const result = await Swal.fire({
        title: t["delete_confirm_title"] || "حذف المادة",
        text: name,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: t["btn_yes_delete"] || "نعم، احذف",
        cancelButtonText: t["btn_cancel"] || "إلغاء"
    });
    if (result.isConfirmed) {
        try {
            await deleteDoc(doc(db, "products", id));
            removeLocalProduct(id);
            Swal.fire(t["swal_success"], '', 'success');
        } catch (error) { Swal.fire(t["swal_error"], '', 'error'); }
    }
};

// ------------------------------------------
// 5. Edit
// ------------------------------------------
const handleEdit = async ({ id, name, qty, status, warehouse }) => {
    const lang = getCurrentLang();
    const t = translations[lang];
    
    const wh1Checked = warehouse === 'warehouse_1' ? 'checked' : '';
    const wh2Checked = warehouse === 'warehouse_2' ? 'checked' : '';
    const warehouseListHTML = `
        <div class="border rounded overflow-hidden mb-2">
            <label class="d-flex justify-content-between align-items-center p-3 border-bottom bg-white" style="cursor: pointer;">
                <span class="fw-bold text-dark">${t["warehouse_1"] || "المخزن 1"}</span>
                <input type="radio" name="swal-edit-warehouse" value="warehouse_1" class="form-check-input m-0" ${wh1Checked} style="width: 1.2em; height: 1.2em;">
            </label>
            <label class="d-flex justify-content-between align-items-center p-3 bg-white" style="cursor: pointer;">
                <span class="fw-bold text-dark">${t["warehouse_2"] || "المخزن 2"}</span>
                <input type="radio" name="swal-edit-warehouse" value="warehouse_2" class="form-check-input m-0" ${wh2Checked} style="width: 1.2em; height: 1.2em;">
            </label>
        </div>
    `;

    const { value: formValues } = await Swal.fire({
        title: t["edit_title"] || "تعديل",
        html: `
            <div class="text-end">
                <label class="small fw-bold mb-1">${t["lbl_name"]}</label>
                <input id="swal-input-name" class="form-control mb-3" value="${name}">
                
                <label class="small fw-bold mb-1">${t["lbl_qty"]}</label>
                <input id="swal-input-qty" type="number" class="form-control mb-3" value="${qty}">
                
                <label class="small fw-bold mb-1">${t["lbl_status"]}</label>
                <select id="swal-input-status" class="form-select mb-3">
                    <option value="new" ${status === 'new' ? 'selected' : ''}>${t["opt_new"] || "جديد"}</option>
                    <option value="used" ${status === 'used' ? 'selected' : ''}>${t["opt_used"] || "مستخدم"}</option>
                </select>

                <label class="small fw-bold mb-1">${t["lbl_warehouse"] || "المخزن"}</label>
                ${warehouseListHTML}
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: t["btn_save"] || "حفظ",
        cancelButtonText: t["btn_cancel"] || "إلغاء",
        preConfirm: () => {
            const selectedWarehouse = document.querySelector('input[name="swal-edit-warehouse"]:checked');
            return {
                name: document.getElementById('swal-input-name').value,
                quantity: document.getElementById('swal-input-qty').value,
                status: document.getElementById('swal-input-status').value,
                warehouse: selectedWarehouse ? selectedWarehouse.value : null 
            };
        }
    });

    if (formValues) {
        try {
            await updateDoc(doc(db, "products", id), {
                name: formValues.name,
                quantity: parseInt(formValues.quantity),
                status: formValues.status,
                warehouse: formValues.warehouse, 
                lastUpdated: Timestamp.now()
            });
            updateLocalProduct(id, { 
                name: formValues.name,
                quantity: parseInt(formValues.quantity),
                status: formValues.status,
                warehouse: formValues.warehouse
            });
            Swal.fire(t["swal_success"], t["msg_saved"], 'success');
        } catch (error) { Swal.fire(t["swal_error"], error.message, 'error'); }
    }
};

// ==========================================
// 6. PDF Export
// ==========================================
window.exportToPDF = function() {
    const element = document.getElementById('inventoryTableContainer');
    const opt = {
        margin:       0.3,
        filename:     'Warehouse_Inventory.pdf',
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2 },
        jsPDF:        { unit: 'in', format: 'a4', orientation: 'landscape' }
    };
    document.querySelectorAll('.action-col').forEach(el => el.style.display = 'none');
    html2pdf().set(opt).from(element).save().then(() => {
         document.querySelectorAll('.action-col').forEach(el => el.style.display = '');
    });
};