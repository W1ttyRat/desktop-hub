"""Split the 3/4 view of Nyx (art-src/ai/nyx-sheet.jpg, green background) into layers for the walking Live2D model and
write nyx_walk.ora. The figure turns to the left on the sheet; every layer is mirrored on save so the model walks
right (`facing = 1`). The old sheet's halo, loose pixel squares and pixel texture are removed: the hair tips are redrawn
and the flat halo of split_nyx.py is drawn here. Polygons are in unmirrored crop px or in the px of an enlarged part of
the crop: head() 1.6x, eyes() the same, tipr() 2x, tipl() 4x."""
import io, zipfile
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

D = "art-src/nyx-layers/"
X0, Y0, X1, Y1 = 1470, 40, 2360, 1536
src = np.asarray(Image.open("art-src/ai/nyx-sheet.jpg").convert("RGB").crop((X0, Y0, X1, Y1))).copy()
H, W = src.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]


def poly(pts, k=1, ox=0, oy=0):
    s = 4  # supersample for clean edges
    mk = Image.new("L", (W * s, H * s), 0)
    ImageDraw.Draw(mk).polygon([((x / k + ox) * s, (y / k + oy) * s) for x, y in pts], fill=255)
    return np.asarray(mk.resize((W, H), Image.BOX)) > 127


def px(*p): return poly(p)
def head(*p): return poly(p, 1.6, 50, 100)
def tipr(*p): return poly(p, 2, 500, 950)
def tipl(*p): return poly(p, 4, 80, 1040)
def dil(m, n): return ndi.binary_dilation(m, iterations=n)
def ero(m, n): return ndi.binary_erosion(m, iterations=n)


# green key (same as split_nyx.py); the largest piece only, which drops the sheet's halo and the loose pixel squares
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
OUT = (34, 18, 48)  # outline colour


def smear(valid, sigma=4, source=None):
    source = rgb if source is None else source
    idx = ndi.distance_transform_edt(~valid, return_indices=True)[1]
    col = source[idx[0], idx[1]]
    return np.stack([ndi.gaussian_filter(col[..., i], sigma) for i in range(3)], -1)


def value():
    return rgb.max(-1) / 255


# --- polygons ---
HEAD = head((100, 420), (88, 300), (108, 195), (178, 88), (280, 22), (400, 6), (522, 38), (602, 98), (640, 150), (618, 172),
            (618, 215), (648, 235), (674, 262), (672, 380), (652, 432), (612, 502), (556, 548), (548, 568), (502, 592),
            (490, 628), (450, 668), (398, 696), (420, 645), (448, 598), (445, 555), (400, 580), (345, 597), (290, 599),
            (230, 580), (203, 566), (206, 612), (214, 692), (165, 622), (138, 560), (128, 450))
# hem of the skirt, left to right
HEM = [(143, 919), (170, 934), (184, 942), (249, 947), (253, 953), (300, 954), (312, 949), (367, 942), (386, 931)]
# jacket, wide sleeves, hands, neck and skirt; the far sleeve ends at the far leg's left edge
TORSO = px((231, 506), (262, 478), (266, 466), (330, 440), (350, 481), (362, 500), (406, 525), (431, 575), (456, 650), (481, 700),
           (512, 767), (551, 818), (573, 860), (584, 903), (578, 938), (556, 996), (529, 1051), (501, 1091), (479, 1097),
           (425, 1056), (398, 1014), (390, 981), (386, 933), *HEM[::-1][1:], (170, 934), (181, 990), (190, 1045), (155, 1080),
           (99, 1022), (75, 981), (65, 936), (40, 937), (19, 933), (19, 915), (33, 886), (23, 866), (25, 848), (71, 785),
           (110, 700), (141, 640), (163, 590), (189, 529))
