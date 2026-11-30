"""Split the front view of Nyx (art-src/ai/nyx-sheet-live2d.jpg, green background) into layers for Live2D and write
nyx_front.ora (OpenRaster: Krita opens it with layers). Polygons are read off enlarged crops of the sheet: h() = head,
b() = body, t() = top. Parts hidden behind others are filled with smeared neighbour colours; the halo is drawn here."""
import io, zipfile
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

D = "art-src/nyx-layers/"
im = Image.open("art-src/ai/nyx-sheet-live2d.jpg").convert("RGB")
X0, Y0, X1, Y1 = 90, -110, 1700, 2350  # work area in sheet px; the space above the sheet holds the halo
AXIS = 888.5
bg_rgb = im.getpixel((5, 5))
canvas = Image.new("RGB", (X1 - X0, Y1 - Y0), bg_rgb)
canvas.paste(im, (-X0, -Y0))
src = np.asarray(canvas).copy()
H, W = src.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]
sx, sy = xx + X0, yy + Y0  # sheet px
hx, hy = (sx - 540) * 2, (sy - 260) * 2  # head crop px
HC, BC = 697, 742  # mirror axes in head and body crop px

def raster(pts):
    mk = Image.new("L", (W * 4, H * 4), 0)
    ImageDraw.Draw(mk).polygon([((x - X0) * 4, (y - Y0) * 4) for x, y in pts], fill=255)
    return np.asarray(mk.resize((W, H), Image.BOX)) > 127

def H2(p): return [(540 + x / 2, 260 + y / 2) for x, y in p]
def h(*p): return raster(H2(p))
def b(*p): return raster([(360 + x / 1.4, 640 + y / 1.4) for x, y in p])
def t(*p): return raster([(350 + x / 1.2, y / 1.2) for x, y in p])
def bb(x0, y0, x1, y1): return (sx >= x0) & (sx <= x1) & (sy >= y0) & (sy <= y1)
def mir(p, c): return [(2 * c - x, y) for x, y in p]
def dil(m, n): return ndi.binary_dilation(m, iterations=n)
def ero(m, n): return ndi.binary_erosion(m, iterations=n)
def ell(cx, cy, rx, ry): return ((hx - cx) / rx) ** 2 + ((hy - cy) / ry) ** 2 <= 1
hsides = (("L", lambda p: p), ("R", lambda p: mir(p, HC)))
bsides = (("L", lambda p: p), ("R", lambda p: mir(p, BC)))

# green key
f = src.astype(np.float32)
m = f[..., 1] - np.maximum(f[..., 0], f[..., 2])
bg = m > 90
near = dil(bg, 2)
alpha = np.where(bg, 0, np.where(near, 1 - np.clip((m - 15) / 70, 0, 1), 1.0))
solid = alpha > 0.5
lab, n = ndi.label(solid)
solid &= lab == 1 + np.argmax(ndi.sum(np.ones_like(lab), lab, range(1, n + 1)))
alpha = np.where(dil(solid, 1), alpha, 0)
spill = dil(bg, 4) & (m > 0)
f[..., 1] = np.where(spill, np.maximum(f[..., 0], f[..., 2]), f[..., 1])
rgb = np.clip(f, 0, 255)
hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
Hh, Ss, Vv = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
dark = Vv < 0.42
skin = (Vv > 0.86) & (rgb[..., 0] - rgb[..., 2] > 1) & (Ss < 0.2)

rem = solid.copy()
L = {}
def take(name, mask):
    global rem
    L[name] = L.get(name, np.zeros((H, W), bool)) | (rem & mask)
    rem = rem & ~mask

# --- face parts ---
STRAND = [(560, 190), (590, 285), (622, 345), (650, 390), (678, 424), (645, 352), (690, 392), (722, 440), (768, 478), (816, 507), (797, 470), (782, 425),
          (771, 372), (778, 320), (802, 240), (822, 190)]
