"""Around the house by the sea: the deck, the pergola and its little red car,
the garden, the road up the hill, the stairs to the cove and what the tide and
the children left there. Also the old computer of the desk and the ship that
crosses the horizon. See seaside_house.py.
"""
import math

import bpy  # before bmesh, which it brings along
import bmesh
from mathutils import Matrix, Vector

from seaside_house import BEIGE, BRASS, CLAY, CORAL, CREAM, GREENS, HONEY, IRON, MUSTARD, OAK, SEA, TEAL, WHITE
from seaside_kit import PIECES, P, _cube, add, ball, box, faces, into, leaf, matrix, part, picture, plant, pot, rng, rod, sheet, soft, subdivided, tube, tuft, turned, vary


def computer(crt, pads_z, t):
    """The beige computer of the story game, as it stood in the old bedroom:
    the screen and the two big buttons are drawn by the page."""
    into("in", 2.0)
    dark, shade, coal = "#d3c7a8", "#bfb293", "#34363b"
    cx, sy, face_z = crt["x"], crt["y"], crt["z"] + 0.026
    soft(0.94, 0.125, 0.78, cx, t + 0.0625, -3.01, "smooth", BEIGE, 0.025)
    front = -2.62
    box(0.9, 0.004, 0.006, cx, t + 0.105, front + 0.001, "smooth", shade, 0.001, 1)
    box(0.04, 0.036, 0.012, cx - 0.4, t + 0.055, front + 0.004, "smooth", dark, 0.006)
    box(0.012, 0.006, 0.006, cx - 0.35, t + 0.068, front + 0.002, "smooth", "#7dff9a", 0.002, 1, glow=1.0)
    box(0.012, 0.006, 0.006, cx - 0.35, t + 0.048, front + 0.002, "smooth", "#ffc04a", 0.002, 1, glow=1.0)
    box(0.18, 0.05, 0.006, cx + 0.33, t + 0.058, front + 0.001, "smooth", dark, 0.006)
    box(0.12, 0.008, 0.008, cx + 0.32, t + 0.064, front + 0.003, "smooth", coal, 0.003, 1)
    box(0.022, 0.012, 0.01, cx + 0.39, t + 0.046, front + 0.004, "smooth", shade, 0.003, 1)
    for k in range(6):
        box(0.004, 0.05, 0.004, cx - 0.1 + k * 0.04, t + 0.058, front + 0.001, "smooth", shade, 0.0015, 1)
    box(0.2, 0.015, 0.3, cx, t + 0.132, -3.0, "smooth", dark, 0.007)
    face = soft(0.9, 0.72, 0.24, cx, sy + 0.01, face_z - 0.12, "smooth", BEIGE, 0.05)
    hole = tapered(0.72, 0.555, 0.68, 0.515, 0.04, cx, sy, face_z - 0.015, BEIGE, 0.015)
    cut(face, hole)
    box(0.69, 0.525, 0.004, cx, sy, face_z - 0.0335, "smooth", coal, 0.002, 1)
    chin = sy - 0.3075
    box(0.15, 0.03, 0.004, cx - 0.22, chin, face_z + 0.001, "smooth", coal, 0.006, 1)
    label("SATO-80", 0.02, cx - 0.22, chin - 0.001, face_z + 0.0032, WHITE)
    for kx in (cx + 0.28, cx + 0.33):
        turned([(0, 0), (0.01, 0), (0.008, 0.01), (0, 0.01)], kx, chin, face_z, "smooth", dark, 10, rot=(math.pi / 2, 0, 0))
    box(0.034, 0.02, 0.008, cx + 0.385, chin, face_z + 0.003, "smooth", dark, 0.004)
    box(0.01, 0.006, 0.004, cx + 0.385, chin + 0.022, face_z + 0.002, "smooth", "#7dff9a", 0.002, 1, glow=1.0)
    tapered(0.86, 0.68, 0.52, 0.42, 0.52, cx, sy + 0.005, face_z - 0.48, BEIGE, 0.08, 0.06)
    for k in range(9):
        box(0.05, 0.006, 0.012, cx - 0.2 + k * 0.05, sy + 0.371, face_z - 0.15, "smooth", shade, 0.002, 1)
    soft(0.8, 0.09, 0.3, cx, t + 0.045, pads_z, "smooth", BEIGE, 0.04)
    for px in (cx - 0.19, cx + 0.19):
        turned([(0, 0), (0.145, 0), (0.145, 0.016), (0.137, 0.025), (0, 0.025)], px, t + 0.0875, pads_z, "smooth", dark, 20)
    rod((cx, t + 0.02, pads_z - 0.15), (cx, t + 0.02, front), 0.01, coal, "smooth", 6, cap=0)


def coffee(at, t):
    """The cafezinho: a small cup on its teal saucer, a sugar cube."""
    into("in", 2.4)
    x, z, teal, cream = at["x"], at["z"], "#4fa3a5", "#f3e9d6"
    turned([(0.0, 0.004), (0.045, 0.004), (0.05, 0.0), (0.056, 0.0), (0.06, 0.004), (0.098, 0.012), (0.112, 0.0175), (0.11, 0.02), (0.098, 0.016), (0.06, 0.0095), (0.048, 0.009), (0.0, 0.009)], x, t, z, "smooth", teal, 24)
    y = t + 0.009
    turned([(0.0, 0.0), (0.024, 0.0), (0.028, 0.004), (0.03, 0.008), (0.039, 0.022), (0.046, 0.045), (0.05, 0.066), (0.052, 0.074), (0.0505, 0.0765), (0.048, 0.0745), (0.044, 0.05), (0.036, 0.024), (0.028, 0.013), (0.0, 0.013)], x, y, z, "smooth", cream, 24)
    turned([(0.0455, 0), (0, 0.0005)], x, y + 0.063, z, "smooth", "#6b4228", 24)
    turned([(0.037, 0), (0, 0.0005)], x, y + 0.0634, z, "smooth", "#3a2214", 24)
    a = math.radians(-35)
    c = (x + math.cos(a) * 0.052, y + 0.042, z - math.sin(a) * 0.052)
    tube([(c[0] + math.cos(a) * 0.02 * math.cos(b), c[1] + 0.02 * math.sin(b), c[2] - math.sin(a) * 0.02 * math.cos(b)) for b in (-2.3 + 4.6 * k / 9 for k in range(10))], 0.0055, cream)
    box(0.018, 0.016, 0.018, x + 0.07, y + 0.008, z + 0.035, "smooth", "#fbf7ee", 0.003, rot=(0, 0.4, 0))


def tapered(w0, h0, w1, h1, depth, x, y, z, tint, r=0.05, drop=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(r, 0.2), segments=2, profile=0.5, affect="EDGES", clamp_overlap=True)
    for v in bm.verts:
        t = v.co.y + 0.5
        v.co.x *= w0 + (w1 - w0) * t
        v.co.z = v.co.z * (h0 + (h1 - h0) * t) - drop * t
        v.co.y *= depth
    return add(subdivided(bm, 1), "smooth", tint, matrix(x, y, z))