LEG_FAR = px((166, 925), (181, 990), (190, 1045), (199, 1080), (207, 1120), (219, 1180), (226, 1245), (227, 1295), (219, 1317),
             (199, 1340), (183, 1343), (176, 1356), (152, 1373), (144, 1388), (148, 1426), (183, 1440), (232, 1437),
             (232, 1400), (250, 1384), (270, 1359), (290, 1346), (284, 1330), (279, 1265), (291, 1205), (296, 1155),
             (292, 1080), (287, 1020), (280, 990), (272, 925))
LEG_NEAR = px((272, 925), (280, 990), (287, 1020), (292, 1080), (297, 1108), (307, 1155), (318, 1230), (320, 1295), (317, 1316),
              (305, 1340), (280, 1354), (268, 1361), (262, 1376), (248, 1386), (231, 1400), (229, 1426), (238, 1445),
              (300, 1458), (342, 1445), (368, 1437), (394, 1428), (398, 1376), (389, 1372), (381, 1340), (375, 1290),
              (392, 1210), (399, 1155), (383, 1080), (385, 1000), (390, 970), (388, 925))

# --- hair tips: the pixel squares are cut away and the locks end in clean points ---
CUT_R = tipr((215, 322), (300, 322), (640, 322), (600, 400), (610, 500), (600, 760), (200, 760), (200, 520), (250, 440))
LOCKS_R = tipr((334, 316), (329, 380), (313, 442), (289, 492), (250, 539), (300, 533), (352, 516), (411, 486), (456, 450),
               (492, 408), (532, 362), (552, 316)) | tipr((530, 316), (618, 316), (601, 372), (566, 436), (521, 487), (468, 514),
                                                          (500, 462), (527, 418), (546, 366), (552, 316))
HOLE_R = tipr((536, 178), (566, 178), (566, 214), (536, 214))
CUT_L = tipl((235, 290), (560, 290), (560, 800), (230, 800), (230, 420), (300, 420))
LOCKS_L = tipl((252, 284), (298, 360), (354, 434), (420, 505), (492, 552), (524, 500), (536, 420), (524, 284))
zone = CUT_R | CUT_L
locks = ((LOCKS_R & CUT_R) | (LOCKS_L & CUT_L) | HOLE_R) & ~LEG_FAR
hairlike = solid & (value() > 0.45) & (yy > 900) & ~LEG_FAR & ~TORSO
new = locks & ~(solid & ~zone)
solid = (solid & (~zone | locks | LEG_FAR | TORSO)) | locks
fill = smear(ero(hairlike & ~zone | hairlike & ero(locks, 4), 2), 5)
repaint = new & ((alpha < 0.95) | (value() < 0.3))
rgb[repaint] = fill[repaint]
alpha = np.where(zone & ~solid, 0, np.where(new, 1.0, alpha))
# the pixel grid on the lower tails: blur the hair colour between the strand lines
tailzone = solid & (yy > 880) & ~LEG_FAR & ~LEG_NEAR & ~dil(TORSO, 3) & ((xx > 440) | (xx < 215))
paint = tailzone & (value() > 0.45)
w = ndi.gaussian_filter(paint.astype(float), 11)
soft_hair = np.stack([ndi.gaussian_filter(rgb[..., i] * paint, 11) / np.maximum(w, 1e-4) for i in range(3)], -1)
amount = (np.clip((yy - 880) / 90, 0, 1) * ndi.gaussian_filter(ero(paint, 2).astype(float), 1))[..., None]
rgb = np.where(paint[..., None], rgb * (1 - amount) + soft_hair * amount, rgb)
# outline along the new edges of the redrawn tips
edge = solid & dil(zone, 3) & ~ero(solid, 5) & ~LEG_FAR & ~TORSO & (yy > 1040)
rgb[edge] = OUT
alpha[edge] = np.clip(ndi.gaussian_filter(solid.astype(float), 0.7) * 2 - 0.5, 0, 1)[edge]
lab, n = ndi.label(solid)
solid &= lab == 1 + np.argmax(ndi.sum(np.ones_like(lab), lab, range(1, n + 1)))
alpha = np.where(dil(solid, 1), alpha, 0)

