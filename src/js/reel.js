/* The film on the care page, and one wall seen through the years. */
import { page, scene as onScreen, follow, clamp, span } from './frame.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const spare = navigator.connection?.saveData;

/* it opens out as you reach it and plays without sound; the music is asked for, and then it starts from the top */
export function reel(sec) {
  const v = sec.querySelector('video');
  const box = sec.querySelector('[data-reel-f]');
  const words = sec.querySelector('[data-reel-t]');
  const line = sec.querySelector('[data-reel-line]');
  const play = sec.querySelector('[data-reel-play]');
  const sound = sec.querySelector('[data-reel-sound]');
  let held = reduced || spare; // paused by choice
  let near = false;
  let fade = 0;
  v.controls = false;
  v.muted = true;
  sec.classList.add('is-live');
  const label = () => {
    const on = !v.paused;
    sec.classList.toggle('is-playing', on);
    play.setAttribute('aria-label', on ? 'Pause the film' : 'Play the film');
    const loud = on && !v.muted;
    sound.setAttribute('aria-pressed', loud);
    sound.lastElementChild.textContent = loud ? 'Music on' : 'Play with music';
  };
  const go = () => v.play().catch(() => { held = true; label(); });
  const swell = (to, ms, done) => {
    const from = v.volume;
    const t0 = performance.now();
    const my = ++fade;
    const step = (t) => {
      if (my !== fade) return;
      const k = clamp((t - t0) / ms);
      v.volume = from + (to - from) * k;
      if (k < 1) requestAnimationFrame(step);
      else done?.();
    };
    requestAnimationFrame(step);
  };
  for (const e of ['play', 'pause', 'volumechange', 'ended']) v.addEventListener(e, label);
  play.addEventListener('click', () => {
    held = !v.paused;
    if (held) v.pause();
    else go();
  });
  sound.addEventListener('click', () => {
    if (!v.muted && !v.paused) {
      swell(0, 500, () => { v.muted = true; });
      return;
    }
    held = false;
    v.currentTime = 0;
    v.volume = 0;
    v.muted = false;
    go();
    swell(1, 500);
  });
  v.addEventListener('ended', () => {
    if (v.muted) go(); // silent, it turns over; with music, it ends
    else {
      v.muted = true;
      held = true;
    }
  });
  new IntersectionObserver(([e]) => {
    near = e.intersectionRatio > 0.35;
    if (near && !held) go();
    else if (!near && !v.paused) {
      if (v.muted) v.pause();
      else swell(0, 400, () => { v.muted = true; v.pause(); });
    }
  }, { threshold: [0, 0.35, 0.36] }).observe(box);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) v.pause();
    else if (near && !held) go();
  });
  label();
  if (reduced) return;
  const cur = { x: -1, v: 0 };
  onScreen(sec, (dt, t, top, h) => {
    const to = clamp((page.h * 0.35 - top) / Math.max(1, h - page.h + page.h * 0.35));
    if (cur.x < 0) cur.x = to;
    const p = follow(cur, to, dt, 150);
    const open = span(p, 0, 0.62);
    const ix = (1 - open) * (page.w > 800 ? 17 : 7);
    const iy = (1 - open) * (page.w > 800 ? 15 : 13);
    box.style.clipPath = `inset(${iy.toFixed(3)}% ${ix.toFixed(3)}%)`;
    v.style.transform = `scale(${(1.14 - 0.14 * open).toFixed(4)})`;
    words.style.opacity = (1 - span(p, 0.5, 0.72)).toFixed(3);
    words.style.transform = `translate3d(0,${(-open * 5).toFixed(2)}vh,0)`;
    words.style.visibility = p > 0.74 ? 'hidden' : '';
    if (v.duration) line.style.transform = `scaleX(${(v.currentTime / v.duration).toFixed(4)})`;
  });
}

