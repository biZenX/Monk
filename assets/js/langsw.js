/* language switcher: remember a manual choice, close on outside click or Escape. No network. */
(() => {
  const sw = document.querySelector('.langsw');
  if (!sw) return;
  sw.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[data-lang]');
    if (a) { try { localStorage.setItem('lang', a.dataset.lang); } catch {} }
  });
  document.addEventListener('pointerdown', e => { if (sw.open && !sw.contains(e.target)) sw.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sw.open) { sw.open = false; sw.querySelector('summary').focus(); } });
})();
