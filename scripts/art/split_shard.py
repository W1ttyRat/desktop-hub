"""Split the front view of Shard (art-src/ai/shard-sheet-v2.jpg) into layers for Live2D and write shard_front.ora
(OpenRaster: Krita opens it with layers). Polygons are in native sheet pixels relative to two crops:
h() = head crop, b() = body crop. Parts hidden behind others are filled with smeared neighbour colours."""
import io, zipfile
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.spatial import ConvexHull

D = "art-src/shard-layers/"
im = Image.open("art-src/ai/shard-sheet-v2.jpg").convert("RGB")
S = im.size[0] / 2000.0
X0, Y0, X1, Y1 = [int(v * S) for v in (235, 20, 735, 1095)]
src = np.asarray(im.crop((X0, Y0, X1, Y1))).copy()
H, W = src.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]
K = 2.0  # crop previews were upscaled 2x when the coordinates were read
HO = (int(240 * S) - X0, int(20 * S) - Y0)
BO = (int(300 * S) - X0, int(440 * S) - Y0)
hx, hy = (xx - HO[0]) * K, (yy - HO[1]) * K
bx_, by = (xx - BO[0]) * K, (yy - BO[1]) * K

def poly(pts, o):
    k = 4  # supersample for clean edges
    mk = Image.new("L", (W * k, H * k), 0)
    ImageDraw.Draw(mk).polygon([((x / K + o[0]) * k, (y / K + o[1]) * k) for x, y in pts], fill=255)
    return np.asarray(mk.resize((W, H), Image.BOX)) > 127

def h(*pts): return poly(pts, HO)
def b(*pts): return poly(pts, BO)
def hb(x0, y0, x1, y1): return h((x0, y0), (x1, y0), (x1, y1), (x0, y1))
def bb(x0, y0, x1, y1): return b((x0, y0), (x1, y0), (x1, y1), (x0, y1))
def mir(pts, c): return [(2 * c - x, y) for x, y in pts]
def dil(m, n): return ndi.binary_dilation(m, iterations=n)

# glitch bars: copy the clean mirrored side of the body, redraw the hair edge, flat-fill the squares on the scalp
axis = BO[0] + 617 / K
for x0, y0, x1, y1 in ((95, 655, 235, 728), (975, 600, 1135, 660), (50, 985, 240, 1062), (815, 165, 930, 320), (285, 1470, 350, 1600)):
    c0, c1 = int(BO[0] + x0 / K), int(BO[0] + x1 / K)
    r0, r1 = int(BO[1] + y0 / K), int(BO[1] + y1 / K)
    ref = np.asarray(im.crop((X0, Y0, X1, Y1))).astype(int)  # best mirrored match along the patch edges
    edge = np.ones((r1 - r0, c1 - c0), bool); edge[4:-4] = False
    best = min(((np.abs(ref[r0:r1, c0:c1] - ref[r0 + dy:r1 + dy][:, np.clip(np.round(2 * axis - np.arange(c0, c1)).astype(int) + dx, 0, W - 1)])[edge].sum(), dx, dy)
                for dx in range(-8, 9) for dy in range(-8, 9)))
    cols = np.clip(np.round(2 * axis - np.arange(c0, c1)).astype(int) + best[1], 0, W - 1)
    src[r0:r1, c0:c1] = ref[r0 + best[2]:r1 + best[2]][:, cols]
