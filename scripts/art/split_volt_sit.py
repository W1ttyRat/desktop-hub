"""Split one seated front-view frame of Volt (art-src/ai/volt-ai-perch.jpg, frame 1 of 6) into layers for the seated
Live2D model and write volt_sit.ora. The drawn ledge bar is erased. Polygons are in the pixels of three gridded zooms of
the crop: h(), m() and lg(). "L" is the character's left, the image's right."""
import io, zipfile
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

D = "art-src/volt-layers/"
X0, Y0, X1, Y1 = 30, 100, 526, 1220
src = np.asarray(Image.open("art-src/ai/volt-ai-perch.jpg").convert("RGB").crop((X0, Y0, X1, Y1))).copy()
H, W = src.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]


def poly(pts):
    s = 4  # supersample for clean edges
    mk = Image.new("L", (W * s, H * s), 0)
    ImageDraw.Draw(mk).polygon([(x * s, y * s) for x, y in pts], fill=255)
    return np.asarray(mk.resize((W, H), Image.BOX)) > 127


def h(*p): return [(x / 3 + 60, y / 3) for x, y in p]
def m(*p): return [(x / 3, y / 3 + 380) for x, y in p]
def lg(*p): return [(x / 2 + 90, y / 2 + 600) for x, y in p]
def bb(x0, y0, x1, y1): return (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)
def dil(mask, n): return ndi.binary_dilation(mask, iterations=n)


# image left (the character's right leg) and image right
LEG_R = lg((104, 70), (112, 110), (128, 160), (140, 200), (146, 240), (146, 280), (140, 310), (133, 345), (120, 385),
           (112, 420), (104, 455), (100, 500), (101, 540), (106, 600), (114, 660), (120, 700), (103, 706), (100, 740),
           (102, 778), (111, 790), (109, 840), (104, 880), (98, 920), (92, 945), (91, 975), (104, 992), (130, 1001),
           (160, 1003), (200, 998), (224, 987), (230, 965), (224, 935), (215, 905), (210, 870), (208, 830), (206, 785),
           (215, 778), (218, 740), (217, 708), (198, 700), (196, 690), (199, 650), (205, 600), (211, 550), (219, 500),
           (225, 470), (229, 440), (233, 410), (241, 370), (251, 340), (263, 310), (270, 280), (276, 240), (280, 200),
           (284, 160), (289, 110), (293, 60), (240, 36), (180, 38), (104, 64))
LEG_L = lg((322, 66), (320, 110), (324, 150), (329, 200), (336, 250), (342, 290), (350, 320), (360, 345), (370, 370),
           (378, 400), (384, 440), (392, 490), (401, 540), (406, 580), (412, 640), (416, 690), (414, 702), (400, 708),
           (397, 740), (399, 778), (407, 788), (406, 840), (402, 880), (396, 910), (387, 935), (385, 960), (390, 980),
           (415, 995), (450, 1003), (480, 998), (514, 985), (522, 965), (520, 940), (510, 905), (498, 870), (490, 830),
           (488, 785), (510, 778), (512, 740), (508, 708), (494, 700), (498, 680), (506, 620), (514, 560), (515, 500),
           (510, 450), (502, 410), (488, 370), (478, 330), (470, 290), (468, 250), (470, 210), (478, 170), (490, 130),
           (502, 95), (512, 66), (430, 36), (360, 40))
# thighs continued up under the skirt, so a swinging leg shows no hole at the hem
HIP_R = lg((106, 80), (116, 20), (160, -6), (250, -6), (292, 30), (290, 90))
HIP_L = lg((322, 90), (320, 30), (362, -6), (460, -6), (500, 20), (510, 80))

HEM = [(300, 776), (330, 783), (372, 789), (425, 769), (500, 743), (515, 731), (560, 729), (620, 736), (640, 743),
       (700, 759), (755, 758), (800, 749), (860, 723), (915, 719), (950, 726), (1000, 746), (1040, 769), (1075, 789),
       (1120, 787), (1172, 779)]
# the lower edge of the jacket, left to right: the skirt shows below it
JACKET_HEM = [(360, 598), (455, 608), (582, 612), (598, 540), (615, 430), (632, 298), (645, 292), (678, 310), (716, 275),
              (740, 245), (768, 300), (818, 290), (830, 330), (845, 450), (862, 540), (875, 612), (940, 615),
              (1000, 610), (1104, 600)]
