"""Split the seated front view of Nyx (art-src/ai/nyx-ai-perch-live2d.jpg, green background) into layers for the seated
Live2D model and write nyx_sit.ora. The drawn ledge is erased, the twin tails are rebuilt where it covered them, the legs
are foreshortened and the flat halo of split_nyx.py is drawn. All coordinates are sheet px; most shapes are traced on the
image's left half and mirrored about AXIS. "L" in layer names is the image's left, as in split_nyx.py."""
import io, zipfile
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

D = "art-src/nyx-layers/"
im = Image.open("art-src/ai/nyx-ai-perch-live2d.jpg").convert("RGB")
X0, Y0, X1, Y1 = 90, -110, 1700, 2350  # the standing split's work area: same scale and halo room
AXIS = 889
GREEN_KEY = im.getpixel((5, 5))
canvas = Image.new("RGB", (X1 - X0, Y1 - Y0), GREEN_KEY)
canvas.paste(im, (-X0, -Y0))
src = np.asarray(canvas).copy()
H, W = src.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]
sx, sy = xx + X0, yy + Y0  # sheet px


def poly(pts):
    mk = Image.new("L", (W * 4, H * 4), 0)
    ImageDraw.Draw(mk).polygon([((x - X0) * 4, (y - Y0) * 4) for x, y in pts], fill=255)
    return np.asarray(mk.resize((W, H), Image.BOX)) > 127


def mir(p): return [(2 * AXIS - x, y) for x, y in p]
def both(left): return left + mir(left)[::-1]
def dil(m, n): return ndi.binary_dilation(m, iterations=n)
def ero(m, n): return ndi.binary_erosion(m, iterations=n)
SIDES = (("L", lambda p: p), ("R", mir))

# --- outlines (image-left half, top to bottom) ---
HEAD = [(889, 56), (800, 64), (736, 90), (695, 126), (657, 184), (636, 256), (628, 320), (622, 380), (615, 470), (616, 505), (626, 534), (633, 578),
        (639, 630), (653, 660), (672, 700), (690, 719), (718, 712), (748, 746), (775, 766), (762, 735), (753, 700), (738, 643), (722, 597),
        (742, 624), (787, 652), (845, 670), (889, 677)]
# neck, collar, sleeve, hand, sleeve bottom, skirt-side edge of the sleeve, jacket flap
TORSO = [(889, 625), (840, 650), (836, 683), (798, 710), (762, 730), (715, 745), (694, 772), (672, 815), (634, 925), (598, 975), (583, 1004), (547, 1067),
         (489, 1150), (440, 1225), (401, 1275), (409, 1302), (436, 1348), (419, 1390), (389, 1444), (396, 1455), (416, 1450), (442, 1434), (449, 1442),
         (461, 1441), (478, 1423), (486, 1405), (505, 1420), (529, 1437), (555, 1445), (590, 1446), (600, 1441), (591, 1431), (607, 1388),
         (630, 1325), (638, 1301), (627, 1293), (634, 1290), (686, 1324), (743, 1343), (754, 1315), (795, 1215), (800, 1225)]
HEM = [(592, 1437), (630, 1442), (668, 1436), (673, 1425), (705, 1409), (747, 1399), (805, 1406), (836, 1414), (841, 1424), (870, 1432), (889, 1434)]
LEG = [(668, 1405), (668, 1425), (663, 1437), (672, 1475), (679, 1505), (682, 1522), (692, 1580), (716, 1700), (697, 1800), (696, 1850), (698, 1900),
       (731, 2050), (733, 2080), (731, 2110), (728, 2150), (714, 2180), (712, 2230), (714, 2297), (737, 2320), (789, 2328), (842, 2320), (866, 2297),
       (866, 2230), (854, 2200), (859, 2170), (843, 2148), (836, 2110), (829, 2050), (822, 2000), (829, 1910), (836, 1830), (841, 1750), (854, 1690),
       (865, 1550), (868, 1450), (867, 1410), (860, 1380), (700, 1380)]

# the left half ends at the left flap; the right flap is wider (the jacket wraps over), then the right sleeve mirrors the left
right_from = TORSO.index((627, 1293))
torso_shape = (TORSO[:-1] + [(804, 1364), (867, 1368), (960, 1360), (1050, 1344), (1146, 1297)]
               + mir(TORSO[:right_from + 1])[::-1])
leg_masks = {s: poly(tr(LEG)) for s, tr in SIDES}
torso_mask = poly(torso_shape)
skirt_mask = poly([(560, 1180), (1218, 1180)] + mir(HEM)[:-1] + HEM[::-1] + [(588, 1431), (606, 1386)])

