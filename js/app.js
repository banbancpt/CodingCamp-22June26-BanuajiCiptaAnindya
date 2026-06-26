/* =====================
   Storage Keys
   ===================== */
const STORAGE_KEY_TX   = 'expense_transactions';
const STORAGE_KEY_CATS = 'expense_categories';

/* =====================
   Default Categories
   ===================== */
const DEFAULT_CATEGORIES = [
  { name: 'Food',      color: '#2ecc71' },
  { name: 'Transport', color: '#3b82f6' },
  { name: 'Fun',       color: '#f39c12' },
];

/* =====================
   State
   ===================== */
let transactions = loadJSON(STORAGE_KEY_TX,   []);
let categories   = loadJSON(STORAGE_KEY_CATS, DEFAULT_CATEGORIES);
let sortOrder    = 'date-desc';
let spendLimit   = parseFloat(localStorage.getItem('expense_limit') || '0') || 0;
let chart        = null;

/* =====================
   DOM References
   ===================== */
const form            = document.getElementById('transactionForm');
const itemNameInput   = document.getElementById('itemName');
const amountInput     = document.getElementById('amount');
const categorySelect  = document.getElementById('category');
const itemNameError   = document.getElementById('itemNameError');
const amountError     = document.getElementById('amountError');
const totalBalanceEl  = document.getElementById('totalBalance');
const transactionList = document.getElementById('transactionList');
const emptyMsg        = document.getElementById('emptyMsg');
const sortSelect      = document.getElementById('sortSelect');
const chartWrapper    = document.getElementById('chartWrapper');
const chartEmptyMsg   = document.getElementById('chartEmptyMsg');
const chartLegend     = document.getElementById('chartLegend');

// Spending limit
const spendLimitInput = document.getElementById('spendLimit');
const clearLimitBtn   = document.getElementById('clearLimit');

// Modal elements
const openCatModal  = document.getElementById('openCatModal');
const catModal      = document.getElementById('catModal');
const closeCatModal = document.getElementById('closeCatModal');
const confirmCat    = document.getElementById('confirmCat');
const newCatName    = document.getElementById('newCatName');
const newCatColor   = document.getElementById('newCatColor');
const newCatError   = document.getElementById('newCatError');

/* =====================
   LocalStorage Helpers
   ===================== */
function loadJSON(key, fallback) {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch {
    return fallback;
  }
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY_TX, JSON.stringify(transactions));
}

function saveCategories() {
  localStorage.setItem(STORAGE_KEY_CATS, JSON.stringify(categories));
}

/* =====================
   Category Helpers
   ===================== */
function getCategoryColor(name) {
  const cat = categories.find((c) => c.name === name);
  return cat ? cat.color : '#94a3b8';
}

