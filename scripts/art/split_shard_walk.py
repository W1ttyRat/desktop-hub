"""Split the 3/4 view of Shard (art-src/ai/shard-sheet-v2.jpg) into layers for the walking Live2D model and write
shard_walk.ora. The figure turns to the left on the sheet; every layer is mirrored on save so the model walks right
(`facing = 1`). Polygons are in the pixels of gridded zooms of the unmirrored crop: legs(), neck() and eyes()."""
import io, zipfile
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

D = "art-src/shard-layers/"
X0, Y0, X1, Y1 = 1665, 0, 2385, 1536
src = np.asarray(Image.open("art-src/ai/shard-sheet-v2.jpg").convert("RGB").crop((X0, Y0, X1, Y1))).copy()
H, W = src.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]


def poly(pts, k, ox, oy):
    s = 4  # supersample for clean edges
    mk = Image.new("L", (W * s, H * s), 0)
    ImageDraw.Draw(mk).polygon([((x / k + ox) * s, (y / k + oy) * s) for x, y in pts], fill=255)
    return np.asarray(mk.resize((W, H), Image.BOX)) > 127


def legs(*p): return poly(p, 2, 140, 880)
def neck(*p): return poly(p, 2, 100, 460)
def eyes(*p): return poly(p, 3, 190, 370)
def dil(m, n): return ndi.binary_dilation(m, iterations=n)


# glitch bars across an outline: rebuild each row from the clean row just above or below, shifted along the outline
HAIR_EDGE = [(562, 250), (580, 265), (592, 282), (602, 300), (614, 322), (620, 345), (624, 365), (626, 380), (625, 400), (621, 425)]
ARM_EDGE = [(519, 698), (525, 712), (530, 730), (535, 745), (541, 766)]
clean_src = src.copy()
for (x0, y0, x1, y1), edge in (((558, 271, 640, 290), HAIR_EDGE), ((582, 373, 674, 392), HAIR_EDGE),
                               ((498, 708, 548, 742), ARM_EDGE), ((512, 746, 534, 764), ARM_EDGE)):
    ys, xs = [y for _, y in edge], [x for x, _ in edge]
    for y in range(y0, y1):
        ref = y0 - 2 if y < (y0 + y1) // 2 else y1 + 1
        shift = int(round(np.interp(y, ys, xs) - np.interp(ref, ys, xs)))
        src[y, x0:x1] = clean_src[ref, np.clip(np.arange(x0, x1) - shift, 0, W - 1)]

# mint / cyan glitch squares on the body: repaint from their surroundings
SPECKS = [(210, 880, 250, 922), (605, 1000, 655, 1032), (590, 1112, 636, 1140), (668, 1405, 712, 1430), (520, 1370, 560, 1410),
          (545, 1300, 560, 1312), (525, 255, 565, 280), (555, 320, 595, 340)]
hs = cv2.cvtColor(src, cv2.COLOR_RGB2HSV)
mint = (hs[..., 0] > 62) & (hs[..., 0] < 96) & (hs[..., 1] > 30) & (hs[..., 2] > 150)
zone = np.zeros((H, W), bool)
for a, b, c, d in SPECKS:
    zone[b:d, a:c] = True
src = cv2.inpaint(src, dil(mint & zone, 2).astype(np.uint8), 4, cv2.INPAINT_TELEA)

# magenta key (same as split_shard.py): saturated background, then a soft ramp only close to it
f = src.astype(np.float32)
m = np.minimum(f[..., 0], f[..., 2]) - f[..., 1]
bg = (m > 165) & (f[..., 0] > 190)
bg = ndi.binary_propagation(bg, mask=bg | ((m > 45) & (f[..., 0] > 140) & (f[..., 2] > 195)))
near_bg = dil(bg, 3)
alpha = np.where(near_bg, 1 - np.clip((m - 40) / 90, 0, 1), 1.0)
solid = alpha > 0.5
lab, n = ndi.label(ndi.binary_opening(solid, iterations=1))
solid &= dil(lab == 1 + np.argmax(ndi.sum(np.ones_like(lab), lab, range(1, n + 1))), 1)
alpha = np.where(solid, alpha, 0)
spill = near_bg & solid & (m > 0)
f[..., 0] = np.where(spill, np.minimum(f[..., 0], f[..., 1] + 25), f[..., 0])
rgb = np.clip(f, 0, 255).astype(np.uint8).astype(np.float32)
hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
Hh, Ss, Vv = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
skin = (Vv > 0.62) & (Ss < 0.36) & (Hh > 220) & (Hh < 330)
dark = Vv < 0.42
cyan = (Hh > 170) & (Hh < 215) & (Ss > 0.3) & (Vv > 0.55)

# --- legs: visible outline (with boots). "far" is the sheet's left leg (higher foot), "near" the right one ---
FAR = [(322, 150), (360, 190), (420, 255), (490, 290), (497, 330), (485, 420), (465, 520), (475, 590), (495, 660), (500, 718),
       (537, 732), (527, 820), (512, 900), (506, 1005), (516, 1095), (508, 1132), (400, 1158), (280, 1178), (190, 1176),
       (156, 1160), (158, 1128), (172, 1092), (240, 1046), (300, 1000), (320, 962), (312, 870), (298, 800), (294, 745),
       (338, 726), (318, 620), (298, 515), (283, 400), (272, 262), (290, 215)]
