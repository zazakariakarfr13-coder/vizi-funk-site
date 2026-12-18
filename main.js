(() => {
  window.__vf = true;
  // if this script arrived after the 4s safety net, the page is already showing: keep it that way
  if (!document.documentElement.classList.contains('js')) {
    const l = document.querySelector('.loader');
    if (l) l.remove();
    document.documentElement.classList.add('js'); // the buttons need it
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = document.body;
  const hasIO = 'IntersectionObserver' in window;

  // ---- reveal on scroll (set up first, so the loader can hand over to it) ----
  const els = [...document.querySelectorAll('.reveal')];
  const io = hasIO && !reduce
    ? new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' })
    : null;
  const startReveals = () => {
    if (!io) { els.forEach((el) => el.classList.add('in')); return; }
    els.forEach((el) => io.observe(el));
  };

  // ---- count-up stats: start from 0 so the number never jumps back ----
  const stats = [...document.querySelectorAll('[data-count]')];
  if (hasIO && !reduce) {
    stats.forEach((el) => { el.textContent = '0'; });
    const so = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        const end = +el.dataset.count;
        const t0 = performance.now();
        const step = (t) => {
          const p = Math.min(1, (t - t0) / 1200);
          el.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 3))));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
        so.unobserve(el);
      });
    }, { threshold: 0.4 });
    stats.forEach((s) => so.observe(s));
  }

  // ---- loader: counts to 100%, like a gallery opening its doors ----
  const loader = document.querySelector('.loader');
  const count = document.querySelector('.loader__count');
  let seen = false;
  try { seen = sessionStorage.getItem('vf-seen') === '1'; } catch (e) { /* private mode */ }
  const finish = () => {
    if (loader) { loader.classList.add('done'); loader.setAttribute('inert', ''); }
    body.classList.remove('is-loading');
    document.documentElement.classList.add('ready'); // the opening's title comes in now
    try { sessionStorage.setItem('vf-seen', '1'); } catch (e) { /* ignore */ }
    startReveals();
  };
  if (!loader || reduce || seen) {
    if (loader) loader.classList.add('running');
    finish();
  } else {
    loader.classList.add('running');
    body.classList.add('is-loading');
    const MIN = 1400; // ms, the count always takes at least this long
    const MAX = 3500; // ms, never hold the page longer than this
    const t0 = performance.now();
    let loaded = document.readyState === 'complete';
    window.addEventListener('load', () => { loaded = true; });
    const pad = parseFloat(getComputedStyle(count).left) || 0;
    const frame = (t) => {
      const el = t - t0;
      const done = (loaded && el >= MIN) || el >= MAX;
      const n = done ? 100 : Math.min(97, Math.round((el / MIN) * 92));
      count.textContent = n + '%';
      const travel = window.innerWidth - count.offsetWidth - 2 * pad;
      count.style.transform = `translateX(${Math.max(0, (n / 100) * travel)}px)`;
      if (done) setTimeout(finish, 250);
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    // background tabs pause rAF: make sure the page still opens
    setTimeout(() => { if (!loader.classList.contains('done')) finish(); }, MAX + 800);
  }

  // ---- split words for the scroll-scrubbed manifesto ----
  const manifesto = document.querySelector('.manifesto');
  let words = [];
  if (manifesto && !reduce) {
    manifesto.classList.add('manifesto--scrub');
    manifesto.querySelectorAll('[data-words]').forEach((block) => {
      block.classList.remove('reveal');
      const copy = block.cloneNode(true);
      copy.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
      const text = copy.textContent.replace(/\s+/g, ' ').trim();
      const walk = (node) => {
        [...node.childNodes].forEach((n) => {
          if (n.nodeType === 3) {
            const frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach((part) => {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
              const w = document.createElement('span');
              w.className = 'w'; w.setAttribute('aria-hidden', 'true'); w.textContent = part;
              frag.appendChild(w);
            });
            n.replaceWith(frag);
          } else if (n.nodeType === 1 && n.classList.contains('chip')) {
            n.classList.add('w');
          } else if (n.nodeType === 1 && n.tagName !== 'BR') {
            walk(n);
          }
        });
      };
      walk(block);
      const sr = document.createElement('span');
      sr.className = 'sr';
      sr.textContent = text;
      block.insertBefore(sr, block.firstChild);
    });
    words = [...manifesto.querySelectorAll('.w')];
    // the split blocks now follow the scroll instead of the reveal
    els.splice(0, els.length, ...els.filter((el) => el.classList.contains('reveal')));
  }

  // ---- scroll scenes: each one gets --p from 0 to 1 while its stage is pinned ----
  const root = document.documentElement;
  const fx = !reduce;
  if (fx) root.classList.add('fx');
  const progress = document.querySelector('.bar__progress');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const scenes = fx ? [...document.querySelectorAll('[data-scene]')] : [];
  const sceneBox = scenes.map(() => ({ top: 0, h: 1 }));
  const lastP = scenes.map(() => -1);
  const lens = document.querySelector('.scope__lens');
  const sky = document.querySelector('.sky');
  let skyCover = false;
  window.__vfCovered = () => skyCover;
  let manBox = { top: 0, h: 1 };
  let galaxyP = 0;
  const measureScenes = () => {
    const y = window.scrollY;
    scenes.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      sceneBox[i] = { top: r.top + y, h: r.height };
      lastP[i] = -1;
    });
    if (manifesto) {
      const r = manifesto.getBoundingClientRect();
      manBox = { top: r.top + y, h: r.height };
    }
  };
  const lastV = words.map(() => -1);
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const y = window.scrollY;
    const vh = window.innerHeight;
    const max = root.scrollHeight - vh;
    if (progress) progress.style.setProperty('--sp', max > 0 ? (y / max).toFixed(4) : '0');
    if (!fx) return;
    scenes.forEach((el, i) => {
      const { top, h } = sceneBox[i];
      const p = Math.round(clamp((y - top) / Math.max(1, h - vh)) * 1000) / 1000;
      if (p === lastP[i]) return;
      lastP[i] = p;
      el.style.setProperty('--p', String(p));
      if (el === sky) skyCover = p > 0.55;
      // the opening's layers stop being drawn once they have left the screen
      if (el.classList.contains('dive')) { el.classList.toggle('clear', p > 0.47); }
    });
    if (lens) {
      const i = scenes.indexOf(lens.closest('[data-scene]'));
      if (i > -1) lens.classList.toggle('in', lastP[i] > 0.42);
    }
    if (words.length && y + vh > manBox.top && y < manBox.top + manBox.h) {
      const p = clamp((y - manBox.top) / Math.max(1, manBox.h - vh));
      galaxyP = p;
      const t = 1.5 + clamp(p / 0.7) * (words.length + 0.5);
      words.forEach((w, i) => {
        const v = Math.round(clamp(t - i) * 100) / 100;
        if (v === lastV[i]) return;
        lastV[i] = v;
        w.style.setProperty('--v', String(v));
        w.classList.toggle('on', v >= 1);
      });
    }
  };
  const ask = () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } };
  const remeasure = () => { measureScenes(); ask(); window.dispatchEvent(new Event('vf-measure')); };
  window.addEventListener('scroll', ask, { passive: true });
  let rT;
  window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(remeasure, 120); });
  window.addEventListener('load', remeasure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
  // anything that changes the page height (images, fonts, a new piece) moves the scenes below it
  if ('ResizeObserver' in window) {
    let roT;
    new ResizeObserver(() => { clearTimeout(roT); roT = setTimeout(remeasure, 80); }).observe(document.body);
  }
  measureScenes();
  onScroll();

  // ---- the opening: the halftone dots of the collage's white disc, carried on past its edges on its own grid ----
  const diveEl = document.querySelector('.dive');
  const dotsEl = fx && diveEl ? diveEl.querySelector('.dive__dots') : null;
  const frameEl = diveEl ? diveEl.querySelector('.dive__frame') : null;
  if (dotsEl && frameEl && dotsEl.getContext) {
    // measured on the collage, in fractions of its width: two square grids, the second offset by half a step
    const PX = 0.024956, PY = 0.024980, X0 = -0.000451, Y0 = -0.006543;
    // how much ink covers the paper at each distance from a dot's centre, in 1/1240 of the collage's width
    const PROF = [0.971, 0.939, 0.832, 0.642, 0.412, 0.217, 0.096, 0.035, 0.010, 0];
    // near its edges the collage's dots print a little fuller than the average measured, so they are drawn 10% wider to match
    const GROW = 1.1;
    const RU = 10 * GROW; // a dot's reach, in the same units
    const makeSprite = (px) => {
      const s = document.createElement('canvas');
      s.width = s.height = px;
      const g = s.getContext('2d');
      const im = g.createImageData(px, px);
      const c = px / 2;
      for (let y = 0; y < px; y++) {
        for (let x = 0; x < px; x++) {
          const r = Math.hypot(x + 0.5 - c, y + 0.5 - c) * (RU / c) / GROW;
          const i = Math.floor(r);
          const a = i >= PROF.length - 1 ? 0 : PROF[i] + (PROF[i + 1] - PROF[i]) * (r - i);
          const o = (y * px + x) * 4;
          im.data[o] = 14; im.data[o + 1] = 12; im.data[o + 2] = 12; im.data[o + 3] = Math.round(a * 255);
        }
      }
      g.putImageData(im, 0, 0);
      return s;
    };
    // the collage is set on whole screen pixels (its width too), so the browser draws it exactly where the dots expect it
    const snapFrame = () => {
      const ratio = window.devicePixelRatio || 1;
      diveEl.style.removeProperty('--pw');
      diveEl.style.removeProperty('--sx');
      diveEl.style.removeProperty('--sy');
      const pw0 = parseFloat(getComputedStyle(frameEl).width);
      if (!pw0) return;
      diveEl.style.setProperty('--pw', `${Math.round(pw0 * ratio) / ratio}px`);
      const cs = getComputedStyle(frameEl);
      const pw = parseFloat(cs.width);
      const ph = parseFloat(cs.height);
      const L = parseFloat(cs.left) - pw / 2;
      const T = parseFloat(cs.top) - ph / 2;
      diveEl.style.setProperty('--sx', `${(Math.round(L * ratio) / ratio - L).toFixed(4)}px`);
      diveEl.style.setProperty('--sy', `${(Math.round(T * ratio) / ratio - T).toFixed(4)}px`);
    };
    let last = '';
    let sprite = null;
    let spritePx = 0;
    const drawDots = () => {
      snapFrame();
      const cs = getComputedStyle(frameEl);
      const pw = parseFloat(cs.width);
      const ph = parseFloat(cs.height);
      const W = dotsEl.clientWidth;
      const H = dotsEl.clientHeight;
      if (!pw || !ph || !W || !H) return;
      const ratio = window.devicePixelRatio || 1;
      const L = Math.round((parseFloat(cs.left) - pw / 2) * ratio) / ratio;
      const T = Math.round((parseFloat(cs.top) - ph / 2) * ratio) / ratio;
      // at most about 16 million canvas pixels, whatever the screen
      const dpr = Math.min(ratio, 2, Math.sqrt(16e6 / (W * H)));
      const key = [W, H, pw, L, T, dpr].join(',');
      if (key === last) return;
      last = key;
      dotsEl.width = Math.round(W * dpr);
      dotsEl.height = Math.round(H * dpr);
      const g = dotsEl.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
      const R = (RU / 1240) * pw;
      const spx = Math.max(16, Math.min(128, Math.ceil(R * 2 * dpr * 4)));
      if (spx !== spritePx) { sprite = makeSprite(spx); spritePx = spx; }
      const sx = PX * pw;
      const sy = PY * pw;
      const ox = L + X0 * pw;
      const oy = T + Y0 * pw;
      const i0 = Math.floor((-R - ox) / sx) - 1;
      const i1 = Math.ceil((W + R - ox) / sx) + 1;
      const j0 = Math.floor((-R - oy) / sy) - 1;
      const j1 = Math.ceil((H + R - oy) / sy) + 1;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          g.drawImage(sprite, ox + i * sx - R, oy + j * sy - R, 2 * R, 2 * R);
          g.drawImage(sprite, ox + (i + 0.5) * sx - R, oy + (j + 0.5) * sy - R, 2 * R, 2 * R);
        }
      }
    };
    let dotsT;
    const queueDots = () => { clearTimeout(dotsT); dotsT = setTimeout(drawDots, 60); };
    window.addEventListener('vf-measure', queueDots);
    // on a resize or a turn of the phone, the collage takes its new size at once; the dots follow a moment later
    window.addEventListener('resize', () => {
      diveEl.style.removeProperty('--pw');
      diveEl.style.removeProperty('--sx');
      diveEl.style.removeProperty('--sy');
    });
    drawDots();
  }

  // ---- buttons that show one piece at a time ----
  document.querySelectorAll('[role="tablist"]').forEach((list) => {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const panelOf = (t) => document.getElementById(t.getAttribute('aria-controls'));
    const select = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        const pn = panelOf(t);
        if (!pn) return;
        if (on) {
          pn.hidden = false;
          if (!reduce) {
            pn.classList.remove('enter');
            void pn.offsetWidth; // restart the wipe
            pn.classList.add('enter');
            clearTimeout(pn.__enterT);
            pn.__enterT = setTimeout(() => pn.classList.remove('enter'), 1500);
          }
          pn.dispatchEvent(new CustomEvent('shown'));
        } else {
          pn.hidden = true;
          pn.classList.remove('enter');
          pn.dispatchEvent(new CustomEvent('hiddenpanel'));
        }
      });
      if (focus) tab.focus();
      remeasure(); // the page below may have changed height
    };
    tabs.forEach((t, i) => {
      const pn = panelOf(t);
      if (pn && t.getAttribute('aria-selected') !== 'true') pn.hidden = true;
      t.addEventListener('click', () => select(t, false));
      t.addEventListener('keydown', (e) => {
        let j = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = tabs.length - 1;
        if (j < 0) return;
        e.preventDefault();
        select(tabs[j], true);
      });
    });
  });
  measureScenes();

  // ---- section links: a scene shows its full picture near the end of its scroll, so land there ----
  document.querySelectorAll('.bar__index a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const el = document.querySelector(a.getAttribute('href'));
      const i = scenes.indexOf(el);
      if (i < 0) return;
      e.preventDefault();
      const { top, h } = sceneBox[i];
      window.scrollTo({ top: top + 0.8 * Math.max(0, h - window.innerHeight), behavior: 'smooth' });
      history.replaceState(null, '', a.getAttribute('href'));
    });
  });

  // ---- Do You See It?: look at one eye, then the other, then the whole face ----
  const loupe = document.querySelector('.loupe');
  if (loupe) {
    const label = loupe.querySelector('.loupe__label');
    const panel = loupe.closest('.panel');
    const replay = document.querySelector('.loupe__replay');
    let timers = [];
    let played = false;
    const clear = () => { timers.forEach(clearTimeout); timers = []; loupe.classList.remove('z1', 'z2', 'pan'); };
    const show = () => { clear(); loupe.classList.add('in'); };
    const play = () => {
      clear();
      played = true;
      if (reduce) { show(); return; }
      loupe.classList.remove('in');
      label.textContent = 'Metal and circuitry';
      loupe.classList.add('z1');
      timers.push(setTimeout(() => {
        loupe.classList.remove('z1');
        loupe.classList.add('z2', 'pan'); // hide the sight while it travels
      }, 3200));
      timers.push(setTimeout(() => { label.textContent = 'Flesh and blood'; loupe.classList.remove('pan'); }, 4900));
      timers.push(setTimeout(() => { loupe.classList.remove('z2'); }, 6400));
      timers.push(setTimeout(() => { loupe.classList.add('in'); }, 7000));
    };
    if (replay) { if (reduce) replay.hidden = true; else replay.addEventListener('click', play); }
    if (panel) panel.addEventListener('hiddenpanel', () => { if (played) show(); });
    if (!hasIO || reduce) show();
    else {
      const lo = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting && !played && !panel.hidden) play();
        });
      }, { threshold: 0.55 });
      lo.observe(loupe);
      if (panel) panel.addEventListener('shown', () => {
        if (played) return;
        // the observer only fires on change; check now in case the frame is already in view
        requestAnimationFrame(() => {
          const r = loupe.getBoundingClientRect();
          if (!played && r.top < window.innerHeight * 0.7 && r.bottom > window.innerHeight * 0.3) play();
        });
      });
    }
  }

  // ---- a slow galaxy of rose and gold behind the manifesto ----
  const gcv = document.querySelector('.galaxy');
  const gctx = gcv && fx && manifesto && manifesto.classList.contains('manifesto--scrub') ? gcv.getContext('2d') : null;
  if (gctx) {
    const stars = [];
    const N = window.innerWidth < 700 ? 420 : 900;
    for (let i = 0; i < N; i += 1) {
      const arm = i % 3;
      const r = Math.pow(Math.random(), 0.7);
      stars.push({
        r,
        a: (arm * 2 * Math.PI) / 3 + r * 4.2 + (Math.random() - 0.5) * (0.5 + (1 - r) * 0.9),
        z: Math.random(),
        s: 1 + Math.random() * 2.2,
        gold: Math.random() < 0.45,
      });
    }
    let gw = 0, gh = 0, dpr = 1;
    const gsize = () => {
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      gw = gcv.clientWidth; gh = gcv.clientHeight;
      gcv.width = Math.max(1, Math.round(gw * dpr));
      gcv.height = Math.max(1, Math.round(gh * dpr));
    };
    gsize();
    window.addEventListener('resize', gsize);
    const gdraw = (time) => {
      const t = time / 1000;
      gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gctx.clearRect(0, 0, gw, gh);
      gctx.globalCompositeOperation = 'lighter';
      const R = Math.max(gw, gh) * (0.34 + galaxyP * 0.3);
      const cx = gw / 2, cy = gh / 2;
      const spin = t * 0.035 + galaxyP * 2.6;
      const tilt = 0.46;
      stars.forEach((st) => {
        const ang = st.a + spin * (1.4 - st.r);
        const x = cx + Math.cos(ang) * st.r * R;
        const y = cy + Math.sin(ang) * st.r * R * tilt;
        const al = (0.3 + 0.65 * (1 - st.r)) * (0.6 + 0.4 * Math.sin(t * 1.3 + st.z * 9));
        gctx.fillStyle = st.gold ? `rgba(242,211,138,${al.toFixed(3)})` : `rgba(231,170,196,${al.toFixed(3)})`;
        gctx.fillRect(x, y, st.s, st.s);
      });
      gctx.globalCompositeOperation = 'source-over';
    };
    let gOn = false, gLast = 0;
    const gloop = (tm) => {
      if (!gOn) return;
      if (tm - gLast >= 33) { gLast = tm; gdraw(tm); }
      requestAnimationFrame(gloop);
    };
    if (hasIO) {
      new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          const want = e.isIntersecting && !document.hidden;
          if (want && !gOn) { gOn = true; gsize(); requestAnimationFrame(gloop); }
          if (!want) gOn = false;
        });
      }).observe(manifesto);
    } else gdraw(0);
  }

  // ---- moving background: slow smoke of light and drifting dust ----
  const cv = document.querySelector('.ambient');
  const ctx = cv && cv.getContext ? cv.getContext('2d', { alpha: false }) : null;
  if (ctx) {
    // colour moods, in page order: opening, art, hoops, music, science, end
    const moods = [
      [[120, 70, 44], [118, 52, 78], [70, 44, 30]],
      [[126, 54, 92], [150, 92, 56], [62, 40, 70]],
      [[150, 104, 44], [96, 60, 34], [120, 70, 50]],
      [[140, 34, 26], [34, 110, 58], [90, 30, 40]],
      [[40, 86, 110], [96, 64, 130], [40, 60, 70]],
      [[120, 80, 60], [130, 90, 120], [80, 60, 50]],
    ];
    const anchors = ['.dive', '#art', '#hoops', '#music', '#science', '.sky']
      .map((q) => document.querySelector(q));
    let marks = [];
    const measure = () => {
      marks = anchors.map((el) => (el ? el.getBoundingClientRect().top + window.scrollY : 0));
    };
    const S = 0.5; // draw at half size: the light is soft, so nothing is lost
    let W = 0, H = 0;
    const dust = [];
    const size = () => {
      W = Math.max(1, Math.round(window.innerWidth * S));
      H = Math.max(1, Math.round(window.innerHeight * S));
      cv.width = W; cv.height = H;
      measure();
    };
    size();
    const n = window.innerWidth < 700 ? 34 : 64;
    for (let i = 0; i < n; i += 1) {
      dust.push({
        x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7,
        r: 0.5 + Math.random() * 1.3, ph: Math.random() * 6.28, sp: 0.4 + Math.random() * 0.8,
        gold: Math.random() < 0.5,
      });
    }
    const blobs = [
      { ax: 0.22, ay: 0.3, rx: 0.16, ry: 0.12, px: 47, py: 61, r: 0.75, c: 0 },
      { ax: 0.8, ay: 0.68, rx: 0.14, ry: 0.16, px: 59, py: 43, r: 0.7, c: 1 },
      { ax: 0.55, ay: 0.12, rx: 0.2, ry: 0.08, px: 71, py: 53, r: 0.6, c: 2 },
      { ax: 0.3, ay: 0.9, rx: 0.18, ry: 0.1, px: 83, py: 67, r: 0.55, c: 1 },
    ];
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const moodAt = (y) => {
      const c = y + window.innerHeight / 2;
      let i = 0;
      while (i < marks.length - 1 && c >= marks[i + 1]) i += 1;
      if (i >= marks.length - 1) return moods[moods.length - 1];
      const span = Math.max(1, marks[i + 1] - marks[i]);
      const t = clamp((c - marks[i]) / span);
      const e = t * t * (3 - 2 * t);
      return moods[i].map((col, k) => mix(col, moods[i + 1][k], e));
    };
    let lastY = window.scrollY;
    const draw = (time) => {
      const s = time / 1000;
      const y = window.scrollY;
      const dy = (y - lastY) * S;
      lastY = y;
      const mood = moodAt(y);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#140f0c';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      const big = Math.max(W, H);
      blobs.forEach((b) => {
        const x = (b.ax + Math.sin((s * 6.28) / b.px) * b.rx) * W;
        const yy = (b.ay + Math.cos((s * 6.28) / b.py) * b.ry) * H;
        const rad = big * b.r * (0.9 + 0.1 * Math.sin(s / 7 + b.px));
        const [r, g, bl] = mood[b.c].map((v) => Math.round(v));
        const grad = ctx.createRadialGradient(x, yy, 0, x, yy, rad);
        grad.addColorStop(0, `rgba(${r},${g},${bl},.34)`);
        grad.addColorStop(0.45, `rgba(${r},${g},${bl},.12)`);
        grad.addColorStop(1, `rgba(${r},${g},${bl},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
      });
      ctx.globalCompositeOperation = 'source-over';
      dust.forEach((d) => {
        if (!reduce) {
          d.y -= (0.00006 * d.sp * 16) + (dy / H) * d.z * 0.35;
          d.x += Math.sin(s * 0.3 + d.ph) * 0.00012;
          if (d.y < -0.02) d.y += 1.04;
          if (d.y > 1.02) d.y -= 1.04;
          if (d.x < -0.02) d.x += 1.04;
          if (d.x > 1.02) d.x -= 1.04;
        }
        const a = 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(s * d.sp + d.ph));
        ctx.fillStyle = d.gold ? `rgba(240,212,150,${a * d.z})` : `rgba(231,170,196,${a * d.z})`;
        ctx.beginPath();
        ctx.arc(d.x * W, d.y * H, d.r * d.z, 0, 6.283);
        ctx.fill();
      });
    };
    let running = false;
    let last = 0;
    const frameMs = window.matchMedia('(pointer: coarse)').matches ? 66 : 33;
    const loop = (t) => {
      if (!running) return;
      const covered = window.__vfCovered && window.__vfCovered(); // the sky hides it at the end
      if (!covered && t - last >= frameMs) { last = t; draw(t); } // about 30 frames a second is plenty, 15 on phones
      requestAnimationFrame(loop);
    };
    const start = () => { if (!running && !document.hidden) { running = true; requestAnimationFrame(loop); } };
    const stop = () => { running = false; };
    const now = () => (reduce ? 0 : performance.now());
    let resizeT;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    window.addEventListener('resize', () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(() => {
        // on phones the address bar changes the height while scrolling: keep the canvas, it is tall enough
        if (touch && Math.round(window.innerWidth * S) === W && Math.abs(window.innerHeight * S - H) < 80) { measure(); return; }
        size();
        draw(now());
      }, 150);
    });
    window.addEventListener('load', measure);
    window.addEventListener('vf-measure', measure);
    if (reduce) {
      draw(0);
      let pending = false;
      window.addEventListener('scroll', () => {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => { pending = false; draw(0); });
      }, { passive: true });
    } else {
      start();
      document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    }
  }
})();
