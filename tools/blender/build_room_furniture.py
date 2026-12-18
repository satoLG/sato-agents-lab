"""Model the bedroom's furniture in Blender and export it for the room.

Run from the repository root:
  blender -b --factory-startup --python tools/blender/build_room_furniture.py
Writes tools/blender/out/room.raw.glb (and, with --preview, renders of it
next to it); `npm run build:room-furniture` runs this and compresses the
result into static/models/room/room.glb (meshopt, about 0.5 MB).

Everything is authored in the room's own coordinates (see ROOM in
static/js/home-room.js: x to the right, y up, z towards the camera, the robot
at the origin). Each top-level object is named after a part of
tools/blender/room_parts.json, so the page swaps the pieces it builds for
that part with this model (docs/quarto-blender.md). Style: chunky, rounded,
soft pieces with hand-painted textures, close to a cosy life-sim bedroom.
For a phone, every piece shares six small tiling textures (and one glow
finish); each part's colour and a baked ambient occlusion live in the vertex
colours, so the page batches the whole set into a handful of draws.
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "tools", "blender", "out", "room.raw.glb")
PREVIEW = "--preview" in sys.argv
rng = random.Random(7)

ROOM = dict(minX=-6.0, maxX=6.0, minZ=-3.6, maxZ=8.6, height=4.6)
minX, maxX, minZ, maxZ, H = ROOM["minX"], ROOM["maxX"], ROOM["minZ"], ROOM["maxZ"], ROOM["height"]


def P(x, y, z):
    """Room coordinates (y up, z to the camera) to Blender's (z up)."""
    return Vector((x, -z, y))


def srgb(hex_color):
    c = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


# --------------------------------------------------------------------------
# Textures: small, tileable, painted in numpy. Near-white so the vertex colour
# tints them; the rug and the quilt carry their own colours.
# --------------------------------------------------------------------------
def tile_noise(size, cells, seed, octaves=4):
    r = np.random.default_rng(seed)
    out = np.zeros((size, size))
    amp, total = 1.0, 0.0
    for o in range(octaves):
        n = cells * 2 ** o
        grid = r.random((n, n))
        t = np.arange(size) * n / size
        i0 = np.floor(t).astype(int) % n
        i1 = (i0 + 1) % n
        f = t - np.floor(t)
        f = f * f * (3 - 2 * f)
        a = grid[i0][:, i0] * (1 - f)[None, :] + grid[i0][:, i1] * f[None, :]
        b = grid[i1][:, i0] * (1 - f)[None, :] + grid[i1][:, i1] * f[None, :]
        out += amp * (a * (1 - f)[:, None] + b * f[:, None])
        total += amp
        amp *= 0.5
    return out / total


