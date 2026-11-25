"""Split the front view of Volt (art-src/ai/volt-sheet-d.jpg) into rough layers and write volt_front.ora
(OpenRaster: Krita opens it with layers). Geometry is in sheet-preview coords (2000 px wide), scaled to the file.
shortcut: region+colour masks, parts hidden behind others are left empty, hand-fix or inpaint them in Krita."""
import colorsys, io, sys, zipfile
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

SRC = "art-src/ai/volt-sheet-d.jpg"
OUT = "art-src/volt-layers/volt_front.ora"
im = Image.open(SRC).convert("RGB")
S = im.size[0] / 2000.0
# crop the front figure (preview coords 320..780 x 30..1070)
X0, Y0, X1, Y1 = [int(v * S) for v in (320, 30, 780, 1070)]
rgb = np.asarray(im.crop((X0, Y0, X1, Y1))).astype(np.float32)
H, W = rgb.shape[:2]
R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]

# magenta key with soft edge + despill
m = np.minimum(R, B) - G
alpha = 1 - np.clip((m - 70) / 110, 0, 1)
alpha = ndi.binary_opening(alpha > 0.5, iterations=1) * alpha  # drop speckle
spill = np.clip(np.minimum(R, B) - G, 0, None) * (1 - alpha * 0.0)
edge = (alpha > 0) & (alpha < 1)
rgb[..., 0] = np.where(edge, R - 0.8 * spill, R)
rgb[..., 2] = np.where(edge, B - 0.8 * spill, B)
rgb = np.clip(rgb, 0, 255)
solid = alpha > 0.5
fringe = solid & ~ndi.binary_erosion(solid, iterations=2) & (m > 45)
alpha = np.where(fringe, 0, alpha)
solid = alpha > 0.5

hsv = np.zeros_like(rgb)
flat = rgb.reshape(-1, 3) / 255.0
hsv = np.array([colorsys.rgb_to_hsv(*p) for p in flat[::1]]).reshape(H, W, 3) if H * W < 4e5 else None
if hsv is None:  # vectorised rgb->hsv
    mx, mn = rgb.max(-1) / 255, rgb.min(-1) / 255
    d = np.where(mx - mn == 0, 1e-6, mx - mn)
    r, g, b = rgb[..., 0] / 255, rgb[..., 1] / 255, rgb[..., 2] / 255
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6
    hsv = np.stack([h, np.where(mx == 0, 0, (mx - mn) / np.where(mx == 0, 1, mx)), mx], -1)
Hh, Ss, Vv = hsv[..., 0] * 360, hsv[..., 1], hsv[..., 2]

yy, xx = np.mgrid[0:H, 0:W]
px = (xx + X0) / S  # back to preview coords
py = (yy + Y0) / S
CX = 548.0

skin = ((Hh < 40) | (Hh > 340)) & (Ss > 0.10) & (Ss < 0.5) & (Vv > 0.86) & ~(Ss < 0.12)
skin_dark = ((Hh < 40) | (Hh > 340)) & (Ss > 0.12) & (Ss < 0.5) & (Vv > 0.62)
teal = (Hh > 150) & (Hh < 200) & (Ss > 0.35) & (Vv > 0.55)
brown = (Hh > 5) & (Hh < 45) & (Ss > 0.25) & (Vv < 0.60)
navy = (Ss > 0.10) & (Vv < 0.35) & ~brown | ((Hh > 200) & (Hh < 260) & (Vv < 0.5))
white = (Ss < 0.15) & (Vv > 0.8)

def box(x0, y0, x1, y1):
    return (px >= x0) & (px <= x1) & (py >= y0) & (py <= y1)

def poly(pts):
    mk = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mk).polygon([((x * S) - X0, (y * S) - Y0) for x, y in pts], fill=1)
    return np.asarray(mk) > 0

left_tail = [(470, 215), (440, 250), (385, 320), (345, 400), (345, 470), (375, 490), (415, 430), (445, 330), (470, 260)]
right_tail = [(2 * CX - x, y) for x, y in left_tail]

rem = solid.copy()
layers = {}
order = []

def take(name, mask):
    global rem
    k = rem & mask
    layers[name] = k
    order.append(name)
    rem = rem & ~k

head = box(450, 40, 650, 245)
take("eyes", (box(492, 164, 538, 192) | box(560, 164, 606, 192)) & ~skin)
take("brows", box(480, 148, 618, 162) & brown & head)
take("ribbons", (teal | (Vv > 0.55) & (Hh > 140) & (Hh < 205)) & box(405, 190, 700, 275) & ~box(480, 240, 620, 275))
take("mouth", box(531, 208, 567, 224) & (skin_dark | (Vv < 0.9)) & ~white)
take("face", skin_dark & box(462, 105, 640, 235))
take("hair_front", box(450, 40, 650, 228) & ~skin)
take("hair_tail_L", poly(left_tail) & ~skin & ~white)
take("hair_tail_R", poly(right_tail) & ~skin & ~white)
take("hands", skin & (box(320, 560, 420, 660) | box(680, 560, 780, 660)))
take("legs", skin & box(400, 640, 700, 930))
take("neck", skin_dark & box(505, 215, 595, 262))
take("boots", box(400, 905, 700, 1070))
take("socks", box(400, 770, 700, 930))
take("skirt", box(400, 585, 700, 670))
take("shirt_tie", (white | navy) & box(490, 235, 610, 500))
take("jacket", box(300, 230, 800, 640))
take("misc", rem)


