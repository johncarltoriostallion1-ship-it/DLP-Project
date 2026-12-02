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
    loadGallery(); loadProducts(); loadContact(); loadFaqs();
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
        <div class="glyph g-${esc(p.category)}">${esc((p.name.trim()[0] || '?').toUpperCase())}</div>
        <div class="info"><h4>${esc(p.name)}</h4><div class="meta">${esc(CAT[p.category] || '')}</div></div>
        <label class="price"><span>Price</span><input data-f="price" value="${esc(p.price)}" placeholder="Message for price" title="Type a price, then press Enter"></label>
        <div class="acts">
          <button class="pill ${p.featured ? 'pill-star' : 'pill-off'}" data-a="feat" title="${p.featured ? 'Click to remove from homepage' : 'Click to show on homepage'}">${IC.star}${p.featured ? 'On homepage' : 'Homepage'}</button>
          <button class="pill ${p.is_active ? 'pill-on' : 'pill-hidden'}" data-a="vis" title="${p.is_active ? 'Click to hide from website' : 'Click to show on website'}">${p.is_active ? IC.eye + 'Visible' : IC.eyeOff + 'Hidden'}</button>
          <button class="pill pill-edit" data-a="edit">${IC.edit}Edit</button>
          <button class="pill pill-del" data-a="del">${IC.del}Delete</button>
        </div>
      </div>`).join('');
  }
  $('#p-list').addEventListener('change', async (e) => {
    const inp = e.target.closest('input[data-f="price"]'); if (!inp) return;
    const id = inp.closest('.p-row').dataset.id;
    const { error } = await sb.from('products').update({ price: inp.value.trim() }).eq('id', id);
    if (error) return fail(error, 'Could not save price');
    const p = products.find(x => x.id === id); if (p) p.price = inp.value.trim();
    toast(inp.value.trim() ? 'Price saved' : 'Price cleared — shows “Message for price”');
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
      if (!p.featured && products.filter(x => x.featured).length >= 3) toast('Homepage shows only the first 3 starred products.', true);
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
      f.name.value = p.name; f.category.value = p.category; f.price.value = p.price; f.label.value = p.label;
      f.description.value = p.description; f.features.value = (p.features || []).join('\n');
      f.featured.checked = p.featured; f.is_active.checked = p.is_active;
    } else f.is_active.checked = true;
    $('#p-modal').hidden = false; setTimeout(() => f.name.focus(), 50);
  }
  $('#add-product').addEventListener('click', () => openProduct());
  $$('#p-modal [data-close]').forEach(b => b.addEventListener('click', () => $('#p-modal').hidden = true));
  $('#p-form').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    const name = f.name.value.trim(); if (!name) return toast('Please enter a product name.', true);
    const row = {
      name, category: f.category.value, price: f.price.value.trim(), label: f.label.value.trim(),
      description: f.description.value.trim(),
      features: f.features.value.split('\n').map(s => s.trim()).filter(Boolean),
      featured: f.featured.checked, is_active: f.is_active.checked
    };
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
  const SET_KEYS = ['phone', 'email', 'facebook_url', 'messenger_url', 'whatsapp_number', 'address', 'hours', 'announce_title', 'announce_text', 'announce_button', 'announce_link'];
  async function loadContact() {
    const { data, error } = await sb.from('settings').select('*').eq('id', 1).single();
    if (error) return fail(error, 'Could not load contact details');
    const f = $('#contact-form');
    SET_KEYS.forEach(k => { if (f[k]) f[k].value = data[k] || ''; });
  }
  $('#contact-form').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    const row = {}; SET_KEYS.forEach(k => row[k] = f[k].value.trim());
    for (const k of ['facebook_url', 'messenger_url', 'announce_link']) if (row[k] && !/^https?:\/\//i.test(row[k])) row[k] = 'https://' + row[k];
    row.whatsapp_number = row.whatsapp_number.replace(/\D/g, '');
    row.updated_at = new Date().toISOString();
    const { error } = await sb.from('settings').update(row).eq('id', 1);
    if (error) return fail(error, 'Could not save');
    loadContact(); toast('Contact details saved');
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
  addEventListener('keydown', e => { if (e.key === 'Escape') { $('#p-modal').hidden = true; } });
  boot();
})();