# --- erase the ledge and rebuild the twin tails behind it ---
LEDGE_TOP, LEDGE_BOT = 1393, 1523
band = (sy >= LEDGE_TOP) & (sy <= LEDGE_BOT)
keep = leg_masks["L"] | leg_masks["R"] | torso_mask | skirt_mask
src[band & ~keep] = GREEN_KEY
orig = np.asarray(canvas).astype(np.float32)


def tail_strip(side):
    """Rows hidden by the ledge, blended from the clean row above and below. Both rows are cut at the same marks (outer
    edge, the gap to the loose outer strand, inner edge) and each piece is stretched to its width in between."""
    top_row, bot_row = LEDGE_TOP - 3, LEDGE_BOT + 4
    # (outer edge, gap start, gap end, inner edge); above the ledge the gap is closed and the inner edge is under the sleeve
    top, bot = {"L": ((153, 172, 172, 446), (121, 175, 182, 442)), "R": ((1669, 1648, 1648, 1342), (1696, 1642, 1623, 1349))}[side]

    def sample(ry, a, b_, t):
        c = a + (b_ - a) * t - X0
        lo = np.floor(c).astype(int)
        w = (c - lo)[:, None]
        return orig[ry - Y0, lo] * (1 - w) + orig[ry - Y0, lo + 1] * w

    for y in range(LEDGE_TOP, LEDGE_BOT + 1):
        u = (y - top_row) / (bot_row - top_row)
        mark = [(1 - u) * p + u * q for p, q in zip(top, bot)]
        for i, j in ((0, 1), (2, 3)):
            x0, x1 = sorted((mark[i], mark[j]))
            cols = np.arange(int(round(x0)), int(round(x1)) + 1)
            t = np.clip((cols - mark[i]) / (mark[j] - mark[i]), 0, 1)
            above = sample(top_row, top[i], top[j], t)
            below = sample(bot_row, bot[i], bot[j], t)
            if j == 3:  # the row above has the hand on its inner side: repeat the last clean column there
                above[t > 0.74] = sample(top_row, top[i], top[j], np.array([0.74]))
            line = above * (1 - u) + below * u
            c = cols - X0
            free = ~keep[y - Y0, c]
            src[y - Y0, c[free]] = np.clip(line[free], 0, 255)


for side in "LR":
    tail_strip(side)

# --- green key (same as split_nyx.py) ---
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
dark = Vv < 0.3
skin = (Vv > 0.86) & (rgb[..., 0] - rgb[..., 2] > 1) & (Ss < 0.2)

rem = solid.copy()
L = {}


def take(name, mask):
    global rem
    L[name] = L.get(name, np.zeros((H, W), bool)) | (rem & mask)
    rem = rem & ~mask


take("head", poly(both(HEAD)))
take("torso", torso_mask)
take("skirt", skirt_mask)
for s, _ in SIDES:
    take("leg_" + s, leg_masks[s] & (sy > 1380))
take("tails", sy < 1900)
# anything left is an outline crumb of a leg
for n in list(L):
    crumbs = rem & dil(L[n], 4)
    L[n] |= crumbs
    rem &= ~crumbs

# the hem's outline belongs to the skirt: left on a leg it shows as a loose line when the leg swings
for s, _ in SIDES:
    line = L["leg_" + s] & (Vv < 0.3) & (sy < 1440) & dil(L["skirt"], 8)
    L["leg_" + s] &= ~line
    L["skirt"] |= line

# slivers cut off by the polygons belong to whatever they touch
for name in ("torso", "tails", "head", "skirt"):
    lab, n = ndi.label(L[name])
    if n > 1:
        sizes = ndi.sum(np.ones_like(lab), lab, range(1, n + 1))
        for i in np.nonzero(sizes < 900)[0]:
            bit = lab == i + 1
            ring = dil(bit, 2) & ~bit
            owner = max((k for k in L if k != name), key=lambda k: (ring & L[k]).sum())
            if (ring & L[owner]).sum():
                L[owner] |= bit
                L[name] &= ~bit


# --- fills for hidden parts ---
def smear(valid, sigma=4):
    idx = ndi.distance_transform_edt(~valid, return_indices=True)[1]
    c = rgb[idx[0], idx[1]]
    return np.stack([ndi.gaussian_filter(c[..., i], sigma) for i in range(3)], -1)


