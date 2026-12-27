'use strict';

const $ = (s) => document.querySelector(s);
const app = $('#app');
const modal = $('#modal');

const icons = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M2 3h3l3 14h12l3-10H6"/>',
  receipt: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h4"/>',
  box: '<path d="m12 2 10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10M7 4.5l10 5"/>',
  truck: '<path d="M1 5h14v12H1zM15 9h4l4 4v4h-8"/><circle cx="6" cy="18" r="2"/><circle cx="19" cy="18" r="2"/>',
  report: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 16V11m4 5V7m4 9v-3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h3M14 14h3M8 17h3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>',
  alert: '<path d="m12 3 10 18H2zM12 9v5m0 3h.01"/>',
  edit: '<path d="m15 5 4 4M4 20l4-1L21 6l-4-4L4 15z"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  print: '<path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v8H6zM17 12h.01"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  settings: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
};

const icon = (n) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  (icons[n] || icons.box) +
  '</svg>';

const esc = (x) =>
  String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const round = (x) => Math.round((Number(x) + Number.EPSILON) * 100) / 100;

const dateNow = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};

const dateFmt = (d) =>
  d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const qtyFmt = (x) => Number(x).toLocaleString('en-LK', { maximumFractionDigits: 3 });

const money = (x) => {
  const sym = state.settings?.currency_symbol || 'Rs.';
  return sym + ' ' + Number(x || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

// Application state hydrated from SQLite backend
const state = {
  authenticated: false,
  user: null,
  settings: {
    store_name: 'New Lanka Hardware',
    short_name: 'NL',
    tagline: 'Store management',
    address: 'Colombo Road, Sri Lanka',
    phone: '+94 11 234 5678',
    receipt_footer: 'Thank you for shopping at New Lanka Hardware!',
    currency_symbol: 'Rs.',
    invoice_prefix: 'INV-',
    purchase_prefix: 'PUR-',
  },
  roleConfig: {},
  products: [],
  sales: [],
  heldSales: [],
  purchases: [],
  snapshots: [],
  users: [],
  seq: { sale: 1, purchase: 1 },
  recentPos: [],
};

let page = 'dashboard';
let latestReceipt = null;
let expandedCart = false;
let cartFocusId = null;

let sale = blankSale();
let purchase = blankPurchase();
let filters = {
  products: '',
  cat: '',
  stockFilter: '',
  pos: '',
  posCat: '',
  sales: '',
  saleDate: '',
  saleStatus: '',
  purchases: '',
  purchaseDate: '',
  valuation: '',
};
let countDraft = { date: dateNow(), basis: 'price', items: {} };

function blankSale() {
  return { lines: [], customer: '', payment: 'Cash', discount: 0, discountMode: 'fixed', date: dateNow() };
}

function blankPurchase() {
  return { lines: [], supplier: '', reference: '', date: dateNow(), payment: 'Cash' };
}

// Role permissions matrix (mirrors backend/db.py)
const roleNames = {
  cashier: 'Cashier',
  admin: 'Admin',
  real: 'Real Admin',
  super: 'Super Admin',
};

const permissions = {
  cashier: { billing: true },
  admin: { dashboard: true, billing: true, products: true, purchase: true, purchases: true, sales: true },
  real: { dashboard: true, billing: true, products: true, purchase: true, purchases: true, sales: true, valuation: true, snapshots: true },
  super: { dashboard: true, billing: true, products: true, purchase: true, purchases: true, sales: true, valuation: true, snapshots: true, roles: true, users: true, settings: true },
};

const protectedPages = {
  cashier: [],
  admin: ['dashboard'],
  real: ['dashboard', 'sales', 'valuation', 'snapshots'],
  super: Object.keys(permissions.super),
};

const permissionLabels = {
  dashboard: 'Dashboard',
  billing: 'Daily billing',
  products: 'Products & stock',
  purchase: 'Add purchase bill',
  purchases: 'Purchase history',
  sales: 'Sales history',
  valuation: 'Annual stock valuation',
  snapshots: 'Saved stock reports',
  roles: 'Roles & permissions',
  users: 'Staff & users',
  settings: 'Store settings',
};

const fullFinancial = () => state.user && (state.user.role === 'real' || state.user.role === 'super');
const isSuper = () => state.user && state.user.role === 'super';

function roleCan(role, p) {
  if (!permissions[role]?.[p]) return false;
  if (protectedPages[role]?.includes(p)) return true;
  return state.roleConfig?.[role]?.[p] !== false;
}

const canView = (p) => Boolean(state.user && roleCan(state.user.role, p));

function requireAccess(p) {
  if (canView(p)) return true;
  toast('This feature is not available for ' + (state.user?.roleLabel || 'your role') + '.');
  return false;
}

function defaultPage() {
  return ['dashboard', 'billing', 'products', 'purchase', 'purchases', 'sales', 'valuation', 'snapshots', 'roles', 'users', 'settings'].find(canView) || 'paused';
}

const navGroups = [
  ['WORKSPACE', [['dashboard', 'Dashboard', 'dashboard'], ['billing', 'Daily billing', 'cart'], ['sales', 'Sales history', 'receipt']]],
  ['INVENTORY', [['products', 'Products & stock', 'box'], ['purchase', 'Add purchase bill', 'truck'], ['purchases', 'Purchase history', 'receipt']]],
  ['REPORTS', [['valuation', 'Annual stock audit', 'calendar'], ['snapshots', 'Saved stock reports', 'report']]],
  ['ADMINISTRATION', [['roles', 'Roles & permissions', 'settings'], ['users', 'Staff & users', 'users'], ['settings', 'Store settings', 'edit']]],
];

const titleOf = (p) => navGroups.flatMap((x) => x[1]).find((x) => x[0] === p)?.[1] || (p === 'paused' ? 'Access paused' : 'Dashboard');

// API helper
async function api(url, method = 'GET', body = null) {
  const opts = { method, headers: {} };
  if (body !== null) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.includes('/api/auth/login')) {
    state.authenticated = false;
    state.user = null;
    showLogin();
    throw new Error(data.error || 'Session expired. Please sign in again.');
  }
  if (!res.ok) {
    throw new Error(data.error || 'Request failed (' + res.status + ')');
  }
  return data;
}

async function loadBootstrap() {
  const data = await api('/api/bootstrap');
  state.settings = data.settings || state.settings;
  state.authenticated = Boolean(data.authenticated);
  state.user = data.user || null;
  if (!state.authenticated) {
    showLogin();
    return;
  }
  state.roleConfig = data.roleConfig || {};
  state.products = data.products || [];
  state.sales = data.sales || [];
  state.heldSales = data.heldSales || [];
  state.purchases = data.purchases || [];
  state.snapshots = data.snapshots || [];
  state.users = data.users || [];
  state.seq = data.seq || { sale: 1, purchase: 1 };
  applyBranding();
  showShell();
  render();
}

function applyBranding() {
  const s = state.settings;
  const name = s.store_name || 'New Lanka Hardware';
  const short = s.short_name || 'NLH';
  const tagline = s.tagline || 'Hardware & Building Materials';
  document.title = name + ' | Billing & Inventory';
  $('#loginStoreName').textContent = name.toUpperCase();
  $('#loginTagline').textContent = 'Billing & Inventory System';
  $('#brandName').textContent = name.toUpperCase();
  $('#brandTagline').textContent = tagline;
  $('#crumbBrand').textContent = name;
  $('#sidebarAvatar').textContent = short;
}

function showLogin() {
  applyBranding();
  document.body.classList.remove('pos-mode');
  $('#loginScreen').hidden = false;
  $('#appShell').hidden = true;
  $('#loginError').hidden = true;
  $('#loginPassword').value = '';
  setTimeout(() => $('#loginUsername')?.focus(), 50);
}

function showShell() {
  $('#loginScreen').hidden = true;
  $('#appShell').hidden = false;
}

// Login & Logout wiring
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = $('#loginError');
  const btnEl = $('#loginSubmit');
  errEl.hidden = true;
  btnEl.disabled = true;
  btnEl.textContent = 'Signing in…';
  try {
    await api('/api/auth/login', 'POST', {
      username: $('#loginUsername').value.trim(),
      password: $('#loginPassword').value,
    });
    await loadBootstrap();
    toast('Welcome, ' + (state.user?.fullName || 'User') + '.');
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  } finally {
    btnEl.disabled = false;
    btnEl.textContent = 'Sign in';
  }
});

$('#logoutButton').onclick = async () => {
  try {
    await api('/api/auth/logout', 'POST');
  } catch {}
  latestReceipt = null;
  sale = blankSale();
  purchase = blankPurchase();
  state.authenticated = false;
  state.user = null;
  showLogin();
  toast('Signed out.');
};

$('#passwordButton').innerHTML = icon('lock');
$('#passwordButton').onclick = changePasswordDialog;
$('#backupButton').innerHTML = icon('download');
$('#backupButton').onclick = backupDialog;
$('#menu').onclick = () => $('#sidebar').classList.toggle('open');
$('#today').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

// UI helpers
const btn = (label, onclick, kind = '', ic = '') =>
  '<button class="btn ' + kind + '" onclick="' + onclick + '">' + (ic ? icon(ic) : '') + label + '</button>';

const input = (label, name, value = '', type = 'text', attrs = '') =>
  '<div class="field"><label for="' + name + '">' + label + '</label><input id="' + name + '" name="' + name + '" type="' + type + '" value="' + esc(value) + '" ' + attrs + '></div>';

const select = (label, name, opts, value, attrs = '') =>
  '<div class="field"><label for="' + name + '">' + label + '</label><select id="' + name + '" name="' + name + '" ' + attrs + '>' + opts.map((o) => '<option value="' + esc(o) + '" ' + (o === value ? 'selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></div>';

const heading = (title, subtitle, actions = '') =>
  '<div class="page-title"><div><h1>' + title + '</h1><p class="subtitle">' + subtitle + '</p></div><div class="actions">' + actions + '</div></div>';

const search = (key, placeholder) =>
  '<div class="search">' + icon('search') + '<input value="' + esc(filters[key]) + '" placeholder="' + placeholder + '" aria-label="' + placeholder + '" oninput="setFilter(\'' + key + '\',this.value)"></div>';

const table = (headers, rows, empty = 'No records yet.') =>
  '<div class="table-wrap"><table><thead><tr>' +
  headers.map((h) => '<th>' + h + '</th>').join('') +
  '</tr></thead><tbody>' +
  (rows.length ? rows.join('') : '<tr><td colspan="' + headers.length + '"><div class="empty">' + empty + '</div></td></tr>') +
  '</tbody></table></div>';

const metric = (label, value, meta, ic, color = '') =>
  '<div class="metric"><div class="metric-top">' + label + '<span class="iconbox ' + color + '">' + icon(ic) + '</span></div><strong>' + value + '</strong><small>' + meta + '</small></div>';

const card = (title, content, actions = '') =>
  '<section class="card"><div class="card-head"><h2>' + title + '</h2>' + actions + '</div>' + content + '</section>';

const product = (id) => state.products.find((p) => p.id === id);
const categories = () => [...new Set(state.products.map((p) => p.category).filter(Boolean))].sort();
const stockBadge = (p) => (p.stock <= 0 ? '<span class="tag red">Out of stock</span>' : p.stock <= p.alert ? '<span class="tag warn">Low stock</span>' : '<span class="tag">In stock</span>');
const lowStock = () => state.products.filter((p) => p.stock <= p.alert);
const stockValue = (basis = 'cost') => state.products.reduce((s, p) => s + p.stock * p[basis], 0);

let toastTimer;
function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3500);
}

