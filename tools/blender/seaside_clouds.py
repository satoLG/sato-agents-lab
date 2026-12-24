"""Paint the clouds of the sky by the sea: heaps of soft balls, lit from the
upper left like a gouache of a summer day.

clouds.webp holds two strips that wrap around: the towers that stand over the
sea and, below, the small far ones that sit on the horizon. Red is how much
sun a spot sees, green how close it is to a bright rim, blue how deep inside
the heap it lies; alpha is the cloud. The page's sky gives them their colours,
by day and by night (static/js/seaside-sky.js).
"""
import math
import os

import numpy as np

WIDTH, STRIPS = 2048, ((0, 1024), (1024, 256))  # top, height
HEIGHT = 1280


def noise(rng, h, w, cells):
    """Smooth value noise that wraps along x."""
    rows = max(2, round(cells * h / w)) + 2
    grid = rng.random((rows, cells))
    y, x = np.linspace(0, rows - 1.001, h), np.arange(w) * cells / w
    i, j = y.astype(int), x.astype(int)
    u, v = y - i, x - j
    u, v = (u * u * (3 - 2 * u))[:, None], v * v * (3 - 2 * v)
    a, b = grid[i][:, j % cells], grid[i][:, (j + 1) % cells]
    c, d = grid[i + 1][:, j % cells], grid[i + 1][:, (j + 1) % cells]
    return (a * (1 - v) + b * v) * (1 - u) + (c * (1 - v) + d * v) * u