LINE = (24, 12, 34)
fills = {k: [] for k in L}
# thighs continued up under the skirt, so a swinging leg shows no hole at the hem
for s, tr in SIDES:
    area = poly(tr([(670, 1438), (684, 1340), (730, 1300), (830, 1300), (866, 1340), (872, 1450), (770, 1470)])) & ~L["leg_" + s]
    thigh = ero(L["leg_" + s] & skin & (sy < 1500), 3)
    fills["leg_" + s].append((area & ~ero(area | L["leg_" + s], 4), LINE))
    fills["leg_" + s].append((area, smear(thigh, 6)))
# skirt up under the jacket; tails under the sleeves and the head: breathing and head tilt show no gap
cloth = ero(L["skirt"] & (Vv > 0.14) & (Vv < 0.3), 3)
fills["skirt"].append((dil(L["skirt"], 28) & L["torso"], smear(cloth, 5)))
hair = ero(L["tails"] & (Vv > 0.45), 3)
fills["tails"].append((dil(L["tails"], 40) & (L["torso"] | L["head"]) & (sy > 290), smear(hair, 6)))
# neck continued up under the chin
neck_skin = ero(L["torso"] & (sy < 735) & (abs(sx - AXIS) < 45) & (Vv > 0.55) & (Ss < 0.25), 3)
fills["torso"].append((poly(both([(889, 585), (846, 590), (846, 690), (889, 700)])) & L["head"], smear(neck_skin, 4)))


def layer(name):
    body = L[name]
    if name.startswith("leg") or name == "tails":  # the shared outline stays with the moving part too
        grow = dil(body, 2) & solid & dark
        body = body | (grow if name == "tails" else grow & (sy > 1445))
    soft = np.clip(ndi.gaussian_filter(body.astype(float), 0.6) * 2 - 0.4, 0, 1) * body
    o = np.dstack([rgb, np.minimum(alpha, soft) * 255])
    done = body
    for fm, c in fills.get(name, []):
        k = fm & ~done
        o[k, :3] = c[k] if isinstance(c, np.ndarray) else c
        o[k, 3] = ndi.gaussian_filter((fm | done).astype(float), 0.6)[k] * 255
        done = done | fm
    inner = body & ero(done, 1)
    o[inner, 3] = alpha[inner] * 255
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), "RGBA")


# --- drawn parts: closed lids, open mouth, halo ---
EYE = [(703, 453), (727, 445), (767, 442), (813, 447), (833, 454), (826, 464), (826, 494), (813, 509), (787, 516), (760, 513), (745, 503), (732, 484), (713, 468)]


def drawn(shapes):
    k = 4
    big = Image.new("RGBA", (W * k, H * k))
    d = ImageDraw.Draw(big)
    for pts, colour in shapes:
        d.polygon([((x - X0) * k, (y - Y0) * k) for x, y in pts], fill=colour)
    return big.resize((W, H), Image.LANCZOS)


def oval(cx, cy, rx, ry): return [(cx + rx * np.cos(a), cy + ry * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 60)]


def lid(tr):
    """Closed eye: skin patch over the open eye plus a flat, calm lash curve."""
    eyes = poly(EYE) | poly(mir(EYE))
    patch = dil(poly(tr(EYE)), 2)
    clean = ero(L["head"] & skin & (Vv > 0.93) & ~dil(eyes, 5) & (sy > 440) & (sy < 560), 2)
    a = ndi.gaussian_filter(patch.astype(float), 1.2)
    base = Image.fromarray(np.dstack([smear(clean, 10), np.clip(a * 255, 0, 255)]).astype(np.uint8), "RGBA")
    u = np.linspace(0, 1, 40)
    cx, cy = 710 + u * 120, 481 + 15 * np.sin(np.pi * u) - u
    th = 2 + 8 * np.sin(np.pi * np.clip(u * 0.85 + 0.12, 0, 1)) ** 0.7 * (1 - 0.45 * u)
    lash = list(zip(cx, cy + th / 2)) + list(zip(cx, cy - th / 2))[::-1]
    base.alpha_composite(drawn([(tr(lash), LINE + (255,)), (tr([(703, 473), (716, 481), (731, 490), (715, 489)]), LINE + (255,))]))
    return base