def rgb(hex_color):
    return np.array([int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def tex_wood(size=512):
    # Long, calm grain along u (the image's x): streaks that vary across v,
    # bent gently by a low noise, and a few darker growth rings.
    yy, xx = np.mgrid[0:size, 0:size]
    bend = (tile_noise(size, 2, 1) - 0.5) * size * 0.06 + (tile_noise(size, 5, 2) - 0.5) * size * 0.015
    row = ((yy + bend).astype(int)) % size
    streak = tile_noise(size, 40, 3, octaves=2)[:, 0][row]
    rings = tile_noise(size, 9, 4, octaves=1)[:, 0][row]
    v = 0.9 + 0.07 * (streak - 0.5) - 0.07 * np.clip((rings - 0.6) * 5, 0, 1)
    v += 0.04 * (tile_noise(size, 3, 5) - 0.5)
    return np.clip(np.stack([v, v * 0.975, v * 0.94], -1), 0, 1)


def tex_fabric(size=256):
    # A soft plain weave with a little fuzz.
    x = np.arange(size)[None, :]
    y = np.arange(size)[:, None]
    weave = (np.sin(x * 2 * math.pi / 4) * np.sin(y * 2 * math.pi / 4)) * 0.035
    v = 0.9 + weave + 0.07 * (tile_noise(size, 6, 11) - 0.5) + 0.03 * (tile_noise(size, 32, 12) - 0.5)
    return np.clip(np.stack([v, v, v * 0.98], -1), 0, 1)


def tex_smooth(size=128):
    # Painted wood, plastic, ceramic: a faint brushy unevenness.
    v = 0.93 + 0.06 * (tile_noise(size, 3, 21) - 0.5) + 0.03 * (tile_noise(size, 16, 22) - 0.5)
    return np.clip(np.stack([v, v, v * 0.985], -1), 0, 1)


def tex_leaf(size=128):
    n = tile_noise(size, 4, 31)
    v = 0.82 + 0.3 * (n - 0.5) + 0.05 * (tile_noise(size, 16, 32) - 0.5)
    spots = np.clip((tile_noise(size, 6, 33) - 0.62) * 6, 0, 1)
    img = np.stack([v, v, v * 0.9], -1) + spots[..., None] * np.array([0.12, 0.14, 0.02])
    return np.clip(img, 0, 1)


def tex_quilt(size=512):
    # Patchwork: 4x4 squares in two blues and a cream, with stitched seams.
    cell = size // 4
    colors = [rgb("#4d7fb8"), rgb("#7aa6d6"), rgb("#f1e6c8"), rgb("#3f6ea6")]
    img = np.zeros((size, size, 3))
    layout = [[0, 1, 0, 2], [2, 0, 3, 1], [1, 3, 0, 2], [0, 2, 1, 0]]
    for j in range(4):
        for i in range(4):
            img[j * cell:(j + 1) * cell, i * cell:(i + 1) * cell] = colors[layout[j][i]]
    # Little flowers on the cream squares.
    yy, xx = np.mgrid[0:cell, 0:cell]
    flower = np.zeros((cell, cell))
    for cx, cy in [(0.3, 0.3), (0.72, 0.62), (0.35, 0.78)]:
        d = np.hypot(xx / cell - cx, yy / cell - cy)
        ang = np.arctan2(yy / cell - cy, xx / cell - cx)
        flower = np.maximum(flower, (d < 0.07 + 0.035 * np.cos(5 * ang)).astype(float))
        flower = np.where(d < 0.03, 2.0, flower)
    for j in range(4):
        for i in range(4):
            if layout[j][i] == 2:
                blk = img[j * cell:(j + 1) * cell, i * cell:(i + 1) * cell]
                blk[flower == 1] = rgb("#e58f7a")
                blk[flower == 2] = rgb("#f4cf58")
    # Seams: a soft dark groove with dashed stitches beside it.
    t = np.arange(size) % cell
    groove = np.exp(-((np.minimum(t, cell - t)) / 2.5) ** 2)
    shade = 1 - 0.28 * np.maximum(groove[None, :], groove[:, None])
    img *= shade[..., None]
    dash = ((np.arange(size) // 6) % 2 == 0)
    for off in (6, cell - 7):
        for k in range(4):
            c = k * cell + off
            img[c, dash] = img[c, dash] * 0.4 + 0.6
            img[dash, c] = img[dash, c] * 0.4 + 0.6
    # Puffy squares: lighter in the middle.
    u = (t / cell - 0.5)
    puff = 1 + 0.08 * (1 - 4 * (u[None, :] ** 2 + u[:, None] ** 2))
    img *= puff[..., None]
    img *= (0.95 + 0.08 * (tile_noise(size, 16, 41) - 0.5))[..., None]
    return np.clip(img, 0, 1)


def tex_rug(size=512):
    # A woven rug, fitted once over the whole rug: terracotta field, cream
    # border, mustard stripes and a row of diamonds.
    yy, xx = np.mgrid[0:size, 0:size] / size
    img = np.tile(rgb("#b4553f"), (size, size, 1)).astype(float)
    edge = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy))
    img[edge < 0.085] = rgb("#e7d3a6")
    img[(edge >= 0.105) & (edge < 0.125)] = rgb("#e9b44c")
    for cy in (0.3, 0.7):
        band = np.abs(yy - cy) < 0.035
        img[band & (edge > 0.125)] = rgb("#e9b44c")
    diamond = (np.abs((xx * 8) % 1 - 0.5) + np.abs((yy - 0.5) * 10)) < 0.42
    img[diamond & (edge > 0.14)] = rgb("#f1e6c8")
    centre = (np.abs((xx * 8) % 1 - 0.5) + np.abs((yy - 0.5) * 10)) < 0.18
    img[centre & (edge > 0.14)] = rgb("#3f6f8f")
    # Fringe-like ticks on the border and the weave.
    ticks = (edge < 0.03) & ((np.floor(xx * size / 4) + np.floor(yy * size / 4)) % 2 == 0)
    img[ticks] *= 0.85
    weave = 0.94 + 0.05 * np.sin(xx * size * math.pi / 2) * np.sin(yy * size * math.pi / 2)
    img *= (weave * (0.94 + 0.1 * (tile_noise(size, 8, 51) - 0.5)))[..., None]
    return np.clip(img, 0, 1)


def make_image(name, pixels):
    h, w, _ = pixels.shape
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.concatenate([pixels, np.ones((h, w, 1))], -1)
    img.pixels.foreach_set(rgba[::-1].astype(np.float32).ravel())
    img.file_format = "PNG"
    img.pack()
    return img


def make_material(name, image, rough=0.85):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    mul = nt.nodes.new("ShaderNodeMix")
    mul.data_type = "RGBA"
    mul.blend_type = "MULTIPLY"
    mul.inputs["Factor"].default_value = 1.0
    nt.links.new(tex.outputs["Color"], mul.inputs[6])
    nt.links.new(vc.outputs["Color"], mul.inputs[7])
    nt.links.new(mul.outputs[2], bsdf.inputs["Base Color"])
    return m


# World size of one texture repeat, per material.
TILE = {"glow": 1.0, "wood": 0.9, "fabric": 0.35, "smooth": 1.0, "leaf": 0.35, "quilt": 1.0, "rug": None}
MATS = {}


def build_materials():
    MATS["wood"] = make_material("room-wood", make_image("wood", tex_wood()), 0.7)
    MATS["fabric"] = make_material("room-fabric", make_image("fabric", tex_fabric()), 0.95)
    MATS["smooth"] = make_material("room-smooth", make_image("smooth", tex_smooth()), 0.6)
    MATS["leaf"] = make_material("room-leaf", make_image("leaf", tex_leaf()), 0.8)
    MATS["quilt"] = make_material("room-quilt", make_image("quilt", tex_quilt()), 0.95)
    MATS["rug"] = make_material("room-rug", make_image("rug", tex_rug()), 0.95)
    glow = make_material("room-glow", make_image("glow", np.ones((8, 8, 3))), 0.5)
    bsdf = glow.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.86, 0.6, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 1.0
    MATS["glow"] = glow


# --------------------------------------------------------------------------
# Parts. Each one is a separate object until the end: a material, a tint and
# a UV projection (world-scale, grain along the part's longest side).
# --------------------------------------------------------------------------
PARTS = []
PART = ["misc"]


def part(name):
    """Name the room part (room_parts.json) the next pieces belong to."""
    PART[0] = name


def finish(obj, mat="wood", color="#ffffff", uv="world", smooth=True):
    obj["mat"] = mat
    obj["tint"] = color
    obj["uv"] = uv
    obj["part"] = PART[0]
    if smooth:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    PARTS.append(obj)
    return obj


def new_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return obj


def bevel_obj(obj, width, segments=3):
    if width <= 0:
        return
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=width, segments=segments, profile=0.5, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(obj.data)
    bm.free()


def rbox(w, h, d, x, y, z, mat="wood", color="#ffffff", r=None, rot=(0, 0, 0), seg=2, uv="world"):
    """A rounded box: w along x, h up, d along z, centred at room (x, y, z).
    rot is (rx, ry, rz) in room axes, radians."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((w, d, h)), verts=bm.verts)
    obj = new_obj("box", bm)
    if r is None:
        r = min(0.045, 0.28 * min(w, h, d))
    bevel_obj(obj, r, seg)
    place(obj, x, y, z, rot)
    return finish(obj, mat, color, uv)


def place(obj, x, y, z, rot=(0, 0, 0)):
    rx, ry, rz = rot
    # Room rotation about y (up) is Blender's z; about room z is Blender's -y.
    m = Matrix.Translation(P(x, y, z)) @ Matrix.Rotation(ry, 4, "Z") @ Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(-rz, 4, "Y")
    obj.data.transform(m)


def rcyl(radius, height, x, y, z, mat="smooth", color="#ffffff", top=None, verts=16, r=None, rot=(0, 0, 0), seg=2):
    """A cylinder standing on room y, centred at (x, y, z); top = top radius."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=radius, radius2=radius if top is None else top, depth=height)
    obj = new_obj("cyl", bm)
    if r is None:
        r = min(0.03, 0.3 * min(radius, height))
    if r > 0:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        rims = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.link_faces[0].normal.dot(e.link_faces[1].normal)) < 0.5]
        bmesh.ops.bevel(bm, geom=rims, offset=r, segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
        bm.to_mesh(obj.data)
        bm.free()
    place(obj, x, y, z, rot)
    return finish(obj, mat, color)


def rod(a, b, radius, mat="smooth", color="#33383d", verts=10):
    a, b = Vector(a), Vector(b)
    d = b - a
    obj = rcyl(radius, d.length, 0, 0, 0, mat, color, verts=verts, r=0)
    PARTS.remove(obj)
    # Align the cylinder (room y) with a->b, then move to the middle.
    up = P(0, 1, 0)
    q = up.rotation_difference(P(*d).normalized())
    mid = (a + b) / 2
    obj.data.transform(Matrix.Translation(P(*mid)) @ q.to_matrix().to_4x4())
    return finish(obj, mat, color)


def blob(radius, x, y, z, mat="leaf", color="#5a9a4e", scale=(1, 1, 1), lumpy=0.12, subdiv=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    for v in bm.verts:
        n = v.co.normalized()
        bump = 1 + lumpy * (math.sin(n.x * 7 + x * 3) * math.sin(n.y * 6 + z * 5) * math.sin(n.z * 5 + y))
        v.co = n * radius * bump
    sx, sy, sz = scale
    bmesh.ops.scale(bm, vec=Vector((sx, sz, sy)), verts=bm.verts)
    obj = new_obj("blob", bm)
    place(obj, x, y, z)
    return finish(obj, mat, color)


def pot(x, y0, z, radius, height, color="#c46a43"):
    """A flower pot standing on y0: tapered body with a rolled rim and soil."""
    rcyl(radius * 0.78, height * 0.86, x, y0 + height * 0.43, z, "smooth", color, top=radius * 0.95, verts=18, r=0.015)
    rcyl(radius * 1.04, height * 0.18, x, y0 + height * 0.91, z, "smooth", color, verts=18, r=min(0.03, height * 0.08))
    rcyl(radius * 0.88, 0.02, x, y0 + height * 0.97, z, "fabric", "#5a3d2b", verts=18, r=0)


def book(w, h, d, x, y, z, color, rot=(0, 0, 0)):
    """A book with a hard cover and cream pages showing on three sides."""
    rbox(w, h, d, x, y, z, "smooth", color, r=min(0.012, 0.2 * min(w, h, d)), rot=rot, seg=2)


# --------------------------------------------------------------------------
# The furniture.
# --------------------------------------------------------------------------
WOOD = "#c08a5a"       # honey wood
WOOD_LIGHT = "#d9a873"
WOOD_DARK = "#7a5038"
CREAM = "#efe6d2"
METAL = "#4a4f55"
SPINES = ["#c0574a", "#4f7fa3", "#d8b450", "#6e9a5c", "#8a6aaa", "#dd8a55"]


def bed():
    part("bed")
    x0, x1, z0, z1 = minX, minX + 2.25, minZ, minZ + 3.0
    bx, bz, w, d = (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0
    # Frame on four stubby legs.
    rbox(w, 0.26, d - 0.1, bx, 0.3, bz + 0.03, "wood", WOOD, r=0.06)
    for x in (x0 + 0.12, x1 - 0.12):
        for z in (z0 + 0.2, z1 - 0.12):
            rcyl(0.07, 0.2, x, 0.1, z, "wood", WOOD_DARK, top=0.08, r=0.02)
    # Headboard: a thick rounded slab with a softer arched cap.
    rbox(w + 0.04, 1.05, 0.12, bx, 0.62, z0 + 0.07, "wood", WOOD, r=0.05)
    rbox(w + 0.12, 0.16, 0.18, bx, 1.18, z0 + 0.08, "wood", WOOD_LIGHT, r=0.075)
    for x in (x0 + 0.08, x1 - 0.08):
        rcyl(0.07, 1.22, x, 0.61, z0 + 0.08, "wood", WOOD_LIGHT, r=0.035)
        blob(0.085, x, 1.27, z0 + 0.08, "wood", WOOD_LIGHT, lumpy=0, subdiv=2)
    # Footboard, low.
    rbox(w + 0.04, 0.48, 0.1, bx, 0.38, z1 - 0.02, "wood", WOOD, r=0.045)
    rbox(w + 0.1, 0.1, 0.14, bx, 0.64, z1 - 0.02, "wood", WOOD_LIGHT, r=0.05)
    # Mattress, quilt (draped over the sides), the folded top and pillows.
    rbox(w - 0.1, 0.22, d - 0.25, bx, 0.53, bz + 0.0, "fabric", "#f4efe4", r=0.08)
    rbox(w + 0.02, 0.16, 1.9, bx, 0.62, z1 - 1.05, "quilt", "#ffffff", r=0.08, uv="world")
    rbox(w + 0.04, 0.2, 0.36, bx, 0.66, z1 - 2.06, "fabric", "#f1e6c8", r=0.1)
    rbox(w - 0.3, 0.07, 0.42, bx, 0.75, z1 - 0.35, "fabric", "#e9b44c", r=0.035)
    for x, rz in ((bx - 0.45, 0.06), (bx + 0.45, -0.05)):
        rbox(0.82, 0.18, 0.48, x, 0.74, z0 + 0.45, "fabric", "#ffffff", r=0.09, rot=(0, rz, 0), seg=4)
    rbox(0.5, 0.16, 0.34, bx + 0.42, 0.82, z0 + 0.82, "fabric", "#e58f7a", r=0.08, rot=(0.1, -0.2, 0), seg=4)


def nightstand():
    part("nightstand")
    x, z = minX + 2.65, minZ + 0.34
    rbox(0.56, 0.52, 0.48, x, 0.32, z, "wood", WOOD, r=0.05)
    for sx in (-0.21, 0.21):
        for sz in (-0.17, 0.17):
            rcyl(0.035, 0.08, x + sx, 0.04, z + sz, "wood", WOOD_DARK, r=0.012)
    rbox(0.46, 0.2, 0.03, x, 0.42, z + 0.24, "wood", WOOD_LIGHT, r=0.012)
    blob(0.025, x, 0.42, z + 0.27, "smooth", "#e9c46a", lumpy=0, subdiv=1)
    rbox(0.46, 0.18, 0.03, x, 0.2, z + 0.24, "wood", WOOD_LIGHT, r=0.012)
    blob(0.025, x, 0.2, z + 0.27, "smooth", "#e9c46a", lumpy=0, subdiv=1)
    # Lamp base and stem; the page keeps the glowing shade.
    rcyl(0.1, 0.05, x, 0.605, z, "smooth", "#e7a86a", top=0.08, r=0.02)
    blob(0.055, x, 0.66, z, "smooth", "#e7a86a", lumpy=0, subdiv=2)
    rod((x, 0.66, z), (x, 0.9, z), 0.014, "smooth", METAL)
    # A small book and a cup by the lamp.
    book(0.16, 0.035, 0.22, x - 0.15, 0.6, z + 0.07, "#4f7fa3", rot=(0, 0.3, 0))
    rcyl(0.035, 0.07, x + 0.17, 0.615, z + 0.1, "smooth", CREAM, r=0.01)


def desk():
    part("desk")
    x0, x1, z0, z1, top = 1.75, 4.65, minZ, minZ + 1.4, 0.92
    dx, dz = (x0 + x1) / 2, (z0 + z1) / 2
    rbox(x1 - x0, 0.075, z1 - z0, dx, top, dz, "wood", WOOD, r=0.035)
    under = top - 0.04
    # A panel leg on the left, a pedestal with two drawers on the right.
    rbox(0.07, under, z1 - z0 - 0.14, x0 + 0.1, under / 2, dz, "smooth", CREAM, r=0.03)
    px = x1 - 0.43
    rbox(0.8, under, z1 - z0 - 0.1, px, under / 2, dz - 0.02, "smooth", CREAM, r=0.035)
    for y, h in ((0.27, 0.38), (0.67, 0.32)):
        rbox(0.7, h, 0.04, px, y, z1 - 0.07, "wood", "#c9895b", r=0.025)
        rbox(0.22, 0.035, 0.04, px, y + h / 2 - 0.08, z1 - 0.04, "smooth", "#e9c46a", r=0.015)
    # A modesty panel at the back.
    rbox(x1 - x0 - 0.9, 0.42, 0.03, dx - 0.4, top - 0.27, z0 + 0.06, "smooth", CREAM, r=0.012)
    # The old computer's case (screen, pads and halo stay on the page), and
    # its little green power light.
    t = top + 0.035
    cx = 3.2
    rbox(0.05, 0.03, 0.012, cx + 0.36, t + 0.14, -2.728, "glow", "#3dff7a", r=0.004)
    part("computer")
    rbox(0.5, 0.06, 0.45, cx, t + 0.03, -3.05, "smooth", "#d9cfb4", r=0.025)
    rbox(0.92, 0.8, 0.62, cx, t + 0.45, -3.05, "smooth", "#e3d9bd", r=0.09, seg=4)
    rbox(0.62, 0.58, 0.44, cx, t + 0.42, -3.55, "smooth", "#d9cfb4", r=0.12, seg=4)
    rbox(0.8, 0.63, 0.03, cx, 1.44, -2.744, "smooth", "#2b2d31", r=0.05)
    for i in range(4):
        rbox(0.16, 0.012, 0.02, cx - 0.3 + i * 0.04, t + 0.16, -2.74, "smooth", "#b9ae92", r=0.004)
    # The pads' box and its cable.
    rbox(0.78, 0.09, 0.3, cx, t + 0.045, -2.42, "smooth", "#2b2d31", r=0.035)
    for px2 in (3.01, 3.39):
        rcyl(0.145, 0.025, px2, t + 0.1, -2.42, "smooth", "#3a3d42", r=0.01)
    rod((cx, t + 0.03, -2.57), (cx, t + 0.02, -2.76), 0.012, "smooth", "#2b2d31")
    part("desk-items")
    # Books, a mug and a bendy desk lamp.
    for h, i, color in ((0.07, 0, "#4f7fa3"), (0.06, 1, "#d8b450"), (0.08, 2, "#c0574a")):
        book(0.36 - i * 0.03, h, 0.26 - i * 0.02, x0 + 0.32, t + [0, 0.07, 0.13][i] + h / 2, minZ + 0.35, color, rot=(0, i * 0.18, 0))
    mx, mz = x0 + 0.4, z1 - 0.3
    rcyl(0.055, 0.12, mx, t + 0.06, mz, "smooth", CREAM, r=0.015)
    rcyl(0.045, 0.01, mx, t + 0.115, mz, "fabric", "#6b4430", r=0)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.035, minor_radius=0.011, major_segments=12, minor_segments=6)
    h_obj = bpy.context.active_object
    h_obj.data.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
    h_obj.data.transform(Matrix.Translation(P(mx + 0.06, t + 0.065, mz)))
    finish(h_obj, "smooth", CREAM)
    part("desk-lamp")
    lx, lz = x0 + 0.28, minZ + 0.8
    rcyl(0.085, 0.035, lx, t + 0.018, lz, "smooth", "#e58f7a", r=0.015)
    rod((lx, t + 0.03, lz), (lx + 0.02, t + 0.42, lz - 0.14), 0.013, "smooth", "#e58f7a")
    blob(0.025, lx + 0.02, t + 0.42, lz - 0.14, "smooth", "#e58f7a", lumpy=0, subdiv=1)
    rod((lx + 0.02, t + 0.42, lz - 0.14), (lx + 0.24, t + 0.5, lz + 0.1), 0.013, "smooth", "#e58f7a")
    rcyl(0.035, 0.12, lx + 0.28, t + 0.46, lz + 0.14, "smooth", "#e58f7a", top=0.085, r=0.015, rot=(0.5, 0, 0))
    part("bin")
    # Bin by the desk.
    rcyl(0.15, 0.34, x0 - 0.2, 0.17, minZ + 0.35, "smooth", "#6e9a5c", top=0.17, r=0.03)
    rcyl(0.14, 0.02, x0 - 0.2, 0.33, minZ + 0.35, "fabric", "#3d5a35", r=0)


def chair():
    part("chair")
    cx, cz, a = 4.35, -1.55, -0.55
    ca, sa = math.cos(a), math.sin(a)

    def at(x, z):
        # Room rotation about y by a (three.js convention).
        return cx + x * ca + z * sa, cz - x * sa + z * ca

    def b(w, h, d, x, y, z, mat, color, r=None, rx=0, seg=2):
        X, Z = at(x, z)
        rbox(w, h, d, X, y, Z, mat, color, r=r, rot=(rx, a, 0), seg=seg)

    b(0.62, 0.09, 0.6, 0, 0.47, 0, "smooth", "#f2eee6", r=0.04)
    b(0.58, 0.08, 0.56, 0, 0.535, 0, "fabric", "#c9d65a", r=0.04, seg=4)
    b(0.56, 0.5, 0.07, 0, 0.88, 0.28, "smooth", "#f2eee6", r=0.035, rx=-0.12)
    b(0.48, 0.4, 0.05, 0, 0.88, 0.245, "fabric", "#c9d65a", r=0.025, rx=-0.12, seg=4)
    X, Z = at(0, 0.24)
    X2, Z2 = at(0, 0.27)
    rod((X, 0.5, Z), (X2, 0.66, Z2), 0.025, "smooth", METAL)
    rod((cx, 0.1, cz), (cx, 0.45, cz), 0.032, "smooth", METAL)
    for i in range(5):
        ang = i * math.pi * 2 / 5
        x, z = at(math.sin(ang) * 0.3, math.cos(ang) * 0.3)
        rod((cx, 0.1, cz), (x, 0.065, z), 0.02, "smooth", METAL)
        blob(0.035, x, 0.035, z, "smooth", "#2b2d31", lumpy=0, subdiv=1)


def shelves_right():
    part("shelf-right")
    for y in (1.6, 2.3):
        rbox(0.32, 0.05, 2.6, maxX - 0.16, y, 1.3, "wood", WOOD, r=0.018)
        for z in (0.12, 2.48):
            rbox(0.22, 0.12, 0.04, maxX - 0.11, y - 0.08, z, "wood", WOOD_DARK, r=0.012)
    for i in range(14):
        h = 0.38 + ((i * 37) % 11) / 40
        book(0.24, h, 0.1, maxX - 0.18, 1.625 + h / 2, 0.15 + i * 0.17, SPINES[i % 4])
    # A plant and a globe on the high shelf.
    pot(maxX - 0.18, 2.325, 0.45, 0.075, 0.13)
    for dx2, dy, dz2, r in ((0, 0.2, 0, 0.1), (0.04, 0.17, 0.07, 0.08), (-0.03, 0.24, -0.05, 0.07)):
        blob(r, maxX - 0.18 + dx2, 2.325 + dy, 0.45 + dz2, "leaf", "#5a9a4e")
    rcyl(0.06, 0.03, maxX - 0.18, 2.34, 1.6, "smooth", WOOD_DARK, r=0.01)
    rod((maxX - 0.18, 2.35, 1.6), (maxX - 0.18, 2.47, 1.6), 0.008, "smooth", METAL)
    blob(0.13, maxX - 0.18, 2.6, 1.6, "smooth", "#5a96c8", lumpy=0, subdiv=3)
    for dy, dz2, r in ((0.03, 0.06, 0.06), (-0.04, -0.05, 0.05)):
        blob(r, maxX - 0.25, 2.6 + dy, 1.6 + dz2, "smooth", "#7fb069", scale=(0.5, 1, 1), lumpy=0.2, subdiv=1)


def wardrobe():
    part("wardrobe")
    x, z = maxX - 0.55, 4.6
    rbox(1.08, 2.94, 2.08, x, 1.6, z, "wood", WOOD, r=0.06)
    rbox(1.18, 0.12, 2.22, x - 0.02, 3.12, z, "wood", WOOD_DARK, r=0.05)
    rbox(1.14, 0.14, 2.14, x, 0.07, z, "wood", WOOD_DARK, r=0.04)
    # Two doors with inset panels and round knobs.
    for sz in (-0.5, 0.5):
        rbox(0.04, 2.7, 0.98, x - 0.55, 1.62, z + sz, "wood", WOOD_LIGHT, r=0.02)
        for py, ph in ((2.3, 1.05), (0.95, 1.25)):
            rbox(0.03, ph, 0.74, x - 0.575, py, z + sz, "wood", WOOD, r=0.03)
        blob(0.045, x - 0.6, 1.6, z + sz * 0.16, "smooth", "#e9c46a", lumpy=0, subdiv=2)
    part("plant-wardrobe")
    # A trailing plant on top.
    pot(maxX - 0.55, 3.18, 4.2, 0.12, 0.17)
    for i, (dx2, y, dz2) in enumerate(((0.55, 3.42, 0), (0.75, 3.36, 0.12), (0.95, 3.3, -0.08), (1.14, 3.12, 0.05), (1.17, 2.9, -0.04), (1.17, 2.68, 0.08), (1.17, 2.48, -0.02), (1.16, 2.3, 0.04))):
        blob(0.09 if i < 4 else 0.075, maxX - dx2, y, 4.2 + dz2, "leaf", "#5a9a4e" if i % 2 else "#3f7a42")
    for dz2 in (-0.08, 0.06):
        blob(0.11, maxX - 0.55, 3.42, 4.2 + dz2, "leaf", "#4f8a4a")


def door():
    part("door")
    z = 6.9
    rbox(0.07, 2.3, 1.1, maxX - 0.035, 1.15, z, "wood", "#c9935f", r=0.02)
    for py, ph in ((1.7, 0.8), (0.6, 0.8)):
        rbox(0.03, ph, 0.78, maxX - 0.08, py, z, "wood", "#b8834f", r=0.03)
    for zz in (6.32, 7.48):
        rbox(0.07, 2.42, 0.1, maxX - 0.04, 1.21, zz, "smooth", CREAM, r=0.02)
    rbox(0.07, 0.1, 1.26, maxX - 0.04, 2.38, z, "smooth", CREAM, r=0.02)
    blob(0.05, maxX - 0.12, 1.1, 6.5, "smooth", "#e9c46a", lumpy=0, subdiv=2)
    rbox(0.04, 0.12, 0.06, maxX - 0.09, 1.1, 6.5, "smooth", "#e9c46a", r=0.015)


def chest():
    part("chest")
    x, z, length, h = minX + 0.29, 1.7, 2.2, 0.72
    rbox(0.56, h - 0.06, length, x, (h - 0.06) / 2 + 0.06, z, "wood", "#8a5a3c", r=0.05)
    rbox(0.64, 0.05, length + 0.08, x + 0.02, h + 0.02, z, "wood", WOOD, r=0.022)
    for sz in (-0.95, 0.95):
        for sx in (-0.2,):
            rcyl(0.035, 0.07, x + 0.18, 0.035, z + sz, "wood", WOOD_DARK, r=0.012)
            rcyl(0.035, 0.07, x - 0.18, 0.035, z + sz, "wood", WOOD_DARK, r=0.012)
    for dz2 in (-0.73, 0, 0.73):
        rbox(0.04, 0.52, 0.66, x + 0.29, 0.38, z + dz2, "wood", "#b07a50", r=0.03)
        rbox(0.04, 0.035, 0.22, x + 0.32, 0.52, z + dz2, "smooth", "#e9c46a", r=0.015)
    top = h + 0.045
    part("chest-items")
    # A plant, a record player and two records.
    pot(x, top, z + 0.85, 0.1, 0.18)
    for y, dz2, r in ((0.3, 0, 0.13), (0.26, 0.08, 0.1), (0.34, -0.06, 0.09)):
        blob(r, x, top + y, z + 0.85 + dz2, "leaf", "#3f7a42", scale=(1, 1.2, 1))
    rbox(0.44, 0.11, 0.38, x, top + 0.055, z + 0.15, "wood", "#6b4430", r=0.03)
    rcyl(0.155, 0.014, x, top + 0.118, z + 0.15, "smooth", "#26282c", r=0.005, verts=24)
    rcyl(0.045, 0.016, x, top + 0.12, z + 0.15, "smooth", "#e0574a", r=0, verts=14)
    rod((x + 0.15, top + 0.13, z + 0.3), (x + 0.04, top + 0.13, z + 0.06), 0.008, "smooth", "#c9ccd1")
    rbox(0.34, 0.03, 0.3, x, top + 0.015, z - 0.55, "smooth", "#4f7fa3", r=0.008, rot=(0, 0.2, 0))
    rbox(0.3, 0.03, 0.26, x, top + 0.045, z - 0.55, "smooth", "#e9b44c", r=0.008, rot=(0, -0.1, 0))
    part("shelf-left")
    # A high shelf with books and a small photo.
    rbox(0.28, 0.045, 1.7, minX + 0.14, 1.78, z, "wood", WOOD, r=0.016)
    for i in range(9):
        hh = 0.22 + ((i * 29) % 7) / 40
        book(0.2, hh, 0.07, minX + 0.13, 1.805 + hh / 2, z - 0.75 + i * 0.085, SPINES[i % 6])
    rbox(0.03, 0.22, 0.2, minX + 0.13, 1.92, z + 0.35, "smooth", "#2c2420", r=0.01, rot=(0, 0, -0.15))


def beanbag():
    part("beanbag")
    x, z = -2.45, 1.75
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=0.6)
    for v in bm.verts:
        c = v.co
        if c.z < -0.25:
            c.z = -0.25 - (c.z + 0.25) * 0.1
        # Sunken seat at the top front, a soft back rising behind it.
        seat = math.exp(-((c.x) ** 2 + (c.y + 0.05) ** 2) / 0.09)
        c.z -= 0.18 * seat * max(0, c.z + 0.1)
        c.z += 0.04 * math.sin(math.atan2(c.y, c.x) * 5) * max(0, -c.z + 0.2) * 0.3
        c.x *= 1.05
    obj = new_obj("bean", bm)
    obj.data.transform(Matrix.Scale(1, 4))
    place(obj, x, 0.26 + 0.0, z)
    finish(obj, "fabric", "#e57a5a")
    part("floor-books")
    # A pile of books by the foot of the bed.
    for i in range(4):
        book(0.34 - i * 0.03, 0.07, 0.25, minX + 2.55, 0.035 + i * 0.07, minZ + 3.25, SPINES[(i + 2) % 6], rot=(0, i * 0.25 - 0.3, 0))
    # Books dropped beside it, and an open one on the floor.
    book(0.3, 0.05, 0.22, x + 0.75, 0.025, z + 0.4, "#4f7fa3", rot=(0, 0.5, 0))
    book(0.26, 0.04, 0.2, x + 0.78, 0.07, z + 0.42, "#c0574a", rot=(0, 0.2, 0))
    rbox(0.36, 0.012, 0.26, x + 0.55, 0.006, z - 0.6, "smooth", "#6e9a5c", r=0.004)
    for s in (-1, 1):
        rbox(0.17, 0.02, 0.24, x + 0.55 + s * 0.085, 0.022, z - 0.6, "fabric", "#f8f3e6", r=0.006, rot=(0, 0, s * 0.1))


def rug():
    part("rug")
    obj = rbox(4.6, 0.03, 3.6, 0, 0.015, 0.9, "rug", "#ffffff", r=0.012, seg=2, uv="fit")
    return obj


def plants():
    part("plant-corner")
    # Tall leafy plant in the corner behind the robot.
    cx, cz = -2.15, minZ + 0.45
    pot(cx, 0, cz, 0.22, 0.46, "#c46a43")
    rod((cx, 0.4, cz), (cx + 0.05, 1.25, cz + 0.04), 0.025, "smooth", "#6b4a32")
    for dx2, y, dz2, r, c in ((0, 1.38, 0, 0.32, "#5a9a4e"), (0.22, 1.08, 0.1, 0.26, "#3f7a42"), (-0.2, 1.16, -0.05, 0.25, "#3f7a42"), (0.05, 1.62, 0.05, 0.22, "#6aa85a"), (-0.1, 0.88, 0.12, 0.2, "#5a9a4e")):
        blob(r, cx + dx2, y, cz + dz2, "leaf", c, scale=(1, 0.85, 1))
    part("plant-snake")
    # A snake plant by the door: tall pointed blades.
    sx, sz = maxX - 0.35, 7.95
    pot(sx, 0, sz, 0.16, 0.3, "#e7d3a6")
    for i in range(6):
        ang = i * 1.05
        hgt = 0.75 - (i % 2) * 0.18
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.055, radius2=0.004, depth=hgt)
        bmesh.ops.scale(bm, vec=Vector((1, 0.45, 1)), verts=bm.verts)
        obj = new_obj("blade", bm)
        obj.data.transform(Matrix.Rotation(ang, 4, "Z") @ Matrix.Rotation(0.12 * math.cos(ang), 4, "X") @ Matrix.Rotation(0.12 * math.sin(ang), 4, "Y"))
        obj.data.transform(Matrix.Translation(P(sx + math.sin(ang) * 0.06, 0.3 + hgt / 2, sz + math.cos(ang) * 0.06)))
        finish(obj, "leaf", "#4f7a3a" if i % 2 else "#6b8f3e")
    part("plant-sill")
    # Herbs on the window sill.
    hx, hy, hz = 1.3 - 0.32, 1.35, minZ + 0.16
    pot(hx, hy - 0.02, hz, 0.08, 0.14, "#c46a43")
    for dx2, dz2, r in ((0, 0, 0.085), (0.06, 0.03, 0.07), (-0.05, 0.02, 0.07)):
        blob(r, hx + dx2, hy + 0.2, hz + dz2, "leaf", "#6aa85a", scale=(1, 1.3, 1))