# ---- fill the parts that were hidden behind others (flat colour guesses, repaint by hand in Krita) ----
def med(mask, dark=1.0):
    return tuple(int(v * dark) for v in np.median(rgb[mask & (alpha > 0.9)], axis=0))

def hull(mask):
    from scipy.spatial import ConvexHull
    ys, xs = np.nonzero(mask)
    pts = np.stack([xs, ys], 1)
    h = ConvexHull(pts)
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon([tuple(pts[i]) for i in h.vertices], fill=1)
    return np.asarray(m) > 0

def ell(cx, cy, rx, ry):
    return ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1

def smear(valid, sigma=5):
    """nearest-valid-pixel colour, blurred: a cheap inpaint for skin areas"""
    idx = ndi.distance_transform_edt(~valid, return_indices=True)[1]
    col = rgb[idx[0], idx[1]]
    return np.stack([ndi.gaussian_filter(col[..., c], sigma) for c in range(3)], -1)

fills = {n: [] for n in layers}
skin_c = med(layers["face"] & ~box(462, 150, 640, 200))
hair_c = med(layers["hair_front"])
# face: fill eye holes + forehead under the bangs, never below the chin
face_y1 = np.nonzero(layers["face"].any(1))[0].max()
face_fill = (hull(layers["face"] | layers["eyes"] | layers["brows"]) | (ell(CX, 160, 82, 88) & (py < 200))) & (yy <= face_y1)
fills["mouth"] = []
fills["face"].append((face_fill, smear(layers["face"] & skin & (Vv > 0.93) & (Ss < 0.27), 9)))
# back hair: a head-sized blob behind everything, darker, down to the shoulders between the pigtails
head_blob = ndi.binary_erosion(hull(layers["hair_front"] | layers["face"]), iterations=int(8 * S)) | ell(CX, 150, 80, 85)
back = head_blob | box(470, 150, 626, 300)
layers["hair_back"] = np.zeros((H, W), bool)
fills["hair_back"] = [(back, tuple(int(v * 0.75) for v in hair_c))]
# neck: from the chin down behind the collar
fills["neck"].append((box(517, 225, 580, 295), smear(layers["neck"] & skin_dark, 3) * 0.95))
# legs: continue up under the skirt
lg = layers["legs"]
up = np.zeros((H, W), bool)
for x in np.nonzero(lg.any(0))[0]:
    y0 = np.nonzero(lg[:, x])[0].min()
    up[(y0 - int(60 * S)):y0, x] = True
fills["legs"].append((up, smear(lg & skin, 4)))
# left/right splits for things that move independently
for n in ("eyes", "brows", "ribbons"):
    left = layers[n] & (px < CX)
    layers[n + "_L"], layers[n + "_R"] = left, layers[n] & ~left
    fills[n + "_L"], fills[n + "_R"] = [], []
    del layers[n]


# arms: sleeves split off the jacket along a vertical seam, jacket body filled underneath
jk = layers["jacket"]
for side, cut in (("L", px < CX - 86), ("R", px > CX + 86)):
    arm = jk & cut & (py > 295)
    layers["arm_" + side] = arm
    layers["jacket"] = layers["jacket"] & ~arm
    fills["arm_" + side] = []
fills["jacket"].append(((layers["arm_L"] | layers["arm_R"]) & box(CX - 140, 300, CX + 140, 585), med(jk)))
# eyes: dark lash line vs amber iris, plus a white behind them for blinking
for side in ("L", "R"):
    e = layers["eyes_" + side]
    lash = e & (Vv < 0.40)
    iris = e & ~lash & (Ss > 0.45) & (Hh > 5) & (Hh < 55)
    near = ndi.binary_dilation(hull(iris), iterations=5)
    other = e & ~lash & ~iris & near & (Vv > 0.88) & (Ss < 0.18)  # real eye-white / highlight pixels
    layers["face"] = layers["face"] | (e & ~lash & ~iris & ~other)  # skin-like leftovers go back to the face
    layers["lash_" + side], layers["iris_" + side], layers["eyewhite_" + side] = lash, iris, other
    fills["lash_" + side], fills["iris_" + side] = [], []
    fills["eyewhite_" + side] = [(ndi.binary_dilation(hull(iris | other), iterations=2) & ~lash, (250, 242, 240))]
    del layers["eyes_" + side], fills["eyes_" + side]

