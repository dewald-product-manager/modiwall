/* Runs before first paint: marks that scripts run; the opening mark is shown once per visit, on the home page only. */
document.documentElement.classList.add('js');
try {
  if (!sessionStorage.getItem('mw')) document.documentElement.classList.add('first');
  sessionStorage.setItem('mw', '1');
} catch { /* storage blocked: no opening mark */ }
/* On an extremely slow line the page would take minutes to arrive: go to the light version instead, at the part of it
   that matches this page. Not for crawlers, not for pages kept out of search (the 404, thank-you), and never again in
   this visit once the full site is asked for (?full).
   Two signs, either is enough:
   - what the browser knows of the line (Chrome, Edge, Android): 2G, a round trip of a second or more, or under 150 kbps;
   - in every browser, Safari included: nothing at all on screen seven seconds after the page was asked for. A visitor
     looking at a blank screen loses nothing by being moved, and the light page arrives in a few seconds even then.
     Not when the tab was opened in the background (it paints nothing until it is looked at). */
try {
  if (/[?&]full\b/.test(location.search)) sessionStorage.setItem('full', '1');
  const robots = document.querySelector('meta[name="robots"]');
  const page = (location.pathname.match(/([\w-]+)\.html$/) || [])[1] || '';
  if (!sessionStorage.getItem('full') && page !== 'privacy-policy' && !/bot|crawl|spider|lighthouse|headless/i.test(navigator.userAgent)
    && !(robots && /noindex/.test(robots.content))) {
    const at = { 'get-a-quote': '#quote', 'how-it-works': '#how', journey: '#clients', 'projects-artificial-walls': '#artificial' };
    const go = () => { if (!sessionStorage.getItem('full')) location.replace('lite.html' + (at[page] || '')); };
    const n = navigator.connection;
    if (n && (/^(slow-2g|2g)$/.test(n.effectiveType || '') || n.rtt >= 1000 || (n.downlink > 0 && n.downlink < 0.15))) go();
    else {
      let painted = false;
      let away = document.visibilityState !== 'visible';
      addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') away = true; });
      try {
        new PerformanceObserver((l) => { if (l.getEntries().some((e) => e.name === 'first-contentful-paint')) painted = true; })
          .observe({ type: 'paint', buffered: true });
      } catch { painted = null; } // no paint timing: judge by whether the page has been read through instead
      setTimeout(() => {
        if (painted === null) painted = document.readyState !== 'loading';
        if (!painted && !away) go();
      }, Math.max(0, 7000 - performance.now()));
    }
  }
} catch { /* no storage: the full site, as always */ }