rgb = np.clip(rgb, 0, 255).astype(np.uint8).astype(np.float32)
hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
Hh, Ss, Vv = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
dark = Vv < 0.42
skin = (Vv > 0.86) & (rgb[..., 0] - rgb[..., 2] > -2) & (Ss < 0.16)

rem = solid.copy()
L = {}


def take(name, mask):
    global rem
    L[name] = rem & mask
    rem = rem & ~mask


take("head", HEAD)
take("leg_near", LEG_NEAR & ~TORSO)
take("leg_far", LEG_FAR & ~TORSO)
take("torso", TORSO)
take("tails", np.ones_like(solid))

# slivers cut off by the polygons belong to whatever they touch
NAMES = ("head", "torso", "tails", "leg_far", "leg_near")
for name in NAMES:
    lab, n = ndi.label(L[name])
    if n > 1:
        sizes = ndi.sum(np.ones_like(lab), lab, range(1, n + 1))
        for i, size in enumerate(sizes):
            if size < 400:
                bit = lab == i + 1
                ring = dil(bit, 2) & ~bit
                owner = max((k for k in NAMES if k != name), key=lambda k: (ring & L[k]).sum())
                if (ring & L[owner]).sum():
                    L[owner] |= bit
                    L[name] &= ~bit

# the hem's outline belongs to the skirt: left on a leg it shows as a loose line when the leg swings
BODY = TORSO
for k in ("leg_far", "leg_near"):
    line = L[k] & (Vv < 0.4) & dil(L["torso"], 7) & (yy < 962)
    L[k] &= ~line
    L["torso"] |= line

# loose ticks of the hem and sock outlines hanging between skirt and legs
under_hem = (yy > 925) & (yy < 1010) & (xx > 135) & (xx < 384)
L["torso"] &= ~under_hem | dil(ndi.binary_opening(L["torso"], iterations=3), 3)
# the sandals overlap: thin leftovers of one outline on the other layer would show as loose ticks, so they are dropped
for k in ("leg_far", "leg_near"):
    L[k] &= (yy < 1335) | dil(ndi.binary_opening(L[k], iterations=4), 4)

# --- fills for hidden parts ---
fills = {k: [] for k in L}
# thighs continued up under the skirt, so a swinging leg shows no hole at the hem
FAR_HIP = px((172, 985), (168, 922), (186, 874), (240, 862), (271, 902), (272, 985))
NEAR_HIP = px((276, 985), (274, 906), (300, 866), (356, 860), (384, 904), (388, 985))
for leg, hip in (("leg_far", FAR_HIP), ("leg_near", NEAR_HIP)):
    area = hip & ~L[leg] & (L["torso"] | dil(L[leg], 3))
    thigh = ero(L[leg] & (Vv > 0.55) & (yy < 1000), 3)
    fills[leg].append((area & ~ero(area | L[leg], 3), OUT))
    fills[leg].append((area, smear(thigh, 4)))
# the far sandal's platform continued under the near one
sole = px((212, 1382), (240, 1383), (254, 1394), (255, 1415), (243, 1426), (212, 1433)) & ~L["leg_far"] & L["leg_near"]
fills["leg_far"].append((sole & ~ero(sole | L["leg_far"], 3), OUT))
fills["leg_far"].append((sole, smear(ero(L["leg_far"] & (yy > 1400), 3), 3)))
# tails continued under the body, the head and the legs, so breathing, steps and head tilt show no gap
hair = ero(L["tails"] & (Vv > 0.5), 3)
under = (dil(L["tails"], 22) & (L["torso"] | L["head"]) | dil(L["tails"], 5) & (L["leg_far"] | L["leg_near"])) & (yy > 140) & (yy < 1130)
fills["tails"].append((under, smear(hair, 5)))
# neck continued up under the chin
neck_skin = ero(L["torso"] & (Vv > 0.55) & (Ss < 0.35) & head((330, 590), (450, 580), (440, 660), (330, 700)), 2)
fills["torso"].append((head((322, 535), (452, 525), (462, 585), (440, 620), (338, 640)) & L["head"], smear(neck_skin, 4)))


