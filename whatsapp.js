/**
 * SKYFLAME - WhatsApp ordering helpers.
 * Builds plain, readable messages and wa.me deep links from live settings.
 */
(function () {
  'use strict';

  var CFG = window.SKYFLAME_CONFIG;

  function getSettings() {
    return window.SF_STORE ? window.SF_STORE.getSettings() : CFG.defaultSettings;
  }

  function formatNumber(n) {
    var value = Math.round(Number(n) || 0);
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatPrice(n, withSymbol) {
    var s = CFG.symbol || 'Rs.';
    if (n === null || typeof n === 'undefined') return 'On request';
    return (withSymbol === false ? '' : s + ' ') + formatNumber(n);
  }

  function phoneDigits() {
    var digits = String(getSettings().whatsapp || '').replace(/\D/g, '');
    return digits || CFG.defaultSettings.whatsapp;
  }

  function chatUrl(text) {
    var base = 'https://wa.me/' + phoneDigits();
    return text ? base + '?text=' + encodeURIComponent(text) : base;
  }

  function open(url) {
    if (!url) return false;
    var win = null;
    try { win = window.open(url, '_blank', 'noopener,noreferrer'); } catch (e) { win = null; }
    return win !== null && typeof win !== 'undefined';
  }

  function openChat(text) {
    return open(chatUrl(text));
  }

  function formatDate(value) {
    try {
      var d = value ? new Date(value) : new Date();
      if (isNaN(d.getTime())) d = new Date();
      return d.toLocaleString('en-PK', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
    } catch (e) {
      return '';
    }
  }

  function buildOrderMessage(order) {
    var settings = getSettings();
    var c = order.customer || {};
    var items = Array.isArray(order.items) ? order.items : [];
    var lines = [];

    lines.push('Assalam-o-Alaikum *Skyflame Team*,');
    lines.push('I would like to place an order. Please find my details below:');
    lines.push('');
    lines.push('🧾 *ORDER REQUEST*');
    lines.push('━━━━━━━━━━━━━━━━━━━━');
    lines.push('*Order Ref:*  ' + (order.id || '-'));
    var when = formatDate(order.createdAt);
    if (when) lines.push('*Date:*  ' + when);
    lines.push('');
    lines.push('👤 *MY DETAILS*');
    lines.push('• *Name:*  ' + (c.name || '-'));
    lines.push('• *WhatsApp:*  ' + (c.phone || '-'));
    if (c.city) lines.push('• *City:*  ' + c.city);
    if (c.address) lines.push('• *Delivery Address:*  ' + c.address);
    lines.push('');
    lines.push('📦 *ORDER ITEMS*');
    items.forEach(function (item, i) {
      var label = (item.name || 'Item') + (item.model ? ' (' + item.model + ')' : '');
      var qty = Number(item.qty) || 0;
      var unit = Number(item.price) || 0;
      lines.push('');
      lines.push('*' + (i + 1) + '. ' + label + '*');
      lines.push('   ▫ Qty: ' + qty);
      lines.push('   ▫ Unit Price: ' + formatPrice(unit));
      lines.push('   ▫ Amount: *' + formatPrice(unit * qty) + '*');
    });
    lines.push('');
    lines.push('━━━━━━━━━━━━━━━━━━━━');
    lines.push('💰 *ORDER SUMMARY*');
    lines.push('*Subtotal:*  ' + formatPrice(order.subtotal));
    lines.push('*Grand Total:*  *' + formatPrice(order.total) + '*');
    lines.push('━━━━━━━━━━━━━━━━━━━━');
    lines.push('');
    lines.push('🚚 _Delivery charges and delivery time to be confirmed._');
    if (c.notes) {
      lines.push('');
      lines.push('📝 *Note:*');
      lines.push(c.notes);
    }
    lines.push('');
    lines.push('Please confirm availability, total including delivery, and expected delivery time. JazakAllah.');
    lines.push('');
    lines.push('_Sent via ' + (location.hostname || 'Skyflame website') + '_');
    return lines.join('\n');
  }

  function buildOrderUrl(order) {
    return chatUrl(order.whatsappMessage || buildOrderMessage(order));
  }

  function productEnquiryMessage(product) {
    var name = product.name + (product.model ? ' (' + product.model + ')' : '');
    var price = product.quoteOnly ? 'a tailored quote' : 'the current price (' + formatPrice(product.price) + ')';
    return 'Assalam-o-Alaikum Skyflame! I am interested in the ' + name + '. Could you share ' + price + ', availability and delivery time for my city?';
  }

  function buildQuoteMessage(data) {
    var lines = [];
    lines.push('Assalam-o-Alaikum *Skyflame Team*,');
    lines.push('I would like to inquire about a custom order. Please see my details below:');
    lines.push('');
    lines.push('📩 *CUSTOM ORDER ENQUIRY*');
    lines.push('━━━━━━━━━━━━━━━━━━━━');
    lines.push('');
    lines.push('👤 *MY DETAILS*');
    lines.push('• *Name:*  ' + (data.name || '-'));
    lines.push('• *WhatsApp:*  ' + (data.phone || '-'));
    if (data.city) lines.push('• *City:*  ' + data.city);
    lines.push('');
    lines.push('🛠️ *REQUIREMENT*');
    lines.push(data.requirement || '-');
    if (data.details) {
      lines.push('');
      lines.push('*Details:*');
      lines.push(data.details);
    }
    lines.push('');
    lines.push('━━━━━━━━━━━━━━━━━━━━');
    lines.push('Please let me know feasibility, pricing, and lead time. JazakAllah.');
    lines.push('');
    lines.push('_Sent via ' + (location.hostname || 'Skyflame website') + '_');
    return lines.join('\n');
  }

  window.SF_WA = {
    formatNumber: formatNumber,
    formatPrice: formatPrice,
    phoneDigits: phoneDigits,
    chatUrl: chatUrl,
    open: open,
    openChat: openChat,
    buildOrderMessage: buildOrderMessage,
    buildOrderUrl: buildOrderUrl,
    productEnquiryMessage: productEnquiryMessage,
    buildQuoteMessage: buildQuoteMessage
  };
})();
