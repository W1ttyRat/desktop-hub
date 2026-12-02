"""Split the 3/4 view of Volt (art-src/ai/volt-sheet-d.jpg) into layers for the walking Live2D model and write
volt_walk.ora. The figure turns to the left on the sheet; every layer is mirrored on save so the model walks right
(`facing = 1`). Polygons are in the pixels of gridded zooms of the unmirrored crop: head(), mid(), hem() and eyes()."""
import io, zipfile
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

D = "art-src/volt-layers/"
X0, Y0, X1, Y1 = 1760, 0, 2400, 1536
src = np.asarray(Image.open("art-src/ai/volt-sheet-d.jpg").convert("RGB").crop((X0, Y0, X1, Y1))).copy()
H, W = src.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]


def poly(pts, k=1, ox=0, oy=0):
    s = 4  # supersample for clean edges
    mk = Image.new("L", (W * s, H * s), 0)
    ImageDraw.Draw(mk).polygon([((x / k + ox) * s, (y / k + oy) * s) for x, y in pts], fill=255)
    return np.asarray(mk.resize((W, H), Image.BOX)) > 127


def head(*p): return poly(p, 3, 100, 50)
def mid(*p): return poly(p, 2, 20, 330)
def hem(*p): return poly(p, 3, 30, 780)
def eyes(*p): return poly(p, 8, 160, 205)
def bb(x0, y0, x1, y1): return (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)
def dil(m, n): return ndi.binary_dilation(m, iterations=n)


# magenta key (same as split_volt_v2.py); the glow around the ribbons is a pale magenta and goes too
f = src.astype(np.float32)
m = np.minimum(f[..., 0], f[..., 2]) - f[..., 1]
bg = (m > 150) & (f[..., 0] > 180)
rib_zone = bb(105, 280, 220, 400) | bb(310, 265, 475, 400)
pale = rib_zone & (m > 18) & (f.max(-1) > 130)
bg = ndi.binary_propagation(bg, mask=bg | (m > 55) | pale) | (pale & (m > 30))
near_bg = dil(bg, 2)
alpha = np.where(bg, 0, np.where(near_bg, 1 - np.clip((m - 20) / 60, 0, 1), 1.0))
solid = alpha > 0.5
lab, n = ndi.label(solid)
solid &= lab == 1 + np.argmax(ndi.sum(np.ones_like(lab), lab, range(1, n + 1)))
alpha = np.where(solid, alpha, 0)
spill = near_bg & solid & (m > 0)
for c in (0, 2): f[..., c] = np.where(spill, np.minimum(f[..., c], f[..., 1] + 12), f[..., c])
rgb = np.clip(f, 0, 255).astype(np.uint8).astype(np.float32)
hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
Hh, Ss, Vv = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
skin = ((Hh < 42) | (Hh > 335)) & (Vv > 0.72) & (Ss < 0.5) & (f[..., 0] - f[..., 2] > 8)
teal = (Hh > 130) & (Hh < 205) & (Ss > 0.22) & (Vv > 0.42)
dark = Vv < 0.42

# --- head: hair, face and both ribbons; below the knots the hair belongs to the pigtails ---
HEAD = head((0, -150), (1020, -150), (1020, 690), (850, 725), (800, 745), (750, 760), (720, 770), (690, 780), (662, 800),
            (625, 880), (560, 930), (515, 952), (530, 900), (560, 850), (505, 865), (430, 890), (390, 875), (335, 850),
            (300, 825), (262, 790), (262, 850), (278, 900), (265, 955), (230, 930), (195, 880), (170, 830), (150, 750),
            (135, 640), (60, 640), (0, 640))
RIB_L = head((100, 770), (350, 770), (350, 890), (262, 945), (240, 978), (190, 1020), (100, 1020))
RIB_R = head((690, 690), (1040, 690), (1040, 985), (880, 975), (832, 890), (762, 938), (715, 925), (698, 878))
ribbons = (RIB_L | RIB_R) & teal
ribbons |= dil(ribbons, 3) & (RIB_L | RIB_R) & ((Vv < 0.5) | teal | (Hh > 120) & (Hh < 220))

