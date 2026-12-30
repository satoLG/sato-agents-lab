"""The house by the sea, inside and out, and what stands around it.

An original cottage: cream walls on a stone foot, honey-coloured timber, a
steep roof of round clay tiles with a kick at the eaves, one tall arched window
towards the sea, a deck on the west side and a pergola for the car. Places
come from static/js/seaside-layout.js through the JSON of build-seaside.mjs, so
the robot walks around exactly what is modelled here.
"""
import math

from mathutils import Matrix, Vector

from seaside_kit import *  # noqa: F401,F403
from seaside_kit import PIECES, P, TILE, add, ball, books, box, cloth_fall, faces, into, leaf, lying, matrix, picture, plant, pot, rng, rod, sheet, soft, subdivided, tube, tuft, turned, vary, _cube

CREAM, LIME, HONEY, OAK, DARK = "#f2e2bb", "#f8efd6", "#d39a5c", "#a86b3c", "#6b4027"
CLAY, TEAL, SEA, MUSTARD, CORAL = "#d7633d", "#2f8088", "#7fb7b4", "#e9a93f", "#e8775a"
IRON, BRASS, WHITE, BEIGE = "#3a3c42", "#d8a848", "#fbf5e6", "#e6dcc2"
GREENS = ["#6f9a4c", "#87ad55", "#5c8646", "#9dbb62"]


