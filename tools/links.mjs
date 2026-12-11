/* Checks every link, picture, script and anchor in the built site, served or not:  node tools/links.mjs
   Fails if an address starts at the domain's root (it would miss the site's own folder on GitHub Pages), if the file is
   not there, or if a page has no such anchor. build.mjs runs it after every build. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';

export function checkLinks(root = 'public') {
  const bad = [];
  const pages = readdirSync(root).filter((f) => f.endsWith('.html'));
  const clean = (f) => readFileSync(`${root}/${f}`, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g, '');
  const text = Object.fromEntries(pages.map((f) => [f, clean(f)]));
  const ids = Object.fromEntries(pages.map((f) => [f, new Set([...text[f].matchAll(/\sid=(["'])(.*?)\1/g)].map((m) => m[2]))]));
  // a filter answers to its choices' names, and the plants page to #exterior
  for (const f of pages) for (const m of text[f].matchAll(/<button type="button" value="(\w+)" aria-pressed/g)) ids[f].add(m[1]);
  ids['plants.html']?.add('exterior');
  let n = 0;
  for (const f of pages) {
    const at = [...text[f].matchAll(/\s(?:href|src|action|poster|data-poster|data-peek|data-img|data-hang|data-hang-l)=(["'])(.*?)\1/g)].map((m) => m[2]);
    for (const m of text[f].matchAll(/\ssrcset=(["'])(.*?)\1/g)) at.push(...m[2].split(',').map((s) => s.trim().split(/\s+/)[0]));
    for (const u of at) {
      if (/^(https?:|mailto:|tel:|data:|blob:|\/\/)/.test(u)) continue;
      n++;
      if (u.startsWith('/') && f !== '404.html') { bad.push(`${f}: ${u} starts at the domain's root`); continue; }
      const [path, hash] = u.replace(/^\//, '').split('#');
      const file = path.split('?')[0].replace(/^\.\//, '');
      const page = file === '' ? (path.split('?')[0] === '' && u !== '/' ? f : 'index.html') : file;
      if (!existsSync(`${root}/${page}`)) bad.push(`${f}: ${u} is not there`);
      else if (hash && ids[page] && !ids[page].has(decodeURIComponent(hash))) bad.push(`${f}: ${u} has no such anchor`);
    }
  }
  return { n, bad };
}
if (process.argv[1]?.endsWith('links.mjs')) {
  const { n, bad } = checkLinks();
  console.log(`${n} addresses checked, ${bad.length} broken`);
  bad.forEach((b) => console.log('  ' + b));
  process.exit(bad.length ? 1 : 0);
}