# --- body: jacket, sleeves, hands and skirt; whatever else is above the hem is pigtail ---
JACKET = mid((320, 80), (262, 200), (215, 300), (160, 420), (112, 560), (76, 700), (62, 770), (68, 845), (62, 888), (100, 915),
             (75, 950), (40, 1010), (40, 1100), (300, 1140), (975, 1100), (965, 1000), (945, 955), (950, 905), (938, 870),
             (956, 815), (945, 750), (920, 690), (915, 640), (875, 600), (858, 560), (866, 495), (865, 450), (838, 355),
             (808, 300), (796, 250), (766, 200), (748, 150), (752, 100), (702, 40), (590, 10), (450, 40))
HEM = [(160, 275), (205, 325), (298, 356), (300, 376), (440, 396), (445, 416), (622, 421), (630, 437), (725, 429), (795, 421),
       (800, 433), (968, 386), (974, 399), (1100, 339), (1192, 290)]
SKIRT = hem((230, 0), (230, 60), (165, 262), *HEM, (1132, 100), (1110, 0))
HANDS = bb(36, 780, 100, 890) | bb(425, 785, 508, 902)
below = hem(*HEM, (1192, 3000), (160, 3000))  # everything under the hem is leg
BODY = (JACKET | SKIRT | HANDS) & ~below

rem = solid.copy()
L = {}


def take(name, mask):
    global rem
    L[name] = rem & mask
    rem = rem & ~mask


take("head", HEAD | ribbons)
legs_all = rem & below & (yy > 870)
lab, n = ndi.label(legs_all)
big = sorted(range(1, n + 1), key=lambda i: -(lab == i).sum())[:2]
a, c = sorted(big, key=lambda i: xx[lab == i].mean())
take("leg_far", lab == a)   # sheet's left leg (higher foot)
take("leg_near", lab == c)
take("torso", BODY | (below & (yy > 870)))
take("tails", yy < 800)
L["torso"] |= rem
rem[:] = False

# the hem's outline belongs to the skirt: left on a leg it shows as a loose line when the leg swings
for k in ("leg_far", "leg_near"):
    line = L[k] & (Vv < 0.72) & dil(BODY, 7)
    L[k] &= ~line
    L["torso"] |= line

# loose ticks of that line hanging under the skirt
L["torso"] &= (yy < 870) | dil(ndi.binary_opening(L["torso"], iterations=2), 2)

# slivers cut off by the polygons belong to whatever they touch
NAMES = ("head", "torso", "tails", "leg_far", "leg_near")
for name in ("torso", "tails", "head"):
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

# --- tails: one layer per pigtail (cut at the gap between them) ---
tx = xx[L["tails"]]
lab_t, n_t = ndi.label(L["tails"])
cen = sorted(range(1, n_t + 1), key=lambda i: -(lab_t == i).sum())[:2]
cen = sorted(cen, key=lambda i: xx[lab_t == i].mean())
if len(cen) < 2:                              # tails touch: split at the mean x
    L["tail_a"] = L["tails"] & (xx < tx.mean())
else:
    L["tail_a"] = np.isin(lab_t, [i for i in range(1, n_t + 1) if i != cen[1]]) & (xx < (xx[lab_t == cen[0]].mean() + xx[lab_t == cen[1]].mean()) / 2)
L["tail_b"] = L["tails"] & ~L["tail_a"]       # crop-left tail is "a"; after the mirror it is the screen-right one

# --- arms: forearm (elbow cut, 20 px overlap) and hand (cuff edge) on each side; cut lines read off a gridded 2x crop ---
CUT = {"far": lambda x: 780 + (x - 50) * 0.25, "near": lambda x: 800 + (x - 440) * 0.1}    # cuff bottom edge, crop px
ELB = {"far": 650, "near": 645}
SLEEVE = {"far": poly([(42, 600), (152, 600), (152, 830), (42, 830)]), "near": poly([(412, 600), (512, 600), (512, 830), (412, 830)])}
for k, hb in (("far", bb(36, 770, 110, 895)), ("near", bb(420, 770, 512, 905))):
    cut = CUT[k](xx.astype(np.float32))
    hand = hb & L["torso"] & (yy > cut + 1)
    fore = SLEEVE[k] & L["torso"] & (yy > ELB[k]) & ~hand
    L["hand_" + k], L["forearm_" + k] = hand, fore
    L["torso"] &= ~(hand | fore)