SKIRT = m(*JACKET_HEM, (1120, 650), (1145, 720), *HEM[::-1], (330, 720), (356, 640))

JACKET = (h((620, 668), (710, 690), (795, 720), (790, 740), (842, 780), (845, 805), (800, 830), (830, 860), (852, 880),
            (872, 960), (887, 1000), (902, 1020), (952, 1048), (972, 1075), (1000, 1150))
          + m((1180, 80), (1150, 130), (1180, 195), (1228, 222), (1264, 290), (1272, 330), (1307, 390), (1312, 430),
              (1292, 500), (1314, 560), (1312, 592), (1342, 668), (1388, 740), (1404, 777), (1308, 778), (1288, 746),
              (1268, 731), (1238, 690), (1208, 614), (1170, 612), (1163, 578), (1130, 527), (1098, 545))
          + m(*JACKET_HEM[::-1])
          + m((365, 535), (325, 545), (295, 606), (264, 614), (250, 642), (216, 690), (207, 720), (177, 741), (162, 778),
              (76, 778), (98, 718), (148, 640), (168, 592), (158, 575), (158, 554), (170, 515), (150, 450), (158, 398),
              (188, 328), (228, 258), (258, 188), (298, 93), (330, 0))
          + h((125, 1200), (150, 1150), (160, 1106), (140, 1094), (150, 1068), (180, 1008), (202, 998), (226, 958),
              (240, 918), (262, 858), (298, 836), (268, 820), (260, 804), (318, 764), (308, 742), (325, 716),
              (420, 678), (482, 662), (550, 690)))

HEAD = h((200, 0), (940, 0), (940, 420), (862, 500), (832, 545), (792, 575), (772, 610), (747, 670), (717, 726),
         (690, 752), (687, 720), (701, 660), (704, 625), (670, 646), (620, 676), (550, 694), (495, 674), (450, 644),
         (405, 618), (405, 660), (419, 710), (446, 753), (420, 747), (384, 706), (351, 656), (329, 600), (299, 566),
         (261, 516), (234, 466), (200, 440))
RIB_ZONE = poly(h((150, 560), (372, 560), (372, 735), (240, 800), (150, 800))) | poly(
    h((750, 560), (950, 560), (950, 800), (860, 800), (750, 700)))

# the drawn ledge: everything in its rows that is neither leg nor skirt becomes background; also the frame lines
keep = poly(LEG_R) | poly(LEG_L) | poly(SKIRT)
src[(yy >= 637) & (yy <= 761) & ~keep] = (255, 0, 255)
src[(xx < 5) | (xx >= W - 6)] = (255, 0, 255)

# magenta key (same as split_shard_sit.py): saturated background, then a soft ramp only close to it
f = src.astype(np.float32)
mg = np.minimum(f[..., 0], f[..., 2]) - f[..., 1]
bg = (mg > 165) & (f[..., 0] > 190)
bg = ndi.binary_propagation(bg, mask=bg | ((mg > 45) & (f[..., 0] > 140) & (f[..., 2] > 195)))
# the glow around the ribbons is a pale magenta and goes too
bg |= RIB_ZONE & (mg > 40) & (f[..., 0] > 150) & (f[..., 2] > 180)
# the pocket between a ribbon and the side lock is background too, only tinted by the glow
bg |= (yy < 300) & (mg > 110) & (f[..., 2] > 150)
near_bg = dil(bg, 3)
alpha = np.where(near_bg, 1 - np.clip((mg - 40) / 90, 0, 1), 1.0)
alpha = np.where(bg, 0, alpha)
solid = alpha > 0.5
lab, n = ndi.label(ndi.binary_opening(solid, iterations=1))
solid &= dil(lab == 1 + np.argmax(ndi.sum(np.ones_like(lab), lab, range(1, n + 1))), 1)
alpha = np.where(solid, alpha, 0)
spill = near_bg & solid & (mg > 0)
for c in (0, 2):
    f[..., c] = np.where(spill, np.minimum(f[..., c], f[..., 1] + 25), f[..., c])
