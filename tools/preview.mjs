/* The built site on this computer, and on a phone on the same Wi-Fi, before anything is published.
   Run: node tools/preview.mjs     (build first: node build.mjs)     Stop it with Ctrl+C
   Only what is in public/ is served, read afresh each time, so a new build shows on the next reload. */
import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { networkInterfaces } from 'node:os';

const ROOT = resolve(import.meta.dirname, '..', 'public');
const PORT = Number(process.argv[2]) || 4200;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf' };

createServer((req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return res.writeHead(400).end(); }
  let file = resolve(ROOT, `.${path.endsWith('/') ? `${path}index.html` : path}`);
  let code = 200;
  if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { file = resolve(ROOT, '404.html'); code = 404; }
  const size = statSync(file).size;
  const head = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes' };
  const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''); // iPhones ask for a film in parts, or will not play it
  if (part && code === 200 && +part[1] < size) {
    const a = +part[1];
    const z = Math.min(size - 1, part[2] ? +part[2] : size - 1);
    res.writeHead(206, { ...head, 'content-range': `bytes ${a}-${z}/${size}`, 'content-length': z - a + 1 });
    return createReadStream(file, { start: a, end: z }).pipe(res);
  }
  res.writeHead(code, { ...head, 'content-length': size });
  return res.end(req.method === 'HEAD' ? undefined : readFileSync(file));
}).listen(PORT, () => {
  console.log(`This computer:          http://localhost:${PORT}/`);
  for (const [name, list] of Object.entries(networkInterfaces())) for (const i of list) if (i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254')) console.log(`A phone on this Wi-Fi:  http://${i.address}:${PORT}/   (${name})`);
});
