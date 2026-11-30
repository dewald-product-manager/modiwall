/* The index of the commission: a fine rule along the edge between the questions and the room, five numbered stations on it,
   and a line of lime that is drawn down it as each question is answered. (The file keeps its old name; the form calls it.) */
import { page } from './frame.js';

export function initVine(sec) {
  const host = sec.querySelector('[data-vine]');
  const marks = [...host.querySelectorAll('[data-vine-at]')];
  const N = marks.length;
  let reach = 0;
  const set = (at, sent) => {
    // how far the rule is drawn: to the current station, or all the way once sent
    host.style.setProperty('--g', sent ? 1 : at / (N - 1));
    marks.forEach((m, i) => {
      m.disabled = i > at && !sent && i > reach;
      m.classList.toggle('grown', sent || i <= Math.max(at, reach));
      if (i === at && !sent) m.setAttribute('aria-current', 'step');
      else m.removeAttribute('aria-current');
    });
  };
  sec.addEventListener('mw:step', (e) => {
    reach = Math.max(reach, e.detail.at);
    set(e.detail.at, e.detail.sent);
  });
  marks.forEach((m, i) => m.addEventListener('click', () => sec.dispatchEvent(new CustomEvent('mw:go', { detail: i }))));
  set(Number(sec.dataset.at) || 0);
  host.classList.add('is-live');
  return { page };
}