def layer(name):
    body = L[name]
    if name in ("leg_far", "leg_near", "tails"):  # the shared outline stays with the moving part too
        grow = dil(body, 2) & solid & dark
        body = body | (grow if name == "tails" else grow & ~dil(BODY, 8) & (yy < 1335))
    soft = np.clip(ndi.gaussian_filter(body.astype(float), 0.6) * 2 - 0.4, 0, 1) * body
    o = np.dstack([rgb, np.minimum(alpha, soft) * 255])
    done = body
    for fm, col in fills.get(name, []):
        k = fm & ~done
        o[k, :3] = col[k] if isinstance(col, np.ndarray) else col
        o[k, 3] = ndi.gaussian_filter((fm | done).astype(float), 0.6)[k] * 255
        done = done | fm
    inner = body & ero(done, 1)
    o[inner, 3] = alpha[inner] * 255
    if name.startswith("leg"):  # a leg is one piece
        lab, n = ndi.label(o[..., 3] > 20)
        o[..., 3] *= dil(lab == 1 + np.argmax(ndi.sum(np.ones_like(lab), lab, range(1, n + 1))), 1)
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), "RGBA")


# --- closed eyes: a skin patch over the open eye plus a flat, calm lash curve; shown when Eye Open is 0 ---
EYE_A = [(155, 380), (205, 377), (224, 393), (238, 413), (224, 440), (216, 459), (186, 463), (169, 446), (161, 416), (153, 396)]
EYE_B = [(311, 379), (350, 372), (400, 377), (455, 392), (440, 409), (425, 433), (402, 453), (360, 461), (331, 449), (319, 421),
         (309, 393)]


def curve(x0, y0, x1, y1, dip, th0, th1):
    u = np.linspace(0, 1, 40)
    cx, cy = x0 + u * (x1 - x0), y0 + u * (y1 - y0) + dip * np.sin(np.pi * u)
    th = th0 + (th1 - th0) * u + 4 * np.sin(np.pi * u)
    return list(zip(cx, cy + th / 2)) + list(zip(cx, cy - th / 2))[::-1]


def lid(shape, lash, wing):
    both = head(*EYE_A) | head(*EYE_B)
    patch = dil(head(*shape), 2) & solid
    clean = ero(L["head"] & skin & (Vv > .92) & ~dil(both, 4) & head((170, 465), (420, 465), (400, 560), (230, 560)), 2)
    a = ndi.gaussian_filter(patch.astype(float), 1)
    base = Image.fromarray(np.dstack([smear(clean, 7), np.clip(a * 255, 0, 255)]).astype(np.uint8), "RGBA")
    s = 4
    big = Image.new("RGBA", (W * s, H * s))
    d = ImageDraw.Draw(big)
    for pts in (lash, wing):
        d.polygon([((x / 1.6 + 50) * s, (y / 1.6 + 100) * s) for x, y in pts], fill=OUT + (255,))
    base.alpha_composite(big.resize((W, H), Image.LANCZOS))
    return base


def halo():
    """The flat lilac ring of the standing model, seen at this view's slant."""
    k = 4
    big = Image.new("RGBA", (W * k, H * k))
    d = ImageDraw.Draw(big)
    cx, cy = 321, 63
    def ring(rx, ry, fill): d.ellipse([(cx - rx) * k, (cy - ry) * k, (cx + rx) * k, (cy + ry) * k], fill=fill)
    ring(156, 34, OUT + (255,))
    ring(151, 29, (190, 134, 232, 255))
    ring(141, 23, (228, 196, 250, 255))
    ring(135, 19, (176, 112, 222, 255))
    ring(128, 15, OUT + (255,))
    ring(123, 10, (0, 0, 0, 0))
    big = big.rotate(-4, center=(cx * k, cy * k), resample=Image.BICUBIC)
    return big.resize((W, H), Image.LANCZOS)