def wall_bits():
    part("clock")
    # A round clock above the bed.
    bz = (minZ + minZ + 3.0) / 2
    rcyl(0.32, 0.07, minX + 0.04, 2.75, bz + 0.4, "smooth", "#e58f7a", r=0.03, verts=28, rot=(0, 0, math.pi / 2))
    rcyl(0.27, 0.02, minX + 0.08, 2.75, bz + 0.4, "smooth", CREAM, r=0, verts=28, rot=(0, 0, math.pi / 2))
    rbox(0.02, 0.2, 0.025, minX + 0.1, 2.82, bz + 0.4, "smooth", "#3d2b21", r=0.006)
    rbox(0.02, 0.025, 0.15, minX + 0.1, 2.75, bz + 0.46, "smooth", "#3d2b21", r=0.006)
    part("curtains")
    # Curtains: gathered folds on each side of the window, on a rod.
    win = dict(x0=-1.3, x1=1.3, y0=1.35, y1=3.45)
    ry = win["y1"] + 0.32
    rod((win["x0"] - 0.78, ry, minZ + 0.16), (win["x1"] + 0.78, ry, minZ + 0.16), 0.022, "wood", WOOD_DARK)
    for sx in (win["x0"] - 0.8, win["x1"] + 0.8):
        blob(0.045, sx, ry, minZ + 0.16, "wood", WOOD_DARK, lumpy=0, subdiv=2)
    top, bottom = ry - 0.03, win["y0"] - 0.2
    for sign in (-1, 1):
        edge = win["x0"] if sign < 0 else win["x1"]
        inner, outer = edge + sign * 0.02, edge + sign * 0.62
        cols, rows = 28, 10
        bm = bmesh.new()
        grid = []
        for j in range(rows + 1):
            t = j / rows
            y = top + (bottom - top) * t
            row = []
            for i in range(cols + 1):
                s = i / cols
                # Tied back a little at the bottom: the inner edge sweeps out.
                x = inner + (outer - inner) * s + sign * 0.08 * (t ** 2) * (1 - s)
                depth = 0.045 * math.sin(s * math.pi * 7) * (0.8 + 0.4 * t)
                row.append(bm.verts.new(P(x, y, minZ + 0.15 + depth)))
            grid.append(row)
        for j in range(rows):
            for i in range(cols):
                bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ext = bmesh.ops.solidify(bm, geom=bm.faces, thickness=0.02)
        obj = new_obj("curtain", bm)
        finish(obj, "fabric", "#d79b52")
    part("pendant")
    # A dome pendant over the rug, its bulb glowing inside.
    blob(0.08, 0, H - 0.95, 2.6, "glow", "#fff1c4", lumpy=0, subdiv=2)
    rod((0, H, 2.6), (0, H - 0.72, 2.6), 0.008, "smooth", METAL)
    rcyl(0.08, 0.05, 0, H - 0.025, 2.6, "smooth", "#2f4a3a", r=0.015)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=0.4)
    for v in list(bm.verts):
        if v.co.z < -0.02:
            bm.verts.remove(v)
    bmesh.ops.solidify(bm, geom=bm.faces, thickness=0.015)
    obj = new_obj("dome", bm)
    obj.data.transform(Matrix.Scale(1, 4) @ Matrix.Diagonal((1, 1, 0.75, 1)))
    obj.data.transform(Matrix.Translation(P(0, H - 0.98, 2.6)))
    finish(obj, "smooth", "#3f6a52")