function openModal(title, content, footer = '', wide = false) {
  modal.innerHTML =
    '<section class="dialog ' + (wide ? 'wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
    '<div class="card-head"><h2>' + title + '</h2><button class="icon-btn" aria-label="Close" onclick="closeModal()">' + icon('x') + '</button></div>' +
    '<div class="card-body">' + content + '</div>' +
    (footer ? '<div class="dialog-footer">' + footer + '</div>' : '') +
    '</section>';
  modal.hidden = false;
}

function closeModal() {
  modal.hidden = true;
  modal.innerHTML = '';
}

modal.addEventListener('click', (e) => {
  if (e.target === modal) closeModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

function go(p) {
  if (p !== 'paused' && !canView(p)) p = defaultPage();
  location.hash = p;
  if (page === p) render();
}

function setFilter(key, value) {
  filters[key] = value;
  const el = document.activeElement;
  const selection = el?.selectionStart;
  render();
  if (el && el.tagName === 'INPUT') {
    const same = app.querySelector('input[oninput*="' + key + '"]');
    if (same) {
      same.focus();
      try {
        same.setSelectionRange(selection, selection);
      } catch {}
    }
  }
}

function setDateFilter(k, v) {
  filters[k] = v;
  render();
}

function catFilter(key) {
  return (
    '<select class="control" aria-label="Filter category" onchange="setFilter(\'' +
    key +
    '\',this.value)"><option value="">All categories</option>' +
    categories()
      .map((c) => '<option ' + (filters[key] === c ? 'selected' : '') + ' value="' + esc(c) + '">' + esc(c) + '</option>')
      .join('') +
    '</select>'
  );
}

function render() {
  if (!state.authenticated) return;
  const priorPos = {
    cart: document.querySelector('.pos-lines')?.scrollTop || 0,
    catalog: document.querySelector('.pos-results')?.scrollTop || 0,
    categories: document.querySelector('.pos-categories')?.scrollLeft || 0,
  };
  page = location.hash.slice(1) || defaultPage();
  if (!canView(page) && page !== 'paused') {
    page = defaultPage();
    history.replaceState(null, '', '#' + page);
  }
  if (page === 'paused' && defaultPage() !== 'paused') {
    page = defaultPage();
    history.replaceState(null, '', '#' + page);
  }
  document.body.classList.toggle('pos-mode', page === 'billing');
  $('#crumb').textContent = titleOf(page);
  $('#sidebarUser').textContent = state.user.fullName;
  $('#sidebarRole').textContent = state.user.roleLabel;
  $('#userChip').innerHTML = esc(state.user.fullName) + ' <span>· ' + esc(state.user.roleLabel) + '</span>';
  $('#backupButton').hidden = !fullFinancial();

  $('#nav').innerHTML = navGroups
    .map((g) => {
      const available = g[1].filter((x) => canView(x[0]));
      return available.length
        ? '<div class="nav-label">' + g[0] + '</div>' + available.map(([id, label, ic]) => '<a href="#' + id + '" class="' + (page === id ? 'active' : '') + '">' + icon(ic) + label + '</a>').join('')
        : '';
    })
    .join('');

  const views = {
    dashboard,
    billing,
    sales: salesPage,
    products: productsPage,
    purchase: purchasePage,
    purchases: purchasesPage,
    valuation: valuationPage,
    snapshots: snapshotPage,
    roles: rolePage,
    users: usersPage,
    settings: settingsPage,
    paused: pausedPage,
  };
  app.innerHTML = (views[page] || pausedPage)();
  $('#sidebar').classList.remove('open');
  if (page === 'billing') restorePosScroll(priorPos);
}

window.addEventListener('hashchange', render);

// ==================== DASHBOARD ====================
function dashboard() {
  if (!fullFinancial()) return operationsDashboard();
  const today = dateNow();
  const salesToday = state.sales.filter((s) => s.date === today);
  const purchasesToday = state.purchases.filter((p) => p.date === today);
  const dueSales = state.sales.filter((s) => s.status === 'Due');
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    return {
      date: [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'),
      label: d.toLocaleDateString('en-GB', { weekday: 'short' }),
    };
  }).map((d) => ({ ...d, total: state.sales.filter((s) => s.date === d.date).reduce((a, s) => a + s.total, 0) }));
  const max = Math.max(1, ...days.map((d) => d.total));
  const storeName = esc(state.settings.store_name || 'New Lanka Hardware');

  return (
    heading(
      'Store overview',
      'Manage sales, purchases and inventory for ' + storeName + '.',
      (canView('purchase') ? btn('Add purchase bill', "go('purchase')", '', 'plus') : '') +
        (canView('billing') ? btn('New sale', "go('billing')", 'primary', 'plus') : '')
    ) +
    '<div class="hero"><div><h2>Ready for business.</h2><p>Create a customer bill, settle due invoices, or receive supplier stock for ' + storeName + '.</p></div>' +
    (canView('billing') ? btn('Open billing counter', "go('billing')", '', 'cart') : '') +
    '</div>' +
    '<div class="metric-grid">' +
    metric('Today’s sales', money(salesToday.reduce((n, s) => n + s.total, 0)), salesToday.length + ' completed sales', 'money') +
    metric('Today’s purchases', money(purchasesToday.reduce((n, p) => n + p.total, 0)), purchasesToday.length + ' purchase bills', 'truck', 'blue') +
    metric('Stock value (cost)', money(stockValue()), state.products.length + ' products', 'box', 'gold') +
    metric('Outstanding dues', money(dueSales.reduce((n, s) => n + s.total, 0)), dueSales.length + ' unpaid credit bills · ' + lowStock().length + ' low stock', 'alert', 'red') +
    '</div>' +
    '<div class="grid2">' +
    card(
      'Sales · Last 7 days',
      '<div class="card-body"><h2>' +
        money(days.reduce((a, d) => a + d.total, 0)) +
        '</h2><p>Total billed sales</p><div class="chart">' +
        days
          .map(
            (d) =>
              '<div class="chart-col"><div class="bar-track"><div class="bar" style="height:' +
              Math.max(2, (d.total / max) * 100) +
              '%" title="' +
              money(d.total) +
              '"></div></div><span>' +
              d.label +
              '</span></div>'
          )
          .join('') +
        '</div></div>'
    ) +
    card(
      'Quick actions',
      '<div class="card-body quicklist">' +
        [
          ['billing', 'cart', 'Create sales bill', 'Sell products and print invoice'],
          ['purchase', 'truck', 'Receive stock', 'Enter supplier purchase bill'],
          ['products', 'box', 'Manage products', 'Add and edit product details'],
          ['valuation', 'calendar', 'Annual stock check', 'Count and value inventory'],
        ]
          .filter((x) => canView(x[0]))
          .map((x) => '<button class="quick" onclick="go(\'' + x[0] + '\')"><span class="iconbox">' + icon(x[1]) + '</span><div><strong>' + x[2] + '</strong><small>' + x[3] + '</small></div></button>')
          .join('') +
        '</div>'
    ) +
    '</div>' +
    '<div class="grid2">' +
    card(
      'Recent sales',
      table(
        ['Invoice', 'Date', 'Customer', 'Status', 'Amount', ''],
        state.sales
          .slice(0, 5)
          .map(
            (s) =>
              '<tr><td><strong>' +
              esc(s.no) +
              '</strong></td><td>' +
              dateFmt(s.date) +
              '</td><td>' +
              esc(s.customer) +
              '</td><td><span class="tag ' +
              (s.status === 'Due' ? 'warn' : '') +
              '">' +
              esc(s.status || 'Paid') +
              '</span></td><td>' +
              money(s.total) +
              '</td><td>' +
              btn('View', "viewSale('" + s.id + "')", 'small', 'eye') +
              '</td></tr>'
          ),
        'No sales recorded. Create a new sale to begin.'
      ),
      btn('All sales', "go('sales')", 'small')
    ) +
    card(
      'Stock alerts',
      table(
        ['Product', 'Stock', 'Status'],
        lowStock()
          .slice(0, 5)
          .map((p) => '<tr><td><strong>' + esc(p.name) + '</strong></td><td>' + qtyFmt(p.stock) + ' ' + esc(p.unit) + '</td><td>' + stockBadge(p) + '</td></tr>'),
        'All products have sufficient stock.'
      ),
      canView('products') ? btn('Products', "go('products')", 'small') : ''
    ) +
    '</div>'
  );
}

function operationsDashboard() {
  const today = dateNow();
  return (
    heading(
      'Operations overview',
      'Manage products and purchase bills. Confidential financial totals are restricted.',
      (canView('purchase') ? btn('Add purchase bill', "go('purchase')", '', 'plus') : '') +
        (canView('billing') ? btn('New sale', "go('billing')", 'primary', 'plus') : '')
    ) +
    '<div class="role-notice">' +
    icon('settings') +
    '<div><strong>Operational access</strong><p>Sales amounts, financial totals and stock valuations are available only to Real Admin and Super Admin.</p></div></div>' +
    '<div class="metric-grid">' +
    metric('Products', state.products.length, 'Catalogue items', 'box') +
    metric('Low stock items', lowStock().length, 'Needs attention', 'alert', 'red') +
    metric('Today’s purchase bills', state.purchases.filter((p) => p.date === today).length, 'Received purchases', 'truck', 'blue') +
    metric('Today’s invoices', state.sales.filter((s) => s.date === today).length, 'Operational count', 'receipt', 'gold') +
    '</div>' +
    '<div class="grid2">' +
    card(
      'Quick actions',
      '<div class="card-body quicklist">' +
        [
          ['billing', 'cart', 'Create sales bill', 'Open billing counter'],
          ['purchase', 'truck', 'Receive stock', 'Enter supplier bill'],
          ['products', 'box', 'Manage products', 'Product prices and quantities'],
          ['sales', 'receipt', 'Sales history', 'View invoice references'],
        ]
          .filter((x) => canView(x[0]))
          .map((x) => '<button class="quick" onclick="go(\'' + x[0] + '\')"><span class="iconbox">' + icon(x[1]) + '</span><div><strong>' + x[2] + '</strong><small>' + x[3] + '</small></div></button>')
          .join('') +
        '</div>'
    ) +
    card(
      'Stock alerts',
      table(
        ['Product', 'Stock', 'Status'],
        lowStock()
          .slice(0, 6)
          .map((p) => '<tr><td><strong>' + esc(p.name) + '</strong></td><td>' + qtyFmt(p.stock) + ' ' + esc(p.unit) + '</td><td>' + stockBadge(p) + '</td></tr>'),
        'All products have sufficient stock.'
      ),
      canView('products') ? btn('Products', "go('products')", 'small') : ''
    ) +
    '</div>'
  );
}

function pausedPage() {
  return (
    heading('Access paused', 'No functions are enabled for your role.') +
    '<div class="card card-body"><h2>' +
    esc(state.user?.roleLabel || '') +
    '</h2><p class="subtitle">Contact Super Admin to enable modules for this role.</p></div>'
  );
}

// ==================== PRODUCTS ====================
function productsPage() {
  const q = filters.products.toLowerCase();
  const rows = state.products.filter(
    (p) =>
      (!filters.cat || p.category === filters.cat) &&
      (!filters.stockFilter ||
        (filters.stockFilter === 'low' && p.stock > 0 && p.stock <= p.alert) ||
        (filters.stockFilter === 'out' && p.stock <= 0)) &&
      [p.name, p.sku, p.barcode || '', p.category].join(' ').toLowerCase().includes(q)
  );
  return (
    heading(
      'Products & stock',
      'Search and maintain your product catalogue, prices and stock levels.',
      (fullFinancial() ? btn('Export stock', 'exportProducts()', '', 'download') : '') + btn('Add product', 'editProduct()', 'primary', 'plus')
    ) +
    '<div class="metric-grid">' +
    metric('Products', state.products.length, 'Catalogue items', 'box') +
    metric('Low / out of stock', lowStock().length, 'Needs attention', 'alert', 'red') +
    (fullFinancial()
      ? metric('Cost value', money(stockValue()), 'Current inventory', 'money', 'blue') +
        metric('Selling value', money(stockValue('price')), 'Current inventory', 'report', 'gold')
      : '') +
    '</div>' +
    card(
      'Product list',
      '<div class="toolbar">' +
        search('products', 'Search name, SKU, barcode or category') +
        catFilter('cat') +
        '<select class="control" aria-label="Stock status filter" onchange="setFilter(\'stockFilter\',this.value)"><option value="">All stock</option><option value="low" ' +
        (filters.stockFilter === 'low' ? 'selected' : '') +
        '>Low stock</option><option value="out" ' +
        (filters.stockFilter === 'out' ? 'selected' : '') +
        '>Out of stock</option></select>' +
        '<span class="status-label">' +
        rows.length +
        ' products</span></div>' +
        table(
          ['Product', 'Category', 'Cost price', 'Selling price', 'Stock', 'Status', 'Actions'],
          rows.map(
            (p) =>
              '<tr><td><div class="inventory-name"><span class="product-symbol">' +
              icon('box') +
              '</span><div><strong>' +
              esc(p.name) +
              '</strong><small>' +
              esc(p.sku) +
              (p.barcode ? ' · ' + esc(p.barcode) : '') +
              '</small></div></div></td><td>' +
              esc(p.category) +
              '</td><td>' +
              money(p.cost) +
              '</td><td>' +
              money(p.price) +
              '</td><td><strong>' +
              qtyFmt(p.stock) +
              '</strong> ' +
              esc(p.unit) +
              '</td><td>' +
              stockBadge(p) +
              '</td><td><div class="actions">' +
              btn('Edit', "editProduct('" + p.id + "')", 'small', 'edit') +
              btn('', "deleteProduct('" + p.id + "')", 'small danger', 'trash') +
              '</div></td></tr>'
          ),
          'No products match your search.'
        )
    )
  );
}

function editProduct(id) {
  if (!requireAccess('products')) return;
  const p = id ? product(id) : null;
  const sym = state.settings.currency_symbol || 'Rs.';
  openModal(
    p ? 'Edit hardware item' : 'Add hardware item',
    '<form id="productForm" class="form-grid" onsubmit="saveProduct(event,\'' +
      (id || '') +
      '\')">' +
      input('Item name', 'productName', p?.name || '', 'text', 'required placeholder="e.g. PVC Pipe 1 inch (4 m)"') +
      input('Item code / SKU (auto if blank)', 'productSku', p?.sku || '', 'text', 'placeholder="e.g. PL001"') +
      input('Barcode (optional)', 'productBarcode', p?.barcode || '', 'text', 'placeholder="Scan or type barcode"') +
      input('Category', 'productCategory', p?.category || '', 'text', 'required list="cats" placeholder="e.g. Plumbing, Electrical"') +
      '<datalist id="cats">' +
      categories().map((c) => '<option value="' + esc(c) + '">').join('') +
      '</datalist>' +
      input('Unit (pcs, m, kg, bag, tin…)', 'productUnit', p?.unit || 'pcs', 'text', 'required') +
      input('Low stock alert level', 'productAlert', p?.alert ?? 5, 'number', 'min="0" step="0.001" required') +
      input('Buying / Cost price (' + sym + ')', 'productCost', p?.cost ?? 0, 'number', 'min="0" step="0.01" required oninput="updateProductMargin()"') +
      input('Selling price (' + sym + ')', 'productPrice', p?.price ?? 0, 'number', 'min="0" step="0.01" required oninput="updateProductMargin()"') +
      input(p ? 'Current stock quantity' : 'Opening stock quantity', 'productStock', p?.stock ?? 0, 'number', 'min="0" step="0.001" required') +
      '<div class="field"><label>Estimated profit per unit</label><div class="note" id="productMarginBox" style="margin:0">—</div></div>' +
      '<div class="span2 note">Tip: When new stock arrives from a supplier, use <strong>Add purchase bill</strong> so your purchase history and average cost stay accurate.</div></form>',
    btn('Cancel', 'closeModal()') + '<button class="btn primary" type="submit" form="productForm">' + icon('check') + 'Save item</button>'
  );
  updateProductMargin();
}

function updateProductMargin() {
  const box = $('#productMarginBox');
  if (!box) return;
  const cost = Number($('#productCost')?.value || 0);
  const price = Number($('#productPrice')?.value || 0);
  const profit = round(price - cost);
  const pct = cost > 0 ? Math.round((profit / cost) * 100) : 0;
  box.textContent = money(profit) + (cost > 0 ? ' (' + pct + '% markup)' : '');
}

async function saveProduct(e, id) {
  e.preventDefault();
  if (!requireAccess('products')) return;
  const f = new FormData(e.target);
  const payload = {
    name: f.get('productName').trim(),
    sku: f.get('productSku').trim(),
    barcode: f.get('productBarcode').trim(),
    category: f.get('productCategory').trim(),
    unit: f.get('productUnit').trim(),
    cost: Number(f.get('productCost')),
    price: Number(f.get('productPrice')),
    stock: Number(f.get('productStock')),
    alert: Number(f.get('productAlert')),
  };
  try {
    const res = id ? await api('/api/products/' + id, 'PUT', payload) : await api('/api/products', 'POST', payload);
    if (id) {
      const idx = state.products.findIndex((x) => x.id === id);
      if (idx >= 0) state.products[idx] = res.product;
    } else {
      state.products.push(res.product);
      state.products.sort((a, b) => a.name.localeCompare(b.name));
    }
    closeModal();
    render();
    toast('Product saved.');
  } catch (err) {
    toast(err.message);
  }
}

async function deleteProduct(id) {
  if (!requireAccess('products')) return;
  const p = product(id);
  if (!p || !confirm('Remove "' + p.name + '" from active products?')) return;
  try {
    await api('/api/products/' + id, 'DELETE');
    state.products = state.products.filter((x) => x.id !== id);
    render();
    toast('Product removed.');
  } catch (err) {
    toast(err.message);
  }
}

// ==================== POS / DAILY BILLING ====================
function lineGross(l) {
  return round(l.qty * l.price);
}
function lineDiscount(l) {
  const value = Math.max(0, Number(l.itemDiscountValue) || 0);
  return round(Math.min(lineGross(l), l.itemDiscountMode === 'percent' ? (lineGross(l) * Math.min(100, value)) / 100 : l.qty * Math.min(l.price, value)));
}
function lineNet(l) {
  return round(lineGross(l) - lineDiscount(l));
}
function lineDiscountLabel(l) {
  return lineDiscount(l) > 0 ? (l.itemDiscountMode === 'percent' ? qtyFmt(l.itemDiscountValue) + '% off' : money(l.itemDiscountValue) + ' off/unit') : 'Discount';
}
function saleGross() {
  return round(sale.lines.reduce((n, l) => n + lineGross(l), 0));
}
function saleItemDiscount() {
  return round(sale.lines.reduce((n, l) => n + lineDiscount(l), 0));
}
function saleSubtotal() {
  return round(saleGross() - saleItemDiscount());
}
function discountAmount() {
  return round(sale.discountMode === 'percent' ? (saleSubtotal() * sale.discount) / 100 : sale.discount);
}
function totalPayable() {
  return Math.max(0, round(saleSubtotal() - discountAmount()));
}
function draftPayable(d) {
  const sub = round(d.lines.reduce((n, l) => n + lineNet(l), 0));
  return Math.max(0, round(sub - (d.discountMode === 'percent' ? (sub * d.discount) / 100 : d.discount)));
}

function setPosCategory(cat) {
  filters.posCat = cat;
  render();
  document.querySelector('.pos-chip.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function toggleCartView() {
  expandedCart = !expandedCart;
  render();
}

function restorePosScroll(prior) {
  const area = document.querySelector('.pos-lines');
  const catalog = document.querySelector('.pos-results');
  const cats = document.querySelector('.pos-categories');
  if (catalog) catalog.scrollTop = prior.catalog;
  if (cats) cats.scrollLeft = prior.categories;
  if (!area) return;
  area.scrollTop = prior.cart;
  if (cartFocusId && window.innerWidth > 760) {
    const row = [...area.querySelectorAll('tr[data-cart-id]')].find((r) => r.dataset.cartId === cartFocusId);
    if (row) {
      const a = area.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      const header = area.querySelector('thead').getBoundingClientRect().height;
      if (r.bottom > a.bottom) area.scrollTop += r.bottom - a.bottom + 2;
      else if (r.top < a.top + header) area.scrollTop -= a.top + header - r.top;
    }
  }
  cartFocusId = null;
}

function billing() {
  const q = filters.pos.toLowerCase().trim();
  const recent = state.recentPos || [];
  const cat = filters.posCat;
  const filtered = state.products.filter(
    (p) =>
      (!cat || (cat === '__recent' && recent.includes(p.id)) || p.category === cat) &&
      [p.sku, p.name, p.category, p.barcode || ''].join(' ').toLowerCase().includes(q)
  );
  if (cat === '__recent') filtered.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));

  const held = state.heldSales || [];
  const dateLabel = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const invPrefix = state.settings.invoice_prefix || 'INV-';
  const storeName = esc(state.settings.store_name || 'New Lanka Hardware');
  const shortName = esc(state.settings.short_name || 'NL');
  const catChip = (value, label, count) =>
    '<button class="pos-chip ' + (cat === value ? 'active' : '') + '" data-category="' + esc(value) + '" onclick="setPosCategory(this.dataset.category)">' + label + ' <span>' + count + '</span></button>';

  return (
    '<div class="pos-screen"><div class="pos-header"><a href="#dashboard" class="pos-brand"><img src="assets/nlh-logo.jpg" alt="' +
    storeName +
    '" class="brand-logo"><div><b>' +
    storeName.toUpperCase() +
    '</b><small>Billing counter · ' +
    esc(state.user.fullName) +
    '</small></div></a><div class="pos-date">' +
    icon('calendar') +
    dateLabel +
    '</div><span class="pos-counter">Daily Billing</span><div class="pos-header-actions">' +
    (canView('products') ? btn('Add product', 'editProduct()', '', 'plus') : '') +
    (canView('sales') ? btn('Sales history', "go('sales')", '', 'receipt') : '') +
    (canView('dashboard') ? btn('Dashboard', "go('dashboard')", '', 'dashboard') + btn('Close POS', "go('dashboard')", 'danger', 'x') : '') +
    btn('Sign out', "$('#logoutButton').click()", '', 'lock') +
    '</div></div>' +
    '<div class="pos-workspace ' +
    (expandedCart ? 'cart-expanded' : '') +
    '"><section class="pos-catalog"><div class="pos-filters"><div class="pos-search">' +
    icon('search') +
    '<input id="posSearch" autocomplete="off" value="' +
    esc(filters.pos) +
    '" placeholder="Enter product name, SKU or scan barcode" aria-label="Search products" oninput="setFilter(\'pos\',this.value)" onkeydown="posSearchKey(event)"></div><div class="pos-categories">' +
    catChip('', 'All', state.products.length) +
    catChip('__recent', 'Recent', recent.filter((id) => product(id)).length) +
    categories()
      .map((c) => catChip(c, esc(c), state.products.filter((p) => p.category === c).length))
      .join('') +
    '</div></div>' +
    '<div class="pos-results"><div class="pos-results-head"><span>' +
    filtered.length +
    ' product' +
    (filtered.length === 1 ? '' : 's') +
    '</span><button class="btn ghost small" onclick="filters.pos=\'\';filters.posCat=\'\';render()">Clear filters</button></div><div class="pos-grid">' +
    (filtered.length
      ? filtered
          .map(
            (p) =>
              '<article class="pos-product ' +
              (p.stock <= 0 ? 'unavailable' : p.stock <= p.alert ? 'low' : '') +
              '"><button class="pos-product-select" ' +
              (p.stock <= 0 ? 'disabled' : '') +
              ' onclick="addSale(\'' +
              p.id +
              '\')" aria-label="Add ' +
              esc(p.name) +
              ' to bill"><div class="pos-product-code">' +
              esc(p.sku) +
              '</div><div class="pos-product-name">' +
              esc(p.name) +
              '</div><div class="pos-product-price">' +
              money(p.price) +
              '</div><div class="pos-product-line"></div><div class="pos-product-category">' +
              icon('box') +
              esc(p.category) +
              '</div><div class="pos-product-bottom"><span class="stock-pill ' +
              (p.stock <= 0 ? 'soldout' : p.stock <= p.alert ? 'lowstock' : 'available') +
              '">' +
              icon(p.stock <= p.alert ? 'alert' : 'box') +
              (p.stock <= 0 ? 'Out of stock' : 'Stock: ' + qtyFmt(p.stock)) +
              '</span><span>Unit: ' +
              esc(p.unit) +
              '</span></div></button><button class="pos-card-detail" title="Product details" aria-label="Details for ' +
              esc(p.name) +
              '" onclick="viewPosProduct(\'' +
              p.id +
              '\')">⋮</button></article>'
          )
          .join('')
      : '<div class="empty pos-empty">No matching products. Try another search.</div>') +
    '</div></div></section>' +
    '<section class="pos-cart"><div class="pos-cart-head"><div class="pos-customer"><span class="pos-customer-icon">' +
    icon('receipt') +
    '</span><input id="posCustomer" placeholder="Walk-in Customer" aria-label="Customer name" value="' +
    esc(sale.customer) +
    '" oninput="sale.customer=this.value"></div><button class="pos-customer-add" title="Enter customer name" aria-label="Enter customer name" onclick="document.getElementById(\'posCustomer\').focus()">' +
    icon('plus') +
    '</button></div>' +
    '<div class="pos-bill-meta"><b>' +
    esc(invPrefix) +
    String(state.seq.sale || 1).padStart(5, '0') +
    '</b><button class="cart-expand-btn" onclick="toggleCartView()" aria-pressed="' +
    expandedCart +
    '">' +
    (expandedCart ? 'Show product grid' : 'Expand cart') +
    '</button><input type="date" aria-label="Bill date" value="' +
    esc(sale.date) +
    '" onchange="sale.date=this.value"></div>' +
    '<div class="pos-lines"><table class="pos-table"><thead><tr><th>PRODUCT</th><th class="price-cell">PRICE</th><th>QTY</th><th class="subtotal-cell">SUBTOTAL</th><th>ACTIONS</th></tr></thead><tbody>' +
    (sale.lines.length
      ? sale.lines
          .map((l) => {
            const p = product(l.id);
            return (
              '<tr data-cart-id="' +
              l.id +
              '"><td class="pos-line-name"><strong>' +
              esc(p.name) +
              '</strong><small>' +
              esc(p.sku) +
              ' · ' +
              esc(p.unit) +
              '</small></td><td class="price-cell">' +
              money(l.price) +
              '</td><td><div class="pos-qty"><button aria-label="Decrease quantity" onclick="stepSale(\'' +
              l.id +
              '\',-1)">−</button><input type="number" min="0.001" step="0.001" value="' +
              l.qty +
              '" aria-label="Quantity for ' +
              esc(p.name) +
              '" oninput="inputSaleQty(\'' +
              l.id +
              '\',this)" onchange="validateSaleQty(\'' +
              l.id +
              '\',this)"><button aria-label="Increase quantity" onclick="stepSale(\'' +
              l.id +
              '\',1)">+</button></div></td><td class="subtotal-cell"><b data-line-total="' +
              l.id +
              '">' +
              money(lineNet(l)) +
              '</b><small class="line-discount-amount" data-line-discount="' +
              l.id +
              '">' +
              (lineDiscount(l) > 0 ? '− ' + money(lineDiscount(l)) : '') +
              '</small></td><td><div class="pos-row-actions"><button class="discount-action ' +
              (lineDiscount(l) > 0 ? 'applied' : '') +
              '" title="' +
              esc(lineDiscountLabel(l)) +
              '" aria-label="Discount for ' +
              esc(p.name) +
              '" onclick="editItemDiscount(\'' +
              l.id +
              '\')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1.3"/><path d="m11 15 5-5"/></svg></button><button title="Edit unit price" aria-label="Edit price of ' +
              esc(p.name) +
              '" onclick="editLinePrice(\'' +
              l.id +
              '\')">' +
              icon('edit') +
              '</button><button class="remove" title="Remove item" aria-label="Remove ' +
              esc(p.name) +
              '" onclick="removeSale(\'' +
              l.id +
              '\')">' +
              icon('x') +
              '</button></div></td></tr>'
            );
          })
          .join('')
      : '<tr><td colspan="5"><div class="pos-empty-cart"><span class="pos-empty-icon">' +
        icon('cart') +
        '</span><b>Bill is empty</b><span>Select products to begin billing.</span></div></td></tr>') +
    '</tbody></table></div>' +
    '<div class="pos-checkout"><div class="pos-totals"><div><span>Items</span><b id="posItems">' +
    sale.lines.length +
    '</b></div><div><span>Subtotal</span><b id="posSubtotal">' +
    money(saleGross()) +
    '</b></div><div><span>Item discounts</span><b id="posItemDiscount">− ' +
    money(saleItemDiscount()) +
    '</b></div><div><span>Bill discount</span><b id="posDiscountAmount">− ' +
    money(discountAmount()) +
    '</b></div></div>' +
    '<div class="pos-discount"><div class="discount-switch"><label><input type="radio" name="discountMode" value="fixed" ' +
    (sale.discountMode !== 'percent' ? 'checked' : '') +
    ' onchange="switchDiscount(\'fixed\')"> Fixed</label><label><input type="radio" name="discountMode" value="percent" ' +
    (sale.discountMode === 'percent' ? 'checked' : '') +
    ' onchange="switchDiscount(\'percent\')"> %</label></div><input type="number" min="0" step="0.01" aria-label="Bill discount" placeholder="Bill discount" value="' +
    (sale.discount || '') +
    '" oninput="updatePosDiscount(this)"></div>' +
    '<div class="pos-secondary-actions"><button class="pos-action hold" onclick="holdCurrentBill()" ' +
    (!sale.lines.length ? 'disabled' : '') +
    '>Ⅱ Hold bill</button><button class="pos-action held" onclick="showHeldBills()">' +
    icon('receipt') +
    'Held (' +
    held.length +
    ')</button>' +
    (canView('sales') ? '<button class="pos-action history" onclick="go(\'sales\')">' + icon('calendar') + 'Sales history</button>' : '') +
    '</div>' +
    '<div class="pos-pay-actions"><button class="pos-pay other" ' +
    (!sale.lines.length ? 'disabled' : '') +
    ' onclick="otherPayment()">' +
    icon('receipt') +
    'Other</button><button class="pos-pay cash" ' +
    (!sale.lines.length ? 'disabled' : '') +
    ' onclick="cashPaymentDialog()">' +
    icon('money') +
    'Cash</button><button class="pos-pay credit" ' +
    (!sale.lines.length ? 'disabled' : '') +
    ' onclick="paySale(\'Credit\')">' +
    icon('calendar') +
    'Due</button></div>' +
    '<div class="pos-final"><div><span>TOTAL PAYABLE</span><strong id="posPayable">' +
    money(totalPayable()) +
    '</strong></div><button class="pos-cancel" onclick="clearSale()">' +
    icon('x') +
    ' Cancel</button></div></div></section></div></div>'
  );
}

function posSearchKey(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const q = filters.pos.trim().toLowerCase();
  const matches = state.products.filter((p) => p.sku.toLowerCase() === q || String(p.barcode || '').toLowerCase() === q);
  if (matches.length === 1) {
    addSale(matches[0].id);
    filters.pos = '';
    render();
    document.getElementById('posSearch')?.focus();
  }
}

function viewPosProduct(id) {
  const p = product(id);
  if (!p) return;
  openModal(
    'Product details',
    '<div class="form-grid"><div><span class="muted">Product</span><h2>' +
      esc(p.name) +
      '</h2></div><div><span class="muted">Code</span><h3>' +
      esc(p.sku) +
      '</h3></div><div><span class="muted">Selling price</span><h2>' +
      money(p.price) +
      '</h2></div><div><span class="muted">Available stock</span><h2>' +
      qtyFmt(p.stock) +
      ' ' +
      esc(p.unit) +
      '</h2></div></div><div class="note">' +
      esc(p.category) +
      ' · ' +
      esc(p.unit) +
      (p.barcode ? ' · Barcode: ' + esc(p.barcode) : '') +
      '</div>',
    btn('Close', 'closeModal()') + (p.stock > 0 ? btn('Add to bill', "closeModal();addSale('" + id + "')", 'primary', 'plus') : '')
  );
}

function addSale(id) {
  const p = product(id);
  if (!p || p.stock <= 0) return toast('Out of stock.');
  const l = sale.lines.find((x) => x.id === id);
  if (l) {
    if (l.qty + 1 > p.stock) return toast('Available stock: ' + qtyFmt(p.stock));
    l.qty = Math.round((l.qty + 1) * 1000) / 1000;
  } else {
    sale.lines.push({ id, qty: Math.min(1, p.stock), price: p.price });
  }
  state.recentPos = [id, ...state.recentPos.filter((x) => x !== id)].slice(0, 40);
  cartFocusId = id;
  render();
}

function changeSale(id, qty) {
  const l = sale.lines.find((x) => x.id === id);
  const p = product(id);
  if (!l) return;
  if (qty <= 0) return removeSale(id);
  if (!Number.isFinite(qty) || qty > p.stock) {
    toast('Available stock: ' + qtyFmt(p.stock));
    render();
    return;
  }
  l.qty = Math.round(qty * 1000) / 1000;
  if (sale.discountMode !== 'percent') sale.discount = Math.min(sale.discount, saleSubtotal());
  render();
}

function stepSale(id, delta) {
  const l = sale.lines.find((x) => x.id === id);
  if (l) changeSale(id, l.qty + delta);
}

function refreshPosTotals() {
  if (sale.discountMode !== 'percent' && sale.discount > saleSubtotal()) {
    sale.discount = saleSubtotal();
    const d = document.querySelector('.pos-discount>input');
    if (d) d.value = sale.discount;
  }
  const map = {
    posItems: sale.lines.length,
    posSubtotal: money(saleGross()),
    posItemDiscount: '− ' + money(saleItemDiscount()),
    posDiscountAmount: '− ' + money(discountAmount()),
    posPayable: money(totalPayable()),
  };
  Object.entries(map).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  });
}

