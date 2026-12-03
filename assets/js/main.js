// Mobile menu
const burger = document.querySelector('.burger');
const links = document.querySelector('.nav-links');
if (burger) burger.addEventListener('click', () => links.classList.toggle('open'));

// Reveal on scroll
const io = new IntersectionObserver((entries) => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
}, { threshold: 0.12 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

// (Shop filters, search and cart live in store.js)

// Pre-fill product from ?product=
const params = new URLSearchParams(location.search);
const pre = params.get('product');
const sel = document.querySelector('#product');
if (pre && sel) {
  [...sel.options].forEach(o => { if (o.value === pre) sel.value = pre; });
}

// Inquiry form -> email notification via FormSubmit (Digitallicensepro@gmail.com)
document.querySelectorAll('form.form').forEach(form => {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = form.querySelector('.form-msg');
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; btn.style.opacity = .6;
    try {
      const res = await fetch('https://formsubmit.co/ajax/Digitallicensepro@gmail.com', {
        method: 'POST',
        headers: { 'Accept': 'application/json' },
        body: new FormData(form)
      });
      if (!res.ok) throw new Error();
      msg.className = 'form-msg ok';
      msg.textContent = 'Thanks! Your inquiry was sent. We will reply via text, Messenger or email shortly.';
      form.reset();
    } catch {
      msg.className = 'form-msg err';
      msg.innerHTML = 'Could not send right now. Please message us on <a href="https://m.me/115614944941589" style="text-decoration:underline">Messenger</a> or call 0923 111 9494.';
    }
    btn.disabled = false; btn.style.opacity = 1;
  });
});

// Year
document.querySelectorAll('[data-year]').forEach(el => el.textContent = new Date().getFullYear());

// Scroll progress bar (GPU transform, once per frame)
const sb = document.querySelector('.scrollbar');
if (sb) {
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      const h = document.documentElement;
      sb.style.transform = 'scaleX(' + (h.scrollTop / (h.scrollHeight - h.clientHeight)) + ')';
      ticking = false;
    });
  }, { passive: true });
}

// Gallery lightbox (works for photos added from the admin panel too)
const lb = document.querySelector('.lightbox');
if (lb) {
  const lbImg = lb.querySelector('img');
  document.addEventListener('click', e => {
    const f = e.target.closest('[data-full]');
    if (f) { lbImg.src = f.dataset.full; lbImg.alt = f.querySelector('img')?.alt || ''; lb.classList.add('open'); return; }
    if (lb.classList.contains('open') && e.target !== lbImg) lb.classList.remove('open');
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('open'); });
}
