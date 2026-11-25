"""Split the front view of Volt (art-src/ai/volt-sheet-d.jpg) into layers for Live2D and write volt2.ora
(OpenRaster: Krita opens it with layers). h() = polygons in a 1500 px wide preview of the head, b() = native crop pixels.
Parts hidden behind others are filled with smeared neighbour colours."""
import io, zipfile
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

D = "art-src/volt-layers/"
im = Image.open("art-src/ai/volt-sheet-d.jpg").convert("RGB")
S = im.size[0] / 2000.0
X0, Y0, X1, Y1 = [int(v * S) for v in (320, 30, 780, 1070)]
src = np.asarray(im.crop((X0, Y0, X1, Y1))).copy()
H, W = src.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]
HK = 1500 / (int(670 * S) - int(430 * S))
HO = (int(430 * S) - X0, int(40 * S) - Y0)
hx, hy = (xx - HO[0]) * HK, (yy - HO[1]) * HK
CX, BX = 732, 320  # mirror axes: head preview, body

def raster(pts):
    mk = Image.new("L", (W * 4, H * 4), 0)
    ImageDraw.Draw(mk).polygon([(x * 4, y * 4) for x, y in pts], fill=255)
    return np.asarray(mk.resize((W, H), Image.BOX)) > 127

def H2(p): return [(x / HK + HO[0], y / HK + HO[1]) for x, y in p]
def h(*p): return raster(H2(p))
def b(*p): return raster(p)
def hb(x0, y0, x1, y1): return (hx >= x0) & (hx <= x1) & (hy >= y0) & (hy <= y1)
def bb(x0, y0, x1, y1): return (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)
def mir(p, c): return [(2 * c - x, y) for x, y in p]
def dil(m, n): return ndi.binary_dilation(m, iterations=n)
def ell(cx, cy, rx, ry): return ((hx - cx) / rx) ** 2 + ((hy - cy) / ry) ** 2 <= 1
sides = (("L", lambda p: p), ("R", lambda p: mir(p, CX)))
bsides = (("L", lambda p: p), ("R", lambda p: mir(p, BX)))

# magenta key; the glow around the ribbons is a pale magenta and goes too
f = src.astype(np.float32)
m = np.minimum(f[..., 0], f[..., 2]) - f[..., 1]
bg = (m > 150) & (f[..., 0] > 180)
rib = bb(130, 225, 240, 360) | bb(400, 225, 510, 360)
pale = rib & (m > 18) & (f.max(-1) > 130)
bg = ndi.binary_propagation(bg, mask=bg | (m > 55) | pale) | (pale & (m > 30))
near = dil(bg, 2)
alpha = np.where(bg, 0, np.where(near, 1 - np.clip((m - 20) / 60, 0, 1), 1.0))
solid = alpha > 0.5
lab, n = ndi.label(solid)
solid &= lab == 1 + np.argmax(ndi.sum(np.ones_like(lab), lab, range(1, n + 1)))
alpha = np.where(solid, alpha, 0)
spill = near & solid & (m > 0)
for c in (0, 2): f[..., c] = np.where(spill, np.minimum(f[..., c], f[..., 1] + 12), f[..., c])
rgb = np.clip(f, 0, 255)
hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
Hh, Ss, Vv = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
skin = ((Hh < 42) | (Hh > 335)) & (Vv > 0.72) & (Ss < 0.5) & (f[..., 0] - f[..., 2] > 8)
teal = (Hh > 140) & (Hh < 190) & (Ss > 0.3) & (Vv > 0.5)
dark = Vv < 0.45

rem = solid.copy()
L = {}
def take(name, mask):
    global rem
    L[name] = L.get(name, np.zeros((H, W), bool)) | (rem & mask)
    rem = rem & ~mask

# --- face ---
WHITE = [(402, 838), (440, 800), (500, 778), (560, 782), (602, 812), (606, 850), (596, 912), (478, 914), (440, 884)]
LASH = [(384, 838), (410, 800), (455, 768), (468, 746), (500, 760), (570, 766), (630, 832), (606, 832), (600, 915), (478, 918), (432, 884), (400, 850)]
for s, t in sides:
    ic = t([(530, 850)])[0][0]
    w, la = h(*t(WHITE)), h(*t(LASH))
    iris = ell(ic, 850, 68, 70) & w & ~(dark & (hy < 800))
    strand = h(*t([(425, 690), (462, 690), (462, 752), (452, 785), (436, 770)])) & (hx < CX)  # hair strand over the eye
    take("lash_" + s, la & (Vv < 0.55) & ~iris & ~strand)
    take("iris_" + s, iris)
    take("eyewhite_" + s, w & ~strand & (Vv > 0.55))
    take("brows_" + s, (hb(470, 664, 565, 706) if s == "L" else hb(835, 664, 925, 706)) & (Vv < 0.62))
