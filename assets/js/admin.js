(() => {
  const C = window.DLP_CONFIG;
  if (!C || !C.key || C.key.startsWith('PASTE')) {
    document.getElementById('login').hidden = false;
    document.getElementById('login-msg').textContent = 'Admin panel is not connected to the database yet (missing key in assets/js/config.js).';
    document.getElementById('login-btn').disabled = true;
    return;
  }
  const sb = window.supabase.createClient(C.url, C.key);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IC = {
    up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24"><path d="M17.9 17.9A10.1 10.1 0 0 1 12 20c-7 0-11-8-11-8a18.4 18.4 0 0 1 5.1-5.9M9.9 4.2A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.2 3.2M1 1l22 22"/></svg>'
  };
  const CAT = { os: 'Windows', office: 'Office & Apps', dev: 'Business & Design', security: 'Antivirus' };

  // ---------- helpers ----------
  let toastT;
  function toast(msg, err = false) {
    const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
    clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', err ? 8000 : 2600);
  }
  function fail(e, what = 'Something went wrong') { console.error(e); const d = e && (e.message || e.error_description || e.code); toast(`${what}${d ? ' — ' + d : ''}`, true); }
  function confirmBox(title, text) {
    return new Promise(res => {
      $('#c-title').textContent = title; $('#c-text').textContent = text; $('#confirm').hidden = false;
      const done = (v) => { $('#confirm').hidden = true; $('#c-yes').onclick = $('#c-no').onclick = null; res(v); };
      $('#c-yes').onclick = () => done(true); $('#c-no').onclick = () => done(false);
    });
  }
  const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60) || 'product';

  // ---------- auth ----------
  async function boot() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showLogin();
    const { data: ok, error } = await sb.rpc('is_admin');
    if (error || !ok) { await sb.auth.signOut(); return showLogin('This account does not have admin access.'); }
    $('#who').textContent = session.user.email;
    $('#login').hidden = true; $('#app').hidden = false;
    loadOrders(); loadGallery(); loadProducts(); loadContact(); loadFaqs(); loadReviews();
  }
  function showLogin(msg = '') { $('#app').hidden = true; $('#login').hidden = false; $('#login-msg').textContent = msg; }
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#login-email').value.trim(), password = $('#login-pass').value;
    if (!email || !password) return $('#login-msg').textContent = 'Enter your email and password.';
    const b = $('#login-btn'); b.disabled = true; b.textContent = 'Signing in…'; $('#login-msg').textContent = '';
    const { error } = await sb.auth.signInWithPassword({ email, password });
    b.disabled = false; b.textContent = 'Sign in';
    if (error) return $('#login-msg').textContent = /invalid/i.test(error.message) ? 'Wrong email or password.' : error.message;
    boot();
  });
  $('#logout').addEventListener('click', async () => { await sb.auth.signOut(); showLogin(); });

  // ---------- tabs ----------
  $$('.tabs button').forEach(b => b.addEventListener('click', () => {
    $$('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    $$('.panel').forEach(p => p.hidden = p.id !== 'tab-' + b.dataset.tab);
  }));

  // ---------- reorder (shared) ----------
  async function move(table, list, i, dir, reload) {
    const j = i + dir; if (j < 0 || j >= list.length) return;
    const order = list.map(r => r.id); [order[i], order[j]] = [order[j], order[i]];
    const updates = order.map((id, k) => sb.from(table).update({ sort: (k + 1) * 10 }).eq('id', id));
    const res = await Promise.all(updates);
    if (res.some(r => r.error)) return fail(res.find(r => r.error).error, 'Could not reorder');
    reload();
  }

  // ---------- GALLERY ----------
  let gallery = [];
  async function loadGallery() {
    const { data, error } = await sb.from('gallery').select('*').order('sort').order('created_at');
    if (error) return fail(error, 'Could not load photos');
    gallery = data; renderGallery();
  }
  function renderGallery() {
    const el = $('#g-list');
    if (!gallery.length) { el.innerHTML = '<div class="empty">No photos yet. Upload your first one above.</div>'; return; }
    el.innerHTML = gallery.map((g, i) => `
      <div class="g-card" data-id="${esc(g.id)}">
        <div class="img"><img src="${esc(g.image_url)}" alt="" loading="lazy"><span class="num">#${i + 1}${i < 2 ? ' · Homepage' : ''}</span></div>
        <div class="body">
          <input data-f="title" value="${esc(g.title)}" placeholder="Title (optional)" maxlength="80">
          <input data-f="caption" value="${esc(g.caption)}" placeholder="Short caption (optional)" maxlength="120">
          <div class="acts">
            <button class="icon-btn" data-a="up" title="Move earlier" ${i === 0 ? 'disabled' : ''}>${IC.up}</button>
            <button class="icon-btn" data-a="down" title="Move later" ${i === gallery.length - 1 ? 'disabled' : ''}>${IC.down}</button>
            <span class="saved">Saved ✓</span><span class="sp"></span>
            <button class="icon-btn del" data-a="del" title="Delete photo">${IC.del}</button>
          </div>
        </div>
      </div>`).join('');
  }
  $('#g-list').addEventListener('change', async (e) => {
    const inp = e.target.closest('input[data-f]'); if (!inp) return;
    const card = inp.closest('.g-card');
    const { error } = await sb.from('gallery').update({ [inp.dataset.f]: inp.value.trim() }).eq('id', card.dataset.id);
    if (error) return fail(error, 'Could not save');
    const s = $('.saved', card); s.classList.add('show'); setTimeout(() => s.classList.remove('show'), 1500);
    const g = gallery.find(x => x.id === card.dataset.id); if (g) g[inp.dataset.f] = inp.value.trim();
  });
  $('#g-list').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const id = b.closest('.g-card').dataset.id, i = gallery.findIndex(x => x.id === id), g = gallery[i];
    if (b.dataset.a === 'up') return move('gallery', gallery, i, -1, loadGallery);
    if (b.dataset.a === 'down') return move('gallery', gallery, i, 1, loadGallery);
    if (b.dataset.a === 'del') {
      if (!await confirmBox('Delete this photo?', 'It will be removed from the website. This cannot be undone.')) return;
      const { error } = await sb.from('gallery').delete().eq('id', id);
      if (error) return fail(error, 'Could not delete');
      if (g.storage_path) await sb.storage.from('gallery').remove([g.storage_path]);
      toast('Photo deleted'); loadGallery();
    }
  });

  // upload
  function shrink(file, max = 1800) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(b => b ? res(b) : rej(new Error('convert')), 'image/jpeg', 0.86);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Not an image')); };
      img.src = url;
    });
  }
  async function upload(files) {
    files = [...files].filter(f => /^image\/(jpeg|png|webp)$/.test(f.type));
    if (!files.length) return toast('Please choose JPG, PNG or WEBP photos.', true);
    const st = $('#up-status'); let sort = gallery.reduce((m, g) => Math.max(m, g.sort), 0), done = 0;
    for (const [k, f] of files.entries()) {
      st.textContent = `Uploading ${k + 1} of ${files.length}…`;
      try {
        const blob = await shrink(f);
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const up = await sb.storage.from('gallery').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
        if (up.error) throw up.error;
        const url = sb.storage.from('gallery').getPublicUrl(path).data.publicUrl;
        sort += 10;
        const ins = await sb.from('gallery').insert({ image_url: url, storage_path: path, sort });
        if (ins.error) { await sb.storage.from('gallery').remove([path]); throw ins.error; }
        done++;
      } catch (e) { fail(e, `Could not upload ${f.name}`); }
    }
    st.textContent = ''; if (done) toast(`${done} photo${done > 1 ? 's' : ''} added`); loadGallery();
  }
  $('#file').addEventListener('change', e => { upload(e.target.files); e.target.value = ''; });
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => upload(e.dataTransfer.files));

  // ---------- PRODUCTS ----------
  let products = [], editing = null;
  async function loadProducts() {
    const { data, error } = await sb.from('products').select('*').order('sort').order('created_at');
    if (error) return fail(error, 'Could not load products');
    products = data; renderProducts();
  }
  function renderProducts() {
    const el = $('#p-list');
    if (!products.length) { el.innerHTML = '<div class="empty">No products yet. Click “Add product”.</div>'; return; }
    el.innerHTML = products.map((p, i) => `
      <div class="p-row${p.is_active ? '' : ' off'}" data-id="${esc(p.id)}">
        <div class="order">
          <button class="mini" data-a="up" title="Move up" ${i === 0 ? 'disabled' : ''}>${IC.up}</button>
          <button class="mini" data-a="down" title="Move down" ${i === products.length - 1 ? 'disabled' : ''}>${IC.down}</button>
        </div>
        ${p.image_url ? `<div class="glyph p-thumb"><img src="${esc(p.image_url)}" alt=""></div>` : `<div class="glyph g-${esc(p.category)}">${esc((p.name.trim()[0] || '?').toUpperCase())}</div>`}
        <div class="info"><h4>${esc(p.name)}</h4><div class="meta">${esc(CAT[p.category] || '')}</div></div>
        <label class="price"><span>Price ₱${p.compare_at && p.price_amount != null && Number(p.compare_at) > Number(p.price_amount) ? ` · <em class="sale-tag">Sale (was ${esc(p.compare_at)})</em>` : ''}</span><input data-f="price_amount" type="number" min="0" step="0.01" inputmode="decimal" value="${p.price_amount ?? ''}" placeholder="Ask for price" title="Type a price, then press Enter"></label>
        <div class="acts">
          <button class="pill ${p.featured ? 'pill-star' : 'pill-off'}" data-a="feat" title="${p.featured ? 'Click to remove from homepage' : 'Click to show on homepage'}">${IC.star}${p.featured ? 'On homepage' : 'Homepage'}</button>
          <button class="pill ${p.is_active ? 'pill-on' : 'pill-hidden'}" data-a="vis" title="${p.is_active ? 'Click to hide from website' : 'Click to show on website'}">${p.is_active ? IC.eye + 'Visible' : IC.eyeOff + 'Hidden'}</button>
          <button class="pill pill-edit" data-a="edit">${IC.edit}Edit</button>
          <button class="pill pill-del" data-a="del">${IC.del}Delete</button>
        </div>
      </div>`).join('');
  }
  $('#p-list').addEventListener('change', async (e) => {
    const inp = e.target.closest('input[data-f="price_amount"]'); if (!inp) return;
    const id = inp.closest('.p-row').dataset.id;
    const v = inp.value.trim() === '' ? null : Number(inp.value);
    if (v !== null && (!isFinite(v) || v < 0)) return toast('Please enter a valid price (numbers only).', true);
    const { error } = await sb.from('products').update({ price_amount: v }).eq('id', id);
    if (error) return fail(error, 'Could not save price');
    const p = products.find(x => x.id === id); if (p) p.price_amount = v;
    toast(v !== null ? 'Price saved — customers can now add it to cart' : 'Price cleared — shows “Message for price”');
  });
  $('#p-list').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input[data-f]')) e.target.blur(); });
  $('#p-list').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const id = b.closest('.p-row').dataset.id, i = products.findIndex(x => x.id === id), p = products[i];
    const a = b.dataset.a;
    if (a === 'up') return move('products', products, i, -1, loadProducts);
    if (a === 'down') return move('products', products, i, 1, loadProducts);
    if (a === 'edit') return openProduct(p);
    if (a === 'feat') {
      if (!p.featured && products.filter(x => x.featured).length >= 6) toast('Homepage shows only the first 6 products marked “On homepage”.', true);
      const { error } = await sb.from('products').update({ featured: !p.featured }).eq('id', id);
      if (error) return fail(error, 'Could not update'); return loadProducts();
    }
    if (a === 'vis') {
      const { error } = await sb.from('products').update({ is_active: !p.is_active }).eq('id', id);
      if (error) return fail(error, 'Could not update'); toast(p.is_active ? 'Hidden from website' : 'Now visible on website'); return loadProducts();
    }
    if (a === 'del') {
      if (!await confirmBox(`Delete “${p.name}”?`, 'It will be removed from the website. Tip: use the eye button to hide it instead.')) return;
      const { error } = await sb.from('products').delete().eq('id', id);
      if (error) return fail(error, 'Could not delete'); toast('Product deleted'); loadProducts();
    }
  });
  function openProduct(p = null) {
    editing = p; const f = $('#p-form'); f.reset();
    $('#p-title').textContent = p ? 'Edit product' : 'Add product';
    if (p) {
      f.name.value = p.name; f.category.value = p.category; f.price_amount.value = p.price_amount ?? ''; f.image_url.value = p.image_url || ''; f.compare_at.value = p.compare_at ?? ''; f.label.value = p.label;
      f.description.value = p.description; f.features.value = (p.features || []).join('\n');
      f.featured.checked = p.featured; f.is_active.checked = p.is_active;
    } else { f.is_active.checked = true; f.image_url.value = ''; }
    showPImg(f.image_url.value);
    $('#p-modal').hidden = false; setTimeout(() => f.name.focus(), 50);
  }
  $('#add-product').addEventListener('click', () => openProduct());
  function showPImg(url) { $('#pimg-prev').innerHTML = url ? `<img src="${esc(url)}" alt="">` : 'No photo'; $('#pimg-remove').hidden = !url; }
  $('#pimg-file').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    if (products.length && !('image_url' in products[0])) return toast('Product photos need update #4 — run supabase-update-4.sql in Supabase.', true);
    $('#pimg-prev').textContent = 'Uploading…';
    try {
      const blob = await shrink(file, 1200);
      const path = `product-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;
      const up = await sb.storage.from('gallery').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) throw up.error;
      const url = sb.storage.from('gallery').getPublicUrl(path).data.publicUrl;
      $('#p-form').image_url.value = url; showPImg(url); toast('Photo uploaded — click “Save product”');
    } catch (err) { showPImg($('#p-form').image_url.value); fail(err, 'Could not upload photo'); }
  });
  $('#pimg-remove').addEventListener('click', () => { $('#p-form').image_url.value = ''; showPImg(''); });
  $$('#p-modal [data-close]').forEach(b => b.addEventListener('click', () => $('#p-modal').hidden = true));
  $('#p-form').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    const name = f.name.value.trim(); if (!name) return toast('Please enter a product name.', true);
    const row = {
      name, category: f.category.value, label: f.label.value.trim(),
      price_amount: f.price_amount.value === '' ? null : Number(f.price_amount.value),
      compare_at: f.compare_at.value === '' ? null : Number(f.compare_at.value),
      description: f.description.value.trim(),
      features: f.features.value.split('\n').map(s => s.trim()).filter(Boolean),
      featured: f.featured.checked, is_active: f.is_active.checked
    };
    if (!products.length || 'image_url' in products[0]) row.image_url = f.image_url.value;
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    let error;
    if (editing) ({ error } = await sb.from('products').update(row).eq('id', editing.id));
    else {
      let slug = slugify(name), n = 2; const taken = new Set(products.map(x => x.slug));
      while (taken.has(slug)) slug = `${slugify(name)}-${n++}`;
      row.slug = slug; row.sort = products.reduce((m, x) => Math.max(m, x.sort), 0) + 10;
      ({ error } = await sb.from('products').insert(row));
    }
    btn.disabled = false;
    if (error) return fail(error, 'Could not save product');
    $('#p-modal').hidden = true; toast(editing ? 'Product updated' : 'Product added'); loadProducts();
  });

  // ---------- CONTACT ----------
  const SET_KEYS = ['phone', 'email', 'facebook_url', 'messenger_url', 'whatsapp_number', 'address', 'hours', 'announce_title', 'announce_text', 'announce_button', 'announce_link',
    'tiktok_url', 'meta_pixel_id', 'ga4_id', 'gcash_name', 'gcash_number', 'gcash_qr_url', 'maya_name', 'maya_number', 'bank_name', 'bank_account_name', 'bank_account_number', 'payment_note',
    'maya_qr_url', 'bank_qr_url', 'bank2_name', 'bank2_account_name', 'bank2_account_number', 'bank2_qr_url'];
  let settingsCols = null;
  const POL_KEYS = ['policy_warranty', 'policy_refund', 'policy_delivery', 'policy_privacy', 'policy_terms'];
  $('#policy-form').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; const row = {};
    POL_KEYS.forEach(k => { if (!settingsCols || settingsCols.includes(k)) row[k] = f[k].value.trim(); });
    if (!Object.keys(row).length) return toast('Policies need update #4 — run supabase-update-4.sql in Supabase.', true);
    row.updated_at = new Date().toISOString();
    const { error } = await sb.from('settings').update(row).eq('id', 1);
    if (error) return fail(error, 'Could not save policies'); toast('Policies saved');
  });
  function showQr(key, url) {
    const box = document.querySelector(`[data-qr="${key}"]`); if (!box) return;
    box.querySelector('.qr-prev').innerHTML = url ? `<img src="${esc(url)}" alt="QR code">` : 'No QR';
    box.querySelector('.qr-remove').hidden = !url;
  }
  const QR_KEYS = ['gcash_qr_url', 'maya_qr_url', 'bank_qr_url', 'bank2_qr_url'];
  async function loadContact() {
    const { data, error } = await sb.from('settings').select('*').eq('id', 1).single();
    if (error) return fail(error, 'Could not load contact details');
    const f = $('#contact-form');
    settingsCols = Object.keys(data);
    SET_KEYS.forEach(k => { if (f[k]) f[k].value = data[k] || ''; });
    QR_KEYS.forEach(k => { const box = document.querySelector(`[data-qr="${k}"]`); if (box) box.hidden = !(k in data); showQr(k, data[k]); });
    ['bank2_name', 'bank2_account_name', 'bank2_account_number'].forEach(k => { if (f[k]) f[k].closest('label').hidden = !(k in data); });
    if (!('bank2_qr_url' in data)) toast('More payment QR options need update #5 — run supabase-update-5-payment-qr.sql in Supabase.', true);
    const pf = $('#policy-form'); POL_KEYS.forEach(k => { if (pf[k]) pf[k].value = data[k] || ''; });
    if (!('policy_terms' in data)) $('#policy-form').insertAdjacentHTML('afterbegin', '<div class="empty full">Policies need update #4 — run supabase-update-4.sql in Supabase.</div>');
    if (!('gcash_number' in data)) toast('Payment fields need the store update — run supabase-update-3-store.sql in Supabase.', true);
  }
  document.querySelectorAll('[data-qr]').forEach(box => {
    const key = box.dataset.qr, input = () => $('#contact-form')[key];
    box.querySelector('.qr-file').addEventListener('change', async (e) => {
      const file = e.target.files[0]; e.target.value = ''; if (!file) return;
      try {
        const blob = await shrink(file, 900);
        const path = `qr-${key.replace('_qr_url', '')}-${Date.now()}.jpg`;
        const up = await sb.storage.from('gallery').upload(path, blob, { contentType: 'image/jpeg' });
        if (up.error) throw up.error;
        const url = sb.storage.from('gallery').getPublicUrl(path).data.publicUrl;
        input().value = url; showQr(key, url);
        toast('QR uploaded — click “Save changes” to publish it');
      } catch (err) { fail(err, 'Could not upload QR'); }
    });
    box.querySelector('.qr-remove').addEventListener('click', () => { input().value = ''; showQr(key, ''); toast('QR removed — click “Save changes”'); });
  });
  $('#contact-form').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    const row = {}; SET_KEYS.forEach(k => { if (!settingsCols || settingsCols.includes(k)) row[k] = f[k].value.trim(); });
    for (const k of ['facebook_url', 'messenger_url', 'announce_link', 'tiktok_url']) if (row[k] && !/^https?:\/\//i.test(row[k])) row[k] = 'https://' + row[k];
    row.whatsapp_number = row.whatsapp_number.replace(/\D/g, '');
    if ('meta_pixel_id' in row) { row.meta_pixel_id = row.meta_pixel_id.replace(/\D/g, ''); }
    if ('ga4_id' in row) { row.ga4_id = row.ga4_id.toUpperCase().replace(/\s/g, ''); if (row.ga4_id && !/^G-[A-Z0-9]{4,15}$/.test(row.ga4_id)) return toast('Google Analytics ID should look like G-ABC123XYZ.', true); }
    row.updated_at = new Date().toISOString();
    const { error } = await sb.from('settings').update(row).eq('id', 1);
    if (error) return fail(error, 'Could not save');
    loadContact(); toast('Settings saved');
  });

  // ---------- ORDERS ----------
  const STATUS = { pending: 'Pending payment', paid: 'Paid', delivered: 'Delivered', cancelled: 'Cancelled' };
  const PAY = { gcash: 'GCash', maya: 'Maya', bank: 'Bank / InstaPay', other: 'Ask for details' };
  const peso = (n) => '₱' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const when = (d) => new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  let orders = [], oFilter = 'all', oQuery = '';
  async function loadOrders() {
    const { data, error } = await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(500);
    if (error) { $('#o-list').innerHTML = '<div class="empty">Orders are not set up yet — run supabase-update-3-store.sql in Supabase.</div>'; return; }
    orders = data; renderOrders();
  }
  function renderOrders() {
    const pend = orders.filter(o => o.status === 'pending').length;
    const b = $('#pending-badge'); b.textContent = pend; b.hidden = !pend;
    const sum = (st) => orders.filter(o => st.includes(o.status)).reduce((t, o) => t + Number(o.total), 0);
    $('#o-stats').innerHTML = `
      <div class="o-stat"><span>Pending payment</span><b>${pend}</b></div>
      <div class="o-stat"><span>To deliver (paid)</span><b>${orders.filter(o => o.status === 'paid').length}</b></div>
      <div class="o-stat"><span>Sales (paid + delivered)</span><b>${peso(sum(['paid', 'delivered']))}</b></div>
      <div class="o-stat"><span>Total orders</span><b>${orders.length}</b></div>`;
    const q = oQuery.toLowerCase();
    const list = orders.filter(o => (oFilter === 'all' || o.status === oFilter) &&
      (!q || [o.order_no, o.customer_name, o.phone, o.email, o.facebook_name].join(' ').toLowerCase().includes(q)));
    $('#o-list').innerHTML = list.length ? list.map(o => `
      <button class="o-row" data-id="${esc(o.id)}">
        <span class="o-no"><b>${esc(o.order_no)}</b><small>${esc(when(o.created_at))}</small></span>
        <span class="o-cust"><b>${esc(o.customer_name)}</b><small>${esc(o.phone)}</small></span>
        <span class="o-items">${esc((o.items || []).map(i => `${i.qty}× ${i.name}`).join(', '))}</span>
        <span class="o-pay">${esc(PAY[o.payment_method] || o.payment_method)}${o.proof_path ? '<em class="o-proof">Receipt ✓</em>' : '<em class="o-noproof">No receipt</em>'}</span>
        <b class="o-total">${peso(o.total)}</b>
        <span class="st st-${esc(o.status)}">${esc(STATUS[o.status] || o.status)}</span>
      </button>`).join('') : `<div class="empty">${orders.length ? 'No orders match this filter.' : 'No orders yet. They’ll appear here as soon as customers check out.'}</div>`;
  }
  $('#o-filters').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (!b) return; oFilter = b.dataset.s; $$('#o-filters button').forEach(x => x.classList.toggle('on', x === b)); renderOrders(); });
  $('#o-q').addEventListener('input', e => { oQuery = e.target.value.trim(); renderOrders(); });
  $('#refresh-orders').addEventListener('click', () => { loadOrders(); toast('Orders refreshed'); });
  $('#o-list').addEventListener('click', e => { const r = e.target.closest('.o-row'); if (r) openOrder(orders.find(o => o.id === r.dataset.id)); });

  async function openOrder(o) {
    if (!o) return;
    const msgr = o.facebook_name ? `<small>Facebook: ${esc(o.facebook_name)}</small>` : '';
    const raw = o.customer_notes || '', am = raw.match(/^Address: (.*)(?:\n\n|$)/);
    const addr = am ? am[1] : '', cnotes = am ? raw.slice(am[0].length).trim() : raw;
    $('#o-card').innerHTML = `
      <header><div><h3>${esc(o.order_no)}</h3><small class="muted">${esc(new Date(o.created_at).toLocaleString('en-PH'))}</small></div><button type="button" class="x" data-oclose>×</button></header>
      <div class="o-detail">
        <div>
          <h4>Customer</h4>
          <p class="o-c"><b>${esc(o.customer_name)}</b><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a>${o.email ? `<a href="mailto:${esc(o.email)}">${esc(o.email)}</a>` : ''}${msgr}${addr ? `<small>📍 ${esc(addr)}</small>` : ''}</p>
          <h4>Items</h4>
          <div class="o-lines">${(o.items || []).map(i => `<div><span>${esc(i.qty)} × ${esc(i.name)}</span><b>${peso(i.line_total)}</b></div>`).join('')}<div class="o-tot"><span>Total</span><b>${peso(o.total)}</b></div></div>
          <h4>Payment</h4><p>${esc(PAY[o.payment_method] || o.payment_method)}</p>
          ${cnotes ? `<h4>Customer notes</h4><p class="o-notes">${esc(cnotes)}</p>` : ''}
        </div>
        <div>
          <h4>Receipt</h4>
          <div class="o-receipt" id="o-receipt">${o.proof_path ? 'Loading receipt…' : 'No receipt uploaded yet. Ask the customer to send it on Messenger.'}</div>
          <h4>Status</h4>
          <div class="o-status">${Object.entries(STATUS).map(([k, v]) => `<button type="button" data-st="${k}" class="st st-${k}${o.status === k ? ' on' : ''}">${v}</button>`).join('')}</div>
          <h4>Private notes</h4>
          <textarea id="o-admin-notes" rows="3" placeholder="e.g. Key sent via Messenger on Dec 3">${esc(o.admin_notes)}</textarea>
          <div class="o-acts"><button class="btn danger-ghost" data-odel>Delete order</button><button class="btn primary" data-osave>Save notes</button></div>
        </div>
      </div>`;
    $('#o-modal').hidden = false;
    if (o.proof_path) {
      const { data, error } = await sb.storage.from('proofs').createSignedUrl(o.proof_path, 3600);
      $('#o-receipt').innerHTML = error || !data ? 'Could not load the receipt.' : `<a href="${esc(data.signedUrl)}" target="_blank" rel="noopener"><img src="${esc(data.signedUrl)}" alt="Payment receipt"></a><small class="muted">Click to open full size</small>`;
    }
    const card = $('#o-card');
    card.onclick = async (e) => {
      if (e.target.closest('[data-oclose]')) { $('#o-modal').hidden = true; return; }
      const st = e.target.closest('[data-st]');
      if (st) {
        const { error } = await sb.from('orders').update({ status: st.dataset.st, updated_at: new Date().toISOString() }).eq('id', o.id);
        if (error) return fail(error, 'Could not update status');
        o.status = st.dataset.st; $$('[data-st]', card).forEach(b => b.classList.toggle('on', b === st)); renderOrders();
        toast('Status: ' + STATUS[o.status]);
      }
      if (e.target.closest('[data-osave]')) {
        const v = $('#o-admin-notes').value.trim();
        const { error } = await sb.from('orders').update({ admin_notes: v, updated_at: new Date().toISOString() }).eq('id', o.id);
        if (error) return fail(error, 'Could not save notes'); o.admin_notes = v; toast('Notes saved');
      }
      if (e.target.closest('[data-odel]')) {
        if (!await confirmBox(`Delete order ${o.order_no}?`, 'This removes the order and its receipt permanently. Tip: use “Cancelled” to keep a record instead.')) return;
        const { error } = await sb.from('orders').delete().eq('id', o.id);
        if (error) return fail(error, 'Could not delete order');
        if (o.proof_path) await sb.storage.from('proofs').remove([o.proof_path]);
        $('#o-modal').hidden = true; toast('Order deleted'); loadOrders();
      }
    };
  }
  $('#o-modal').addEventListener('click', e => { if (e.target.id === 'o-modal') $('#o-modal').hidden = true; });
  setInterval(() => { if (!$('#app').hidden && document.visibilityState === 'visible') sb.from('orders').select('id,status,created_at').order('created_at', { ascending: false }).limit(1).then(({ data }) => { if (data && data[0] && (!orders[0] || data[0].id !== orders[0].id)) { loadOrders(); toast('🛒 New order received!'); } }); }, 60000);

  // ---------- REVIEWS ----------
  let reviews = [];
  async function loadReviews() {
    const { data, error } = await sb.from('testimonials').select('*').order('sort').order('created_at');
    if (error) { $('#r-list').innerHTML = '<div class="empty">Reviews are not set up yet — run supabase-update-3-store.sql in Supabase.</div>'; return; }
    reviews = data; renderReviews();
  }
  function renderReviews() {
    const el = $('#r-list');
    if (!reviews.length) { el.innerHTML = '<div class="empty">No reviews yet. Add real feedback from customers (e.g. from Messenger or your Facebook page).</div>'; return; }
    el.innerHTML = reviews.map((r, i) => `
      <div class="f-card r-card${r.is_active ? '' : ' off'}" data-id="${esc(r.id)}">
        <div class="f-num">${i + 1}</div>
        <div class="f-body">
          <div class="r-top"><input data-f="name" value="${esc(r.name)}" placeholder="Customer name" maxlength="60">
            <input data-f="location" value="${esc(r.location)}" placeholder="City (optional)" maxlength="60">
            <input data-f="product" value="${esc(r.product)}" placeholder="Product bought (optional)" maxlength="80">
            <select data-f="rating">${[5, 4, 3, 2, 1].map(n => `<option value="${n}"${r.rating === n ? ' selected' : ''}>${'★'.repeat(n)}</option>`).join('')}</select></div>
          <textarea data-f="message" rows="2" placeholder="What the customer said">${esc(r.message)}</textarea>
        </div>
        <div class="f-acts">
          <button class="icon-btn" data-a="up" title="Move up" ${i === 0 ? 'disabled' : ''}>${IC.up}</button>
          <button class="icon-btn" data-a="down" title="Move down" ${i === reviews.length - 1 ? 'disabled' : ''}>${IC.down}</button>
          <button class="icon-btn" data-a="vis" title="${r.is_active ? 'Hide' : 'Show'}">${r.is_active ? IC.eye : IC.eyeOff}</button>
          <button class="icon-btn del" data-a="del" title="Delete">${IC.del}</button>
          <span class="saved">Saved ✓</span>
        </div>
      </div>`).join('');
  }
  $('#r-list').addEventListener('change', async (e) => {
    const inp = e.target.closest('[data-f]'); if (!inp) return;
    const card = inp.closest('.r-card'); let v = inp.value.trim();
    if (inp.dataset.f === 'rating') v = Number(v);
    if ((inp.dataset.f === 'name' || inp.dataset.f === 'message') && !v) return toast('Name and review text cannot be empty.', true);
    const { error } = await sb.from('testimonials').update({ [inp.dataset.f]: v }).eq('id', card.dataset.id);
    if (error) return fail(error, 'Could not save');
    const r = reviews.find(x => x.id === card.dataset.id); if (r) r[inp.dataset.f] = v;
    const s = $('.saved', card); s.classList.add('show'); setTimeout(() => s.classList.remove('show'), 1500);
  });
  $('#r-list').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const id = b.closest('.r-card').dataset.id, i = reviews.findIndex(x => x.id === id), r = reviews[i];
    if (b.dataset.a === 'up') return move('testimonials', reviews, i, -1, loadReviews);
    if (b.dataset.a === 'down') return move('testimonials', reviews, i, 1, loadReviews);
    if (b.dataset.a === 'vis') { const { error } = await sb.from('testimonials').update({ is_active: !r.is_active }).eq('id', id); if (error) return fail(error, 'Could not update'); return loadReviews(); }
    if (b.dataset.a === 'del') {
      if (!await confirmBox('Delete this review?', 'It will be removed from the website.')) return;
      const { error } = await sb.from('testimonials').delete().eq('id', id);
      if (error) return fail(error, 'Could not delete'); toast('Review deleted'); loadReviews();
    }
  });
  $('#add-review').addEventListener('click', async () => {
    const sort = reviews.reduce((m, r) => Math.max(m, r.sort), 0) + 10;
    const { error } = await sb.from('testimonials').insert({ name: 'Customer name', message: 'Write the customer’s review here.', rating: 5, sort });
    if (error) return fail(error, 'Could not add');
    await loadReviews(); const last = $$('#r-list .r-card input[data-f="name"]').pop(); if (last) { last.focus(); last.select(); }
  });

  // ---------- FAQ ----------
  let faqs = [];
  async function loadFaqs() {
    const { data, error } = await sb.from('faqs').select('*').order('sort').order('created_at');
    if (error) { $('#f-list').innerHTML = '<div class="empty">FAQ is not set up yet — run supabase-update-2.sql in Supabase.</div>'; return; }
    faqs = data; renderFaqs();
  }
  function renderFaqs() {
    const el = $('#f-list');
    if (!faqs.length) { el.innerHTML = '<div class="empty">No questions yet. Click “Add question”.</div>'; return; }
    el.innerHTML = faqs.map((q, i) => `
      <div class="f-card" data-id="${esc(q.id)}">
        <div class="f-num">${i + 1}</div>
        <div class="f-body">
          <input data-f="question" value="${esc(q.question)}" placeholder="Question" maxlength="160">
          <textarea data-f="answer" rows="2" placeholder="Answer">${esc(q.answer)}</textarea>
        </div>
        <div class="f-acts">
          <button class="icon-btn" data-a="up" title="Move up" ${i === 0 ? 'disabled' : ''}>${IC.up}</button>
          <button class="icon-btn" data-a="down" title="Move down" ${i === faqs.length - 1 ? 'disabled' : ''}>${IC.down}</button>
          <button class="icon-btn del" data-a="del" title="Delete">${IC.del}</button>
          <span class="saved">Saved ✓</span>
        </div>
      </div>`).join('');
  }
  $('#f-list').addEventListener('change', async (e) => {
    const inp = e.target.closest('[data-f]'); if (!inp) return;
    const card = inp.closest('.f-card'); const v = inp.value.trim();
    if (inp.dataset.f === 'question' && !v) return toast('Question cannot be empty.', true);
    const { error } = await sb.from('faqs').update({ [inp.dataset.f]: v }).eq('id', card.dataset.id);
    if (error) return fail(error, 'Could not save');
    const q = faqs.find(x => x.id === card.dataset.id); if (q) q[inp.dataset.f] = v;
    const s = $('.saved', card); s.classList.add('show'); setTimeout(() => s.classList.remove('show'), 1500);
  });
  $('#f-list').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const id = b.closest('.f-card').dataset.id, i = faqs.findIndex(x => x.id === id);
    if (b.dataset.a === 'up') return move('faqs', faqs, i, -1, loadFaqs);
    if (b.dataset.a === 'down') return move('faqs', faqs, i, 1, loadFaqs);
    if (b.dataset.a === 'del') {
      if (!await confirmBox('Delete this question?', 'It will be removed from the How It Works page.')) return;
      const { error } = await sb.from('faqs').delete().eq('id', id);
      if (error) return fail(error, 'Could not delete'); toast('Question deleted'); loadFaqs();
    }
  });
  $('#add-faq').addEventListener('click', async () => {
    const sort = faqs.reduce((m, q) => Math.max(m, q.sort), 0) + 10;
    const { error } = await sb.from('faqs').insert({ question: 'New question', answer: '', sort });
    if (error) return fail(error, 'Could not add');
    await loadFaqs(); const last = $$('#f-list .f-card input[data-f="question"]').pop(); if (last) { last.focus(); last.select(); }
  });

  // close modals with Esc
  addEventListener('keydown', e => { if (e.key === 'Escape') { $('#p-modal').hidden = true; $('#o-modal').hidden = true; } });
  boot();
})();
