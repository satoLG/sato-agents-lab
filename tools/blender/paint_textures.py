"""Paint the bedroom's picture textures with Pillow: posters, book covers and
the coffee in the mug. Run with any Python that has Pillow (not Blender):
  python tools/blender/paint_textures.py
Writes tools/blender/textures/*.png, which build_room_furniture.py packs into
the room model. The PNGs are committed, so rebuilding the model does not need
this step (or Windows fonts) unless the pictures change.

The posters and manga nod to games and anime the owner loves through
symbols only (no names, logos or characters): three golden triangles and a
sword, a spotted mushroom and a question block, a bonfire with a sword in
it, a horned helmet under a dragon's wing, a huge sword with a branded
mark, a leaf spiral on a headband plate, a cursed eye and a hand sign.
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(__file__), "textures")
FONTS = "C:/Windows/Fonts"


def font(name, size):
    for candidate in (name, "segoeuib.ttf", "arialbd.ttf"):
        try:
            return ImageFont.truetype(os.path.join(FONTS, candidate), size)
        except OSError:
            continue
    return ImageFont.load_default()


def centred(draw, xy, text, fnt, fill, stroke=0, stroke_fill=None):
    draw.text(xy, text, font=fnt, fill=fill, anchor="mm", stroke_width=stroke, stroke_fill=stroke_fill)


def fit_font(draw, text, name, size, width):
    while size > 8:
        f = font(name, size)
        if draw.textlength(text, font=f) <= width:
            return f
        size -= 1
    return font(name, 8)


def grain(img, amount=10, seed=1):
    """A little paper noise, so flat colour reads as printed."""
    r = random.Random(seed)
    px = img.load()
    w, h = img.size
    for _ in range(w * h // 3):
        x, y = r.randrange(w), r.randrange(h)
        c = px[x, y]
        d = r.randint(-amount, amount)
        px[x, y] = tuple(max(0, min(255, v + d)) for v in c[:3])
    return img


# --------------------------------------------------------------------------
# Posters: a 4 x 2 atlas of 256 x 384 cells.
# --------------------------------------------------------------------------
PW, PH = 256, 384


def gradient(w, h, top, bottom):
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / (h - 1)
        d.line([(0, y), (w, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, bottom)))
    return img


def poster_triangles():
    img = gradient(PW, PH, (32, 78, 58), (16, 40, 32))
    d = ImageDraw.Draw(img)
    for k in range(9):
        d.ellipse([20 + k * 25, 40 + (k * 37) % 60, 24 + k * 25, 44 + (k * 37) % 60], fill=(200, 230, 190))
    gold, edge = (240, 196, 72), (150, 104, 30)
    cx, top, s = PW // 2, 36, 66
    h = s * 0.866
    for ax, ay in ((cx, top), (cx - s / 2, top + h), (cx + s / 2, top + h)):
        d.polygon([(ax, ay), (ax - s / 2, ay + h), (ax + s / 2, ay + h)], fill=gold, outline=edge, width=3)
    # A sword below, point down.
    d.rectangle([cx - 5, 210, cx + 5, 320], fill=(214, 222, 232), outline=(110, 120, 140))
    d.polygon([(cx - 5, 320), (cx + 5, 320), (cx, 336)], fill=(214, 222, 232))
    d.rectangle([cx - 34, 200, cx + 34, 212], fill=(60, 80, 170), outline=(30, 40, 90))
    d.rectangle([cx - 6, 172, cx + 6, 200], fill=(70, 50, 120))
    d.ellipse([cx - 9, 160, cx + 9, 176], fill=gold)
    centred(d, (cx, 360), "CORAGEM · SABEDORIA · PODER", fit_font(d, "CORAGEM · SABEDORIA · PODER", "segoeuib.ttf", 15, PW - 20), (240, 220, 160))
    return img


def poster_mushroom():
    img = gradient(PW, PH, (110, 170, 255), (170, 215, 255))
    d = ImageDraw.Draw(img)
    for cx, cy in ((60, 60), (190, 95)):
        for dx, r in ((-18, 16), (0, 22), (18, 16)):
            d.ellipse([cx + dx - r, cy - r, cx + dx + r, cy + r], fill=(255, 255, 255))
    # Question block.
    d.rectangle([150, 130, 214, 194], fill=(240, 170, 40), outline=(120, 70, 10), width=4)
    for x, y in ((156, 136), (204, 136), (156, 184), (204, 184)):
        d.rectangle([x, y, x + 4, y + 4], fill=(120, 70, 10))
    centred(d, (182, 162), "?", font("arialbd.ttf", 44), (255, 255, 255), 3, (120, 70, 10))
    # Spotted mushroom.
    cx, cy = 92, 236
    d.pieslice([cx - 62, cy - 58, cx + 62, cy + 58], 180, 360, fill=(220, 40, 40), outline=(90, 10, 10), width=4)
    d.ellipse([cx - 22, cy - 50, cx + 18, cy - 14], fill=(255, 255, 255))
    d.ellipse([cx - 58, cy - 26, cx - 34, cy - 4], fill=(255, 255, 255))
    d.ellipse([cx + 30, cy - 28, cx + 56, cy - 4], fill=(255, 255, 255))
    d.rounded_rectangle([cx - 36, cy - 4, cx + 36, cy + 48], 14, fill=(250, 230, 190), outline=(90, 60, 30), width=4)
    d.ellipse([cx - 16, cy + 6, cx - 6, cy + 26], fill=(20, 20, 20))
    d.ellipse([cx + 6, cy + 6, cx + 16, cy + 26], fill=(20, 20, 20))
    # Ground of bricks and a green pipe.
    d.rectangle([0, 300, PW, PH], fill=(200, 90, 40))
    for y in range(300, PH, 16):
        for x in range((y // 16 % 2) * 16, PW, 32):
            d.rectangle([x, y, x + 30, y + 14], outline=(110, 40, 20), width=2)
    d.rectangle([180, 236, 236, 300], fill=(60, 180, 70), outline=(20, 80, 30), width=3)
    d.rectangle([172, 222, 244, 244], fill=(80, 200, 90), outline=(20, 80, 30), width=3)
    centred(d, (PW // 2, 30), "MUNDO 1-1", font("impact.ttf", 26), (255, 255, 255), 3, (40, 60, 120))
    return img


def poster_bonfire():
    img = gradient(PW, PH, (14, 12, 14), (40, 26, 18))
    glow = Image.new("RGB", (PW, PH), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([40, 150, 216, 330], fill=(170, 80, 20))
    img = Image.blend(img, Image.composite(glow, img, glow.convert("L").point(lambda v: 255 if v else 0)), 0.55)
    img = img.filter(ImageFilter.GaussianBlur(0))
    d = ImageDraw.Draw(img)
    cx = PW // 2
    # Ash and stones.
    for k in range(9):
        a = math.pi * k / 8
        d.ellipse([cx + math.cos(a) * 70 - 14, 300 - 10, cx + math.cos(a) * 70 + 14, 300 + 10], fill=(70, 66, 64))
    d.ellipse([cx - 66, 286, cx + 66, 312], fill=(56, 50, 48))
    # Flames.
    for color, s in (((230, 90, 20), 1.0), ((250, 170, 40), 0.7), ((255, 236, 150), 0.4)):
        pts = []
        for k in range(13):
            t = k / 12
            x = cx + (t - 0.5) * 110 * s
            y = 296 - (math.sin(t * math.pi) * 120 * s) * (0.75 + 0.25 * math.sin(k * 2.3))
            pts.append((x, y))
        pts += [(cx + 55 * s, 298), (cx - 55 * s, 298)]
        d.polygon(pts, fill=color)
    # A coiled sword driven into the fire.
    d.polygon([(cx - 4, 150), (cx + 4, 150), (cx + 4, 290), (cx, 300), (cx - 4, 290)], fill=(150, 150, 150), outline=(60, 60, 60))
    for y in range(160, 290, 12):
        d.arc([cx - 9, y, cx + 9, y + 12], 200, 340, fill=(90, 80, 70), width=3)
    d.rectangle([cx - 18, 140, cx + 18, 148], fill=(90, 80, 70))
    d.rectangle([cx - 3, 116, cx + 3, 140], fill=(70, 60, 50))
    centred(d, (cx, 50), "DESCANSE AQUI", font("georgiab.ttf", 24), (220, 190, 140))
    centred(d, (cx, 80), "o fogo está aceso", font("georgiab.ttf", 15), (150, 130, 100))
    return img


def poster_helmet():
    img = gradient(PW, PH, (60, 72, 84), (24, 30, 36))
    d = ImageDraw.Draw(img)
    # Snowy peaks.
    d.polygon([(0, 300), (70, 200), (120, 260), (180, 180), (256, 290), (256, PH), (0, PH)], fill=(40, 48, 58))
    for px, py in ((70, 200), (180, 180)):
        d.polygon([(px, py), (px - 18, py + 24), (px + 18, py + 24)], fill=(220, 228, 236))
    # A dragon's wing over the sky.
    pts = [(30, 120), (90, 60), (150, 40), (230, 70), (200, 90), (170, 80), (150, 110), (120, 90), (95, 120), (70, 105)]
    d.polygon(pts, fill=(18, 20, 24))
    # Horned helmet.
    cx, cy = PW // 2, 250
    d.pieslice([cx - 52, cy - 56, cx + 52, cy + 48], 180, 360, fill=(150, 150, 140), outline=(50, 50, 46), width=3)
    d.rectangle([cx - 52, cy - 6, cx + 52, cy + 8], fill=(120, 110, 90), outline=(50, 50, 46), width=2)
    d.rectangle([cx - 6, cy - 4, cx + 6, cy + 50], fill=(140, 140, 130), outline=(50, 50, 46))
    for s in (-1, 1):
        horn = [(cx + s * 46, cy - 20), (cx + s * 86, cy - 40), (cx + s * 96, cy - 90), (cx + s * 74, cy - 50), (cx + s * 44, cy - 34)]
        d.polygon(horn, fill=(236, 226, 200), outline=(90, 80, 60))
    centred(d, (cx, 345), "CUIDADO COM O DRAGÃO", fit_font(d, "CUIDADO COM O DRAGÃO", "georgiab.ttf", 20, PW - 24), (220, 210, 190))
    return img


def poster_sword():
    img = gradient(PW, PH, (60, 10, 12), (14, 6, 8))
    d = ImageDraw.Draw(img)
    # The branded mark behind.
    cx = PW // 2
    mark = (190, 30, 34)
    d.line([(cx, 70), (cx, 200)], fill=mark, width=8)
    d.polygon([(cx - 20, 70), (cx + 20, 70), (cx, 46)], fill=mark)
    d.line([(cx, 120), (cx - 40, 160)], fill=mark, width=7)
    d.line([(cx, 120), (cx + 40, 160)], fill=mark, width=7)
    d.polygon([(cx - 48, 168), (cx - 30, 150), (cx - 50, 146)], fill=mark)
    d.polygon([(cx + 48, 168), (cx + 30, 150), (cx + 50, 146)], fill=mark)
    # A sword too big to be called a sword: a slab of iron.
    d.polygon([(cx - 26, 150), (cx + 26, 150), (cx + 26, 340), (cx, 362), (cx - 26, 340)], fill=(70, 72, 76), outline=(20, 20, 22))
    d.line([(cx, 156), (cx, 348)], fill=(110, 112, 118), width=4)
    d.rectangle([cx - 40, 136, cx + 40, 150], fill=(40, 30, 26))
    d.rectangle([cx - 7, 90, cx + 7, 136], fill=(70, 46, 30))
    for y in range(94, 134, 8):
        d.line([(cx - 7, y), (cx + 7, y + 4)], fill=(40, 26, 18), width=2)
    centred(d, (cx, 28), "LUTAR.", font("impact.ttf", 30), (230, 220, 210))
    return img


def poster_leaf():
    img = gradient(PW, PH, (250, 140, 40), (230, 100, 30))
    d = ImageDraw.Draw(img)
    cx, cy = PW // 2, 150
    # The headband: cloth band and a riveted metal plate with a leaf spiral.
    d.rectangle([0, cy - 34, PW, cy + 34], fill=(30, 50, 110))
    d.rounded_rectangle([cx - 80, cy - 44, cx + 80, cy + 44], 10, fill=(200, 206, 214), outline=(90, 96, 104), width=4)
    for x in (cx - 68, cx + 68):
        for y in (cy - 32, cy + 32):
            d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=(120, 126, 134))
    pts = []
    for k in range(60):
        t = k / 59 * 2.6 * math.pi
        r = 4 + t * 5.5
        pts.append((cx + math.cos(t) * r, cy + math.sin(t) * r))
    d.line(pts, fill=(60, 66, 74), width=5)
    d.line([pts[-1], (cx + 34, cy - 24)], fill=(60, 66, 74), width=5)
    d.polygon([(cx + 30, cy - 30), (cx + 44, cy - 20), (cx + 34, cy - 14)], fill=(60, 66, 74))
    # A bowl of ramen.
    by = 290
    d.chord([cx - 70, by - 40, cx + 70, by + 60], 0, 180, fill=(200, 40, 40), outline=(90, 20, 20), width=3)
    d.ellipse([cx - 70, by - 16, cx + 70, by + 16], fill=(240, 200, 120), outline=(90, 20, 20), width=3)
    for k in range(5):
        d.arc([cx - 50 + k * 8, by - 10, cx + 10 + k * 8, by + 10], 0, 180, fill=(250, 230, 160), width=3)
    d.ellipse([cx + 14, by - 10, cx + 40, by + 6], fill=(250, 250, 240))
    d.ellipse([cx + 22, by - 6, cx + 32, by + 2], fill=(240, 170, 40))
    d.line([(cx - 20, by - 70), (cx + 40, by - 4)], fill=(150, 100, 50), width=5)
    d.line([(cx - 6, by - 74), (cx + 50, by - 6)], fill=(150, 100, 50), width=5)
    centred(d, (cx, 40), "NUNCA DESISTA", font("impact.ttf", 30), (255, 255, 255), 3, (120, 50, 10))
    return img


def poster_eye():
    img = gradient(PW, PH, (40, 16, 60), (10, 6, 18))
    d = ImageDraw.Draw(img)
    cx, cy = PW // 2, 140
    # A domain: rings of cursed marks.
    for r in (110, 90):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(120, 60, 170), width=2)
    for k in range(16):
        a = k * math.pi / 8
        x, y = cx + math.cos(a) * 100, cy + math.sin(a) * 100
        d.line([(x - 5, y - 5), (x + 5, y + 5)], fill=(170, 90, 220), width=3)
    # An eye with marks beneath it.
    d.chord([cx - 70, cy - 36, cx + 70, cy + 36], 0, 360, fill=(240, 230, 230), outline=(20, 10, 20), width=4)
    d.ellipse([cx - 26, cy - 26, cx + 26, cy + 26], fill=(180, 30, 50))
    d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10], fill=(10, 0, 10))
    for s in (-1, 1):
        d.line([(cx + s * 30, cy + 46), (cx + s * 60, cy + 46)], fill=(200, 40, 60), width=4)
        d.line([(cx + s * 40, cy + 58), (cx + s * 54, cy + 58)], fill=(200, 40, 60), width=4)
    # A hand sign: two fingers crossed over two.
    hx, hy = cx, 290
    skin, ink = (236, 200, 170), (60, 30, 30)
    for k, (dx, h) in enumerate(((-24, 50), (-8, 62), (8, 62), (24, 50))):
        d.rounded_rectangle([hx + dx - 8, hy - h, hx + dx + 8, hy], 8, fill=skin, outline=ink, width=2)
    d.rounded_rectangle([hx - 36, hy - 10, hx + 36, hy + 34], 14, fill=skin, outline=ink, width=2)
    d.line([(hx - 30, hy - 40), (hx + 30, hy - 56)], fill=ink, width=3)
    centred(d, (cx, 362), "EXPANSÃO DE DOMÍNIO", fit_font(d, "EXPANSÃO DE DOMÍNIO", "impact.ttf", 26, PW - 20), (210, 170, 255))
    return img


def poster_robot():
    img = gradient(PW, PH, (30, 34, 54), (14, 16, 28))
    d = ImageDraw.Draw(img)
    cx, cy = PW // 2, 190
    d.ellipse([cx - 80, cy - 80, cx + 80, cy + 80], fill=(240, 244, 248), outline=(150, 160, 175), width=4)
    d.rounded_rectangle([cx - 58, cy - 34, cx + 58, cy + 30], 22, fill=(16, 20, 32))
    for ex in (cx - 26, cx + 26):
        for gx in range(3):
            for gy in range(4):
                d.rectangle([ex - 10 + gx * 7, cy - 16 + gy * 7, ex - 5 + gx * 7, cy - 11 + gy * 7], fill=(80, 150, 255))
    d.line([(cx, cy - 80), (cx, cy - 104)], fill=(150, 160, 175), width=4)
    d.ellipse([cx - 8, cy - 114, cx + 8, cy - 98], fill=(255, 200, 60))
    centred(d, (cx, 44), "SATO", font("impact.ttf", 40), (255, 210, 80))
    centred(d, (cx, 318), "AGENTS LAB", font("segoeuib.ttf", 26), (220, 226, 240))
    centred(d, (cx, 350), "bip bop", font("consolab.ttf", 16), (110, 160, 255))
    return img


POSTERS = [poster_robot, poster_triangles, poster_mushroom, poster_bonfire, poster_helmet, poster_sword, poster_leaf, poster_eye]


def posters():
    atlas = Image.new("RGB", (PW * 4, PH * 2))
    for i, paint in enumerate(POSTERS):
        cell = grain(paint(), 8, i)
        atlas.paste(cell, ((i % 4) * PW, (i // 4) * PH))
    atlas.save(os.path.join(OUT, "posters.png"), optimize=True)


# --------------------------------------------------------------------------
# Books: an 8 x 8 atlas of 128 x 128 cells; the left 40 px of a cell are the
# spine (title running up it), the rest the front cover.
# --------------------------------------------------------------------------
CELL, SPINE = 128, 40
BOOKS = [
    ("PYTHON", (60, 110, 160), "snake"), ("REDES NEURAIS", (40, 60, 90), "net"), ("ALGORITMOS", (160, 70, 60), "tree"),
    ("CONTOS", (110, 140, 90), "leaf"), ("O MAR", (50, 120, 140), "wave"), ("POEMAS", (170, 120, 70), "moon"),
    ("ATLAS", (90, 80, 60), "globe"), ("RECEITAS", (200, 140, 60), "cup"), ("ESTRELAS", (30, 40, 80), "star"),
    ("LINUX", (60, 60, 64), "term"), ("JAPONÊS", (190, 60, 60), "sun"), ("XADREZ", (220, 210, 190), "knight"),
    ("FÁBULAS", (120, 90, 140), "star"), ("HISTÓRIA", (130, 90, 50), "tree"), ("MATEMÁTICA", (80, 120, 100), "pi"),
    ("DESIGN", (230, 180, 60), "circle"),
]
MANGA = [("LÂMINA NEGRA", (20, 18, 20), (190, 30, 34), "sword"),
         ("VILA DA FOLHA", (250, 140, 40), (30, 50, 110), "spiral"),
         ("MALDIÇÃO", (40, 16, 60), (180, 30, 50), "eye")]


def emblem(d, kind, cx, cy, s, color):
    if kind == "snake":
        d.arc([cx - s, cy - s, cx + s, cy + s], 200, 520, fill=color, width=5)
    elif kind == "net":
        nodes = [(cx - s, cy - s), (cx - s, cy + s), (cx, cy), (cx + s, cy - s), (cx + s, cy + s)]
        for a in nodes:
            for b in nodes:
                d.line([a, b], fill=color, width=1)
        for x, y in nodes:
            d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=color)
    elif kind == "tree":
        d.line([(cx, cy - s), (cx - s, cy + s)], fill=color, width=3)
        d.line([(cx, cy - s), (cx + s, cy + s)], fill=color, width=3)
        d.line([(cx, cy - s), (cx, cy + s)], fill=color, width=3)
    elif kind == "leaf":
        d.ellipse([cx - s * 0.6, cy - s, cx + s * 0.6, cy + s], fill=color)
    elif kind == "wave":
        for k in range(3):
            d.arc([cx - s, cy - s // 2 + k * 8, cx, cy + s // 2 + k * 8], 180, 360, fill=color, width=3)
            d.arc([cx, cy - s // 2 + k * 8, cx + s, cy + s // 2 + k * 8], 0, 180, fill=color, width=3)
    elif kind == "moon":
        d.ellipse([cx - s, cy - s, cx + s, cy + s], fill=color)
    elif kind == "globe":
        d.ellipse([cx - s, cy - s, cx + s, cy + s], outline=color, width=3)
        d.line([(cx - s, cy), (cx + s, cy)], fill=color, width=2)
        d.ellipse([cx - s // 2, cy - s, cx + s // 2, cy + s], outline=color, width=2)
    elif kind == "cup":
        d.rounded_rectangle([cx - s, cy - s // 2, cx + s // 2, cy + s], 6, fill=color)
        d.arc([cx + s // 4, cy - s // 4, cx + s, cy + s // 2], 270, 90, fill=color, width=4)
    elif kind == "star":
        pts = [(cx + math.cos(math.pi / 2 + k * math.pi / 5) * (s if k % 2 == 0 else s / 2.4),
                cy - math.sin(math.pi / 2 + k * math.pi / 5) * (s if k % 2 == 0 else s / 2.4)) for k in range(10)]
        d.polygon(pts, fill=color)
    elif kind == "term":
        d.text((cx - s, cy - s // 2), ">_", font=font("consolab.ttf", int(s * 1.4)), fill=color)
    elif kind == "sun":
        d.ellipse([cx - s, cy - s, cx + s, cy + s], fill=color)
    elif kind == "knight":
        d.polygon([(cx - s // 2, cy + s), (cx + s // 2, cy + s), (cx + s // 3, cy), (cx + s // 2, cy - s // 2), (cx, cy - s), (cx - s // 2, cy - s // 3), (cx - s // 4, cy)], fill=color)
    elif kind == "pi":
        centred(d, (cx, cy), "π", font("georgiab.ttf", int(s * 2.2)), color)
    elif kind == "circle":
        d.ellipse([cx - s, cy - s, cx + s, cy + s], outline=color, width=4)
        d.rectangle([cx - s // 2, cy - s // 2, cx + s // 2, cy + s // 2], fill=color)
    elif kind == "sword":
        d.polygon([(cx - 5, cy - s), (cx + 5, cy - s), (cx + 5, cy + s * 0.7), (cx, cy + s), (cx - 5, cy + s * 0.7)], fill=color)
        d.rectangle([cx - 14, cy - s, cx + 14, cy - s + 5], fill=color)
    elif kind == "spiral":
        k = s / 26
        pts = [(cx + math.cos(t / 10) * (2 + t / 10 * 3.2) * k, cy + math.sin(t / 10) * (2 + t / 10 * 3.2) * k) for t in range(0, 160)]
        d.line(pts, fill=color, width=max(1, int(3 * k)))
    elif kind == "eye":
        d.chord([cx - s, cy - s // 2, cx + s, cy + s // 2], 0, 360, fill=(240, 230, 230), outline=color, width=3)
        d.ellipse([cx - s // 3, cy - s // 3, cx + s // 3, cy + s // 3], fill=color)


def shade(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c)


def ink_for(c):
    return (30, 26, 24) if sum(c) > 450 else (250, 244, 230)


def book_cell(title, color, kind):
    img = Image.new("RGB", (CELL, CELL), color)
    d = ImageDraw.Draw(img)
    ink = ink_for(color)
    # Spine: bands top and bottom, title running up.
    d.rectangle([0, 0, SPINE - 1, CELL], fill=shade(color, 0.85))
    for y in (8, CELL - 14):
        d.rectangle([3, y, SPINE - 4, y + 5], fill=(214, 176, 90))
    spine = Image.new("RGB", (CELL - 34, SPINE - 8), shade(color, 0.85))
    sd = ImageDraw.Draw(spine)
    f = fit_font(sd, title, "segoeuib.ttf", 26, spine.width - 6)
    centred(sd, (spine.width // 2, spine.height // 2), title, f, ink)
    img.paste(spine.rotate(90, expand=True), (4, 17))
    # Cover: frame, title, emblem.
    d.rectangle([SPINE + 6, 6, CELL - 7, CELL - 7], outline=shade(ink, 1.0) if sum(color) < 450 else (120, 100, 70), width=2)
    f = fit_font(d, title, "segoeuib.ttf", 18, CELL - SPINE - 18)
    centred(d, (SPINE + (CELL - SPINE) // 2, 26), title, f, ink)
    emblem(d, kind, SPINE + (CELL - SPINE) // 2, 78, 20, ink)
    return grain(img, 6, hash(title) % 100)


def manga_cell(title, bg, accent, kind, volume):
    img = Image.new("RGB", (CELL, CELL), (246, 244, 238))
    d = ImageDraw.Draw(img)
    # Spine: white with a coloured block, the title and the volume number.
    d.rectangle([0, 0, SPINE - 1, 22], fill=accent)
    centred(d, (SPINE // 2, 11), str(volume), font("impact.ttf", 18), (255, 255, 255))
    spine = Image.new("RGB", (CELL - 50, SPINE - 10), (246, 244, 238))
    sd = ImageDraw.Draw(spine)
    centred(sd, (spine.width // 2, spine.height // 2), title, fit_font(sd, title, "impact.ttf", 24, spine.width - 4), bg if sum(bg) < 500 else accent)
    img.paste(spine.rotate(90, expand=True), (5, 26))
    emblem(d, kind, SPINE // 2, CELL - 12, 6, accent)
    # Cover: full art in the series colours, title band at the top.
    cw = CELL - SPINE
    cover = Image.new("RGB", (cw, CELL), bg)
    cd = ImageDraw.Draw(cover)
    for k in range(10):
        a = k * math.pi / 5
        cd.line([(cw // 2, 78), (cw // 2 + math.cos(a) * 90, 78 + math.sin(a) * 90)], fill=shade(bg, 1.25), width=6)
    emblem(cd, kind, cw // 2, 80, 26, accent if kind != "spiral" else (40, 40, 50))
    cd.rectangle([0, 0, cw, 26], fill=(255, 255, 255))
    centred(cd, (cw // 2, 13), title, fit_font(cd, title, "impact.ttf", 18, cw - 6), accent)
    cd.rectangle([cw - 22, CELL - 20, cw - 4, CELL - 4], fill=accent)
    centred(cd, (cw - 13, CELL - 12), str(volume), font("impact.ttf", 14), (255, 255, 255))
    img.paste(cover, (SPINE, 0))
    return grain(img, 5, volume)


def books():
    atlas = Image.new("RGB", (CELL * 8, CELL * 5), (200, 190, 170))
    cells = [book_cell(*b) for b in BOOKS]
    for title, bg, accent, kind in MANGA:
        cells += [manga_cell(title, bg, accent, kind, v) for v in range(1, 9)]
    for i, cell in enumerate(cells):
        atlas.paste(cell, ((i % 8) * CELL, (i // 8) * CELL))
    atlas.save(os.path.join(OUT, "books.png"), optimize=True)
    print("book cells", len(cells))


# --------------------------------------------------------------------------
# Coffee: a glossy dark brew with a ring of crema and a latte-art heart.
# --------------------------------------------------------------------------
def coffee(size=256):
    img = Image.new("RGB", (size, size), (52, 30, 18))
    px = img.load()
    c = size / 2
    for y in range(size):
        for x in range(size):
            r = math.hypot(x - c, y - c) / c
            a = math.atan2(y - c, x - c)
            if r > 1:
                px[x, y] = (40, 24, 14)
                continue
            # Crema: a warm ring at the rim, swirled.
            rim = max(0.0, (r - 0.62) / 0.38)
            swirl = 0.5 + 0.5 * math.sin(a * 3 + r * 9)
            t = rim * (0.7 + 0.3 * swirl)
            base = (60, 34, 20)
            crema = (176, 118, 66)
            px[x, y] = tuple(int(b + (k - b) * t) for b, k in zip(base, crema))
    d = ImageDraw.Draw(img)
    # Latte heart.
    milk = (238, 214, 180)
    s = size * 0.2
    d.ellipse([c - s * 1.05, c - s * 0.9, c + s * 0.05, c + s * 0.2], fill=milk)
    d.ellipse([c - s * 0.05, c - s * 0.9, c + s * 1.05, c + s * 0.2], fill=milk)
    d.polygon([(c - s * 1.0, c - s * 0.25), (c + s * 1.0, c - s * 0.25), (c, c + s * 1.15)], fill=milk)
    d.line([(c, c - s * 0.6), (c, c + s * 1.2)], fill=(150, 96, 56), width=3)
    img = img.filter(ImageFilter.GaussianBlur(1.6))
    # Small bubbles at the rim.
    d = ImageDraw.Draw(img)
    r_ = random.Random(3)
    for _ in range(70):
        a = r_.uniform(0, 2 * math.pi)
        rr = r_.uniform(0.82, 0.97) * c
        x, y = c + math.cos(a) * rr, c + math.sin(a) * rr
        b = r_.uniform(1.2, 3.2)
        d.ellipse([x - b, y - b, x + b, y + b], outline=(214, 170, 120))
    img.save(os.path.join(OUT, "coffee.png"), optimize=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    posters()
    books()
    coffee()


main()