def cut(o, cutter):
    m = o.modifiers.new("cut", "BOOLEAN")
    m.operation, m.solver, m.object = "DIFFERENCE", "EXACT", cutter
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = me
    PIECES.remove(cutter)
    bpy.data.objects.remove(cutter, do_unlink=True)
    for p in o.data.polygons:
        p.use_smooth = True


def label(text, size, x, y, z, tint):
    curve = bpy.data.curves.new("label", "FONT")
    curve.body, curve.size, curve.resolution_u, curve.align_x, curve.align_y = text, size, 2, "CENTER", "CENTER"
    tmp = bpy.data.objects.new("label", curve)
    bpy.context.scene.collection.objects.link(tmp)
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp, do_unlink=True)
    bm = bmesh.new()
    bm.from_mesh(me)
    add(bm, "smooth", tint, Matrix.Translation(P(x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, "X"))


def posts_along(points, heights, height, tint=WHITE, r=0.045, layer="wood"):
    for (x, z), y in zip(points, heights):
        rod((x, y - 0.25, z), (x, y + height, z), r, tint, layer)


class Garden:
    def __init__(self, m, house):
        self.m, self.house = m, house

    def deck(self):
        d, e = self.m["deck"], self.m["deckDoor"]
        x0, x1, z0, z1 = d["x0"], d["x1"], d["z0"], d["z1"]
        into("out", 1.1)
        n = 17
        for k in range(n):
            z = z0 + (z1 - z0) * (k + 0.5) / n
            box(x1 - x0 - self.house.w, 0.05, (z1 - z0) / n - 0.02, (x0 + x1 - self.house.w) / 2, -0.03, z, "wood", vary("#b98d5f", 0.09), 0.012, density=0.9)
        for a, b, c, e2 in ((x0 + 0.03, x0 + 0.03, z0, z1), (x0, x1 - 0.2, z0 + 0.02, z0 + 0.02), (x0, x1 - 0.2, z1 - 0.02, z1 - 0.02)):
            box(max(0.06, b - a), 0.36, max(0.06, e2 - c), (a + b) / 2, -0.24, (c + e2) / 2, "planks", "#a9784b", 0.02)
        # Railing, open at the steps, with a lamp on two of the posts.
        gate = d["steps"]
        runs = [((x0, z0), (x0, gate - 0.75)), ((x0, gate + 0.75), (x0, z1)), ((x0, z0), (x1 - 0.3, z0)), ((x0, z1), (x1 - 0.3, z1))]
        corners = set()
        for (ax, az), (bx, bz) in runs:
            length = math.hypot(bx - ax, bz - az)
            rod((ax, 0.86, az), (bx, 0.86, bz), 0.038, WHITE)
            rod((ax, 0.16, az), (bx, 0.16, bz), 0.026, WHITE)
            m = max(3, round(length / 0.17))
            for k in range(1, m):
                x, z = ax + (bx - ax) * k / m, az + (bz - az) * k / m
                rod((x, 0.15, z), (x, 0.85, z), 0.017, WHITE, verts=6, cap=0, density=0.7)
            for x, z in {(ax, az), (bx, bz)} - corners:
                corners.add((x, z))
                box(0.11, 1.0, 0.11, x, 0.48, z, "wood", WHITE, 0.025)
                if x > x0 or z not in (z0, z1):
                    ball(0.06, x, 1.02, z, "wood", WHITE)
        for z in (gate - 0.75, gate + 0.75):
            turned([(0, 0), (0.05, 0), (0.062, 0.03), (0.07, 0.13), (0.03, 0.17), (0, 0.17)], x0, 1.06, z, "smooth", "#ffe3a0", 10, glow=0.9)
        for k in range(2):
            box(0.42, 0.07, 1.5, x0 - 0.2 - k * 0.34, -0.09 - k * 0.09, gate, "wood", "#b98d5f", 0.02)
        # Posts that hold a string of lights from the wall.
        for z in (z0, z1):
            rod((x0, 0.97, z), (x0, 2.3, z), 0.045, WHITE)
        for z in (z0, z1):
            pts = [(x0 + (x1 - 0.2 - x0) * t, 2.28 + 0.16 * t - 0.34 * math.sin(math.pi * t), z) for t in (k / 10 for k in range(11))]
            tube(pts, 0.006, IRON, sides=5, density=0.5)
            for p in pts[1:-1]:
                ball(0.036, p[0], p[1] - 0.045, p[2], "smooth", "#ffe0a0", detail=1, glow=1.0)
        # Two low chairs side by side that look at the sea, and in the corner
        # ahead of them a crate to put a glass down on.
        for k, c in enumerate(self.m["deckChairs"]):
            start = len(PIECES)
            for a in (-0.24, 0.24):
                rod((a, 0, 0.26), (a, 0.42, -0.24), 0.02, HONEY)
                rod((a, 0, -0.2), (a, 0.78, 0.36), 0.02, HONEY)
            seat = [[(a, y, z) for a in (-0.22, 0, 0.22)] for y, z in ((0.42, -0.24), (0.31, -0.1), (0.27, 0.05), (0.36, 0.17), (0.56, 0.27), (0.78, 0.37))]
            sheet(seat, "cloth", [CORAL, "#f0dcae"][k], 0.014)
            self.house.stand(start, c["x"], 0, c["z"], c["turn"])
        soft(0.32, 0.3, 0.32, -6.99, 0.15, -0.92, "planks", HONEY, 0.02, 0, 0)
        turned([(0, 0), (0.03, 0), (0.036, 0.09), (0.032, 0.09), (0.028, 0.01), (0, 0.06)], -6.95, 0.3, -0.88, "smooth", "#f2c45f", 12)
        for x, z, r, bloom in ((-5.36, 3.92, 0.15, CORAL), (-6.95, 3.84, 0.2, "#f3c0c8"), (-6.99, 3.3, 0.14, "#f7d36b"), (-5.32, -0.92, 0.14, WHITE)):
            pot(x, 0, z, r, r * 1.6, rng.choice(["#c9683f", SEA, "#d9b27a"]))
            tuft(x, r * 1.6 + r * 0.7, z, r * 1.35, rng.choice(GREENS), int(x * 9), [bloom], 11)

    def carport(self):
        c = self.m["carport"]
        x, z, w, d = c["x"], c["z"], c["width"], c["depth"]
        into("out", 0.9)
        box(w + 0.5, 0.12, d + 0.4, x, -0.17, z + 0.1, "slab", "#c9c2b2", 0.04)
        for a in (-1, 1):
            for b in (-1, 0, 1):
                rod((x + a * w / 2, -0.2, z + b * d / 2), (x + a * w / 2, 2.12, z + b * d / 2), 0.075, OAK)
                rod((x + a * w / 2, 1.75, z + b * d / 2), (x + a * (w / 2 - 0.4), 2.18, z + b * d / 2), 0.045, OAK)
            box(0.14, 0.18, d + 0.7, x + a * w / 2, 2.2, z, "wood", OAK, 0.04)
        for k in range(10):
            zz = z - d / 2 - 0.2 + (d + 0.4) * k / 9
            box(w + 0.8, 0.12, 0.08, x, 2.34, zz, "wood", vary("#b87a47"), 0.03)
        # A climber with bunches of lilac flowers over the beams.
        q = rng
        for k in range(26):
            a, b = q.uniform(-1, 1), q.uniform(-1, 1)
            if abs(a) < 0.35 and abs(b) < 0.7 and k % 3:
                continue
            ball(q.uniform(0.24, 0.42), x + a * w / 2 * 1.08, 2.46 + q.uniform(-0.04, 0.1), z + b * d / 2 * 1.06, "leafy", q.choice(GREENS), (1.15, 0.55, 1.15), 2, 0.12, k, tile=0.6)
        for k in range(26):
            a, b = q.uniform(-1.05, 1.05), q.uniform(-1.05, 1.05)
            n, tone = q.uniform(0.9, 1.35), q.choice(["#b79ad6", "#c9b2e2", "#a990d2"])
            for r, y in ((0.08, 0.0), (0.07, 0.09), (0.052, 0.17), (0.034, 0.235)):
                ball(r * n, x + a * w / 2 + q.uniform(-0.01, 0.01), 2.27 - y * n, z + b * d / 2 + q.uniform(-0.01, 0.01), "leafy", tone, (1, 0.95, 1), 1, 0.1, k, tile=0.3)
        for a, b in ((-1, -1), (1, 1)):
            pts = [(x + a * w / 2 + 0.09 * math.sin(t * 9), -0.1 + 2.4 * t, z + b * d / 2 + 0.09 * math.cos(t * 9)) for t in (k / 16 for k in range(17))]
            tube(pts, 0.028, "#8a6a48", "wood", 6)
            for k in range(5):
                for j in range(3):
                    p = pts[2 + k * 3]
                    turn = k * 1.7 + j * 2.1
                    ball(0.085 - 0.008 * j, p[0] + 0.05 * math.sin(turn), p[1] + 0.07 * (j - 1), p[2] + 0.05 * math.cos(turn), "leafy", GREENS[(k + j) % 4], (1, 0.7, 1), 1, 0.15, k + j, tile=0.4)
        # At the back: crates, a spare wheel, a watering can, a broom.
        zz = z - d / 2 + 0.28
        for k, (dx, dy) in enumerate(((-0.95, 0), (-0.5, 0), (-0.74, 0.36))):
            box(0.42, 0.34, 0.34, x + dx, 0.06 + dy, zz, "planks", vary("#d1a062"), 0.015, rot=(0, 0.08 * k, 0), tile=0.9)
        wheel(x + 1.05, 0.16, zz + 0.02, 0.27, (0.18, math.pi / 2, 0))
        turned([(0, 0), (0.12, 0), (0.13, 0.02), (0.12, 0.2), (0.09, 0.23), (0, 0.23)], x + 0.45, -0.1, zz, "smooth", "#5f9f8d", 14)
        tube([(x + 0.55, 0.0, zz), (x + 0.68, 0.12, zz), (x + 0.75, 0.2, zz)], 0.016, "#5f9f8d")

    def car(self):
        """A bubble of a car, drawn for this place: red, two doors, round lamps,
        a surfboard on its roof."""
        c = self.m["carport"]
        into("out", 1.5)
        start = len(PIECES)
        red, glass = "#d8372c", "#3f6470"
        # Its body is one soft form: sills, bonnet, cabin, tail (z is ahead).
        rings = [(-1.58, 0.36, 0.62, 0.44), (-1.5, 0.27, 0.78, 0.6), (-1.2, 0.22, 0.88, 0.7), (-0.6, 0.2, 0.93, 0.74), (0.2, 0.2, 0.93, 0.74), (0.75, 0.21, 0.9, 0.72), (1.2, 0.24, 0.84, 0.69), (1.46, 0.3, 0.7, 0.6), (1.55, 0.38, 0.6, 0.46)]
        self.loft(rings, "smooth", red)
        cabin = [(-1.42, 0.8, 0.9, 0.52), (-1.28, 0.8, 1.22, 0.6), (-0.95, 0.8, 1.42, 0.63), (-0.4, 0.8, 1.49, 0.64), (0.12, 0.8, 1.45, 0.63), (0.46, 0.8, 1.26, 0.62), (0.76, 0.8, 0.96, 0.6), (0.86, 0.8, 0.85, 0.55)]
        self.loft(cabin, "smooth", red, 0.82)
        # Panes laid on the cabin, a pale stroke across each.
        def pane(points, hair=True):
            sheet(points, "smooth", glass, 0.0)
        g = 0.012
        wind = [[(a * (0.5 - 0.02 * k), 0.93 + 0.115 * k + 0.02, 0.8 - 0.105 * k + 0.05 - 0.045 * (a * a)) for a in (-1, -0.5, 0, 0.5, 1)] for k in range(5)]
        sheet(wind[::-1], "smooth", glass, 0.01)
        back = [[(a * (0.47 - 0.015 * k), 0.95 + 0.1 * k, -1.42 + 0.055 * k * (1 + 0.25 * k) - 0.015 + 0.05 * (a * a)) for a in (1, 0.5, 0, -0.5, -1)] for k in range(4)]
        sheet(back[::-1], "smooth", glass, 0.01)
        for s in (-1, 1):
            for z0, z1, t0, t1 in ((-0.28, 0.5, 1.33, 1.24), (-1.1, -0.36, 1.27, 1.33)):
                rows = [[(s * (0.655 - 0.035 * k * k * 0.25), 0.9 + (t0 + (t1 - t0) * i / 4 - 0.9) * k / 3, z0 + (z1 - z0) * i / 4 - (0.07 * k if i == 4 and z1 > 0 else 0) + (0.05 * k if i == 0 and z0 < -1 else 0)) for i in range(5)] for k in range(4)]
                sheet(rows if s > 0 else rows[::-1], "smooth", glass, 0.01)
            box(0.012, 0.36, 0.008, s * 0.745, 0.56, 0.56, "smooth", "#a82620", 0.002, 1)
            box(0.012, 0.36, 0.008, s * 0.747, 0.56, -0.32, "smooth", "#a82620", 0.002, 1)
            box(0.03, 0.025, 0.13, s * 0.755, 0.72, -0.18, "smooth", "#e9e4d6", 0.01)
            soft(0.12, 0.1, 0.05, s * 0.79, 0.95, 0.62, "smooth", red, 0.03)
            rod((s * 0.66, 0.9, 0.6), (s * 0.75, 0.94, 0.62), 0.012, "#e9e4d6", "smooth", 6)
            # Lamps in chrome rings, amber and red ones beside them.
            turned([(0, 0.05), (0.08, 0.04), (0.115, 0.0), (0.12, -0.05)], s * 0.45, 0.62, 1.49, "smooth", "#fff3cf", 16, rot=(math.pi / 2, 0, 0), glow=0.25)
            turned([(0.115, 0.0), (0.135, 0.01), (0.145, -0.02), (0.14, -0.08)], s * 0.45, 0.62, 1.495, "smooth", "#e9e4d6", 16, rot=(math.pi / 2, 0, 0))
            soft(0.12, 0.05, 0.05, s * 0.5, 0.43, 1.52, "smooth", "#f0a030", 0.02)
            soft(0.1, 0.13, 0.05, s * 0.5, 0.62, -1.55, "smooth", "#a8231d", 0.02)
            for z in (-0.95, 0.93):
                wheel(s * 0.66, 0.24, z, 0.25, (0, math.pi / 2 * s, 0))
                arch = [(s * 0.735, 0.24 + 0.31 * math.sin(a), z + 0.33 * math.cos(a)) for a in (math.pi * k / 10 for k in range(11))]
                tube(arch, 0.035, "#c42f26", sides=6)
        for z, w in ((1.56, 0.62), (-1.6, 0.62)):
            tube([(-w, 0.34, z - 0.18 * (1 if z > 0 else -1)), (-w * 0.8, 0.34, z), (0, 0.34, z + 0.05 * (1 if z > 0 else -1)), (w * 0.8, 0.34, z), (w, 0.34, z - 0.18 * (1 if z > 0 else -1))], 0.045, "#e9e4d6", sides=8)
        # A smile of a grille, the plate.
        tube([(-0.2, 0.57, 1.545), (-0.1, 0.535, 1.565), (0, 0.525, 1.57), (0.1, 0.535, 1.565), (0.2, 0.57, 1.545)], 0.018, "#e9e4d6")
        for z, y, turn in ((1.632, 0.38, 0), (-1.668, 0.38, math.pi)):
            box(0.36, 0.145, 0.012, 0, y, z, "smooth", WHITE, 0.004)
            picture("plate", 0.34, 0.13, 0, y, z + (0.009 if turn == 0 else -0.009), (0, turn, 0))
        # Rack and board.
        for z in (-0.78, 0.0):
            rod((-0.56, 1.52, z), (0.56, 1.52, z), 0.018, IRON, "smooth", 6)
            for s in (-1, 1):
                rod((s * 0.52, 1.36, z), (s * 0.52, 1.53, z), 0.016, IRON, "smooth", 6)
        rows = []
        for k in range(13):
            t = k / 12
            half = 0.235 * math.sin(math.pi * min(0.995, 0.03 + t * 0.95)) ** 0.55
            rows.append([(0.05 + a * half, 1.585 + 0.09 * max(0, t - 0.72) ** 1.2 * 3 - 0.012 * a * a, -1.35 + 2.15 * t) for a in (-1, -0.5, 0, 0.5, 1)])
        sheet(rows[::-1], "smooth", "#f6e3b4", 0.035)
        stripe = [[(0.05 + a * 0.025, r[2][1] + 0.022, r[2][2]) for a in (-1, 1)] for r in rows]
        sheet(stripe[::-1], "smooth", TEAL, 0.0)
        self.house.stand(start, c["x"], -0.11, c["z"], 0)

    def loft(self, rings, layer, tint, narrow=1.0):
        """A hull through rounded sections: (z, low, high, half width)."""
        n, grid = 20, []
        for z, low, high, half in rings:
            row = []
            for k in range(n + 1):
                a = 2 * math.pi * k / n
                ca, sa = math.cos(a), math.sin(a)
                px, py = math.copysign(abs(ca) ** 0.55, ca), math.copysign(abs(sa) ** 0.62, sa)
                lift = (py + 1) / 2
                row.append((half * px * (1 - (1 - narrow) * lift - 0.06 * lift), low + (high - low) * lift, z))
            grid.append(row)
        sheet(grid, layer, tint)
        for row, flip in ((grid[0], False), (grid[-1], True)):
            c = tuple(sum(p[i] for p in row[:-1]) / n for i in range(3))
            c = (c[0], c[1], c[2] + (0.05 if flip else -0.05))
            tris = [[c, row[k + 1], row[k]] if not flip else [c, row[k], row[k + 1]] for k in range(n)]
            faces(tris, layer, tint, lambda x, y, z: (x, y))

    def front_garden(self):
        ground = self.m["ground_at"]
        into("out", 0.8)
        # Flat stones from the door to the road and round to the deck: their
        # outlines come from the map, so that nothing else stands on them.
        for stone in self.m["stones"]:
            x, z = stone["x"], stone["z"]
            level = max(ground(*p) for p in stone["ring"])
            # The outline with its corners cut, drawn in towards the top so that
            # the edge is worn round.
            ring = stone["ring"]
            ring = [(p[0] * (1 - t) + q[0] * t - x, p[1] * (1 - t) + q[1] * t - z) for p, q in zip(ring, ring[1:] + ring[:1]) for t in (0.25, 0.75)]
            bm = bmesh.new()
            loops = []
            for inward, up in ((0, 0), (0, 0.128), (0.014, 0.149), (0.042, 0.16)):
                loops.append([bm.verts.new((px * (1 - inward / math.hypot(px, pz)), -pz * (1 - inward / math.hypot(px, pz)), up)) for px, pz in ring])
            for low, high in zip(loops, loops[1:]):
                for k in range(len(ring)):
                    n = (k + 1) % len(ring)
                    bm.faces.new((low[k], low[n], high[n], high[k]))
            top = bm.faces.new(loops[-1])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            if top.normal.z < 0:
                bmesh.ops.reverse_faces(bm, faces=bm.faces)
            add(bm, "slab", vary("#ddd2bd", 0.08), matrix(x, level - 0.125, z))
        # The fence along the front of the garden, white and a little crooked.
        fence = self.m["fence"]
        for run in fence:
            for (x, z), (x2, z2) in zip(run, run[1:]):
                y, y2 = ground(x, z), ground(x2, z2)
                for h in (0.24, 0.52):
                    rod((x, y + h, z), (x2, y2 + h, z2), 0.022, WHITE, verts=6, cap=0)
                yaw = math.atan2(x2 - x, z2 - z)
                m = max(1, round(math.hypot(x2 - x, z2 - z) / 0.17))
                for k in range(m):
                    t = (k + 0.5) / m
                    h = 0.72 + rng.uniform(-0.03, 0.03)
                    box(0.032, h, 0.1, x + (x2 - x) * t, y + (y2 - y) * t + h / 2 - 0.02, z + (z2 - z) * t, "wood", vary(WHITE, 0.03), 0.012, 1, rot=(rng.uniform(-0.04, 0.04), yaw, 0), density=0.75)
        for x, z in self.m["gate"]:
            y = ground(x, z)
            box(0.26, 0.95, 0.26, x, y + 0.42, z, "stone", "#dccfb4", 0.04, tile=0.9)
            box(0.34, 0.08, 0.34, x, y + 0.92, z, "slab", "#d8cdb6", 0.03)
        for gx, gz in self.m["gate"]:
            y = ground(gx, gz) + 0.96
            turned([(0, 0), (0.06, 0), (0.07, 0.03), (0.13, 0.1), (0.14, 0.17), (0.09, 0.26), (0, 0.29)], gx, y, gz, "smooth", "#fff0c4", 16, glow=0.9)
        self.mailbox()
        # A line to dry the washing on; the washing itself is cloth that moves
        # (static/js/home-cloth.js).
        a, b = self.m["line"]
        ya, yb = ground(*a), ground(*b)
        for (x, z), y in ((a, ya), (b, yb)):
            rod((x, y - 0.2, z), (x, y + 1.75, z), 0.04, OAK)
            rod((x, y + 1.66, z - 0.3), (x, y + 1.66, z + 0.3), 0.025, OAK)
        pt = lambda t: (a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t + 1.68 - 0.16 * math.sin(math.pi * t), a[1] + (b[1] - a[1]) * t)
        tube([pt(k / 8) for k in range(9)], 0.007, "#d8cdb6", sides=5)
        # Pots by the door.
        z = self.house.z1 + self.house.w
        for x, dz, r, bloom in ((0.02, 0.42, 0.2, [CORAL, "#f7d36b"]), (-0.36, 0.34, 0.13, ["#f3b3b0"]), (3.75, 0.4, 0.19, [WHITE, "#b79ad6"])):
            pot(x, ground(x, z + dz) + 0.02, z + dz, r, r * 1.7, "#c9683f")
            tuft(x, ground(x, z + dz) + r * 2.5, z + dz, r * 1.4, rng.choice(GREENS), int(x * 7), bloom, 12)
        # Blooming bushes along the walls and the fence.
        for k, (x, z, r, tones) in enumerate(self.m["blooms"]):
            tuft(x, ground(x, z) + r * 0.55, z, r, GREENS[k % 4], k + 3, tones, 20)

    def mailbox(self):
        """A round-topped box on its own post: a door that falls open, a red flag
        and a letter inside, each a part of its own that the page moves."""
        m = self.m["mailbox"]
        x, z = m["x"], m["z"]
        y = self.m["ground_at"](x, z)
        start, w, wall, deep, n = len(PIECES), 0.17, 0.17, 0.27, 10
        into("out", 1.6)
        box(0.1, m["height"] + 0.3, 0.1, 0, m["height"] / 2 - 0.15, 0, "wood", WHITE, 0.02)
        box(0.07, 0.07, 0.4, 0, m["height"] - 0.06, 0.02, "wood", WHITE, 0.015)
        rod((0, m["height"] - 0.36, 0.05), (0, m["height"] - 0.08, 0.2), 0.024, WHITE)
        box(0.37, 0.04, 0.58, 0, m["height"], 0, "wood", OAK, 0.012)
        base = m["height"] + 0.02
        arch = lambda r: [(r, base), *[(r * math.cos(a), base + wall + r * math.sin(a)) for a in (math.pi * k / n for k in range(n + 1))], (-r, base)]
        sheet([[(px, py, zz) for zz in (-deep, 0, deep)] for px, py in arch(w)], "smooth", TEAL, 0.012)
        edge = [(px, py, deep) for px, py in arch(w - 0.006)]
        tube(edge, 0.011, "#f3e9d6", "smooth", 6)
        tube([(px, py, -deep) for px, py in arch(w - 0.006)], 0.011, "#f3e9d6", "smooth", 6)
        shape = arch(w - 0.008)
        faces([[(px, py, -deep) for px, py in shape[::-1]]], "smooth", TEAL, lambda a, b, c: (a, b))
        faces([[(px, py, -deep + 0.006) for px, py in shape]], "smooth", "#3f7f80", lambda a, b, c: (a, b))
        # An envelope painted on both sides.
        for s in (-1, 1):
            box(0.006, 0.13, 0.2, s * (w + 0.002), base + 0.1, -0.03, "smooth", WHITE, 0.002, 1)
            tube([(s * (w + 0.007), base + 0.16, -0.125), (s * (w + 0.007), base + 0.1, -0.03), (s * (w + 0.007), base + 0.16, 0.065)], 0.005, CORAL, "smooth", 5)
        # The door, hinged along its foot, with a knob.
        part("mail-flap")
        lid = arch(w - 0.002)
        for at, order in ((deep + 0.03, 1), (deep + 0.012, -1)):
            faces([[(px, py, at) for px, py in (lid[::-1] if order < 0 else lid)]], "smooth", "#4fa3a5" if order > 0 else "#3f7f80", lambda a, b, c: (a, b))
        rim = [[(px, py, at) for at in (deep + 0.012, deep + 0.03)] for px, py in [*lid, lid[0]]]
        sheet(rim, "smooth", TEAL, 0.004)
        box(0.17, 0.1, 0.006, 0, base + 0.15, deep + 0.032, "smooth", WHITE, 0.002, 1)
        tube([(-0.078, base + 0.193, deep + 0.037), (0, base + 0.145, deep + 0.037), (0.078, base + 0.193, deep + 0.037)], 0.005, CORAL, "smooth", 5)
        ball(0.02, 0, base + 0.29, deep + 0.045, "smooth", BRASS)
        # The flag, lying along the side until there is something to fetch.
        part("mail-flag")
        fx, fy, fz = w + 0.022, base + 0.17, 0.1
        turned([(0, -0.012), (0.02, -0.012), (0.02, 0.012), (0, 0.014)], fx, fy, fz, "smooth", BRASS, 10, rot=(0, 0, math.pi / 2))
        box(0.01, 0.024, 0.24, fx, fy, fz - 0.12, "smooth", CORAL, 0.003, 1)
        box(0.012, 0.09, 0.1, fx, fy + 0.03, fz - 0.21, "smooth", CORAL, 0.003, 1)
        part()
        self.house.stand(start, x, y, z, m["turn"])
        start = len(PIECES)
        into("loose", 1.0)
        part("mail-letter")
        box(0.2, 0.012, 0.28, 0, base + 0.05, 0.04, "smooth", "#fffaf0", 0.003, 1)
        tube([(-0.09, base + 0.058, 0.17), (0, base + 0.058, 0.08), (0.09, base + 0.058, 0.17)], 0.004, "#d9b98f", "smooth", 4)
        turned([(0, 0), (0.022, 0), (0.02, 0.006), (0, 0.007)], 0, base + 0.057, 0.085, "smooth", CORAL, 10)
        part()
        into("out", 0.8)
        self.house.stand(start, x, y, z, m["turn"])

    def road(self):
        ground = self.m["ground_at"]
        pts = self.m["road"]
        # The road itself is painted on the ground (static/js/home-seaside.js): a
        # sheet laid over it would let the ground through wherever it is uneven.
        mouth = self.m["tunnel"]
        frames = []
        for i, (x, y, z, s) in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
            dx, dz = b[0] - a[0], b[2] - a[2]
            n = math.hypot(dx, dz)
            frames.append((x, y, z, dz / n, -dx / n, s))
        into("out", 0.6)
        # Kerb stones and, on the seaward bends, a low rail on round posts.
        for i, (x, y, z, nx, nz, s) in enumerate(frames):
            if s < 9 or z > mouth["z"] - 0.4:
                continue
            for a in (-1, 1):
                kx, kz = x + nx * a * 1.86, z + nz * a * 1.86
                if i % 2 == 0 and min(math.dist((kx, kz), (p[0], p[2])) for p in self.m["walk"]) > 1.05:
                    box(0.2, 0.2, 0.92, x + nx * a * 1.86, y + 0.02, z + nz * a * 1.86, "slab", vary("#cfc6b3", 0.07), 0.04, rot=(0, math.atan2(-nz, nx), 0), density=0.8)
        rail = self.m["rail"]
        for i, p in enumerate(rail):
            if i % 2 == 0:
                y = min(p["y"], ground(p["x"], p["z"]))
                rod((p["x"], y - 0.3, p["z"]), (p["x"], p["y"] + 0.62, p["z"]), 0.07, WHITE, "paint")
        tube([(p["x"], p["y"] + 0.5, p["z"]) for p in rail], 0.045, WHITE, "wood", 7)
        ball(0.075, rail[0]["x"], rail[0]["y"] + 0.62, rail[0]["z"], "paint", WHITE)
        # Poles that carry a wire up to the house.
        poles = [(x + nx * 2.7, y, z + nz * 2.7) for x, y, z, nx, nz, s in frames if min(abs(s - k) for k in (12, 24, 36)) < 0.55][::1]
        kept = []
        for p in poles:
            if not kept or math.dist(p, kept[-1]) > 6:
                kept.append(p)
        tops = [(self.house.x1 - 0.6, 3.9, self.house.z1 + 0.86)]
        for x, y, z in kept:
            g = ground(x, z)
            rod((x, g - 0.4, z), (x, g + 5.2, z), 0.1, "#8d7257", top=0.075)
            rod((x - 0.55, g + 4.8, z), (x + 0.55, g + 4.8, z), 0.045, "#8d7257")
            for a in (-0.45, 0.45):
                turned([(0, 0), (0.035, 0), (0.045, 0.05), (0.02, 0.09), (0, 0.1)], x + a, g + 4.84, z, "smooth", WHITE, 8)
            tops.append((x, g + 4.92, z))
        for a, b in zip(tops, tops[1:]):
            for off in ((-0.45, 0.45) if a is not tops[0] else (0,)):
                tube([(a[0] + (b[0] - a[0]) * t + off, a[1] + (b[1] - a[1]) * t - 0.7 * math.sin(math.pi * t), a[2] + (b[2] - a[2]) * t) for t in (k / 12 for k in range(13))], 0.011, IRON, sides=4, density=0.3)

    def tunnel(self):
        """Where the road goes into the mountain: a wall of stone with an arch, a
        lamp over it, and two old wooden doors, shut."""
        t = self.m["tunnel"]
        c, n, yaw = math.cos(t["yaw"]), math.sin(t["yaw"]), t["yaw"]
        at = lambda a, h, k: (t["x"] + a * c + k * n, t["y"] + h, t["z"] - a * n + k * c)
        half, spring, top = t["half"], t["height"] - 1.9, t["height"]
        corner = math.atan((5.75 - spring) / 4.9 * half / (top - spring))
        turns = sorted([math.pi * j / 18 for j in range(19)] + [corner, math.pi - corner])
        arch = [(-half, 0.0), (-half, spring * 0.5)] + [(-half * math.cos(q), spring + (top - spring) * math.sin(q)) for q in turns] + [(half, spring * 0.5), (half, 0.0)]
        into("out", 0.6)
        # The wall, from the arch out to its own edge.
        wide, high = 4.9, 5.75
        def edge(a, h):
            k = min(wide / max(1e-6, abs(a)), (high - spring) / max(1e-6, h - spring) if h > spring else 1e9)
            return (a * k, spring + (h - spring) * k if h > spring else h)
        front, back = 0.12, 0.75
        rows = []
        for a, h in arch:
            ea, eh = edge(a, h)
            rows.append([at(a, h - (0.4 if h == 0 else 0), back + 0.8), at(a, h - (0.4 if h == 0 else 0), front)] + [at(a + (ea - a) * q, (h + (eh - h) * q) - (0.4 if h == 0 else 0), front) for q in (0.5, 1.0)] + [at(ea, eh - (0.4 if h == 0 else 0), back + 0.8)])
        sheet(rows, "stone", "#cfc2a6", 0.0, tile=2.2)
        box(2 * wide + 0.5, 0.3, 1.3, *at(0, high + 0.08, 0.6), "slab", "#d9cdb5", 0.06, rot=(0, yaw, 0))
        for side in (-1, 1):
            box(0.75, high + 0.5, 0.6, *at(side * (wide - 0.1), high / 2 - 0.3, 0.12), "stone", "#d3c6ab", 0.06, rot=(0, yaw, 0), tile=1.6)
            box(0.95, 0.24, 0.8, *at(side * (wide - 0.1), high + 0.3, 0.14), "slab", "#ddd2bb", 0.05, rot=(0, yaw, 0))
            ball(0.3, *at(side * (wide - 0.1), high + 0.68, 0.14), "slab", "#ddd2bb")
        # The stones of the arch.
        count = 15
        for j in range(count):
            a0 = math.pi * (j + 0.5) / count
            a, h = -math.cos(a0) * (half + 0.27), spring + math.sin(a0) * (top - spring + 0.27)
            key = j == count // 2
            tilt = math.atan2(-math.cos(a0) * (top - spring), math.sin(a0) * half)
            box(0.56 if not key else 0.62, 0.62 if not key else 0.86, 0.36 if not key else 0.5, *at(a, h, front - 0.06), "slab", vary("#d8ccb2", 0.07), 0.05, rot=(0, yaw, -tilt), density=0.8)
        for side in (-1, 1):
            for j in range(3):
                box(0.6, spring / 3 - 0.03, 0.36, *at(side * (half + 0.27), spring * (j + 0.5) / 3, front - 0.06), "slab", vary("#d8ccb2", 0.07), 0.05, rot=(0, yaw, 0), density=0.8)
        # The sill, and the doors: planks cut to the arch, straps and a bar.
        box(2 * half + 0.1, 0.3, 2.2, *at(0, -0.13, 0.9), "slab", "#a9a294", 0.03, rot=(0, yaw, 0), tile=3.2)
        deep, m = t["shut"], 14
        for j in range(m):
            a = -half + (j + 0.5) * 2 * half / m
            h = spring + (top - spring) * math.sqrt(max(0.0, 1 - (max(0.0, abs(a) - half / m) / half) ** 2)) + 0.02
            box(2 * half / m - 0.025, h, 0.09, *at(a, h / 2, deep), "wood", vary("#8a5f42", 0.1), 0.012, 1, rot=(0, yaw, 0))
        for side in (-1, 1):
            for h in (0.75, spring + 0.35):
                box(half - 0.35, 0.1, 0.05, *at(side * (half / 2 + 0.08), h, deep - 0.065), "smooth", IRON, 0.012, 1, rot=(0, yaw, 0))
            turned([(0, 0), (0.05, 0), (0.05, 0.03), (0, 0.04)], *at(side * 0.16, 1.35, deep - 0.05), "smooth", IRON, 10, rot=(-math.pi / 2, yaw, 0))
        box(1.5, 0.16, 0.1, *at(0, 1.12, deep - 0.13), "wood", "#a37750", 0.02, 1, rot=(0, yaw, 0.03))
        # A lamp on an iron arm, over the key of the arch.
        tube([at(0, top + 1.25, 0.1), at(0, top + 1.32, -0.3), at(0, top + 1.2, -0.55)], 0.03, IRON, sides=6)
        lx, ly, lz = at(0, top + 0.86, -0.55)
        turned([(0, 0), (0.1, 0.02), (0.13, 0.12), (0.1, 0.24), (0, 0.27)], lx, ly, lz, "smooth", "#fff0c4", 14, glow=0.9)
        turned([(0.0, 0.36), (0.05, 0.35), (0.24, 0.24), (0.25, 0.22), (0.05, 0.3), (0, 0.3)], lx, ly, lz, "smooth", IRON, 16)

    def stairs(self):
        ground = self.m["ground_at"]
        pts = self.m["path"]
        into("out", 0.85)
        last, k = -1, 0
        for i, (x, y, z, s) in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
            dx, dz = b[0] - a[0], b[2] - a[2]
            n = math.hypot(dx, dz)
            yaw = math.atan2(dx, dz)
            if s > 1.3 and s - last >= 0.46 and s < pts[-1][3] - 1.2:
                last = s
                w = 1.5 + 0.12 * math.sin(k * 2.3)
                box(w, 0.17, 0.44, x + 0.03 * math.sin(k * 1.7), y + 0.02, z, "slab", vary("#d6c9ae", 0.09), 0.05, rot=(0, yaw + 0.05 * math.sin(k * 1.9), 0.012 * math.sin(k)))
                k += 1
        # The rope keeps to the side of the sea all the way: were it to change
        # sides, it would cross the steps.
        posts = [(x, ground(x, z), z) for x, z in self.m["rope"]]
        for x, y, z in posts:
            rod((x, y - 0.7, z), (x, y + 0.78, z), 0.05, "#a9825a")
            ball(0.055, x, y + 0.8, z, "wood", "#a9825a")
        for a, b in zip(posts, posts[1:]):
            tube([(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.68 - 0.13 * math.sin(math.pi * t), a[2] + (b[2] - a[2]) * t) for t in (j / 7 for j in range(8))], 0.022, "#d9c08c", "cloth", 6)

    def cove(self):
        ground = self.m["ground_at"]
        b = self.m["boat"]
        into("out", 1.0)
        start = len(PIECES)
        rowing(0, 0, 0)
        self.house.stand(start, b["x"], ground(b["x"], b["z"]) + 0.02, b["z"], b["turn"])
        for o in PIECES[start:]:
            pass
        # Driftwood, a bucket and spade, shells, starfish, a parasol with a towel.
        x, z = -10.2, -17.4
        y = ground(x, z)
        tube([(x - 1.0, y + 0.06, z + 0.3), (x - 0.4, y + 0.13, z + 0.05), (x + 0.3, y + 0.11, z - 0.05), (x + 0.95, y + 0.22, z - 0.32)], 0.1, "#c9b69a", "wood", 9, taper=0.045)
        tube([(x + 0.05, y + 0.13, z), (x + 0.2, y + 0.3, z + 0.22), (x + 0.24, y + 0.42, z + 0.42)], 0.045, "#c9b69a", "wood", 7, taper=0.015)
        x, z = -15.4, -18.9
        y = ground(x, z)
        turned([(0, 0), (0.09, 0), (0.12, 0.2), (0.13, 0.2), (0.115, 0.2), (0.085, 0.02), (0, 0.02)], x, y, z, "smooth", TEAL, 14)
        tube([(x - 0.12, y + 0.19, z), (x - 0.08, y + 0.32, z), (x + 0.08, y + 0.32, z), (x + 0.12, y + 0.19, z)], 0.007, WHITE)
        rod((x + 0.3, y + 0.03, z + 0.1), (x + 0.55, y + 0.06, z + 0.2), 0.014, MUSTARD, "smooth", 6)
        soft(0.1, 0.02, 0.13, x + 0.62, y + 0.05, z + 0.23, "smooth", CORAL, 0.008)
        for k, h in enumerate((0.2, 0.13, 0.16)):
            turned([(0, 0), (0.13, 0), (0.1, h * 0.7), (0.06, h), (0, h)], x - 0.45 + 0.17 * k, y - 0.01, z + 0.45 + 0.13 * (k % 2), "paint", "#e2c890", 12)
        x, z = -11.7, -19.3
        y = ground(x, z)
        rod((x, y - 0.2, z), (x + 0.16, y + 1.75, z + 0.05), 0.024, WHITE)
        for k in range(10):
            a0, a1 = 2 * math.pi * k / 10, 2 * math.pi * (k + 1) / 10
            cone = lambda a, r, h: (x + 0.16 + r * math.sin(a), y + 1.78 - h, z + 0.05 + r * math.cos(a))
            rows = [[cone(a0 + (a1 - a0) * j / 2, r, h + 0.03 * math.sin(math.pi * j / 2) * r) for j in range(3)] for r, h in ((0.02, 0.0), (0.4, 0.09), (0.75, 0.25), (0.98, 0.44))]
            sheet(rows, "cloth", [CORAL, WHITE][k % 2], 0.012)
        ball(0.035, x + 0.16, y + 1.81, z + 0.05, "wood", WHITE)
        sheet([[(x - 0.75 + 0.95 * i / 4, ground(x - 0.75 + 0.95 * i / 4, z + 0.75 - 1.7 * j / 6) + 0.025 + 0.006 * math.sin(i * 2 + j), z + 0.75 - 1.7 * j / 6) for i in range(5)] for j in range(7)], "plaid", "#ffffff", 0.0)
        q = rng
        for k in range(34):
            x, z = -13.5 + q.uniform(-6, 6), -17.6 + q.uniform(-4.5, 4)
            y = ground(x, z)
            if not 0.12 < y + 6.6 < 1.3:
                continue
            if k % 5 == 0:
                turn = q.uniform(0, 6)
                star = []
                for j in range(10):
                    r = 0.11 if j % 2 == 0 else 0.045
                    a = turn + j * math.pi / 5
                    star.append((x + r * math.sin(a), y + 0.012, z + r * math.cos(a)))
                faces([[(x, y + 0.045, z), star[j], star[(j + 1) % 10]] for j in range(10)], "paint", "#e88a4f", lambda a, b, c: (a, c), tile=0.4)
            else:
                s = q.uniform(0.035, 0.07)
                turned([(0, 0), (s, 0.0), (s * 0.9, s * 0.35), (s * 0.4, s * 0.62), (0, s * 0.66)], x, y, z, "paint", q.choice(["#f6e4d2", "#efc3ae", "#f8f1e4", "#d9b7a0"]), 9, wave=lambda a, h, s=s: s * 0.09 * math.cos(a * 7), rot=(q.uniform(-0.3, 0.3), 0, q.uniform(-0.3, 0.3)), tile=0.3)

    def everything(self):
        self.deck(), self.carport(), self.car(), self.front_garden(), self.road(), self.tunnel(), self.stairs(), self.cove()


def wheel(x, y, z, r, rot):
    """A fat little tyre with a cream hub; it faces +z before it is turned."""
    m = lambda profile, tint: turned(profile, x, y, z, "smooth", tint, 20, rot=(rot[0] + math.pi / 2, 0, 0)) if False else None
    turn = matrix(0, 0, 0, rot)
    for profile, tint in (([(r * 0.62, -0.09), (r * 0.9, -0.1), (r, -0.06), (r, 0.06), (r * 0.9, 0.1), (r * 0.62, 0.09)], "#3b3a3d"),
                          ([(0, -0.05), (r * 0.64, -0.06), (r * 0.64, 0.075), (r * 0.5, 0.085), (r * 0.44, 0.06), (r * 0.2, 0.075), (r * 0.14, 0.1), (0, 0.105)], "#efe4c6")):
        o = turned(profile, 0, 0, 0, "smooth", tint, 20, rot=(math.pi / 2, 0, 0))
        o.data.transform(Matrix.Translation(P(x, y, z)) @ turn)


def rowing(x, y, z):
    """A small clinker boat, white over coral, with its oars laid across."""
    n, rows, inner = 14, [], []
    for i in range(n + 1):
        t = i / n
        half = 0.56 * math.sin(math.pi * min(0.86, 0.12 + 0.74 * (1 - t) if t > 0.0 else 0.86)) ** 0.7 if t < 1 else 0.02
        half = 0.56 * (1 - max(0, (t - 0.45) / 0.55) ** 2.2) * (0.8 + 0.2 * min(1, t / 0.3))
        sheer, keel, zz = 0.5 + 0.2 * abs(t - 0.4) ** 1.6 * 1.6, 0.02 + 0.22 * max(0, t - 0.6) ** 2 * 3, -1.35 + 2.75 * t
        row = []
        for k in range(13):
            a = -math.pi / 2 * 1.0 + math.pi * k / 12
            w = math.copysign(abs(math.sin(a)) ** 0.75, math.sin(a))
            row.append((half * w, keel + (sheer - keel) * (1 - math.cos(a)) ** 0.95 if abs(a) < 1.57 else sheer, zz))
        rows.append(row)
    sheet(rows[::-1], "planks", "#fbf4e4", 0.035, tile=1.1)
    for side in (0, -1):
        tube([r[side] for r in rows], 0.035, CORAL, "wood", 7)
    tube([rows[k][6] for k in range(n + 1)], 0.03, CORAL, "wood", 6)
    r = rows[0]
    faces([[(0, 0.3, r[0][2] + 0.01), r[k + 1], r[k]] for k in range(12)], "planks", CORAL, lambda a, b, c: (b, a))
    faces([[(0, 0.3, r[0][2] + 0.03), r[k], r[k + 1]] for k in range(12)], "planks", CORAL, lambda a, b, c: (b, a))
    for t in (0.22, 0.48, 0.72):
        zz = -1.35 + 2.75 * t
        half = 0.52 * (1 - max(0, (t - 0.45) / 0.55) ** 2.2) * (0.8 + 0.2 * min(1, t / 0.3))
        box(half * 1.9, 0.035, 0.22, 0, 0.36, zz, "wood", HONEY, 0.012)
    for s in (-1, 1):
        rod((s * 0.12, 0.44, -1.0), (s * 0.3, 0.5, 0.85), 0.02, HONEY)
        soft(0.13, 0.02, 0.42, s * 0.32, 0.51, 1.0, "wood", HONEY, 0.008, rot=(0.0, -s * 0.1, 0))


def ship():
    """A small coaster for the horizon: seen from the side, bow to -x."""
    into("ship", 1.0)
    n, rows = 16, []
    for i in range(n + 1):
        t = i / n
        half = 1.35 * min(1, (t / 0.16) ** 0.6 if t > 0 else 0.02) * (1 - 0.15 * max(0, t - 0.85) / 0.15)
        deck = 1.5 + 0.9 * max(0, 1 - t / 0.22) ** 1.5 + 0.35 * max(0, t - 0.7)
        rows.append([(-8 + 16 * t - 0.5 * (1 - v) * max(0, 1 - t / 0.2) * -1.0, -0.8 + (deck + 0.8) * v, half * (0.55 + 0.45 * v) * s) for s, v in ((-1, 1), (-1, 0.45), (-1, 0.0), (1, 0.0), (1, 0.45), (1, 1))])
    sheet(rows, "smooth", "#2e6f86")
    faces([[rows[i][0], rows[i][5], rows[i + 1][5], rows[i + 1][0]] for i in range(n)], "smooth", "#cf8f5a", lambda x, y, z: (x, z))
    faces([rows[-1][::-1]], "smooth", "#2e6f86", lambda x, y, z: (z, y))
    for v, tint, y in ((0, "#c9462f", 0.12),):
        for s in (0, 5):
            pts = [(r[s][0], 0.02, r[s][2] * 0.86) for r in rows]
            tube(pts, 0.16, tint, sides=6)
    for s in (0, 5):
        tube([r[s] for r in rows], 0.07, WHITE, sides=6)
    box(3.0, 1.5, 2.0, 5.3, 2.5, 0, "smooth", WHITE, 0.15)
    box(2.2, 1.1, 1.8, 5.1, 3.7, 0, "smooth", WHITE, 0.15)
    box(2.24, 0.42, 1.84, 5.06, 3.85, 0, "smooth", "#3f6470", 0.05)
    turned([(0, 0), (0.42, 0), (0.38, 1.3), (0, 1.3)], 6.2, 4.1, 0, "smooth", MUSTARD, 14)
    turned([(0.4, 0.95), (0.42, 0.95), (0.4, 1.32), (0, 1.34)], 6.2, 4.1, 0, "smooth", IRON, 14)
    for x, h in ((-5.2, 3.6), (0.6, 4.4)):
        rod((x, 1.4, 0), (x, 1.4 + h, 0), 0.09, "#f0dfb8", "smooth")
        rod((x, 2.1, 0), (x + 2.3, 1.0 + h, 0), 0.06, "#f0dfb8", "smooth")
    for k, tint in enumerate((CORAL, SEA, MUSTARD, "#f0dfb8", SEA)):
        box(1.15, 0.8, 1.5, -3.6 + k * 1.35 + (0.5 if k > 2 else 0), 2.0, 0, "smooth", tint, 0.06)
    box(1.15, 0.8, 1.5, -2.9, 2.8, 0, "smooth", CORAL, 0.06)
