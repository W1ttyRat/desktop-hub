"""Split one seated front-view frame of Shard (art-src/ai/ai-perch.jpg, frame 3 of 6) into layers for the seated
Live2D model and write shard_sit.ora. The drawn ledge bar is erased. Polygons are in crop pixels; "L" is the
character's left, the image's right."""
import io, zipfile
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

D = "art-src/shard-layers/"
X0, Y0, X1, Y1 = 1040, 0, 1600, 1300
src = np.asarray(Image.open("art-src/ai/ai-perch.jpg").convert("RGB").crop((X0, Y0, X1, Y1))).copy()
H, W = src.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]


def poly(pts):
    s = 4  # supersample for clean edges
    mk = Image.new("L", (W * s, H * s), 0)
    ImageDraw.Draw(mk).polygon([(x * s, y * s) for x, y in pts], fill=255)
    return np.asarray(mk.resize((W, H), Image.BOX)) > 127


def dil(m, n): return ndi.binary_dilation(m, iterations=n)


# the drawn ledge (it shows only outside the coat): gray rows and its outline, painted as background
LEDGE_TOP = 871  # the seat row: SEAT_Y in src/shared/mascot/live2d.ts
i16 = src.astype(np.int16)
spread = i16.max(-1) - i16.min(-1)
band = (yy >= LEDGE_TOP - 6) & (yy <= 940) & ((xx < 205) | (xx > 405))
gray = band & (spread < 34) & (i16.max(-1) > 80) & (i16.max(-1) < 225)
src[dil(gray, 2) & band & (spread < 60) & (i16.sum(-1) > 150)] = (255, 0, 255)

# glitch bars across an outline: rebuild each row from the clean row just above or below, shifted along the outline
# (box, outline slope in px of x per row)
BARS = [((66, 576, 112, 609), 0.45), ((398, 609, 418, 624), 0.35), ((99, 788, 152, 803), -0.35),
        ((459, 765, 518, 781), 0.35), ((74, 929, 150, 947), -0.55)]
clean_src = src.copy()
for (x0, y0, x1, y1), slope in BARS:
    for y in range(y0, y1):
        ref = y0 - 2 if y < (y0 + y1) // 2 else y1 + 1
        shift = int(round(slope * (y - ref)))
        src[y, x0:x1] = clean_src[ref, np.clip(np.arange(x0, x1) - shift, 0, W - 1)]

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

# --- legs: visible outline (with boots) ---
LEG_R = [(245, 798), (268, 808), (283, 822), (297, 840), (299, 858), (290, 890), (281, 920), (272, 950), (268, 975),
         (268, 1000), (266, 1030), (267, 1048), (278, 1052), (279, 1064), (272, 1090), (268, 1120), (259, 1160),
         (262, 1190), (268, 1220), (272, 1248), (264, 1266), (250, 1280), (228, 1288), (200, 1282), (174, 1266),
         (164, 1246), (166, 1220), (172, 1180), (178, 1150), (174, 1100), (172, 1060), (176, 1048), (192, 1042),
         (195, 1030), (196, 1010), (202, 990), (208, 975), (205, 950), (206, 900), (207, 870), (208, 857), (226, 828)]
LEG_L = [(368, 798), (344, 808), (330, 822), (318, 840), (317, 858), (327, 900), (338, 940), (347, 980), (349, 1000),
         (348, 1025), (340, 1050), (338, 1062), (344, 1090), (349, 1120), (358, 1160), (360, 1190), (356, 1220),
         (349, 1248), (353, 1266), (367, 1280), (392, 1288), (420, 1282), (440, 1266), (450, 1246), (448, 1220),
         (440, 1180), (434, 1150), (438, 1100), (442, 1060), (438, 1048), (422, 1042), (420, 1030), (419, 1010),
         (413, 990), (406, 975), (407, 950), (406, 900), (406, 870), (405, 857), (388, 828)]
# thighs continued up under the leotard, so a swinging leg shows no hole at the hip
HIP_R = [(210, 857), (214, 815), (238, 785), (278, 776), (302, 800), (299, 858)]
HIP_L = [(406, 857), (402, 815), (378, 785), (338, 776), (314, 800), (317, 858)]
# coat lining behind the legs
LINING = [(205, 830), (410, 830), (440, 975), (405, 962), (372, 953), (318, 945), (298, 945), (243, 953), (210, 962),
          (175, 975)]
BETWEEN = [(225, 858), (300, 857), (318, 857), (390, 858), (420, 975), (372, 955), (318, 947), (298, 947), (243, 955),
           (195, 975)]