function inputSaleQty(id, el) {
  const l = sale.lines.find((x) => x.id === id);
  const p = product(id);
  const qty = Number(el.value);
  if (!l || !el.value || !Number.isFinite(qty) || qty <= 0 || qty > p.stock) {
    el.setAttribute('aria-invalid', 'true');
    return;
  }
  el.removeAttribute('aria-invalid');
  l.qty = Math.round(qty * 1000) / 1000;
  const total = document.querySelector('[data-line-total="' + id + '"]');
  if (total) total.textContent = money(lineNet(l));
  const d = document.querySelector('[data-line-discount="' + id + '"]');
  if (d) d.textContent = lineDiscount(l) > 0 ? '− ' + money(lineDiscount(l)) : '';
  refreshPosTotals();
}

function validateSaleQty(id, el) {
  const l = sale.lines.find((x) => x.id === id);
  if (l && el.getAttribute('aria-invalid')) {
    el.value = l.qty;
    el.removeAttribute('aria-invalid');
    toast('Enter a quantity within available stock.');
  } else if (l) {
    el.value = l.qty;
  }
}

function switchDiscount(mode) {
  sale.discountMode = mode;
  sale.discount = 0;
  document.querySelector('.pos-discount>input').value = '';
  refreshPosTotals();
}

function updatePosDiscount(el) {
  let n = Number(el.value);
  if (!Number.isFinite(n) || n < 0) n = 0;
  const max = sale.discountMode === 'percent' ? 100 : saleSubtotal();
  if (n > max) {
    n = max;
    el.value = n;
  }
  sale.discount = n;
  refreshPosTotals();
}

