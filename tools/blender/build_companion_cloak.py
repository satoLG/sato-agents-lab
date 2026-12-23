"""Model the companion's tattered brown cloak in Blender and export it for the page.

Run from the repository root:
  blender -b --factory-startup --python tools/blender/build_companion_cloak.py [-- --preview]
Writes tools/blender/out/cloak.raw.glb (and, with --preview, a render of the
robot wearing it next to it); `npm run build:companion-cloak` runs this and
compresses the result into static/models/companion/cloak.glb (meshopt).

The cloak is cloth: the page simulates it (static/js/companion-cloak.js), so
this file only gives it its shape when worn, its fabric and how firmly each
vertex holds that shape. Everything is in the robot's own coordinates (x to
the right, y up, z towards the camera, the robot standing at the origin, the
centre of its ball 1.2 m up, see static/js/companion-bot.js).

Three objects:
- cloak-robe: one open-front grid from the tip of the hood to the torn hem.
  The upper rows wrap the ball as a hood with a face opening that frames the
  visor; the rest hangs as a robe that flares to the hem.
- cloak-cape: a short capelet over the shoulders, its own grid.
- cloak-tie: the rope that closes the hood under the visor, with two cords;
  it is rigid and rides on the head.

Each cloth vertex carries _PIN (0..1): how strongly it is pulled back towards
this worn shape at every simulation step (the hood almost rigid, the hem
nearly free). The page builds its springs from the triangles, so the grid can
change here without touching the page.

The fabric is painted by this script: worn wool with a weave, grime and wear
towards the hem, two stitched patches, a turned-back rim around the face and
a hem torn into strips (alpha). A normal map comes from the same height field.
"""
import math
import os
import random
import sys

import bpy  # first: as a Python module, bpy is what makes bmesh importable
import bmesh
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "tools", "blender", "out")
OUT = os.path.join(OUT_DIR, "cloak.raw.glb")
PREVIEW = "--preview" in sys.argv
rng = random.Random(11)

HEAD = Vector((0.0, 1.2, 0.0))  # centre of the ball, robot space
BALL = 0.54
TEX = 1024

# Rows and columns of the cloth grids.
COLUMNS = 37
HOOD_ROWS = 13
ROBE_ROWS = 18  # the neck row is shared with the hood
CAPE_COLUMNS = 33
CAPE_ROWS = 7
COWL_COLUMNS = 33
COWL_ROWS = 4
# Texture atlas: the robe uses the top of the image, the capelet the bottom.
ROBE_V = (0.0, 0.74)
CAPE_V = (0.77, 1.0)


def to_blender(p):
    """Robot space (y up, z towards the camera) to Blender (z up)."""
    return Vector((p[0], -p[2], p[1]))


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


# ---------------------------------------------------------------- shape

def face_gap(phi):
    """The front opening at a hood row: (half angle on the robot's right,
    which is the viewer's right, half angle on its left), in radians.

    As on the concept art the opening is lopsided: the brim droops over the
    top of the visor and its torn right side hangs over part of it."""
    closed = 0.0  # the two edges meet exactly: the page welds them into one
    right = closed if phi < 0.98 else mix(closed, 0.6, smooth(0.98, 1.45, phi))
    left = closed if phi < 0.92 else mix(closed, 1.04, smooth(0.92, 1.32, phi))
    if phi > 2.0:
        right = mix(right, 0.18, smooth(2.0, 2.35, phi))
        left = mix(left, 0.22, smooth(2.0, 2.35, phi))
    return right, left


def hood_point(phi, theta, j=0):
    # A loose, oversized hood with room behind the head; its tip flops over
    # to the robot's right and back, as on the concept art.
    sway = math.sin(theta)  # +1 on the robot's right
    # Slimmer than before; every term fades out at the tip (phi 0), where
    # all the columns meet in one point, so the hood is closed on top.
    rho = 0.61 + (0.05 * max(0.0, -math.cos(theta)) + 0.025 * math.sin(theta * 5 + phi * 3)) * math.sin(phi)
    d = Vector((math.sin(phi) * math.sin(theta), math.cos(phi), math.sin(phi) * math.cos(theta)))
    p = HEAD + d * rho
    tip = 1 - smooth(0.0, 1.05, phi)
    p += Vector((0.26 * tip ** 1.4, 0.12 * tip, -0.1 * tip))
    # The brim droops over the visor, more on the right, where it is torn.
    brim = smooth(0.6, 1.0, phi) * (1 - smooth(1.05, 1.6, phi)) * max(0.0, math.cos(theta))
    p += Vector((0.0, -0.07 - 0.05 * max(0.0, sway), 0.05)) * brim
    return p