# --------------------------------------------------------------------------
# UVs, colours, join, AO bake, export.
# --------------------------------------------------------------------------
def project_uvs(obj):
    me = obj.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    uv = me.uv_layers.new(name="UVMap")
    mat = obj["mat"]
    co = np.array([v.co[:] for v in me.vertices])
    lo, hi = co.min(0), co.max(0)
    ext = hi - lo
    order = np.argsort(-ext)  # axes from longest to shortest
    tile = TILE[mat]
    for poly in me.polygons:
        n = np.abs(np.array(poly.normal[:]))
        drop = int(np.argmax(n))
        axes = [a for a in order if a != drop]
        for li in poly.loop_indices:
            p = co[me.loops[li].vertex_index]
            if obj["uv"] == "fit":
                # Top projection fitted to the part (the rug).
                u = (p[0] - lo[0]) / max(ext[0], 1e-6)
                v = (p[1] - lo[1]) / max(ext[1], 1e-6)
            else:
                u = p[axes[0]] / tile
                v = p[axes[1]] / tile
            uv.data[li].uv = (u, v)


def paint(obj):
    me = obj.data
    lin = srgb(obj["tint"])
    attr = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
    data = np.tile(np.array(lin + [1.0], dtype=np.float32), len(me.loops))
    attr.data.foreach_set("color", data)


