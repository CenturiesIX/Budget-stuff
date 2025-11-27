const views = document.querySelectorAll('.view');
const navButtons = document.querySelectorAll('.nav-btn');
const toast = document.getElementById('toast');
const modal = document.getElementById('confirm-modal');
const modalTitle = document.getElementById('modal-title');
const modalMessage = document.getElementById('modal-message');
const modalConfirm = document.getElementById('modal-confirm');
const modalCancel = document.getElementById('modal-cancel');
let modalResolve = null;
let animationsEnabled = true;

const state = {
  categories: [],
  transactions: [],
  settings: { currency: '$', animationsEnabled: true },
  charts: {}
};

function showView(id) {
  views.forEach(v => v.classList.toggle('active', v.id === id));
  navButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.target === id));
}

navButtons.forEach(btn => btn.addEventListener('click', () => showView(btn.dataset.target)));

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}

function confirmDialog(title, message) {
  modalTitle.textContent = title;
  modalMessage.textContent = message;
  modal.classList.add('active');
  return new Promise((resolve) => {
    modalResolve = resolve;
  });
}

modalCancel.addEventListener('click', () => {
  modal.classList.remove('active');
  if (modalResolve) modalResolve(false);
  modalResolve = null;
});
modalConfirm.addEventListener('click', () => {
  modal.classList.remove('active');
  if (modalResolve) modalResolve(true);
  modalResolve = null;
});

async function fetchJSON(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

function formatCurrency(value) {
  const symbol = state.settings.currency || '$';
  return `${symbol}${Number(value || 0).toFixed(2)}`;
}

// Categories
const categoryForm = document.getElementById('category-form');
const categoryTable = document.querySelector('#category-table tbody');
const transactionCategorySelect = document.getElementById('transaction-category');
const filterCategorySelect = document.getElementById('filter-category');

async function loadCategories() {
  const data = await fetchJSON('/api/categories');
  state.categories = data;
  transactionCategorySelect.innerHTML = '<option value="">Uncategorized</option>' + data.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  filterCategorySelect.innerHTML = '<option value="">All</option>' + data.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  renderCategories();
}

function renderCategories() {
  categoryTable.innerHTML = '';
  state.categories.forEach(cat => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${cat.name}</td><td><span style="background:${cat.color};width:18px;height:18px;border-radius:50%;display:inline-block;"></span></td><td class="numeric"></td>`;
    const actions = document.createElement('div');
    const editBtn = document.createElement('button');
    editBtn.textContent = 'Edit';
    editBtn.onclick = async () => {
      const newName = prompt('Rename category', cat.name);
      if (!newName) return;
      const newColor = prompt('Update color (hex)', cat.color) || cat.color;
      const updated = await fetchJSON(`/api/categories/${cat.id}`, { method: 'PUT', body: JSON.stringify({ name: newName, color: newColor }) });
      Object.assign(cat, updated);
      loadCategories();
      refreshTransactions();
      showToast('Category updated');
    };
    const delBtn = document.createElement('button');
    delBtn.textContent = 'Delete';
    delBtn.onclick = () => handleDeleteCategory(cat.id);
    actions.append(editBtn, delBtn);
    const td = document.createElement('td');
    td.append(actions);
    tr.append(td);
    categoryTable.append(tr);
  });
}

async function handleDeleteCategory(id) {
  const usage = state.transactions.filter(t => t.category_id == id).length;
  if (usage > 0) {
    const proceed = await confirmDialog('Reassign Transactions', `This category is used by ${usage} transaction(s). Reassign to another category?`);
    if (!proceed) return;
    const reassignId = prompt('Enter category ID to reassign', state.categories.find(c => c.id != id)?.id || '');
    if (!reassignId) return;
    await fetchJSON(`/api/categories/${id}?reassignTo=${reassignId}`, { method: 'DELETE' });
  } else {
    const confirmed = await confirmDialog('Delete Category', 'Are you sure you want to delete this category?');
    if (!confirmed) return;
    await fetchJSON(`/api/categories/${id}`, { method: 'DELETE' });
  }
  await loadCategories();
  await refreshTransactions();
  showToast('Category removed');
}

categoryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(categoryForm);
  const payload = Object.fromEntries(formData.entries());
  await fetchJSON('/api/categories', { method: 'POST', body: JSON.stringify(payload) });
  categoryForm.reset();
  categoryForm.elements.color.value = '#6fbf73';
  await loadCategories();
  showToast('Category added');
});

// Transactions
const transactionForm = document.getElementById('transaction-form');
const transactionTableBody = document.querySelector('#transaction-table tbody');
const filterStart = document.getElementById('filter-start');
const filterEnd = document.getElementById('filter-end');
const filterType = document.getElementById('filter-type');
const filterSort = document.getElementById('filter-sort');
const filterOrder = document.getElementById('filter-order');
const applyFiltersBtn = document.getElementById('apply-filters');
const cancelTxBtn = document.getElementById('transaction-cancel');

function getTransactionQuery() {
  const params = new URLSearchParams();
  if (filterStart.value) params.append('startDate', filterStart.value);
  if (filterEnd.value) params.append('endDate', filterEnd.value);
  if (filterCategorySelect.value) params.append('categoryId', filterCategorySelect.value);
  if (filterType.value) params.append('type', filterType.value);
  params.append('sortBy', filterSort.value);
  params.append('order', filterOrder.value);
  return params.toString();
}

async function refreshTransactions() {
  const query = getTransactionQuery();
  const data = await fetchJSON('/api/transactions' + (query ? `?${query}` : ''));
  state.transactions = data;
  renderTransactions();
  updateDashboard();
}

function renderTransactions() {
  transactionTableBody.innerHTML = '';
  state.transactions.forEach(tx => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${tx.date}</td>
      <td><span class="pill" style="background:${tx.type === 'income' ? '#e0f7ec' : '#fdecea'};color:${tx.type === 'income' ? '#2e7d32' : '#c62828'}">${tx.type}</span></td>
      <td>${tx.category || 'Uncategorized'}</td>
      <td>${tx.description || ''}</td>
      <td class="numeric">${formatCurrency(tx.amount)}</td>
      <td class="numeric">
        <button aria-label="Edit" onclick="editTransaction(${tx.id})">Edit</button>
        <button aria-label="Delete" onclick="deleteTransaction(${tx.id})">Delete</button>
      </td>`;
    transactionTableBody.append(tr);
  });
}

