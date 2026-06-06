// VendorBridge SPA Application Controller

// Global App State
let currentUser = null;
let appState = {
  vendors: [],
  rfqs: [],
  quotations: [],
  purchaseOrders: [],
  logs: []
};

const rolePermissions = {
  'Admin': ['dashboard', 'vendors', 'rfqs', 'quotations', 'approvals', 'purchase-orders', 'invoices', 'reports', 'activity'],
  'Procurement Officer': ['dashboard', 'vendors', 'rfqs', 'purchase-orders', 'invoices', 'reports', 'activity'],
  'Vendor': ['dashboard', 'quotations', 'purchase-orders', 'invoices', 'activity'],
  'Manager / Approver': ['dashboard', 'approvals', 'purchase-orders', 'invoices', 'activity']
};

// DOM Elements cache
const els = {
  get authOverlay() { return document.getElementById('auth-overlay'); },
  get appContainer() { return document.getElementById('app-container'); },
  get userDisplayName() { return document.getElementById('user-display-name'); },
  get userDisplayRole() { return document.getElementById('user-display-role'); },
  get userAvatar() { return document.getElementById('user-avatar'); },
  get pageTitle() { return document.getElementById('page-title'); },
  get pageSubtitle() { return document.getElementById('page-subtitle'); },
  get liveClock() { return document.getElementById('live-clock'); },
  get toast() { return document.getElementById('toast-notification'); },
  get toastMsg() { return document.getElementById('toast-message'); },
  
  // Dashboard
  get kpiActiveRfqs() { return document.getElementById('kpi-active-rfqs'); },
  get kpiPendingApprovals() { return document.getElementById('kpi-pending-approvals'); },
  get kpiTotalSpend() { return document.getElementById('kpi-total-spend'); },
  get kpiVendorsCount() { return document.getElementById('kpi-vendors-count'); },
  get activityFeed() { return document.getElementById('activity-feed-list'); },
  
  // Tables
  get vendorTable() { return document.getElementById('vendor-table-body'); },
  get rfqTable() { return document.getElementById('rfq-table-body'); },
  
  // Portals & Matrices
  get portalRfqList() { return document.getElementById('portal-rfq-list'); },
  get portalFormContainer() { return document.getElementById('portal-quote-form-container'); },
  get portalFormEmpty() { return document.getElementById('portal-form-empty'); },
  get submitQuoteForm() { return document.getElementById('submit-quotation-form'); },
  get compareRfqSelector() { return document.getElementById('compare-rfq-selector'); },
  get comparisonEmpty() { return document.getElementById('comparison-empty'); },
  get comparisonMatrixContainer() { return document.getElementById('comparison-matrix-container'); },
  get compareColumnsContainer() { return document.getElementById('compare-columns-container'); },
  
  // Approvals
  get approvalsRfqList() { return document.getElementById('approvals-rfq-list'); },
  get approvalAuditContainer() { return document.getElementById('approval-audit-container'); },
  get approvalEmpty() { return document.getElementById('approval-empty'); },
  get approvalDetails() { return document.getElementById('approval-details'); },
  
  // PO / Invoices
  get poRegistryList() { return document.getElementById('po-registry-list'); },
  get poDocumentContainer() { return document.getElementById('po-document-container'); },
  get poEmpty() { return document.getElementById('po-empty'); },
  get poDocumentLayout() { return document.getElementById('po-document-layout'); },
  get emailSendToggle() { return document.getElementById('email-send-toggle'); }
};

// Theme Toggle Helper
function applyStoredTheme() {
  const storedTheme = localStorage.getItem('vb_theme');
  const toggle = document.getElementById('theme-mode-toggle');
  if (storedTheme === 'light') {
    document.body.classList.add('light-theme');
    if (toggle) toggle.checked = false;
  } else {
    document.body.classList.remove('light-theme');
    if (toggle) toggle.checked = true;
  }
}

function toggleThemeMode() {
  const isDark = document.getElementById('theme-mode-toggle').checked;
  if (isDark) {
    document.body.classList.remove('light-theme');
    localStorage.setItem('vb_theme', 'dark');
  } else {
    document.body.classList.add('light-theme');
    localStorage.setItem('vb_theme', 'light');
  }
}

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  updateClock();
  setInterval(updateClock, 60000);
  applyStoredTheme();
  initInteractiveBg();

  // Default to show auth login at start (no auto-login)
  localStorage.removeItem('vb_session');
  showAuthOverlay(true);
});

function updateClock() {
  const options = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
  els.liveClock.textContent = new Date().toLocaleDateString('en-US', options);
}

// ----------------------------------------------------
// AUTHENTICATION & SESSION MANAGEMENT
// ----------------------------------------------------
function showAuthOverlay(show) {
  if (show) {
    els.authOverlay.classList.remove('hidden');
    els.appContainer.classList.add('hidden');
  } else {
    els.authOverlay.classList.add('hidden');
    els.appContainer.classList.remove('hidden');
  }
}

function switchAuthTab(mode) {
  const errBox = document.getElementById('auth-error-box');
  if (errBox) errBox.classList.add('hidden');

  const loginTab = document.getElementById('btn-tab-login');
  const registerTab = document.getElementById('btn-tab-register');
  const loginForm = document.getElementById('auth-login-form');
  const registerForm = document.getElementById('auth-register-form');

  if (mode === 'login') {
    loginTab.classList.add('active');
    registerTab.classList.remove('active');
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
  } else {
    loginTab.classList.remove('active');
    registerTab.classList.add('active');
    loginForm.classList.add('hidden');
    registerForm.classList.remove('hidden');
    loadRegisterVendors();
  }
}

const defaultEmails = {
  'Procurement Officer': 'officer@vendorbridge.com',
  'Admin': 'admin@vendorbridge.com',
  'Vendor': 'apex@vendorbridge.com',
  'Manager / Approver': 'manager@vendorbridge.com'
};

function handleLoginRoleChange(role) {
  const emailInput = document.getElementById('auth-email');
  if (emailInput && defaultEmails[role]) {
    emailInput.value = defaultEmails[role];
  }
}

function handleRegisterRoleChange(role) {
  const vendorGroup = document.getElementById('reg-vendor-group');
  if (vendorGroup) {
    if (role === 'Vendor') {
      vendorGroup.classList.remove('hidden');
      loadRegisterVendors();
    } else {
      vendorGroup.classList.add('hidden');
    }
  }
}

async function loadRegisterVendors() {
  const vendorSelect = document.getElementById('reg-vendor-id');
  if (!vendorSelect) return;
  
  try {
    const res = await fetch('/api/vendors');
    const vendors = await res.json();
    const verified = vendors.filter(v => v.status === 'Verified');
    
    vendorSelect.innerHTML = "";
    if (!verified.length) {
      const opt = document.createElement('option');
      opt.value = "";
      opt.textContent = "No verified vendors available";
      vendorSelect.appendChild(opt);
    } else {
      verified.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.textContent = `${v.name} (${v.id})`;
        vendorSelect.appendChild(opt);
      });
    }
  } catch (err) {
    console.error("Failed to load vendors for registration:", err);
  }
}

