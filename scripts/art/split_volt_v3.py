"""Volt v3: keeps the current Volt (segmentation of split_volt_v2.py) and replaces its smeared fills with painted art from
art-src/ai/volt47/ (Gemini, green key): skin under the bangs, full eye whites and irises, back hair, neck, a real mouth
(interior + skin covers), open/half/closed eyelids and lashes, and the arm split into upper arm, forearm and hand.
Writes art-src/volt-layers/volt3.ora and volt3_check.png. Run from the repo root: python -I scripts/art/split_volt_v3.py"""
import io, zipfile
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

D = "art-src/volt-layers/"
GEN = "art-src/ai/volt47/"

# --- the current Volt: run the segmentation half of v2 (masks, fills and png() of the layers kept as they are) ---
_g = {}
_v2 = open("scripts/art/split_volt_v2.py").read()
assert "def data(i):" in _v2, "split_volt_v2.py no longer has the def data(i): marker v3 cuts at"
exec(compile(_v2.split("def data(i):")[0], "split_volt_v2.py", "exec"), _g)
globals().update(_g)  # W, H, X0, Y0, rgb, alpha, solid, skin, Vv, Ss, Hh, L, h(), b(), ell(), dil(), sides, ...

def cv_(x, y): return (x - X0, y - Y0)  # sheet pixel -> canvas pixel

def blur(m, s): return ndi.gaussian_filter(m.astype(np.float32), s)
def mixc(a, b_, t): return a * (1 - t[..., None]) + b_ * t[..., None]

# --- generated art: key the green, despill, clean the edge halo ---
def prep(name):
    a = np.asarray(Image.open(GEN + name + ".jpg").convert("RGB")).astype(np.float32)
    m = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
    al = 1 - np.clip((m - 50) / 90, 0, 1)
    a[..., 1] = np.minimum(a[..., 1], np.maximum(a[..., 0], a[..., 2]) + 6)
    core = ndi.binary_erosion(al > 0.5, iterations=2)
    idx = ndi.distance_transform_edt(~core, return_indices=True)[1]
    edge = (al > 0.02) & ~core
    a[edge] = a[idx[0][edge], idx[1][edge]]
    al = np.where(core, 1.0, np.where(edge, np.clip(blur(al > 0.5, 0.8) * 1.3, 0, 1), 0))
    return a, al.astype(np.float32)

def fit(pg, ps):
    """Affine gen px -> canvas px from three point pairs; ps are sheet pixels."""
    return cv2.getAffineTransform(np.float32(pg), np.float32([cv_(*p) for p in ps]))

def warp(a, al, M, dx=0, dy=0):
    """Warp rgb + alpha with M (premultiplied, pre-shrunk with INTER_AREA). dx, dy shift the gen image first."""
    M = M.copy().astype(np.float64)
    M[:, 2] += M[:, :2] @ np.array([dx, dy], np.float64) * -1  # gen point (x, y) was measured at (x + dx, y + dy)
    s = max(np.hypot(M[0, 0], M[1, 0]), np.hypot(M[0, 1], M[1, 1]))
    f = min(1.0, s * 1.2)
    pm = np.dstack([a * al[..., None], al])
    small = cv2.resize(pm, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
    M2 = M @ np.array([[1 / f, 0, 0], [0, 1 / f, 0], [0, 0, 1]])
    out = cv2.warpAffine(small, M2, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    o_al = out[..., 3]
    o_rgb = out[..., :3] / np.maximum(o_al[..., None], 1e-3)
    return o_rgb, o_al

def match(g_rgb, g_m, r_rgb, r_m):
    """Per-channel mean/std match of gen colours to the sheet colours over the given masks."""
    out = g_rgb.copy()
    for c in range(3):
        gm, gs = g_rgb[..., c][g_m].mean(), g_rgb[..., c][g_m].std() + 1e-3
        rm, rs = r_rgb[..., c][r_m].mean(), r_rgb[..., c][r_m].std() + 1e-3
        out[..., c] = (g_rgb[..., c] - gm) / gs * np.clip(rs, gs * 0.7, gs * 1.4) + rm
    return np.clip(out, 0, 255)

def smear(valid, sigma=4):
    idx = ndi.distance_transform_edt(~valid, return_indices=True)[1]
    c = rgb[idx[0], idx[1]]
    return np.stack([ndi.gaussian_filter(c[..., i], sigma) for i in range(3)], -1)

def med(mask): return np.median(rgb[mask & (alpha > .95)], axis=0)

def mk(vis, fills=(), over=None):
    """RGBA layer: real sheet pixels where vis, painted fills (mask, colour or image) elsewhere. over replaces rgb."""
    base = rgb if over is None else over
    soft = np.clip(ndi.gaussian_filter(vis.astype(np.float32), 0.6) * 2 - 0.4, 0, 1) * vis
    o = np.dstack([base, np.minimum(alpha, soft) * 255 if over is None else soft * 255])
    done = vis.copy()
    for fm, c in fills:
        k = fm & ~done
        fa = ndi.gaussian_filter((fm | done).astype(np.float32), 0.6)
        o[k, :3] = c[k] if isinstance(c, np.ndarray) else c
        o[k, 3] = fa[k] * 255
        done |= fm
    k = vis & ndi.binary_erosion(done, iterations=1)
    o[k, 3] = (alpha[k] if over is None else 1) * 255
    return o

def rgba(rgb_, a):
    return np.dstack([rgb_, np.clip(a, 0, 1) * 255])

def img(o): return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), "RGBA")

# --- hand-measured landmarks (sheet = volt-sheet-d.jpg, native px; gen = the generated jpg, native px) ---
# Measured on 4-5x crops with a pixel grid: iris centres (full disc), chin tip (outline centre), mouth centre.
SHEET = dict(eyeL=(724, 247.5), eyeR=(815, 247.5), chin=(770, 340), mouth=(769, 306))
GFACE = dict(eyeL=(1217, 788), eyeR=(1602, 785), chin=(1398, 1199))             # face.jpg
GOPEN = dict(eyeL=(1088.5, 702), eyeR=(1707, 700), chin=(1400, 1396), mouth=(1400, 1127))  # face_open.jpg
GLID = dict(eyeL=(308, 742), eyeR=(749, 741), chin=(525, 1241))                  # lids.jpg, face 1; face 2 dx 882, face 3 dx 1785 dy 3
LIDX = {"open": (0, 0), "half": (882, 0), "closed": (1785, 3)}
IRIS_R = 15.6  # sheet iris radius, px (ellipse of v2: 68 x 70 head-preview px)

def face_fit(G): return fit([G["eyeL"], G["eyeR"], G["chin"]], [SHEET["eyeL"], SHEET["eyeR"], SHEET["chin"]])

# --- shared sheet measurements ---
eyes = np.zeros((H, W), bool)
for _, t in sides: eyes |= h(*t(LASH)) | h(*t(WHITE))
clean = L["face"] & skin & (Vv > 0.88) & ~dil(eyes, 3)
SKIN = med(clean)                      # flat skin colour of the lit face
ring = lambda m: dil(m, 9) & ~dil(m, 3) & L["face"] & skin
hair_sil = ndi.binary_erosion(ndi.binary_fill_holes(solid), iterations=3)

# ================= calmer hidden-cloth fills: v2 smears streak, so soften them (jacket under sleeves, hair under the tails) =================
jcore = ndi.binary_erosion(L["jacket"], iterations=7) & (Vv > .25) & (Vv < .48) & ~teal & (Hh < 60)
jflat = np.median(rgb[jcore], axis=0)
assert len(fills["jacket"]) == 3 and all(len(fills["hair_tail_" + s]) == 1 for s in "LR"), "v2 fills order changed: fix the indexes below"
for i in (1, 2):
    fm, _ = fills["jacket"][i]
    fills["jacket"][i] = (fm, 0.55 * jflat + 0.45 * smear(jcore, 14))
