"""The bodies for the white background: body-{sex}-{build}-{empty|water}-light.webp in assets/images.

The usual bodies are a glowing dark teal hologram made for a black page. On white the same figures become
"pearl glass": the empty body is a light pearl with a soft teal edge, and the water is clear blue. The
shading comes from each picture's own brightness, so muscles, the plate and the outline stay where they are
(the outline in body-avatar-outline.ts still fits). Run after pack.py:

    python3 scripts/body-avatar/light.py
"""
import os

import numpy as np
from PIL import Image

A = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
IMAGES = f'{A}/assets/images'

# From the darkest part of the picture to the brightest (the glowing edge).
EMPTY = ['#fbfcfc', '#dde9ec', '#9cc4cb', '#3f8a94']
WATER = ['#d4f8fd', '#5ad8ef', '#13a6cc', '#0a6f99']


def hex_rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def recolour(path, stops, gamma):
    a = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255
    lum = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    seen = a[..., 3] > 0.3
    lo, hi = np.percentile(lum[seen], 1), np.percentile(lum[seen], 99.5)
    t = np.clip((lum - lo) / (hi - lo), 0, 1) ** gamma
    xs = np.linspace(0, 1, len(stops))
    cols = np.array([hex_rgb(c) for c in stops])
    rgb = np.stack([np.interp(t, xs, cols[:, k]) for k in range(3)], -1)
    out = np.concatenate([rgb, a[..., 3:4]], -1)
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), 'RGBA')


for sex in ('male', 'female'):
    for build in ('thin', 'normal', 'heavy', 'obese'):
        for kind, stops, gamma in (('empty', EMPTY, 0.85), ('water', WATER, 0.95)):
            src = f'{IMAGES}/body-{sex}-{build}-{kind}.webp'
            recolour(src, stops, gamma).save(f'{IMAGES}/body-{sex}-{build}-{kind}-light.webp', 'WEBP', quality=92, method=6)
            print('wrote', f'body-{sex}-{build}-{kind}-light.webp')