# magenta light bleeding into the hair outline
rim = dil(~solid, 7) & solid & (mg > 25) & (f[..., 1] < 150)
for c in (0, 2):
    f[..., c] = np.where(rim, np.minimum(f[..., c], f[..., 1] + 25), f[..., c])
rgb = np.clip(f, 0, 255).astype(np.uint8).astype(np.float32)
hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
Hh, Ss, Vv = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
teal = (Hh > 130) & (Hh < 205) & (Ss > 0.22) & (Vv > 0.42)
skin = ((Hh < 42) | (Hh > 335)) & (Vv > 0.72) & (Ss < 0.5) & (rgb[..., 0] - rgb[..., 2] > 8)
dark = Vv < 0.42

# --- head with both ribbons; jacket with hands; skirt; legs; whatever else is above the ledge is pigtail ---
ribbons = RIB_ZONE & teal
ribbons |= dil(ribbons, 3) & RIB_ZONE & solid & (dark | teal | ((Hh > 120) & (Hh < 230)))

rem = solid.copy()
L = {}


def take(name, mask):
    global rem
    L[name] = rem & mask
    rem = rem & ~mask


take("head", poly(HEAD) | ribbons)
take("torso", poly(JACKET))
take("skirt", poly(SKIRT))
take("leg_R", poly(LEG_R) & (yy > 610))
take("leg_L", poly(LEG_L) & (yy > 610))
take("tails", yy < 600)
# lower leftovers are outline crumbs of the legs; the rest belong to the skirt or the hands
for k in ("leg_R", "leg_L"):
    crumbs = rem & (yy > 660) & dil(L[k], 4)
    L[k] |= crumbs
    rem &= ~crumbs
L["torso"] |= rem & (yy < 650)
rem[:] = False

# the hem's outline belongs to the skirt: left on a leg it shows as a loose line when the leg swings
for k in ("leg_R", "leg_L"):
    line = L[k] & (Vv < 0.62) & (yy < 665) & dil(L["skirt"], 5)
    L[k] &= ~line
    L["skirt"] |= line

# slivers cut off by the polygons belong to whatever they touch
NAMES = ("head", "torso", "tails", "skirt", "leg_R", "leg_L")
for name in ("torso", "tails", "head", "skirt"):
    lab, n = ndi.label(L[name])
    if n > 1:
        sizes = ndi.sum(np.ones_like(lab), lab, range(1, n + 1))
        for i, size in enumerate(sizes):
            if size < 250:
                bit = lab == i + 1
                ring = dil(bit, 2) & ~bit
                owner = max((k for k in NAMES if k != name), key=lambda k: (ring & L[k]).sum())
                if (ring & L[owner]).sum():
                    L[owner] |= bit
                    L[name] &= ~bit

# --- tails: one layer per pigtail; arms: forearm (elbow cut, 20 px overlap) and hand (cuff edge) per side; cut lines read off a gridded 3x crop ---
tmid = xx[L["tails"]].mean()
L["tail_L"], L["tail_R"] = L["tails"] & (xx >= tmid), L["tails"] & (xx < tmid)       # "L" is the character's left, the image's right
CUT = {"R": lambda x: 573 + (x - 55) * 0.19, "L": lambda x: 581 - (x - 390) * 0.17}   # cuff bottom edge, crop px
ELB = 510
SLEEVE = {"R": bb(40, 480, 122, 700), "L": bb(372, 480, 455, 700)}
HBOX = {"R": bb(25, 560, 130, 700), "L": bb(375, 560, 470, 700)}
for k in "RL":
    hand = HBOX[k] & L["torso"] & (yy > CUT[k](xx.astype(np.float32)) + 1)
    fore = SLEEVE[k] & L["torso"] & (yy > ELB) & ~hand
    L["hand_" + k], L["forearm_" + k] = hand, fore
    L["torso"] &= ~(hand | fore)
OVER = {k: SLEEVE[k] & (yy > ELB - 20) & (yy <= ELB) for k in "RL"}


def smear(valid, sigma=4):
    idx = ndi.distance_transform_edt(~valid, return_indices=True)[1]
    c = rgb[idx[0], idx[1]]
    return np.stack([ndi.gaussian_filter(c[..., i], sigma) for i in range(3)], -1)