async function handleRegisterSubmit(event) {
  event.preventDefault();
  const name = document.getElementById('reg-name').value;
  const email = document.getElementById('reg-email').value;
  const password = document.getElementById('reg-password').value;
  const role = document.getElementById('reg-role').value;
  const vendorId = role === 'Vendor' ? document.getElementById('reg-vendor-id').value : null;

  if (role === 'Vendor' && !vendorId) {
    showToast("Please choose an associated vendor profile.", true);
    return;
  }

  if (password.length < 6) {
    const errBox = document.getElementById('auth-error-box');
    errBox.textContent = "Password must be at least 6 characters.";
    errBox.classList.remove('hidden');
    return;
  }

  try {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, role, vendorId })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Registration failed.");
    }

    currentUser = data;
    localStorage.setItem('vb_session', JSON.stringify(currentUser));
    showToast(`Account registered and logged in: welcome ${currentUser.name}!`);
    
    document.getElementById('auth-register-form').reset();
    document.getElementById('reg-vendor-group').classList.add('hidden');
    setupSession();
  } catch (err) {
    const errBox = document.getElementById('auth-error-box');
    errBox.textContent = err.message;
    errBox.classList.remove('hidden');
  }
}

async function quickLogin(email) {
  const emailInput = document.getElementById('auth-email');
  const passwordInput = document.getElementById('auth-password');
  if (emailInput) emailInput.value = email;
  if (passwordInput) passwordInput.value = 'password';

  const authRole = document.getElementById('auth-role');
  if (authRole) {
    if (email === 'admin@vendorbridge.com') authRole.value = 'Admin';
    else if (email === 'officer@vendorbridge.com') authRole.value = 'Procurement Officer';
    else if (email === 'apex@vendorbridge.com') authRole.value = 'Vendor';
    else if (email === 'manager@vendorbridge.com') authRole.value = 'Manager / Approver';
  }

  const loginForm = document.getElementById('auth-login-form');
  if (loginForm) {
    const event = new Event('submit', { cancelable: true });
    loginForm.dispatchEvent(event);
  }
}

async function handleLoginSubmit(event) {
  event.preventDefault();
  const email = document.getElementById('auth-email').value;
  const password = document.getElementById('auth-password').value;
  const role = document.getElementById('auth-role').value;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Login failed.");
    }

    currentUser = data;
    localStorage.setItem('vb_session', JSON.stringify(currentUser));
    
    showToast(`Access granted: logged in as ${currentUser.name}`);
    setupSession();
  } catch (err) {
    const errBox = document.getElementById('auth-error-box');
    errBox.textContent = err.message;
    errBox.classList.remove('hidden');
  }
}

async function simulateLogin(email) {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'password' })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error);
    }

    currentUser = data;
    localStorage.setItem('vb_session', JSON.stringify(currentUser));
    
    showToast(`Session switched to ${currentUser.name} (${currentUser.role})`);
    setupSession();
  } catch (err) {
    showToast(`Simulation login failed: ${err.message}`, true);
  }
}

function setupSession() {
  showAuthOverlay(false);
  
  // Set UI User Info
  if (els.userDisplayName) els.userDisplayName.textContent = currentUser.name;
  if (els.userDisplayRole) els.userDisplayRole.textContent = currentUser.role;
  if (els.userAvatar) els.userAvatar.textContent = currentUser.name.split(' ').map(n => n[0]).join('');

  // Update header selector value to synchronize dropdown
  const headerSelector = document.getElementById('header-role-switcher');
  if (headerSelector) {
    headerSelector.value = currentUser.email;
  }

  // Update sidebar role badge
  const sidebarBadge = document.getElementById('sidebar-role-badge');
  if (sidebarBadge) {
    sidebarBadge.textContent = currentUser.role.toUpperCase();
  }

  // Enforce Navigation Visibility Control based on Role
  document.querySelectorAll('.role-restricted').forEach(el => el.classList.add('hidden'));
  document.body.classList.remove('role-admin', 'role-officer', 'role-vendor', 'role-manager');

  if (currentUser.role === 'Admin') {
    document.querySelectorAll('.admin-only').forEach(el => el.classList.remove('hidden'));
    document.body.classList.add('role-admin');
  } else if (currentUser.role === 'Procurement Officer') {
    document.querySelectorAll('.officer-only').forEach(el => el.classList.remove('hidden'));
    document.body.classList.add('role-officer');
  } else if (currentUser.role === 'Vendor') {
    document.querySelectorAll('.vendor-only').forEach(el => el.classList.remove('hidden'));
    document.body.classList.add('role-vendor');
  } else if (currentUser.role === 'Manager / Approver') {
    document.querySelectorAll('.manager-only').forEach(el => el.classList.remove('hidden'));
    document.body.classList.add('role-manager');
  }

  // Load appropriate initial screen
  if (currentUser.role === 'Vendor') {
    showSection('quotations');
  } else if (currentUser.role === 'Manager / Approver') {
    showSection('approvals');
  } else {
    showSection('dashboard');
  }

  // Fetch Core Database Data
  refreshData();
}

function logout() {
  currentUser = null;
  localStorage.removeItem('vb_session');
  switchAuthTab('login');
  showAuthOverlay(true);
}

