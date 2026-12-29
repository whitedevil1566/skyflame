/**
 * SKYFLAME — Back office.
 * Static admin panel (no build step): products with photos and a reusable
 * photo library, orders, enquiries, settings and backups. Admin sign-in is
 * Supabase Auth only; data syncs to Supabase when online.
 */
(function () {
  'use strict';

  var CFG = window.SKYFLAME_CONFIG;
  var STORE = window.SF_STORE;
  var AUTH = window.SF_AUTH;
  var ART = window.SF_ART;
  var WA = window.SF_WA;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var VIEW_META = {
    overview: { title: 'Overview', kicker: 'Back office' },
    orders: { title: 'Orders', kicker: 'Sales' },
    products: { title: 'Products', kicker: 'Catalogue' },
    enquiries: { title: 'Enquiries', kicker: 'Custom & bulk' },
    settings: { title: 'Settings', kicker: 'Housekeeping' }
  };
  var STATUS_LABELS = { pending: 'Pending', confirmed: 'Confirmed', dispatched: 'Dispatched', completed: 'Completed', cancelled: 'Cancelled' };
  var PAY_LABELS = { unpaid: 'Unpaid', paid: 'Paid' };
  var ENQ_LABELS = { 'new': 'New', contacted: 'Contacted', closed: 'Closed' };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  var state = {
    view: 'overview',
    orders: { q: '', status: 'all', payment: 'all' },
    products: { q: '', category: 'all', status: 'all' },
    enquiries: { q: '', status: 'all' },
    editingProductId: null,
    editingImage: '',
    photoInfo: '',
    photoBusy: false,
    photoLibraryCloud: [],
    photoLibraryItems: [],
    photoLibraryLoading: false,
    photoLibraryError: '',
    photoLibraryLoaded: false,
    manualItems: [],
    openOrderId: null,
    lastFocusBeforeLogin: null,
    heroSlides: []
  };

  var appReady = false;
  var loginBusy = false;
  var confirmResolver = null;
  var overlayStack = [];
  var tick = 0;

  /* =========================================================
     Small helpers
     ========================================================= */

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function icon(name) {
    return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function money(n, withSymbol) {
    if (n === null || typeof n === 'undefined') return 'On request';
    return WA.formatPrice(n, withSymbol);
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function toDate(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }

  function fmtTime(d) {
    var h = d.getHours();
    var m = pad2(d.getMinutes());
    var ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + m + ' ' + ap;
  }

  function fmtDate(iso) {
    var d = toDate(iso);
    if (!d) return '—';
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  function fmtDateTime(iso) {
    var d = toDate(iso);
    if (!d) return '—';
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ', ' + fmtTime(d);
  }

  function fmtShort(iso) {
    var d = toDate(iso);
    if (!d) return '—';
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ', ' + fmtTime(d);
  }

  function timeAgo(iso) {
    var d = toDate(iso);
    if (!d) return '';
    var s = Math.floor((Date.now() - d.getTime()) / 1000);
    if (s < 45) return 'Just now';
    var m = Math.floor(s / 60);
    if (m < 60) return m + ' min ago';
    var h = Math.floor(m / 60);
    if (h < 24) return h + (h === 1 ? ' hr ago' : ' hrs ago');
    var days = Math.floor(h / 24);
    if (days < 7) return days + (days === 1 ? ' day ago' : ' days ago');
    return fmtDate(iso);
  }

  function fmtCountdown(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return Math.floor(sec / 60) + ':' + pad2(sec % 60);
  }

  function stampForFile() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }

  function categoryName(id) {
    var c = CFG.categories.find(function (x) { return x.id === id; });
    return c ? c.name : id;
  }

  function hasPhoto(p) {
    if (!p || typeof p.image !== 'string') return false;
    var img = p.image.trim();
    return img.indexOf('data:image/') === 0 || /^https?:\/\/[^\s"']+$/i.test(img);
  }

  function productThumb(p) {
    return hasPhoto(p) ? '<img src="' + esc(p.image) + '" alt="">' : ART.render(p.art || ART.forCategory(p.category));
  }

  function waNumber(phone) {
    var d = String(phone || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.indexOf('92') === 0) return d;
    if (d.charAt(0) === '0') return '92' + d.slice(1);
    if (d.length === 10 && d.charAt(0) === '3') return '92' + d;
    return d;
  }

  function customerWa(phone, text) {
    var n = waNumber(phone);
    if (!n) return '';
    return 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '');
  }

  function telHref(phone) {
    return 'tel:' + String(phone || '').replace(/[^\d+]/g, '');
  }

  function debounce(fn, wait) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, wait);
    };
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function download(filename, content, mime) {
    try {
      var blob = new Blob([content], { type: (mime || 'text/plain') + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = filename; a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1600);
      return true;
    } catch (e) {
      toast('Download failed in this browser. Try copying instead.', 'error');
      return false;
    }
  }

  function setSync(text, cls) {
    var el = $('#topbar-sync');
    if (!el) return;
    el.innerHTML = '<i aria-hidden="true"></i> ' + esc(text);
    el.classList.remove('is-saving', 'is-error');
    if (cls) el.classList.add(cls);
  }

  /* =========================================================
     Toasts, overlay stack, confirm dialog
     ========================================================= */

  function toast(message, type) {
    var region = $('#admin-toasts');
    if (!region) return;
    var kind = type === 'error' ? 'error' : (type === 'success' ? 'success' : 'info');
    var el = document.createElement('div');
    el.className = 'atoast atoast--' + kind;
    el.innerHTML = icon(kind === 'error' ? 'alert' : 'check') + '<span>' + esc(message) + '</span>';
    region.appendChild(el);
    while (region.children.length > 4) region.removeChild(region.firstChild);
    setTimeout(function () {
      el.classList.add('is-leaving');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, kind === 'error' ? 5200 : 3600);
  }

  function focusables(root) {
    return $$('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root)
      .filter(function (el) { return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0; });
  }

  function openOverlay(el, focusSel) {
    if (!el || overlayStack.some(function (x) { return x.el === el; })) return;
    overlayStack.push({ el: el, last: document.activeElement });
    el.hidden = false;
    document.documentElement.classList.add('overlay-open');
    setTimeout(function () {
      var target = (focusSel && $(focusSel, el)) || el;
      if (target && target.focus) { try { target.focus({ preventScroll: true }); } catch (e) { /* noop */ } }
    }, 40);
  }

  function closeOverlay(el) {
    if (!el) return;
    var idx = -1;
    for (var i = 0; i < overlayStack.length; i++) if (overlayStack[i].el === el) { idx = i; break; }
    if (idx < 0) { el.hidden = true; return; }
    var entry = overlayStack.splice(idx, 1)[0];
    el.hidden = true;
    if (!overlayStack.length) document.documentElement.classList.remove('overlay-open');
    if (entry.last && document.contains(entry.last) && entry.last.focus) {
      try { entry.last.focus({ preventScroll: true }); } catch (e) { /* noop */ }
    }
  }

  function closeTopOverlay() {
    if (overlayStack.length) closeOverlay(overlayStack[overlayStack.length - 1].el);
  }

  function closeAllOverlays() {
    overlayStack.slice().reverse().forEach(function (x) { closeOverlay(x.el); });
  }

  function openConfirm(opts) {
    return new Promise(function (resolve) {
      confirmResolver = resolve;
      $('#confirm-title').textContent = opts.title || 'Are you sure?';
      $('#confirm-text').innerHTML = opts.html || esc(opts.text || '');
      var iconWrap = $('#confirm-icon');
      iconWrap.classList.toggle('is-danger', !!opts.danger);
      iconWrap.innerHTML = icon(opts.icon || 'alert');
      var ok = $('#confirm-ok');
      ok.textContent = opts.okLabel || 'Confirm';
      ok.className = 'btn ' + (opts.danger ? 'btn--danger' : 'btn--ink');
      $('#confirm-cancel').textContent = opts.cancelLabel || 'Cancel';
      openOverlay($('#confirm-modal'), opts.danger ? '#confirm-cancel' : '#confirm-ok');
    });
  }

  function resolveConfirm(value) {
    var modal = $('#confirm-modal');
    if (!modal || modal.hidden) return;
    closeOverlay(modal);
    var r = confirmResolver;
    confirmResolver = null;
    if (r) r(value);
  }

  /* =========================================================
     Authentication & session
     ========================================================= */

  function setLoginBusy(busy) {
    loginBusy = busy;
    var btn = $('#login-submit');
    var label = $('#login-submit-label');
    btn.classList.toggle('is-busy', busy);
    if (busy) { btn.disabled = true; label.textContent = 'Checking…'; }
    else { btn.disabled = false; label.textContent = 'Sign in'; }
  }

  function setLoginError(message, warn) {
    var err = $('#login-error');
    if (!err) return;
    if (!message) { err.hidden = true; err.textContent = ''; err.classList.remove('is-warn'); return; }
    err.hidden = false;
    err.textContent = message;
    err.classList.toggle('is-warn', !!warn);
  }

  function showLogin(message, warn) {
    appReady = false;
    closeAllOverlays();
    $('#admin-app').hidden = true;
    $('#login-screen').hidden = false;
    setLoginError(message || '', warn);
    refreshLockUI(true);
    var user = $('#login-user');
    if (!user.value) setTimeout(function () { if (!appReady) user.focus(); }, 40);
  }

  function refreshLockUI(silent) {
    if (appReady || loginBusy) return;
    var lock = AUTH.lockStatus();
    var btn = $('#login-submit');
    var label = $('#login-submit-label');
    var err = $('#login-error');
    if (lock.locked) {
      btn.disabled = true;
      label.textContent = 'Locked · ' + fmtCountdown(lock.retryAfter);
      if (err.hidden || err.textContent.indexOf('Too many wrong attempts') === 0) {
        err.hidden = false; err.classList.remove('is-warn');
        err.textContent = 'Too many wrong attempts. Sign-in is paused on this device — try again in ' + fmtCountdown(lock.retryAfter) + '.';
      }
    } else {
      var wasLocked = btn.disabled || label.textContent.indexOf('Locked') === 0;
      if (wasLocked) {
        btn.disabled = false;
        label.textContent = 'Sign in';
        if (err.textContent.indexOf('Too many wrong attempts') === 0) setLoginError('');
        if (!silent) toast('Sign-in is available again.', 'info');
      }
    }
  }

  // Sign-in is Supabase Auth only (email + password). Nothing is verified or stored locally.
  async function handleLogin(e) {
    if (e) e.preventDefault();
    if (loginBusy) return;
    var userField = $('#login-user');
    var passField = $('#login-pass');
    var email = userField.value.trim();
    var password = passField.value;
    if (AUTH.lockStatus().locked) { refreshLockUI(true); return; }
    if (!email || !password) {
      setLoginError('Enter both your email address and password.');
      (email ? passField : userField).focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setLoginError('Enter the email address of your admin account (for example, info@skyflame.com).');
      userField.focus();
      return;
    }
    var cloud = window.SF_CLOUD;
    if (!cloud || !cloud.signIn || (cloud.isConfigured && !cloud.isConfigured())) {
      setLoginError('Cloud sign-in is not configured. Check the Supabase URL and key in supabase-config.js.', true);
      return;
    }
    setLoginError('');
    setLoginBusy(true);
    try {
      await cloud.signIn(email, password);
    } catch (cloudErr) {
      setLoginBusy(false);
      passField.value = '';
      passField.focus();
      var failed = AUTH.recordFailure();
      if (failed.locked) { setLoginError(''); refreshLockUI(true); return; }
      var msg = (cloudErr && cloudErr.message) ? cloudErr.message : '';
      if (/invalid login credentials|invalid_credentials|invalid grant/i.test(msg)) {
        var left = failed.attemptsLeft || 1;
        msg = 'Incorrect email or password. ' + (left <= 1 ? '1 attempt left before sign-in pauses for 5 minutes.' : left + ' attempts left.');
      } else if (!msg) {
        msg = 'Could not sign in. Check your internet connection and try again.';
      }
      setLoginError(msg);
      return;
    }
    AUTH.recordSuccess();
    AUTH.grantSession(email);
    setLoginBusy(false);
    $('#login-form').reset();
    passField.type = 'password';
    passField.value = '';
    var toggle = $('#pw-toggle');
    if (toggle) { toggle.setAttribute('aria-pressed', 'false'); toggle.setAttribute('aria-label', 'Show password'); toggle.innerHTML = icon('eye'); }
    enterApp();
    toast('Welcome back — you are signed in for this session.', 'success');
  }

  function updateSessionNote() {
    var note = $('#session-note');
    if (!note || !appReady) return;
    var s = AUTH.getSession();
    if (!s) return;
    var d = new Date(s.expiresAt);
    note.textContent = 'Ends ' + fmtTime(d).replace(' AM', ' am').replace(' PM', ' pm');
    note.title = 'Signed in until ' + fmtDateTime(s.expiresAt);
  }

  function tickSession() {
    if (!appReady) { refreshLockUI(); return; }
    tick++;
    if (!AUTH.isAuthenticated()) {
      appReady = false;
      AUTH.logout();
      closeAllOverlays();
      $('#admin-app').hidden = true;
      $('#login-screen').hidden = false;
      history.replaceState(null, '', location.pathname + location.search);
      showLogin('Your session ended after a period of inactivity. Please sign in again.', true);
      return;
    }
    if (tick % 20 === 0) updateSessionNote();
  }

  async function enterApp() {
    appReady = true;
    $('#login-screen').hidden = true;
    $('#admin-app').hidden = false;
    document.documentElement.classList.remove('overlay-open');
    setViewFromHash();
    renderAll();
    populateSettingsForm();
    renderSecurity();
    updateSessionNote();
    closeNav();
    if (window.SF_CLOUD) {
      setSync('Syncing…', 'is-saving');
      try {
        var res = await STORE.syncCloud();
        renderAll();
        populateSettingsForm();
        stampSync(res && res.ok ? true : false);
        if (res && res.ok) setSync('Synced with cloud');
      } catch(e) { stampSync(false); }
    }
  }

  function signOut(message, warn) {
    AUTH.logout();
    if (window.SF_CLOUD && window.SF_CLOUD.signOut) {
      try { SF_CLOUD.signOut(); } catch (e) { /* ignore */ }
    }
    appReady = false;
    state.openOrderId = null;
    state.editingProductId = null;
    state.editingImage = '';
    state.manualItems = [];
    closeAllOverlays();
    $('#admin-app').hidden = true;
    history.replaceState(null, '', location.pathname + location.search);
    showLogin(message || '', warn);
    if ($('#password-form')) $('#password-form').reset();
  }

  /* =========================================================
     Navigation
     ========================================================= */

  function openNav() {
    $('#admin-app').classList.add('is-nav-open');
    $('#nav-scrim').hidden = false;
    var active = $('.sidenav__item.is-active');
    if (active) active.focus();
  }

  function closeNav() {
    var app = $('#admin-app');
    if (app) app.classList.remove('is-nav-open');
    var scrim = $('#nav-scrim');
    if (scrim) scrim.hidden = true;
  }

  function setView(name, fromHash) {
    if (!VIEW_META[name]) name = 'overview';
    state.view = name;
    $$('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + name; });
    $$('.sidenav__item[data-view]').forEach(function (b) {
      var on = b.getAttribute('data-view') === name;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $('#topbar-title').textContent = VIEW_META[name].title;
    $('#topbar-kicker').textContent = VIEW_META[name].kicker;
    document.title = VIEW_META[name].title + ' — Skyflame Back office';
    if (!fromHash || location.hash !== '#' + name) {
      try { history.replaceState(null, '', '#' + name); } catch (e) { /* file:// */ }
    }
    closeNav();
    if (name === 'settings' && appReady) populateSettingsForm();
    if (!fromHash) window.scrollTo(0, 0);
  }

  function setViewFromHash() {
    var name = String(location.hash || '').replace(/^#\/?/, '');
    setView(VIEW_META[name] ? name : 'overview', true);
    window.scrollTo(0, 0);
  }

  /* =========================================================
     Shared calculations
     ========================================================= */

  function getStats() {
    var products = STORE.getProducts();
    var orders = STORE.getOrders();
    var inquiries = STORE.getInquiries();
    var live = products.filter(function (p) { return p.active; });
    var out = live.filter(function (p) { return !p.quoteOnly && p.stock !== null && p.stock <= 0; });
    var low = live.filter(function (p) { return !p.quoteOnly && p.stock !== null && p.stock > 0 && p.stock <= 5; });
    var byStatus = {};
    Object.keys(STATUS_LABELS).forEach(function (s) { byStatus[s] = 0; });
    var value = 0;
    orders.forEach(function (o) {
      byStatus[o.status] = (byStatus[o.status] || 0) + 1;
      if (o.status !== 'cancelled') value += Number(o.total) || 0;
    });
    var newEnq = inquiries.filter(function (x) { return x.status === 'new'; }).length;
    return {
      products: products, orders: orders, inquiries: inquiries,
      live: live, out: out, low: low, byStatus: byStatus, value: value, newEnq: newEnq
    };
  }

  function updateNavCounts() {
    var stats = getStats();
    var pending = stats.byStatus.pending || 0;
    var bo = $('#badge-orders'), be = $('#badge-enquiries'), cp = $('#count-products');
    if (bo) { bo.hidden = pending === 0; bo.textContent = pending > 99 ? '99+' : String(pending); }
    if (be) { be.hidden = stats.newEnq === 0; be.textContent = stats.newEnq > 99 ? '99+' : String(stats.newEnq); }
    if (cp) cp.textContent = String(stats.products.length);
  }

  /* =========================================================
     Overview
     ========================================================= */

  function greetingForNow() {
    var h = new Date().getHours();
    if (h < 5) return 'Burning the midnight oil.';
    if (h < 12) return 'Good morning.';
    if (h < 17) return 'Good afternoon.';
    return 'Good evening.';
  }

  function statCard(opts) {
    var classes = 'stat' + (opts.tone ? ' stat--' + opts.tone : '') + (opts.alert ? ' stat--alert' : '');
    var attrs = ' type="button"';
    if (opts.view) attrs += ' data-stat-view="' + opts.view + '"';
    if (opts.orderStatus) attrs += ' data-stat-order-status="' + opts.orderStatus + '"';
    if (opts.productStatus) attrs += ' data-stat-product-status="' + opts.productStatus + '"';
    if (opts.enqStatus) attrs += ' data-stat-enq-status="' + opts.enqStatus + '"';
    return '<button class="' + classes + '"' + attrs + '>' +
      '<span class="stat__top"><span class="stat__kicker">' + esc(opts.kicker) + '</span><span class="stat__icon">' + icon(opts.icon) + '</span></span>' +
      '<strong class="stat__value' + (opts.small ? ' stat__value--sm' : '') + '">' + opts.value + '</strong>' +
      '<span class="stat__note">' + opts.note + '</span>' +
    '</button>';
  }

  function renderOverview() {
    var wrap = $('#overview-stats');
    if (!wrap) return;
    var s = getStats();
    var orders = s.orders;
    var nonCancelled = orders.filter(function (o) { return o.status !== 'cancelled'; }).length;
    var attention = s.out.length + s.low.length + s.newEnq;

    var valueText = money(s.value);
    var cards = [
      statCard({
        kicker: 'Order value', icon: 'flame', tone: 'ink',
        value: esc(valueText), small: valueText.length > 11,
        note: '<strong>' + nonCancelled + '</strong> ' + (nonCancelled === 1 ? 'order' : 'orders') + ' not cancelled · ' + s.newEnq + ' new ' + (s.newEnq === 1 ? 'enquiry' : 'enquiries'),
        view: 'orders'
      }),
      statCard({
        kicker: 'Pending orders', icon: 'orders',
        value: String(s.byStatus.pending || 0),
        note: (s.byStatus.confirmed || 0) + ' confirmed · ' + (s.byStatus.dispatched || 0) + ' dispatched · ' + (s.byStatus.completed || 0) + ' completed',
        view: 'orders', orderStatus: 'pending',
        alert: (s.byStatus.pending || 0) > 0
      }),
      statCard({
        kicker: 'Live products', icon: 'box',
        value: String(s.live.length),
        note: 'of ' + s.products.length + ' in catalogue' + (s.products.length - s.live.length > 0 ? ' · ' + (s.products.length - s.live.length) + ' hidden' : ' · all visible'),
        view: 'products'
      }),
      statCard({
        kicker: 'Needs attention', icon: 'alert',
        value: String(attention),
        note: s.out.length + ' sold out · ' + s.low.length + ' low stock · ' + s.newEnq + ' new ' + (s.newEnq === 1 ? 'enquiry' : 'enquiries'),
        view: s.newEnq > 0 && !s.out.length && !s.low.length ? 'enquiries' : 'products',
        productStatus: s.newEnq > 0 && !s.out.length && !s.low.length ? null : 'low',
        enqStatus: 'new',
        alert: attention > 0
      })
    ];
    wrap.innerHTML = cards.join('');

    $('#overview-greeting').textContent = greetingForNow();

    /* Latest orders */
    var ordersWrap = $('#overview-orders');
    if (!orders.length) {
      ordersWrap.innerHTML = '<div class="ov-empty"><strong>No orders yet</strong><p>When a customer sends an order from the storefront it shows up here. You can also record phone orders yourself.</p><button class="btn btn--ink btn--sm" type="button" data-new-order>' + icon('plus') + ' Record a phone order</button></div>';
    } else {
      ordersWrap.innerHTML = orders.slice(0, 5).map(function (o) {
        return '<button class="ov-order" type="button" data-open-order="' + esc(o.id) + '">' +
          '<span class="ov-order__main"><strong>' + esc(o.id) + '</strong><small>' + esc(o.customer.name || 'Customer') + (o.customer.city ? ' · ' + esc(o.customer.city) : '') + ' · ' + timeAgo(o.createdAt) + '</small></span>' +
          '<span class="ov-order__meta"><strong>' + money(o.total) + '</strong><small>' + esc(itemsSummary(o.items)) + '</small></span>' +
          '<span class="pill pill--' + esc(o.status) + '"><i></i>' + esc(STATUS_LABELS[o.status] || o.status) + '</span>' +
        '</button>';
      }).join('');
    }

    /* Needs attention */
    var attnWrap = $('#overview-attention');
    var attn = [];
    s.out.forEach(function (p) {
      attn.push('<button class="attn" type="button" data-attn-product="' + esc(p.id) + '">' +
        '<span class="attn__dot attn__dot--out"></span>' +
        '<span class="attn__copy"><strong>' + esc(p.name) + '</strong><small>Sold out — customers cannot add it to the bag</small></span>' + icon('arrow') + '</button>');
    });
    s.low.forEach(function (p) {
      attn.push('<button class="attn" type="button" data-attn-product="' + esc(p.id) + '">' +
        '<span class="attn__dot"></span>' +
        '<span class="attn__copy"><strong>' + esc(p.name) + '</strong><small>Only ' + p.stock + ' left in stock</small></span>' + icon('arrow') + '</button>');
    });
    s.inquiries.filter(function (x) { return x.status === 'new'; }).slice(0, 3).forEach(function (x) {
      attn.push('<button class="attn" type="button" data-goto="enquiries">' +
        '<span class="attn__dot attn__dot--enq"></span>' +
        '<span class="attn__copy"><strong>New enquiry from ' + esc(x.name || 'a customer') + '</strong><small>' + esc(x.type || 'Custom order') + ' · ' + timeAgo(x.createdAt) + '</small></span>' + icon('arrow') + '</button>');
    });
    if (!s.products.length) {
      attn.push('<button class="attn" type="button" data-new-product><span class="attn__dot attn__dot--out"></span><span class="attn__copy"><strong>Catalogue is empty</strong><small>Add your first appliance to go live</small></span>' + icon('arrow') + '</button>');
    }
    attnWrap.innerHTML = attn.length
      ? attn.slice(0, 6).join('')
      : '<div class="ov-empty"><strong>All quiet</strong><p>Stock levels look healthy and no enquiries are waiting for a reply.</p></div>';

    /* Catalogue snapshot */
    var snapWrap = $('#overview-catalogue');
    if (!s.products.length) {
      snapWrap.innerHTML = '<div class="ov-empty"><strong>Nothing here yet</strong><p>Add a product with a photo, price and details to start selling.</p><button class="btn btn--ink btn--sm" type="button" data-new-product>' + icon('plus') + ' Add product</button></div>';
    } else {
      snapWrap.innerHTML = s.products.slice(0, 5).map(function (p) {
        return '<div class="snap-row">' +
          '<span class="snap-row__thumb" aria-hidden="true">' + productThumb(p) + '</span>' +
          '<span class="snap-row__copy"><strong>' + esc(p.name) + '</strong><small>' + esc(categoryName(p.category)) + '</small></span>' +
          '<span class="snap-row__price' + (p.quoteOnly || !p.active ? ' is-off' : '') + '">' + (p.quoteOnly ? 'Quote only' : money(p.price)) + '</span>' +
          '<span class="snap-row__dot' + (p.active ? '' : ' is-off') + '" title="' + (p.active ? 'Live on storefront' : 'Hidden') + '"></span>' +
        '</div>';
      }).join('') +
      '<div class="snap-foot"><span><strong>' + s.live.length + '</strong> live · <strong>' + (s.products.length - s.live.length) + '</strong> hidden</span><button class="link-btn" type="button" data-goto="products">Open catalogue ' + icon('arrow') + '</button></div>';
    }
  }

  /* =========================================================
     Orders table
     ========================================================= */

  function itemsSummary(items) {
    if (!items || !items.length) return 'No items';
    var first = items[0];
    var label = first.qty + ' × ' + (first.model || first.name);
    if (items.length > 1) label += ' + ' + (items.length - 1) + ' more';
    return label;
  }

  function filteredOrders() {
    var f = state.orders;
    var q = f.q.trim().toLowerCase();
    return STORE.getOrders().filter(function (o) {
      if (f.status !== 'all' && o.status !== f.status) return false;
      if (f.payment !== 'all' && o.paymentStatus !== f.payment) return false;
      if (!q) return true;
      var hay = [o.id, o.customer.name, o.customer.phone, o.customer.city, o.customer.address, o.customer.notes, o.source]
        .concat(o.items.map(function (it) { return it.name + ' ' + it.model; })).join(' ').toLowerCase();
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }

  function renderOrders() {
    var tbody = $('#orders-tbody');
    if (!tbody) return;
    var all = STORE.getOrders();
    var list = filteredOrders();
    var filtered = state.orders.q.trim() !== '' || state.orders.status !== 'all' || state.orders.payment !== 'all';

    $('#orders-count').textContent = filtered
      ? list.length + ' of ' + all.length + ' ' + (all.length === 1 ? 'order' : 'orders')
      : all.length + ' ' + (all.length === 1 ? 'order' : 'orders');

    tbody.innerHTML = list.map(function (o) {
      var more = (o.source === 'manual' ? '<span class="pill pill--manual">Phone</span>' : '');
      return '<tr class="is-clickable" data-open-order="' + esc(o.id) + '">' +
        '<td><button class="o-ref" type="button" data-open-order="' + esc(o.id) + '" aria-label="Open order ' + esc(o.id) + '"><strong>' + esc(o.id) + '</strong><small>' + fmtShort(o.createdAt) + '</small></button></td>' +
        '<td><div class="cust-cell"><strong>' + esc(o.customer.name || '—') + '</strong><small>' + esc(o.customer.phone || '') + (o.customer.city ? ' · ' + esc(o.customer.city) : '') + '</small></div></td>' +
        '<td><div class="items-cell">' + esc(itemsSummary(o.items)) + '</div><div class="order-flags">' + more + '</div></td>' +
        '<td class="ta-right"><span class="order-total">' + money(o.total) + '</span></td>' +
        '<td><span class="pill pill--' + esc(o.paymentStatus) + '"><i></i>' + esc(PAY_LABELS[o.paymentStatus] || o.paymentStatus) + '</span></td>' +
        '<td><span class="pill pill--' + esc(o.status) + '"><i></i>' + esc(STATUS_LABELS[o.status] || o.status) + '</span></td>' +
        '<td class="ta-right"><div class="row-actions"><button class="row-btn" type="button" data-open-order="' + esc(o.id) + '" aria-label="Open order ' + esc(o.id) + '">' + icon('arrow') + '</button></div></td>' +
      '</tr>';
    }).join('');

    var empty = $('#orders-empty');
    var wrap = $('#orders-table-wrap');
    if (!list.length) {
      empty.hidden = false;
      wrap.hidden = true;
      $('#orders-empty-title').textContent = filtered ? 'No matching orders' : 'No orders yet';
      $('#orders-empty-text').textContent = filtered
        ? 'Nothing matches that search and filter combination. Try clearing them to see every order.'
        : 'When a customer sends an order from the storefront, it will show up here. You can also record a phone order yourself.';
      var btn = $('.btn', empty);
      if (btn) btn.hidden = !!filtered;
    } else {
      empty.hidden = true;
      wrap.hidden = false;
    }
  }

  /* =========================================================
     Products table
     ========================================================= */

  function optionsHtml(map, current) {
    return Object.keys(map).map(function (key) {
      return '<option value="' + esc(key) + '"' + (key === current ? ' selected' : '') + '>' + esc(map[key]) + '</option>';
    }).join('');
  }

  function filteredProducts() {
    var f = state.products;
    var q = f.q.trim().toLowerCase();
    return STORE.getProducts().filter(function (p) {
      if (f.category !== 'all' && p.category !== f.category) return false;
      if (f.status === 'active' && !p.active) return false;
      if (f.status === 'hidden' && p.active) return false;
      if (f.status === 'low' && !(p.stock !== null && p.stock !== undefined && p.stock <= 5)) return false;
      if (!q) return true;
      var hay = [p.name, p.model, p.tagline, p.description, p.badge, categoryName(p.category), (p.features || []).join(' ')].join(' ').toLowerCase();
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }

  function renderProducts() {
    var tbody = $('#products-tbody');
    if (!tbody) return;
    var all = STORE.getProducts();
    var list = filteredProducts();
    var filtered = state.products.q.trim() !== '' || state.products.category !== 'all' || state.products.status !== 'all';

    $('#products-count').textContent = filtered
      ? list.length + ' of ' + all.length + ' ' + (all.length === 1 ? 'product' : 'products')
      : all.length + ' ' + (all.length === 1 ? 'product' : 'products');

    var heroId = heroProductId();
    tbody.innerHTML = list.map(function (p) {
      var flags = '';
      var isHero = p.active && p.id === heroId;
      if (!p.active) flags += '<span class="p-flag p-flag--off">Hidden</span>';
      if (isHero) flags += '<span class="p-flag p-flag--hero">Home hero</span>';
      if (p.quoteOnly) flags += '<span class="p-flag">Quote only</span>';
      if (hasPhoto(p)) flags += '<span class="p-flag p-flag--badge">Photo</span>';
      if (p.badge) flags += '<span class="p-flag p-flag--badge">' + esc(p.badge) + '</span>';

      var priceCell;
      if (p.quoteOnly) {
        priceCell = '<span class="cell-note">On request</span><span class="cell-note">Quote only</span>';
      } else {
        priceCell = '<input class="cell-input cell-input--price" type="number" min="0" step="100" inputmode="numeric" value="' + esc(p.price) + '" data-price="' + esc(p.id) + '" aria-label="Price in rupees for ' + esc(p.name) + '" title="Edit price, then press Enter or click away">';
      }

      var sn = stockNoteFor(p.stock);
      var stockNote = '<span class="cell-note' + sn.cls + '" data-stock-note>' + sn.text + '</span>';

      return '<tr data-product-row="' + esc(p.id) + '">' +
        '<td><div class="p-cell">' +
          '<span class="p-thumb" aria-hidden="true">' + productThumb(p) + '</span>' +
          '<div class="p-name"><strong>' + esc(p.name) + '</strong><small>' + esc(p.model || 'No model code') + '</small>' + (flags ? '<span class="p-flags">' + flags + '</span>' : '') + '</div>' +
        '</div></td>' +
        '<td>' + esc(categoryName(p.category)) + '</td>' +
        '<td class="ta-right">' + priceCell + '</td>' +
        '<td><input class="cell-input cell-input--stock" type="number" min="0" step="1" inputmode="numeric" placeholder="∞" value="' + (p.stock === null || p.stock === undefined ? '' : esc(p.stock)) + '" data-stock="' + esc(p.id) + '" aria-label="Stock for ' + esc(p.name) + ' — leave blank for untracked" title="Blank = untracked">' + stockNote + '</td>' +
        '<td class="ta-center"><label class="switch" title="Featured in search"><input type="checkbox" data-featured="' + esc(p.id) + '" aria-label="Feature ' + esc(p.name) + '"' + (p.featured ? ' checked' : '') + '><span class="switch__track"></span></label></td>' +
        '<td class="ta-center"><label class="switch" title="Show on storefront"><input type="checkbox" data-active="' + esc(p.id) + '" aria-label="Show ' + esc(p.name) + ' on storefront"' + (p.active ? ' checked' : '') + '><span class="switch__track"></span></label></td>' +
        '<td class="ta-right"><div class="row-actions">' +
          '<button class="row-btn row-btn--star' + (isHero ? ' is-on' : '') + '" type="button" data-hero="' + esc(p.id) + '" title="' + (isHero ? 'Current home page hero' : 'Use as home page hero') + '" aria-label="' + (isHero ? 'Current home page hero: ' : 'Use as home page hero: ') + esc(p.name) + '" aria-pressed="' + (isHero ? 'true' : 'false') + '">' + icon('star') + '</button>' +
          '<button class="row-btn" type="button" data-duplicate="' + esc(p.id) + '" title="Duplicate product" aria-label="Duplicate ' + esc(p.name) + '">' + icon('copy') + '</button>' +
          '<button class="row-btn" type="button" data-edit="' + esc(p.id) + '" title="Edit product" aria-label="Edit ' + esc(p.name) + '">' + icon('edit') + '</button>' +
          '<button class="row-btn row-btn--danger" type="button" data-delete="' + esc(p.id) + '" title="Delete product" aria-label="Delete ' + esc(p.name) + '">' + icon('trash') + '</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    var empty = $('#products-empty');
    var wrap = $('#products-table-wrap');
    if (!list.length) {
      empty.hidden = false;
      wrap.hidden = true;
      var noneAtAll = all.length === 0;
      $('#products-empty-title').textContent = noneAtAll ? 'No products yet' : 'No products found';
      $('#products-empty-text').textContent = noneAtAll
        ? 'Add your first appliance — a name, price, photo and a few details is all it takes.'
        : 'Try a different search or filter, or add a new appliance to the catalogue.';
    } else {
      empty.hidden = true;
      wrap.hidden = false;
    }
  }

  async function updateProductPrice(id, input) {
    var product = STORE.getProducts().find(function (p) { return p.id === id; });
    if (!product) return;
    var raw = String(input.value).trim();
    var value = Number(raw);
    if (raw === '' || !isFinite(value) || value < 0) {
      input.classList.add('is-invalid');
      toast('Enter a valid price, or open the product and mark it as quote only.', 'error');
      input.value = product.price;
      setTimeout(function () { input.classList.remove('is-invalid'); }, 1400);
      return;
    }
    value = Math.round(value);
    if (value === product.price) { input.value = value; return; }
    try {
      var saved;
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) {
        setSync('Saving to cloud…', 'is-saving');
        saved = await STORE.upsertProductCloud(Object.assign({}, product, { price: value }));
        setSync('Synced with cloud');
      } else {
        saved = STORE.updateProduct(id, { price: value });
      }
      input.value = saved.price;
      stampSync(true);
      updateNavCounts();
      renderOverview();
      toast('Price for ' + product.name + ' updated to ' + money(saved.price) + '.', 'success');
    } catch (err) {
      stampSync(false);
      toast(err && err.message ? err.message : 'Could not update the price.', 'error');
      input.value = product.price;
    }
  }

  function stockNoteFor(value) {
    if (value === null || typeof value === 'undefined' || value > 5) return { cls: '', text: '' };
    if (value <= 0) return { cls: ' cell-note--out', text: 'Sold out' };
    return { cls: ' cell-note--low', text: 'Only ' + value + ' left' };
  }

  async function updateProductStock(id, input) {
    var product = STORE.getProducts().find(function (p) { return p.id === id; });
    if (!product) return;
    var raw = String(input.value).trim();
    var value = null;
    if (raw !== '') {
      var n = Number(raw);
      if (!isFinite(n) || n < 0) {
        input.classList.add('is-invalid');
        toast('Stock must be a whole number of 0 or more — or leave it blank for untracked.', 'error');
        input.value = product.stock === null || product.stock === undefined ? '' : product.stock;
        setTimeout(function () { input.classList.remove('is-invalid'); }, 1400);
        return;
      }
      value = Math.floor(n);
    }
    if (value === product.stock) { input.value = value === null ? '' : value; return; }
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) {
        setSync('Saving to cloud…', 'is-saving');
        await STORE.upsertProductCloud(Object.assign({}, product, { stock: value }));
        setSync('Synced with cloud');
      } else {
        STORE.updateProduct(id, { stock: value });
      }
      input.value = value === null ? '' : value;
      var td = input.closest('td');
      var slot = td ? td.querySelector('[data-stock-note]') : null;
      if (slot) {
        var note = stockNoteFor(value);
        slot.className = 'cell-note' + note.cls;
        slot.textContent = note.text;
      }
      stampSync(true);
      updateNavCounts();
      renderOverview();
      if (value === null) toast('Stock for ' + product.name + ' is now untracked.', 'success');
      else if (value <= 0) toast(product.name + ' is marked sold out.', 'success');
      else toast('Stock for ' + product.name + ' set to ' + value + '.', 'success');
    } catch (err) {
      stampSync(false);
      toast(err && err.message ? err.message : 'Could not update stock.', 'error');
      input.value = product.stock === null || product.stock === undefined ? '' : product.stock;
    }
  }

  async function deleteProductWithConfirm(id) {
    var p = STORE.getProducts().find(function (x) { return x.id === id; });
    if (!p) return;
    var cloudOn = !!(window.SF_CLOUD && window.SF_CLOUD.isEnabled());
    var ok = await openConfirm({
      title: 'Delete this product?',
      html: '<strong>' + esc(p.name) + '</strong> will be removed from the catalogue' + (cloudOn ? ', cloud storage and the storefront' : ' and the storefront') + '. Past orders keep their own copy of the item. Its uploaded photo stays in the photo library until you delete it there. This cannot be undone.',
      okLabel: 'Delete product', danger: true, icon: 'trash'
    });
    if (!ok) return;
    try {
      if (cloudOn) {
        setSync('Deleting from cloud…', 'is-saving');
        await STORE.deleteProductCloud(id);
        setSync('Synced with cloud');
      } else {
        STORE.deleteProduct(id);
      }
      stampSync(true);
      if (state.editingProductId === id) closeDrawer($('#drawer-product'));
      toast('“' + p.name + '” deleted.', 'success');
      renderLists();
    } catch (err) {
      stampSync(false);
      toast(err && err.message ? err.message : 'Could not delete the product.', 'error');
    }
  }

  /* =========================================================
     Enquiries
     ========================================================= */

  function filteredEnquiries() {
    var f = state.enquiries;
    var q = f.q.trim().toLowerCase();
    return STORE.getInquiries().filter(function (x) {
      if (f.status !== 'all' && x.status !== f.status) return false;
      if (!q) return true;
      var hay = [x.id, x.name, x.phone, x.city, x.type, x.message].join(' ').toLowerCase();
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }

  function renderEnquiries() {
    var wrap = $('#enquiries-list');
    if (!wrap) return;
    var all = STORE.getInquiries();
    var list = filteredEnquiries();
    var filtered = state.enquiries.q.trim() !== '' || state.enquiries.status !== 'all';

    $('#enquiries-count').textContent = filtered
      ? list.length + ' of ' + all.length + ' ' + (all.length === 1 ? 'enquiry' : 'enquiries')
      : all.length + ' ' + (all.length === 1 ? 'enquiry' : 'enquiries');

    wrap.innerHTML = list.map(function (x) {
      var waText = 'Assalam-o-Alaikum ' + (x.name || '') + ', this is Skyflame. Thank you for your enquiry about: ' + (x.type || 'a custom appliance') + '. Could we discuss the details?';
      var wa = customerWa(x.phone, waText);
      return '<article class="enq' + (x.status === 'new' ? ' enq--new' : '') + '">' +
        '<div class="enq__main">' +
          '<div class="enq__top"><span class="pill pill--' + esc(x.status) + '"><i></i>' + esc(ENQ_LABELS[x.status] || x.status) + '</span><span class="mono enq__id">' + esc(x.id) + '</span><span class="mono enq__date">' + fmtShort(x.createdAt) + '</span></div>' +
          '<h4 class="enq__type">' + esc(x.type || 'Custom order') + '</h4>' +
          (x.message ? '<p class="enq__msg">' + esc(x.message) + '</p>' : '') +
          '<p class="enq__who"><strong>' + esc(x.name || 'No name') + '</strong>' +
            (x.city ? '<span>· ' + esc(x.city) + '</span>' : '') +
            (x.phone ? '<a href="' + esc(telHref(x.phone)) + '">' + esc(x.phone) + '</a>' : '') +
            '<span>· ' + timeAgo(x.createdAt) + '</span></p>' +
        '</div>' +
        '<div class="enq__side">' +
          '<label class="select-wrap"><span class="sr-only">Status for ' + esc(x.name || 'enquiry') + '</span><select data-enq-status="' + esc(x.id) + '">' + optionsHtml(ENQ_LABELS, x.status) + '</select>' + icon('chevron') + '</label>' +
          '<div class="enq__actions">' +
            (wa ? '<a class="btn btn--wa btn--sm" href="' + esc(wa) + '" target="_blank" rel="noopener">' + icon('wa') + ' WhatsApp</a>' : '') +
            '<button class="btn btn--danger-ghost btn--sm" type="button" data-enq-delete="' + esc(x.id) + '" aria-label="Delete enquiry from ' + esc(x.name || 'customer') + '" title="Delete enquiry">' + icon('trash') + '</button>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');

    var empty = $('#enquiries-empty');
    if (!list.length) {
      empty.hidden = false;
      var noneAtAll = all.length === 0;
      $('#enquiries-empty-title').textContent = noneAtAll ? 'No enquiries yet' : 'No matching enquiries';
      $('#enquiries-empty-text').textContent = noneAtAll
        ? 'Custom quote requests from the storefront will land here so you can follow them up on WhatsApp.'
        : 'Try a different search word or status filter.';
    } else {
      empty.hidden = true;
    }
  }

  /* =========================================================
     Settings, security & data
     ========================================================= */

  // Mirrors the storefront rule: the saved hero product if it is live,
  // otherwise SF-900 when live, then the first featured product, then the first live one.
  function heroProductId() {
    var s = STORE.getSettings();
    var active = STORE.getProducts().filter(function (p) { return p.active; });
    var wanted = s && s.heroProductId;
    if (wanted && active.some(function (p) { return p.id === wanted; })) return wanted;
    if (active.some(function (p) { return p.id === 'sf-900'; })) return 'sf-900';
    var feat = active.find(function (p) { return p.featured; });
    return feat ? feat.id : (active[0] ? active[0].id : '');
  }

  function populateHeroSelect() {
    var sel = $('#set-hero-product');
    if (!sel) return;
    var s = STORE.getSettings();
    var list = STORE.getProducts();
    var active = list.filter(function (p) { return p.active; });
    var wanted = String(s.heroProductId || 'sf-900');
    var html = '';
    if (wanted && !active.some(function (p) { return p.id === wanted; })) {
      var current = list.find(function (p) { return p.id === wanted; });
      if (current) html += '<option value="' + esc(current.id) + '">' + esc(current.name) + ' (hidden - automatic fallback)</option>';
    }
    html += active.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('');
    if (!html) html = '<option value="">No live products - fallback applies</option>';
    sel.innerHTML = html;
    if (wanted && list.some(function (p) { return p.id === wanted; })) sel.value = wanted;
    else if (active.length) sel.value = heroProductId();
  }

  async function setHeroProduct(id) {
    var product = STORE.getProducts().find(function (p) { return p.id === id; });
    if (!product) { toast('That product no longer exists.', 'error'); renderLists(); return; }
    if (!product.active) {
      toast('Make “' + product.name + '” visible on the storefront before setting it as the home hero.', 'error');
      return;
    }
    if (STORE.getSettings().heroProductId === id && heroProductId() === id) {
      toast('“' + product.name + '” is already the home page hero.', 'info');
      return;
    }
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) await STORE.saveSettingsCloud({ heroProductId: id });
      else STORE.saveSettings({ heroProductId: id });
    } catch (err) {
      stampSync(false);
      toast(err && err.message ? err.message : 'Could not update the home page hero.', 'error');
      return;
    }
    stampSync(true);
    renderLists();
    populateHeroSelect();
    toast('“' + product.name + '” is now the home page hero.', 'success');
  }

  function emptyHeroSlide() {
    return { id: 'slide-' + Date.now() + '-' + Math.floor(Math.random() * 1000), kind: 'image', image: '', video: '', title: '', subtitle: '', buttonLabel: '', buttonHref: '', active: true };
  }

  function normalizeHeroSlideDraft(raw) {
    var r = raw || {};
    return {
      id: String(r.id || emptyHeroSlide().id),
      kind: r.video ? 'video' : 'image',
      image: String(r.image || ''),
      video: String(r.video || ''),
      title: String(r.title || ''),
      subtitle: String(r.subtitle || ''),
      buttonLabel: String(r.buttonLabel || ''),
      buttonHref: String(r.buttonHref || ''),
      active: r.active !== false
    };
  }

  function renderHeroSlidesAdmin() {
    var wrap = $('#hero-slides-list');
    if (!wrap) return;
    if (!Array.isArray(state.heroSlides)) state.heroSlides = [];
    if (!state.heroSlides.length) {
      wrap.innerHTML = '<div class="empty empty--card"><div class="empty__icon"><svg class="icon" aria-hidden="true"><use href="#i-upload"/></svg></div><h4>No banner slides yet</h4><p>Add a slide to show an auto-scrolling banner at the top of the home page.</p></div>';
      return;
    }
    wrap.innerHTML = state.heroSlides.map(function (s, i) {
      var preview = s.image
        ? '<img src="' + esc(s.image) + '" alt="Slide preview">'
        : (s.video ? '<video src="' + esc(s.video) + '" muted playsinline preload="metadata"></video>' : '<span>No image</span>');
      return '<article class="hero-slide-card" data-slide-index="' + i + '">' +
        '<div>' +
          '<p class="hero-slide-card__index">Slide ' + (i + 1) + '</p>' +
          '<div class="hero-slide-card__preview">' + preview + '</div>' +
          '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">' +
            '<label class="btn btn--ghost btn--sm" style="cursor:pointer;"><svg class="icon" aria-hidden="true"><use href="#i-upload"/></svg> Upload image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-slide-upload="' + i + '" hidden></label>' +
            (s.image ? '<button class="btn btn--danger-ghost btn--sm" type="button" data-slide-clear-image="' + i + '">Remove image</button>' : '') +
          '</div>' +
        '</div>' +
        '<div class="hero-slide-card__fields">' +
          '<div class="field field--full"><label>Title</label><input type="text" maxlength="90" value="' + esc(s.title) + '" data-slide-field="title" data-slide-index="' + i + '" placeholder="Built for real kitchens"></div>' +
          '<div class="field field--full"><label>Subtitle</label><input type="text" maxlength="180" value="' + esc(s.subtitle) + '" data-slide-field="subtitle" data-slide-index="' + i + '" placeholder="Short supporting line"></div>' +
          '<div class="field"><label>Button label</label><input type="text" maxlength="40" value="' + esc(s.buttonLabel) + '" data-slide-field="buttonLabel" data-slide-index="' + i + '" placeholder="Explore collection"></div>' +
          '<div class="field"><label>Button link</label><input type="text" maxlength="400" value="' + esc(s.buttonHref) + '" data-slide-field="buttonHref" data-slide-index="' + i + '" placeholder="shop.html or https://..."></div>' +
          '<div class="field field--full"><label class="check"><input type="checkbox" data-slide-active="' + i + '"' + (s.active !== false ? ' checked' : '') + '><span class="check__box" aria-hidden="true"><svg class="icon"><use href="#i-check"/></svg></span><span class="check__label">Show this slide on the home page</span></label></div>' +
        '</div>' +
        '<div class="hero-slide-card__actions">' +
          '<button class="row-btn" type="button" data-slide-move="up" data-slide-index="' + i + '" aria-label="Move slide up" title="Move up">↑</button>' +
          '<button class="row-btn" type="button" data-slide-move="down" data-slide-index="' + i + '" aria-label="Move slide down" title="Move down">↓</button>' +
          '<button class="row-btn row-btn--danger" type="button" data-slide-delete="' + i + '" aria-label="Delete slide" title="Delete slide">' + icon('trash') + '</button>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  async function saveHeroSlides() {
    var err = $('#hero-slides-error');
    if (err) { err.hidden = true; err.textContent = ''; }
    var slides = (state.heroSlides || []).map(normalizeHeroSlideDraft).filter(function (s) {
      return s.image || s.video || s.title || s.subtitle || s.buttonLabel || s.buttonHref;
    }).slice(0, 8);
    // upload any data URLs
    for (var i = 0; i < slides.length; i++) {
      if (slides[i].image && slides[i].image.indexOf('data:image/') === 0) {
        if (!window.SF_CLOUD || !SF_CLOUD.isEnabled()) throw new Error('Connect to cloud before uploading banner images.');
        slides[i].image = await SF_CLOUD.uploadImage(slides[i].image, 'banner-' + (i + 1));
      }
    }
    var payload = { heroSlides: slides };
    if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) await STORE.saveSettingsCloud(payload);
    else STORE.saveSettings(payload);
    state.heroSlides = (STORE.getSettings().heroSlides || []).map(normalizeHeroSlideDraft);
    renderHeroSlidesAdmin();
    stampSync(true);
    var saved = $('#hero-slides-saved');
    if (saved) { saved.hidden = false; setTimeout(function () { saved.hidden = true; }, 2200); }
    toast('Home banner slides saved.', 'success');
  }

  function populateSettingsForm() {
    var form = $('#settings-form');
    if (!form) return;
    var s = STORE.getSettings();
    ['announcement', 'whatsapp', 'phoneDisplay', 'email', 'location', 'replyNote', 'heroLabel'].forEach(function (name) {
      if (form.elements[name]) form.elements[name].value = s[name] == null ? '' : s[name];
    });
    populateHeroSelect();
    state.heroSlides = (Array.isArray(s.heroSlides) ? s.heroSlides : []).map(normalizeHeroSlideDraft);
    renderHeroSlidesAdmin();
  }

  async function handleSettingsSubmit(e) {
    e.preventDefault();
    var form = $('#settings-form');
    var err = $('#settings-error');
    if (err) err.hidden = true;
    function fail(msg, field) {
      if (err) { err.textContent = msg; err.hidden = false; }
      else { toast(msg, 'error'); }
      if (field && form.elements[field]) form.elements[field].focus();
    }
    var data = {
      announcement: String(form.elements.announcement.value || '').trim(),
      whatsapp: String(form.elements.whatsapp.value || '').replace(/\D/g, ''),
      phoneDisplay: String(form.elements.phoneDisplay.value || '').trim(),
      email: String(form.elements.email.value || '').trim(),
      location: String(form.elements.location.value || '').trim(),
      replyNote: String(form.elements.replyNote.value || '').trim(),
      heroLabel: String((form.elements.heroLabel && form.elements.heroLabel.value) || '').trim() || 'The house special',
      heroProductId: form.elements.heroProductId ? String(form.elements.heroProductId.value || '').trim() : ''
    };
    if (data.heroProductId && !STORE.getProducts().some(function (p) { return p.id === data.heroProductId; })) {
      return fail('Choose a product for the home page hero.', 'heroProductId');
    }
    if (data.announcement.length < 4) return fail('Add a short announcement line for the top bar.', 'announcement');
    if (data.whatsapp.charAt(0) === '0') return fail('Drop the leading 0 and include the country code — e.g. 923278467464.', 'whatsapp');
    if (data.whatsapp.length < 11 || data.whatsapp.length > 15) {
      return fail('Enter the full WhatsApp number with country code — e.g. 923278467464.', 'whatsapp');
    }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return fail('Enter a valid email address, or leave the field empty.', 'email');
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) await STORE.saveSettingsCloud(data);
      else STORE.saveSettings(data);
    } catch (ex) {
      stampSync(false);
      return fail(ex && ex.message ? ex.message : 'Could not save details.', null);
    }
    stampSync(true);
    populateSettingsForm();
    var saved = $('#settings-saved');
    saved.hidden = false;
    setTimeout(function () { saved.hidden = true; }, 2600);
    toast('Storefront details saved.', 'success');
  }

  function renderSecurity() {
    var notice = $('#cred-notice');
    var text = $('#cred-notice-text');
    if (!notice || !text) return;
    var use = notice.querySelector('use');
    var s = AUTH.getSession();
    var cloud = window.SF_CLOUD;
    notice.classList.remove('notice--ok', 'notice--warn', 'notice--bad');
    if (cloud && cloud.isConfigured && cloud.isConfigured()) {
      notice.classList.add('notice--ok');
      if (use) use.setAttribute('href', '#i-check');
      text.innerHTML = '<strong>Signed in with Supabase.</strong> Account: <code>' + esc((s && s.username) || '') + '</code>. Changing the password below updates it for every device that signs in to this back office.';
    } else {
      notice.classList.add('notice--warn');
      if (use) use.setAttribute('href', '#i-alert');
      text.innerHTML = '<strong>Cloud is offline.</strong> Sign-in and password changes need a connection to Supabase. Check your internet connection and reload.';
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    var form = $('#password-form');
    var err = $('#pw-error');
    err.hidden = true;
    var cur = form.elements.current.value;
    var next = form.elements.next.value;
    var conf = form.elements.confirm.value;
    function fail(msg, field) {
      err.textContent = msg;
      err.hidden = false;
      if (field && form.elements[field]) form.elements[field].focus();
    }
    var session = AUTH.getSession();
    if (!session) return fail('Your session has expired. Sign in again, then change the password.', 'current');
    if (!cur) return fail('Enter your current password.', 'current');
    if (next.length < 8) return fail('Use at least 8 characters for the new password.', 'next');
    if (next.length > 128) return fail('That password is too long.', 'next');
    if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) return fail('Include at least one letter and one number.', 'next');
    if (next !== conf) return fail('The two new passwords do not match.', 'confirm');
    if (next === cur) return fail('The new password must be different from the current one.', 'next');

    var cloud = window.SF_CLOUD;
    if (!cloud || !cloud.updatePassword) return fail('Cloud sign-in is not available right now. Check your internet connection and try again.', 'current');

    var btn = $('#pw-submit');
    btn.classList.add('is-busy');
    btn.disabled = true;
    try {
      await cloud.updatePassword(session.username, cur, next);
    } catch (ex) {
      btn.classList.remove('is-busy');
      btn.disabled = false;
      var m = (ex && ex.message) ? ex.message : 'Could not update the password. Please try again.';
      return fail(m, /current/i.test(m) ? 'current' : 'next');
    }
    btn.classList.remove('is-busy');
    btn.disabled = false;
    form.reset();
    renderSecurity();
    toast('Password updated in Supabase. Use the new password next time you sign in.', 'success');
  }

  /* ---------- backup / export ---------- */

  function exportBackup() {
    var data = STORE.exportAll();
    var json = JSON.stringify(data, null, 2);
    if (download('skyflame-backup-' + stampForFile() + '.json', json, 'application/json')) {
      toast('Backup downloaded — ' + data.products.length + ' products, ' + data.orders.length + ' orders, ' + data.inquiries.length + ' enquiries.', 'success');
    }
  }

  function csvCell(value) {
    var s = value == null ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportOrdersCsv() {
    var orders = STORE.getOrders();
    if (!orders.length) { toast('There are no orders to export yet.', 'info'); return; }
    var head = ['Order', 'Date', 'Status', 'Payment', 'Source', 'Customer', 'Phone', 'City', 'Address', 'Items', 'Total (PKR)', 'Customer note', 'Internal note'];
    var rows = orders.map(function (o) {
      var items = o.items.map(function (it) {
        return it.qty + ' x ' + it.name + ' (' + (it.model || '—') + ') @ ' + it.price;
      }).join('; ');
      return [
        o.id, fmtDateTime(o.createdAt), STATUS_LABELS[o.status] || o.status, PAY_LABELS[o.paymentStatus] || o.paymentStatus,
        o.source === 'manual' ? 'Phone' : 'Website', o.customer.name, String(o.customer.phone || '').replace(/^\+/, ''),
        o.customer.city, o.customer.address, items, o.total, o.customer.notes, o.adminNote
      ].map(csvCell).join(',');
    });
    var csv = '\uFEFF' + head.map(csvCell).join(',') + '\r\n' + rows.join('\r\n') + '\r\n';
    if (download('skyflame-orders-' + stampForFile() + '.csv', csv, 'text/csv')) {
      toast('Orders sheet downloaded (' + orders.length + ' ' + (orders.length === 1 ? 'order' : 'orders') + ').', 'success');
    }
  }

  async function handleImportFile(file) {
    if (!file) return;
    if (file.size > 30 * 1024 * 1024) { toast('That file is too large to be a Skyflame backup.', 'error'); return; }
    var text;
    try { text = await file.text(); }
    catch (e) { toast('Could not read that file. Please try again.', 'error'); return; }
    var data;
    try { data = JSON.parse(text); }
    catch (e) { toast('That file is not valid JSON, so it cannot be restored.', 'error'); return; }
    if (!data || typeof data !== 'object' || Array.isArray(data) || (data.app && data.app !== 'skyflame') || !Array.isArray(data.products)) {
      toast('That file is not a Skyflame backup.', 'error');
      return;
    }
    var imageChars = 0;
    data.products.forEach(function (p) { if (p && typeof p.image === 'string') imageChars += p.image.length; });
    if (imageChars > 1900000) {
      toast('The photos in that backup are too large for browser storage. Remove a few photos and try again.', 'error');
      return;
    }
    var ok = await openConfirm({
      title: 'Restore this backup?',
      html: 'It contains <strong>' + data.products.length + ' ' + (data.products.length === 1 ? 'product' : 'products') + '</strong>' +
        (Array.isArray(data.orders) ? ', <strong>' + data.orders.length + ' ' + (data.orders.length === 1 ? 'order' : 'orders') + '</strong>' : '') +
        (Array.isArray(data.inquiries) ? ' and <strong>' + data.inquiries.length + ' ' + (data.inquiries.length === 1 ? 'enquiry' : 'enquiries') + '</strong>' : '') +
        '. Restoring replaces the products, orders, enquiries and settings currently stored in this browser.',
      okLabel: 'Restore backup'
    });
    if (!ok) return;
    try {
      var res = STORE.importAll(data);
      setSync('Saved locally'); // backup restore only changes this browser's data
      clearFilterState();
      renderLists();
      populateSettingsForm();
      renderSecurity();
      toast('Backup restored — ' + res.products + ' products, ' + res.orders + ' orders, ' + res.inquiries + ' enquiries.', 'success');
    } catch (err) {
      stampSync(false);
      toast(err && err.message ? err.message : 'Could not restore that backup.', 'error');
    }
  }

  async function resetCatalogue() {
    var ok = await openConfirm({
      title: 'Restore the default catalogue?',
      html: 'This brings back the original seed products, prices and illustrations. Orders, enquiries and settings stay untouched. <strong>Any products you added or edited will be replaced.</strong>',
      okLabel: 'Reset catalogue', danger: true, icon: 'alert'
    });
    if (!ok) return;
    try {
      STORE.resetProducts();
      setSync('Saved locally'); // local-only reset; cloud catalogue is unchanged
      clearFilterState('products');
      renderLists();
      toast('Default catalogue restored.', 'success');
    } catch (err) {
      stampSync(false);
      toast(err && err.message ? err.message : 'Could not reset the catalogue.', 'error');
    }
  }

  async function resetEverything() {
    var ok = await openConfirm({
      title: 'Erase all shop data?',
      html: 'This removes <strong>all products, orders, enquiries and settings</strong> from this browser and brings back the empty default catalogue. Orders and enquiries cannot be recovered unless you downloaded a backup. <strong>This cannot be undone.</strong>',
      okLabel: 'Erase everything', danger: true, icon: 'trash'
    });
    if (!ok) return;
    STORE.resetAll();
    setSync('Saved locally'); // local-only erase; cloud data returns on next sync
    state.openOrderId = null;
    state.manualItems = [];
    closeAllOverlays();
    clearFilterState();
    renderLists();
    populateSettingsForm();
    toast('All shop data erased. Default catalogue restored.', 'success');
  }

  /* =========================================================
     Order drawer
     ========================================================= */

  function orderSummaryText(o) {
    var lines = [
      o.id + ' · ' + fmtDateTime(o.createdAt),
      'Customer: ' + o.customer.name + ' · ' + o.customer.phone + (o.customer.city ? ' · ' + o.customer.city : ''),
      'Address: ' + (o.customer.address || '—')
    ];
    if (o.customer.notes) lines.push('Customer note: ' + o.customer.notes);
    lines.push('');
    o.items.forEach(function (it) { lines.push(it.qty + ' × ' + it.name + ' — ' + money(it.price * it.qty)); });
    lines.push('', 'Total: ' + money(o.total), 'Status: ' + (STATUS_LABELS[o.status] || o.status) + ' · Payment: ' + (PAY_LABELS[o.paymentStatus] || o.paymentStatus));
    return lines.join('\n');
  }

  function openOrder(id) {
    var order = STORE.getOrders().find(function (o) { return o.id === id; });
    if (!order) { toast('That order no longer exists.', 'error'); renderAll(); return; }
    state.openOrderId = id;
    renderOrderDrawer(order);
    var ob = $('#order-drawer-body');
    if (ob) ob.scrollTop = 0;
    openOverlay($('#drawer-order'), '#drawer-order .adrawer__panel');
  }

  function renderOrderDrawer(order) {
    var body = $('#order-drawer-body');
    var foot = $('#order-drawer-foot');
    $('#order-drawer-kicker').textContent = (order.source === 'manual' ? 'Phone order' : 'Website order') + ' · ' + fmtDateTime(order.createdAt);
    $('#order-drawer-title').textContent = order.id;

    var c = order.customer;
    var phone = c.phone || '';
    var waText = 'Assalam-o-Alaikum ' + (c.name || '') + ', this is Skyflame about your order ' + order.id + ' (' + itemsSummary(order.items) + ') totalling ' + money(order.total) + '. Could you confirm the delivery details?';
    var waLink = customerWa(phone, waText);

    var timeline = (order.timeline && order.timeline.length ? order.timeline : [{ status: order.status, at: order.createdAt }]).slice().reverse();

    var html = '' +
      '<div class="od-summary">' +
        '<div class="od-status-row">' +
          '<span class="pill pill--' + esc(order.status) + '"><i></i>' + esc(STATUS_LABELS[order.status] || order.status) + '</span>' +
          '<span class="pill pill--' + esc(order.paymentStatus) + '"><i></i>' + esc(PAY_LABELS[order.paymentStatus] || order.paymentStatus) + '</span>' +
          '<span class="pill pill--' + (order.source === 'manual' ? 'manual' : 'website') + '">' + (order.source === 'manual' ? 'Recorded by phone' : 'Website + WhatsApp') + '</span>' +
        '</div>' +
        '<div class="od-selects">' +
          '<label><span class="sr-only">Order status</span><span class="select-wrap"><select data-order-status aria-label="Order status">' + optionsHtml(STATUS_LABELS, order.status) + '</select>' + icon('chevron') + '</span></label>' +
          '<label><span class="sr-only">Payment status</span><span class="select-wrap"><select data-order-payment aria-label="Payment status">' + optionsHtml(PAY_LABELS, order.paymentStatus) + '</select>' + icon('chevron') + '</span></label>' +
        '</div>' +
      '</div>' +

      '<section class="od-block">' +
        '<h3 class="od-block__title">Customer</h3>' +
        '<dl class="od-cust">' +
          '<div><dt>Name</dt><dd>' + esc(c.name || '—') + '</dd></div>' +
          '<div><dt>Phone / WhatsApp</dt><dd>' + (phone ? '<a href="' + esc(telHref(phone)) + '">' + esc(phone) + '</a>' : '—') + '</dd></div>' +
          '<div><dt>City</dt><dd>' + esc(c.city || '—') + '</dd></div>' +
          '<div><dt>Placed</dt><dd>' + fmtDateTime(order.createdAt) + '</dd></div>' +
          '<div class="is-wide"><dt>Delivery address</dt><dd>' + esc(c.address || '—') + '</dd></div>' +
          (c.notes ? '<div class="is-wide"><dt>Customer note</dt><dd>' + esc(c.notes) + '</dd></div>' : '') +
        '</dl>' +
        '<div class="od-contact-actions">' +
          (waLink ? '<a class="btn btn--wa btn--sm" href="' + esc(waLink) + '" target="_blank" rel="noopener">' + icon('wa') + ' WhatsApp customer</a>' : '') +
          (phone ? '<a class="btn btn--ghost btn--sm" href="' + esc(telHref(phone)) + '">' + icon('phone') + ' Call</a>' : '') +
          (phone ? '<button class="btn btn--ghost btn--sm" type="button" data-copy-phone="' + esc(phone) + '">' + icon('copy') + ' Copy number</button>' : '') +
        '</div>' +
      '</section>' +

      '<section class="od-block">' +
        '<h3 class="od-block__title">Items · ' + order.items.length + '</h3>' +
        '<ul class="od-items">' + order.items.map(function (it) {
          return '<li class="od-item"><span class="od-item__name"><strong>' + it.qty + ' × ' + esc(it.name) + '</strong><small>' + esc(it.model || 'Skyflame') + ' · ' + money(it.price) + ' each</small></span><span class="od-item__total">' + money(it.price * it.qty) + '</span></li>';
        }).join('') + '</ul>' +
        '<div class="od-total"><span>Total</span><strong>' + money(order.total) + '</strong></div>' +
      '</section>' +

      '<section class="od-block">' +
        '<h3 class="od-block__title">Internal note</h3>' +
        '<textarea class="od-note" data-order-note maxlength="600" placeholder="Delivery date agreed, payment reference, installation notes…" aria-label="Internal note">' + esc(order.adminNote || '') + '</textarea>' +
        '<div class="od-note-actions"><button class="btn btn--ghost btn--sm" type="button" data-save-note>' + icon('check') + ' Save note</button><span class="form-actions__note mono" data-note-saved hidden>Saved</span></div>' +
      '</section>' +

      '<section class="od-block">' +
        '<h3 class="od-block__title">Timeline</h3>' +
        '<ol class="od-timeline">' + timeline.map(function (t) {
          return '<li><i></i><div><strong>' + esc(STATUS_LABELS[t.status] || t.status) + '</strong><small>' + fmtDateTime(t.at) + '</small></div></li>';
        }).join('') + '</ol>' +
      '</section>' +

      (order.whatsappMessage
        ? '<details class="od-msg"><summary>Original WhatsApp message</summary><pre>' + esc(order.whatsappMessage) + '</pre></details>'
        : '');
    body.innerHTML = html;

    foot.innerHTML =
      '<button class="btn btn--danger-ghost btn--sm" type="button" data-order-delete="' + esc(order.id) + '">' + icon('trash') + ' Delete order</button>' +
      '<span class="adrawer__spacer"></span>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-order-copy>' + icon('copy') + ' Copy summary</button>';
  }

  async function changeOrderField(id, patch, successMsg, focusSel) {
    if (!id) return;
    var updated;
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) {
        var cur = STORE.getOrders().find(function(o){ return o.id===id; });
        if (!cur) { toast('That order no longer exists.', 'error'); renderLists(); return; }
        updated = await STORE.upsertOrderCloud(Object.assign({}, cur, patch, { updatedAt: new Date().toISOString() }));
      } else {
        updated = STORE.updateOrder(id, patch);
      }
    }
    catch (err) { stampSync(false); toast(err && err.message ? err.message : 'Could not update the order.', 'error'); return; }
    if (!updated) { toast('That order no longer exists.', 'error'); renderLists(); return; }
    stampSync(true);
    renderLists();
    toast(successMsg, 'success');
    var drawer = $('#drawer-order');
    if (state.openOrderId === id && drawer && !drawer.hidden) {
      renderOrderDrawer(updated);
      if (focusSel) {
        var el = $(focusSel, drawer);
        if (el) { try { el.focus({ preventScroll: true }); } catch (e) { /* noop */ } }
      }
    }
  }

  async function saveOrderNote() {
    var drawer = $('#drawer-order');
    var id = state.openOrderId;
    if (!id || !drawer) return;
    var ta = $('[data-order-note]', drawer);
    if (!ta) return;
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) { const cur = STORE.getOrders().find(function(o){return o.id===id;}); if(cur) await STORE.upsertOrderCloud(Object.assign({}, cur, { adminNote: ta.value.trim(), updatedAt: new Date().toISOString() })); } else { STORE.updateOrder(id, { adminNote: ta.value.trim() }); }
      stampSync(true);
    } catch (err) {
      stampSync(false);
      toast(err && err.message ? err.message : 'Could not save the note.', 'error');
      return;
    }
    var saved = $('[data-note-saved]', drawer);
    if (saved) {
      saved.hidden = false;
      setTimeout(function () { saved.hidden = true; }, 2400);
    }
    toast('Internal note saved.', 'success');
  }

  async function deleteOrderWithConfirm(id) {
    var order = STORE.getOrders().find(function (o) { return o.id === id; });
    if (!order) return;
    var ok = await openConfirm({
      title: 'Delete this order?',
      html: 'Order <strong>' + esc(id) + '</strong> from ' + esc(order.customer.name || 'this customer') + ' will be removed ' + (cloudLive() ? 'from the cloud and this browser' : 'from this browser') + '. This cannot be undone.',
      okLabel: 'Delete order', danger: true, icon: 'trash'
    });
    if (!ok) return;
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) await STORE.deleteOrderCloud(id); else STORE.deleteOrder(id);
      stampSync(true);
      if (state.openOrderId === id) closeDrawer($('#drawer-order'));
      toast('Order ' + id + ' deleted.', 'success');
      renderLists();
    } catch (err) {
      stampSync(false);
      toast(err && err.message ? err.message : 'Could not delete the order.', 'error');
    }
  }

  /* =========================================================
     Manual order drawer
     ========================================================= */

  function openManualDrawer() {
    var form = $('#manual-form');
    if (!form) return;
    form.reset();
    $('#mo-error').hidden = true;
    state.manualItems = [];
    var select = $('#mo-product');
    var all = STORE.getProducts();
    var priced = all.filter(function (p) { return p.active && !p.quoteOnly && p.price !== null; });
    if (!priced.length) priced = all.filter(function (p) { return !p.quoteOnly && p.price !== null; });
    select.innerHTML = priced.length
      ? priced.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + ' — ' + money(p.price) + '</option>'; }).join('')
      : '<option value="">No priced products in the catalogue</option>';
    $('#mo-qty').value = '1';
    renderManualItems();
    openOverlay($('#drawer-manual'), '#mo-name');
  }

  function renderManualItems() {
    var wrap = $('#mo-items');
    var totalRow = $('#mo-total-row');
    if (!wrap || !totalRow) return;
    if (!state.manualItems.length) {
      wrap.innerHTML = '<p class="mo-empty">No items yet — pick a product above and press Add.</p>';
      totalRow.hidden = true;
      return;
    }
    wrap.innerHTML = state.manualItems.map(function (it, i) {
      return '<div class="mo-item">' +
        '<span class="mo-item__copy"><strong>' + it.qty + ' × ' + esc(it.name) + '</strong><small>' + esc(it.model || 'Skyflame') + ' · ' + money(it.price) + ' each</small></span>' +
        '<span class="mo-item__end"><span>' + money(it.price * it.qty) + '</span><button class="row-btn row-btn--danger" type="button" data-mo-remove="' + i + '" aria-label="Remove ' + esc(it.name) + ' from this order">' + icon('close') + '</button></span>' +
      '</div>';
    }).join('');
    totalRow.hidden = false;
    $('#mo-total').textContent = money(state.manualItems.reduce(function (sum, it) { return sum + it.price * it.qty; }, 0));
  }

  function addManualItem() {
    var err = $('#mo-error');
    err.hidden = true;
    function fail(msg, el) { err.textContent = msg; err.hidden = false; if (el) el.focus(); }
    var select = $('#mo-product');
    var product = STORE.getProducts().find(function (p) { return p.id === select.value; });
    if (!product || product.quoteOnly || product.price === null) {
      return fail('Choose a priced product first — quote-only items can be discussed on WhatsApp instead.', select);
    }
    var qtyInput = $('#mo-qty');
    var qty = Number(qtyInput.value);
    if (!isFinite(qty) || qty < 1 || Math.floor(qty) !== qty || qty > 999) {
      return fail('Quantity must be a whole number between 1 and 999.', qtyInput);
    }
    var existing = state.manualItems.find(function (it) { return it.productId === product.id; });
    if (existing) existing.qty = Math.min(999, existing.qty + qty);
    else state.manualItems.push({ productId: product.id, name: product.name, model: product.model, category: product.category, art: product.art, price: product.price, qty: qty });
    qtyInput.value = '1';
    renderManualItems();
    select.focus();
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    var form = $('#manual-form');
    var err = $('#mo-error');
    err.hidden = true;
    function fail(msg, field) {
      err.textContent = msg;
      err.hidden = false;
      var el = field ? form.elements[field] : null;
      if (el && el.focus) el.focus();
      else { var add = $('#mo-add'); if (add) add.focus(); }
    }
    var name = String(form.elements.name.value || '').trim();
    var phone = String(form.elements.phone.value || '').trim();
    if (name.length < 2) return fail('Enter the customer\'s name.', 'name');
    if (name.length > 80) return fail('Keep the customer name under 80 characters.', 'name');
    var digits = phone.replace(/\D/g, '');
    if (!/^[+\d\s()\-]+$/.test(phone) || digits.length < 10 || digits.length > 15) return fail('Enter a valid phone number, e.g. 03xx xxxxxxx.', 'phone');
    if (!state.manualItems.length) return fail('Add at least one product to the order.', null);
    var city = String(form.elements.city.value || '').trim();
    var address = String(form.elements.address.value || '').trim();
    var notes = String(form.elements.notes.value || '').trim();
    if (address && address.length < 5) return fail('That delivery address looks too short — add house, street and area.', 'address');

    var order = {
      id: STORE.makeOrderId(),
      createdAt: new Date().toISOString(),
      status: form.elements.status.value,
      paymentStatus: form.elements.paymentStatus.value,
      source: 'manual',
      customer: { name: name, phone: phone, city: city, address: address, notes: notes },
      items: state.manualItems.map(function (it) { return Object.assign({}, it); }),
      adminNote: ''
    };
    var saved;
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) saved = await STORE.upsertOrderCloud(Object.assign({}, order, { id: STORE.makeOrderId(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), timeline: [{ status: order.status, at: new Date().toISOString() }] }));
      else saved = STORE.addOrder(order);
    }
    catch (ex) { return fail(ex && ex.message ? ex.message : 'Could not save the order.', null); }
    state.manualItems = [];
    stampSync(true);
    closeOverlay($('#drawer-manual'));
    toast('Order ' + saved.id + ' recorded.', 'success');
    if (state.view !== 'orders' && state.view !== 'overview') setView('orders');
    renderLists();
    openOrder(saved.id);
  }

  /* =========================================================
     Product drawer & photo pipeline
     ========================================================= */

  function blankProduct() {
    return {
      name: '', model: '', category: CFG.categories[0].id, badge: '', tagline: '', description: '',
      price: '', stock: '', quoteOnly: false, active: true, featured: false, warranty: '1 year',
      art: ART.forCategory(CFG.categories[0].id), features: [], specs: [], image: ''
    };
  }

  function openProductDrawer(id) {
    var form = $('#product-form');
    if (!form) return;
    var p = id ? STORE.getProducts().find(function (x) { return x.id === id; }) : null;
    if (id && !p) { toast('That product no longer exists.', 'error'); renderAll(); return; }
    var data = p || blankProduct();

    state.editingProductId = p ? p.id : null;
    state.editingImage = hasPhoto(data) ? data.image : '';
    state.photoInfo = hasPhoto(data) ? 'Photo attached' : '';
    state.photoBusy = false;

    form.reset();
    $('#pf-error').hidden = true;
    $('#pf-photo-error').hidden = true;
    form.elements.name.value = data.name || '';
    form.elements.model.value = data.model || '';
    form.elements.category.value = data.category || CFG.categories[0].id;
    form.elements.category.setAttribute('data-prev', data.category || CFG.categories[0].id);
    form.elements.badge.value = data.badge || '';
    form.elements.tagline.value = data.tagline || '';
    form.elements.description.value = data.description || '';
    form.elements.price.value = (p && !data.quoteOnly && data.price !== null) ? data.price : '';
    form.elements.stock.value = (data.stock === null || typeof data.stock === 'undefined') ? '' : data.stock;
    form.elements.quoteOnly.checked = !!data.quoteOnly;
    form.elements.active.checked = data.active !== false;
    form.elements.featured.checked = !!data.featured;
    form.elements.art.value = data.art || ART.forCategory(data.category);
    form.elements.warranty.value = data.warranty || '';
    form.elements.features.value = (data.features || []).join('\n');
    form.elements.specs.value = (data.specs || []).map(function (s) { return s.label + ': ' + s.value; }).join('\n');
    $('#pf-photo-input').value = '';
    $('#product-drawer-kicker').textContent = p ? 'Catalogue · ' + categoryName(data.category) : 'Catalogue · New product';
    $('#product-drawer-title').textContent = p ? 'Edit product' : 'Add product';
    $('#pf-delete').hidden = !p;
    $('#pf-save').innerHTML = icon('check') + (p ? ' Save changes' : ' Add product');

    syncQuoteState();
    syncPhotoUI();
    updateProductPreview();
    var body = $('#drawer-product .adrawer__body');
    if (body) body.scrollTop = 0;
    openOverlay($('#drawer-product'), '#pf-name');
  }

  function syncQuoteState() {
    var form = $('#product-form');
    if (!form) return;
    var quote = form.elements.quoteOnly.checked;
    var price = form.elements.price;
    price.disabled = quote;
    var field = price.closest('.field');
    if (field) field.classList.toggle('is-disabled', quote);
  }

  function updateProductPreview() {
    var form = $('#product-form');
    if (!form) return;
    var name = form.elements.name.value.trim() || 'New appliance';
    var catId = form.elements.category.value;
    var quote = form.elements.quoteOnly.checked;
    var priceVal = String(form.elements.price.value || '').trim();
    $('#pf-preview-name').textContent = name;
    $('#pf-preview-cat').textContent = categoryName(catId);
    $('#pf-preview-price').textContent = quote
      ? 'Made to order · quote only'
      : (priceVal !== '' && isFinite(Number(priceVal)) && Number(priceVal) >= 0 ? money(Math.round(Number(priceVal))) : 'Price not set');
    var artWrap = $('#pf-preview-art');
    if (state.editingImage) {
      artWrap.classList.add('has-photo');
      artWrap.innerHTML = '<img src="' + esc(state.editingImage) + '" alt="">';
    } else {
      artWrap.classList.remove('has-photo');
      artWrap.innerHTML = ART.render(form.elements.art.value || ART.forCategory(catId));
    }
    $('#product-drawer-kicker').textContent = (state.editingProductId ? 'Catalogue · ' + categoryName(catId) : 'Catalogue · New product');
  }

  function syncPhotoUI() {
    var drop = $('#pf-photo-drop');
    var preview = $('#pf-photo-preview');
    var empty = $('#pf-photo-empty');
    var bar = $('#pf-photo-bar');
    var info = $('#pf-photo-info');
    if (!drop) return;
    drop.classList.toggle('is-busy', state.photoBusy);
    if (state.photoBusy) {
      bar.hidden = false;
      info.textContent = 'Optimising photo…';
      return;
    }
    if (state.editingImage) {
      preview.hidden = false;
      preview.innerHTML = '<img src="' + esc(state.editingImage) + '" alt="Product photo preview">';
      empty.hidden = true;
      bar.hidden = false;
      info.textContent = state.photoInfo || 'Photo attached';
    } else {
      preview.hidden = true;
      preview.innerHTML = '';
      empty.hidden = false;
      bar.hidden = true;
    }
  }

  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\/(jpeg|png|webp)$/i.test(file.type || '')) {
        reject(new Error('Please choose a JPG, PNG or WebP image.'));
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        reject(new Error('That image is larger than 10 MB. Please choose a smaller one.'));
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read that file. Please try again.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('That file does not look like a readable image.')); };
        img.onload = function () {
          try {
            var MAX = 1100;
            var w = img.naturalWidth || img.width;
            var h = img.naturalHeight || img.height;
            if (!w || !h) { reject(new Error('That image has no readable dimensions.')); return; }
            var scale = Math.min(1, MAX / Math.max(w, h));
            var cw = Math.max(1, Math.round(w * scale));
            var ch = Math.max(1, Math.round(h * scale));
            var canvas = document.createElement('canvas');
            canvas.width = cw; canvas.height = ch;
            var ctx = canvas.getContext('2d');
            if (!ctx) { reject(new Error('Your browser could not prepare this image.')); return; }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, cw, ch);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, cw, ch);

            var type = 'image/webp';
            var quality = 0.8;
            var data = canvas.toDataURL(type, quality);
            if (data.indexOf('data:image/webp') !== 0) { type = 'image/jpeg'; data = canvas.toDataURL(type, 0.84); }
            var tries = 0;
            while (data.length > 320000 && tries < 5 && quality > 0.5) {
              tries++;
              quality = Math.max(0.5, quality - 0.08);
              data = canvas.toDataURL(type, quality);
            }
            if (data.length > 520000) {
              // last resort: shrink to 800px and try once more at a modest quality
              var s2 = Math.min(1, 800 / Math.max(w, h));
              cw = Math.max(1, Math.round(w * s2)); ch = Math.max(1, Math.round(h * s2));
              canvas.width = cw; canvas.height = ch;
              ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
              ctx.drawImage(img, 0, 0, cw, ch);
              data = canvas.toDataURL(type, 0.72);
            }
            if (data.length > 760000) { reject(new Error('That photo is too detailed to store. Please try a simpler or smaller image.')); return; }
            resolve({ data: data, width: cw, height: ch, bytes: Math.round(data.length * 0.75) });
          } catch (e) {
            reject(new Error('Could not process that image. Please try another file.'));
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handlePhotoFile(file) {
    if (!file || state.photoBusy) return;
    var err = $('#pf-photo-error');
    err.hidden = true;
    err.textContent = '';
    state.photoBusy = true;
    syncPhotoUI();
    updateProductPreview();
    // let the "optimising" state paint before the canvas work starts
    await new Promise(function (r) { setTimeout(r, 40); });
    try {
      var res = await compressImage(file);
      state.editingImage = res.data;
      state.photoInfo = 'Photo ready · ' + res.width + ' × ' + res.height + ' · ' + Math.max(1, Math.round(res.bytes / 1024)) + ' KB — saved when you press ' + (state.editingProductId ? 'Save changes' : 'Add product');
    } catch (e) {
      err.textContent = e && e.message ? e.message : 'Could not use that image.';
      err.hidden = false;
    }
    state.photoBusy = false;
    var input = $('#pf-photo-input');
    if (input) input.value = '';
    syncPhotoUI();
    updateProductPreview();
  }

  function removePhoto() {
    state.editingImage = '';
    state.photoInfo = '';
    var err = $('#pf-photo-error');
    if (err) { err.hidden = true; err.textContent = ''; }
    var input = $('#pf-photo-input');
    if (input) input.value = '';
    syncPhotoUI();
    updateProductPreview();
  }

  /* ---------- Photo library: reuse already-uploaded photos ---------- */

  function libFormatSize(n) {
    if (!n || !isFinite(n) || n <= 0) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    return (Math.round((n / 1024 / 1024) * 100) / 100) + ' MB';
  }

  function collectPhotoLibrary() {
    var products = [];
    try { products = STORE.getProducts(); } catch (e) { products = []; }
    var map = {};
    function add(url) {
      if (!url || !hasPhoto({ image: url })) return null;
      if (!map[url]) map[url] = { url: url, source: 'product', name: '', size: null, createdAt: '', usedBy: [] };
      return map[url];
    }
    // Photos sitting in the cloud bucket (includes ones no longer linked to a product).
    (state.photoLibraryCloud || []).forEach(function (img) {
      var item = img && img.url ? add(img.url) : null;
      if (!item) return;
      item.source = 'cloud';
      if (img.name) item.name = img.name;
      if (img.size) item.size = img.size;
      if (img.createdAt) item.createdAt = img.createdAt;
    });
    // Photos attached to products (covers local-only data URLs and the offline fallback).
    products.forEach(function (p) {
      if (!hasPhoto(p)) return;
      var item = add(p.image);
      if (item) item.usedBy.push({ id: p.id, name: p.name });
    });
    var list = Object.keys(map).map(function (k) { return map[k]; });
    list.sort(function (a, b) {
      if (a.source !== b.source) return a.source === 'cloud' ? -1 : 1;
      if (a.source === 'cloud') {
        var ta = Date.parse(a.createdAt) || 0, tb = Date.parse(b.createdAt) || 0;
        if (tb !== ta) return tb - ta;
        return String(b.name || '').localeCompare(String(a.name || ''));
      }
      return a.url.length - b.url.length;
    });
    return list;
  }

  function renderPhotoLibrary() {
    var body = $('#photo-library-body');
    if (!body) return;
    var items = collectPhotoLibrary();
    state.photoLibraryItems = items;
    var current = state.editingImage || '';
    var editingId = state.editingProductId;

    var note = $('#photo-library-note');
    if (note) {
      var text = 'Pick a photo that is already uploaded. It gets linked to this product — nothing is uploaded or stored again.';
      if (state.photoLibraryLoading) {
        text = items.length ? 'Refreshing uploaded photos…' : 'Checking the photo library…';
      } else if (state.photoLibraryError) {
        text = state.photoLibraryError;
      }
      note.textContent = text;
      note.classList.toggle('is-error', !!state.photoLibraryError && !state.photoLibraryLoading);
    }
    var count = $('#photo-library-count');
    if (count) count.textContent = items.length ? items.length + (items.length === 1 ? ' photo' : ' photos') : '';

    if (!items.length) {
      body.innerHTML = '<div class="photolib__empty">' +
        '<span class="photolib__empty-icon" aria-hidden="true">' + icon('grid') + '</span>' +
        (state.photoLibraryLoading
          ? '<strong>Loading uploaded photos…</strong><p>Checking your products and cloud storage.</p>'
          : '<strong>No uploaded photos yet</strong><p>Upload a photo to any product once. It will appear here and can then be reused on every other product without uploading it again.</p>') +
        '</div>';
      return;
    }

    body.innerHTML = '<ul class="photolib__grid">' + items.map(function (item, i) {
      var used = item.usedBy || [];
      var isCurrent = current && item.url === current;
      var status;
      if (isCurrent) status = '<span class="photolib__tag is-current">Current photo</span>';
      else if (used.length) status = '<span class="photolib__tag is-used">Used by ' + used.length + (used.length === 1 ? ' product' : ' products') + '</span>';
      else status = '<span class="photolib__tag is-unused">Unused — ready to reuse</span>';
      var names = used.map(function (u) { return u.name + (u.id === editingId ? ' (this product)' : ''); }).join(' · ');
      var metaBits = [];
      var sizeText = libFormatSize(item.size);
      if (sizeText) metaBits.push(sizeText);
      metaBits.push(item.source === 'cloud' ? 'Cloud storage' : 'Product photo');
      return '<li class="photolib__card' + (isCurrent ? ' is-current' : '') + '">' +
        '<div class="photolib__thumb"><img src="' + esc(item.url) + '" alt="" loading="lazy" decoding="async"></div>' +
        '<div class="photolib__meta">' +
          '<div class="photolib__tags">' + status + '</div>' +
          '<p class="photolib__used' + (names ? '' : ' photolib__used--none') + '" title="' + esc(names) + '">' +
            (names ? esc(names) : 'Not linked to any product') +
          '</p>' +
          '<p class="photolib__sub mono">' + esc(metaBits.join(' · ')) + '</p>' +
        '</div>' +
        '<div class="photolib__actions">' +
          '<button class="btn btn--sm ' + (isCurrent ? 'btn--ghost' : 'btn--ink') + ' photolib__use" type="button" data-photo-library-use="' + i + '"' + (isCurrent ? ' disabled' : '') + '>' +
            (isCurrent ? 'In use' : 'Use this photo') +
          '</button>' +
          '<button class="icon-btn photolib__del" type="button" data-photo-library-delete="' + i + '" aria-label="Delete this photo" title="Delete photo">' + icon('trash') + '</button>' +
        '</div>' +
      '</li>';
    }).join('') + '</ul>';
  }

  async function refreshPhotoLibrary() {
    var cloud = window.SF_CLOUD;
    if (!cloud || !cloud.listImages) { renderPhotoLibrary(); return; }
    state.photoLibraryLoading = true;
    state.photoLibraryError = '';
    renderPhotoLibrary();
    try {
      if (cloud.whenReady) { try { await cloud.whenReady(6000); } catch (e) { /* ignore */ } }
      if (cloud.isEnabled && cloud.isEnabled()) {
        var list = await cloud.listImages();
        state.photoLibraryCloud = Array.isArray(list) ? list : [];
        state.photoLibraryLoaded = true;
      }
    } catch (e) {
      state.photoLibraryError = 'Cloud storage list is unavailable right now — showing photos already used by products. ' + (e && e.message ? e.message : '');
    }
    state.photoLibraryLoading = false;
    renderPhotoLibrary();
  }

  function openPhotoLibrary() {
    var modal = $('#photo-library-modal');
    if (!modal) return;
    state.photoLibraryError = '';
    state.photoLibraryLoading = false;
    renderPhotoLibrary();
    openOverlay(modal, '.photolib__use:not([disabled]), [data-photo-library-close]');
    refreshPhotoLibrary();
  }

  function usePhotoFromLibrary(index) {
    var item = (state.photoLibraryItems || [])[index];
    if (!item || !hasPhoto({ image: item.url })) { toast('That photo is no longer available. Refresh the list and try again.', 'error'); return; }
    state.editingImage = item.url;
    state.photoInfo = 'Reused from uploaded photos — no new upload needed';
    var err = $('#pf-photo-error');
    if (err) { err.hidden = true; err.textContent = ''; }
    var input = $('#pf-photo-input');
    if (input) input.value = '';
    closeOverlay($('#photo-library-modal'));
    syncPhotoUI();
    updateProductPreview();
    toast('Photo selected. Press Save to apply it to this product.', 'info');
  }

  async function deleteLibraryPhoto(index) {
    var item = (state.photoLibraryItems || [])[index];
    if (!item) return;
    var cloud = window.SF_CLOUD;
    var cloudOn = !!(cloud && cloud.isEnabled && cloud.isEnabled());
    var isCloud = /^https?:\/\//i.test(item.url);
    var using = [];
    try { using = STORE.getProducts().filter(function (p) { return hasPhoto(p) && p.image === item.url; }); } catch (e) { using = []; }

    var names = using.map(function (p) { return p.name; }).join(', ');
    if (names.length > 140) names = names.slice(0, 137) + '…';
    var ok = await openConfirm({
      title: 'Delete this photo?',
      html: using.length
        ? 'It is used by <strong>' + using.length + ' product' + (using.length === 1 ? '' : 's') + '</strong> (' + esc(names) + '). Deleting removes it from ' + (using.length === 1 ? 'that product' : 'those products') + (isCloud && cloudOn ? ' and from cloud storage' : '') + ' — the product falls back to its illustration. This cannot be undone.'
        : 'It is not linked to any product. It will be permanently removed' + (isCloud && cloudOn ? ' from cloud storage' : ' from this browser') + '. This cannot be undone.',
      okLabel: 'Delete photo',
      danger: true,
      icon: 'trash'
    });
    if (!ok) return;

    try {
      if (isCloud && cloudOn) {
        await cloud.deleteImage(item.path || item.url);
      }
      for (var i = 0; i < using.length; i++) {
        var p = using[i];
        if (cloudOn) {
          await STORE.upsertProductCloud(Object.assign({}, p, { image: '' }));
        } else {
          STORE.updateProduct(p.id, { image: '' });
        }
      }
    } catch (e) {
      toast(e && e.message ? e.message : 'Could not delete that photo. Please try again.', 'error');
      // Reload the list in case part of the change went through.
      refreshPhotoLibrary();
      return;
    }

    state.photoLibraryCloud = (state.photoLibraryCloud || []).filter(function (x) {
      return x.url !== item.url && x.path !== item.path;
    });
    if (state.editingImage === item.url) {
      state.editingImage = '';
      state.photoInfo = '';
      var pErr = $('#pf-photo-error');
      if (pErr) { pErr.hidden = true; pErr.textContent = ''; }
      syncPhotoUI();
    }
    renderPhotoLibrary();
    updateProductPreview();
    toast(isCloud && cloudOn ? 'Photo deleted from the library and cloud storage.' : 'Photo removed from the library.', 'success');
  }

  function parseFeatureLines(text) {
    return String(text || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function parseSpecLines(text) {
    var lines = String(text || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var specs = [];
    var bad = [];
    lines.forEach(function (line, i) {
      var idx = line.search(/[:：]/);
      if (idx < 1) { bad.push(i + 1); return; }
      var label = line.slice(0, idx).trim();
      var value = line.slice(idx + 1).trim();
      if (!label || !value) { bad.push(i + 1); return; }
      specs.push({ label: label, value: value });
    });
    return { specs: specs, bad: bad };
  }

  async function handleProductSubmit(e) {
    e.preventDefault();
    var form = $('#product-form');
    var err = $('#pf-error');
    err.hidden = true;
    function fail(msg, field) {
      err.textContent = msg;
      err.hidden = false;
      if (field && form.elements[field]) {
        var el = form.elements[field];
        if (el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        try { el.focus({ preventScroll: true }); } catch (ex) { el.focus(); }
      } else if (err.scrollIntoView) {
        err.scrollIntoView({ block: 'nearest' });
      }
    }
    if (state.photoBusy) return fail('Hold on — the photo is still being processed.');
    if (!$('#pf-photo-error').hidden) return fail('Fix the photo problem below, or remove the photo, then save.');

    var name = String(form.elements.name.value || '').trim();
    if (name.length < 2) return fail('Enter a product name.', 'name');

    var quoteOnly = form.elements.quoteOnly.checked;
    var price = null;
    if (!quoteOnly) {
      var priceRaw = String(form.elements.price.value || '').trim();
      if (priceRaw === '') return fail('Enter a price in PKR, or tick “Quote only” to hide the price.', 'price');
      price = Number(priceRaw);
      if (!isFinite(price) || price < 0 || price > 100000000) return fail('Enter a valid price between 0 and 100,000,000.', 'price');
      price = Math.round(price);
    }

    var stock = null;
    var stockRaw = String(form.elements.stock.value || '').trim();
    if (stockRaw !== '') {
      stock = Number(stockRaw);
      if (!isFinite(stock) || stock < 0 || stock > 100000) return fail('Stock must be a whole number of 0 or more — or leave it blank for untracked.', 'stock');
      stock = Math.floor(stock);
    }

    var features = parseFeatureLines(form.elements.features.value);
    if (features.length > 10) return fail('Keep key features to 10 lines or fewer (you have ' + features.length + ').', 'features');
    if (features.some(function (f) { return f.length > 100; })) return fail('Each feature line should be 100 characters or fewer.', 'features');

    var parsed = parseSpecLines(form.elements.specs.value);
    if (parsed.bad.length) return fail('Specifications line ' + parsed.bad[0] + ' needs to be written as “Label: Value”.', 'specs');
    if (parsed.specs.some(function (s) { return s.label.length > 40 || s.value.length > 80; })) return fail('Keep spec labels under 40 characters and values under 80.', 'specs');

    // Warranty is per product. The Warranty field is the source of truth; if it is
    // blank but the specs list has a "Warranty:" row, adopt that value. Either way the
    // specs list ends up with exactly one matching Warranty row (so cloud saves keep it).
    var warranty = String(form.elements.warranty.value || '').trim();
    if (warranty.length > 40) return fail('Keep the warranty to 40 characters or fewer (e.g. “1 year”, “6 months”).', 'warranty');
    var specs = parsed.specs.filter(function (s) { return !/warranty/i.test(s.label); });
    if (!warranty) {
      var wRow = parsed.specs.find(function (s) { return /warranty/i.test(s.label); });
      if (wRow && wRow.value) {
        warranty = wRow.value;
        if (warranty.length > 40) return fail('Keep the warranty to 40 characters or fewer (e.g. “1 year”, “6 months”).', 'warranty');
      }
    }
    if (warranty) specs.push({ label: 'Warranty', value: warranty });
    if (specs.length > 12) return fail('Keep specifications to 12 rows or fewer, including the Warranty row (you have ' + specs.length + ').', 'specs');

    var payload = {
      name: name,
      model: String(form.elements.model.value || '').trim(),
      category: form.elements.category.value,
      badge: String(form.elements.badge.value || '').trim(),
      tagline: String(form.elements.tagline.value || '').trim(),
      description: String(form.elements.description.value || '').trim(),
      price: price,
      quoteOnly: quoteOnly,
      stock: stock,
      art: form.elements.art.value,
      features: features,
      specs: specs,
      warranty: warranty,
      featured: form.elements.featured.checked,
      active: form.elements.active.checked,
      image: state.editingImage || ''
    };

    var isNew = !state.editingProductId;
    var saved;
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) {
        if (isNew) {
          var list = STORE.getProducts();
          var base = Object.assign({}, payload, { id: '' });
          // generate id locally
          var seed = (payload.model || payload.name || 'product').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,28) || 'product';
          var id = seed, taken = {}; list.forEach(function(p){ taken[p.id]=true; }); var n=2; while(taken[id]){ id = seed + '-' + n; n++; }
          base.id = id; base.createdAt = new Date().toISOString();
          saved = await STORE.upsertProductCloud(base);
        } else {
          var existing = STORE.getProducts().find(function(p){ return p.id === state.editingProductId; });
          saved = await STORE.upsertProductCloud(Object.assign({}, existing || {}, payload, { id: state.editingProductId, createdAt: (existing && existing.createdAt) || new Date().toISOString() }));
        }
      } else {
        saved = isNew ? STORE.addProduct(payload) : STORE.updateProduct(state.editingProductId, payload);
      }
    } catch (ex) {
      stampSync(false);
      return fail(ex && ex.message ? ex.message : 'Could not save the product. Please try again.');
    }
    stampSync(true);
    state.editingProductId = null;
    state.editingImage = '';
    state.photoInfo = '';
    state.photoBusy = false;
    closeOverlay($('#drawer-product'));
    toast(isNew ? '“' + saved.name + '” added to the catalogue.' : 'Changes to “' + saved.name + '” saved.', 'success');
    if (isNew) {
      clearFilterState('products');
      setView('products');
    }
    renderLists();
  }

  /* =========================================================
     Rendering, filters, cross-tab sync
     ========================================================= */

  function updateTopbarDate() {
    var now = new Date();
    var el = $('#topbar-date');
    if (el) el.textContent = DAYS[now.getDay()].slice(0, 3) + ' · ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + ' ' + now.getFullYear();
  }

  function cloudLive() {
    return !!(window.SF_CLOUD && window.SF_CLOUD.isEnabled && window.SF_CLOUD.isEnabled());
  }

  // Successful saves go to Supabase whenever cloud is active; only fall back to
  // the "Saved locally" label when the cloud client is unavailable (offline).
  function stampSync(ok) {
    if (ok === false) setSync('Not saved', 'is-error');
    else setSync(cloudLive() ? 'Synced with cloud' : 'Saved locally');
  }

  function renderLists() {
    updateNavCounts();
    renderOverview();
    renderOrders();
    renderProducts();
    renderEnquiries();
    populateHeroSelect();
  }

  function renderAll() {
    if (!appReady) return;
    renderLists();
  }

  function syncOrderControls() {
    if ($('#orders-search')) $('#orders-search').value = state.orders.q;
    if ($('#orders-status-filter')) $('#orders-status-filter').value = state.orders.status;
    if ($('#orders-payment-filter')) $('#orders-payment-filter').value = state.orders.payment;
  }

  function syncProductControls() {
    if ($('#products-search')) $('#products-search').value = state.products.q;
    if ($('#products-category-filter')) $('#products-category-filter').value = state.products.category;
    if ($('#products-status-filter')) $('#products-status-filter').value = state.products.status;
  }

  function syncEnquiryControls() {
    if ($('#enquiries-search')) $('#enquiries-search').value = state.enquiries.q;
    if ($('#enquiries-status-filter')) $('#enquiries-status-filter').value = state.enquiries.status;
  }

  function clearFilterState(scope) {
    if (!scope || scope === 'orders') {
      state.orders = { q: '', status: 'all', payment: 'all' };
      syncOrderControls();
    }
    if (!scope || scope === 'products') {
      state.products = { q: '', category: 'all', status: 'all' };
      syncProductControls();
    }
    if (!scope || scope === 'enquiries') {
      state.enquiries = { q: '', status: 'all' };
      syncEnquiryControls();
    }
  }

  function applyStatFilter(btn) {
    var view = btn.getAttribute('data-stat-view');
    if (view === 'orders') {
      state.orders = { q: '', status: btn.getAttribute('data-stat-order-status') || 'all', payment: 'all' };
      syncOrderControls();
    } else if (view === 'products') {
      state.products = { q: '', category: 'all', status: btn.getAttribute('data-stat-product-status') || 'all' };
      syncProductControls();
    } else if (view === 'enquiries') {
      state.enquiries = { q: '', status: btn.getAttribute('data-stat-enq-status') || 'all' };
      syncEnquiryControls();
    }
    setView(view);
  }

  var syncRenderTimer = null;

  function handleExternalSync() {
    if (!appReady) return;
    clearTimeout(syncRenderTimer);
    syncRenderTimer = setTimeout(function () {
      if (!appReady) return;
      renderLists();
      if (state.view === 'settings' && !$('#view-settings').hidden) {
        var active = document.activeElement;
        var inSettings = active && active.closest && active.closest('#settings-form');
        if (!inSettings) populateSettingsForm();
      }
      renderSecurity();
      var dOrder = $('#drawer-order');
      if (dOrder && !dOrder.hidden && state.openOrderId) {
        var fresh = STORE.getOrders().find(function (o) { return o.id === state.openOrderId; });
        if (fresh) renderOrderDrawer(fresh); else closeDrawer(dOrder);
      }
      setSync('Updated from another tab');
      setTimeout(function () { if (appReady) stampSync(true); }, 2600);
    }, 140);
  }

  async function duplicateProductAction(id) {
    var copy = null;
    try {
      copy = STORE.duplicateProduct(id);
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) {
        setSync('Saving copy to cloud…', 'is-saving');
        try {
          copy = await STORE.upsertProductCloud(copy);
        } catch (cloudErr) {
          // Don't leave a copy that only exists in this browser.
          try { STORE.deleteProduct(copy.id); } catch (e2) { /* ignore */ }
          throw cloudErr;
        }
        setSync('Synced with cloud');
      }
      stampSync(true);
      clearFilterState('products');
      renderLists();
      toast('“' + copy.name + '” added at the top — open it to change the name, price or photo.', 'success');
    } catch (err) {
      stampSync(false);
      toast(err && err.message ? err.message : 'Could not duplicate that product.', 'error');
    }
  }

  async function toggleProductFlag(id, field, checked, input) {
    var product = STORE.getProducts().find(function (p) { return p.id === id; });
    if (!product) return;
    var patch = {};
    patch[field] = !!checked;
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) {
        setSync('Saving to cloud…', 'is-saving');
        await STORE.upsertProductCloud(Object.assign({}, product, patch));
        setSync('Synced with cloud');
      } else {
        STORE.updateProduct(id, patch);
      }
      stampSync(true);
      renderLists();
      var attr = field === 'active' ? 'data-active' : 'data-featured';
      var again = document.querySelector('input[' + attr + '="' + id + '"]');
      if (again) { try { again.focus({ preventScroll: true }); } catch (e) { /* noop */ } }
      if (field === 'active') toast(checked ? product.name + ' is now live on the storefront.' : product.name + ' is hidden from the storefront.', 'success');
      else toast(checked ? product.name + ' is marked as featured.' : product.name + ' is no longer featured.', 'success');
    } catch (err) {
      stampSync(false);
      input.checked = !!product[field];
      toast(err && err.message ? err.message : 'Could not update the product.', 'error');
    }
  }

  function copyOpenOrderSummary() {
    var order = STORE.getOrders().find(function (o) { return o.id === state.openOrderId; });
    if (!order) return;
    copyText(orderSummaryText(order)).then(function (ok) {
      toast(ok ? 'Order summary copied to the clipboard.' : 'Could not copy — select the text manually instead.', ok ? 'success' : 'error');
    });
  }

  function copyPhoneAction(phone) {
    copyText(phone).then(function (ok) {
      toast(ok ? 'Phone number copied.' : 'Could not copy — select the number manually.', ok ? 'success' : 'error');
    });
  }

  async function deleteEnquiryWithConfirm(id) {
    var enq = STORE.getInquiries().find(function (x) { return x.id === id; });
    if (!enq) return;
    var ok = await openConfirm({
      title: 'Delete this enquiry?',
      html: 'The enquiry from <strong>' + esc(enq.name || 'this customer') + '</strong> will be removed ' + (cloudLive() ? 'from the cloud and this browser' : 'from this browser') + '. This cannot be undone.',
      okLabel: 'Delete enquiry', danger: true, icon: 'trash'
    });
    if (!ok) return;
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) await STORE.deleteInquiryCloud(id); else STORE.deleteInquiry(id);
      stampSync(true);
      toast('Enquiry deleted.', 'success');
      renderLists();
    } catch (err) {
      stampSync(false);
      toast(err && err.message ? err.message : 'Could not delete the enquiry.', 'error');
    }
  }

  function togglePassword() {
    var field = $('#login-pass');
    var btn = $('#pw-toggle');
    if (!field || !btn) return;
    var show = field.type === 'password';
    field.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', show ? 'true' : 'false');
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    btn.innerHTML = icon(show ? 'eye-off' : 'eye');
    field.focus();
  }

  function closeDrawer(el) {
    if (!el) return;
    if (el.id === 'drawer-order') {
      var orderId = state.openOrderId;
      state.openOrderId = null;
      closeOverlay(el);
      if (orderId) {
        var refBtn = document.querySelector('#orders-tbody .o-ref[data-open-order="' + orderId + '"]');
        if (refBtn && (refBtn.offsetWidth || refBtn.getClientRects().length)) {
          try { refBtn.focus({ preventScroll: true }); } catch (e) { /* noop */ }
        }
      }
      return;
    }
    if (el.id === 'drawer-product') {
      state.editingProductId = null;
      state.editingImage = '';
      state.photoInfo = '';
      state.photoBusy = false;
    }
    closeOverlay(el);
  }

  /* =========================================================
     Event handlers
     ========================================================= */

  function onDocumentClick(e) {
    var t = e.target;
    if (!(t instanceof Element)) return;

    if (t.closest('#hero-slide-add')) { state.heroSlides.push(emptyHeroSlide()); renderHeroSlidesAdmin(); return; }
    if (t.closest('#hero-slides-save')) {
      t.closest('#hero-slides-save').disabled = true;
      saveHeroSlides().catch(function(e){ var err=$('#hero-slides-error'); if(err){err.textContent=(e&&e.message)||'Could not save banner slides.'; err.hidden=false;} toast((e&&e.message)||'Could not save banner slides.','error'); }).finally(function(){ var b=$('#hero-slides-save'); if(b) b.disabled=false; });
      return;
    }
    var slideDel = t.closest('[data-slide-delete]');
    if (slideDel) { var di = Number(slideDel.getAttribute('data-slide-delete')); if (state.heroSlides[di]) { state.heroSlides.splice(di,1); renderHeroSlidesAdmin(); } return; }
    var slideClr = t.closest('[data-slide-clear-image]');
    if (slideClr) { var ci = Number(slideClr.getAttribute('data-slide-clear-image')); if (state.heroSlides[ci]) { state.heroSlides[ci].image=''; renderHeroSlidesAdmin(); } return; }
    var slideMove = t.closest('[data-slide-move]');
    if (slideMove) {
      var mi = Number(slideMove.getAttribute('data-slide-index')); var dir = slideMove.getAttribute('data-slide-move');
      var ni = dir === 'up' ? mi - 1 : mi + 1;
      if (state.heroSlides[mi] && state.heroSlides[ni]) { var tmp = state.heroSlides[mi]; state.heroSlides[mi]=state.heroSlides[ni]; state.heroSlides[ni]=tmp; renderHeroSlidesAdmin(); }
      return;
    }
    if (t.closest('[data-confirm-cancel]')) { resolveConfirm(false); return; }
    if (t.closest('#confirm-ok')) { resolveConfirm(true); return; }
    if (t.closest('[data-photo-library-close]')) { closeOverlay($('#photo-library-modal')); return; }

    var viewBtn = t.closest('.sidenav__item[data-view]');
    if (viewBtn) { if (appReady) setView(viewBtn.getAttribute('data-view')); return; }

    if (t.closest('#nav-open')) { openNav(); return; }
    if (t.closest('#nav-close') || t.closest('#nav-scrim')) { closeNav(); return; }
    if (t.closest('#logout-btn')) { signOut(); toast('Signed out. See you soon.', 'info'); return; }
    if (t.closest('#pw-toggle')) { togglePassword(); return; }

    var goto = t.closest('[data-goto]');
    if (goto) { if (appReady) setView(goto.getAttribute('data-goto')); return; }

    var closeBtn = t.closest('[data-close-drawer]');
    if (closeBtn) { var dr = closeBtn.closest('.adrawer'); if (dr) closeDrawer(dr); return; }

    if (!appReady) return;

    var stat = t.closest('[data-stat-view]');
    if (stat) { applyStatFilter(stat); return; }

    if (t.closest('[data-new-product]')) { openProductDrawer(null); return; }
    if (t.closest('[data-new-order]')) { openManualDrawer(); return; }

    var attn = t.closest('[data-attn-product]');
    if (attn) { openProductDrawer(attn.getAttribute('data-attn-product')); return; }

    var heroBtn = t.closest('[data-hero]');
    if (heroBtn) { setHeroProduct(heroBtn.getAttribute('data-hero')); return; }

    var edit = t.closest('[data-edit]');
    if (edit) { openProductDrawer(edit.getAttribute('data-edit')); return; }

    var dup = t.closest('[data-duplicate]');
    if (dup) { duplicateProductAction(dup.getAttribute('data-duplicate')); return; }

    var del = t.closest('[data-delete]');
    if (del) { deleteProductWithConfirm(del.getAttribute('data-delete')); return; }

    var openOrd = t.closest('[data-open-order]');
    if (openOrd) { openOrder(openOrd.getAttribute('data-open-order')); return; }

    var delOrd = t.closest('[data-order-delete]');
    if (delOrd) { deleteOrderWithConfirm(delOrd.getAttribute('data-order-delete')); return; }

    if (t.closest('[data-order-copy]')) { copyOpenOrderSummary(); return; }

    var copyPhone = t.closest('[data-copy-phone]');
    if (copyPhone) { copyPhoneAction(copyPhone.getAttribute('data-copy-phone')); return; }

    if (t.closest('[data-save-note]')) { saveOrderNote(); return; }

    var moRemove = t.closest('[data-mo-remove]');
    if (moRemove) {
      var idx = Number(moRemove.getAttribute('data-mo-remove'));
      if (idx >= 0 && idx < state.manualItems.length) {
        state.manualItems.splice(idx, 1);
        renderManualItems();
      }
      return;
    }
    if (t.closest('#mo-add')) { addManualItem(); return; }

    var enqDel = t.closest('[data-enq-delete]');
    if (enqDel) { deleteEnquiryWithConfirm(enqDel.getAttribute('data-enq-delete')); return; }

    if (t.closest('#pf-photo-library')) { openPhotoLibrary(); return; }
    if (t.closest('#photo-library-refresh')) { refreshPhotoLibrary(); return; }
    var libUse = t.closest('[data-photo-library-use]');
    if (libUse) { usePhotoFromLibrary(Number(libUse.getAttribute('data-photo-library-use'))); return; }
    var libDel = t.closest('[data-photo-library-delete]');
    if (libDel) { deleteLibraryPhoto(Number(libDel.getAttribute('data-photo-library-delete'))); return; }

    if (t.closest('#pf-delete')) {
      if (state.editingProductId) deleteProductWithConfirm(state.editingProductId);
      return;
    }
    if (t.closest('#pf-photo-remove')) { removePhoto(); return; }

    var drop = t.closest('#pf-photo-drop');
    if (drop) {
      if (!t.closest('label, button, input')) {
        $('#pf-photo-input').click();
      }
      return;
    }

    if (t.closest('#orders-export') || t.closest('#export-csv')) { exportOrdersCsv(); return; }
    if (t.closest('#export-json')) { exportBackup(); return; }
    if (t.closest('#import-btn')) { $('#import-file').click(); return; }
    if (t.closest('#reset-products')) { resetCatalogue(); return; }
    if (t.closest('#reset-all')) { resetEverything(); return; }
  }

  function onDocumentInput(e) {
    var t = e.target;
    if (t && t.matches('[data-slide-field]')) {
      var i = Number(t.getAttribute('data-slide-index'));
      var f = t.getAttribute('data-slide-field');
      if (state.heroSlides[i]) { state.heroSlides[i][f] = t.value; }
      return;
    }
    if (!(t instanceof Element)) return;
    if (t.closest('#product-form')) {
      if (t.id === 'pf-category' || t.id === 'pf-art') return; // handled on change
      updateProductPreview();
    }
    if (t.closest('#login-form') && !loginBusy) {
      var err = $('#login-error');
      if (err && !err.hidden) {
        var msg = err.textContent || '';
        if (msg.indexOf('Too many wrong attempts') !== 0) setLoginError('');
      }
    }
  }

  async function onDocumentChange(e) {
    var t = e.target;
    if (t && t.matches('[data-slide-active]')) {
      var i = Number(t.getAttribute('data-slide-active'));
      if (state.heroSlides[i]) state.heroSlides[i].active = !!t.checked;
      return;
    }
    if (t && t.matches('[data-slide-upload]')) {
      var idx = Number(t.getAttribute('data-slide-upload'));
      var file = t.files && t.files[0];
      if (!file || !state.heroSlides[idx]) return;
      try {
        var res = await compressImage(file);
        state.heroSlides[idx].image = res.data;
        renderHeroSlidesAdmin();
        toast('Banner image ready (' + Math.max(1, Math.round((res.bytes||0)/1024)) + ' KB). Click "Save banner slides" to publish it.', 'info');
      } catch (err) {
        toast((err && err.message) || 'Could not read that image.', 'error');
      }
      t.value = '';
      return;
    }
    var t = e.target;
    if (!(t instanceof Element)) return;

    if (t.id === 'pf-photo-input') {
      var f = t.files && t.files[0];
      if (f) handlePhotoFile(f);
      return;
    }
    if (t.id === 'import-file') {
      var imp = t.files && t.files[0];
      t.value = '';
      if (imp) handleImportFile(imp);
      return;
    }
    if (!appReady) return;

    if (t.matches('input[data-price]')) { updateProductPrice(t.getAttribute('data-price'), t); return; }
    if (t.matches('input[data-stock]')) { updateProductStock(t.getAttribute('data-stock'), t); return; }
    if (t.matches('input[data-featured]')) { toggleProductFlag(t.getAttribute('data-featured'), 'featured', t.checked, t); return; }
    if (t.matches('input[data-active]')) { toggleProductFlag(t.getAttribute('data-active'), 'active', t.checked, t); return; }

    if (t.matches('select[data-order-status]')) {
      var statusLabel = STATUS_LABELS[t.value] || t.value;
      changeOrderField(state.openOrderId, { status: t.value }, 'Order marked as ' + statusLabel.toLowerCase() + '.', 'select[data-order-status]');
      return;
    }
    if (t.matches('select[data-order-payment]')) {
      changeOrderField(state.openOrderId, { paymentStatus: t.value }, t.value === 'paid' ? 'Payment marked as received.' : 'Payment marked as unpaid.', 'select[data-order-payment]');
      return;
    }
    if (t.matches('select[data-enq-status]')) {
      var eid = t.getAttribute('data-enq-status');
      try {
        if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) {
          var cur = STORE.getInquiries().find(function(x){ return x.id === eid; });
          if (!cur) { toast('That enquiry no longer exists.', 'error'); renderLists(); return; }
          await STORE.upsertInquiryCloud(Object.assign({}, cur, { status: t.value }));
        } else {
          var updated = STORE.updateInquiry(eid, { status: t.value });
          if (!updated) { toast('That enquiry no longer exists.', 'error'); renderLists(); return; }
        }
      } catch(err) { stampSync(false); toast(err && err.message ? err.message : 'Could not update enquiry.', 'error'); return; }
      stampSync(true);
      toast('Enquiry marked as ' + (ENQ_LABELS[t.value] || t.value).toLowerCase() + '.', 'success');
      renderLists();
      var again = document.querySelector('select[data-enq-status="' + eid + '"]');
      if (again) { try { again.focus({ preventScroll: true }); } catch (e2) { /* noop */ } }
      return;
    }

    if (t.id === 'pf-category' && t.closest('#product-form')) {
      var form = $('#product-form');
      var prev = t.getAttribute('data-prev') || '';
      var artSel = form.elements.art;
      var nextDefault = ART.forCategory(t.value);
      if (!prev || artSel.value === ART.forCategory(prev) || !artSel.value) artSel.value = nextDefault;
      t.setAttribute('data-prev', t.value);
      updateProductPreview();
      return;
    }
    if (t.id === 'pf-art' && t.closest('#product-form')) { updateProductPreview(); return; }
    if (t.id === 'pf-quote' && t.closest('#product-form')) { syncQuoteState(); updateProductPreview(); return; }
    if ((t.id === 'pf-active' || t.id === 'pf-featured') && t.closest('#product-form')) { updateProductPreview(); return; }
  }

  function onKeydown(e) {
    var top = overlayStack.length ? overlayStack[overlayStack.length - 1].el : null;

    if (e.key === 'Escape') {
      if (top) {
        e.preventDefault();
        if (top.id === 'confirm-modal') resolveConfirm(false);
        else closeDrawer(top);
      } else if ($('#admin-app').classList.contains('is-nav-open')) {
        closeNav();
      }
      return;
    }

    if (e.key === 'Tab' && top) {
      var list = focusables(top);
      if (!list.length) { e.preventDefault(); if (top.focus) top.focus(); return; }
      var first = list[0], last = list[list.length - 1];
      var active = document.activeElement;
      if (e.shiftKey && (active === first || !top.contains(active))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (active === last || !top.contains(active))) { e.preventDefault(); first.focus(); }
      return;
    }

    if (e.key === 'Enter' && e.target && e.target.matches) {
      if (e.target.matches('input[data-price], input[data-stock]')) {
        e.preventDefault();
        e.target.blur();
        return;
      }
      if (e.target.id === 'mo-qty' || e.target.id === 'mo-product') {
        e.preventDefault();
        addManualItem();
        return;
      }
    }
  }

  var lastTouch = 0;
  function noteActivity() {
    if (!appReady) return;
    var now = Date.now();
    if (now - lastTouch > 8000) {
      lastTouch = now;
      AUTH.touchSession();
    }
  }

  function bindPhotoDrop() {
    var drop = $('#pf-photo-drop');
    if (!drop) return;
    ['dragenter', 'dragover'].forEach(function (type) {
      drop.addEventListener(type, function (e) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        if (!state.photoBusy) drop.classList.add('is-drag');
      });
    });
    drop.addEventListener('dragleave', function (e) {
      if (!e.relatedTarget || !drop.contains(e.relatedTarget)) drop.classList.remove('is-drag');
    });
    drop.addEventListener('drop', function (e) {
      e.preventDefault();
      drop.classList.remove('is-drag');
      var files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) handlePhotoFile(files[0]);
    });
  }

  function bindFilterControls() {
    function on(sel, evt, fn) {
      var field = $(sel);
      if (!field) return;
      field.addEventListener(evt, function () { fn(String(field.value || '')); });
    }
    on('#orders-search', 'input', function (v) { state.orders.q = v; renderOrders(); });
    on('#orders-status-filter', 'change', function (v) { state.orders.status = v; renderOrders(); });
    on('#orders-payment-filter', 'change', function (v) { state.orders.payment = v; renderOrders(); });

    on('#products-search', 'input', function (v) { state.products.q = v; renderProducts(); });
    on('#products-category-filter', 'change', function (v) { state.products.category = v; renderProducts(); });
    on('#products-status-filter', 'change', function (v) { state.products.status = v; renderProducts(); });

    on('#enquiries-search', 'input', function (v) { state.enquiries.q = v; renderEnquiries(); });
    on('#enquiries-status-filter', 'change', function (v) { state.enquiries.status = v; renderEnquiries(); });
  }

  function bindEvents() {
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('input', onDocumentInput);
    document.addEventListener('change', onDocumentChange);
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('pointerdown', noteActivity, { passive: true });
    document.addEventListener('keydown', noteActivity, { passive: true });

    var loginForm = $('#login-form');
    if (loginForm) loginForm.addEventListener('submit', handleLogin);
    var settingsForm = $('#settings-form');
    if (settingsForm) settingsForm.addEventListener('submit', handleSettingsSubmit);
    var passwordForm = $('#password-form');
    if (passwordForm) passwordForm.addEventListener('submit', handlePasswordSubmit);
    var productForm = $('#product-form');
    if (productForm) productForm.addEventListener('submit', handleProductSubmit);
    var manualForm = $('#manual-form');
    if (manualForm) manualForm.addEventListener('submit', handleManualSubmit);

    bindPhotoDrop();
    bindFilterControls();

    window.addEventListener('hashchange', function () { if (appReady) setViewFromHash(); });
    document.addEventListener('visibilitychange', function () { if (appReady && !document.hidden) tickSession(); });

    STORE.on('sync', handleExternalSync);

    window.addEventListener('dragover', function (e) { var d = $('#drawer-product'); if (d && !d.hidden) e.preventDefault(); });
    window.addEventListener('drop', function (e) { var d = $('#drawer-product'); if (d && !d.hidden) e.preventDefault(); });
  }

  /* =========================================================
     Boot
     ========================================================= */

  function populateStaticSelects() {
    var cat = $('#pf-category');
    if (cat) cat.innerHTML = CFG.categories.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('');
    var art = $('#pf-art');
    if (art) art.innerHTML = (ART.options || []).map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.label) + '</option>'; }).join('');
    var filter = $('#products-category-filter');
    if (filter) filter.innerHTML = '<option value="all">All categories</option>' + CFG.categories.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('');
  }

  async function init() {
    updateTopbarDate();
    populateStaticSelects();
    bindEvents();
    if (window.SF_CLOUD && window.SF_CLOUD.isConfigured && window.SF_CLOUD.isConfigured()) {
      setSync('Connecting cloud…', 'is-saving');
      try {
        var res = await STORE.syncCloud();
        stampSync(res && res.ok ? true : false);
        if (res && res.ok) setSync('Synced with cloud');
      } catch(e) { stampSync(false); }
    }
    if (AUTH.isAuthenticated()) {
      enterApp();
    } else {
      showLogin();
      if (!STORE.storageAvailable()) {
        setLoginError('This browser is blocking local storage, so the back office cannot keep changes. Allow site data (or open the site over http/https) and try again.', true);
      }
    }
    setInterval(tickSession, 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
