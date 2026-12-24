"""What hides behind the forest's waterfall: a cave and the ruin of a small
temple, plus the shelter and the bow by the camp.

Same rules as forest_models.py: numbers in the site's axes, one `Model` each.
The cave and the ruin stand where static/js/forest-layout.js says (CAVE, RUIN);
the ruin's patterns are plain stepped lines and rings of our own.
"""
import math
import random

import numpy as np

from forest_models import (TAU, Model, bromeliad, boxed, crown_of, liana, noise3, pole, rock, rope, shade_of, sphere, unit, v3)

STONE = (1.12, 1.06, 0.92)


def turn_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def tilt(axis, a):
    """Rotation about a unit axis."""
    x, y, z = unit(np.asarray(axis, float))
    c, s, k = math.cos(a), math.sin(a), 1 - math.cos(a)
    return np.array([[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]])


def block(m, r, at, size, turn=None, tint=STONE, moss=0.6, bevel=0.035, wear=0.012, layer="rock"):
    """A cut stone, its edges rounded and its corners a little worn."""
    half = np.asarray(size, float) / 2
    b = min(bevel, half.min() * 0.6)
    verts, index = [], {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                s = v3(sx, sy, sz)
                chip = v3(*[r.uniform(0, wear) for _ in range(3)])
                for k in range(3):
                    p = s * (half - b - chip)
                    p[k] = s[k] * (half[k] - chip[k] * 0.5)
                    index[(sx, sy, sz, k)] = len(verts)
                    verts.append(p)
    faces = []
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    for k in range(3):
        a, c = [i for i in range(3) if i != k]
        for s in (-1, 1):
            ring = []
            for p, q in corners:
                key = [0, 0, 0]
                key[k], key[a], key[c] = s, p, q
                ring.append(index[(*key, k)])
            faces.append(ring)
    for k in range(3):  # the bevels along each axis
        a, c = [i for i in range(3) if i != k]
        for p, q in corners:
            ends = []
            for s in (-1, 1):
                key = [0, 0, 0]
                key[k], key[a], key[c] = s, p, q
                ends.append((index[(*key, a)], index[(*key, c)]))
            faces.append([ends[0][0], ends[1][0], ends[1][1], ends[0][1]])
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                faces.append([index[(sx, sy, sz, k)] for k in range(3)])
    verts = np.array(verts)
    out = []
    for f in faces:  # every face looks outwards
        n = np.cross(verts[f[1]] - verts[f[0]], verts[f[2]] - verts[f[0]])
        f = f if n @ verts[f].mean(0) > 0 else f[::-1]
        out += [tuple(f)]
    turned = verts @ (np.eye(3) if turn is None else turn).T + np.asarray(at, float)
    up = (verts @ (np.eye(3) if turn is None else turn).T)[:, 1]
    up = up / (np.abs(up).max() + 1e-9)
    k = r.uniform(0.86, 1.08)
    green = np.clip(moss * (0.35 + 0.65 * up) + 0.35 * noise3(turned * 1.9, 5), 0, 1)
    colours = np.column_stack([np.full(len(verts), k * t) for t in tint] + [green])
    boxed(m, layer, turned, out, colours, tile=0.9)


def column(m, r, x, z, floor, height, broken=False):
    block(m, r, (x, floor + 0.09, z), (0.66, 0.18, 0.66))
    y, drums = floor + 0.18, 0
    while y < floor + height - 0.05:
        h = min(0.42, floor + height - y)
        lean = v3(r.uniform(-0.012, 0.012), 0, r.uniform(-0.012, 0.012)) * (1 + drums)
        rad = 0.235 - 0.012 * drums
        rows = [0, 0.03, h - 0.03, h]
        width = [rad - 0.025, rad, rad, rad - 0.025]
        k = r.uniform(0.88, 1.06)
        ragged = broken and y + h > floor + height - 0.06
        points, uvs, cols = np.zeros((5, 17, 3)), np.zeros((5, 17, 2)), np.zeros((5, 17, 4))
        phase = r.random()
        for i in range(5):
            for j in range(17):
                a = (j % 16) / 16 * TAU
                w = width[min(i, 3)] * (0.02 if i == 4 else 1) * (1 + 0.05 * (abs(math.cos(a * 4)) - 0.5))
                top = rows[min(i, 3)]
                if ragged and i >= 2:
                    top += 0.12 * math.sin(a * 2 + 1) + 0.05 * math.sin(a * 5)
                points[i, j] = v3(x, y + top, z) + lean + v3(math.cos(a) * w, 0, math.sin(a) * w)
                uvs[i, j] = (j / 16 * 1.6, (y + top) / 0.9 + phase)
                cols[i, j] = (k * STONE[0], k * STONE[1], k * STONE[2], min(1, (0.7 if i == 4 else 0.2) + 0.28 * math.sin(a + 0.8) + 0.3 * math.exp(-(y + top - floor) / 0.5) - 0.1))
        m.grid("rock", points, uvs, cols, flip=True)
        y, drums = y + h, drums + 1
    if not broken:
        block(m, r, (x, y + 0.06, z), (0.6, 0.13, 0.6))
        block(m, r, (x, y + 0.19, z), (0.76, 0.13, 0.76))


def stepped_line(m, r, origin, along, up, out, length, size, tint):
    """A row of stepped hooks, in low relief."""
    n = max(1, int(length / (size * 4)))
    pitch = length / n
    turn = np.column_stack([along, up, out])
    for i in range(n):
        base = origin + along * (pitch * (i + 0.5) - length / 2)
        for u, v, w, h in ((0, -1.0, 3.2, 0.62), (-1.3, 0.1, 0.62, 1.7), (-0.35, 0.85, 1.4, 0.62), (0.3, 0.25, 0.62, 0.8), (1.35, 0.0, 0.62, 1.4)):
            block(m, r, base + along * u * size + up * v * size + out * 0.012, (w * size, h * size, 0.05), turn, tint, 0.15, 0.008, 0.003)


def temple(layout):
    """A platform two steps high, four columns (two of them down), a carved
    lintel, a stone wheel on the back wall and a low altar with a bowl."""
    m, r = Model("temple"), random.Random(147)
    cave = layout["cave"]
    x0, floor, step = cave["x"], cave["floor"], cave["step"]
    top = floor + step
    X, Y, Z = v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1)
    # Paving, out of true, with gaps the moss has taken.
    for j in range(8):
        z = -44.9 - j * 0.36
        for i in range(9):
            x = x0 - 2.1 + i * 0.52 + (0.24 if j % 2 else 0)
            if r.random() < 0.24 + 0.1 * abs(i - 4) or abs(x - x0) > 1.2 + (j * 0.36):
                continue
            block(m, r, (x, floor - 0.045 + r.uniform(-0.02, 0.015), z), (r.uniform(0.42, 0.5), 0.12, r.uniform(0.28, 0.34)), tilt(v3(r.uniform(-1, 1), 0, r.uniform(-1, 1)), r.uniform(0, 0.05)) @ turn_y(r.uniform(-0.06, 0.06)), moss=0.8)
    # Two steps and the platform.
    for k, (z, half) in enumerate(((-47.5, 2.7), (-47.86, 2.5))):
        x = x0 - half
        while x < x0 + half - 0.1:
            w = min(r.uniform(0.55, 0.95), x0 + half - x)
            block(m, r, (x + w / 2, floor + step * (k + 1) / 2 - 0.16, z - 0.13), (w - 0.015, 0.33, 0.62), turn_y(r.uniform(-0.015, 0.015)), moss=0.55)
            x += w
    # What the joints show: packed earth, not the hollow under the slabs.
    block(m, random.Random(3), (x0, floor + step / 2 - 0.2, -49.68), (4.9, step + 0.1, 3.6), moss=0.3)
    block(m, random.Random(4), (x0, floor - 0.2, -47.72), (5.2, 0.42, 0.4), moss=0.3)
    for j in range(5):
        for i in range(6):
            x, z = x0 - 2.1 + i * 0.84, -48.45 - j * 0.66
            block(m, r, (x + r.uniform(-0.01, 0.01), top - 0.1 + r.uniform(-0.012, 0.012), z), (0.82, 0.2, 0.64), turn_y(r.uniform(-0.012, 0.012)), moss=0.5)
    for (x, z), height, broken in (((-1.62, -48.35), 2.15, False), ((1.62, -48.35), 0.95, True), ((-1.62, -49.95), 2.15, False), ((1.62, -49.95), 2.15, False)):
        column(m, r, x0 + x, z, top, height, broken)
    # The back lintel still stands; the left beam holds; the front one fell.
    high = top + 2.15 + 0.42
    block(m, r, (x0, high, -49.95), (4.15, 0.34, 0.52), tilt(Z, -0.012))
    block(m, r, (x0, high + 0.25, -49.95), (4.4, 0.16, 0.64), tilt(Z, -0.012), moss=0.85)
    stepped_line(m, r, v3(x0, high, -49.68), X, Y, Z, 3.9, 0.075, (1.28, 1.2, 1.02))
    block(m, r, (x0 - 1.62, high, -49.15), (0.46, 0.32, 2.0), tilt(X, 0.03))
    fallen = turn_y(0.5) @ tilt(X, 0.35)
    block(m, r, (x0 + 2.45, floor + 0.2, -46.9), (1.75, 0.36, 0.44), fallen, moss=0.8)
    stepped_line(m, r, v3(x0 + 2.45, floor + 0.2, -46.9) + fallen @ v3(0, 0, 0.23), fallen @ X, fallen @ Y, fallen @ Z, 1.5, 0.075, (1.28, 1.2, 1.02))
    for x, z, s, a in ((1.15, -47.15, 0.3, 0.7), (2.0, -48.0, 0.24, 1.9), (-2.35, -47.2, 0.34, 0.3), (-2.0, -46.5, 0.2, 2.2), (2.9, -48.2, 0.38, 1.2), (3.0, -45.9, 0.2, 0.4), (-2.7, -48.6, 0.28, 2.8)):
        y = floor + s * 0.35 + (step if z < -47.9 and abs(x) < 2.4 else 0)
        block(m, r, (x0 + x, y, z), (s * 1.3, s * 0.9, s), turn_y(a) @ tilt(v3(1, 0, 0.4), 0.3), moss=0.8, bevel=0.05, wear=0.05)
    # The wheel on the back wall: rings and rays, a piece of its rim gone.
    centre, back = v3(x0, top + 1.32, -50.55), -50.55
    for radius, depth, k in ((0.92, 0.0, 0.92), (0.78, 0.05, 1.1), (0.52, 0.1, 0.96), (0.3, 0.15, 1.16)):
        n = 36
        points, uvs, cols = np.zeros((4, n + 1, 3)), np.zeros((4, n + 1, 2)), np.zeros((4, n + 1, 4))
        for i, (q, d) in enumerate(((1, -0.12), (1, 0.035), (0.97, 0.05), (0.0, 0.05))):
            for j in range(n + 1):
                a = (j % n) / n * TAU
                gone = 0.72 if radius > 0.7 and 0.35 < a < 1.0 else 1
                p = v3(math.cos(a) * radius * q * gone, math.sin(a) * radius * q * gone, depth + d)
                points[i, j] = centre + p
                uvs[i, j] = (points[i, j][0] / 0.9, points[i, j][1] / 0.9 + p[2])
                cols[i, j] = (k * STONE[0], k * STONE[1], k * STONE[2], 0.15 + 0.5 * max(0, math.sin(a)) * (radius > 0.7))
        m.grid("rock", points, uvs, cols, flip=False)
    for i in range(12):
        a = (i + 0.5) / 12 * TAU
        if 0.35 < a < 1.0:
            continue
        d = v3(math.cos(a), math.sin(a), 0)
        turn = np.column_stack([v3(-d[1], d[0], 0), d, Z])
        block(m, r, centre + d * 0.65 + v3(0, 0, 0.1), (0.075, 0.17, 0.05), turn, (1.3, 1.22, 1.04), 0.1, 0.01, 0.003)
    # The altar and its bowl.
    for w, y, h in ((0.98, 0.1, 0.2), (0.72, 0.36, 0.34), (0.9, 0.59, 0.13)):
        block(m, r, (x0, top + y, -49.72), (w, h, w * 0.78), turn_y(0.01), moss=0.35)
    rim = [(0.17, 0.0), (0.3, 0.06), (0.36, 0.17), (0.33, 0.18), (0.27, 0.1), (0.0, 0.07)]
    points, uvs, cols = np.zeros((6, 21, 3)), np.zeros((6, 21, 2)), np.zeros((6, 21, 4))
    for i, (q, h) in enumerate(rim):
        for j in range(21):
            a = (j % 20) / 20 * TAU
            points[i, j] = v3(x0 + math.cos(a) * q, top + 0.65 + h, -49.72 + math.sin(a) * q)
            uvs[i, j] = (j / 20 * 2, i * 0.2)
            cols[i, j] = (1.2, 1.12, 0.98, 0.12)
    m.grid("rock", points, uvs, cols, flip=True)
    # The wood takes it back: roots and vines down from the skylight, ferns
    # and air plants in every crack.
    sx, sz = cave["skylight"]
    roof = floor + 4.1
    for i in range(7):
        a = i * 2.4 + 1.2
        s = v3(sx + math.cos(a) * 0.72, roof + 0.7, sz + math.sin(a) * 0.72)
        e = s + v3(math.cos(a) * r.uniform(0.0, 0.5), -r.uniform(1.0, 2.6), math.sin(a) * r.uniform(0.0, 0.5))
        liana(m, r, s, e, 0, r.uniform(0.01, 0.02), leaves=6)
    for x, z, s in ((-2.9, -46.2, 0.9), (2.9, -47.5, 0.85), (-2.6, -47.6, 0.7), (2.1, -45.6, 0.6), (-1.7, -45.0, 0.6), (-2.95, -48.9, 0.8), (2.75, -49.5, 0.75), (0.95, -47.05, 0.45), (-0.9, -50.3, 0.5)):
        y = floor + (step if z < -47.9 and abs(x) < 2.5 else 0)
        crown_of(m, r, v3(x0 + x, y, z), 8, "fern", s, 0.5, 3, (0.5, 1.8), (1.5, 1.0), fold=0.2)
    for x, y, z, s in ((1.62, top + 0.98, -48.35, 0.5), (-1.62, high + 0.32, -49.3, 0.45), (0.9, high + 0.33, -49.95, 0.5), (2.6, floor + 0.42, -47.0, 0.45)):
        bromeliad(m, r, (x0 + x, y, z), s, r.random() * 6, 9)
    for i in range(14):
        x = r.uniform(-2.1, 2.1)
        s = v3(x0 + x, high + 0.3, -49.64)
        d = unit(v3(r.uniform(-0.3, 0.3), -1, 0.45))
        m.card("philodendron", s, d, X, r.uniform(0.28, 0.46), r.uniform(0.26, 0.42), shade_of(r, 0.8, 1.05), sway=(0, 0.4), segs=2, droop=0.4, normal=v3(0, 0.5, 1))
    return m


