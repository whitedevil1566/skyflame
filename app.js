/**
 * SKYFLAME — Storefront application.
 * Renders the catalogue, quick view, search, bag drawer, WhatsApp checkout
 * and custom quote flow. No dependencies, no build step.
 */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  var CFG = window.SKYFLAME_CONFIG;
  var STORE = window.SF_STORE;
  var CART = window.SF_CART;
  var WA = window.SF_WA;
  var ART = window.SF_ART;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function icon(name) {
    return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function formatPrice(n) { return WA.formatPrice(n); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function scrollToId(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  var PAGE = (document.body && document.body.getAttribute('data-page')) || 'home';
  var state = {
    category: 'all',
    sort: 'featured',
    quickId: null,
    quickQty: 1,
    pdpId: null,
    pdpQty: 1,
    cartStep: 1,
    lastOrder: null,
    quoteProduct: null
  };
  function queryParam(name) {
    try { return new URLSearchParams(window.location.search).get(name) || ''; }
    catch (e) { return ''; }
  }
  var overlayStack = [];

  /* =========================================================
     Data helpers
     ========================================================= */

  function activeProducts() {
    return STORE.getProducts().filter(function (p) { return p.active; });
  }

  function findActive(id) {
    return activeProducts().find(function (p) { return p.id === id; }) || null;
  }

  function categoryById(id) {
    return CFG.categories.find(function (c) { return c.id === id; }) || null;
  }

  function stockState(p) {
    if (p.quoteOnly || p.stock === null) return { soldOut: false, low: false, stock: null };
    var stock = Number(p.stock) || 0;
    return { soldOut: stock <= 0, low: stock > 0 && stock <= 5, stock: stock };
  }

  // Warranty is set per product in the admin panel (e.g. "1 year", "6 months").
  function warrantyText(p) {
    var w = p && p.warranty ? String(p.warranty).trim() : '';
    if (!w) return '';
    return /warranty/i.test(w) ? w : w + ' warranty';
  }

  function badgeClass(badge) {
    var b = String(badge || '').toLowerCase();
    if (b.indexOf('best') >= 0 || b.indexOf('popular') >= 0) return 'badge--hot';
    if (b.indexOf('new') >= 0) return 'badge--new';
    if (b.indexOf('made') >= 0) return 'badge--soft';
    return 'badge--plain';
  }

  // A product shows its uploaded photo when present, otherwise the vector illustration.
  function hasPhoto(p) {
    if (!p || typeof p.image !== 'string') return false;
    var img = p.image.trim();
    return img.indexOf('data:image/') === 0 || /^https?:\/\/[^\s"']+$/i.test(img);
  }

  function mediaHtml(p, opts) {
    opts = opts || {};
    if (hasPhoto(p)) {
      return '<img class="sf-photo' + (opts.cls ? ' ' + opts.cls : '') + '" src="' + esc(p.image) + '" alt="' + esc(opts.alt || '') + '"' +
        (opts.lazy === false ? '' : ' loading="lazy" decoding="async"') + '>';
    }
    return ART.render((p && p.art) || 'custom');
  }

  /* =========================================================
     Overlay manager (drawer, modals, mobile menu)
     ========================================================= */

  function focusable(root) {
    return $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root)
      .filter(function (el) { return !el.hasAttribute('hidden') && (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0); });
  }

  function openOverlay(el, focusSelector) {
    if (!el || overlayStack.some(function (x) { return x.el === el; })) return;
    var prev = document.activeElement;
    el.hidden = false;
    overlayStack.push({ el: el, prev: prev });
    document.documentElement.classList.add('overlay-open');
    document.body.classList.add('overlay-open');
    requestAnimationFrame(function () {
      var target = focusSelector ? $(focusSelector, el) : null;
      if (!target || !(target.offsetWidth > 0 || target.offsetHeight > 0 || target.getClientRects().length > 0)) {
        target = focusable(el)[0] || el;
      }
      if (target && target.focus) {
        if (!target.hasAttribute('tabindex') && target === el) el.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      }
    });
  }

  function closeOverlay(el, opts) {
    opts = opts || {};
    var idx = -1;
    overlayStack.forEach(function (item, i) { if (item.el === el) idx = i; });
    if (idx < 0) {
      if (el) el.hidden = true;
      return;
    }
    var item = overlayStack.splice(idx, 1)[0];
    el.hidden = true;
    if (!overlayStack.length) {
      document.documentElement.classList.remove('overlay-open');
      document.body.classList.remove('overlay-open');
    }
    if (!opts.noRestore && item.prev && document.contains(item.prev) && typeof item.prev.focus === 'function') {
      item.prev.focus({ preventScroll: true });
    }
  }

  function closeTopOverlay() {
    if (!overlayStack.length) return;
    var top = overlayStack[overlayStack.length - 1].el;
    if (top.id === 'cart-drawer') closeCart();
    else if (top.id === 'quick-modal') closeOverlay(top);
    else if (top.id === 'search-modal') closeOverlay(top);
    else if (top.id === 'quote-modal') closeOverlay(top);
    else if (top.id === 'mobile-menu') closeMobileMenu();
    else closeOverlay(top);
  }

  document.addEventListener('keydown', function (e) {
    if (!overlayStack.length) return;
    var top = overlayStack[overlayStack.length - 1].el;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeTopOverlay();
      return;
    }
    if (e.key !== 'Tab') return;
    var items = focusable(top);
    if (!items.length) { e.preventDefault(); return; }
    var first = items[0];
    var last = items[items.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !top.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  /* =========================================================
     Toasts
     ========================================================= */

  function toast(message, type) {
    var region = $('#toast-region');
    if (!region) return;
    while (region.children.length >= 3) region.removeChild(region.firstElementChild);
    var el = document.createElement('div');
    el.className = 'toast toast--' + (type || 'info');
    el.innerHTML = icon(type === 'error' ? 'close' : 'check') + '<span></span>';
    $('span', el).textContent = message;
    region.appendChild(el);
    setTimeout(function () { el.classList.add('is-leaving'); }, 3200);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3500);
  }

  /* =========================================================
     Settings, hero, categories, catalogue
     ========================================================= */

  function featuredProduct() {
    // Same choice as the home hero so the nav/footer "featured" link stays in sync.
    return heroProduct();
  }

  function featuredLinkLabel(p) {
    if (!p) return 'The SF-900';
    var label = String(p.model || '').trim();
    if (!label || /^custom$/i.test(label) || /^mto$/i.test(label)) label = String(p.name || '').trim();
    label = label.replace(/\s+/g, ' ').trim();
    if (!label) label = 'Featured product';
    return /^the\s/i.test(label) ? label : ('The ' + label);
  }

  function renderFeaturedLinks() {
    var p = featuredProduct();
    if (!p) return;
    var href = 'product.html?id=' + encodeURIComponent(p.id);
    var label = featuredLinkLabel(p);
    $$('[data-featured-link]').forEach(function (a) {
      a.setAttribute('href', href);
      a.setAttribute('aria-label', 'View ' + p.name);
      if (a.getAttribute('data-featured-link') === 'mobile') {
        var span = a.querySelector('[data-featured-link-label]');
        if (span) span.textContent = label;
        else a.textContent = label;
      } else {
        a.textContent = label;
      }
      // Keep "current" state accurate on the product page.
      if (a.getAttribute('data-nav') === 'product') {
        var current = document.body.getAttribute('data-page') === 'product' && String(state.productId || '') === String(p.id);
        a.classList.toggle('is-current', current);
        if (current) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      }
    });
  }

  var heroBannerTimer = null;
  var heroBannerIndex = 0;
  var heroBannerSlides = [];

  function stopHeroBanner() {
    if (heroBannerTimer) { clearInterval(heroBannerTimer); heroBannerTimer = null; }
  }

  function renderHeroBanner() {
    var section = $('#hero-banner');
    var track = $('#hero-banner-track');
    if (!section || !track) return;
    var settings = STORE.getSettings();
    heroBannerSlides = (Array.isArray(settings.heroSlides) ? settings.heroSlides : []).filter(function (s) {
      return s && s.active !== false && (s.image || s.video || s.title);
    }).slice(0, 8);
    stopHeroBanner();
    if (!heroBannerSlides.length) {
      section.hidden = true;
      section.classList.remove('is-single');
      track.innerHTML = '';
      return;
    }
    section.hidden = false;
    section.classList.toggle('is-single', heroBannerSlides.length < 2);
    track.innerHTML = heroBannerSlides.map(function (s, i) {
      var media = s.kind === 'video' && s.video
        ? '<video class="hero-banner__video" src="' + esc(s.video) + '" autoplay muted loop playsinline preload="metadata"></video>'
        : (s.image ? '<img src="' + esc(s.image) + '" alt="' + esc(s.title || 'Skyflame banner') + '"' + (i === 0 ? ' loading="eager"' : ' loading="lazy"') + '>' : '');
      return '<div class="hero-banner__slide" data-banner-slide="' + i + '">' +
        '<div class="hero-banner__media">' + media + '</div>' +
      '</div>';
    }).join('');
    var dots = $('#hero-banner-dots');
    if (dots) {
      dots.innerHTML = heroBannerSlides.map(function (_, i) {
        return '<button class="hero-banner__dot' + (i === 0 ? ' is-active' : '') + '" type="button" data-banner-dot="' + i + '" aria-label="Go to slide ' + (i + 1) + '" aria-current="' + (i === 0 ? 'true' : 'false') + '"></button>';
      }).join('');
    }
    heroBannerIndex = 0;
    applyHeroBannerSlide(0, false);

    var prev = $('#hero-banner-prev');
    var next = $('#hero-banner-next');
    if (prev && !prev._sfBound) { prev._sfBound = true; prev.addEventListener('click', function () { stepHeroBanner(-1, true); }); }
    if (next && !next._sfBound) { next._sfBound = true; next.addEventListener('click', function () { stepHeroBanner(1, true); }); }
    if (dots && !dots._sfBound) {
      dots._sfBound = true;
      dots.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-banner-dot]');
        if (!btn) return;
        heroBannerIndex = Number(btn.getAttribute('data-banner-dot')) || 0;
        applyHeroBannerSlide(heroBannerIndex, true);
        startHeroBanner();
      });
    }
    if (!section._sfBound) {
      section._sfBound = true;
      section.addEventListener('mouseenter', stopHeroBanner);
      section.addEventListener('mouseleave', startHeroBanner);
      section.addEventListener('focusin', stopHeroBanner);
      section.addEventListener('focusout', startHeroBanner);
    }
    startHeroBanner();
  }

  function applyHeroBannerSlide(index, animate) {
    var track = $('#hero-banner-track');
    if (!track || !heroBannerSlides.length) return;
    var total = heroBannerSlides.length;
    heroBannerIndex = ((index % total) + total) % total;
    track.style.transition = animate === false ? 'none' : '';
    track.style.transform = 'translateX(-' + (heroBannerIndex * 100) + '%)';
    var s = heroBannerSlides[heroBannerIndex] || {};
    var kicker = $('#hero-banner-kicker');
    var title = $('#hero-banner-title');
    var lead = $('#hero-banner-lead');
    var cta = $('#hero-banner-cta');
    if (kicker) kicker.textContent = s.kind === 'video' ? 'Feature' : 'Featured';
    if (title) title.textContent = s.title || '';
    if (lead) { lead.textContent = s.subtitle || ''; lead.style.display = s.subtitle ? '' : 'none'; }
    if (cta) {
      var href = s.buttonHref || 'shop.html';
      var label = s.buttonLabel || 'Explore collection';
      if (s.buttonHref || s.buttonLabel) {
        cta.hidden = false;
        cta.textContent = label;
        cta.setAttribute('href', href);
      } else if (s.title || s.subtitle) {
        cta.hidden = false;
        cta.textContent = 'Explore collection';
        cta.setAttribute('href', 'shop.html');
      } else {
        cta.hidden = true;
      }
    }
    $$('#hero-banner-dots .hero-banner__dot').forEach(function (dot, i) {
      var on = i === heroBannerIndex;
      dot.classList.toggle('is-active', on);
      dot.setAttribute('aria-current', on ? 'true' : 'false');
    });
    var prog = $('#hero-banner-progress');
    if (prog) { prog.style.transition = 'none'; prog.style.width = '0%'; }
  }

  function stepHeroBanner(dir, manual) {
    if (heroBannerSlides.length < 2) return;
    applyHeroBannerSlide(heroBannerIndex + dir, true);
    if (manual) startHeroBanner();
  }

  function startHeroBanner() {
    stopHeroBanner();
    if (heroBannerSlides.length < 2) return;
    var prog = $('#hero-banner-progress');
    var duration = 5000;
    var start = Date.now();
    if (prog) { prog.style.transition = 'none'; prog.style.width = '0%'; }
    heroBannerTimer = setInterval(function () {
      var elapsed = Date.now() - start;
      var pct = Math.min(100, (elapsed / duration) * 100);
      if (prog) { prog.style.transition = 'width 0.1s linear'; prog.style.width = pct + '%'; }
      if (elapsed >= duration) {
        stepHeroBanner(1, false);
        start = Date.now();
        if (prog) { prog.style.transition = 'none'; prog.style.width = '0%'; }
      }
    }, 100);
  }

  function applySettings() {
    var s = STORE.getSettings();
    $$('[data-bind]').forEach(function (el) {
      var key = el.getAttribute('data-bind');
      if (typeof s[key] === 'string') el.textContent = s[key];
    });
    $$('[data-wa-link]').forEach(function (a) {
      a.setAttribute('href', WA.chatUrl(a.getAttribute('data-wa-link') || ''));
    });
    $$('[data-phone-link]').forEach(function (a) { a.setAttribute('href', 'tel:+' + s.whatsapp); });
    $$('[data-email-link]').forEach(function (a) { a.setAttribute('href', 'mailto:' + s.email); });
    renderFeaturedLinks();
  }

  function heroProduct() {
    var list = activeProducts();
    var settings = STORE.getSettings();
    var wanted = settings && settings.heroProductId;
    return (wanted && list.find(function (p) { return p.id === wanted; })) ||
      list.find(function (p) { return p.id === 'sf-900'; }) ||
      list.find(function (p) { return p.featured; }) ||
      list[0] || null;
  }

  function heroGhost(p) {
    var src = String(p.model || '').trim() || String(p.name || '').trim();
    var parts = src.split(/[\s\-\u2013\u2014/]+/).filter(Boolean);
    var token = parts.length > 1 ? parts[parts.length - 1] : (parts[0] || '');
    token = token.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    return (token || 'SF').slice(0, 5);
  }

  function renderHero() {
    if (!$('#hero-art')) return;
    var p = heroProduct();
    if (!p) return;
    var art = $('#hero-art');
    if (art) {
      art.classList.toggle('hero__art--photo', hasPhoto(p));
      art.innerHTML = hasPhoto(p) ? '<img class="hero__photo" src="' + esc(p.image) + '" alt="' + esc(p.name) + '">' : ART.render(p.art);
    }
    var stage = $('.hero__stage');
    if (stage) stage.setAttribute('aria-label', 'Featured product: ' + p.name);
    var heroLabel = $('#hero-label');
    if (heroLabel) heroLabel.textContent = (STORE.getSettings().heroLabel || 'The house special');
    var ghost = $('.hero__ghost');
    if (ghost) {
      var ghostText = heroGhost(p);
      ghost.textContent = ghostText;
      if (ghostText.length >= 5) ghost.setAttribute('data-len', '5');
      else if (ghostText.length === 4) ghost.setAttribute('data-len', '4');
      else ghost.removeAttribute('data-len');
    }
    var name = $('#hero-name'); if (name) name.textContent = p.name;
    var price = $('#hero-price'); if (price) price.textContent = p.quoteOnly ? 'On request' : formatPrice(p.price);
    var tag = $('#hero-tag');
    if (tag) {
      tag.textContent = p.badge || (p.model ? p.model : 'Featured');
      tag.hidden = false;
    }
    var btn = $('.hero__view');
    if (btn) {
      btn.setAttribute('href', 'product.html?id=' + encodeURIComponent(p.id));
      btn.setAttribute('aria-label', 'View ' + p.name + ' details');
      var label = $('.hero__product .mono');
      if (label) label.textContent = (p.model || 'Skyflame') + ' / ' + (categoryById(p.category) ? categoryById(p.category).short : 'Appliance');
    }
    // Anatomy block follows the selected hero/featured product so admin can change it.
    var ap = p;
    var anatomy = $('#anatomy-art');
    if (anatomy) {
      anatomy.classList.toggle('anatomy__art--photo', hasPhoto(ap));
      anatomy.innerHTML = hasPhoto(ap) ? '<img class="hero__photo" src="' + esc(ap.image) + '" alt="' + esc(ap.name) + '">' : ART.render(ap.art);
    }
    var aGhost = $('#anatomy-ghost');
    if (aGhost) aGhost.textContent = heroGhost(ap);
    var aCaption = $('#anatomy-caption');
    if (aCaption) aCaption.textContent = 'Fig. 01 — ' + ap.name;
    var aLabel = $('#anatomy-label');
    if (aLabel) aLabel.textContent = (STORE.getSettings().heroLabel || 'The house special');
    var aTitle = $('#anatomy-title');
    if (aTitle) {
      aTitle.innerHTML = esc(ap.name) + '. <em>' + esc(ap.tagline || 'Built for the everyday.') + '</em>';
    }
    var aLead = $('#anatomy-lead');
    if (aLead) aLead.textContent = ap.description || ap.tagline || '';
    var aFeatures = $('#anatomy-features');
    if (aFeatures) {
      var feats = Array.isArray(ap.features) ? ap.features.filter(Boolean).slice(0, 4) : [];
      if (!feats.length) feats = [ap.warranty ? (ap.warranty + ' warranty') : 'Quality build', 'Nationwide delivery', 'WhatsApp support'];
      aFeatures.innerHTML = feats.map(function (f, i) {
        return '<li><span class="mono">' + pad2(i + 1) + '</span><div><h3>' + esc(f) + '</h3><p>' + esc(ap.specs && ap.specs[i] ? (ap.specs[i].label + ': ' + ap.specs[i].value) : (ap.model || 'Skyflame') + ' — ' + (categoryById(ap.category) ? categoryById(ap.category).name : 'Appliance')) + '</p></div></li>';
      }).join('');
    }
    var aLink = $('#anatomy-link');
    if (aLink) {
      aLink.setAttribute('href', 'product.html?id=' + encodeURIComponent(ap.id));
      aLink.innerHTML = 'Explore the ' + esc(ap.model || ap.name) + ' <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>';
    }
    var aPrice = $('#anatomy-price');
    if (aPrice) aPrice.textContent = ap.quoteOnly ? 'On request' : formatPrice(ap.price);
    var hotspots = $('#anatomy-hotspots');
    if (hotspots) hotspots.style.display = 'none';
  }

  function renderCategories() {
    var wrap = $('#category-grid');
    if (!wrap) return;
    var list = activeProducts();
    var cats = CFG.categories.filter(function (c) { return c.id !== 'custom'; });
    var customTile = '<a class="cat-card cat-card--custom" href="shop.html?category=custom" data-category-jump="custom" aria-label="Explore custom appliance orders">' +
      '<span class="cat-card__top"><span class="mono">06 / Made to order</span><span class="mono">Your brief</span></span>' +
      '<span class="cat-card__art" aria-hidden="true">' + ART.render('custom') + '</span>' +
      '<span class="cat-card__foot"><span class="cat-card__text"><strong>Something else in mind?</strong><small>Custom sizes, finishes and bulk orders - tell us the brief and we\'ll quote it.</small></span>' +
      '<span class="cat-card__arrow">' + icon('arrow-up') + '</span></span>' +
      '</a>';
    wrap.innerHTML = cats.map(function (cat, i) {
      var items = list.filter(function (p) { return p.category === cat.id; });
      var sample = items.find(function (p) { return p.featured; }) || items[0];
      var art = sample ? mediaHtml(sample) : ART.render(ART.forCategory(cat.id));
      var count = items.length;
      var href = 'shop.html?category=' + encodeURIComponent(cat.id);
      return '<a class="cat-card cat-card--' + i + '" href="' + esc(href) + '" data-category-jump="' + esc(cat.id) + '" aria-label="Shop ' + esc(cat.name) + '">' +
        '<span class="cat-card__top"><span class="mono">' + pad2(i + 1) + ' / ' + pad2(cats.length) + '</span><span class="mono">' + pad2(count) + ' ' + (count === 1 ? 'piece' : 'pieces') + '</span></span>' +
        '<span class="cat-card__art' + (sample && hasPhoto(sample) ? ' cat-card__art--photo' : '') + '" aria-hidden="true">' + art + '</span>' +
        '<span class="cat-card__foot"><span class="cat-card__text"><strong>' + esc(cat.name) + '</strong><small>' + esc(cat.blurb) + '</small></span>' +
        '<span class="cat-card__arrow">' + icon('arrow-up') + '</span></span>' +
      '</a>';
    }).join('') + customTile;
  }

  function renderFilters() {
    var wrap = $('#catalogue-filters');
    if (!wrap) return;
    var list = activeProducts();
    var counts = {};
    list.forEach(function (p) { counts[p.category] = (counts[p.category] || 0) + 1; });
    var html = '<button class="filter' + (state.category === 'all' ? ' is-active' : '') + '" type="button" role="button" aria-pressed="' + (state.category === 'all') + '" data-filter="all">All <sup>' + pad2(list.length) + '</sup></button>';
    CFG.categories.forEach(function (cat) {
      var c = counts[cat.id] || 0;
      if (!c) return;
      html += '<button class="filter' + (state.category === cat.id ? ' is-active' : '') + '" type="button" role="button" aria-pressed="' + (state.category === cat.id) + '" data-filter="' + esc(cat.id) + '">' + esc(cat.name) + ' <sup>' + pad2(c) + '</sup></button>';
    });
    wrap.innerHTML = html;
  }

  function visibleProducts() {
    var list = activeProducts().filter(function (p) {
      return state.category === 'all' || p.category === state.category;
    });
    var sorted = list.slice();
    if (state.sort === 'price-asc' || state.sort === 'price-desc') {
      sorted.sort(function (a, b) {
        var ap = a.quoteOnly ? null : a.price;
        var bp = b.quoteOnly ? null : b.price;
        if (ap === null && bp === null) return 0;
        if (ap === null) return 1;
        if (bp === null) return -1;
        return state.sort === 'price-asc' ? ap - bp : bp - ap;
      });
    } else if (state.sort === 'name') {
      sorted.sort(function (a, b) { return a.name.localeCompare(b.name); });
    }
    return sorted;
  }

  function productCard(p, index) {
    var cat = categoryById(p.category);
    var st = stockState(p);
    var isQuote = p.quoteOnly || p.price === null;
    var warranty = warrantyText(p);
    var badge = p.badge ? '<span class="badge ' + badgeClass(p.badge) + '">' + esc(p.badge) + '</span>' : '';
    var price = isQuote ? 'Made to order' : formatPrice(p.price);
    var note = '';
    if (st.soldOut) note = '<em class="product-card__stock product-card__stock--out">Sold out</em>';
    else if (st.low) note = '<em class="product-card__stock">Only ' + st.stock + ' left</em>';
    var action;
    if (isQuote) {
      action = '<button class="add-btn add-btn--quote" type="button" data-quote-open data-product-id="' + esc(p.id) + '"><span>Request quote</span>' + icon('arrow') + '</button>';
    } else if (st.soldOut) {
      action = '<button class="add-btn add-btn--disabled" type="button" disabled><span>Sold out</span></button>';
    } else {
      action = '<button class="add-btn" type="button" data-add="' + esc(p.id) + '" aria-label="Add ' + esc(p.name) + ' to bag"><span>Add to bag</span>' + icon('plus') + '</button>';
    }
    return '<article class="product-card' + (st.soldOut ? ' is-soldout' : '') + '" data-category="' + esc(p.category) + '" style="--i:' + index + '">' +
      '<div class="product-card__media' + (hasPhoto(p) ? ' has-photo' : '') + '">' +
        '<span class="product-card__index mono">' + pad2(index + 1) + '</span>' +
        badge +
        '<div class="product-card__art' + (hasPhoto(p) ? ' product-card__art--photo' : '') + '" aria-hidden="true">' + mediaHtml(p) + '</div>' +
        '<button class="product-card__quick" type="button" data-quick-view="' + esc(p.id) + '" aria-label="Quick view: ' + esc(p.name) + '"><span>Quick view</span>' + icon('arrow-up') + '</button>' +
      '</div>' +
      '<div class="product-card__body">' +
        '<div class="product-card__meta"><span class="mono">' + esc(cat ? cat.name : p.category) + '</span>' +
          '<span class="product-card__meta-end">' +
            (p.model ? '<span class="mono">' + esc(p.model) + '</span>' : '') +
            (warranty ? '<span class="mono product-card__warranty">' + esc(warranty) + '</span>' : '') +
          '</span></div>' +
        '<h3 class="product-card__name"><button type="button" data-quick-view="' + esc(p.id) + '">' + esc(p.name) + '</button></h3>' +
        '<p class="product-card__tagline">' + esc(p.tagline) + '</p>' +
        '<div class="product-card__foot">' +
          '<div class="product-card__price' + (isQuote ? ' is-quote' : '') + '"><strong>' + price + '</strong>' + note + '</div>' +
          action +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderProducts() {
    var grid = $('#product-grid');
    if (!grid) return;
    var items = visibleProducts();
    grid.innerHTML = items.map(productCard).join('');
    var count = $('#catalogue-count');
    if (count) count.textContent = pad2(items.length);
    var empty = $('#catalogue-empty');
    if (empty) empty.hidden = items.length > 0;
    grid.hidden = items.length === 0;
  }

  function homeProducts() {
    var list = activeProducts();
    var featured = list.filter(function (p) { return p.featured; });
    var rest = list.filter(function (p) { return !p.featured; });
    return featured.concat(rest).slice(0, 6);
  }

  function homeCarouselStep() {
    var viewport = $('#home-carousel-viewport');
    var card = viewport ? viewport.querySelector('.product-card') : null;
    if (!viewport || !card) return viewport ? Math.max(280, viewport.clientWidth * 0.8) : 320;
    var gap = 20;
    try {
      var styles = window.getComputedStyle(viewport.querySelector('.home-carousel__track') || viewport);
      gap = parseFloat(styles.columnGap || styles.gap || '20') || 20;
    } catch (e) { /* ignore */ }
    return card.getBoundingClientRect().width + gap;
  }

  function syncHomeCarousel() {
    var viewport = $('#home-carousel-viewport');
    var track = $('#home-product-grid');
    if (!viewport || !track) return;
    var cards = Array.prototype.slice.call(track.querySelectorAll('.product-card'));
    var total = cards.length;
    var totalEl = $('#home-carousel-total');
    var indexEl = $('#home-carousel-index');
    if (totalEl) totalEl.textContent = pad2(total);
    var dots = $('#home-carousel-dots');
    if (dots) {
      dots.innerHTML = cards.map(function (_, i) {
        return '<button class="home-carousel__dot' + (i === 0 ? ' is-active' : '') + '" type="button" data-carousel-dot="' + i + '" aria-label="Go to product group ' + (i + 1) + '" aria-current="' + (i === 0 ? 'true' : 'false') + '"></button>';
      }).join('');
    }
    var prev = $('#home-carousel-prev');
    var next = $('#home-carousel-next');

    function activeIndex() {
      var left = viewport.scrollLeft;
      var step = homeCarouselStep();
      var idx = Math.round(left / Math.max(1, step));
      return Math.max(0, Math.min(total - 1, idx));
    }

    function update() {
      var idx = activeIndex();
      if (indexEl) indexEl.textContent = pad2(Math.min(total, idx + 1));
      if (prev) prev.disabled = viewport.scrollLeft <= 6;
      var maxScroll = viewport.scrollWidth - viewport.clientWidth - 6;
      if (next) next.disabled = viewport.scrollLeft >= maxScroll;
      if (dots) {
        $$('.home-carousel__dot', dots).forEach(function (dot, i) {
          var on = i === idx;
          dot.classList.toggle('is-active', on);
          dot.setAttribute('aria-current', on ? 'true' : 'false');
        });
      }
    }

    viewport._sfCarouselUpdate = update;
    if (!viewport._sfCarouselBound) {
      viewport._sfCarouselBound = true;
      viewport.addEventListener('scroll', function () {
        window.requestAnimationFrame(update);
      }, { passive: true });
      viewport.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') { e.preventDefault(); viewport.scrollBy({ left: homeCarouselStep(), behavior: 'smooth' }); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); viewport.scrollBy({ left: -homeCarouselStep(), behavior: 'smooth' }); }
      });
    }
    if (prev && !prev._sfBound) {
      prev._sfBound = true;
      prev.addEventListener('click', function () { viewport.scrollBy({ left: -homeCarouselStep(), behavior: 'smooth' }); });
    }
    if (next && !next._sfBound) {
      next._sfBound = true;
      next.addEventListener('click', function () { viewport.scrollBy({ left: homeCarouselStep(), behavior: 'smooth' }); });
    }
    if (dots && !dots._sfBound) {
      dots._sfBound = true;
      dots.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-carousel-dot]');
        if (!btn) return;
        var idx = Number(btn.getAttribute('data-carousel-dot'));
        viewport.scrollTo({ left: idx * homeCarouselStep(), behavior: 'smooth' });
      });
    }
    viewport.scrollLeft = 0;
    update();
  }

  function renderHome() {
    var grid = $('#home-product-grid');
    if (!grid) return;
    var items = homeProducts();
    grid.innerHTML = items.map(productCard).join('');
    var count = $('#home-catalogue-count');
    if (count) count.textContent = pad2(items.length);
    var section = $('#featured');
    if (section) section.hidden = items.length === 0;
    syncHomeCarousel();
  }

  function setCategory(id, opts) {
    opts = opts || {};
    var valid = id === 'all' || CFG.categories.some(function (c) { return c.id === id; });
    state.category = valid ? id : 'all';
    renderFilters();
    renderProducts();
    if ($('#product-grid') && window.history && history.replaceState) {
      try {
        var url = location.pathname + (state.category === 'all' ? '' : '?category=' + encodeURIComponent(state.category));
        history.replaceState(null, '', url);
      } catch (e) { /* file:// or sandboxed */ }
    }
    if (opts.scroll) scrollToId('collection');
  }

  /* =========================================================
     Product detail page (product.html?id=...)
     ========================================================= */

  function renderPdp() {
    var layout = $('#pdp-layout');
    if (!layout) return;
    var id = queryParam('id');
    var p = id ? findActive(id) : null;
    var missing = $('#pdp-missing');
    var specsWrap = $('#pdp-specs-wrap');
    var related = $('#pdp-related');

    if (!p) {
      layout.hidden = true;
      if (specsWrap) specsWrap.hidden = true;
      if (related) related.hidden = true;
      if (missing) missing.hidden = false;
      document.title = 'Product not found — Skyflame';
      return;
    }

    if (state.pdpId !== p.id) { state.pdpId = p.id; state.pdpQty = 1; }
    layout.hidden = false;
    if (missing) missing.hidden = true;

    var cat = categoryById(p.category);
    var st = stockState(p);
    var isQuote = p.quoteOnly || p.price === null;
    var max = st.stock === null ? 99 : Math.max(1, st.stock);
    state.pdpQty = Math.min(max, Math.max(1, state.pdpQty));

    document.title = p.name + ' — Skyflame';
    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', String(p.tagline || p.description || p.name).slice(0, 158));

    var setText = function (sel, text) {
      var el = $(sel);
      if (el) el.textContent = text == null ? '' : text;
    };
    setText('#pdp-crumb', p.name);
    setText('#pdp-fig', 'Fig. ' + (p.model || 'SF'));
    setText('#pdp-kicker', p.badge || (cat ? cat.name : 'Skyflame'));
    setText('#pdp-category', cat ? cat.name : '');
    setText('#pdp-title', p.name);
    setText('#pdp-model', p.model ? 'Model ' + p.model : 'Skyflame');
    setText('#pdp-tagline', p.tagline || '');
    setText('#pdp-desc', p.description || '');
    var warranty = warrantyText(p);
    var warrantyMeta = $('#pdp-meta-warranty');
    if (warrantyMeta) warrantyMeta.hidden = !warranty;
    setText('#pdp-warranty', warranty);

    var art = $('#pdp-art');
    if (art) {
      art.classList.toggle('pdp__art--photo', hasPhoto(p));
      art.innerHTML = hasPhoto(p)
        ? '<img class="pdp__photo" src="' + esc(p.image) + '" alt="' + esc(p.name) + '">'
        : ART.render(p.art);
    }

    var price = $('#pdp-price');
    if (price) {
      price.textContent = isQuote ? 'Made to order' : formatPrice(p.price);
      price.classList.toggle('is-quote', isQuote);
    }
    var stock = $('#pdp-stock');
    if (stock) {
      var stockCls = 'pdp__stock';
      var stockText = '';
      if (st.soldOut) { stockCls += ' is-out'; stockText = 'Currently sold out — message us for the next availability.'; }
      else if (isQuote) { stockText = 'Made to order · pricing confirmed on WhatsApp'; }
      else if (st.low) { stockCls += ' is-low'; stockText = 'Only ' + st.stock + ' left in this batch'; }
      else if (st.stock !== null) { stockCls += ' is-in'; stockText = 'In stock · ready to dispatch after confirmation'; }
      else { stockCls += ' is-in'; stockText = 'Available to order · confirmed on WhatsApp'; }
      stock.className = stockCls;
      stock.textContent = stockText;
    }

    var featuresEl = $('#pdp-features');
    if (featuresEl) {
      featuresEl.innerHTML = (p.features || []).length
        ? '<ul class="pdp__feature-list">' + p.features.map(function (f) { return '<li>' + icon('check') + '<span>' + esc(f) + '</span></li>'; }).join('') + '</ul>'
        : '';
    }

    var actions = $('#pdp-actions');
    if (actions) {
      if (isQuote) {
        actions.innerHTML =
          '<button class="btn btn--orange btn--lg" type="button" data-quote-open data-product-id="' + esc(p.id) + '">Request a custom quote ' + icon('arrow') + '</button>' +
          '<button class="btn btn--outline btn--lg" type="button" data-pdp-ask="' + esc(p.id) + '">' + icon('wa') + ' Ask on WhatsApp</button>';
      } else if (st.soldOut) {
        actions.innerHTML =
          '<button class="btn btn--ink btn--lg" type="button" disabled>Sold out</button>' +
          '<button class="btn btn--outline btn--lg" type="button" data-pdp-ask="' + esc(p.id) + '">' + icon('wa') + ' Ask when it\'s back</button>';
      } else {
        actions.innerHTML =
          '<div class="qty" aria-label="Quantity">' +
            '<button type="button" data-pdp-dec aria-label="Decrease quantity"' + (state.pdpQty <= 1 ? ' disabled' : '') + '>' + icon('minus') + '</button>' +
            '<span id="pdp-qty-val" aria-live="polite">' + state.pdpQty + '</span>' +
            '<button type="button" data-pdp-inc aria-label="Increase quantity"' + (state.pdpQty >= max ? ' disabled' : '') + '>' + icon('plus') + '</button>' +
          '</div>' +
          '<button class="btn btn--ink btn--lg" type="button" data-pdp-add="' + esc(p.id) + '">' + icon('bag') + ' <span id="pdp-add-label">Add to bag — ' + formatPrice(p.price * state.pdpQty) + '</span></button>' +
          '<button class="btn btn--outline btn--lg" type="button" data-pdp-ask="' + esc(p.id) + '">' + icon('wa') + ' Ask on WhatsApp</button>';
      }
    }

    var specsEl = $('#pdp-specs');
    var specs = p.specs || [];
    if (specsEl) {
      specsEl.innerHTML = specs.map(function (s) {
        return '<div class="pdp__spec"><dt class="mono">' + esc(s.label) + '</dt><dd>' + esc(s.value) + '</dd></div>';
      }).join('');
    }
    if (specsWrap) specsWrap.hidden = specs.length === 0;

    var relatedGrid = $('#related-grid');
    if (relatedGrid) {
      var others = activeProducts().filter(function (x) { return x.id !== p.id; });
      others.sort(function (a, b) {
        return (a.category === p.category ? 0 : 1) - (b.category === p.category ? 0 : 1);
      });
      var picks = others.slice(0, 3);
      relatedGrid.innerHTML = picks.map(productCard).join('');
      if (related) related.hidden = picks.length === 0;
    }
  }

  function updatePdpQty() {
    var p = state.pdpId ? findActive(state.pdpId) : null;
    if (!p) return;
    var st = stockState(p);
    var max = st.stock === null ? 99 : Math.max(1, st.stock);
    state.pdpQty = Math.min(max, Math.max(1, state.pdpQty));
    var val = $('#pdp-qty-val');
    if (val) val.textContent = String(state.pdpQty);
    var dec = $('[data-pdp-dec]');
    var inc = $('[data-pdp-inc]');
    if (dec) dec.disabled = state.pdpQty <= 1;
    if (inc) inc.disabled = state.pdpQty >= max;
    var label = $('#pdp-add-label');
    if (label) label.textContent = 'Add to bag — ' + formatPrice(p.price * state.pdpQty);
  }

  function renderStorefront() {
    var valid = state.category === 'all' || CFG.categories.some(function (c) { return c.id === state.category && activeProducts().some(function (p) { return p.category === c.id; }); });
    if (!valid) state.category = 'all';
    applySettings();
    renderHeroBanner();
    renderHero();
    renderCategories();
    renderFilters();
    renderProducts();
    renderHome();
    renderPdp();
  }

  /* =========================================================
     Search
     ========================================================= */

  function openSearch() {
    var modal = $('#search-modal');
    if (!modal) return;
    openOverlay(modal, '#search-input');
    var input = $('#search-input');
    if (input) { input.value = ''; renderSearch(''); }
  }

  function searchArt(p) {
    return '<span class="search-hit__art' + (hasPhoto(p) ? ' has-photo' : '') + '" aria-hidden="true">' + mediaHtml(p) + '</span>';
  }

  function searchHit(p, categoryName) {
    var price = p.quoteOnly ? 'Made to order' : formatPrice(p.price);
    return '<button class="search-hit" type="button" data-search-result="' + esc(p.id) + '">' +
      searchArt(p) +
      '<span class="search-hit__copy"><small class="mono">' + esc(categoryName) + (p.model ? ' · ' + esc(p.model) : '') + '</small><strong>' + esc(p.name) + '</strong><span>' + price + '</span></span>' +
      icon('arrow') +
    '</button>';
  }

  function renderSearch(query) {
    var wrap = $('#search-results');
    if (!wrap) return;
    var q = String(query || '').trim().toLowerCase();
    var list = activeProducts();
    var results;
    var label;

    if (!q) {
      label = 'Popular right now';
      results = list.filter(function (p) { return p.featured; }).slice(0, 4);
      if (!results.length) results = list.slice(0, 4);
    } else {
      label = 'Results';
      results = list.filter(function (p) {
        var cat = categoryById(p.category);
        var haystack = [p.name, p.model, p.tagline, p.description, cat ? cat.name : '', (p.features || []).join(' ')].join(' ').toLowerCase();
        return q.split(/\s+/).every(function (word) { return haystack.indexOf(word) >= 0; });
      }).slice(0, 8);
    }

    if (!results.length) {
      var ask = 'Assalam-o-Alaikum Skyflame! I was looking for "' + String(query).trim() + '" on your website. Could you help me find it?';
      wrap.innerHTML = '<div class="search-empty"><span class="mono">No matches</span><h3>We couldn\'t find “' + esc(String(query).trim()) + '”.</h3><p>Try a shorter word like “oven”, “heater” or “SF-900” — or just ask us directly.</p><a class="btn btn--wa" href="' + esc(WA.chatUrl(ask)) + '" target="_blank" rel="noopener">' + icon('wa') + ' Ask on WhatsApp</a></div>';
      return;
    }

    wrap.innerHTML = '<p class="search-results__label mono">' + label + ' <span>(' + pad2(results.length) + ')</span></p>' +
      results.map(function (p) {
        var cat = categoryById(p.category);
        return searchHit(p, cat ? cat.name : p.category);
      }).join('');
  }

  /* =========================================================
     Quick view
     ========================================================= */

  function openQuick(id) {
    var p = findActive(id);
    if (!p) { toast('That product is no longer available.', 'error'); return; }
    state.quickId = id;
    state.quickQty = 1;
    renderQuick();
    openOverlay($('#quick-modal'), '.quick__close');
  }

  function renderQuick() {
    var p = findActive(state.quickId);
    var modal = $('#quick-modal');
    if (!p) { if (modal && !modal.hidden) closeOverlay(modal); return; }
    var cat = categoryById(p.category);
    var st = stockState(p);
    var isQuote = p.quoteOnly || p.price === null;
    var warranty = warrantyText(p);
    var artWrap = $('#quick-art');
    var info = $('#quick-info');
    if (!artWrap || !info) return;

    artWrap.setAttribute('data-category', p.category);
    artWrap.classList.toggle('quick__art--photo', hasPhoto(p));
    artWrap.innerHTML =
      (p.badge ? '<span class="badge ' + badgeClass(p.badge) + ' quick__badge">' + esc(p.badge) + '</span>' : '') +
      '<span class="quick__art-ghost mono" aria-hidden="true">' + esc(p.model || 'SKYFLAME') + '</span>' +
      (hasPhoto(p) ? '<span class="quick__photo"><img src="' + esc(p.image) + '" alt="' + esc(p.name) + '"></span>' : ART.render(p.art)) +
      '<span class="quick__art-caption mono">Fig. ' + esc(p.model || 'SF') + ' — ' + esc(cat ? cat.name : p.category) + '</span>';

    var stockLine = '';
    if (st.soldOut) stockLine = '<p class="quick__stock quick__stock--out">Currently sold out — message us for the next availability.</p>';
    else if (isQuote) stockLine = '<p class="quick__stock">Made to order · pricing confirmed on WhatsApp</p>';
    else if (st.low) stockLine = '<p class="quick__stock quick__stock--low">Only ' + st.stock + ' left in this batch</p>';
    else if (st.stock !== null) stockLine = '<p class="quick__stock quick__stock--in">In stock · ready to dispatch after confirmation</p>';

    var features = (p.features || []).length
      ? '<ul class="quick__features">' + p.features.map(function (f) { return '<li>' + icon('check') + '<span>' + esc(f) + '</span></li>'; }).join('') + '</ul>'
      : '';
    var specs = (p.specs || []).length
      ? '<dl class="quick__specs">' + p.specs.map(function (s) { return '<div><dt class="mono">' + esc(s.label) + '</dt><dd>' + esc(s.value) + '</dd></div>'; }).join('') + '</dl>'
      : '';

    var buy;
    if (isQuote) {
      buy = '<div class="quick__actions">' +
        '<button class="btn btn--orange btn--full" type="button" data-quote-open data-product-id="' + esc(p.id) + '">Request a custom quote ' + icon('arrow') + '</button>' +
        '<button class="btn btn--outline btn--full" type="button" data-quick-ask="' + esc(p.id) + '">' + icon('wa') + ' Ask on WhatsApp</button>' +
      '</div>';
    } else if (st.soldOut) {
      buy = '<div class="quick__actions">' +
        '<button class="btn btn--ink btn--full" type="button" disabled>Sold out</button>' +
        '<button class="btn btn--outline btn--full" type="button" data-quick-ask="' + esc(p.id) + '">' + icon('wa') + ' Ask when it\'s back</button>' +
      '</div>';
    } else {
      var max = st.stock === null ? 99 : st.stock;
      buy = '<div class="quick__buy">' +
        '<div class="qty" aria-label="Quantity"><button type="button" data-quick-dec aria-label="Decrease quantity"' + (state.quickQty <= 1 ? ' disabled' : '') + '>' + icon('minus') + '</button><span id="quick-qty" aria-live="polite">' + state.quickQty + '</span><button type="button" data-quick-inc aria-label="Increase quantity"' + (state.quickQty >= max ? ' disabled' : '') + '>' + icon('plus') + '</button></div>' +
        '<button class="btn btn--ink quick__add" type="button" data-quick-add="' + esc(p.id) + '">Add to bag — ' + formatPrice(p.price * state.quickQty) + '</button>' +
      '</div>' +
      '<button class="btn btn--text quick__ask" type="button" data-quick-ask="' + esc(p.id) + '">' + icon('wa') + ' Ask a question on WhatsApp</button>';
    }

    info.innerHTML =
      '<p class="eyebrow quick__eyebrow"><span class="eyebrow__no">' + esc(cat ? cat.name : p.category) + '</span>' + esc(p.model || 'Skyflame') + '</p>' +
      '<h2 id="quick-name" class="quick__name">' + esc(p.name) + '</h2>' +
      '<p class="quick__tagline">' + esc(p.tagline) + '</p>' +
      '<div class="quick__price-row"><strong class="quick__price">' + (isQuote ? 'Made to order' : formatPrice(p.price)) + '</strong>' + stockLine + '</div>' +
      (warranty ? '<p class="quick__warranty mono">' + icon('check') + ' <span>' + esc(warranty) + '</span></p>' : '') +
      '<p class="quick__desc">' + esc(p.description) + '</p>' +
      features + specs + buy +
      '<a class="quick__more" href="product.html?id=' + encodeURIComponent(p.id) + '">View full product details ' + icon('arrow') + '</a>';
  }

  function updateQuickQty() {
    var p = findActive(state.quickId);
    if (!p) return;
    var st = stockState(p);
    var max = st.stock === null ? 99 : Math.max(1, st.stock);
    state.quickQty = Math.min(max, Math.max(1, state.quickQty));
    var qtyEl = $('#quick-qty');
    if (qtyEl) qtyEl.textContent = String(state.quickQty);
    var dec = $('[data-quick-dec]');
    var inc = $('[data-quick-inc]');
    if (dec) dec.disabled = state.quickQty <= 1;
    if (inc) inc.disabled = state.quickQty >= max;
    var add = $('[data-quick-add]');
    if (add) add.textContent = 'Add to bag — ' + formatPrice(p.price * state.quickQty);
  }

  /* =========================================================
     Cart
     ========================================================= */

  function cartArt(item) {
    var live = null;
    try { live = STORE.getProducts().find(function (p) { return p.id === item.productId; }); } catch (e) { live = null; }
    var photo = hasPhoto(live);
    return '<span class="cart-line__art' + (photo ? ' cart-line__art--photo' : '') + '" aria-hidden="true">' +
      (photo ? '<img src="' + esc(live.image) + '" alt="">' : ART.render(item.art || ART.forCategory(item.category))) + '</span>';
  }

  function updateCartStepUI() {
    var snap = CART.snapshot();
    var step = state.cartStep;
    [1, 2, 3].forEach(function (n) {
      var view = document.getElementById('cart-step-' + n);
      if (view) view.hidden = n !== step;
    });
    var foot1 = $('#cart-foot-1');
    var foot2 = $('#cart-foot-2');
    if (foot1) foot1.hidden = !(step === 1 && !snap.isEmpty);
    if (foot2) foot2.hidden = !(step === 2 && !snap.isEmpty);
    $$('.cart-step', $('#cart-drawer')).forEach(function (dot) {
      var n = Number(dot.getAttribute('data-step-dot'));
      dot.classList.toggle('is-active', n === step);
      dot.classList.toggle('is-done', n < step);
      if (n === step) dot.setAttribute('aria-current', 'step'); else dot.removeAttribute('aria-current');
    });
    var summary = $('#cart-summary');
    if (summary) summary.hidden = snap.isEmpty || step === 3;
    var foot = $('#cart-foot');
    if (foot) foot.hidden = step === 3 || (snap.isEmpty && step === 1);
  }

  function renderCart(snap) {
    snap = snap || CART.snapshot();
    var bagCount = $('#bag-count');
    var bagBtn = $('#bag-open');
    var titleCount = $('#cart-title-count');
    if (bagCount) bagCount.textContent = String(snap.count);
    if (bagBtn) bagBtn.classList.toggle('has-items', snap.count > 0);
    if (titleCount) titleCount.textContent = '(' + snap.count + ')';

    var itemsWrap = $('#cart-items');
    var empty = $('#cart-empty');
    if (itemsWrap && empty) {
      empty.hidden = !snap.isEmpty;
      itemsWrap.hidden = snap.isEmpty;
      if (!snap.isEmpty) {
        itemsWrap.innerHTML = snap.items.map(function (item) {
          var atMax = item.stock !== null && item.qty >= item.stock;
          return '<div class="cart-line" data-id="' + esc(item.productId) + '">' +
            cartArt(item) +
            '<div class="cart-line__main">' +
              '<div class="cart-line__top"><h3>' + esc(item.name) + '</h3><button class="cart-line__remove" type="button" data-cart-remove="' + esc(item.productId) + '" aria-label="Remove ' + esc(item.name) + ' from bag">' + icon('trash') + '</button></div>' +
              '<p class="cart-line__meta mono">' + esc(item.model || 'Skyflame') + ' · ' + formatPrice(item.price) + ' each</p>' +
              '<div class="cart-line__bottom">' +
                '<div class="qty qty--sm"><button type="button" data-cart-dec="' + esc(item.productId) + '" aria-label="Decrease quantity"' + (item.qty <= 1 ? ' disabled' : '') + '>' + icon('minus') + '</button><span>' + item.qty + '</span><button type="button" data-cart-inc="' + esc(item.productId) + '" aria-label="Increase quantity"' + (atMax ? ' disabled' : '') + '>' + icon('plus') + '</button></div>' +
                '<strong>' + formatPrice(item.price * item.qty) + '</strong>' +
              '</div>' +
            '</div>' +
          '</div>';
        }).join('');
      } else {
        itemsWrap.innerHTML = '';
      }
    }

    var subtotal = $('#cart-subtotal');
    var total = $('#cart-total');
    if (subtotal) subtotal.textContent = formatPrice(snap.subtotal);
    if (total) total.textContent = formatPrice(snap.subtotal);

    var mini = $('#cart-mini');
    if (mini) {
      mini.innerHTML = '<span><strong>' + snap.count + '</strong> ' + (snap.count === 1 ? 'item' : 'items') + ' in your bag</span>' +
        '<span class="cart-mini__total">' + formatPrice(snap.subtotal) + '</span>' +
        '<button type="button" data-edit-bag>Edit bag</button>';
    }

    if (snap.isEmpty && state.cartStep === 2) state.cartStep = 1;
    if (state.cartStep !== 3) updateCartStepUI();
  }

  function setCartStep(step, silent) {
    state.cartStep = step;
    renderCart();
    if (!silent) {
      var body = $('#cart-body');
      if (body) body.scrollTop = 0;
    }
  }

  function openCart(step) {
    var drawer = $('#cart-drawer');
    if (!drawer) return;
    if (!overlayStack.some(function (x) { return x.el === drawer; })) {
      state.cartStep = step || 1;
      renderCart();
      openOverlay(drawer, '.drawer__panel');
    } else if (step) {
      setCartStep(step);
    }
  }

  function closeCart() {
    closeOverlay($('#cart-drawer'));
  }

  function clearFieldError(field) {
    if (!field) return;
    var form = field.form;
    var name = field.name;
    var error = form ? $('[data-error-for="' + name + '"]', form) : null;
    if (error) error.textContent = '';
    var wrap = field.closest('.field');
    if (wrap) wrap.classList.remove('has-error');
    field.removeAttribute('aria-invalid');
  }

  function setFieldError(form, name, message) {
    var error = $('[data-error-for="' + name + '"]', form);
    var field = form.elements[name];
    if (error) error.textContent = message || '';
    if (field) {
      var wrap = field.closest('.field');
      if (wrap) wrap.classList.toggle('has-error', !!message);
      if (message) field.setAttribute('aria-invalid', 'true'); else field.removeAttribute('aria-invalid');
    }
  }

  var RULES = {
    name: function (v) {
      if (v.length < 2) return 'Please enter your full name.';
      if (v.length > 80) return 'Please keep your name under 80 characters.';
      return '';
    },
    phone: function (v) {
      if (!v) return 'Please enter your WhatsApp number.';
      var digits = v.replace(/\D/g, '');
      if (!/^[+\d\s()\-]+$/.test(v) || digits.length < 10 || digits.length > 15) return 'Enter a valid number, e.g. 03xx xxxxxxx.';
      return '';
    },
    city: function (v) {
      if (v.length < 2) return 'Please enter your city.';
      if (v.length > 60) return 'Please keep the city name under 60 characters.';
      return '';
    },
    address: function (v) {
      if (v.length < 5) return 'Please enter your delivery address.';
      if (v.length > 260) return 'Please keep the address under 260 characters.';
      return '';
    },
    notes: function (v) { return v.length > 500 ? 'Please keep notes under 500 characters.' : ''; },
    requirement: function (v) {
      if (v.length < 3) return 'Tell us briefly what you need.';
      if (v.length > 120) return 'Please keep this under 120 characters.';
      return '';
    },
    details: function (v) { return v.length > 1000 ? 'Please keep details under 1000 characters.' : ''; }
  };

  function validateForm(form, names) {
    var first = null;
    names.forEach(function (name) {
      var field = form.elements[name];
      if (!field) return;
      var value = String(field.value || '').trim();
      var message = RULES[name] ? RULES[name](value) : '';
      setFieldError(form, name, message);
      if (message && !first) first = field;
    });
    if (first) { first.focus(); return false; }
    return true;
  }

  function renderSuccess(order, url) {
    var idEl = $('#success-order-id');
    if (idEl) idEl.textContent = order.id;
    var link = $('#success-wa-link');
    if (link) link.setAttribute('href', url);
    var summary = $('#success-summary');
    if (summary) {
      summary.innerHTML = order.items.map(function (it) {
        return '<div class="success-line"><span>' + it.qty + ' × ' + esc(it.name) + '</span><strong>' + formatPrice(it.price * it.qty) + '</strong></div>';
      }).join('') +
      '<div class="success-line success-line--total"><span>Total <small class="mono">Delivery confirmed on WhatsApp</small></span><strong>' + formatPrice(order.total) + '</strong></div>';
    }
  }

  async function placeOrder(form) {
    if (state.cartStep !== 2) return;
    var fields = ['name', 'phone', 'city', 'address', 'notes'];
    if (!validateForm(form, fields)) return;
    var snap = CART.snapshot();
    if (snap.isEmpty) {
      setCartStep(1);
      toast('Your bag is empty. Add an appliance first.', 'error');
      return;
    }
    var customer = {
      name: String(form.elements.name.value || '').trim(),
      phone: String(form.elements.phone.value || '').trim(),
      city: String(form.elements.city.value || '').trim(),
      address: String(form.elements.address.value || '').trim(),
      notes: String(form.elements.notes.value || '').trim()
    };
    var order = {
      id: STORE.makeOrderId(),
      createdAt: new Date().toISOString(),
      status: 'pending',
      paymentStatus: 'unpaid',
      source: 'website',
      customer: customer,
      items: snap.items.map(function (it) { return { productId: it.productId, name: it.name, model: it.model, category: it.category, art: it.art, price: it.price, qty: it.qty }; }),
      subtotal: snap.subtotal,
      total: snap.subtotal,
      adminNote: ''
    };
    var saved;
    try {
      order.whatsappMessage = WA.buildOrderMessage(order);
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) {
        try { saved = await STORE.submitOrderCloud(order); }
        catch (cloudErr) { console.warn('Cloud order save failed, using local fallback', cloudErr); saved = STORE.addOrder(order); }
      } else {
        saved = STORE.addOrder(order);
      }
    } catch (err) {
      toast(err && err.message ? err.message : 'Could not save your order. Please try WhatsApp directly.', 'error');
      return;
    }
    var url = WA.chatUrl(saved.whatsappMessage);
    state.lastOrder = { record: saved, url: url };
    var opened = WA.open(url);

    renderSuccess(saved, url);
    state.cartStep = 3;
    updateCartStepUI();
    try { CART.clear(); } catch (e) { /* bag still clears on next load */ }
    form.reset();
    fields.forEach(function (name) { clearFieldError(form.elements[name]); });
    var body = $('#cart-body');
    if (body) body.scrollTop = 0;
    toast(opened ? 'Order passed to WhatsApp — send the message to confirm.' : 'Order saved. Tap the button to open WhatsApp.', opened ? 'success' : 'info');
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

  /* =========================================================
     Quote modal
     ========================================================= */

  function openQuote(productId) {
    var modal = $('#quote-modal');
    if (!modal) return;
    var product = productId ? findActive(productId) : null;
    state.quoteProduct = product;
    var form = $('#quote-form');
    var formWrap = $('#quote-form-wrap');
    var success = $('#quote-success');
    var context = $('#quote-context');
    var submit = $('#quote-submit');
    if (form) {
      form.reset();
      ['name', 'phone', 'city', 'requirement', 'details'].forEach(function (name) { clearFieldError(form.elements[name]); });
    }
    if (formWrap) formWrap.hidden = false;
    if (success) success.hidden = true;
    if (submit) { submit.disabled = false; submit.innerHTML = icon('wa') + ' Send enquiry on WhatsApp'; }
    if (context) {
      if (product) {
        context.hidden = false;
        context.innerHTML = 'Enquiring about: <strong>' + esc(product.name) + '</strong>';
      } else {
        context.hidden = true;
        context.textContent = '';
      }
    }
    if (form && product && form.elements.requirement) form.elements.requirement.value = product.name;
    var quoteArt = $('#quote-art');
    if (quoteArt) quoteArt.innerHTML = product && hasPhoto(product) ? '<img src="' + esc(product.image) + '" alt="' + esc(product.name) + '">' : ART.render('custom');
    openOverlay(modal, product ? '#q-name' : '#q-name');
  }

  async function submitQuote(form) {
    if (!validateForm(form, ['name', 'phone', 'city', 'requirement', 'details'])) return;
    var data = {
      name: String(form.elements.name.value || '').trim(),
      phone: String(form.elements.phone.value || '').trim(),
      city: String(form.elements.city.value || '').trim(),
      requirement: String(form.elements.requirement.value || '').trim(),
      details: String(form.elements.details.value || '').trim()
    };
    var message = WA.buildQuoteMessage(data);
    var url = WA.chatUrl(message);
    var payload = {
      name: data.name,
      phone: data.phone,
      city: data.city,
      type: data.requirement,
      message: data.details ? (data.requirement + ' — ' + data.details) : data.requirement,
      source: 'website'
    };
    var record;
    try {
      if (window.SF_CLOUD && window.SF_CLOUD.isEnabled()) {
        try { record = await STORE.submitInquiryCloud(payload); }
        catch (cloudErr) { console.warn('Cloud enquiry save failed, using local fallback', cloudErr); record = STORE.addInquiry(payload); }
      } else {
        record = STORE.addInquiry(payload);
      }
    } catch (err) {
      record = { id: 'INQ-' + Date.now().toString(36).toUpperCase() };
    }
    var opened = WA.open(url);
    var formWrap = $('#quote-form-wrap');
    var success = $('#quote-success');
    if (formWrap) formWrap.hidden = true;
    if (success) success.hidden = false;
    var ref = $('#quote-ref'); if (ref) ref.textContent = record.id;
    var link = $('#quote-wa-link'); if (link) link.setAttribute('href', url);
    var focusTarget = link || success;
    if (focusTarget && focusTarget.focus) {
      if (!focusTarget.hasAttribute('tabindex') && focusTarget.tagName !== 'A') focusTarget.setAttribute('tabindex', '-1');
      focusTarget.focus({ preventScroll: true });
    }
    toast(opened ? 'Enquiry passed to WhatsApp.' : 'Enquiry saved — tap the button to open WhatsApp.', opened ? 'success' : 'info');
  }

  /* =========================================================
     Mobile menu
     ========================================================= */

  function openMobileMenu() {
    var menu = $('#mobile-menu');
    var btn = $('#menu-open');
    if (!menu) return;
    openOverlay(menu, '#menu-close');
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }

  function closeMobileMenu() {
    var menu = $('#mobile-menu');
    var btn = $('#menu-open');
    if (!menu) return;
    closeOverlay(menu);
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  /* =========================================================
     Event wiring
     ========================================================= */

  function bindEvents() {
    // Header + mobile nav
    var bagOpen = $('#bag-open'); if (bagOpen) bagOpen.addEventListener('click', function () { openCart(1); });
    var searchOpen = $('#search-open'); if (searchOpen) searchOpen.addEventListener('click', openSearch);
    var menuOpen = $('#menu-open'); if (menuOpen) menuOpen.addEventListener('click', openMobileMenu);
    var menuClose = $('#menu-close'); if (menuClose) menuClose.addEventListener('click', closeMobileMenu);

    var mobileMenu = $('#mobile-menu');
    if (mobileMenu) {
      mobileMenu.addEventListener('click', function (e) {
        var link = e.target.closest('a[href^="#"]');
        if (!link) return;
        e.preventDefault();
        var id = link.getAttribute('href').slice(1);
        closeMobileMenu();
        if (id) setTimeout(function () { scrollToId(id); }, 60);
      });
    }

    // Header scroll state
    var header = $('#site-header');
    if (header) {
      var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 12); };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }

    // Catalogue filters + sort
    var filters = $('#catalogue-filters');
    if (filters) {
      filters.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-filter]');
        if (btn) setCategory(btn.getAttribute('data-filter'));
      });
    }
    var resetFilter = $('[data-filter-reset]');
    if (resetFilter) resetFilter.addEventListener('click', function () { setCategory('all'); });
    var sort = $('#catalogue-sort');
    if (sort) sort.addEventListener('change', function () { state.sort = sort.value; renderProducts(); });

    // Global delegated clicks
    document.addEventListener('click', function (e) {
      var jump = e.target.closest('[data-category-jump], [data-filter-jump]');
      if (jump) {
        var catId = jump.getAttribute('data-category-jump') || jump.getAttribute('data-filter-jump');
        // On the shop page, filter in place. On other pages, follow the link to shop.html?category=...
        if ($('#product-grid')) {
          e.preventDefault();
          setCategory(catId, { scroll: true });
        }
        return;
      }

      var view = e.target.closest('[data-quick-view]');
      if (view) {
        e.preventDefault();
        var viewId = view.getAttribute('data-quick-view');
        if (PAGE === 'product') { window.location.href = 'product.html?id=' + encodeURIComponent(viewId); return; }
        openQuick(viewId);
        return;
      }

      var pdpAdd = e.target.closest('[data-pdp-add]');
      if (pdpAdd) {
        e.preventDefault();
        var pa = findActive(pdpAdd.getAttribute('data-pdp-add'));
        if (!pa) { toast('That product is no longer available.', 'error'); return; }
        var pr = CART.add(pa, state.pdpQty);
        if (pr.ok) {
          var pbag = $('#bag-open');
          if (pbag) { pbag.classList.remove('is-bump'); void pbag.offsetWidth; pbag.classList.add('is-bump'); }
          openCart(1);
          toast(pa.name + ' added to your bag.');
        } else if (pr.reason === 'stock') {
          toast('Only ' + pr.stock + ' of ' + pa.name + ' available.', 'error');
          state.pdpQty = Math.max(1, pr.stock || 1);
          updatePdpQty();
        } else if (pr.reason === 'out') {
          toast(pa.name + ' is currently sold out.', 'error');
        } else {
          toast('That product is not available to add right now.', 'error');
        }
        return;
      }

      var pdpAsk = e.target.closest('[data-pdp-ask]');
      if (pdpAsk) {
        e.preventDefault();
        var pap = findActive(pdpAsk.getAttribute('data-pdp-ask'));
        if (pap) {
          var pOpened = WA.openChat(WA.productEnquiryMessage(pap));
          if (!pOpened) toast('Pop-up blocked — message us on WhatsApp at ' + STORE.getSettings().phoneDisplay + '.', 'info');
        }
        return;
      }

      var pdpDec = e.target.closest('[data-pdp-dec]');
      if (pdpDec) { state.pdpQty -= 1; updatePdpQty(); return; }
      var pdpInc = e.target.closest('[data-pdp-inc]');
      if (pdpInc) { state.pdpQty += 1; updatePdpQty(); return; }

      var add = e.target.closest('[data-add]');
      if (add) {
        e.preventDefault();
        var product = findActive(add.getAttribute('data-add'));
        if (!product) { toast('That product is no longer available.', 'error'); return; }
        var res = CART.add(product, 1);
        if (res.ok) {
          var bag = $('#bag-open');
          if (bag) { bag.classList.remove('is-bump'); void bag.offsetWidth; bag.classList.add('is-bump'); }
          openCart(1);
          toast(product.name + ' added to your bag.');
        } else if (res.reason === 'stock') {
          toast('Only ' + res.stock + ' of ' + product.name + ' available.', 'error');
        } else if (res.reason === 'out') {
          toast(product.name + ' is currently sold out.', 'error');
        } else {
          toast('That product is not available to add right now.', 'error');
        }
        return;
      }

      var quoteBtn = e.target.closest('[data-quote-open]');
      if (quoteBtn) {
        e.preventDefault();
        var quickModal = $('#quick-modal');
        if (quickModal && !quickModal.hidden) closeOverlay(quickModal);
        openQuote(quoteBtn.getAttribute('data-product-id'));
        return;
      }

      var quickViewModal = e.target.closest('[data-close-quick]');
      if (quickViewModal) { closeOverlay($('#quick-modal')); return; }

      var closeSearchBtn = e.target.closest('[data-close-search]');
      if (closeSearchBtn) { closeOverlay($('#search-modal')); return; }

      var closeQuoteBtn = e.target.closest('[data-close-quote]');
      if (closeQuoteBtn) { closeOverlay($('#quote-modal')); return; }

      var result = e.target.closest('[data-search-result]');
      if (result) {
        var rid = result.getAttribute('data-search-result');
        closeOverlay($('#search-modal'));
        if (PAGE === 'product') { window.location.href = 'product.html?id=' + encodeURIComponent(rid); return; }
        openQuick(rid);
        return;
      }

      var ask = e.target.closest('[data-quick-ask]');
      if (ask) {
        e.preventDefault();
        var ap = findActive(ask.getAttribute('data-quick-ask'));
        if (ap) {
          var opened = WA.openChat(WA.productEnquiryMessage(ap));
          if (!opened) toast('Pop-up blocked — message us on WhatsApp at ' + STORE.getSettings().phoneDisplay + '.', 'info');
        }
        return;
      }

      var quickAdd = e.target.closest('[data-quick-add]');
      if (quickAdd) {
        e.preventDefault();
        var qp = findActive(quickAdd.getAttribute('data-quick-add'));
        if (!qp) return;
        var qr = CART.add(qp, state.quickQty);
        if (qr.ok) {
          toast(qp.name + ' added to your bag.');
          closeOverlay($('#quick-modal'));
          openCart(1);
        } else if (qr.reason === 'stock') {
          toast('Only ' + qr.stock + ' of ' + qp.name + ' available.', 'error');
          state.quickQty = Math.max(1, qr.stock || 1);
          renderQuick();
        } else {
          toast('That product is not available to add right now.', 'error');
        }
        return;
      }

      var qDec = e.target.closest('[data-quick-dec]');
      if (qDec) { state.quickQty -= 1; updateQuickQty(); return; }
      var qInc = e.target.closest('[data-quick-inc]');
      if (qInc) { state.quickQty += 1; updateQuickQty(); return; }
    });

    // Search input
    var searchInput = $('#search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () { renderSearch(searchInput.value); });
      searchInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          var first = $('#search-results [data-search-result]');
          if (first) first.click();
        }
      });
    }

    // Cart drawer
    var drawer = $('#cart-drawer');
    if (drawer) {
      drawer.addEventListener('click', function (e) {
        if (e.target.closest('[data-close-cart]')) { closeCart(); return; }
        var inc = e.target.closest('[data-cart-inc]');
        if (inc) { CART.increment(inc.getAttribute('data-cart-inc')); return; }
        var dec = e.target.closest('[data-cart-dec]');
        if (dec) { CART.decrement(dec.getAttribute('data-cart-dec')); return; }
        var rem = e.target.closest('[data-cart-remove]');
        if (rem) {
          var rid = rem.getAttribute('data-cart-remove');
          CART.remove(rid);
          toast('Item removed from your bag.');
          return;
        }
        if (e.target.closest('[data-edit-bag]')) { setCartStep(1); return; }
      });
    }
    var toDetails = $('#to-details');
    if (toDetails) {
      toDetails.addEventListener('click', function () {
        if (CART.snapshot().isEmpty) return;
        setCartStep(2);
        var form = $('#checkout-form');
        if (form) {
          var firstEmpty = ['name', 'phone', 'city', 'address'].map(function (n) { return form.elements[n]; }).find(function (f) { return f && !String(f.value || '').trim(); });
          setTimeout(function () { if (firstEmpty) firstEmpty.focus({ preventScroll: true }); }, 80);
        }
      });
    }
    var backToBag = $('#back-to-bag'); if (backToBag) backToBag.addEventListener('click', function () { setCartStep(1); });
    var checkoutForm = $('#checkout-form');
    if (checkoutForm) {
      checkoutForm.addEventListener('submit', function (e) { e.preventDefault(); placeOrder(checkoutForm); });
      checkoutForm.addEventListener('input', function (e) { if (e.target && e.target.name) clearFieldError(e.target); });
    }
    var copyBtn = $('#copy-order-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        if (!state.lastOrder) return;
        copyText(state.lastOrder.record.whatsappMessage).then(function (ok) {
          toast(ok ? 'Order details copied — paste them into WhatsApp.' : 'Could not copy automatically. Please select and copy manually.', ok ? 'success' : 'error');
        });
      });
    }

    // Quote form
    var quoteForm = $('#quote-form');
    if (quoteForm) {
      quoteForm.addEventListener('submit', function (e) { e.preventDefault(); submitQuote(quoteForm); });
      quoteForm.addEventListener('input', function (e) { if (e.target && e.target.name) clearFieldError(e.target); });
    }
  }

  function initReveal() {
    var els = $$('.reveal');
    if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add('is-in'); obs.unobserve(entry.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -48px 0px' });
    els.forEach(function (el) { obs.observe(el); });
  }

  function initActiveNav() {
    // Page-level current links are set in markup; only the home page highlights sections on scroll.
    if (PAGE !== 'home') return;
    var sectionNav = { featured: 'shop', anatomy: 'product', story: 'story' };
    var sections = Object.keys(sectionNav).map(function (id) { return document.getElementById(id); }).filter(Boolean);
    if (!('IntersectionObserver' in window) || !sections.length) return;
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var navKey = sectionNav[entry.target.id];
        $$('[data-nav]').forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('data-nav') === navKey); });
      });
    }, { rootMargin: '-42% 0px -52% 0px', threshold: 0 });
    sections.forEach(function (s) { obs.observe(s); });
  }

  async function init() {
    if (PAGE === 'shop') {
      var initialCat = queryParam('category');
      if (initialCat && CFG.categories.some(function (c) { return c.id === initialCat; })) state.category = initialCat;
    }
    bindEvents();
    renderStorefront();
    renderCart(CART.snapshot());
    initReveal();
    initActiveNav();
    if (window.SF_CLOUD) {
      try {
        var cloudReady = window.SF_CLOUD.whenReady ? await window.SF_CLOUD.whenReady(6000) : window.SF_CLOUD.isEnabled();
        if (cloudReady && window.SF_CLOUD.isEnabled()) {
          await STORE.syncCloud();
          renderStorefront();
          renderCart(CART.snapshot());
        }
      } catch (e) { console.warn('Cloud sync failed', e); }
    }

    var yearEls = $$('[data-year]');
    yearEls.forEach(function (el) { el.textContent = String(new Date().getFullYear()); });

    CART.onChange(function (snap) {
      renderCart(snap);
    });

    STORE.on('products', function () {
      renderStorefront();
      var modal = $('#quick-modal');
      if (modal && !modal.hidden && state.quickId && !findActive(state.quickId)) closeOverlay(modal, { noRestore: true });
    });

    STORE.on('settings', function () { applySettings(); renderHeroBanner(); renderHero(); });
  STORE.on('sync', function () { renderStorefront(); renderCart(CART.snapshot()); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