take("mouth", hb(675, 1096, 785, 1128) & dil(hb(675, 1096, 785, 1128) & (Vv < 0.86), 1))
FACE = [(440, 470), (560, 440), (730, 560), (900, 470), (1070, 600), (1075, 900), (1060, 1060), (960, 1170), (850, 1235), (732, 1280), (610, 1225), (500, 1160), (410, 1060), (385, 900), (380, 600)]
SIDE = [(258, 600), (372, 600), (368, 740), (388, 860), (425, 955), (500, 1030), (420, 1000), (402, 1030), (440, 1180), (548, 1392), (500, 1380), (345, 1200), (290, 1050), (256, 880)]
ribbon_zone = bb(135, 232, 236, 352) | bb(404, 232, 505, 352)
teal2 = (Hh > 130) & (Hh < 205) & (Ss > 0.22) & (Vv > 0.42) & ~(bb(212, 305, 430, 360))
teal = teal & ~bb(212, 305, 430, 360)
teal = teal | (dil(teal & ribbon_zone, 2) & (teal2 | (m > 8)))
take("ribbon_L", teal & ribbon_zone & (xx < 324))
take("ribbon_R", teal & ribbon_zone & (xx >= 324))
for s, t in sides: take("hair_side_" + s, h(*t(SIDE)) & ~skin)
take("neck", hb(600, 1200, 866, 1400) & skin & ~h(*FACE))
jaw = dil(h(*FACE) & skin & (hy > 900), 4) & (hy > 1000) & (Vv < 0.6) & (hx > 400)
take("face", h(*FACE) & ((hy > 530) | (Vv > 0.85)) & (skin | (Vv > 0.62)) | jaw)
take("hair_back", hb(395, 1015, 500, 1150) | hb(964, 1015, 1070, 1150))
take("hair_front", (hy < 1040) & hb(120, 60, 1350, 1040))

# --- body ---
ARM = [(212, 366), (190, 372), (165, 440), (148, 438), (120, 500), (124, 545), (92, 612), (60, 690), (64, 745), (36, 800), (36, 856), (74, 856), (114, 768), (131, 765),
       (160, 735), (163, 668), (184, 606), (199, 556), (203, 480), (207, 420)]
JACKET = [(250, 290), (212, 318), (190, 345), (200, 368), (198, 560), (160, 665), (156, 776), (264, 786), (266, 740), (284, 634), (304, 642), (325, 610), (345, 642), (361, 634),
          (376, 740), (376, 786), (386, 788), (386, 830), (406, 830), (406, 784), (486, 776), (482, 665), (442, 560), (440, 368), (452, 345), (432, 318), (394, 290), (324, 270)]
TAIL = [(226, 240), (205, 250), (150, 345), (60, 430), (20, 540), (24, 610), (100, 645), (135, 520), (200, 360), (236, 300)]
for s, t in bsides: take("arm_" + s, b(*t(ARM)))
take("jacket", b(*JACKET))
for s, t in bsides: take("hair_tail_" + s, b(*t(TAIL)) & (yy > 225) & (yy < 660))
take("skirt", bb(130, 560, 515, 890) & ~(skin & (yy > 850)))
take("leg_L", (yy > 820) & (xx < 322))
take("leg_R", (yy > 820) & (xx >= 322))
ni = ndi.distance_transform_edt(rem | ~solid, return_indices=True)[1]  # stray slivers join the nearest layer
for n in list(L): L[n] = L[n] | (rem & L[n][ni[0], ni[1]])

# lash specks that landed on the hair or face go to the lash layer
for s, t in sides:
    zone = h(*t([(384, 738), (640, 738), (640, 840), (600, 930), (430, 930), (384, 870)])) & (hx > 384) & (hx < 1076)
    core = ndi.binary_dilation(ndi.binary_opening(L["hair_front"], iterations=3), iterations=2)
    stray = zone & ((L["hair_front"] & ~core) | (L["face"] & (Vv < 0.72)))
    L["hair_front"] &= ~stray
    L["face"] &= ~stray
    L["lash_" + s] |= stray
    L["neck"] &= ~(L["neck"] & (Vv < 0.5) & (hy < 1262))