strand = h(*STRAND)
take("hair_front", dil(strand, 2) & ~(skin | ((Vv > .55) & (rgb[..., 0] > rgb[..., 2] + 1) & (hy > 300))))
WHITE = [(372, 398), (560, 396), (570, 440), (558, 482), (532, 504), (500, 514), (440, 510), (404, 490), (384, 460), (370, 420)]
LASH = [(322, 382), (366, 370), (450, 363), (522, 366), (576, 378), (576, 394), (588, 408), (560, 404), (460, 398), (412, 402), (404, 432), (382, 446), (370, 425), (342, 406)]
for s, tr in hsides:
    ic = tr([(484, 0)])[0][0]
    w, la = h(*tr(WHITE)), h(*tr(LASH))
    iris = ell(ic, 438, 76, 74) & w & ~(dark & (hy < 402))
    take("lash_" + s, la & (Vv < 0.55) & ~(iris & (hy > 402)))
    take("iris_" + s, iris)
    take("eyewhite_" + s, w)
    q = h(*tr([(362, 214), (588, 214), (588, 252), (362, 252)]))
    take("brows_" + s, q & dil(q & (Vv < 0.62), 1))
mq = h((652, 670), (752, 670), (752, 700), (652, 700))
take("mouth", mq & dil(mq & (Vv < 0.8), 2))

# --- side locks, face, front hair ---
LOCK = [(188, 250), (313, 250), (318, 330), (336, 420), (362, 500), (404, 590), (449, 652), (400, 628), (362, 594), (336, 560), (348, 640), (364, 720),
        (390, 830), (448, 992), (400, 950), (336, 868), (312, 806), (272, 797), (310, 915), (258, 832), (222, 752), (200, 690), (188, 560), (178, 430)]
FACE = [(316, 300), (322, 520), (332, 590), (348, 640), (385, 702), (452, 754), (552, 800), (640, 828), (700, 836), (760, 826), (850, 797), (942, 757),
        (1010, 705), (1048, 652), (1068, 585), (1078, 520), (1078, 300), (860, 90), (697, 190), (534, 90)]
EAR = [(150, 385), (200, 378), (200, 560), (172, 556), (150, 500)]
for s, tr in hsides: take("hair_side_" + s, h(*tr(LOCK)) & ~(skin & (hy < 640) & (abs(hx - HC) < 345)))
face = h(*FACE) & (skin | ((hy > 590) & (abs(hx - HC) < 365) & (dark | (Ss < 0.28))) | ((hy > 300) & (Vv > .6) & (rgb[..., 0] > rgb[..., 2] + 1)))
face = ndi.binary_opening(face, iterations=1)
for s, tr in hsides: face |= h(*tr(EAR)) & (skin | dark)
lab, n = ndi.label(face & rem)
big = ndi.sum(np.ones_like(lab), lab, range(1, n + 1))
take("face", np.isin(lab, 1 + np.nonzero(big > 250)[0]))
NECK = [(668, 20), (812, 20), (812, 100), (820, 108), (742, 222), (664, 108), (668, 100)]
take("neck", b(*NECK) & (hy > 760))

# --- body ---
SLEEVE = [(497, 166), (528, 300), (515, 380), (524, 440), (533, 470), (533, 620), (528, 630), (483, 720), (433, 805), (384, 912), (392, 935), (352, 1040),
          (432, 1086), (443, 1100), (460, 1137), (446, 1180), (418, 1228), (390, 1232), (326, 1195), (240, 1128), (170, 1072), (106, 992), (62, 916), (59, 882),
          (95, 826), (196, 686), (295, 545), (336, 478), (375, 398), (436, 268), (462, 228), (490, 168)]
HAND = [(110, 982), (38, 1128), (46, 1150), (92, 1148), (130, 1128), (160, 1108), (186, 1066), (140, 1010)]
TORSO = [(595, 108), (668, 48), (815, 48), (892, 114), (992, 166), (958, 300), (970, 380), (960, 440), (954, 470), (952, 620), (1002, 700), (1056, 808),
         (1113, 915), (1040, 954), (900, 1000), (760, 1018), (636, 1016), (628, 984), (530, 990), (450, 944), (376, 915), (430, 802), (480, 718), (528, 628),
         (530, 470), (520, 440), (512, 380), (525, 300), (494, 164)]
for s, tr in bsides: take("arm_" + s, b(*tr(SLEEVE)) | b(*tr(HAND)))
take("torso", b(*TORSO))
take("skirt", b((345, 1038), (388, 930), (450, 938), (640, 982), (900, 996), (1098, 922), (1142, 1046), (1064, 1092), (948, 1140), (822, 1156), (760, 1170),
                (662, 1162), (538, 1142), (426, 1100)))