function editItemDiscount(id) {
  const l = sale.lines.find((x) => x.id === id);
  const p = product(id);
  if (!l || !p) return;
  const mode = l.itemDiscountMode || 'fixed';
  openModal(
    'Product discount',
    '<form id="itemDiscountForm" onsubmit="saveItemDiscount(event,\'' +
      id +
      '\')"><div class="discount-product-header"><strong>' +
      esc(p.name) +
      '</strong><span>' +
      money(l.price) +
      ' × ' +
      qtyFmt(l.qty) +
      ' ' +
      esc(p.unit) +
      '</span></div><div class="form-grid">' +
      select('Discount type', 'itemDiscountMode', ['Fixed amount per unit', 'Percentage'], mode === 'percent' ? 'Percentage' : 'Fixed amount per unit', 'onchange="previewItemDiscount(\'' + id + '\')"') +
      input('Discount value', 'itemDiscountValue', l.itemDiscountValue || 0, 'number', 'min="0" step="0.01" required oninput="previewItemDiscount(\'' + id + '\')"') +
      '</div><div class="item-discount-preview"><div class="total-line"><span>Original line total</span><b>' +
      money(lineGross(l)) +
      '</b></div><div class="total-line"><span>Product discount</span><b id="itemPreviewSaving">− ' +
      money(lineDiscount(l)) +
      '</b></div><div class="total-line grand"><span>Discounted subtotal</span><span id="itemPreviewTotal">' +
      money(lineNet(l)) +
      '</span></div></div><p class="muted">The discount applies only to this product on the current bill.</p></form>',
    btn('Remove discount', "removeItemDiscount('" + id + "')", 'danger') +
      btn('Cancel', 'closeModal()') +
      '<button class="btn primary" type="submit" form="itemDiscountForm">Apply discount</button>'
  );
  previewItemDiscount(id);
}