// ----------------------------------------------------
// ROUTER & SCREEN SWITCHER
// ----------------------------------------------------
function showSection(sectionId) {
  // Hide all sections
  document.querySelectorAll('.dashboard-section').forEach(sec => sec.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));

  // Show selected section
  const section = document.getElementById(`section-${sectionId}`);
  if (section) {
    section.classList.add('active');

    // Remove any existing access-denied-block notice
    const oldNotice = section.querySelector('.access-denied-block');
    if (oldNotice) oldNotice.remove();

    // Show normal children
    Array.from(section.children).forEach(child => child.classList.remove('hidden-for-access'));

    // Verify Access
    const allowed = rolePermissions[currentUser ? currentUser.role : 'Vendor'] || [];
    if (!allowed.includes(sectionId)) {
      // Hide all normal children
      Array.from(section.children).forEach(child => child.classList.add('hidden-for-access'));

      // Create and append access notice
      const notice = document.createElement('div');
      notice.className = 'access-denied-block';
      
      let requiredRole = "Admin";
      if (sectionId === 'approvals') requiredRole = "Manager / Approver";
      if (sectionId === 'quotations') requiredRole = "Vendor";
      if (sectionId === 'reports') requiredRole = "Procurement Officer / Admin";
      if (sectionId === 'vendors') requiredRole = "Admin / Procurement Officer";
      if (sectionId === 'rfqs') requiredRole = "Procurement Officer";

      notice.innerHTML = `
        <div class="access-denied-card">
          <div class="lock-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
            </svg>
          </div>
          <h3>Access Restricted</h3>
          <p>This desk is restricted to the <strong class="text-amber">${requiredRole}</strong> role.</p>
          <span class="access-tip text-muted">Please switch your role using the simulator dropdown at the top right to access this module.</span>
        </div>
      `;
      section.appendChild(notice);
    }
  }

  // Highlight active sidebar link
  const navItem = document.getElementById(`nav-${sectionId}`);
  if (navItem) {
    navItem.classList.add('active');
  }

  // Update header text
  switch(sectionId) {
    case 'dashboard':
      els.pageTitle.textContent = "Dashboard";
      els.pageSubtitle.textContent = "Welcome back, " + (currentUser ? currentUser.role : "User") + " - Today's Overview";
      break;
    case 'vendors':
      els.pageTitle.textContent = "Vendor Directory";
      els.pageSubtitle.textContent = "Manage supplier profiles and compliance verification states.";
      break;
    case 'rfqs':
      els.pageTitle.textContent = "RFQ Publisher Engine";
      els.pageSubtitle.textContent = "Draft and release new Request for Quotations (RFQs).";
      break;
    case 'quotations':
      els.pageTitle.textContent = "Strategic Quotation Desk";
      els.pageSubtitle.textContent = "Review published RFQs and submit pricing quotes.";
      break;
    case 'reports':
      els.pageTitle.textContent = "Smart Proposal Selection Matrix";
      els.pageSubtitle.textContent = "Side-by-side vendor quotes comparison grid highlighting min(price).";
      break;
    case 'approvals':
      els.pageTitle.textContent = "Executive Sign-off Terminal";
      els.pageSubtitle.textContent = "Review pending proposals and authorize transactions.";
      break;
    case 'purchase-orders':
      els.pageTitle.textContent = "Purchase Orders Desk";
      els.pageSubtitle.textContent = "Access commercial purchase orders issued from approved contracts.";
      break;
    case 'invoices':
      els.pageTitle.textContent = "Invoices & Billing";
      els.pageSubtitle.textContent = "Finalize tax-allocated GST invoices and simulate dispatch.";
      break;
    case 'activity':
      els.pageTitle.textContent = "ERP System Audit Feed";
      els.pageSubtitle.textContent = "Real-time auditing timeline of all database logs.";
      break;
  }
}

// ----------------------------------------------------
// DATA REFRESHERS
// ----------------------------------------------------
async function refreshData() {
  try {
    const qParams = `role=${encodeURIComponent(currentUser.role)}&userEmail=${encodeURIComponent(currentUser.email)}&vendorId=${currentUser.vendorId || ''}`;
    
    // Concurrent fetch from server
    const [vendorsRes, rfqsRes, quotationsRes, posRes, logsRes] = await Promise.all([
      fetch(`/api/vendors`),
      fetch(`/api/rfqs?${qParams}`),
      fetch(`/api/quotations?${qParams}`),
      fetch(`/api/pos?${qParams}`),
      fetch(`/api/logs`)
    ]);

    appState.vendors = await vendorsRes.json();
    appState.rfqs = await rfqsRes.json();
    appState.quotations = await quotationsRes.json();
    appState.purchaseOrders = await posRes.json();
    appState.logs = await logsRes.json();

    // Render components
    renderDashboardKPIs();
    renderActivityFeed();
    renderVendorRegistry();
    renderRFQEngine();
    renderQuotationPortal();
    renderComparisonDropdown();
    renderApprovalsDesk();
    renderPORegistry();
  } catch (err) {
    showToast(`Error refreshing data: ${err.message}`, true);
  }
}

// ----------------------------------------------------
// SCREEN 1: AUTH & DASHBOARD VIEW
// ----------------------------------------------------
function renderDashboardKPIs() {
  // 1. Active RFQs (Status is Published or Quotations Received)
  const activeCount = appState.rfqs.filter(r => r.status === 'Published' || r.status === 'Quotations Received').length;
  els.kpiActiveRfqs.textContent = activeCount;

  // 2. Pending Approvals (Status is Pending Approval)
  const pendingCount = appState.rfqs.filter(r => r.status === 'Pending Approval').length;
  els.kpiPendingApprovals.textContent = pendingCount;

  // 3. Total spend in Lakhs (₹X.XL format matching screenshot visual)
  const totalSpend = appState.purchaseOrders.reduce((sum, po) => sum + po.grandTotal, 0);
  const spendInLakhs = (totalSpend / 100000).toFixed(1);
  els.kpiTotalSpend.textContent = `₹${spendInLakhs}L`;

  // 4. Overdue Invoices: Simulated count of issued POs whose email has not been dispatched yet
  const overdueCount = appState.purchaseOrders.filter(po => !po.emailSent).length;
  const overdueEl = document.getElementById('kpi-overdue-invoices');
  if (overdueEl) {
    overdueEl.textContent = overdueCount;
  }
}