pil = Image.fromarray(src); dr = ImageDraw.Draw(pil)
pt = lambda *v: [(x / K + HO[0], y / K + HO[1]) for x, y in v]
dr.polygon(pt((190, 1300), (258, 1300), (292, 1385), (316, 1440), (190, 1440)), fill=(255, 0, 255))
dr.polygon(pt((258, 1300), (292, 1385), (316, 1440), (335, 1440), (332, 1300)), fill=(72, 220, 255))
dr.line(pt((330, 1290), (331, 1330), (338, 1400), (346, 1450)), fill=(8, 10, 50), width=5)
dr.polygon(pt((258, 1300), (292, 1385), (310, 1425), (312, 1390), (282, 1300)), fill=(185, 250, 255))
dr.line(pt((252, 1285), (262, 1310), (292, 1385), (314, 1436), (322, 1450)), fill=(8, 10, 50), width=5)
for q in ((1022, 468, 1058, 528), (1054, 534, 1092, 562)):
    x, y = int(q[0] / K + HO[0]), int(q[1] / K + HO[1])
    dr.rectangle(pt(q[:2], q[2:]), fill=tuple(map(int, np.median(src[y - 4:y + 30, x - 10:x - 2], axis=(0, 1)))))
src = np.asarray(pil).copy()
# glitch square on the iris: copy the same spot of the other eye, at the best matching offset
(x0, y0), (x1, y1) = [(int(a), int(c)) for a, c in pt((962, 936), (994, 972))]
whole = src.astype(int)
ring = np.ones((y1 - y0 + 12, x1 - x0 + 12), bool); ring[6:-6, 6:-6] = False
best = min((np.abs(whole[y0 - 6:y1 + 6, x0 - 6:x1 + 6] - whole[y0 - 6 + dy:y1 + 6 + dy, x0 - 6 - dx:x1 + 6 - dx])[ring].sum(), dx, dy)
           for dx in range(142, 164) for dy in range(-5, 6))
src[y0:y1, x0:x1] = whole[y0 + best[2]:y1 + best[2], x0 - best[1]:x1 - best[1]]

# leftover mint glitch specks (hair edge, boots, coat): repaint from their surroundings
hs = cv2.cvtColor(src, cv2.COLOR_RGB2HSV)
mint = (hs[..., 0] > 62) & (hs[..., 0] < 86) & (hs[..., 1] > 30) & (hs[..., 2] > 120)
zone = ((hx > 980) & (hy > 330) & (hy < 800)) | (by > 1150) | ((by > 640) & (abs(bx_ - 617) > 250) & (by < 1150))
src = cv2.inpaint(src, (dil(mint & zone, 2)).astype(np.uint8), 4, cv2.INPAINT_TELEA)

# the repainted specks blur the hair rim: redraw outline and highlight there
big = Image.fromarray(src).resize((W * 4, H * 4), Image.BICUBIC); d = ImageDraw.Draw(big)
rim = [(v * 4, w * 4) for v, w in ((522, 212), (533, 221), (545, 233), (556, 247), (566, 262), (575, 277))]
d.line([(x - 22, y + 18) for x, y in rim[1:]], fill=(200, 250, 255), width=14, joint="curve")
d.line(rim, fill=(8, 12, 60), width=17, joint="curve")
d.line([(x + 12, y - 10) for x, y in rim], fill=(140, 200, 250), width=7, joint="curve")
src = np.asarray(big.resize((W, H), Image.LANCZOS)).copy()

# magenta key: background = saturated bright magenta, then a soft ramp only close to it (keeps collar and lining)
f = src.astype(np.float32)
m = np.minimum(f[..., 0], f[..., 2]) - f[..., 1]
bg = (m > 165) & (f[..., 0] > 190)
bg = ndi.binary_propagation(bg, mask=bg | ((m > 45) & (f[..., 0] > 140) & (f[..., 2] > 195)))
near = dil(bg, 3)
alpha = np.where(near, 1 - np.clip((m - 40) / 90, 0, 1), 1.0)
solid = alpha > 0.5
lab, n = ndi.label(ndi.binary_opening(solid, iterations=1))
solid &= dil(lab == 1 + np.argmax(ndi.sum(np.ones_like(lab), lab, range(1, n + 1))), 1)
alpha = np.where(solid, alpha, 0)
spill = near & solid & (m > 0)  # despill what is left of the halo
f[..., 0] = np.where(spill, np.minimum(f[..., 0], f[..., 1] + 25), f[..., 0])
rgb8 = np.clip(f, 0, 255).astype(np.uint8)
rgb = rgb8.astype(np.float32)
hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
Hh, Ss, Vv = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
skin = (Vv > 0.62) & (Ss < 0.32) & (Hh > 225) & (Hh < 330)
dark = Vv < 0.42

