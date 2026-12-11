/* The scripts, made smaller for sending. Comments go, and the space between words that nothing depends on; shaders are
   packed the same way. Nothing is renamed or rewritten, so what runs is what is in src/js.
     minJs(source)   the script, packed
     said(source)    everything the script says in quotes: the only place a class it hands out can be written */

const WORD = /[\w$\u0080-￿]/;
const BEFORE_REGEX = /(?:^|[(,=:[!&|?{};+\-*%<>~^])$/;
const WORDS_BEFORE_REGEX = /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw|new|else|do|await|yield)$/;

// a shader inside a template: one line to each #directive, the rest run together
const shader = (s) => {
  const lead = s.match(/^\s*/)[0];
  const tail = s.match(/\s*$/)[0];
  const edge = (x) => (x.includes('\n') ? '\n' : x ? ' ' : '');
  let out = '';
  for (const line of s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '').split('\n').map((x) => x.trim()).filter(Boolean)) {
    if (line[0] === '#') out += `${out && !out.endsWith('\n') ? '\n' : ''}${line.replace(/\s+/g, ' ')}\n`;
    else {
      out += (out && /[\w.]$/.test(out) && /^[\w.]/.test(line) ? ' ' : '')
        + line.replace(/\s+/g, ' ').replace(/ ?([{}();,=*/<>?:&|]) ?/g, '$1').replace(/([+-]) (?![+-])/g, '$1').replace(/(?<![+-]) ([+-])/g, '$1');
    }
  }
  return (out && out[0] !== '#' ? edge(lead) : lead.includes('\n') && out[0] === '#' && lead ? '\n' : '') + (out.endsWith('\n') ? out : out + edge(tail));
};

function pack(src, start, inTemplate, quotes) {
  let out = '';
  let gap = '';
  let depth = 0;
  let i = start;
  const put = (s) => {
    if (!s) return;
    if (gap) {
      const a = out.at(-1) ?? '';
      const b = s[0];
      if (gap === '\n') {
        if (a && !/[{([,;:?=&|*%<>!~^]/.test(a) && !/[)\]},;:?.=&|*%<>^]/.test(b)) out += '\n';
      } else if ((WORD.test(a) && WORD.test(b)) || (a === '+' && b === '+') || (a === '-' && b === '-') || a === '/' || b === '/') out += ' ';
      gap = '';
    }
    out += s;
  };
  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];
    if (/\s/.test(c)) { if (c === '\n' || gap === '\n') gap = '\n'; else gap = ' '; i++; continue; }
    if (c === '/' && d === '/') { const j = src.indexOf('\n', i); i = j < 0 ? src.length : j; gap = '\n'; continue; }
    if (c === '/' && d === '*') { const j = src.indexOf('*/', i + 2) + 2; gap = gap === '\n' || src.slice(i, j).includes('\n') ? '\n' : ' '; i = j; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      quotes.push(src.slice(i + 1, j));
      put(src.slice(i, j + 1));
      i = j + 1;
      continue;
    }
    if (c === '`') {
      const parts = []; // text, code, text, code, ... text
      let j = i + 1;
      let from = j;
      for (;;) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '`') { parts.push(src.slice(from, j)); break; }
        if (src[j] === '$' && src[j + 1] === '{') {
          parts.push(src.slice(from, j));
          const inner = pack(src, j + 2, true, quotes);
          parts.push(inner.out);
          j = inner.i + 1;
          from = j;
          continue;
        }
        j++;
      }
      const texts = parts.filter((_, k) => k % 2 === 0);
      quotes.push(texts.join(' '));
      const glsl = /void main\s*\(/.test(texts.join(''));
      put(`\`${parts.map((p, k) => (k % 2 ? `\${${p}}` : glsl ? shader(p) : p)).join('')}\``);
      i = j + 1;
      continue;
    }
    if (c === '/' && (BEFORE_REGEX.test(out) || WORDS_BEFORE_REGEX.test(out))) {
      let j = i + 1;
      let set = false;
      while (src[j] !== '/' || set) { if (src[j] === '\\') j++; else if (src[j] === '[') set = true; else if (src[j] === ']') set = false; j++; }
      j++;
      while (/[a-z]/.test(src[j] ?? '')) j++;
      put(src.slice(i, j));
      i = j;
      continue;
    }
    if (inTemplate) {
      if (c === '{') depth++;
      if (c === '}' && !depth--) return { out, i };
    }
    if (WORD.test(c)) {
      let j = i + 1;
      while (j < src.length && WORD.test(src[j])) j++;
      put(src.slice(i, j));
      i = j;
      continue;
    }
    put(c);
    i++;
  }
  return { out, i };
}

export const minJs = (src) => `${pack(src, 0, false, []).out.trim()}\n`;
export const said = (src) => { const quotes = []; pack(src, 0, false, quotes); return quotes; };