function renderActivityFeed() {
  const feedList = document.getElementById('full-activity-feed-list');
  if (!feedList) return;

  feedList.innerHTML = "";
  if (!appState.logs.length) {
    feedList.innerHTML = `<li class="empty-timeline">No activity logs recorded.</li>`;
    return;
  }

  appState.logs.forEach(log => {
    const li = document.createElement('li');
    const timeStr = new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateStr = new Date(log.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' });
    li.innerHTML = `
      <span class="activity-time">${dateStr} at ${timeStr}</span>
      <span class="activity-user">${log.user}</span> &mdash; <strong>${log.action}</strong>
      <p class="activity-desc text-muted">${log.details}</p>
    `;
    feedList.appendChild(li);
  });
}

// ----------------------------------------------------
// SCREEN 2: VENDOR REGISTRY VIEW
// ----------------------------------------------------
function renderVendorRegistry() {
  els.vendorTable.innerHTML = "";
  if (!appState.vendors.length) {
    els.vendorTable.innerHTML = `<tr><td colspan="10" class="text-center text-muted">No vendors registered.</td></tr>`;
    return;
  }

  appState.vendors.forEach(vendor => {
    const tr = document.createElement('tr');
    
    let statusClass = 'badge-gray';
    if (vendor.status === 'Verified') statusClass = 'badge-emerald';
    else if (vendor.status === 'Rejected') statusClass = 'badge-crimson';
    else if (vendor.status === 'Pending Verification') statusClass = 'badge-amber';

    const isAdmin = currentUser.role === 'Admin';
    let actionBtn = '';
    
    if (isAdmin) {
      if (vendor.status === 'Pending Verification') {
        actionBtn = `
          <div class="btn-group">
            <button class="btn btn-success btn-sm" onclick="verifyVendor('${vendor.id}', 'Verified')">Verify</button>
            <button class="btn btn-danger btn-sm" onclick="verifyVendor('${vendor.id}', 'Rejected')">Reject</button>
          </div>
        `;
      } else {
        actionBtn = `<span class="text-muted">Reviewed</span>`;
      }
    } else {
      actionBtn = `<span class="text-muted">N/A (Admin only)</span>`;
    }

    tr.innerHTML = `
      <td><strong>${vendor.id}</strong></td>
      <td>${vendor.name}</td>
      <td>${vendor.category}</td>
      <td><code style="font-size:0.8rem;">${vendor.gstNumber}</code></td>
      <td>${vendor.contact}</td>
      <td>${vendor.email}</td>
      <td>★ ${vendor.rating.toFixed(1)}</td>
      <td>${vendor.reliability}</td>
      <td><span class="badge ${statusClass}">${vendor.status}</span></td>
      <td class="admin-only-cell">${actionBtn}</td>
    `;
    els.vendorTable.appendChild(tr);
  });
}

async function handleOnboardVendor(event) {
  event.preventDefault();
  const name = document.getElementById('vendor-name-input').value;
  const category = document.getElementById('vendor-category-input').value;
  const email = document.getElementById('vendor-email-input').value;
  const gstNumber = document.getElementById('vendor-gst-input').value.toUpperCase().trim();
  const contact = document.getElementById('vendor-contact-input').value;

  // Simple GST pattern check on client-side
  const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (!gstRegex.test(gstNumber)) {
    showToast("Invalid GSTIN pattern. Code must be a 15-char alpha-numeric Indian GST identifier.", true);
    return;
  }

  try {
    const res = await fetch('/api/vendors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, category, email, gstNumber, contact })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to onboard vendor.");
    }

    showToast(`Vendor ${name} onboarding submitted successfully.`);
    closeModal('onboard-vendor-modal');
    document.getElementById('onboard-vendor-form').reset();
    refreshData();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function verifyVendor(vendorId, status) {
  try {
    const res = await fetch(`/api/vendors/${vendorId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requesterRole: currentUser.role, status })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error);
    }

    showToast(`Vendor status updated to ${status}.`);
    refreshData();
  } catch (err) {
    showToast(`Verification failed: ${err.message}`, true);
  }
}

// ----------------------------------------------------
// SCREEN 3: RFQ PUBLISHING ENGINE (Officer only)
// ----------------------------------------------------
function renderRFQEngine() {
  // 1. Render Table List
  els.rfqTable.innerHTML = "";
  if (!appState.rfqs.length) {
    els.rfqTable.innerHTML = `<tr><td colspan="7" class="text-center text-muted">No RFQs created.</td></tr>`;
  } else {
    appState.rfqs.forEach(rfq => {
      let statusClass = 'badge-gray';
      if (rfq.status === 'Draft') statusClass = 'badge-gray';
      else if (rfq.status === 'Published') statusClass = 'badge-blue';
      else if (rfq.status === 'Quotations Received') statusClass = 'badge-amber';
      else if (rfq.status === 'Pending Approval') statusClass = 'badge-amber';
      else if (rfq.status === 'Completed') statusClass = 'badge-emerald';
      else if (rfq.status === 'Rejected') statusClass = 'badge-crimson';

      let actionHtml = '';
      if (rfq.status === 'Draft') {
        actionHtml = `<button class="btn btn-primary btn-sm" onclick="publishRFQ('${rfq.id}')">Publish</button>`;
      } else if (rfq.status === 'Quotations Received') {
        actionHtml = `<button class="btn btn-secondary btn-sm" onclick="goToComparison('${rfq.id}')">Analyze Bids</button>`;
      } else {
        actionHtml = `<span class="text-muted">-</span>`;
      }

      const vendorNames = rfq.assignedVendors.map(vid => {
        const v = appState.vendors.find(vendor => vendor.id === vid);
        return v ? v.name : vid;
      }).join(', ');

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${rfq.id}</strong></td>
        <td>
          <strong>${rfq.title}</strong>
          <p class="text-muted" style="font-size:0.775rem; margin-top:2px;">${rfq.description || 'No detailed scope provided.'}</p>
        </td>
        <td>${rfq.deadline}</td>
        <td>${rfq.targetQty}</td>
        <td><span style="font-size:0.8rem;" title="${vendorNames}">${vendorNames}</span></td>
        <td><span class="badge ${statusClass}">${rfq.status}</span></td>
        <td>${actionHtml}</td>
      `;
      els.rfqTable.appendChild(tr);
    });
  }

  // 2. Render Eligible Vendors selection inside RFQ Form
  const selectBox = document.getElementById('rfq-vendor-multiselect');
  if (selectBox) {
    selectBox.innerHTML = "";
    // Only display verified vendors for RFQ assignation!
    const activeVendors = appState.vendors.filter(v => v.status === 'Verified');
    if (!activeVendors.length) {
      selectBox.innerHTML = `<span class="text-muted" style="font-size:0.75rem;">No Verified Vendors in Registry. Onboard and verify a vendor first.</span>`;
    } else {
      activeVendors.forEach(v => {
        const div = document.createElement('div');
        div.className = "multiselect-item";
        div.innerHTML = `
          <input type="checkbox" id="rfq-vendor-checkbox-${v.id}" value="${v.id}" class="rfq-vendor-checkbox">
          <label for="rfq-vendor-checkbox-${v.id}">${v.name} (★ ${v.rating})</label>
        `;
        selectBox.appendChild(div);
      });
    }
  }
}

function addRfqItemRow() {
  const tbody = document.getElementById('rfq-items-tbody');
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input type="text" class="rfq-item-name" placeholder="Item/Service description..." required></td>
    <td><input type="number" class="rfq-item-qty" value="1" min="1" required></td>
    <td><input type="text" class="rfq-item-notes" placeholder="e.g., Target brand preference"></td>
    <td><button type="button" class="delete-row-btn" onclick="this.closest('tr').remove()">&times;</button></td>
  `;
  tbody.appendChild(tr);
}

async function handleCreateRFQ(event) {
  event.preventDefault();
  const title = document.getElementById('rfq-title-input').value;
  const description = document.getElementById('rfq-desc-input').value;
  const deadline = document.getElementById('rfq-deadline-input').value;
  
  // Collect assigned vendors
  const checkedCheckboxes = document.querySelectorAll('.rfq-vendor-checkbox:checked');
  const assignedVendors = Array.from(checkedCheckboxes).map(cb => cb.value);

  if (!assignedVendors.length) {
    showToast("Please assign at least one strategic vendor to the RFQ.", true);
    return;
  }

  // Intercept past deadlines
  const today = new Date();
  today.setHours(0,0,0,0);
  const deadlineDate = new Date(deadline);
  if (deadlineDate < today) {
    showToast("Invalid Deadline. Procurement deadlines must be a future date.", true);
    return;
  }

  // Assemble line items
  const itemRows = document.querySelectorAll('#rfq-items-tbody tr');
  const items = [];
  let negativeFlag = false;
  let blankFlag = false;

  itemRows.forEach(row => {
    const name = row.querySelector('.rfq-item-name').value.trim();
    const qty = parseInt(row.querySelector('.rfq-item-qty').value);
    const notes = row.querySelector('.rfq-item-notes').value.trim();

    if (!name) blankFlag = true;
    if (qty <= 0) negativeFlag = true;

    items.push({ name, qty, notes });
  });

  if (blankFlag) {
    showToast("Line items name description cannot be blank.", true);
    return;
  }
  if (negativeFlag) {
    showToast("Procurement quantity must be a positive integer.", true);
    return;
  }

  try {
    const res = await fetch('/api/rfqs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description,
        deadline,
        items,
        assignedVendors,
        userEmail: currentUser.email
      })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to create RFQ.");
    }

    showToast(`Draft ${data.id} published to logs list.`);
    closeModal('create-rfq-modal');
    document.getElementById('create-rfq-form').reset();
    // Reset item table rows
    document.getElementById('rfq-items-tbody').innerHTML = `
      <tr>
        <td><input type="text" class="rfq-item-name" placeholder="e.g. Dell Latitude 7440 Intel Core i7" required></td>
        <td><input type="number" class="rfq-item-qty" value="1" min="1" required></td>
        <td><input type="text" class="rfq-item-notes" placeholder="e.g. Delivery at HQ Bangalore"></td>
        <td><button type="button" class="delete-row-btn" onclick="this.closest('tr').remove()">&times;</button></td>
      </tr>
    `;
    refreshData();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function publishRFQ(rfqId) {
  try {
    const res = await fetch(`/api/rfqs/${rfqId}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userEmail: currentUser.email })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error);
    }

    showToast(`RFQ ${rfqId} has been successfully published to assignees.`);
    refreshData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// Helper to bridge views
