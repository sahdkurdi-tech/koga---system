// js/analytics.js

import { db } from './firebase-config.js';
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import translations from './translations.js';

let rawProducts = [];
let rawTransactions = [];
let charts = {};

function getCurrentLang() {
    return localStorage.getItem('appLang') || 'ar';
}

const palette = {
    primary: '#4361ee',
    success: '#4cc9f0', 
    warning: '#f72585',
    info:    '#3a0ca3',
    light:   '#f8f9fa'
};

// تحديث ألوان الرسوم البيانية حسب الوضع (ليلي/نهاري)
function updateChartTheme() {
    const isDark = document.body.classList.contains('dark-mode');
    Chart.defaults.font.family = "'Noto Sans Arabic', 'Tajawal', sans-serif";
    Chart.defaults.color = isDark ? '#94a3b8' : '#64748b';
    Chart.defaults.borderColor = isDark ? '#334155' : '#e2e8f0';
}

// مراقبة تغيير الثيم لتحديث الرسوم البيانية فوراً
window.addEventListener('themeChanged', () => {
    updateChartTheme();
    if (rawProducts.length > 0 || rawTransactions.length > 0) {
        applyFilters();
    }
});

// ============================================================
// 1. التهيئة وجلب البيانات
// ============================================================
async function initAnalytics() {
    updateChartTheme();
    
    try {
        const productsSnapshot = await getDocs(collection(db, "products"));
        const transactionsSnapshot = await getDocs(collection(db, "transactions"));
        
        rawProducts = [];
        productsSnapshot.forEach(doc => rawProducts.push({id: doc.id, ...doc.data()}));

        rawTransactions = [];
        transactionsSnapshot.forEach(doc => rawTransactions.push({id: doc.id, ...doc.data()}));

        const lang = getCurrentLang();
        document.getElementById('currentDateDisplay').innerText = new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });
        
        applyFilters();
        initResourceAnalysis();

        document.getElementById('filterWarehouse').addEventListener('change', applyFilters);
        document.getElementById('filterDate').addEventListener('change', applyFilters);
        document.getElementById('btnExport').addEventListener('click', exportAnalyticsPDF);

    } catch (error) {
        console.error("Analytics Init Error:", error);
    }
}

// ============================================================
// 2. تصفية ومعالجة البيانات
// ============================================================
function applyFilters() {
    const lang = getCurrentLang();
    const t = translations[lang];

    const warehouseVal = document.getElementById('filterWarehouse').value;
    const dateVal = document.getElementById('filterDate').value;

    let filteredTrans = rawTransactions;
    let filteredProds = rawProducts;

    if (warehouseVal !== 'all') {
        filteredTrans = filteredTrans.filter(tr => tr.warehouse === warehouseVal);
        filteredProds = filteredProds.filter(p => p.warehouse === warehouseVal);
    }

    const now = new Date();
    if (dateVal === 'month') {
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        filteredTrans = filteredTrans.filter(tr => tr.date && tr.date.toDate() >= start);
    } else if (dateVal === 'year') {
        const start = new Date(now.getFullYear(), 0, 1);
        filteredTrans = filteredTrans.filter(tr => tr.date && tr.date.toDate() >= start);
    }

    const stats = calculateAdvancedStats(filteredProds, filteredTrans, t);

    updateKPIs(stats);
    renderLeaderboard(stats.participantsMap, t);
    renderSourceChart(stats.sourceDist, t);
    renderHeatmap(stats.heatmapData, t); 
    renderCharts(stats, t);
}

