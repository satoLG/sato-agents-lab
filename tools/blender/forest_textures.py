"""Paint the forest's tiling surfaces: bark, moss, rock, river pebbles, sticks,
thatch, leaf litter and trodden earth.

Every surface is one 512 px tile that repeats without seams. Each comes from a
height field, so its colour and its relief (normal map) agree. They are stacked
top to bottom into two strips, which the page loads as texture arrays
(static/js/forest-materials.js): `surfaces.webp` (colour) and `relief.webp`
(red and green: the normal; blue: the height, used to blend one surface into
another). Only the leaf litter starts from a photograph, Poly Haven's Forest
Floor (CC0, already in static/textures/polyhaven).

Needs numpy and Pillow only; build_forest.py calls `write()`.
"""
import os

import numpy as np
from PIL import Image

SIZE = 512
LAYERS = ["bark", "pale", "moss", "rock", "pebbles", "stick", "thatch", "litter", "earth"]


def hexc(c):
    return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float) / 255


def noise(seed, beta=2.0, sx=1.0, sy=1.0, low=1.0, high=1e9):
    """Seamless cloud noise in 0..1; sx/sy above 1 squeeze it along x/y."""
    rng = np.random.default_rng(seed)
    fx = np.fft.fftfreq(SIZE) * SIZE / sx
    fy = np.fft.fftfreq(SIZE)[:, None] * SIZE / sy
    f = np.hypot(fx, fy)
    f[0, 0] = 1
    amp = f ** (-beta / 2) * (f >= low) * (f <= high)
    amp[0, 0] = 0
    out = np.fft.ifft2(np.fft.fft2(rng.standard_normal((SIZE, SIZE))) * amp).real
    out = (out - out.mean()) / (out.std() + 1e-9)
    return np.clip(out / 5 + 0.5, 0, 1)


def warp(img, dx, dy):
    """Sample `img` moved by dx, dy pixels, wrapping."""
    y, x = np.mgrid[0:SIZE, 0:SIZE].astype(float)
    x, y = x + dx, y + dy
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    if img.ndim == 3:
        fx, fy = fx[..., None], fy[..., None]
    g = lambda a, b: img[b % SIZE, a % SIZE]
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy


def blur(a, r):
    fx, fy = np.fft.fftfreq(SIZE), np.fft.fftfreq(SIZE)[:, None]
    k = np.exp(-2 * (np.pi * r) ** 2 * (fx ** 2 + fy ** 2))
    if a.ndim == 3:
        return np.stack([blur(a[..., i], r) for i in range(a.shape[2])], -1)
    return np.fft.ifft2(np.fft.fft2(a) * k).real


def step(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t)
    return a + (b - a) * (t[..., None] if t.ndim == 2 else t)


def ramp(t, *stops):
    """Colour ramp: stops are (position, '#hex')."""
    out = np.zeros(t.shape + (3,)) + hexc(stops[0][1])
    for (p0, _), (p1, c1) in zip(stops, stops[1:]):
        out = mix(out, hexc(c1), np.clip((t - p0) / (p1 - p0), 0, 1))
    return out