OUT = (40, 22, 26)  # outline colour
fills = {k: [] for k in L}
for leg, hip in (("leg_R", HIP_R), ("leg_L", HIP_L)):
    area = poly(hip) & ~L[leg]
    thigh = ndi.binary_erosion(L[leg] & skin & (yy < 720), iterations=3)
    fills[leg].append((area & ~ndi.binary_erosion(area | L[leg], iterations=2), OUT))
    fills[leg].append((area, smear(thigh, 5)))
# skirt up under the jacket, pigtails under the jacket and the head: breathing and head tilt show no gap
cloth = ndi.binary_erosion(L["skirt"] & ~teal & ~dark, iterations=2)
fills["skirt"].append((dil(L["skirt"], 10) & L["torso"], smear(cloth, 4)))
hair = ndi.binary_erosion(L["tails"] & ~teal & (Vv > 0.25) & (Vv < 0.55), iterations=1)
for t in ("tail_L", "tail_R"):
    fills[t].append((dil(L[t], 10) & (L["torso"] | L["head"] | L["forearm_R"] | L["forearm_L"]) & (yy > 175), smear(hair, 3)))
# jacket under the sleeves' lower halves, and skin under each cuff (the hand's wrist runs 12 px up under it)
jcore = ndi.binary_erosion(L["torso"], iterations=6) & (Vv > .25) & (Vv < .48) & ~teal
jflat = 0.6 * np.median(rgb[jcore], axis=0) + 0.4 * smear(jcore, 14)
for k in "RL":
    fills["torso"].append((L["forearm_" + k], jflat))
    hs = ndi.binary_erosion(L["hand_" + k] & skin, iterations=2)
    cy = CUT[k](xx.astype(np.float32))
    wr = (yy >= cy - 12) & (yy <= cy + 2) & ndi.binary_dilation(hs.any(0), iterations=1)[None, :] & ndi.binary_erosion(L["forearm_" + k], iterations=2)
    fills["hand_" + k].append((wr, smear(hs, 3)))
# neck continued up under the chin
neck_skin = L["torso"] & skin & bb(225, 215, 265, 250)
fills["torso"].append((poly(h((480, 625), (625, 625), (615, 725), (550, 748), (485, 725))) & L["head"], smear(neck_skin, 3)))


def layer(name):
    body = L[name]
    if name in ("leg_R", "leg_L", "tail_L", "tail_R"):  # the shared outline stays with the moving part too
        grow = dil(body, 1) & solid & dark
        body = body | (grow if name.startswith("tail") else grow & (yy > 668))
    if name.startswith("forearm"):
        body = body | OVER[name[8:]] & L["torso"]            # elbow overlap: real art on both layers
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


# --- closed eyes: a skin patch over the open eye plus a lash curve; shown when Eye Open is 0 ---
EYE_R = h((366, 452), (383, 436), (410, 422), (446, 418), (477, 431), (495, 448), (488, 471), (480, 497), (456, 506),
          (420, 505), (396, 492), (388, 479), (375, 466))
EYE_L = h((588, 446), (609, 430), (645, 418), (681, 420), (707, 434), (731, 456), (717, 468), (707, 482), (692, 500),
          (655, 506), (626, 498), (615, 481), (598, 463))


def curve(p0, p1, dip, th0, th1):
    u = np.linspace(0, 1, 40)
    cx, cy = p0[0] + u * (p1[0] - p0[0]), p0[1] + u * (p1[1] - p0[1]) + dip * np.sin(np.pi * u)
    th = th0 + (th1 - th0) * u + 1.2 * np.sin(np.pi * u)
    return list(zip(cx, cy + th / 2)) + list(zip(cx, cy - th / 2))[::-1]


def draw(shapes):
    s = 4
    big = Image.new("RGBA", (W * s, H * s))
    d = ImageDraw.Draw(big)
    for pts, colour in shapes:
        d.polygon([(x * s, y * s) for x, y in pts], fill=colour + (255,))
    return big.resize((W, H), Image.LANCZOS)