window.editTransaction = (id) => {
  const tx = state.transactions.find(t => t.id === id);
  if (!tx) return;
  transactionForm.elements.id.value = tx.id;
  transactionForm.elements.type.value = tx.type;
  transactionForm.elements.amount.value = tx.amount;
  transactionForm.elements.category_id.value = tx.category_id || '';
  transactionForm.elements.date.value = tx.date;
  transactionForm.elements.description.value = tx.description;
  showToast('Editing transaction');
};

window.deleteTransaction = async (id) => {
  const confirmed = await confirmDialog('Delete Transaction', 'Are you sure?');
  if (!confirmed) return;
  await fetchJSON(`/api/transactions/${id}`, { method: 'DELETE' });
  await refreshTransactions();
  showToast('Transaction deleted');
};

transactionForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(transactionForm);
  const payload = Object.fromEntries(formData.entries());
  const id = payload.id;
  delete payload.id;
  payload.amount = Number(payload.amount);
  if (id) {
    await fetchJSON(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    showToast('Transaction updated');
  } else {
    await fetchJSON('/api/transactions', { method: 'POST', body: JSON.stringify(payload) });
    showToast('Transaction added');
  }
  transactionForm.reset();
  transactionForm.elements.type.value = 'income';
  await refreshTransactions();
});

cancelTxBtn.addEventListener('click', () => {
  transactionForm.reset();
  transactionForm.elements.type.value = 'income';
});

applyFiltersBtn.addEventListener('click', async () => {
  await refreshTransactions();
});

// Dashboard & charts
const dashIncome = document.getElementById('dash-income');
const dashExpense = document.getElementById('dash-expense');
const dashNet = document.getElementById('dash-net');
const dashBiggest = document.getElementById('dash-biggest');
const dashFrequent = document.getElementById('dash-frequent');
const dashAverage = document.getElementById('dash-average');
const dashMonthPicker = document.getElementById('dashboard-month');