def normals(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def cells(count, seed, aspect=1.0, jitter=0.9):
    """Seamless Worley cells: nearest and second distance, and the cell id."""
    rng = np.random.default_rng(seed)
    nx, ny = count, max(1, int(count * aspect))
    gx, gy = np.meshgrid(np.arange(nx), np.arange(ny))
    px = (gx + 0.5 + (rng.random((ny, nx)) - 0.5) * jitter) / nx
    py = (gy + 0.5 + (rng.random((ny, nx)) - 0.5) * jitter) / ny
    pts = np.stack([px.ravel(), py.ravel()], -1)
    y, x = (np.mgrid[0:SIZE, 0:SIZE] + 0.5) / SIZE
    d1, d2, who = np.full(x.shape, 9.0), np.full(x.shape, 9.0), np.zeros(x.shape, int)
    for i, (a, b) in enumerate(pts):
        dx = np.abs(x - a)
        dy = np.abs(y - b)
        d = np.hypot(np.minimum(dx, 1 - dx) * nx, np.minimum(dy, 1 - dy) * ny)
        closer = d < d1
        d2 = np.where(closer, d1, np.minimum(d2, d))
        d1 = np.where(closer, d, d1)
        who = np.where(closer, i, who)
    return d1, d2, who, rng.random((len(pts), 4))


def strands(count, seed, length, width, slant=0.12, vertical=True):
    """Straw laid along one direction, painted one over another: height, tone."""
    rng = np.random.default_rng(seed)
    h, tone = np.zeros((SIZE, SIZE)), np.zeros((SIZE, SIZE))
    for i in range(count):
        x0, y0 = rng.random(2) * SIZE
        l, w = length * (0.6 + rng.random() * 0.8), width * (0.5 + rng.random())
        s, bend, t = rng.normal(0, slant), rng.normal(0, slant * 0.5), rng.random()
        ys = np.arange(int(l))
        cx = x0 + s * ys + bend * ys * (ys / l)
        half = w * np.minimum(1, np.minimum(ys, l - ys) / (w * 4) + 0.15)
        for k in range(-int(w) - 1, int(w) + 2):
            px = np.floor(cx).astype(int) + k
            d = np.abs(px + 0.5 - cx) / np.maximum(half, 0.4)
            ok = d < 1
            v = i / count * 0.55 + 0.45 * np.sqrt(np.clip(1 - d[ok] ** 2, 0, 1))
            a, b = (y0 + ys[ok]).astype(int) % SIZE, px[ok] % SIZE
            if not vertical:
                a, b = b, a
            h[a, b], tone[a, b] = v, t
    return h, tone


def stones(c, h, count, seed, small, large, palette):
    """Drop rounded stones one by one, big ones first, each resting on what is
    already there. Returns the colour and leaves the height in `stones.height`."""
    rng = np.random.default_rng(seed)
    c, h = c.copy(), h.copy()
    grit, y0x0 = noise(seed + 5, 1.4, 1, 1, 6), np.mgrid[0:SIZE, 0:SIZE].astype(float)
    sizes = np.sort(small + (large - small) * rng.random(count) ** 2.6)[::-1]
    for r in sizes:
        cx, cy, turn, squash = rng.random() * SIZE, rng.random() * SIZE, rng.random() * np.pi, 0.62 + rng.random() * 0.36
        dx = (y0x0[1] - cx + SIZE / 2) % SIZE - SIZE / 2
        dy = (y0x0[0] - cy + SIZE / 2) % SIZE - SIZE / 2
        near = (np.abs(dx) < r * 1.7) & (np.abs(dy) < r * 1.7)
        u = (dx[near] * np.cos(turn) + dy[near] * np.sin(turn)) / r
        v = (-dx[near] * np.sin(turn) + dy[near] * np.cos(turn)) / (r * squash)
        # Slightly squared, slightly lopsided: a pebble, not a coin.
        d = (np.abs(u * (1 + 0.12 * v)) ** 2.3 + np.abs(v) ** 2.3) ** (1 / 2.3)
        shadow = 1 - 0.55 * np.clip(1 - np.abs(d - 1) / 0.28, 0, 1) * (d > 1)
        c[near] *= shadow[:, None]
        inside = d < 1
        dome = np.sqrt(np.clip(1 - d[inside] ** 2.2, 0, 1))
        spots = np.zeros_like(near); spots[near] = inside
        tone = hexc(palette[rng.integers(len(palette))]) * (0.82 + 0.3 * rng.random())
        top = h[spots].mean() * 0.5 + 0.18 + 0.5 * r / large * dome + 0.16 * dome
        c[spots] = tone * ((0.5 + 0.5 * dome) * (0.8 + 0.4 * grit[spots]))[:, None]
        h[spots] = top
    stones.height = np.clip(h / max(1e-6, h.max()), 0, 1)
    return c


# ---- the surfaces: each returns (colour 0..1, height 0..1, relief strength)
def bark():
    # Long plates split by cracks that wander and rejoin, as in old canopy trees.
    wander = (noise(3, 2.2, 1, 1, 1, 24) - 0.5) * 70
    d1, d2, who, tint = cells(11, 11, 0.3, 1.0)
    edge = warp(d2 - d1, wander, (noise(4, 2, 1, 1, 1, 20) - 0.5) * 60)
    tone = warp(tint[who, 0], wander, 0)
    fibre = noise(5, 1.5, 9, 1, 3)
    crack = 1 - step(edge + (noise(6, 1.6, 5, 1, 4) - 0.5) * 0.35, -0.02, 0.34)
    h = np.clip(0.72 - crack * 0.42 + (fibre - 0.5) * 0.24 + (tone - 0.5) * 0.14, 0, 1)
    c = ramp(h, (0.05, "#4a382a"), (0.35, "#6a5340"), (0.65, "#8a7159"), (0.95, "#a68f76"))
    c = mix(c, hexc("#a09a88"), 0.35 * step(noise(7, 2), 0.52, 0.72) * step(h, 0.45, 0.75))
    lichen = step(noise(8, 1.7, 1, 1, 3), 0.62, 0.7) * step(h, 0.4, 0.65)
    c = mix(c, hexc("#b9c2a4"), lichen * 0.35)
    return c, h, 3.6


def pale():
    # Palms and embaúbas: smooth, grey, ringed by the scars of old leaves.
    y = (np.arange(SIZE) + 0.5)[:, None] / SIZE
    bend = (noise(13, 2.4, 1, 1, 1, 6) - 0.5) * 0.05
    ring = np.abs(((y + bend) * 6) % 1 - 0.5) * 2
    scar = step(ring, 0.86, 0.97)
    h = np.clip(0.72 - scar * 0.4 + (noise(14, 1.6, 6, 1, 3) - 0.5) * 0.28, 0, 1)
    c = ramp(h, (0.2, "#5a5144"), (0.55, "#958c7c"), (0.9, "#bab3a4"))
    c = mix(c, hexc("#dcdccc"), 0.6 * step(noise(15, 1.9, 1, 1, 2), 0.58, 0.68))
    c = mix(c, hexc("#8c9a66"), 0.35 * step(noise(16, 2), 0.55, 0.75))
    return c, h, 2.6


def moss():
    d1, d2, who, tint = cells(26, 21)
    tuft = np.clip(1 - warp(d1, (noise(22, 2) - 0.5) * 30, (noise(23, 2) - 0.5) * 30), 0, 1)
    fine = noise(24, 0.7, 1, 1, 30)
    h = np.clip(0.25 + tuft * 0.5 + (fine - 0.5) * 0.5 + (noise(25, 2) - 0.5) * 0.4, 0, 1)
    c = ramp(h, (0.1, "#46641f"), (0.4, "#64882c"), (0.7, "#83a53a"), (0.95, "#a9c052"))
    c = mix(c, hexc("#9aa840"), 0.35 * step(noise(26, 2.2), 0.5, 0.7))
    return c, h, 3


def rock():
    big = noise(31, 2.3, 1, 1, 1)
    d1, d2, who, tint = cells(5, 32)
    split = 1 - step(warp(d2 - d1, (noise(33, 2) - 0.5) * 120, (noise(34, 2) - 0.5) * 120), 0.0, 0.07)
    grit = noise(35, 0.8, 1, 1, 24)
    h = np.clip(0.62 + (big - 0.5) * 0.7 + (grit - 0.5) * 0.08 - split * 0.2, 0, 1)
    c = ramp(h, (0.1, "#5f6766"), (0.45, "#868d89"), (0.7, "#a3a79d"), (0.95, "#c0c1b2"))
    c = mix(c, hexc("#a3937a"), 0.35 * step(noise(36, 2), 0.52, 0.74))
    c = mix(c, hexc("#c9cdb8"), 0.35 * step(noise(37, 1.5, 1, 1, 4), 0.64, 0.7))
    return c * (0.95 + 0.1 * grit[..., None]), h, 3


def pebbles():
    # Round river stones of every size heaped over sand, many of them warm.
    sand = noise(41, 0.6, 1, 1, 30)
    c, h = ramp(sand, (0.2, "#7d6b4e"), (0.8, "#b7a27a")), 0.1 * sand
    palette = ["#8b918c", "#666d6c", "#a8937a", "#bfb196", "#77685a", "#9da094", "#565c5e", "#c3beb0", "#8c7156", "#848c80", "#6f6256"]
    return stones(c, h, 620, 42, 9, 34, palette), None, 9


def stick():
    grain = noise(51, 1.5, 14, 1, 3)
    broad = noise(52, 2, 3, 1)
    d1, d2, who, tint = cells(6, 53, 0.5)
    knot = np.clip(1 - d1 / 0.16, 0, 1) * (tint[who, 0] < 0.4)
    h = np.clip(0.6 + (grain - 0.5) * 0.7 + (broad - 0.5) * 0.4 + knot * 0.2, 0, 1)
    c = ramp(h, (0.1, "#3c2a1c"), (0.45, "#6f5238"), (0.7, "#977551"), (0.95, "#bd9d74"))
    return mix(c, hexc("#3a281b"), knot * 0.6), h, 5


def thatch():
    h, tone = strands(5200, 61, 170, 2.6, 0.1)
    c = ramp(tone, (0, "#6a5230"), (0.35, "#94783f"), (0.7, "#bb9d58"), (1, "#d9c283"))
    c = c * (0.3 + 0.8 * h)[..., None]
    return mix(c, hexc("#6f7a3a"), 0.3 * step(noise(62, 2), 0.55, 0.75)), h, 4


def litter(photo):
    src = np.asarray(Image.open(photo).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS), float) / 255
    grey = src.mean(-1)
    h = np.clip(0.5 + (blur(grey, 1) - blur(grey, 14)) * 2.2, 0, 1)
    # Even out the photograph's own light, then warm it a little.
    c = np.clip(src / (blur(src, 60) + 0.05) * np.array([0.42, 0.33, 0.2]), 0, 1)
    c = mix(c, hexc("#6d8434"), 0.55 * step(noise(71, 1.9), 0.45, 0.68))
    return c, h, 3.6