rem = solid.copy()
L = {}

def take(name, mask):
    global rem
    L[name] = L.get(name, np.zeros((H, W), bool)) | (rem & mask)
    rem = rem & ~mask

# --- eyes ---
CX = 780  # face axis
WHITE = [(488, 880), (520, 860), (580, 846), (640, 854), (690, 890), (716, 968), (692, 1003), (620, 1014), (555, 1004), (520, 985), (497, 930)]
LASH = [(400, 805), (470, 818), (560, 806), (640, 828), (700, 880), (722, 975), (692, 1008), (640, 1022), (560, 1022), (500, 1006), (512, 985),
        (487, 935), (470, 880), (452, 868), (430, 848)]
def ell0(cx, cy, rx, ry): return ((hx - cx) / rx) ** 2 + ((hy - cy) / ry) ** 2 <= 1
sides = (("L", lambda p: p), ("R", lambda p: mir(p, CX)))
for side, t in sides:
    ex = 627 if side == "L" else 933
    w = h(*t(WHITE))
    iris = ((hx - ex) / 60.0) ** 2 + ((hy - 923) / 78.0) ** 2 <= 1
    iris = iris & w & ~(dark & (hy < 864))
    take("lash_" + side, h(*t(LASH)) & dark & ~iris)
    take("iris_" + side, iris)
    take("eyewhite_" + side, w)
    q = h(*t([(538, 733), (722, 733), (722, 834), (538, 834)]))
    take("brows_" + side, q & dil(q & (((Hh < 225) & (Ss > .3)) | dark), 1))
mq = hb(735, 1112, 828, 1142)
take("mouth", mq & dil(mq & (Vv < 0.75), 2))

# --- hair ---
MOH_R = [(780, 632), (830, 568), (882, 470), (914, 385), (922, 372)]
SEAM_A = [(640, 222), (683, 219), (720, 270), (752, 345), (774, 430), (781, 530), (780, 632)]
B_TOP = [(780, 632), (722, 490), (672, 372), (625, 296), (450, 378), (332, 448)]
FACE_L = [(640, 468), (578, 575), (532, 660), (497, 745), (468, 820), (452, 890), (432, 965), (424, 1060), (416, 1150), (450, 1320)]
FRONT = [*B_TOP, (265, 480), (0, 860), (0, 1580), (400, 1580), *FACE_L[::-1]]
take("hair_top", h((400, 25), *SEAM_A, *MOH_R, (950, 330), (950, 190), (850, 90), (600, 25)))
take("hair_tail_L", h((30, 505), (30, 480), (200, 340), (400, 240), *SEAM_A, *B_TOP, (200, 462)))
take("hair_front", h(*FRONT))
take("hair_side", h((640, 462), (780, 636), (690, 604), (672, 596), (662, 578), (650, 584), (576, 580))
     | h(*MOH_R, (1260, 372), (1260, 845), (1165, 845), (1140, 878), (1112, 878), (1112, 795), (1072, 715), (1103, 674), (976, 617), (1010, 545), (900, 570)))

# --- face with ears ---
take("face", h((576, 560), (780, 620), (1010, 530), (1120, 660), (1125, 790), (1165, 840), (1240, 840), (1240, 1080), (1078, 1076),
               (1015, 1148), (920, 1198), (850, 1222), (780, 1236), (710, 1222), (640, 1192), (560, 1152), (500, 1086), (415, 1070),
               (425, 960), (455, 870), (470, 815), (530, 655)))

# --- body ---
BX = 617
ARM = [(393, 188), (416, 210), (441, 285), (436, 330), (444, 398), (392, 490), (358, 600), (270, 738), (268, 800), (243, 832), (241, 902), (215, 930),
       (188, 922), (165, 990), (95, 995), (70, 900), (70, 820), (160, 680), (220, 530), (285, 440), (320, 300), (375, 190)]
