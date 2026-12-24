"""The forest's models: trunks, plants, rocks, the hut, the campfire.

Geometry is written directly as numbers, in the site's axes (metres, y up, z
towards the camera, each model standing at its own origin). A `Model` has any
number of surfaces, each named after a tile of forest_textures.LAYERS, plus
`leaf` for the cards cut from the leaf atlas (forest_leaves.TILES).

Every vertex carries a colour: red, green and blue tint the texture (ambient
occlusion is multiplied in later, by build_forest.py), and alpha is how much
moss covers a solid surface, or how freely a leaf sways.

Models named `…-far` are the lighter versions drawn from a distance.
"""
import math
import random

import numpy as np

from forest_leaves import H as ATLAS_H, TILES, W as ATLAS_W

TAU = math.tau
v3 = lambda *a: np.array(a, float)


def unit(v):
    return v / (np.linalg.norm(v) + 1e-9)


def noise3(p, seed=0):
    """Cheap smooth 3D noise in -1..1 for lumps."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    s = seed * 1.7
    return (np.sin(x * 1.7 + s + 1.3 * np.sin(y * 1.1 + s)) * np.cos(z * 1.9 - s) + np.sin(y * 2.3 - x * 0.7 + s * 2) * np.cos(z * 1.3 + x + s)) * 0.5


class Model:
    def __init__(self, name):
        self.name, self.parts = name, {}

    def part(self, layer):
        return self.parts.setdefault(layer, {"v": [], "f": [], "uv": [], "c": [], "n": []})

    def grid(self, layer, points, uvs, colours, wrap=False, normals=None, flip=False):
        """A sheet of rows x columns points; `wrap` joins its first and last column."""
        p = self.part(layer)
        rows, cols = points.shape[:2]
        base = len(p["v"])
        p["v"] += list(points.reshape(-1, 3))
        p["uv"] += list(uvs.reshape(-1, 2))
        p["c"] += list(np.broadcast_to(colours, (rows, cols, 4)).reshape(-1, 4))
        p["n"] += list(normals.reshape(-1, 3)) if normals is not None else [None] * (rows * cols)
        for i in range(rows - 1):
            for j in range(cols - 1):
                a = base + i * cols + j
                f = (a, a + 1, a + cols + 1, a + cols)
                p["f"].append(f[::-1] if flip else f)

    def tube(self, layer, path, radii, sides=8, tint=(1, 1, 1), moss=0.0, tile=1.1, cap=False, shape=None, repeat=None):
        """A limb along `path`. `shape(i, angle)` scales the radius; `moss` may be a function of (i, angle, normal)."""
        path = [np.asarray(q, float) for q in path]
        n = len(path)
        side = None
        length, rows, uvs, cols = 0, [], [], []
        mean = max(1e-3, sum(radii) / n)
        around = repeat or max(1, round(TAU * mean / tile))
        for i in range(n):
            t = unit(path[min(n - 1, i + 1)] - path[max(0, i - 1)])
            if side is None:
                side = unit(np.cross(t, v3(0, 0, 1) if abs(t[2]) < 0.9 else v3(1, 0, 0)))
            side = unit(side - t * np.dot(side, t))
            across = np.cross(t, side)
            if i:
                length += np.linalg.norm(path[i] - path[i - 1])
            row, u, c = [], [], []
            for k in range(sides + 1):
                a = k % sides / sides * TAU
                d = side * math.cos(a) + across * math.sin(a)
                r = radii[i] * (shape(i, math.atan2(d[2], d[0])) if shape else 1)
                row.append(path[i] + d * r)
                u.append((k / sides * around, length / tile))
                m = moss(i, a, d) if callable(moss) else moss
                c.append((*(tint(i, a) if callable(tint) else tint), m))
            rows.append(row), uvs.append(u), cols.append(c)
        self.grid(layer, np.array(rows), np.array(uvs), np.array(cols))
        if cap:
            for end, order in ((0, 1), (n - 1, -1)):
                p = self.part(cap)
                base, ring = len(p["v"]), rows[end][:sides]
                centre = sum(ring) / sides
                p["v"] += [centre] + list(ring)
                p["uv"] += [(0.5, 0.02)] + [(k / sides, 0.02 + 1.4 * radii[end]) for k in range(sides)]
                p["c"] += [(*(tint(end, 0) if callable(tint) else tint), 0)] * (sides + 1)
                p["n"] += [None] * (sides + 1)
                for k in range(sides):
                    f = (base, base + 1 + (k + 1) % sides, base + 1 + k)
                    p["f"].append(f if order > 0 else f[::-1])

    def card(self, tile, foot, up, right, height, width, tint=(1, 1, 1), sway=(0.2, 1), segs=1, droop=0.0, fold=0.0, normal=None, crop=(0, 1), round=None):
        """A leaf card from the atlas: `foot` is the middle of its lower edge.
        `droop` bends it down along its length, `fold` lowers its middle.
        With `round` (a point) the card takes light as part of a ball around it."""
        x, y, w, h = TILES[tile]
        m = 3
        u0, u1 = (x + m) / ATLAS_W, (x + w - m) / ATLAS_W
        up, right = unit(np.asarray(up, float)), unit(np.asarray(right, float))
        face = unit(np.cross(right, up))
        cols = 3 if fold else 2
        rows, uvs, cs, ns = [], [], [], []
        at, direction = np.asarray(foot, float).copy(), up.copy()
        for i in range(segs + 1):
            t = i / segs
            if i:
                direction = unit(direction + v3(0, -1, 0) * droop / segs * (0.4 + 1.2 * t))
                at = at + direction * height / segs
            f = unit(np.cross(right, direction))
            q = crop[0] + (crop[1] - crop[0]) * t
            row, u = [], []
            for j in range(cols):
                s = j / (cols - 1) * 2 - 1
                row.append(at + right * s * width / 2 + f * (abs(s) * fold * width / 2))
                # Site and glTF images count v from the top.
                u.append((u0 + (u1 - u0) * (s + 1) / 2, (y + h - m - (h - 2 * m) * q) / ATLAS_H))
            rows.append(row), uvs.append(u)
            cs.append([(*tint, sway[0] + (sway[1] - sway[0]) * t)] * cols)
            ns.append([unit(q - round) for q in row] if round is not None else [unit(normal if normal is not None else f + v3(0, 0.8, 0))] * cols)
        self.grid("leaf", np.array(rows), np.array(uvs), np.array(cs), normals=np.array(ns))

    def merge(self, other, at=(0, 0, 0), turn=0.0, size=1.0, tilt=None):
        """Add a copy of another model."""
        ca, sa = math.cos(turn), math.sin(turn)
        m = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]])
        if tilt is not None:
            m = tilt @ m
        for layer, q in other.parts.items():
            p = self.part(layer)
            base = len(p["v"])
            p["v"] += [m @ (np.asarray(a) * size) + np.asarray(at, float) for a in q["v"]]
            p["n"] += [None if a is None else m @ np.asarray(a) for a in q["n"]]
            p["uv"] += q["uv"]
            p["c"] += q["c"]
            p["f"] += [tuple(i + base for i in f) for f in q["f"]]
        return self

    def triangles(self):
        return sum(len(f) - 2 for p in self.parts.values() for f in p["f"])


# ---- plants ---------------------------------------------------------------
def shade_of(r, lo=0.85, hi=1.15, warm=0.08):
    k, w = r.uniform(lo, hi), r.uniform(-warm, warm)
    return (k * (1 + w), k, k * (1 - w * 1.5))


def leaf_cloud(m, r, centre, radius, count, size, tiles, squash=0.8, crown=None, tone=1.0):
    """A round, airy clump: sprays of leaves scattered over the skin of a ball.
    They take the ball's light, not their own, so it reads as one soft mass
    with a bright top and a cool underside (after Bruno Simon's folio-2025)."""
    centre = np.asarray(centre, float)
    # Each clump its own green, from deep to sunny.
    warm = r.uniform(-0.1, 0.16)
    tone = tone * r.uniform(0.86, 1.1) * v3(1 + warm, 1 + 0.2 * warm, 1 - 0.8 * warm)
    heart = centre - v3(0, 0.18 * radius, 0)
    if crown is not None:
        heart = heart * 0.75 + np.asarray(crown, float) * 0.25
    for i in range(count):
        # An even spread over the ball, thinner underneath.
        y = 1 - 1.72 * (i + 0.5) / count
        a, flat = i * 2.39996 + r.uniform(-0.3, 0.3), math.sqrt(max(0, 1 - y * y))
        d = v3(math.cos(a) * flat, y, math.sin(a) * flat)
        q = 1 - 0.75 * r.random() ** 3
        at = centre + d * radius * q * v3(1, squash, 1)
        face = unit(d * 0.7 + v3(r.uniform(-0.8, 0.8), r.uniform(-0.45, 0.45), r.uniform(-0.8, 0.8)))
        side = unit(np.cross(face, v3(0.1, 1, 0.05)))
        rise = np.cross(side, face)
        turn = r.random() * TAU
        up, right = side * math.sin(turn) + rise * math.cos(turn), side * math.cos(turn) - rise * math.sin(turn)
        s = size * r.uniform(0.85, 1.15)
        tint = tuple(np.array(shade_of(r, 0.93, 1.07, 0.05)) * tone * (0.62 + 0.38 * q) * (0.86 + 0.18 * y))
        m.card(r.choice(tiles), at - up * s * 0.5, up, right, s, s, tint, sway=(0.75, 0.75), round=heart)


def bromeliad(m, r, at, size, turn=0.0, blades=13, red=True, up=(0, 1, 0)):
    up = unit(np.asarray(up, float))
    side = unit(np.cross(up, v3(0.3, 0.1, 1)))
    ahead = np.cross(side, up)
    for i in range(blades):
        a, ring = turn + i * 2.4, i / blades
        out = side * math.cos(a) + ahead * math.sin(a)
        lift = 0.35 + 1.5 * ring
        heart = (1.5, 0.42, 0.4) if red and ring > 0.62 else (1, 1, 1)
        k = r.uniform(0.85, 1.1)
        m.card("bromeliad", np.asarray(at, float) + out * 0.03 * size, out + up * lift, np.cross(up, out), size * (1 - 0.35 * ring), size * 0.17, tuple(np.array(heart) * k), sway=(0, 0.25), segs=2, droop=0.9 - 0.4 * ring, fold=0.35, normal=out + up)


def trunk(m, r, height, radius, roots, flare, spread, far=False, lean=0.05, moss=0.8, layer="bark", tint=(1, 1, 1), top=0.35):
    """A bole with buttress roots that run out along the ground. Returns its axis."""
    phase = [i / roots * TAU + r.uniform(-0.25, 0.25) for i in range(roots)]
    reach = [r.uniform(0.7, 1.15) for _ in range(roots)]
    bend = [r.uniform(-lean, lean) for _ in range(4)]
    axis = lambda y: v3(bend[0] * y + bend[2] * math.sin(y * 0.55), y, bend[1] * y + bend[3] * math.sin(y * 0.5 + 1))
    ys = [0, 0.7, 2.4, 5, height] if far else [-0.12, 0.08, 0.25, 0.48, 0.8, 1.25, 1.9, 2.8, 4, 5.6, 7.4, height]
    ys = [y for y in ys if y < height] + [height]
    sides = 9 if far else 18
    radii = [radius * (1 - (1 - top) * (max(0, y) / height) ** 1.1) for y in ys]

    def ridge(i, a):
        y, k = max(0, ys[i]), 1 + 0.05 * math.sin(a * 3 + ys[i] * 1.3) + 0.04 * math.sin(a * 7 - ys[i])
        for p, q in zip(phase, reach):
            c = max(0, math.cos((a - p + math.pi) % TAU - math.pi))
            k += q * flare * math.exp(-y / 0.55) * c ** (6 if far else 10) + 0.25 * q * math.exp(-y / 1.9) * c ** 5
        return k

    def green(i, a, d):
        y = max(0, ys[i])
        return min(1, moss * (math.exp(-y / 1.7) * 0.9 + 0.35 * max(0, -d[2] * 0.7 + d[0] * 0.5)) + 0.12 * math.sin(a * 3 + y * 2))

    m.tube(layer, [axis(y) for y in ys], radii, sides, tint=tint, moss=green, shape=ridge, repeat=max(2, round(TAU * radius * 1.25 / 0.8)), tile=1.35)
    if not far:
        for p, q in zip(phase, reach):
            d, w = v3(math.cos(p), 0, math.sin(p)), r.uniform(-0.6, 0.6)
            side = v3(-d[2], 0, d[0])
            pts = [axis(0.1) + d * radius * 1.2 + v3(0, 0.12, 0)]
            l = spread * q
            for k in range(1, 6):
                t = k / 5
                pts.append(d * (radius * 1.2 + l * t) + side * w * l * 0.4 * math.sin(t * 2.6) + v3(0, 0.12 * (1 - t) - 0.1 * t * t + 0.03 * math.sin(k * 2 + p), 0))
            m.tube(layer, pts, [0.15 * q * (1 - 0.72 * t / 5) * radius / 0.4 for t in range(6)], 6, tint=tint, moss=lambda i, a, n: 0.2 + 0.75 * max(0, n[1]), tile=0.8, repeat=1)
    return axis


def liana(m, r, a, b, sag, thick=0.022, leaves=0, sides=4):
    pts = [a + (b - a) * t + v3(0, -sag * 4 * t * (1 - t), 0) + v3(math.sin(t * 9 + a[0]) * 0.06, 0, math.cos(t * 7 + a[2]) * 0.06) for t in np.linspace(0, 1, 7)]
    m.tube("stick", pts, [thick * r.uniform(0.8, 1.2) for _ in pts], sides, tint=(0.62, 0.6, 0.5), moss=0.35, tile=0.5, repeat=1)
    for _ in range(leaves):
        t = r.random()
        at = a + (b - a) * t + v3(0, -sag * 4 * t * (1 - t), 0)
        d = unit(v3(r.uniform(-1, 1), -0.9, r.uniform(-1, 1)))
        m.card("philodendron", at, d, np.cross(d, v3(0, 1, 0.2)), 0.3, 0.28, shade_of(r), sway=(0.3, 0.7), normal=v3(d[0], 0.7, d[2]))


def canopy_tree(name, seed, height, radius, roots, flare, spread, crown_y, crown_r, clouds, cards, size, tiles, tint, far=False, climbers=7, lianas=4):
    m, r = Model(name + ("-far" if far else "")), random.Random(seed)
    axis = trunk(m, r, height, radius, roots, flare, spread, far, tint=tint)
    crown = axis(crown_y + (height - crown_y) * 0.55) + v3(0, 0.3, 0)
    ends = []
    for k in range(clouds):
        a, up = k * 2.4 + r.uniform(-0.3, 0.3), k / max(1, clouds - 1)
        start = axis(crown_y - 0.8 + (height - crown_y) * up * 0.8)
        out = crown_r * (1 - 0.55 * up) * r.uniform(0.6, 0.95)
        end = v3(crown[0] + math.cos(a) * out, crown_y + 0.3 + (height - crown_y + 1.2) * up, crown[2] + math.sin(a) * out)
        mid = start * 0.45 + end * 0.55 + v3(0, -0.35, 0)
        thick = radius * 0.42 * (1 - 0.4 * up)
        m.tube("bark", [start, mid, end] if far else [start, start * 0.6 + mid * 0.4 + v3(0, 0.08, 0), mid, end], [thick, thick * 0.6, thick * 0.25] if far else [thick, thick * 0.8, thick * 0.55, thick * 0.22], 4 if far else 7, tint=tint, moss=lambda i, a, n: 0.7 * max(0, n[1]), tile=0.9, repeat=1)
        ends.append((end, mid))
        wide = crown_r * (0.44 - 0.08 * up) * r.uniform(0.92, 1.1)
        leaf_cloud(m, r, end + v3(0, wide * 0.3, 0), wide, cards // (2 if far else 1), wide * size * (1.3 if far else 1), tiles, crown=crown - v3(0, crown_r * 0.3, 0), tone=0.88 + 0.2 * up)
    if far:
        return m
    # Air plants on the limbs, climbers on the bole, lianas down to the ground.
    for end, mid in ends[:3]:
        bromeliad(m, r, mid + v3(0, 0.12, 0), 0.5, r.random() * 6, 7)
    for i in range(climbers):
        y, a = 0.5 + i * 0.3 + r.uniform(-0.1, 0.1), r.uniform(-1.2, 1.2) + seed
        d = v3(math.cos(a), 0, math.sin(a))
        hang = unit(d * 0.75 + v3(0, -0.8, 0))
        m.card("philodendron", axis(y) + d * radius * (1.0 + 0.5 * math.exp(-y)), hang, np.cross(hang, v3(0, 1, 0)), r.uniform(0.32, 0.55), r.uniform(0.3, 0.5), shade_of(r, 0.8, 1.05), sway=(0, 0.35), segs=2, droop=0.4, normal=d + v3(0, 0.7, 0))
    for i in range(lianas):
        end, mid = ends[i % len(ends)]
        foot = v3(mid[0] * r.uniform(0.5, 1.2), 0.0, mid[2] * r.uniform(0.5, 1.2))
        liana(m, r, mid, foot, 0, 0.016 + 0.016 * r.random(), leaves=2 + i)
    return m


def fig(far=False):
    return canopy_tree("fig", 5, 7.6, 0.44, 7, 1.5, 1.7, 4.3, 4.0, 9, 28, 1.0, ["branch"], (0.96, 0.95, 0.9), far)


def jequitiba(far=False):
    return canopy_tree("jequitiba", 9, 10.5, 0.36, 5, 0.95, 1.1, 5.6, 3.3, 9, 26, 1.02, ["legume", "branch"], (1.05, 0.95, 0.86), far, climbers=5, lianas=3)


def crown_of(m, r, at, count, tile, length, width, segs, rise, droop, tint=(1, 1, 1), fold=0.35):
    for i in range(count):
        a, k = i * 2.4 + r.uniform(-0.2, 0.2), i / count
        out = v3(math.cos(a), 0, math.sin(a))
        up = unit(out + v3(0, rise[0] + (rise[1] - rise[0]) * k, 0))
        l = length * r.uniform(0.85, 1.08)
        c = tuple(np.array(shade_of(r, 0.86, 1.1)) * np.array(tint) * (0.85 + 0.2 * k))
        m.card(tile, at + out * 0.03, up, np.cross(up, v3(0, 1, 0)) if abs(up[1]) < 0.97 else np.cross(out, v3(0, 1, 0)), l, l * width, c, sway=(0.1, 1), segs=segs, droop=droop[0] + (droop[1] - droop[0]) * k, fold=fold, normal=out * 0.7 + v3(0, 0.8, 0))


def jucara(far=False):
    m, r = Model("jucara" + ("-far" if far else "")), random.Random(3)
    axis = lambda y: v3(0.012 * y * y, y, 0.05 * math.sin(y * 0.5))
    ys = [-0.1, 3, 6.6] if far else [-0.1, 0.15, 0.5, 1.6, 3.2, 5, 6.6]
    m.tube("pale", [axis(y) for y in ys], [0.085] * len(ys) if far else [0.15, 0.115, 0.09, 0.085, 0.08, 0.075, 0.07], 5 if far else 9, moss=lambda i, a, n: 0.5 * math.exp(-max(0, ys[i])) + 0.1, tile=0.9, repeat=1)
    # The green sheath under the crown.
    top = axis(6.6)
    m.tube("moss", [top + v3(0, y, 0) for y in (0, 0.12, 0.55, 0.95)], [0.075, 0.105, 0.085, 0.04], 5 if far else 8, tint=(0.95, 1.05, 0.8), tile=1.5, repeat=1)
    head = top + v3(0, 0.9, 0)
    crown_of(m, r, head, 9 if far else 11, "palm", 2.7, 0.27 if not far else 0.3, 3 if far else 6, (0.05, 2.1), (1.9, 1.1), (0.95, 1, 0.9), fold=0.5)
    if not far:
        for i in range(9):
            a = 0.6 + r.uniform(-0.9, 0.9)
            d = v3(math.cos(a), 0, math.sin(a))
            m.tube("stick", [top + d * 0.08, top + d * 0.3 + v3(0, 0.02, 0), top + d * 0.42 + v3(0, -0.5, 0)], [0.012, 0.012, 0.02], 3, tint=(0.5, 0.36, 0.55), tile=0.4, repeat=1)
    return m


def treefern(far=False):
    m, r = Model("treefern" + ("-far" if far else "")), random.Random(8)
    axis = lambda y: v3(0.05 * math.sin(y * 1.4), y, 0.04 * y)
    ys = [-0.1, 1, 2.2] if far else [-0.1, 0.1, 0.5, 1.1, 1.7, 2.2]
    m.tube("bark", [axis(y) for y in ys], [0.14, 0.12, 0.13] if far else [0.24, 0.18, 0.13, 0.12, 0.13, 0.15], 6 if far else 11, tint=(0.62, 0.5, 0.42), moss=0.35, tile=0.55, repeat=2, shape=None if far else lambda i, a: 1 + 0.12 * math.sin(a * 5 + i * 2.4))
    head = axis(2.2)
    crown_of(m, r, head, 11 if far else 15, "treefern", 1.95, 0.27 if not far else 0.31, 3 if far else 5, (0.35, 1.7), (1.7, 1.0), fold=0.25)
    if not far:
        crown_of(m, r, head - v3(0, 0.1, 0), 5, "treefern", 1.3, 0.24, 3, (-0.7, -1.2), (0.7, 0.4), (1.25, 0.78, 0.5))
        for i in range(3):  # croziers, still curled
            a = i * 2.1
            d = v3(math.cos(a), 0, math.sin(a))
            curl = [head + d * (0.05 + 0.1 * t) + v3(0, 0.5 * t, 0) for t in np.linspace(0, 1, 4)]
            c = curl[-1] + d * 0.07
            curl += [c + d * -0.07 * math.cos(q) * (1 - q / 9) + v3(0, 0.07 * math.sin(q) * (1 - q / 9), 0) for q in np.linspace(0.8, 6, 7)]
            m.tube("moss", curl, [0.022] * 4 + [0.018 - 0.0015 * k for k in range(7)], 5, tint=(1.1, 0.95, 0.6), tile=0.5, repeat=1)
    return m


def cecropia(far=False):
    m, r = Model("cecropia" + ("-far" if far else "")), random.Random(4)
    axis = lambda y: v3(0.02 * y, y, 0.04 * math.sin(y * 0.6))
    ys = [-0.1, 3, 6] if far else [-0.1, 0.2, 0.7, 2, 4, 6]
    m.tube("pale", [axis(y) for y in ys], [0.13, 0.1, 0.07] if far else [0.24, 0.16, 0.13, 0.12, 0.1, 0.08], 5 if far else 10, tint=(1.12, 1.12, 1.08), moss=0.05, tile=1.1, repeat=1)
    tips = [axis(6.0) + v3(0, 1.3, 0)]
    for k in range(5):
        a, y = k * 2.4, 4.2 + k * 0.4
        d, s = v3(math.cos(a), 0, math.sin(a)), axis(4.2 + k * 0.4)
        tip = s + d * 1.35 + v3(0, 1.5, 0)
        m.tube("pale", [s, s + d * 0.9 + v3(0, 0.35, 0), tip], [0.06, 0.05, 0.035], 4 if far else 7, tint=(1.12, 1.12, 1.08), tile=0.8, repeat=1)
        tips.append(tip)
    m.tube("pale", [axis(6.0), tips[0]], [0.08, 0.04], 4 if far else 7, tint=(1.12, 1.12, 1.08), tile=0.8, repeat=1)
    for tip in tips:
        for i in range(6 if far else 8):
            a, k = i * 2.4 + r.random(), i / 8
            out = v3(math.cos(a), 0, math.sin(a))
            hub = tip + out * 0.5 * (1 - 0.5 * k) + v3(0, 0.05 + 0.4 * k, 0)
            s = (1.22 if far else 1.1) * r.uniform(0.85, 1.1)
            tilt = unit(out + v3(0, -0.25 + 0.4 * k, 0))
            if not far:
                m.tube("moss", [tip, hub], [0.012, 0.01], 3, tint=(1.2, 1, 0.8), tile=0.5, repeat=1)
            m.card("cecropia", hub - tilt * s * 0.42, tilt, np.cross(tilt, v3(0, 1, 0)), s, s, shade_of(r, 0.95, 1.2), sway=(0.5, 1), segs=2, droop=0.35, normal=v3(0, 1, 0) + out * 0.4)
    return m


def shrub(tall=False, far=False):
    """A bush: a few round clumps leaning on each other."""
    m, r = Model(("shrub-tall" if tall else "shrub") + ("-far" if far else "")), random.Random(21 if tall else 20)
    clumps = [(0, 1.0, 0, 0.82), (0.72, 0.62, 0.2, 0.6), (-0.5, 0.58, 0.55, 0.62), (-0.35, 0.66, -0.6, 0.62), (0.25, 1.75, -0.1, 0.62), (-0.3, 1.45, 0.25, 0.55)] if tall else [(0, 0.5, 0, 0.6), (0.5, 0.3, 0.18, 0.44), (-0.4, 0.32, 0.32, 0.46), (-0.1, 0.34, -0.48, 0.44)]
    for x, y, z, radius in clumps:
        leaf_cloud(m, r, (x, y, z), radius, (9 if tall else 8) if far else (21 if tall else 20), radius * (1.3 if far else 1.0), ["branch"], 0.86, crown=v3(0, 0.3, 0), tone=0.86 + 0.12 * y)
    if tall and not far:
        for i in range(4):
            a = i * 1.7
            m.tube("stick", [v3(0, -0.1, 0), v3(math.cos(a) * 0.2, 0.9, math.sin(a) * 0.2), v3(math.cos(a) * 0.35, 1.7, math.sin(a) * 0.35)], [0.035, 0.026, 0.012], 5, tint=(0.75, 0.7, 0.62), moss=0.3, tile=0.5, repeat=1)
    return m


def philodendron(far=False):
    m, r = Model("philodendron" + ("-far" if far else "")), random.Random(23)
    for i in range(8 if far else 11):
        a, k = i * 2.4 + r.uniform(-0.2, 0.2), i / (8 if far else 11)
        out = v3(math.cos(a), 0, math.sin(a))
        hub = out * (0.62 - 0.4 * k) + v3(0, 0.35 + 0.75 * k + r.uniform(-0.08, 0.08), 0)
        s = r.uniform(0.7, 0.95) * (1.12 if far else 1)
        tilt = unit(out + v3(0, -0.1 + 0.5 * k, 0))
        if not far:
            m.tube("moss", [v3(0, 0, 0), out * 0.18 + v3(0, 0.3 + 0.4 * k, 0), hub], [0.02, 0.016, 0.011], 4, tint=(1, 1, 0.7), tile=0.5, repeat=1)
        m.card("philodendron", hub - tilt * s * 0.25, tilt, np.cross(tilt, v3(0, 1, 0)), s, s, shade_of(r, 0.85, 1.1), sway=(0.3, 0.9), segs=1 if far else 2, droop=0.7, normal=out * 0.5 + v3(0, 1, 0))
    return m


def heliconia(far=False):
    m, r = Model("heliconia" + ("-far" if far else "")), random.Random(25)
    for i in range(5 if far else 10):
        a, k = i * 2.4, i / 10
        out = v3(math.cos(a), 0, math.sin(a))
        up = unit(out * (0.75 - 0.5 * k) + v3(0, 1.3, 0))
        foot = out * r.uniform(0.05, 0.3) + v3(0, 0.25 + 0.35 * k, 0)
        l = r.uniform(1.25, 1.75)
        if not far:
            m.tube("moss", [foot * v3(0.8, 0, 0.8), foot], [0.024, 0.018], 5, tint=(1, 1.05, 0.7), tile=0.6, repeat=1)
        m.card("heliconia", foot, up, np.cross(up, out) if up[1] > 0.95 else np.cross(up, v3(0, 1, 0)), l, l * 0.34, shade_of(r, 0.9, 1.12), sway=(0.1, 1), segs=2 if far else 5, droop=0.95, fold=0.3, normal=out * 0.5 + v3(0, 0.9, 0))
    for i in range(2 if far else 4):
        a = i * 1.9 + 0.4
        out = v3(math.cos(a), 0, math.sin(a))
        up = unit(out * 0.35 + v3(0, 1, 0))
        m.card("flower", out * 0.32 + v3(0, 0.45, 0), up, np.cross(up, unit(out + v3(0.2, 0, 0.3))), 0.85, 0.28, (1.25, 1.2, 1.2), sway=(0.1, 0.5), normal=out + v3(0, 0.6, 0))
    return m


def fern(far=False):
    m, r = Model("fern" + ("-far" if far else "")), random.Random(27)
    crown_of(m, r, v3(0, 0.02, 0), 8 if far else 9, "fern", 0.78, 0.5, 2 if far else 3, (0.5, 1.9), (1.5, 1.0), fold=0.0 if far else 0.2)
    return m


def bromeliad_plant():
    m, r = Model("bromeliad"), random.Random(29)
    bromeliad(m, r, (0, 0.03, 0), 0.72, blades=16)
    return m


# ---- stone ----------------------------------------------------------------
def boxed(m, layer, verts, faces, colours, tile=0.9):
    """Flat projections per face direction, so a lump keeps its texel size."""
    p, seen = m.part(layer), {}
    normal = np.zeros_like(verts)
    for f in faces:
        n = np.cross(verts[f[1]] - verts[f[0]], verts[f[2]] - verts[f[0]])
        for i in f:
            normal[i] += n
    normal /= np.linalg.norm(normal, axis=1, keepdims=True) + 1e-9
    for f in faces:
        n = np.abs(np.cross(verts[f[1]] - verts[f[0]], verts[f[2]] - verts[f[0]]))
        axis, out = int(np.argmax(n)), []
        for i in f:
            if (i, axis) not in seen:
                seen[(i, axis)] = len(p["v"])
                x, y, z = verts[i]
                p["v"].append(verts[i]), p["n"].append(normal[i]), p["c"].append(colours[i])
                p["uv"].append(((z, y) if axis == 0 else (x, z) if axis == 1 else (x, y))[0:2])
                p["uv"][-1] = (p["uv"][-1][0] / tile, p["uv"][-1][1] / tile)
            out.append(seen[(i, axis)])
        p["f"].append(tuple(out))


def sphere(rows, cols):
    verts, faces = [v3(0, 1, 0)], []
    for i in range(1, rows):
        a = math.pi * i / rows
        for j in range(cols):
            b = TAU * (j + 0.5 * (i % 2)) / cols
            verts.append(v3(math.sin(a) * math.cos(b), math.cos(a), math.sin(a) * math.sin(b)))
    verts.append(v3(0, -1, 0))
    row = lambda i, j: 1 + (i - 1) * cols + j % cols
    for j in range(cols):
        faces.append((0, row(1, j + 1), row(1, j)))
        faces.append((len(verts) - 1, row(rows - 1, j), row(rows - 1, j + 1)))
    for i in range(1, rows - 1):
        for j in range(cols):
            k = j + (i % 2)
            faces.append((row(i, j), row(i, j + 1), row(i + 1, k)))
            faces.append((row(i + 1, k), row(i, j + 1), row(i + 1, k + 1)))
    return np.array(verts), faces


def rock(name, seed, scale, cuts=7, rows=9, cols=14, flat=None, moss=0.75, tint=(1, 1, 1)):
    m, r = Model(name), random.Random(seed)
    verts, faces = sphere(rows, cols)
    verts = verts * (1 + 0.16 * noise3(verts * 1.4, seed))[:, None]
    # Worn planes: whatever stands past a few random cuts is pressed onto them.
    for _ in range(cuts):
        n = unit(v3(r.gauss(0, 1), r.gauss(0, 0.7), r.gauss(0, 1)))
        d = r.uniform(0.62, 0.85)
        over = np.maximum(0, verts @ n - d)
        verts = verts - over[:, None] * n * 0.86
    if flat:
        verts[:, 1] = np.where(verts[:, 1] > flat, flat + (verts[:, 1] - flat) * 0.08, verts[:, 1])
    verts = verts * np.array(scale)
    up = unit_rows(verts)[:, 1]
    green = np.clip((up - 0.25) * 1.5 + 0.35 * noise3(verts * 2.6, seed + 3), 0, 1) * moss
    k = 0.92 + 0.12 * noise3(verts * 2, seed + 7)
    boxed(m, "rock", verts, faces, np.column_stack([k * tint[0], k * tint[1], k * tint[2], green]))
    return m


def unit_rows(a):
    return a / (np.linalg.norm(a, axis=1, keepdims=True) + 1e-9)


def cliff(layout):
    """The wall the water falls from: a horseshoe of stacked, mossy ledges
    around the pool, following the top of the ground behind it."""
    m, r = Model("cliff"), random.Random(77)
    pool, falls, tops = layout["pool"], layout["falls"], layout["cliff"]
    tops = [((a * (1 - q) + b * q), (h * (1 - q) + k * q)) for (a, h), (b, k) in zip(tops, tops[1:]) for q in (0, 0.5)] + [tops[-1]]
    rows, cols = 42, len(tops)
    pts, uvs, cs = np.zeros((rows, cols, 3)), np.zeros((rows, cols, 2)), np.zeros((rows, cols, 4))
    for j, (angle, top) in enumerate(tops):
        for i in range(rows):
            t = i / (rows - 1)
            y0 = layout["poolLevel"] - 0.9
            y = y0 + (top - y0) * t
            q = v3(math.sin(angle) * 3, y, math.cos(angle) * 3)
            # Ledges: strata of uneven depth, each stepping back.
            layer = y * 1.55 + 0.35 * math.sin(angle * 3) + 0.25 * noise3(q * 0.8, 4)
            step = math.floor(layer) + min(1, (layer % 1) / 0.16)
            ring = 4.62 + 0.17 * step + 0.2 * float(noise3(q * 1.1, 2)) + 0.09 * float(noise3(q * 3.1, 9))
            # Each course is broken into blocks that stand out or sit back.
            block = math.floor(angle * 5.2 + 0.37 * math.floor(layer) * 1.7 + 0.25 * math.sin(y * 2))
            ring += 0.3 * (0.5 + 0.5 * math.sin(block * 12.9 + math.floor(layer) * 7.7)) - 0.1
            if t > 0.9:
                ring += (t - 0.9) * 16
            chute = math.exp(-((angle * 4.6) / 1.15) ** 4)  # where the water runs: smoother and set back
            ring += 0.32 * chute
            y -= 0.28 * chute * max(0, t - 0.75) * 4
            pts[i, j] = (pool["x"] + math.sin(angle) * ring * 1.12, y, pool["z"] - math.cos(angle) * ring)
            wet = chute * 0.6 + 0.4 * max(0, 1 - (y - y0) / 1.4)
            ledge = max(0, 1 - (layer % 1) / 0.3)
            k = 1.0 - 0.38 * wet
            cs[i, j] = (k, k * 1.0, k * 1.02, min(1, 0.22 + 0.9 * ledge * (0.4 + 0.75 * max(0, float(noise3(q * 0.9, 31)) + 0.55)) * (1 - 0.5 * wet) + 0.25 * float(noise3(q * 1.7, 12)) + 0.5 * max(0, t - 0.85)))
    # Texture runs with the real distance along the rock, both ways.
    uvs[:, 1:, 0] = np.cumsum(np.linalg.norm(np.diff(pts, axis=1), axis=2).mean(0))[None] / 1.5
    uvs[1:, :, 1] = np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=2), axis=0) / 1.5
    m.grid("rock", pts, uvs, cs, flip=False)
    # The falling water: a sheet that keeps to the rock, but never turns back
    # in under a ledge. Its own model, drawn by forest-water.js; uv is the
    # place across it and the metres fallen, alpha how steeply it drops.
    mid = [j for j in range(cols) if abs(tops[j][0] * 5.2) < falls["width"] * 0.62]
    fall = Model("falls")
    n, q = 15, 46
    sheet, suv, sc = np.zeros((q, n, 3)), np.zeros((q, n, 2)), np.ones((q, n, 4))
    for a in range(n):
        f = a / (n - 1) * (len(mid) - 1)
        j, e = mid[min(len(mid) - 2, int(f))], f - min(len(mid) - 2, int(f))
        line = pts[::-1, j] * (1 - e) + pts[::-1, j + 1] * e
        front, z, fallen = [], -99, 0
        for p in line:
            z = max(z, p[2] + 0.06)
            front.append((p[0], p[1] + 0.05, z))
        front = np.array(front)
        ys = np.linspace(front[0, 1], layout["poolLevel"] - 0.12, q)
        for i, y in enumerate(ys):
            x, zz = np.interp(-y, -front[:, 1], front[:, 0]), np.interp(-y, -front[:, 1], front[:, 2])
            sheet[i, a] = (x, y, zz + 0.1 * math.sin(math.pi * a / (n - 1)))
            if i:
                fallen += np.linalg.norm(sheet[i, a] - sheet[i - 1, a])
            suv[i, a] = (a / (n - 1), fallen)
    fall.grid("water", sheet, suv, sc)
    m.fall = fall
    # Ferns, bromeliads and roots hang from the ledges and the brim.
    for _ in range(95):
        j, i = r.randrange(4, cols - 4), r.randrange(10, rows - 2)
        angle = tops[j][0]
        if abs(angle) < 0.33:
            continue
        at, back = pts[i, j], unit(v3(pool["x"], 0, pool["z"]) - v3(pts[i, j][0], 0, pts[i, j][2]))
        kind = r.random()
        if kind < 0.55:
            for k in range(5):
                a = (k - 2) * 0.55 + r.uniform(-0.2, 0.2)
                side = np.cross(v3(0, 1, 0), back)
                out = back * math.cos(a) + side * math.sin(a)
                up = unit(out + v3(0, 0.75, 0))
                l = r.uniform(0.55, 0.95)
                m.card("fern", at, up, np.cross(up, v3(0, 1, 0)), l, l * 0.5, shade_of(r, 0.85, 1.15), sway=(0.1, 0.9), segs=3, droop=1.9, normal=back + v3(0, 0.6, 0))
        elif kind < 0.8:
            bromeliad(m, r, at + back * 0.05, r.uniform(0.45, 0.75), r.random() * 6, 11, up=back * 0.6 + v3(0, 0.8, 0))
        else:
            liana(m, r, at + back * 0.12, at + back * 0.3 + v3(r.uniform(-0.2, 0.2), -r.uniform(1, 2.2), 0), 0, 0.013, leaves=3)
    for j in range(2, cols - 1, 2):  # shrubs along the brim, but for the lip
        angle = tops[j][0]
        if abs(angle) < 0.36 or r.random() < 0.25:
            continue
        m.merge(shrub(far=r.random() < 0.6), at=pts[rows - 5, j] + v3(0, -0.1, 0), turn=r.random() * 6, size=r.uniform(0.8, 1.35))
    return m


