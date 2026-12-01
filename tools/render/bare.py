"""The bare rooms "See it on your wall" begins in, at full resolution: only the unplanted pictures the visualiser reads.

The preview shows about three fifths of the room's width, so on a sharp screen it needs twice the pixels the planted
set was made at. Exports as export.py does: denoised, filmed, img/room/{in,out}-0.avif and the small -s copies.
    python bare.py 4400 180 in,out
"""
import sys
import numpy as np, rt
from rooma import scene, cam
from export import denoise, avif, small

px, spp = int(sys.argv[1]), int(sys.argv[2])
for k in sys.argv[3].split(','):
    n = f'ra_{k}0'; scene(k, 0, n)
    rt.render(n, [(n, cam(px, spp, aov=True))])
    a, al, c = rt.load(n); x = denoise(a[..., 0, :] + a[..., 1, :], rt.aov(n), keep=.1)
    img = rt.srgb(rt.film(x, .78, 1.0)); avif(img, f'{k}-0', 62); avif(small(img, 1320), f'{k}-0-s', 56)
    print(k, img.shape)