def heap(rng, x, base, width, height):
    """The balls of one cloud: (x, y up, depth, radius), big ones low in the
    middle, small ones budding on their outline."""
    balls = []
    n = max(3, round(width / height * 3.2))
    for k in range(n):
        t = (k + 0.5) / n * 2 - 1 + rng.uniform(-0.12, 0.12)
        tall = height * max(0.12, (1 - abs(t) ** 1.7)) * rng.uniform(0.62, 1.0)
        r = min(width / n * rng.uniform(0.75, 1.15), tall * 0.62 + height * 0.06)
        y = 0.0
        while y < tall:
            balls.append((x + t * width / 2 + rng.uniform(-0.25, 0.25) * r, base + y, rng.uniform(-0.3, 0.3) * r, r))
            y += r * rng.uniform(0.5, 0.75)
            r *= rng.uniform(0.76, 0.93)
            if r < height * 0.05:
                break
    for generation, (share, size) in enumerate(((9, 0.5), (7, 0.44), (4, 0.42))):
        grown = []
        for bx, by, bz, br in balls if generation == 0 else balls[-min(len(balls) * 2 // 3, 420):]:
            for _ in range(share):
                a, e = rng.uniform(-0.25, math.pi + 0.25), rng.uniform(-0.2, 0.9)
                r = br * size * rng.uniform(0.6, 1.15)
                grown.append((bx + math.cos(a) * math.cos(e) * br * 0.92, by + math.sin(a) * math.cos(e) * br * 0.92, bz + math.sin(e) * br * 0.85, r))
        balls += grown
    return balls


def paint(rng, height, clouds, detail):
    """Draw the clouds of a strip, back to front."""
    w, h = WIDTH, height
    out = np.zeros((h, w, 4), "f4")
    # Wobbles the outline of every ball, so none reads as a circle.
    wob = [(noise(rng, h, w, c) - 0.5) * a for c, a in ((detail, 0.34), (detail * 2, 0.22), (detail * 5, 0.13))]
    wob = wob[0] + wob[1] + wob[2]
    grain = noise(rng, h, w, detail * 3) - 0.5
    sun = np.array([-0.55, 0.74, 0.39])
    for x, base, width, tall in clouds:
        z = np.full((h, w), -1e9, "f4")
        normal = np.zeros((h, w, 3), "f4")
        for bx, by, bz, r in heap(rng, x, base, width, tall):
            x0, x1 = math.floor(bx - r * 1.3), math.ceil(bx + r * 1.3)
            row0, row1 = max(0, math.floor(h - by - r * 1.3)), min(h, math.ceil(h - by + r * 1.3))
            if row1 <= row0:
                continue
            columns = np.arange(x0, x1) % w
            yy, xx = np.mgrid[row0:row1, x0:x1]
            dx, dy = (xx - bx) / r, (h - yy - by) / r
            d2 = (dx * dx + dy * dy) * (1 + wob[row0:row1][:, columns])
            inside = d2 < 1
            nz = np.sqrt(np.clip(1 - d2, 0, 1))
            deep = bz + nz * r
            old = z[row0:row1][:, columns]
            win = inside & (deep > old)
            at = np.nonzero(win)
            rr, cc = at[0] + row0, columns[at[1]]
            z[rr, cc] = deep[win]
            normal[rr, cc] = np.stack([dx[win], dy[win], nz[win]], -1)
        have = z > -1e8
        n = normal / np.maximum(1e-4, np.linalg.norm(normal, axis=2, keepdims=True))
        # Neighbouring balls run into one another, as wet paint does.
        weight = np.maximum(blur(have.astype("f4"), 7), 1e-3)[..., None]
        n = 0.5 * n + 0.5 * np.dstack([blur(n[..., k] * have, 7) for k in range(3)]) / weight
        up = (h - np.arange(h)[:, None] - base) / tall
        lit = (n * sun).sum(-1)
        # One soft step between sun and shade, deeper towards the base.
        body = np.clip(0.44 + 0.66 * lit + 0.42 * (up - 0.42) + 0.16 * grain, 0, 1)
        body = blur(np.where(have, body, 0), 2) / np.maximum(blur(have.astype("f4"), 2), 1e-3)
        # Crowded hollows between the balls lie in shade.
        mean = blur(np.where(have, z, 0), 14) / np.maximum(blur(have.astype("f4"), 14), 1e-3)
        hollow = np.clip((mean - z) / (tall * 0.1), 0, 1) * have
        solid = blur(have.astype("f4"), 1.1)
        # The flat base melts into the haze.
        solid *= np.clip((up + 0.02 + 0.1 * grain) / 0.16, 0, 1) ** 0.8
        edge = np.clip(1 - blur(have.astype("f4"), 9), 0, 1) * 2 * np.clip(lit + 0.35, 0, 1)
        layer = np.dstack([np.clip(body - 0.35 * hollow, 0, 1), np.clip(edge, 0, 1), hollow, solid])
        a = layer[..., 3:4]
        out[..., :3] = out[..., :3] * (1 - a) + layer[..., :3] * a
        out[..., 3:4] = out[..., 3:4] + a * (1 - out[..., 3:4])
    return out


def blur(a, s):
    """A quick gaussian that wraps along x."""
    n = max(1, round(s * 2.5))
    k = np.exp(-0.5 * (np.arange(-n, n + 1) / s) ** 2)
    k /= k.sum()
    p = np.concatenate([a[:, -n:], a, a[:, :n]], 1)
    c = np.zeros_like(a, "f4")
    for i, v in enumerate(k):
        c += v * p[:, i:i + a.shape[1]]
    p = np.concatenate([np.repeat(c[:1], n, 0), c, np.repeat(c[-1:], n, 0)], 0)
    d = np.zeros_like(c)
    for i, v in enumerate(k):
        d += v * p[i:i + a.shape[0]]
    return d


def write(folder):
    from PIL import Image
    rng = np.random.default_rng(29)
    # (x, base, width, height) in pixels: 17 to a degree.
    towers = [(760, 70, 760, 150), (1740, 90, 700, 170), (210, 62, 820, 330), (1130, 70, 900, 430), (1660, 52, 560, 230),
              (620, 330, 330, 104), (1500, 372, 420, 116), (1940, 420, 230, 66)]
    far = [(x, 20 + 12 * math.sin(x * 0.02), rng.uniform(170, 420), rng.uniform(34, 96)) for x in np.arange(60, WIDTH, 172) + rng.uniform(-40, 40, 12)[: len(np.arange(60, WIDTH, 172))]]
    sheet = np.zeros((HEIGHT, WIDTH, 4), "f4")
    for (top, height), clouds, detail in zip(STRIPS, (towers, far), (26, 48)):
        sheet[top:top + height] = paint(rng, height, clouds, detail)
    # What is clear keeps its neighbours' tone, so no dark fringe shows.
    a = sheet[..., 3:4]
    for c in range(3):
        soft = blur(sheet[..., c] * a[..., 0], 12) / np.maximum(blur(a[..., 0], 12), 1e-3)
        sheet[..., c] = np.where(a[..., 0] > 0.02, sheet[..., c], soft)
    path = os.path.join(folder, "clouds.webp")
    Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype("uint8")).save(path, quality=84, method=6, exact=True)
    print("SEASIDE", path, os.path.getsize(path))
