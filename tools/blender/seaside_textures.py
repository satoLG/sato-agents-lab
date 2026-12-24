"""Paint the surfaces and the pictures of the house by the sea.

`surfaces.webp` is a strip of 512 px tiles, one under another, that repeat
without seams and that the page loads as a texture array (LAYERS here and in
static/js/seaside-materials.js). They are meant to look painted by hand: flat
gouache with visible strokes, seams and grain drawn in pencil over it. Most are
near white, so that each piece's own colour tints them; the plaid, the quilt,
the rug and the wallpaper bring their own. `art.webp` holds what hangs on the
walls and stands on the shelves: posters, covers, spines, notes. All of it is
invented here; none of it is, or refers to, an existing work.

Needs numpy and Pillow; build_seaside.py calls `write()`.
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from forest_textures import SIZE, blur, cells, hexc, mix, noise, step, strands, warp

LAYERS = ["paint", "planks", "wood", "tiles", "roof", "cloth", "plaid", "quilt", "rug", "stone", "paper", "wicker", "leafy", "smooth", "slab"]
Y, X = (np.mgrid[0:SIZE, 0:SIZE] + 0.5) / SIZE
INK = "#4a3428"


def strokes(seed, length=70, width=7, count=1500, slant=0.25, vertical=False):
    """Overlapping brush strokes, 0..1: the tone of each one that shows."""
    h, tone = strands(count, seed, length, width, slant, vertical)
    return blur(tone, 1.2)


def pencil(seed, sx=16, sy=1, share=0.25):
    """Fine, broken pencil hatching along x, 0..1."""
    lines = noise(seed, 0.5, sy, sx, 8)
    return step(lines, 0.62 - share * 0.2, 0.8)


def grey(v):
    return np.repeat(np.clip(v, 0, 1)[..., None], 3, -1)


def paint():
    s, big = strokes(1, 90, 12, 1100, 0.5), noise(2, 2.4, 1, 1, 1, 12)
    v = 0.9 + 0.09 * (s - 0.5) + 0.12 * (big - 0.5)
    c = grey(v) * mix(np.ones(3), hexc("#fff4dc"), 0.7 * step(big, 0.45, 0.7))
    return c * (1 - 0.05 * pencil(3, 10, 2))[..., None]


def boards(count, seed, joints=1):
    """Boards along x: distance to their seams, which board, its own tones."""
    rng = np.random.default_rng(seed)
    wob = (noise(seed + 1, 2.2, 1, 1, 1, 6) - 0.5) * 0.012
    row = np.floor((Y + wob) * count).astype(int) % count
    across = ((Y + wob) * count) % 1
    seam = np.minimum(across, 1 - across) / count * SIZE
    shift, joint, piece = rng.random(count), np.full(X.shape, 99.0), row * 7
    for k in range(joints):
        at = (shift[row] + (k + 0.3 * rng.random(count)[row]) / joints) % 1
        d = np.abs((X - at + 0.5) % 1 - 0.5) * SIZE
        joint = np.minimum(joint, d)
        piece = piece + ((X - at) % 1 > 0.5) * (k + 1)
    tones = rng.random((count * 7 + 20, 3))
    return seam, joint, tones[piece]


def planks():
    seam, joint, tone = boards(8, 11)
    grain = noise(12, 1.3, 1, 14, 2)
    v = 0.86 + 0.13 * (tone[..., 0] - 0.5) + 0.16 * (grain - 0.5) + 0.05 * (strokes(13, 150, 5, 900, 0.03, False) - 0.5)
    c = grey(v) * mix(hexc("#fff0d8"), hexc("#ffe2c0"), tone[..., 1])
    line = np.maximum(1 - step(seam + 1.2 * (noise(14, 1, 1, 1, 6) - 0.5), 0.5, 2.6), (1 - step(joint, 0.4, 2.0)) * 0.9)
    c = mix(c, hexc("#4d2d1c"), 0.78 * line)
    c = mix(c, hexc("#6d4024"), 0.3 * pencil(15, 24, 1, 0.5))
    # Light caught along the upper edge of each board.
    return np.clip(c + 0.06 * (step(seam, 2, 4) * (1 - step(seam, 5, 9)))[..., None], 0, 1)


def wood():
    wave = (noise(21, 2.4, 1, 1, 1, 5) - 0.5)
    rings = 0.5 + 0.5 * np.sin((Y * 11 + wave * 2.6) * 2 * np.pi)
    v = 0.9 + 0.05 * (rings - 0.5) + 0.08 * (noise(22, 1.4, 1, 10, 2) - 0.5)
    c = grey(v) * hexc("#fff1dd")
    line = step(rings, 0.9, 0.995) * step(noise(23, 1.6, 1, 4, 2), 0.42, 0.6)
    c = mix(c, hexc("#6b3f22"), 0.42 * line)
    return mix(c, hexc("#7a4a28"), 0.16 * pencil(24, 20, 1, 0.4))


def tiles():
    n = 4
    wob = (noise(31, 2, 1, 1, 2, 9) - 0.5) * 0.01
    u, v = ((X + wob) * n) % 1, ((Y + wob) * n) % 1
    edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) / n * SIZE
    tone = np.random.default_rng(32).random((n, n))[np.floor((Y + wob) * n).astype(int) % n, np.floor((X + wob) * n).astype(int) % n]
    c = grey(0.86 + 0.2 * (tone - 0.5) + 0.1 * (strokes(33, 40, 6, 1300, 0.7) - 0.5))
    # A gleam in the corner of each, laid with one dab.
    gleam = step(1 - np.hypot(u - 0.27, (v - 0.25) * 1.5) / 0.2, 0, 0.6)
    c = np.clip(c + 0.13 * gleam[..., None], 0, 1)
    c = mix(c, hexc("#e9e6d2"), 1 - step(edge, 1.5, 4.2))
    return mix(c, hexc("#50604a"), 0.45 * step(edge, 2.5, 4) * (1 - step(edge, 4.6, 6.4)))


def roof():
    # Rounded clay tiles in courses, each laid over the next one down.
    rows, across = 6, 8
    wob = (noise(41, 2, 1, 1, 2, 8) - 0.5) * 0.02
    y = (Y + wob * 0.6) * rows
    r = np.floor(y).astype(int)
    x = (X + wob) * across + 0.5 * (r % 2)
    k = np.floor(x).astype(int)
    u, v = x % 1 - 0.5, y % 1
    tone = np.random.default_rng(42).random((rows, across, 2))[r % rows, k % across]
    lip = 0.86 - 0.62 * (1 - np.sqrt(np.clip(1 - (u * 1.96) ** 2, 0, 1)))
    c = grey(0.84 + 0.24 * (tone[..., 0] - 0.5) + 0.13 * (0.5 - v) + 0.08 * (strokes(43, 40, 6, 1200, 0.3, True) - 0.5))
    c *= mix(hexc("#ffffff"), hexc("#ffe3cf"), tone[..., 1])
    past = v - lip
    c = mix(c, c * 0.62, step(past, 0.0, 0.03))
    line = np.maximum(1 - step(np.abs(past), 0.012, 0.045), (1 - step(np.abs(np.abs(u) - 0.5), 0.012, 0.04)) * (past < 0))
    return mix(c, hexc("#5a241c"), 0.7 * line)


def cloth():
    weave = 0.5 + 0.25 * np.sin(X * 2 * np.pi * 64) + 0.25 * np.sin(Y * 2 * np.pi * 64)
    v = 0.91 + 0.05 * (weave - 0.5) + 0.1 * (noise(51, 2.2, 1, 1, 1, 10) - 0.5) + 0.07 * (strokes(52, 60, 7, 1300, 0.6) - 0.5)
    return grey(v)


def plaid():
    base = mix(hexc("#f6ecd0"), hexc("#efe0b8"), noise(61, 2.2))
    def band(t, at, w):
        d = np.abs((t - at + 0.5) % 1 - 0.5)
        return 1 - step(d + 0.004 * (noise(62, 1.4) - 0.5), w * 0.82, w)
    c = base
    for t in (X, Y):
        for at in (0.0, 0.5):
            c = mix(c, hexc("#e9a93f"), 0.62 * band(t, at + 0.12, 0.055))
            c = mix(c, hexc("#2f8c92"), 0.72 * band(t, at + 0.33, 0.02))
            c = mix(c, hexc("#2f8c92"), 0.5 * band(t, at + 0.40, 0.009))
    return np.clip(c * (0.95 + 0.1 * strokes(63, 50, 5, 1300, 0.5))[..., None], 0, 1)


def quilt():
    n = 4
    wob = (noise(71, 2, 1, 1, 2, 8) - 0.5) * 0.014
    gx, gy = (X + wob) * n, (Y - wob) * n
    i, j = np.floor(gx).astype(int) % n, np.floor(gy).astype(int) % n
    u, v = gx % 1, gy % 1
    palette = np.array([hexc(c) for c in ("#f4e8cd", "#7fb4c4", "#e88f6b", "#f2c45f", "#547f9e", "#e9d3b0")])
    rng = np.random.default_rng(72)
    a, b = palette[rng.integers(0, 6, (n, n))][j, i], palette[rng.integers(0, 6, (n, n))][j, i]
    kind = np.random.default_rng(73).integers(0, 3, (n, n))[j, i]
    inside = np.where(kind == 0, u + v < 1, np.where(kind == 1, np.hypot(u - 0.5, v - 0.5) < 0.29, np.abs(u - 0.5) + np.abs(v - 0.5) < 0.36))
    c = np.where(inside[..., None], a, b)
    edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    stitch = (1 - step(np.abs(edge - 0.075), 0.006, 0.016)) * (np.sin((X + Y) * 2 * np.pi * 40) > -0.2)
    c = mix(c, hexc("#fff8e6"), 0.75 * stitch)
    c = c * (0.8 + 0.2 * step(edge, 0.0, 0.11))[..., None]
    return np.clip(c * (0.93 + 0.14 * strokes(74, 50, 6, 1300, 0.6))[..., None], 0, 1)


def rug():
    # Rounded waves around a small sun, in wool. Used once over the whole rug.
    x, y = X * 2 - 1, Y * 2 - 1
    c = np.zeros((SIZE, SIZE, 3)) + hexc("#f1e2c0")
    d = np.maximum(np.abs(x), np.abs(y)) + 0.01 * np.sin((x + y) * 20)
    c = np.where((d > 0.86)[..., None], hexc("#2f7f8a"), c)
    c = np.where(((d > 0.79) & (d < 0.82))[..., None], hexc("#d9733f"), c)
    inner = d < 0.77
    for k, (tone, base) in enumerate((("#9fcdc6", 0.02), ("#5ba6ab", 0.24), ("#3b8791", 0.46), ("#2f6f80", 0.66))):
        f = x * (5 + k) * 1.6 + k * 1.1
        crest = base - 0.075 * np.abs(np.sin(f)) ** 0.7
        c = np.where((inner & (y > crest))[..., None], hexc(tone), c)
        c = np.where((inner & (np.abs(y - crest) < 0.014))[..., None], hexc("#fbf3dc"), c)
    sun = np.hypot(x, y + 0.34)
    c = np.where((inner & (sun < 0.2))[..., None], hexc("#ec8a4b"), c)
    ray = (np.abs(((np.arctan2(y + 0.34, x) / np.pi * 8) % 1) - 0.5) < 0.17) & (sun > 0.25) & (sun < 0.33)
    c = np.where((inner & ray & (y < -0.1))[..., None], hexc("#f1b24a"), c)
    c = blur(c, 0.8)
    wool = noise(81, 0.6, 1, 1, 40)
    return np.clip(c * (0.84 + 0.3 * wool)[..., None], 0, 1)


def stone():
    wx, wy = (noise(91, 2.1, 1, 1, 1, 7) - 0.5) * 60, (noise(92, 2.1, 1, 1, 1, 7) - 0.5) * 60
    d1, d2, who, tint = cells(5, 93, 1.4, 0.75)
    gap, who = warp(d2 - d1, wx, wy), warp(who.astype(float), np.round(wx), np.round(wy)).round().astype(int) % len(tint)
    c = grey(0.82 + 0.28 * (tint[who, 0] - 0.5) + 0.14 * (strokes(94, 40, 8, 1300, 0.7) - 0.5))
    c *= mix(hexc("#fff6e6"), hexc("#e6ecf2"), tint[who, 1])
    c = np.clip(c + 0.1 * (step(gap, 0.12, 0.22) * (1 - step(gap, 0.24, 0.42)))[..., None], 0, 1)
    c = mix(c, hexc("#5b5a4c"), 0.85 * (1 - step(gap, 0.035, 0.11)))
    return mix(c, hexc("#8ea05c"), 0.55 * step(noise(95, 2), 0.58, 0.72) * (1 - step(gap, 0.06, 0.3)))


def paper():
    # Wallpaper: pale stripes and, between them, sprigs and little sails.
    c = mix(hexc("#f8efcf"), hexc("#f3e6bd"), step(np.abs((X * 4) % 1 - 0.5), 0.2, 0.26))
    c = mix(c, hexc("#dba35c"), 0.5 * (1 - step(np.abs(np.abs((X * 4) % 1 - 0.5) - 0.235), 0.006, 0.02)))
    image = Image.fromarray((c * 255).astype("uint8")).resize((SIZE * 2, SIZE * 2), Image.LANCZOS)
    draw = ImageDraw.Draw(image)
    for k in range(4):
        for m in range(4):
            x, y = (k + 0.5) * SIZE / 2, ((m + 0.5 * (k % 2)) % 4) * SIZE / 2 + 60
            if (k + m) % 2:
                for a in (-0.9, -0.3, 0.3, 0.9):
                    ex, ey = x + math.sin(a) * 34, y - math.cos(a) * 34
                    draw.line([x, y + 26, ex, ey], fill="#7f9a5a", width=4)
                    draw.ellipse([ex - 9, ey - 13, ex + 9, ey + 9], fill="#94ad66")
            else:
                draw.polygon([(x - 26, y + 14), (x + 26, y + 14), (x + 16, y + 28), (x - 16, y + 28)], fill="#c9704a")
                draw.polygon([(x - 2, y + 8), (x - 2, y - 34), (x - 26, y + 8)], fill="#6fa3ad")
                draw.polygon([(x + 4, y + 8), (x + 4, y - 26), (x + 22, y + 8)], fill="#8fbcc0")
    c = np.asarray(image.resize((SIZE, SIZE), Image.LANCZOS), float) / 255
    return np.clip(c * (0.94 + 0.12 * strokes(101, 80, 9, 1100, 0.4))[..., None], 0, 1)


def wicker():
    n = 12
    a, b = X * n, Y * n
    over = (np.floor(a) + np.floor(b)) % 2 == 0
    round_ = np.where(over, np.sin((b % 1) * np.pi), np.sin((a % 1) * np.pi)) ** 0.6
    ends = np.where(over, np.sin((a % 1) * np.pi), np.sin((b % 1) * np.pi)) ** 0.4
    v = round_ * ends
    return mix(hexc("#6a4323"), hexc("#fff0d2"), step(v, 0.1, 0.75)) * (0.9 + 0.15 * noise(111, 1, 1, 1, 8))[..., None]


def leafy():
    # Dabs of the brush, dark ones first, that read as many small leaves.
    rng = np.random.default_rng(121)
    big = 2
    image = Image.new("RGB", (SIZE * big, SIZE * big), "#6d6d6d")
    draw = ImageDraw.Draw(image)
    for k in range(2600):
        t = k / 2600
        x, y, turn, l = rng.random() * SIZE * big, rng.random() * SIZE * big, rng.random() * 6.28, (30 + 22 * rng.random()) * (1.1 - 0.35 * t)
        v = int(255 * np.clip(0.42 + 0.5 * t + rng.normal(0, 0.07), 0, 1))
        pts = [(math.cos(turn + a) * l * r, math.sin(turn + a) * l * r) for a, r in ((0, 1), (0.42, 0.62), (1.4, 0.3), (3.14, 0.5), (4.88, 0.3), (5.86, 0.62))]
        for ox in (-SIZE * big, 0, SIZE * big):
            for oy in (-SIZE * big, 0, SIZE * big):
                if -60 < x + ox < SIZE * big + 60 and -60 < y + oy < SIZE * big + 60:
                    draw.polygon([(x + ox + p, y + oy + q) for p, q in pts], fill=(v, v, int(v * 0.92)))
    return np.asarray(image.resize((SIZE, SIZE), Image.LANCZOS), float) / 255


def smooth():
    v = 0.94 + 0.06 * (noise(131, 2.3, 1, 1, 1, 9) - 0.5) + 0.045 * (strokes(132, 110, 14, 800, 0.5) - 0.5)
    return grey(v)


def slab():
    v = 0.83 + 0.16 * (noise(141, 2, 1, 1, 1, 24) - 0.5) + 0.12 * (strokes(142, 120, 5, 1600, 0.12) - 0.5) + 0.1 * (noise(143, 0.6, 1, 1, 40) - 0.5)
    c = grey(v) * hexc("#fbf6ec")
    d1, d2, _, _ = cells(4, 144)
    crack = (1 - step(warp(d2 - d1, (noise(145, 1.8) - 0.5) * 110, (noise(146, 1.8) - 0.5) * 110), 0.0, 0.022)) * step(noise(147, 2), 0.52, 0.62)
    return mix(c, hexc("#59554c"), 0.6 * crack)


# ---- pictures ----------------------------------------------------------------
ART = 1024
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
# Where each picture is in the atlas: x, y, width, height in pixels.
FRAMES = {
    "poster-whale": (0, 0, 288, 400), "poster-comet": (288, 0, 288, 400), "poster-light": (576, 0, 288, 400),
    "chart": (0, 400, 384, 256), "photo-a": (384, 400, 160, 128), "photo-b": (544, 400, 160, 128), "note-a": (704, 400, 80, 96), "note-b": (784, 400, 80, 96), "calendar": (384, 528, 160, 128),
    "record": (544, 528, 128, 128), "plate": (672, 528, 160, 64), "sign": (672, 592, 192, 64),
    **{f"cover-{i}": (864 if i < 4 else (i - 4) * 114, (i * 164) if i < 4 else 656, 114, 164) for i in range(8)},
    **{f"spines-{i}": (0 if i < 2 else 512, 820 + (i % 2) * 102, 512, 102) for i in range(4)},
}


def _font(size):
    try:
        return ImageFont.truetype(FONT, size)
    except OSError:
        return ImageFont.load_default(size)


def _sky(w, h, top, bottom):
    t = np.linspace(0, 1, h)[:, None, None]
    return Image.fromarray(((hexc(top) * (1 - t) + hexc(bottom) * t) * np.ones((1, w, 1)) * 255).astype("uint8"))


def _puff(d, x, y, s, fill):
    for dx, dy, r in ((-1.2, 0.1, 0.6), (-0.5, -0.35, 0.85), (0.4, -0.5, 1), (1.2, -0.05, 0.7), (0.2, 0.15, 0.8)):
        d.ellipse([x + (dx - r) * s, y + (dy - r) * s, x + (dx + r) * s, y + (dy + r * 0.8) * s], fill=fill)


def _glyphs(d, x, y, s, n, fill, seed, vertical=True):
    """Made-up lettering: a few strokes in a square, no real alphabet."""
    rng = np.random.default_rng(seed)
    for k in range(n):
        ox, oy = (x, y + k * s * 1.25) if vertical else (x + k * s * 1.2, y)
        w = max(2, int(s * 0.15))
        kind = rng.integers(0, 5)
        d.line([ox, oy + s * 0.2, ox + s, oy + s * 0.12], fill=fill, width=w)
        if kind != 1:
            d.line([ox + s * 0.52, oy, ox + s * (0.2 if kind == 2 else 0.5), oy + s], fill=fill, width=w)
        if kind in (0, 3):
            d.line([ox + s * 0.1, oy + s * 0.58, ox + s * 0.92, oy + s * 0.52], fill=fill, width=w)
        if kind in (1, 2, 4):
            d.arc([ox + s * 0.1, oy + s * 0.3, ox + s * 0.95, oy + s], 200, 90, fill=fill, width=w)


def _whale(w, h):
    im = _sky(w, h, "#2c7f9c", "#f7d9a0"); d = ImageDraw.Draw(im)
    for x, y, s, c in ((60, 330, 46, "#fdf3dc"), (220, 350, 56, "#fbe7c4"), (130, 392, 70, "#fff8e8"), (250, 90, 26, "#d8ecea")):
        _puff(d, x, y, s, c)
    d.ellipse([44, 150, 232, 262], fill="#29506b"); d.pieslice([44, 160, 232, 266], 10, 170, fill="#e8dcc0")
    d.polygon([(216, 196), (268, 150), (262, 200), (276, 236), (226, 222)], fill="#29506b"); d.polygon([(118, 238), (96, 290), (152, 250)], fill="#1f4058")
    d.ellipse([72, 196, 82, 206], fill="#fff"); d.arc([52, 196, 110, 236], 20, 110, fill="#1f4058", width=3)
    for x, hh in ((120, 40), (144, 58), (170, 34)):  # a small town on its back
        d.rectangle([x, 158 - hh, x + 20, 158], fill="#f0e2c4"); d.polygon([(x - 4, 158 - hh), (x + 24, 158 - hh), (x + 10, 140 - hh)], fill="#cf6242"); d.rectangle([x + 7, 130, x + 13, 138], fill="#efb23e")
    _glyphs(d, 18, 22, 34, 4, "#fff6df", 5); d.text((w - 14, 14), "BALEIA DO VENTO", font=_font(15), fill="#fff6df", anchor="ra")
    return im


def _comet(w, h):
    im = _sky(w, h, "#151b3f", "#b0456a"); d = ImageDraw.Draw(im)
    rng = np.random.default_rng(3)
    for _ in range(90):
        x, y = rng.random() * w, rng.random() * h * 0.7; r = rng.random() * 1.8 + 0.4; d.ellipse([x - r, y - r, x + r, y + r], fill="#ffe9c4")
    for k in range(9):
        d.line([250 + k * 2, 20 + k * 7, 120 + k * 5, 150 + k * 4], fill=("#ffd56b", "#ff9a5a", "#fff0c0")[k % 3], width=4)
    d.ellipse([92, 134, 150, 192], fill="#fff2c8")
    # A tall, round-shouldered machine on a hill, its one lamp lit.
    d.ellipse([-60, 330, 350, 520], fill="#241a3a")
    d.rounded_rectangle([116, 226, 200, 330], 34, fill="#39527c"); d.rounded_rectangle([130, 190, 186, 244], 24, fill="#4c6b97"); d.ellipse([148, 206, 168, 226], fill="#ffe27a")
    for x in (98, 200):
        d.rounded_rectangle([x, 240, x + 20, 322], 10, fill="#2d4268")
    for x in (126, 166):
        d.rounded_rectangle([x, 318, x + 24, 366], 8, fill="#2d4268")
    d.ellipse([34, 316, 50, 332], fill="#f0c9a0"); d.polygon([(30, 366), (54, 366), (46, 330), (38, 330)], fill="#e26a4a")
    d.rectangle([0, 366, w, h], fill="#241a3a")
    d.text((w / 2, 376), "COMETA 9", font=_font(22), fill="#ffd56b", anchor="ma"); _glyphs(d, 240, 210, 26, 3, "#ffe9c4", 8)
    return im


def _light(w, h):
    im = _sky(w, h, "#f3a35c", "#fbe5b4"); d = ImageDraw.Draw(im)
    d.ellipse([170, 70, 250, 150], fill="#fff2cf"); d.rectangle([0, 280, w, h], fill="#2c8291")
    for y in range(290, 400, 13):
        for x in range((y * 7) % 40 - 20, w, 58):
            d.arc([x, y, x + 34, y + 12], 190, 350, fill="#a5dbd2", width=3)
    d.polygon([(0, 400), (0, 300), (60, 262), (150, 290), (190, 400)], fill="#5e7c46"); d.polygon([(66, 276), (74, 120), (110, 120), (120, 280)], fill="#fbf1dc")
    for k in range(3):
        y = 150 + k * 44; d.polygon([(74 - k * 2, y), (110 + k * 2, y), (112 + k * 2, y + 20), (72 - k * 2, y + 20)], fill="#c94f3d")
    d.rectangle([76, 92, 108, 120], fill="#ffe48a"); d.polygon([(70, 92), (114, 92), (92, 66)], fill="#c94f3d")
    d.polygon([(136, 300), (156, 262), (164, 290), (186, 284), (176, 306)], fill="#d9743b"); d.ellipse([146, 250, 172, 276], fill="#d9743b")  # a fox looks out
    d.text((w - 12, 366), "O FAROL E A RAPOSA", font=_font(15), fill="#fff6df", anchor="ra"); _glyphs(d, 244, 170, 24, 4, "#b34a35", 12)
    return im


def _chart(w, h):
    im = Image.new("RGB", (w, h), "#efe1bd"); d = ImageDraw.Draw(im)
    for x in range(0, w, 32):
        d.line([x, 0, x, h], fill="#d9c794")
    for y in range(0, h, 32):
        d.line([0, y, w, y], fill="#d9c794")
    d.polygon([(0, 60), (60, 40), (110, 80), (90, 140), (140, 190), (100, 256), (0, 256)], fill="#b9c088", outline="#7c7448"); d.polygon([(260, 40), (320, 30), (350, 90), (300, 130), (250, 100)], fill="#b9c088", outline="#7c7448")
    for k in range(12):
        x, y = 120 + k * 14, 170 - 60 * math.sin(k / 12 * 3); d.ellipse([x, y, x + 6, y + 4], fill="#c4503a")
    d.line([282, 60, 300, 80], fill="#c4503a", width=5); d.line([300, 60, 282, 80], fill="#c4503a", width=5)
    d.ellipse([296, 170, 356, 230], outline="#7c5a3a", width=3); d.polygon([(326, 166), (333, 200), (326, 234), (319, 200)], fill="#7c5a3a")
    return im


def _photo(w, h, kind):
    im = _sky(w, h, "#6fb6cc", "#f7e3b8"); d = ImageDraw.Draw(im)
    if kind:
        d.rectangle([0, 80, w, h], fill="#3a8fa0"); d.polygon([(70, 92), (118, 92), (108, 104), (80, 104)], fill="#c9523c"); d.polygon([(92, 88), (92, 44), (68, 88)], fill="#fdf5e2")
    else:
        d.ellipse([-30, 70, 200, 220], fill="#7a9b52"); d.rectangle([62, 58, 98, 84], fill="#f6e6c6"); d.polygon([(56, 60), (104, 60), (80, 38)], fill="#c9593c")
    d.rectangle([0, 0, w - 1, h - 1], outline="#fdf8ec", width=8)
    return im


def _cover(w, h, i):
    tops = ("#e8674a", "#2f7f8a", "#f0b440", "#6a5a9a", "#d9486a", "#3f8f5f", "#26416b", "#f1e3c4")
    ink = "#fff6df" if i != 7 else "#33302c"
    im = Image.new("RGB", (w, h), tops[i]); d = ImageDraw.Draw(im)
    cx, cy = w / 2, h * 0.6
    if i == 0:  # a bicycle over a wave
        for k in range(5):
            d.arc([k * 30 - 30, 110, k * 30 + 14, 150], 180, 360, fill="#ffe3b0", width=5)
        for x in (36, 78):
            d.ellipse([x - 15, 86, x + 15, 116], outline="#33302c", width=4)
        d.line([36, 100, 56, 76, 78, 100, 52, 98, 36, 100], fill="#33302c", width=4)
    elif i == 1:  # a cat asleep on the moon
        d.ellipse([22, 60, 96, 134], fill="#ffe59a"); d.ellipse([44, 52, 108, 116], fill="#2f7f8a"); d.ellipse([34, 92, 66, 116], fill="#33302c"); d.polygon([(36, 96), (38, 80), (48, 92)], fill="#33302c")
    elif i == 2:  # a kettle with steam
        d.ellipse([30, 84, 86, 136], fill="#b5432f"); d.arc([38, 60, 78, 104], 180, 360, fill="#33302c", width=5); d.polygon([(82, 100), (104, 84), (100, 98), (84, 116)], fill="#b5432f")
        for x in (46, 60, 74):
            d.arc([x, 40, x + 12, 62], 90, 270, fill="#fff6df", width=4)
    elif i == 3:  # an umbrella under stars
        d.pieslice([18, 62, 96, 140], 180, 360, fill="#f5a25c"); d.line([57, 100, 57, 142], fill="#fff6df", width=4)
        for x, y in ((20, 48), (90, 52), (56, 40), (100, 80)):
            d.ellipse([x, y, x + 6, y + 6], fill="#ffe59a")
    elif i == 4:  # a small robot waving
        d.rounded_rectangle([38, 72, 78, 104], 10, fill="#f7efdc"); d.rectangle([46, 82, 70, 92], fill="#33302c"); d.rounded_rectangle([42, 108, 74, 140], 8, fill="#f7efdc"); d.line([76, 114, 96, 90], fill="#f7efdc", width=7)
    elif i == 5:  # hills and a kite
        d.ellipse([-20, 104, 80, 200], fill="#27633f"); d.ellipse([44, 116, 150, 210], fill="#7db35a"); d.polygon([(74, 44), (92, 62), (78, 84), (60, 64)], fill="#ffd56b"); d.line([76, 84, 58, 118], fill="#fff6df", width=2)
    elif i == 6:  # a sail at night
        d.polygon([(26, 124), (90, 124), (78, 140), (38, 140)], fill="#e8674a"); d.polygon([(56, 118), (56, 56), (28, 118)], fill="#fff6df"); d.ellipse([82, 46, 100, 64], fill="#ffe59a")
    else:  # an ink drawing of a fish skeleton of a train
        d.line([16, 96, 98, 96], fill="#33302c", width=5)
        for k in range(5):
            d.rounded_rectangle([18 + k * 16, 76, 31 + k * 16, 94], 3, outline="#33302c", width=3)
        d.ellipse([20, 98, 30, 108], fill="#33302c"); d.ellipse([84, 98, 94, 108], fill="#33302c")
    d.rectangle([0, 0, w, 30], fill=("#33302c" if i in (2, 7) else "#fff6df")); _glyphs(d, 10, 6, 18, 4, tops[i], 40 + i, vertical=False)
    d.text((w - 8, h - 16), str(i + 1), font=_font(12), fill=ink, anchor="ra"); d.rectangle([0, 0, 4, h], fill="#00000022")
    return im


def _spines(w, h, seed):
    rng = np.random.default_rng(seed); im = Image.new("RGB", (w, h), "#3a2a20"); d = ImageDraw.Draw(im)
    sets = [("#e8674a", "#fff6df"), ("#2f7f8a", "#ffe59a"), ("#f0b440", "#7a2f22"), ("#6a5a9a", "#fff6df"), ("#f1e3c4", "#c9523c"), ("#26416b", "#ffd56b"), ("#3f8f5f", "#fff6df"), ("#d9486a", "#fff6df")]
    x = 0
    while x < w:
        base, ink = sets[rng.integers(0, len(sets))]; n = int(rng.integers(3, 8))  # volumes of one series stand together
        for k in range(n):
            t = 20 + int(rng.integers(0, 4))
            d.rectangle([x, 0, x + t - 1, h], fill=base); d.line([x + t - 1, 0, x + t - 1, h], fill="#2a1c14", width=2)
            d.rectangle([x + 3, 8, x + t - 5, 24], fill=ink); _glyphs(d, x + 5, 32, 9, 3, ink, int(seed * 50 + x)); d.text((x + t / 2 - 1, h - 20), str(k + 1), font=_font(11), fill=ink, anchor="ma"); x += t
    return im


def art():
    sheet = Image.new("RGB", (ART, ART), "#e9dcc0")
    def put(name, im):
        x, y, w, h = FRAMES[name]; sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y))
    for name, maker in (("poster-whale", _whale), ("poster-comet", _comet), ("poster-light", _light), ("chart", _chart)):
        put(name, maker(*FRAMES[name][2:]))
    put("photo-a", _photo(160, 128, 0)), put("photo-b", _photo(160, 128, 1))
    for name, tone, seed in (("note-a", "#f9ec9c", 1), ("note-b", "#fbf4e2", 2)):
        im = Image.new("RGB", (80, 96), tone); d = ImageDraw.Draw(im)
        for k in range(5):
            d.line([10, 22 + k * 14, 40 + (k * 17 + seed * 9) % 28, 22 + k * 14], fill="#6b5a4a", width=3)
        d.ellipse([34, 3, 46, 15], fill="#c94f3d"); put(name, im)
    im = Image.new("RGB", (160, 128), "#fbf4e2"); d = ImageDraw.Draw(im); d.rectangle([0, 0, 160, 30], fill="#c94f3d"); d.text((80, 5), "DEZ", font=_font(18), fill="#fff6df", anchor="ma")
    for k in range(31):
        x, y = 12 + (k % 7) * 20, 40 + (k // 7) * 17; d.rectangle([x, y, x + 12, y + 9], fill="#c94f3d" if k == 23 else "#b8ab90")
    put("calendar", im)
    im = Image.new("RGB", (128, 128), "#2a2524"); d = ImageDraw.Draw(im)
    for r in (58, 50, 42, 34):
        d.ellipse([64 - r, 64 - r, 64 + r, 64 + r], outline="#4a4240", width=2)
    d.ellipse([42, 42, 86, 86], fill="#e8674a"); d.ellipse([60, 60, 68, 68], fill="#f7efdc"); put("record", im)
    im = Image.new("RGB", (160, 64), "#f7f0dc"); d = ImageDraw.Draw(im); d.rounded_rectangle([3, 3, 156, 60], 8, outline="#3f6f5a", width=4); d.text((80, 10), "S4T0", font=_font(36), fill="#3f6f5a", anchor="ma"); put("plate", im)
    im = Image.new("RGB", (192, 64), "#e8cf9c"); d = ImageDraw.Draw(im); d.text((96, 16), "CASA DO MORRO", font=_font(19), fill="#5a3a24", anchor="ma"); d.line([20, 48, 172, 48], fill="#5a3a24", width=3); put("sign", im)
    for i in range(8):
        put(f"cover-{i}", _cover(114, 164, i))
    for i in range(4):
        put(f"spines-{i}", _spines(512, 102, 7 + i))
    c = np.asarray(sheet, float) / 255
    # Printed on paper that caught a little of the brush, like all the rest.
    r = np.random.default_rng(9).normal(0, 1, (ART, ART))
    r = np.asarray(Image.fromarray((r * 30 + 128).clip(0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.4)), float) / 255 - 0.5
    return Image.fromarray(((c * 0.97 + 0.02 + 0.12 * r[..., None]).clip(0, 1) * 255).astype("uint8"))


def write(folder, quality=86):
    os.makedirs(folder, exist_ok=True)
    strip = np.concatenate([np.clip(globals()[name](), 0, 1) for name in LAYERS])
    image = Image.fromarray((strip * 255 + 0.5).astype("uint8"))
    for name, picture, q in (("surfaces", image, quality), ("art", art(), quality)):
        path = os.path.join(folder, name + ".webp")
        picture.save(path, quality=q, method=6)
        print("SEASIDE", name, picture.size, os.path.getsize(path))


if __name__ == "__main__":
    import sys
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    write(sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, "static", "textures", "seaside"))