NEAR = [(488, 282), (540, 210), (590, 150), (640, 215), (700, 320), (738, 378), (732, 480), (737, 580), (762, 640), (786, 700),
        (795, 722), (832, 736), (834, 780), (826, 900), (822, 1000), (834, 1140), (832, 1182), (782, 1220), (690, 1238),
        (610, 1230), (575, 1204), (568, 1160), (592, 1108), (628, 1040), (634, 960), (608, 870), (588, 790), (580, 752),
        (622, 732), (603, 640), (558, 540), (523, 430), (493, 320)]
# thighs continued up under the leotard and coat, so a swinging leg shows no hole at the hip
FAR_HIP = [(322, 160), (332, 60), (390, 20), (470, 40), (530, 170), (497, 292), (420, 260), (355, 200)]
NEAR_HIP = [(488, 285), (470, 160), (530, 60), (630, 50), (710, 130), (750, 270), (742, 385), (640, 215), (590, 150), (540, 210)]
# coat lining behind the legs
LINING = [(250, 200), (660, 180), (805, 500), (742, 494), (640, 470), (535, 486), (482, 492), (465, 540), (300, 514), (186, 580)]

# between the coat tails and below the leotard: whatever is not leg here is the lining's edge and belongs behind
BETWEEN = [(250, 305), (470, 305), (505, 300), (562, 205), (588, 175), (632, 235), (732, 388), (788, 500), (795, 640),
           (200, 640), (192, 576), (214, 515), (250, 390)]

# --- head: above the chin line; the long front lock hangs lower, on the left ---
CHIN = [(262, 190), (270, 215), (302, 265), (352, 314), (422, 355), (482, 370), (562, 355), (642, 330), (722, 295), (782, 255),
        (850, 190), (905, 200), (962, 170), (1040, 90)]
head_zone = neck(*CHIN, (1240, -60), (1240, -960), (-200, -960), (-200, -60), (-200, 640), (262, 640))
lock = (xx < 262) & (yy < 800) & (yy >= 560) & (cyan | (dil(cyan, 5) & (dark | (Vv > .8) & (Ss > .15)) & ~skin))

rem = solid.copy()
L = {}


def take(name, mask):
    global rem
    L[name] = rem & mask
    rem = rem & ~mask


take("head", head_zone | lock)
take("leg_near", legs(*NEAR))
take("leg_far", legs(*FAR))
take("coat_back", legs(*LINING) & (Hh > 260) & (Hh < 335) & (Ss > .45) & (yy > 940))
L["coat_back"] |= rem & legs(*BETWEEN)
rem &= ~L["coat_back"]
L["coat_back"] &= dil(legs(*LINING), 6)  # the stance outlines of the legs hang below it: drop them
L["torso"] = rem.copy()
rem[:] = False
# outlines the polygons left behind are thin: give them to the leg or the head they belong to
thin = L["torso"] & ~ndi.binary_opening(L["torso"], iterations=4)
for k, reach, area in (("leg_near", 9, yy > 1010), ("leg_far", 9, yy > 1010), ("head", 9, yy < 700)):
    got = thin & area & dil(L[k], reach)
    L[k] |= got
    L["torso"] &= ~got
    thin &= ~got

# whatever is still thin down there is a leftover dash that would stay behind when the legs swing
L["torso"] &= (yy < 1050) | dil(ndi.binary_opening(L["torso"], iterations=4), 5)

# slivers cut off by the polygons belong to whatever they touch
lab, n = ndi.label(L["torso"])
if n > 1:
    sizes = ndi.sum(np.ones_like(lab), lab, range(1, n + 1))
    for i, size in enumerate(sizes):
        if size < 400:
            bit = lab == i + 1
            ring = dil(bit, 2) & ~bit
            owner = max(("head", "leg_near", "leg_far", "coat_back"), key=lambda k: (ring & L[k]).sum())
            if (ring & L[owner]).sum():
                L[owner] |= bit
                L["torso"] &= ~bit


def smear(valid, sigma=4):
    idx = ndi.distance_transform_edt(~valid, return_indices=True)[1]
    c = rgb[idx[0], idx[1]]
    return np.stack([ndi.gaussian_filter(c[..., i], sigma) for i in range(3)], -1)


def med(mask): return tuple(int(v) for v in np.median(rgb[mask & solid & ~dark], axis=0))


OUT = (10, 12, 48)  # outline colour
fills = {k: [] for k in L}
for leg, hip in (("leg_far", FAR_HIP), ("leg_near", NEAR_HIP)):
    area = legs(*hip) & ~L[leg]
    thigh = ndi.binary_erosion(L[leg] & skin & (yy < 1150), iterations=3)
    fills[leg].append((area & ~ndi.binary_erosion(area | L[leg], iterations=4), OUT))
    fills[leg].append((area, smear(thigh, 6)))