function previewItemDiscount(id) {
  const l = sale.lines.find((x) => x.id === id);
  if (!l) return;
  const mode = $('#itemDiscountMode').value === 'Percentage' ? 'percent' : 'fixed';
  const el = $('#itemDiscountValue');
  el.max = mode === 'percent' ? 100 : l.price;
  const value = Math.max(0, Math.min(Number(el.value) || 0, Number(el.max)));
  const d = { ...l, itemDiscountMode: mode, itemDiscountValue: value };
  $('#itemPreviewSaving').textContent = '− ' + money(lineDiscount(d));
  $('#itemPreviewTotal').textContent = money(lineNet(d));
}

function saveItemDiscount(e, id) {
  e.preventDefault();
  const l = sale.lines.find((x) => x.id === id);
  if (!l) return;
  const f = new FormData(e.target);
  const mode = f.get('itemDiscountMode') === 'Percentage' ? 'percent' : 'fixed';
  const value = Number(f.get('itemDiscountValue'));
  const max = mode === 'percent' ? 100 : l.price;
  if (!Number.isFinite(value) || value < 0 || value > max) {
    return toast('Discount cannot exceed ' + (mode === 'percent' ? '100%' : money(max) + ' per unit') + '.');
  }
  l.itemDiscountMode = mode;
  l.itemDiscountValue = round(value);
  if (sale.discountMode !== 'percent') sale.discount = Math.min(sale.discount, saleSubtotal());
  closeModal();
  render();
  toast('Product discount updated.');
}

function removeItemDiscount(id) {
  const l = sale.lines.find((x) => x.id === id);
  if (!l) return;
  l.itemDiscountValue = 0;
  closeModal();
  render();
  toast('Product discount removed.');
}

function editLinePrice(id) {
  const l = sale.lines.find((x) => x.id === id);
  const p = product(id);
  if (!l) return;
  openModal(
    'Edit bill item price',
    '<form id="editBillPrice" onsubmit="saveLinePrice(event,\'' +
      id +
      '\')"><p class="muted">' +
      esc(p.name) +
      '</p>' +
      input('Unit price (' + (state.settings.currency_symbol || 'Rs.') + ')', 'newLinePrice', l.price, 'number', 'min="0" step="0.01" required') +
      '<div class="note">Changes only this bill. The product selling price remains unchanged.</div></form>',
    btn('Cancel', 'closeModal()') + '<button type="submit" form="editBillPrice" class="btn primary">Apply price</button>'
  );
}

function saveLinePrice(e, id) {
  e.preventDefault();
  const l = sale.lines.find((x) => x.id === id);
  const n = Number(new FormData(e.target).get('newLinePrice'));
  if (l && Number.isFinite(n) && n >= 0) {
    l.price = round(n);
    if (l.itemDiscountMode === 'fixed') l.itemDiscountValue = Math.min(l.itemDiscountValue || 0, l.price);
    if (sale.discountMode !== 'percent') sale.discount = Math.min(sale.discount, saleSubtotal());
    closeModal();
    render();
  }
}

function removeSale(id) {
  sale.lines = sale.lines.filter((l) => l.id !== id);
  if (sale.discountMode !== 'percent') sale.discount = Math.min(sale.discount, saleSubtotal());
  render();
}

function clearSale() {
  if (!sale.lines.length || confirm('Cancel and clear the current bill?')) {
    sale = blankSale();
    render();
  }
}

async function holdCurrentBill() {
  if (!sale.lines.length) return;
  try {
    const draft = JSON.parse(JSON.stringify(sale));
    const res = await api('/api/held-sales', 'POST', { draft });
    state.heldSales.unshift({ id: res.id, saved: res.saved, createdByName: state.user.fullName, draft });
    sale = blankSale();
    render();
    toast('Bill held. Stock is not deducted until payment.');
  } catch (err) {
    toast(err.message);
  }
}

function showHeldBills() {
  const held = state.heldSales || [];
  openModal(
    'Held bills',
    table(
      ['Customer', 'Items', 'Amount', 'Actions'],
      held.map(
        (h) =>
          '<tr><td><strong>' +
          esc(h.draft.customer || 'Walk-in customer') +
          '</strong><small>' +
          new Date(h.saved).toLocaleString() +
          '</small></td><td>' +
          h.draft.lines.length +
          '</td><td>' +
          money(draftPayable(h.draft)) +
          '</td><td><div class="actions">' +
          btn('Resume', "resumeHeld('" + h.id + "')", 'small primary') +
          btn('', "deleteHeld('" + h.id + "')", 'small danger', 'trash') +
          '</div></td></tr>'
      ),
      'No held bills.'
    ),
    btn('Close', 'closeModal()'),
    true
  );
}

async function resumeHeld(id) {
  const h = (state.heldSales || []).find((x) => x.id === id);
  if (!h) return;
  if (sale.lines.length) return toast('Hold or clear the current bill first.');
  try {
    await api('/api/held-sales/' + id, 'DELETE');
    sale = { ...blankSale(), ...h.draft, lines: h.draft.lines.filter((l) => product(l.id)) };
    state.heldSales = state.heldSales.filter((x) => x.id !== id);
    closeModal();
    render();
    toast('Held bill resumed.');
  } catch (err) {
    toast(err.message);
  }
}

async function deleteHeld(id) {
  if (!confirm('Discard this held bill?')) return;
  try {
    await api('/api/held-sales/' + id, 'DELETE');
    state.heldSales = state.heldSales.filter((x) => x.id !== id);
    showHeldBills();
    render();
    toast('Held bill discarded.');
  } catch (err) {
    toast(err.message);
  }
}

function cashPaymentDialog() {
  if (!sale.lines.length) return;
  const total = totalPayable();
  openModal(
    'Cash payment',
    '<form id="cashPayForm" onsubmit="confirmCashSale(event)">' +
      '<div class="cash-summary"><div class="total-line"><span>Total payable</span><strong>' +
      money(total) +
      '</strong></div></div>' +
      input('Cash tendered (' + (state.settings.currency_symbol || 'Rs.') + ')', 'cashTendered', total, 'number', 'min="' + total + '" step="0.01" required oninput="updateCashChange(' + total + ')"') +
      '<div class="cash-summary"><div class="total-line grand"><span>Change to return</span><span id="cashChangeVal">' +
      money(0) +
      '</span></div></div></form>',
    btn('Cancel', 'closeModal()') + '<button type="submit" form="cashPayForm" class="btn primary">' + icon('check') + 'Complete cash sale</button>'
  );
  setTimeout(() => {
    const el = $('#cashTendered');
    if (el) {
      el.focus();
      el.select();
    }
  }, 50);
}

function updateCashChange(total) {
  const val = Number($('#cashTendered')?.value || 0);
  const change = Math.max(0, round(val - total));
  const el = $('#cashChangeVal');
  if (el) el.textContent = money(change);
}

function confirmCashSale(e) {
  e.preventDefault();
  const tendered = Number($('#cashTendered')?.value || 0);
  if (!Number.isFinite(tendered) || tendered < totalPayable()) {
    return toast('Cash tendered must cover the total payable.');
  }
  closeModal();
  paySale('Cash', tendered);
}

function otherPayment() {
  openModal(
    'Select payment method',
    '<div class="quicklist">' + btn('Card', "closeModal();paySale('Card')", 'primary') + btn('Bank transfer', "closeModal();paySale('Bank transfer')", '') + '</div>',
    btn('Cancel', 'closeModal()')
  );
}

async function paySale(method, tendered = null) {
  if (method === 'Credit' && !sale.customer.trim()) {
    toast('Enter the customer name for a due (credit) sale.');
    document.getElementById('posCustomer')?.focus();
    return;
  }
  sale.payment = method;
  await finishSale(tendered);
}

async function finishSale(tendered = null) {
  if (!requireAccess('billing')) return;
  if (!sale.date || !sale.lines.length) return toast('Enter a date and add products.');
  try {
    const res = await api('/api/sales', 'POST', { ...sale, tendered });
    const inv = res.sale;
    inv.lines.forEach((l) => {
      const p = product(l.id);
      if (p) p.stock = Math.round((p.stock - l.qty) * 1000) / 1000;
    });
    state.sales.unshift(inv);
    state.seq.sale = (state.seq.sale || 1) + 1;
    latestReceipt = inv;
    sale = blankSale();
    render();
    toast('Sale completed. Stock updated.');
    openModal('Sales invoice', docHtml(inv, 'sale'), btn('Close', 'closeModal()') + btn('Print invoice', "printLatestReceipt()", 'primary', 'print'), true);
  } catch (err) {
    toast(err.message);
  }
}

function printLatestReceipt() {
  if (!latestReceipt) return;
  $('#printArea').innerHTML = docHtml(latestReceipt, 'sale');
  window.print();
}

// ==================== SALES HISTORY ====================
function operationalSalesPage() {
  const q = filters.sales.toLowerCase();
  const rows = state.sales.filter(
    (s) => (!filters.saleDate || s.date === filters.saleDate) && [s.no, s.customer, s.payment].join(' ').toLowerCase().includes(q)
  );
  return (
    heading('Sales history', 'Operational invoice references. Financial details are restricted to owner roles.', canView('billing') ? btn('New sale', "go('billing')", 'primary', 'plus') : '') +
    card(
      'Sales invoices',
      '<div class="toolbar">' +
        search('sales', 'Search invoice or customer') +
        '<input aria-label="Sale date" class="control" type="date" value="' +
        filters.saleDate +
        '" onchange="setDateFilter(\'saleDate\',this.value)">' +
        btn('All dates', "setDateFilter('saleDate','')", 'small') +
        '</div>' +
        table(
          ['Invoice', 'Date', 'Customer', 'Payment', 'Status', 'Items'],
          rows.map(
            (s) =>
              '<tr><td><strong>' +
              esc(s.no) +
              '</strong></td><td>' +
              dateFmt(s.date) +
              '</td><td>' +
              esc(s.customer) +
              '</td><td>' +
              esc(s.payment) +
              '</td><td><span class="tag ' +
              (s.status === 'Due' ? 'warn' : '') +
              '">' +
              esc(s.status || 'Paid') +
              '</span></td><td>' +
              (s.lineCount ?? s.lines?.length ?? 0) +
              '</td></tr>'
          ),
          'No invoices match this filter.'
        )
    )
  );
}