def earth():
    fine, lump = noise(81, 0.9, 1, 1, 12), noise(82, 2)
    h = np.clip(0.4 + (lump - 0.5) * 0.7 + (fine - 0.5) * 0.3, 0, 1)
    c = ramp(h, (0.1, "#3b2a1b"), (0.45, "#6b4e33"), (0.75, "#8a6a47"), (0.95, "#a4865f"))
    return stones(c, h * 0.5, 70, 83, 4, 15, ["#8d8a7d", "#75705f", "#a39a86", "#6a5a48"]), None, 6


def write(folder, photo, quality=84):
    colour, relief = [], []
    for name in LAYERS:
        c, h, strength = litter(photo) if name == "litter" else globals()[name]()
        h = stones.height if h is None else h
        n = normals(blur(h, 0.7), strength)
        colour.append(np.clip(c, 0, 1))
        relief.append(np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, h]))
    for name, strips, q in [("surfaces", colour, quality), ("relief", relief, quality - 12)]:
        image = Image.fromarray((np.concatenate(strips) * 255 + 0.5).clip(0, 255).astype("uint8"))
        path = os.path.join(folder, name + ".webp")
        image.save(path, quality=q, method=6)
        print("FOREST", name, image.size, os.path.getsize(path))


if __name__ == "__main__":
    import sys
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, "static", "textures", "forest")
    os.makedirs(out, exist_ok=True)
    write(out, os.path.join(root, "static", "textures", "polyhaven", "forest-floor.jpg"))