class House:
    def __init__(self, m):
        self.m = m
        h = m["house"]
        self.x0, self.x1, self.z0, self.z1, self.mid, self.eave, self.ridge, self.w = (h[k] for k in ("x0", "x1", "z0", "z1", "mid", "eave", "ridge", "wall"))
        self.furniture, self.win, self.front, self.side, self.deck = m["furniture"], m["window"], m["frontDoor"], m["deckDoor"], m["deck"]

    def ceiling(self, x):
        return self.eave + (self.ridge - self.eave) * (1 - abs(x - self.mid) / ((self.x1 - self.x0) / 2))

    def place(self, name):
        f = self.furniture[name]
        return (f["minX"] + f["maxX"]) / 2, (f["minZ"] + f["maxZ"]) / 2, f["maxX"] - f["minX"], f["maxZ"] - f["minZ"]

    # ---- walls -----------------------------------------------------------------
    def wall(self, axis, at, a0, a1, bands, holes, top, flip, y0=0.0):
        """One face of a wall with openings (a0, a1, y0, y1). `bands` paints it by height: (up to,
        layer, tint[, from, to along the wall])."""
        def point(a, y):
            return (a, y, at) if axis == "x" else (at, y, a)
        for low, high, layer, tint, *part in bands:
            b0, b1 = part if part else (a0, a1)
            b0, b1 = max(a0, b0), min(a1, b1)
            cuts = sorted({b0, b1, *(c for h in holes for c in h[:2] if b0 < c < b1), *([self.mid] if axis == "x" and b0 < self.mid < b1 else [])})
            polygons = []
            for l, r in zip(cuts, cuts[1:]):
                n = max(1, round((r - l) / 1.2))
                for s in range(n):
                    p, q = l + (r - l) * s / n, l + (r - l) * (s + 1) / n
                    blocked = sorted((h[2], h[3]) for h in holes if h[0] < (p + q) / 2 < h[1])
                    y, spans = low, []
                    for lo, hi in blocked:
                        if lo > y:
                            spans.append((y, min(lo, high)))
                        y = max(y, hi)
                    if y < high:
                        spans.append((y, high))
                    for lo, hi in spans:
                        t0, t1 = min(hi, top(p)), min(hi, top(q))
                        if t0 <= lo + 1e-4 and t1 <= lo + 1e-4:
                            continue
                        poly = [point(p, lo), point(q, lo), point(q, max(lo, t1)), point(p, max(lo, t0))]
                        if (axis == "x") == flip:
                            poly.reverse()
                        polygons.append(poly)
            if polygons:
                along = (lambda x, y, z: (x, y)) if axis == "x" else (lambda x, y, z: (z, y))
                if layer == "planks":
                    along_up = along
                    along = lambda x, y, z: along_up(x, y, z)[::-1]
                faces(polygons, layer, tint, along)

    def shell(self):
        x0, x1, z0, z1, w = self.x0, self.x1, self.z0, self.z1, self.w
        win, f, s = self.win, self.front, self.side
        back = [(win["x0"], win["x1"], win["y0"], win["top"]), (-4.05, -2.65, 1.22, 2.14)]
        front = [(f["x"] - f["width"] / 2, f["x"] + f["width"] / 2, 0, f["height"]), (-3.75, -2.05, 1.0, 2.1)]
        left = [(s["z"] - s["width"] / 2, s["z"] + s["width"] / 2, 0, s["height"])]
        right = [(0.62, 2.28, 1.12, 2.12)]
        self.openings = {"back": back, "front": front, "left": left, "right": right}
        gable, eaves = self.ceiling, lambda a: self.eave
        into("in", 0.8)
        wain = (0, 0.92, "planks", "#c79561")
        self.wall("x", z0, x0, x1, [(*wain[:3], wain[3], -1.75, x1), (0.92, 9, "paint", CREAM, -1.75, x1), (0, 1.62, "tiles", "#a9d0c6", x0, -1.75), (1.62, 9, "paint", CREAM, x0, -1.75)], back, gable, False)
        self.wall("z", x0, z0, z1, [(0, 1.62, "tiles", "#a9d0c6", z0, 0.4), (1.62, 9, "paint", CREAM, z0, 0.4), (*wain[:3], wain[3], 0.4, z1), (0.92, 9, "paint", CREAM, 0.4, 2.95), (0.92, 9, "paper", "#ffffff", 2.95, z1)], left, eaves, False)
        self.wall("x", z1, x0, x1, [wain, (0.92, 9, "paper", "#ffffff", x0, 0.2), (0.92, 9, "paint", CREAM, 0.2, x1)], front, gable, True)
        self.wall("z", x1, z0, z1, [wain, (0.92, 9, "paint", CREAM)], right, eaves, True)
        # Rails, skirting, the line where the tiles end.
        for y, h, d, tint in ((0.94, 0.07, 0.05, HONEY), (0.06, 0.12, 0.04, OAK)):
            box(x1 + 1.75, h, d, (x1 - 1.75) / 2, y, z0 + d / 2, "wood", tint, 0.012)
            box(d, h, z1 - z0, x1 - d / 2, y, (z0 + z1) / 2, "wood", tint, 0.012)
            box(f["x"] - f["width"] / 2 - 0.08 - x0, h, d, (x0 + f["x"] - f["width"] / 2 - 0.08) / 2, y, z1 - d / 2, "wood", tint, 0.012)
            box(x1 - f["x"] - f["width"] / 2 - 0.08, h, d, (x1 + f["x"] + f["width"] / 2 + 0.08) / 2, y, z1 - d / 2, "wood", tint, 0.012)
            box(d, h, z1 - s["z"] - s["width"] / 2 - 0.08, x0 + d / 2, y, (z1 + s["z"] + s["width"] / 2 + 0.08) / 2, "wood", tint, 0.012)
        box(-1.75 - x0, 0.05, 0.035, (x0 - 1.75) / 2, 1.64, z0 + 0.018, "wood", HONEY, 0.01)
        box(0.035, 0.05, 4.0, x0 + 0.018, 1.64, z0 + 2.0, "wood", HONEY, 0.01)
        # Posts where the wallpaper of the bedroom corner begins.
        box(0.05, self.eave - 0.94, 0.09, x0 + 0.022, (self.eave + 0.94) / 2, 2.95, "wood", HONEY, 0.012)
        box(0.09, self.ceiling(0.2) - 0.96, 0.05, 0.2, (self.ceiling(0.2) + 0.94) / 2, z1 - 0.022, "wood", HONEY, 0.012)
        # Floor and ceiling boards.
        cells = []
        for i in range(8):
            for j in range(8):
                a, b = x0 + (x1 - x0) * i / 8, x0 + (x1 - x0) * (i + 1) / 8
                c, d = z0 + (z1 - z0) * j / 8, z0 + (z1 - z0) * (j + 1) / 8
                cells.append([(a, 0, d), (b, 0, d), (b, 0, c), (a, 0, c)])
        faces(cells, "planks", "#c98a55", lambda x, y, z: (z, x), density=1.35)
        for a, b in ((x0 - 0.02, self.mid), (self.mid, x1 + 0.02)):
            polygons = []
            for j in range(6):
                c, d = z0 + (z1 - z0) * j / 6, z0 + (z1 - z0) * (j + 1) / 6
                polygons.append([(a, self.ceiling(a), c), (b, self.ceiling(b), c), (b, self.ceiling(b), d), (a, self.ceiling(a), d)])
            faces(polygons, "planks", "#eccf9c", lambda x, y, z: (z, x * 1.13), density=0.6)
        # Beams: a ridge, rafters down both sides, three ties across.
        into("in", 0.55)
        box(0.16, 0.2, z1 - z0, self.mid, self.ridge - 0.12, (z0 + z1) / 2, "wood", OAK, 0.03)
        for k in range(7):
            z = z0 + 0.14 + (z1 - z0 - 0.28) * k / 6
            for x in (x0 - 0.02, x1 + 0.02):
                a, b = Vector((x, self.eave - 0.07, z)), Vector((self.mid, self.ridge - 0.07, z))
                c, n = (a + b) / 2, (b - a).length
                box(n, 0.13, 0.11, *c, "wood", vary(OAK), 0.025, rot=(0, 0, math.atan2(b.y - a.y, b.x - a.x) if b.x > a.x else math.atan2(a.y - b.y, a.x - b.x)), density=0.7)
        # The third stands under a rafter. A brace wherever the wall is free: not
        # over the stove's hood, and shorter over the door and the window.
        for z, foot in ((-1.55, (None, 2.05)), (1.35, (2.36, 2.3)), (3.97, (2.05, 2.05))):
            box(x1 - x0, 0.17, 0.15, (x0 + x1) / 2, 2.72, z, "wood", vary(OAK), 0.035)
            box(0.13, 1.45, 0.13, self.mid, 3.45, z, "wood", vary(OAK), 0.03)
            for side, low in zip((-1, 1), foot):
                if low is None:
                    continue
                x = x0 + 0.03 if side < 0 else x1 - 0.03
                rod((x, low, z), (x - side * (2.68 - low) * 0.68, 2.66, z), 0.045, OAK)

    # ---- outside of the house ----------------------------------------------------
    def outside(self):
        x0, x1, z0, z1, w = self.x0 - self.w, self.x1 + self.w, self.z0 - self.w, self.z1 + self.w, self.w
        o = self.openings
        top = lambda x: self.eave + 0.06 + (self.ridge - self.eave) * (1 - abs(x - self.mid) / ((self.x1 - self.x0) / 2))
        into("out", 1.0)
        plain = [(0.3, 9, "paint", CREAM)]
        self.wall("x", z0, x0, x1, plain, o["back"], top, True)
        self.wall("x", z1, x0, x1, plain, o["front"], top, False)
        self.wall("z", x0, z0, z1, plain, o["left"], lambda a: self.eave, True)
        self.wall("z", x1, z0, z1, plain, o["right"], lambda a: self.eave, False)
        # A foot of round stones, broken where the doors are.
        f, s = self.front, self.side
        for a, b in ((x0, f["x"] - f["width"] / 2 - 0.02), (f["x"] + f["width"] / 2 + 0.02, x1)):
            box(b - a + 0.08, 1.0, 0.16, (a + b) / 2, -0.17, z1 + 0.02, "stone", "#d9cdb4", 0.05)
        box(x1 - x0 + 0.16, 1.0, 0.16, (x0 + x1) / 2, -0.17, z0 - 0.02, "stone", "#d9cdb4", 0.05)
        box(0.16, 1.0, z1 - z0, x1 + 0.02, -0.17, (z0 + z1) / 2, "stone", "#d9cdb4", 0.05)
        for a, b in ((z0, s["z"] - s["width"] / 2 - 0.02), (s["z"] + s["width"] / 2 + 0.02, z1)):
            box(0.16, 1.0, b - a, x0 - 0.02, -0.17, (a + b) / 2, "stone", "#d9cdb4", 0.05)
        # Timber: corner posts, a belt under the gables.
        for x in (x0 + 0.02, x1 - 0.02):
            for z in (z0 + 0.02, z1 - 0.02):
                box(0.17, self.eave - 0.3, 0.17, x, (self.eave + 0.3) / 2, z, "wood", OAK, 0.03)
        for z in (z0 - 0.01, z1 + 0.01):
            for a, b in ((x0, x1),) if z > 0 else ((x0, self.win["x0"] - 0.12), (self.win["x1"] + 0.12, x1)):
                box(b - a, 0.15, 0.08, (a + b) / 2, self.eave + 0.08, z, "wood", OAK, 0.025)
            for x in (self.mid - 2.4, self.mid + 2.4):
                rod((x, self.eave + 0.1, z), (self.mid + (0.55 if x > self.mid else -0.55), top(self.mid + 0.55) - 0.2, z), 0.055, OAK)
        self.roof(top)
        self.chimney(top)
        # A small roof over the front door, on two curved brackets.
        px, pw = f["x"], 1.15
        for side in (-1, 1):
            a = [(px + side * pw, 2.42 , z1 - 0.02 + 0.95 * t) for t in (0, 1)]
            grid = [[(px + side * pw * 1.12 * (1 - t) , 2.4 + 0.62 * t - 0.1 * math.sin(t * math.pi) * 0.5, z1 - 0.03 + 1.0 * k / 3) for k in range(4)] for t in (0, 0.33, 0.66, 1)]
            if side > 0:
                grid = [row[::-1] for row in grid]
            sheet(grid, "roof", CLAY, 0.06, tile=0.95)
            tube([(px + side * 0.86, 1.55, z1 + 0.04), (px + side * 0.88, 1.98, z1 + 0.16), (px + side * 0.93, 2.28, z1 + 0.5), (px + side * 0.98, 2.38, z1 + 0.88)], 0.04, OAK, "wood")
            box(0.07, 0.1, 1.0, px + side * 1.0, 2.42, z1 + 0.46, "wood", OAK, 0.02)
        rod((px, 3.04, z1 - 0.05), (px, 3.04, z1 + 1.02), 0.06, CLAY, "paint")
        faces([[(px - 1.1, 2.42, z1 + 0.9), (px + 1.1, 2.42, z1 + 0.9), (px, 2.98, z1 + 0.9)]], "planks", "#f0dcae", lambda x, y, z: (y, x))
        # Steps, mat, lantern, a sign.
        for k, (dw, dz, h) in enumerate(((2.3, 0.95, 0.09), (1.8, 0.5, 0.1))):
            box(dw, 0.16, dz, px, -0.19 + k * 0.1, z1 + dz / 2, "slab", "#d8cdb6", 0.04)
        box(0.9, 0.025, 0.5, px, 0.005, z1 - 0.32, "cloth", "#a9713f", 0.01, density=0.8)
        lamp = (px - 1.02, 1.95, z1 + 0.2)
        tube([(lamp[0], 2.12, z1), (lamp[0], 2.2, z1 + 0.1), (lamp[0], 2.12, z1 + 0.2)], 0.012, IRON)
        turned([(0, 0), (0.05, 0), (0.06, 0.02), (0.08, 0.15), (0.095, 0.16), (0.02, 0.23), (0, 0.24)], lamp[0], lamp[1] - 0.1, lamp[2], "smooth", "#ffdf9a", 8, glow=1.0)
        turned([(0.0, 0.155), (0.1, 0.155), (0.105, 0.17), (0.02, 0.25), (0, 0.26)], lamp[0], lamp[1] - 0.1, lamp[2], "smooth", IRON, 8)
        box(0.86, 0.29, 0.03, px + 1.5, 1.62, z1 + 0.02, "wood", OAK, 0.02)
        picture("sign", 0.8, 0.24, px + 1.5, 1.62, z1 + 0.04)
        self.windows()
        self.doors()

    def roof(self, top):
        """Two slopes of tiles that flatten a little towards the eaves."""
        z0, z1, over = self.z0 - self.w - 0.55, self.z1 + self.w + 0.62, 0.62
        into("out", 0.7)
        for side in (-1, 1):
            half = (self.x1 - self.x0) / 2 + self.w + over
            grid = []
            for i in range(11):
                t = i / 10
                x = half * (1 - t)
                y = self.eave + 0.2 + (self.ridge - self.eave) * (1 - x / ((self.x1 - self.x0) / 2)) + 0.24 * max(0, (x - half + 1.5) / 1.5) ** 2
                row = [(self.mid + side * x, y + 0.012 * math.sin(k * 1.7 + i), z0 + (z1 - z0) * k / 12) for k in range(13)]
                grid.append(row if side < 0 else row[::-1])
            sheet(grid, "roof", CLAY, 0.0)
            # Boards underneath, the thickness of it, the gutter.
            under = [[(p[0], p[1] - 0.15, p[2]) for p in row[::-1]] for row in grid]
            sheet(under, "planks", "#e8d0a0", 0.0, density=0.5)
            for z, rows in ((z0, [(r[0] if side < 0 else r[-1]) for r in grid]), (z1, [(r[-1] if side < 0 else r[0]) for r in grid])):
                out = -0.03 if z == z0 else 0.03
                strip = [[(p[0], p[1] + 0.05, z + out) for p in rows], [(p[0], p[1] - 0.21, z + out) for p in rows]]
                if (side < 0) == (z == z0):
                    strip = strip[::-1]
                sheet(strip, "wood", WHITE, 0.05)
            x, y = grid[0][0][0], grid[0][0][1]
            strip = [[(x, y, z0), (x, y, (z0 + z1) / 2), (x, y, z1)], [(x, y - 0.15, z0), (x, y - 0.15, (z0 + z1) / 2), (x, y - 0.15, z1)]]
            sheet(strip if side > 0 else strip[::-1], "wood", WHITE)
            rod((x + side * 0.06, y - 0.08, z0 + 0.1), (x + side * 0.06, y - 0.08, z1 - 0.1), 0.055, SEA, "smooth", 8)
            tube([(x + side * 0.05, y - 0.1, z1 - 0.3), (x - side * 0.3, y - 0.45, z1 - 0.42), (x - side * 0.63, y - 0.62, z1 - 0.5), (x - side * 0.63, 0.3, z1 - 0.5)], 0.045, SEA)
        n = 22
        for k in range(n):
            z = z0 + (z1 - z0) * (k + 0.5) / n
            o = turned([(0.13, 0), (0.15, 0.03), (0.135, 0.44), (0.0, 0.44)], 0, 0, 0, "paint", vary(CLAY, 0.08), 10, density=0.7)
            o.data.transform(Matrix.Translation(P(self.mid, self.ridge + 0.13, z + 0.22)) @ Matrix.Rotation(math.pi / 2 - 0.06, 4, "X"))

    def chimney(self, top):
        x, z = self.furniture["heater"]["x"], self.furniture["heater"]["z"]
        into("out", 0.8)
        box(0.72, 2.5, 0.6, x, 4.0, z, "stone", "#d9c9ad", 0.05)
        box(0.86, 0.14, 0.74, x, 5.24, z, "slab", "#cdbb9d", 0.04)
        for dx in (-0.16, 0.16):
            turned([(0.12, 0), (0.13, 0.05), (0.1, 0.32), (0.125, 0.36), (0.09, 0.36), (0.085, 0.1), (0, 0.1)], x + dx, 5.3, z, "paint", vary("#c9683f"), 12)

    # ---- openings ------------------------------------------------------------------
    def frame(self, axis, at, a0, a1, y0, y1, uprights=(0.5,), bars=(0.5,), tint=WHITE, sill=True, depth=None, inner=HONEY):
        """A window's frame, set in the wall, with a sill inside and out."""
        d = (depth or self.w) + 0.06
        def put(w, h, a, y, dep, layer="wood", t=tint, shift=0.0, r=0.018):
            if axis == "x":
                box(w, h, dep, a, y, at + shift, layer, t, r)
            else:
                box(dep, h, w, at + shift, y, a, layer, t, r)
        w, h = a1 - a0, y1 - y0
        for a in (a0, a1):
            put(0.09, h + 0.09, a, (y0 + y1) / 2, d)
        for y in (y0, y1):
            put(w + 0.09, 0.09, (a0 + a1) / 2, y, d)
        for u in uprights:
            put(0.05, h, a0 + w * u, (y0 + y1) / 2, 0.06)
        for b in bars:
            put(w, 0.045, (a0 + a1) / 2, y0 + h * b, 0.055)
        if sill:
            put(w + 0.34, 0.06, (a0 + a1) / 2, y0 - 0.05, d + 0.22, "wood", tint)

    def windows(self):
        x0, x1, z0, z1, w = self.x0, self.x1, self.z0, self.z1, self.w
        o, win = self.openings, self.win
        into("in", 0.9)
        self.frame("x", z0 - w / 2, *o["back"][1], uprights=(0.5,), bars=(0.62,))
        self.frame("x", z1 + w / 2, *o["front"][1], uprights=(0.33, 0.67), bars=(0.6,))
        self.frame("z", x1 + w / 2, *o["right"][0], uprights=(0.33, 0.67), bars=(0.6,))
        # The big one: an arch over three tall panes.
        a0, a1, y0, y1, top = win["x0"], win["x1"], win["y0"], win["y1"], win["top"]
        c, half, z = (a0 + a1) / 2, (a1 - a0) / 2, z0 - w / 2
        arch = [(c + half * math.cos(t), y1 + (top - y1) * math.sin(t)) for t in (math.pi * k / 24 for k in range(25))]
        tube([(a1, y0, z), *[(x, y, z) for x, y in arch], (a0, y0, z)], 0.075, WHITE, "wood", 8)
        tube([(a1 + 0.05, y0, z0 + 0.03), *[(c + (x - c) * 1.035, y + 0.05, z0 + 0.03) for x, y in arch], (a0 - 0.05, y0, z0 + 0.03)], 0.05, HONEY, "wood", 8)
        tube([(a1 + 0.05, y0, z0 - w - 0.03), *[(c + (x - c) * 1.035, y + 0.05, z0 - w - 0.03) for x, y in arch], (a0 - 0.05, y0, z0 - w - 0.03)], 0.055, OAK, "wood", 8)
        for at, flip in ((z0, False), (z0 - w, True)):  # the wall between the arch and its square opening
            polygons = []
            for (xa, ya), (xb, yb) in zip(arch, arch[1:]):
                poly = [(xb, yb, at), (xa, ya, at), (xa, top, at), (xb, top, at)]
                polygons.append(poly[::-1] if flip else poly)
            into("out" if flip else "in", 0.9)
            faces(polygons, "paint", CREAM, lambda x, y, z: (x, y))
        into("in", 0.9)
        for x in (c - 0.5, c + 0.5):
            high = y1 + (top - y1) * math.sqrt(1 - ((x - c) / half) ** 2)
            box(0.05, high - y0, 0.06, x, (y0 + high) / 2, z, "wood", WHITE, 0.015)
        box(half * 2, 0.05, 0.06, c, y1, z, "wood", WHITE, 0.015)
        box(half * 2 + 0.36, 0.07, w + 0.24, c, y0 - 0.02, z, "wood", WHITE, 0.02)
        # A round eye high in the front gable.
        for at in (z1 + w + 0.02,):
            into("out", 1.0)
            turned([(0.0, 0.0), (0.3, 0.0), (0.3, 0.03), (0.42, 0.05), (0.44, 0.0), (0.44, -0.05)], self.mid, 3.62, at, "wood", WHITE, 20, rot=(math.pi / 2, 0, 0))
            turned([(0.29, 0.012), (0, 0.0125)], self.mid, 3.62, at, "smooth", "#466f86", 20, rot=(math.pi / 2, 0, 0))
            box(0.6, 0.035, 0.03, self.mid, 3.62, at + 0.03, "wood", WHITE, 0.01)
            box(0.035, 0.6, 0.03, self.mid, 3.62, at + 0.03, "wood", WHITE, 0.01)
        # Flower boxes and shutters outside.
        for axis, at, (a0, a1, y0, y1), sign in (("x", z1 + w, o["front"][1], 1), ("z", x1 + w, o["right"][0], 1), ("x", z0 - w, o["back"][1], -1)):
            m, n = (a0 + a1) / 2, a1 - a0
            if axis == "x":
                box(n + 0.1, 0.2, 0.24, m, y0 - 0.2, at + sign * 0.14, "wood", TEAL, 0.03)
            else:
                box(0.24, 0.2, n + 0.1, at + 0.14, y0 - 0.2, m, "wood", TEAL, 0.03)
            for k in range(6):
                a, tone = a0 + n * (k + 0.5) / 6, [CORAL, "#f7d36b", "#f3b3b0"][k % 3]
                q = (a, y0 - 0.05, at + sign * 0.15) if axis == "x" else (at + 0.15, y0 - 0.05, a)
                tuft(*q, 0.15 + 0.02 * (k % 2), GREENS[k % 4], k + int(m * 10), [tone, WHITE], 7, 0.8)
            for a in (a0 - 0.3, a1 + 0.3):
                if axis == "x":
                    box(0.46, y1 - y0 + 0.02, 0.05, a, (y0 + y1) / 2 + 0.03, at + sign * 0.03, "planks", TEAL, 0.015)
                else:
                    box(0.05, y1 - y0 + 0.02, 0.46, at + 0.03, (y0 + y1) / 2 + 0.03, a, "planks", TEAL, 0.015)

    def doors(self):
        f, s, z1, x0, w = self.front, self.side, self.z1, self.x0, self.w
        into("in", 1.0)
        for x in (f["x"] - f["width"] / 2, f["x"] + f["width"] / 2):
            box(0.1, f["height"] + 0.05, w + 0.1, x, f["height"] / 2, z1 + w / 2, "wood", OAK, 0.02)
        box(f["width"] + 0.2, 0.12, w + 0.1, f["x"], f["height"] + 0.02, z1 + w / 2, "wood", OAK, 0.02)
        for z in (s["z"] - s["width"] / 2, s["z"] + s["width"] / 2):
            box(w + 0.1, s["height"] + 0.05, 0.1, x0 - w / 2, s["height"] / 2, z, "wood", WHITE, 0.02)
        box(w + 0.1, 0.12, s["width"] + 0.2, x0 - w / 2, s["height"] + 0.02, s["z"], "wood", WHITE, 0.02)
        box(f["width"], 0.04, w + 0.08, f["x"], -0.012, z1 + w / 2, "wood", DARK, 0.01)
        box(w + 0.08, 0.04, s["width"], x0 - w / 2, -0.012, s["z"], "wood", DARK, 0.01)
        # The front door, shut: mustard, with a round pane, panels and a handle on
        # both sides. It turns about its right edge, in the middle of the wall
        # (static/js/home-props.js), so it has to clear its posts and the sill.
        into("out", 1.3)
        part("front-door")
        wide, high = f["width"] - 0.05, f["height"] - 0.06
        dx, dz = f["x"], z1 + w / 2
        box(wide, high, 0.06, dx, 0.035 + high / 2, dz, "wood", MUSTARD, 0.018)
        for side in (-1, 1):
            for k in (-1, 1):
                box(0.44, 0.62, 0.02, dx + k * 0.27, 0.5, dz + side * 0.034, "wood", "#d8952f", 0.03)
            turn = (side * math.pi / 2, 0, 0)
            turned([(0, 0.0), (0.25, 0.0), (0.25, 0.022), (0.33, 0.026), (0.34, 0.0)], dx, 1.45, dz + side * 0.03, "wood", OAK, 18, rot=turn)
            turned([(0.25, 0.012), (0, 0.0125)], dx, 1.45, dz + side * 0.03, "smooth", "#8fc3c4", 18, rot=turn)
            turned([(0, 0), (0.03, 0), (0.03, 0.008), (0.012, 0.012), (0.012, 0.035), (0.036, 0.05), (0.036, 0.075), (0, 0.085)], dx - wide / 2 + 0.1, 1.0, dz + side * 0.03, "smooth", BRASS, 12, rot=turn)
        part()
        # The way out to the deck: two leaves that slide along the wall outside on
        # a rail. Their panes are real glass, which the page makes.
        out, half = x0 - w - 0.17, s["width"] / 2
        box(0.05, 0.11, half * 4 + 0.16, out + 0.045, s["height"] + 0.1, s["z"], "wood", OAK, 0.012)
        box(0.12, 0.03, half * 4 + 0.2, out + 0.03, s["height"] + 0.17, s["z"], "wood", OAK, 0.01)
        box(0.05, 0.016, half * 4 + 0.06, out, 0.0, s["z"], "smooth", IRON, 0.004, 1)
        leaf_wide = half + 0.05
        for k, side in enumerate((-1, 1)):
            part(f"deck-door-{k}")
            z = s["z"] + side * (half + 0.05) / 2
            for a in (-1, 1):
                box(0.045, s["height"] - 0.02, 0.085, out, 0.02 + (s["height"] - 0.02) / 2, z + a * (leaf_wide / 2 - 0.0425 - 0.002), "wood", WHITE, 0.012)
                turned([(0, -0.012), (0.045, -0.012), (0.045, 0.012), (0, 0.014)], out + 0.004, s["height"] + 0.06, z + a * (leaf_wide / 2 - 0.12), "smooth", IRON, 14, rot=(0, 0, math.pi / 2))
                box(0.012, 0.16, 0.03, out - 0.012, s["height"] + 0.01, z + a * (leaf_wide / 2 - 0.12), "smooth", IRON, 0.003, 1)
            for y, h in ((0.1, 0.16), (0.78, 0.05), (1.46, 0.05), (s["height"] - 0.05, 0.1)):
                box(0.04, h, leaf_wide - 0.16, out, y, z, "wood", WHITE, 0.01)
            for face in (-1, 1):
                box(0.02, 0.24, 0.03, out + face * 0.032, 1.05, z - side * (leaf_wide / 2 - 0.044), "smooth", BRASS, 0.008)
        part()


    # ---- rooms -----------------------------------------------------------------------
    def kitchen(self):
        x0, z0 = self.x0, self.z0
        cx, cz, cw, cd = self.place("counter")
        into("in", 1.25)
        body, door, top_tint = "#e9ddc0", TEAL, "#efe6d2"
        box(cw, 0.8, cd - 0.08, cx, 0.46, cz - 0.03, "wood", body, 0.02)
        box(cw, 0.1, cd - 0.16, cx, 0.05, cz - 0.05, "wood", DARK, 0.01)
        box(cw + 0.02, 0.06, cd + 0.02, cx + 0.01, 0.89, cz, "slab", top_tint, 0.02, tile=1.6)
        n = 4
        for k in range(n):
            x = self.furniture["counter"]["minX"] + 0.72 + (cw - 0.76) * (k + 0.5) / n
            wd = (cw - 0.76) / n - 0.05
            box(wd, 0.5, 0.035, x, 0.38, cz + cd / 2 - 0.06, "wood", door, 0.025)
            box(wd - 0.16, 0.34, 0.025, x, 0.38, cz + cd / 2 - 0.04, "wood", "#3a929a", 0.03)
            box(wd, 0.14, 0.035, x, 0.74, cz + cd / 2 - 0.06, "wood", door, 0.025)
            ball(0.022, x + (wd / 2 - 0.05) * (1 if k % 2 == 0 else -1), 0.52, cz + cd / 2 - 0.02, "smooth", BRASS)
            ball(0.022, x, 0.74, cz + cd / 2 - 0.02, "smooth", BRASS)
        # The sink under its window, a swan-necked tap, washing-up drying.
        sx = -3.35
        box(0.74, 0.05, 0.46, sx, 0.915, cz, "smooth", WHITE, 0.02)
        box(0.62, 0.02, 0.34, sx, 0.936, cz, "smooth", "#a9b6b4", 0.05)
        tube([(sx, 0.92, z0 + 0.14), (sx, 1.2, z0 + 0.14), (sx, 1.27, z0 + 0.2), (sx, 1.25, z0 + 0.3), (sx, 1.18, z0 + 0.32)], 0.016, BRASS)
        for d in (-0.11, 0.11):
            turned([(0, 0), (0.02, 0), (0.02, 0.05), (0.035, 0.06), (0.03, 0.085), (0, 0.09)], sx + d, 0.93, z0 + 0.14, "smooth", BRASS, 8)
        box(0.42, 0.05, 0.36, -2.64, 0.945, cz, "wood", HONEY, 0.015)
        for k in range(4):
            turned([(0, 0), (0.12, 0.008), (0.125, 0.02), (0.05, 0.012), (0, 0.012)], -2.76 + k * 0.075, 1.09, cz, "smooth", [WHITE, "#bfe0dc"][k % 2], 14, rot=(0, 0, 1.35))
        for k, tone in enumerate((CORAL, "#f2c45f")):
            turned([(0, 0), (0.032, 0), (0.038, 0.08), (0.034, 0.08), (0.03, 0.01), (0, 0.01)], -2.16 + k * 0.12, 0.92, cz + 0.12 - k * 0.05, "smooth", tone, 12)
        # Little curtains over the sink.
        rod((-4.2, 2.2, z0 + 0.09), (-2.5, 2.2, z0 + 0.09), 0.012, BRASS, "smooth")
        for a, b in ((-4.16, -3.7), (-3.0, -2.54)):
            cloth_fall([(a, 2.2, z0 + 0.09), (b, 2.2, z0 + 0.09)], 0.42, 3, 0.02, "plaid", "#ffffff", a)
        # A shelf with jars and cups on hooks to the right of the window.
        for y in (1.42, 1.86):
            box(0.72, 0.035, 0.22, -2.1, y, z0 + 0.12, "wood", HONEY, 0.01)
            for x in (-2.38, -1.82):
                tube([(x, y - 0.16, z0 + 0.02), (x, y - 0.06, z0 + 0.05), (x, y - 0.02, z0 + 0.18)], 0.01, IRON)
        for k, tone in enumerate(("#c9803f", "#f0d9a0", "#7fa05a", "#b5533a")):
            x = -2.36 + k * 0.17
            turned([(0, 0), (0.055, 0), (0.06, 0.02), (0.06, 0.13), (0.045, 0.15), (0, 0.15)], x, 1.44, z0 + 0.12, "smooth", tone, 12)
            turned([(0, 0.15), (0.05, 0.15), (0.05, 0.175), (0, 0.18)], x, 1.44, z0 + 0.12, "wood", OAK, 10)
        for k in range(4):
            turned([(0, 0), (0.03, 0), (0.045, 0.03), (0.05, 0.08), (0.044, 0.08), (0.03, 0.01), (0, 0.01)], -2.36 + k * 0.17, 1.885, z0 + 0.12, "smooth", [WHITE, SEA, CORAL, "#f2c45f"][k], 12)
        # The stove in the corner run: enamel, two pots, a kettle, a hood.
        vx, vz, vw, vd = self.place("stove")
        f = self.furniture["stove"]
        for a, b in ((f["minZ"], -2.46), (-1.52, f["maxZ"])):
            box(vw - 0.06, 0.8, b - a, vx - 0.03, 0.46, (a + b) / 2, "wood", body, 0.02)
            box(vw + 0.02, 0.06, b - a + 0.01, vx + 0.01, 0.89, (a + b) / 2, "slab", top_tint, 0.02, tile=1.6)
        for z in (-1.3, -0.86):
            box(0.035, 0.66, 0.4, f["maxX"] - 0.04, 0.44, z, "wood", door, 0.025)
            box(0.025, 0.48, 0.26, f["maxX"] - 0.02, 0.44, z, "wood", "#3a929a", 0.03)
            ball(0.022, f["maxX"], 0.62, z + (0.14 if z < -1 else -0.14), "smooth", BRASS)
        sz = -1.99
        soft(vw + 0.02, 0.88, 0.92, vx, 0.46, sz, "smooth", "#f0e6cf", 0.05)
        box(0.03, 0.42, 0.7, f["maxX"] + 0.01, 0.4, sz, "smooth", "#e4d6b8", 0.03)
        box(0.02, 0.24, 0.46, f["maxX"] + 0.025, 0.4, sz, "smooth", "#4b3a34", 0.03)
        rod((f["maxX"] + 0.05, 0.64, sz - 0.3), (f["maxX"] + 0.05, 0.64, sz + 0.3), 0.014, BRASS, "smooth")
        for k in range(4):
            turned([(0, 0), (0.03, 0), (0.03, 0.02), (0, 0.025)], f["maxX"] + 0.01, 0.77, sz - 0.27 + k * 0.18, "smooth", CORAL, 10, rot=(0, 0, -math.pi / 2))
        for z in (sz - 0.22, sz + 0.22):
            turned([(0, 0), (0.15, 0), (0.15, 0.015), (0.1, 0.02), (0, 0.02)], vx + 0.04, 0.9, z, "smooth", IRON, 14)
        turned([(0, 0), (0.15, 0), (0.17, 0.02), (0.17, 0.18), (0.18, 0.19), (0.16, 0.2), (0.05, 0.245), (0, 0.25)], vx + 0.04, 0.92, sz + 0.22, "smooth", CORAL, 18)
        ball(0.026, vx + 0.04, 1.19, sz + 0.22, "smooth", OAK)
        for d in (-1, 1):
            tube([(vx + 0.04, 1.06, sz + 0.22 + d * 0.165), (vx + 0.04, 1.07, sz + 0.22 + d * 0.215), (vx + 0.12, 1.06, sz + 0.22 + d * 0.16)], 0.012, CORAL)
        turned([(0, 0), (0.11, 0), (0.135, 0.04), (0.13, 0.1), (0.08, 0.16), (0.045, 0.17), (0, 0.185)], vx + 0.04, 0.92, sz - 0.22, "smooth", "#4d86a8", 16)
        tube([(vx + 0.04, 1.02, sz - 0.33), (vx + 0.04, 1.2, sz - 0.33), (vx + 0.04, 1.25, sz - 0.22), (vx + 0.04, 1.2, sz - 0.11), (vx + 0.04, 1.02, sz - 0.11)], 0.012, OAK)
        tube([(vx + 0.15, 1.0, sz - 0.22), (vx + 0.23, 1.05, sz - 0.22), (vx + 0.26, 1.11, sz - 0.22)], 0.024, "#4d86a8", taper=0.013)
        hood = [[(x0 + 0.01, y, sz - d), (x0 + 0.01 + r, y, sz - d), (x0 + 0.01 + r, y, sz + d), (x0 + 0.01, y, sz + d)] for y, r, d in ((1.72, 0.6, 0.5), (1.82, 0.6, 0.5), (2.12, 0.28, 0.2), (2.66, 0.26, 0.18))]
        sheet(hood, "paint", "#e7d7b0", 0.02)
        box(0.64, 0.05, 1.06, x0 + 0.32, 1.72, sz, "wood", OAK, 0.015)
        # A rail of ladles, a hanging pan, a string of garlic.
        rod((x0 + 0.05, 1.5, -1.42), (x0 + 0.05, 1.5, -0.66), 0.01, BRASS, "smooth")
        for k, tone in enumerate((OAK, "#b9bdb8", HONEY)):
            z = -1.34 + k * 0.15
            rod((x0 + 0.06, 1.49, z), (x0 + 0.06, 1.24, z), 0.008, tone, "smooth", 6)
            ball(0.036, x0 + 0.065, 1.21, z, "smooth", tone, (0.45, 1.1, 1))
        turned([(0, 0), (0.12, 0), (0.13, 0.03), (0.115, 0.03), (0.11, 0.01), (0, 0.01)], x0 + 0.04, 1.3, -0.8, "smooth", "#c97b4a", 14, rot=(0, 0, -math.pi / 2))
        rod((x0 + 0.05, 1.42, -0.8), (x0 + 0.05, 1.5, -0.8), 0.01, "#c97b4a", "smooth")
        # On the counter: bread on a board, a bowl of fruit, a bottle, herbs.
        box(0.24, 0.025, 0.36, x0 + 0.36, 0.935, -1.2, "wood", HONEY, 0.01)
        soft(0.13, 0.1, 0.27, x0 + 0.36, 0.995, -1.2, "paint", "#d59a55", 0.045, 0.01, tile=0.5)
        turned([(0, 0), (0.06, 0), (0.13, 0.06), (0.15, 0.09), (0.14, 0.09), (0.05, 0.02), (0, 0.02)], x0 + 0.34, 0.92, -0.82, "smooth", TEAL, 18)
        for k in range(6):
            a = k * 1.05
            ball(0.052, x0 + 0.34 + 0.07 * math.cos(a) * (k < 5), 1.0 + (0.05 if k == 5 else 0), -0.82 + 0.07 * math.sin(a) * (k < 5), "smooth", ["#ef9a3a", "#e9643f", "#f2b544"][k % 3], detail=2)
        turned([(0, 0), (0.042, 0), (0.045, 0.02), (0.045, 0.17), (0.016, 0.24), (0.017, 0.31), (0, 0.315)], x0 + 0.2, 0.92, -2.7, "smooth", "#4f7f5a", 12)
        turned([(0, 0.29), (0.02, 0.29), (0.02, 0.335), (0, 0.34)], x0 + 0.2, 0.92, -2.7, "smooth", CORAL, 10)
        pot(x0 + 0.56, 0.92, -3.36, 0.075, 0.12)
        plant(x0 + 0.56, 1.02, -3.36, 12, 0.14, 0.12, 0.05, GREENS, 4, 0.2, 0.03)
        # The fridge, with its magnets.
        fx, fz, fw, fd = self.place("fridge")
        soft(fw, 1.72, fd, fx, 0.88, fz, "smooth", "#85bfb4", 0.12, 0.015, 2)
        box(0.012, 0.012, fd - 0.04, fx + fw / 2 + 0.005, 1.2, fz, "smooth", "#4d857c", 0.004, 1)
        for y in (1.0, 1.36):
            tube([(fx + fw / 2 + 0.01, y - 0.1, fz + 0.28), (fx + fw / 2 + 0.05, y - 0.07, fz + 0.28), (fx + fw / 2 + 0.05, y + 0.07, fz + 0.28), (fx + fw / 2 + 0.01, y + 0.1, fz + 0.28)], 0.014, "#e8e2d0")
        for name, w, h, y, z, a in (("photo-a", 0.17, 0.135, 1.5, -0.32, 0.05), ("note-a", 0.1, 0.12, 0.96, -0.3, -0.08), ("photo-b", 0.17, 0.135, 0.76, -0.12, -0.04), ("note-b", 0.1, 0.12, 1.45, -0.08, 0.06)):
            picture(name, w, h, fx + fw / 2 + 0.024, y, z, (0, math.pi / 2, a), density=1.3)
        turned([(0, 0), (0.13, 0), (0.17, 0.16), (0.16, 0.16), (0.12, 0.02), (0, 0.02)], fx - 0.02, 1.76, fz - 0.05, "wicker", "#d2a467", 16)
        for k in range(4):
            ball(0.07, fx - 0.02 + 0.06 * math.cos(k * 1.6), 1.88, fz - 0.05 + 0.06 * math.sin(k * 1.6), "paint", ["#e8c07a", "#cf8a4a"][k % 2], (1, 0.8, 1))
        box(0.04, 0.5, 0.4, x0 + 0.02, 1.95, -1.1, "wood", OAK, 0.012)
        picture("calendar", 0.36, 0.29, x0 + 0.045, 1.98, -1.1, (0, math.pi / 2, 0))

    def table(self):
        t = self.furniture["table"]
        x, z, r = t["x"], t["z"], t["radius"]
        into("in", 1.2)
        turned([(0, 0), (0.24, 0), (0.2, 0.05), (0.07, 0.1), (0.06, 0.4), (0.1, 0.6), (0, 0.62)], x, 0, z, "wood", OAK, 16)
        for k in range(3):
            a = k * 2.094 + 0.5
            tube([(x, 0.22, z), (x + 0.22 * math.sin(a), 0.14, z + 0.22 * math.cos(a)), (x + 0.36 * math.sin(a), 0.03, z + 0.36 * math.cos(a))], 0.04, OAK, "wood")
        # The cloth: flat on top, then falling in soft waves.
        rows = []
        for rad, y, f in ((0.001, 0.74, 0), (0.2, 0.74, 0), (0.42, 0.74, 0), (0.56, 0.738, 0), (0.6, 0.725, 0.2), (0.615, 0.66, 0.6), (0.625, 0.56, 1), (0.64, 0.46, 1.4)):
            rows.append([(x + (rad + 0.018 * f * math.sin(a * 11)) * math.sin(a), y - 0.012 * f * math.sin(a * 4), z + (rad + 0.018 * f * math.sin(a * 11)) * math.cos(a)) for a in (2 * math.pi * k / 66 for k in range(67))])
        pts = rows
        size = TILE["plaid"]
        flat = [0.001, 0.2, 0.42, 0.56, 0.605, 0.67, 0.77, 0.87]
        sheet(pts, "plaid", "#ffffff", 0.0, flip=True, uv=lambda i, j: (flat[i] * math.sin(2 * math.pi * j / 66) / size, flat[i] * math.cos(2 * math.pi * j / 66) / size))
        # A vase of garden flowers, a teapot and two cups, oranges.
        turned([(0, 0), (0.05, 0), (0.085, 0.06), (0.08, 0.13), (0.04, 0.2), (0.045, 0.25), (0.036, 0.25), (0.03, 0.2), (0, 0.18)], x - 0.05, 0.745, z - 0.12, "smooth", "#3f78a6", 16)
        for k in range(11):
            a = k * 2.4
            h, s = 0.25 + 0.09 * math.sin(k * 1.7), 0.03 + 0.008 * k
            p = (x - 0.05 + math.sin(a) * (0.05 + s), 0.99 + h * 0.7, z - 0.12 + math.cos(a) * (0.05 + s))
            rod((x - 0.05, 0.96, z - 0.12), p, 0.005, "#6f9a4c", "smooth", 5, cap=0)
            ball(0.042, *p, "leafy", ["#e8775a", "#f7d36b", "#fbf5e6", "#e29ab0"][k % 4], (1, 0.75, 1), 1, 0.12, k, tile=0.25)
            leaf((x - 0.05, 1.0, z - 0.12), a + 1, 0.8, 0.14, 0.06, GREENS[k % 4], 0.4, 3)
        turned([(0, 0), (0.06, 0), (0.085, 0.04), (0.08, 0.09), (0.045, 0.12), (0.02, 0.13), (0, 0.15)], x + 0.24, 0.745, z + 0.1, "smooth", "#f0c86a", 16)
        tube([(x + 0.31, 0.79, z + 0.12), (x + 0.37, 0.83, z + 0.14), (x + 0.39, 0.87, z + 0.145)], 0.016, "#f0c86a", taper=0.009)
        tube([(x + 0.165, 0.84, z + 0.075), (x + 0.12, 0.83, z + 0.06), (x + 0.12, 0.79, z + 0.06), (x + 0.16, 0.775, z + 0.075)], 0.009, "#f0c86a")
        for dx, dz in ((0.02, 0.28), (0.33, -0.18)):
            turned([(0, 0), (0.07, 0.004), (0.075, 0.012), (0.03, 0.008), (0, 0.008)], x + dx, 0.745, z + dz, "smooth", WHITE, 14)
            turned([(0, 0), (0.022, 0), (0.036, 0.03), (0.04, 0.055), (0.035, 0.055), (0.024, 0.01), (0, 0.045)], x + dx, 0.755, z + dz, "smooth", WHITE, 12)
        for c in self.m["tableChairs"]:
            self.chair(c["x"], c["z"], c["turn"])

    def chair(self, x, z, turn, seat="#e8775a"):
        """A kitchen chair with a round back; it faces -z before its turn."""
        start = len(PIECES)
        for a in (-0.17, 0.17):
            rod((a * 1.1, 0, -0.17), (a, 0.44, -0.15), 0.02, HONEY)
            rod((a * 1.1, 0, 0.19), (a, 0.44, 0.16), 0.02, HONEY)
            rod((a, 0.44, 0.17), (a * 0.95, 0.84, 0.23), 0.02, HONEY)
        for y, zz in ((0.2, -0.165), (0.24, 0.18)):
            rod((-0.18, y, zz), (0.18, y, zz), 0.013, HONEY)
        soft(0.42, 0.05, 0.4, 0, 0.455, 0, "wood", HONEY, 0.022)
        soft(0.36, 0.05, 0.34, 0, 0.495, -0.01, "cloth", seat, 0.022, 0.02)
        soft(0.4, 0.13, 0.035, 0, 0.82, 0.225, "wood", HONEY, 0.016, rot=(-0.13, 0, 0))
        soft(0.36, 0.06, 0.03, 0, 0.64, 0.2, "wood", HONEY, 0.014, rot=(-0.13, 0, 0))
        self.stand(start, x, 0, z, turn)

    def stand(self, start, x, y, z, turn):
        m = Matrix.Translation(P(x, y, z)) @ Matrix.Rotation(turn, 4, "Z")
        for o in PIECES[start:]:
            o.data.transform(m)

    def living(self):
        into("in", 1.1)
        # The rug under the robot, its fringe, the picture woven in it.
        sheet([[(-1.75 + 3.5 * i / 6, 0.02 + 0.004 * math.sin(i * 2 + j), 2.15 - 2.7 * j / 5) for i in range(7)] for j in range(6)], "rug", "#ffffff", 0.0, uv="span", density=1.2)
        for z in (-0.56, 2.16):
            for k in range(36):
                x = -1.72 + k * 0.0983
                box(0.016, 0.01, 0.075, x, 0.012, z, "smooth", "#efe0bc", 0.004, 1, rot=(0, rng.uniform(-0.3, 0.3), 0), density=0.6)
        # The sofa against the right wall, teal corduroy on a wooden frame.
        cx, cz, w, d = self.place("sofa")
        for z in (cz - d / 2 + 0.07, cz + d / 2 - 0.07):
            for x in (cx - w / 2 + 0.07, cx + w / 2 - 0.08):
                rod((x, 0, z), (x, 0.52 if x < cx else 0.7, z), 0.038, HONEY)
            soft(w - 0.04, 0.055, 0.13, cx - 0.01, 0.56, z, "wood", HONEY, 0.026)
        box(w - 0.08, 0.1, d - 0.1, cx, 0.24, cz, "wood", HONEY, 0.03)
        blue = "#3f8f97"
        for k in (-1, 1):
            soft(w - 0.18, 0.2, d / 2 - 0.13, cx - 0.04, 0.38, cz + k * (d / 4 - 0.055), "cloth", blue, 0.075, 0.03, 2)
            soft(0.2, 0.52, d / 2 - 0.13, cx + w / 2 - 0.2, 0.68, cz + k * (d / 4 - 0.055), "cloth", blue, 0.08, 0.035, 2, rot=(0, 0, -0.16))
        soft(0.14, 0.4, 0.42, cx + 0.04, 0.64, cz - 0.72, "quilt", "#ffffff", 0.06, 0.05, 2, rot=(0, 0.25, -0.35), tile=0.8)
        soft(0.14, 0.38, 0.38, cx + 0.06, 0.63, cz + 0.76, "cloth", MUSTARD, 0.06, 0.05, 2, rot=(0, -0.3, -0.35))
        # A throw over one arm.
        sheet([[(cx - 0.42 + 0.5 * i / 5, y, cz + d / 2 - 0.07 + zz) for i in range(6)] for y, zz in ((0.28, -0.09), (0.45, -0.088), (0.585, -0.06), (0.6, 0.0), (0.585, 0.06), (0.4, 0.085), (0.22, 0.09))][::-1], "plaid", "#ffffff", 0.012)
        # A low table: books, a mug of tea, a lantern.
        lx, lz, lw, ld = self.place("low")
        soft(lw, 0.06, ld, lx, 0.38, lz, "wood", "#dcae6c", 0.028, 0, 2)
        for a in (-1, 1):
            for b in (-1, 1):
                rod((lx + a * (lw / 2 - 0.08), 0, lz + b * (ld / 2 - 0.1)), (lx + a * (lw / 2 - 0.1), 0.37, lz + b * (ld / 2 - 0.13)), 0.03, "#dcae6c")
        box(lw - 0.16, 0.025, ld - 0.24, lx, 0.15, lz, "wood", "#dcae6c", 0.01)
        lying(lx - 0.08, 0.41, lz - 0.36, 3, 1, 0.3)
        turned([(0, 0), (0.035, 0), (0.042, 0.02), (0.042, 0.09), (0.037, 0.09), (0.035, 0.02), (0, 0.075)], lx + 0.1, 0.41, lz + 0.02, "smooth", CORAL, 14)
        tube([(lx + 0.14, 0.48, lz + 0.02), (lx + 0.17, 0.47, lz + 0.02), (lx + 0.17, 0.435, lz + 0.02), (lx + 0.14, 0.43, lz + 0.02)], 0.007, CORAL)
        turned([(0, 0), (0.07, 0), (0.07, 0.02), (0.05, 0.03), (0.05, 0.05), (0, 0.05)], lx - 0.06, 0.41, lz + 0.36, "smooth", TEAL, 14)
        turned([(0.0, 0.05), (0.045, 0.05), (0.062, 0.1), (0.055, 0.17), (0.03, 0.2), (0, 0.2)], lx - 0.06, 0.41, lz + 0.36, "smooth", "#ffdc94", 14, glow=0.9)
        turned([(0.035, 0.195), (0.045, 0.2), (0.02, 0.24), (0, 0.245)], lx - 0.06, 0.41, lz + 0.36, "smooth", TEAL, 12)
        for k in range(2):
            lying(lx + 0.05 - k * 0.1, 0.163, lz - 0.2 + k * 0.4, 4 - k, 4 + k, k * 0.5)
        # A tall lamp with a wicker shade behind the sofa's end.
        ax, az = 4.55, 0.06
        turned([(0, 0), (0.15, 0), (0.15, 0.02), (0.03, 0.045), (0, 0.045)], ax, 0, az, "wood", OAK, 16)
        rod((ax, 0.03, az), (ax, 1.45, az), 0.016, OAK)
        turned([(0.2, 0), (0.19, 0.1), (0.14, 0.24), (0.09, 0.27), (0.085, 0.26), (0.13, 0.22), (0.18, 0.09), (0.19, 0.0)], ax, 1.36, az, "wicker", "#e3b877", 18, glow=0.35)
        ball(0.055, ax, 1.44, az, "smooth", "#ffe6ae", glow=1.0)
        # The iron stove, its pipe through the roof, wood in a basket.
        h = self.furniture["heater"]
        x, z = h["x"], h["z"]
        box(1.16, 0.05, 1.1, x + 0.05, 0.02, z, "stone", "#cfc2aa", 0.02, tile=0.9)
        for a in (-1, 1):
            for b in (-1, 1):
                rod((x + a * 0.25, 0.04, z + b * 0.22), (x + a * 0.2, 0.24, z + b * 0.18), 0.028, IRON, "smooth", top=0.035)
        turned([(0, 0), (0.29, 0), (0.33, 0.05), (0.31, 0.12), (0.31, 0.5), (0.34, 0.54), (0.34, 0.58), (0.2, 0.62), (0, 0.62)], x, 0.22, z, "smooth", "#4a4d55", 20)
        turned([(0, 0.0), (0.17, 0.0), (0.17, 0.02), (0.2, 0.03), (0.21, 0.0)], x - 0.305, 0.53, z, "smooth", IRON, 14, rot=(0, 0, math.pi / 2))
        turned([(0.15, 0.012), (0, 0.0125)], x - 0.31, 0.53, z, "smooth", "#ff6a1f", 14, rot=(0, 0, math.pi / 2), glow=1.0)
        rod((x, 0.8, z), (x, self.ceiling(x) + 0.1, z), 0.075, IRON, "smooth", 12, cap=0)
        for y in (1.5, 2.3):
            turned([(0.075, 0), (0.088, 0.01), (0.088, 0.04), (0.075, 0.05)], x, y, z, "smooth", "#5b5e66", 12)
        turned([(0, 0), (0.09, 0), (0.105, 0.05), (0.1, 0.1), (0.05, 0.13), (0, 0.14)], x + 0.06, 0.84, z - 0.1, "smooth", TEAL, 14)
        tube([(x + 0.06, 0.94, z - 0.2), (x + 0.06, 1.06, z - 0.18), (x + 0.06, 1.08, z - 0.1), (x + 0.06, 1.06, z - 0.02), (x + 0.06, 0.94, z)], 0.009, OAK)
        turned([(0, 0), (0.2, 0), (0.25, 0.26), (0.26, 0.3), (0.24, 0.3), (0.19, 0.04), (0, 0.04)], x + 0.28, 0.0, z + 0.86, "wicker", "#cf9c5e", 18)
        for k in range(6):
            a = k * 1.05
            rod((x + 0.28 + 0.1 * math.cos(a), 0.06, z + 0.86 + 0.1 * math.sin(a)), (x + 0.28 + 0.13 * math.cos(a), 0.44 + 0.03 * (k % 3), z + 0.86 + 0.13 * math.sin(a)), 0.05, vary("#a4744a", 0.12), verts=7, cap=0.2)
        # A chest by the door with a record player.
        cx, cz, w, d = self.place("chest")
        soft(w, 0.7, d - 0.04, cx, 0.42, cz, "wood", "#c98a4f", 0.03)
        box(w + 0.06, 0.04, d + 0.02, cx, 0.79, cz - 0.01, "wood", "#dcae6c", 0.015)
        for a in (-1, 1):
            rod((cx + a * (w / 2 - 0.07), 0, cz - d / 2 + 0.08), (cx + a * (w / 2 - 0.09), 0.1, cz - d / 2 + 0.09), 0.026, OAK)
            for y in (0.25, 0.58):
                box(w / 2 - 0.07, 0.27, 0.02, cx + a * w / 4, y, cz - d / 2 + 0.01, "wood", "#d79f61", 0.02)
                ball(0.022, cx + a * w / 4, y, cz - d / 2 - 0.015, "smooth", BRASS)
        box(0.44, 0.1, 0.36, cx - 0.34, 0.86, cz, "wood", OAK, 0.02)
        turned([(0, 0), (0.15, 0), (0.15, 0.012), (0, 0.012)], cx - 0.38, 0.91, cz, "smooth", "#2f2b2a", 20)
        picture("record", 0.29, 0.29, cx - 0.38, 0.925, cz, (-math.pi / 2, 0, 0))
        tube([(cx - 0.18, 0.93, cz + 0.12), (cx - 0.19, 0.95, cz - 0.02), (cx - 0.28, 0.935, cz - 0.08)], 0.008, BRASS)
        for k in range(5):
            box(0.012, 0.3, 0.3, cx + 0.06 + k * 0.02, 0.96, cz, "smooth", [CORAL, TEAL, MUSTARD, "#6a5a9a", WHITE][k], 0.003, 1, rot=(0, 0, 0.12))
        pot(cx + 0.44, 0.81, cz, 0.1, 0.15, SEA)
        plant(cx + 0.44, 0.94, cz, 14, 0.2, 0.26, 0.09, GREENS, 9, 0.75, 0.04)
        # A broad-leaved plant between the window and the desk, another by the deck.
        pot(1.72, 0, -2.55, 0.19, 0.34, "#c9683f")
        plant(1.72, 0.3, -2.55, 13, 0.75, 0.5, 0.26, GREENS, 2, 0.45, 0.06, (0.7, 1.25))
        pot(-4.42, 0, 0.62, 0.17, 0.3, SEA)
        plant(-4.42, 0.26, 0.62, 12, 0.7, 0.42, 0.2, GREENS, 6, 0.4, 0.05, (0.8, 1.3))
        # Pegs by the door: a straw hat, a bag, a scarf; boots and an umbrella.
        box(1.0, 0.1, 0.03, 0.18, 1.62, self.z1 - 0.02, "wood", OAK, 0.015)
        for k in range(3):
            rod((-0.18 + k * 0.36, 1.62, self.z1 - 0.03), (-0.18 + k * 0.36, 1.65, self.z1 - 0.12), 0.014, OAK)
        turned([(0, 0.13), (0.07, 0.125), (0.1, 0.09), (0.105, 0.03), (0.23, 0.0), (0.235, 0.008), (0.11, 0.045)], -0.18, 1.52, self.z1 - 0.06, "wicker", "#eccb83", 18, rot=(-math.pi / 2, 0, 0), tile=0.24)
        turned([(0.107, 0.035), (0.11, 0.036), (0.107, 0.07), (0.1, 0.07)], -0.18, 1.52, self.z1 - 0.06, "cloth", CORAL, 18, rot=(-math.pi / 2, 0, 0))
        soft(0.3, 0.3, 0.1, 0.2, 1.24, self.z1 - 0.09, "cloth", TEAL, 0.05, 0.03)
        tube([(0.08, 1.36, self.z1 - 0.08), (0.12, 1.6, self.z1 - 0.1), (0.2, 1.66, self.z1 - 0.1), (0.28, 1.6, self.z1 - 0.1), (0.32, 1.36, self.z1 - 0.08)], 0.012, OAK)
        cloth_fall([(0.47, 1.64, self.z1 - 0.07), (0.62, 1.64, self.z1 - 0.07)], 0.62, 2, 0.02, "plaid", "#ffffff", 1)
        for k in (0, 1):
            soft(0.11, 0.3, 0.12, 0.32 + k * 0.15, 0.17, self.z1 - 0.16, "smooth", CORAL, 0.04)
            soft(0.115, 0.11, 0.24, 0.32 + k * 0.15, 0.065, self.z1 - 0.22, "smooth", CORAL, 0.045)
        turned([(0, 0), (0.11, 0), (0.12, 0.42), (0.13, 0.44), (0.115, 0.44), (0.1, 0.03), (0, 0.03)], -0.12, 0, self.z1 - 0.2, "paint", SEA, 14)
        rod((-0.12, 0.05, self.z1 - 0.2), (-0.06, 0.82, self.z1 - 0.14), 0.034, MUSTARD, "cloth", top=0.012)
        tube([(-0.06, 0.8, self.z1 - 0.14), (-0.05, 0.93, self.z1 - 0.13), (-0.02, 0.97, self.z1 - 0.13), (0.01, 0.94, self.z1 - 0.13)], 0.012, OAK)

    def window_seat(self):
        cx, cz, w, d = self.place("seat")
        into("in", 1.1)
        box(w, 0.42, d - 0.04, cx, 0.22, cz - 0.02, "wood", "#d39a5c", 0.02)
        for k in range(3):
            box(w / 3 - 0.08, 0.28, 0.025, cx + (k - 1) * w / 3, 0.22, cz + d / 2 - 0.03, "wood", "#dfae70", 0.025)
            ball(0.02, cx + (k - 1) * w / 3, 0.29, cz + d / 2, "smooth", BRASS)
        soft(w - 0.02, 0.12, d + 0.02, cx, 0.5, cz + 0.01, "cloth", "#f0dcae", 0.05, 0.02, 2)
        soft(0.4, 0.36, 0.14, cx - 1.18, 0.72, cz + 0.1, "cloth", CORAL, 0.06, 0.05, 2, rot=(-0.3, 0.5, 0.06))
        soft(0.36, 0.34, 0.13, cx + 1.2, 0.71, cz + 0.09, "quilt", "#ffffff", 0.06, 0.05, 2, rot=(-0.3, -0.45, -0.05), tile=0.75)
        lying(cx + 0.82, 0.565, cz + 0.06, 2, 6, 0.5)
        # The rod of the curtains, over the arch of the window and as wide as they
        # are when drawn aside. They are cloth that moves (static/js/home-cloth.js).
        c = self.m["curtain"]
        rod((-c["half"], c["y"], c["z"]), (c["half"], c["y"], c["z"]), 0.022, OAK)
        for side in (-1, 1):
            turned([(0, -0.03), (0.024, -0.03), (0.03, 0.0), (0.045, 0.03), (0.04, 0.07), (0, 0.085)], side * c["half"], c["y"], c["z"], "wood", OAK, 12, rot=(0, 0, -side * math.pi / 2))
        for x in (-c["half"] + 0.05, 0, c["half"] - 0.05):
            box(0.05, 0.12, 0.02, x, c["y"] - 0.01, self.z0 + 0.01, "wood", OAK, 0.008)
            rod((x, c["y"] - 0.03, self.z0 + 0.01), (x, c["y"] - 0.03, c["z"] + 0.01), 0.014, OAK)

    def desk(self):
        cx, cz, w, d = self.place("desk")
        f = self.furniture["desk"]
        top = 0.955
        into("in", 1.35)
        soft(w, 0.065, d, cx, top - 0.0325, cz, "wood", "#d8a463", 0.026, 0, 2)
        for x in (f["minX"] + 0.09, f["maxX"] - 0.09):
            for z in (f["minZ"] + 0.1, f["maxZ"] - 0.1):
                rod((x, 0, z), (x, top - 0.06, z), 0.032, "#c98b4c", top=0.045)
        box(w - 0.2, 0.12, 0.03, cx, top - 0.13, f["maxZ"] - 0.09, "wood", "#c98b4c", 0.01)
        box(0.62, 0.56, d - 0.34, f["maxX"] - 0.42, 0.6, cz - 0.06, "wood", "#c98b4c", 0.02)
        for k in range(3):
            box(0.55, 0.155, 0.025, f["maxX"] - 0.42, 0.42 + k * 0.18, f["maxZ"] - 0.225, "wood", "#e0b274", 0.02)
            ball(0.02, f["maxX"] - 0.42, 0.42 + k * 0.18, f["maxZ"] - 0.2, "smooth", BRASS)
        # A lamp that leans over the keys, pencils, a radio, volumes, a tiny robot.
        lx, lz = f["maxX"] - 0.22, -3.2
        turned([(0, 0), (0.1, 0), (0.1, 0.02), (0.03, 0.04), (0, 0.04)], lx, top, lz, "smooth", TEAL, 16)
        tube([(lx, top + 0.03, lz), (lx + 0.03, top + 0.3, lz - 0.04), (lx - 0.08, top + 0.56, lz + 0.1)], 0.012, TEAL)
        turned([(0.11, 0), (0.1, 0.05), (0.05, 0.12), (0.025, 0.15), (0, 0.155), (0, 0.13), (0.045, 0.1), (0.095, 0.03), (0.105, 0)], lx - 0.13, top + 0.45, lz + 0.17, "smooth", TEAL, 18, rot=(0.35, 0, -0.45))
        ball(0.04, lx - 0.13, top + 0.48, lz + 0.17, "smooth", "#ffe8b8", glow=0.8)
        turned([(0, 0), (0.045, 0), (0.048, 0.11), (0.043, 0.11), (0.04, 0.01), (0, 0.01)], 4.28, top, -2.52, "smooth", CORAL, 14)
        for k in range(5):
            a = k * 1.3
            rod((4.28, top + 0.02, -2.52), (4.28 + 0.03 * math.cos(a), top + 0.19 + 0.015 * (k % 3), -2.52 + 0.03 * math.sin(a)), 0.005, [MUSTARD, "#4d86a8", "#6f9a4c", CORAL, OAK][k], "smooth", 6)
        lying(2.3, top, -3.02, 5, 2, 0.15)
        lying(4.02, top, -3.32, 3, 7, -0.3)
        books(2.42, top, -3.44, 0.46, "x", 3, height=0.2, depth=0.15)
        # The robot of the lab, as a toy.
        rx, rz = 2.52, -2.86
        soft(0.085, 0.07, 0.07, rx, top + 0.045, rz, "smooth", WHITE, 0.025)
        soft(0.105, 0.075, 0.08, rx, top + 0.125, rz, "smooth", WHITE, 0.03)
        box(0.075, 0.04, 0.006, rx, top + 0.128, rz + 0.04, "smooth", IRON, 0.01)
        for a in (-0.016, 0.016):
            ball(0.008, rx + a, top + 0.13, rz + 0.044, "smooth", "#7fe3ff", glow=0.8)
        # Sheets of a drawing, one half done.
        for k in range(3):
            box(0.21, 0.002, 0.29, 3.98 + 0.02 * k, top + 0.002 + 0.002 * k, -2.52, "paint", "#fbf6e8", 0.0, rot=(0, 0.12 * k - 0.1, 0), tile=3)
        picture("note-b", 0.2, 0.27, 4.02, top + 0.0075, -2.52, (-math.pi / 2, 0.14, 0))
        # Posters over the desk and on the side wall, a chart, a pinned note.
        for name, x, y, a in (("poster-whale", 2.5, 2.04, 0.02), ("poster-light", 3.95, 2.06, -0.015)):
            picture(name, 0.56, 0.78, x, y, self.z0 + 0.012, (0, 0, a), density=1.2)
            for b in (-0.2, 0.2):
                box(0.09, 0.035, 0.002, x + b, y + 0.385, self.z0 + 0.016, "paint", "#f4e6a8", 0.0, rot=(0, 0, a + b))
        picture("poster-comet", 0.62, 0.86, self.x1 - 0.012, 2.0, -2.55, (0, -math.pi / 2, 0.015), density=1.2)
        picture("note-a", 0.14, 0.17, 3.4, 1.98, self.z0 + 0.012, (0, 0, 0.09))
        picture("photo-b", 0.2, 0.16, 3.16, 2.2, self.z0 + 0.012, (0, 0, -0.06))
        # The bookcase: comics on every shelf, a globe on top.
        bx, bz, bw, bd = self.place("bookcase")
        high = 1.5
        for z in (bz - bd / 2 + 0.02, bz + bd / 2 - 0.02):
            box(bw, high, 0.04, bx, high / 2, z, "wood", "#c98b4c", 0.012)
        box(0.02, high - 0.04, bd - 0.04, bx + bw / 2 - 0.02, high / 2, bz, "wood", "#a8703c", 0.004, 1)
        for k, y in enumerate((0.05, 0.42, 0.79, 1.14, 1.49)):
            box(bw, 0.035, bd - 0.02, bx, y, bz, "wood", "#d8a463", 0.01)
            if k == 4:
                break
            full = bd - 0.12
            if k == 2:
                books(bx - 0.02, y + 0.018, bz - 0.2, 0.86, "z", k, facing=-1)
                lying(bx - 0.04, y + 0.018, bz + 0.46, 5, 3, 1.5)
            else:
                books(bx - 0.02, y + 0.018, bz, full, "z", k, facing=-1, height=0.24 if k else 0.27)
        turned([(0, 0), (0.08, 0), (0.08, 0.015), (0.015, 0.03), (0.012, 0.09), (0, 0.09)], bx, high + 0.01, bz - 0.36, "wood", OAK, 14)
        ball(0.12, bx, high + 0.21, bz - 0.36, "paint", "#5aa3b4", detail=3, tile=0.5)
        ball(0.121, bx - 0.02, high + 0.22, bz - 0.35, "leafy", "#a7bd6b", (0.99, 0.6, 0.8), 2, 0.05, 3, tile=0.5)
        lying(bx - 0.02, high + 0.01, bz + 0.02, 4, 5, 1.4)
        pot(bx, high + 0.01, bz + 0.42, 0.09, 0.14)
        plant(bx, high + 0.13, bz + 0.42, 14, 0.12, 0.3, 0.07, GREENS, 8, 0.95, 0.03, (0.2, 0.8))
        # The swivel chair.
        c = self.m["chair"]
        start = len(PIECES)
        for k in range(5):
            a = k * 2 * math.pi / 5
            rod((0, 0.1, 0), (0.27 * math.sin(a), 0.07, 0.27 * math.cos(a)), 0.022, OAK, top=0.016)
            ball(0.032, 0.27 * math.sin(a), 0.032, 0.27 * math.cos(a), "smooth", IRON)
        rod((0, 0.08, 0), (0, 0.5, 0), 0.03, IRON, "smooth", 10)
        soft(0.48, 0.09, 0.46, 0, 0.54, 0, "cloth", MUSTARD, 0.04, 0.02, 2)
        rod((0, 0.5, 0.2), (0, 0.8, 0.27), 0.018, IRON, "smooth")
        soft(0.44, 0.36, 0.07, 0, 0.92, 0.27, "cloth", MUSTARD, 0.035, 0.02, 2, rot=(-0.14, 0, 0))
        self.stand(start, c["x"], 0, c["z"], c["turn"])

    def bedroom(self):
        f = self.furniture["bed"]
        cx, cz, w, d = self.place("bed")
        into("in", 1.05)
        x0, x1 = f["minX"] + 0.03, f["maxX"]
        soft(0.09, 0.98, d - 0.02, x0 + 0.05, 0.5, cz, "wood", "#c98a4f", 0.04, 0, 2)
        soft(0.08, 0.56, d - 0.02, x1 - 0.05, 0.3, cz, "wood", "#c98a4f", 0.036, 0, 2)
        for z in (f["minZ"] + 0.05, f["maxZ"] - 0.06):
            box(w - 0.12, 0.17, 0.05, cx, 0.27, z, "wood", "#c98a4f", 0.02)
            ball(0.055, x0 + 0.05, 1.03, z, "wood", "#c98a4f")
            ball(0.05, x1 - 0.05, 0.62, z, "wood", "#c98a4f")
        soft(w - 0.2, 0.24, d - 0.16, cx, 0.42, cz, "cloth", "#f5ecd8", 0.09, 0.015, 2)
        # The quilt lies over the bed and hangs off its side in soft folds.
        rows, n = [], 14
        for zz, y in ((d / 2 - 0.1, 0.56), (0.35, 0.6), (0.0, 0.615), (-0.35, 0.605), (-d / 2 + 0.12, 0.575), (-d / 2 + 0.03, 0.53), (-d / 2 - 0.02, 0.44), (-d / 2 - 0.045, 0.33), (-d / 2 - 0.05, 0.22)):
            rows.append([(x0 + 0.62 + (w - 0.82) * k / n, y + 0.012 * math.sin(k * 1.3 + zz * 4) + (0.02 * math.sin(k * 1.9) if y < 0.3 else 0), cz + zz + (0.018 * math.sin(k * 2.1) if y < 0.5 else 0)) for k in range(n + 1)])
        sheet(rows, "quilt", "#ffffff", 0.03)
        for z in (cz - 0.36, cz + 0.36):
            soft(0.4, 0.17, 0.6, x0 + 0.33, 0.62, z, "cloth", WHITE, 0.07, 0.05, 2, rot=(0, 0, 0.18))
        # By the bed: a stand, a lamp with a cloth shade, a book left open.
        bx, bz, bw, bd = self.place("nightstand")
        soft(bw, 0.5, bd, bx, 0.27, bz, "wood", "#d39a5c", 0.03)
        box(0.02, 0.17, bd - 0.1, bx + bw / 2 + 0.005, 0.36, bz, "wood", "#e0b274", 0.015)
        ball(0.02, bx + bw / 2 + 0.025, 0.36, bz, "smooth", BRASS)
        turned([(0, 0), (0.06, 0), (0.075, 0.05), (0.05, 0.12), (0.02, 0.16), (0.016, 0.22), (0, 0.22)], bx, 0.52, bz + 0.02, "smooth", SEA, 14)
        turned([(0.15, 0), (0.1, 0.18), (0.095, 0.18), (0.145, 0)], bx, 0.7, bz + 0.02, "cloth", "#ffdf9f", 18, glow=0.8)
        # A shelf of treasures: a model boat, shells in a jar, a lantern.
        z = self.z1 - 0.13
        box(1.3, 0.04, 0.22, -4.0, 2.32, z, "wood", HONEY, 0.012)
        self.sailing(-4.3, 2.34, z, 0.5)
        turned([(0, 0), (0.06, 0), (0.068, 0.02), (0.068, 0.13), (0.05, 0.15), (0.05, 0.17), (0, 0.17)], -3.86, 2.34, z, "smooth", "#bfe0dc", 14)
        lying(-3.58, 2.34, z, 4, 0, 0.1)
        picture("chart", 0.78, 0.52, self.x0 + 0.012, 1.86, 4.72, (0, math.pi / 2, 0.02))
        # Curtains of the window by the bed.
        rod((-3.98, 2.2, self.z1 - 0.1), (-1.82, 2.2, self.z1 - 0.1), 0.015, OAK)
        for a, b in ((-3.92, -3.6), (-2.2, -1.88)):
            cloth_fall([(b, 2.2, self.z1 - 0.1), (a, 2.2, self.z1 - 0.1)], 1.25, 3, 0.03, "cloth", SEA, a)
        # Clogs, a rug and a telescope that watches the sea through the deck door.
        soft(1.2, 0.03, 0.72, -3.5, 0.02, 3.52, "cloth", "#f0dcae", 0.012)
        for k in (0, 1):
            soft(0.24, 0.07, 0.09, -2.86, 0.06, 3.42 + k * 0.13, "cloth", CORAL, 0.03, rot=(0, 0.2 * k, 0))
        tx, tz = -2.0, 5.02
        for k in range(3):
            a = k * 2.094
            rod((tx, 1.0, tz), (tx + 0.28 * math.sin(a), 0, tz + 0.28 * math.cos(a)), 0.02, OAK, top=0.012)
        rod((tx + 0.3, 0.93, tz + 0.12), (tx - 0.32, 1.2, tz - 0.14), 0.035, BRASS, "smooth", 12, top=0.055)
        rod((tx + 0.38, 0.895, tz + 0.155), (tx + 0.28, 0.94, tz + 0.115), 0.026, IRON, "smooth", 12)
        # A paper lantern by the table, lit in the evening.
        lx, y, lz = self.m["lamps"][0][:3]
        rod((lx, y + 0.18, lz), (lx, 2.66, lz), 0.007, IRON, "smooth", 6)
        turned([(0.05, -0.19), (0.13, -0.165), (0.2, -0.09), (0.225, 0), (0.2, 0.09), (0.13, 0.165), (0.05, 0.19)], lx, y, lz, "paint", "#ffeec4", 20, glow=0.75, tile=0.8)
        for h, r in ((-0.19, 0.055), (0.19, 0.055)):
            turned([(0, h - 0.012), (r, h - 0.012), (r, h + 0.012), (0, h + 0.012)], lx, y, lz, "wood", OAK, 14)

    def sailing(self, x, y, z, s=1.0):
        soft(0.34 * s, 0.09 * s, 0.12 * s, x, y + 0.05 * s, z, "smooth", CORAL, 0.03 * s)
        box(0.3 * s, 0.015 * s, 0.1 * s, x, y + 0.1 * s, z, "wood", HONEY, 0.004)
        rod((x, y + 0.1 * s, z), (x, y + 0.5 * s, z), 0.007 * s, OAK, "wood", 6)
        faces([[(x + 0.01 * s, y + 0.14 * s, z), (x + 0.15 * s, y + 0.14 * s, z), (x + 0.01 * s, y + 0.48 * s, z)], [(x + 0.01 * s, y + 0.48 * s, z), (x + 0.15 * s, y + 0.14 * s, z), (x + 0.01 * s, y + 0.14 * s, z)]], "cloth", WHITE, lambda a, b, c: (a, b))

    def everything(self):
        self.shell()
        self.windows_done = False
        self.kitchen(), self.table(), self.window_seat(), self.living(), self.desk(), self.bedroom()
        self.outside()