# --- fills for hidden parts ---
def smear(valid, sigma=4):
    idx = ndi.distance_transform_edt(~valid, return_indices=True)[1]
    c = rgb[idx[0], idx[1]]
    return np.stack([ndi.gaussian_filter(c[..., i], sigma) for i in range(3)], -1)
def med(mask, k=1.0): return tuple(int(v * k) for v in np.median(rgb[mask & (alpha > .95)], axis=0))

fills = {n: [] for n in L}
eyes = np.zeros((H, W), bool)
for _, t in sides: eyes |= h(*t(LASH)) | h(*t(WHITE))
clean = L["face"] & skin & (Vv > 0.88) & ~dil(eyes, 3)
hair_sil = ndi.binary_erosion(ndi.binary_fill_holes(solid), iterations=3)
face_fill = ell(CX, 790, 345, 480) & (hy < 1120) & hair_sil & (hx > 392) & (hx < 1072) | eyes & (hx > 388) & (hx < 1076)
for k in ("brows_L", "brows_R", "mouth", "lash_L", "lash_R"): face_fill |= L[k]
fills["face"].append((face_fill & (hy < 1130), smear(ndi.binary_erosion(clean, iterations=2), 5)))
hair_c = med(L["hair_front"] & (Vv < .5))
fills["hair_back"].append((ell(CX, 640, 520, 520) & (hy < 1130) & hair_sil & (hy > 160), tuple(int(v * 0.8) for v in hair_c)))
for s, t in sides:
    fills["hair_front"].append((h(*t([(262, 590), (368, 590), (368, 700), (262, 700)])), smear(L["hair_front"], 3)))
fills["neck"].append((h((610, 1080), (855, 1080), (855, 1300), (730, 1420), (610, 1300)), smear(L["neck"] & skin, 3)))
fills["jacket"].append((b((250, 296), (205, 350), (205, 420), (438, 420), (438, 350), (394, 296)) & ~hb(600, 1200, 866, 1400), smear(L["jacket"], 2)))
for s, t in bsides:
    core = ndi.binary_erosion(L["jacket"], iterations=7) & (Vv > .25) & (Vv < .48) & ~teal & (Hh < 60)
    fills["jacket"].append((L["arm_" + s] & b(*t([(212, 366), (203, 480), (199, 556), (184, 606), (163, 668), (160, 735), (140, 735), (140, 660), (185, 540), (190, 380)])), smear(core, 5)))
    tail = L["hair_tail_" + s]
    under = dil(tail, 14) & (L["arm_" + s] | L["jacket"]) | L["ribbon_" + s] & (dil(tail, 6) | b(*t([(205, 245), (240, 245), (236, 310), (190, 320)])))
    fills["hair_tail_" + s].append((under & (yy > 235), smear(ndi.binary_erosion(tail, iterations=3) & (Vv < .5) & ~teal2, 4)))
fills["skirt"].append((b((262, 560), (384, 560), (486, 720), (490, 790), (150, 790), (156, 720)) & L["jacket"], smear(L["skirt"], 4)))
for s, x0, x1 in (("L", 192, 292), ("R", 352, 452)):
    fills["leg_" + s].append((bb(x0, 770, x1, 900) & L["skirt"], smear(L["leg_" + s] & skin, 4)))
for s, t in sides:
    ic = t([(530, 850)])[0][0]
    fills["eyewhite_" + s].append((h(*t(WHITE)), smear(L["eyewhite_" + s] & (Vv > .88) & (Ss < .22), 3)))
    fills["iris_" + s].append((ell(ic, 848, 66, 68), smear(L["iris_" + s], 1.5)))
mo = ell(732, 1114, 46, 34)
col = np.zeros((H, W, 3))
col[...] = (112, 40, 48)
col[ell(732, 1134, 32, 18)] = (222, 120, 124)
col[mo & ~ndi.binary_erosion(mo, iterations=1)] = (70, 26, 32)
L["mouth_open"] = np.zeros((H, W), bool)
fills["mouth_open"] = [(mo, np.stack([ndi.gaussian_filter(col[..., i], 0.5) for i in range(3)], -1))]

stack = ["hair_back", "hair_tail_L", "hair_tail_R", "leg_L", "leg_R", "skirt", "neck", "jacket", "arm_L", "arm_R", "face", "mouth", "mouth_open",
         "eyewhite_L", "iris_L", "lash_L", "eyewhite_R", "iris_R", "lash_R", "brows_L", "brows_R", "hair_front", "hair_side_L", "hair_side_R", "ribbon_L", "ribbon_R"]