fills["coat_back"].append((legs(*LINING), med(L["coat_back"] & (Hh > 260) & (Hh < 335) & (Ss > .45))))
fills["torso"].append((neck((560, 250), (730, 230), (730, 345), (570, 400)), med(L["torso"] & skin & (yy < 800) & (xx > 380) & (xx < 470))))


def layer(name):
    body = L[name]
    if name in ("leg_far", "leg_near"):
        body = body | (dil(body, 2) & solid & dark & (yy > 1130))  # below the coat the shared outline moves with the leg
    soft = np.clip(ndi.gaussian_filter(body.astype(float), 0.6) * 2 - 0.4, 0, 1) * body
    o = np.dstack([rgb, np.minimum(alpha, soft) * 255])
    done = body
    for fm, c in fills.get(name, []):
        k = fm & ~done
        o[k, :3] = c[k] if isinstance(c, np.ndarray) else c
        o[k, 3] = ndi.gaussian_filter((fm | done).astype(float), 0.6)[k] * 255
        done = done | fm
    inner = body & ndi.binary_erosion(done, iterations=1)
    o[inner, 3] = alpha[inner] * 255
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), "RGBA")


# --- closed eyes: a skin patch over the open eye plus a thick lash curve; shown when Eye Open is 0 ---
EYE_A = [(28, 186), (90, 212), (150, 198), (232, 214), (292, 278), (320, 330), (332, 412), (328, 466), (302, 490), (240, 502),
         (170, 486), (132, 484), (136, 450), (122, 390), (104, 300), (60, 240)]
EYE_B = [(504, 418), (518, 338), (558, 262), (640, 212), (752, 196), (880, 218), (992, 188), (998, 216), (932, 272), (902, 342),
         (862, 422), (832, 452), (868, 486), (780, 486), (700, 502), (558, 488), (512, 446)]


def curve(x0, y0, x1, y1, dip, th0, th1):
    u = np.linspace(0, 1, 40)
    cx, cy = x0 + u * (x1 - x0), y0 + u * (y1 - y0) + dip * np.sin(np.pi * u)
    th = th0 + (th1 - th0) * u + 8 * np.sin(np.pi * u)
    return list(zip(cx, cy + th / 2)) + list(zip(cx, cy - th / 2))[::-1]


SKIN_SIDE = [(100, 0), (1100, 0), (1100, 700), (140, 700), (136, 450), (128, 300), (110, 200)]


def lid(shape, lash, wing):
    patch = dil(eyes(*shape), 3) & solid & eyes(*SKIN_SIDE)
    clean = ndi.binary_erosion(L["head"] & skin & (Vv > .88) & (Ss < .16) & ~dil(eyes(*EYE_A) | eyes(*EYE_B), 4), iterations=2)
    a = ndi.gaussian_filter(patch.astype(float), 1.2)
    base = Image.fromarray(np.dstack([smear(clean, 9), np.clip(a * 255, 0, 255)]).astype(np.uint8), "RGBA")
    s = 4
    big = Image.new("RGBA", (W * s, H * s))
    d = ImageDraw.Draw(big)
    for pts in (lash, wing):
        d.polygon([((x / 3 + 190) * s, (y / 3 + 370) * s) for x, y in pts], fill=OUT + (255,))
    base.alpha_composite(big.resize((W, H), Image.LANCZOS))
    return base


# "lid_L" is the character's left eye after mirroring: the smaller, far one (sheet side A)
imgs = {k: layer(k) for k in ("coat_back", "leg_far", "leg_near", "torso", "head")}
imgs["lid_L"] = lid(EYE_A, curve(108, 396, 326, 420, 52, 18, 5), [(60, 372), (116, 386), (146, 424), (108, 416)])
imgs["lid_R"] = lid(EYE_B, curve(520, 424, 868, 396, 58, 5, 20), [(852, 386), (948, 358), (902, 418), (860, 424)])
stack = ["coat_back", "leg_far", "leg_near", "torso", "head", "lid_L", "lid_R"]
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
with zipfile.ZipFile(D + "shard_walk.ora", "w") as z:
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


HIP_FAR, HIP_NEAR = (345, 945), (440, 945)
views = [over([imgs[k] for k in stack[:5]]), over([imgs[k] for k in stack])]
for deg in (16, -16):
    views.append(over([imgs["coat_back"], swung("leg_far", -deg, HIP_FAR), swung("leg_near", deg, HIP_NEAR), imgs["torso"], imgs["head"]]))
sheet = Image.new("RGB", (W * 4, H))
for i, p in enumerate(views):
    sheet.paste(p, (W * i, 0))
sheet.save(D + "_walk_check.png")
ex = Image.new("RGB", (W * 5, H))
for i, k in enumerate(stack[:5]):
    ex.paste(over([imgs[k]]), (W * i, 0))
ex.save(D + "_walk_layers.png")
print(W, H, {k: int(v.sum()) for k, v in L.items()})