function calculateAdvancedStats(products, transactions, t) {
    const stats = {
        totalItems: products.length,
        totalQty: 0,
        totalTransactions: transactions.length,
        participantsMap: {},
        sourceDist: {},
        statusDist: { new: 0, used: 0 },
        warehouseDist: {},
        productQty: {},
        heatmapData: Array(7).fill(0).map(() => Array(24).fill(0))
    };

    products.forEach(p => {
        const qty = parseInt(p.quantity) || 0;
        stats.totalQty += qty;
        
        const src = p.source ? p.source.trim() : (t['unknown'] || 'Unknown');
        stats.sourceDist[src] = (stats.sourceDist[src] || 0) + qty;

        const sKey = (p.status === 'new' || p.status === '') ? 'new' : 'used';
        stats.statusDist[sKey] += qty;

        const wKey = p.warehouse || "unknown";
        stats.warehouseDist[wKey] = (stats.warehouseDist[wKey] || 0) + qty;
    });

    transactions.forEach(tr => {
        let parts = [];
        if (Array.isArray(tr.participants)) parts = tr.participants;
        else if (tr.participants) parts = [tr.participants];
        
        parts.forEach(name => {
            if(name && name.trim()) {
                const cleanName = name.trim();
                stats.participantsMap[cleanName] = (stats.participantsMap[cleanName] || 0) + 1;
            }
        });

        if (tr.date) {
            const d = tr.date.toDate();
            const day = d.getDay();
            const hour = d.getHours();
            stats.heatmapData[day][hour]++;
        }

        if (tr.productName) {
            stats.productQty[tr.productName] = (stats.productQty[tr.productName] || 0) + (parseInt(tr.quantity) || 1);
        }
    });

    return stats;
}

// ============================================================
// 3. العرض (Rendering Charts & KPIs)
// ============================================================

function updateKPIs(stats) {
    document.getElementById('kpiTotalTrans').innerText = stats.totalTransactions;
    document.getElementById('kpiTotalQty').innerText = stats.totalQty;
    document.getElementById('kpiTotalItems').innerText = stats.totalItems;
    
    const turnover = stats.totalQty > 0 ? Math.round((stats.totalTransactions / stats.totalQty) * 100) : 0;
    document.getElementById('kpiTurnover').innerText = `${turnover}%`;
}

function renderLeaderboard(map, t) {
    const list = document.getElementById('leaderboardList');
    list.innerHTML = '';
    
    const sorted = Object.entries(map).sort((a,b) => b[1] - a[1]).slice(0, 5);

    if (sorted.length === 0) {
        list.innerHTML = `<div class="p-4 text-center text-muted">${t['no_data'] || 'No Data'}</div>`;
        return;
    }

    sorted.forEach((item, index) => {
        const [name, count] = item;
        const initials = name.split(' ').map(n=>n[0]).join('').substring(0,2);
        const colorClass = index === 0 ? 'bg-warning text-dark' : 'bg-light text-primary';
        const icon = index === 0 ? '<i class="bi bi-trophy-fill text-warning"></i>' : `<span class="badge bg-secondary rounded-pill">#${index+1}</span>`;
        
        const topPerfText = t['ana_top_performer'] || "Top Performer";
        const leaderText = t['ana_leaderboard'] || "Team Stats";

        list.innerHTML += `
            <div class="list-group-item border-0 d-flex justify-content-between align-items-center px-4 py-3 mb-1 rounded hover-bg">
                <div class="d-flex align-items-center gap-3">
                    <div class="avatar-initials ${colorClass} shadow-sm" style="font-size: 1rem;">${initials}</div>
                    <div>
                        <h6 class="mb-0 fw-bold">${name}</h6>
                        <small class="text-muted">${index === 0 ? topPerfText : leaderText}</small>
                    </div>
                </div>
                <div class="text-end">
                    <h5 class="mb-0 fw-bold text-primary">${count}</h5>
                    <div class="small text-muted">${icon}</div>
                </div>
            </div>`;
    });
}