# --- head: above the chin line; the long front lock hangs lower, on the left ---
CHIN = [(0, 447), (163, 447), (187, 478), (210, 504), (247, 523), (280, 533), (310, 538), (340, 533), (370, 523),
        (400, 504), (430, 473), (478, 450), (560, 440)]
head_zone = poly(CHIN + [(560, 0), (0, 0)])
lock = (xx < 178) & (yy >= 440) & (yy < 700) & (cyan | (dil(cyan, 6) & (dark | (Vv > .8) & (Ss > .15)) & ~skin))

rem = solid.copy()
L = {}


def take(name, mask):
    global rem
    L[name] = rem & mask
    rem = rem & ~mask


lining_colour = (Hh > 260) & (Hh < 340) & (Ss > .45)
take("head", head_zone | lock)
take("leg_R", poly(LEG_R))
take("leg_L", poly(LEG_L))
# between the coat flaps below the leotard, whatever is not leg is lining or its edge: it must not stay in front
INNER = [(210, 859), (299, 859), (317, 859), (404, 859), (434, 915), (462, 976), (418, 990), (197, 990), (153, 976),
         (182, 914)]
take("coat_back", poly(INNER) | (poly(LINING) & lining_colour & (yy > 862)))
L["coat_back"] &= lining_colour  # leg outlines and the like are repainted by the flat fill below
L["torso"] = rem.copy()
rem[:] = False
# the leotard's edge line stays still: it must not swing with the thigh
edge_line = (L["leg_R"] | L["leg_L"]) & dark & (yy < 856) & (xx > 222) & (xx < 392)
for k in ("leg_R", "leg_L"):
    L[k] &= ~edge_line
L["torso"] |= edge_line
# outlines the polygons left behind are thin: give them to the leg they belong to
thin = L["torso"] & ~ndi.binary_opening(L["torso"], iterations=4)
for k in ("leg_R", "leg_L"):
    got = thin & (yy > 980) & dil(L[k], 9)
    L[k] |= got
    L["torso"] &= ~got
    thin &= ~got
# whatever is still down there is a leftover dash that would stay behind when the legs swing
L["torso"] &= yy < 1040

# outline strays beside the hair lock and above the shoulders must tilt with the head, not stay behind on the torso
stray = L["torso"] & (((yy < 700) & (xx < 165)) | ((yy < 570) & ((xx < 205) | (xx > 405))))
L["head"] |= stray
L["torso"] &= ~stray

# slivers cut off by the polygons belong to whatever they touch
lab, n = ndi.label(L["torso"])
if n > 1:
    sizes = ndi.sum(np.ones_like(lab), lab, range(1, n + 1))
    for i, size in enumerate(sizes):
        if size < 400:
            bit = lab == i + 1
            ring = dil(bit, 2) & ~bit
            owner = max(("head", "leg_R", "leg_L", "coat_back"), key=lambda k: (ring & L[k]).sum())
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
for leg, hip in (("leg_R", HIP_R), ("leg_L", HIP_L)):
    area = poly(hip) & ~L[leg]
    thigh = ndi.binary_erosion(L[leg] & skin & (yy < 960), iterations=3)
    fills[leg].append((area & ~ndi.binary_erosion(area | L[leg], iterations=4), OUT))
    fills[leg].append((area, smear(thigh, 6)))
lining_area = poly(LINING)
edge = lining_area & ~ndi.binary_erosion(lining_area, iterations=4) & (yy > 935)
fills["coat_back"].append((edge, OUT))
fills["coat_back"].append((lining_area, med(L["coat_back"])))
# neck under the chin, so a head tilt shows no hole above the collar
fills["torso"].append((poly([(262, 505), (358, 505), (358, 556), (262, 556)]),
                       med(L["torso"] & (yy > 560) & (yy < 580) & (xx > 270) & (xx < 350))))


def layer(name):
    body = L[name]
    if name in ("leg_R", "leg_L"):
        body = body | (dil(body, 2) & solid & dark & (yy > 975))  # below the coat the shared outline moves with the leg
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
EYE_R = [(151, 365), (176, 368), (206, 364), (240, 368), (264, 385), (277, 406), (283, 428), (280, 443), (269, 452),
         (240, 455), (208, 451), (188, 448), (194, 436), (184, 416), (172, 392), (164, 382)]
AXIS = 308  # the face is mirrored about this column


def mirror(pts): return [(2 * AXIS - x, y) for x, y in pts]


EYE_L = mirror(EYE_R)