def halo():
    cx, cy = AXIS, -34
    rings = [(214, 50, LINE), (207, 43, (190, 134, 232)), (194, 34, (228, 196, 250)), (185, 28, (176, 112, 222)), (176, 22, LINE)]
    ring = drawn([(oval(cx, cy, rx, ry), c + (255,)) for rx, ry, c in rings])
    hole = np.asarray(drawn([(oval(cx, cy, 169, 15), (255, 255, 255, 255))]))[..., 3]
    a = np.asarray(ring).copy()
    a[..., 3] = (a[..., 3].astype(int) * (255 - hole) // 255).astype(np.uint8)
    return Image.fromarray(a, "RGBA")


# The sheet draws the hanging legs at full length. Seen from the front a seated thigh is foreshortened, and the room
# below the edge is small: thighs go to a bit over half their height, shins to four fifths, the sandals stay.
SEAT, KNEE, BOOT = (y - Y0 for y in (1440, 1730, 2145))
THIGH_TO, SHIN_TO = 0.55, 0.8


def foreshorten(img):
    knee = SEAT + (KNEE - SEAT) * THIGH_TO
    boot = knee + (BOOT - KNEE) * SHIN_TO
    row = np.arange(H, dtype=np.float32)
    from_row = np.interp(row, [0, SEAT, knee, boot, boot + H], [0, SEAT, KNEE, BOOT, BOOT + H]).astype(np.float32)
    a = np.asarray(img).astype(np.float32)
    a[..., :3] *= a[..., 3:] / 255  # premultiplied, so empty pixels do not darken the edges
    out = cv2.remap(a, np.tile(np.arange(W, dtype=np.float32), (H, 1)), np.tile(from_row[:, None], (1, W)), cv2.INTER_CUBIC)
    al = np.clip(out[..., 3:], 0, 255)
    out = np.dstack([np.clip(out[..., :3] * 255 / np.maximum(al, 1), 0, 255), al])
    return Image.fromarray(out.astype(np.uint8), "RGBA")


BASE = ["tails", "leg_L", "leg_R", "skirt", "torso", "head"]
imgs = {k: layer(k) for k in BASE}
for k in ("leg_L", "leg_R"):
    imgs[k] = foreshorten(imgs[k])
imgs["mouth_open"] = drawn([(oval(889, 604, 13, 9.5), LINE + (255,)), (oval(889, 604, 10.5, 7), (104, 40, 80, 255)),
                            (oval(889, 608, 7, 3), (206, 112, 140, 255))])
for s, tr in SIDES:
    imgs["lid_" + s] = lid(tr)
imgs["halo"] = halo()
stack = BASE + ["mouth_open", "lid_L", "lid_R", "halo"]


def data(i):
    s = io.BytesIO()
    i.save(s, "PNG")
    return s.getvalue()


def over(names, images=imgs):
    a = Image.new("RGBA", (W, H))
    for k in names:
        a.alpha_composite(images[k])
    return a


comp = over(BASE + ["halo"])
xml = "".join(f'<layer name="{k}" src="data/{k}.png" x="0" y="0" opacity="1" visibility="visible"/>' for k in reversed(stack))
with zipfile.ZipFile(D + "nyx_sit.ora", "w") as z:
    z.writestr("mimetype", "image/openraster", compress_type=zipfile.ZIP_STORED)
    for k in stack:
        z.writestr(f"data/{k}.png", data(imgs[k]))
    z.writestr("stack.xml", f'<?xml version="1.0"?><image w="{W}" h="{H}" version="0.0.1"><stack>{xml}</stack></image>')
    z.writestr("mergedimage.png", data(comp))
    t = comp.copy()
    t.thumbnail((256, 256))
    z.writestr("Thumbnails/thumbnail.png", data(t))

# checks: composite | eyes closed and mouth open | legs swung apart both ways (to find holes), then every layer
BACK = (70, 120, 70, 255)


def flat(img):
    a = Image.new("RGBA", (W, H), BACK)
    a.alpha_composite(img)
    return a.convert("RGB")


def swung(k, deg, hip):
    return imgs[k].rotate(-deg, center=(hip - X0, 1420 - Y0), resample=Image.BICUBIC)


views = [flat(comp), flat(over(stack))]
for deg in (7, -7):
    moved = dict(imgs, leg_L=swung("leg_L", deg, 772), leg_R=swung("leg_R", -deg, 2 * AXIS - 772))
    views.append(flat(over(BASE + ["halo"], moved)))
sheet = Image.new("RGB", (W * 4, H))
for i, p in enumerate(views):
    sheet.paste(p, (W * i, 0))
sheet.resize((W * 2, H // 2), Image.LANCZOS).save(D + "_sit_check.png")
ex = Image.new("RGB", (W * 6, H))
for i, k in enumerate(BASE):
    ex.paste(flat(imgs[k]), (W * i, 0))
ex.resize((W * 2, H // 3), Image.LANCZOS).save(D + "_sit_layers.png")
box = comp.split()[-1].point(lambda v: 255 if v > 40 else 0).getbbox()
print("canvas", W, H, "figure box", box, "seat row", SEAT, "left", int(rem.sum()), {k: int(v.sum()) for k, v in L.items()})