function updateDashboard() {
  const monthVal = dashMonthPicker.value || new Date().toISOString().slice(0,7);
  dashMonthPicker.value = monthVal;
  const [year, month] = monthVal.split('-').map(Number);
  const filtered = state.transactions.filter(tx => {
    const d = new Date(tx.date);
    return d.getFullYear() === year && d.getMonth()+1 === month;
  });
  const income = filtered.filter(t => t.type === 'income').reduce((sum, t) => sum + Number(t.amount), 0);
  const expense = filtered.filter(t => t.type === 'expense').reduce((sum, t) => sum + Number(t.amount), 0);
  const net = income - expense;
  dashIncome.textContent = formatCurrency(income);
  dashExpense.textContent = formatCurrency(expense);
  dashNet.textContent = formatCurrency(net);
  const biggestExpense = filtered.filter(t => t.type === 'expense').sort((a,b) => b.amount - a.amount)[0];
  dashBiggest.textContent = biggestExpense ? `${biggestExpense.description || biggestExpense.category || 'Expense'} (${formatCurrency(biggestExpense.amount)})` : 'None';
  const categoryCount = {};
  filtered.forEach(t => {
    const key = t.category || 'Uncategorized';
    categoryCount[key] = (categoryCount[key] || 0) + 1;
  });
  const frequent = Object.entries(categoryCount).sort((a,b) => b[1]-a[1])[0];
  dashFrequent.textContent = frequent ? `${frequent[0]} (${frequent[1]}x)` : 'None';
  if (filtered.length) {
    const days = new Set(filtered.map(t => t.date));
    dashAverage.textContent = formatCurrency(expense / days.size);
  } else {
    dashAverage.textContent = formatCurrency(0);
  }
  updateCharts(filtered);
}

dashMonthPicker.addEventListener('change', updateDashboard);

function initChart(ctx, type, data) {
  if (state.charts[ctx]) state.charts[ctx].destroy();
  const options = { responsive: true, animation: animationsEnabled ? undefined : false, plugins: { legend: { position: 'bottom' } } };
  state.charts[ctx] = new Chart(document.getElementById(ctx), { type, data, options });
}

function updateCharts(transactions) {
  const expenseByCategory = {};
  const dailyTotals = {};
  transactions.forEach(tx => {
    const date = tx.date;
    if (tx.type === 'expense') {
      const cat = tx.category || 'Uncategorized';
      expenseByCategory[cat] = (expenseByCategory[cat] || 0) + Number(tx.amount);
    }
    dailyTotals[date] = (dailyTotals[date] || 0) + (tx.type === 'expense' ? -Number(tx.amount) : Number(tx.amount));
  });
  const catLabels = Object.keys(expenseByCategory);
  const catData = Object.values(expenseByCategory);
  initChart('categoryChart', 'pie', { labels: catLabels, datasets: [{ data: catData, backgroundColor: catLabels.map(l => state.categories.find(c => c.name === l)?.color || '#a5d6a7') }] });

  const dailyLabels = Object.keys(dailyTotals).sort();
  initChart('dailyChart', 'bar', { labels: dailyLabels, datasets: [{ label: 'Net', data: dailyLabels.map(d => dailyTotals[d]), backgroundColor: '#6fbf73' }] });
}

// Reports
const reportYear = document.getElementById('report-year');
const reportHighlights = document.getElementById('report-highlights');
let reportLineChart, reportPieChart;

async function loadReportYears() {
  const current = new Date().getFullYear();
  reportYear.innerHTML = '';
  for (let y = current; y >= current - 5; y--) {
    const opt = document.createElement('option');
    opt.value = y;
    opt.textContent = y;
    reportYear.append(opt);
  }
}

async function loadReports() {
  const year = reportYear.value || new Date().getFullYear();
  const monthly = await fetchJSON(`/api/reports/monthly?year=${year}`);
  const yearly = await fetchJSON('/api/reports/yearly');
  renderReportCharts(monthly.summary, yearly.summary);
}