def cave(layout):
    """The hollow itself: one closed skin of rock seen from inside, its floor
    level enough to stand on and its roof open to the sky at one spot."""
    m, r = Model("cave"), random.Random(143)
    c = layout["cave"]
    x0, floor = c["x"], c["floor"]
    sx, sz = c["skylight"]
    rows, below, over = c["rows"], 8, 22
    cols = below + over + 1
    pts, uvs, cs = np.zeros((len(rows), cols, 3)), np.zeros((len(rows), cols, 2)), np.zeros((len(rows), cols, 4))
    for i, (z, wide, high) in enumerate(rows):
        ground = floor - 1.25 * max(0, min(1, (z + 43.5) / 0.9))
        for j in range(cols):
            if j <= below:  # floor, from right to left
                f = 1 - 2 * j / below
                p = v3(x0 + wide * f, ground - 0.05 + 0.05 * float(noise3(v3(f * wide * 2, z * 2, 3), 6)), z)
                k, green = 0.86, 0.35 + 0.35 * float(noise3(v3(f * wide, 0, z), 11))
            else:
                a = math.pi * (j - below) / over
                fx, fy = -math.cos(a), math.sin(a) ** 0.72
                # The sill reaches the pool; walls and roof start behind the falls.
                p = v3(x0 + wide * fx, ground + (high + floor - ground) * fy, min(z, -43.95))
                lump = 0.34 * float(noise3(p * 0.9, 21)) + 0.14 * float(noise3(p * 2.7, 8))
                push = min(1, wide / 1.6) * min(1, (j - below) / 2) * min(1, (cols - 1 - j) / 2)
                p = p + v3(fx, fy * 0.8, 0) * lump * push * (0.35 if z > -44 else 1)
                ledge = math.floor(p[1] * 1.6 + 0.4 * float(noise3(p * 0.6, 4)))
                p = p + v3(fx, 0, 0) * 0.1 * math.sin(ledge * 9.1) * push
                k = 0.86 + 0.1 * math.sin(ledge * 5.3)
                green = 0.5 * math.exp(-(p[1] - floor) / 0.7) + 0.25 * float(noise3(p * 1.4, 15))
                # The skylight: the roof runs up into a short shaft.
                near = math.hypot(p[0] - sx, p[2] - sz)
                if p[1] > floor + 2.6 and near < 1.25:
                    lift = min(1, max(0, (1.25 - near) / 0.5))
                    p = p + v3(0, 1.5 * lift * lift * (3 - 2 * lift), 0)
                    green = max(green, 0.9 * lift)
            pts[i, j] = p
            cs[i, j] = (k * 1.02, k, k * 0.95, min(1, max(0, green)))
    pts[:, -1] = pts[:, 0]
    pts[-1] = v3(x0, floor + 0.8, rows[-1][0] - 0.05)  # the end closes to a point
    uvs[:, 1:, 0] = np.cumsum(np.linalg.norm(np.diff(pts, axis=1), axis=2).mean(0))[None] / 1.4
    uvs[1:, :, 1] = np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=2).mean(1))[:, None] / 1.4
    # Seen from inside: the skin faces its own axis.
    i, j = len(rows) // 2, below + over // 2
    n = np.cross(pts[i, j + 1] - pts[i, j], pts[i + 1, j] - pts[i, j])
    m.grid("rock", pts, uvs, cs, flip=bool(n[1] > 0))
    for k in range(10):
        a = r.uniform(0.15, math.pi - 0.15)
        z = r.uniform(-49, -45.4)
        size = r.uniform(0.18, 0.5)
        w = np.interp(-z, [-q[0] for q in rows], [q[1] for q in rows])
        side = -1 if math.cos(a) > 0 else 1
        m.merge(rock(f"c{k}", 200 + k, (1, 0.75, 0.9), rows=6, cols=9, moss=0.7), (x0 + side * (w - 0.1), floor + size * 0.2, z), r.random() * 6, size)
    return m