def robe_point(t, theta, column_noise):
    y = mix(0.78, 0.16, t)
    # It flares out a little from under the capelet and stops short of the
    # floor, so the robot does not look heavy.
    radius = mix(0.44, 0.7, t ** 0.85)
    # Uneven folds, deeper towards the hem, so it hangs like worn cloth.
    # Pleats: sharp valleys and round ridges, like heavy cloth hanging.
    pleat = 1 - 2 * abs(math.sin(theta * 4.5 + 0.6))
    folds = 0.09 * pleat + 0.05 * math.sin(theta * 11 + 2.1) + 0.03 * math.sin(theta * 17 + 4.0)
    radius *= 1 + folds * smooth(0.05, 1.0, t)
    y += column_noise * smooth(0.75, 1.0, t)
    return Vector((radius * math.sin(theta), y, radius * math.cos(theta)))


def robe_gap(t):
    # Closed all the way down (the page zips the two edges), so nothing of
    # the hollow inside shows: the robot keeps its mystery.
    return 0.0


CAPE_HEM = [random.Random(5).uniform(-0.09, 0.05) for _ in range(64)]


def cape_point(t, theta, j=0):
    # Short and wide, draped over the shoulders, torn into tatters; closed in
    # front (the knot sits on the seam), so no dark line shows down the middle.
    # It hangs lower at the sides, over the shoulders, than in front.
    y = mix(0.78, 0.48, t) + CAPE_HEM[j] * smooth(0.5, 1.0, t) - 0.09 * abs(math.sin(theta)) * t
    radius = mix(0.6, 0.76, t ** 0.8)
    pleat = 1 - 2 * abs(math.sin(theta * 5 + 1.3))
    radius *= 1 + (0.08 * pleat + 0.035 * math.sin(theta * 13 + 0.4)) * t
    return Vector((radius * math.sin(theta), y, radius * math.cos(theta)))


COWL_LUMPS = [random.Random(9).uniform(-1, 1) for _ in range(64)]


def cowl_point(t, theta, j=0):
    """The bunched scarf around the neck: a fat, lumpy roll of cloth."""
    y = mix(0.99, 0.72, t)
    swell = math.sin(math.pi * t)
    radius = 0.5 + 0.13 * swell + 0.05 * t + 0.025 * COWL_LUMPS[j] * swell + 0.02 * math.sin(theta * 9 + t * 4)
    return Vector((radius * math.sin(theta), y - 0.03 * math.sin(theta * 3) * swell, radius * math.cos(theta)))