def ensure_material(obj):
    obj.data.materials.clear()
    obj.data.materials.append(MATS[obj["mat"]])


def bake_ao(target, occluders):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 96
    scene.render.bake.target = "VERTEX_COLORS"
    world = bpy.data.worlds.new("w") if not scene.world else scene.world
    scene.world = world
    world.light_settings.distance = 0.6
    me = target.data
    ao = me.color_attributes.new(name="AO", type="FLOAT_COLOR", domain="CORNER")
    me.color_attributes.active_color = ao
    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.bake(type="AO")
    n = len(me.loops)
    a = np.zeros(n * 4, dtype=np.float32)
    ao.data.foreach_get("color", a)
    col = me.color_attributes["Col"]
    c = np.zeros(n * 4, dtype=np.float32)
    col.data.foreach_get("color", c)
    a = a.reshape(-1, 4)[:, :1]
    # Soft, warm occlusion: never black, a touch of red in the shadow.
    occl = 0.45 + 0.55 * np.clip(a, 0, 1)
    c = c.reshape(-1, 4)
    c[:, 0:1] *= occl ** 0.9
    c[:, 1:2] *= occl
    c[:, 2:3] *= occl ** 1.15
    col.data.foreach_set("color", c.ravel())
    me.color_attributes.remove(me.color_attributes["AO"])
    me.color_attributes.active_color = me.color_attributes["Col"]
    for o in occluders:
        bpy.data.objects.remove(o, do_unlink=True)