# "lid_L" is the character's left eye after mirroring: the smaller, far one (sheet side A)
imgs = {k: layer(k) for k in ("tails", "leg_far", "leg_near", "torso", "head")}
# the ponytail hangs closer to the body than on the sheet: wider, it would make the app draw the walking figure
# smaller than the standing one, and she would jump in size at every first step
TIE, SWING_IN = (445, 218), 10
pony, rest = (np.array(imgs["tails"]) for _ in range(2))
pony[:, :400, 3] = 0
rest[:, 400:, 3] = 0
tails = Image.fromarray(rest)
tails.alpha_composite(Image.fromarray(pony).rotate(-SWING_IN, center=TIE, resample=Image.BICUBIC))
imgs["tails"] = tails
imgs["lid_L"] = lid(EYE_A, curve(163, 422, 232, 428, 9, 7, 4), [(150, 412), (170, 418), (172, 428), (160, 424)])
imgs["lid_R"] = lid(EYE_B, curve(319, 424, 440, 410, 14, 5, 8), [(434, 408), (458, 397), (446, 415), (434, 416)])
imgs["halo"] = halo()
stack = ["tails", "leg_far", "leg_near", "torso", "head", "lid_L", "lid_R", "halo"]
flip = Image.Transpose.FLIP_LEFT_RIGHT
imgs = {k: v.transpose(flip) for k, v in imgs.items()}


def data(i):
    s = io.BytesIO()
    i.save(s, "PNG")
    return s.getvalue()


comp = Image.new("RGBA", (W, H))
for k in stack:
    if not k.startswith("lid"):
        comp.alpha_composite(imgs[k])
xml = "".join(f'<layer name="{k}" src="data/{k}.png" x="0" y="0" opacity="1" visibility="visible"/>' for k in reversed(stack))
with zipfile.ZipFile(D + "nyx_walk.ora", "w") as z:
    z.writestr("mimetype", "image/openraster", compress_type=zipfile.ZIP_STORED)
    for k in stack:
        z.writestr(f"data/{k}.png", data(imgs[k]))
    z.writestr("stack.xml", f'<?xml version="1.0"?><image w="{W}" h="{H}" version="0.0.1"><stack>{xml}</stack></image>')
    z.writestr("mergedimage.png", data(comp))
    t = comp.copy()
    t.thumbnail((256, 256))
    z.writestr("Thumbnails/thumbnail.png", data(t))

# checks: composite | eyes closed | legs swung apart (a preview of the rig, to find holes), then every layer
GREEN = (70, 120, 70, 255)


def over(images):
    a = Image.new("RGBA", (W, H), GREEN)
    for i in images:
        a.alpha_composite(i)
    return a.convert("RGB")


def swung(k, deg, hip):  # hip is in unmirrored crop pixels; positive degrees move the foot to the left on screen
    return imgs[k].rotate(-deg, center=(W - hip[0], hip[1]), resample=Image.BICUBIC)


HIP_FAR, HIP_NEAR = (221, 892), (328, 892)
views = [over([imgs[k] for k in stack if not k.startswith("lid")]), over([imgs[k] for k in stack])]
for deg in (14, -14):
    views.append(over([imgs["tails"], swung("leg_far", -deg, HIP_FAR), swung("leg_near", deg, HIP_NEAR), imgs["torso"], imgs["head"],
                       imgs["halo"]]))
sheet = Image.new("RGB", (W * 4, H))
for i, p in enumerate(views):
    sheet.paste(p, (W * i, 0))
sheet.save(D + "_walk_check.png")
ex = Image.new("RGB", (W * 5, H))
for i, k in enumerate(stack[:5]):
    ex.paste(over([imgs[k]]), (W * i, 0))
ex.save(D + "_walk_layers.png")
print(W, H, {k: int(v.sum()) for k, v in L.items()}, "hips (mirrored)", [(W - x, y) for x, y in (HIP_FAR, HIP_NEAR)])