legs = bb(655, 1400, 1135, 2345) & ~((Vv > .5) & (Hh > 200) & (Hh < 300) & (Ss > .18) & (sy < 2000))
take("leg_L", legs & (sx < AXIS)); take("leg_R", legs & (sx >= AXIS))
HEAD = [(372, 228), (420, 146), (500, 90), (600, 66), (700, 68), (802, 90), (884, 156), (930, 226), (955, 275), (972, 350), (978, 450), (966, 560), (945, 640),
        (860, 700), (800, 520), (480, 520), (420, 700), (340, 640), (320, 560), (315, 440), (320, 350), (345, 266)]
take("hair_front", t(*HEAD))
take("hair_tail_L", (sx < AXIS) & (sy < 1980))
take("hair_tail_R", (sx >= AXIS) & (sy < 1980))
# stray slivers join the nearest layer; small islands in a tail belong to whatever surrounds them
for s in "LR":
    lab, n = ndi.label(L["hair_tail_" + s])
    size = ndi.sum(np.ones_like(lab), lab, range(1, n + 1))
    lose = np.isin(lab, 1 + np.nonzero(size < 1500)[0]) & (lab > 0)
    L["hair_tail_" + s] &= ~lose
    rem |= lose
ni = ndi.distance_transform_edt(rem | ~solid, return_indices=True)[1]
for n in list(L): L[n] = L[n] | (rem & L[n][ni[0], ni[1]])

# --- fills for hidden parts ---
def smear(valid, sigma=4):
    idx = ndi.distance_transform_edt(~valid, return_indices=True)[1]
    c = rgb[idx[0], idx[1]]
    return np.stack([ndi.gaussian_filter(c[..., i], sigma) for i in range(3)], -1)
def med(mask, k=1.0): return tuple(int(v * k) for v in np.median(rgb[mask & (alpha > .95) & ~dark], axis=0))

fills = {n: [] for n in L}
eyes = np.zeros((H, W), bool)
for _, tr in hsides: eyes |= h(*tr(LASH)) | h(*tr(WHITE))
clean = L["face"] & skin & (Vv > 0.93) & ~dil(eyes, 4)
face_fill = (ell(HC, 400, 372, 390) & (hy < 640)) | (h(*FACE) & ero(solid, 6) & (hy < 700) & (hy > 200))
for k in ("brows_L", "brows_R", "mouth", "lash_L", "lash_R", "eyewhite_L", "eyewhite_R", "iris_L", "iris_R"): face_fill |= L[k]
fills["face"].append((face_fill & ero(solid, 3), smear(ero(clean, 2), 6)))
hair_c = med(L["hair_front"])
L["hair_back"] = np.zeros((H, W), bool)
fills["hair_back"] = [(t((372, 240), (440, 140), (560, 82), (740, 82), (860, 140), (928, 240), (968, 420), (950, 600), (880, 660), (800, 560), (500, 560),
                         (420, 660), (338, 600), (322, 420)) & ero(solid, 6), tuple(int(v * 0.78) for v in hair_c))]
fills["neck"] = [(b((672, -30), (808, -30), (808, 100), (742, 200), (672, 100)), med(L["neck"], 0.92))]
cloth = ero(L["torso"], 8) & (Vv > .18) & (Vv < .42) & (Hh > 270) & (Hh < 340)
under_locks = dil(L["torso"], 30) & (L["hair_side_L"] | L["hair_side_R"]) & b((490, 60), (994, 60), (994, 300), (490, 300))
fills["torso"].append((under_locks, smear(cloth, 6)))
fills["torso"].append((b((595, 108), (668, 40), (700, 90), (742, 200), (782, 90), (815, 40), (892, 114), (742, 300)) & L["neck"] & (yy < 0), (0, 0, 0)))
for s, tr in bsides:
    sleeve_cloth = ero(L["arm_" + s], 8) & (Vv > .18) & (Vv < .42)
    inner = b(*tr([(500, 170), (590, 300), (580, 470), (575, 640), (500, 800), (440, 920), (440, 1070), (400, 1060), (380, 915), (480, 718), (528, 470), (515, 300)]))
    fills["arm_" + s].append((inner & (L["torso"] | L["skirt"]), smear(sleeve_cloth, 5)))
    tail = L["hair_tail_" + s]
    cover = L["arm_" + s] | L["hair_side_" + s] | L["torso"]
    fills["hair_tail_" + s].append((dil(tail, 45) & cover & (sy < 1650), smear(ero(tail, 4) & ~dark, 6)))
    root = t(*(lambda p: p if s == "L" else mir(p, (AXIS - 350) * 1.2))([(345, 235), (430, 200), (470, 340), (440, 560), (330, 640)]))
    fills["hair_tail_" + s].append((root & ero(solid, 5), smear(ero(tail, 4) & ~dark, 8)))
