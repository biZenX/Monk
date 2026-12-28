/* v11 additions: character bubbles, section nav, follow panel reveal.
   No dependencies, no timers on the scroll path beyond one rAF. */
(() => {
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* --- speech bubbles: show once the character is on screen, let people close it --- */
  const chats = $$('.chatter');
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); }
    }), { threshold: .35 });
    chats.forEach(c => io.observe(c));
  } else {
    chats.forEach(c => c.classList.add('on'));
  }
  chats.forEach(c => {
    const x = c.querySelector('.bubble-x');
    if (x) x.addEventListener('click', () => { c.classList.add('off'); });
  });

  /* --- the follow panel draws its squiggle when it arrives --- */
  const panel = document.querySelector('.follow-panel');
  if (panel && 'IntersectionObserver' in window) {
    new IntersectionObserver((es, o) => es.forEach(e => {
      if (e.isIntersecting) { panel.classList.add('in'); o.disconnect(); }
    }), { threshold: .25 }).observe(panel);
  } else if (panel) panel.classList.add('in');

  /* --- the section nav: dots plus the name of the section you are in --- */
  const nav = document.getElementById('secnav');
  if (nav) {
    const links = $$('a', nav), name = nav.querySelector('.sname');
    const targets = links.map(a => document.querySelector(a.getAttribute('href')));
    let active = -1;
    const setActive = i => {
      if (i === active || i < 0) return;
      active = i;
      links.forEach((a, j) => j === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
      name.textContent = links[i].dataset.name || links[i].getAttribute('aria-label');
    };
    let queued = false;
    const update = () => {
      queued = false;
      const mid = scrollY + innerHeight * .5;
      let best = 0;
      targets.forEach((el, i) => { if (el && el.offsetTop <= mid) best = i; });
      setActive(best);
      nav.classList.toggle('show', scrollY > innerHeight * .55);
    };
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener('resize', update);
    update();
  }
})();