def log():
    m, r = Model("log"), random.Random(41)
    pts = [v3(-1.7 + 3.4 * t, 0.2 + 0.03 * math.sin(t * 5), 0.09 * math.sin(t * 4)) for t in np.linspace(0, 1, 9)]
    radii = [0.29, 0.3, 0.28, 0.27, 0.27, 0.26, 0.25, 0.25, 0.22]
    m.tube("bark", pts, radii, 15, tint=(0.86, 0.8, 0.74), moss=lambda i, a, n: min(1, 0.95 * max(0, n[1]) + 0.12), tile=1.1, repeat=2, cap="stick", shape=lambda i, a: 1 + 0.06 * math.sin(a * 4 + i))
    m.tube("bark", [v3(0.6, 0.35, 0), v3(0.75, 0.62, 0.22), v3(0.72, 0.8, 0.34)], [0.1, 0.075, 0.05], 7, tint=(0.8, 0.75, 0.7), moss=0.4, tile=0.6, repeat=1, cap="stick")
    for x, z, s in [(-1.2, 0.05, 0.6), (0.1, -0.05, 0.5), (1.35, 0.02, 0.55)]:
        crown_of(m, r, v3(x, 0.45, z), 6, "fern", s, 0.5, 3, (0.4, 1.6), (1.6, 1.1), fold=0.2)
    bromeliad(m, r, (-0.45, 0.47, 0.02), 0.5, blades=11)
    for i in range(9):  # little shelf mushrooms
        x, a = -1.5 + i * 0.33 + r.uniform(-0.08, 0.08), r.uniform(0.1, 0.6)
        c = v3(x, 0.2 + 0.28 * math.sin(a), 0.28 * math.cos(a))
        s = r.uniform(0.05, 0.1)
        verts, faces = sphere(4, 8)
        boxed(m, "stick", verts * v3(s, s * 0.35, s) + c, faces, np.tile((1.7, 1.45, 1.1, 0), (len(verts), 1)), tile=0.4)
    return m