TAIL = [(445, 500), (472, 495), (480, 540), (524, 612), (470, 690), (374, 838), (300, 985), (240, 1122), (195, 1275), (90, 1140), (90, 1060),
        (150, 960), (200, 840), (440, 560)]
LEG = [(462, 690), (600, 832), (590, 870), (553, 1045), (528, 1180), (528, 1330), (330, 1330), (335, 1270), (350, 1180), (374, 1110), (366, 1030), (366, 850)]
for side, t in (("L", lambda p: p), ("R", lambda p: mir(p, BX))):
    take("arm_" + side, b(*t(ARM)))
    take("coat_" + side, b(*t(TAIL)))
take("jacket", b((380, 20), (850, 20), (850, 180), (815, 280), (800, 400), (790, 500), (710, 612), (765, 695), (645, 836), (590, 836),
                 (465, 700), (524, 612), (445, 500), (435, 400), (420, 280), (380, 180)))
take("boots", (by > 1268) & ~(skin & (by < 1320)))
take("leg_L", b(*LEG)); take("leg_R", b(*mir(LEG, BX)))
take("coat_back", b((200, 700), (1034, 700), (1034, 1125), (200, 1125)) & ~skin & (by > 830) & (Hh > 250))
tail_rim = L["coat_back"] & (abs(bx_ - BX) > 56) & (abs(bx_ - BX) < 256) & (by > 1062 - 14 * (abs(bx_ - BX) < 130))
L["coat_back"] &= ~tail_rim
L["leg_L"] |= tail_rim & (bx_ < BX); L["leg_R"] |= tail_rim & (bx_ >= BX)
chin_rim = L["jacket"] & (by < 48) & ((bx_ < 490) | (bx_ > 744))
L["jacket"] &= ~chin_rim; L["face"] |= chin_rim
near_i = ndi.distance_transform_edt(rem | ~solid, return_indices=True)[1]  # stray slivers join the nearest layer
for n in list(L):
    L[n] = L[n] | (rem & L[n][near_i[0], near_i[1]])
junk = L["face"] & dark & (((hy < 840) & ell0(780, 760, 318, 330)) | dil(h(*LASH) | h(*mir(LASH, CX)) | h(*WHITE) | h(*mir(WHITE, CX)), 1) & (hx > 490) & (hx < 1070))
junk &= ~((hy > 800) & (hy < 905) & (abs(hx - 780) < 125))
junk |= L["face"] & dil(h(*LASH) | h(*mir(LASH, CX)) | h(*WHITE) | h(*mir(WHITE, CX)), 3) & ~(skin & (Vv > .85)) & (hx > 490) & (hx < 1070) & (hy < 1035)
junk &= ~((hy > 800) & (hy < 905) & (abs(hx - 780) < 125))
junk = dil(junk, 1) & L["face"] & ~(((hx - 780) ** 2 < 30 ** 2) & (hy > 980))
L["face"] &= ~junk

# --- fills for hidden parts ---
def hull(mask):
    ys, xs = np.nonzero(mask)
    p = np.stack([xs, ys], 1)
    k = Image.new("L", (W, H), 0)
    ImageDraw.Draw(k).polygon([tuple(map(int, p[i])) for i in ConvexHull(p).vertices], fill=1)
    return np.asarray(k) > 0

def smear(valid, sigma=4):
    idx = ndi.distance_transform_edt(~valid, return_indices=True)[1]
    c = rgb[idx[0], idx[1]]
    return np.stack([ndi.gaussian_filter(c[..., i], sigma) for i in range(3)], -1)

def ell(cx, cy, rx, ry): return ((hx - cx) / rx) ** 2 + ((hy - cy) / ry) ** 2 <= 1
def med(mask, k=1.0): return tuple(int(v * k) for v in np.median(rgb[mask & solid & ~dark], axis=0))