# open mouth: a small drawn ellipse (dark inside, lighter tongue), shown by the Mouth Open parameter
mys, mxs = np.nonzero(layers["mouth"])
mcx, mcy = (mxs.min() + mxs.max()) / 2, np.median(mys)
mo = ((xx - mcx) / (6.5 * S)) ** 2 + ((yy - mcy) / (5 * S)) ** 2 <= 1
tongue = mo & (yy > mcy + 1.5 * S)
col = np.zeros((H, W, 3)); col[mo] = (92, 34, 44); col[tongue] = (205, 100, 110)
col[..., 0] = ndi.gaussian_filter(col[..., 0], 0.8); col[..., 1] = ndi.gaussian_filter(col[..., 1], 0.8); col[..., 2] = ndi.gaussian_filter(col[..., 2], 0.8)
layers["mouth_open"] = np.zeros((H, W), bool)
fills["mouth_open"] = [(mo, col)]

# stack order bottom -> top
stack = ["hair_back", "hair_tail_L", "hair_tail_R", "boots", "socks", "legs", "neck", "skirt", "jacket", "shirt_tie",
         "hands", "arm_L", "arm_R", "face", "mouth", "mouth_open", "eyewhite_L", "iris_L", "lash_L", "eyewhite_R", "iris_R", "lash_R", "brows_L", "brows_R", "hair_front", "ribbons_L", "ribbons_R", "misc"]
stack = [n for n in stack if layers[n].any() or fills[n]]
assert set(stack) >= set(n for n in layers if layers[n].any()), "layer missing from stack"

BLEED = {"skirt", "jacket", "arm_L", "arm_R", "shirt_tie", "legs", "socks", "boots", "hands", "neck", "hair_tail_L", "hair_tail_R", "hair_front"}
def body(n):
    if n not in BLEED: return layers[n]
    return layers[n] | (ndi.binary_dilation(layers[n], iterations=3) & solid)

def png_bytes(n):
    a = (alpha * 255).astype(np.uint8) * body(n)
    out = np.dstack([rgb.astype(np.uint8), a.astype(np.uint8)])
    for fm, col in fills[n]:
        k = fm & ~body(n)
        out[k, :3] = col[k] if isinstance(col, np.ndarray) else col
        out[k, 3] = 255
    b = io.BytesIO()
    Image.fromarray(out, "RGBA").save(b, "PNG")
    return b.getvalue()

with zipfile.ZipFile(OUT, "w") as z:
    z.writestr("mimetype", "image/openraster", compress_type=zipfile.ZIP_STORED)
    items = []
    for n in stack:
        z.writestr(f"data/{n}.png", png_bytes(n))
        items.append(f'<layer name="{n}" src="data/{n}.png" x="0" y="0" opacity="1" visibility="visible"/>')
    # Cubism's face setup maps to Parts (= PSD groups); eyes get one group per side (Cubism "L" = character's left)
    gmap = {"face": "P_Face", "mouth": "P_Mouth", "mouth_open": "P_Mouth", "eyewhite_R": "P_EyeL", "iris_R": "P_EyeL", "lash_R": "P_EyeL",
            "eyewhite_L": "P_EyeR", "iris_L": "P_EyeR", "lash_L": "P_EyeR", "brows_R": "P_BrowL", "brows_L": "P_BrowR"}
    out, cur, buf = [], None, []
    def flush():
        global buf
        if cur: out.append(f'<stack name="{cur}" opacity="1" visibility="visible">{"".join(reversed(buf))}</stack>')
        else: out.extend(buf)
        buf = []
    for n, it in zip(stack, items):
        g = gmap.get(n)
        if g != cur:
            flush(); cur = g
        buf.append(it)
    flush()
    xml = f'<?xml version="1.0"?><image w="{W}" h="{H}" version="0.0.1"><stack>{"".join(reversed(out))}</stack></image>'
    z.writestr("stack.xml", xml)
    # merged image + thumbnail
    comp = np.dstack([rgb.astype(np.uint8), (alpha * 255).astype(np.uint8)])
    b = io.BytesIO(); Image.fromarray(comp, "RGBA").save(b, "PNG"); z.writestr("mergedimage.png", b.getvalue())
    t = Image.fromarray(comp, "RGBA"); t.thumbnail((256, 256)); b = io.BytesIO(); t.save(b, "PNG"); z.writestr("Thumbnails/thumbnail.png", b.getvalue())

# diagnostic: each layer in its own colour on grey
pal = np.random.RandomState(3).randint(40, 255, (len(stack), 3))
diag = np.full((H, W, 3), 90, np.uint8)
for c, n in zip(pal, stack):
    diag[layers[n]] = c
Image.fromarray(diag).save("art-src/volt-layers/_diag.png")
print(W, H, {n: int(layers[n].sum()) for n in stack})
