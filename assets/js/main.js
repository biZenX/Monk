(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* theme */
  const tbtn = $('#theme'), mq = matchMedia('(prefers-color-scheme: dark)');
  const setTheme = t => { root.dataset.theme = t; tbtn.setAttribute('aria-checked', String(t === 'dark')); };
  setTheme(root.dataset.theme || 'light');
  let chosen = false; try { chosen = localStorage.getItem('theme') !== null; } catch {}
  tbtn.addEventListener('click', () => {
    const t = root.dataset.theme === 'dark' ? 'light' : 'dark'; setTheme(t); chosen = true;
    try { localStorage.setItem('theme', t); } catch {}
  });
  mq.addEventListener('change', () => { if (!chosen) setTheme(mq.matches ? 'dark' : 'light'); });

  /* reload starts from the top */
  if (performance.getEntriesByType('navigation')[0]?.type === 'reload' && !location.hash) {
    history.scrollRestoration = 'manual';
    addEventListener('load', () => requestAnimationFrame(() => scrollTo(0, 0)));
  }

  /* cursor */
  const cur = $('#cursor'), circ = $('#circle');
  const canBlur = CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
  const off = () => { delete circ.dataset.on; delete cur.dataset.kind; };
  const move = e => {
    if (e.pointerType !== 'mouse') return off();
    circ.dataset.on = '';
    circ.style.translate = cur.style.translate = `${e.clientX}px ${e.clientY}px`;
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a || !canBlur) delete cur.dataset.kind;
    else cur.dataset.kind = a.protocol === 'mailto:' ? 'mail' : a.getAttribute('href').startsWith('#') ? 'anchor' : 'link';
  };
  ['pointermove', 'pointerover', 'pointerdown'].forEach(n => document.addEventListener(n, move));
  document.addEventListener('pointercancel', off);
  root.addEventListener('pointerleave', off);

  /* contact letters rise when the heading scrolls into view */
  const talk = $('.talk');
  if (talk) new IntersectionObserver((es, o) => es.forEach(e => { if (e.isIntersecting) { talk.classList.add('in'); o.disconnect(); } }), { threshold: .2 }).observe(talk);

  if (reduce) return;

  /* scroll-driven motion (JS so it works in every browser) */
  const section = $('#about'), stage = $('.stage'), h1 = $('h1', section);
  const words = $$('.w', h1), firstWords = words.filter(w => !w.classList.contains('later'));
  const later = words.filter(w => w.classList.contains('later'));
  const lastFirst = firstWords.at(-1);
  const reveals = $$('.reveal'), svcs = $$('.svc');
  let secTop = 0, secH = 0, vh = innerHeight, shiftY = 0;
  const abs = el => el.getBoundingClientRect().top + scrollY;
  const right = el => el.offsetLeft + el.offsetWidth;

  const measure = () => {
    vh = innerHeight;
    secTop = abs(section); secH = section.offsetHeight;
    const lh = parseFloat(getComputedStyle(h1).lineHeight);
    const same = w => Math.abs(w.offsetTop - lastFirst.offsetTop) < lh / 2 && w.offsetParent === lastFirst.offsetParent;
    const rtl = root.dir === 'rtl';
    // the last line of the first sentence is centred until the next words appear
    const edge = rtl ? w => w.offsetLeft : right;
    const line = words.filter(same);
    const lineExtent = rtl ? Math.min(...line.map(w => w.offsetLeft)) - lastFirst.offsetLeft : Math.max(...line.map(edge)) - edge(lastFirst);
    const shift = lineExtent / 2;
    firstWords.forEach(w => w.dataset.shift = same(w) ? shift : 0);
    const lines = Math.round((lastFirst.offsetTop - firstWords[0].offsetTop) / lh) + 1;
    shiftY = h1.offsetHeight / 2 - lines * lh / 2;
    reveals.forEach(el => { el.style.translate = 'none'; el.style.scale = 'none'; el._top = abs(el); el._h = el.offsetHeight; });
    svcs.forEach(el => { el._top = abs(el); el._h = el.offsetHeight; });
  };

  const frame = () => {
    const y = scrollY, range = Math.max(1, secH - vh);
    const p = clamp((y - secTop) / range);
    // manifesto
    h1.style.translate = `0 ${(1 - clamp(p / .76)) * shiftY}px`;
    const t7 = 1 - clamp(p / .07);
    firstWords.forEach(w => { const s = +w.dataset.shift; w.style.transform = s && t7 > 0 ? `translateX(${s * t7}px)` : 'none'; });
    later.forEach(w => {
      const o = clamp((p * 100 - parseFloat(w.style.getPropertyValue('--at'))) / 8);
      w.style.opacity = o; w.style.translate = `0 ${.35 * (1 - o)}em`; w.style.filter = o < 1 ? `blur(${8 * (1 - o)}px)` : 'none';
      w.style.pointerEvents = o > .6 ? 'auto' : 'none';
    });
    // the stage recedes as the section ends
    const r = clamp((y - secTop - .85 * range) / (.15 * range + .35 * vh));
    stage.style.scale = 1 - .14 * r; stage.style.opacity = 1 - .4 * r; stage.style.filter = r > 0 ? `blur(${5 * r}px)` : 'none';
    // cards and contact rise in
    reveals.forEach(el => {
      const rect = (vh + y - el._top) / (.7 * el._h);
      const t = clamp(rect);
      el.style.opacity = t; el.style.translate = `0 ${64 * (1 - t)}px`; el.style.scale = .96 + .04 * t;
    });
    // services swell in the middle of the viewport
    svcs.forEach(el => {
      const c = clamp((vh + y - el._top) / (vh + el._h));
      const k = 1 - Math.abs(2 * clamp((c - .1) / .8) - 1);
      const wd = parseFloat(getComputedStyle(el).getPropertyValue('--wdth')) || 112;
      // Arabic faces (Reem Kufi) run 400-700; Latin runs 100-700
      const wg = document.documentElement.lang === "ar" ? 400 + 300 * k : 100 + 600 * k;
      el.style.fontVariationSettings = `"wght" ${wg}, "wdth" ${100 + (wd - 100) * k}, "ROND" ${100 * k}`;
    });
  };

  let queued = false;
  const tick = () => { queued = false; frame(); };
  const req = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };
  const init = () => { measure(); frame(); };
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', () => { init(); });
  addEventListener('load', init);
  init();
  document.fonts?.ready.then(init);
  document.fonts?.addEventListener('loadingdone', init);
})();