fills = {n: [] for n in L}
clean = L["face"] & skin & (Vv > 0.88) & (Ss < 0.16)
eyes = np.zeros((H, W), bool)
for _, t in sides: eyes |= h(*t(LASH)) | h(*t(WHITE))
face_area = ell(CX, 770, 310, 310) & (hy < 1000) & h((470, 480), (1112, 480), (1112, 870), (1060, 1080), (800, 1225), (760, 1225), (500, 1080), (470, 870))
for k in ("eyewhite_", "iris_", "lash_", "brows_"):
    for s in "LR": face_area |= L[k + s] & (hx > 436) & (hx < 1124)
face_area |= L["mouth"] | junk
fills["face"].append((junk, smear(L["face"] & skin & ~dil(dark, 2), 1)))
fills["face"].append((face_area, smear(ndi.binary_erosion(clean & ~dil(eyes, 3), iterations=2), 5)))
hair_c = med(L["hair_front"])
deep = tuple(int(v * 0.95) for v in hair_c)
L["hair_back"] = np.zeros((H, W), bool)
fills["hair_back"] = [(ell(810, 700, 350, 345) & (hy < 860) & ndi.binary_erosion(solid, iterations=2), deep)]
fills["hair_side"].append((h((640, 400), (780, 560), (860, 380), (918, 385), (900, 540), (790, 628)), med(L["hair_front"], 0.75)))
fills["hair_tail_L"].append((h((450, 385), (625, 305), (775, 600), (640, 500), (480, 560)) & h(*FRONT), med(L["hair_front"], 0.75)))
fills["hair_top"].append((h((640, 228), (683, 225), (760, 400), (778, 600), (700, 400)), hair_c))
tip = dil(h(*LASH) & (hx < 452), 4) & (hx < 448) | (h(*LASH) & (hx < 470))
L['hair_front'] &= ~(tip & (hx < 448))
fills["hair_front"].append((tip & h(*FRONT), smear(L["hair_front"] & ~dark & ~dil(tip, 4), 2)))
tipr = dil(h(*mir(LASH, CX)) & (hx > 1112), 4) & (hx > 1120) & (hx < 1150) | (h(*mir(LASH, CX)) & (hx > 1108))
L['hair_side'] &= ~(tipr & (hx > 1120))
fills["hair_side"].append((tipr, smear(L["hair_side"] & ~dark & ~dil(tipr, 4), 2)))
L["neck"] = np.zeros((H, W), bool)
fills["neck"] = [(b((560, -40), (674, -40), (674, 95), (560, 95)), med(clean, 0.78))]
fills["jacket"].append((b((475, 45), (545, 20), (690, 20), (760, 45), (690, 110), (545, 110)), smear(L["jacket"] & bb(540, 110, 690, 200) & (Vv < .4))))
shoulder = [(400, 190), (455, 180), (470, 290), (440, 330)]
for s, t in (("L", lambda p: p), ("R", lambda p: mir(p, BX))):
    fills["arm_" + s].append((b(*t(shoulder)), smear(L["arm_" + s] & skin, 3)))
    fills["coat_" + s].append((b(*t([(150, 1000), (190, 880), (262, 800), (330, 720), (300, 900), (230, 1000)])) & L["arm_" + s], smear(L["coat_" + s], 3)))
    fills["coat_" + s].append((b(*t([(470, 495), (540, 520), (560, 600), (470, 690), (450, 560)])), smear(L["coat_" + s], 3)))
    fills["leg_" + s].append((b(*t([(462, 690), (520, 640), (612, 780), (612, 836), (590, 860)])), smear(L["leg_" + s] & skin)))
    fills["leg_" + s].append((b(*t([(350, 1290), (505, 1290), (505, 1370), (350, 1370)])), smear(L["leg_" + s] & skin)))
