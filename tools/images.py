"""Turn src/originals/* into responsive AVIF + JPEG in public/img. The originals are the enhanced masters (tools/render/enhance.py).

Replacing a photo: drop the HD file into src/originals/ with the SAME name, then
    python tools/images.py            (needs Pillow 11.3 or newer)
    node build.mjs
Only what is not there yet (a new width, a new picture):  python tools/images.py --missing
One width of everything again (its quality has changed):   python tools/images.py --again=768
Only the pictures a shared link shows:                     python tools/images.py --shares
"""
import io
import json
import os
import re
import sys
from PIL import Image, ImageChops, ImageFilter, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src", "originals")
OUT = os.path.join(ROOT, "public", "img")
WIDTHS = {"photo": [480, 768, 960, 1440, 2048, 2880], "plant": [320], "logo": [280]}

os.makedirs(OUT, exist_ok=True)
spec = json.load(open(os.path.join(ROOT, "tools", "images.json"), encoding="utf8"))
missing = "--missing" in sys.argv
again = next((int(a[8:]) for a in sys.argv if a.startswith("--again=")), 0)
shares = "--shares" in sys.argv
only = set(a for a in sys.argv[1:] if not a.startswith("--"))  # optional: names to rebuild
manifest = {}


# Every photograph is set lighter than its master (asked for in December 2026: the pictures read too dark).
# A gamma below 1 opens the shadows and middle tones and leaves white where it was; black products are opened
# further, so their channels and edges can be seen. "lift" in images.json overrides it for one picture (1 = as shot).
LIFT = 0.82
LIFT_PRODUCT = 0.74


def lift(im, g):
    if g == 1:
        return im
    lut = [round(255 * (i / 255) ** g) for i in range(256)]
    return im.point(lut * 3)


def trim(im):
    diff = ImageChops.difference(im, Image.new("RGB", im.size, "white"))
    box = diff.convert("L").point(lambda v: 255 if v > 18 else 0).getbbox()
    return im.crop(box) if box else im


for key, v in spec.items():
    kind = v.get("kind", "photo")
    im = ImageOps.exif_transpose(Image.open(os.path.join(SRC, v["src"]))).convert("RGB")
    if "crop" in v:
        im = im.crop(v["crop"])
    if v.get("white"):  # lift a studio grey background to pure white
        im = im.point(lambda p: min(255, round(p * 255 / 247)))
    im = lift(im, v.get("lift", LIFT_PRODUCT if v.get("white") else LIFT if kind == "photo" else 1))
    if kind == "logo":
        im = trim(im)
    widths = v.get("widths") or [w for w in WIDTHS[kind] if w <= im.width] or [im.width]
    if v.get("xl") and im.width >= 3840:  # a picture that is crossed into, larger than the screen
        widths.append(3840)
    if kind == "photo" and "widths" not in v and im.width < WIDTHS["photo"][-1] and im.width > widths[-1] * 1.12:
        widths.append(im.width)
    fallback = min(widths, key=lambda w: abs(w - 960))
    if not shares and (not only or key in only):
        for w in widths:
            h = round(im.height * w / im.width)
            # the larger the picture, the closer its pixels stand, and the harder it can be packed
            # (768 is the phone's size, and stands there at twice the screen's own points; December 2026: the two widest sizes
            # packed harder, as they were slow to arrive, and at those sizes the difference does not show)
            q = 60 if kind != "photo" else 66 if w <= 480 else 57 if w == 768 else 63 if w <= 960 else 56 if w <= 1440 else 51 if w <= 2048 else 50
            if v.get("hq") and w > 960:  # a hero that fills the screen: packed more lightly
                q = min(72, q + 12)
            # a portrait crop is seen on a phone as closely as the widest size of its photo, so it is packed like that one
            q = v.get("q", q)
            if (again and w != again) or (missing and os.path.exists(os.path.join(OUT, f"{key}-{w}.avif"))):
                continue
            o = im.resize((w, h), Image.LANCZOS)
            if kind == "photo" and w < im.width and not v.get("soft"):
                o = o.filter(ImageFilter.UnsharpMask(.6, 38, 1))
            o.save(os.path.join(OUT, f"{key}-{w}.avif"), quality=q, speed=4)
        # (a crop that is only ever a <source> of another picture needs no plain JPEG of its own)
        if not v.get("source") and not again and not (missing and os.path.exists(os.path.join(OUT, f"{key}-{fallback}.jpg"))):
            im.resize((fallback, round(im.height * fallback / im.width)), Image.LANCZOS).save(
                os.path.join(OUT, f"{key}-{fallback}.jpg"), quality=80, optimize=True, progressive=True)
    avg = im.resize((1, 1), Image.BOX).getpixel((0, 0))
    manifest[key] = {
        **{a: b for a, b in v.items() if a not in ("src", "crop", "white", "lift", "q", "soft", "source", "share")},
        "w": im.width, "h": im.height, "widths": widths, "fallback": fallback,
        "avg": "#%02x%02x%02x" % avg,
    }

json.dump(manifest, open(os.path.join(ROOT, "src", "images.manifest.json"), "w", encoding="utf8"), indent=1)


def card(key, name):
    """1200 x 630, as light as the picture on the page, and light enough to download that every app shows it (300 KB).
    "share" in images.json says which part of the photo: [across, down], 0 to 1"""
    v = spec[key]
    im = ImageOps.exif_transpose(Image.open(os.path.join(SRC, v["src"]))).convert("RGB")
    if "crop" in v:
        im = im.crop(v["crop"])
    im = lift(ImageOps.fit(im, (1200, 630), Image.LANCZOS, centering=v.get("share", (.5, .5))), v.get("lift", LIFT))
    for q in range(82, 50, -4):
        b = io.BytesIO()
        im.save(b, "JPEG", quality=q, optimize=True, progressive=True)
        if b.tell() < 285_000:
            break
    open(os.path.join(OUT, name), "wb").write(b.getvalue())


if shares or not missing and not again and (not only or "og" in only):  # the picture a link shows when its page has none
    card("courtyard-bands", "og.jpg")

# and one of its own for every page that opens with a photo ({{eager name}}) and every story (its "image")
PAGES = os.path.join(ROOT, "src", "pages")
leads = set()
for f in os.listdir(PAGES):
    if f.endswith(".html"):
        page = open(os.path.join(PAGES, f), encoding="utf8").read()
        leads |= set(re.findall(r"\{\{eager\s+([\w-]+)", page) or re.findall(r'"image":\s*"([\w-]+)"', page[:page.find("-->")]))
for key in sorted(leads & set(spec)):
    if again or (missing and os.path.exists(os.path.join(OUT, f"share-{key}.jpg"))):
        continue
    if not only or "og" in only or key in only:
        card(key, f"share-{key}.jpg")
print(len(manifest), "images ready")
