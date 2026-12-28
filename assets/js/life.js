/* v18: make the characters alive. Eyes follow the pointer / finger / scroll, they blink, the mouth moves,
   they react to hover and tap, hanging figures swing when you scroll, heads duck and pop up.
   One rAF loop, only runs while something changes. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const chars = $$('.hang, .pk').map(el => ({ el, mir: el.classList.contains('mir'), svgs: $$('svg', el), x: 0, y: 0, tx: 0, ty: 0, vis: false, ducked: false }));
  const rnd = (() => { let z = 20241201; return () => { z = (z * 1664525 + 1013904223) % 4294967296; return z / 4294967296; }; })(); /* seeded: same loop every visit */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* --- tie every string to what is above it ---
     Positions come from layout offsets (not getBoundingClientRect), so reveal transforms and
     the swing never feed back into the measurement. Measured on resize / font load only. */
  const lay = el => { let l = 0, t = 0, n = el; while (n) { l += n.offsetLeft; t += n.offsetTop; n = n.offsetParent; } return { l, t, w: el.offsetWidth, h: el.offsetHeight }; };
  const pend = [];
  const anchorStrings = () => {
    $$('.dangle').forEach(d => {
      const s = d.querySelector('.string'), h = d.querySelector('.hang'); if (!s || !h) return;
      let up = 0;
      const end = d.closest('.end-say'), dr = lay(d);
      const cs = getComputedStyle(d), half = parseFloat(cs.getPropertyValue('--half')) || 62, rtl = cs.direction === 'rtl';
      if (end) {
        const pills = $$('.socials .pill');
        if (pills.length) {
          /* v32: when the pills wrap onto several rows, hang from the first pill of the last row, so the rope never crosses another pill */
          const rows = pills.map(el => ({ el, r: lay(el) })), lastBottom = Math.max(...rows.map(o => o.r.t + o.r.h));
          const pick = rows.filter(o => o.r.t + o.r.h > lastBottom - 4)[0];
          d._pillPick = pick.el;
          const pr = pick.r;
          const cx = pr.l + pr.w / 2;
          const pad = rtl ? (dr.l + dr.w) - cx - half : cx - dr.l - half;
          d.style.setProperty('--pad', Math.max(8, pad) + 'px');
          up = Math.max(0, dr.t - (pr.t + pr.h)) + 2;
        }
      } else {
        const prev = d.previousElementSibling;
        if (prev) { const pr = lay(prev); up = Math.max(0, dr.t - (pr.t + pr.h)) + 2; }
      }
      s.style.setProperty('--up', up);
      d._anchor = end ? (d._pillPick || $$(".socials .pill")[0]) : d.previousElementSibling;
      /* anchor A = top of the rope, B0 = where the rope meets the figure's head (both in the dangle's own coordinates) */
      const sx = s.offsetLeft + s.offsetWidth / 2, sy = s.offsetTop;
      let p = pend.find(q => q.d === d); if (!p) { p = { d, s, h, vis: false, pts: [], still: true, nudged: false }; pend.push(p); }
      p.ax = sx; p.ay = sy; p.bx = sx; p.by = sy + s.offsetHeight;
      const L = Math.hypot(p.bx - p.ax, p.by - p.ay);
      h.style.transformOrigin = (p.bx - h.offsetLeft) + 'px ' + (p.by - h.offsetTop) + 'px';
      if (!p.rope) {
        const NS = 'http://www.w3.org/2000/svg';
        const sv = document.createElementNS(NS, 'svg'); sv.setAttribute('class', 'rope'); sv.setAttribute('aria-hidden', 'true');
        const pa = document.createElementNS(NS, 'path'); sv.appendChild(pa); d.insertBefore(sv, d.firstChild);
        p.rope = sv; p.path = pa;
      }
      if (!p.pts.length || Math.abs((p.L0 || 0) - L) > 1) {
        /* hanging straight down, at rest */
        p.L0 = L; p.n = ROPE_SEGS; p.pts = [];
        for (let i = 0; i <= p.n; i++) { const y = p.ay + L * i / p.n; p.pts.push({ x: p.ax, y, px: p.ax, py: y }); }
        p.scale = L / ROPE_METERS; p.g = 9.81 * p.scale; p.w0 = Math.sqrt(9.81 / ROPE_METERS);
        drawRope(p); p.still = true;
      } else { /* anchors moved a little (resize): translate the chain */
        const dx = p.ax - p.pts[0].x, dy = p.ay - p.pts[0].y; p.pts.forEach(q => { q.x += dx; q.y += dy; q.px += dx; q.py += dy; });
      }
    });
    if (typeof fKick === "function") fKick();
  };
  /* --- authored rope + figure motion (v24) ---------------------------------------------------------
     Not a simulation: a hand-animation style rig. One angle per figure follows a TARGET with a tuned spring
     (anticipates, overshoots a little, settles). The rope is built from that angle's history: the top link
     uses the newest angle, each link below uses an older one (overlap / follow-through), and the figure
     trails the rope's end by one more beat. Idle life is a keyframed loop with holds. No per-frame randomness. */
  const SPRING_K = 70, SPRING_C = 7;          /* stiffness, damping: zeta = C / (2 sqrt K) = 0.42, about 23% overshoot, period 0.75s */
  const SEG_DELAY = .014, FIG_DELAY = .075;   /* seconds each link trails the one above; extra beat for the figure */
  const LEAN = .5, LEAN_SPEED = 700;         /* max lean (rad) reached at this scroll speed (px/s) */
  const IDLE_A = .019, IDLE_PERIOD = 8.5;     /* 1.6px rope sway at rest, loop length in seconds */
  const BREATH = .02, BREATH_T = 3.2, BOB = 1.2; /* breathing scale, breathing period (s), head bob (px) */
  const SQUASH = .03, STRETCH = .02, SPEED_NORM = 2.2; /* max squash at swing extremes, max stretch at peak speed, rad/s counted as full speed */
  const FIG_ROT = .85, ODD_FIG = .85;           /* figure rotation as a share of the rope angle; lean share for every second figure */
  const ANT_AMT = .07, ANT_MS = 90, HOLD_MS = 140, SCROLL_MIN = 60, SCROLL_START = 200; /* anticipation size/length, hold after scroll stops, speed thresholds px/s */
  const TAP_AMT = .28, TAP_MS = 120;            /* push from a tap: size (rad) and length */
  const VS_DECAY = .12, VS_SMOOTH = .35; /* scroll-speed smoothing: decay seconds, per-event blend */
  const ROPE_TRIM = 5;                          /* v30: px the drawn rope stops short of the attach point, so it ends on top of the head and never inside it */
  const BLINK_SOURCE = 'seeded rnd(), see top of file';
  const DT = 1 / 120, HN = 128, ROPE_SEGS = 12, ROPE_METERS = .6; /* sim step, history length, rope links, prop size */
  /* ===== end of motion constants ===== */
  /* idle loop: [start second, target] pieces, each held until the next one (the spring does the easing) */
  const IDLE = [[0, 0], [1.5, 1], [3.5, 0], [5, -1], [7, 0]];
  const idleTarget = (t, ph) => { t = (t + ph) % IDLE_PERIOD; let v = 0; for (const k of IDLE) if (t >= k[0]) v = k[1]; return v * IDLE_A; };
  window.__ropes = pend;
  const histAt = (p, delay) => { /* angle as it was `delay` seconds ago, linear between steps */
    const x = delay / DT, i = Math.floor(x), f = x - i, a = p.hist[(p.hh - i + HN * 4) % HN], b = p.hist[(p.hh - i - 1 + HN * 4) % HN];
    return a + (b - a) * f;
  };
  function ropePath(p) {
    const q = p.pts; let d = 'M' + q[0].x.toFixed(1) + ' ' + q[0].y.toFixed(1);
    for (let i = 1; i < q.length - 1; i++) { const mx = (q[i].x + q[i + 1].x) / 2, my = (q[i].y + q[i + 1].y) / 2; d += 'Q' + q[i].x.toFixed(1) + ' ' + q[i].y.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + my.toFixed(1); }
    const e = q[q.length - 1], a = q[q.length - 2], ln = Math.hypot(e.x - a.x, e.y - a.y) || 1, k = Math.min(ROPE_TRIM, ln * .9) / ln;
    return d + 'L' + (e.x - (e.x - a.x) * k).toFixed(1) + ' ' + (e.y - (e.y - a.y) * k).toFixed(1);
  }
  function drawRope(p, t) {
    if (!p.pts.length) return; t = t || 0; p.svgs = p.svgs || [...p.h.querySelectorAll("svg")];
    if (!p.hist) { p.hist = new Float32Array(HN); p.hh = 0; p.th = 0; p.w = 0; p.idx = pend.indexOf(p); p.cueT = 0; p.tapT = -1e9; p.tapDir = 0; }
    const q = p.pts, n = p.n, seg = p.L0 / n;
    let x = p.ax, y = p.ay; q[0].x = x; q[0].y = y;
    for (let j = 0; j < n; j++) { const phi = histAt(p, j * SEG_DELAY); x += Math.sin(phi) * seg; y += Math.cos(phi) * seg; q[j + 1].x = x; q[j + 1].y = y; }
    const bob = BOB * Math.sin(2 * Math.PI * t / BREATH_T + .6 + p.idx);
    q[n].y += bob; /* head bob */
    p.path.setAttribute('d', ropePath(p));
    const thFig = histAt(p, n * SEG_DELAY + FIG_DELAY);
    const sp = Math.min(1, Math.abs(p.w) / 2.2), ext = Math.min(1, Math.abs(p.th) / LEAN);
    const squash = SQUASH * ext * (1 - sp), stretch = STRETCH * sp;
    const breath = BREATH * Math.sin(2 * Math.PI * t / BREATH_T + p.idx * 1.7);
    const sy = 1 + breath + stretch - squash, sx = 1 - breath * .5 - stretch * .5 + squash * .5;
    p.h.style.transform = 'translate(' + (q[n].x - p.bx).toFixed(2) + 'px,' + (q[n].y - p.by).toFixed(2) + 'px) rotate(' + (-thFig * FIG_ROT).toFixed(4) + 'rad)';
    p.svgs.forEach(sv => { sv.style.transformOrigin = '50% ' + (p.by - p.h.offsetTop - sv.offsetTop) + 'px'; /* v30: breathe and squash from the attach point, so the head top never moves against the rope end */ sv.style.scale = sx.toFixed(4) + ' ' + sy.toFixed(4); });
  }
  /* the cue: scroll speed -> target lean, with an anticipation dip and a short hold before release */
  const cue = { vs: 0, lastY: scrollY, lastT: performance.now(), cueT: 0, holdUntil: 0, antUntil: 0, was: 0 };
  function stepFigure(p, t, now) {
    const tapOn = now - p.tapT < TAP_MS ? p.tapDir * TAP_AMT : 0;
    const target = idleTarget(t, p.idx * 2.1) + cue.cueT * (p.idx % 2 ? ODD_FIG : 1) + tapOn;
    p.w += (-SPRING_K * (p.th - target) - SPRING_C * p.w) * DT; p.th += p.w * DT;
    p.hh = (p.hh + 1) % HN; p.hist[p.hh] = p.th;
  }
  function stepCue(now) {
    cue.vs *= Math.exp(-DT / VS_DECAY); const a = Math.abs(cue.vs);
    if (a > SCROLL_START && cue.was <= SCROLL_START) cue.antUntil = now + ANT_MS, cue.antDir = -Math.sign(cue.vs);
    cue.was = a;
    if (a > SCROLL_MIN) { cue.holdUntil = now + HOLD_MS; cue.cueT = LEAN * Math.max(-1, Math.min(1, cue.vs / LEAN_SPEED)); if (now < cue.antUntil) cue.cueT = cue.antDir * ANT_AMT; }
    else if (now >= cue.holdUntil) cue.cueT = 0;
  }
  /* v30: the anchor dot sits on the visible bottom edge of whatever it hangs from. Cards rise, scale and lift
     (reveal on scroll, sticky :hover on touch) after the layout is measured, so the dangle is moved by the
     difference between the edge as drawn and the edge as measured. The rope and figure ride along with it. */
  const ANCHOR_TOUCH = 2;  /* px the dot sits inside the card edge */
  let fUntil = 0, fRun = false;
  const follow = () => {
    let moving = false;
    $$('.dangle').forEach(d => {
      const a = d._anchor, s = d.querySelector('.string'); if (!a || !s) return;
      const want = a.getBoundingClientRect().bottom - ANCHOR_TOUCH, have = s.getBoundingClientRect().top;
      const cur = d._shift || 0, err = want - have;
      if (Math.abs(err) > .05) { d._shift = cur + err; d.style.translate = '0 ' + d._shift.toFixed(2) + 'px'; moving = true; }
    });
    return moving;
  };
  const fTick = () => { const m = follow(); if (m || performance.now() < fUntil) requestAnimationFrame(fTick); else fRun = false; };
  const fKick = () => { fUntil = performance.now() + 1200; if (!fRun) { fRun = true; requestAnimationFrame(fTick); } };
  ['scroll', 'resize', 'touchstart', 'touchend', 'pointerdown', 'pointerup', 'pointermove'].forEach(ev => addEventListener(ev, fKick, { passive: true }));
  ['transitionrun', 'transitionend'].forEach(ev => document.addEventListener(ev, fKick, true));
  anchorStrings();
  fKick();
  addEventListener('resize', anchorStrings);
  addEventListener('load', anchorStrings);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(anchorStrings);
  setTimeout(anchorStrings, 600); setTimeout(anchorStrings, 1800);
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(anchorStrings); ro.observe(document.body); }
  if (reduce) return;

  /* --- where is everybody looking --- */
  let px = null, py = null, lastMove = 0, lastScrollY = scrollY, dirty = true, running = false;
  const wake = () => { dirty = true; if (!running) { running = true; requestAnimationFrame(tick); } };
  const aim = (c, x, y) => {
    const r = c.el.getBoundingClientRect(); if (!r.width) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height * (c.el.classList.contains('hang') ? .28 : .45);
    c.tx = clamp((x - cx) / 220, -1, 1); c.ty = clamp((y - cy) / 220, -1, 1);
  };
  addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; lastMove = performance.now(); wake(); }, { passive: true });
  addEventListener('pointerdown', e => { px = e.clientX; py = e.clientY; lastMove = performance.now(); wake(); }, { passive: true });
  addEventListener('scroll', () => {
    const dy = scrollY - lastScrollY; lastScrollY = scrollY;
    kick(dy);
    /* scrolling down: everybody glances down, scrolling up: up */
    px = null; chars.forEach(c => { c.ty = dy > 0 ? .9 : -.9; c.tx = c.tx * .5; });
    lastMove = performance.now(); wake();
  }, { passive: true });

  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    const c = chars.find(k => k.el === e.target); if (c) c.vis = e.isIntersecting;
  }), { threshold: .05 }) : null;
  chars.forEach(c => { if (io) io.observe(c.el); else c.vis = true; });

  /* --- blink, idle glances, ducking --- */
  const blink = c => { c.el.classList.add('blink'); setTimeout(() => c.el.classList.remove('blink'), 130); };
  chars.forEach((c, i) => {
    const loop = () => { if (c.vis) blink(c); if (rnd() < .2) setTimeout(() => c.vis && blink(c), 260); setTimeout(loop, 2200 + rnd() * 3400); };
    setTimeout(loop, 600 + i * 230);
  });
  setInterval(() => {
    if (performance.now() - lastMove < 2500) return;
    chars.forEach(c => { if (c.vis && rnd() < .55) { c.tx = (rnd() * 2 - 1) * .9; c.ty = (rnd() * 2 - 1) * .5; } });
    wake();
  }, 1700);
  const heads = chars.filter(c => c.el.classList.contains('pk') && c.el.classList.contains('top'));
  const duck = c => { if (!c.vis || c.ducked) return; c.ducked = true; c.el.classList.add('ducked'); setTimeout(() => { c.ducked = false; c.el.classList.remove('ducked'); c.tx = 0; c.ty = -.3; wake(); }, 900 + rnd() * 600); };
  setInterval(() => { const v = heads.filter(h => h.vis); if (v.length) duck(v[Math.floor(rnd() * v.length)]); }, 4200);

  /* --- reactions: hover / tap --- */
  const react = c => {
    c.el.classList.remove('react'); void c.el.offsetWidth; c.el.classList.add('react');
    clearTimeout(c.rt); c.rt = setTimeout(() => c.el.classList.remove('react'), 700);
    if (c.el.classList.contains('pk')) { c.el.classList.remove('ducked'); }
  };
  chars.forEach(c => {
    c.el.addEventListener('pointerenter', () => react(c));
    c.el.addEventListener('pointerdown', () => react(c));
  });


  /* --- run: fixed 120Hz steps, only while a figure is on screen --- */
  const pio = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    const p = pend.find(q => q.d === e.target); if (!p) return; p.vis = e.isIntersecting; if (p.vis) pwake();
  }), { rootMargin: '80px' }) : null;
  let prun = false, plast = 0, acc = 0;
  const pwake = () => { if (!prun) { prun = true; plast = performance.now(); acc = 0; requestAnimationFrame(ptick); } };
  function kick() { /* called from the scroll handler: measure speed, smooth it */
    const now = performance.now(), dt = Math.max(8, now - cue.lastT), dy = scrollY - cue.lastY; cue.lastY = scrollY; cue.lastT = now;
    cue.vs += ((dy / dt * 1000) - cue.vs) * VS_SMOOTH; pwake();
  }
  const ptick = now => {
    acc += Math.min(.05, (now - plast) / 1000); plast = now;
    const vis = pend.filter(p => p.vis && p.pts.length);
    let steps = 0;
    while (acc >= DT && steps < 6) { stepCue(now); const t = now / 1000; vis.forEach(p => { if (!p.hist) drawRope(p, t); stepFigure(p, t, now); }); acc -= DT; steps++; }
    if (acc > DT * 6) acc = 0;
    vis.forEach(p => drawRope(p, now / 1000));
    if (vis.length) requestAnimationFrame(ptick); else prun = false;
  };
  pend.forEach(p => { p.svgs = [...p.h.querySelectorAll('svg')]; if (pio) pio.observe(p.d); else p.vis = true; });
  /* tap or click on a figure pushes it away from the side that was hit */
  pend.forEach(p => {
    p.h.addEventListener('pointerdown', e => { const r = p.h.getBoundingClientRect(); p.tapT = performance.now(); p.tapDir = (e.clientX || 0) < r.left + r.width / 2 ? 1 : -1; pwake(); });
  });
  document.addEventListener('visibilitychange', () => { plast = performance.now(); acc = 0; });

  /* --- the loop --- */
  const tick = () => {
    let moving = false;
    if (px != null) chars.forEach(c => { if (c.vis) aim(c, px, py); });
    chars.forEach(c => {
      if (!c.vis) return;
      c.x += (c.tx - c.x) * .22; c.y += (c.ty - c.y) * .22;
      if (Math.abs(c.tx - c.x) > .004 || Math.abs(c.ty - c.y) > .004) moving = true;
      c.svgs.forEach(s => { s.style.setProperty('--lx', (c.mir ? -c.x : c.x).toFixed(3)); /* v34: a mirrored figure looks the other way */ s.style.setProperty('--ly', c.y.toFixed(3)); });
    });
    if (moving || dirty) { dirty = false; requestAnimationFrame(tick); } else running = false;
  };
  wake();
})();
