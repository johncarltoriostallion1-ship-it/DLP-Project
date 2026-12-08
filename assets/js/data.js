// Loads editable content (contact details, products, gallery, FAQ, reviews) from the admin panel database
// and renders the store. If the database can't be reached, the built-in content stays as-is.
(() => {
  const C = window.DLP_CONFIG;
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const CART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>';
  const MSG_IC = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.4 2 2 6.1 2 11.3c0 2.9 1.4 5.5 3.7 7.2V22l3.4-1.9c.9.3 1.9.4 2.9.4 5.6 0 10-4.1 10-9.3S17.6 2 12 2zm1 12.5l-2.6-2.7-5 2.7 5.5-5.8 2.6 2.7 4.9-2.7-5.4 5.8z"/></svg>';
  const msgr = () => (window.DLP && DLP.settings && DLP.settings.messenger_url) || 'https://m.me/115614944941589';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const peso = (n) => '₱' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const CAT_LABEL = { os: 'Operating System', office: 'Productivity', dev: 'Business & Design', security: 'Security' };
  const KEYS = [['visio', 'g-vis', 'V'], ['project', 'g-prj', 'P'], ['sql', 'g-sql', 'S'], ['autocad', 'g-cad', 'A'],
    ['quickbooks', 'g-qb', 'Q'], ['windows', 'g-win', 'W'], ['office', 'g-off', 'O'], ['norton', 'g-sec', 'N'],
    ['mcafee', 'g-sec', 'M'], ['eset', 'g-sec', 'E']];
  const CAT_GLYPH = { os: 'g-win', office: 'g-off', dev: 'g-sql', security: 'g-sec' };
  const glyph = (p) => {
    const n = String(p.name || '').toLowerCase();
    const k = KEYS.find(([w]) => n.includes(w));
    return k ? [k[1], k[2]] : [CAT_GLYPH[p.category] || 'g-win', (String(p.name || '?').trim()[0] || '?').toUpperCase()];
  };
  const hasPrice = (p) => p.price_amount !== null && p.price_amount !== undefined && p.price_amount !== '';
  const priceHTML = (p) => {
    if (!hasPrice(p)) return `<span class="ask">${p.price ? esc(p.price) : 'Message for price'}</span>`;
    const sale = p.compare_at && Number(p.compare_at) > Number(p.price_amount);
    return `<b class="now">${peso(p.price_amount)}</b>${sale ? `<s>${peso(p.compare_at)}</s><span class="save">Save ${Math.round((1 - p.price_amount / p.compare_at) * 100)}%</span>` : ''}`;
  };

  function productCard(p) {
    const [g, ch] = glyph(p);
    const feats = (p.features || []).slice(0, 3).map(f => `<li>${esc(f)}</li>`).join('');
    const url = `product.html?p=${encodeURIComponent(p.slug)}`;
    const sale = hasPrice(p) && p.compare_at && Number(p.compare_at) > Number(p.price_amount);
    const btns = hasPrice(p)
      ? `<button class="btn btn-primary add-cart" data-slug="${esc(p.slug)}">${CART} Add to cart</button><a href="${url}" class="btn btn-ghost">View</a>`
      : `<a href="${esc(msgr())}" target="_blank" rel="noopener" class="btn btn-ghost" data-l="messenger">${MSG_IC} Ask for price</a>`;
    const img = p.image_url ? `<a href="${url}" class="prod-img" tabindex="-1"><img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy"></a>`
      : `<a href="${url}" class="prod-img ph ${g}" tabindex="-1" aria-hidden="true"><span class="ph-l">${esc(ch)}</span><span class="ph-n">${esc(p.name)}</span></a>`;
    return `<article class="prod reveal in has-img" data-cat="${esc(p.category)}" data-name="${esc(String(p.name).toLowerCase())}">
 ${sale ? '<span class="sale-flag">Sale</span>' : ''}${img}
 <div class="top"><span class="cat">${esc(p.label || CAT_LABEL[p.category] || '')}</span></div>
 <h3><a href="${url}">${esc(p.name)}</a></h3><p>${esc(p.description)}</p><ul>${feats}</ul>
 <div class="price-row${hasPrice(p) ? ' has' : ''}">${priceHTML(p)}</div>
 <div class="prod-btns">${btns}</div>
</article>`;
  }

  const DLP = window.DLP = { esc, peso, glyph, hasPrice, priceHTML, productCard, CAT_LABEL, settings: null, products: null };
  let resolveSettings, resolveProducts;
  DLP.settingsReady = new Promise(r => resolveSettings = r);
  DLP.productsReady = new Promise(r => resolveProducts = r);

  const ok = !!(C && C.key && !String(C.key).startsWith('PASTE'));
  DLP.online = ok;
  DLP.api = (path, opts = {}) => fetch(`${C.url}/rest/v1/${path}`, {
    ...opts, headers: { apikey: C.key, Authorization: `Bearer ${C.key}`, 'Content-Type': 'application/json', ...(opts.headers || {}) }
  }).then(async r => { const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch { j = t; } if (!r.ok) throw new Error((j && (j.message || j.hint)) || ('Error ' + r.status)); return j; });

  // ---- policies (plain text: blank line = new paragraph, "- " = bullet) ----
  function policyHTML(text) {
    const out = []; let list = [];
    const flush = () => { if (list.length) { out.push('<ul>' + list.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>'); list = []; } };
    String(text || '').split('\n').forEach(line => {
      line = line.trim();
      if (!line) { flush(); return; }
      if (line.startsWith('- ')) list.push(line.slice(2)); else { flush(); out.push(`<p>${esc(line)}</p>`); }
    });
    flush(); return out.join('');
  }
  DLP.policyHTML = policyHTML;

  // ---- analytics (Meta Pixel + Google Analytics 4), loaded only when IDs are set in the admin panel ----
  DLP.track = () => {};
  function initAnalytics(s) {
    const pixel = /^\d{6,20}$/.test(String(s.meta_pixel_id || '').trim()) ? String(s.meta_pixel_id).trim() : '';
    const ga = /^G-[A-Z0-9]{4,15}$/i.test(String(s.ga4_id || '').trim()) ? String(s.ga4_id).trim().toUpperCase() : '';
    if (pixel && !window.fbq) {
      !function (f, b, e, v, n, t, s2) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s2 = b.getElementsByTagName(e)[0]; s2.parentNode.insertBefore(t, s2) }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', pixel); window.fbq('track', 'PageView');
    }
    if (ga && !window.gtag) {
      const t = document.createElement('script'); t.async = true; t.src = 'https://www.googletagmanager.com/gtag/js?id=' + ga; document.head.appendChild(t);
      window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date()); window.gtag('config', ga);
    }
    const GA = { AddToCart: 'add_to_cart', InitiateCheckout: 'begin_checkout', Purchase: 'purchase', ViewContent: 'view_item' };
    DLP.track = (ev, data = {}) => {
      try { if (window.fbq) window.fbq('track', ev, data); } catch { }
      try { if (window.gtag) window.gtag('event', GA[ev] || ev, { currency: data.currency, value: data.value, transaction_id: data.order_no, items: (data.content_ids || []).map(id => ({ item_id: id })) }); } catch { }
    };
  }

  function applySettings(s) {
    if (!s) return;
    initAnalytics(s);
    document.querySelectorAll('[data-policy]').forEach(el => { const t = s[el.dataset.policy]; if (t && t.trim()) el.innerHTML = policyHTML(t); });
    const tel = '+63' + String(s.phone || '').replace(/\D/g, '').replace(/^0/, '').replace(/^63/, '');
    const set = (sel, fn) => document.querySelectorAll(sel).forEach(fn);
    if (s.phone) { set('[data-s="phone"]', e => e.textContent = s.phone); set('[data-l="tel"]', e => e.href = 'tel:' + tel); }
    if (s.email) { set('[data-s="email"]', e => e.textContent = s.email); set('[data-l="mailto"]', e => e.href = 'mailto:' + s.email); }
    if (s.facebook_url) set('[data-l="facebook"]', e => e.href = s.facebook_url);
    if (s.messenger_url) set('[data-l="messenger"]', e => e.href = s.messenger_url);
    if (s.whatsapp_number) set('[data-l="whatsapp"]', e => e.href = 'https://wa.me/' + String(s.whatsapp_number).replace(/\D/g, ''));
    if (s.tiktok_url) set('[data-l="tiktok"]', e => { e.href = s.tiktok_url; e.hidden = false; });
    if (s.address) set('[data-s="address"]', e => e.textContent = s.address);
    if (s.hours) set('[data-s="hours"]', e => e.textContent = s.hours);
    ['announce_title', 'announce_text', 'announce_button'].forEach(k => { if (s[k]) set(`[data-s="${k}"]`, e => e.textContent = s[k]); });
    if (s.announce_link) set('[data-l="announce"]', e => e.href = s.announce_link);
  }

  function applyProducts(list) {
    const grid = document.getElementById('product-grid');
    if (grid) { grid.innerHTML = list.map(productCard).join(''); document.dispatchEvent(new CustomEvent('dlp:shop-rendered')); }
    const featured = document.getElementById('featured-grid');
    if (featured) {
      let f = list.filter(p => p.featured);
      if (!f.length) f = list.filter(hasPrice);
      if (f.length) featured.innerHTML = f.slice(0, 6).map(productCard).join('');
    }
    const hero = document.getElementById('hero-deals');
    if (hero) {
      let f = list.filter(p => p.featured && hasPrice(p));
      if (f.length < 3) f = f.concat(list.filter(p => hasPrice(p) && !f.includes(p)));
      if (f.length < 3) f = f.concat(list.filter(p => !f.includes(p)));
      const [m, ...rest] = f;
      if (m) {
        const [g, ch] = glyph(m); const url = `product.html?p=${encodeURIComponent(m.slug)}`;
        const media = m.image_url ? `<img class="hd-img" src="${esc(m.image_url)}" alt="${esc(m.name)}">` : `<span class="hd-glyph ${g}">${esc(ch)}</span>`;
        const sale = hasPrice(m) && m.compare_at && Number(m.compare_at) > Number(m.price_amount);
        hero.innerHTML = `<div class="hd-label"><span class="hd-dot"></span>Today’s best sellers</div>
          <div class="hd-main">${sale ? '<span class="sale-flag">Sale</span>' : ''}<a href="${url}" class="hd-media">${media}</a>
            <span class="hd-tag">${esc(m.label || CAT_LABEL[m.category] || '')}</span>
            <a href="${url}" class="hd-name">${esc(m.name)}</a>
            <span class="hd-desc">${esc(m.description)}</span>
            <span class="hd-price">${priceHTML(m)}</span>
            <div class="hd-btns">${hasPrice(m) ? `<button class="btn btn-primary add-cart" data-slug="${esc(m.slug)}">${CART} Add to cart</button><a href="${url}" class="btn btn-ghost">View</a>` : `<a href="${url}" class="btn btn-primary">View product ${ARROW}</a>`}</div></div>
          <div class="hd-minis">${rest.slice(0, 2).map(p => { const [g2, c2] = glyph(p); return `<a href="product.html?p=${encodeURIComponent(p.slug)}" class="hd-mini">${p.image_url ? `<img class="hd-glyph sm" src="${esc(p.image_url)}" alt="">` : `<span class="hd-glyph sm ${g2}">${esc(c2)}</span>`}<span><b>${esc(p.name)}</b><small>${hasPrice(p) ? peso(p.price_amount) : 'Ask for price'} →</small></span></a>`; }).join('')}</div>`;
      }
    }
    document.querySelectorAll('select#product').forEach(sel => {
      const want = new URLSearchParams(location.search).get('product') || sel.value;
      sel.innerHTML = list.map(p => `<option value="${esc(p.slug)}">${esc(p.name)}</option>`).join('') + '<option value="other">Other / Not sure yet</option>';
      if ([...sel.options].some(o => o.value === want)) sel.value = want;
    });
    document.querySelectorAll('[data-s="product-count"]').forEach(e => e.textContent = list.length);
  }

  function applyGallery(list) {
    const grid = document.getElementById('gallery-grid');
    if (grid) {
      grid.innerHTML = list.length ? list.map(g => `<figure class="g-item reveal in" data-full="${esc(g.image_url)}">
  <img src="${esc(g.image_url)}" alt="${esc(g.title || 'Digital License Pro photo')}" loading="lazy">
  ${(g.title || g.caption) ? `<figcaption class="cap">${g.title ? `<b>${esc(g.title)}</b>` : ''}${esc(g.caption)}</figcaption>` : ''}</figure>`).join('')
        : '<p class="g-empty">Photos coming soon.</p>';
    }
    const teaser = document.getElementById('gallery-teaser');
    if (teaser && list.length) {
      teaser.innerHTML = list.slice(0, 2).map(g => `<a class="g-item reveal in" href="gallery.html"><img src="${esc(g.image_url)}" alt="${esc(g.title || 'Digital License Pro photo')}" loading="lazy">${g.title ? `<span class="cap">${esc(g.title)}</span>` : ''}</a>`).join('');
    }
  }

  function applyFaqs(list) {
    const el = document.getElementById('faq-list');
    if (!el || !list.length) return;
    el.innerHTML = list.map(f => `<details><summary>${esc(f.question)}</summary><p>${esc(f.answer)}</p></details>`).join('');
  }

  const stars = (n) => { n = Math.max(1, Math.min(5, Number(n) || 5)); return '★'.repeat(n) + '<i>' + '★'.repeat(5 - n) + '</i>'; };
  const reviewCard = (r) => `<figure class="rev reveal in"><div class="rev-stars" aria-label="${esc(r.rating)} out of 5">${stars(r.rating)}</div>
    <blockquote>${esc(r.message)}</blockquote>
    <figcaption><span class="rev-av">${esc((String(r.name).trim()[0] || '?').toUpperCase())}</span><span><b>${esc(r.name)}</b><small>${esc([r.product, r.location].filter(Boolean).join(' · '))}</small></span></figcaption></figure>`;
  function applyReviews(list) {
    if (!list || !list.length) return;
    const g = document.getElementById('reviews-grid');
    if (g) g.innerHTML = list.map(reviewCard).join('');
    const h = document.getElementById('reviews-home-grid');
    if (h) { h.innerHTML = list.slice(0, 3).map(reviewCard).join(''); document.getElementById('reviews-home').hidden = false; }
  }

  if (!ok) { resolveSettings(null); resolveProducts(null); return; }
  DLP.api('settings?select=*&id=eq.1').then(r => { DLP.settings = (r && r[0]) || null; applySettings(DLP.settings); resolveSettings(DLP.settings); })
    .catch(() => resolveSettings(null));
  DLP.api('products?select=*&is_active=eq.true&order=sort.asc,created_at.asc').then(list => {
    DLP.products = list || []; if (DLP.products.length) applyProducts(DLP.products); resolveProducts(DLP.products);
  }).catch(() => resolveProducts(null));
  if (document.getElementById('gallery-grid') || document.getElementById('gallery-teaser'))
    DLP.api('gallery?select=*&order=sort.asc,created_at.asc').then(applyGallery).catch(() => {});
  if (document.getElementById('faq-list'))
    DLP.api('faqs?select=*&order=sort.asc,created_at.asc').then(applyFaqs).catch(() => {});
  if (document.getElementById('reviews-grid') || document.getElementById('reviews-home-grid'))
    DLP.api('testimonials?select=*&is_active=eq.true&order=sort.asc,created_at.asc').then(applyReviews).catch(() => {});
})();