function salesPage() {
  if (!fullFinancial()) return operationalSalesPage();
  const q = filters.sales.toLowerCase();
  const rows = state.sales.filter(
    (s) =>
      (!filters.saleDate || s.date === filters.saleDate) &&
      (!filters.saleStatus || (s.status || 'Paid') === filters.saleStatus) &&
      [s.no, s.customer, s.payment].join(' ').toLowerCase().includes(q)
  );
  const dueRows = rows.filter((s) => s.status === 'Due');
  return (
    heading('Sales history', 'View, settle credit dues, and reprint completed customer bills.', btn('Export all sales', 'exportAllSales()', '', 'download') + (canView('billing') ? btn('New sale', "go('billing')", 'primary', 'plus') : '')) +
    '<div class="metric-grid">' +
    metric('Filtered sales', money(rows.reduce((n, s) => n + s.total, 0)), rows.length + ' invoices', 'money') +
    metric('Cash sales', money(rows.filter((s) => s.payment === 'Cash').reduce((n, s) => n + s.total, 0)), 'Cash payments', 'receipt', 'blue') +
    metric('Due / Credit', money(dueRows.reduce((n, s) => n + s.total, 0)), dueRows.length + ' unpaid invoices', 'alert', 'red') +
    '</div>' +
    card(
      'Sales invoices',
      '<div class="toolbar">' +
        search('sales', 'Search invoice or customer') +
        '<input aria-label="Sale date" class="control" type="date" value="' +
        filters.saleDate +
        '" onchange="setDateFilter(\'saleDate\',this.value)">' +
        '<select class="control" aria-label="Status filter" onchange="setFilter(\'saleStatus\',this.value)"><option value="">All statuses</option><option value="Paid" ' +
        (filters.saleStatus === 'Paid' ? 'selected' : '') +
        '>Paid</option><option value="Due" ' +
        (filters.saleStatus === 'Due' ? 'selected' : '') +
        '>Due</option></select>' +
        btn('All dates', "setDateFilter('saleDate','')", 'small') +
        '</div>' +
        table(
          ['Invoice', 'Date', 'Customer', 'Payment', 'Status', 'Total', 'Actions'],
          rows.map(
            (s) =>
              '<tr><td><strong>' +
              esc(s.no) +
              '</strong><small>' +
              esc(s.createdByName || '') +
              '</small></td><td>' +
              dateFmt(s.date) +
              '</td><td>' +
              esc(s.customer) +
              '</td><td>' +
              esc(s.payment) +
              '</td><td><span class="tag ' +
              (s.status === 'Due' ? 'warn' : '') +
              '">' +
              esc(s.status || 'Paid') +
              '</span></td><td><strong>' +
              money(s.total) +
              '</strong></td><td><div class="actions">' +
              btn('View', "viewSale('" + s.id + "')", 'small', 'eye') +
              (s.status === 'Due' ? btn('Settle', "settleSaleDialog('" + s.id + "')", 'small primary', 'check') : '') +
              '</div></td></tr>'
          ),
          'No invoices match this filter.'
        )
    )
  );
}

function settleSaleDialog(id) {
  const s = state.sales.find((x) => x.id === id);
  if (!s) return;
  openModal(
    'Settle due invoice',
    '<form id="settleForm" onsubmit="confirmSettleSale(event,\'' +
      id +
      '\')"><div class="cash-summary"><div class="total-line"><span>Invoice</span><b>' +
      esc(s.no) +
      '</b></div><div class="total-line"><span>Customer</span><b>' +
      esc(s.customer) +
      '</b></div><div class="total-line grand"><span>Amount due</span><span>' +
      money(s.total) +
      '</span></div></div>' +
      select('Payment received via', 'settleMethod', ['Cash', 'Card', 'Bank transfer'], 'Cash') +
      '</form>',
    btn('Cancel', 'closeModal()') + '<button type="submit" form="settleForm" class="btn primary">' + icon('check') + 'Mark as paid</button>'
  );
}

async function confirmSettleSale(e, id) {
  e.preventDefault();
  const method = new FormData(e.target).get('settleMethod');
  try {
    const res = await api('/api/sales/' + id + '/settle', 'POST', { payment: method });
    const idx = state.sales.findIndex((x) => x.id === id);
    if (idx >= 0) state.sales[idx] = res.sale;
    closeModal();
    render();
    toast('Invoice marked as paid.');
  } catch (err) {
    toast(err.message);
  }
}

function docHtml(doc, type) {
  const isSale = type === 'sale';
  const hasItemDiscount = isSale && doc.lines.some((l) => l.discountAmount > 0);
  const hasBreakdown = isSale && doc.itemDiscount !== undefined;
  const s = state.settings;
  const storeName = esc((s.store_name || 'New Lanka Hardware').toUpperCase());
  const address = esc(s.address || '');
  const phone = esc(s.phone || '');
  const footer = esc(s.receipt_footer || '');

  return (
    '<div class="receipt"><img src="assets/nlh-logo.jpg" alt="' +
    storeName +
    '" class="receipt-logo"><h1>' +
    storeName +
    '</h1>' +
    (address || phone ? '<p class="receipt-sub">' + [address, phone].filter(Boolean).join(' · ') + '</p>' : '') +
    '<p style="text-align:center;margin-top:8px;font-weight:700">' +
    (isSale ? 'SALES INVOICE' : 'PURCHASE BILL') +
    '</p><div class="receipt-meta"><div><b>' +
    esc(doc.no) +
    '</b><p>Date: ' +
    dateFmt(doc.date) +
    '</p><p>' +
    esc(isSale ? doc.customer : doc.supplier) +
    '</p></div><div><p>Payment: ' +
    esc(doc.payment) +
    (isSale ? ' (' + esc(doc.status || 'Paid') + ')' : '') +
    '</p>' +
    (!isSale ? '<p>Supplier ref: ' + esc(doc.reference || '—') + '</p>' : '') +
    (doc.createdByName ? '<p>Staff: ' + esc(doc.createdByName) + '</p>' : '') +
    '</div></div>' +
    table(
      hasItemDiscount ? ['Product', 'Qty', 'Unit price', 'Item discount', 'Amount'] : ['Product', 'Qty', 'Unit price', 'Amount'],
      doc.lines.map(
        (l) =>
          '<tr><td><strong>' +
          esc(l.name) +
          '</strong><small>' +
          esc(l.sku) +
          '</small></td><td>' +
          qtyFmt(l.qty) +
          ' ' +
          esc(l.unit) +
          '</td><td>' +
          money(isSale ? l.price : l.cost) +
          '</td>' +
          (hasItemDiscount ? '<td>' + money(l.discountAmount || 0) + '</td>' : '') +
          '<td>' +
          money(isSale ? l.netAmount ?? l.qty * l.price : l.qty * l.cost) +
          '</td></tr>'
      )
    ) +
    '<div class="total-block">' +
    (isSale
      ? '<div class="total-line"><span>Subtotal</span><b>' +
        money(doc.subtotal) +
        '</b></div>' +
        (hasBreakdown
          ? '<div class="total-line"><span>Product discounts</span><span>− ' +
            money(doc.itemDiscount) +
            '</span></div><div class="total-line"><span>Bill discount</span><span>− ' +
            money(doc.billDiscount) +
            '</span></div>'
          : '<div class="total-line"><span>Discount</span><span>' + money(doc.discount) + '</span></div>')
      : '') +
    '<div class="total-line grand"><span>Total</span><span>' +
    money(doc.total) +
    '</span></div>' +
    (isSale && doc.tendered != null
      ? '<div class="total-line"><span>Cash tendered</span><span>' +
        money(doc.tendered) +
        '</span></div><div class="total-line"><span>Change</span><span>' +
        money(doc.changeAmount || 0) +
        '</span></div>'
      : '') +
    '</div>' +
    (isSale && footer ? '<p class="receipt-footer">' + footer + '</p>' : '') +
    '</div>'
  );
}

function viewSale(id) {
  if (!fullFinancial()) return toast('Financial details are restricted.');
  const s = state.sales.find((x) => x.id === id);
  if (!s) return;
  openModal(
    'Sales invoice',
    docHtml(s, 'sale'),
    btn('Close', 'closeModal()') +
      (s.status === 'Due' ? btn('Settle due', "closeModal();settleSaleDialog('" + id + "')", '', 'check') : '') +
      btn('Print invoice', "printDoc('sale','" + id + "')", 'primary', 'print'),
    true
  );
}

function printDoc(type, id) {
  if (type === 'sale' && !fullFinancial()) return toast('Financial details are restricted.');
  if (type === 'purchase' && !canView('purchases') && !canView('purchase')) return;
  const doc = (type === 'sale' ? state.sales : state.purchases).find((x) => x.id === id);
  if (!doc) return;
  $('#printArea').innerHTML = docHtml(doc, type);
  window.print();
}

// ==================== PURCHASES ====================
function purchasePage() {
  const purPrefix = state.settings.purchase_prefix || 'PUR-';
  return (
    heading('Add purchase bill', 'Record supplier invoices and automatically increase product stock.', canView('purchases') ? btn('Purchase history', "go('purchases')", '', 'receipt') : '') +
    '<div class="purchase-layout"><div>' +
    card(
      'Supplier bill details',
      '<div class="card-body form-grid">' +
        input('Supplier name', 'purchaseSupplier', purchase.supplier, 'text', 'oninput="purchase.supplier=this.value" placeholder="Enter supplier name"') +
        input('Supplier invoice / bill no.', 'purchaseRef', purchase.reference, 'text', 'oninput="purchase.reference=this.value" placeholder="Optional"') +
        input('Bill date', 'purchaseDate', purchase.date, 'date', 'onchange="purchase.date=this.value"') +
        select('Payment method', 'purchasePayment', ['Cash', 'Card', 'Bank transfer', 'Credit', 'Cheque'], purchase.payment, 'onchange="purchase.payment=this.value"') +
        '</div>'
    ) +
    '<div style="height:18px"></div>' +
    card(
      'Purchase items',
      '<div class="toolbar"><select id="purchaseProduct" class="control" style="flex:1" aria-label="Choose existing product"><option value="">Select existing product…</option>' +
        state.products.map((p) => '<option value="' + p.id + '">' + esc(p.sku + ' · ' + p.name) + '</option>').join('') +
        '</select>' +
        btn('Add item', 'addPurchaseSelected()', 'primary', 'plus') +
        (canView('products') ? btn('New product', 'editProduct()', '', 'plus') : '') +
        '</div>' +
        table(
          ['Product', 'Quantity', 'Cost / unit', 'Selling price', 'Amount', ''],
          purchase.lines.map((l) => {
            const p = product(l.id);
            return (
              '<tr><td><strong>' +
              esc(p.name) +
              '</strong><small>' +
              esc(p.sku) +
              ' · ' +
              esc(p.unit) +
              '</small></td><td><input class="inline-num" aria-label="Quantity" type="number" min="0.001" step="0.001" value="' +
              l.qty +
              '" onchange="updatePurchase(\'' +
              l.id +
              '\',\'qty\',this.value)"></td><td><input class="inline-num" aria-label="Cost per unit" type="number" min="0" step="0.01" value="' +
              l.cost +
              '" onchange="updatePurchase(\'' +
              l.id +
              '\',\'cost\',this.value)"></td><td><input class="inline-num" aria-label="Selling price" type="number" min="0" step="0.01" value="' +
              l.price +
              '" onchange="updatePurchase(\'' +
              l.id +
              '\',\'price\',this.value)"></td><td><strong>' +
              money(l.qty * l.cost) +
              '</strong></td><td><button class="icon-btn" aria-label="Remove item" onclick="removePurchase(\'' +
              l.id +
              '\')">' +
              icon('x') +
              '</button></td></tr>'
            );
          }),
          'No items yet. Choose an existing product or create a new one.'
        )
    ) +
    '</div><div class="bill-cart">' +
    card(
      'Purchase summary',
      '<div class="card-body"><div class="total-line"><span>Bill number</span><b>' +
        esc(purPrefix) +
        String(state.seq.purchase || 1).padStart(5, '0') +
        '</b></div><div class="total-line"><span>Products</span><b>' +
        purchase.lines.length +
        '</b></div><div class="total-line grand"><span>Total cost</span><span>' +
        money(purchaseTotal()) +
        '</span></div><div class="note">Saving this bill increases inventory and updates each received product’s selling price and weighted-average cost.</div><button class="btn primary full" ' +
        (!purchase.lines.length ? 'disabled' : '') +
        ' onclick="finishPurchase()">' +
        icon('check') +
        'Save purchase bill</button><button class="btn ghost full" onclick="clearPurchase()">Clear purchase</button></div>'
    ) +
    '</div></div>'
  );
}

