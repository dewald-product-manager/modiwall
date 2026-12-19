# Modiwall website

Static site in plain HTML, CSS and JavaScript. No frameworks, no cookies. Typefaces are Cormorant (statements and list titles) and Montserrat (text), from Google Fonts, served from this site. The font files are cut down to English and the common Western European accents; a letter outside those falls back to a system font.

| Folder | What it holds |
| --- | --- |
| `src/pages` | One file per page. The JSON comment at the top sets title, description and structured data. |
| `src/partials` | Header, footer, logo, closing call to action, visualiser. |
| `src/css`, `src/js` | Styles and behaviour. `frame.js` is the one frame loop every moving thing shares, `gl.js` gets pictures and shaders on to the graphics card without stalling the page, `wall.js` is the living wall (every leaf is its own geometry), `visualise.js` is "See it on your wall", `system.js` is the real-time 3D system, built on the CAD parts (`tools/cad.py` turns the STL exports into `src/static/img/system/parts.bin`; the STL files themselves stay out of git because this repository is public), `form.js` is the one-page quote (`elevation.js` its scale drawing), `book.js` is the journal as a book, `visit.js` the care visit, `home.js` the home page scenes, `pointer.js` is the pointer, `boot.js` runs before first paint. |
| `src/originals` | Master photos: every photograph the site shows, finished and named. `python tools/images.py` cuts them to every size in `public/img`. |
| `src/wall` | Six rendered plantings, interior and exterior by morning, midday and evening (`python tools/wall.py` exports them). |
| `src/brand` | The logo as drawn: `modiwall-logo.svg` (side by side) and `modiwall-logo-stacked.svg`. `python tools/brand.py` draws these, the header, footer and loader marks and every icon from one master, so they always match. |
| `src/static/img/room` | Rendered rooms and hall. `tools/render` makes these and the plantings. |
| `src/foliage` | Plant cut-outs from photographs of planted walls; `python tools/foliage.py` packs them into the leaf texture the living wall uses. |
| `src/static` | Copied as is: fonts, icons, the hand-made pictures (`img/plants`, `img/potted`, `img/system`, `img/signature`), `.htaccess`, `robots.txt`, the form handler. |
| `public` | The built site, made from everything above. **Upload the contents of this folder.** It is in git because GitHub Pages serves the preview from it; never edit it by hand. |
| `material` | Not in git. All the raw material in one place: the clients' photographs and films by project (`photos/`), licensed stock originals (`stock/`), references, mockups (`design/`), manuals (`documents/`) and the CAD (`cad/`). Nothing here is published as it is. |

## Work on it

    node build.mjs            # build src/ into public/ (Node 18+, no packages to install)
    node tools/serve.mjs      # preview at http://localhost:4173 (PORT=4180 for another port), with the live security headers

## Replace a photo with an HD version

1. Save the new photo in `src/originals/` under the **same file name**.
2. `python tools/images.py` (needs Pillow 11.3+; add a name to rebuild only that one).
3. `node build.mjs`

Gallery links point at the largest size of each photo automatically. The links in the "At home" section of
`src/pages/index.html` name a size (for example `bathroom-1920.avif`); check them after replacing those photos.

Plants and rooms are rendered, not photographed: see `tools/render/README.md`.

## Add a journal story

Copy any `src/pages/journal-*.html` and add its slug to a chapter in `CHAPTERS` in `build.mjs`. The header holds the title, description, headline, topic, photo, date, author, sources and
three related stories; the body is plain HTML. The index, feed (`feed.xml`), sitemap,
breadcrumbs and article data are made by the build.

## Preview on GitHub Pages

Pages publishes `main` from the repository root. `index.html` there sends visitors to `public/`, which is the built site.
The form cannot send on Pages (no PHP), and the preview asks search engines not to list it.

## Before going live

- `src/static/api/quote.php` sends the form to info@modiwall.com. Set `MAIL_FROM` to a real mailbox on the domain and send a test. Without PHP, point the form's `action` elsewhere.
- Confirm the facts marked in the hand-over: patent, guarantee wording, 20 vessels and 500 mm per panel.
- Old addresses (`products.html`, `blog.html`, `publications.html` and others) redirect in `.htaccess`.

## Security

Strict Content-Security-Policy (no inline scripts or styles) with Trusted Types: markup can only be written through
`src/js/html.js`, so any other `innerHTML` throws. HSTS, no framing, no third parties, and only GET, HEAD and the form's POST
are accepted. The form checks Origin and Sec-Fetch-Site, has a honeypot, a minimum fill time, a link-spam filter, limits per
visitor and for the whole site, and header-injection protection. Visualiser photos never leave the device.

HSTS is not on the browser preload list. Add `; preload` to the header and submit at hstspreload.org only once every
subdomain of modiwall.com (mail, webmail, anything else) serves HTTPS, because it is very slow to undo.

Every page and every story has a picture of its own for shared links (`img/share-*.jpg`, made by `python tools/images.py --shares`);
a page without a photo uses `img/og.jpg`.

## What the build does for speed

- `tools/css.mjs` drops the styles nothing uses, `tools/js.mjs` packs the scripts. After a change to either, `node tools/csscheck.mjs`
  compares every element of every page under the whole stylesheet and the packed one.
- A photo is served at the size the screen needs. `{{img name}}`, `{{eager name}}` (the page's opening), `{{tall name}}` (an upright crop on
  an upright screen) and `{{phone name}}` (an upright crop on a phone) in a page become the right markup. The crops are in `tools/images.json`.
- `tools/mesh.py` packs the 3D parts.

## IndexNow (Bing and other search engines)

The IndexNow key file (`src/static/8fc76d0b1ca043c8bd2806846aa232e8.txt`) is served from the site root. The key is public by design.
After new or changed pages are live, submit every page in the live sitemap:

```
node tools/indexnow.mjs
```

Check that they were received in Bing Webmaster Tools, under IndexNow.