BLEED = {"hair_side_L", "hair_side_R", "hair_front", "hair_tail_L", "hair_tail_R", "skirt", "leg_L", "leg_R"}

def png(n):
    body = L[n] | (dil(L[n], 2) & solid & ~skin) if n in BLEED else L[n]
    soft = np.clip(ndi.gaussian_filter(body.astype(float), 0.6) * 2 - 0.4, 0, 1) * body
    o = np.dstack([rgb, np.minimum(alpha, soft) * 255])
    done = body
    for fm, c in fills.get(n, []):
        k = fm & ~done
        fa = ndi.gaussian_filter((fm | done).astype(float), 0.6)
        o[k, :3] = c[k] if isinstance(c, np.ndarray) else c
        o[k, 3] = fa[k] * 255
        done = done | fm
    k = body & ndi.binary_erosion(done, iterations=1)
    o[k, 3] = alpha[k] * 255
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), "RGBA")

def data(i):
    s = io.BytesIO()
    i.save(s, "PNG")
    return s.getvalue()

def closed_lid(s, t):
    """Closed eye: skin patch over the open eye plus a tapered lash curve."""
    patch = dil(h(*t(WHITE)) | h(*t(LASH)) | L["lash_" + s], 2) & (hx > 388) & (hx < 1076)
    a = ndi.gaussian_filter(patch.astype(float), 1)
    base = Image.fromarray(np.dstack([smear(ndi.binary_erosion(clean, iterations=2), 6), np.clip(a * 255, 0, 255)]).astype(np.uint8), "RGBA")
    k = 6
    big = Image.new("RGBA", (W * k, H * k))
    d = ImageDraw.Draw(big)
    q = lambda p: [((x / HK + HO[0]) * k, (y / HK + HO[1]) * k) for x, y in t(p)]
    u = np.linspace(0, 1, 40)
    cx, cy = 398 + u * 214, 862 + 40 * np.sin(np.pi * u) + 4 * u
    th = 5 + 15 * np.sin(np.pi * np.clip(u * 0.9 + 0.1, 0, 1)) ** 0.7 * (1 - 0.5 * u)
    d.polygon(q(list(zip(cx, cy + th / 2)) + list(zip(cx, cy - th / 2))[::-1]), fill=(58, 28, 30, 255))
    d.polygon(q([(390, 846), (412, 862), (440, 886), (420, 884)]), fill=(58, 28, 30, 255))
    base.alpha_composite(big.resize((W, H), Image.LANCZOS))
    return base

imgs = {n: png(n) for n in stack}
for s, t in sides:
    L["lid_" + s] = np.zeros((H, W), bool)
    imgs["lid_" + s] = closed_lid(s, t)
    stack.insert(stack.index("lash_" + s) + 1, "lid_" + s)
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
with zipfile.ZipFile(D + "volt2.ora", "w") as z:
    z.writestr("mimetype", "image/openraster", compress_type=zipfile.ZIP_STORED)
    for n in stack: z.writestr(f"data/{n}.png", data(imgs[n]))
    z.writestr("stack.xml", f'<?xml version="1.0"?><image w="{W}" h="{H}" version="0.0.1"><stack>{"".join(xml)}</stack></image>')
    z.writestr("mergedimage.png", data(comp))
    t = comp.copy()
    t.thumbnail((256, 256))
    z.writestr("Thumbnails/thumbnail.png", data(t))

# checks: composite | layer colours | without hair, open eyes and arms (closed lids shown)
GREEN = (70, 120, 70, 255)
pal = np.random.RandomState(5).randint(40, 255, (len(stack), 3))
diag = np.full((H, W, 3), 90, np.uint8)
for c, n in zip(pal, stack): diag[L[n]] = c
a = Image.new("RGBA", (W, H), GREEN)
a.alpha_composite(comp)
no = Image.new("RGBA", (W, H), GREEN)
for n in stack:
    if n not in ("hair_front", "mouth_open", "arm_L", "arm_R") and not n.startswith(("hair_side", "ribbon", "lash", "iris", "eyewhite")): no.alpha_composite(imgs[n])
sheet = Image.new("RGB", (W * 3, H))
for i, p in enumerate((a.convert("RGB"), Image.fromarray(diag), no.convert("RGB"))): sheet.paste(p, (W * i, 0))
sheet.save(D + "_check2.png")
print(W, H, {n: int(L[n].sum()) for n in L}, "left", int(rem.sum()))