# ---- the camp -------------------------------------------------------------
def rope(m, at, axis, radius, turns=3, thick=0.012):
    """A lashing of vine around a joint."""
    axis = unit(np.asarray(axis, float))
    a = unit(np.cross(axis, v3(0.3, 1, 0.2)))
    b = np.cross(axis, a)
    n = turns * 7
    pts = [np.asarray(at, float) + (a * math.cos(k / 7 * TAU) + b * math.sin(k / 7 * TAU)) * radius + axis * thick * 2.1 * (k / 7 - turns / 2) for k in range(n + 1)]
    m.tube("stick", pts, [thick] * len(pts), 4, tint=(0.95, 0.98, 0.7), tile=0.3, repeat=1)


def pole(m, r, a, b, r0, r1, tint=(1, 1, 1), moss=0.12, sides=7, knots=True):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d, l = unit(b - a), np.linalg.norm(b - a)
    side = unit(np.cross(d, v3(0.2, 0.3, 1)))
    n = max(3, int(l / 0.45) + 1)
    wob = [r.uniform(-1, 1) for _ in range(n)]
    pts = [a + (b - a) * i / (n - 1) + side * wob[i] * 0.018 * (0 < i < n - 1) for i in range(n)]
    k = r.uniform(0.82, 1.12)
    m.tube("stick", pts, [r0 + (r1 - r0) * i / (n - 1) for i in range(n)], sides, tint=tuple(np.array(tint) * k), moss=lambda i, q, nn: moss * (0.4 + max(0, nn[1])), tile=0.7, repeat=1, cap="stick", shape=lambda i, q: 1 + 0.07 * math.sin(q * 3 + i * 2))
    if knots and l > 0.9:
        for _ in range(int(l * 1.2)):
            t, s = r.uniform(0.15, 0.9), unit(side * r.uniform(-1, 1) + np.cross(d, side) * r.uniform(-1, 1))
            q = a + (b - a) * t
            m.tube("stick", [q, q + (s + d * 0.5) * (r0 + r.uniform(0.02, 0.06))], [r0 * 0.4, r0 * 0.2], 5, tint=tuple(np.array(tint) * k), tile=0.4, repeat=1, cap="stick")