function goToComparison(rfqId) {
  showSection('reports');
  els.compareRfqSelector.value = rfqId;
  loadComparisonMatrix();
}

// ----------------------------------------------------
// SCREEN 4: VENDOR QUOTATION PORTAL (Vendor only)
// ----------------------------------------------------
function renderQuotationPortal() {
  if (currentUser.role !== 'Vendor') return;

  // Render left panel list (assigned RFQs)
  els.portalRfqList.innerHTML = "";
  if (!appState.rfqs.length) {
    els.portalRfqList.innerHTML = `<li class="empty-list">No RFQs currently assigned to you.</li>`;
    return;
  }

  appState.rfqs.forEach(rfq => {
    // Check if vendor already submitted a quote
    const isSubmitted = appState.quotations.some(q => q.rfqId === rfq.id && q.vendorId === currentUser.vendorId);
    const subLabel = isSubmitted ? '<span class="text-emerald">✓ Bid Sent</span>' : '<span class="text-amber">Pending Bid</span>';

    const li = document.createElement('li');
    li.id = `portal-rfq-li-${rfq.id}`;
    li.onclick = () => selectRFQForPortal(rfq.id);
    li.innerHTML = `
      <span class="rfq-item-title">${rfq.title}</span>
      <span class="rfq-item-sub">
        <span>ID: ${rfq.id}</span>
        <strong>${subLabel}</strong>
      </span>
    `;
    els.portalRfqList.appendChild(li);
  });
}