OVER = {k: SLEEVE[k] & (yy > ELB[k] - 20) & (yy <= ELB[k]) for k in ("far", "near")}


def smear(valid, sigma=4):
    idx = ndi.distance_transform_edt(~valid, return_indices=True)[1]
    col = rgb[idx[0], idx[1]]
    return np.stack([ndi.gaussian_filter(col[..., i], sigma) for i in range(3)], -1)


OUT = (40, 22, 26)  # outline colour
# thighs continued up under the skirt, so a swinging leg shows no hole at the hem
FAR_HIP = poly([(141, 914), (146, 860), (166, 812), (222, 802), (252, 855), (252, 935), (200, 928)])
NEAR_HIP = poly([(271, 932), (261, 862), (284, 802), (345, 798), (376, 850), (386, 902), (330, 925)])
fills = {k: [] for k in L}
for leg, hip in (("leg_far", FAR_HIP), ("leg_near", NEAR_HIP)):
    area = hip & ~L[leg]
    thigh = ndi.binary_erosion(L[leg] & skin & (yy < 1060), iterations=4)
    fills[leg].append((area & ~ndi.binary_erosion(area | L[leg], iterations=3), OUT))
    fills[leg].append((area, smear(thigh, 6)))
# pigtails continued under the jacket and the head, so breathing and head tilt show no gap
hair = ndi.binary_erosion(L["tails"] & ~teal & (Vv > 0.25) & (Vv < 0.5), iterations=2)
for t in ("tail_a", "tail_b"):
    under = dil(L[t], 18) & (L["torso"] | L["head"] | L["forearm_far"] | L["forearm_near"]) & (yy > 300)
    fills[t].append((under, smear(hair, 4)))
# jacket under the sleeves' lower halves, and skin under each cuff (the hand's wrist runs 12 px up under it)
jcore = ndi.binary_erosion(L["torso"], iterations=7) & (Vv > .25) & (Vv < .48) & ~teal
jflat = 0.6 * np.median(rgb[jcore], axis=0) + 0.4 * smear(jcore, 14)
for k in ("far", "near"):
    fills["torso"].append((L["forearm_" + k], jflat))
    hs = ndi.binary_erosion(L["hand_" + k] & skin, iterations=2)
    cols = hs.any(0)
    cy = CUT[k](xx.astype(np.float32))
    wr = (yy >= cy - 12) & (yy <= cy + 2) & ndi.binary_dilation(cols, iterations=1)[None, :] & ndi.binary_erosion(L["forearm_" + k], iterations=2)
    fills["hand_" + k].append((wr, smear(hs, 4)))
# neck continued up under the chin
neck_skin = L["torso"] & skin & bb(215, 320, 290, 400)
fills["torso"].append((head((390, 800), (545, 770), (575, 880), (480, 965), (425, 955), (405, 880)) & L["head"], smear(neck_skin, 4)))


def layer(name):
    body = L[name]
    if name in ("leg_far", "leg_near", "tail_a", "tail_b"):  # the shared outline stays with the moving part too
        grow = dil(body, 2) & solid & dark
        body = body | (grow if name.startswith("tail") else grow & ~dil(BODY, 8))
    if name.startswith("forearm"):
        body = body | OVER[name[8:]] & L["torso"]            # elbow overlap: real art on both layers
    soft = np.clip(ndi.gaussian_filter(body.astype(float), 0.6) * 2 - 0.4, 0, 1) * body
    o = np.dstack([rgb, np.minimum(alpha, soft) * 255])
    done = body
    for fm, col in fills.get(name, []):
        k = fm & ~done
        o[k, :3] = col[k] if isinstance(col, np.ndarray) else col
        o[k, 3] = ndi.gaussian_filter((fm | done).astype(float), 0.6)[k] * 255
        done = done | fm
    inner = body & ndi.binary_erosion(done, iterations=1)
    o[inner, 3] = alpha[inner] * 255
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), "RGBA")