function renderHeatmap(data, t) {
    const container = document.getElementById('heatmapContainer');
    let max = 0;
    data.forEach(r => r.forEach(v => max = Math.max(max, v)));
    if(max === 0) max = 1;

    const isDark = document.body.classList.contains('dark-mode');
    const colors = isDark 
        ? ['#1e293b', '#134e4a', '#0f766e', '#2dd4bf', '#ccfbf1'] 
        : ['#f1f5f9', '#ccfbf1', '#5eead4', '#0f766e', '#134e4a']; 

    const getColor = (val) => {
        if (val === 0) return colors[0];
        const pct = val / max;
        if (pct < 0.25) return colors[1];
        if (pct < 0.50) return colors[2];
        if (pct < 0.75) return colors[3];
        return colors[4];
    };

    let html = `
    <div class="d-flex justify-content-center w-100">
        <div class="heatmap-wrapper">
            <div class="heatmap-grid">
                <div></div>`;
    
    for(let h=8; h<=20; h++) {
        const hourLabel = h;
        html += `<div class="heatmap-label-x">${hourLabel}</div>`;
    }
    
    for(let d=0; d<7; d++) {
        const dayKey = `day_${d}`;
        const dayName = t[dayKey] || d; 
        html += `<div class="heatmap-label-y">${dayName}</div>`;
        
        for(let h=8; h<=20; h++) {
            const val = data[d][h];
            const color = getColor(val);
            const actionText = t['ana_actions_count'] || 'Actions';
            const tooltip = `${dayName} ${h}:00 • ${val} ${actionText}`;
            html += `<div class="heatmap-cell" style="background-color: ${color};" data-title="${tooltip}"></div>`;
        }
    }

    html += `   </div>
                <div class="d-flex justify-content-end align-items-center mt-3 gap-2" style="font-size: 0.65rem; color: var(--text-secondary-light);">
                    <span>${t['ana_least_activity'] || 'Low'}</span>
                    <div style="display:flex; gap:3px;">
                        <div style="width:10px; height:10px; background:${colors[1]}; border-radius:2px;"></div>
                        <div style="width:10px; height:10px; background:${colors[2]}; border-radius:2px;"></div>
                        <div style="width:10px; height:10px; background:${colors[3]}; border-radius:2px;"></div>
                        <div style="width:10px; height:10px; background:${colors[4]}; border-radius:2px;"></div>
                    </div>
                    <span>${t['ana_peak_activity'] || 'High'}</span>
                </div>
            </div>
    </div>`;
    container.innerHTML = html;
}

function renderCharts(stats, t) {
    const createChart = (id, type, labels, data, colorsArg) => {
        if(charts[id]) charts[id].destroy();
        charts[id] = new Chart(document.getElementById(id), {
            type: type,
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: colorsArg,
                    borderWidth: 0,
                    borderRadius: 4
                }]
            },
            options: { 
                responsive: true, 
                maintainAspectRatio: false, 
                plugins: { legend: { display: type !== 'bar' } },
                scales: type === 'bar' ? {
                    x: { grid: { color: Chart.defaults.borderColor } },
                    y: { grid: { color: Chart.defaults.borderColor } }
                } : {}
            }
        });
    };

    const topProd = Object.entries(stats.productQty).sort(([,a], [,b]) => b - a).slice(0, 5);
    createChart('productsChart', 'bar', topProd.map(i=>i[0]), topProd.map(i=>i[1]), palette.primary);

    const wData = Object.entries(stats.warehouseDist);
    const wLabels = wData.map(i => t[i[0]] || i[0]);
    createChart('warehouseChart', 'doughnut', wLabels, wData.map(i=>i[1]), [palette.info, palette.success]);

    const labelNew = t['new'] || "New";
    const labelUsed = t['used'] || "Used";
    createChart('statusChart', 'pie', [labelNew, labelUsed], [stats.statusDist.new, stats.statusDist.used], [palette.success, palette.warning]);
}

function renderSourceChart(sourceDist, t) {
    const sorted = Object.entries(sourceDist).sort(([,a], [,b]) => b - a).slice(0, 5);
    const labels = sorted.map(i => i[0]);
    const data = sorted.map(i => i[1]);
    
    if(charts['sourcesChart']) charts['sourcesChart'].destroy();
    
    const chartLabel = t['ana_total_qty'] || "Total Qty";

    charts['sourcesChart'] = new Chart(document.getElementById('sourcesChart'), {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: chartLabel,
                data: data,
                backgroundColor: [palette.warning, palette.primary, palette.success, palette.info, '#adb5bd'],
                borderRadius: 5,
                barThickness: 20
            }]
        },
        options: {
            indexAxis: 'y', 
            responsive: true,
            maintainAspectRatio: false,
            scales: { 
                x: { grid: { display: false } }, 
                y: { grid: { display: false } } 
            }
        }
    });

    if(sorted.length > 0) {
        const topName = sorted[0][0];
        const total = Object.values(sourceDist).reduce((a,b)=>a+b,0);
        const percent = total > 0 ? Math.round((sorted[0][1] / total) * 100) : 0;
        
        let insightText = t['ana_source_insight'];
        if (insightText) {
            insightText = insightText.replace('[name]', topName).replace('[percent]', percent);
            document.getElementById('sourceInsightText').innerText = insightText;
        } else {
            document.getElementById('sourceInsightText').innerText = `${topName}: ${percent}%`;
        }
    }
}

