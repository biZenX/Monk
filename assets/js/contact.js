/* v35 contact page: scripted guided flow. No network, no storage: every answer stays in this tab. */
(() => {
    const root = document.documentElement;
  const $ = (s, c = document) => c.querySelector(s);

  /* ---------- theme (same contract as the rest of the site) ---------- */
  const tbtn = $('#theme');
  const setTheme = t => { root.dataset.theme = t; if (tbtn) tbtn.setAttribute('aria-checked', String(t === 'dark')); };
  setTheme(root.dataset.theme || 'light');
  if (tbtn) tbtn.addEventListener('click', () => {
    const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(t);
    try { localStorage.setItem('theme', t); } catch {}
    paintPose();
  });

  /* ---------- the character ---------- */
  const mascot = $('#mascot'), mascotWrap = $('.cp-mascot');
  const base = document.body.dataset.char;    // path to assets/img/character/
  const heads = [...document.querySelectorAll('[data-pose]')];
  let pose = 'peek', sleeping = false;
  const SIT = { peek: 'sit', grin: 'sitgrin', surprised: 'sitsurprised', sleep: 'sitsleep' };  // v39: he sits on the panel edge
  /* v54d: the seated drawing is inlined so the eyes can follow the butterfly */
  const layer = document.createElement('div');
  layer.id = 'mascotsvg';
  mascotWrap.insertBefore(layer, mascot.nextSibling);
  const svgCache = {};
  let curName = '', eyes = [], fts = [], svgEl = null;
  const loadSvg = name => svgCache[name] || (svgCache[name] = fetch(base + name + '.svg').then(r => r.ok ? r.text() : Promise.reject()));
  const showInline = name => loadSvg(name).then(t => {
    if (name !== curName) return;
    layer.innerHTML = t;
    svgEl = layer.firstElementChild;
    eyes = [...layer.querySelectorAll('.eye')];
    fts = [...layer.querySelectorAll('.ft')];
    mascot.classList.add('hid');
  }).catch(() => { mascot.classList.remove('hid'); });
  const paintPose = () => {
    const th = root.dataset.theme === 'dark' ? 'dark' : 'light';
    curName = `${SIT[pose] || pose}-${th}`;
    mascot.src = `${base}${curName}.svg`;
    showInline(curName);
    mascotWrap.classList.toggle('sleeping', sleeping);
    mascotWrap.classList.toggle('alert', pose === 'peek' || pose === 'surprised');
    heads.forEach(h => { h.src = `${base}${h.dataset.pose}-light.svg`; });
  };
  const setPose = (p, sleep = false) => { pose = p; sleeping = sleep; paintPose(); };

  /* ---------- copy: per-language data injected by the build (i18n/chat/*.json) ---------- */
  const { T, S } = window.__CHAT;
  const M = window.__MSG;      // the message to Abdulrhman: always Arabic
  const F = window.__CHAT.F;   // v60: FAQ answers, grounded in his CV

  /* ---------- engine ---------- */

  const log = $('#log'), chips = $('#chips'), form = $('#form'), field = $('#field'),
        skip = $('#skip'), send = $('#send'), label = $('#label'), prog = $('#prog'), back = $('#back'),
        panel = $('.cp-panel');
  const answers = {};
  const stack = [];
  let stepId = 'start', busy = false, idleTimer;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));

  const bubble = (text, mine) => {
    const el = document.createElement('div');
    el.className = 'cp-bub' + (mine ? ' me' : '');
    el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  };

  const typing = () => {
    const el = document.createElement('div');
    el.className = 'cp-bub typing';
    el.innerHTML = '<i></i><i></i><i></i>';
    el.setAttribute('aria-hidden', 'true');
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  };

  const armIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!busy) setPose('sleep', true); }, 32000);
  };

  const drawProgress = p => {
    prog.innerHTML = '';
    const n = p ? p[1] : 0, i = p ? p[0] : 0;
    for (let k = 0; k < n; k++) {
      const d = document.createElement('i');
      if (k < i) d.className = 'on';
      prog.appendChild(d);
    }
  };

  const toBottom = () => {
    const b = () => { log.scrollTop = log.scrollHeight; };
    b(); requestAnimationFrame(b); setTimeout(b, 90); setTimeout(b, 300);
  };

  const clearPanel = () => {
    chips.innerHTML = ''; chips.hidden = true;
    form.hidden = true;
    field.value = '';
  };

  /* v61: the question list is long, so cap it at whole rows and let it scroll,
     with the bottom row fading out instead of a chip cut in half */
  const layoutChips = () => {
    chips.style.maxHeight = '';
    const kids = [...chips.children];
    const faq = kids.length > 8;
    chips.classList.toggle('faq', faq);
    if (!kids.length) return;
    const tops = [...new Set(kids.map(k => Math.round(k.getBoundingClientRect().top)))].sort((a, b) => a - b);
    const maxRows = faq ? 4 : 3;
    if (tops.length <= maxRows) { chips.classList.remove('tall'); return; }
    chips.classList.add('tall');
    chips.style.maxHeight = Math.round((tops[1] - tops[0]) * maxRows) + 'px';
  };

  const showChips = list => {
    clearPanel();
    list.forEach(([text, to, id]) => {
      const isLink = /\.html#/.test(to);
      const el = document.createElement(isLink ? 'a' : 'button');
      el.className = 'cp-chip';
      el.textContent = text;
      if (isLink) el.href = to;
      else { el.type = 'button'; el.addEventListener('click', () => answer(text, to, undefined, id)); }
      chips.appendChild(el);
    });
    chips.hidden = false;
    layoutChips();
  };

  const showForm = (input, next, keep) => {
    if (!keep) clearPanel();
    field.placeholder = input.ph || '';
    field.type = 'text';
    skip.hidden = !input.skip;
    send.disabled = true;
    form.hidden = false;
    form.onsubmit = e => {
      e.preventDefault();
      const v = field.value.trim();
      if (!v) return;
      answer(v, next, input.key);
    };
    skip.onclick = () => answer(null, next, input.key);
    field.oninput = () => { send.disabled = !field.value.trim(); };
    setTimeout(() => { if (matchMedia('(hover:hover)').matches) field.focus({ preventScroll: true }); }, 60);
  };

  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('.cp-panel')) lookUser(2600); }, true);
  document.addEventListener('input', () => lookUser(2600), true);
  const answer = (text, next, key, val) => {
    if (busy) return;
    armIdle();
    lookUser(2600);
    const step = S[stepId];
    const k = key || step.key;
    if (k && text != null) answers[k] = val || text;
    stack.push({ id: stepId, answers: { ...answers }, html: log.innerHTML });
    if (text != null) bubble(text, true);
    go(next);
  };

  const go = async id => {
    busy = true;
    clearPanel();
    stepId = id;
    const step = S[id];
    back.dataset.on = stack.length ? '1' : '';
    drawProgress(step.p);
    label.textContent = step.brief ? T.briefTitle : (step.label || T.choose);
    label.hidden = false;
    setPose(step.pose || 'peek');

    if (step.brief) { busy = false; showBrief(); return; }

    if (step.say) {
      for (const line of step.say) {
        const t = typing();
        await wait(360 + Math.min(820, line.length * 11));
        t.remove();
        bubble(line);
      }
    }
    if (step.chips) showChips(step.chips);
    if (step.input) showForm(step.input, step.next);
    if (step.ask) showForm(step.ask, step.askNext, true);
    busy = false;
    lookUser(1400);
    toBottom();
    fitPanel();
    armIdle();
  };

  /* v60: the FAQ list is taller than a phone screen, so bring the whole panel into view */
  const fitPanel = () => {
    const r = panel.getBoundingClientRect();
    const d = Math.round(r.bottom - innerHeight + 10);
    if (d > 0) window.scrollBy({ top: d, behavior: reduce ? 'auto' : 'smooth' });
  };

  /* ---------- the message it hands over (v56) ---------- */
  /* the visitor's answers become one natural Arabic message: greeting, the ask, thanks, contact.
     No keys, no form look. Fixed sentences per answer, so it can never come out broken. */
  const MAX = 1200;

  /* deterministic cleaning: same input, same output, no service, no AI */
  const INVIS = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u2028\u2029]/g;
  const clean = (v, max) => {
    if (v == null) return '';
    let x = String(v).normalize('NFC').replace(/\s+/g, ' ').replace(INVIS, '').replace(/\u0640/g, '');
    x = x.replace(/ {2,}/g, ' ').trim();
    x = x.replace(/([\u0621-\u064A])\1{3,}/g, '$1').replace(/([A-Za-z])\1{3,}/g, '$1');
    if (max && x.length > max) x = x.slice(0, max - 1).trimEnd() + '…';
    return x;
  };
  const fmt = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? '' : o[k]));
  const say = (k, v) => (v && M.map[k] && M.map[k][v]) || '';
  const nameOf = () => clean(answers.name, 60);
  const openWith = () => { const n = nameOf(); return n ? fmt(M.open, { n }) : ''; };

  const buildNP = () => {
    const other = clean(answers.other, 400);
    const ty = say('type', answers.type);
    const head = ty ? fmt(M.npHead, { ty }) : other ? fmt(M.npHeadOther, { other }) : M.npHeadNone;
    const st = say('stage', answers.stage), wn = say('when', answers.when);
    let l = openWith() + head;
    if (st) l += '، ' + st;
    if (wn) l += '، ' + wn;
    return [l + '.', M.askNP];
  };

  const buildCO = () => {
    const role = say('role', answers.role) || clean(answers.other, 400);
    const mode = say('mode', answers.mode);
    const link = clean(answers.link, 200);
    const n = nameOf();
    const out = [];
    if (role) out.push(fmt(M.coRole, { open: openWith(), role }));
    else if (n) out.push(fmt(M.coOnlyName, { n }));
    out.push(fmt(M.coLike, { mode: mode ? ' ' + mode : '' }));
    if (link) out.push(fmt(M.coLink, { link }));
    out.push(M.askCO);
    return out;
  };

  const buildQ = () => {
    const other = clean(answers.other, 400);
    const topic = say('topic', answers.topic) || other;
    const q = clean(answers.question, 400).replace(/[.،]+$/, '');
    let l = openWith() + (topic ? fmt(M.qHead, { topic }) : M.qHeadNone);
    if (q) l += `: ${q}`;
    if (!/[؟?]$/.test(l)) l += '.';
    return [l, M.askQ];
  };

  const kindOf = () => (answers.type || answers.stage || answers.when) ? 'np'
    : (answers.role || answers.mode || answers.link) ? 'co' : 'q';
  const mid = () => (kindOf() === 'np' ? buildNP() : kindOf() === 'co' ? buildCO() : buildQ());
  const closing = () => { const c = clean(answers.contact, 80); return c ? fmt(M.contact, { v: c }) : M.replyHere; };
  const join = () => [M.greet, ...mid(), M.bye, closing()].filter(Boolean).join('\n');
  const body = () => {
    let text = join();
    if (text.length > MAX) {
      /* only a typed field can push it over: trim that, never the fixed lines */
      if (answers.other) answers.other = clean(answers.other, 120);
      else if (answers.question) answers.question = clean(answers.question, 120);
      text = join();
    }
    return text;
  };
  const subject = () => {
    const n = nameOf();
    const k = M.subj[kindOf()];
    return n ? fmt(M.subjFrom, { k, n }) : k;
  };

  const showBrief = () => {
    const card = document.createElement('div');
    card.className = 'cp-brief';
    const h = document.createElement('h3'); h.textContent = T.briefTitle; card.appendChild(h);
    const msg = document.createElement('div');
    msg.className = 'cp-msg';
    msg.setAttribute('dir', 'rtl');
    msg.textContent = body();
    card.appendChild(msg);
    log.appendChild(card);
    log.scrollTop = log.scrollHeight;

    clearPanel();
    const wa = document.createElement('a');
    wa.className = 'cp-btn';
    wa.href = `${mascot.dataset.wa}?text=${encodeURIComponent(body())}`;
    wa.target = '_blank'; wa.rel = 'noopener';
    wa.textContent = T.wa;
    const mail = document.createElement('a');
    mail.className = 'cp-btn ghost';
    mail.href = `mailto:${mascot.dataset.mail}?subject=${encodeURIComponent(subject())}&body=${encodeURIComponent(body().replace(/\n/g, '\r\n'))}`;
    mail.textContent = T.mail;
    const copy = document.createElement('button');
    copy.type = 'button'; copy.className = 'cp-btn ghost'; copy.textContent = T.copy;
    copy.onclick = async () => {
      const text = body();
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch {}
      if (!ok) {
        try {
          const ta = document.createElement('textarea');
          ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
          ok = document.execCommand('copy'); ta.remove();
        } catch {}
      }
      copy.textContent = ok ? T.copied : T.select;
      setPose('grin');
      setTimeout(() => { copy.textContent = T.copy; setPose('grin'); }, 2200);
    };
    const again = document.createElement('button');
    again.type = 'button'; again.className = 'cp-btn ghost'; again.textContent = T.again;
    again.onclick = () => {
      Object.keys(answers).forEach(k => delete answers[k]);
      stack.length = 0; log.innerHTML = '';
      go('start');
    };
    chips.append(wa, mail, copy, again);
    chips.hidden = false;
    const top = () => { log.scrollTop = Math.max(0, card.offsetTop - 6); };
    top(); requestAnimationFrame(top); setTimeout(top, 90); setTimeout(top, 300);
    back.dataset.on = stack.length ? '1' : '';
  };

  /* ---------- back ---------- */
  back.addEventListener('click', () => {
    if (busy || !stack.length) return;
    const prev = stack.pop();
    Object.keys(answers).forEach(k => delete answers[k]);
    Object.assign(answers, prev.answers);
    log.innerHTML = prev.html;
    stepId = prev.id;
    const step = S[prev.id];
    drawProgress(step.p);
    label.textContent = step.brief ? T.briefTitle : (step.label || T.choose);
    setPose(step.pose || 'peek');
    if (step.chips) showChips(step.chips);
    else if (step.input) showForm(step.input, step.next);
    else if (step.brief) showBrief();
    toBottom();
    back.dataset.on = stack.length ? '1' : '';
    armIdle();
  });

  /* ---------- fit the stage to the first screen ---------- */
  const stage = $('.cp-stage');
  const fit = () => {
    if (matchMedia('(min-width:900px)').matches) { stage.style.removeProperty('--stage-h'); return; }
    const top = stage.getBoundingClientRect().top + window.scrollY;
    const h = Math.max(400, Math.round(window.innerHeight - top - 10));
    stage.style.setProperty('--stage-h', h + 'px');
  };
  addEventListener('resize', fit, { passive: true });
  addEventListener('orientationchange', () => setTimeout(fit, 120));
  fit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);


  /* ---------- butterfly flight and gaze (v54d): one rAF loop, transform only ---------- */
  const bfly = $('.cp-bfly');
  const reduceMo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let userUntil = 0, gx = 0, gy = 0, hx = 0, theta = 0.6, FT = 0, lastT = 0, px = 0, vx = 0;
  const clock = () => (window.__vt != null ? window.__vt : performance.now());
  const lookUser = ms => { userUntil = Math.max(userUntil, clock() + ms); };
  const soft = v => Math.tanh(v * 1.25);
  /* organic wander: random targets around the head, eased steering, pauses and brief landings. Never over the face. */
  const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
  const W = { x: -0.02, y: 0.14, vx: 0, vy: 0, tx: 0.2, ty: 0.0, land: false, via: null, mode: 'fly', dwell: 0, cruise: 0.08, ph: Math.random() * 9 };
  const faceQ = (x, y) => ((x - 0.5) / 0.37) ** 2 + ((y - 0.52) / 0.22) ** 2;
  const crossesFace = (x0, y0, x1, y1) => { for (let i = 1; i < 12; i++) { const t = i / 12; if (faceQ(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t) < 1.25) return true; } return false; };
  const zone = () => {
    const r = Math.random();
    if (r < 0.24) return { x: rnd(0.18, 0.82), y: rnd(-0.10, 0.05) };
    if (r < 0.42) return { x: rnd(-0.30, 0.02), y: rnd(0.02, 0.55) };
    if (r < 0.60) return { x: rnd(0.98, 1.30), y: rnd(0.02, 0.55) };
    if (r < 0.72) return { x: rnd(0.38, 0.62), y: 0.07, land: true };
    if (r < 0.82) return { x: Math.random() < 0.5 ? rnd(0.02, 0.14) : rnd(0.86, 0.98), y: rnd(0.14, 0.40) };
    if (r < 0.91) return { x: rnd(-0.22, 0.08), y: rnd(0.55, 0.80) };
    return { x: rnd(0.92, 1.22), y: rnd(0.55, 0.80) };
  };
  const nextTarget = mw => {
    const rect = mascotWrap.getBoundingClientRect();
    const lo = (14 - rect.left) / mw + 0.16, hi = (innerWidth - 14 - rect.left) / mw - 0.16;
    let z;
    for (let i = 0; i < 10; i++) { z = zone(); z.x = Math.max(lo, Math.min(hi, z.x)); if (Math.hypot(z.x - W.x, z.y - W.y) > 0.22) break; }
    W.land = !!z.land; W.cruise = rnd(0.10, 0.20);
    if (crossesFace(W.x, W.y, z.x, z.y)) { W.via = z; W.tx = W.x < 0.5 ? rnd(0.3, 0.45) : rnd(0.55, 0.7); W.ty = -0.07; }
    else { W.via = null; W.tx = z.x; W.ty = z.y; }
    W.mode = 'fly';
  };
  const wander = (dt, mw) => {
    if (W.mode === 'dwell') {
      W.dwell -= dt;
      W.vx *= Math.exp(-dt / 0.6); W.vy *= Math.exp(-dt / 0.6);
      if (!W.land) { W.x += Math.sin(FT * 0.7 + W.ph) * 0.012 * dt; W.y += Math.cos(FT * 0.9 + W.ph) * 0.010 * dt; }
      if (W.dwell <= 0) nextTarget(mw);
      return;
    }
    const dx = W.tx - W.x, dy = W.ty - W.y, dist = Math.hypot(dx, dy) || 1e-6;
    const sp = Math.min(W.cruise, dist * 0.6 + 0.012);
    const k = 1 - Math.exp(-dt / 1.2);
    W.vx += (dx / dist * sp - W.vx) * k;
    W.vy += (dy / dist * sp - W.vy) * k;
    const m = Math.sin(FT * 0.8 + W.ph) * 0.03 * Math.min(1, dist * 2);
    const q = faceQ(W.x, W.y);
    if (q < 1.2) { const gx2 = (W.x - 0.5) / 0.37 ** 2, gy2 = (W.y - 0.52) / 0.22 ** 2, gl = Math.hypot(gx2, gy2) || 1; W.vx += gx2 / gl * (1.2 - q) * 0.5 * dt * 6; W.vy += gy2 / gl * (1.2 - q) * 0.5 * dt * 6; }
    W.x += (W.vx - dy / dist * m) * dt;
    W.y += (W.vy + dx / dist * m) * dt;
    if (dist < 0.035) {
      if (W.via) { const z = W.via; W.via = null; W.tx = z.x; W.ty = z.y; return; }
      W.mode = 'dwell'; W.dwell = W.land ? rnd(2.5, 5.5) : rnd(0.4, 3.2);
    }
  };
  const flight = () => {
    requestAnimationFrame(flight);
    const now = performance.now();
    if (!lastT) lastT = now;
    const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000)); lastT = now;
    const mw = mascotWrap.offsetWidth;
    if (!mw) return;
    if (!reduceMo) { FT += dt; }
    const w = mw * 0.30, h = w * 40 / 48;
    let bx, by, rot = -6;
    if (reduceMo) { bx = mw * 0.02; by = mw * 0.14; }
    else {
      wander(dt, mw);
      bx = mw * (W.x + 0.006 * Math.sin(FT * 1.4));
      by = mw * (W.y + 0.010 * Math.sin(FT * 2.2));
      rot = Math.max(-12, Math.min(12, W.vx * 70)) + 3 * Math.sin(FT * 0.8 + W.ph);
      if (window.__tr) window.__tr.push([+(FT.toFixed(2)), +(W.x.toFixed(3)), +(W.y.toFixed(3)), W.mode]);
    }
    bfly.style.transform = `translate3d(${(bx - w / 2).toFixed(2)}px,${(by - h / 2).toFixed(2)}px,0) rotate(${rot.toFixed(2)}deg)`;
    /* gaze: butterfly while idle, the person when something is happening */
    let tx = 0, ty = 0;
    const user = clock() < userUntil || busy;
    if (!user && !reduceMo && pose !== 'sleep') {
      tx = soft((bx - mw * 0.5) / (mw * 0.8));
      ty = soft((by - mw * 0.54) / (mw * 0.6));
    } else if (user) { ty = 0.12; }
    gx += (tx - gx) * (1 - Math.exp(-dt / (user ? 0.14 : 0.17)));
    gy += (ty - gy) * (1 - Math.exp(-dt / (user ? 0.14 : 0.17)));
    hx += (gx - hx) * (1 - Math.exp(-dt / 0.42));
    if (svgEl) {
      const ex = (gx * 46).toFixed(2), ey = (gy * 24).toFixed(2);
      eyes.forEach(e => { e.style.translate = `${ex}px ${ey}px`; });
      const fx = (gx * 32).toFixed(2), fy = (gy * 15).toFixed(2);
      fts.forEach(e => { e.style.translate = `${fx}px ${fy}px`; });
      svgEl.style.transform = `rotate(${(hx * 2.4).toFixed(2)}deg)`;
    }
  };
  requestAnimationFrame(flight);

  /* ---------- FAQ answers (v60): built from window.__CHAT.F, strings used verbatim ---------- */
  if (F && F.items) {
    const follow = () => [[F.chips[0], 'np4'], [F.chips[1], 'faqList'], [F.chips[2], 'index.html#work']];
    S.faqList = { pose: 'peek', p: [2, 4], label: F.label, say: F.say,
      chips: F.items.map((it, i) => [it[0], 'faq' + i]),
      ask: { ph: (S.q2 && S.q2.input && S.q2.input.ph) || '', skip: false }, askNext: 'faqUnknown' };
    F.items.forEach((it, i) => { S['faq' + i] = { pose: 'peek', p: [2, 4], say: [it[1]], chips: follow() }; });
    S.faqUnknown = { pose: 'surprised', p: [2, 4], say: [F.unknown], chips: follow() };
  }

  /* ---------- start ---------- */
  paintPose();
  go('start');
})();