def curve(x0, y0, x1, y1, dip, th0, th1):
    u = np.linspace(0, 1, 40)
    cx, cy = x0 + u * (x1 - x0), y0 + u * (y1 - y0) + dip * np.sin(np.pi * u)
    th = th0 + (th1 - th0) * u + 2.5 * np.sin(np.pi * u)
    return list(zip(cx, cy + th / 2)) + list(zip(cx, cy - th / 2))[::-1]


def draw(shapes):
    s = 4
    big = Image.new("RGBA", (W * s, H * s))
    d = ImageDraw.Draw(big)
    for pts, colour in shapes:
        d.polygon([(x * s, y * s) for x, y in pts], fill=colour + (255,))
    return big.resize((W, H), Image.LANCZOS)


def lid(shape, side):
    patch = dil(poly(shape), 3) & solid & (xx >= 172) & (xx <= 2 * AXIS - 172)  # the lash tips cross the hair
    clean = ndi.binary_erosion(L["head"] & skin & (Vv > .86) & (Ss < .18) & ~dil(poly(EYE_R) | poly(EYE_L), 4)
                               & (yy > 300) & (yy < 500), iterations=2)
    a = ndi.gaussian_filter(patch.astype(float), 1.2)
    base = Image.fromarray(np.dstack([smear(clean, 9), np.clip(a * 255, 0, 255)]).astype(np.uint8), "RGBA")
    lash = curve(185, 424, 277, 430, 14, 7, 3)
    wing = [(158, 415), (186, 420), (196, 431), (182, 428)]
    if side == "L":
        lash, wing = mirror(lash), mirror(wing)
    base.alpha_composite(draw([(lash, OUT), (wing, OUT)]))
    return base


def oval(cx, cy, rx, ry): return [(cx + rx * np.cos(a), cy + ry * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 60)]


imgs = {k: layer(k) for k in ("coat_back", "leg_R", "leg_L", "torso", "head")}
imgs["mouth_open"] = draw([(oval(AXIS + 1, 493, 24, 14), OUT), (oval(AXIS + 1, 493, 20, 10), (92, 28, 84)),
                           (oval(AXIS + 1, 499, 11, 4), (190, 80, 140))])
imgs["lid_R"] = lid(EYE_R, "R")
imgs["lid_L"] = lid(EYE_L, "L")
BASE = ["coat_back", "leg_R", "leg_L", "torso", "head"]
stack = BASE + ["mouth_open", "lid_R", "lid_L"]


def data(i):
    s = io.BytesIO()
    i.save(s, "PNG")
    return s.getvalue()


comp = Image.new("RGBA", (W, H))
for k in BASE:
    comp.alpha_composite(imgs[k])
xml = "".join(f'<layer name="{k}" src="data/{k}.png" x="0" y="0" opacity="1" visibility="visible"/>' for k in reversed(stack))
with zipfile.ZipFile(D + "shard_sit.ora", "w") as z:
    z.writestr("mimetype", "image/openraster", compress_type=zipfile.ZIP_STORED)
    for k in stack:
        z.writestr(f"data/{k}.png", data(imgs[k]))
    z.writestr("stack.xml", f'<?xml version="1.0"?><image w="{W}" h="{H}" version="0.0.1"><stack>{xml}</stack></image>')
    z.writestr("mergedimage.png", data(comp))
    t = comp.copy()
    t.thumbnail((256, 256))
    z.writestr("Thumbnails/thumbnail.png", data(t))

# checks: composite | eyes closed and mouth open | legs swung apart both ways (to find holes), then every layer
GREEN = (70, 120, 70, 255)


def over(images):
    a = Image.new("RGBA", (W, H), GREEN)
    for i in images:
        a.alpha_composite(i)
    return a.convert("RGB")


def swung(k, deg, hip):
    return imgs[k].rotate(-deg, center=hip, resample=Image.BICUBIC)


views = [over([imgs[k] for k in BASE]), over([imgs[k] for k in stack])]
for deg in (7, -7):
    views.append(over([imgs["coat_back"], swung("leg_R", deg, (258, 830)), swung("leg_L", -deg, (358, 830)),
                       imgs["torso"], imgs["head"]]))
sheet = Image.new("RGB", (W * 4, H))
for i, p in enumerate(views):
    sheet.paste(p, (W * i, 0))
sheet.save(D + "_sit_check.png")
ex = Image.new("RGB", (W * 5, H))
for i, k in enumerate(BASE):
    ex.paste(over([imgs[k]]), (W * i, 0))
ex.save(D + "_sit_layers.png")
print(W, H, {k: int(v.sum()) for k, v in L.items()})
