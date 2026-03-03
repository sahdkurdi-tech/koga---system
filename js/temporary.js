// js/temporary.js
import { db } from './firebase-config.js';
import { 
    collection, 
    onSnapshot, 
    query, 
    where, 
    orderBy, 
    doc, 
    updateDoc, 
    increment, 
    Timestamp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import translations from './translations.js'; 

const activeLoansBody = document.getElementById('activeLoansBody');
const returnedLoansBody = document.getElementById('returnedLoansBody');
const showMoreBtn = document.getElementById('showMoreBtn');
const searchInput = document.getElementById('searchTemp');

let allLoans = [];
let historyModal = null;
let returnedRowsLimit = 10;

function getCurrentLang() {
    return localStorage.getItem('appLang') || 'ar';
}

// تحميل بيانات السلف
const q = query(collection(db, "transactions"), where("type", "==", "temporary"), orderBy("date", "desc"));
onSnapshot(q, (snapshot) => {
    allLoans = [];
    
    snapshot.forEach((doc) => {
        const data = doc.data();
        let dateStr = '-';
        let dueDateStr = '-';
        let isExpired = false;
        let daysRemaining = 0;
        let progressPercent = 0;
        let progressColor = 'bg-success';
        
        let dateMillis = '';
        let dueDateMillis = '';

        const today = new Date();
        today.setHours(0, 0, 0, 0); // تصفير الوقت للمقارنة

        let startDateObj = null;
        if (data.date) {
            startDateObj = data.date.toDate();
            startDateObj.setHours(0, 0, 0, 0);
            
            dateStr = startDateObj.toLocaleDateString('en-GB');
            dateMillis = startDateObj.getTime();
        }

        if (data.dueDate) {
            const dueDateObj = data.dueDate.toDate();
            dueDateObj.setHours(0, 0, 0, 0);
            
            dueDateStr = dueDateObj.toLocaleDateString('en-GB');
            dueDateMillis = dueDateObj.getTime();

            // حساب الأيام المتبقية
            let countFromDate = today;
            if (startDateObj && today < startDateObj) {
                countFromDate = startDateObj;
            }

            const timeDiff = dueDateObj.getTime() - countFromDate.getTime();
            daysRemaining = Math.ceil(timeDiff / (1000 * 3600 * 24));
            
            let totalDuration = 30;
            if (startDateObj) {
                const totalDiff = dueDateObj.getTime() - startDateObj.getTime();
                totalDuration = Math.ceil(totalDiff / (1000 * 3600 * 24));
            }
            if(totalDuration <= 0) totalDuration = 1;

            let daysPassed = 0;
            if (today >= startDateObj) {
                 const passedDiff = today.getTime() - startDateObj.getTime();
                 daysPassed = Math.ceil(passedDiff / (1000 * 3600 * 24));
            }

            progressPercent = (daysPassed / totalDuration) * 100;

            if (daysRemaining < 0 && data.loanStatus === 'active') {
                isExpired = true;
                progressPercent = 100;
                progressColor = 'bg-danger'; 
            } else if (daysRemaining <= 3 && data.loanStatus === 'active') {
                progressColor = 'bg-warning';
            } else {
                progressColor = 'bg-success';
            }
        }

        allLoans.push({ 
            id: doc.id, 
            ...data, 
            dateStr, 
            dueDateStr, 
            isExpired, 
            daysRemaining, 
            progressPercent, 
            progressColor,
            dateMillis,
            dueDateMillis
        });
    });
    
    renderTables(allLoans);
});

function renderTables(loans) {
    activeLoansBody.innerHTML = '';
    returnedLoansBody.innerHTML = '';
    
    const lang = getCurrentLang();
    const t = translations[lang];
    const noData = t["no_data"] || "لا توجد بيانات";
    
    const activeLoans = loans.filter(l => l.loanStatus === 'active');
    const returnedLoansAll = loans.filter(l => l.loanStatus === 'returned');

    // === 1. الجدول النشط ===
    if (activeLoans.length === 0) {
        activeLoansBody.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-3">${noData}</td></tr>`;
    } else {
        activeLoans.forEach(loan => {
            const btnReturnTxt = t["btn_return"] || "إرجاع";
            const btnEditTxt = t["btn_edit_loan"] || "تعديل"; 
            
            let remainingText = "";
            if (loan.isExpired) {
                const daysOver = Math.abs(loan.daysRemaining);
                const template = t["days_overdue"] || `متأخر [days] يوم`;
                remainingText = template.replace('[days]', daysOver);
            } else {
                const template = t["days_remaining"] || `باقي [days] يوم`;
                remainingText = template.replace('[days]', loan.daysRemaining);
            }

            const progressBarHTML = `
                <div class="mt-1" style="width: 100%; height: 6px; background-color: #e9ecef; border-radius: 3px; overflow: hidden;">
                    <div class="${loan.progressColor}" style="width: ${Math.max(0, Math.min(loan.progressPercent, 100))}%; height: 100%;"></div>
                </div>
                <small class="d-block text-muted" style="font-size: 0.75rem;">${remainingText}</small>
            `;

            let statusBadge = `<span class="badge bg-warning text-dark">${t["status_active"] || "نشط"}</span>`;
            if (loan.isExpired) {
                statusBadge = `<span class="badge bg-danger animate__animated animate__pulse animate__infinite">${t["status_expired"] || "منتهية"}</span>`;
            }

            // عرض "من طرف من" (Referrer) بدلاً من المصدر
            const referrerText = loan.referrer || '-';

            const row = `
                <tr class="${loan.isExpired ? 'table-danger border-danger' : ''}">
                    <td>${loan.dateStr}</td>
                    <td class="fw-bold">${loan.productName}</td>
                    <td><span class="badge bg-light text-dark border">${referrerText}</span></td>
                    <td style="cursor: pointer;" class="beneficiary-cell text-primary fw-bold" data-name="${loan.beneficiary}">
                        ${loan.beneficiary} 
                        <i class="bi bi-info-circle ms-1 small text-muted"></i>
                    </td>
                    <td>${loan.phone}</td>
                    <td style="min-width: 140px;">
                        <span class="fw-bold" style="direction: ltr">${loan.dueDateStr}</span>
                        ${progressBarHTML}
                    </td>
                    <td>${loan.authorizedBy}</td>
                    <td>${statusBadge}</td>
                    <td>
                        <div class="d-flex flex-wrap justify-content-center gap-1">
                            <button class="btn btn-sm btn-outline-warning edit-loan-btn" 
                                data-id="${loan.id}" 
                                data-beneficiary="${loan.beneficiary || ''}"
                                data-phone="${loan.phone || ''}"
                                data-date="${loan.dateMillis || ''}"
                                data-duedate="${loan.dueDateMillis || ''}" 
                                title="${btnEditTxt}">
                                <i class="bi bi-pencil-square"></i>
                            </button>
                            <button class="btn btn-sm btn-outline-primary return-btn" data-id="${loan.id}" data-prod="${loan.productId}" data-name="${loan.productName}">
                                <i class="bi bi-arrow-return-right"></i> <span class="d-none d-md-inline">${btnReturnTxt}</span>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
            activeLoansBody.innerHTML += row;
        });
    }

    // === 2. الجدول المرتجع ===
    if (returnedLoansAll.length === 0) {
        returnedLoansBody.innerHTML = `<tr><td colspan="8" class="text-center text-muted py-3">${noData}</td></tr>`;
        showMoreBtn.style.display = 'none';
    } else {
        const returnedLoansToShow = returnedLoansAll.slice(0, returnedRowsLimit);
        returnedLoansToShow.forEach(loan => {
            const returnedTxt = t["status_returned"] || "تم الإرجاع";
            const referrerText = loan.referrer || '-';

            const row = `
                <tr>
                    <td>${loan.dateStr}</td>
                    <td class="fw-bold">${loan.productName}</td>
                    <td><span class="text-muted small">${referrerText}</span></td>
                    <td style="cursor: pointer;" class="beneficiary-cell text-decoration-underline" data-name="${loan.beneficiary}">
                        ${loan.beneficiary}
                    </td>
                    <td>${loan.phone}</td>
                    <td style="direction: ltr">${loan.dueDateStr}</td>
                    <td>${loan.authorizedBy}</td>
                    <td><span class="badge bg-success">${returnedTxt}</span></td>
                </tr>
            `;
            returnedLoansBody.innerHTML += row;
        });

        if (returnedLoansAll.length > returnedRowsLimit) {
            showMoreBtn.style.display = 'inline-block';
            const moreText = t["btn_show_more"] || "عرض المزيد";
            showMoreBtn.innerHTML = `<i class="bi bi-chevron-down"></i> ${moreText}`;
        } else {
            showMoreBtn.style.display = 'none';
        }
    }

    attachEventListeners();
}

function attachEventListeners() {
    const lang = getCurrentLang();
    const t = translations[lang];

    if (!historyModal) {
        const modalEl = document.getElementById('historyModal');
        if (modalEl) historyModal = new bootstrap.Modal(modalEl);
    }

    document.querySelectorAll('.beneficiary-cell').forEach(cell => {
        cell.addEventListener('click', () => {
            const name = cell.dataset.name;
            showBeneficiaryHistory(name);
        });
    });

    document.querySelectorAll('.return-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const transId = btn.dataset.id;
            const prodId = btn.dataset.prod;
            const prodName = btn.dataset.name;

            const confirmTitle = t["confirm_return"] || "تأكيد الإرجاع";
            const result = await Swal.fire({
                title: t["btn_return"],
                text: `${confirmTitle} (${prodName})`,
                icon: 'question',
                showCancelButton: true,
                confirmButtonText: t["btn_confirm"] || "تأكيد",
                cancelButtonText: t["btn_cancel"] || "إلغاء"
            });

            if (result.isConfirmed) {
                try {
                    await updateDoc(doc(db, "transactions", transId), {
                        loanStatus: 'returned',
                        returnDate: Timestamp.now()
                    });
                    await updateDoc(doc(db, "products", prodId), {
                        quantity: increment(1)
                    });
                    Swal.fire(t["swal_success"], t["msg_returned"], 'success');
                } catch (error) {
                    console.error(error);
                }
            }
        });
    });

    document.querySelectorAll('.edit-loan-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const transId = btn.dataset.id;
            const currentName = btn.dataset.beneficiary;
            const currentPhone = btn.dataset.phone;
            
            let dateVal = "";
            if (btn.dataset.date) {
                dateVal = new Date(parseInt(btn.dataset.date)).toISOString().split('T')[0];
            }
            
            let dueDateVal = "";
            if (btn.dataset.duedate) {
                dueDateVal = new Date(parseInt(btn.dataset.duedate)).toISOString().split('T')[0];
            }

            const { value: formValues } = await Swal.fire({
                title: t["edit_loan_title"] || "تعديل السلفة",
                html: `
                    <div class="text-end">
                        <label class="small fw-bold mb-1">${t["th_beneficiary"]}</label>
                        <input id="swal-edit-name" class="form-control mb-2" value="${currentName}">

                        <label class="small fw-bold mb-1">${t["th_phone"]}</label>
                        <input id="swal-edit-phone" type="number" class="form-control mb-2" value="${currentPhone}">

                        <div class="row g-2">
                            <div class="col-6">
                                <label class="small fw-bold mb-1">${t["th_date"]}</label>
                                <input id="swal-edit-date" type="date" class="form-control" value="${dateVal}">
                            </div>
                            <div class="col-6">
                                <label class="small fw-bold mb-1">${t["th_due_date"]}</label>
                                <input id="swal-edit-duedate" type="date" class="form-control" value="${dueDateVal}">
                            </div>
                        </div>
                    </div>
                `,
                showCancelButton: true,
                confirmButtonText: t["btn_save"] || "حفظ",
                cancelButtonText: t["btn_cancel"] || "إلغاء",
                preConfirm: () => {
                    const name = document.getElementById('swal-edit-name').value;
                    const phone = document.getElementById('swal-edit-phone').value;
                    const date = document.getElementById('swal-edit-date').value;
                    const dueDate = document.getElementById('swal-edit-duedate').value;

                    if (!name || !phone || !date || !dueDate) {
                        Swal.showValidationMessage(t["fill_required"] || "يرجى ملء جميع الحقول");
                        return false;
                    }
                    return { name, phone, date, dueDate };
                }
            });

            if (formValues) {
                try {
                    await updateDoc(doc(db, "transactions", transId), {
                        beneficiary: formValues.name,
                        phone: formValues.phone,
                        date: Timestamp.fromDate(new Date(formValues.date)),
                        dueDate: Timestamp.fromDate(new Date(formValues.dueDate))
                    });
                    Swal.fire(t["swal_success"], t["msg_edited"] || "تم التعديل بنجاح", 'success');
                } catch (error) {
                    console.error(error);
                    Swal.fire(t["swal_error"], error.message, 'error');
                }
            }
        });
    });
}

showMoreBtn.addEventListener('click', () => {
    returnedRowsLimit += 10;
    renderTables(allLoans);
});

function showBeneficiaryHistory(name) {
    const lang = getCurrentLang();
    const t = translations[lang];

    const userLoans = allLoans.filter(l => l.beneficiary === name);

    const total = userLoans.length;
    const active = userLoans.filter(l => l.loanStatus === 'active').length;
    const returned = userLoans.filter(l => l.loanStatus === 'returned').length;
    const expired = userLoans.filter(l => l.isExpired).length;

    document.getElementById('historyModalTitle').innerText = `${t["history_modal_title"]}: ${name}`;
    document.getElementById('histTotal').innerText = total;
    document.getElementById('histActive').innerText = active;
    document.getElementById('histReturned').innerText = returned;
    document.getElementById('histExpired').innerText = expired;

    const histBody = document.getElementById('historyTableBody');
    histBody.innerHTML = '';

    if (userLoans.length === 0) {
        histBody.innerHTML = `<tr><td colspan="4" class="text-muted"> ${t["no_data"]} </td></tr>`;
    } else {
        userLoans.sort((a, b) => b.date.toMillis() - a.date.toMillis());
        userLoans.forEach(loan => {
            let statusBadge = '';
            if (loan.loanStatus === 'returned') {
                statusBadge = `<span class="badge bg-success">${t["status_returned"]}</span>`;
            } else if (loan.isExpired) {
                statusBadge = `<span class="badge bg-danger">${t["status_expired"]}</span>`;
            } else {
                statusBadge = `<span class="badge bg-warning text-dark">${t["status_active"]}</span>`;
            }

            const row = `
                <tr>
                    <td>${loan.dateStr}</td>
                    <td class="fw-bold">${loan.productName}</td>
                    <td>${statusBadge}</td>
                    <td class="small text-muted" style="direction: ltr">${loan.dueDateStr}</td>
                </tr>
            `;
            histBody.innerHTML += row;
        });
    }
    if (historyModal) historyModal.show();
}

searchInput.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    const filtered = allLoans.filter(l => 
        (l.beneficiary && l.beneficiary.toLowerCase().includes(term)) ||
        (l.phone && l.phone.includes(term)) ||
        (l.productName.toLowerCase().includes(term))
    );
    renderTables(filtered);
});