function renderReportCharts(monthlySummary, yearlySummary) {
  const labels = monthlySummary.map(m => `M${m.month}`);
  const incomeData = monthlySummary.map(m => m.income);
  const expenseData = monthlySummary.map(m => m.expense);
  if (reportLineChart) reportLineChart.destroy();
  reportLineChart = new Chart(document.getElementById('reportLine'), {
    type: 'line',
    data: { labels, datasets: [
      { label: 'Income', data: incomeData, borderColor: '#6fbf73', tension: 0.3, fill: false },
      { label: 'Expense', data: expenseData, borderColor: '#e57373', tension: 0.3, fill: false }
    ] },
    options: { animation: animationsEnabled ? undefined : false, plugins: { legend: { position: 'bottom' } } }
  });

  const categoryTotals = {};
  state.transactions.filter(t => t.type === 'expense').forEach(t => {
    const key = t.category || 'Uncategorized';
    categoryTotals[key] = (categoryTotals[key] || 0) + Number(t.amount);
  });
  const catLabels = Object.keys(categoryTotals);
  const catValues = Object.values(categoryTotals);
  if (reportPieChart) reportPieChart.destroy();
  reportPieChart = new Chart(document.getElementById('reportPie'), {
    type: 'pie',
    data: { labels: catLabels, datasets: [{ data: catValues, backgroundColor: catLabels.map(l => state.categories.find(c => c.name === l)?.color || '#d0e8cf') }] },
    options: { animation: animationsEnabled ? undefined : false, plugins: { legend: { position: 'bottom' } } }
  });

  const netByMonth = monthlySummary.map(m => m.net);
  const maxNet = Math.max(...netByMonth);
  const minNet = Math.min(...netByMonth);
  const maxMonth = monthlySummary[netByMonth.indexOf(maxNet)]?.month;
  const minMonth = monthlySummary[netByMonth.indexOf(minNet)]?.month;
  reportHighlights.innerHTML = '';
  const highlightItems = [
    `Highest net month: M${maxMonth} (${formatCurrency(maxNet)})`,
    `Lowest net month: M${minMonth} (${formatCurrency(minNet)})`,
    `Year total income: ${formatCurrency(monthlySummary.reduce((s,m)=>s+m.income,0))}`,
    `Year total expense: ${formatCurrency(monthlySummary.reduce((s,m)=>s+m.expense,0))}`
  ];
  highlightItems.forEach(text => {
    const li = document.createElement('li');
    li.textContent = text;
    reportHighlights.append(li);
  });
}

reportYear.addEventListener('change', loadReports);

// Settings
const settingsForm = document.getElementById('settings-form');
const backupBtn = document.getElementById('backup-btn');
const importBtn = document.getElementById('import-btn');
const importFile = document.getElementById('import-file');
const resetBtn = document.getElementById('reset-btn');

async function loadSettings() {
  const data = await fetchJSON('/api/settings');
  state.settings = data;
  settingsForm.elements.currency.value = data.currency;
  settingsForm.elements.animationsEnabled.checked = !!data.animationsEnabled;
  animationsEnabled = !!data.animationsEnabled;
}

settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    currency: settingsForm.elements.currency.value,
    animationsEnabled: settingsForm.elements.animationsEnabled.checked
  };
  await fetchJSON('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
  await loadSettings();
  updateDashboard();
  showToast('Settings saved');
});

backupBtn.addEventListener('click', async () => {
  const data = await fetchJSON('/api/settings/backup');
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'clearmint-backup.json';
  a.click();
  URL.revokeObjectURL(url);
});

importBtn.addEventListener('click', async () => {
  const file = importFile.files[0];
  if (!file) return alert('Select a file first');
  const text = await file.text();
  const json = JSON.parse(text);
  await fetchJSON('/api/settings/import', { method: 'POST', body: JSON.stringify(json) });
  await loadCategories();
  await refreshTransactions();
  await loadSettings();
  showToast('Data imported');
});

resetBtn.addEventListener('click', async () => {
  const confirmed = await confirmDialog('Reset Ledger', 'This will remove all data. Continue?');
  if (!confirmed) return;
  await fetchJSON('/api/settings/reset', { method: 'POST' });
  await loadCategories();
  await refreshTransactions();
  await loadSettings();
  showToast('Ledger reset');
});

function initDefaults() {
  const today = new Date().toISOString().slice(0,10);
  transactionForm.elements.date.value = today;
  dashMonthPicker.value = today.slice(0,7);
}

async function init() {
  initDefaults();
  await loadSettings();
  await loadCategories();
  await refreshTransactions();
  await loadReportYears();
  await loadReports();
}

init().catch(err => {
  console.error(err);
  showToast('Failed to load data');
});
