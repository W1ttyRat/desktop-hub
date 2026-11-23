"""Cut the front-view figure out of each AI character sheet (art-src/ai/<name>-sheet.jpg) into a transparent PNG
(src/renderer/src/mascot/art/<name>.png). One-off art tool, run by hand: `python -I scripts/cut-ai-mascots.py`
(needs Pillow, numpy, scipy). The sheets are on a flat chroma background (magenta or green); the key color is read
from the corners. Only background connected to the image border (plus near-exact key holes) is removed, so costume
colors close to the key (Shard's magenta collar and boots) survive inside the outline.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'ai'
OUT = ROOT / 'src' / 'renderer' / 'src' / 'mascot' / 'art'
NAMES = ['shard', 'volt', 'nyx']
# per sheet: hole threshold, and green despill (only safe when the costume has no green)
TUNE = {'nyx': {'hole': 80.0, 'despill_green': True}}
HEIGHT = 720  # output figure height in px (largest pet is 360 px, 2x for HiDPI)
T0, T1 = 40.0, 110.0  # key distance: below T0 fully transparent, above T1 fully opaque (background region only)
HOLE = 30.0  # enclosed pixels this close to the key are background holes (between arm and body)


def cut(name: str) -> None:
    sheet = np.asarray(Image.open(SRC / f'{name}-sheet.jpg').convert('RGB')).astype(np.float32)
    h, w, _ = sheet.shape
    corners = np.array([sheet[4, 4], sheet[4, w - 5], sheet[h - 5, 4], sheet[h - 5, w - 5]])
    key = corners.mean(axis=0)
    front = sheet[:, : w // 2]
    d = np.sqrt(((front - key) ** 2).sum(axis=2))

    bgish = d < T1
    labels, _ = ndimage.label(bgish)
    edge = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    edge = edge[edge > 0]
    tune = TUNE.get(name, {})
    bg = np.isin(labels, edge) | (d < tune.get('hole', HOLE))

    a = np.ones_like(d)
    a[bg] = np.clip((d[bg] - T0) / (T1 - T0), 0, 1)
    safe = np.maximum(a, 1e-3)[..., None]
    rgb = np.clip((front - key * (1 - a[..., None])) / safe, 0, 255)  # un-mix the key from soft edges
    if tune.get('despill_green'):
        rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]))
    rgba = np.dstack([rgb, a * 255]).astype(np.uint8)

    solid = ndimage.binary_opening(a > 0.12, iterations=2)  # ignore specks when finding the figure box
    ys, xs = np.nonzero(solid)
    if len(xs) == 0:
        sys.exit(f'{name}: nothing left after keying')
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    fig = Image.fromarray(rgba[y0:y1, x0:x1], 'RGBA')
    scale = HEIGHT / fig.size[1]
    fig = fig.resize((round(fig.size[0] * scale), HEIGHT), Image.LANCZOS)
    OUT.mkdir(parents=True, exist_ok=True)
    fig.save(OUT / f'{name}.png', optimize=True)
    print(name, 'key', key.round().astype(int).tolist(), 'box', (x0, y0, x1, y1), '->', fig.size)


if __name__ == '__main__':
    for n in NAMES:
        cut(n)