def occluders():
    """The room's shell (floor and walls) only shades the furniture; it is not
    exported."""
    objs = []
    for (w, h, d, x, y, z) in (
        (12, 0.1, 12.2, 0, -0.05, 2.5),
        (12, H, 0.2, 0, H / 2, minZ - 0.1),
        (0.2, H, 12.2, minX - 0.1, H / 2, 2.5),
        (0.2, H, 12.2, maxX + 0.1, H / 2, 2.5),
        (12, 0.1, 12.2, 0, H + 0.05, 2.5),
    ):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=Vector((w, d, h)), verts=bm.verts)
        obj = new_obj("shell", bm)
        place(obj, x, y, z)
        objs.append(obj)
    return objs


def split_parts(furniture, names):
    """One object per room part, named after it (room_parts.json)."""
    pieces = []
    for index, name in enumerate(names):
        obj = furniture.copy()
        obj.data = furniture.data.copy()
        obj.name = obj.data.name = name
        bpy.context.collection.objects.link(obj)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        layer = bm.faces.layers.int["part_id"]
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[layer] != index], context="FACES")
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.attributes.remove(obj.data.attributes["part_id"])
        # Unused material slots export nothing: one primitive per finish used.
        pieces.append(obj)
    bpy.data.objects.remove(furniture, do_unlink=True)
    return pieces


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build_materials()
    for build in (bed, nightstand, desk, chair, shelves_right, wardrobe, door, chest, beanbag, rug, plants, wall_bits):
        build()
    names = list(dict.fromkeys(obj["part"] for obj in PARTS))
    for obj in PARTS:
        project_uvs(obj)
        paint(obj)
        ensure_material(obj)
        # Which part each face belongs to survives the join below.
        ids = obj.data.attributes.new("part_id", "INT", "FACE")
        ids.data.foreach_set("value", [names.index(obj["part"])] * len(obj.data.polygons))
    bpy.ops.object.select_all(action="DESELECT")
    for obj in PARTS:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    furniture = bpy.context.active_object
    furniture.name = "room-furniture"
    furniture.data.name = "room-furniture"
    # Weld coincident verts per part is not wanted (keeps hard UV seams); just
    # mark very sharp edges so flat caps stay crisp.
    bm = bmesh.new()
    bm.from_mesh(furniture.data)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(70):
            e.smooth = False
    bm.to_mesh(furniture.data)
    bm.free()
    # Baked once over everything, so each piece is shaded by its neighbours.
    bake_ao(furniture, occluders())
    tris = sum(len(p.vertices) - 2 for p in furniture.data.polygons)
    print("ROOM_FURNITURE tris", tris, "verts", len(furniture.data.vertices))
    pieces = split_parts(furniture, names)
    print("ROOM_FURNITURE parts", ", ".join(o.name for o in pieces))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in pieces:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", use_selection=True, export_apply=True,
        export_image_format="WEBP", export_image_quality=82,
        export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_normals=True, export_tangents=False, export_yup=True,
    )
    print("ROOM_FURNITURE bytes", os.path.getsize(OUT))
    if PREVIEW:
        render_preview(pieces)


