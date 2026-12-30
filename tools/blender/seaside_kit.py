"""Shapes for the house by the sea: rounded boxes, turned pieces, cushions,
draped cloth, leaves. Every piece is an object that knows its painted surface
(seaside_textures.LAYERS, or `art` for a picture), its colour and the light map
it goes to. Points are the page's: x right, y up, z towards the road.
"""
import math
import random

import bpy  # before bmesh, which it brings along
import bmesh
import numpy as np
from mathutils import Matrix, Vector

from seaside_textures import ART, FRAMES, LAYERS

# Metres that one repeat of each surface covers.
TILE = {"paint": 2.4, "planks": 1.6, "wood": 0.9, "tiles": 0.62, "roof": 1.35, "cloth": 0.8, "plaid": 0.8, "quilt": 1.3, "rug": 1.0, "stone": 1.5,
        "paper": 1.2, "wicker": 0.42, "leafy": 0.8, "smooth": 1.0, "slab": 2.2, "art": 1.0}
PIECES = []
PARTS = [""]
STATE = {"map": "in", "density": 1.0, "part": 0}
rng = random.Random(11)


def P(x, y, z):
    return Vector((x, -z, y))


def lin(hex_color):
    c = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def vary(hex_color, amount=0.05):
    f = 1 + rng.uniform(-amount, amount)
    return "#" + "".join(f"{max(0, min(255, int(int(hex_color[i:i + 2], 16) * f))):02x}" for i in (1, 3, 5))


def into(light_map, density=1.0):
    """The pieces that follow go to this light map (`in` the house, `out` of
    it), with this many texels a metre next to the others."""
    STATE["map"], STATE["density"] = light_map, density


def part(name=""):
    """The pieces that follow belong to something that moves in the page
    (home-props.js): they are lit where they stand here, at rest, and get a mesh
    of their own. No name: what stands still."""
    if name not in PARTS:
        PARTS.append(name)
    STATE["part"] = PARTS.index(name)


def matrix(x, y, z, rot=(0, 0, 0)):
    """Turned around x, then y, then z (three.js signs), then moved."""
    rx, ry, rz = rot
    return Matrix.Translation(P(x, y, z)) @ Matrix.Rotation(ry, 4, "Z") @ Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(-rz, 4, "Y")


def add(bm, layer, tint, at=None, uv="box", turn=False, tile=None, density=1.0, glow=0.0):
    """Finish a mesh drawn around its own origin (Blender axes): project its
    surface, then stand it at `at` (a matrix)."""
    me = bpy.data.meshes.new(layer)
    if uv != "own":
        uvl = bm.loops.layers.uv.get("UV") or bm.loops.layers.uv.new("UV")
        size = tile or TILE[layer]
        off = (rng.random(), rng.random())
        bm.normal_update()
        if uv == "fit":
            co = [v.co for v in bm.verts]
            lo = [min(c[i] for c in co) for i in range(3)]
            ext = [max(1e-6, max(c[i] for c in co) - lo[i]) for i in range(3)]
        for f in bm.faces:
            n = [abs(a) for a in f.normal]
            drop = n.index(max(n))
            a, b = [(1, 2), (0, 2), (0, 1)][drop]
            for loop in f.loops:
                c = loop.vert.co
                if uv == "fit":
                    u, v = (c[a] - lo[a]) / ext[a], (c[b] - lo[b]) / ext[b]
                else:
                    u, v = c[a] / size + off[0], c[b] / size + off[1]
                loop[uvl].uv = (v, u) if turn else (u, v)
    bm.to_mesh(me)
    bm.free()
    if at is not None:
        me.transform(at)
    o = bpy.data.objects.new(layer, me)
    bpy.context.scene.collection.objects.link(o)
    o["layer"], o["tint"], o["map"], o["density"], o["glow"] = layer, tint, STATE["map"], STATE["density"] * density, glow
    o["part"] = STATE["part"]
    for p in me.polygons:
        p.use_smooth = True
    PIECES.append(o)
    return o


