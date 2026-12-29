/**
 * Skyflame cloud sync (Supabase).
 * Optional: when configured, products/settings are shared and orders/enquiries are stored centrally.
 * The Supabase library is loaded asynchronously so a slow/blocked CDN can never
 * delay the storefront: every call resolves the client lazily via getClient().
 */
(function () {
  'use strict';

  var CFG = window.SKYFLAME_SUPABASE || {};
  var url = String(CFG.url || '').replace(/\/+$/, '');
  var key = String(CFG.anonKey || '');
  var bucket = String(CFG.bucket || 'product-images');
  var configured = !!(url && key);
  var client = null;
  var everReady = false;

  function fireReady() {
    try { window.dispatchEvent(new CustomEvent('sf-cloud-ready')); }
    catch (e) { try { window.dispatchEvent(new Event('sf-cloud-ready')); } catch (e2) {} }
  }

  function getClient() {
    if (!configured) return null;
    if (!client) {
      var lib = window.supabase;
      if (!lib || !lib.createClient) return null;
      try { client = lib.createClient(url, key); }
      catch (e) { client = null; return null; }
    }
    if (!everReady) { everReady = true; fireReady(); }
    return client;
  }

  function isEnabled() { return !!getClient(); }

  // Resolves true when the Supabase library has arrived (or false after timeout).
  function whenReady(timeoutMs) {
    return new Promise(function (resolve) {
      if (getClient()) { resolve(true); return; }
      if (!configured) { resolve(false); return; }
      var done = false;
      var timer = null;
      function finish(ok) {
        if (done) return;
        done = true;
        if (timer) clearInterval(timer);
        window.removeEventListener('sf-cloud-ready', onReady);
        resolve(ok);
      }
      function onReady() { finish(true); }
      window.addEventListener('sf-cloud-ready', onReady);
      var tries = 0;
      timer = setInterval(function () {
        tries++;
        if (getClient()) finish(true);
        else if (tries * 200 >= (timeoutMs || 6000)) finish(false);
      }, 200);
    });
  }

  // Start polling immediately so the ready event fires as soon as the CDN script lands.
  if (configured) {
    var early = 0;
    var earlyTimer = setInterval(function () {
      early++;
      if (getClient() || early > 150) clearInterval(earlyTimer);
    }, 200);
  }

  function errMsg(err, fallback) {
    if (!err) return fallback || 'Unknown error';
    return err.message || err.error_description || err.details || fallback || 'Request failed';
  }

  function dataUrlToBlob(dataUrl) {
    var m = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
    if (!m) throw new Error('Invalid image data.');
    var mime = m[1];
    var bin = atob(m[2]);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  // Small deterministic hash so the same photo uploaded twice maps to the same object.
  function hashString(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  async function uploadImage(dataUrl, productId) {
    var c = getClient();
    if (!c) throw new Error('Cloud is not configured.');
    if (!dataUrl || String(dataUrl).indexOf('data:image/') !== 0) return dataUrl || '';
    var blob = dataUrlToBlob(dataUrl);
    var ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
    // Content-addressed name: reusing or re-uploading an identical photo overwrites the same file
    // instead of creating duplicates, which keeps the storage bucket small.
    var path = 'products/sf-' + hashString(dataUrl) + '-' + dataUrl.length.toString(36) + '.' + ext;
    var res = await c.storage.from(bucket).upload(path, blob, { upsert: true, contentType: blob.type, cacheControl: '3600' });
    if (res.error) throw new Error(errMsg(res.error, 'Image upload failed.'));
    var pub = c.storage.from(bucket).getPublicUrl(path);
    return (pub && pub.data && pub.data.publicUrl) ? pub.data.publicUrl : '';
  }

  // Photos already sitting in the product-images bucket, so the admin can reuse one
  // on another product without uploading it again.
  async function listImages() {
    var c = getClient();
    if (!c) return [];
    var res;
    try {
      res = await c.storage.from(bucket).list('products', { limit: 200, sortBy: { column: 'created_at', order: 'desc' } });
    } catch (e) {
      res = { data: null, error: e };
    }
    if ((res.error || !res.data) ) {
      // Older Supabase projects may not accept sortBy on list(); retry without it.
      res = await c.storage.from(bucket).list('products', { limit: 200 });
    }
    if (res.error) throw new Error(errMsg(res.error, 'Could not list uploaded photos.'));
    var out = [];
    (res.data || []).forEach(function (f) {
      if (!f || !f.name || !/\.(jpe?g|png|webp)$/i.test(f.name)) return;
      var full = 'products/' + f.name;
      var pub = c.storage.from(bucket).getPublicUrl(full);
      var url = (pub && pub.data && pub.data.publicUrl) || '';
      if (!url) return;
      out.push({
        name: f.name,
        path: full,
        url: url,
        size: (f.metadata && typeof f.metadata.size === 'number') ? f.metadata.size : (typeof f.metadata === 'object' && f.metadata && f.metadata.size ? Number(f.metadata.size) : null),
        createdAt: f.created_at || f.updated_at || ''
      });
    });
    return out;
  }

  function imagePathFromUrl(url) {
    var s = String(url || '').split('?')[0].split('#')[0];
    var marker = '/storage/v1/object/public/' + bucket + '/';
    var idx = s.indexOf(marker);
    if (idx < 0) return '';
    try { return decodeURIComponent(s.slice(idx + marker.length)); } catch (e) { return s.slice(idx + marker.length); }
  }

  async function deleteImage(pathOrUrl) {
    var c = getClient();
    if (!c) throw new Error('Cloud is not configured.');
    var path = String(pathOrUrl || '');
    if (/^https?:\/\//i.test(path)) path = imagePathFromUrl(path);
    if (!path) throw new Error('Could not tell where this photo is stored, so it was not deleted.');
    var res = await c.storage.from(bucket).remove([path]);
    if (res.error) throw new Error(errMsg(res.error, 'Could not delete the photo from storage.'));
    return true;
  }

  // Warranty is kept inside specs (a Warranty row) so it works without a DB migration.
  function warrantyFromSpecs(specs) {
    if (!Array.isArray(specs)) return '';
    for (var i = 0; i < specs.length; i++) {
      var s = specs[i];
      if (s && /warranty/i.test(String(s.label || ''))) return String(s.value || '').trim();
    }
    return '';
  }

  function rowToProduct(r) {
    if (!r) return null;
    var specs = Array.isArray(r.specs) ? r.specs : [];
    return {
      id: r.id, name: r.name || '', model: r.model || '', category: r.category || 'cooking-range',
      tagline: r.tagline || '', description: r.description || '',
      price: r.price === null || r.price === undefined ? null : Number(r.price),
      quoteOnly: !!r.quote_only, stock: r.stock === null || r.stock === undefined ? null : Number(r.stock),
      art: r.art || 'range-600', badge: r.badge || '',
      features: Array.isArray(r.features) ? r.features : [],
      specs: specs,
      warranty: typeof r.warranty === 'string' && r.warranty ? r.warranty : warrantyFromSpecs(specs),
      featured: !!r.featured, active: r.active !== false,
      image: r.image || '',
      createdAt: r.created_at || new Date().toISOString()
    };
  }
  function productToRow(p) {
    return {
      id: p.id, name: p.name, model: p.model || '', category: p.category,
      tagline: p.tagline || '', description: p.description || '',
      price: p.quoteOnly ? null : p.price,
      quote_only: !!p.quoteOnly, stock: p.stock === null || p.stock === undefined ? null : p.stock,
      art: p.art || 'range-600', badge: p.badge || '',
      features: p.features || [], specs: p.specs || [],
      featured: !!p.featured, active: p.active !== false,
      image: p.image || '',
      created_at: p.createdAt || new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
  }

  async function fetchProducts() {
    var c = getClient();
    if (!c) return null;
    var res = await c.from('products').select('*').order('created_at', { ascending: false });
    if (res.error) throw new Error(errMsg(res.error, 'Could not load products.'));
    return (res.data || []).map(rowToProduct).filter(Boolean);
  }
  async function upsertProduct(product) {
    var c = getClient();
    if (!c) return product;
    var row = productToRow(product);
    var res = await c.from('products').upsert(row, { onConflict: 'id' }).select().single();
    if (res.error) throw new Error(errMsg(res.error, 'Could not save product to cloud.'));
    return rowToProduct(res.data) || product;
  }
  async function deleteProduct(id) {
    var c = getClient();
    if (!c) return true;
    var res = await c.from('products').delete().eq('id', id);
    if (res.error) throw new Error(errMsg(res.error, 'Could not delete product from cloud.'));
    return true;
  }

  async function fetchSettings() {
    var c = getClient();
    if (!c) return null;
    var res = await c.from('settings').select('*').eq('id', 'default').maybeSingle();
    if (res.error) throw new Error(errMsg(res.error, 'Could not load settings.'));
    return (res.data && res.data.data) ? res.data.data : null;
  }
  async function saveSettings(settings) {
    var c = getClient();
    if (!c) return settings;
    var res = await c.from('settings').upsert({ id: 'default', data: settings, updated_at: new Date().toISOString() }, { onConflict: 'id' });
    if (res.error) throw new Error(errMsg(res.error, 'Could not save settings.'));
    return settings;
  }

  function rowToOrder(r) {
    if (!r) return null;
    return {
      id: r.id, createdAt: r.created_at, updatedAt: r.updated_at || r.created_at,
      status: r.status || 'pending', paymentStatus: r.payment_status || 'unpaid', source: r.source || 'website',
      customer: r.customer || {}, items: Array.isArray(r.items) ? r.items : [],
      subtotal: Number(r.subtotal || 0), total: Number(r.total || 0),
      adminNote: r.admin_note || '', whatsappMessage: r.whatsapp_message || '',
      timeline: Array.isArray(r.timeline) ? r.timeline : []
    };
  }
  function orderToRow(o) {
    return {
      id: o.id, created_at: o.createdAt, updated_at: o.updatedAt || o.createdAt,
      status: o.status, payment_status: o.paymentStatus, source: o.source || 'website',
      customer: o.customer || {}, items: o.items || [],
      subtotal: o.subtotal || 0, total: o.total || 0,
      admin_note: o.adminNote || '', whatsapp_message: o.whatsappMessage || '',
      timeline: o.timeline || []
    };
  }
  async function fetchOrders() {
    var c = getClient();
    if (!c) return null;
    var res = await c.from('orders').select('*').order('created_at', { ascending: false }).limit(500);
    if (res.error) throw new Error(errMsg(res.error, 'Could not load orders.'));
    return (res.data || []).map(rowToOrder).filter(Boolean);
  }
  async function upsertOrder(order) {
    var c = getClient();
    if (!c) return order;
    var res = await c.from('orders').upsert(orderToRow(order), { onConflict: 'id' }).select().single();
    if (res.error) throw new Error(errMsg(res.error, 'Could not save order.'));
    return rowToOrder(res.data) || order;
  }
  // Storefront submissions from visitors are insert-only (the public RLS policy
  // allows creating a new order/enquiry, never editing existing ones).
  async function insertOrder(order) {
    var c = getClient();
    if (!c) return order;
    var res = await c.from('orders').insert(orderToRow(order));
    if (res.error) throw new Error(errMsg(res.error, 'Could not save order.'));
    return order;
  }
  async function deleteOrder(id) {
    var c = getClient();
    if (!c) return true;
    var res = await c.from('orders').delete().eq('id', id);
    if (res.error) throw new Error(errMsg(res.error, 'Could not delete order.'));
    return true;
  }

  async function trackOrder(orderId, phone) {
    var c = getClient();
    if (!c) throw new Error('Cloud is not configured.');
    var res = await c.rpc('track_order', { p_order_id: String(orderId || '').trim(), p_phone: String(phone || '').trim() });
    if (res.error) throw new Error(errMsg(res.error, 'Could not check order status.'));
    var row = Array.isArray(res.data) ? res.data[0] : res.data;
    return row || null;
  }

  function rowToInquiry(r) {
    if (!r) return null;
    return { id: r.id, createdAt: r.created_at, status: r.status || 'new', name: r.name || '', phone: r.phone || '', city: r.city || '', type: r.type || '', message: r.message || '', source: r.source || 'website' };
  }
  function inquiryToRow(x) {
    return { id: x.id, created_at: x.createdAt, status: x.status || 'new', name: x.name || '', phone: x.phone || '', city: x.city || '', type: x.type || '', message: x.message || '', source: x.source || 'website' };
  }
  async function fetchInquiries() {
    var c = getClient();
    if (!c) return null;
    var res = await c.from('inquiries').select('*').order('created_at', { ascending: false }).limit(500);
    if (res.error) throw new Error(errMsg(res.error, 'Could not load enquiries.'));
    return (res.data || []).map(rowToInquiry).filter(Boolean);
  }
  async function upsertInquiry(item) {
    var c = getClient();
    if (!c) return item;
    var res = await c.from('inquiries').upsert(inquiryToRow(item), { onConflict: 'id' }).select().single();
    if (res.error) throw new Error(errMsg(res.error, 'Could not save enquiry.'));
    return rowToInquiry(res.data) || item;
  }
  async function insertInquiry(item) {
    var c = getClient();
    if (!c) return item;
    var res = await c.from('inquiries').insert(inquiryToRow(item));
    if (res.error) throw new Error(errMsg(res.error, 'Could not save enquiry.'));
    return item;
  }
  async function deleteInquiry(id) {
    var c = getClient();
    if (!c) return true;
    var res = await c.from('inquiries').delete().eq('id', id);
    if (res.error) throw new Error(errMsg(res.error, 'Could not delete enquiry.'));
    return true;
  }

  async function signIn(email, password) {
    try { await whenReady(8000); } catch (e) { /* checked below */ }
    var c = getClient();
    if (!c) throw new Error('Cloud sign-in is not available right now. Check your internet connection and refresh.');
    var res = await c.auth.signInWithPassword({ email: email, password: password });
    if (res.error) throw new Error(errMsg(res.error, 'Sign-in failed.'));
    return res.data;
  }
  // Change the signed-in Supabase account's password. Re-checks the current password first.
  async function updatePassword(email, currentPassword, newPassword) {
    try { await whenReady(8000); } catch (e) { /* checked below */ }
    var c = getClient();
    if (!c) throw new Error('Cloud sign-in is not available right now. Check your internet connection and try again.');
    if (currentPassword) {
      var chk = await c.auth.signInWithPassword({ email: email, password: currentPassword });
      if (chk.error) throw new Error('Current password is incorrect.');
    }
    var res = await c.auth.updateUser({ password: newPassword });
    if (res.error) throw new Error(errMsg(res.error, 'Could not update the password. Choose a stronger password and try again.'));
    return true;
  }
  async function signOut() { var c = getClient(); if (c) { try { await c.auth.signOut(); } catch (e) {} } }
  async function getSession() { var c = getClient(); if (!c) return null; var r = await c.auth.getSession(); return r && r.data ? r.data.session : null; }
  function onAuth(cb) { var c = getClient(); if (!c) return function () {}; var r = c.auth.onAuthStateChange(function (_e, s) { cb(s || null); }); return function () { try { r.data.subscription.unsubscribe(); } catch (e) {} }; }

  window.SF_CLOUD = {
    isEnabled: isEnabled,
    whenReady: whenReady,
    ready: whenReady,
    isConfigured: function () { return configured; },
    get client() { return getClient(); },
    uploadImage: uploadImage, listImages: listImages, deleteImage: deleteImage, imagePathFromUrl: imagePathFromUrl,
    fetchProducts: fetchProducts, upsertProduct: upsertProduct, deleteProduct: deleteProduct,
    fetchSettings: fetchSettings, saveSettings: saveSettings,
    fetchOrders: fetchOrders, upsertOrder: upsertOrder, insertOrder: insertOrder, deleteOrder: deleteOrder, trackOrder: trackOrder,
    fetchInquiries: fetchInquiries, upsertInquiry: upsertInquiry, insertInquiry: insertInquiry, deleteInquiry: deleteInquiry,
    signIn: signIn, updatePassword: updatePassword, signOut: signOut, getSession: getSession, onAuth: onAuth
  };
})();