function selectRFQForPortal(rfqId) {
  // Highlight select item
  document.querySelectorAll('#portal-rfq-list li').forEach(li => li.classList.remove('active'));
  const activeLi = document.getElementById(`portal-rfq-li-${rfqId}`);
  if (activeLi) activeLi.classList.add('active');

  const rfq = appState.rfqs.find(r => r.id === rfqId);
  if (!rfq) return;

  // Hide empty state, load form
  els.portalFormEmpty.classList.add('hidden');
  els.submitQuoteForm.classList.remove('hidden');

  document.getElementById('quote-rfq-id').value = rfq.id;
  document.getElementById('portal-quote-title').textContent = `Submit Quote for: ${rfq.title}`;
  document.getElementById('portal-quote-deadline').textContent = `Deadline: ${rfq.deadline}`;
  document.getElementById('quote-rfq-desc').textContent = rfq.description || "No description provided.";

  // Render pricing items rows
  const tbody = document.getElementById('quote-items-tbody');
  tbody.innerHTML = "";

  // Load existing quote details if already submitted
  const existingQuote = appState.quotations.find(q => q.rfqId === rfq.id && q.vendorId === currentUser.vendorId);
  if (existingQuote) {
    document.getElementById('quote-delivery-input').value = existingQuote.deliveryDays;
    document.getElementById('quote-terms-input').value = existingQuote.terms;
  } else {
    document.getElementById('quote-delivery-input').value = "";
    document.getElementById('quote-terms-input').value = "";
  }

  rfq.items.forEach((item, idx) => {
    // Find prefilled unit price
    let prefilledPrice = "";
    if (existingQuote) {
      const eqItem = existingQuote.items.find(eq => eq.name === item.name);
      if (eqItem) prefilledPrice = eqItem.unitPrice;
    }

    const tr = document.createElement('tr');
    tr.className = "quote-item-row";
    tr.innerHTML = `
      <td>
        <span class="quote-item-name">${item.name}</span>
        ${item.notes ? `<p class="text-muted" style="font-size:0.725rem; margin-top:2px;">Notes: ${item.notes}</p>` : ''}
      </td>
      <td style="text-align: center;"><span class="quote-item-qty">${item.qty}</span></td>
      <td>
        <input type="number" class="quote-item-price" min="1" placeholder="₹" value="${prefilledPrice}" required>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function handleSubmitQuotation(event) {
  event.preventDefault();
  const rfqId = document.getElementById('quote-rfq-id').value;
  const deliveryDays = parseInt(document.getElementById('quote-delivery-input').value);
  const terms = document.getElementById('quote-terms-input').value;

  if (deliveryDays <= 0) {
    showToast("Delivery days timeline must be a positive integer.", true);
    return;
  }

  // Check pricing
  const rows = document.querySelectorAll('.quote-item-row');
  const items = [];
  let negativePriceFlag = false;

  rows.forEach(row => {
    const name = row.querySelector('.quote-item-name').textContent;
    const unitPrice = parseFloat(row.querySelector('.quote-item-price').value);

    if (unitPrice <= 0 || isNaN(unitPrice)) {
      negativePriceFlag = true;
    }

    items.push({ name, unitPrice });
  });

  if (negativePriceFlag) {
    showToast("Quoted unit prices must be positive rates.", true);
    return;
  }

  try {
    const res = await fetch('/api/quotations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rfqId,
        vendorId: currentUser.vendorId,
        vendorName: currentUser.name,
        items,
        deliveryDays,
        terms,
        userEmail: currentUser.email
      })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to submit quote.");
    }

    showToast("Strategic quotation submitted and published successfully.");
    refreshData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ----------------------------------------------------
// SCREEN 5: SMART MATRIX COMPARISON
// ----------------------------------------------------
function renderComparisonDropdown() {
  if (currentUser.role !== 'Procurement Officer' && currentUser.role !== 'Admin') return;

  const selector = els.compareRfqSelector;
  const activeVal = selector.value;
  selector.innerHTML = `<option value="">Select RFQ...</option>`;

  // Filter RFQs that are either published or quotations received (or even later states to display histories)
  const compareEligible = appState.rfqs.filter(r => r.status !== 'Draft');
  compareEligible.forEach(r => {
    const option = document.createElement('option');
    option.value = r.id;
    option.textContent = `${r.id} - ${r.title} (${r.status})`;
    selector.appendChild(option);
  });

  if (activeVal) selector.value = activeVal;
}

async function loadComparisonMatrix() {
  const rfqId = els.compareRfqSelector.value;
  if (!rfqId) {
    els.comparisonEmpty.classList.remove('hidden');
    els.comparisonMatrixContainer.classList.add('hidden');
    return;
  }

  els.comparisonEmpty.classList.add('hidden');
  els.comparisonMatrixContainer.classList.remove('hidden');

  const rfq = appState.rfqs.find(r => r.id === rfqId);
  document.getElementById('compare-title').textContent = `${rfq.id}: ${rfq.title}`;
  document.getElementById('compare-desc').textContent = rfq.description || "No detailed description scope provided.";

  // Fetch quotations for this RFQ
  const res = await fetch(`/api/quotations?rfqId=${rfqId}`);
  const quotes = await res.json();

  const container = els.compareColumnsContainer;
  container.innerHTML = "";

  if (!quotes.length) {
    container.innerHTML = `<div class="text-center text-muted" style="width:100%; padding: 40px 0;">No bids submitted by assigned vendors yet.</div>`;
    return;
  }

  // Calculate subtotals and find the lowest price column
  // subtotal = sum(rfqItem.qty * quoteItem.unitPrice)
  const quotesWithTotals = quotes.map(q => {
    let subtotal = 0;
    const itemsCost = rfq.items.map(rfqItem => {
      const qItem = q.items.find(qi => qi.name === rfqItem.name);
      const unitPrice = qItem ? qItem.unitPrice : 0;
      const total = unitPrice * rfqItem.qty;
      subtotal += total;
      return { name: rfqItem.name, qty: rfqItem.qty, unitPrice, total };
    });

    // Find vendor rating/reliability from global registry
    const vendorProfile = appState.vendors.find(v => v.id === q.vendorId) || { rating: 3.5, reliability: "80%" };

    return {
      quote: q,
      itemsCost,
      subtotal,
      vendorProfile
    };
  });

  // Highlight lowest bidder
  const minSubtotal = Math.min(...quotesWithTotals.map(item => item.subtotal));

  quotesWithTotals.forEach(item => {
    const isLowest = item.subtotal === minSubtotal && minSubtotal > 0;
    const colDiv = document.createElement('div');
    colDiv.className = `comparison-column-card ${isLowest ? 'lowest-bidder' : ''}`;
    
    // Build line items markup
    let itemsMarkup = '';
    item.itemsCost.forEach(ic => {
      itemsMarkup += `
        <li class="price-list-item">
          <span>${ic.name} (x${ic.qty})</span>
          <strong>₹${ic.unitPrice.toLocaleString('en-IN')} / unit</strong>
        </li>
      `;
    });

    const isPendingSelection = rfq.status === 'Quotations Received' || rfq.status === 'Published';
    let proposalBtn = '';
    
    if (isPendingSelection && (currentUser.role === 'Procurement Officer')) {
      proposalBtn = `<button class="btn btn-primary btn-block btn-sm" onclick="proposeQuotation('${rfq.id}', '${item.quote.id}')">Propose Strategic Deal</button>`;
    } else if (rfq.selectedQuotation === item.quote.id) {
      proposalBtn = `<span class="badge badge-emerald btn-block" style="text-align:center; padding:10px;">Proposed Proposal Selected</span>`;
    } else {
      proposalBtn = `<span class="text-muted btn-block text-center" style="font-size:0.8rem;">Review Locked (${rfq.status})</span>`;
    }

    colDiv.innerHTML = `
      ${isLowest ? `<span class="lowest-badge-label">★ LOWEST BIDDER min(price)</span>` : ''}
      <div class="column-vendor-header">
        <h4>${item.quote.vendorName}</h4>
        <div class="vendor-rating-row">
          <span class="text-amber">Rating: ★ ${item.vendorProfile.rating.toFixed(1)}</span>
          <span class="text-muted" style="margin-left: 10px;">Reliability: ${item.vendorProfile.reliability}</span>
        </div>
      </div>
      <div class="column-body">
        <ul class="price-list">
          ${itemsMarkup}
        </ul>
        <div class="summary-metrics-box">
          <div class="sum-row">
            <span>Subtotal:</span>
            <strong>₹${item.subtotal.toLocaleString('en-IN')}</strong>
          </div>
          <div class="sum-row">
            <span>Delivery Time:</span>
            <strong>${item.quote.deliveryDays} Days</strong>
          </div>
          <div class="sum-row">
            <span>Tax Bracket:</span>
            <span>+ 18% GST (Calculated on Approval)</span>
          </div>
          <hr style="border:0; height:1px; background:var(--border-color); margin:8px 0;">
          <div class="sum-row grand">
            <span>Grand Total:</span>
            <strong>₹${Math.round(item.subtotal * 1.18).toLocaleString('en-IN')}</strong>
          </div>
        </div>
        <div style="font-size:0.8rem; line-height:1.4;" class="text-muted">
          <strong>Terms:</strong> ${item.quote.terms || 'No specific terms declared.'}
        </div>
      </div>
      <div class="column-footer">
        ${proposalBtn}
      </div>
    `;
    container.appendChild(colDiv);
  });
}

async function proposeQuotation(rfqId, quotationId) {
  try {
    const res = await fetch(`/api/rfqs/${rfqId}/select-quotation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quotationId, userEmail: currentUser.email })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to select bid.");
    }

    showToast("Proposal forwarded to Manager for final sign-off approval.");
    refreshData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ----------------------------------------------------
// SCREEN 6: EXECUTIVE APPROVALS DESK
// ----------------------------------------------------
function renderApprovalsDesk() {
  if (currentUser.role !== 'Manager / Approver' && currentUser.role !== 'Admin') return;

  els.approvalsRfqList.innerHTML = "";
  // Managers only sign-off on RFQs pending approval
  const pendingRfqs = appState.rfqs.filter(r => r.status === 'Pending Approval');

  if (!pendingRfqs.length) {
    els.approvalsRfqList.innerHTML = `<li class="empty-list">No pending sign-offs at this time.</li>`;
    return;
  }

  pendingRfqs.forEach(rfq => {
    const li = document.createElement('li');
    li.id = `approval-rfq-li-${rfq.id}`;
    li.onclick = () => selectRFQForApproval(rfq.id);
    li.innerHTML = `
      <span class="rfq-item-title">${rfq.title}</span>
      <span class="rfq-item-sub">
        <span>ID: ${rfq.id}</span>
        <strong class="text-amber">Pending</strong>
      </span>
    `;
    els.approvalsRfqList.appendChild(li);
  });
}

