/**
 * SKYFLAME — Shopping bag.
 * Persists to localStorage and reconciles itself with the live catalogue:
 * price edits, hidden products and stock limits from the admin panel apply
 * immediately across open tabs.
 */
(function () {
  'use strict';

  var CFG = window.SKYFLAME_CONFIG;
  var STORE = window.SF_STORE;
  var KEY = CFG.storagePrefix + 'cart';
  var items = [];
  var listeners = [];

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function persist(silent) {
    try { localStorage.setItem(KEY, JSON.stringify(items)); }
    catch (e) { console.warn('Skyflame: could not save bag.', e); }
    if (!silent) notify();
  }

  function notify() {
    var snap = snapshot();
    listeners.slice().forEach(function (fn) { fn(snap); });
  }

  function cleanQty(qty) {
    qty = Math.floor(Number(qty) || 0);
    return Math.max(0, qty);
  }

  function load() {
    items = read().map(function (it) {
      return {
        productId: String(it.productId || ''),
        name: String(it.name || ''),
        model: String(it.model || ''),
        category: String(it.category || ''),
        art: String(it.art || ''),
        price: Math.max(0, Number(it.price) || 0),
        qty: Math.max(1, cleanQty(it.qty)),
        stock: it.stock === null || typeof it.stock === 'undefined' ? null : cleanQty(it.stock)
      };
    }).filter(function (it) { return it.productId && it.qty > 0; });
    reconcile(true);
    notify();
  }

  function reconcile(silent) {
    var products = STORE.getProducts();
    var next = [];
    var changed = false;

    items.forEach(function (it) {
      var p = products.find(function (x) { return x.id === it.productId; });
      if (!p || !p.active || p.quoteOnly || p.price === null) { changed = true; return; }
      if (p.stock !== null && p.stock <= 0) { changed = true; return; }
      var qty = it.qty;
      if (p.stock !== null && qty > p.stock) { qty = p.stock; changed = true; }
      var updated = {
        productId: p.id,
        name: p.name,
        model: p.model,
        category: p.category,
        art: p.art,
        price: p.price,
        qty: qty,
        stock: p.stock
      };
      if (updated.name !== it.name || updated.price !== it.price || updated.art !== it.art || updated.qty !== it.qty || updated.model !== it.model || updated.stock !== it.stock) changed = true;
      next.push(updated);
    });

    items = next;
    if (changed) {
      persist(true);
      if (!silent) notify();
    }
  }

  function snapshot() {
    var count = items.reduce(function (sum, it) { return sum + it.qty; }, 0);
    var subtotal = items.reduce(function (sum, it) { return sum + it.price * it.qty; }, 0);
    return {
      items: items.map(function (it) { return Object.assign({}, it); }),
      count: count,
      subtotal: subtotal,
      isEmpty: items.length === 0
    };
  }

  function add(product, qty) {
    qty = Math.max(1, cleanQty(qty) || 1);
    if (!product) return { ok: false, reason: 'missing' };
    var current = STORE.getProducts().find(function (p) { return p.id === product.id; });
    if (!current || !current.active) return { ok: false, reason: 'unavailable' };
    if (current.quoteOnly || current.price === null) return { ok: false, reason: 'quote' };
    if (current.stock !== null && current.stock <= 0) return { ok: false, reason: 'out' };

    var idx = items.findIndex(function (it) { return it.productId === current.id; });
    var existing = idx >= 0 ? items[idx].qty : 0;
    var wanted = existing + qty;
    if (current.stock !== null && wanted > current.stock) {
      wanted = current.stock;
      if (wanted === existing) return { ok: false, reason: 'stock', stock: current.stock };
    }
    var line = {
      productId: current.id,
      name: current.name,
      model: current.model,
      category: current.category,
      art: current.art,
      price: current.price,
      qty: wanted,
      stock: current.stock
    };
    if (idx >= 0) items[idx] = line; else items.push(line);
    persist();
    return { ok: true, limited: current.stock !== null && existing + qty > current.stock, stock: current.stock };
  }

  function setQty(productId, qty) {
    qty = cleanQty(qty);
    var idx = items.findIndex(function (it) { return it.productId === productId; });
    if (idx < 0) return;
    if (qty <= 0) {
      items.splice(idx, 1);
    } else {
      var p = STORE.getProducts().find(function (x) { return x.id === productId; });
      if (!p || !p.active) { items.splice(idx, 1); }
      else {
        if (p.stock !== null && p.stock <= 0) { items.splice(idx, 1); }
        else {
          if (p.stock !== null) qty = Math.min(qty, p.stock);
          items[idx].qty = qty;
          items[idx].price = p.price;
        }
      }
    }
    persist();
  }

  function increment(productId) {
    var it = items.find(function (x) { return x.productId === productId; });
    if (!it) return;
    setQty(productId, it.qty + 1);
  }

  function decrement(productId) {
    var it = items.find(function (x) { return x.productId === productId; });
    if (!it) return;
    setQty(productId, it.qty - 1);
  }

  function remove(productId) {
    setQty(productId, 0);
  }

  function clear() {
    items = [];
    persist();
  }

  function onChange(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (f) { return f !== fn; });
    };
  }

  window.addEventListener('storage', function (ev) {
    if (ev.key !== KEY) return;
    load();
  });

  STORE.on('products', function () {
    reconcile();
  });

  load();

  window.SF_CART = {
    add: add,
    setQty: setQty,
    increment: increment,
    decrement: decrement,
    remove: remove,
    clear: clear,
    snapshot: snapshot,
    onChange: onChange,
    reload: load,
    reconcile: reconcile
  };
})();