for s, t in bsides:
    tail = L["hair_tail_" + s]
    tcore = ndi.binary_erosion(tail, iterations=3) & (Vv < .5) & ~teal2
    fm, _ = fills["hair_tail_" + s][0]
    fills["hair_tail_" + s][0] = (fm, 0.5 * np.median(rgb[tcore], axis=0) + 0.5 * smear(tcore, 12))

# ================= face: skin only, painted under bangs, eyes, brows and mouth =================
fa, faa = prep("face")
Mf = face_fit(GFACE)
w_rgb, w_al = warp(fa, faa, Mf)
feat = L["brows_L"] | L["brows_R"] | L["mouth"] | L["lash_L"] | L["lash_R"] | eyes
near_hair = dil(L["hair_front"] | L["hair_side_L"] | L["hair_side_R"] | feat, 3)
face_vis = L["face"] & ~feat & ~near_hair & ((skin & (Vv > 0.78)) | (hy > 1000))   # skin only: no strand specks
face_vis &= ~((hy < 950) & ~ndi.binary_opening(face_vis, iterations=2))               # thin slivers between bangs go
face_zone = (ell(CX, 790, 340, 465) & (hy < 1130) | L["face"] | feat) & hair_sil
face_zone = ndi.binary_closing(face_zone, iterations=3)
face_zone = (blur(face_zone, 4) > 0.5) & hair_sil     # rounded: no corners from the hair silhouette
d_real = ndi.distance_transform_edt(~face_vis)
wgt = np.exp(-d_real / 10)[..., None]
face_col = wgt * smear(ndi.binary_erosion(clean, iterations=2), 5) + (1 - wgt) * SKIN
face_o = mk(face_vis, [(face_zone & (hy < 1130), face_col)])

# ================= eyes: full eye whites and complete irises =================
fo, foa = prep("face_open")
Mo = face_fit(GOPEN)
eyes_o = {}
for s, t in sides:
    k = "eyeL" if s == "L" else "eyeR"
    gc = GOPEN[k]
    # gen iris disc (highlights painted out) -> sheet iris ellipse
    gr = 69.0
    yy_, xx_ = np.mgrid[0:fo.shape[0], 0:fo.shape[1]]
    disc = (xx_ - gc[0]) ** 2 + (yy_ - gc[1]) ** 2 <= (gr * 0.97) ** 2
    hi = disc & (fo.min(-1) > 215)
    hi = ndi.binary_dilation(hi, iterations=4)
    fo_i = cv2.inpaint(fo.astype(np.uint8), (hi * 255).astype(np.uint8), 6, cv2.INPAINT_TELEA).astype(np.float32)
    sc = IRIS_R / gr
    sc_ic = np.array(cv_(*SHEET["eyeL" if s == "L" else "eyeR"]), np.float64)
    Mi = np.array([[sc, 0, sc_ic[0] - sc * gc[0]], [0, sc, sc_ic[1] - sc * gc[1]]])
    i_rgb, i_al = warp(fo_i, np.ones(fo.shape[:2], np.float32), Mi)
    icx, icy = sc_ic
    ir = ((xx - icx) / IRIS_R) ** 2 + ((yy - icy) / (IRIS_R * 1.02)) ** 2 <= 1
    vis_i = L["iris_" + s] & ~(Vv > .93)
    i_rgb = match(i_rgb, ir & (i_al > .5), rgb, vis_i & ~(rgb.min(-1) > 200)) if vis_i.sum() > 30 else i_rgb
    iris_o = mk(L["iris_" + s], [(ir, i_rgb)])
    # eye white: sheet whites + painted hull, soft shadow under the upper lid measured on face_open
    hull = h(*t(WHITE))
    wm = L["eyewhite_" + s] & (Vv > .88) & (Ss < .22)
    wcol = med(wm)
    ys_ = np.nonzero(hull.any(1))[0]
    ty = np.clip((yy - ys_.min()) / max(1, ys_.max() - ys_.min()), 0, 1)
    shade = 1 - 0.10 * np.clip(1 - ty / 0.35, 0, 1)
    white_fill = wcol[None, None, :] * shade[..., None]
    white_o = mk(L["eyewhite_" + s], [(hull, white_fill)])
    eyes_o[s] = (iris_o, white_o)

# ================= neck: continues up under the face and chin =================
neck_col = med(L["neck"] & skin & (hy > 1262)) if (L["neck"] & skin & (hy > 1262)).sum() > 50 else med(L["neck"] & skin)
nrows = np.nonzero(L["neck"].any(1))[0]
nbot = nrows.max()
nlast = [np.nonzero(L["neck"][r])[0] for r in range(nbot - 12, nbot - 2)]
ncx, nw = np.mean([(r.min() + r.max()) / 2 for r in nlast]), np.median([r.max() - r.min() for r in nlast])
ntop = cv_(0, SHEET["chin"][1])[1] - 50
nt = np.clip((yy - ntop) / max(1, nbot - ntop), 0, 1)
nhalf = nw / 2 * (0.8 + 0.2 * nt)                       # neck widens toward the collar, rounded top under the jaw
neck_shape = (np.abs(xx - ncx) <= nhalf) & (yy >= ntop) & (yy <= nbot + 14)
cap = ntop + 18
neck_shape &= ~((yy < cap) & (((xx - ncx) / nhalf) ** 2 + ((yy - cap) / 18.0) ** 2 > 1))
neck_shape = blur(neck_shape, 1.2) > 0.5
neck_o = mk(L["neck"], [(neck_shape, tuple(float(v) for v in neck_col))])

# ================= back hair: rear view of the up-do, aligned on the head dome =================
bh, bha = prep("back_hair")
Mb = np.array([[0.286, 0, 0], [0, 0.325, 0]], np.float64)
# gen (x, y) -> sheet: centre x 1407.5 -> 770.5; top 107 -> 72
Mb[0, 2] = 770.5 - 0.286 * 1407.5 - X0
Mb[1, 2] = 72 - 0.325 * 107 - Y0
yy_g, xx_g = np.mgrid[0:bh.shape[0], 0:bh.shape[1]]
cyan = (bh[..., 2] > bh[..., 0] + 40) & (bh[..., 1] > bh[..., 0] + 20)
# keep region: the dome with its natural lower outline down to the nape hairline (gen px, read off a 2x view of back_hair.jpg)
pm = Image.new("L", bh.shape[1::-1], 0)
ImageDraw.Draw(pm).polygon([(900, 0), (1900, 0), (1900, 640), (1860, 760), (1790, 840), (1680, 930), (1540, 985), (1400, 1010),
                            (1260, 985), (1120, 930), (1010, 840), (950, 760), (900, 640)], fill=255)
poly = np.asarray(pm) > 127
hairpx = (bha > .5) & (bh.max(-1) < 185)                 # hair colour: drops the cyan ribbons and the nape skin
dome = ndi.binary_opening(hairpx & poly, iterations=2)
ridx = ndi.distance_transform_edt(~dome, return_indices=True)[1]
bh = bh[ridx[0], ridx[1]]                                  # holes (ribbon ties) take the nearest hair colour
dome = ndi.binary_closing(dome, iterations=6) & poly & (bha > .5)
bh_rgb, bh_al = warp(bh, dome.astype(np.float32), Mb)
href = L["hair_front"] | L["hair_side_L"] | L["hair_side_R"]
bh_rgb = match(bh_rgb, bh_al > .5, rgb, href & (Vv < .6))
hair_back_o = rgba(bh_rgb, np.clip(bh_al * 1.0, 0, 1))