function selectRFQForApproval(rfqId) {
  document.querySelectorAll('#approvals-rfq-list li').forEach(li => li.classList.remove('active'));
  const activeLi = document.getElementById(`approval-rfq-li-${rfqId}`);
  if (activeLi) activeLi.classList.add('active');

  const rfq = appState.rfqs.find(r => r.id === rfqId);
  if (!rfq) return;

  // Retrieve selected quotation details
  const qte = appState.quotations.find(q => q.id === rfq.selectedQuotation);
  if (!qte) return;

  // Hide empty state, reveal details panel
  els.approvalEmpty.classList.add('hidden');
  els.approvalDetails.classList.remove('hidden');

  document.getElementById('approve-rfq-title').textContent = rfq.title;
  document.getElementById('approve-rfq-id').textContent = rfq.id;
  document.getElementById('approve-vendor-name').textContent = qte.vendorName;
  document.getElementById('approve-delivery').textContent = `${qte.deliveryDays} Days`;
  document.getElementById('approve-terms').textContent = qte.terms || "None";

  // Calculate rating from registry
  const vendorObj = appState.vendors.find(v => v.id === qte.vendorId);
  document.getElementById('approve-vendor-rating').textContent = vendorObj ? `★ ${vendorObj.rating.toFixed(1)} / 5.0 (${vendorObj.reliability} reliability)` : '★ N/A';

  // Render items grid list
  const tbody = document.getElementById('approve-items-tbody');
  tbody.innerHTML = "";

  let totalCost = 0;
  rfq.items.forEach(rfqItem => {
    const qItem = qte.items.find(qi => qi.name === rfqItem.name);
    const unitPrice = qItem ? qItem.unitPrice : 0;
    const rowCost = unitPrice * rfqItem.qty;
    totalCost += rowCost;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${rfqItem.name}</td>
      <td>${rfqItem.qty}</td>
      <td>₹${unitPrice.toLocaleString('en-IN')}</td>
      <td>₹${rowCost.toLocaleString('en-IN')}</td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById('approve-total-cost').textContent = `₹${totalCost.toLocaleString('en-IN')}`;
  document.getElementById('manager-remarks-input').value = ""; // clear previous remarks
}

async function handleManagerAction(isApproved) {
  const rfqId = document.getElementById('approve-rfq-id').textContent;
  const remarks = document.getElementById('manager-remarks-input').value.trim();

  if (!remarks) {
    showToast("Remarks are mandatory for manager sign-offs.", true);
    return;
  }

  const apiEndpoint = isApproved ? `/api/rfqs/${rfqId}/approve` : `/api/rfqs/${rfqId}/reject`;

  try {
    const res = await fetch(apiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ remarks, userEmail: currentUser.email })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Action failed.");
    }

    const actionText = isApproved ? "approved" : "rejected";
    showToast(`Proposal request has been successfully ${actionText}.`);
    
    // Hide panel
    els.approvalEmpty.classList.remove('hidden');
    els.approvalDetails.classList.add('hidden');

    refreshData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ----------------------------------------------------
// SCREEN 7 & 8: PURCHASE ORDERS & INVOICES DESKS
// ----------------------------------------------------
function renderPORegistry() {
  // 1. Render Dashboard Recent Purchase Orders
  const dashTbody = document.getElementById('dashboard-pos-tbody');
  if (dashTbody) {
    dashTbody.innerHTML = "";
    if (!appState.purchaseOrders.length) {
      dashTbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">No recent purchase orders.</td></tr>`;
    } else {
      // Sort to show recent ones
      const recentPos = [...appState.purchaseOrders].reverse().slice(0, 5);
      recentPos.forEach(po => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${po.id}</strong></td>
          <td>${po.vendorName}</td>
          <td>₹${po.grandTotal.toLocaleString('en-IN')}</td>
          <td><span class="badge badge-emerald">${po.status}</span></td>
        `;
        dashTbody.appendChild(tr);
      });
    }
  }

  // 2. Render PO Desk registry (PO list)
  const poList = document.getElementById('po-registry-list-po-only');
  if (poList) {
    poList.innerHTML = "";
    if (!appState.purchaseOrders.length) {
      poList.innerHTML = `<li class="empty-list">No POs issued yet.</li>`;
    } else {
      appState.purchaseOrders.forEach(po => {
        const li = document.createElement('li');
        li.id = `po-only-registry-li-${po.id}`;
        li.onclick = () => selectPurchaseOrder(po.id);
        li.innerHTML = `
          <span class="rfq-item-title">${po.id}</span>
          <span class="rfq-item-sub">
            <span>To: ${po.vendorName}</span>
            <strong class="text-emerald">₹${po.grandTotal.toLocaleString('en-IN')}</strong>
          </span>
        `;
        poList.appendChild(li);
      });
    }
  }

  // 3. Render Invoice Desk registry (Invoices list)
  const invList = document.getElementById('invoice-registry-list');
  if (invList) {
    invList.innerHTML = "";
    if (!appState.purchaseOrders.length) {
      invList.innerHTML = `<li class="empty-list">No invoices available.</li>`;
    } else {
      appState.purchaseOrders.forEach(po => {
        const li = document.createElement('li');
        const invId = po.id.replace('PO', 'INV');
        li.id = `invoice-registry-li-${po.id}`;
        li.onclick = () => selectInvoice(po.id);
        li.innerHTML = `
          <span class="rfq-item-title">${invId}</span>
          <span class="rfq-item-sub">
            <span>Client: VB Org</span>
            <strong class="text-emerald">₹${po.grandTotal.toLocaleString('en-IN')}</strong>
          </span>
        `;
        invList.appendChild(li);
      });
    }
  }
}

function selectPurchaseOrder(poId) {
  document.querySelectorAll('#po-registry-list-po-only li').forEach(li => li.classList.remove('active'));
  const activeLi = document.getElementById(`po-only-registry-li-${poId}`);
  if (activeLi) activeLi.classList.add('active');

  const po = appState.purchaseOrders.find(p => p.id === poId);
  if (!po) return;

  // Reveal document page
  document.getElementById('po-only-empty').classList.add('hidden');
  document.getElementById('po-only-document-layout').classList.remove('hidden');

  // Fill in document details
  document.getElementById('po-only-id-heading').textContent = po.id;
  document.getElementById('po-only-date').textContent = new Date(po.createdAt).toLocaleDateString();
  document.getElementById('po-only-vendor-name').textContent = po.vendorName;
  document.getElementById('po-only-vendor-gst').textContent = po.vendorGst;

  // Render items grid details
  const tbody = document.getElementById('po-only-items-tbody');
  tbody.innerHTML = "";
  po.items.forEach(item => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${item.name}</td>
      <td style="text-align: right;">₹${item.unitPrice.toLocaleString('en-IN')}</td>
      <td style="text-align: center;">${item.qty}</td>
      <td style="text-align: right;">₹${item.totalPrice.toLocaleString('en-IN')}</td>
    `;
    tbody.appendChild(tr);
  });

  // Render Totals
  document.getElementById('po-only-grandtotal').textContent = `₹${po.grandTotal.toLocaleString('en-IN')}`;
}

function selectInvoice(poId) {
  document.querySelectorAll('#invoice-registry-list li').forEach(li => li.classList.remove('active'));
  const activeLi = document.getElementById(`invoice-registry-li-${poId}`);
  if (activeLi) activeLi.classList.add('active');

  const po = appState.purchaseOrders.find(p => p.id === poId);
  if (!po) return;

  // Reveal document page
  document.getElementById('invoice-empty').classList.add('hidden');
  document.getElementById('invoice-document-layout').classList.remove('hidden');

  const invId = po.id.replace('PO', 'INV');
  // Fill in document details
  document.getElementById('invoice-id-heading').textContent = invId;
  document.getElementById('invoice-date').textContent = new Date(po.createdAt).toLocaleDateString();
  document.getElementById('invoice-vendor-name').textContent = po.vendorName;
  document.getElementById('invoice-vendor-gst').textContent = po.vendorGst;
  
  // Find email if vendor profile exists
  const vendorObj = appState.vendors.find(v => v.id === po.vendorId);
  document.getElementById('invoice-vendor-email').textContent = vendorObj ? vendorObj.email : 'vendor@domain.com';

  // Find linked RFQ to display remarks
  const rfq = appState.rfqs.find(r => r.purchaseOrderId === po.id);
  document.getElementById('invoice-remarks').textContent = rfq ? `"${rfq.remarks}"` : '"Approved."';

  // Render items grid details
  const tbody = document.getElementById('invoice-items-tbody');
  tbody.innerHTML = "";
  po.items.forEach(item => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${item.name}</td>
      <td style="text-align: right;">₹${item.unitPrice.toLocaleString('en-IN')}</td>
      <td style="text-align: center;">${item.qty}</td>
      <td style="text-align: right;">₹${item.totalPrice.toLocaleString('en-IN')}</td>
    `;
    tbody.appendChild(tr);
  });

  // Render Totals
  document.getElementById('invoice-subtotal').textContent = `₹${po.subtotal.toLocaleString('en-IN')}`;
  document.getElementById('invoice-tax').textContent = `₹${po.taxAmount.toLocaleString('en-IN')}`;
  document.getElementById('invoice-grandtotal').textContent = `₹${po.grandTotal.toLocaleString('en-IN')}`;

  // Set email delivery switcher check status
  document.getElementById('invoice-email-send-toggle').checked = po.emailSent;
}

async function toggleSimulateInvoiceEmail() {
  const invId = document.getElementById('invoice-id-heading').textContent;
  const poId = invId.replace('INV', 'PO');
  const isChecked = document.getElementById('invoice-email-send-toggle').checked;
  if (!isChecked) return; // avoid toggle back simulation unless requested

  try {
    const res = await fetch(`/api/pos/${poId}/send-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userEmail: currentUser.email })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error);
    }

    showToast(`Invoice email dispatched to client destination successfully.`);
    refreshData();
  } catch (err) {
    showToast(`Failed sending email: ${err.message}`, true);
    document.getElementById('invoice-email-send-toggle').checked = false;
  }
}