# --- closed eyes: a skin patch over the open eye plus a thick lash curve; shown when Eye Open is 0 ---
EYE_A = [(72, 300), (90, 250), (130, 218), (200, 198), (262, 212), (318, 250), (356, 300), (368, 330), (342, 340), (342, 405),
         (322, 478), (202, 486), (146, 448), (104, 385), (72, 335)]
EYE_B = [(688, 295), (716, 238), (772, 195), (850, 168), (950, 166), (996, 200), (1076, 245), (1150, 286), (1086, 345),
         (1036, 398), (982, 448), (962, 458), (805, 455), (772, 425), (745, 345), (734, 292)]


def curve(x0, y0, x1, y1, dip, th0, th1):
    u = np.linspace(0, 1, 40)
    cx, cy = x0 + u * (x1 - x0), y0 + u * (y1 - y0) + dip * np.sin(np.pi * u)
    th = th0 + (th1 - th0) * u + 12 * np.sin(np.pi * u)
    return list(zip(cx, cy + th / 2)) + list(zip(cx, cy - th / 2))[::-1]


def lid(shape, lash, wing):
    both = eyes(*EYE_A) | eyes(*EYE_B)
    patch = dil(eyes(*shape), 2) & solid
    clean = ndi.binary_erosion(L["head"] & skin & (Vv > .9) & ~dil(both, 4) & bb(150, 195, 300, 300), iterations=2)
    a = ndi.gaussian_filter(patch.astype(float), 1)
    base = Image.fromarray(np.dstack([smear(clean, 7), np.clip(a * 255, 0, 255)]).astype(np.uint8), "RGBA")
    s = 4
    big = Image.new("RGBA", (W * s, H * s))
    d = ImageDraw.Draw(big)
    for pts in (lash, wing):
        d.polygon([((x / 8 + 160) * s, (y / 8 + 205) * s) for x, y in pts], fill=OUT + (255,))
    base.alpha_composite(big.resize((W, H), Image.LANCZOS))
    return base


# "lid_L" is the character's left eye after mirroring: the smaller, far one (sheet side A)
imgs = {k: layer(k) for k in ("tail_a", "tail_b", "leg_far", "leg_near", "torso", "forearm_far", "forearm_near", "hand_far", "hand_near", "head")}
imgs["lid_L"] = lid(EYE_A, curve(88, 352, 340, 366, 62, 34, 14), [(76, 322), (104, 342), (122, 386), (88, 366)])
imgs["lid_R"] = lid(EYE_B, curve(756, 352, 1100, 316, 76, 14, 38), [(1092, 296), (1142, 280), (1108, 332), (1080, 336)])
stack = ["tail_a", "tail_b", "leg_far", "leg_near", "hand_far", "hand_near", "torso", "forearm_far", "forearm_near", "head", "lid_L", "lid_R"]
BASE = stack[:-2]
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
with zipfile.ZipFile(D + "volt_walk.ora", "w") as z:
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


HIP_FAR, HIP_NEAR = (196, 838), (316, 834)
views = [over([imgs[k] for k in BASE]), over([imgs[k] for k in stack])]
for deg in (16, -16):
    views.append(over([imgs["tail_a"], imgs["tail_b"], swung("leg_far", -deg, HIP_FAR), swung("leg_near", deg, HIP_NEAR), imgs["hand_far"], imgs["hand_near"], imgs["torso"], imgs["forearm_far"], imgs["forearm_near"], imgs["head"]]))
sheet = Image.new("RGB", (W * 4, H))
for i, p in enumerate(views):
    sheet.paste(p, (W * i, 0))
sheet.save(D + "_walk_check.png")
ex = Image.new("RGB", (W * len(BASE), H))
for i, k in enumerate(BASE):
    ex.paste(over([imgs[k]]), (W * i, 0))
ex.save(D + "_walk_layers.png")
print(W, H, {k: int(v.sum()) for k, v in L.items()}, "hips (mirrored)", [(W - x, y) for x, y in (HIP_FAR, HIP_NEAR)])