def hut():
    """A lean, open-fronted shelter: forked posts and a ridge pole tied with
    vines, a roof of layered palm thatch, walls of upright sticks on a footing
    of river stones, a bed of leaves. Its front looks to +z."""
    m, r = Model("hut"), random.Random(55)
    w, d, wall, ridge = 1.5, 1.3, 1.25, 2.55  # half width, half depth, heights
    wood = (0.92, 0.88, 0.82)
    posts = [(-w, -d), (w, -d), (-w, d), (w, d)]
    for x, z in posts:
        pole(m, r, (x, -0.2, z), (x * 0.985, wall + 0.12, z), 0.075, 0.06, wood, 0.3)
        for s in (-1, 1):
            pole(m, r, (x * 0.985, wall - 0.02, z), (x * 0.985 + s * 0.1, wall + 0.2, z + 0.02 * s), 0.045, 0.035, wood, knots=False)
        rope(m, (x * 0.985, wall + 0.02, z), (0, 1, 0), 0.085)
    for z in (-d, d):
        pole(m, r, (0, -0.2, z), (0, ridge + 0.08, z), 0.08, 0.06, wood, 0.25) if z < 0 else pole(m, r, (0, wall, z), (0, ridge + 0.08, z), 0.06, 0.05, wood)
        pole(m, r, (-w - 0.25, wall + 0.1, z), (w + 0.25, wall + 0.1, z), 0.055, 0.05, wood)
        rope(m, (0, wall + 0.1, z), (1, 0, 0), 0.07)
        rope(m, (0, ridge, z), (0, 1, 0), 0.08)
    for x in (-w, w):
        pole(m, r, (x, wall + 0.2, -d - 0.35), (x, wall + 0.2, d + 0.45), 0.055, 0.05, wood)
    pole(m, r, (0, ridge + 0.13, -d - 0.45), (0, ridge + 0.13, d + 0.6), 0.065, 0.055, wood)
    # Rafters, poking past the thatch.
    slope = unit(v3(w + 0.42, wall - 0.12 - ridge - 0.13, 0))
    for s in (-1, 1):
        for i in range(6):
            z = -d - 0.2 + (2 * d + 0.5) * i / 5
            pole(m, r, (-s * 0.12, ridge + 0.26, z), (s * (w + 0.5), wall - 0.12, z + r.uniform(-0.04, 0.04)), 0.038, 0.03, wood, sides=5, knots=False)
        # Thatch in five courses, each a ragged skirt over the one below.
        for k in range(6):
            t0 = 1 - k / 6
            top = v3(s * (w + 0.52) * t0 * 0.86, ridge + 0.24 + (wall - 0.12 - ridge - 0.2) * t0 * 0.86, 0)
            cols, rows = 23, 4
            pts, uvs, cs = np.zeros((rows, cols, 3)), np.zeros((rows, cols, 2)), np.zeros((rows, cols, 4))
            for j in range(cols):
                z = -d - 0.42 + (2 * d + 1.0) * j / (cols - 1)
                l = 0.62 + 0.13 * math.sin(j * 2.1 + k) + r.uniform(-0.09, 0.09)
                for i in range(rows):
                    q = i / (rows - 1)
                    puff = 0.075 + 0.045 * math.sin(j * 1.3 + k * 2) * q + 0.04 * math.sin(q * math.pi)
                    pts[i, j] = top + v3(s * slope[0], slope[1], 0) * l * q + v3(s * -slope[1], slope[0], 0) * (puff + 0.05 * (1 - q)) + v3(0, -0.09 * q ** 3, z + 0.02 * math.sin(j * 3 + i))
                    uvs[i, j] = (z / 0.75, -(l * q + k * 0.37) / 0.8)
                    e = (0.55 + 0.5 * q) * r.uniform(0.9, 1.08)
                    cs[i, j] = (e, e * 0.97, e * 0.9, 0.28 * max(0, math.sin(j * 0.8 + k * 1.7)) * (0.4 + 0.6 * t0))
            m.grid("thatch", pts, uvs, cs, flip=s < 0)
            m.grid("thatch", pts - v3(s * -slope[1], slope[0], 0) * 0.05, uvs, cs * np.array([0.55, 0.52, 0.5, 0]), flip=s > 0)
    # Palm fronds laid over the ridge and at the eaves.
    for i in range(15):
        z, s = -d - 0.35 + (2 * d + 0.85) * i / 14, -1 if i % 2 else 1
        up = unit(v3(s * slope[0], slope[1] + 0.22, r.uniform(-0.25, 0.25)))
        dry = r.random() < 0.6
        c = (1.75, 1.2, 0.85) if dry else (0.95, 1, 0.8)
        m.card("palm", v3(-s * 0.18, ridge + 0.42, z), up, np.cross(up, v3(0, 1, 0)), r.uniform(1.5, 2.0), 0.55, tuple(np.array(c) * r.uniform(0.8, 1.05)), sway=(0, 0.3), segs=4, droop=0.5, fold=0.3, normal=v3(s * 0.7, 0.8, 0))
    # Walls: upright sticks, uneven, woven through two rails; the front stays open.
    def fence(a, b, height, gap=None):
        a, b = v3(*a), v3(*b)
        n = int(np.linalg.norm(b - a) / 0.105)
        for i in range(n + 1):
            t = i / n
            if gap and gap[0] < t < gap[1]:
                continue
            q = a + (b - a) * t
            top = height(t) * r.uniform(0.93, 1.03)
            pole(m, r, q + v3(r.uniform(-0.01, 0.01), 0.02, r.uniform(-0.01, 0.01)), q + v3(r.uniform(-0.03, 0.03), top, r.uniform(-0.03, 0.03)), r.uniform(0.036, 0.052), r.uniform(0.028, 0.042), wood, 0.2, sides=5, knots=False)
        for y in (0.42, 0.95):
            off = unit(np.cross(b - a, v3(0, 1, 0))) * 0.06
            for t0, t1 in ((0, gap[0]), (gap[1], 1)) if gap else ((0, 1),):
                pole(m, r, a + (b - a) * t0 + v3(0, y, 0) + off, a + (b - a) * t1 + v3(0, y, 0) + off, 0.03, 0.028, wood, sides=5, knots=False)
    fence((-w, 0, -d), (-w, 0, d), lambda t: wall + 0.12)
    fence((w, 0, -d), (w, 0, d), lambda t: wall + 0.12)
    fence((-w, 0, -d), (w, 0, -d), lambda t: wall + 0.1 + (ridge - wall) * (1 - abs(2 * t - 1)))
    fence((-w, 0, d), (w, 0, d), lambda t: wall + 0.05, gap=(0.2, 0.8))
    # Footing stones and moss all around, a flat one at the door.
    stones = [rock(f"s{i}", 90 + i, (1, 0.8, 1), rows=6, cols=9, moss=0.8) for i in range(3)]
    ring = [(-w, z) for z in np.arange(-d, d, 0.24)] + [(w, z) for z in np.arange(-d, d, 0.24)] + [(x, -d) for x in np.arange(-w, w, 0.24)] + [(x, d) for x in np.arange(-w, w + 0.1, 0.24) if abs(x) > 0.85]
    for x, z in ring:
        push = 0.1 * r.uniform(0.6, 1.4)
        m.merge(stones[r.randrange(3)], (x + math.copysign(push, x) * (abs(x) > w - 0.01), 0.05, z + math.copysign(push, z) * (abs(z) > d - 0.01)), r.random() * 6, r.uniform(0.1, 0.17))
    for x, z, s in [(0.05, 1.62, 0.4), (-0.35, 2.02, 0.28), (0.4, 2.25, 0.24)]:
        m.merge(rock("flat", 96, (1, 0.3, 0.8), flat=0.6, rows=6, cols=10, moss=0.35), (x, 0.02, z), r.random() * 6, s)
    # Inside: a bed. Six short legs, two long poles, slats across them and a
    # pile of leaves that hang a little over the sides.
    for x in (-1.25, -0.35):
        for z in (-1.0, -0.18, 0.64):
            pole(m, r, (x, -0.06, z), (x, 0.36, z), 0.052, 0.046, wood, knots=False)
        pole(m, r, (x, 0.3, -1.12), (x, 0.3, 0.76), 0.04, 0.04, wood, knots=False)
    for z in np.arange(-1.04, 0.72, 0.16):
        pole(m, r, (-1.38, 0.345 + r.uniform(-0.006, 0.006), z + r.uniform(-0.03, 0.03)), (-0.22, 0.345, z + r.uniform(-0.03, 0.03)), 0.022, 0.018, wood, knots=False)
    for i in range(22):
        across = i % 3 == 2
        tone = tuple(np.array((1.0, 0.62, 0.42) if i % 3 else (0.72, 0.6, 0.4)) * r.uniform(0.42, 0.66))
        if across:
            left = r.random() < 0.5
            at = v3(-1.55 if left else -0.05, 0.31, r.uniform(-0.95, 0.55))
            m.card("heliconia", at, unit(v3(1 if left else -1, 0.1, r.uniform(-0.15, 0.15))), v3(0, 0, 1), 1.2, 0.42, tone, sway=(0, 0), segs=3, normal=v3(0, 1, 0))
        else:
            up = unit(v3(r.uniform(-0.12, 0.12), 0.03, 1 if i % 2 else -1))
            m.card("heliconia", v3(-0.8 + r.uniform(-0.32, 0.32), 0.38 + i * 0.004, -1.1 if i % 2 else 0.76), up, v3(1, r.uniform(-0.12, 0.12), 0), 1.6, 0.5, tone, sway=(0, 0), segs=2, normal=v3(0, 1, 0))
    return m


