"""Write a layered 8-bit RGB PSD from an OpenRaster file (layers and groups kept, names unique, no masks), cleaning faint
edge halos on the way: alpha below 6% is dropped and colours under soft edges are pulled from the solid interior.
Usage: art-src/see-through/.venv/Scripts/python.exe -I scripts/art/export_psd.py in.ora out.psd"""
import io, sys, zipfile
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image
from psd_tools import PSDImage
from psd_tools.api.layers import Group, PixelLayer

def shift(a, dy, dx):
    o = np.roll(np.roll(a, dy, 0), dx, 1)             # roll wraps: clear the wrapped rows and columns
    if dy > 0: o[:dy] = 0
    elif dy < 0: o[dy:] = 0
    if dx > 0: o[:, :dx] = 0
    elif dx < 0: o[:, dx:] = 0
    return o

def clean(im):
    a = np.asarray(im.convert("RGBA")).astype(np.float32)
    al = a[..., 3] / 255
    al[al < 0.06] = 0
    known = al > 0.9
    soft = (al > 0) & ~known
    for _ in range(3):                                          # grow the solid colours outward over the soft edge
        acc, cnt = np.zeros_like(a[..., :3]), np.zeros(al.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                k = shift(known, dy, dx)
                acc += shift(a[..., :3], dy, dx) * k[..., None]; cnt += k
        fill = soft & ~known & (cnt > 0)
        a[fill, :3] = acc[fill] / cnt[fill][:, None]
        known = known | fill
    a[..., 3] = al * 255
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")

src, dst = sys.argv[1:3]
z = zipfile.ZipFile(src)
root = ET.fromstring(z.read("stack.xml"))
W, H = int(root.get("w")), int(root.get("h"))
psd = PSDImage.new("RGB", (W, H), depth=8)
seen = set()

def add(node, parent):
    for el in reversed(list(node)):                             # OpenRaster lists the top layer first, PSD the bottom first
        if el.tag == "stack":
            add(el, Group.new(parent, el.get("name")))
        elif el.tag == "layer":
            name = el.get("name")
            assert name not in seen, "duplicate layer " + name
            seen.add(name)
            im = clean(Image.open(io.BytesIO(z.read(el.get("src")))))
            lay = PixelLayer.frompil(im, psd, name, 0, 0)
            parent.append(lay)
            # frompil converts to the document's RGB mode and writes opaque alpha: put the real alpha back
            ch = [int(c.id) for c in lay._record.channel_info].index(-1)
            lay._channels[ch].set_data(im.getchannel("A").tobytes(), W, H, 8)
            lay._record.channel_info[ch].length = len(lay._channels[ch].data) + 2
            r = lay._record                                     # frompil adds an empty user mask: drop it so no mask is left
            i = [c.id for c in r.channel_info].index(-2) if -2 in [int(c.id) for c in r.channel_info] else None
            if i is not None:
                del r.channel_info[i]; del lay._channels[i]
            r.mask_data = None

add(root.find("stack"), psd)
psd.save(dst)
print(len(seen), "layers ->", dst)