function renderCategorySelect() {
  // Remember current selection
  const current = categorySelect.value;
  categorySelect.innerHTML = categories
    .map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`)
    .join('');
  // Restore selection if still valid
  if ([...categorySelect.options].some((o) => o.value === current)) {
    categorySelect.value = current;
  }
}

/* =====================
   Spending Limit
   ===================== */

// Restore saved limit on load
if (spendLimit > 0) spendLimitInput.value = spendLimit;

spendLimitInput.addEventListener('input', () => {
  const val = parseFloat(spendLimitInput.value);
  spendLimit = (!isNaN(val) && val > 0) ? parseFloat(val.toFixed(2)) : 0;
  localStorage.setItem('expense_limit', spendLimit);
  renderList();
  renderSummary();
});

clearLimitBtn.addEventListener('click', () => {
  spendLimitInput.value = '';
  spendLimit = 0;
  localStorage.setItem('expense_limit', 0);
  renderList();
  renderSummary();
});

/* =====================
   Modal Logic
   ===================== */
function openModal() {
  newCatName.value = '';
  newCatColor.value = '#a855f7';
  newCatError.classList.remove('visible');
  newCatName.classList.remove('invalid');
  catModal.classList.add('active');
  newCatName.focus();
}

function closeModal() {
  catModal.classList.remove('active');
}

openCatModal.addEventListener('click', openModal);
closeCatModal.addEventListener('click', closeModal);

// Close on backdrop click
catModal.addEventListener('click', (e) => {
  if (e.target === catModal) closeModal();
});

// Close on Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && catModal.classList.contains('active')) closeModal();
});

confirmCat.addEventListener('click', () => {
  const name  = newCatName.value.trim();
  const color = newCatColor.value;

  // Validate: non-empty and unique (case-insensitive)
  const duplicate = categories.some((c) => c.name.toLowerCase() === name.toLowerCase());
  if (!name || duplicate) {
    newCatName.classList.add('invalid');
    newCatError.textContent = duplicate
      ? 'A category with this name already exists.'
      : 'Please enter a category name.';
    newCatError.classList.add('visible');
    return;
  }

  categories.push({ name, color });
  saveCategories();
  renderCategorySelect();

  // Auto-select the new category
  categorySelect.value = name;

  closeModal();
});

/* =====================
   Form Validation
   ===================== */
function validateForm() {
  let valid = true;

  if (!itemNameInput.value.trim()) {
    itemNameInput.classList.add('invalid');
    itemNameError.classList.add('visible');
    valid = false;
  } else {
    itemNameInput.classList.remove('invalid');
    itemNameError.classList.remove('visible');
  }

  const amountVal = parseFloat(amountInput.value);
  if (!amountInput.value || isNaN(amountVal) || amountVal <= 0) {
    amountInput.classList.add('invalid');
    amountError.classList.add('visible');
    valid = false;
  } else {
    amountInput.classList.remove('invalid');
    amountError.classList.remove('visible');
  }

  return valid;
}

/* =====================
   Add Transaction
   ===================== */
form.addEventListener('submit', function (e) {
  e.preventDefault();
  if (!validateForm()) return;

  transactions.push({
    id:       Date.now(),
    name:     itemNameInput.value.trim(),
    amount:   parseFloat(parseFloat(amountInput.value).toFixed(2)),
    category: categorySelect.value,
  });

  saveTransactions();
  render();

  form.reset();
  // Re-render select after reset (reset clears it)
  renderCategorySelect();
  itemNameInput.classList.remove('invalid');
  amountInput.classList.remove('invalid');
});

/* =====================
   Delete Transaction
   ===================== */
function deleteTransaction(id) {
  transactions = transactions.filter((t) => t.id !== id);
  saveTransactions();
  render();
}

/* =====================
   Sort
   ===================== */
sortSelect.addEventListener('change', () => {
  sortOrder = sortSelect.value;
  renderList();
});

function getSorted(arr) {
  const copy = [...arr];
  switch (sortOrder) {
    case 'date-asc':      return copy;                                              // oldest first (natural order)
    case 'date-desc':     return copy.reverse();                                    // newest first
    case 'amount-desc':   return copy.sort((a, b) => a.amount - b.amount);
    case 'amount-asc':    return copy.sort((a, b) => b.amount - a.amount);
    case 'category-asc':  return copy.sort((a, b) => b.category.localeCompare(a.category));
    case 'category-desc': return copy.sort((a, b) => a.category.localeCompare(b.category));
    default:              return copy.reverse();
  }
}

/* =====================
   Render
   ===================== */
function render() {
  renderBalance();
  renderList();
  renderChart();
  renderSummary();
}

function renderBalance() {
  const total = transactions.reduce((sum, t) => sum + t.amount, 0);
  totalBalanceEl.textContent = formatCurrency(total);
}

function renderList() {
  transactionList.querySelectorAll('.transaction-item').forEach((el) => el.remove());

  if (transactions.length === 0) {
    emptyMsg.style.display = 'block';
    return;
  }
  emptyMsg.style.display = 'none';

  getSorted(transactions).forEach((t) => {
    const item    = document.createElement('div');
    const isOver  = spendLimit > 0 && t.amount > spendLimit;
    item.className = 'transaction-item' + (isOver ? ' over-limit' : '');

    const color = getCategoryColor(t.category);

    item.innerHTML = `
      <div class="transaction-info">
        <span class="transaction-name">${escapeHtml(t.name)}</span>
        <span class="transaction-amount${isOver ? ' over-limit-amount' : ''}">${formatCurrency(t.amount)}${isOver ? ' <span class="limit-badge">over limit</span>' : ''}</span>
        <span class="transaction-category">
          <span class="cat-dot" style="background:${color};"></span>
          ${escapeHtml(t.category)}
        </span>
      </div>
      <button class="btn-delete" aria-label="Delete ${escapeHtml(t.name)}">Delete</button>
    `;

    item.querySelector('.btn-delete').addEventListener('click', () => deleteTransaction(t.id));
    transactionList.appendChild(item);
  });
}

function renderChart() {
  // Tally by category — use all known categories (not a fixed list)
  const totals = {};
  transactions.forEach((t) => {
    totals[t.category] = (totals[t.category] || 0) + t.amount;
  });

  const labels = Object.keys(totals).filter((k) => totals[k] > 0);
  const data   = labels.map((k) => totals[k]);
  const colors = labels.map((k) => getCategoryColor(k));

  // Always destroy old chart first
  if (chart) {
    chart.destroy();
    chart = null;
  }

  // No data → hide chart block, show placeholder, clear legend
  if (labels.length === 0) {
    chartWrapper.style.display  = 'none';
    chartEmptyMsg.style.display = 'block';
    chartLegend.innerHTML = '';
    return;
  }

  // Has data → show chart block, hide placeholder
  chartWrapper.style.display  = 'flex';
  chartEmptyMsg.style.display = 'none';

  const ctx = document.getElementById('spendingChart').getContext('2d');

  chart = new Chart(ctx, {
    type: 'pie',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: colors,
        borderWidth: 2,
        borderColor: '#fff',
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: { display: false },   // use our own legend below
        tooltip: {
          callbacks: {
            label(context) {
              const value = context.parsed;
              const total = context.dataset.data.reduce((a, b) => a + b, 0);
              const pct   = ((value / total) * 100).toFixed(1);
              return ` ${formatCurrency(value)} (${pct}%)`;
            },
          },
        },
      },
    },
  });

  // Build custom legend — only categories with actual spend
  chartLegend.innerHTML = labels
    .map((label, i) => `
      <span class="legend-item">
        <span class="legend-dot" style="background:${colors[i]};"></span>
        ${escapeHtml(label)}
      </span>`)
    .join('');
}

/* =====================
   Utilities
   ===================== */
function formatCurrency(amount) {
  return '$' + amount.toFixed(2);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

/* =====================
   Monthly Summary
   ===================== */
const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

let summaryYear  = new Date().getFullYear();
let summaryMonth = new Date().getMonth(); // 0-indexed

const prevMonthBtn      = document.getElementById('prevMonth');
const nextMonthBtn      = document.getElementById('nextMonth');
const summaryMonthLabel = document.getElementById('summaryMonthLabel');
const summaryTotalEl    = document.getElementById('summaryTotal');
const summaryBreakdown  = document.getElementById('summaryBreakdown');
const summaryListEl     = document.getElementById('summaryList');
const summaryEmptyMsg   = document.getElementById('summaryEmptyMsg');

prevMonthBtn.addEventListener('click', () => {
  summaryMonth--;
  if (summaryMonth < 0) { summaryMonth = 11; summaryYear--; }
  renderSummary();
});

nextMonthBtn.addEventListener('click', () => {
  summaryMonth++;
  if (summaryMonth > 11) { summaryMonth = 0; summaryYear++; }
  renderSummary();
});

function renderSummary() {
  summaryMonthLabel.textContent = `${MONTH_NAMES[summaryMonth]} ${summaryYear}`;

  // Filter to the viewed month (transaction id = Date.now() timestamp)
  const monthTx = transactions.filter((t) => {
    const d = new Date(t.id);
    return d.getFullYear() === summaryYear && d.getMonth() === summaryMonth;
  });

  const total = monthTx.reduce((sum, t) => sum + t.amount, 0);
  summaryTotalEl.textContent = formatCurrency(total);

  // Per-category breakdown bars
  const catTotals = {};
  monthTx.forEach((t) => {
    catTotals[t.category] = (catTotals[t.category] || 0) + t.amount;
  });

  summaryBreakdown.innerHTML = Object.keys(catTotals).length === 0 ? '' :
    Object.entries(catTotals)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, amt]) => {
        const color = getCategoryColor(cat);
        const pct   = total > 0 ? ((amt / total) * 100).toFixed(1) : '0.0';
        return `
          <div class="summary-cat-row">
            <span class="summary-cat-label">
              <span class="cat-dot" style="background:${color};"></span>
              ${escapeHtml(cat)}
            </span>
            <div class="summary-bar-wrap">
              <div class="summary-bar" style="width:${pct}%; background:${color};"></div>
            </div>
            <span class="summary-cat-amount">${formatCurrency(amt)}</span>
          </div>`;
      }).join('');

  // Transaction rows for this month
  summaryListEl.querySelectorAll('.summary-tx-item').forEach((el) => el.remove());

  if (monthTx.length === 0) {
    summaryEmptyMsg.style.display = 'block';
    return;
  }
  summaryEmptyMsg.style.display = 'none';

  // Newest first
  [...monthTx].reverse().forEach((t) => {
    const color   = getCategoryColor(t.category);
    const isOver  = spendLimit > 0 && t.amount > spendLimit;
    const dateStr = new Date(t.id).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    const item    = document.createElement('div');
    item.className = 'summary-tx-item' + (isOver ? ' over-limit' : '');
    item.innerHTML = `
      <span class="summary-tx-date">${dateStr}</span>
      <span class="summary-tx-name">${escapeHtml(t.name)}</span>
      <span class="transaction-category">
        <span class="cat-dot" style="background:${color};"></span>
        ${escapeHtml(t.category)}
      </span>
      <span class="summary-tx-amount${isOver ? ' over-limit-amount' : ''}">${formatCurrency(t.amount)}${isOver ? ' <span class="limit-badge">over limit</span>' : ''}</span>
    `;
    summaryListEl.appendChild(item);
  });
}

/* =====================
   Theme Toggle
   ===================== */
const STORAGE_KEY_THEME = 'expense_theme';
const themeToggle       = document.getElementById('themeToggle');

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeToggle.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(STORAGE_KEY_THEME, theme);
}

themeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

/* =====================
   Init
   ===================== */
applyTheme(localStorage.getItem(STORAGE_KEY_THEME) || 'light');
renderCategorySelect();
render();