def lizard(m, r, axis_a, axis_b, seed=0):
    """A small lizard roasted on a stick that runs along its spine, snout
    towards axis_b: a flat wedge of a head, a slim body, four short legs
    splayed out and a long tail that curls away from the stick. Golden brown,
    banded and darker along the back, charred at the tips."""
    a, b = np.asarray(axis_a, float), np.asarray(axis_b, float)
    d = unit(b - a)
    belly = -unit(np.cross(np.cross(d, v3(0, 1, 0)), d))
    side = np.cross(d, belly)
    length = np.linalg.norm(b - a)
    flank = math.atan2(side[2], side[0])
    # hips … ribs … neck … jaw … snout, as (place, radius, width over depth)
    body = [(-0.02, 0.03, 1.1), (0.06, 0.042, 1.3), (0.18, 0.045, 1.35), (0.34, 0.05, 1.45), (0.5, 0.047, 1.4), (0.6, 0.036, 1.15), (0.66, 0.033, 1.1), (0.72, 0.052, 1.45), (0.8, 0.054, 1.5), (0.9, 0.04, 1.4), (0.98, 0.026, 1.3), (1.02, 0.01, 1.1)]
    band = lambda i, q: tuple(np.array((1.25, 0.74, 0.38)) * (0.62 + 0.3 * (i % 2) + 0.16 * abs(math.sin(q))) * (0.6 if i > 9 else 1))
    pts = [a + d * length * t for t, _, _ in body]
    m.tube("stick", pts, [q for _, q, _ in body], 12, tint=band, tile=0.22, repeat=1, shape=lambda i, q: 1 + (body[i][2] - 1) * math.cos(q - flank) ** 2)
    turn = 1 if seed % 2 < 1 else -1
    tail = [a + d * length * 0.02]
    for k in range(1, 11):
        t = k / 10
        tail.append(tail[-1] - d * 0.062 * math.cos(t * 2.6) + side * turn * 0.062 * math.sin(t * 2.9) - belly * 0.012)
    m.tube("stick", tail, [0.032 * (1 - k / 10.6) ** 0.9 + 0.003 for k in range(11)], 8, tint=lambda i, q: tuple(np.array((1.2, 0.7, 0.36)) * (0.6 + 0.3 * (i % 2)) * (1 - 0.045 * i)), tile=0.22, repeat=1)
    for t, s, back in [(0.53, 1, 1), (0.53, -1, 1), (0.05, 1, -1), (0.05, -1, -1)]:
        hip = a + d * length * t + side * s * 0.045
        knee = hip + side * s * 0.062 + d * back * 0.03 - belly * 0.012
        foot = knee + side * s * 0.022 + d * back * 0.055 + belly * 0.02
        m.tube("stick", [hip, knee, foot], [0.02, 0.016, 0.011], 6, tint=(1.0, 0.56, 0.3), tile=0.2, repeat=1)
        for e in (-1, 0, 1, 2):
            m.tube("stick", [foot, foot + d * back * 0.026 + side * s * (0.012 + 0.012 * e)], [0.0065, 0.003], 4, tint=(0.5, 0.28, 0.17), tile=0.2, repeat=1)
    head = a + d * length * 0.79
    for s in (-1, 1):
        verts, faces = sphere(5, 8)
        boxed(m, "stick", verts * 0.0155 + head + side * s * 0.052 - belly * 0.034, faces, np.tile((0.1, 0.08, 0.07, 0), (len(verts), 1)), tile=0.2)