def mouth(m, layout):
    """Boulders that frame the way in, merged into the cliff."""
    r, c = random.Random(171), layout["cave"]
    stones = [rock(f"m{i}", 210 + i, (1, 0.85, 0.9), rows=8, cols=12, moss=0.7) for i in range(3)]
    for i in range(13):
        a = math.pi * (i / 12)
        size = r.uniform(0.4, 0.52)
        at = v3(c["x"] - math.cos(a) * 2.12, c["floor"] - 0.25 + 3.15 * math.sin(a) ** 0.8, -44.05 + r.uniform(-0.12, 0.05) - 0.25 * math.sin(a))
        m.merge(stones[i % 3], at, r.random() * 6, size)


def shelter():
    """What someone lost in the wood would build: a branch laid across two
    forked ones, poles leaning on it to the ground and big leaves laid over
    them like tiles. Under it, a bed of fronds and ferns. It opens to +z."""
    m, r = Model("shelter"), random.Random(55)
    bark, ridge, half = (0.98, 0.92, 0.84), 1.62, 1.35
    front, back = 0.8, -1.35
    def limb(points, r0, r1, sides=8, moss=0.25, layer="bark"):
        pts = [np.asarray(p, float) for p in points]
        n = len(pts) - 1
        m.tube(layer, pts, [r0 + (r1 - r0) * i / n for i in range(n + 1)], sides, tint=tuple(np.array(bark) * r.uniform(0.85, 1.08)), moss=lambda i, a, d: moss * max(0, d[1] + 0.3), tile=0.6, repeat=1, cap="stick", shape=lambda i, a: 1 + 0.08 * math.sin(a * 3 + i * 1.7))
    # Two forked branches, one stouter and leaning.
    for s, lean in ((-1, 0.1), (1, -0.05)):
        x = s * half
        crotch = v3(x * 0.96, ridge - 0.12, front + lean)
        limb([(x * 1.04, -0.2, front - lean), (x, 0.55, front), (x * 0.95, 1.05, front + lean * 1.3), crotch], 0.075, 0.055)
        limb([crotch, crotch + v3(0.13, 0.17, 0.02), crotch + v3(0.17, 0.4, 0.05)], 0.05, 0.028, 7)
        limb([crotch, crotch + v3(-0.12, 0.18, -0.02), crotch + v3(-0.2, 0.34, 0.0)], 0.046, 0.024, 7)
        rope(m, crotch + v3(0, 0.1, 0), (0.1, 0.4, 1), 0.075, turns=4)
    limb([(-half - 0.42, ridge + 0.02, front + 0.12), (-0.5, ridge + 0.06, front + 0.02), (0.45, ridge - 0.02, front), (half + 0.5, ridge + 0.07, front - 0.06)], 0.062, 0.045, moss=0.6)
    limb([(half + 0.3, ridge + 0.06, front - 0.05), (half + 0.5, ridge + 0.3, front + 0.05)], 0.03, 0.012, 6)
    # Poles from the branch to the ground, no two alike.
    for i in range(9):
        x = -half - 0.08 + (2 * half + 0.16) * i / 8 + r.uniform(-0.06, 0.06)
        foot = v3(x + r.uniform(-0.14, 0.14), -0.12, back + r.uniform(-0.16, 0.12))
        head = v3(x, ridge + 0.09, front + r.uniform(0.02, 0.09))
        head = head + unit(head - foot) * r.uniform(0.05, 0.42)
        limb([foot, foot * 0.55 + head * 0.45 + v3(r.uniform(-0.05, 0.05), 0.03, 0), head], r.uniform(0.034, 0.048), r.uniform(0.02, 0.03), 6)
    slope = unit(v3(0, -(ridge + 0.1), back - front))
    face = unit(np.cross(v3(1, 0, 0), slope))
    face = face if face[1] > 0 else -face
    long = math.hypot(ridge + 0.1, back - front)
    for t in (0.3, 0.62):
        q = v3(0, ridge + 0.1, front) + slope * long * t + face * 0.05
        limb([q + v3(-half - 0.25, 0, 0), q + v3(0, 0.03, 0), q + v3(half + 0.25, 0, 0)], 0.026, 0.02, 6)
    # Big leaves from the plants around, tip down, each row over the one below.
    greens = lambda: tuple(np.array((0.96, 1.0, 0.86) if r.random() < 0.72 else (1.45, 1.12, 0.7)) * r.uniform(0.72, 1.0))
    for row in range(6):
        t = 0.84 - row * 0.145
        for i in range(8):
            x = -half - 0.22 + (2 * half + 0.44) * (i + 0.5 * (row % 2)) / 7.5 + r.uniform(-0.06, 0.06)
            foot = v3(x, ridge + 0.1, front) + slope * long * (t - 0.14) + face * (0.075 + 0.02 * row + r.uniform(0, 0.03))
            down = unit(slope + v3(r.uniform(-0.3, 0.3), 0, 0) + face * 0.05)
            m.card("heliconia", foot, down, np.cross(face, down), r.uniform(0.95, 1.2), r.uniform(0.42, 0.52), greens(), sway=(0, 0.12), segs=3, droop=0.12, fold=0.16, normal=face + v3(0, 0.2, 0))
    # Their undersides, in the shade.
    for row in range(5):
        for i in range(7):
            x = -half - 0.1 + (2 * half + 0.2) * (i + 0.5 * (row % 2)) / 6.5
            foot = v3(x, ridge + 0.1, front) + slope * long * (0.74 - row * 0.18) + face * 0.055
            down = unit(slope + v3(r.uniform(-0.25, 0.25), 0, 0))
            m.card("heliconia", foot, down, np.cross(face, down), 1.05, 0.56, tuple(np.array((0.5, 0.52, 0.4)) * r.uniform(0.75, 1.1)), sway=(0, 0.02), segs=1, normal=-face + v3(0, -0.4, 0))
    # Fronds thrown over the top; some hang in front of the opening's corners.
    for i in range(9):
        x = -half - 0.15 + (2 * half + 0.3) * i / 8 + r.uniform(-0.08, 0.08)
        foot = v3(x, ridge + 0.24, front + 0.22)
        up = unit(slope + face * 0.12 + v3(r.uniform(-0.25, 0.25), 0, 0))
        m.card("palm", foot, up, np.cross(face, up), r.uniform(1.5, 2.1), 0.5, greens(), sway=(0, 0.25), segs=5, droop=0.25, fold=0.25, normal=face + v3(0, 0.3, 0))
    for i in range(13):
        x = -half - 0.3 + (2 * half + 0.6) * i / 12 + r.uniform(-0.08, 0.08)
        up = unit(v3(r.uniform(-0.4, 0.4), 0.3, 1))
        kind, l, w = (("palm", 0.95, 0.36), ("heliconia", 0.72, 0.36), ("palm", 0.8, 0.32), ("philodendron", 0.55, 0.5))[i % 4]
        m.card(kind, v3(x, ridge + 0.16, front - 0.22), up, np.cross(up, v3(0, 1, 0)), l * r.uniform(0.9, 1.15), w, greens(), sway=(0, 0.4), segs=5, droop=1.45, fold=0.2, normal=v3(0, 0.8, 0.5))
    # One side closed against the wind.
    for i in range(6):
        z = back + 0.35 + (front - back - 0.5) * i / 5
        h = 0.25 + (ridge - 0.1) * (z - back) / (front - back)
        up = unit(v3(0.22, 1, r.uniform(-0.12, 0.12)))
        m.card("heliconia", v3(-half - 0.24, -0.03, z), up, v3(0, 0, 1), min(1.5, h * 1.05), 0.44, greens(), sway=(0, 0.15), segs=3, droop=-0.05, fold=0.15, normal=v3(-1, 0.4, 0))
    # The bed: a low heap of dry straw under ferns, fronds and broad leaves.
    n, q = 9, 24
    points, uvs, cols = np.zeros((n, q + 1, 3)), np.zeros((n, q + 1, 2)), np.zeros((n, q + 1, 4))
    for i in range(n):
        t = i / (n - 1)
        for j in range(q + 1):
            a = (j % q) / q * TAU
            w = 1 + 0.08 * math.sin(a * 3 + 1) + 0.06 * math.sin(a * 7)
            x, z = math.cos(a) * 1.14 * t * w, math.sin(a) * 0.66 * t * w
            points[i, j] = v3(x, 0.17 * (1 - t ** 3.2) - 0.03 + 0.02 * math.sin(x * 9) * math.cos(z * 11), z - 0.12)
            uvs[i, j] = (x / 0.7, z / 0.7)
            k = 0.62 + 0.3 * (1 - t) + 0.08 * math.sin(a * 5 + i)
            cols[i, j] = (k, k * 0.94, k * 0.8, 0.12)
    m.grid("thatch", points, uvs, cols, flip=False)
    for i in range(34):
        a, d = i * 2.4, (i / 34) ** 0.5
        x, z = math.cos(a) * d * 1.02, math.sin(a) * d * 0.56 - 0.12
        out = unit(v3(math.cos(a) + r.uniform(-0.6, 0.6), 0.09, math.sin(a) * 0.8 + r.uniform(-0.6, 0.6)))
        kind = ("fern", "palm", "heliconia", "fern")[i % 4]
        l = {"fern": 0.62, "palm": 1.1, "heliconia": 0.8}[kind] * r.uniform(0.85, 1.1)
        dry = r.random() < 0.55
        c = np.array((1.55, 1.15, 0.72) if dry else (0.95, 1, 0.82)) * r.uniform(0.7, 0.95)
        m.card(kind, v3(x, 0.15 * (1 - d ** 3) + 0.015 + i * 0.0012, z) - out * l * 0.42, out, np.cross(out, v3(0, 1, 0)), l, l * {"fern": 0.5, "palm": 0.27, "heliconia": 0.36}[kind], tuple(c), sway=(0, 0.02), segs=3, droop=0.12, fold=-0.12, normal=v3(0, 1, 0.1))
    # A bundle of rolled leaves for a pillow, a stone at each foot.
    for i in range(3):
        z = -0.42 + i * 0.13
        m.tube("thatch", [v3(-0.98, 0.21 + 0.05 * (i == 1), z - 0.12), v3(-0.72, 0.23 + 0.05 * (i == 1), z - 0.1), v3(-0.95 + 0.5, 0.2, z - 0.1)], [0.05, 0.075, 0.05], 8, tint=(0.9, 0.95, 0.7), moss=0.2, tile=0.4, repeat=1, cap="thatch")
    stones = [rock(f"s{i}", 90 + i, (1, 0.8, 1), rows=6, cols=9, moss=0.7) for i in range(2)]
    for x, z, s in ((-half * 1.05, front + 0.14, 0.17), (-half * 1.12, front - 0.16, 0.12), (half * 1.04, front + 0.12, 0.16), (half * 1.1, front - 0.13, 0.13), (-0.9, back - 0.12, 0.14), (0.35, back - 0.16, 0.17), (1.2, back - 0.08, 0.13)):
        m.merge(stones[r.randrange(2)], (x, 0.03, z), r.random() * 6, s)
    return m