/* the same wall from the same spot: the photographs are laid over one another and the years pass with the scroll */
export function years(sec) {
  const shots = [...sec.querySelectorAll('[data-year]')];
  const marks = [...sec.querySelectorAll('[data-year-at]')];
  const said = [...sec.querySelectorAll('[data-year-say]')];
  const n = shots.length;
  sec.classList.add('is-live');
  let now = -1;
  const tell = (i) => {
    if (i === now) return;
    now = i;
    said.forEach((s, k) => s.classList.toggle('on', k === i));
    marks.forEach((b, k) => (k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  };
  marks.forEach((b, k) => b.addEventListener('click', () => {
    const r = sec.getBoundingClientRect();
    scrollTo({ top: r.top + scrollY + (k / (n - 0.6)) * (r.height - innerHeight), behavior: reduced ? 'instant' : 'smooth' });
  }));
  tell(0);
  const cur = { x: -1, v: 0 };
  onScreen(sec, (dt, t, top, h) => {
    const to = clamp(-top / Math.max(1, h - page.h));
    if (cur.x < 0) cur.x = to;
    const at = Math.min(n - 1, follow(cur, to, dt, reduced ? 1 : 190) * (n - 0.6)); // the last year is held a while
    // one long dissolve into each year, never a cut, while the frame is drawn slowly and evenly closer the whole way
    const z = `scale(${(1.06 - 0.06 * (at / (n - 1))).toFixed(4)})`;
    for (let k = 0; k < n; k++) {
      const on = k === 0 ? 1 : span(at, k - 0.7, k - 0.05);
      const gone = k < n - 1 ? span(at, k + 0.95, k + 1) : 0; // covered, so not drawn
      shots[k].style.opacity = on.toFixed(4);
      shots[k].style.visibility = on <= 0.001 || gone >= 1 ? 'hidden' : '';
      shots[k].style.transform = z;
    }
    sec.style.setProperty('--p', (at / (n - 1)).toFixed(4));
    tell(Math.min(n - 1, Math.max(0, Math.floor(at + 0.15))));
  });
}

/* the same wall as a timelapse: the five photographs, taken from the same spot, are laid over one another and the
   years run through them. Each one holds, then dissolves into the next, while the whole frame is drawn slowly closer
   and the year turns over beneath it like a counter. A scrubber runs under it: drag it through the years, or take a
   year by its mark, or step with the arrow keys. Paused with the space bar, closed with Escape, and played again from
   the end. Each photograph on the page opens it at its own year. For anyone who prefers less motion it steps from year
   to year, with no push and no rolling figures */
const sway = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x); // an even curve: it leaves and arrives at rest, with no edge
export function timelapse(sec) {
  const go = sec.querySelector('[data-timelapse-go]');
  const figs = [...sec.querySelectorAll('figure')];
  if (!go || figs.length < 2) return;
  const shots = figs.map((f) => {
    const [when, what] = [f.querySelector('figcaption span')?.textContent || '', f.querySelector('figcaption')?.lastChild?.textContent || ''];
    return { pic: f.querySelector('picture'), when, what, year: Number(when.match(/\d{4}/)?.[0] || 0) };
  });
  const n = shots.length;
  const HOLD = reduced ? 2.2 : 1.4; // seconds each year rests, long enough to be seen as itself
  const FADE = reduced ? 0.6 : 1.8; // seconds one dissolves into the next: brief, so two years are seldom seen at once
  const T = (n - 1) * (HOLD + FADE) + HOLD + (reduced ? 0 : 1.2); // the last year is held a little longer
  const y0 = shots[0].year;
  const y1 = shots[n - 1].year;
  const el = (tag, cls, parent) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    parent?.append(e);
    return e;
  };
  const at = (k) => (k ? (k - 1) * (HOLD + FADE) + HOLD + FADE : 0); // when each year has the frame to itself
  let dlg, push, frames, col, when, what, scrub, range, marks, pause, again, raf = 0, t = 0, last = 0, held = false, ready, dragging = false;
  const build = () => {
    dlg = el('dialog', 'tl');
    dlg.setAttribute('aria-label', `${sec.querySelector('h2')?.textContent || 'The wall'}: a timelapse`);
    const stage = el('div', 'tl__stage', dlg);
    stage.setAttribute('aria-hidden', 'true');
    push = el('div', 'tl__push', stage);
    frames = shots.map((s, k) => {
      const f = el('div', 'tl__f', push);
      const pic = s.pic.cloneNode(true);
      pic.querySelectorAll('source, img').forEach((x) => x.setAttribute('sizes', 'min(100vw, 136vh)'));
      const img = pic.querySelector('img');
      img.loading = 'eager';
      img.alt = '';
      f.append(pic);
      if (k) f.style.opacity = '0';
      return f;
    });
    el('div', 'tl__vig', stage);
    const hud = el('div', 'tl__hud', dlg);
    const yr = el('p', 'tl__yr', hud);
    yr.setAttribute('aria-hidden', 'true');
    col = el('span', 'tl__col', yr);
    for (let y = y0; y <= y1; y++) el('span', '', col).textContent = y;
    const cap = el('p', 'tl__cap', hud);
    cap.setAttribute('aria-live', 'polite');
    when = el('b', '', cap);
    what = el('span', '', cap);
    const ctl = el('div', 'tl__ctl', hud);
    pause = el('button', 'tl__b', ctl);
    pause.type = 'button';
    again = el('button', 'tl__b tl__again', ctl);
    again.type = 'button';
    again.textContent = 'Watch again';
    again.hidden = true;
    const shut = el('button', 'tl__b tl__x', ctl);
    shut.type = 'button';
    shut.setAttribute('aria-label', 'Close the timelapse');
    shut.textContent = 'Close';
    scrub = el('div', 'tl__scrub', dlg);
    range = el('input', '', scrub);
    Object.assign(range, { type: 'range', min: '0', max: String(Math.round(T * 100)), step: '1', value: '0' });
    range.setAttribute('aria-label', 'Move through the years');
    const ticks = el('div', 'tl__ticks', scrub);
    marks = shots.map((s, k) => {
      const b = el('button', 'tl__tick', ticks);
      b.type = 'button';
      b.style.left = `${((at(k) / T) * 100).toFixed(3)}%`;
      const [mo, yr] = [s.when.replace(/\s*\d{4}/, ''), s.when.match(/\d{4}/)?.[0] || ''];
      el('i', 'tl__long', b).textContent = s.when;
      el('i', 'tl__short', b).textContent = `${mo.slice(0, 3)} ’${yr.slice(2)}`; // a narrow screen: May ’19
      b.setAttribute('aria-label', `${s.when}: ${s.what}`);
      b.addEventListener('click', () => seek(at(k)));
      return b;
    });
    range.addEventListener('pointerdown', () => { dragging = true; });
    for (const e of ['pointerup', 'pointercancel', 'change']) range.addEventListener(e, () => { dragging = false; });
    range.addEventListener('input', () => seek(Number(range.value) / 100));
    pause.addEventListener('click', () => toggle());
    again.addEventListener('click', () => start());
    shut.addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => { cancelAnimationFrame(raf); raf = 0; dlg.classList.remove('is-play'); go.focus(); });
    dlg.addEventListener('keydown', (e) => {
      if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        // a year at a time: the next mark ahead, or the one behind
        e.preventDefault();
        const ks = shots.map((_, k) => at(k));
        const to = e.key === 'ArrowRight' ? ks.find((x) => x > t + 0.05) ?? T : [...ks].reverse().find((x) => x < t - 0.05) ?? 0;
        seek(to);
      }
    });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);
    // every photograph decoded before the first frame is drawn, so no dissolve waits on the network, and then drawn
    // once, unseen, so each is already on the graphics card when its turn comes
    ready = Promise.all(frames.map((f) => f.querySelector('img').decode().catch(() => {})));
  };
  let said = -1;
  const tell = (k) => {
    if (k === said) return;
    said = k;
    when.textContent = shots[k].when;
    what.textContent = shots[k].what;
    marks.forEach((m, i) => m.classList.toggle('on', i === k));
  };
  const label = () => {
    pause.textContent = held ? 'Play' : 'Pause';
    pause.setAttribute('aria-pressed', String(held));
  };
  const draw = () => {
    const step = HOLD + FADE;
    let year = shots[0].year;
    for (let k = 1; k < n; k++) {
      const a = reduced ? clamp((t - (k - 1) * step - HOLD) / FADE) : sway(clamp((t - (k - 1) * step - HOLD) / FADE));
      frames[k].style.opacity = Math.max(a, 0.002).toFixed(4); // never quite 0, so each layer stays rasterised
      if (a > 0) year = shots[k - 1].year + (shots[k].year - shots[k - 1].year) * (reduced ? Math.round(a) : a);
    }
    // the year rolls through the ones between, the caption changes once the new year has the frame
    col.style.transform = `translate3d(0,${(-(year - y0) * 1.2).toFixed(4)}em,0)`;
    tell(Math.min(n - 1, Math.floor((t + FADE * 0.5) / step)));
    if (!reduced) {
      const p = sway(clamp(t / T));
      push.style.transform = `translate3d(0,${(-1.6 * p).toFixed(3)}%,0) scale(${(1.02 + 0.09 * p).toFixed(4)})`;
    }
    scrub.style.setProperty('--p', clamp(t / T).toFixed(4));
    if (!dragging) range.value = String(Math.round(t * 100));
    range.setAttribute('aria-valuetext', `${shots[Math.min(n - 1, Math.floor((t + FADE * 0.5) / (HOLD + FADE)))].when}`);
  };
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!held) t = Math.min(T, t + dt);
    draw();
    if (t >= T) {
      raf = 0;
      dlg.classList.remove('is-play');
      dlg.classList.add('is-end');
      pause.hidden = true;
      again.hidden = false;
      again.focus();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  const run = () => {
    dlg.classList.add('is-play');
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  // taken by hand: the run holds where it is put, and plays on from there
  const seek = (to) => {
    t = clamp(to / T) * T;
    held = true;
    if (t < T && dlg.classList.contains('is-end')) {
      dlg.classList.remove('is-end');
      pause.hidden = false;
      again.hidden = true;
    }
    label();
    draw();
  };
  const toggle = () => {
    if (t >= T) return start();
    held = !held;
    label();
    if (!held && !raf) run();
  };
  const start = (from = 0) => {
    t = from;
    held = false;
    said = -1;
    dlg.classList.remove('is-end');
    pause.hidden = false;
    again.hidden = true;
    label();
    draw();
    pause.focus();
    run();
  };
  const open = async (k = 0) => {
    if (!dlg) build();
    t = at(k);
    draw();
    dlg.showModal();
    dlg.classList.add('is-wait');
    await ready;
    dlg.classList.add('is-play');
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    dlg.classList.remove('is-wait');
    if (dlg.open) start(at(k));
  };
  go.addEventListener('click', () => open(0));
  // each photograph opens the run at its own year
  figs.forEach((f, k) => {
    const pic = f.querySelector('picture');
    if (!pic) return;
    pic.classList.add('tl-open');
    pic.addEventListener('click', () => open(k));
  });
  go.hidden = false;
}