def render_preview(pieces):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = 1280, 800
    out = os.path.join(ROOT, "tools", "blender", "out")
    os.makedirs(out, exist_ok=True)
    occl = occluders()
    for o in occl:
        o.data.materials.append(MATS["smooth"])
        col = o.data.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
        col.data.foreach_set("color", np.tile(np.array(srgb("#d6bf9b") + [1], np.float32), len(o.data.loops)))
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 2.5
    sun.rotation_euler = (math.radians(55), 0, math.radians(30))
    scene.collection.objects.link(sun)
    lamp = bpy.data.objects.new("lamp", bpy.data.lights.new("lamp", "POINT"))
    lamp.data.energy = 900
    lamp.data.color = (1, 0.85, 0.65)
    lamp.location = P(0, 3.4, 2.6)
    scene.collection.objects.link(lamp)
    scene.world.color = (0.55, 0.5, 0.45)
    for name, eye, look in (("preview", (0, 3.0, 8.0), (0, 0.9, -0.5)), ("preview-left", (2.5, 2.6, 6.5), (-4, 0.8, 0)), ("preview-right", (-2.5, 2.6, 5.5), (4, 0.9, 2))):
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        cam.data.lens = 22
        scene.collection.objects.link(cam)
        cam.location = P(*eye)
        cam.rotation_euler = (P(*look) - P(*eye)).to_track_quat("-Z", "Y").to_euler()
        scene.camera = cam
        scene.render.filepath = os.path.join(out, name + ".png")
        bpy.ops.render.render(write_still=True)


main()