# ================= mouth: lips from the sheet, oversized interior and skin covers from face_open =================
mx, my = cv_(*SHEET["mouth"])
Mm = fit([GOPEN["eyeL"], GOPEN["eyeR"], GOPEN["chin"]], [SHEET["eyeL"], SHEET["eyeR"], SHEET["chin"]])
Mm[:, 2] += np.array([mx, my]) - Mm @ np.array([*GOPEN["mouth"], 1.0])  # land the opening's centre on the sheet mouth
gbox = np.zeros(fo.shape[:2], bool)
gbox[1010:1240, 1170:1630] = True
stroke = gbox & (fo.max(-1) < 115)
gsk = np.median(fo[1280:1340, 1300:1500].reshape(-1, 3), axis=0)        # flat chin skin
nsk = ndi.binary_opening(gbox & (np.linalg.norm(fo - gsk, axis=-1) > 22), iterations=2)
lab_, n_ = ndi.label(nsk)
inner = lab_ == 1 + np.argmax(ndi.sum(nsk, lab_, range(1, n_ + 1)))      # the whole open mouth: outline, teeth, tongue
inner = ndi.binary_fill_holes(ndi.binary_closing(inner, iterations=8))
big = ndi.binary_dilation(inner, iterations=16)                     # oversized: the rig can open it without showing an edge
dark_in = np.median(fo[inner & (fo.max(-1) < 150) & ~ndi.binary_dilation(stroke, iterations=3)], axis=0) if (inner & (fo.max(-1) < 150)).sum() > 100 else np.array([96, 36, 44.])
mouth_g = fo.copy()
mouth_g[big & ~inner] = dark_in
mi_rgb, mi_al = warp(mouth_g, big.astype(np.float32), Mm)
mouth_inside_o = rgba(mi_rgb, mi_al)
mi_mask = mi_al > 0.5
cov = dil(mi_mask, 3)
mid_y = my
for nm, part in (("upper", cov & (yy < mid_y + 1)), ("lower", cov & (yy >= mid_y - 1))):
    a_ = np.clip(blur(part, 1.0) * 1.6, 0, 1) * (blur(part, 3) > 0.3)
    globals()["mouth_cover_%s_o" % nm] = rgba(face_o[..., :3], a_ * (face_o[..., 3] > 0))
# closed mouth: the sheet's line is the upper lip; the lower lip (tint and highlight) is painted from lids.jpg below
mouth_lip_upper_o = mk(L["mouth"] & (yy <= my + 3))   # the sheet also has two faint dashes 5 px below the line: dropped

# ================= eyelids and lashes: open (sheet), half and closed (lids.jpg) =================
la, laa = prep("lids")
Ml = face_fit(GLID)
lum = la @ np.array([0.299, 0.587, 0.114], np.float32)
hull_eye = {s: dil(h(*t(WHITE)) | h(*t(LASH)) | L["lash_" + s], 2) & (hx > 388) & (hx < 1076) for s, t in sides}
lids_o = {}
for s, t in sides:
    k = "eyeL" if s == "L" else "eyeR"
    cx, cy = GLID[k]
    ringc = np.median(rgb[ring(hull_eye[s])], axis=0)
    for st, (dx, dy) in LIDX.items():
        x0, x1, y0, y1 = int(cx + dx - 215), int(cx + dx + 215), int(cy + dy - 140), int(cy + dy + 70)
        box = np.zeros(la.shape[:2], bool); box[y0:y1, x0:x1] = True
        skin_g = np.median(la[box & (la.min(-1) > 190) & (la[..., 0] - la[..., 2] > 25)], axis=0)
        dist = np.linalg.norm(la - skin_g, axis=-1)
        yy_g2, xx_g2 = np.mgrid[0:la.shape[0], 0:la.shape[1]]
        iris_e = ((xx_g2 - (cx + dx)) / 40.0) ** 2 + ((yy_g2 - (cy + dy)) / 40.0) ** 2 <= 1
        dark_ = box & (lum < 95) & (~iris_e | (lum < 50))
        crease = box & ~dark_ & (dist > 10) & (yy_g2 < cy + dy - 40) & (la[..., 0] - la[..., 2] > 10) & (lum > 120)
        a_stroke = np.clip((95 - lum) / 45, 0, 1) * dark_ + np.clip((dist - 10) / 25, 0, 1) * crease * 0.7
        a_stroke = ndi.binary_opening(a_stroke > 0.3, iterations=1) * a_stroke
        s_rgb, s_al = warp(la, a_stroke.astype(np.float32), Ml, dx, dy)
        if st != "open":
            lids_o[("lash_" + st, s)] = rgba(s_rgb, s_al)
        # visible eye opening (white, iris, lash) of this state -> skin patch that covers the rest
        nonskin = box & (dist > 38)
        opening = ndi.binary_fill_holes(ndi.binary_closing(nonskin, iterations=3))
        op_rgb, op_al = warp(la, opening.astype(np.float32), Ml, dx, dy)
        if st == "closed":
            patch = hull_eye[s]
        elif st == "half":
            patch = hull_eye[s] & ~dil(op_al > .5, 1)
        else:
            continue
        pa = np.clip(blur(patch, 0.9) * 1.5, 0, 1) * (blur(patch, 3) > .25)
        lids_o[("lid_" + st, s)] = rgba(np.broadcast_to(ringc, (H, W, 3)).copy(), pa)
    lids_o[("lash_open", s)] = mk(L["lash_" + s])
lb = np.zeros(la.shape[:2], bool); lb[1058:1115, 470:590] = True
sk_ = np.median(la[lb & (la.min(-1) > 190)], axis=0)
ld = np.linalg.norm(la - sk_, axis=-1)
lo_a = np.clip((ld - 6) / 22, 0, 1) * lb * (lum > 120)
lo_rgb, lo_al = warp(la, lo_a.astype(np.float32), Ml)
mouth_lip_lower_o = rgba(lo_rgb, lo_al * 0.9)

# ================= arms: upper arm, forearm (sheet) and hand (hand.jpg) per side =================
# Cut lines measured on 3-6x crops of the left arm (sheet px): cuff bottom edge A-B, elbow line E1-E2 (square to the arm axis).
CUFF = (cv_(518, 792), cv_(576, 803))
ELBOW = (cv_(500, 601), cv_(650, 628))
WRIST, TIP = cv_(537, 805), cv_(495, 889)   # wrist centre and fingertip of the sheet's hand (left arm)
BXC = 320.0                                  # body mirror axis on the canvas

def side_dist(p0, p1, s):
    """Signed distance of every pixel from the line p0-p1 (+ on the +y side); for R the line is mirrored."""
    if s == "R": p0, p1 = (2 * BXC - p0[0], p0[1]), (2 * BXC - p1[0], p1[1])
    n = np.array([p0[1] - p1[1], p1[0] - p0[0]], np.float32); n /= np.hypot(*n)
    d = (xx - p0[0]) * n[0] + (yy - p0[1]) * n[1]
    return d if n[1] > 0 else -d

ha, haa = prep("hand")
# keep only the hand (right of the cuff at x 1748) and carry the wrist rows left under where the cuff will sit
ha2, haa2 = ha.copy(), haa.copy()
ha2[660:930, 1600:1748] = ha[660:930, 1762:1772].mean(1)[:, None, :]
haa2[:, :1748] = 0
haa2[:420] = 0                                     # the sheet of hand.jpg has two small head thumbnails above the arm
haa2[665:925, 1600:1748] = 1.0
hs = 0.14
ang = np.arctan2(TIP[1] - WRIST[1], TIP[0] - WRIST[0]) - np.arctan2(760 - 792, 2455 - 1740)
Mh = np.array([[np.cos(ang) * hs, -np.sin(ang) * hs, 0], [np.sin(ang) * hs, np.cos(ang) * hs, 0]], np.float64)
Mh[:, 2] = np.array(WRIST) - Mh[:, :2] @ np.array([1740, 792])
gpalm = (haa2 > .5) & (ha2.min(-1) > 150) & (ha2[..., 0] - ha2[..., 2] > 20)
parts = {}
for s, t in bsides:
    arm = L["arm_" + s]
    dw = side_dist(CUFF[0], CUFF[1], s)
    de = side_dist(ELBOW[0], ELBOW[1], s)
    sheet_hand = arm & (dw > 1.5)
    M3 = Mh if s == "L" else np.array([[-1, 0, 2 * BXC], [0, 1, 0]]) @ np.vstack([Mh, [0, 0, 1]])
    h_rgb, h_al = warp(ha2, haa2, M3)
    hsk = sheet_hand & skin
    if hsk.sum() > 60: h_rgb = match(h_rgb, h_al > .5, rgb, hsk)
    parts["upper_arm_" + s] = mk(arm & (de <= 0))
    parts["forearm_" + s] = mk(arm & (de > -26) & (dw <= 1.5))
    parts["hand_" + s] = rgba(h_rgb, h_al)