def lid(shape, lash):
    both = poly(EYE_R) | poly(EYE_L)
    patch = dil(poly(shape), 1) & solid
    clean = ndi.binary_erosion(L["head"] & skin & (Vv > .9) & ~dil(both, 3) & bb(180, 145, 310, 195), iterations=1)
    a = ndi.gaussian_filter(patch.astype(float), 0.8)
    base = Image.fromarray(np.dstack([smear(clean, 5), np.clip(a * 255, 0, 255)]).astype(np.uint8), "RGBA")
    base.alpha_composite(draw([(lash, OUT)]))
    return base


def oval(cx, cy, rx, ry): return [(cx + rx * np.cos(a), cy + ry * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 60)]


# The sheet draws the hanging legs at full length. Seen from the front a seated thigh is foreshortened, and the room
# below the edge is small: thighs go to half their height, shins to three quarters, the boots stay as they are.
SEAT, KNEE, BOOT = 640, 760, 975
THIGH_TO, SHIN_TO = 0.5, 0.74


def foreshorten(img):
    knee = SEAT + (KNEE - SEAT) * THIGH_TO
    boot = knee + (BOOT - KNEE) * SHIN_TO
    row = np.arange(H, dtype=np.float32)
    from_row = np.interp(row, [0, SEAT, knee, boot, boot + H], [0, SEAT, KNEE, BOOT, BOOT + H]).astype(np.float32)
    a = np.asarray(img).astype(np.float32)
    a[..., :3] *= a[..., 3:] / 255  # premultiplied, so empty pixels do not darken the edges
    out = cv2.remap(a, np.tile(np.arange(W, dtype=np.float32), (H, 1)), np.tile(from_row[:, None], (1, W)), cv2.INTER_CUBIC)
    alpha = np.clip(out[..., 3:], 0, 255)
    out = np.dstack([np.clip(out[..., :3] * 255 / np.maximum(alpha, 1), 0, 255), alpha])
    return Image.fromarray(out.astype(np.uint8), "RGBA")


BASE = ["tail_R", "tail_L", "leg_R", "leg_L", "skirt", "hand_R", "hand_L", "torso", "forearm_R", "forearm_L", "head"]
imgs = {k: layer(k) for k in BASE}
for k in ("leg_R", "leg_L"):
    imgs[k] = foreshorten(imgs[k])
imgs["mouth_open"] = draw([(oval(243, 201.5, 8, 5), OUT), (oval(243, 201.5, 6.4, 3.6), (120, 42, 48)),
                           (oval(243, 203.4, 4, 1.5), (214, 110, 112))])
imgs["lid_R"] = lid(EYE_R, curve(h((378, 461))[0], h((490, 466))[0], 5.5, 3.4, 1.8))
imgs["lid_L"] = lid(EYE_L, curve(h((597, 466))[0], h((721, 460))[0], 5.5, 1.8, 3.4))
stack = BASE + ["mouth_open", "lid_R", "lid_L"]


def data(i):
    s = io.BytesIO()
    i.save(s, "PNG")
    return s.getvalue()


comp = Image.new("RGBA", (W, H))
for k in BASE:
    comp.alpha_composite(imgs[k])
xml = "".join(f'<layer name="{k}" src="data/{k}.png" x="0" y="0" opacity="1" visibility="visible"/>' for k in reversed(stack))
with zipfile.ZipFile(D + "volt_sit.ora", "w") as z:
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


HINGE_R, HINGE_L = (183, 625), (306, 625)
views = [over([imgs[k] for k in BASE]), over([imgs[k] for k in stack])]
for deg in (7, -7):
    views.append(over([imgs["tail_R"], imgs["tail_L"], swung("leg_R", deg, HINGE_R), swung("leg_L", -deg, HINGE_L),
                       imgs["skirt"], imgs["hand_R"], imgs["hand_L"], imgs["torso"], imgs["forearm_R"], imgs["forearm_L"], imgs["head"]]))
sheet = Image.new("RGB", (W * 4, H))
for i, p in enumerate(views):
    sheet.paste(p, (W * i, 0))
sheet.save(D + "_sit_check.png")
ex = Image.new("RGB", (W * len(BASE), H))
for i, k in enumerate(BASE):
    ex.paste(over([imgs[k]]), (W * i, 0))
ex.save(D + "_sit_layers.png")
print(W, H, {k: int(v.sum()) for k, v in L.items()})
