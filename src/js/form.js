/* The quote: one short page (details, what the wall is, its size, the work, anything else), with the wall drawn to
   scale beside it as it is answered, and nothing typed is ever lost. Without scripts the same form shows, without the drawing. */
import { html } from './html.js';
import { createElevation } from './elevation.js';

const RULES = {
  name: (v) => (v.trim().length < 2 ? 'Enter your name.' : ''),
  email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Enter an email address like name@example.co.za.'),
  phone: (v) => (!v.trim() || /^[+\d][\d\s()-]{7,19}$/.test(v.trim()) ? '' : 'Enter a phone number using digits, for example 082 123 4567.'),
};
const num = (v) => (Math.round(v * 100) / 100).toString();

export function initForm(form) {
  const q = new URLSearchParams(location.search);
  const page = form.closest('[data-commission]');
  const $ = (s) => page.querySelector(s);
  const el = (n) => form.elements[n];
  const msg = form.querySelector('[data-msg]');
  const send = form.querySelector('[type=submit]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const started = Date.now();
  let sized = false; // only send a size the visitor actually gave

  /* the wall can be pulled to size by its corner */
  const el0 = $('[data-el]');
  const room = createElevation(el0);
  {
    let on = false;
    const { grip } = room;
    grip.addEventListener('pointerdown', (e) => {
      on = true;
      grip.setPointerCapture(e.pointerId);
      page.classList.add('is-pulling');
      e.preventDefault();
    });
    grip.addEventListener('pointermove', (e) => {
      if (!on) return;
      const [w, h] = room.metres(e.clientX, e.clientY);
      const snap = (x, lo, hi) => Math.min(hi, Math.max(lo, Math.round(x * 2) / 2));
      el('w').value = snap(w, 1, 12);
      el('h').value = snap(h, 1, 5);
      size();
    });
    const off = () => {
      on = false;
      page.classList.remove('is-pulling');
    };
    grip.addEventListener('pointerup', off);
    grip.addEventListener('pointercancel', off);
  }
  /* ---- the drawing and the sentence ---- */
  const picked = (n) => form.querySelector(`[name=${n}]:checked`)?.value ?? '';
  let saying = 0;
  const line = $('[data-sentence]');
  const words = line.firstElementChild;
  const say = (text) => {
    if (text === 'A wall.') text = 'A wall, and the room it belongs to.';
    if (words.textContent === text) return;
    clearTimeout(saying);
    if (reduced) {
      words.textContent = text;
      return;
    }
    line.classList.add('turn');
    saying = setTimeout(() => {
      words.textContent = text;
      line.classList.remove('turn');
    }, 420);
  };
  const dim = (n, d) => Math.min(n === 'w' ? 60 : 20, Number(el(n).value) || d);
  const draw = () => {
    const w = dim('w', 3);
    const h = dim('h', 2.5);
    room.size(Math.min(12, w), Math.min(5, h));
    const v = Number(el('area').value) || w * h;
    page.querySelectorAll('[data-area]').forEach((o) => { o.textContent = sized ? `${num(v)} m²` : ''; });
    // under the drawing: the area, and for a living wall about how many plants it holds (some eighty to the square metre)
    const plants = picked('wall') !== 'artificial' ? Math.round((v * 80) / 10) * 10 : 0;
    $('[data-el-area]').textContent = sized ? `${num(v)} m²` : '';
    $('[data-el-count]').textContent = sized ? (plants ? `About ${plants.toLocaleString('en-ZA')} plants` : 'Composed and installed by us') : 'Drawn to scale, beside a person';
    const kind = { living: 'A living wall', artificial: 'An artificial wall', unsure: 'A wall' }[picked('wall')] ?? 'A wall';
    const where = { indoors: ', indoors', outdoors: ', outdoors', both: ', indoors and out' }[picked('where')] ?? '';
    const place = el('place').value.trim();
    say(`${kind}${where}${sized ? `, about ${num(v)} square metres` : ''}${place ? `, in ${place}` : ''}.`);
    page.classList.toggle('is-sized', sized);
    page.dataset.kind = picked('wall');
    // the summary beside the drawing: what has been answered so far, in plain words
    const sum = (k, v, none) => { const d = page.querySelector(`[data-sum="${k}"]`); if (d) { d.textContent = v || none; d.classList.toggle('is-set', !!v); } };
    sum('wall', { living: 'Living', artificial: 'Artificial', unsure: 'Advise me' }[picked('wall')], 'Living or artificial');
    sum('where', { indoors: 'Indoors', outdoors: 'Outdoors', both: 'Indoors and out' }[picked('where')], 'Indoors or out');
    sum('size', sized ? `${num(dim('w', 3))} × ${num(dim('h', 2.5))} m, ${num(v)} m²` : '', 'Pull the corner, or type it in');
    const care = { weekly: 'Weekly visits', monthly: 'Monthly visits', none: 'No visits' }[picked('care')];
    sum('care', [form.querySelector('[name=install]')?.checked ? 'Installed by us' : '', care].filter(Boolean).join(', '), 'Installation and visits');
  };
  const size = () => {
    sized = Number(el('w').value) > 0 && Number(el('h').value) > 0;
    el('area').value = sized ? num(dim('w', 3) * dim('h', 2.5)) : '';
    draw();
  };
  el('w').addEventListener('input', size);
  el('h').addEventListener('input', size);
  const fromArea = (a) => {
    const w = Math.min(12, Math.max(1, Math.round(Math.sqrt(a * 1.3) * 2) / 2));
    el('w').value = w;
    el('h').value = Math.min(5, Math.max(1, Math.round((a / w) * 2) / 2));
  };
  form.addEventListener('change', draw);
  el('place').addEventListener('input', draw);

  /* ---- a draft: every answer stays in this tab, so a slip back, a reload or a phone call in between loses nothing ---- */
  const KEY = 'mw-quote';
  const fields = [...form.elements].filter((f) => f.name && !['website', 'elapsed'].includes(f.name) && !['hidden', 'submit', 'button'].includes(f.type));
  const keep = () => {
    const d = {};
    for (const f of fields) {
      if (f.type === 'checkbox') d[f.name] = f.checked ? f.value : '';
      else if (f.type === 'radio') { if (f.checked) d[f.name] = f.value; }
      else if (f.value) d[f.name] = f.value;
    }
    try { sessionStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage off: the draft just is not kept */ }
  };
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    for (const f of fields) {
      if (!(f.name in d)) continue;
      if (f.type === 'checkbox' || f.type === 'radio') f.checked = d[f.name] === f.value;
      else f.value = d[f.name];
    }
    if (el('w').value || el('h').value) size();
  } catch { /* nothing kept, or nothing readable */ }
  form.addEventListener('input', keep);
  form.addEventListener('change', keep);

  // ?area= and ?role= come from links on this site; only accept known-good values
  const area = Number(q.get('area'));
  if (area >= 0.25 && area <= 2000) {
    fromArea(area);
    el('area').value = num(area);
    sized = true;
  }
  const role = q.get('role');
  if (/^[a-z]{3,20}$/.test(role ?? '')) {
    if (['home', 'estate', 'architect', 'developer', 'business', 'other'].includes(role)) el('role').value = role;
  }
  draw();

  /* ---- errors ---- */
  const setError = (name, text) => {
    form.querySelector(`[data-e="${name}"]`).textContent = text;
    if (text) el(name).setAttribute('aria-invalid', 'true');
    else el(name).removeAttribute('aria-invalid');
    return text;
  };
  for (const name in RULES) {
    el(name).addEventListener('blur', () => el(name).value && setError(name, RULES[name](el(name).value)));
    el(name).addEventListener('input', () => el(name).hasAttribute('aria-invalid') && setError(name, RULES[name](el(name).value)));
  }

  /* ---- one page: the drawing stays beside every question ---- */
  page.classList.add('is-one');

  /* ---- send ---- */
  form.noValidate = true;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = '';
    msg.className = 'form__msg';
    const bad = Object.keys(RULES).filter((n) => setError(n, RULES[n](el(n).value)));
    const ok = el('consent').checked;
    form.querySelector('[data-e="consent"]').textContent = ok ? '' : 'Tick this box so we may reply to you.';
    if (!ok) bad.push('consent');
    if (bad.length) {
      el(bad[0]).scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
      el(bad[0]).focus({ preventScroll: true });
      return;
    }
    const data = new FormData(form);
    if (!sized) ['w', 'h', 'area'].forEach((n) => data.delete(n));
    data.set('elapsed', String(Date.now() - started));
    const label = send.textContent;
    send.disabled = true;
    send.textContent = 'Sending…';
    send.setAttribute('aria-busy', 'true');
    page.classList.add('is-sending');
    try {
      const res = await fetch(form.action, { method: 'POST', body: data, headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: AbortSignal.timeout(15000) });
      const body = await res.json();
      if (!res.ok || !body.ok) throw new Error(body.error || '');
      const done = document.createElement('div');
      done.className = 'sent';
      done.tabIndex = -1;
      done.innerHTML = html('<h2>Planted.</h2><p class="lede"></p><a class="btn" href="vertical-garden.html">See our walls</a>');
      done.querySelector('p').textContent = `Thank you, ${data.get('name')}. Your quote request has been sent, and we will reply to ${data.get('email')}.`;
      form.replaceWith(done);
      try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ }
      page.classList.add('is-sent');
      done.focus();
      done.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    } catch (err) {
      send.disabled = false;
      send.textContent = label;
      send.removeAttribute('aria-busy');
      msg.classList.add('bad');
      msg.textContent = `${err.message && err.message.length < 140 && !/fetch|JSON|abort|timed|Unexpected/i.test(err.message) ? err.message : 'Your request was not sent. What you typed is still here, so you can try again.'} `;
      const lines = [...data].filter(([k, v]) => v && !['website', 'elapsed', 'consent'].includes(k)).map(([k, v]) => `${k}: ${v}`).join('\n');
      const a = document.createElement('a');
      a.href = `mailto:info@modiwall.com?subject=${encodeURIComponent('Quote request')}&body=${encodeURIComponent(lines)}`;
      a.textContent = 'Or send it by email instead.';
      msg.append(a);
    } finally {
      page.classList.remove('is-sending');
    }
  });
}
