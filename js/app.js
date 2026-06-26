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
    const item = document.createElement('div');
    item.className = 'transaction-item';

    // Colored dot matching the category color
    const color = getCategoryColor(t.category);

    item.innerHTML = `
      <div class="transaction-info">
        <span class="transaction-name">${escapeHtml(t.name)}</span>
        <span class="transaction-amount">${formatCurrency(t.amount)}</span>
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
   Init
   ===================== */
renderCategorySelect();
render();