fills["skirt"].append((b((420, 880), (1066, 880), (1100, 935), (900, 1000), (640, 985), (392, 935)) & L["torso"], smear(L["skirt"] & ~dark | ero(L["skirt"], 5), 4)))
for s, tr in bsides:
    leg_skin = ero(L["leg_" + s], 4) & (Vv > .7)
    top = b(*tr([(452, 1050), (705, 1050), (705, 1180), (452, 1180)]))
    fills["leg_" + s].append((top & L["skirt"], smear(leg_skin, 5)))
for s, tr in hsides:
    ic = tr([(484, 0)])[0][0]
    fills["eyewhite_" + s].append((h(*tr(WHITE)), smear(L["eyewhite_" + s] & (Vv > .93) & (Ss < .1), 3)))
    fills["iris_" + s].append((ell(ic, 438, 72, 70) & h(*tr(WHITE)), smear(L["iris_" + s] & ~dark, 2)))

LINE = (34, 18, 48)
def painted(mask, col):
    """A new layer from a mask and a per-pixel colour image."""
    a = ndi.gaussian_filter(mask.astype(float), 0.6)
    return (mask, np.dstack([col, a * 255]))

mo = ell(701, 694, 26, 19)
col = np.zeros((H, W, 3)); col[...] = (104, 40, 80); col[ell(701, 705, 18, 10)] = (206, 112, 140)
col[mo & ~ero(mo, 2)] = LINE
L["mouth_open"] = np.zeros((H, W), bool)
fills["mouth_open"] = [(mo, np.stack([ndi.gaussian_filter(col[..., i], 0.6) for i in range(3)], -1))]

def halo():
    """A flat lilac ring floating above the head (the sheet is drawn without it)."""
    k = 4
    big = Image.new("RGBA", (W * k, H * k))
    d = ImageDraw.Draw(big)
    cx, cy = AXIS - X0, -34 - Y0
    def ring(rx, ry, fill): d.ellipse([(cx - rx) * k, (cy - ry) * k, (cx + rx) * k, (cy + ry) * k], fill=fill)
    ring(214, 50, LINE + (255,))
    ring(207, 43, (190, 134, 232, 255))
    ring(194, 34, (228, 196, 250, 255))
    ring(185, 28, (176, 112, 222, 255))
    ring(176, 22, LINE + (255,))
    ring(169, 15, (0, 0, 0, 0))
    return big.resize((W, H), Image.LANCZOS)

def closed_lid(tr):
    """Closed eye: skin patch over the open eye plus a flat, calm lash curve."""
    patch = dil(h(*tr(WHITE)) | h(*tr(LASH)), 4)
    a = ndi.gaussian_filter(patch.astype(float), 1.2)
    base = Image.fromarray(np.dstack([smear(ero(clean, 2), 10), np.clip(a * 255, 0, 255)]).astype(np.uint8), "RGBA")
    k = 4
    big = Image.new("RGBA", (W * k, H * k))
    d = ImageDraw.Draw(big)
    q = lambda p: [((x - X0) * k, (y - Y0) * k) for x, y in H2(tr(p))]
    u = np.linspace(0, 1, 40)
    cx, cy = 340 + u * 234, 436 + 30 * np.sin(np.pi * u) - 2 * u
    th = 4 + 15 * np.sin(np.pi * np.clip(u * 0.85 + 0.12, 0, 1)) ** 0.7 * (1 - 0.45 * u)
    d.polygon(q(list(zip(cx, cy + th / 2)) + list(zip(cx, cy - th / 2))[::-1]), fill=LINE + (255,))
    d.polygon(q([(326, 420), (352, 436), (382, 454), (350, 452)]), fill=LINE + (255,))
    base.alpha_composite(big.resize((W, H), Image.LANCZOS))
    return base

stack = ["hair_back", "hair_tail_L", "hair_tail_R", "leg_L", "leg_R", "skirt", "neck", "arm_L", "arm_R", "torso", "face", "mouth", "mouth_open",
         "eyewhite_L", "iris_L", "lash_L", "eyewhite_R", "iris_R", "lash_R", "hair_front", "brows_L", "brows_R", "hair_side_L", "hair_side_R"]
BLEED = {"hair_side_L", "hair_side_R", "hair_front", "hair_tail_L", "hair_tail_R", "skirt", "leg_L", "leg_R"}