def _cube(w, h, d):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((w, d, h)), verts=bm.verts)
    return bm


def box(w, h, d, x, y, z, layer="wood", tint="#c98b52", r=None, seg=2, rot=(0, 0, 0), **kw):
    """A box with rounded edges: w along x, h up, d along z, centred."""
    bm = _cube(w, h, d)
    r = min(0.03, 0.3 * min(w, h, d)) if r is None else min(r, 0.49 * min(w, h, d))
    if min(w, h, d) < 0.055:
        seg = 1
    if r > 0.0008:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    long = max(range(2), key=lambda i: (w, d)[i])
    kw.setdefault("turn", layer in ("wood", "planks") and h > max(w, d))
    if layer in ("wood", "planks") and long == 1 and h < d:
        kw["turn"] = True
    return add(bm, layer, tint, matrix(x, y, z, rot), **kw)


def subdivided(bm, level):
    me = bpy.data.meshes.new("tmp")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("tmp", me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new("s", "SUBSURF")
    m.levels = m.render_levels = level
    done = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    out = bmesh.new()
    out.from_mesh(done)
    bpy.data.meshes.remove(done)
    return out


def thinned(bm, ratio):
    """The same shape with fewer triangles."""
    me = bpy.data.meshes.new("tmp")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("tmp", me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio, m.use_symmetry = ratio, False
    done = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    out = bmesh.new()
    out.from_mesh(done)
    bpy.data.meshes.remove(done)
    return out


def soft(w, h, d, x, y, z, layer="cloth", tint="#ffffff", r=0.08, puff=0.0, level=1, rot=(0, 0, 0), bend=None, **kw):
    """A cushion: a box gone round, its middle swollen by `puff`."""
    bm = _cube(w, h, d)
    r = min(r, 0.42 * min(w, h, d))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=2, profile=0.5, affect="EDGES", clamp_overlap=True)
    if puff or bend:
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.3 * max(w, d, h)], cuts=3, use_grid_fill=True)
    bm = subdivided(bm, level)
    for v in bm.verts:
        a, b, c = v.co.x / (w / 2), v.co.y / (d / 2), v.co.z / (h / 2)
        thin = min(range(3), key=lambda i: (w, d, h)[i])
        f = [max(0, 1 - t * t) for i, t in enumerate((a, b, c)) if i != thin]
        v.co[thin] += puff * f[0] * f[1] * (1 if v.co[thin] > 0 else -1)
        if bend:
            bend(v.co)
    if len(bm.faces) > 60:
        bm = thinned(bm, 0.3)
    return add(bm, layer, tint, matrix(x, y, z, rot), **kw)