// ----------------------------------------------------
// UI POPUP COMPONENT TRIGGERS
// ----------------------------------------------------
function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('open');
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('open');
}

function showToast(message, isError = false) {
  els.toastMsg.textContent = message;
  const icon = els.toast.querySelector('.toast-icon');
  
  if (isError) {
    els.toast.style.borderColor = 'var(--accent-crimson)';
    els.toast.style.boxShadow = '0 8px 24px rgba(220, 38, 38, 0.4)';
    icon.textContent = '✕';
    icon.style.color = 'var(--text-danger)';
  } else {
    els.toast.style.borderColor = 'var(--primary)';
    els.toast.style.boxShadow = '0 8px 24px var(--border-glow)';
    icon.textContent = '✓';
    icon.style.color = '#34d399';
  }

  els.toast.classList.remove('hidden');
  setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 4000);
}

// ----------------------------------------------------
// INTERACTIVE CONSTELLATION CANVAS SIMULATION
// ----------------------------------------------------
let bgAnimationId = null;

function initInteractiveBg() {
  const canvas = document.getElementById('interactive-bg-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  let particles = [];
  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  const mouse = {
    x: null,
    y: null,
    radius: 170
  };

  window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });

  window.addEventListener('mouseleave', () => {
    mouse.x = null;
    mouse.y = null;
  });

  class Particle {
    constructor() {
      this.x = Math.random() * width;
      this.y = Math.random() * height;
      this.vx = (Math.random() - 0.5) * 0.7;
      this.vy = (Math.random() - 0.5) * 0.7;
      this.radius = Math.random() * 2 + 1;
      
      const r = Math.random();
      if (r < 0.35) {
        this.color = 'rgba(0, 216, 246, 0.45)'; // cyan
      } else if (r < 0.7) {
        this.color = 'rgba(217, 70, 239, 0.45)'; // magenta
      } else {
        this.color = 'rgba(148, 163, 184, 0.3)';  // warm slate
      }
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;

      if (this.x < 0 || this.x > width) this.vx = -this.vx;
      if (this.y < 0 || this.y > height) this.vy = -this.vy;
    }

    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = this.color;
      ctx.fill();
    }
  }

  const particleCount = Math.min(75, Math.floor((width * height) / 20000));
  particles = [];
  for (let i = 0; i < particleCount; i++) {
    particles.push(new Particle());
  }

  function animate() {
    ctx.clearRect(0, 0, width, height);

    // Draw mouse glow
    if (mouse.x !== null && mouse.y !== null) {
      const gradient = ctx.createRadialGradient(
        mouse.x, mouse.y, 0,
        mouse.x, mouse.y, mouse.radius
      );
      gradient.addColorStop(0, 'rgba(217, 70, 239, 0.08)');
      gradient.addColorStop(0.5, 'rgba(0, 216, 246, 0.03)');
      gradient.addColorStop(1, 'transparent');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, mouse.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Connect particles
    particles.forEach((p, idx) => {
      p.update();
      p.draw();

      if (mouse.x !== null && mouse.y !== null) {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < mouse.radius) {
          const opacity = (1 - dist / mouse.radius) * 0.3;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.strokeStyle = `rgba(0, 216, 246, ${opacity})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      for (let j = idx + 1; j < particles.length; j++) {
        const p2 = particles[j];
        const dx = p.x - p2.x;
        const dy = p.y - p2.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 100) {
          const opacity = (1 - dist / 100) * 0.15;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.strokeStyle = `rgba(148, 163, 184, ${opacity})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    });

    bgAnimationId = requestAnimationFrame(animate);
  }

  animate();
}
