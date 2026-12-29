/**
 * SKYFLAME — WhatsApp ordering helpers.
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

  function buildOrderMessage(order) {
    var settings = getSettings();
    var c = order.customer || {};
    var lines = [];
    lines.push('*SKYFLAME — NEW ORDER*');
    lines.push('Order ref: ' + (order.id || '—'));
    lines.push('');
    lines.push('*Customer*');
    lines.push('Name: ' + (c.name || '—'));
    lines.push('WhatsApp: ' + (c.phone || '—'));
    if (c.city) lines.push('City: ' + c.city);
    if (c.address) lines.push('Address: ' + c.address);
    lines.push('');
    lines.push('*Items*');
    (order.items || []).forEach(function (item) {
      var label = item.name + (item.model ? ' (' + item.model + ')' : '');
      lines.push('• ' + item.qty + ' × ' + label + ' — ' + formatPrice(item.price) + ' each = ' + formatPrice(item.price * item.qty));
    });
    lines.push('');
    lines.push('*Subtotal:* ' + formatPrice(order.subtotal));
    lines.push('*Total:* ' + formatPrice(order.total));
    lines.push('_Delivery charges to be confirmed on WhatsApp._');
    if (c.notes) {
      lines.push('');
      lines.push('*Note:* ' + c.notes);
    }
    lines.push('');
    lines.push('Please confirm availability, delivery charges and timing. Thank you!');
    lines.push('— sent from ' + (location.hostname || 'the Skyflame website') + ' · ' + settings.phoneDisplay);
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
    lines.push('*SKYFLAME — CUSTOM ORDER ENQUIRY*');
    lines.push('');
    lines.push('Name: ' + (data.name || '—'));
    lines.push('WhatsApp: ' + (data.phone || '—'));
    if (data.city) lines.push('City: ' + data.city);
    lines.push('Requirement: ' + (data.requirement || '—'));
    if (data.details) {
      lines.push('');
      lines.push('Details: ' + data.details);
    }
    lines.push('');
    lines.push('Please share feasibility, pricing and lead time. Thank you!');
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