def turned(profile, x, y, z, layer="smooth", tint="#ffffff", segs=20, rot=(0, 0, 0), wave=None, **kw):
    """A turned piece (pot, cup, lamp) from its (radius, height) profile."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UV")
    rings = []
    for r, h in profile:
        rings.append([bm.verts.new(((r + (wave(a, h) if wave else 0)) * math.cos(a), (r + (wave(a, h) if wave else 0)) * math.sin(a), h))
                      for a in (2 * math.pi * k / segs for k in range(segs))] if r > 1e-5 else [bm.verts.new((0, 0, h))])
    size, run, widest = kw.pop("tile", None) or TILE[layer], 0.0, max(r for r, _ in profile)
    around = max(1, round(2 * math.pi * widest / size)) if layer != "smooth" else 2 * math.pi * widest / size
    for (p, q), (a, b) in zip(zip(profile, profile[1:]), zip(rings, rings[1:])):
        step = math.hypot(q[0] - p[0], q[1] - p[1])
        for k in range(segs if len(a) + len(b) > 2 else 0):
            n = (k + 1) % segs
            ring = [(a[k % len(a)], k, run), (a[n % len(a)], k + 1, run), (b[n % len(b)], k + 1, run + step), (b[k % len(b)], k, run + step)]
            if len(a) == 1:
                ring = [ring[0], ring[2], ring[3]]
            elif len(b) == 1:
                ring = [ring[0], ring[1], ring[2]]
            f = bm.faces.new([v for v, _, _ in ring])
            for loop, (_, i, s) in zip(f.loops, ring):
                loop[uvl].uv = (i / segs * around, s / size)
        run += step
    # Drawn from its foot up, a profile faces out; from its top down, in.
    if sum((p[0] + q[0]) ** 2 * (q[1] - p[1]) for p, q in zip(profile, profile[1:])) < -1e-9:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return add(bm, layer, tint, matrix(x, y, z, rot), uv="own", **kw)


def rod(a, b, r, tint="#8a5a38", layer="wood", verts=8, top=None, cap=0.5, **kw):
    """A round bar from a to b, its ends a little rounded."""
    a, b = P(*a), P(*b)
    n = (b - a).length
    t = r if top is None else top
    c = min(r * cap, n * 0.4)
    profile = [(0, 0), (r * 0.7, 0.0), (r, c), (t, n - c), (t * 0.7, n), (0, n)] if cap else [(r, 0), (t, n)]
    o = turned(profile, 0, 0, 0, layer, tint, verts, **kw)
    o.data.transform(Matrix.Translation(a) @ Vector((0, 0, 1)).rotation_difference((b - a).normalized()).to_matrix().to_4x4())
    if layer in ("wood", "planks"):  # the grain runs along it
        for loop in o.data.uv_layers["UV"].data:
            loop.uv = (loop.uv[1], loop.uv[0])
    return o


def tube(points, r, tint="#8a5a38", layer="smooth", sides=7, taper=None, **kw):
    """A bent bar through points."""
    pts = [P(*p) for p in points]
    bm, rings = bmesh.new(), []
    s = None  # carried along the bar, so that it never twists
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        s = (s - d * s.dot(d) if s else d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.95 else Vector((1, 0, 0)))).normalized()
        t = s.cross(d)
        w = r if taper is None else r + (taper - r) * i / (len(pts) - 1)
        rings.append([bm.verts.new(p + (s * math.cos(a) + t * math.sin(a)) * w) for a in (2 * math.pi * k / sides for k in range(sides))])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    bm.faces.new(rings[0][::-1]), bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return add(bm, layer, tint, **kw)


def ball(r, x, y, z, layer="smooth", tint="#ffffff", scale=(1, 1, 1), detail=2, lumps=0.0, seed=0, rot=(0, 0, 0), **kw):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=r)
    for v in bm.verts:
        n = v.co.normalized()
        if lumps:
            v.co *= 1 + lumps * (math.sin(n.x * 5 + seed) * math.sin(n.y * 5 + seed * 2.1) + 0.6 * math.sin(n.z * 8 + seed * 1.3) * math.sin(n.x * 9 - seed))
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[2], v.co.z * scale[1]))
    return add(bm, layer, tint, matrix(x, y, z, rot), **kw)


def sheet(grid, layer, tint, thick=0.0, uv=None, flip=False, **kw):
    """A surface from rows of points (the page's). `uv(i, j)` in repeats, from
    0 to 1 across the sheet when not given with uv='span'."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UV")
    rows = [[bm.verts.new(P(*p)) for p in row] for row in grid]
    n, m = len(rows), len(rows[0])
    size = kw.pop("tile", None) or TILE[layer]
    if uv is None:
        us = np.concatenate([[0], np.cumsum([(rows[0][j + 1].co - rows[0][j].co).length for j in range(m - 1)])]) / size
        vs = np.concatenate([[0], np.cumsum([(rows[i + 1][0].co - rows[i][0].co).length for i in range(n - 1)])]) / size
        uv = lambda i, j: (us[j], vs[i])
    elif uv == "span":
        uv = lambda i, j: (j / (m - 1), i / (n - 1))
    for i in range(n - 1):
        for j in range(m - 1):
            f = bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
            for loop, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[uvl].uv = uv(a, b)
    if thick:
        bm.normal_update()
        made = bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=thick)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    elif not flip:  # one-sided: seen from where the rows run down and the points to the right
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return add(bm, layer, tint, uv="own", **kw)


