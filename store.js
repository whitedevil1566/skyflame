/**
 * SKYFLAME — Data layer.
 * No database, no build step. Everything is kept in localStorage under
 * versioned keys, with cross-tab sync, validation and JSON backup/restore.
 */
(function () {
  'use strict';

  var CFG = window.SKYFLAME_CONFIG;
  var PFX = CFG.storagePrefix;
  var KEYS = {
    products: PFX + 'products',
    orders: PFX + 'orders',
    inquiries: PFX + 'inquiries',
    settings: PFX + 'settings'
  };
  var CATEGORY_IDS = CFG.categories.map(function (c) { return c.id; });
  var ART_IDS = (window.SF_ART ? window.SF_ART.options : []).map(function (a) { return a.id; });
  var listeners = {};
  var channel = null;

  try {
    if ('BroadcastChannel' in window) channel = new BroadcastChannel('skyflame-sync');
  } catch (e) { channel = null; }

  /* ---------- utilities ---------- */

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function str(value, max) {
    var out = value == null ? '' : String(value);
    out = out.trim();
    return max ? out.slice(0, max) : out;
  }

  function num(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('Skyflame: could not save to localStorage.', e);
      return false;
    }
  }

  function on(event, fn) {
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(fn);
    return function () {
      listeners[event] = (listeners[event] || []).filter(function (f) { return f !== fn; });
    };
  }

  function emit(event, payload) {
    (listeners[event] || []).slice().forEach(function (fn) {
      try { fn(payload); } catch (e) { console.error(e); }
    });
    (listeners['*'] || []).slice().forEach(function (fn) {
      try { fn(event, payload); } catch (e) { console.error(e); }
    });
  }

  function announce(event) {
    if (channel) {
      try { channel.postMessage({ event: event, at: Date.now() }); } catch (e) { /* noop */ }
    }
  }

  function emitAll() {
    emit('products', getProducts());
    emit('orders', getOrders());
    emit('inquiries', getInquiries());
    emit('settings', getSettings());
  }

  if (channel) {
    channel.addEventListener('message', function (ev) {
      var data = ev.data || {};
      if (data.event) emit(data.event, null);
      emit('sync', data.event || null);
    });
  }

  window.addEventListener('storage', function (ev) {
    if (!ev.key) return;
    if (ev.key === KEYS.products) emit('products', getProducts());
    else if (ev.key === KEYS.orders) emit('orders', getOrders());
    else if (ev.key === KEYS.inquiries) emit('inquiries', getInquiries());
    else if (ev.key === KEYS.settings) emit('settings', getSettings());
  });

  function slugify(value) {
    return str(value, 60).toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'product';
  }

  function randomCode(length, alphabet) {
    var chars = alphabet || 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var out = '';
    var arr = null;
    try {
      arr = new Uint32Array(length);
      crypto.getRandomValues(arr);
    } catch (e) { arr = null; }
    for (var i = 0; i < length; i++) {
      var r = arr ? arr[i] : Math.floor(Math.random() * 4294967296);
      out += chars.charAt(r % chars.length);
    }
    return out;
  }

  /* ---------- products ---------- */

  function normalizeProduct(raw) {
    var r = raw || {};
    var category = CATEGORY_IDS.indexOf(r.category) >= 0 ? r.category : 'cooking-range';
    var quoteOnly = !!r.quoteOnly || r.price === null || typeof r.price === 'undefined' || r.price === '';
    var price = quoteOnly ? null : Math.max(0, Math.round(num(r.price, 0)));
    var stock = (r.stock === null || typeof r.stock === 'undefined' || r.stock === '') ? null : Math.max(0, Math.floor(num(r.stock, 0)));
    var art = ART_IDS.indexOf(r.art) >= 0 ? r.art : (window.SF_ART ? window.SF_ART.forCategory(category) : 'oven-60');
    // Optional product photo: data URL (local) or https URL (Supabase storage).
    var image = '';
    if (typeof r.image === 'string') {
      var img = r.image.trim();
      if (img.length <= 2200000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img)) image = img;
      else if (img.length <= 2000 && /^https?:\/\/[^\s"']+$/i.test(img)) image = img;
    }
    var features = Array.isArray(r.features) ? r.features.map(function (f) { return str(f, 100); }).filter(Boolean).slice(0, 10) : [];
    var specs = Array.isArray(r.specs) ? r.specs.map(function (s) {
      if (typeof s === 'string') return { label: str(s, 40), value: '' };
      return { label: str(s && s.label, 40), value: str(s && s.value, 80) };
    }).filter(function (s) { return s.label && s.value; }).slice(0, 12) : [];

    // Warranty is per product. Older records only carry it as a "Warranty" spec row,
    // so fall back to that; when set, keep the spec row in sync so cloud storage
    // (which has no dedicated warranty column) round-trips the value.
    var specWarranty = '';
    specs.forEach(function (s) { if (!specWarranty && /warranty/i.test(s.label)) specWarranty = s.value; });
    var warranty = str(r.warranty, 40) || specWarranty || '';
    if (warranty) {
      var hasWarrantyRow = false;
      specs = specs.map(function (s) {
        if (/warranty/i.test(s.label)) { hasWarrantyRow = true; return { label: 'Warranty', value: warranty }; }
        return s;
      });
      if (!hasWarrantyRow && specs.length < 12) specs.push({ label: 'Warranty', value: warranty });
    }

    return {
      id: str(r.id, 60).replace(/[^a-zA-Z0-9_-]/g, '') || ('p-' + randomCode(6).toLowerCase()),
      model: str(r.model, 24).toUpperCase(),
      name: str(r.name, 90),
      category: category,
      tagline: str(r.tagline, 160),
      description: str(r.description, 1600),
      price: price,
      quoteOnly: quoteOnly,
      stock: stock,
      art: art,
      image: image,
      badge: str(r.badge, 20),
      features: features,
      specs: specs,
      warranty: warranty,
      featured: !!r.featured,
      active: r.active !== false,
      createdAt: str(r.createdAt, 40) || new Date().toISOString()
    };
  }

  function getProducts() {
    var saved = read(KEYS.products, null);
    if (!Array.isArray(saved)) {
      return clone(window.SKYFLAME_DEFAULT_PRODUCTS).map(normalizeProduct);
    }
    return saved.map(normalizeProduct);
  }

  function saveProducts(list) {
    var normalized = (Array.isArray(list) ? list : []).map(normalizeProduct);
    if (!write(KEYS.products, normalized)) {
      throw new Error('Browser storage is full, so the change was not saved. Remove an unused photo or old product, then try again.');
    }
    emit('products', normalized);
    announce('products');
    return normalized;
  }

  function createProductId(input, existing) {
    var seed = slugify(input.model || input.name || 'product');
    if (seed.length > 28) seed = seed.slice(0, 28).replace(/-+$/g, '');
    var id = seed;
    var taken = {};
    (existing || []).forEach(function (p) { taken[p.id] = true; });
    var n = 2;
    while (taken[id]) { id = seed + '-' + n; n++; }
    return id;
  }

  function addProduct(data) {
    var list = getProducts();
    var p = normalizeProduct(data);
    if (!p.name) throw new Error('Product name is required.');
    if (!p.quoteOnly && (p.price === null || p.price < 0)) throw new Error('Enter a valid price or mark the product as quote-only.');
    p.id = createProductId(p, list);
    p.createdAt = new Date().toISOString();
    list.unshift(p);
    saveProducts(list);
    return p;
  }

  function updateProduct(id, patch) {
    var list = getProducts();
    var index = list.findIndex(function (p) { return p.id === id; });
    if (index < 0) throw new Error('Product not found.');
    var merged = Object.assign({}, list[index], patch, { id: id, createdAt: list[index].createdAt });
    if (patch && patch.features === undefined) merged.features = list[index].features;
    if (patch && patch.specs === undefined) merged.specs = list[index].specs;
    var p = normalizeProduct(merged);
    if (!p.name) throw new Error('Product name is required.');
    list[index] = p;
    saveProducts(list);
    return p;
  }

  function deleteProduct(id) {
    var list = getProducts();
    var next = list.filter(function (p) { return p.id !== id; });
    if (next.length === list.length) return false;
    saveProducts(next);
    return true;
  }

  function duplicateProduct(id) {
    var list = getProducts();
    var source = list.find(function (p) { return p.id === id; });
    if (!source) throw new Error('Product not found.');
    var copy = normalizeProduct(Object.assign({}, source, {
      id: '',
      name: source.name + ' (Copy)',
      badge: '',
      featured: false,
      createdAt: new Date().toISOString()
    }));
    copy.id = createProductId(copy, list);
    list.unshift(copy);
    saveProducts(list);
    return copy;
  }

  function resetProducts() {
    var fresh = clone(window.SKYFLAME_DEFAULT_PRODUCTS).map(normalizeProduct);
    saveProducts(fresh);
    return fresh;
  }

  /* ---------- orders ---------- */

  function makeOrderId(date) {
    var d = date ? new Date(date) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    var y = String(d.getFullYear()).slice(-2);
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    var existing = {};
    getOrders().forEach(function (o) { existing[o.id] = true; });
    var id = '';
    do {
      id = 'SF-' + y + m + day + '-' + randomCode(4);
    } while (existing[id]);
    return id;
  }

  function normalizeItem(item) {
    return {
      productId: str(item && item.productId, 60),
      name: str(item && item.name, 100),
      model: str(item && item.model, 24),
      category: str(item && item.category, 40),
      art: str(item && item.art, 30),
      price: Math.max(0, num(item && item.price, 0)),
      qty: Math.max(1, Math.floor(num(item && item.qty, 1)))
    };
  }

  function normalizeOrder(raw) {
    var r = raw || {};
    var customer = r.customer || {};
    var items = (Array.isArray(r.items) ? r.items : []).map(normalizeItem).filter(function (it) { return it.name && it.qty > 0; });
    var subtotal = items.reduce(function (sum, it) { return sum + it.price * it.qty; }, 0);
    var status = ['pending', 'confirmed', 'dispatched', 'completed', 'cancelled'].indexOf(r.status) >= 0 ? r.status : 'pending';
    var paymentStatus = ['unpaid', 'paid'].indexOf(r.paymentStatus) >= 0 ? r.paymentStatus : 'unpaid';
    var timeline = Array.isArray(r.timeline) ? r.timeline.map(function (t) {
      return { status: str(t && t.status, 20) || 'pending', at: str(t && t.at, 40) || new Date().toISOString() };
    }) : [];
    if (!timeline.length) timeline.push({ status: status, at: str(r.createdAt, 40) || new Date().toISOString() });
    return {
      id: str(r.id, 40),
      createdAt: str(r.createdAt, 40) || new Date().toISOString(),
      updatedAt: str(r.updatedAt, 40) || str(r.createdAt, 40) || new Date().toISOString(),
      status: status,
      paymentStatus: paymentStatus,
      source: r.source === 'manual' ? 'manual' : 'website',
      customer: {
        name: str(customer.name, 80),
        phone: str(customer.phone, 30),
        city: str(customer.city, 60),
        address: str(customer.address, 260),
        notes: str(customer.notes, 500)
      },
      items: items,
      subtotal: subtotal,
      total: subtotal,
      adminNote: str(r.adminNote, 600),
      whatsappMessage: str(r.whatsappMessage, 4000),
      timeline: timeline
    };
  }

  function getOrders() {
    var saved = read(KEYS.orders, []);
    if (!Array.isArray(saved)) return [];
    return saved.map(normalizeOrder).sort(function (a, b) {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  function saveOrders(list) {
    var normalized = (Array.isArray(list) ? list : []).map(normalizeOrder);
    write(KEYS.orders, normalized);
    emit('orders', getOrders());
    announce('orders');
    return normalized;
  }

  function addOrder(order) {
    var list = read(KEYS.orders, []);
    if (!Array.isArray(list)) list = [];
    var record = normalizeOrder(order);
    if (!record.id) record.id = makeOrderId(record.createdAt);
    if (!record.items.length) throw new Error('An order needs at least one item.');
    if (!record.customer.name) throw new Error('Customer name is required.');
    if (!record.customer.phone) throw new Error('Customer phone is required.');
    record.createdAt = str(order && order.createdAt, 40) || new Date().toISOString();
    record.updatedAt = record.createdAt;
    record.status = (order && order.status) || 'pending';
    record.paymentStatus = (order && order.paymentStatus) || 'unpaid';
    record.source = (order && order.source) || 'website';
    record.timeline = [{ status: record.status, at: record.createdAt }];
    list.unshift(record);
    write(KEYS.orders, list);
    emit('orders', getOrders());
    announce('orders');
    return record;
  }

  function updateOrder(id, patch) {
    var list = getOrders();
    var index = list.findIndex(function (o) { return o.id === id; });
    if (index < 0) return null;
    var current = list[index];
    var next = normalizeOrder(Object.assign({}, current, patch, {
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString()
    }));
    // Preserve items and totals unless the caller explicitly changes them.
    if (!patch || patch.items === undefined) {
      next.items = current.items;
      next.subtotal = current.subtotal;
      next.total = current.total;
    }
    if (patch && patch.status && patch.status !== current.status) {
      next.timeline = current.timeline.concat([{ status: next.status, at: new Date().toISOString() }]);
    } else {
      next.timeline = current.timeline;
    }
    list[index] = next;
    write(KEYS.orders, list);
    emit('orders', getOrders());
    announce('orders');
    return next;
  }

  function deleteOrder(id) {
    var list = getOrders();
    var next = list.filter(function (o) { return o.id !== id; });
    if (next.length === list.length) return false;
    write(KEYS.orders, next);
    emit('orders', getOrders());
    announce('orders');
    return true;
  }

  /* ---------- inquiries (custom quote requests) ---------- */

  function normalizeInquiry(raw) {
    var r = raw || {};
    return {
      id: str(r.id, 40) || ('INQ-' + randomCode(6)),
      createdAt: str(r.createdAt, 40) || new Date().toISOString(),
      status: ['new', 'contacted', 'closed'].indexOf(r.status) >= 0 ? r.status : 'new',
      name: str(r.name, 80),
      phone: str(r.phone, 30),
      city: str(r.city, 60),
      type: str(r.type, 60) || 'Custom order',
      message: str(r.message, 1000),
      source: str(r.source, 30) || 'website'
    };
  }

  function getInquiries() {
    var saved = read(KEYS.inquiries, []);
    if (!Array.isArray(saved)) return [];
    return saved.map(normalizeInquiry).sort(function (a, b) {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  function addInquiry(data) {
    var list = read(KEYS.inquiries, []);
    if (!Array.isArray(list)) list = [];
    var record = normalizeInquiry(data);
    if (!record.name) throw new Error('Name is required.');
    if (!record.phone) throw new Error('Phone number is required.');
    record.createdAt = new Date().toISOString();
    list.unshift(record);
    write(KEYS.inquiries, list);
    emit('inquiries', getInquiries());
    announce('inquiries');
    return record;
  }

  function updateInquiry(id, patch) {
    var list = getInquiries();
    var index = list.findIndex(function (x) { return x.id === id; });
    if (index < 0) return null;
    var merged = normalizeInquiry(Object.assign({}, list[index], patch, { id: id, createdAt: list[index].createdAt }));
    list[index] = merged;
    write(KEYS.inquiries, list);
    emit('inquiries', getInquiries());
    announce('inquiries');
    return merged;
  }

  function deleteInquiry(id) {
    var list = getInquiries();
    var next = list.filter(function (x) { return x.id !== id; });
    if (next.length === list.length) return false;
    write(KEYS.inquiries, next);
    emit('inquiries', getInquiries());
    announce('inquiries');
    return true;
  }

  /* ---------- settings ---------- */

  function normalizeSlide(raw, index) {
    var r = raw && typeof raw === 'object' ? raw : {};
    var image = str(r.image, 1200);
    var video = str(r.video, 1200);
    var title = str(r.title, 90);
    var subtitle = str(r.subtitle, 180);
    var buttonLabel = str(r.buttonLabel, 40);
    var buttonHref = str(r.buttonHref, 400);
    if (buttonHref && !/^(https?:\/\/|\/|\.\/|\.\.\/|#|mailto:|tel:|shop\.html|product\.html|contact\.html|index\.html)/i.test(buttonHref)) buttonHref = '';
    var kind = video ? 'video' : 'image';
    var active = r.active === false ? false : true;
    var id = str(r.id, 80) || ('slide-' + (index + 1));
    if (!image && !video && !title && !subtitle) return null;
    return { id: id, kind: kind, image: image, video: video, title: title, subtitle: subtitle, buttonLabel: buttonLabel, buttonHref: buttonHref, active: active };
  }

  function normalizeHeroSlides(raw) {
    var list = Array.isArray(raw) ? raw : [];
    return list.map(normalizeSlide).filter(Boolean).slice(0, 8);
  }

  function normalizeSettings(raw) {
    var r = raw || {};
    var base = CFG.defaultSettings;
    var whatsapp = str(r.whatsapp, 20).replace(/[^\d]/g, '');
    if (whatsapp.length < 10) whatsapp = base.whatsapp;
    var phoneDisplay = str(r.phoneDisplay, 30) || base.phoneDisplay;
    var email = str(r.email, 100) || base.email;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) email = base.email;
    return {
      announcement: str(r.announcement, 180) || base.announcement,
      whatsapp: whatsapp,
      phoneDisplay: phoneDisplay,
      email: email,
      location: str(r.location, 80) || base.location,
      replyNote: str(r.replyNote, 180) || base.replyNote,
      heroProductId: str(r.heroProductId, 80) || base.heroProductId || 'sf-900',
      heroLabel: str(r.heroLabel, 60) || base.heroLabel || 'The house special',
      heroSlides: normalizeHeroSlides(r.heroSlides)
    };
  }

  function getSettings() {
    var saved = read(KEYS.settings, null);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return normalizeSettings({});
    return normalizeSettings(saved);
  }

  function saveSettings(patch) {
    var merged = normalizeSettings(Object.assign({}, getSettings(), patch || {}));
    write(KEYS.settings, merged);
    emit('settings', merged);
    announce('settings');
    return merged;
  }

  /* ---------- backup / restore ---------- */

  function exportAll() {
    return {
      app: 'skyflame',
      version: 2,
      exportedAt: new Date().toISOString(),
      products: getProducts(),
      orders: getOrders(),
      inquiries: getInquiries(),
      settings: getSettings()
    };
  }

  function importAll(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('That file is not a Skyflame backup.');
    if (data.app && data.app !== 'skyflame') throw new Error('That file is not a Skyflame backup.');
    if (!Array.isArray(data.products)) throw new Error('Backup is missing the product list.');

    var seen = {};
    var products = data.products.map(function (p) {
      var np = normalizeProduct(p);
      if (!np.name) throw new Error('A product in this backup has no name.');
      if (seen[np.id]) np.id = createProductId(np, Object.keys(seen).map(function (id) { return { id: id }; }));
      seen[np.id] = true;
      return np;
    }).filter(function (p) { return p.name; });

    var orders = Array.isArray(data.orders) ? data.orders.map(normalizeOrder).filter(function (o) { return o.items.length && o.customer.name; }) : [];
    var inquiries = Array.isArray(data.inquiries) ? data.inquiries.map(normalizeInquiry).filter(function (x) { return x.name || x.phone; }) : [];
    var settings = data.settings && typeof data.settings === 'object' ? normalizeSettings(data.settings) : getSettings();

    write(KEYS.products, products);
    write(KEYS.orders, orders);
    write(KEYS.inquiries, inquiries);
    write(KEYS.settings, settings);
    emitAll();
    announce('products'); announce('orders'); announce('inquiries'); announce('settings');
    return {
      products: products.length,
      orders: orders.length,
      inquiries: inquiries.length
    };
  }

  function resetAll() {
    [KEYS.products, KEYS.orders, KEYS.inquiries, KEYS.settings].forEach(function (key) {
      try { localStorage.removeItem(key); } catch (e) { /* noop */ }
    });
    emitAll();
    announce('products'); announce('orders'); announce('inquiries'); announce('settings');
  }

  function storageAvailable() {
    try {
      var k = PFX + 'test';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }


  async function syncCloud() {
    var cloud = window.SF_CLOUD;
    if (!cloud) return { ok:false, reason:'disabled' };
    if (cloud.whenReady) { try { await cloud.whenReady(7000); } catch (e) { /* keep going */ } }
    if (!cloud.isEnabled()) return { ok:false, reason:'disabled' };
    var result = { ok:true };
    try {
      var products = await cloud.fetchProducts();
      if (Array.isArray(products) && products.length) { write(KEYS.products, products.map(normalizeProduct)); emit('products', getProducts()); }
      else if (Array.isArray(products) && products.length === 0) {
        var local = getProducts();
        for (var i=0;i<local.length;i++) { try { await cloud.upsertProduct(local[i]); } catch(e) {} }
      }
    } catch(e) { result.productsError = e.message; }
    try { var settings = await cloud.fetchSettings(); if (settings) { write(KEYS.settings, normalizeSettings(settings)); emit('settings', getSettings()); } }
    catch(e) { result.settingsError = e.message; }

    // Orders and enquiries are private to the admin account (Supabase RLS).
    // Storefront visitors only sync products/settings; the back office (signed
    // in with Supabase Auth) pulls and merges orders/enquiries AND pushes any
    // local-only records up to the cloud.
    var session = null;
    try { session = cloud.getSession ? await cloud.getSession() : null; } catch(e) { session = null; }
    if (session && session.user) {
      try {
        var orders = await cloud.fetchOrders();
        if (Array.isArray(orders)) {
          var localOrders = getOrders();
          var byId = {};
          orders.map(normalizeOrder).forEach(function(o){ byId[o.id]=o; });
          for (var oi=0; oi<localOrders.length; oi++) {
            if (!byId[localOrders[oi].id]) {
              byId[localOrders[oi].id] = localOrders[oi];
              try { await cloud.upsertOrder(localOrders[oi]); } catch(pe) { /* keep local */ }
            }
          }
          var mergedOrders = Object.keys(byId).map(function(k){ return byId[k]; }).sort(function(a,b){ return new Date(b.createdAt)-new Date(a.createdAt); });
          write(KEYS.orders, mergedOrders);
          emit('orders', getOrders());
        }
      }
      catch(e) { result.ordersError = e.message; }
      try {
        var inquiries = await cloud.fetchInquiries();
        if (Array.isArray(inquiries)) {
          var localInq = getInquiries();
          var iq = {};
          inquiries.map(normalizeInquiry).forEach(function(x){ iq[x.id]=x; });
          for (var ii=0; ii<localInq.length; ii++) {
            if (!iq[localInq[ii].id]) {
              iq[localInq[ii].id] = localInq[ii];
              try { await cloud.upsertInquiry(localInq[ii]); } catch(pe) { /* keep local */ }
            }
          }
          var mergedInq = Object.keys(iq).map(function(k){ return iq[k]; }).sort(function(a,b){ return new Date(b.createdAt)-new Date(a.createdAt); });
          write(KEYS.inquiries, mergedInq);
          emit('inquiries', getInquiries());
        }
      }
      catch(e) { result.inquiriesError = e.message; }
    }
    if (result.productsError || result.settingsError || result.ordersError || result.inquiriesError) result.ok = false;
    announce('sync');
    return result;
  }

  async function upsertProductCloud(product) {
    var cloud = window.SF_CLOUD;
    if (!cloud || !cloud.isEnabled()) return normalizeProduct(product);
    var p = normalizeProduct(product);
    if (p.image && p.image.indexOf('data:image/') === 0) p.image = await cloud.uploadImage(p.image, p.id);
    var saved = normalizeProduct(await cloud.upsertProduct(p));
    var list = getProducts();
    var idx = list.findIndex(function(x){ return x.id === saved.id; });
    if (idx >= 0) list[idx] = saved; else list.unshift(saved);
    write(KEYS.products, list);
    emit('products', getProducts()); announce('products');
    return saved;
  }

  async function deleteProductCloud(id) {
    var cloud = window.SF_CLOUD;
    if (cloud && cloud.isEnabled()) await cloud.deleteProduct(id);
    return deleteProduct(id);
  }

  async function saveSettingsCloud(patch) {
    var merged = saveSettings(patch);
    var cloud = window.SF_CLOUD;
    if (cloud && cloud.isEnabled()) await cloud.saveSettings(merged);
    return merged;
  }

  async function upsertOrderCloud(order) {
    var saved = normalizeOrder(order);
    var cloud = window.SF_CLOUD;
    if (cloud && cloud.isEnabled()) saved = normalizeOrder(await cloud.upsertOrder(saved));
    var list = getOrders();
    var idx = list.findIndex(function(x){ return x.id === saved.id; });
    if (idx >= 0) list[idx] = saved; else list.unshift(saved);
    write(KEYS.orders, list); emit('orders', getOrders()); announce('orders');
    return saved;
  }

  // Visitor checkout: insert-only in the cloud (public RLS), then cache locally.
  async function submitOrderCloud(order) {
    var saved = normalizeOrder(order);
    if (!saved.id) saved.id = makeOrderId(saved.createdAt);
    var cloud = window.SF_CLOUD;
    if (cloud && cloud.isEnabled()) saved = normalizeOrder(await cloud.insertOrder(saved));
    var list = getOrders();
    var idx = list.findIndex(function(x){ return x.id === saved.id; });
    if (idx >= 0) list[idx] = saved; else list.unshift(saved);
    write(KEYS.orders, list); emit('orders', getOrders()); announce('orders');
    return saved;
  }

  async function deleteOrderCloud(id) {
    var cloud = window.SF_CLOUD;
    if (cloud && cloud.isEnabled()) await cloud.deleteOrder(id);
    return deleteOrder(id);
  }

  async function upsertInquiryCloud(inquiry) {
    var saved = normalizeInquiry(inquiry);
    var cloud = window.SF_CLOUD;
    if (cloud && cloud.isEnabled()) saved = normalizeInquiry(await cloud.upsertInquiry(saved));
    var list = getInquiries();
    var idx = list.findIndex(function(x){ return x.id === saved.id; });
    if (idx >= 0) list[idx] = saved; else list.unshift(saved);
    write(KEYS.inquiries, list); emit('inquiries', getInquiries()); announce('inquiries');
    return saved;
  }

  // Visitor enquiry: insert-only in the cloud (public RLS), then cache locally.
  async function submitInquiryCloud(data) {
    var saved = normalizeInquiry(data);
    if (!saved.id) saved.id = 'INQ-' + randomCode(6);
    var cloud = window.SF_CLOUD;
    if (cloud && cloud.isEnabled()) saved = normalizeInquiry(await cloud.insertInquiry(saved));
    var list = read(KEYS.inquiries, []);
    if (!Array.isArray(list)) list = [];
    var idx = list.findIndex(function(x){ return x && x.id === saved.id; });
    if (idx >= 0) list[idx] = saved; else list.unshift(saved);
    write(KEYS.inquiries, list); emit('inquiries', getInquiries()); announce('inquiries');
    return saved;
  }

  async function deleteInquiryCloud(id) {
    var cloud = window.SF_CLOUD;
    if (cloud && cloud.isEnabled()) await cloud.deleteInquiry(id);
    return deleteInquiry(id);
  }
  window.SF_STORE = {
    KEYS: KEYS,
    on: on,
    getProducts: getProducts,
    saveProducts: saveProducts,
    addProduct: addProduct,
    updateProduct: updateProduct,
    deleteProduct: deleteProduct,
    duplicateProduct: duplicateProduct,
    resetProducts: resetProducts,
    getOrders: getOrders,
    addOrder: addOrder,
    updateOrder: updateOrder,
    deleteOrder: deleteOrder,
    makeOrderId: makeOrderId,
    getInquiries: getInquiries,
    addInquiry: addInquiry,
    updateInquiry: updateInquiry,
    deleteInquiry: deleteInquiry,
    getSettings: getSettings,
    saveSettings: saveSettings,
    exportAll: exportAll,
    importAll: importAll,
    resetAll: resetAll,
    storageAvailable: storageAvailable,
    syncCloud: syncCloud,
    upsertProductCloud: upsertProductCloud,
    deleteProductCloud: deleteProductCloud,
    saveSettingsCloud: saveSettingsCloud,
    upsertOrderCloud: upsertOrderCloud,
    submitOrderCloud: submitOrderCloud,
    deleteOrderCloud: deleteOrderCloud,
    upsertInquiryCloud: upsertInquiryCloud,
    submitInquiryCloud: submitInquiryCloud,
    deleteInquiryCloud: deleteInquiryCloud
  };
})();
