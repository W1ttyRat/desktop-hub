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
            lay = PixelLayer.frompil(im, psd, name, int(el.get("y", 0)), int(el.get("x", 0)))
            parent.append(lay)
            r = lay._record                                     # RGB documents: psd-tools may put the alpha in a user mask
            ids = [int(c.id) for c in r.channel_info]
            if -2 in ids:                                       # move it to the transparency channel, leaving no mask
                m, a = ids.index(-2), ids.index(-1)
                r.channel_info[a].length, lay._channels[a] = r.channel_info[m].length, lay._channels[m]
                del r.channel_info[m]; del lay._channels[m]
            r.mask_data = None

add(root.find("stack"), psd)
psd.save(dst)
print(len(seen), "layers ->", dst)
