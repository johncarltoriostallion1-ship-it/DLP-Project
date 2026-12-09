// Digital License Pro — online store: cart, shop filters, product page, checkout, order confirmation.
(() => {
  const DLP = window.DLP; if (!DLP) return;
  const C = window.DLP_CONFIG;
  const { esc, peso, glyph, hasPrice, priceHTML, productCard, CAT_LABEL } = DLP;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const CART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>';
  const NOTIFY_EMAIL = 'Digitallicensepro@gmail.com';

  // ---------------- cart storage ----------------
  const KEY = 'dlp_cart';
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(i => i && i.slug) : []; } catch { return []; } };
  const write = (c) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { } badge(); };
  const cart = {
    items: read,
    count: () => read().reduce((n, i) => n + (Number(i.qty) || 0), 0),
    add(slug, qty = 1) { const c = read(); const f = c.find(i => i.slug === slug); if (f) f.qty = Math.min(50, f.qty + qty); else c.push({ slug, qty: Math.min(50, qty) }); write(c); },
    set(slug, qty) { let c = read(); if (qty <= 0) c = c.filter(i => i.slug !== slug); else c.forEach(i => { if (i.slug === slug) i.qty = Math.min(50, qty); }); write(c); },
    clear() { write([]); }
  };
  DLP.cart = cart;
  function badge() {
    const n = cart.count();
    $$('[data-cart-count]').forEach(b => { b.textContent = n; b.classList.toggle('has', n > 0); });
  }
  badge();
  addEventListener('storage', e => { if (e.key === KEY) badge(); });

  // ---------------- toast ----------------
  let toastEl, toastT;
  function toast(html, err = false) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'store-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.innerHTML = html; toastEl.className = 'store-toast show' + (err ? ' err' : '');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.className = 'store-toast', 3200);
  }

  // ---------------- add to cart (anywhere) ----------------
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('.add-cart, .buy-now'); if (!b) return;
    e.preventDefault();
    const slug = b.dataset.slug; const qtyEl = $('#pd-qty');
    const qty = qtyEl ? Math.max(1, parseInt(qtyEl.value, 10) || 1) : 1;
    cart.add(slug, qty);
    const p = (DLP.products || []).find(x => x.slug === slug);
    DLP.track('AddToCart', { content_ids: [slug], content_type: 'product', currency: 'PHP', value: p && hasPrice(p) ? Number(p.price_amount) * qty : undefined });
    if (b.classList.contains('buy-now')) { location.href = 'cart.html'; return; }
    toast(`<b>Added to cart</b>${p ? ' — ' + esc(p.name) : ''} <a href="cart.html">View cart →</a>`);
    $$('.cart-btn').forEach(c => { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); });
  });

  // ---------------- shop: filters + search + #category ----------------
  const grid = $('#product-grid');
  if (grid) {
    let cat = 'all', q = '';
    const fromHash = location.hash.replace('#', '');
    if (['os', 'office', 'dev', 'security'].includes(fromHash)) cat = fromHash;
    const apply = () => {
      $$('.filter').forEach(b => b.classList.toggle('on', b.dataset.f === cat));
      let shown = 0;
      $$('.prod', grid).forEach(p => {
        const name = p.dataset.name || p.querySelector('h3')?.textContent.toLowerCase() || '';
        const vis = (cat === 'all' || p.dataset.cat === cat) && (!q || name.includes(q) || p.textContent.toLowerCase().includes(q));
        p.style.display = vis ? '' : 'none'; if (vis) shown++;
      });
      const empty = $('#shop-empty'); if (empty) empty.hidden = shown > 0;
    };
    $$('.filter').forEach(b => b.addEventListener('click', () => { cat = b.dataset.f; history.replaceState(null, '', cat === 'all' ? location.pathname : '#' + cat); apply(); }));
    const s = $('#shop-q'); if (s) s.addEventListener('input', () => { q = s.value.trim().toLowerCase(); apply(); });
    document.addEventListener('dlp:shop-rendered', apply);
    addEventListener('hashchange', () => { const h = location.hash.replace('#', ''); cat = ['os', 'office', 'dev', 'security'].includes(h) ? h : 'all'; apply(); });
    apply();
  }

  // ---------------- product detail page ----------------
  if ($('#pd')) {
    const slug = new URLSearchParams(location.search).get('p');
    DLP.productsReady.then(list => {
      const p = (list || []).find(x => x.slug === slug);
      if (!p) {
        $('#pd-title').textContent = list ? 'Product not found' : 'Could not load this product';
        $('#pd-cat').textContent = ''; $('#pd-desc').textContent = 'It may have been removed. Browse the shop to see what’s available.';
        $('#pd-buy').innerHTML = `<a href="products.html" class="btn btn-primary">Go to shop ${ARROW}</a>`;
        return;
      }
      const [g, ch] = glyph(p);
      document.title = `${p.name} | Digital License Pro`;
      const md = document.querySelector('meta[name="description"]'); if (md) md.content = p.description || p.name;
      $('#pd-crumb').textContent = p.name;
      $('#pd-box').className = 'pd-box ' + g; $('#pd-letter').textContent = ch; $('#pd-boxname').textContent = p.name;
      if (p.image_url) { $('#pd-box').classList.add('has-img'); $('#pd-box').insertAdjacentHTML('afterbegin', `<img class="pd-photo" src="${esc(p.image_url)}" alt="${esc(p.name)}">`); }
      DLP.settingsReady.then(() => DLP.track('ViewContent', { content_ids: [p.slug], content_type: 'product', currency: 'PHP', value: hasPrice(p) ? Number(p.price_amount) : undefined }));
      $('#pd-cat').textContent = p.label || CAT_LABEL[p.category] || '';
      $('#pd-title').textContent = p.name;
      $('#pd-price').innerHTML = priceHTML(p);
      $('#pd-desc').textContent = p.description || '';
      $('#pd-feats').innerHTML = (p.features || []).map(f => `<li>${esc(f)}</li>`).join('');
      $('#pd-buy').innerHTML = hasPrice(p)
        ? `<div class="qty"><button type="button" data-q="-1" aria-label="Less">−</button><input id="pd-qty" type="number" min="1" max="50" value="1" aria-label="Quantity"><button type="button" data-q="1" aria-label="More">+</button></div>
           <button class="btn btn-primary add-cart" data-slug="${esc(p.slug)}">${CART} Add to cart</button>
           <button class="btn btn-dark buy-now" data-slug="${esc(p.slug)}">Buy now ${ARROW}</button>`
        : `<a href="${esc((DLP.settings && DLP.settings.messenger_url) || 'https://m.me/115614944941589')}" target="_blank" rel="noopener" class="btn btn-primary">Message us for the price ${ARROW}</a>`;
      $('#pd-buy').addEventListener('click', e => {
        const d = e.target.closest('[data-q]'); if (!d) return;
        const i = $('#pd-qty'); i.value = Math.max(1, Math.min(50, (parseInt(i.value, 10) || 1) + Number(d.dataset.q)));
      });
      const rel = list.filter(x => x.slug !== p.slug && x.category === p.category).concat(list.filter(x => x.slug !== p.slug && x.category !== p.category)).slice(0, 3);
      if (rel.length) { $('#pd-related').innerHTML = rel.map(productCard).join(''); $('#pd-more').hidden = false; }
    });
  }

  // ---------------- payment helpers ----------------
  const acct = (title, fields, qr) => ({ title, fields: fields.filter(([, v]) => v), qr: qr || '' });
  const has = a => a.fields.some(([k]) => /number/i.test(k)) || a.qr;
  const METHODS = {
    gcash: { label: 'GCash', accts: s => [acct('', [['Account name', s.gcash_name], ['GCash number', s.gcash_number]], s.gcash_qr_url)] },
    maya: { label: 'Maya', accts: s => [acct('', [['Account name', s.maya_name], ['Maya number', s.maya_number]], s.maya_qr_url)] },
    bank: { label: 'Bank transfer / InstaPay', accts: s => [
      acct(s.bank_name || 'Bank', [['Account name', s.bank_account_name], ['Account number', s.bank_account_number]], s.bank_qr_url),
      acct(s.bank2_name || 'Bank', [['Account name', s.bank2_account_name], ['Account number', s.bank2_account_number]], s.bank2_qr_url)] },
    other: { label: 'Send me payment details', accts: () => [] }
  };
  const live = (k, s) => METHODS[k].accts(s || {}).filter(has);
  const availableMethods = (s) => { const m = ['gcash', 'maya', 'bank'].filter(k => s && live(k, s).length); return m.length ? m : ['other']; };
  function payBox(method, s, total) {
    const m = METHODS[method]; if (!m) return '';
    const list = method === 'other' ? [] : live(method, s);
    const many = list.length > 1;
    const body = list.map(a => {
      const rows = a.fields.map(([k, v]) => `<div class="pb-row"><span>${esc(k)}</span><b>${esc(v)}</b>${/number/i.test(k) ? `<button type="button" class="copy" data-copy="${esc(v)}">Copy</button>` : ''}</div>`).join('');
      const qr = a.qr ? `<img class="pb-qr" src="${esc(a.qr)}" alt="${esc(a.title || m.label)} QR code">` : '';
      return `<div class="pb-acct">${a.title ? `<b class="pb-t">${esc(a.title)}</b>` : ''}${rows}${qr}</div>`;
    }).join('');
    const hint = list.some(a => a.qr) ? '<p class="pb-hint">Scan the QR with GCash, Maya or any bank app (InstaPay), then enter the exact amount.</p>' : '';
    const note = method === 'other'
      ? 'Place your order and we’ll message you the payment details right away.'
      : (s && s.payment_note) || 'After paying, upload your receipt or send it to us on Messenger.';
    return `<div class="pb-head"><b>${esc(m.label)}</b>${total != null ? `<span>Amount to pay: <strong>${peso(total)}</strong></span>` : ''}</div>${hint}<div class="pb-accts${many ? ' two' : ''}">${body}</div><p class="pb-note">${esc(note)}</p>`;
  }
  document.addEventListener('click', e => {
    const c = e.target.closest('.copy'); if (!c) return;
    const v = c.dataset.copy;
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => { c.textContent = 'Copied ✓'; setTimeout(() => c.textContent = 'Copy', 1500); }).catch(() => { });
  });

  function shrink(file, max = 1600) {
    return new Promise((res) => {
      if (file.size < 1.2e6) return res(file);
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
        cv.toBlob(b => res(b || file), 'image/jpeg', 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); res(file); };
      img.src = url;
    });
  }
  async function uploadProof(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Please upload a JPG or PNG image.');
    const blob = await shrink(file);
    if (blob.size > 6e6) throw new Error('Image is too large (max 6 MB).');
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
    const r = await fetch(`${C.url}/storage/v1/object/proofs/${path}`, {
      method: 'POST', headers: { apikey: C.key, Authorization: `Bearer ${C.key}`, 'Content-Type': blob.type || 'image/jpeg', 'x-upsert': 'false' }, body: blob
    });
    if (!r.ok) throw new Error('Could not upload the receipt.');
    return path;
  }
  function notify(order, form, hasProof) {
    const fd = new FormData();
    fd.append('_subject', `🛒 New order ${order.order_no} — ${peso(order.total)}`);
    fd.append('_template', 'table');
    fd.append('Order number', order.order_no);
    fd.append('Total', peso(order.total));
    fd.append('Items', (order.items || []).map(i => `${i.qty} × ${i.name} (${peso(i.price)})`).join('\n'));
    fd.append('Customer', form.name); fd.append('Mobile', form.phone);
    fd.append('Email', form.email || '—'); fd.append('Facebook / Messenger', form.facebook || '—'); fd.append('Address', form.address || '—');
    fd.append('Payment method', METHODS[form.payment]?.label || form.payment);
    fd.append('Receipt uploaded', hasProof ? 'Yes — see Orders in the admin panel' : 'Not yet');
    fd.append('Notes', form.notes || '—');
    if (form.email) {
      fd.append('email', form.email);
      const base = location.href.replace(/[^/]*$/, '');
      fd.append('_autoresponse', `Hi ${form.name}, thank you for your order at Digital License Pro!\n\nOrder number: ${order.order_no}\nTotal: ${peso(order.total)}\nPayment method: ${METHODS[form.payment]?.label || form.payment}\n\nWe'll send your product key once your payment is confirmed. If you haven't sent your receipt yet, reply to us on Messenger.\n\nTrack your order: ${base}track.html?o=${order.order_no}`);
    }
    const to = (window.DLP && DLP.settings && DLP.settings.email) || NOTIFY_EMAIL;
    // keepalive lets the email go out even while the page moves to thank-you
    const send = fetch(`https://formsubmit.co/ajax/${to}`, { method: 'POST', headers: { Accept: 'application/json' }, body: fd, keepalive: true }).catch(() => { });
    return Promise.race([send, new Promise(r => setTimeout(r, 2500))]);
  }

  // ---------------- cart + checkout page ----------------
  if ($('#cart-layout')) {
    let products = null, settings = null, method = null;
    const lines = () => cart.items().map(i => ({ ...i, p: (products || []).find(x => x.slug === i.slug) }));
    const valid = () => lines().filter(l => l.p && hasPrice(l.p));
    const total = () => valid().reduce((t, l) => t + Number(l.p.price_amount) * l.qty, 0);

    function render() {
      const L = lines();
      $('#cart-empty').hidden = L.length > 0; $('#cart-layout').hidden = L.length === 0;
      if (!L.length) return;
      $('#cart-items').innerHTML = L.map(l => {
        if (!l.p) return `<div class="ci gone"><div class="glyph g-sec">?</div><div class="ci-info"><b>${products ? 'No longer available' : 'Loading…'}</b><small>${esc(l.slug)}</small></div><div></div><button class="ci-rm" data-rm="${esc(l.slug)}" aria-label="Remove">✕</button></div>`;
        const [g, ch] = glyph(l.p); const priced = hasPrice(l.p);
        const thumb = l.p.image_url ? `<a href="product.html?p=${encodeURIComponent(l.p.slug)}" class="glyph ci-img"><img src="${esc(l.p.image_url)}" alt=""></a>` : `<a href="product.html?p=${encodeURIComponent(l.p.slug)}" class="glyph ${g}">${esc(ch)}</a>`;
        return `<div class="ci">${thumb}
          <div class="ci-info"><a href="product.html?p=${encodeURIComponent(l.p.slug)}"><b>${esc(l.p.name)}</b></a><small>${priced ? peso(l.p.price_amount) + ' each' : 'Price not set — message us'}</small></div>
          <div class="qty sm"><button type="button" data-d="${esc(l.p.slug)}" data-v="-1" aria-label="Less">−</button><input value="${l.qty}" data-qi="${esc(l.p.slug)}" type="number" min="1" max="50" aria-label="Quantity"><button type="button" data-d="${esc(l.p.slug)}" data-v="1" aria-label="More">+</button></div>
          <b class="ci-total">${priced ? peso(l.p.price_amount * l.qty) : '—'}</b>
          <button class="ci-rm" data-rm="${esc(l.p.slug)}" aria-label="Remove ${esc(l.p.name)}">✕</button></div>`;
      }).join('');
      const V = valid();
      $('#sum-lines').innerHTML = V.map(l => `<div class="sum-line"><span>${l.qty} × ${esc(l.p.name)}</span><b>${peso(l.p.price_amount * l.qty)}</b></div>`).join('') || '<p class="sum-note">No items ready for checkout.</p>';
      $('#sum-total').textContent = peso(total());
      $('#place-order').disabled = !V.length;
      if (method) $('#pay-box').innerHTML = payBox(method, settings, total());
    }
    $('#cart-items').addEventListener('click', e => {
      const rm = e.target.closest('[data-rm]'); if (rm) { cart.set(rm.dataset.rm, 0); return render(); }
      const d = e.target.closest('[data-d]'); if (d) { const it = cart.items().find(i => i.slug === d.dataset.d); if (it) cart.set(it.slug, Math.max(1, it.qty + Number(d.dataset.v))); render(); }
    });
    $('#cart-items').addEventListener('change', e => { const i = e.target.closest('[data-qi]'); if (i) { cart.set(i.dataset.qi, Math.max(1, Math.min(50, parseInt(i.value, 10) || 1))); render(); } });

    function renderPay() {
      const ms = availableMethods(settings);
      if (!method || !ms.includes(method)) method = ms[0];
      $('#pay-opts').innerHTML = ms.map(k => `<label class="pay-opt${k === method ? ' on' : ''}"><input type="radio" name="payment" value="${k}" ${k === method ? 'checked' : ''}><span class="po-dot"></span><b>${esc(METHODS[k].label)}</b></label>`).join('');
      $('#pay-box').innerHTML = payBox(method, settings, total());
    }
    $('#pay-opts').addEventListener('change', e => { method = e.target.value; $$('.pay-opt').forEach(l => l.classList.toggle('on', l.querySelector('input').checked)); $('#pay-box').innerHTML = payBox(method, settings, total()); });

    const proof = $('#proof');
    proof.addEventListener('change', () => { $('#proof-label').textContent = proof.files[0] ? '✓ ' + proof.files[0].name : 'Upload your payment screenshot'; $('#proof-drop').classList.toggle('has', !!proof.files[0]); });

    const msg = (t, err = true) => { const m = $('#co-msg'); m.className = 'form-msg ' + (err ? 'err' : 'ok'); m.textContent = t; m.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    $('#place-order').addEventListener('click', async () => {
      const f = $('#checkout');
      const data = { name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), facebook: f.facebook.value.trim(), address: f.address ? f.address.value.trim() : '', notes: f.notes.value.trim(), payment: method };
      if (!valid().length) return msg('Your cart has no items ready for checkout.');
      if (!data.name) { f.name.focus(); return msg('Please enter your full name.'); }
      if (data.phone.replace(/\D/g, '').length < 10) { f.phone.focus(); return msg('Please enter a valid mobile number.'); }
      if (f.address && data.address.length < 8) { f.address.focus(); return msg('Please enter your complete address.'); }
      if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { f.email.focus(); return msg('Please check your email address.'); }
      if (!$('#agree').checked) { $('#agree').focus(); return msg('Please tick the box to agree to the Terms of sale and Warranty & refund policy.'); }
      if (!DLP.online) return msg('Online ordering is not available right now. Please message us on Messenger.');
      DLP.track('InitiateCheckout', { currency: 'PHP', value: total(), num_items: valid().reduce((n, l) => n + l.qty, 0), content_ids: valid().map(l => l.p.slug) });
      const btn = $('#place-order'); btn.disabled = true; btn.innerHTML = 'Placing order…';
      try {
        let proofPath = null;
        if (proof.files[0]) proofPath = await uploadProof(proof.files[0]);
        const order = await DLP.api('rpc/place_order', { method: 'POST', body: JSON.stringify({
          p_name: data.name, p_phone: data.phone, p_email: data.email, p_facebook: data.facebook,
          p_payment: data.payment, p_items: valid().map(l => ({ slug: l.p.slug, qty: l.qty })), p_notes: [data.address && `Address: ${data.address}`, data.notes].filter(Boolean).join('\n\n'), p_proof_path: proofPath
        }) });
        await notify(order, data, !!proofPath);
        try { sessionStorage.setItem('dlp_last_order', JSON.stringify({ ...order, payment: data.payment, phone: data.phone, proof: !!proofPath })); } catch { }
        cart.clear();
        location.href = 'thank-you.html?o=' + encodeURIComponent(order.order_no);
      } catch (err) {
        msg((err && err.message) ? err.message : 'Could not place your order. Please try again or message us.');
        btn.disabled = false; btn.innerHTML = 'Place order ' + ARROW;
      }
    });

    render();
    Promise.all([DLP.productsReady, DLP.settingsReady]).then(([p, s]) => { products = p || []; settings = s; render(); renderPay(); });
  }

  // ---------------- thank-you page ----------------
  if ($('#ty-no')) {
    const no = new URLSearchParams(location.search).get('o') || '';
    let o = null; try { o = JSON.parse(sessionStorage.getItem('dlp_last_order') || 'null'); } catch { }
    if (o && o.order_no !== no) o = null;
    $('#ty-no').textContent = no || '—';
    if (no) $('#ty-track').href = 'track.html?o=' + encodeURIComponent(no);
    if (o) {
      $('#ty-total').innerHTML = 'Total: <b>' + peso(o.total) + '</b>';
      DLP.settingsReady.then(() => {
        const k = 'dlp_tracked_' + o.order_no;
        try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch { }
        DLP.track('Purchase', { currency: 'PHP', value: Number(o.total), order_no: o.order_no, content_ids: (o.items || []).map(i => i.slug), content_type: 'product' });
      });
      $('#ty-lines').innerHTML = (o.items || []).map(i => `<div class="sum-line"><span>${esc(i.qty)} × ${esc(i.name)}</span><b>${peso(i.line_total)}</b></div>`).join('');
      DLP.settingsReady.then(s => { $('#ty-pay').innerHTML = payBox(o.payment, s, o.total); });
      if (!o.proof) {
        $('#ty-proof').hidden = false;
        $('#ty-file').addEventListener('change', async (e) => {
          const file = e.target.files[0]; if (!file) return;
          const m = $('#ty-msg'); $('#ty-file-label').textContent = 'Uploading…';
          try {
            const path = await uploadProof(file);
            const okd = await DLP.api('rpc/attach_proof', { method: 'POST', body: JSON.stringify({ p_order_no: o.order_no, p_phone: o.phone, p_proof_path: path }) });
            if (okd !== true) throw new Error('Could not attach the receipt to your order.');
            m.className = 'form-msg ok'; m.textContent = 'Receipt received — thank you! We’ll confirm your payment shortly.';
            $('#ty-file-label').textContent = '✓ ' + file.name; o.proof = true; try { sessionStorage.setItem('dlp_last_order', JSON.stringify(o)); } catch { }
          } catch (err) { m.className = 'form-msg err'; m.textContent = err.message || 'Upload failed. Please send it on Messenger instead.'; $('#ty-file-label').textContent = 'Choose screenshot'; }
        });
      }
    } else {
      $('#ty-total').textContent = 'We’ll message you to confirm your order and payment.';
    }
  }

  // ---------------- track order page ----------------
  if ($('#track-form')) {
    const f = $('#track-form');
    const pre = new URLSearchParams(location.search).get('o'); if (pre) f.order.value = pre;
    const STEPS = [['pending', 'Order placed', 'We received your order and are waiting for payment.'], ['paid', 'Payment confirmed', 'We confirmed your payment and are preparing your key.'], ['delivered', 'Key delivered', 'Your product key was sent. Need help activating? Message us.']];
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const m = $('#track-msg'); m.className = 'form-msg';
      const no = f.order.value.trim(), ph = f.phone.value.trim();
      if (!no || ph.replace(/\D/g, '').length < 10) { m.className = 'form-msg err'; m.textContent = 'Enter your order number and the mobile number you used.'; return; }
      if (!DLP.online) { m.className = 'form-msg err'; m.textContent = 'Order tracking is not available right now. Please message us.'; return; }
      const btn = f.querySelector('button'); btn.disabled = true;
      try {
        const o = await DLP.api('rpc/track_order', { method: 'POST', body: JSON.stringify({ p_order_no: no, p_phone: ph }) });
        const r = $('#track-result');
        if (!o) { r.hidden = true; m.className = 'form-msg err'; m.textContent = 'We couldn’t find an order with that number and mobile. Please check and try again.'; return; }
        const idx = o.status === 'cancelled' ? -1 : STEPS.findIndex(s => s[0] === o.status);
        r.innerHTML = `<div class="tr-head"><span>Order <b>${esc(o.order_no)}</b></span><span>${esc(new Date(o.created_at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }))}</span></div>
          ${o.status === 'cancelled' ? '<div class="tr-cancel">This order was cancelled. Message us if you have questions.</div>' :
            `<ol class="tr-steps">${STEPS.map((s, i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}"><span class="tr-dot">${i <= idx ? '✓' : i + 1}</span><div><b>${s[1]}</b><small>${i === idx ? s[2] : ''}</small></div></li>`).join('')}</ol>`}
          <div class="ty-lines">${(o.items || []).map(i => `<div class="sum-line"><span>${esc(i.qty)} × ${esc(i.name)}</span><b>${peso(i.line_total)}</b></div>`).join('')}
          <div class="sum-line"><span><b>Total</b></span><b>${peso(o.total)}</b></div></div>
          ${o.status === 'pending' && !o.has_proof ? '<p class="sum-note">We haven’t received your payment receipt yet — please send it to us on Messenger.</p>' : ''}`;
        r.hidden = false;
      } catch (err) { m.className = 'form-msg err'; m.textContent = 'Could not check your order right now. Please try again.'; }
      finally { btn.disabled = false; }
    });
    if (pre) f.phone.focus();
  }
})();