def png(n):
    body = L[n] | (dil(L[n], 2) & solid & ~skin & ~eyes) if n in BLEED else L[n]
    soft = np.clip(ndi.gaussian_filter(body.astype(float), 0.6) * 2 - 0.4, 0, 1) * body
    o = np.dstack([rgb, np.minimum(alpha, soft) * 255])
    done = body
    for fm, c in fills.get(n, []):
        k = fm & ~done
        fa = ndi.gaussian_filter((fm | done).astype(float), 0.6)
        o[k, :3] = c[k] if isinstance(c, np.ndarray) else c
        o[k, 3] = fa[k] * 255
        done = done | fm
    k = body & ero(done, 1)
    o[k, 3] = alpha[k] * 255
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), "RGBA")

def data(i):
    s = io.BytesIO()
    i.save(s, "PNG")
    return s.getvalue()

imgs = {n: png(n) for n in stack}
for s, tr in hsides:
    L["lid_" + s] = np.zeros((H, W), bool)
    imgs["lid_" + s] = closed_lid(tr)
    stack.insert(stack.index("lash_" + s) + 1, "lid_" + s)
imgs["halo"] = halo(); L["halo"] = np.asarray(imgs["halo"])[..., 3] > 128
stack.append("halo")
comp = Image.new("RGBA", (W, H))
for n in stack:
    if n != "mouth_open" and not n.startswith("lid"): comp.alpha_composite(imgs[n])
G = {"face": "P_Face", "mouth": "P_Mouth", "mouth_open": "P_Mouth", "brows_R": "P_BrowL", "brows_L": "P_BrowR"}
for s, g in (("R", "P_EyeL"), ("L", "P_EyeR")):  # Cubism "L" = the character's left = image right
    for k in ("eyewhite_", "iris_", "lash_", "lid_"): G[k + s] = g
xml, cur = [], None
for n in reversed(stack):
    g = G.get(n)
    if g != cur:
        if cur: xml.append("</stack>")
        if g: xml.append(f'<stack name="{g}" opacity="1" visibility="visible">')
        cur = g
    xml.append(f'<layer name="{n}" src="data/{n}.png" x="0" y="0" opacity="1" visibility="visible"/>')
if cur: xml.append("</stack>")
with zipfile.ZipFile(D + "nyx_front.ora", "w") as z:
    z.writestr("mimetype", "image/openraster", compress_type=zipfile.ZIP_STORED)
    for n in stack: z.writestr(f"data/{n}.png", data(imgs[n]))
    z.writestr("stack.xml", f'<?xml version="1.0"?><image w="{W}" h="{H}" version="0.0.1"><stack>{"".join(xml)}</stack></image>')
    z.writestr("mergedimage.png", data(comp))
    th_ = comp.copy()
    th_.thumbnail((256, 256))
    z.writestr("Thumbnails/thumbnail.png", data(th_))

# checks: composite | layer colours | without front hair, open eyes and sleeves (closed lids shown)
GREEN = (70, 120, 70, 255)
pal = np.random.RandomState(5).randint(40, 255, (len(stack), 3))
diag = np.full((H, W, 3), 90, np.uint8)
for c, n in zip(pal, stack): diag[L[n]] = c
a = Image.new("RGBA", (W, H), GREEN)
a.alpha_composite(comp)
no = Image.new("RGBA", (W, H), GREEN)
for n in stack:
    if n not in ("hair_front", "mouth_open", "arm_L", "arm_R") and not n.startswith(("hair_side", "lash", "iris", "eyewhite", "brows")):
        no.alpha_composite(imgs[n])
sheet = Image.new("RGB", (W * 3, H))
for i, p in enumerate((a.convert("RGB"), Image.fromarray(diag), no.convert("RGB"))): sheet.paste(p, (W * i, 0))
sheet.save(D + "_check.png")
sheet.resize((W * 3 // 2, H // 2), Image.LANCZOS).save(D + "_z.png")
fx = (540 - X0, 220 - Y0, 1240 - X0, 780 - Y0)
head = Image.new("RGB", ((fx[2] - fx[0]) * 3, fx[3] - fx[1]))
for i in range(3): head.paste(sheet.crop((fx[0] + W * i, fx[1], fx[2] + W * i, fx[3])), ((fx[2] - fx[0]) * i, 0))
head.save(D + "_head.png")
print(W, H, {n: int(L[n].sum()) for n in L}, "left", int(rem.sum()))
