"""Phase 45: removes what the layer split left in Volt's texture atlas: outlines of bangs, brows and lashes on the face,
eye-white and lash pieces (specks when the head turns) and filler stubs on the pigtails (jagged hair when they swing).
Edits the exported atlas in place, so run it again after every Cubism re-export (needs numpy and opencv-python):
python scripts/clean-volt-texture.py <texture_00.png>..."""
import sys

import cv2
import numpy as np

# Atlas px (2048 atlas): the face piece from the forehead to the cheeks, and the nose, which must stay.
X0, Y0, X1, Y1 = 1115, 305, 1290, 445
NOSE = (1189, 402, 1210, 430)
# One box around each lash piece. Thin bits (bang tips, hair outlines) went there with the lashes.
LASHES = [(780, 640, 842, 686), (1296, 368, 1358, 410)]
EYEWHITES = [(1298, 426, 1348, 461), (907, 518, 957, 554)]
# Flat-ended fill on each pigtail piece, meant to stay behind a sleeve; it swings out with the hair.
TAIL_STUBS = [
    [(14, 748), (40, 730), (61, 720), (80, 713), (117, 690), (129, 690), (138, 703), (133, 707), (117, 708), (80, 724), (61, 735),
     (56, 733), (31, 748), (20, 754)],
    [(493, 780), (507, 758), (511, 745), (522, 726), (525, 719), (535, 699), (538, 687), (542, 687), (544, 713), (530, 726),
     (525, 740), (526, 750), (512, 773), (500, 785), (495, 783)],
]

for path in sys.argv[1:]:
    img = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    roi = img[Y0:Y1, X0:X1]
    # Stay clear of the jaw and cheek outline.
    inner = cv2.erode((roi[..., 3] == 255).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    lum = cv2.cvtColor(roi[..., :3], cv2.COLOR_BGR2GRAY)
    # Closing removes dark details narrower than the kernel, so the difference is what the leftovers add to the skin.
    skin = cv2.morphologyEx(lum, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    marks = ((skin.astype(int) - lum) > 4) & inner
    nx0, ny0, nx1, ny1 = NOSE
    marks[ny0 - Y0:ny1 - Y0, nx0 - X0:nx1 - X0] = False
    mask = cv2.dilate(marks.astype(np.uint8), np.ones((3, 3), np.uint8)) & inner.astype(np.uint8)
    roi[..., :3] = cv2.inpaint(roi[..., :3].copy(), mask, 4, cv2.INPAINT_TELEA)
    repainted = int(mask.sum())

    for x0, y0, x1, y1 in EYEWHITES:
        roi = img[y0:y1, x0:x1]
        inner = cv2.erode((roi[..., 3] == 255).astype(np.uint8), np.ones((3, 3), np.uint8))
        lum = cv2.cvtColor(roi[..., :3], cv2.COLOR_BGR2GRAY)
        skin = cv2.morphologyEx(lum, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
        mask = cv2.dilate((((skin.astype(int) - lum) > 12) & (inner > 0)).astype(np.uint8), np.ones((3, 3), np.uint8)) & inner
        roi[..., :3] = cv2.inpaint(roi[..., :3].copy(), mask, 3, cv2.INPAINT_TELEA)
        repainted += int(mask.sum())

    for x0, y0, x1, y1 in LASHES:
        alpha = img[y0:y1, x0:x1, 3]
        # The lash is the largest thick shape; keep it with a 2 px rim and drop the rest.
        thick = cv2.morphologyEx((alpha > 127).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        _, labels, stats, _ = cv2.connectedComponentsWithStats(thick)
        lash = (labels == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
        drop = (cv2.dilate(lash, np.ones((5, 5), np.uint8)) == 0) & (alpha > 0)
        alpha[drop] = 0
        repainted += int(drop.sum())

    for stub in TAIL_STUBS:
        hole = np.zeros(img.shape[:2], np.uint8)
        cv2.fillPoly(hole, [np.array(stub)], 1)
        drop = (hole > 0) & (img[..., 3] > 0)
        img[drop, 3] = 0
        repainted += int(drop.sum())

    cv2.imwrite(path, img, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print(path, repainted, "px changed")
