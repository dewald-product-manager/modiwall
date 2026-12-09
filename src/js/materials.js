/* Stone, timber, light: five lines over one still photograph, each arriving and leaving as the page is read. */
import { clamp, smooth } from './frame.js';

export async function initMaterials(sec) {
  const lines = [...sec.querySelectorAll('[data-line]')];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    sec.classList.add('is-flat');
    return;
  }
  // when each line is on stage
  const say = [[-0.2, -0.1, 0.13, 0.19], [0.22, 0.28, 0.35, 0.41], [0.43, 0.49, 0.56, 0.62], [0.64, 0.69, 0.74, 0.79], [0.84, 0.91, 3, 4]];
  const was = lines.map(() => '');
  function words(p) {
    lines.forEach((n, i) => {
      const [a, b, c, d] = say[i];
      const inn = smooth(clamp((p - a) / (b - a)));
      const out = smooth(clamp((p - c) / (d - c)));
      const key = `${inn.toFixed(3)} ${out.toFixed(3)}`;
      if (key === was[i]) return;
      was[i] = key;
      const s = n.style;
      s.visibility = inn > 0 && out < 1 ? 'visible' : 'hidden';
      s.opacity = (inn * (1 - out)).toFixed(3);
      s.transform = `translate3d(0,${((1 - inn) * 0.34 - out * 0.26).toFixed(4)}em,0)`;
      const b2 = (1 - inn + out * 0.8) * 12;
      s.filter = b2 > 0.05 ? `blur(${b2.toFixed(2)}px)` : 'none';
    });
  }
  let raf = 0;
  const draw = () => {
    raf = 0;
    const r = sec.getBoundingClientRect();
    words(clamp(-r.top / Math.max(1, r.height - innerHeight)));
  };
  const ask = () => { raf ||= requestAnimationFrame(draw); };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask, { passive: true });
  sec.classList.add('is-lit');
  draw();
}
