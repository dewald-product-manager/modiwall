// Tells Bing and the other IndexNow search engines about every page in the live sitemap.
// Run `node tools/indexnow.mjs` after a deploy has gone live. The key is public by design: it is served from the site root.
const HOST = 'www.modiwall.com';
const KEY = '8fc76d0b1ca043c8bd2806846aa232e8';
const keyLocation = `https://${HOST}/${KEY}.txt`;

async function read(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${url} returned ${response.status}. Is the latest version deployed?`);
  return response.text();
}

if ((await read(keyLocation)).trim() !== KEY) throw new Error(`${keyLocation} does not contain the key.`);

const sitemap = await read(`https://${HOST}/sitemap.xml`);
const urlList = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
if (!urlList.length) throw new Error('The live sitemap has no URLs.');

const response = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation, urlList }),
  signal: AbortSignal.timeout(30000),
});
if (!response.ok) throw new Error(`IndexNow returned ${response.status}: ${await response.text()}`);
console.log(`IndexNow accepted ${urlList.length} URLs (HTTP ${response.status}).`);