def campfire():
    """Ring of stones, crossed logs burnt at the heart, three roasting
    skewers and two log seats. The flames are the page's (forest-fire.js)."""
    m, r = Model("campfire"), random.Random(61)
    stones = [rock(f"f{i}", 120 + i, (1, 0.78, 0.9), rows=7, cols=10, moss=0.25, tint=(0.8, 0.78, 0.76)) for i in range(4)]
    for i in range(13):
        a = i / 13 * TAU + r.uniform(-0.07, 0.07)
        m.merge(stones[i % 4], (math.cos(a) * 0.62, 0.06, math.sin(a) * 0.62), r.random() * 6, r.uniform(0.12, 0.18))
    for i in range(9):
        a, s = i / 9 * TAU + 0.2, r.uniform(0.05, 0.09)
        m.merge(stones[(i + 1) % 4], (math.cos(a) * 0.84, 0.02, math.sin(a) * 0.84), r.random() * 6, s)
    char = lambda i, a: (0.16, 0.13, 0.12) if i > 2 else (0.42, 0.34, 0.28) if i == 2 else (0.85, 0.78, 0.7)
    for i in range(6):
        a = i / 6 * TAU + 0.35 + r.uniform(-0.15, 0.15)
        out = v3(math.cos(a), 0, math.sin(a))
        s, e = out * 0.5 + v3(0, 0.07, 0), out * -0.03 + v3(0, 0.36 + 0.04 * (i % 3), 0)
        m.tube("bark", [s + (e - s) * t + v3(0, 0.02 * math.sin(t * 5), 0) for t in (0, 0.3, 0.6, 0.85, 1.05)], [0.07, 0.066, 0.06, 0.05, 0.036], 9, tint=char, tile=0.5, repeat=1, cap="stick")
    for i in range(7):
        a = r.random() * TAU
        q = v3(math.cos(a), 0, math.sin(a)) * r.uniform(0.12, 0.36)
        e = q + v3(math.cos(a + 1.9) * 0.16, 0.03, math.sin(a + 1.9) * 0.16)
        m.tube("bark", [q + v3(0, 0.05, 0), e + v3(0, 0.06, 0)], [0.035, 0.03], 7, tint=(0.13, 0.11, 0.1), tile=0.4, repeat=1, cap="bark")
    # Skewers lean over the fire from outside the ring, propped on a stone.
    for i, a in enumerate((0.55, 1.75, 3.35)):
        out, side = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        foot, tip = out * 1.02 + v3(0, -0.12, 0), out * 0.2 + side * 0.08 + v3(0, 1.08, 0)
        pole(m, r, foot, tip, 0.017, 0.011, (1.1, 1.0, 0.85), 0, sides=6, knots=False)
        lizard(m, r, foot + (tip - foot) * 0.46, foot + (tip - foot) * 0.88, seed=i * 2.1)
        m.merge(stones[i], out * 1.0 + side * 0.1, r.random() * 6, 0.1)
    # A spit stand: two forked sticks and a third stick across, a pot-less pause.
    for a, l, q in ((2.5, 0.95, 1.42), (-0.75, 1.05, 1.5)):
        c, t = v3(math.cos(a) * q, 0.17, math.sin(a) * q), v3(-math.sin(a), 0, math.cos(a))
        pts = [c - t * l / 2 + t * l * k / 4 for k in range(5)]
        m.tube("bark", pts, [0.17, 0.175, 0.17, 0.175, 0.165], 12, tint=(0.9, 0.84, 0.78), moss=lambda i, b, n: 0.25 * max(0, n[1]), tile=0.8, repeat=1, cap="stick")
    # A little pile of firewood.
    for i, (x, y) in enumerate([(0, 0.06), (0.13, 0.06), (0.26, 0.06), (0.065, 0.17), (0.195, 0.17), (0.13, 0.28)]):
        o = v3(-1.35 + x, y, 0.95)
        m.tube("bark", [o + v3(0, 0, -0.3), o + v3(0.02, 0, 0), o + v3(0, 0, 0.32)], [0.06, 0.062, 0.058], 8, tint=(0.95, 0.88, 0.8), tile=0.5, repeat=1, cap="stick")
    return m


