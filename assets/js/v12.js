/* v12: hang the character on its string, then type the bubble in word by word.
   Real handles: fill HANDLES (empty = platform home page). */
(() => {
  const HANDLES = { x: 'inxjet', telegram: 'inxjet', qabilah: 'ice' };
  const BASE = { x: 'https://x.com/', telegram: 'https://t.me/', qabilah: 'https://qabilah.com/profile/' };
  document.querySelectorAll('.soc').forEach(a => {
    const h = HANDLES[a.dataset.k];
    if (h) a.href = BASE[a.dataset.k] + h.replace(/^@/, '');
  });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const split = s => {
    let n = 0;
    const walk = node => [...node.childNodes].forEach(c => {
      if (c.nodeType === 3) {
        const f = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach(t => {
          if (!t) return;
          if (/^\s+$/.test(t)) f.append(' ');
          else { const sp = document.createElement('span'); sp.className = 'wd'; sp.style.setProperty('--n', n++); sp.textContent = t; f.append(sp); }
        });
        c.replaceWith(f);
      } else walk(c);
    });
    walk(s); s.dataset.words = n;
  };
  const dangles = [...document.querySelectorAll('.dangle')];
  dangles.forEach(d => {
    split(d.querySelector('.say'));
    const x = d.querySelector('.bx'); if (x) x.addEventListener('click', () => d.classList.add('off'));
  });
  const play = d => {
    const s = d.querySelector('.say'), hg = d.querySelector('.hang');
    d.classList.add('on');
    setTimeout(() => {
      s.classList.add('on'); hg.classList.add('talk');
      setTimeout(() => hg.classList.remove('talk'), 500 + (+s.dataset.words) * 75);
    }, reduce ? 0 : 750);
  };
  const wrap = document.querySelector('.follow-wrap'), panel = document.querySelector('.follow-panel');
  const watch = (els, fn, th) => {
    if (reduce || !('IntersectionObserver' in window)) { els.forEach(fn); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { fn(e.target); io.unobserve(e.target); } }), { threshold: th });
    els.forEach(el => io.observe(el));
  };
  watch(dangles, play, .5);
  if (wrap) watch([wrap], w => { w.classList.add('in'); panel.classList.add('in'); }, .3);
})();