# ================= extra hand poses (fist, relaxed, pointing) from hands3.jpg: three arms stacked, same cuff =================
h3, h3a = prep("hands3")
POSES = {"fist": (270, 560), "relaxed": (1015, 1285), "point": (1620, 2050)}   # row band of each arm in hands3.jpg (gen px)
HSCALE = 0.2
skin_g3 = (h3[..., 0] > 200) & (h3[..., 1] > 165) & (h3[..., 2] > 135) & (h3[..., 0] - h3[..., 2] > 18) & (h3a > .5)
ang3 = np.arctan2(TIP[1] - WRIST[1], TIP[0] - WRIST[0])                          # gen arms point right (angle 0)
for pn, (r0, r1) in POSES.items():
    band = np.zeros(h3.shape[:2], bool); band[r0:r1] = True
    sk = skin_g3 & band
    cut = int(np.nonzero(sk.sum(0) > 40)[0][0]) + 2                                  # first skin column: the cuff ends here
    wr = np.nonzero(sk[:, cut:cut + 6].any(1))[0]
    wy = (wr.min() + wr.max()) / 2
    g_, ga_ = h3.copy(), h3a.copy()
    ga_[~band] = 0; ga_[:, :cut] = 0
    col = np.nonzero(ga_[:, cut + 4] > .5)[0]
    g_[:, cut - 160:cut] = g_[:, cut + 4:cut + 5]
    ga_[col.min():col.max() + 1, cut - 160:cut] = 1.0                          # wrist carried left under the cuff
    Mp = np.array([[np.cos(ang3) * HSCALE, -np.sin(ang3) * HSCALE, 0], [np.sin(ang3) * HSCALE, np.cos(ang3) * HSCALE, 0]], np.float64)
    Mp[:, 2] = np.array(WRIST) - Mp[:, :2] @ np.array([cut, wy])
    for s, t in bsides:
        M3 = Mp if s == "L" else np.array([[-1, 0, 2 * BXC], [0, 1, 0]]) @ np.vstack([Mp, [0, 0, 1]])
        p_rgb, p_al = warp(g_, ga_, M3)
        hsk = (L["arm_" + s] & (side_dist(CUFF[0], CUFF[1], s) > 1.5)) & skin
        if hsk.sum() > 60: p_rgb = match(p_rgb, p_al > .5, rgb, hsk)
        parts[f"hand_{pn}_{s}"] = rgba(p_rgb, p_al)

# ================= painted thinking arm (arm_think.jpg): swaps in for the left arm, index finger under the chin =================
THINK_GEN = np.float64([(945, 508), (1855, 137)])    # shoulder cap centre, index fingertip (gen px)
THINK_CV = np.float64([(170, 450), (318, 302)])      # shoulder joint, just under the chin (canvas px)
_g0, _g1 = (complex(*p) for p in THINK_GEN); _c0, _c1 = (complex(*p) for p in THINK_CV)
_z = (_c1 - _c0) / (_g1 - _g0); _t = _c0 - _z * _g0
ta_, taa_ = prep("arm_think")
parts["arm_think_L"] = rgba(*warp(ta_, taa_, np.array([[_z.real, -_z.imag, _t.real], [_z.imag, _z.real, _t.imag]])))

# ================= painted wave arms (art-src/ai/gemini-wave, keyed by comp.py): hidden alternates, split at the elbow =================
# They reach past the canvas, so each layer is cropped and carries its own offset (OFF) into the .ora and the PSD.
WAVE_SCALE, OFF, WAVE, FADE = 0.30, {}, {}, {}
HAND_SCALE = 0.77                              # the painted hands are drawn bigger than the model's own
for s_, cut, pin_gen, pin_cv, end, elbow, wrist in (   # cut px. end: sleeve opening; elbow: inner crook, outer elbow; wrist: in the cuff
        ("R", "cut_A", (70, 480), (478, 452), [(0, 285), (45, 330), (40, 500), (65, 675), (115, 705)], [(445, 570), (640, 800)], (725, 360)),
        ("L", "cut_B", (1057, 480), (170, 452), [(1127, 250), (1085, 330), (1110, 480), (1085, 662), (1035, 700)], [(645, 575), (440, 860)], (260, 360))):
    a_ = np.array(Image.open(f"art-src/ai/gemini-wave/{cut}.png").convert("RGBA"))
    h_, w_ = a_.shape[:2]
    # shrink hand and cuff about the wrist, blending back to full size down the forearm
    pivot_ = np.float32(((elbow[0][0] + elbow[1][0]) / 2, (elbow[0][1] + elbow[1][1]) / 2))
    axis_ = (wrist - pivot_) / np.linalg.norm(wrist - pivot_)
    dst_ = np.dstack(np.meshgrid(np.arange(w_), np.arange(h_))).astype(np.float32) - np.float32(wrist)
    src_ = dst_
    for _ in range(8):                          # the factor depends on the source point, so solve by iterating
        k_ = np.clip((-(src_ @ axis_) - 70) / 150, 0, 1)
        src_ = dst_ / (HAND_SCALE + (1 - HAND_SCALE) * k_ * k_ * (3 - 2 * k_))[..., None]
    src_ = (src_ + np.float32(wrist)).astype(np.float32)
    pm_ = a_.astype(np.float32); pm_[..., :3] *= pm_[..., 3:] / 255
    pm_ = cv2.remap(pm_, src_[..., 0], src_[..., 1], cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0))
    pm_[..., :3] /= np.maximum(pm_[..., 3:], 1) / 255
    a_ = np.clip(pm_, 0, 255).astype(np.uint8)
    # 0 at the sleeve opening, 1 further in: softens the shoulder seam where it lies on the jacket (applied below)
    line_ = Image.new("L", (w_, h_), 255); ImageDraw.Draw(line_).line(end, fill=0, width=3)
    fade_ = np.clip(ndi.distance_transform_edt(np.asarray(line_)) / 45, 0, 1)
    # forearm = the hand side of the line from the inner crook to the outer elbow
    (x0_, y0_), (x1_, y1_) = elbow
    far_ = 0 if s_ == "L" else w_
    poly_ = Image.new("L", (w_, h_), 0)
    ImageDraw.Draw(poly_).polygon([(x0_, 0), (x0_, y0_), (x1_, y1_), (far_, y1_), (far_, 0)], fill=255)
    fore_ = np.asarray(poly_) > 0
    # the upper arm continues under the forearm, inside the outline, so the swing opens no gap
    under_ = (ndi.distance_transform_edt(fore_) < 45) & ndi.binary_erosion(a_[..., 3] > 128, iterations=8)
    for n_, al_ in ((f"arm_wave_{s_}", a_[..., 3] * (~fore_ | under_)), (f"arm_wave_fore_{s_}", a_[..., 3] * fore_)):
        im_ = Image.fromarray(np.dstack([a_[..., :3], al_.astype(np.uint8)]), "RGBA")
        im_ = im_.resize((round(w_ * WAVE_SCALE), round(h_ * WAVE_SCALE)), Image.LANCZOS)
        box_ = im_.getchannel("A").getbbox()
        WAVE[n_] = im_.crop(box_)
        OFF[n_] = (round(pin_cv[0] - pin_gen[0] * WAVE_SCALE) + box_[0], round(pin_cv[1] - pin_gen[1] * WAVE_SCALE) + box_[1])
        if n_ == f"arm_wave_{s_}":
            FADE[n_] = Image.fromarray((fade_ * 255).astype(np.uint8)).resize((round(w_ * WAVE_SCALE), round(h_ * WAVE_SCALE))).crop(box_)