def grid_mesh(name, rows, columns, point, gap, pin, v_range, uv_wide=1.0):
    """An open-front grid: rows top to bottom, columns around from the front.

    gap(i) is the half angle of the front opening at row i, or a pair (on the
    robot's right, on its left) for a lopsided one."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    verts, pins, where = [], [], {}
    for i in range(rows):
        row = []
        g = gap(i)
        right, left = g if isinstance(g, tuple) else (g, g)
        for j in range(columns):
            u = j / (columns - 1)
            theta = right + u * (2 * math.pi - right - left)
            vert = bm.verts.new(to_blender(point(i, theta, j)))
            where[vert] = (i, j)
            row.append(vert)
            pins.append(pin(i, j))
        verts.append(row)
    bm.verts.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for i in range(rows - 1):
        for j in range(columns - 1):
            quad = [verts[i][j], verts[i][j + 1], verts[i + 1][j + 1], verts[i + 1][j]]
            face = bm.faces.new(list(reversed(quad)))
            for loop in face.loops:
                r, c = where[loop.vert]
                loop[uv_layer].uv = (c / (columns - 1) * uv_wide, 1 - mix(v_range[0], v_range[1], r / (rows - 1)))
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="BEAUTY")
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate()
    attribute = mesh.attributes.new("_PIN", "FLOAT", "POINT")
    attribute.data.foreach_set("value", pins)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    # Make sure the outside normal faces outwards (from the head axis), by
    # majority: the page darkens the inside, so this must be right.
    mesh.update()
    outward = sum(1 if p.normal.dot(p.center - Vector((0, 0, p.center.z))) > 0 else -1 for p in mesh.polygons)
    if outward < 0:
        for p in mesh.polygons:
            p.flip()
    for p in mesh.polygons:
        p.use_smooth = True
    return obj


def build_robe():
    hem_noise = [rng.uniform(-0.14, 0.08) for _ in range(COLUMNS)]
    rim_noise = [rng.uniform(-0.035, 0.035) for _ in range(HOOD_ROWS)]
    rows = HOOD_ROWS + ROBE_ROWS - 1

    def phi_of(i):
        return mix(0.0, 2.35, (i / (HOOD_ROWS - 1)) ** 0.92)

    def gap(i):
        if i < HOOD_ROWS:
            return face_gap(phi_of(i))
        return robe_gap((i - HOOD_ROWS + 1) / (ROBE_ROWS - 1))

    def point(i, theta, j):
        if i < HOOD_ROWS:
            p = hood_point(phi_of(i), theta, j)
            # A ragged face edge: the rim columns wander in and out.
            # Only round the opening: above it the two edges are one seam.
            if (j < 2 or j > COLUMNS - 3) and phi_of(i) > 0.9:
                p += (p - HEAD).normalized() * rim_noise[i]
            return p
        return robe_point((i - HOOD_ROWS + 1) / (ROBE_ROWS - 1), theta, hem_noise[j])

    def pin(i, j):
        rim = j < 2 or j > COLUMNS - 3
        if i < HOOD_ROWS:
            phi = phi_of(i)
            if phi < 0.6:
                return 0.14  # the tip, soft but never folded inside out
            if phi > 2.2:
                return 0.4  # the neck: what the robe hangs from
            return 0.5 if rim and phi > 0.9 and phi < 2.1 else 0.26
        t = (i - HOOD_ROWS + 1) / (ROBE_ROWS - 1)
        # Held at the neck, then nearly free: it hangs on the body and swings.
        return 0.012 * (1 - t) ** 2

    return grid_mesh("cloak-robe", rows, COLUMNS, point, gap, pin, ROBE_V)


def build_cape():
    def point(i, theta, j):
        return cape_point(i / (CAPE_ROWS - 1), theta, j)

    def pin(i, j):
        if i == 0:
            return 1.0
        return 0.012 * (1 - i / (CAPE_ROWS - 1)) ** 2

    return grid_mesh("cloak-cape", CAPE_ROWS, CAPE_COLUMNS, point, lambda i: 0.0, pin, CAPE_V, 0.88)


def build_cowl():
    # Rows of the capelet's untorn top part of the texture.
    return grid_mesh("cloak-cowl", COWL_ROWS, COWL_COLUMNS, lambda i, theta, j: cowl_point(i / (COWL_ROWS - 1), theta, j),
                     lambda i: 0.0, lambda i, j: 0.9, (CAPE_V[0] + 0.01, CAPE_V[0] + 0.09), 0.88)


def rope_path(theta, y, radius):
    return Vector((radius * math.sin(theta), y, radius * math.cos(theta)))


def build_tie(material):
    """The tie: one knot in front of the cowl, a little to the robot's
    left, where it closes the cloak, and two cords hanging from it, each with
    a knot and a frayed tassel. The page carries it with the head."""
    knot_theta = -0.16
    knot = rope_path(knot_theta, 0.85, 0.69)
    paths = []
    # From the knot the rope runs a hand's width to each side along the cowl
    # and disappears into its folds: it holds the two sides of the cloak together.
    for sign in (-1, 1):
        paths.append(([knot, rope_path(knot_theta + sign * 0.11, 0.855, 0.675), rope_path(knot_theta + sign * 0.2, 0.86, 0.6)], 0.014))
    # The two hanging cords.
    side = Vector((math.cos(knot_theta), 0, -math.sin(knot_theta)))
    cords = []
    out = Vector((math.sin(knot_theta), 0, math.cos(knot_theta)))
    for k, (drop, splay) in enumerate([(0.36, -0.035), (0.3, 0.04)]):
        # Down over the cowl and the capelet, so they lie on the cloth.
        cord = [knot + side * splay * f + Vector((0, -drop * f, 0)) + out * (0.06 * math.sin(f * math.pi * 0.8) + 0.2 * f * f) for f in (0, 0.3, 0.6, 1.0)]
        paths.append((cord, 0.016))
        cords.append(cord[-1])
    objects = []
    for k, (path, depth) in enumerate(paths):
        curve = bpy.data.curves.new(f"tie-{k}", "CURVE")
        curve.dimensions = "3D"
        curve.bevel_depth = depth
        curve.bevel_resolution = 1
        curve.resolution_u = 2 if len(path) > 10 else 6
        spline = curve.splines.new("NURBS")
        spline.points.add(len(path) - 1)
        for point, p in zip(spline.points, path):
            b = to_blender(p)
            point.co = (b.x, b.y, b.z, 1.0)
        spline.use_endpoint_u = True
        spline.use_cyclic_u = len(path) > 10
        spline.order_u = min(3, len(path))
        obj = bpy.data.objects.new(f"tie-{k}", curve)
        bpy.context.scene.collection.objects.link(obj)
        objects.append(obj)
    # Frayed tassels: a few thin threads splaying out under each cord.
    for k, end in enumerate(cords):
        for f in range(5):
            a = f / 5 * 2 * math.pi + k
            thread = [end, end + Vector((0.012 * math.cos(a), -0.035, 0.012 * math.sin(a))), end + Vector((0.02 * math.cos(a), -0.06 - 0.01 * (f % 2), 0.02 * math.sin(a)))]
            curve = bpy.data.curves.new(f"thread-{k}-{f}", "CURVE")
            curve.dimensions = "3D"
            curve.bevel_depth = 0.004
            curve.bevel_resolution = 0
            curve.resolution_u = 2
            spline = curve.splines.new("NURBS")
            spline.points.add(2)
            for point, p in zip(spline.points, thread):
                b = to_blender(p)
                point.co = (b.x, b.y, b.z, 1.0)
            spline.use_endpoint_u = True
            spline.order_u = 3
            obj = bpy.data.objects.new(curve.name, curve)
            bpy.context.scene.collection.objects.link(obj)
            objects.append(obj)
    # Knots: the big one, and one above each tassel.
    for centre, radius in [(knot, 0.042), (cords[0], 0.02), (cords[1], 0.02)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=radius, location=to_blender(centre))
        objects.append(bpy.context.active_object)
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    tie = bpy.context.active_object
    tie.name = "cloak-tie"
    tie.data.materials.clear()
    tie.data.materials.append(material)
    for p in tie.data.polygons:
        p.use_smooth = True
    return tie


# ---------------------------------------------------------------- fabric

def noise(shape, scale, seed):
    """Smooth value noise in [0, 1], tiling horizontally."""
    g = np.random.default_rng(seed)
    h, w = shape
    gh, gw = max(2, int(h / scale)), max(2, int(w / scale))
    grid = g.random((gh + 1, gw))
    grid = np.concatenate([grid, grid[:, :1]], axis=1)
    ys = np.linspace(0, gh, h, endpoint=False)
    xs = np.linspace(0, gw, w, endpoint=False)
    y0 = ys.astype(int)
    x0 = xs.astype(int)
    fy = (ys - y0)[:, None]
    fx = (xs - x0)[None, :]
    fy = fy * fy * (3 - 2 * fy)
    fx = fx * fx * (3 - 2 * fx)
    a = grid[y0][:, x0]
    b = grid[y0][:, x0 + 1]
    c = grid[np.minimum(y0 + 1, gh)][:, x0]
    d = grid[np.minimum(y0 + 1, gh)][:, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(shape, scale, seed, octaves=4):
    total, amp, norm = 0, 1.0, 0
    for o in range(octaves):
        total = total + noise(shape, scale / 2 ** o, seed + o) * amp
        norm += amp
        amp *= 0.5
    return total / norm


def paint_fabric():
    h = w = TEX
    yy, xx = np.mgrid[0:h, 0:w]
    v = yy / h  # 0 at the top of the image
    # Weave: a fine twill, 3 px threads.
    weave = 0.5 + 0.25 * np.sin((xx + yy) * 2 * math.pi / 6) + 0.25 * np.sin((xx - yy * 0.5) * 2 * math.pi / 3.2)
    big = fbm((h, w), 160, 3)
    mid = fbm((h, w), 40, 9)
    streak = fbm((h, w // 8), 30, 21)
    streak = np.repeat(streak, 8, axis=1)[:, :w]

    # Where each part's hem sits in the atlas (rows, 0..1 within the image).
    robe_hem = (v - ROBE_V[0]) / (ROBE_V[1] - ROBE_V[0])
    cape_hem = (v - CAPE_V[0]) / (CAPE_V[1] - CAPE_V[0])
    in_robe = v <= ROBE_V[1] + 0.012
    to_hem = np.where(in_robe, robe_hem, np.where(v >= CAPE_V[0] - 0.012, cape_hem, 0))

    base = np.array([0.46, 0.32, 0.2])
    dark = np.array([0.2, 0.13, 0.08])
    light = np.array([0.62, 0.48, 0.33])
    tone = 0.5 + (big - 0.5) * 1.1 + (mid - 0.5) * 0.5 + (streak - 0.5) * 0.5
    grime = np.clip((to_hem - 0.55) / 0.45, 0, 1) ** 1.4 * (0.6 + 0.4 * mid)
    col = base[None, None, :] * (0.78 + 0.45 * tone[..., None])
    col = col * (0.9 + 0.12 * weave[..., None])
    col = col * (1 - grime[..., None] * 0.5) + dark * grime[..., None] * 0.35
    # Worn, sun-bleached patches.
    wear = np.clip((fbm((h, w), 90, 41) - 0.62) * 4, 0, 1)
    col = col * (1 - wear[..., None] * 0.35) + light * wear[..., None] * 0.35
    height = 0.5 + 0.18 * (weave - 0.5) + 0.25 * (mid - 0.5)

    # The face rim: the hood's front edges are a turned-back band.
    hood_rows = (HOOD_ROWS - 1) / (HOOD_ROWS + ROBE_ROWS - 2)
    u = xx / w
    # (Above the opening the two edges are one seam: no band there.)
    opening = in_robe & (robe_hem > 0.15) & (robe_hem < hood_rows)
    rim = opening & ((u < 0.035) | (u > 0.965))
    seam = opening & ((np.abs(u - 0.035) < 0.003) | (np.abs(u - 0.965) < 0.003))
    col[rim] *= 0.82
    height[rim] += 0.2
    height[seam] -= 0.35
    col[seam] *= 0.6
    # A seam down the back of the hood and one at the neck.
    back = in_robe & (robe_hem < hood_rows) & (np.abs(u - 0.5) < 0.002)
    neck = np.abs(robe_hem - hood_rows) < 0.003
    col[back | neck] *= 0.62
    height[back | neck] -= 0.3

    # Hand-sewn seams like the concept: a dark thread line with short
    # crossing stitches, over the hood and down the robe's right side.
    def stitch(points, tick=9):
        for (x0, y0), (x1, y1) in zip(points, points[1:]):
            x0, y0, x1, y1 = x0 * w, y0 * h, x1 * w, y1 * h
            n = int(max(abs(x1 - x0), abs(y1 - y0)))
            dx, dy = (x1 - x0) / max(n, 1), (y1 - y0) / max(n, 1)
            norm = math.hypot(dx, dy) or 1
            px, py = -dy / norm, dx / norm
            for k in range(n):
                x, y = int(x0 + dx * k), int(y0 + dy * k)
                col[max(0, y - 1):y + 1, max(0, x - 1):x + 1] *= 0.55
                height[max(0, y - 1):y + 1, max(0, x - 1):x + 1] -= 0.25
                if k % tick == 0:
                    for e in range(-4, 5):
                        tx, ty = int(x + px * e), int(y + py * e)
                        if 0 <= tx < w and 0 <= ty < h:
                            col[ty, tx] = col[ty, tx] * 0.3 + np.array([0.58, 0.48, 0.34]) * 0.7
                            height[ty, tx] += 0.25
    hv = lambda f: ROBE_V[0] + f * (ROBE_V[1] - ROBE_V[0])  # robe rows, 0 top .. 1 hem
    # On the hood: a patch over the right side and a seam across the top.
    stitch([(0.08, hv(0.05)), (0.2, hv(0.12)), (0.24, hv(0.25)), (0.12, hv(0.31)), (0.08, hv(0.05))])
    stitch([(0.3, hv(0.02)), (0.42, hv(0.09)), (0.48, hv(0.2))])
    stitch([(0.62, hv(0.06)), (0.7, hv(0.16))], tick=7)
    col[int(hv(0.06) * h):int(hv(0.3) * h), int(0.09 * w):int(0.22 * w)] *= 1.08
    # Down the robe's right side, and a patch low on its left.
    stitch([(0.2, hv(0.46)), (0.17, hv(0.62)), (0.19, hv(0.8))])
    stitch([(0.72, hv(0.55)), (0.82, hv(0.56)), (0.83, hv(0.68)), (0.73, hv(0.67)), (0.72, hv(0.55))])
    col[int(hv(0.555) * h):int(hv(0.675) * h), int(0.725 * w):int(0.828 * w)] *= 0.86

    # Two stitched patches, one on the robe, one on the capelet.
    for (u0, v0, pw, ph, shade) in [(0.62, 0.48, 0.07, 0.09, 1.18), (0.3, 0.85, 0.06, 0.06, 0.8)]:
        x0, y0, x1, y1 = int(u0 * w), int(v0 * h), int((u0 + pw) * w), int((v0 + ph) * h)
        col[y0:y1, x0:x1] *= shade
        height[y0:y1, x0:x1] += 0.12
        for x in range(x0, x1, 7):
            for y in (y0, y1 - 1):
                col[max(0, y - 2):y + 2, x:x + 3] = [0.72, 0.62, 0.45]
                height[max(0, y - 2):y + 2, x:x + 3] += 0.2
        for y in range(y0, y1, 7):
            for x in (x0, x1 - 1):
                col[y:y + 3, max(0, x - 2):x + 2] = [0.72, 0.62, 0.45]
                height[y:y + 3, max(0, x - 2):x + 2] += 0.2

    # The torn hem: strips of cloth of different lengths, with ragged
    # notches torn up between them and frayed threads at the tips.
    alpha = np.ones((h, w))
    for (top, bottom) in [ROBE_V, CAPE_V]:
        y_top, y_bottom = int(top * h), int(bottom * h)
        span = y_bottom - y_top
        x = 0
        while x < w:
            strip = rng.randint(12, 36)
            short = rng.uniform(0.0, 0.12) * span  # how much shorter this strip is
            notch = rng.randint(3, 9)
            depth = rng.uniform(0.08, 0.24) * span
            for dx in range(strip + notch):
                if x + dx >= w:
                    break
                if dx < strip:
                    # The strip's end, a little ragged and rounded at its corners.
                    s = dx / strip
                    corner = (1 - min(1, min(s, 1 - s) * 6)) * 0.03 * span
                    cut = short + corner + rng.random() * 3
                else:
                    s = (dx - strip + 0.5) / notch
                    cut = depth * (1 - abs(s - 0.5) * 1.6) + rng.random() * 4
                start = int(y_bottom - cut)
                alpha[max(y_top, start):y_bottom, x + dx] = 0
                frayed = slice(max(y_top, start - 5), max(y_top, start))
                alpha[frayed, x + dx] *= rng.random() > 0.4
            x += strip + notch
        # Holes worn into the lower fabric.
        for _ in range(8 if top == ROBE_V[0] else 2):
            cx = rng.randint(0, w - 1)
            cy = int(y_top + rng.uniform(0.7, 0.86) * span)
            r = rng.randint(3, 7)
            # Ragged, stretched holes rather than round ones.
            wobble = 1 + 0.45 * np.sin(np.arctan2(yy - cy, xx - cx) * 3 + rng.random() * 6)
            d2 = ((xx - cx) / 1.8) ** 2 + (yy - cy) ** 2
            hole = d2 < (r * wobble) ** 2
            ring = (d2 < (r * wobble + 3) ** 2) & ~hole
            alpha[hole] = 0
            col[ring] *= 0.75
        # Small rips all over: short ragged slits along the threads, with a
        # dark frayed border, more of them towards the hem.
        rips = 38 if top == ROBE_V[0] else 12
        for _ in range(rips):
            down = rng.random() ** 0.6  # 0 top .. 1 hem
            cx = rng.randint(0, w - 1)
            # Only where cloth or the dark core is behind: the robe below the
            # neck and the lower capelet, never over the white ball.
            if top == ROBE_V[0]:
                cy = int(y_top + mix(hood_rows + 0.06, 0.86, down) * span)
            else:
                cy = int(y_top + mix(0.5, 0.82, down) * span)
            length = rng.randint(10, 34)
            lean = rng.uniform(-0.35, 0.35)
            for k in range(length):
                y = cy + k
                x = int(cx + lean * k + rng.choice((-1, 0, 0, 1)))
                half = max(1, int(3 * math.sin(math.pi * (k + 0.5) / length) + rng.random() * 1.5))
                xs = slice(max(0, x - half), min(w, x + half))
                if y_top <= y < y_bottom:
                    alpha[y, xs] = 0
                    border = slice(max(0, x - half - 3), min(w, x + half + 3))
                    col[y, border] *= 0.82
                    height[y, border] -= 0.08
    # The hood's torn right brim: ragged bites out of its edge, where it
    # hangs over the visor.
    for k in range(int(hv(0.17) * h), int(hv(0.36) * h), 6):
        bite = rng.randint(0, 16) if rng.random() < 0.7 else 0
        alpha[k:k + 6, :bite] = 0
        col[k:k + 6, bite:bite + 4] *= 0.7
    # Between the two parts the image is unused.
    alpha[int(ROBE_V[1] * h) + 1:int(CAPE_V[0] * h), :] = 0
    # Darker fabric right before a tear.
    edge_dark = np.zeros((h, w))
    for k in range(1, 7):
        shifted = np.roll(alpha, -k, axis=0)
        edge_dark = np.maximum(edge_dark, (1 - shifted) * (1 - k / 7))
    col *= 1 - 0.3 * edge_dark[..., None] * alpha[..., None]

    col = np.clip(col, 0, 1)
    return col, alpha, np.clip(height, 0, 1)


def normal_from_height(height, strength=2.4):
    gy, gx = np.gradient(height)
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(height)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def image(name, rgb, alpha=None, data=False):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=alpha is not None)
    if data:  # before the pixels: changing it afterwards clears them
        img.colorspace_settings.name = "Non-Color"
    a = alpha if alpha is not None else np.ones((h, w))
    pixels = np.dstack([rgb, a])[::-1].astype(np.float32)  # Blender rows go bottom-up
    img.pixels.foreach_set(pixels.ravel())
    img.file_format = "PNG"
    img.pack()
    return img


def cloth_material():
    col, alpha, height = paint_fabric()
    # Byte images take their pixels in their own colour space (sRGB).
    base = image("cloak-fabric", col, alpha)
    normal = image("cloak-fabric-normal", normal_from_height(height), data=True)
    mat = bpy.data.materials.new("cloak-cloth")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = base
    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    nmap = nodes.new("ShaderNodeNormalMap")
    ntex = nodes.new("ShaderNodeTexImage")
    ntex.image = normal
    links.new(ntex.outputs["Color"], nmap.inputs["Color"])
    links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.95
    mat.blend_method = "CLIP" if hasattr(mat, "blend_method") else None
    mat.use_backface_culling = False
    return mat


def rope_material():
    mat = bpy.data.materials.new("cloak-rope")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.42, 0.3, 0.17, 1)
    bsdf.inputs["Roughness"].default_value = 0.9
    return mat


# ---------------------------------------------------------------- preview

def preview(objects):
    """The robot (a white ball, a black visor, two arms) wearing the cloak."""
    scene = bpy.context.scene
    white = bpy.data.materials.new("shell")
    white.use_nodes = True
    white.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.9, 0.91, 0.89, 1)
    white.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.35
    black = bpy.data.materials.new("visor")
    black.use_nodes = True
    black.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.01, 0.012, 0.015, 1)
    black.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.12
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=BALL, location=to_blender(HEAD))
    ball = bpy.context.active_object
    ball.data.materials.append(white)
    bpy.ops.object.shade_smooth()
    # Visor: the front of a slightly larger sphere, like companion-bot.js.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=0.5465 + 0.004, location=to_blender(HEAD))
    visor = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(visor.data)
    gone = []
    for f in bm.faces:
        c = f.calc_center_median()  # mesh space: centred on the ball
        az = math.atan2(c.x, -c.y)
        el = math.asin(max(-1, min(1, c.z / c.length)))
        if abs(az) > 1.1 or abs(el - 0.04) > 0.61:
            gone.append(f)
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(visor.data)
    bm.free()
    visor.data.materials.append(black)
    bpy.ops.object.shade_smooth()
    for side in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.06, location=to_blender((side * 0.38, 0.72, 0.6)))
        arm = bpy.context.active_object
        arm.scale = (1, 1, 2.4)
        arm.rotation_euler = (0, side * 0.5, 0)
        arm.data.materials.append(white)
        bpy.ops.object.shade_smooth()
    # Eyes: two glowing blue rectangles.
    glow = bpy.data.materials.new("led")
    glow.use_nodes = True
    em = glow.node_tree.nodes["Principled BSDF"]
    em.inputs["Emission Color"].default_value = (0.1, 0.5, 1.0, 1)
    em.inputs["Emission Strength"].default_value = 6
    for side in (-1, 1):
        bpy.ops.mesh.primitive_plane_add(size=0.1, location=to_blender((side * 0.13, 1.25, 0.555)))
        eye = bpy.context.active_object
        eye.scale = (0.85, 1, 1.3)
        eye.rotation_euler = (math.pi / 2, 0, side * -0.23)
        eye.data.materials.append(glow)
    # Floor, sky and lights.
    bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0))
    floor = bpy.context.active_object
    fm = bpy.data.materials.new("floor")
    fm.use_nodes = True
    fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.55, 0.45, 0.33, 1)
    floor.data.materials.append(fm)
    world = bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.47, 0.38, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8
    for loc, energy, color in [((-3, 4, 5), 4.0, (1, 0.95, 0.88)), ((4, 1, 2), 1.6, (0.75, 0.85, 1))]:
        light = bpy.data.lights.new("sun", "SUN")
        light.energy = energy
        light.color = color
        obj = bpy.data.objects.new("sun", light)
        scene.collection.objects.link(obj)
        obj.location = to_blender(loc)
        obj.rotation_euler = (Vector((0, 0, 0)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    cam = bpy.data.cameras.new("cam")
    cam.lens = 70
    cam_obj = bpy.data.objects.new("cam", cam)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = to_blender((0.6, 1.25, 5.2))
    cam_obj.rotation_euler = (to_blender((0, 0.95, 0)) - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.device = "CPU"
    scene.render.resolution_x = 720
    scene.render.resolution_y = 900
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = os.path.join(OUT_DIR, "cloak-preview.png")
    bpy.ops.render.render(write_still=True)
    for obj in [ball, visor, floor]:
        obj.hide_render = True


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT_DIR, exist_ok=True)
    cloth = cloth_material()
    robe = build_robe()
    cape = build_cape()
    cowl = build_cowl()
    for obj in (robe, cape, cowl):
        obj.data.materials.append(cloth)
    tie = build_tie(rope_material())
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    for obj in (robe, cape, cowl, tie):
        obj.select_set(True)
    tris = sum(len(o.data.polygons) for o in (robe, cape, cowl)) + sum(len(p.vertices) - 2 for p in tie.data.polygons)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
        export_cameras=False, export_lights=False, export_image_format="WEBP", export_texcoords=True,
        export_normals=True, export_materials="EXPORT", export_attributes=True,
    )
    print(f"cloak.raw.glb: {os.path.getsize(OUT) / 1e3:.0f} kB, {tris} triangles, "
          f"{len(robe.data.vertices) + len(cape.data.vertices) + len(cowl.data.vertices)} cloth vertices")
    if PREVIEW:
        preview([robe, cape, cowl, tie])


main()