function purchaseTotal() {
  return round(purchase.lines.reduce((n, l) => n + l.qty * l.cost, 0));
}

function addPurchaseSelected() {
  const id = $('#purchaseProduct').value;
  if (!id) return toast('Select a product first.');
  const p = product(id);
  const l = purchase.lines.find((x) => x.id === id);
  if (l) l.qty++;
  else purchase.lines.push({ id, qty: 1, cost: p.cost, price: p.price });
  render();
}

function updatePurchase(id, k, v) {
  const l = purchase.lines.find((x) => x.id === id);
  const n = Number(v);
  if (!Number.isFinite(n) || v === '' || n < 0 || (k === 'qty' && n <= 0)) {
    toast('Enter a valid amount.');
    render();
    return;
  }
  l[k] = k === 'qty' ? Math.round(n * 1000) / 1000 : round(n);
  render();
}

function removePurchase(id) {
  purchase.lines = purchase.lines.filter((l) => l.id !== id);
  render();
}

function clearPurchase() {
  if (!purchase.lines.length || confirm('Clear this purchase bill?')) {
    purchase = blankPurchase();
    render();
  }
}

async function finishPurchase() {
  if (!requireAccess('purchase')) return;
  if (!purchase.supplier.trim() || !purchase.date || !purchase.lines.length) {
    return toast('Enter supplier, date and purchase items.');
  }
  try {
    const res = await api('/api/purchases', 'POST', purchase);
    const doc = res.purchase;
    doc.lines.forEach((l) => {
      const p = product(l.id);
      if (p) {
        const newStock = Math.round((p.stock + l.qty) * 1000) / 1000;
        p.cost = newStock > 0 ? round((p.stock * p.cost + l.qty * l.cost) / newStock) : l.cost;
        p.price = l.price;
        p.stock = newStock;
      }
    });
    state.purchases.unshift(doc);
    state.seq.purchase = (state.seq.purchase || 1) + 1;
    purchase = blankPurchase();
    render();
    toast('Purchase saved. Stock increased.');
    viewPurchase(doc.id);
  } catch (err) {
    toast(err.message);
  }
}

function purchasesPage() {
  const q = filters.purchases.toLowerCase();
  const rows = state.purchases.filter(
    (s) => (!filters.purchaseDate || s.date === filters.purchaseDate) && [s.no, s.supplier, s.reference].join(' ').toLowerCase().includes(q)
  );
  return (
    heading('Purchase history', 'View previously received supplier bills.', canView('purchase') ? btn('Add purchase bill', "go('purchase')", 'primary', 'plus') : '') +
    card(
      'Purchase bills',
      '<div class="toolbar">' +
        search('purchases', 'Search bill number or supplier') +
        '<input class="control" aria-label="Purchase date" type="date" value="' +
        filters.purchaseDate +
        '" onchange="setDateFilter(\'purchaseDate\',this.value)">' +
        btn('All dates', "setDateFilter('purchaseDate','')", 'small') +
        (fullFinancial() ? '<strong style="margin-left:auto;font-size:14px">' + money(rows.reduce((n, s) => n + s.total, 0)) + '</strong>' : '') +
        '</div>' +
        table(
          ['Purchase no.', 'Date', 'Supplier', 'Supplier reference', 'Payment', 'Total', 'Actions'],
          rows.map(
            (s) =>
              '<tr><td><strong>' +
              esc(s.no) +
              '</strong></td><td>' +
              dateFmt(s.date) +
              '</td><td>' +
              esc(s.supplier) +
              '</td><td>' +
              esc(s.reference || '—') +
              '</td><td>' +
              esc(s.payment) +
              '</td><td><strong>' +
              money(s.total) +
              '</strong></td><td>' +
              btn('View', "viewPurchase('" + s.id + "')", 'small', 'eye') +
              '</td></tr>'
          ),
          'No purchase bills recorded.'
        )
    )
  );
}

function viewPurchase(id) {
  if (!canView('purchase') && !canView('purchases')) return toast('Purchase access is restricted.');
  const s = state.purchases.find((x) => x.id === id);
  if (!s) return;
  openModal('Purchase bill', docHtml(s, 'purchase'), btn('Close', 'closeModal()') + btn('Print bill', "printDoc('purchase','" + id + "')", 'primary', 'print'), true);
}

// ==================== VALUATION / ZAKAT STOCK ====================
function countQty(p) {
  return countDraft.items[p.id] === undefined ? p.stock : countDraft.items[p.id];
}

function countTotal() {
  return state.products.reduce((n, p) => n + countQty(p) * p[countDraft.basis], 0);
}

function valuationPage() {
  const q = filters.valuation.toLowerCase();
  const items = state.products.filter((p) => [p.name, p.sku, p.category].join(' ').toLowerCase().includes(q));
  const changed = state.products.filter((p) => countQty(p) !== p.stock).length;
  return (
    heading('Annual stock audit', 'Record a physical inventory count, check discrepancies, and save an annual stock valuation report.', btn('Saved reports', "go('snapshots')", '', 'report') + btn('Save stock report', 'saveSnapshot()', 'primary', 'check')) +
    '<div class="metric-grid">' +
    metric('Current stock cost', money(stockValue()), 'System stock today', 'box') +
    metric('Counted stock value', money(countTotal()), countDraft.basis === 'price' ? 'Using selling prices' : 'Using cost prices', 'money', 'gold') +
    metric('Products counted', state.products.length, 'Including zero quantity items', 'check', 'blue') +
    metric('Stock discrepancies', changed, 'Count differs from system stock', 'alert', 'red') +
    '</div>' +
    card(
      'Stock valuation settings',
      '<div class="card-body"><div class="form-grid">' +
        input('Stock count date', 'countDate', countDraft.date, 'date', 'onchange="countDraft.date=this.value"') +
        '<div class="field"><label for="countBasis">Valuation basis</label><select id="countBasis" onchange="countDraft.basis=this.value;render()"><option value="price" ' +
        (countDraft.basis === 'price' ? 'selected' : '') +
        '>Selling price</option><option value="cost" ' +
        (countDraft.basis === 'cost' ? 'selected' : '') +
        '>Cost price</option></select></div></div><div class="note">Enter the actual physical quantity for each product. Saving a report records inventory valuation only and does not change live stock.</div></div>'
    ) +
    '<div style="height:18px"></div>' +
    card(
      'Physical stock count',
      '<div class="toolbar">' +
        search('valuation', 'Search product or code') +
        btn('Reset counts', 'resetCounts()', 'small') +
        '</div>' +
        table(
          ['Product', 'System stock', 'Counted stock', 'Difference', 'Unit value', 'Stock value'],
          items.map(
            (p) =>
              '<tr><td><strong>' +
              esc(p.name) +
              '</strong><small>' +
              esc(p.sku) +
              ' · ' +
              esc(p.category) +
              '</small></td><td>' +
              qtyFmt(p.stock) +
              ' ' +
              esc(p.unit) +
              '</td><td><input aria-label="Counted quantity for ' +
              esc(p.name) +
              '" class="inline-num" type="number" min="0" step="0.001" value="' +
              countQty(p) +
              '" onchange="updateCount(\'' +
              p.id +
              '\',this.value)"></td><td><span class="tag ' +
              (countQty(p) !== p.stock ? 'warn' : '') +
              '">' +
              (countQty(p) > p.stock ? '+' : '') +
              qtyFmt(countQty(p) - p.stock) +
              '</span></td><td>' +
              money(p[countDraft.basis]) +
              '</td><td><strong>' +
              money(countQty(p) * p[countDraft.basis]) +
              '</strong></td></tr>'
          ),
          'No matching products.'
        ) +
        '<div class="card-body"><div class="total-line grand"><span>Total counted inventory value</span><span>' +
        money(countTotal()) +
        '</span></div></div>'
    )
  );
}

function updateCount(id, v) {
  const n = +v;
  if (v === '' || !Number.isFinite(n) || n < 0) {
    toast('Enter a valid physical count.');
    render();
    return;
  }
  countDraft.items[id] = Math.round(n * 1000) / 1000;
  render();
}

function resetCounts() {
  if (confirm('Reset physical counts to current system stock?')) {
    countDraft.items = {};
    render();
  }
}

async function saveSnapshot() {
  if (!requireAccess('valuation')) return;
  if (!countDraft.date || !state.products.length) return toast('Select a count date and add products.');
  if (!confirm('Save this stock valuation as a separate report? Live stock will not change.')) return;
  try {
    await api('/api/snapshots', 'POST', countDraft);
    countDraft.items = {};
    await loadBootstrap();
    go('snapshots');
    toast('Annual stock valuation saved.');
  } catch (err) {
    toast(err.message);
  }
}

function snapshotPage() {
  return (
    heading('Saved stock reports', 'Review, print or export previous annual physical stock valuations.', btn('New stock check', "go('valuation')", 'primary', 'plus')) +
    card(
      'Annual report history',
      table(
        ['Count date', 'Valuation basis', 'Products', 'Total valuation', 'Actions'],
        state.snapshots.map(
          (s) =>
            '<tr><td><strong>' +
            dateFmt(s.date) +
            '</strong></td><td>' +
            esc(s.basis === 'price' ? 'Selling price' : 'Cost price') +
            '</td><td>' +
            s.lines.length +
            '</td><td><strong>' +
            money(s.total) +
            '</strong></td><td><div class="actions">' +
            btn('View', "viewSnapshot('" + s.id + "')", 'small', 'eye') +
            btn('CSV', "exportSnapshot('" + s.id + "')", 'small', 'download') +
            '</div></td></tr>'
        ),
        'No saved annual stock reports. Start a stock check to create one.'
      )
    )
  );
}

function snapshotHtml(s) {
  const storeName = esc((state.settings.store_name || 'New Lanka Hardware').toUpperCase());
  return (
    '<div class="receipt"><img src="assets/nlh-logo.jpg" alt="' +
    storeName +
    '" class="receipt-logo"><h1>' +
    storeName +
    '</h1><p style="text-align:center;margin-top:8px">ANNUAL STOCK VALUATION REPORT</p><div class="receipt-meta"><div><b>Count date: ' +
    dateFmt(s.date) +
    '</b><p>Valuation: ' +
    (s.basis === 'price' ? 'Selling price' : 'Cost price') +
    '</p></div><div>Products: ' +
    s.lines.length +
    '</div></div>' +
    table(
      ['Product', 'System', 'Counted', 'Unit value', 'Amount'],
      s.lines.map(
        (l) =>
          '<tr><td><strong>' +
          esc(l.name) +
          '</strong><small>' +
          esc(l.sku) +
          '</small></td><td>' +
          qtyFmt(l.system) +
          '</td><td>' +
          qtyFmt(l.count) +
          ' ' +
          esc(l.unit) +
          '</td><td>' +
          money(l.value) +
          '</td><td>' +
          money(l.amount) +
          '</td></tr>'
      )
    ) +
    '<div class="total-line grand"><span>Total valuation</span><span>' +
    money(s.total) +
    '</span></div><p class="receipt-footer">Physical stock audit snapshot · ' +
    storeName +
    '</p></div>'
  );
}

function viewSnapshot(id) {
  if (!requireAccess('snapshots')) return;
  const s = state.snapshots.find((x) => x.id === id);
  if (s) openModal('Saved stock report', snapshotHtml(s), btn('Export CSV', "exportSnapshot('" + id + "')", '', 'download') + btn('Print report', "printSnapshot('" + id + "')", 'primary', 'print'), true);
}

function printSnapshot(id) {
  if (!requireAccess('snapshots')) return;
  const s = state.snapshots.find((x) => x.id === id);
  if (s) {
    $('#printArea').innerHTML = snapshotHtml(s);
    window.print();
  }
}