# ================= painted point and stretch arms (art-src/ai/volt49): hidden alternates, one layer each =================
def keyed49(name):
    a = np.asarray(Image.open(f"art-src/ai/volt49/{name}.jpg").convert("RGB")).astype(np.int32)
    g_ = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
    a[..., 1] = np.where((g_ > 0) & (a[..., 1] > a[..., 2] + 15), np.maximum(a[..., 0], a[..., 2]) + 10, a[..., 1])
    return np.dstack([a, np.clip((90 - g_) * 255 // 60, 0, 255)]).astype(np.uint8)

def arm49(src, region, gen, to, slim=1.0):
    """Cut `region` (gen px) from an image and move its two `gen` pins onto the `to` canvas pins, `slim` narrower
    across the pin line; returns image, offset."""
    a_ = keyed49(src)
    h_, w_ = a_.shape[:2]
    keep_ = Image.new("L", (w_, h_), 0); ImageDraw.Draw(keep_).polygon(region, fill=255)
    a_[np.asarray(keep_) == 0, 3] = 0
    lab_ = ndi.label(a_[..., 3] > 0)[0]
    a_[lab_ != np.bincount(lab_.ravel())[1:].argmax() + 1, 3] = 0
    g0_, g1_ = (complex(*p_) for p_ in gen); c0_, c1_ = (complex(*p_) for p_ in to)
    z_ = (c1_ - c0_) / (g1_ - g0_)
    t_ = c0_ - z_ * g0_
    u_ = np.float64([(c1_ - c0_).real, (c1_ - c0_).imag]) / abs(c1_ - c0_)
    S_ = slim * np.eye(2) + (1 - slim) * np.outer(u_, u_)
    c_ = np.float64([c0_.real, c0_.imag])
    A_ = S_ @ np.float64([[z_.real, -z_.imag], [z_.imag, z_.real]])
    b_ = S_ @ (np.float64([t_.real, t_.imag]) - c_) + c_
    corners_ = np.float64([(x_, y_) for x_ in (0, w_) for y_ in (0, h_)]) @ A_.T + b_
    ox_, oy_ = (int(v) for v in np.floor(corners_.min(0)))
    size_ = tuple(int(v) + 2 for v in corners_.max(0) - (ox_, oy_))
    M_ = np.hstack([A_, (b_ - (ox_, oy_))[:, None]])
    pm_ = a_.astype(np.float32); pm_[..., :3] *= pm_[..., 3:] / 255
    pm_ = cv2.GaussianBlur(pm_, (0, 0), 0.4 / abs(z_))                    # about 4x down: blur first, or lines alias
    pm_ = cv2.warpAffine(pm_, M_, size_, flags=cv2.INTER_LINEAR)
    pm_[..., :3] /= np.maximum(pm_[..., 3:], 1) / 255
    im_ = Image.fromarray(np.clip(pm_, 0, 255).astype(np.uint8), "RGBA")
    box_ = im_.getchannel("A").getbbox()
    return im_.crop(box_), (ox_ + box_[0], oy_ + box_[1])

# Both poses: the pointing arm's sleeve (hand cut off at the cuff), slimmed to her own sleeve, with a hand tucked in.
SLEEVE49 = [(604, 0), (2048, 0), (2048, 2048), (546, 2048), (546, 965), (575, 938), (602, 896), (620, 843), (631, 784),
            (630, 731), (620, 684), (604, 660)]
HAND49 = [(0, 0), (594, 0), (594, 690), (614, 721), (616, 784), (604, 846), (586, 878), (549, 884), (0, 884)]
SLIM49 = 0.68

def joined49(*parts):
    """Stack (image, offset) parts, first one at the bottom."""
    x0, y0 = (min(p_[1][i] for p_ in parts) for i in (0, 1))
    x1, y1 = (max(p_[1][i] + p_[0].size[i] for p_ in parts) for i in (0, 1))
    out = Image.new("RGBA", (x1 - x0, y1 - y0))
    for im, (x, y) in parts:
        out.alpha_composite(im, (x - x0, y - y0))
    return out, (x0, y0)

def toward49(a, b, d): return tuple(np.float64(a) + (np.float64(b) - a) * d / np.linalg.norm(np.float64(b) - a))

# pointing: shoulder (205,466), cuff on the line of the old art; the hand keeps its own angle, drawn larger
SH_, G0_, CUFF_G, TIP_G = np.float64((205, 466)), complex(1730, 1140), complex(600, 805), complex(191, 613)
z_ = complex(-409, -129) / (TIP_G - G0_)
cuff_ = np.float64((205, 466)) + ((CUFF_G - G0_) * z_).real * np.float64((1, 0)) + ((CUFF_G - G0_) * z_).imag * np.float64((0, 1))
tip_ = cuff_ + 1.2 * np.float64((((TIP_G - CUFF_G) * z_).real, ((TIP_G - CUFF_G) * z_).imag))
WAVE["arm_point_L"], OFF["arm_point_L"] = joined49(
    arm49("point2", HAND49, [(600, 805), (191, 613)], [tuple(cuff_ + (7, 2)), tuple(tip_ + (7, 2))]),   # tucked into the cuff
    arm49("point2", SLEEVE49, [(1730, 1140), (600, 805)], [tuple(SH_), tuple(cuff_)], SLIM49))
# raised: the same sleeve turned upward, with the open hand of the stretch art
SH49, TIP49 = (205, 464), (49, 63)
at_ = lambda d: toward49(SH49, TIP49, d)
up_, (x0_, y0_) = joined49(
    arm49("stretch", [(600, 100), (950, 100), (950, 425), (905, 425), (818, 442), (730, 472), (600, 472)],
          [(815, 440), (736, 138)], [at_(302), at_(434)]),
    arm49("point2", SLEEVE49, [(1730, 1140), (600, 805)], [at_(0), at_(318)], SLIM49))
WAVE["arm_stretch_L"], OFF["arm_stretch_L"] = up_, (x0_, y0_)
WAVE["arm_stretch_R"] = up_.transpose(Image.FLIP_LEFT_RIGHT)              # mirrored between the shoulders (205 and 443)
OFF["arm_stretch_R"] = (648 - x0_ - up_.width, y0_)
# Over the jacket these arms end along one smooth side line; drawn on top, so they cover its shoulder rim and arm stubs.
for n_ in ("arm_point_L", "arm_stretch_L", "arm_stretch_R"):
    (x_, y_), (w_, h_) = OFF[n_], WAVE[n_].size
    xs_, ys_ = np.meshgrid(x_ + np.arange(w_), y_ + np.arange(h_))
    if n_.endswith("R"): xs_ = 640 - xs_
    line_ = np.interp(ys_, [360, 420, 440, 480, 545], [200, 198, 204, 202, 198])
    FADE[n_] = Image.fromarray((np.clip((line_ - xs_) / 8, 0, 1) * 255).astype(np.uint8))

# ================= legs: thighs under the skirt hem from legs_full.jpg (front figure, flat muted green bg), fit per leg =================
lg = np.asarray(Image.open(GEN + "legs_full.jpg").convert("RGB")).astype(np.float32)
bgc = np.median(lg[:40, :40].reshape(-1, 3), axis=0)
lal = ndi.binary_opening(np.abs(lg - bgc).sum(-1) > 70, iterations=2).astype(np.float32)   # the muted green is too close to the sheet key: key by distance
lal[:850] = 0; lal[:, 1408:] = 0                                                             # below the shorts hem, front figure only
navy = lambda im: (im[..., 2] > im[..., 0] + 8) & (im.max(-1) < 110)
def rows(m, n=12):
    r = np.nonzero(m.sum(1) >= n)[0]
    return r[0], r[-1]
gmid = int(np.nonzero(lal.any(0))[0].mean())
for s_, xs in (("L", slice(0, gmid)), ("R", slice(gmid, None))):
    gm = np.zeros(lal.shape, bool); gm[:, xs] = lal[:, xs] > .5
    vis = L["leg_" + s_] & (alpha > .95)
    gs, ge = rows(gm & navy(lg))[0], rows(gm)[1]
    ss, se = rows(vis & navy(rgb))[0], rows(vis)[1]
    sc = (se - ss) / (ge - gs)
    wk = lambda m, r: np.ptp(np.nonzero(m[r])[0])
    kr_s = ss - 80; kr_g = int(gs - 80 / sc)
    sxk = wk(vis, kr_s) / max(wk(gm, kr_g), 1)
    gx = np.nonzero((gm & navy(lg))[gs + 10])[0].mean(); sx = np.nonzero((vis & navy(rgb))[ss + 10])[0].mean()
    M = np.array([[sxk, 0, sx - sxk * gx], [0, sc, ss - sc * gs]], np.float64)
    skin_g = gm & ~navy(lg) & (lg[..., 0] > 200) & (lg[..., 2] > 140)                         # light skin only: no outline, sock or boot pixels
    skin_g = ndi.binary_erosion(skin_g, iterations=4)
    g_rgb, g_al = warp(lg, skin_g.astype(np.float32), M)
    sk = vis & skin
    g_rgb = match(g_rgb, g_al > .5, rgb, ndi.binary_erosion(sk & (Vv > .88), iterations=3))
    gv = g_al > .5
    ix = ndi.distance_transform_edt(~gv, return_indices=True)[1]
    near = np.stack([ndi.gaussian_filter(g_rgb[ix[0], ix[1], i], 3) for i in range(3)], -1)
    fm, _ = fills["leg_" + s_][-1]
    fills["leg_" + s_][-1] = (fm, near)

# ================= jacket under the sleeves: torso sides from jacket_noarms.jpg (armless jacket, muted green bg), fit by height and hem width =================
jg = np.asarray(Image.open(GEN + "jacket_noarms.jpg").convert("RGB")).astype(np.float32)
jbg = np.median(jg[:40, :40].reshape(-1, 3), axis=0)
jal = ndi.binary_opening(np.abs(jg - jbg).sum(-1) > 70, iterations=2)
jvis = L["jacket"] & (alpha > .95)
jr = np.nonzero(jal.sum(1) > 20)[0]; sr = np.nonzero(jvis.sum(1) > 20)[0]
g0, g1, s0, s1 = jr[0], jr[-1], sr[0], sr[-1]
row_g, row_s = int(g0 + .8 * (g1 - g0)), int(s0 + .8 * (s1 - s0))       # a row near the hem, below the pockets
wg, ws = np.ptp(np.nonzero(jal[row_g])[0]), np.ptp(np.nonzero(jvis[row_s])[0])
cgx, csx = np.nonzero(jal[row_g])[0].mean(), np.nonzero(jvis[row_s])[0].mean()
sy, sx_ = (s1 - s0) / (g1 - g0), ws / wg
Mj = np.array([[sx_, 0, csx - sx_ * cgx], [0, sy, s0 - sy * g0]], np.float64)
jbrown = jal & (jg[..., 0] > jg[..., 2] + 12) & (jg.max(-1) < 135) & (jg[..., 1] < jg[..., 0] + 4)   # plain brown cloth only: no white lining, teal trim or straps
jbrown = ndi.binary_erosion(jbrown, iterations=3)
jrgb, jwa = warp(jg, jbrown.astype(np.float32), Mj)
jrgb = match(jrgb, jwa > .5, rgb, ndi.binary_erosion(jvis, iterations=5) & (Vv < .6))
jv = jwa > .5
jix = ndi.distance_transform_edt(~jv, return_indices=True)[1]
jnear = np.stack([ndi.gaussian_filter(jrgb[jix[0], jix[1], i], 4) for i in range(3)], -1)
for i in (1, 2):
    fm, c = fills["jacket"][i]
    fills["jacket"][i] = (fm, 0.7 * jnear + 0.3 * c)

# ================= expression art: blush (soft cheek patches) and tears (drop on the lower lid), drawn from the sheet's skin colour =================
BLUSH_C = np.array([236, 120, 130], np.float32)
exp_o = {}
for s_, sgn in (("L", -1), ("R", 1)):
    ex, ey = cv_(*SHEET["eyeL" if s_ == "L" else "eyeR"])
    bx, by = ex - sgn * 2, ey + 36
    r2 = ((xx - bx) / 24.0) ** 2 + ((yy - by) / 12.0) ** 2
    ba = np.clip(1 - r2, 0, 1) ** 0.8 * 0.5 * face_zone
    exp_o["blush_" + s_] = rgba(np.broadcast_to(BLUSH_C, (H, W, 3)).copy(), ba)
    tx, ty = ex + sgn * 4, ey + 24                       # tear: a drop hanging from the lower lid, pointed top, round bottom
    u = (yy - ty) / 26.0
    wd = np.where(u < 0, 0, np.where(u < .55, u / .55 * 5.5, 5.5 * np.sqrt(np.clip(1 - ((u - .55) / .45) ** 2, 0, 1))))
    td = (np.abs(xx - tx) <= wd) & (u >= 0) & (u <= 1)
    ta = np.clip(blur(td, 0.7) * 1.4, 0, 1)
    shade = np.clip((xx - tx) / 8.0 + (yy - ty) / 40.0, -1, 1)
    trgb = np.stack([150 + 40 * (1 - shade), 205 + 25 * (1 - shade), 245 + 0 * shade], -1) * np.ones((H, W, 3), np.float32)
    hi = (((xx - (tx - 2)) / 1.8) ** 2 + ((yy - (ty + 16)) / 3.5) ** 2) <= 1
    trgb[hi] = 255
    tr = np.dstack([np.clip(trgb, 0, 255), ta * 255])
    tl = ndi.binary_dilation(td, iterations=1) & ~ndi.binary_erosion(td, iterations=1)
    tr[tl & (ta > 0.1), :3] = (70, 130, 190)             # thin cool outline
    exp_o["tear_" + s_] = tr
imgs_exp = {k: img(o) for k, o in exp_o.items()}

# ================= more strands: tails in two segments, bangs in three locks (cut with a soft overlap so a bend shows no gap) =================
def cut_layer(name, parts_, axis, cuts, ov=18):
    """Split an RGBA layer into len(cuts)+1 pieces along axis (0 = y, 1 = x); pieces overlap by ov px."""
    o = np.asarray(png(name)).astype(np.float32)
    pos = np.arange(o.shape[axis])[:, None] if axis == 0 else np.arange(o.shape[axis])[None, :]
    edges = [-10 ** 6] + list(cuts) + [10 ** 6]
    out = {}
    for pn, lo, hi in zip(parts_, edges[:-1], edges[1:]):
        k = np.clip((pos - (lo - ov)) / 6.0, 0, 1) * np.clip(((hi + ov) - pos) / 6.0, 0, 1)
        q = o.astype(np.float32).copy(); q[..., 3] *= k
        out[pn] = q
    return out
imgs_extra = {}
for s_ in "LR":
    ys_t = np.nonzero(L["hair_tail_" + s_].any(1))[0]
    mid = int((ys_t.min() + ys_t.max()) / 2)
    for pn, o in cut_layer("hair_tail_" + s_, (f"hair_tail_{s_}_top", f"hair_tail_{s_}_end"), 0, (mid,)).items():
        imgs_extra[pn] = img(o)
xs_f = np.nonzero(L["hair_front"].any(0))[0]
c1, c2 = int(xs_f.min() + (xs_f.max() - xs_f.min()) / 3), int(xs_f.min() + 2 * (xs_f.max() - xs_f.min()) / 3)
for pn, o in cut_layer("hair_front", ("hair_front_a", "hair_front_b", "hair_front_c"), 1, (c1, c2), 10).items():
    imgs_extra[pn] = img(o)

# ================= assemble =================
imgs = {n: img(png(n)) for n in ("hair_tail_L", "hair_tail_R", "leg_L", "leg_R", "skirt", "jacket", "brows_L", "brows_R",
                               "hair_front", "hair_side_L", "hair_side_R", "ribbon_L", "ribbon_R")}
imgs.update({"hair_back": img(hair_back_o), "neck": img(neck_o), "face": img(face_o), "mouth_inside": img(mouth_inside_o),
             "mouth_cover_upper": img(mouth_cover_upper_o), "mouth_cover_lower": img(mouth_cover_lower_o),
             "mouth_lip_upper": img(mouth_lip_upper_o), "mouth_lip_lower": img(mouth_lip_lower_o)})
imgs.update({n: img(o) for n, o in parts.items()})
for s in "LR":
    imgs["eyewhite_" + s], imgs["iris_" + s] = img(eyes_o[s][1]), img(eyes_o[s][0])
for (n, s), o in lids_o.items(): imgs[f"{n}_{s}"] = img(o)
imgs.update(imgs_extra); imgs.update(imgs_exp); imgs.update(WAVE)

# Shoulder recut: sleeve cloth above the joint stays with the jacket, else it swings across the chest when the arm lifts.
SHOULDER, SH_ELBOW, SH_R = (178, 440), (150, 570), 24
for s_ in "LR":
    mx = (lambda x: x) if s_ == "L" else (lambda x: 2 * BXC - x)
    px, py = mx(SHOULDER[0]), SHOULDER[1]
    dist_ = np.hypot(xx - px, yy - py)
    along = (xx - px) * (mx(SH_ELBOW[0]) - px) + (yy - py) * (SH_ELBOW[1] - py)
    cap_src = imgs["jacket"].copy(); cap_src.alpha_composite(imgs["upper_arm_" + s_])
    arm_ = np.array(imgs["upper_arm_" + s_])
    top = (along < 0) & (dist_ > SH_R)
    give = arm_.copy(); give[~top, 3] = 0
    imgs["jacket"].alpha_composite(Image.fromarray(give))
    arm_[top, 3] = 0
    cap = dist_ <= SH_R                      # round joint end, same pixels as the rest pose
    arm_[cap] = np.array(cap_src)[cap]
    imgs["upper_arm_" + s_] = Image.fromarray(arm_)

# Jacket side under the arms: trim the hidden underlay to a torso outline and ink it. Only pixels the sleeve fully
# covers at rest are touched, so the rest pose stays the same.
SIDE = [(187, 450), (194, 475), (197, 510), (198, 545), (190, 590), (180, 640), (171, 690), (165, 735)]   # L side, canvas px
from PIL import ImageDraw
jk_ = np.array(imgs["jacket"]).astype(np.float32)
for s_ in "LR":
    pts = [(x if s_ == "L" else 2 * BXC - x, y) for x, y in SIDE]
    edge = [(x * 4, y * 4) for x, y in pts]
    far = 0 if s_ == "L" else W * 4
    out_ = Image.new("L", (W * 4, H * 4), 0); ink_ = out_.copy()
    ImageDraw.Draw(out_).polygon(edge + [(far, edge[-1][1]), (far, edge[0][1])], fill=255)
    ImageDraw.Draw(ink_).line(edge, fill=255, width=10, joint="curve")
    out_, ink_ = (np.asarray(m.resize((W, H), Image.LANCZOS), np.float32) / 255 for m in (out_, ink_))
    hid = (np.maximum(*(np.asarray(imgs[n + s_])[..., 3] for n in ("upper_arm_", "forearm_"))) >= 250)
    k = (ink_ * hid)[..., None]
    jk_[..., :3] = jk_[..., :3] * (1 - k) + np.float32((48, 30, 34)) * k
    jk_[..., 3] = np.where(hid, np.maximum(jk_[..., 3] * (1 - out_), 255 * ink_ * (jk_[..., 3] > 0)), jk_[..., 3])
lab_ = ndi.label(jk_[..., 3] > 0)[0]                       # slivers left outside the outline, still under a sleeve edge
under_ = np.maximum.reduce([np.asarray(imgs[n + s_])[..., 3] for n in ("upper_arm_", "forearm_") for s_ in "LR"]) > 0
jk_[(lab_ > 0) & (lab_ != np.bincount(lab_.ravel())[1:].argmax() + 1) & under_, 3] = 0
imgs["jacket"] = img(jk_)
for n_, f_ in FADE.items():                                 # wave arms: soft shoulder seam, only over the jacket
    (x_, y_), (w_, h_) = OFF[n_], f_.size
    under_ = np.asarray(imgs["jacket"].getchannel("A").crop((x_, y_, x_ + w_, y_ + h_)), np.float32) / 255
    a_ = np.array(imgs[n_])
    a_[..., 3] = a_[..., 3] * (1 - under_ * (1 - np.asarray(f_, np.float32) / 255))
    imgs[n_] = Image.fromarray(a_, "RGBA")
# The hair fill under the hanging arms ends in flat strips that show once a wave arm replaces them: drop what the arm hides.
arm_ = np.maximum.reduce([np.asarray(imgs[n + s_])[..., 3] for n in ("upper_arm_", "forearm_", "hand_") for s_ in "LR"])
for n_ in [f"hair_tail_{s_}_{e_}" for s_ in "LR" for e_ in ("end", "top")]:
    a_ = np.array(imgs[n_])
    a_[(arm_ > 128) & (np.asarray(imgs["jacket"])[..., 3] < 250), 3] = 0
    lab_, num_ = ndi.label(a_[..., 3] > 0)
    a_[np.isin(lab_, np.nonzero(np.bincount(lab_.ravel()) < 60)[0]) & (lab_ > 0), 3] = 0      # specks left by the cut
    imgs[n_] = Image.fromarray(a_, "RGBA")
stack =["hair_back", "hair_tail_L_end", "hair_tail_L_top", "hair_tail_R_end", "hair_tail_R_top", "leg_L", "leg_R", "skirt", "neck", "jacket",
         "hand_L", "forearm_L", "upper_arm_L", "hand_R", "forearm_R", "upper_arm_R",
         "hand_fist_L", "hand_relaxed_L", "hand_point_L", "hand_fist_R", "hand_relaxed_R", "hand_point_R",
         "face", "mouth_inside", "mouth_cover_upper", "mouth_cover_lower", "mouth_lip_lower", "mouth_lip_upper", "blush_L", "blush_R"]
for s in "LR":
    stack += [f"{k}_{s}" for k in ("eyewhite", "iris", "lid_closed", "lid_half", "lash_open", "lash_half", "lash_closed")]
stack += ["tear_L", "tear_R", "brows_L", "brows_R", "hair_front_a", "hair_front_b", "hair_front_c", "hair_side_L", "hair_side_R", "ribbon_L", "ribbon_R", "arm_think_L",
          "arm_wave_L", "arm_wave_fore_L", "arm_wave_R", "arm_wave_fore_R",
          "arm_point_L", "arm_stretch_L", "arm_stretch_R"]
ALT = ("lid_closed", "lid_half", "lash_half", "lash_closed", "hand_fist", "hand_relaxed", "hand_point", "blush", "tear", "arm_think", "arm_wave", "arm_point", "arm_stretch")     # alternate eye states: rig-driven, off in the check composites
FRONT = ("hair_front", "hair_side", "ribbon", "brows", "lash", "iris", "eyewhite", "mouth_lip", "forearm", "upper_arm", "hand")
G = {"face": "P_Face", "brows_R": "P_BrowL", "brows_L": "P_BrowR"}
for n in stack:
    if n.startswith("mouth_"): G[n] = "P_Mouth"
for s, g in (("R", "P_EyeL"), ("L", "P_EyeR")):  # Cubism "L" = the character's left = image right
    for k in ("eyewhite", "iris", "lid_closed", "lid_half", "lash_open", "lash_half", "lash_closed"): G[f"{k}_{s}"] = g

def data(i):
    s = io.BytesIO()
    i.save(s, "PNG")
    return s.getvalue()

def composite(skip=(), only=None, bg=(70, 120, 70, 255), extra=()):
    a = Image.new("RGBA", (W, H), bg)
    for n in stack:
        if n.startswith(ALT) and n not in extra: continue
        if n.startswith(skip) or (only and not n.startswith(only)): continue
        a.alpha_composite(imgs[n])
    return a

comp = composite(bg=(0, 0, 0, 0))
xml, cur = [], None
for n in reversed(stack):
    g = G.get(n)
    if g != cur:
        if cur: xml.append("</stack>")
        if g: xml.append(f'<stack name="{g}" opacity="1" visibility="visible">')
        cur = g
    xml.append(f'<layer name="{n}" src="data/{n}.png" x="{OFF.get(n, (0, 0))[0]}" y="{OFF.get(n, (0, 0))[1]}" opacity="1" visibility="visible"/>')
if cur: xml.append("</stack>")
with zipfile.ZipFile(D + "volt3.ora", "w") as z:
    z.writestr("mimetype", "image/openraster", compress_type=zipfile.ZIP_STORED)
    for n in stack: z.writestr(f"data/{n}.png", data(imgs[n]))
    z.writestr("stack.xml", f'<?xml version="1.0"?><image w="{W}" h="{H}" version="0.0.1"><stack>{"".join(xml)}</stack></image>')
    z.writestr("mergedimage.png", data(comp))
    t = comp.copy()
    t.thumbnail((256, 256))
    z.writestr("Thumbnails/thumbnail.png", data(t))

# checks: full | without the front layers (what motion uncovers) | back layers only; then the head in three states
BG = (70, 120, 70, 255)
panels = [composite(bg=BG), composite(skip=FRONT, bg=BG), composite(only=("hair_back", "hair_tail", "neck", "jacket", "skirt", "leg"), bg=BG)]
sheet = Image.new("RGB", (W * 3, H))
for i, p in enumerate(panels): sheet.paste(p.convert("RGB"), (W * i, 0))
sheet.save(D + "volt3_check.png")
hb_ = (150, 20, 500, 420)
extra_half = [f"{k}_{s}" for s in "LR" for k in ("lid_half", "lash_half")]
extra_closed = [f"{k}_{s}" for s in "LR" for k in ("lid_closed", "lash_closed")]
def state(skip_open, extra, shift=0):
    a = Image.new("RGBA", (W, H), BG)
    for n in stack:
        if n.startswith(ALT) and n not in extra: continue
        if n.startswith(skip_open) or (shift and n.startswith("mouth_lip")): continue   # lips follow the covers: left out in the open state
        im_ = imgs[n]
        if shift and n.startswith("mouth_cover"):
            im_ = ImageChops_offset(im_, 0, -shift if n.endswith("upper") else shift)
        a.alpha_composite(im_)
    return a.convert("RGB").crop(hb_)
def ImageChops_offset(im_, dx, dy):
    out = Image.new("RGBA", im_.size, (0, 0, 0, 0)); out.paste(im_, (dx, dy)); return out
heads = [state((), []),
         state(("lash_open",), extra_half), state(("lash_open",), extra_closed, int(np.ptp(np.nonzero(mi_mask.any(1))[0]) / 2) + 3)]   # covers clear the whole interior
hs_ = Image.new("RGB", (hb_[2] - hb_[0], (hb_[3] - hb_[1])) and ((hb_[2] - hb_[0]) * 3, hb_[3] - hb_[1]))
for i, p in enumerate(heads): hs_.paste(p, (i * (hb_[2] - hb_[0]), 0))
hs_.resize((hs_.width * 2, hs_.height * 2), Image.LANCZOS).save(D + "volt3_check_states.png")
print(W, H, "layers", len(stack))

# ================= motion checks: arms swung (what sleeve and cuff overlaps uncover) and the legs with the skirt hidden =================
def pose(angles):
    """Rotate arm layers about their joints: upper arm about the shoulder (top of its box), forearm about the elbow, hand about the wrist."""
    a = Image.new("RGBA", (W, H), BG)
    for n in stack:
        if n.startswith(ALT): continue
        im_ = imgs[n]
        for k, ang_ in angles.items():
            if n == k:
                bb = im_.getchannel("A").getbbox()
                s = n[-1]
                if n.startswith("upper_arm"): c = (bb[0] + bb[2]) / 2, bb[1] + 8
                elif n.startswith("forearm"): c = (bb[0] + bb[2]) / 2, bb[1] + 26
                else: c = (bb[0] + bb[2]) / 2, bb[1] + 4
                im_ = im_.rotate(ang_, resample=Image.BICUBIC, center=c)
        a.alpha_composite(im_)
    return a.convert("RGB")
arm_poses = [pose({}),
             pose({"upper_arm_L": -35, "forearm_L": -35, "hand_L": -35, "upper_arm_R": 35, "forearm_R": 35, "hand_R": 35}),
             pose({"forearm_L": -55, "hand_L": -55, "forearm_R": 55, "hand_R": 55}),
             pose({"upper_arm_L": 30, "forearm_L": 50, "hand_L": 50, "upper_arm_R": -30, "forearm_R": -50, "hand_R": -50})]
sa = Image.new("RGB", (W * 4, H))
for i, p in enumerate(arm_poses): sa.paste(p, (W * i, 0))
sa.save(D + "volt3_check_arms.png")
legs = composite(skip=("skirt", "jacket", "hand", "forearm", "upper_arm", "hair_tail"), bg=BG).convert("RGB")
legs.crop((100, 560, 560, H)).resize((920, (H - 560) * 2), Image.LANCZOS).save(D + "volt3_check_legs.png")

# ================= hand pose check: open, fist, relaxed, pointing (each swapped in for hand_L / hand_R) =================
def hand_swap(pn):
    a = Image.new("RGBA", (W, H), BG)
    for n in stack:
        if n.startswith(ALT): continue
        a.alpha_composite(imgs[f"hand_{pn}_{n[-1]}"] if pn and n in ("hand_L", "hand_R") else imgs[n])
    return a.convert("RGB").crop((0, 560, 640, 940))
sp = Image.new("RGB", (640 * 4, 380))
for i, pn in enumerate((None, "fist", "relaxed", "point")): sp.paste(hand_swap(pn), (640 * i, 0))
sp.save(D + "volt3_check_hands.png")

# thinking check: the painted arm replaces the left arm
th_ = composite(skip=("hand_L", "forearm_L", "upper_arm_L"), extra=("arm_think_L",))
assert imgs["arm_think_L"].getpixel((int(THINK_CV[0][0]), int(THINK_CV[0][1])))[3] > 250, "thinking arm misses the shoulder joint"
th_.convert("RGB").crop((0, 0, W, 800)).save(D + "volt3_check_think.png")

# point and stretch check: each painted pose with the arms it replaces hidden
pc_ = Image.new("RGB", (2 * 1100, 900), BG[:3])
for i, (skip_, extra_) in enumerate(((("hand_L", "forearm_L", "upper_arm_L"), ("arm_point_L",)),
                                     (("hand_", "forearm", "upper_arm"), ("arm_stretch_L", "arm_stretch_R")))):
    a_ = Image.new("RGBA", (1100, 900), BG)
    for n in stack:
        if n.startswith(skip_) or (n.startswith(ALT) and n not in extra_): continue
        ox_, oy_ = OFF.get(n, (0, 0))
        a_.alpha_composite(imgs[n].crop((0, 0, min(imgs[n].width, 876 - ox_), imgs[n].height)), (226 + ox_, oy_))
    pc_.paste(a_.convert("RGB"), (1100 * i, 0))
pc_.save(D + "volt3_check_poses.png")

# expression check: head with blush, tears, and both
def head_x(extra):
    a = Image.new("RGBA", (W, H), BG)
    for n in stack:
        if n.startswith(ALT) and not n.startswith(tuple(extra)): continue
        a.alpha_composite(imgs[n])
    return a.convert("RGB").crop(hb_)
ex_ = Image.new("RGB", ((hb_[2] - hb_[0]) * 3, hb_[3] - hb_[1]))
for i, e in enumerate((("blush",), ("tear",), ("blush", "tear"))): ex_.paste(head_x(e), (i * (hb_[2] - hb_[0]), 0))
ex_.resize((ex_.width * 2, ex_.height * 2), Image.LANCZOS).save(D + "volt3_check_expr.png")
