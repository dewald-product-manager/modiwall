/* Runs before first paint: marks that scripts run; the opening mark is shown once per visit, on the home page only. */
document.documentElement.classList.add('js');
try {
  if (!sessionStorage.getItem('mw')) document.documentElement.classList.add('first');
  sessionStorage.setItem('mw', '1');
} catch { /* storage blocked: no opening mark */ }
/* On an extremely slow line (what the browser calls 2G) the page would take minutes to arrive: go straight to the light
   version before anything else is fetched, at the part of it that matches this page. Not for crawlers, not for pages
   kept out of search (the 404, thank-you), and never again in this visit once the full site is asked for (?full). */
try {
  if (/[?&]full\b/.test(location.search)) sessionStorage.setItem('full', '1');
  const n = navigator.connection;
  const robots = document.querySelector('meta[name="robots"]');
  if (n && /^(slow-2g|2g)$/.test(n.effectiveType || '') && !sessionStorage.getItem('full')
    && !/bot|crawl|spider|lighthouse|headless/i.test(navigator.userAgent) && !(robots && /noindex/.test(robots.content))) {
    const at = { 'get-a-quote': '#quote', 'how-it-works': '#how', journey: '#clients', 'projects-artificial-walls': '#artificial', 'privacy-policy': '' };
    const page = (location.pathname.match(/([\w-]+)\.html$/) || [])[1] || '';
    if (page !== 'privacy-policy') location.replace('lite.html' + (at[page] || ''));
  }
} catch { /* no storage or no connection info: the full site, as always */ }
