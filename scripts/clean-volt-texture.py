"""Phase 45: fixes what the layer split left in Volt's texture atlas: forehead marks, arm outline, a hole in the skirt.
Edits the exported atlas in place, so run it again after every Cubism re-export (needs numpy and opencv-python):
python scripts/clean-volt-texture.py <texture_00.png>..."""
import sys

import cv2
import numpy as np

# Atlas px (2048 atlas): the face piece from the forehead to between the eyes. The nose and mouth lie below it.
X0, Y0, X1, Y1 = 890, 95, 1010, 170

for path in sys.argv[1:]:
    img = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    roi = img[Y0:Y1, X0:X1]
    # Stay clear of the jaw and cheek outline.
    inner = cv2.erode((roi[..., 3] == 255).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    lum = cv2.cvtColor(roi[..., :3], cv2.COLOR_BGR2GRAY)
    # Closing removes dark details narrower than the kernel, so the difference is what the leftovers add to the skin.
    skin = cv2.morphologyEx(lum, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    marks = ((skin.astype(int) - lum) > 4) & inner
    mask = cv2.dilate(marks.astype(np.uint8), np.ones((3, 3), np.uint8)) & inner.astype(np.uint8)
    roi[..., :3] = cv2.inpaint(roi[..., :3].copy(), mask, 4, cv2.INPAINT_TELEA)
    repainted = int(mask.sum())

    # Thinking arm (bottom-left piece, atlas px): the painted art has no dark outline, so draw one along its alpha edge.
    ax0, ay0, ax1, ay1 = 60, 1660, 320, 1990
    arm = img[ay0:ay1, ax0:ax1]
    solid = (arm[..., 3] > 128).astype(np.uint8)
    rim = (solid > 0) & (cv2.erode(solid, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))) == 0)
    w = cv2.GaussianBlur(rim.astype(np.float32), (0, 0), 0.8)[..., None] * 0.9
    arm[..., :3] = (arm[..., :3] * (1 - w) + arm[..., :3] * 0.28 * w).astype(np.uint8)

    # Skirt (atlas px): a rectangle was left unpainted where the coat hides it at rest. Fill it along the slant of the pleat.
    y0, y1, k = 978, 1017, 0.18
    for y in range(y0 + 1, y1):
        t = (y - y0) / (y1 - y0)
        for x in range(1296, 1313):
            top = img[y0, round(x - k * (y - y0))].astype(float)
            bottom = img[y1, round(x + k * (y1 - y))].astype(float)
            img[y, x] = np.round(top * (1 - t) + bottom * t)

    cv2.imwrite(path, img, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print(path, repainted, "px changed")
