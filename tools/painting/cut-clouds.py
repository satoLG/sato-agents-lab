"""Cuts the painted clouds, and the hand that painted them, out of the picture
the meadow by the sea is after (meadow.jpg, beside this file).

  python tools/painting/cut-clouds.py        (needs Pillow, numpy and scipy)

It writes, into static/textures/seaside/:
  clouds.webp        the clouds as painted, cut from the sky; one atlas
  clouds-relief.webp how far each spot of them stands out towards the viewer
  brush.webp         the strokes of the sky, as a tile: light and dark around grey

The atlas (static/js/seaside-clouds.js knows the places): the great cloud, a
tower, a low bank, and streaks. Where the picture's frame or the hill cut a
cloud, it gets an edge of puffs, and its foot is painted on and thins out into
the haze.
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "static", "textures", "seaside")
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

pic = np.asarray(Image.open(os.path.join(HERE, "meadow.jpg")).convert("RGB")).astype("f4") / 255
H, W = pic.shape[:2]
yy, xx = np.mgrid[0:H, 0:W].astype("f4")


def sky_behind():
    """The blue behind the clouds: a smooth surface through where there are none."""
    clear = (xx < 640) & (yy < 460) | (yy < 90) | (xx < 980) & (yy < 440) | (xx > 340) & (xx < 640) & (yy > 480) & (yy < 590)
    s, t = xx / W, yy / H
    terms = np.stack([np.ones_like(s), s, t, s * t, t * t, t * t * t, s * s], -1)
    return np.stack([terms @ np.linalg.lstsq(terms[clear][::37], pic[..., c][clear][::37], rcond=None)[0] for c in range(3)], -1)


sky = sky_behind()
# Clouds hold more red than the blue behind them, wherever they are painted.
over = nd.gaussian_filter(pic[..., 0] - sky[..., 0], 0.8)
cover = smooth(0.09, 0.2, over)
# The bushes on the crest stand before the great cloud's foot: paint it on there.
bush = nd.binary_dilation(((pic[..., 1] > pic[..., 2] - 0.03) & (pic[..., 0] < 0.72) | (pic[..., 2] < 0.66)) & (xx > 700) & (yy > 560) & (yy < 700), iterations=5)
at = nd.distance_transform_edt(bush, return_distances=False, return_indices=True)
pic = np.where(bush[..., None], nd.gaussian_filter(pic[at[0], at[1]], (2, 5, 0)), pic)
cover = np.where(bush, 1, cover)


def ball_edge(circles):
    """Inside a heap of balls [x, y, radius], with a ragged rim."""
    rng = np.random.default_rng(5)
    rag = nd.gaussian_filter(rng.standard_normal((H, W)), 5) * 46 + nd.gaussian_filter(rng.standard_normal((H, W)), 1.6) * 5
    far = np.full((H, W), 1e9, "f4")
    for x, y, r in circles:
        far = np.minimum(far, np.hypot(xx - x, yy - y) - r)
    return smooth(1.6, -1.6, far + rag)


def solid(mask):
    """The one great piece of it, without holes."""
    parts, n = nd.label(mask > 0.5)
    big = parts == 1 + np.argmax(nd.sum(mask > 0.5, parts, range(1, n + 1)))
    return np.where(nd.binary_dilation(nd.binary_fill_holes(big), iterations=2), np.maximum(mask, nd.gaussian_filter(nd.binary_erosion(nd.binary_fill_holes(big), iterations=2).astype("f4"), 0.8)), 0)


def cut(box, keep=None, foot=(640, 690), drop=0, whole=True):
    """One cloud: its colours with the blue taken out of its rim, its cover."""
    x0, y0, x1, y1 = box
    colour, mask = pic.copy(), (solid(cover * (yy < 700)) if whole else cover.copy())
    # Under the hill's crest there is no more cloud: go on with what is above it.
    f0, f1 = foot
    for y in range(f1, min(H, y1)):
        up = max(0, 2 * f1 - y - 1)
        colour[y], mask[y] = colour[up], mask[up]
    if keep is not None:
        mask = mask * keep
    # A streak that runs into it is not part of it.
    if whole:
        mask = mask * np.where(yy > 600, smooth(735, 830, xx), 1)
    # The rim takes the colour of the cloud beside it.
    inner = mask > 0.92
    near = nd.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    colour = np.where(inner[..., None], colour, nd.gaussian_filter(colour[near[0], near[1]], (1.2, 1.2, 0)))
    if drop:
        mask = mask * smooth(f1 + drop, f0, yy + nd.gaussian_filter(np.random.default_rng(3).standard_normal((H, W)), (5, 26)) * 260)
    return colour[y0:y1, x0:x1], mask[y0:y1, x0:x1]


def relief(colour, mask):
    """The cloud as a heap of balls: round where it is wide, and each painted
    puff, warm on the side of the light, a ball of its own."""
    deep = nd.distance_transform_edt(np.pad(mask > 0.5, 1))[1:-1, 1:-1]
    body = np.sqrt(np.clip(deep / 190, 0, 1))
    warm = nd.gaussian_filter(colour[..., 0] - colour[..., 2] * 0.72, 6)
    puffs = nd.gaussian_filter(warm, 7) - nd.gaussian_filter(warm, 60)
    return np.clip(body * 0.72 + puffs * 1.1 * smooth(0, 40, deep) + 0.06, 0, 1)


if __name__ == "__main__":
    atlas, high = np.zeros((1024, 2048, 4), "f4"), np.zeros((1024, 2048), "f4")

    def lay(at, colour, mask):
        x, y = at
        h, w = mask.shape
        atlas[y:y + h, x:x + w] = np.dstack([colour, mask])
        high[y:y + h, x:x + w] = relief(colour, mask)
        print("piece", at, (w, h))

    # The great cloud; the frame of the picture cut it on the right.
    side = ball_edge([(1000, 420, 330), (1290, 260, 240), (1500, 330, 128), (1420, 470, 190), (1560, 470, 78), (1480, 610, 150), (1590, 590, 62), (900, 640, 260), (1200, 640, 260), (1575, 690, 90)])
    lay((4, 4), *cut((676, 84, 1672, 800), side, (640, 690), 95))
    # Its tower alone.
    tower = ball_edge([(1230, 220, 150), (1340, 220, 150), (1130, 370, 130), (1290, 380, 150), (1440, 380, 110), (1180, 440, 90)])
    lay((1008, 4), *cut((988, 84, 1560, 560), tower, (430, 470), 60))
    # The low bank in front of it.
    bank = ball_edge([(905, 585, 122), (1010, 600, 95), (1110, 620, 90), (1210, 610, 82), (800, 690, 120), (1300, 680, 70), (1020, 700, 120), (1180, 700, 110)])
    lay((1008, 500), *cut((676, 456, 1390, 800), bank, (640, 690), 95))
    # Streaks, low over the horizon.
    streaks = (xx < 860) & (yy > 590) & (yy < 690)
    lay((4, 850), *cut((340, 592, 840, 690), streaks.astype("f4") * smooth(775, 690, xx + yy * 0 + (yy - 640) * 0.6), (900, 940), whole=False))
    left = (xx < 345) & (yy > 465) & (yy < 612)
    lay((520, 850), *cut((0, 468, 345, 612), left.astype("f4") * smooth(0, 40, xx), (900, 940), whole=False))

    # Clear texels take the colour beside them, so that no dark rim shows.
    empty = atlas[..., 3] < 0.02
    near = nd.distance_transform_edt(empty, return_distances=False, return_indices=True)
    atlas[..., :3] = atlas[near[0], near[1], :3]
    Image.fromarray((np.clip(atlas, 0, 1) * 255 + 0.5).astype("u1"), "RGBA").save(os.path.join(OUT, "clouds.webp"), quality=88, method=6, exact=True)
    low = nd.gaussian_filter(high, 3)[::4, ::4]
    Image.fromarray((low * 255 + 0.5).astype("u1")).save(os.path.join(OUT, "clouds-relief.webp"), quality=90, method=6)

    # The strokes: what is left of the open sky without its slow change of blue.
    patch = pic[10:430, 20:680].mean(-1)
    patch = patch - nd.gaussian_filter(patch, 34)
    size = 512
    # A tile: the picture over itself, moved by half, where its border is.
    big = nd.zoom(patch, (size * 1.25 / patch.shape[0],) * 2, order=1)
    tile, moved = big[:size, :size], big[64:64 + size, 250:250 + size]
    wrap = np.roll(moved, (size // 2, size // 2), (0, 1))
    v, u = np.mgrid[0:size, 0:size] / size
    centre = smooth(0, 0.22, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)))
    tile = tile * centre + wrap * (1 - centre)
    tile = tile / (tile.std() * 6) + 0.5
    Image.fromarray((np.clip(tile, 0, 1) * 255 + 0.5).astype("u1")).save(os.path.join(OUT, "brush.webp"), quality=80, method=6)
    for name in ("clouds", "clouds-relief", "brush"):
        print(name, os.path.getsize(os.path.join(OUT, name + ".webp")))