// ==================== ADMINISTRATION: ROLES, USERS, SETTINGS ====================
function rolePage() {
  if (!isSuper()) return pausedPage();
  const features = Object.keys(permissionLabels);
  return (
    heading('Roles & permissions', 'Configure the shop functions that each staff role can access.') +
    card(
      'Module permissions',
      '<div class="card-body"><p>Toggle optional modules per role. Server-side API routes enforce these permissions on every request.</p></div>' +
        table(
          ['Feature', 'Cashier', 'Admin', 'Real Admin', 'Super Admin'],
          features.map(
            (key) =>
              '<tr><td><strong>' +
              permissionLabels[key] +
              '</strong>' +
              (key === 'sales' ? '<small>Admin sees operational references; owners see all amounts.</small>' : '') +
              '</td>' +
              Object.keys(roleNames)
                .map((role) => {
                  if (!permissions[role]?.[key]) return '<td><span class="muted">Not available</span></td>';
                  if (protectedPages[role]?.includes(key)) return '<td><span class="tag">Always on</span></td>';
                  const checked = roleCan(role, key);
                  return (
                    '<td><label class="permission-toggle"><input type="checkbox" aria-label="' +
                    roleNames[role] +
                    ' — ' +
                    permissionLabels[key] +
                    '" ' +
                    (checked ? 'checked' : '') +
                    ' onchange="setPermission(\'' +
                    role +
                    '\',\'' +
                    key +
                    '\',this.checked)"><span></span><b>' +
                    (checked ? 'Enabled' : 'Disabled') +
                    '</b></label></td>'
                  );
                })
                .join('') +
              '</tr>'
          )
        )
    )
  );
}

async function setPermission(role, feature, enabled) {
  if (!isSuper()) return;
  try {
    await api('/api/roles/permissions', 'PUT', { role, feature, enabled });
    state.roleConfig[role] = state.roleConfig[role] || {};
    state.roleConfig[role][feature] = Boolean(enabled);
    render();
    toast('Permissions updated.');
  } catch (err) {
    toast(err.message);
    render();
  }
}

function usersPage() {
  if (!isSuper()) return pausedPage();
  return (
    heading('Staff & users', 'Create staff accounts, assign roles, and manage access.', btn('Add staff user', 'editUser()', 'primary', 'plus')) +
    card(
      'Staff accounts',
      table(
        ['Name', 'Username', 'Role', 'Status', 'Created', 'Actions'],
        state.users.map(
          (u) =>
            '<tr><td><strong>' +
            esc(u.fullName) +
            '</strong></td><td><code>' +
            esc(u.username) +
            '</code></td><td><span class="tag blue">' +
            esc(roleNames[u.role] || u.role) +
            '</span></td><td><span class="tag ' +
            (u.active ? '' : 'red') +
            '">' +
            (u.active ? 'Active' : 'Disabled') +
            '</span></td><td>' +
            dateFmt(u.createdAt) +
            '</td><td>' +
            btn('Edit', "editUser('" + u.id + "')", 'small', 'edit') +
            '</td></tr>'
        )
      )
    )
  );
}

function editUser(id) {
  if (!isSuper()) return;
  const u = id ? state.users.find((x) => x.id === id) : null;
  openModal(
    u ? 'Edit staff user' : 'Add staff user',
    '<form id="userForm" class="form-grid" onsubmit="saveUser(event,\'' +
      (id || '') +
      '\')">' +
      input('Full name', 'userFullName', u?.fullName || '', 'text', 'required') +
      input('Username', 'userUsername', u?.username || '', 'text', u ? 'disabled' : 'required') +
      '<div class="field"><label for="userRole">Role</label><select id="userRole" name="role">' +
      Object.entries(roleNames)
        .map(([k, v]) => '<option value="' + k + '" ' + ((u?.role || 'cashier') === k ? 'selected' : '') + '>' + v + '</option>')
        .join('') +
      '</select></div>' +
      input(u ? 'New password (leave blank to keep)' : 'Password (min 4 chars)', 'userPassword', '', 'password', u ? 'minlength="4"' : 'required minlength="4"') +
      (u
        ? '<div class="field span2"><label><input type="checkbox" name="active" ' + (u.active ? 'checked' : '') + '> Account active (allow sign-in)</label></div>'
        : '') +
      '</form>',
    btn('Cancel', 'closeModal()') + '<button type="submit" form="userForm" class="btn primary">' + icon('check') + 'Save user</button>'
  );
}

async function saveUser(e, id) {
  e.preventDefault();
  if (!isSuper()) return;
  const f = new FormData(e.target);
  try {
    if (id) {
      await api('/api/users/' + id, 'PUT', {
        fullName: f.get('userFullName').trim(),
        role: f.get('role'),
        password: f.get('userPassword'),
        active: f.get('active') === 'on',
      });
    } else {
      await api('/api/users', 'POST', {
        fullName: f.get('userFullName').trim(),
        username: f.get('userUsername').trim(),
        role: f.get('role'),
        password: f.get('userPassword'),
      });
    }
    closeModal();
    await loadBootstrap();
    toast('Staff account saved.');
  } catch (err) {
    toast(err.message);
  }
}

function settingsPage() {
  if (!isSuper()) return pausedPage();
  const s = state.settings;
  return (
    heading('Store settings', 'Configure branding, receipt header/footer, and document numbering.') +
    card(
      'Business profile',
      '<form id="settingsForm" class="card-body form-grid" onsubmit="saveSettings(event)">' +
        input('Store name', 'store_name', s.store_name, 'text', 'required') +
        input('Short monogram (2-3 chars)', 'short_name', s.short_name, 'text', 'maxlength="4" required') +
        input('Sidebar tagline', 'tagline', s.tagline) +
        input('Currency symbol', 'currency_symbol', s.currency_symbol, 'text', 'required') +
        input('Store address', 'address', s.address) +
        input('Phone number', 'phone', s.phone) +
        input('Invoice prefix', 'invoice_prefix', s.invoice_prefix, 'text', 'required') +
        input('Purchase bill prefix', 'purchase_prefix', s.purchase_prefix, 'text', 'required') +
        '<div class="field span2"><label for="receipt_footer">Receipt footer message</label><input id="receipt_footer" name="receipt_footer" type="text" value="' +
        esc(s.receipt_footer) +
        '"></div>' +
        '<div class="span2 actions"><button type="submit" class="btn primary">' +
        icon('check') +
        'Save store settings</button></div></form>'
    )
  );
}

async function saveSettings(e) {
  e.preventDefault();
  if (!isSuper()) return;
  const f = new FormData(e.target);
  const payload = Object.fromEntries(f.entries());
  try {
    const res = await api('/api/settings', 'PUT', payload);
    state.settings = res.settings;
    applyBranding();
    render();
    toast('Store settings saved.');
  } catch (err) {
    toast(err.message);
  }
}

function changePasswordDialog() {
  openModal(
    'Change password',
    '<form id="pwForm" class="form-grid" onsubmit="saveOwnPassword(event)">' +
      input('Current password', 'currentPassword', '', 'password', 'required') +
      input('New password (min 4 chars)', 'newPassword', '', 'password', 'required minlength="4"') +
      '</form>',
    btn('Cancel', 'closeModal()') + '<button type="submit" form="pwForm" class="btn primary">' + icon('check') + 'Update password</button>'
  );
}

async function saveOwnPassword(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    await api('/api/auth/change-password', 'POST', {
      currentPassword: f.get('currentPassword'),
      newPassword: f.get('newPassword'),
    });
    closeModal();
    toast('Password updated.');
  } catch (err) {
    toast(err.message);
  }
}

// ==================== EXPORTS & BACKUP ====================
function download(content, name, type) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([content], { type }));
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function csv(rows) {
  return rows
    .map((r) =>
      r
        .map((x) => {
          let str = String(x ?? '');
          if (typeof x === 'string' && /^[=+@-]/.test(str)) str = "'" + str;
          return '"' + str.replace(/"/g, '""') + '"';
        })
        .join(',')
    )
    .join('\r\n');
}

function exportAllSales() {
  if (!fullFinancial()) return toast('Only owner roles can export financial records.');
  const records = state.sales.map((s) => [s.no, s.date, s.customer, s.payment, s.status || 'Paid', s.createdByName || '', s.lines.length, s.subtotal, s.itemDiscount || 0, s.billDiscount ?? s.discount, s.total]);
  download(
    csv([['Invoice', 'Date', 'Customer', 'Payment', 'Status', 'Staff', 'Product lines', 'Invoice subtotal', 'Item discounts', 'Bill discount', 'Invoice total'], ...records]),
    'New_Lanka_Hardware_Sales_Ledger_' + dateNow() + '.csv',
    'text/csv;charset=utf-8'
  );
  toast('Complete sales ledger exported.');
}

function exportProducts() {
  if (!fullFinancial()) return toast('Stock valuation export is restricted.');
  download(
    csv([
      ['SKU', 'Barcode', 'Product', 'Category', 'Unit', 'Cost', 'Selling price', 'Stock', 'Cost value', 'Selling value'],
      ...state.products.map((p) => [p.sku, p.barcode || '', p.name, p.category, p.unit, p.cost, p.price, p.stock, round(p.stock * p.cost), round(p.stock * p.price)]),
    ]),
    'New_Lanka_Hardware_Stock_' + dateNow() + '.csv',
    'text/csv;charset=utf-8'
  );
}

function exportSnapshot(id) {
  if (!requireAccess('snapshots')) return;
  const s = state.snapshots.find((x) => x.id === id);
  if (s) {
    download(
      csv([
        ['Count date', 'Valuation basis', 'SKU', 'Product', 'Category', 'Unit', 'System stock', 'Counted stock', 'Unit value', 'Stock value'],
        ...s.lines.map((l) => [s.date, s.basis, l.sku, l.name, l.category, l.unit, l.system, l.count, l.value, l.amount]),
        ['', '', '', '', '', '', '', '', 'TOTAL', s.total],
      ]),
      'New_Lanka_Hardware_Annual_Stock_' + s.date + '.csv',
      'text/csv;charset=utf-8'
    );
  }
}

function backupDialog() {
  if (!fullFinancial()) return toast('Backup access is restricted.');
  openModal(
    'Data backup & restore',
    '<p class="note">All data is stored in the local SQLite database (<code>data/new_lanka_hardware.db</code>). Export JSON backups regularly for safekeeping.</p><div class="quicklist">' +
      btn('Export all data (JSON)', 'exportBackup()', '', 'download') +
      (isSuper()
        ? '<div class="field"><label for="restore">Restore from JSON backup</label><input type="file" id="restore" accept=".json,application/json" onchange="restoreBackup(this.files[0])"></div><div class="note warning">Resetting clears all products, sales, purchases and stock reports from the database.</div>' +
          btn('Clear all business data', 'clearAll()', 'danger')
        : '') +
      '</div>',
    btn('Close', 'closeModal()')
  );
}

async function exportBackup() {
  if (!fullFinancial()) return;
  try {
    const data = await api('/api/backup');
    download(JSON.stringify(data, null, 2), 'New_Lanka_Hardware_Backup_' + dateNow() + '.json', 'application/json');
    toast('Backup downloaded.');
  } catch (err) {
    toast(err.message);
  }
}

async function restoreBackup(file) {
  if (!isSuper() || !file) return;
  try {
    const val = JSON.parse(await file.text());
    if (!confirm('Replace all current database records with this backup?')) return;
    await api('/api/restore', 'POST', val);
    closeModal();
    await loadBootstrap();
    toast('Backup restored.');
  } catch (err) {
    toast(err.message || 'Invalid backup file.');
  }
}

async function clearAll() {
  if (!isSuper()) return;
  if (!confirm('Remove ALL products, sales, purchases and stock reports from the database? This cannot be undone without a backup.')) return;
  try {
    await api('/api/reset', 'POST', {});
    closeModal();
    await loadBootstrap();
    go('dashboard');
    toast('All business data cleared.');
  } catch (err) {
    toast(err.message);
  }
}

// Initialize app
loadBootstrap().catch((err) => {
  toast(err.message);
});