def faces(polygons, layer, tint, project, **kw):
    """Flat polygons of the page's points; `project(x, y, z)` gives metres on
    the surface."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UV")
    size = kw.pop("tile", None) or TILE[layer]
    for poly in polygons:
        f = bm.faces.new([bm.verts.new(P(*p)) for p in poly])
        for loop, p in zip(f.loops, poly):
            u, v = project(*p)
            loop[uvl].uv = (u / size, v / size)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    return add(bm, layer, tint, uv="own", **kw)


def picture(name, w, h, x, y, z, rot=(0, 0, 0), crop=(0, 1), depth=0.0, tint="#ffffff", **kw):
    """A flat picture from the art sheet, facing +z before it is turned."""
    fx, fy, fw, fh = FRAMES[name]
    u0, u1 = (fx + 1.5 + (fw - 3) * crop[0]) / ART, (fx + 1.5 + (fw - 3) * crop[1]) / ART
    v0, v1 = 1 - (fy + fh - 1.5) / ART, 1 - (fy + 1.5) / ART
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UV")
    f = bm.faces.new([bm.verts.new((a * w / 2, -depth, b * h / 2)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for loop, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
        loop[uvl].uv = uv
    return add(bm, "art", tint, matrix(x, y, z, rot), uv="own", **kw)


def cloth_fall(points, drop, folds, depth, layer, tint, seed=0, rows=7, gather=None, thick=0.012, **kw):
    """Cloth hanging from a line of points: folds deepen towards the hem.
    `gather(t)` pulls it together, 1 is open, at t from the top to the hem."""
    pts = [Vector(p) for p in points]
    n, grid = max(8, folds * 6), []
    length = sum((b - a).length for a, b in zip(pts, pts[1:]))
    for i in range(rows + 1):
        t, row = i / rows, []
        for j in range(n + 1):
            s = j / n
            k = s * (len(pts) - 1)
            a = pts[min(int(k), len(pts) - 1)]
            b = pts[min(int(k) + 1, len(pts) - 1)]
            p = a.lerp(b, k - int(k))
            d = (pts[-1] - pts[0]).normalized()
            if gather:
                mid = pts[0].lerp(pts[-1], 0.5 if gather(t)[1] == 0 else (0 if gather(t)[1] < 0 else 1))
                p = mid.lerp(p, gather(t)[0])
            out = Vector((d.z, 0, -d.x)) * depth * (0.55 + 0.45 * t) * math.sin(s * folds * 2 * math.pi + seed + 0.5 * math.sin(t * 3 + s * 9))
            row.append(tuple(p + out - Vector((0, drop * t, 0))))
        grid.append(row)
    return sheet(grid, layer, tint, thick, uv=lambda i, j: (j / n * length * 1.5 / TILE[layer], i / rows * drop / TILE[layer]), **kw)


def leaf(base, yaw, pitch, length, width, tint, droop=0.3, segs=4, **kw):
    """One broad leaf, folded along its rib and seen from both sides."""
    rows = []
    for i in range(segs + 1):
        t = i / segs
        half = width / 2 * math.sin(math.pi * min(0.97, 0.06 + t * 0.94)) ** 0.8
        r, h = t * length * math.cos(pitch) , t * length * math.sin(pitch) - droop * length * t * t
        c = (base[0] + math.sin(yaw) * r, base[1] + h, base[2] + math.cos(yaw) * r)
        rows.append([(c[0] + math.cos(yaw) * half * s, c[1] + abs(s) * half * 0.35, c[2] - math.sin(yaw) * half * s) for s in (-1, 0, 1)])
    return sheet(rows, "smooth", tint, 0.006, **kw)


def plant(x, y, z, count, height, length, width, tints, seed, droop=0.35, spread=0.05, pitch=(0.3, 1.1)):
    r = random.Random(seed)
    for k in range(count):
        t = (k + 0.5) / count
        yaw = k * 2.4 + r.uniform(-0.3, 0.3)
        base = (x + math.sin(yaw) * spread, y + height * t * 0.7, z + math.cos(yaw) * spread)
        leaf(base, yaw, r.uniform(*pitch) * (0.6 + 0.6 * t), length * (1 - 0.3 * t) * r.uniform(0.8, 1.1), width * (1 - 0.25 * t), r.choice(tints), droop, density=0.7)


def pot(x, y, z, r, h, tint="#c9683f"):
    turned([(0, 0), (r * 0.68, 0), (r * 0.74, h * 0.04), (r * 0.94, h * 0.78), (r * 1.07, h * 0.8), (r * 1.08, h * 0.97), (r * 0.98, h), (r * 0.9, h * 0.9), (0, h * 0.88)], x, y, z, "paint", tint, 16, tile=0.8)


def tuft(x, y, z, r, tint="#7fa646", seed=0, blooms=None, count=9, squash=0.8):
    """A round, leafy cushion of a plant, with a few flowers on it."""
    ball(r, x, y, z, "leafy", tint, (1, squash, 1), 3 if r > 0.3 else 2, 0.1, seed, tile=0.55)
    if blooms:
        q = random.Random(seed)
        for k in range(count):
            a, e = k * 2.4 + q.random(), q.uniform(0.15, 1.35)
            n = (math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))
            s = r * q.uniform(0.16, 0.24) if r > 0.2 else r * 0.3
            ball(s, x + n[0] * r * 0.98, y + n[1] * r * squash, z + n[2] * r * 0.98, "leafy", q.choice(blooms), (1, 0.75, 1), 1, 0.12, k, tile=0.3)


def books(x, y, z, width, along="x", seed=0, name=None, height=0.24, depth=0.17, facing=1):
    """A run of comic volumes, spines out, printed from the art sheet."""
    q = random.Random(seed)
    name = name or f"spines-{seed % 4}"
    span = min(0.98, width / (512 / 102 * height))
    start = q.uniform(0, 0.98 - span)
    if along == "x":
        box(width, height, depth, x, y + height / 2, z, "paint", "#efe3c8", r=0.004, seg=1)
        picture(name, width, height, x, y + height / 2, z + facing * (depth / 2 + 0.002), (0, 0 if facing > 0 else math.pi, 0), (start, start + span))
    else:
        box(depth, height, width, x, y + height / 2, z, "paint", "#efe3c8", r=0.004, seg=1)
        picture(name, width, height, x + facing * (depth / 2 + 0.002), y + height / 2, z, (0, facing * math.pi / 2, 0), (start, start + span))


def lying(x, y, z, count, seed=0, turn=0.0):
    """A pile of volumes lying down, the top one showing its cover."""
    q = random.Random(seed)
    tones = ["#e8674a", "#2f7f8a", "#f0b440", "#6a5a9a", "#3f8f5f", "#26416b"]
    for k in range(count):
        a = turn + q.uniform(-0.22, 0.22)
        box(0.135, 0.026, 0.19, x + q.uniform(-0.01, 0.01), y + 0.013 + k * 0.027, z + q.uniform(-0.01, 0.01), "smooth", q.choice(tones), r=0.004, seg=1, rot=(0, a, 0))
    picture(f"cover-{seed % 8}", 0.128, 0.184, x, y + count * 0.027 + 0.001, z, (-math.pi / 2, 0, 0) if not turn else (-math.pi / 2, turn, 0))


__all__ = [n for n in dir() if not n.startswith("_")]