// ============================================================
// 4. تحليل الموارد (Resource Analysis)
// ============================================================
function initResourceAnalysis() {
    const btn = document.getElementById('btnResourceAnalysis');
    if (!btn) return;
    
    btn.addEventListener('click', () => {
        renderResourceAnalysis();
        const modal = new bootstrap.Modal(document.getElementById('resourceAnalysisModal'));
        modal.show();
    });
}

function renderResourceAnalysis() {
    const container = document.getElementById('resourceAccordion');
    const emptyMsg = document.getElementById('emptyResourceMsg');
    container.innerHTML = '';
    
    const lang = getCurrentLang();
    const t = translations[lang];

    // 1. تجميع البيانات حسب المصدر
    const groups = {};

    rawProducts.forEach(prod => {
        const sourceName = prod.source && prod.source.trim() !== "" ? prod.source.trim() : (t['unknown'] || "غير معروف");

        // البحث عن حركات التبرع لهذا المنتج
        let relatedTrans = rawTransactions.filter(tr => tr.productId === prod.id && tr.type === 'donation');
        
        // (احتياطي للبيانات القديمة)
        if (relatedTrans.length === 0) {
            relatedTrans = rawTransactions.filter(tr => tr.productName === prod.name && tr.type === 'donation' && (!tr.productId || tr.productId === prod.id));
        }

        const currentQty = parseInt(prod.quantity) || 0;
        const totalDonatedQty = relatedTrans.reduce((sum, tr) => sum + (parseInt(tr.quantity) || 0), 0);
        const totalBrought = currentQty + totalDonatedQty;

        let dateAdded = '-';
        let dateMillis = 0;
        if (prod.createdAt && prod.createdAt.toDate) {
            const d = prod.createdAt.toDate();
            dateAdded = d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB');
            dateMillis = d.getTime();
        }

        // الحالة 1: لم يتم التبرع بعد (سطر واحد)
        if (relatedTrans.length === 0) {
            const productData = {
                name: prod.name,
                dateAdded: dateAdded,
                dateMillis: dateMillis,
                totalBrought: totalBrought,
                
                // بيانات التبرع فارغة
                transQty: '-',
                recipientName: t['lbl_no_recipients'] || '-',
                transDate: '-',
                
                remaining: currentQty,
                sortDate: dateMillis
            };
            addToGroup(groups, sourceName, productData, totalBrought);
        } 
        // الحالة 2: يوجد تبرعات (نفصل كل تبرع في سطر)
        else {
            relatedTrans.forEach(tr => {
                let transDate = '-';
                let transMillis = dateMillis;
                if (tr.date) {
                    const td = tr.date.toDate();
                    transDate = td.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB');
                    transMillis = td.getTime();
                }

                const productData = {
                    name: prod.name,
                    dateAdded: dateAdded,
                    dateMillis: dateMillis,
                    totalBrought: totalBrought,
                    
                    // بيانات التبرع منفصلة الآن
                    transQty: tr.quantity || 0,
                    recipientName: tr.recipient || '-',
                    transDate: transDate,
                    
                    remaining: currentQty,
                    sortDate: transMillis // الترتيب حسب تاريخ التبرع
                };
                addToGroup(groups, sourceName, productData, totalBrought);
            });
        }
    });

    const sourceNames = Object.keys(groups).sort();

    if (sourceNames.length === 0) {
        emptyMsg.classList.remove('d-none');
        return;
    } else {
        emptyMsg.classList.add('d-none');
    }

    // 2. بناء HTML الجدول (متوافق مع الوضع الليلي)
    sourceNames.forEach((source, index) => {
        const groupData = groups[source];
        const collapseId = `collapseSource${index}`;
        const headerId = `headingSource${index}`;

        groupData.items.sort((a, b) => b.sortDate - a.sortDate);

        // عناوين الجدول
        const thProduct = t['th_product'] || "المنتج";
        const thTotal = t['th_total_brought'] || "العدد الأصلي";
        const thRem = t['th_remaining'] || "المتبقي";
        const thDonatedQty = t['th_qty'] || "الكمية المخرجة";
        const thRecipient = t['th_beneficiary'] || "المستلم";
        const thDonationDate = t['th_date'] || "تاريخ التبرع";

        let rowsHTML = '';
        groupData.items.forEach(item => {
            
            let donatedQtyBadge = '';
            if (item.transQty !== '-') {
                donatedQtyBadge = `<span class="badge bg-danger bg-opacity-75 text-white">${item.transQty}</span>`;
            } else {
                donatedQtyBadge = '<span class="text-muted">-</span>';
            }

            rowsHTML += `
                <tr>
                    <td class="fw-bold">
                        ${item.name}
                        <div class="small text-muted fw-normal mt-1" style="font-size:0.75rem;">
                            <i class="bi bi-clock"></i> ${item.dateAdded}
                        </div>
                    </td>
                    <td class="fw-bold">${item.totalBrought}</td>
                    
                    <td>${donatedQtyBadge}</td>
                    <td class="fw-bold text-primary">${item.recipientName}</td>
                    <td class="small text-muted">${item.transDate}</td>
                    
                    <td>
                        <span class="badge ${item.remaining > 0 ? 'bg-success' : 'bg-secondary'}">
                            ${item.remaining}
                        </span>
                    </td>
                </tr>
            `;
        });

        // تم استخدام كلاس custom-table للتوافق مع الوضع الليلي
        // وتم إزالة bg-white من الجدول
        const accordionItem = `
            <div class="accordion-item border-0 mb-2 shadow-sm rounded overflow-hidden">
                <h2 class="accordion-header" id="${headerId}">
                    <button class="accordion-button collapsed fw-bold" type="button" data-bs-toggle="collapse" data-bs-target="#${collapseId}" aria-expanded="false" aria-controls="${collapseId}">
                        <div class="d-flex justify-content-between w-100 align-items-center me-2">
                            <span>
                                <i class="bi bi-person-circle text-primary me-2"></i>
                                ${source}
                            </span>
                            <span class="badge bg-primary rounded-pill me-3">
                                ${t['ana_total_items'] || 'مواد'}: ${groupData.totalItemsCount}
                            </span>
                        </div>
                    </button>
                </h2>
                <div id="${collapseId}" class="accordion-collapse collapse" aria-labelledby="${headerId}" data-bs-parent="#resourceAccordion">
                    <div class="accordion-body p-0">
                        <div class="table-responsive">
                            <table class="table table-hover align-middle text-center mb-0 custom-table">
                                <thead class="small text-muted text-uppercase border-bottom">
                                    <tr>
                                        <th>${thProduct}</th>
                                        <th>${thTotal}</th>
                                        <th>${thDonatedQty}</th>
                                        <th>${thRecipient}</th>
                                        <th>${thDonationDate}</th>
                                        <th>${thRem}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${rowsHTML}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        `;

        container.innerHTML += accordionItem;
    });
}

function addToGroup(groups, source, itemData, productTotalQty) {
    if (!groups[source]) {
        groups[source] = {
            items: [],
            totalItemsCount: 0,
            processedProducts: new Set()
        };
    }
    
    groups[source].items.push(itemData);

    const uniqueKey = itemData.name + itemData.dateMillis;
    if (!groups[source].processedProducts.has(uniqueKey)) {
        groups[source].totalItemsCount += productTotalQty;
        groups[source].processedProducts.add(uniqueKey);
    }
}

function exportAnalyticsPDF() {
    const element = document.getElementById('analyticsContent');
    const btnBox = document.querySelector('.d-flex.gap-2.bg-white');
    if(btnBox) btnBox.style.display = 'none';

    html2pdf().from(element).set({
        margin: 0.2, filename: 'Executive_Analytics.pdf',
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2 },
        jsPDF: { unit: 'in', format: 'a4', orientation: 'landscape' }
    }).save().then(() => {
        if(btnBox) btnBox.style.display = 'flex';
    });
}

// بدء تشغيل الصفحة
initAnalytics();