def bow():
    """The survivor's bow: a crooked branch, bark still on at the grip, a cord
    of twisted fibre, two arrows with stone points. It leans on the stump."""
    m, r = Model("bow"), random.Random(88)
    b = Model("b")
    n, high = 15, 1.42
    pts = []
    for i in range(n):
        t = i / (n - 1) * 2 - 1
        curve = 0.3 * (1 - abs(t) ** 2.1) - 0.05 * max(0, abs(t) - 0.82) / 0.18
        pts.append(v3(curve + 0.012 * math.sin(i * 1.7), high / 2 * (1 + t), 0.014 * math.sin(i * 1.1 + 1)))
    b.tube("stick", pts, [0.012 + 0.021 * (1 - abs(i / (n - 1) * 2 - 1) ** 1.6) for i in range(n)], 9, tint=lambda i, a: tuple(np.array((0.98, 0.84, 0.66)) * (0.88 + 0.12 * math.sin(i * 2.3 + a))), tile=0.45, repeat=1, cap="stick", shape=lambda i, a: 1 + 0.08 * math.sin(a * 2 + i * 1.9))
    for i, s in ((4, 1), (10, -1)):  # knots left by twigs
        b.tube("bark", [pts[i], pts[i] + v3(0.035, 0.03 * s, 0.03 * s)], [0.02, 0.009], 6, tint=(0.85, 0.75, 0.62), tile=0.3, repeat=1, cap="stick")
    mid = n // 2
    b.tube("bark", pts[mid - 1:mid + 2], [0.039, 0.042, 0.039], 9, tint=(0.62, 0.5, 0.4), tile=0.3, repeat=1)
    for i, turns in ((mid - 1, 3), (mid + 1, 3), (1, 4), (n - 2, 4)):
        rope(b, pts[i], pts[min(n - 1, i + 1)] - pts[i - 1], 0.043 if abs(i - mid) < 2 else 0.021, turns=turns, thick=0.007)
    low, top = pts[0] + v3(0, 0.035, 0), pts[-1] - v3(0, 0.035, 0)
    b.tube("stick", [low + (top - low) * i / 6 + v3(-0.004 * math.sin(i * 2), 0, 0.003 * math.sin(i * 3)) for i in range(7)], [0.0055] * 7, 5, tint=(1.45, 1.38, 1.15), tile=0.12, repeat=1)
    # Lean it: foot on the ground beside the stump, belly to the viewer.
    lean = tilt(v3(0.25, 0, 1), 0.42) @ turn_y(-0.75)
    m.merge(b, (0.66, -0.01, 0.3), 0, 1, lean)
    for i, (at, yaw, dip) in enumerate((((0.02, 0.492, 0.06), 0.5, 0.0), ((-0.04, 0.512, -0.02), 0.9, 0.012))):
        d = v3(math.cos(yaw), dip, -math.sin(yaw))
        a, e = np.array(at, float) - d * 0.42, np.array(at, float) + d * 0.42
        m.tube("stick", [a, (a + e) / 2 + v3(0, 0.004, 0), e], [0.0095, 0.0105, 0.009], 6, tint=(1.05, 0.92, 0.74), tile=0.4, repeat=1, cap="stick")
        verts, faces = sphere(4, 6)
        side = np.cross(d, v3(0, 1, 0))
        shape = np.array([d * p[1] * 0.075 + side * p[0] * 0.03 + v3(0, 1, 0) * p[2] * 0.011 for p in verts])
        boxed(m, "rock", shape + e + d * 0.05, [f[::-1] for f in faces] if np.linalg.det(np.column_stack([side, d, v3(0, 1, 0)])) < 0 else faces, np.tile((0.5, 0.52, 0.55, 0), (len(verts), 1)), tile=0.3)
        rope(m, e, d, 0.012, turns=3, thick=0.005)
        for k in range(3):
            q = tilt(d, k * TAU / 3) @ v3(0, 1, 0)
            m.card("bromeliad", a + d * 0.02 + q * 0.006, unit(d + q * 0.12), q, 0.17, 0.06, (1.35, 1.1, 0.75), sway=(0, 0), normal=v3(0, 1, 0))
    return m
