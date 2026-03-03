import { db } from './firebase-config.js';
import { 
    collection, 
    onSnapshot, 
    query, 
    where, 
    orderBy, 
    Timestamp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import translations from './translations.js'; 

const tableBody = document.getElementById('recordsTableBody');
const searchInput = document.getElementById('searchRecord');
const warehouseFilter = document.getElementById('warehouseFilter');
const statusFilter = document.getElementById('statusFilter');
const sourceFilter = document.getElementById('sourceFilter');
const participantFilter = document.getElementById('participantFilter');
const selectionStats = document.getElementById('selectionStats');

const startDateInput = document.getElementById('startDate');
const endDateInput = document.getElementById('endDate');
const filterBtn = document.getElementById('filterBtn');
const resetBtn = document.getElementById('resetBtn');
const totalTransElem = document.getElementById('totalTransactions');
const totalItemsElem = document.getElementById('totalItems');
const lastTimeElem = document.getElementById('lastTransactionTime');
const loadMoreContainer = document.getElementById('loadMoreContainer');
const btnLoadMore = document.getElementById('btnLoadMore');

let allRecords = [];
let unsubscribe = null;
const PAGE_SIZE = 25;
let isFetching = false;

function getCurrentLang() {
    return localStorage.getItem('appLang') || 'ar';
}

function loadRecords(start = null, end = null, isNextPage = false) {
    if (isFetching) return;
    if (!isNextPage) {
        if (unsubscribe) unsubscribe();
        isFetching = true;
    }

    const recordsRef = collection(db, "transactions");
    let q;
    let constraints = [where("type", "==", "donation")];

    if (start && end) {
        const startDate = new Date(start);
        startDate.setHours(0, 0, 0);
        const endDate = new Date(end);
        endDate.setHours(23, 59, 59);
        constraints.push(where("date", ">=", Timestamp.fromDate(startDate)));
        constraints.push(where("date", "<=", Timestamp.fromDate(endDate)));
    }

    constraints.push(orderBy("date", "desc"));
    
    q = query(recordsRef, ...constraints);
    unsubscribe = onSnapshot(q, (snapshot) => {
        allRecords = [];
        tableBody.innerHTML = '';
        
        const lang = getCurrentLang();
        const t = translations[lang];

        if (snapshot.empty) {
            const msg = t["no_trans"] || "لا توجد حركات";
            tableBody.innerHTML = `<tr><td colspan="9" class="text-center py-4 text-muted">${msg}</td></tr>`;
            updateSummary([]);
            populateSourceFilter([]); 
            populateParticipantFilter([]);
            selectionStats.innerHTML = '';
            isFetching = false;
            return;
        }

        snapshot.forEach((doc) => {
            const data = doc.data();
            let dateStr = '-', timeStr = '-', dateObj = null;
            
            if (data.date) {
                dateObj = data.date.toDate();
                dateStr = dateObj.toLocaleDateString('en-GB'); 
                timeStr = dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
            }

            allRecords.push({
                id: doc.id,
                ...data, 
                dateStr,
                timeStr,
                rawDate: dateObj 
            });
        });

        populateSourceFilter(allRecords);
        populateParticipantFilter(allRecords);

        filterRecords();
        updateSummary(allRecords);
        isFetching = false;
    }, (error) => {
        console.error("Error:", error);
        isFetching = false;
    });
}

function populateSourceFilter(records) {
    const lang = getCurrentLang();
    const t = translations[lang];
    const currentSelection = sourceFilter.value;
    const sources = [...new Set(records.map(r => r.source).filter(s => s && s.trim() !== ""))].sort();
    const defaultText = t["opt_all_sources"] || "كل المصادر";
    sourceFilter.innerHTML = `<option value="all">${defaultText}</option>`;
    sources.forEach(src => {
        const option = document.createElement('option');
        option.value = src;
        option.textContent = src;
        sourceFilter.appendChild(option);
    });
    if (sources.includes(currentSelection)) {
        sourceFilter.value = currentSelection;
    }
}

function populateParticipantFilter(records) {
    const lang = getCurrentLang();
    const t = translations[lang];
    const currentSelection = participantFilter.value;
    let allParticipants = new Set();
    records.forEach(r => {
        if (Array.isArray(r.participants)) {
            r.participants.forEach(p => { if(p) allParticipants.add(p.trim()); });
        } else if (r.participants) {
            allParticipants.add(r.participants.trim());
        }
    });
    const participants = [...allParticipants].sort();

    const defaultText = t["opt_all_participants"] || "كل المستفيدين";
    participantFilter.innerHTML = `<option value="all">${defaultText}</option>`;
    participants.forEach(part => {
        const option = document.createElement('option');
        option.value = part;
        option.textContent = part;
        participantFilter.appendChild(option);
    });
    if (participants.includes(currentSelection)) {
        participantFilter.value = currentSelection;
    }
}

function filterRecords() {
    const term = searchInput.value.toLowerCase().trim();
    const warehouseValue = warehouseFilter.value;
    const statusValue = statusFilter.value;
    const sourceValue = sourceFilter.value;
    const participantValue = participantFilter.value;

    const filtered = allRecords.filter(r => {
        let participantsStr = "";
        if(Array.isArray(r.participants)) participantsStr = r.participants.join(' ').toLowerCase();
        else participantsStr = (r.participants || "").toLowerCase();

        const matchesSearch = r.productName.toLowerCase().includes(term) || 
                              (r.recipient && r.recipient.toLowerCase().includes(term)) ||
                              participantsStr.includes(term);

        const matchesWarehouse = (warehouseValue === 'all') || (r.warehouse === warehouseValue);
        const matchesStatus = (statusValue === 'all') || (r.status === statusValue);
        const matchesSource = (sourceValue === 'all') || (r.source === sourceValue);

        let matchesParticipant = true;
        if (participantValue !== 'all') {
            if (Array.isArray(r.participants)) {
                matchesParticipant = r.participants.includes(participantValue);
            } else {
                matchesParticipant = (r.participants === participantValue);
            }
        }

        return matchesSearch && matchesWarehouse && matchesStatus && matchesSource && matchesParticipant;
    });

    renderRecords(filtered);
    updateSelectionStats(filtered);
}

function updateSelectionStats(filteredRecords) {
    const lang = getCurrentLang();
    const t = translations[lang];
    selectionStats.innerHTML = '';
    const count = filteredRecords.length;
    const timesText = t["stat_times"] || "مرات";
    
    const isSourceActive = sourceFilter.value !== 'all';
    const isPartActive = participantFilter.value !== 'all';
    const isStatusActive = statusFilter.value !== 'all';
    if (isSourceActive || isPartActive || isStatusActive) {
        let label = "";
        if (isSourceActive) {
            const srcName = sourceFilter.value;
            label += `<span class="badge bg-info text-dark border me-1 mb-1 p-2 fs-6">
                        <i class="bi bi-box-arrow-in-down"></i> ${t["lbl_source"]}: <strong>${srcName}</strong> (${count} ${timesText})
                      </span>`;
        }
        if (isPartActive) {
            const partName = participantFilter.value;
            label += `<span class="badge bg-warning text-dark border me-1 mb-1 p-2 fs-6">
                        <i class="bi bi-people"></i> ${t["lbl_participants"]}: <strong>${partName}</strong> (${count} ${timesText})
                      </span>`;
        }
        if (isStatusActive) {
            const statName = (statusFilter.value === 'new') ? t["new"] : t["used"];
            label += `<span class="badge bg-secondary border me-1 mb-1 p-2 fs-6">
                        <i class="bi bi-info-circle"></i> ${t["lbl_status"]}: <strong>${statName}</strong> (${count} ${timesText})
                      </span>`;
        }
        selectionStats.innerHTML = label;
    }
}

loadRecords();

function updateSummary(records) {
    totalTransElem.innerText = records.length;
    const totalQty = records.reduce((sum, record) => sum + (record.quantity || 0), 0);
    totalItemsElem.innerText = totalQty;
    
    const lang = getCurrentLang();
    const t = translations[lang];
    const nowTxt = t["now"] || "الآن";
    const minTxt = t["minute_short"] || "د";
    const hrTxt = t["hour_short"] || "س";
    if (records.length > 0 && records[0].rawDate) {
        const diffInMinutes = Math.floor((new Date() - records[0].rawDate) / 60000);
        if (diffInMinutes < 1) lastTimeElem.innerText = nowTxt;
        else if (diffInMinutes < 60) lastTimeElem.innerText = `${diffInMinutes} ${minTxt}`;
        else if (diffInMinutes < 1440) lastTimeElem.innerText = `${Math.floor(diffInMinutes/60)} ${hrTxt}`;
        else lastTimeElem.innerText = records[0].dateStr;
    } else {
        lastTimeElem.innerText = "-";
    }
}

function renderRecords(records) {
    tableBody.innerHTML = '';
    const lang = getCurrentLang();
    const t = translations[lang];
    if (records.length === 0) {
        const msg = t["no_data"] || "لا توجد بيانات";
        tableBody.innerHTML = `<tr><td colspan="9" class="text-center py-4 text-muted">${msg}</td></tr>`;
        return;
    }

    records.forEach(record => {
        let statusText = record.status;
        if (record.status === 'new' || record.status === '' || record.status === '') {
            statusText = t["new"] || "جديد";
        } else if (record.status === 'used' || record.status === '') {
            statusText = t["used"] || "مستخدم";
        } else {
            statusText = t[record.status] || record.status || '-';
        }

        const typeText = t["donation"] || "تتبرع"; 
        const recipient = record.recipient || '-';
        const warehouseName = t[record.warehouse] || record.warehouse || '-';
        const sourceText = record.source || '-';

        let participantsStr = '-';
        if (Array.isArray(record.participants)) {
            participantsStr = record.participants.join('  ');
        } else if (record.participants) {
            participantsStr = record.participants;
        }

        const row = `
            <tr>
                <td><span class="badge bg-success bg-opacity-75">${typeText}</span></td>
                <td class="fw-bold text-dark">${record.productName}</td>
                <td><span class="badge bg-light text-dark border">${warehouseName}</span></td>
                <td><span class="text-muted small">${sourceText}</span></td>
                <td>${recipient}</td>
                <td><small class="text-muted" style="white-space: pre-wrap;">${participantsStr}</small></td>
                <td><span class="badge bg-light text-dark border">${statusText}</span></td>
                <td><span class="badge bg-secondary fs-6">${record.quantity}</span></td>
                <td style="direction: ltr">
                    <div class="fw-bold text-dark">${record.dateStr}</div>
                    <div class="small text-muted">${record.timeStr}</div>
                </td>
            </tr>
        `;
        tableBody.innerHTML += row;
    });
}

// تصدير Excel
window.exportToExcel = function() {
    const lang = getCurrentLang();
    const t = translations[lang];
    if (allRecords.length === 0) {
        Swal.fire(t["swal_error"] || 'Info', t["no_data"] || 'لا توجد بيانات', 'info');
        return;
    }

    const dataToExport = allRecords.map(rec => {
        let partText = "";
        if (Array.isArray(rec.participants)) partText = rec.participants.join(', ');
        else partText = rec.participants || "";

        return {
            "Type": t["donation"] || "Donation",
            "Product": rec.productName,
            "Warehouse": t[rec.warehouse] || rec.warehouse,
            "Source": rec.source || "-",
            "Recipient": rec.recipient || "",
            "Participants": partText,
            "Status": t[rec.status] || rec.status,
            "Qty": rec.quantity,
            "Date": rec.dateStr,
            "Time": rec.timeStr
        };
    });

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sijilat");
    XLSX.writeFile(wb, "Sijilat_Report.xlsx");
};

// تصدير PDF
window.exportToPDF = function() {
    const element = document.getElementById('printableTable');
    const opt = {
        margin:       0.3,
        filename:     'Donations_Log.pdf',
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2 },
        jsPDF:        { unit: 'in', format: 'a4', orientation: 'landscape' }
    };
    html2pdf().set(opt).from(element).save();
};

filterBtn.addEventListener('click', () => {
    const start = startDateInput.value;
    const end = endDateInput.value;
    const lang = getCurrentLang();
    const t = translations[lang];

    if (start && end) {
        loadRecords(start, end);
    } else {
        Swal.fire(t["swal_error"] || '', t["select_dates"] || 'يرجى تحديد التاريخ', 'info');
    }
});

resetBtn.addEventListener('click', () => {
    startDateInput.value = '';
    endDateInput.value = '';
    warehouseFilter.value = 'all';
    statusFilter.value = 'all'; 
    sourceFilter.value = 'all'; 
    participantFilter.value = 'all'; 
    selectionStats.innerHTML = '';
    searchInput.value = '';
    loadRecords();
});

searchInput.addEventListener('input', filterRecords);
warehouseFilter.addEventListener('change', filterRecords);
statusFilter.addEventListener('change', filterRecords);
sourceFilter.addEventListener('change', filterRecords);
participantFilter.addEventListener('change', filterRecords);