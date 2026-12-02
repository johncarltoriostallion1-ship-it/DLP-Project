// Loads editable content (contact details, products, gallery) from the admin panel database.
// If the database can't be reached, the built-in content in the page stays as-is.
(() => {
  const C = window.DLP_CONFIG;
  if (!C || !C.key || C.key.startsWith('PASTE')) return;
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const get = (path) => fetch(`${C.url}/rest/v1/${path}`, { headers: { apikey: C.key, Authorization: `Bearer ${C.key}` } })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });

  const CAT_LABEL = { os: 'Operating System', office: 'Productivity', dev: 'Business & Design', security: 'Security' };
  const KEYS = [['visio', 'g-vis', 'V'], ['project', 'g-prj', 'P'], ['sql', 'g-sql', 'S'], ['autocad', 'g-cad', 'A'],
    ['quickbooks', 'g-qb', 'Q'], ['windows', 'g-win', 'W'], ['office', 'g-off', 'O'], ['norton', 'g-sec', 'N'],
    ['mcafee', 'g-sec', 'M'], ['eset', 'g-sec', 'E']];
  const CAT_GLYPH = { os: 'g-win', office: 'g-off', dev: 'g-sql', security: 'g-sec' };
  const glyph = (p) => {
    const n = p.name.toLowerCase();
    const k = KEYS.find(([w]) => n.includes(w));
    return k ? [k[1], k[2]] : [CAT_GLYPH[p.category] || 'g-win', (p.name.trim()[0] || '?').toUpperCase()];
  };
  const priceTag = (p) => p.price ? esc(p.price) : 'Message for price';

  function applySettings(s) {
    if (!s) return;
    const tel = '+63' + String(s.phone || '').replace(/\D/g, '').replace(/^0/, '').replace(/^63/, '');
    const set = (sel, fn) => document.querySelectorAll(sel).forEach(fn);
    if (s.phone) { set('[data-s="phone"]', e => e.textContent = s.phone); set('[data-l="tel"]', e => e.href = 'tel:' + tel); }
    if (s.email) { set('[data-s="email"]', e => e.textContent = s.email); set('[data-l="mailto"]', e => e.href = 'mailto:' + s.email); }
    if (s.facebook_url) set('[data-l="facebook"]', e => e.href = s.facebook_url);
    if (s.messenger_url) set('[data-l="messenger"]', e => e.href = s.messenger_url);
    if (s.whatsapp_number) set('[data-l="whatsapp"]', e => e.href = 'https://wa.me/' + String(s.whatsapp_number).replace(/\D/g, ''));
    if (s.address) set('[data-s="address"]', e => e.textContent = s.address);
    if (s.hours) set('[data-s="hours"]', e => e.textContent = s.hours);
    ['announce_title', 'announce_text', 'announce_button'].forEach(k => { if (s[k]) set(`[data-s="${k}"]`, e => e.textContent = s[k]); });
    if (s.announce_link) set('[data-l="announce"]', e => e.href = s.announce_link);
  }

  function applyFaqs(list) {
    const el = document.getElementById('faq-list');
    if (!el || !Array.isArray(list) || !list.length) return;
    el.innerHTML = list.map(f => `<details><summary>${esc(f.question)}</summary><p>${esc(f.answer)}</p></details>`).join('');
  }

  function productCard(p) {
    const [g, ch] = glyph(p);
    const feats = (p.features || []).map(f => `<li>${esc(f)}</li>`).join('');
    return `<article class="prod reveal in" data-cat="${esc(p.category)}">
 <div class="top"><div class="glyph ${g}">${esc(ch)}</div><span class="cat">${esc(p.label || CAT_LABEL[p.category] || '')}</span></div>
 <h3>${esc(p.name)}</h3><p>${esc(p.description)}</p><ul>${feats}</ul>
 <div class="price-row${p.price ? ' has' : ''}">${priceTag(p)}</div>
 <a href="contact.html?product=${encodeURIComponent(p.slug)}" class="btn btn-ghost">${p.price ? 'Order now' : 'Inquire price'} ${ARROW}</a>
</article>`;
  }

  function lineupCard(p) {
    const [g, ch] = glyph(p);
    const pc = ['g-win', 'g-off', 'g-vis'].includes(g) ? 'pc-' + g : 'pc-g-win';
    return `<a href="contact.html?product=${encodeURIComponent(p.slug)}" class="pcard reveal in ${pc}"><div class="glyph ${g}">${esc(ch)}</div><div class="bgword">${esc(ch)}</div>
 <small>${esc(p.label || CAT_LABEL[p.category] || '')}</small><h3>${esc(p.name)}</h3><span class="tag">${priceTag(p)}</span><span class="go">Inquire now ${ARROW}</span></a>`;
  }

  function applyProducts(list) {
    if (!Array.isArray(list) || !list.length) return;
    const grid = document.getElementById('product-grid');
    if (grid) {
      grid.innerHTML = list.map(productCard).join('');
      const on = document.querySelector('.filter.on');
      if (on && on.dataset.f !== 'all') on.click();
    }
    const lineup = document.getElementById('lineup-cards');
    if (lineup) {
      const feat = list.filter(p => p.featured).slice(0, 3);
      if (feat.length) lineup.innerHTML = feat.map(lineupCard).join('');
    }
    document.querySelectorAll('select#product').forEach(sel => {
      const want = new URLSearchParams(location.search).get('product') || sel.value;
      sel.innerHTML = list.map(p => `<option value="${esc(p.slug)}">${esc(p.name)}</option>`).join('') + '<option value="other">Other / Not sure yet</option>';
      if ([...sel.options].some(o => o.value === want)) sel.value = want;
    });
    document.querySelectorAll('[data-s="product-count"]').forEach(e => e.textContent = list.length);
  }

  function applyGallery(list) {
    if (!Array.isArray(list)) return;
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

  get('settings?select=*&id=eq.1').then(r => applySettings(r[0])).catch(() => {});
  if (document.getElementById('product-grid') || document.getElementById('lineup-cards') || document.querySelector('select#product') || document.querySelector('[data-s="product-count"]'))
    get('products?select=*&is_active=eq.true&order=sort.asc,created_at.asc').then(applyProducts).catch(() => {});
  if (document.getElementById('gallery-grid') || document.getElementById('gallery-teaser'))
    get('gallery?select=*&order=sort.asc,created_at.asc').then(applyGallery).catch(() => {});
  if (document.getElementById('faq-list'))
    get('faqs?select=*&order=sort.asc,created_at.asc').then(applyFaqs).catch(() => {});
})();