def stump():
    m, r = Model("stump"), random.Random(71)
    ys = [-0.1, 0.05, 0.16, 0.3, 0.42, 0.47]
    phase = [0.3, 1.5, 2.8, 4.1, 5.2]
    def ridge(i, a):
        y = max(0, ys[i])
        return 1 + 0.05 * math.sin(a * 5) + sum(0.75 * math.exp(-y / 0.12) * max(0, math.cos((a - p + math.pi) % TAU - math.pi)) ** 9 for p in phase)
    m.tube("bark", [v3(0, y, 0) for y in ys], [0.4, 0.38, 0.36, 0.345, 0.34, 0.325], 24, moss=lambda i, a, n: 0.8 * math.exp(-max(0, ys[i]) / 0.18), shape=ridge, tile=0.9, repeat=2)
    ring = [v3(0, 0.475, 0)]
    p = m.part("stick")
    base = len(p["v"])
    p["v"] += ring + [v3(math.cos(k / 24 * TAU) * 0.325 * (1 + 0.05 * math.sin(k / 24 * TAU * 5)), 0.47, math.sin(k / 24 * TAU) * 0.325 * (1 + 0.05 * math.sin(k / 24 * TAU * 5))) for k in range(24)]
    p["uv"] += [(0.5, 0.1)] + [(k / 24, 0.75) for k in range(24)]
    p["c"] += [(1.25, 1.2, 1.1, 0)] * 25
    p["n"] += [None] * 25
    p["f"] += [(base, base + 1 + (k + 1) % 24, base + 1 + k) for k in range(24)]
    crown_of(m, r, v3(0.42, 0, 0.2), 6, "fern", 0.5, 0.5, 3, (0.5, 1.7), (1.5, 1), fold=0.2)
    return m


def everything(layout):
    trees = [fig, jequitiba, jucara, treefern, cecropia, philodendron, heliconia, fern]
    models = [f(far) for f in trees for far in (False, True)]
    models += [shrub(tall, far) for tall in (False, True) for far in (False, True)]
    models += [bromeliad_plant(), log(), stump(), hut(), campfire()]
    wall = cliff(layout)
    models += [wall, wall.fall]
    models += [rock(f"{name}-far", seed, scale, rows=5, cols=8) for name, seed, scale in (("rock-1", 11, (1, 0.72, 0.86)), ("rock-2", 12, (1.05, 0.55, 0.9)), ("rock-3", 13, (0.82, 0.9, 0.95)))]
    models += [rock("rock-1", 11, (1, 0.72, 0.86)), rock("rock-2", 12, (1.05, 0.55, 0.9)), rock("rock-3", 13, (0.82, 0.9, 0.95)), rock("stone-step", 14, (1, 0.42, 0.82), flat=0.55, moss=0.4)]
    return models