fills["coat_back"].append((b((470, 720), (764, 720), (980, 1100), (870, 1060), (684, 1040), (550, 1040), (364, 1060), (254, 1100)), med(L["coat_back"])))
for s, t in sides:
    ex = 627 if s == "L" else 933
    fills["eyewhite_" + s].append((h(*t(WHITE)), smear(L["eyewhite_" + s] & (Vv > .85) & (Ss < .25) & (Hh > 130) & (Hh < 200), 3)))
    fills["iris_" + s].append((ell(ex, 923, 57, 76), smear(L["iris_" + s] & ~dark, 2)))
mo = ell(781, 1130, 28, 21)
col = np.zeros((H, W, 3)); col[...] = (62, 22, 60); col[ell(781, 1142, 20, 12)] = (214, 92, 150)
col[mo & ~ndi.binary_erosion(mo, iterations=2)] = (10, 12, 45)
L["mouth_open"] = np.zeros((H, W), bool)
fills["mouth_open"] = [(mo, np.stack([ndi.gaussian_filter(col[..., i], 0.6) for i in range(3)], -1))]

stack = ["hair_back", "coat_back", "leg_L", "leg_R", "boots", "neck", "coat_L", "coat_R", "arm_L", "arm_R", "jacket",
         "face", "mouth", "mouth_open", "hair_side", "hair_tail_L", "hair_top", "hair_front", "eyewhite_L", "iris_L", "lash_L", "eyewhite_R", "iris_R", "lash_R",
         "brows_L", "brows_R"]
stack = [n for n in stack if L[n].sum() > 60 or fills.get(n)]
BLEED = {"leg_L", "leg_R", "boots"}
HAIR = {"hair_tail_L", "hair_top", "hair_front", "hair_side"}

def png(n):
    body = L[n] | (dil(L[n], 3) & solid) if n in BLEED else L[n] | (dil(L[n], 3) & solid & ~skin & ~tips) if n in HAIR else L[n]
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

def clean_coat(img, t):
    """Redraw the coat's outer edge where the hand covers it."""
    edge = [(326, 705), (280, 795), (235, 872), (190, 942), (155, 1005)]
    band = b(*t([(0, 715), (330, 715), (330, 995), (0, 995)]))
    keep = b(*t(edge + [(160, 1040), (420, 1040), (420, 705)]))
    a = np.asarray(img).copy()
    a[band & ~keep, 3] = 0
    k = 4
    big = Image.new("RGBA", (W * k, H * k)); d = ImageDraw.Draw(big)
    q = lambda pts: [((x / K + BO[0]) * k, (y / K + BO[1]) * k) for x, y in t(pts)]
    d.polygon(q(edge + [(230, 1000), (262, 930), (300, 850), (345, 740)]), fill=(28, 40, 82, 255))
    d.line(q([(x + 22, y) for x, y in edge]), fill=(62, 92, 156, 255), width=18)
    d.line(q([(x + 4, y) for x, y in edge]), fill=(8, 10, 50, 255), width=18, joint="curve")
    patch = np.asarray(big.resize((W, H), Image.LANCZOS)).copy()
    patch[~(band & dil(hidden, 2)), 3] = 0
    o = Image.fromarray(a, "RGBA"); o.alpha_composite(Image.fromarray(patch, "RGBA"))
    return o

tips = (tip & (hx < 448)) | (tipr & (hx > 1120))
hidden = L["arm_L"] | L["arm_R"]

def data(i):
    s = io.BytesIO(); i.save(s, "PNG"); return s.getvalue()

