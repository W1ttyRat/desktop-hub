"""Check a layered PSD for Live2D import: 8-bit RGB, unique layer names, no empty layers, no fully opaque
semi-transparent halo (reports the share of faint alpha pixels per layer). Usage: python -I scripts/art/check_psd.py <file.psd>
Needs psd-tools (the venv in art-src/see-through has it)."""
import sys
import numpy as np
from psd_tools import PSDImage

psd = PSDImage.open(sys.argv[1])
bad = []
if psd.depth != 8: bad.append(f"depth {psd.depth}, need 8")
if int(psd.color_mode) != 3: bad.append(f"mode {psd.color_mode}, need RGB")
names = [l.name for l in psd.descendants() if not l.is_group()]
dup = {n for n in names if names.count(n) > 1}
if dup: bad.append(f"duplicate layer names: {sorted(dup)}")
for l in psd.descendants():
    if l.is_group(): continue
    if l.has_mask(): bad.append(f"{l.name}: mask not applied")
    img = l.numpy("shape")
    if img is None or not img.any(): bad.append(f"{l.name}: empty")
    else:
        a = l.numpy()[..., -1]
        if a.min() >= 1: bad.append(f"{l.name}: fully opaque, transparency lost")
        faint = float(((a > 0) & (a < 0.15)).sum()) / max(1, int((a > 0).sum()))
        if faint > 0.08: bad.append(f"{l.name}: {faint:.0%} faint alpha pixels (halo)")
print(f"{len(names)} layers, {psd.width}x{psd.height}")
print("OK" if not bad else "\n".join(bad))
sys.exit(1 if bad else 0)