imgs = {n: png(n) for n in stack}
imgs["coat_L"] = clean_coat(imgs["coat_L"], lambda p: p)
imgs["coat_R"] = clean_coat(imgs["coat_R"], lambda p: mir(p, BX))
def closed_lid(t, edge):
    """Closed eye: a skin patch over the open eye plus a thick tapered lash curve with a wing."""
    patch = dil(h(*t(WHITE)) | h(*t(LASH)), 4) & (hx > 458) & (hx < 1106)
    col = smear(ndi.binary_erosion(clean & ~dil(eyes, 4), iterations=2), 9)
    a = ndi.gaussian_filter(patch.astype(float), 1.5)
    base = Image.fromarray(np.dstack([col, np.clip(a * 255, 0, 255)]).astype(np.uint8), "RGBA")
    k = 4
    big = Image.new("RGBA", (W * k, H * k)); d = ImageDraw.Draw(big)
    q = lambda pts: [((x / K + HO[0]) * k, (y / K + HO[1]) * k) for x, y in t(pts)]
    u = np.linspace(0, 1, 40)
    cx, cy = 486 + u * 224, 938 + 46 * np.sin(np.pi * u) - 4 * u  # lower curve from outer to inner corner
    th = 3 + 15 * np.sin(np.pi * np.clip(u * 0.9 + 0.1, 0, 1)) ** 0.7 * (1 - 0.55 * u)
    outline = list(zip(cx, cy + th / 2)) + list(zip(cx, cy - th / 2))[::-1]
    d.polygon(q(outline), fill=(8, 10, 50, 255))
    d.polygon(q([(440, 922), (484, 930), (516, 950), (506, 972), (470, 950)]), fill=(8, 10, 50, 255))
    d.polygon(q([(462, 966), (500, 958), (530, 978), (500, 978)]), fill=(8, 10, 50, 255))
    d.line([((x / K + HO[0]) * k, (y / K + HO[1]) * k) for x, y in edge], fill=(8, 10, 50, 255), width=18, joint='curve')
    base.alpha_composite(big.resize((W, H), Image.LANCZOS))
    return base

for side, t in sides:
    L["lid_" + side] = np.zeros((H, W), bool)
    imgs["lid_" + side] = closed_lid(t, [(470, 800), (455, 847), (450, 890), (456, 940)] if side == 'L' else [(1112, 795), (1108, 850), (1098, 905), (1090, 950)])
    stack.insert(stack.index("lash_" + side) + 1, "lid_" + side)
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
with zipfile.ZipFile(D + "shard_front.ora", "w") as z:
    z.writestr("mimetype", "image/openraster", compress_type=zipfile.ZIP_STORED)
    for n in stack: z.writestr(f"data/{n}.png", data(imgs[n]))
    z.writestr("stack.xml", f'<?xml version="1.0"?><image w="{W}" h="{H}" version="0.0.1"><stack>{"".join(xml)}</stack></image>')
    z.writestr("mergedimage.png", data(comp))
    t = comp.copy(); t.thumbnail((256, 256)); z.writestr("Thumbnails/thumbnail.png", data(t))

# checks: composite | layer colours | without hair/eyes/arms, and an exploded view of every layer
GREEN = (70, 120, 70, 255)
pal = np.random.RandomState(5).randint(40, 255, (len(stack), 3))
diag = np.full((H, W, 3), 90, np.uint8)
for c, n in zip(pal, stack): diag[L[n]] = c
a = Image.new("RGBA", (W, H), GREEN); a.alpha_composite(comp)
no = Image.new("RGBA", (W, H), GREEN)
for n in stack:
    if n not in ("mouth", "mouth_open", "arm_L", "arm_R") and not n.startswith(("lash", "iris", "eyewhite", "brows")):
        no.alpha_composite(imgs[n])
sheet = Image.new("RGB", (W * 3, H))
for i, p in enumerate((a.convert("RGB"), Image.fromarray(diag), no.convert("RGB"))): sheet.paste(p, (W * i, 0))
sheet.save(D + "_check.png")
w3, h3 = W // 3, H // 3
ex = Image.new("RGB", (w3 * 9, h3 * 3), GREEN[:3])
for i, n in enumerate(stack):
    q = Image.new("RGBA", (W, H), GREEN); q.alpha_composite(imgs[n])
    ex.paste(q.convert("RGB").resize((w3, h3)), (i % 9 * w3, i // 9 * h3))
ex.save(D + "_layers.png")
print(W, H, {n: int(L[n].sum()) for n in L})
