"""Model the bedroom in Blender, as a cosy log cabin, and export it for the room.

Run from the repository root:
  blender -b --factory-startup --python tools/blender/build_room_furniture.py
Writes tools/blender/out/room.raw.glb (and, with --preview, renders of it
next to it); `npm run build:room-furniture` runs this and compresses the
result into static/models/room/room.glb (meshopt).

Everything is authored in the room's own coordinates (see ROOM in
static/js/home-room.js: x to the right, y up, z towards the camera, the robot
at the origin). Each top-level object is named after a part of
tools/blender/room_parts.json, so the page swaps the pieces it builds for
that part with this model (docs/quarto-blender.md). Parts left out here
(the wall art, the string lights) stay as the page builds them, and the
footprints match the page's, so the robot's obstacles still fit.

Style, after life-sim cabin bedrooms: walls of thick round logs, a
herringbone floor, a plank ceiling on round beams, log furniture with domed
post tops, puffy plaid bedding, a soft rug with a teal floral border, plants
with real leaves, a geometric wooden pendant and honey-coloured wood
everywhere. Soft shapes come from subdivision, not tiny bevels. For a phone,
the whole room shares nine small textures; each piece's colour and a baked
ambient occlusion live in the vertex colours, so the page batches it into a
handful of draws.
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

minX, maxX, minZ, maxZ, H = -6.0, 6.0, -3.6, 8.6, 4.6
WIN = dict(x0=-1.3, x1=1.3, y0=1.35, y1=3.45)
DOOR = dict(z0=6.32, z1=7.48, top=2.42)
CRT = dict(x=3.2, y=1.44, z=-2.728)
# The mug of coffee on the desk; home-room.js puts its steam here too.
COFFEE = dict(x=2.2, z=-2.5)
# Top of the rug: what lies on it stands on this.
RUG = 0.04

PINE = "#e8bf86"
PINE_LIGHT = "#f2d3a2"
HONEY = "#d9a066"
HONEY_DARK = "#b57a45"
CREAM = "#f3e9d6"
TEAL = "#4fa3a5"
BRASS = "#d6a84e"
PLAID_BEIGE = "#e9d2b4"
PLAID_RUST = "#c98d6e"
SPINES = ["#b8574a", "#4f7f8f", "#d8b450", "#6e8a5c", "#8a6a5a", "#3f6f6a"]


def P(x, y, z):
    """Room coordinates (y up, z to the camera) to Blender's (z up)."""
    return Vector((x, -z, y))


def srgb(hex_color):
    c = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def jitter(hex_color, amount=0.06):
    """The same colour, a little lighter or darker: no two logs alike."""
    c = [int(hex_color[i:i + 2], 16) for i in (1, 3, 5)]
    f = 1 + rng.uniform(-amount, amount)
    return "#" + "".join(f"{max(0, min(255, int(v * f))):02x}" for v in c)


# --------------------------------------------------------------------------
# Textures, painted in numpy. Tiling ones are near-white so the vertex colour
# tints them; the rug, plaid and rings carry their own pattern.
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
    """Long, calm grain along u, bent by a low noise, a few darker rings."""
    yy, _ = np.mgrid[0:size, 0:size]
    bend = (tile_noise(size, 2, 1) - 0.5) * size * 0.06 + (tile_noise(size, 5, 2) - 0.5) * size * 0.015
    row = ((yy + bend).astype(int)) % size
    streak = tile_noise(size, 40, 3, octaves=2)[:, 0][row]
    rings = tile_noise(size, 9, 4, octaves=1)[:, 0][row]
    v = 0.92 + 0.07 * (streak - 0.5) - 0.06 * np.clip((rings - 0.6) * 5, 0, 1)
    v += 0.04 * (tile_noise(size, 3, 5) - 0.5)
    return np.clip(np.stack([v, v * 0.98, v * 0.95], -1), 0, 1)


def tex_herringbone(size=1024, k=4, n=8):
    """Planks at 45 degrees in a herringbone, each its own tone, with soft
    rounded edges and thin dark gaps. Seamless: n is a multiple of k."""
    span = math.sqrt(2) * n
    xs = (np.arange(size) + 0.5) / size * span
    X, Y = np.meshgrid(xs, xs)
    px, py = (X + Y) / math.sqrt(2), (Y - X) / math.sqrt(2)
    i, j = np.floor(px).astype(np.int64), np.floor(py).astype(np.int64)
    d = np.mod(i - j, 2 * k)
    horiz = d < k
    i0 = np.where(horiz, i - d, i)
    j0 = np.where(horiz, j, j - (2 * k - 1 - d))
    u = np.where(horiz, (px - i0) / k, (py - j0) / k)
    v = np.where(horiz, py - np.floor(py), px - np.floor(px))
    h = (np.mod(i0, n) * 73856093) ^ (np.mod(j0, n) * 19349663) ^ (horiz.astype(np.int64) * 83492791)
    tone = 0.84 + 0.14 * ((h % 1000) / 1000.0)
    grain = 0.035 * np.sin(2 * math.pi * (v * 3 + 0.4 * np.sin(u * 7 + (h % 17))))
    grain += 0.025 * (tile_noise(size, 64, 61, octaves=2) - 0.5)
    val = tone + grain
    ev = np.minimum(v, 1 - v)
    eu = np.minimum(u * k, (1 - u) * k)
    edge = np.minimum(ev, eu)
    val *= 1 - 0.35 * np.exp(-(edge / 0.06) ** 2)
    val = np.where(edge < 0.02, 0.5, val)
    return np.clip(np.stack([val, val * 0.97, val * 0.92], -1), 0, 1)


def tex_fabric(size=256):
    x = np.arange(size)[None, :]
    y = np.arange(size)[:, None]
    weave = (np.sin(x * 2 * math.pi / 4) * np.sin(y * 2 * math.pi / 4)) * 0.035
    v = 0.92 + weave + 0.08 * (tile_noise(size, 6, 11) - 0.5) + 0.05 * (tile_noise(size, 48, 12) - 0.5)
    return np.clip(np.stack([v, v, v * 0.98], -1), 0, 1)


def tex_plaid(size=256):
    """A soft tartan: wide light and dark bands both ways, thin lines, twill."""
    t = np.arange(size) / size
    f = np.mod(t * 4, 1)
    wide = (f < 0.5).astype(float)
    thin = ((f > 0.72) & (f < 0.77)).astype(float)
    v = 1.0 - 0.16 * (wide[None, :] + wide[:, None]) - 0.12 * np.maximum(thin[None, :], thin[:, None])
    yy, xx = np.mgrid[0:size, 0:size]
    v += 0.03 * np.sin((xx + yy) * 2 * math.pi / 6)
    v += 0.05 * (tile_noise(size, 16, 71) - 0.5)
    return np.clip(np.stack([v, v * 0.97, v * 0.93], -1), 0, 1)


def tex_smooth(size=128):
    v = 0.94 + 0.05 * (tile_noise(size, 3, 21) - 0.5) + 0.03 * (tile_noise(size, 16, 22) - 0.5)
    return np.clip(np.stack([v, v, v * 0.985], -1), 0, 1)


def tex_leafcard(size=256):
    """A leaf laid along u: a pale midrib, curved veins, a lighter rim."""
    v, u = np.mgrid[0:size, 0:size] / size
    off = np.abs(v - 0.5) * 2
    val = 0.8 + 0.1 * off + 0.05 * (tile_noise(size, 6, 81) - 0.5)
    val += 0.25 * np.exp(-((v - 0.5) / 0.02) ** 2) * (u > 0.02)
    veins = np.abs(np.mod(u * 7 - off * 1.6, 1) - 0.5)
    val += 0.1 * np.exp(-(veins / 0.05) ** 2) * (off < 0.85) * (off > 0.06)
    val += 0.08 * np.clip((off - 0.85) * 6, 0, 1)
    return np.clip(np.stack([val, val, val * 0.92], -1), 0, 1)


def tex_rings(size=256):
    """The cut face of a log: growth rings, a crack, a band of bark."""
    v, u = np.mgrid[0:size, 0:size] / size
    dx, dy = u - 0.5, v - 0.5
    r = np.hypot(dx, dy) * 2
    a = np.arctan2(dy, dx)
    wob = 0.03 * np.sin(a * 5) + 0.02 * (tile_noise(size, 4, 91) - 0.5)
    rings = 0.5 + 0.5 * np.sin((r + wob) * 2 * math.pi * 9)
    img = rgb("#f0cf9c")[None, None, :] * (0.9 + 0.1 * rings)[..., None]
    img *= (1 - 0.18 * np.exp(-(r / 0.08) ** 2))[..., None]
    crack = (np.abs(a - 0.9) < 0.04 * (1 - r)) & (r < 0.7) & (r > 0.1)
    img[crack] *= 0.6
    img[r > 0.86] = rgb("#8a5a35")
    img[(r > 0.82) & (r <= 0.86)] = rgb("#c99560")
    return np.clip(img, 0, 1)


def tex_rug(size=512):
    """A cream rug with a teal border and teal flowers and leaves, like a
    Hawaiian quilt; fitted once over the whole rug."""
    yy, xx = np.mgrid[0:size, 0:size] / size
    img = np.tile(rgb("#f6efe2"), (size, size, 1)).astype(float)
    edge = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy))
    teal, light = rgb("#3f9aa6"), rgb("#8acfd0")
    img[edge < 0.06] = teal
    img[(edge >= 0.075) & (edge < 0.085)] = light
    inside = edge > 0.09

    def flower(cx, cy, s, color):
        d = np.hypot((xx - cx) * 1.28, yy - cy)
        a = np.arctan2(yy - cy, (xx - cx) * 1.28)
        img[(d < s * (0.62 + 0.38 * np.abs(np.cos(2.5 * a)))) & inside] = color
        img[(d < s * 0.22) & inside] = rgb("#f6efe2")

    def leaf(cx, cy, s, ang):
        c, sn = math.cos(ang), math.sin(ang)
        lx = (xx - cx) * 1.28 * c + (yy - cy) * sn
        ly = -(xx - cx) * 1.28 * sn + (yy - cy) * c
        shape = ((lx / s) ** 2 + (ly / (s * 0.5)) ** 2 < 1) & inside
        img[shape] = teal
        img[shape & (np.abs(ly) < s * 0.04)] = light

    for cx, cy in ((0.18, 0.2), (0.82, 0.2), (0.18, 0.8), (0.82, 0.8)):
        for k in range(4):
            a = k * math.pi / 2 + 0.4
            leaf(cx + 0.085 * math.cos(a) / 1.28, cy + 0.085 * math.sin(a), 0.06, a)
        flower(cx, cy, 0.06, teal)
    for k in range(8):
        a = k * math.pi / 4
        leaf(0.5 + 0.16 * math.cos(a) / 1.28, 0.5 + 0.16 * math.sin(a), 0.075, a)
    flower(0.5, 0.5, 0.09, teal)
    flower(0.5, 0.5, 0.045, light)
    for cx in (0.34, 0.66):
        flower(cx, 0.17, 0.035, light)
        flower(cx, 0.83, 0.035, light)
    img *= (0.95 + 0.07 * (tile_noise(size, 64, 52, octaves=2) - 0.5))[..., None]
    return np.clip(img, 0, 1)



def tex_pages(size=64):
    """Page edges: fine lines across u, a little uneven."""
    u = np.arange(size)
    v = 0.93 + 0.05 * np.sin(u * 2 * math.pi / 4) + 0.03 * (tile_noise(size, 8, 31)[0] - 0.5)
    img = np.tile(v[None, :], (size, 1))
    return np.clip(np.stack([img, img * 0.97, img * 0.9], -1), 0, 1)


def tex_cotton(size=256):
    """Brushed cotton: a fine soft weave and long, faint wrinkles."""
    yy, xx = np.mgrid[0:size, 0:size]
    weave = 0.025 * np.sin(xx * 2 * math.pi / 3) * np.sin(yy * 2 * math.pi / 3)
    wr = tile_noise(size, 3, 41)
    wrinkles = 0.06 * np.abs(np.sin((xx * 0.6 + yy * 0.25 + wr * size * 0.5) * 2 * math.pi / size * 5)) ** 6
    v = 0.95 + weave - wrinkles + 0.04 * (tile_noise(size, 24, 42) - 0.5)
    return np.clip(np.stack([v, v * 0.99, v * 0.97], -1), 0, 1)


def tex_quilt(size=256):
    """The duvet: a soft plaid with stitched quilting lines and puffs."""
    base = tex_plaid(size)
    yy, xx = np.mgrid[0:size, 0:size] / size
    cell = 0.5
    sx, sy = np.mod(xx, cell) / cell, np.mod(yy, cell) / cell
    puff = (np.sin(math.pi * sx) * np.sin(math.pi * sy)) ** 0.5
    stitch = ((np.minimum(sx, 1 - sx) < 0.012) | (np.minimum(sy, 1 - sy) < 0.012)) & (np.mod((xx + yy) * size, 6) < 3.5)
    base *= (0.86 + 0.14 * puff)[..., None]
    base[stitch] *= 0.75
    return np.clip(base, 0, 1)


def tex_knit(size=256):
    """Cable knit: columns of little V stitches and a twisted cable."""
    yy, xx = np.mgrid[0:size, 0:size]
    col = np.mod(xx, 16) / 16
    row = np.mod(yy + np.abs(col - 0.5) * 16, 12) / 12
    v = 0.82 + 0.16 * np.sin(math.pi * row) ** 0.6 * (0.6 + 0.4 * np.sin(math.pi * col))
    cable = np.mod(xx, 64) < 20
    twist = np.sin((yy / 24 + (np.mod(xx, 64) / 20)) * math.pi) ** 2
    v = np.where(cable, 0.8 + 0.2 * twist, v)
    v *= 1 - 0.18 * (np.mod(xx, 64) == 21)
    return np.clip(np.stack([v, v, v], -1), 0, 1)


def load_image(name):
    path = os.path.join(ROOT, "tools", "blender", "textures", name)
    img = bpy.data.images.load(path)
    img.pack()
    return img


def make_image(name, pixels):
    h, w, _ = pixels.shape
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.concatenate([pixels, np.ones((h, w, 1))], -1)
    img.pixels.foreach_set(rgba[::-1].astype(np.float32).ravel())
    img.file_format = "PNG"
    img.pack()
    return img


def make_material(name, image, rough=0.85, emission=None, double=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = not double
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
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    return m


# World size of one texture repeat, per material (None: the piece's own UVs).
TILE = {"wood": 0.9, "floor": 2.036, "fabric": 0.35, "plaid": 0.42, "smooth": 1.0, "glow": 1.0,
        "rug": None, "leaf": None, "rings": None, "pages": None, "cotton": 0.35, "quilt": 0.5,
        "knit": 0.3, "glaze": 1.0, "books": None, "posters": None, "coffee": None}
MATS = {}


def build_materials():
    MATS["wood"] = make_material("room-wood", make_image("wood", tex_wood()), 0.7)
    MATS["floor"] = make_material("room-floor", make_image("floor", tex_herringbone()), 0.6)
    MATS["fabric"] = make_material("room-fabric", make_image("fabric", tex_fabric()), 0.95)
    MATS["plaid"] = make_material("room-plaid", make_image("plaid", tex_plaid()), 0.95)
    MATS["smooth"] = make_material("room-smooth", make_image("smooth", tex_smooth()), 0.6)
    MATS["leaf"] = make_material("room-leaf", make_image("leafcard", tex_leafcard()), 0.7, double=True)
    MATS["rings"] = make_material("room-rings", make_image("rings", tex_rings()), 0.8)
    MATS["rug"] = make_material("room-rug", make_image("rug", tex_rug()), 0.95)
    MATS["glow"] = make_material("room-glow", make_image("glow", np.ones((8, 8, 3))), 0.5, emission=(1.0, 0.86, 0.6))
    MATS["pages"] = make_material("room-pages", make_image("pages", tex_pages()), 0.9)
    MATS["cotton"] = make_material("room-cotton", make_image("cotton", tex_cotton()), 0.95)
    MATS["quilt"] = make_material("room-quilt", make_image("quilt", tex_quilt()), 0.95)
    MATS["knit"] = make_material("room-knit", make_image("knit", tex_knit()), 0.95)
    MATS["glaze"] = make_material("room-glaze", make_image("glaze", tex_smooth()), 0.25)
    MATS["books"] = make_material("room-books", load_image("books.png"), 0.7)
    MATS["posters"] = make_material("room-posters", load_image("posters.png"), 0.6)
    MATS["coffee"] = make_material("room-coffee", load_image("coffee.png"), 0.12)


# --------------------------------------------------------------------------
# Shapes.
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


def place(obj, x, y, z, rot=(0, 0, 0)):
    """rot: turn around room x, then y (yaw), then z, like three.js."""
    rx, ry, rz = rot
    m = Matrix.Translation(P(x, y, z)) @ Matrix.Rotation(ry, 4, "Z") @ Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(-rz, 4, "Y")
    obj.data.transform(m)


def apply_subsurf(obj, level):
    mod = obj.modifiers.new("soft", "SUBSURF")
    mod.levels = mod.render_levels = level
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.clear()
    old = obj.data
    obj.data = me
    bpy.data.meshes.remove(old)


def soft(w, h, d, x, y, z, mat="wood", color="#ffffff", r=0.08, level=1, puff=0.0, rot=(0, 0, 0)):
    """A soft, rounded box (support loops + subdivision): w along x, h up,
    d along z. puff swells the top (and a little the bottom), like a pillow."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((w, d, h)), verts=bm.verts)
    r = min(r, 0.42 * min(w, h, d))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=1, profile=0.5, affect="EDGES", clamp_overlap=True)
    obj = new_obj("soft", bm)
    apply_subsurf(obj, level)
    if puff:
        for v in obj.data.vertices:
            nx, ny = v.co.x / (w / 2), v.co.y / (d / 2)
            f = max(0.0, 1 - nx * nx) * max(0.0, 1 - ny * ny)
            v.co.z += puff * f * (1.0 if v.co.z > 0 else -0.35)
    place(obj, x, y, z, rot)
    return finish(obj, mat, color)


def rbox(w, h, d, x, y, z, mat="wood", color="#ffffff", r=None, rot=(0, 0, 0), seg=2):
    """A plain bevelled box for small or flat pieces."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((w, d, h)), verts=bm.verts)
    if r is None:
        r = min(0.03, 0.3 * min(w, h, d))
    if r > 0.0005:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    obj = new_obj("box", bm)
    place(obj, x, y, z, rot)
    return finish(obj, mat, color)


def cyl_mesh(radius, length, verts=16, cap=0.5, top=None, cap_seg=3):
    """A cylinder along Blender z, centred, with rounded caps (cap is the
    rounding as a share of the radius)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=radius,
                          radius2=radius if top is None else top, depth=length)
    r = min(radius * cap, length * 0.45)
    if r > 0.002:
        rims = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.link_faces[0].normal.dot(e.link_faces[1].normal)) < 0.5]
        bmesh.ops.bevel(bm, geom=rims, offset=r, segments=cap_seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    return new_obj("cyl", bm)


def cyl(radius, height, x, y, z, mat="wood", color="#ffffff", top=None, verts=16, cap=0.5, rot=(0, 0, 0)):
    """A cylinder standing on room y, centred at (x, y, z)."""
    obj = cyl_mesh(radius, height, verts, cap, top)
    place(obj, x, y, z, rot)
    return finish(obj, mat, color)


def log(a, b, radius, color=PINE, mat="wood", verts=12, cap=0.6, cap_seg=2):
    """A round log from a to b (room points) with rounded ends."""
    a, b = Vector(a), Vector(b)
    d = b - a
    obj = cyl_mesh(radius, d.length, verts, cap, cap_seg=cap_seg)
    q = Vector((0, 0, 1)).rotation_difference(P(*d).normalized())
    obj.data.transform(Matrix.Translation(P(*((a + b) / 2))) @ q.to_matrix().to_4x4())
    return finish(obj, mat, color)


def rod(a, b, radius, color, mat="smooth", verts=6):
    """A thin rod (wire, stem, cord): no caps to speak of."""
    return log(a, b, radius, color, mat, verts, cap=0, cap_seg=1)


def post(x, z, y0, height, radius, color=PINE):
    """An upright log with a domed top, as on a cabin bed."""
    log((x, y0, z), (x, y0 + height, z), radius, color, verts=14, cap=0.95, cap_seg=3)


def ball(radius, x, y, z, mat="smooth", color="#ffffff", scale=(1, 1, 1), subdiv=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    sx, sy, sz = scale
    bmesh.ops.scale(bm, vec=Vector((sx, sz, sy)), verts=bm.verts)
    obj = new_obj("ball", bm)
    place(obj, x, y, z)
    return finish(obj, mat, color)


def disc(radius, x, y, z, mat="rings", color="#ffffff", verts=20):
    """A flat disc facing up with its own radial UVs (a log's cut face)."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    centre = bm.verts.new((0, 0, 0))
    ring = [bm.verts.new((radius * math.cos(2 * math.pi * k / verts), radius * math.sin(2 * math.pi * k / verts), 0)) for k in range(verts)]
    for k in range(verts):
        f = bm.faces.new((centre, ring[k], ring[(k + 1) % verts]))
        for loop in f.loops:
            co = loop.vert.co
            loop[uvl].uv = (0.5 + co.x / radius / 2, 0.5 + co.y / radius / 2)
    obj = new_obj("disc", bm)
    place(obj, x, y, z)
    return finish(obj, mat, color, uv="own")


def pot(x, y0, z, radius, height, color=TEAL):
    """A round ceramic pot: swelling body, rolled rim, soil."""
    cyl(radius * 0.8, height * 0.85, x, y0 + height * 0.43, z, "smooth", color, top=radius, verts=16, cap=0.35)
    cyl(radius * 1.06, height * 0.18, x, y0 + height * 0.9, z, "smooth", color, verts=16, cap=0.6)
    cyl(radius * 0.9, 0.02, x, y0 + height * 0.97, z, "fabric", "#6b4a32", verts=16, cap=0)


def leaf(base, yaw, pitch, length, width, color="#5e9b4f", droop=0.25, fold=0.22, segs=(5, 4)):
    """One leaf: a curved, folded blade along its midrib (shown from both
    sides), with its own UVs for the vein texture. base is the stem point
    (room), yaw turns it around the vertical, pitch tilts it up."""
    nl, nw = segs
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    grid, uvs = [], {}
    for i in range(nl + 1):
        t = i / nl
        half = width / 2 * (math.sin(math.pi * min(0.97, 0.08 + t * 0.92)) ** 0.75)
        row = []
        for j in range(nw + 1):
            s = -1 + 2 * j / nw
            v = bm.verts.new((t * length, s * half, -droop * length * t * t + fold * abs(s) * half))
            uvs[v] = (t, (s + 1) / 2)
            row.append(v)
        grid.append(row)
    for i in range(nl):
        for j in range(nw):
            f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
            for loop in f.loops:
                loop[uvl].uv = uvs[loop.vert]
    obj = new_obj("leaf", bm)
    obj.data.transform(Matrix.Translation(P(*base)) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(-pitch, 4, "Y"))
    return finish(obj, "leaf", color, uv="own")


def bush(cx, y0, cz, count, height, spread, length, width, colors, seed, droop=0.3, pitch=(0.2, 0.9)):
    """Leaves spiralling up a stem: a leafy plant, not a ball."""
    r = random.Random(seed)
    for k in range(count):
        t = (k + 0.5) / count
        yaw = k * 2.39996 + r.uniform(-0.2, 0.2)
        y = y0 + height * (0.15 + 0.85 * t) + r.uniform(-0.03, 0.03)
        off = spread * (1 - t * 0.6) * 0.3
        base = (cx + math.cos(yaw) * off, y, cz - math.sin(yaw) * off)
        size = 1 - 0.35 * t
        leaf(base, yaw, r.uniform(*pitch), length * size, width * size, r.choice(colors), droop=droop)



# --------------------------------------------------------------------------
# Pieces with their own UVs: books, mug, cloth, pillows, pictures.
# --------------------------------------------------------------------------
def to_room(p, yaw=0.0, lying=False, roll=0.0):
    """A local point (room axes) turned: lying puts its z axis up, roll
    tips it around x, yaw turns it around the vertical (like three.js)."""
    x, y, z = p
    if lying:
        y, z = z, -y
    if roll:
        c, s = math.cos(roll), math.sin(roll)
        y, z = y * c - z * s, y * s + z * c
    c, s = math.cos(yaw), math.sin(yaw)
    return x * c + z * s, y, -x * s + z * c


def uv_mesh(name, boxes, at, yaw=0.0, lying=False, roll=0.0):
    """Closed boxes from local corners, each face's UVs from uvfun(axis, sign,
    local point). Returns the object; the caller finishes it."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    for lo, hi, uvfun in boxes:
        corners = {}
        for ix in (0, 1):
            for iy in (0, 1):
                for iz in (0, 1):
                    local = (hi[0] if ix else lo[0], hi[1] if iy else lo[1], hi[2] if iz else lo[2])
                    rx, ry, rz = to_room(local, yaw, lying, roll)
                    corners[(ix, iy, iz)] = (bm.verts.new(P(at[0] + rx, at[1] + ry, at[2] + rz)), local)
        faces = (
            (0, 1, [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)]), (0, -1, [(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)]),
            (1, 1, [(0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)]), (1, -1, [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)]),
            (2, 1, [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)]), (2, -1, [(0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)]),
        )
        for axis, sign, keys in faces:
            f = bm.faces.new([corners[k][0] for k in keys])
            for loop, k in zip(f.loops, keys):
                loop[uvl].uv = uvfun(axis, sign, corners[k][1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_obj(name, bm)


BOOK_COLS, BOOK_ROWS, BOOK_SPINE = 8, 5, 40 / 128
NORMAL_BOOKS = list(range(16))
SERIES = {"lamina": 16, "folha": 24, "maldicao": 32}


def book(cell, T, Hh, D, x, y, z, yaw=0.0, lying=False, roll=0.0):
    """A hardback: two cover boards and a spine that stand a little proud of
    a cream page block (its lines show at the top and the fore-edge). The
    covers and spine show one cell of the book atlas: title up the spine,
    title and emblem on the front. Local axes: thickness T along z, height
    Hh along y, depth D along x, the spine at -x. (x, y, z) is the centre."""
    col, row = cell % BOOK_COLS, cell // BOOK_COLS
    u0, v0 = col / BOOK_COLS, 1 - (row + 1) / BOOK_ROWS
    cu, cv = 1 / BOOK_COLS, 1 / BOOK_ROWS
    b = min(0.005, T * 0.14)
    o = min(0.004, Hh * 0.03)

    def cover(axis, sign, p):
        lx, ly, lz = p
        v = v0 + min(max((ly + Hh / 2) / Hh, 0.0), 1.0) * cv
        if axis == 2:
            t = (lx + D / 2) / D if sign > 0 else (D / 2 - lx) / D
            return (u0 + (BOOK_SPINE + min(max(t, 0.0), 1.0) * (1 - BOOK_SPINE)) * cu, v)
        if axis == 0 and sign < 0:
            return (u0 + min(max((lz + T / 2) / T, 0.0), 1.0) * BOOK_SPINE * cu, v)
        return (u0 + (BOOK_SPINE + 0.03) * cu, v0 + 0.03 * cv)

    def pages(axis, sign, p):
        lx, ly, lz = p
        return (lz * 500, (ly if axis == 0 else lx) * 3)

    yb = (-Hh / 2 - o, Hh / 2 + o)
    obj = uv_mesh("book", [
        ((-D / 2, yb[0], T / 2 - b), (D / 2 + o, yb[1], T / 2), cover),
        ((-D / 2, yb[0], -T / 2), (D / 2 + o, yb[1], -T / 2 + b), cover),
        ((-D / 2, yb[0], -T / 2 + b * 0.5), (-D / 2 + b, yb[1], T / 2 - b * 0.5), cover),
    ], (x, y, z), yaw, lying, roll)
    finish(obj, "books", "#ffffff", uv="own", smooth=False)
    obj = uv_mesh("pages", [((-D / 2 + b, -Hh / 2, -T / 2 + b), (D / 2 - 0.001, Hh / 2, T / 2 - b), pages)], (x, y, z), yaw, lying, roll)
    finish(obj, "pages", "#fbf3e2", uv="own", smooth=False)


def book_row(cells, z0, y0, x, depth=0.2, yaw=0.0, direction=1, seed=0):
    """Books standing in a row along z from z0, spines facing -x (yaw 0)
    or +x (yaw pi). cells holds (cell, thickness, height) tuples."""
    r = random.Random(seed)
    z = z0
    for cell, T, Hh in cells:
        z += direction * (T / 2 + 0.002)
        book(cell, T, Hh, depth * r.uniform(0.92, 1.0), x, y0 + Hh / 2 + 0.004, z, yaw=yaw)
        z += direction * (T / 2 + 0.002)
    return z


def lathe(profile, x, y0, z, mat, color, steps=24):
    """A turned shape: profile is (radius, height) points, spun about y."""
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0, h)) for r, h in profile]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * math.pi, steps=steps, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_obj("lathe", bm)
    place(obj, x, y0, z)
    return finish(obj, mat, color)


def tube(points, radius, color, mat="smooth", sides=8):
    """A tube swept along room points (a handle, a vine)."""
    bm = bmesh.new()
    rings = []
    pts = [Vector(p) for p in points]
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = t.cross(Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0))).normalized()
        b2 = t.cross(a).normalized()
        rings.append([bm.verts.new(P(*(p + (a * math.cos(2 * math.pi * k / sides) + b2 * math.sin(2 * math.pi * k / sides)) * radius))) for k in range(sides)])
    for i in range(len(rings) - 1):
        for k in range(sides):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k]))
    for ring in (rings[0], rings[-1]):
        bm.faces.new(ring)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(new_obj("tube", bm), mat, color)


MUG_R, MUG_H = 0.042, 0.1


def mug(x, y0, z, yaw=0.0, color=CREAM, band=TEAL, saucer=True):
    """A glazed mug of coffee on a saucer: turned walls with a real lip, a
    loop handle and a glossy brew just under the rim (the page adds steam).
    Nothing in it shares a plane, so nothing flickers."""
    if saucer:
        lathe([(0.0, 0.0), (0.05, 0.0), (0.066, 0.006), (0.078, 0.014), (0.074, 0.016), (0.05, 0.009), (0.0, 0.009)], x, y0, z, "glaze", color)
        y0 += 0.009
    R, H = MUG_R, MUG_H
    lathe([(0.0, 0.0), (R * 0.82, 0.0), (R * 0.95, 0.004), (R, 0.02), (R * 1.03, H - 0.004), (R * 1.0, H), (R * 0.9, H),
           (R * 0.88, H - 0.006), (R * 0.87, H - 0.016)], x, y0, z, "glaze", color)
    lathe([(R * 1.012, H * 0.62), (R * 1.035, H * 0.63), (R * 1.04, H * 0.74), (R * 1.016, H * 0.75)], x, y0, z, "glaze", band)
    disc(R * 0.875, x, y0 + H - 0.0155, z, "coffee", "#ffffff", verts=20)
    c, s = math.cos(yaw), math.sin(yaw)
    handle = []
    for k in range(9):
        a = -math.pi / 2 + math.pi * k / 8
        lx, ly = R * 0.98 + 0.026 * math.cos(a), H * 0.52 + 0.03 * math.sin(a)
        handle.append((x + lx * c, y0 + ly, z - lx * s))
    tube(handle, 0.0075, color, "glaze")


def drape(cx, z0, z1, top, half, hang, mat, color, thick=0.035, quilt=0.0, seed=1, cols=30, rows=22, round_r=0.09, foot=0.0):
    """A cloth laid over a bed: flat on top, rounding over the edge and
    hanging down both sides in soft folds, with a wavy hem. quilt puffs the
    top in squares; foot rounds the far (z1) end down over the edge."""
    r = random.Random(seed)
    phase = [r.uniform(0, 6.28) for _ in range(4)]
    arc = math.pi / 2 * round_r
    span = half + arc + hang
    bm = bmesh.new()
    grid = []
    for j in range(rows + 1):
        v = j / rows
        zz = z0 + (z1 - z0) * v
        row = []
        for i in range(cols + 1):
            s = -span + 2 * span * i / cols
            a = abs(s)
            sign = 1 if s >= 0 else -1
            if a <= half:
                x, y = a, 0.0
                if quilt:
                    y += quilt * (abs(math.sin(math.pi * a / 0.22)) * abs(math.sin(math.pi * (zz - z0) / 0.22))) ** 0.5
            elif a <= half + arc:
                th = (a - half) / round_r
                x, y = half + round_r * math.sin(th), -round_r * (1 - math.cos(th))
            else:
                k = (a - half - arc) / hang
                fold = 0.022 * math.sin(zz * 22 + phase[0] + sign) + 0.012 * math.sin(zz * 47 + phase[1])
                x = half + round_r + fold * k
                y = -round_r - (a - half - arc) - 0.025 * k * (0.5 + 0.5 * math.sin(zz * 15 + phase[2] + sign))
            if foot and zz > z1 - foot:
                k = (zz - (z1 - foot)) / foot
                y -= round_r * (1 - math.cos(k * math.pi / 2)) * 0.9
            row.append(bm.verts.new(P(cx + sign * x, top + y, zz)))
        grid.append(row)
    for j in range(rows):
        for i in range(cols):
            bm.faces.new((grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_obj("drape", bm)
    mod = obj.modifiers.new("thick", "SOLIDIFY")
    mod.thickness = thick
    mod.offset = 1.0
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.clear()
    old = obj.data
    obj.data = me
    bpy.data.meshes.remove(old)
    # Face the cloth up: the solidified shell may come out inside-out.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    return finish(obj, mat, color)


def pillow(w, d, h, x, y, z, mat="cotton", color=CREAM, rot=(0, 0, 0), n=10, seed=2):
    """A plump pillow: fat in the middle, thin at a seam all round, its
    corners pulled out into soft ears, a few creases on top."""
    r = random.Random(seed)
    ph = [r.uniform(0, 6.28) for _ in range(3)]
    bm = bmesh.new()
    top, bottom = {}, {}
    for i in range(n + 1):
        for j in range(n + 1):
            a, b = -1 + 2 * i / n, -1 + 2 * j / n
            px = a * w / 2 * (1 + 0.07 * b * b)
            pz = b * d / 2 * (1 + 0.07 * a * a)
            f = max(0.0, (1 - a * a) * (1 - b * b)) ** 0.42
            crease = 0.006 * math.sin(a * 5 + ph[0]) * math.sin(b * 4 + ph[1]) * f
            edge = i in (0, n) or j in (0, n)
            top[i, j] = bm.verts.new((px, -pz, h / 2 * f + crease))
            bottom[i, j] = top[i, j] if edge else bm.verts.new((px, -pz, -h / 2 * f * 0.85))
    for i in range(n):
        for j in range(n):
            bm.faces.new((top[i, j], top[i + 1, j], top[i + 1, j + 1], top[i, j + 1]))
            bm.faces.new((bottom[i, j + 1], bottom[i + 1, j + 1], bottom[i + 1, j], bottom[i, j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_obj("pillow", bm)
    apply_subsurf(obj, 1)
    place(obj, x, y, z, rot)
    return finish(obj, mat, color)


def picture(cell, w, h, at, normal, frame=HONEY_DARK, depth=0.03):
    """A framed poster on a wall: normal is the axis it faces ('+z', '+x' or
    '-x'). The frame stands off the logs' crest, and the print stands off the
    frame's back, so nothing shares a plane."""
    col, row = cell % 4, cell // 4
    u0, v0 = col / 4, 1 - (row + 1) / 2
    yaw = {"+z": 0.0, "+x": math.pi / 2, "-x": -math.pi / 2}[normal]
    border = 0.035
    cx, cy, cz = at

    def wood(axis, sign, p):
        return (p[0] * 1.1, p[1] * 1.1)

    def art(axis, sign, p):
        if axis == 2 and sign > 0:
            return (u0 + (p[0] / w + 0.5) / 4, v0 + (p[1] / h + 0.5) / 2)
        return (u0 + 0.01, v0 + 0.01)

    W, Hh = w / 2 + border, h / 2 + border
    boxes = [((-W, -Hh, 0), (W, -h / 2, depth), wood), ((-W, h / 2, 0), (W, Hh, depth), wood),
             ((-W, -h / 2, 0), (-w / 2, h / 2, depth), wood), ((w / 2, -h / 2, 0), (W, h / 2, depth), wood)]
    obj = uv_mesh("frame", boxes, (cx, cy, cz), yaw)
    finish(obj, "wood", frame, uv="own", smooth=False)
    obj = uv_mesh("print", [((-w / 2, -h / 2, 0.004), (w / 2, h / 2, depth * 0.6), art)], (cx, cy, cz), yaw)
    finish(obj, "posters", "#ffffff", uv="own", smooth=False)


# --------------------------------------------------------------------------
# The cabin.
# --------------------------------------------------------------------------
LOG_R = 0.16
LOG_STEP = 0.29


def wall_rows():
    y, rows = LOG_R * 0.9, []
    while y < H + 0.05:
        rows.append(y)
        y += LOG_STEP
    return rows


def shell():
    part("shell")
    rbox(maxX - minX, 0.1, maxZ - minZ, 0, -0.05, (minZ + maxZ) / 2, "floor", "#f0c890", r=0.0)
    rbox(maxX - minX, 0.1, maxZ - minZ, 0, H + 0.05, (minZ + maxZ) / 2, "wood", "#e9c999", r=0.0)
    for x in np.arange(minX + 0.3, maxX, 0.6):
        rbox(0.025, 0.012, maxZ - minZ, float(x), H - 0.006, (minZ + maxZ) / 2, "wood", "#b98757", r=0.0)
    for z in (-0.6, 2.6, 5.8):
        log((minX, H - 0.16, z), (maxX, H - 0.16, z), 0.14, jitter(HONEY), verts=14)
    for x, z in ((minX + 0.04, minZ + 0.04), (maxX - 0.04, minZ + 0.04), (minX + 0.04, maxZ - 0.04), (maxX - 0.04, maxZ - 0.04)):
        log((x, 0, z), (x, H, z), 0.2, HONEY, verts=14, cap=0.2)


def wlog(a, b, color):
    log(a, b, LOG_R, color, verts=10, cap=0.5, cap_seg=1)


def wall_panels():
    """Walls of round logs. Their crest is flush with the wall's plane, so the
    page's posters still hang on them."""
    part("wall-panels")
    back, left, right, front = minZ - LOG_R, minX - LOG_R, maxX + LOG_R, maxZ + LOG_R
    for k, y in enumerate(wall_rows()):
        base = PINE if k % 2 else PINE_LIGHT
        c = lambda: jitter(base, 0.05)
        if WIN["y0"] - LOG_R * 0.6 < y < WIN["y1"] + LOG_R * 0.6:
            wlog((minX - 0.35, y, back), (WIN["x0"] - 0.1, y, back), c())
            wlog((WIN["x1"] + 0.1, y, back), (maxX + 0.35, y, back), c())
        else:
            wlog((minX - 0.35, y, back), (maxX + 0.35, y, back), c())
        wlog((left, y, minZ - 0.35), (left, y, maxZ + 0.35), c())
        wlog((minX - 0.35, y, front), (maxX + 0.35, y, front), c())
        if y < DOOR["top"] + LOG_R * 0.6:
            wlog((right, y, minZ - 0.35), (right, y, DOOR["z0"] - 0.08), c())
            wlog((right, y, DOOR["z1"] + 0.08), (right, y, maxZ + 0.35), c())
        else:
            wlog((right, y, minZ - 0.35), (right, y, maxZ + 0.35), c())


def window():
    part("window")
    x0, x1, y0, y1 = WIN["x0"], WIN["x1"], WIN["y0"], WIN["y1"]
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    z = minZ - 0.12
    # A deep, rounded wooden frame with a grid of panes and a broad sill.
    for x in (x0 - 0.07, x1 + 0.07):
        soft(0.16, y1 - y0 + 0.3, 0.4, x, cy, z, "wood", HONEY, r=0.05)
    for y in (y0 - 0.07, y1 + 0.08):
        soft(x1 - x0 + 0.46, 0.16, 0.37, cx, y, z - 0.01, "wood", HONEY, r=0.05)
    for k in (1, 2):
        rbox(0.05, y1 - y0, 0.06, x0 + (x1 - x0) * k / 3, cy, minZ - 0.2, "wood", PINE_LIGHT, r=0.02)
        rbox(x1 - x0, 0.05, 0.06, cx, y0 + (y1 - y0) * k / 3, minZ - 0.2, "wood", PINE_LIGHT, r=0.02)
    soft(x1 - x0 + 0.7, 0.1, 0.46, cx, y0 - 0.12, minZ + 0.06, "wood", HONEY_DARK, r=0.04)


def door():
    part("door")
    z0, z1, top = DOOR["z0"], DOOR["z1"], DOOR["top"]
    zc, x = (z0 + z1) / 2, maxX - 0.02
    n = 4
    w = (z1 - z0 - 0.08) / n
    for k in range(n):
        rbox(0.07, top - 0.08, w - 0.012, x, (top - 0.08) / 2, z0 + 0.04 + w * (k + 0.5), "wood", jitter(HONEY, 0.05), r=0.025)
    for y in (0.45, top - 0.5):
        rbox(0.05, 0.14, z1 - z0 - 0.2, x - 0.055, y, zc, "wood", HONEY_DARK, r=0.03)
    dy, dz = top - 0.95, z1 - z0 - 0.3
    rbox(0.05, 0.13, math.hypot(dy, dz), x - 0.068, (top - 0.05) / 2, zc, "wood", HONEY_DARK, r=0.03, rot=(-math.atan2(dy, dz), 0, 0))
    ball(0.055, x - 0.12, 1.1, z0 + 0.2, "wood", HONEY_DARK)
    for zz in (z0 - 0.06, z1 + 0.06):
        log((maxX - 0.04, 0, zz), (maxX - 0.04, top + 0.12, zz), 0.1, PINE, cap=0.3)
    log((maxX - 0.04, top + 0.1, z0 - 0.18), (maxX - 0.04, top + 0.1, z1 + 0.18), 0.11, PINE)


def bed():
    part("bed")
    x0, x1, z0, z1 = minX, minX + 2.25, minZ, minZ + 3.0
    bx = (x0 + x1) / 2
    px0, px1 = x0 + 0.14, x1 - 0.14
    hz, fz = z0 + 0.14, z1 - 0.12
    # Four thick posts with domed tops: tall at the head, lower at the foot.
    for x in (px0, px1):
        post(x, hz, 0, 1.25, 0.1, PINE_LIGHT)
        post(x, fz, 0, 0.9, 0.1, PINE_LIGHT)
    # Head and foot: two round rails with spindles between them.
    for z, low, high in ((hz, 0.5, 1.05), (fz, 0.42, 0.76)):
        for y in (low, high):
            log((px0, y, z), (px1, y, z), 0.06, jitter(PINE), cap=0.4)
        for k in range(1, 7):
            x = px0 + (px1 - px0) * k / 7
            log((x, low, z), (x, high, z), 0.032, jitter(PINE_LIGHT, 0.03), verts=8, cap=0.3, cap_seg=1)
    for x in (px0, px1):
        log((x, 0.3, hz), (x, 0.3, fz), 0.075, jitter(PINE), cap=0.4)
    # A deep mattress in a cream fitted sheet.
    mw, mtop = px1 - px0 - 0.16, 0.6
    soft(mw, 0.24, fz - hz - 0.12, bx, mtop - 0.12, (hz + fz) / 2, "cotton", CREAM, r=0.09, puff=0.02)
    # A puffy quilted duvet: flat on top, rounding over the sides and hanging
    # in soft folds, turned down at the head to show its cream lining.
    dz0, dz1 = hz + 0.82, fz - 0.07
    drape(bx, dz0, dz1, mtop + 0.03, mw / 2 - 0.06, 0.13, "quilt", PLAID_BEIGE, thick=0.05, quilt=0.025, seed=3, round_r=0.1, foot=0.16)
    soft(mw + 0.16, 0.09, 0.22, bx, mtop + 0.09, dz0 + 0.02, "cotton", "#f6efe2", r=0.045, puff=0.03)
    # Two big pillows leaning on the headboard, a small plaid cushion in front.
    for x, ry, seed in ((bx - 0.43, 0.06, 4), (bx + 0.43, -0.05, 5)):
        pillow(0.8, 0.52, 0.26, x, mtop + 0.22, hz + 0.22, "cotton", "#f7f1e6", rot=(1.15, ry, 0.02), seed=seed)
    pillow(0.44, 0.4, 0.16, bx + 0.12, mtop + 0.2, hz + 0.5, "quilt", PLAID_RUST, rot=(0.9, -0.25, 0.08), seed=6)
    # A chunky knitted throw across the foot, falling over the near side.
    drape(bx, fz - 0.62, fz - 0.24, mtop + 0.12, mw / 2 - 0.04, 0.18, "knit", "#d99a5b", thick=0.025, seed=7, cols=26, rows=7, round_r=0.12)
    # A manga left open-face down on the duvet.
    book(SERIES["folha"] + 2, 0.03, 0.19, 0.13, bx - 0.3, mtop + 0.12, fz - 0.95, yaw=0.5, lying=True)


def nightstand():
    part("nightstand")
    x, z = minX + 2.65, minZ + 0.34
    # A tree stump: bark sides, a ringed top.
    cyl(0.26, 0.58, x, 0.29, z, "wood", "#9a6a43", top=0.24, verts=18, cap=0.15)
    disc(0.235, x, 0.582, z)
    # The lamp's brass base and stem; the shade glows on the page.
    cyl(0.1, 0.05, x, 0.61, z, "smooth", BRASS, top=0.08, cap=0.4)
    ball(0.05, x, 0.66, z, "smooth", BRASS)
    rod((x, 0.66, z), (x, 0.9, z), 0.014, BRASS)
    mug(x + 0.15, 0.583, z + 0.09, yaw=2.2, color="#c95c45", band=CREAM, saucer=False)
    book(SERIES["maldicao"] + 0, 0.028, 0.19, 0.13, x - 0.11, 0.583 + 0.015, z + 0.07, yaw=0.4, lying=True)


def desk():
    part("desk")
    x0, x1, z0, z1, top = 1.75, 4.65, minZ, minZ + 1.4, 0.92
    dx, dz = (x0 + x1) / 2, (z0 + z1) / 2
    # A thick slab on four round legs with low stretchers.
    soft(x1 - x0, 0.1, z1 - z0, dx, top - 0.02, dz, "wood", HONEY, r=0.045)
    for x in (x0 + 0.16, x1 - 0.16):
        for z in (z0 + 0.22, z1 - 0.16):
            log((x, 0, z), (x, top - 0.06, z), 0.07, jitter(PINE), cap=0.3)
        log((x, 0.22, z0 + 0.22), (x, 0.22, z1 - 0.16), 0.04, PINE, cap=0.3)
    log((x0 + 0.16, 0.22, dz), (x1 - 0.16, 0.22, dz), 0.045, PINE, cap=0.3)
    t = top + 0.03
    rbox(0.05, 0.03, 0.012, CRT["x"] + 0.36, t + 0.14, CRT["z"], "glow", "#3dff7a", r=0.004)
    part("computer")
    cx = CRT["x"]
    # The old beige computer, soft and round (screen and pads stay on the page).
    soft(0.5, 0.07, 0.45, cx, t + 0.035, -3.05, "smooth", "#d9cfb4", r=0.03)
    soft(0.94, 0.82, 0.62, cx, t + 0.46, -3.05, "smooth", "#e8dfc6", r=0.12)
    soft(0.64, 0.6, 0.46, cx, t + 0.43, -3.5, "smooth", "#ddd2b6", r=0.16)
    soft(0.82, 0.64, 0.04, cx, CRT["y"], -2.746, "smooth", "#3a3c40", r=0.02)
    soft(0.8, 0.09, 0.3, cx, t + 0.045, -2.42, "smooth", "#3a3c40", r=0.04)
    for px in (3.01, 3.39):
        cyl(0.145, 0.025, px, t + 0.1, -2.42, "smooth", "#4a4d52", cap=0.4)
    rod((cx, t + 0.03, -2.57), (cx, t + 0.02, -2.76), 0.012, "#3a3c40")
    part("desk-items")
    for i, cell in enumerate((1, 9, 14)):
        h = (0.05, 0.045, 0.06)[i]
        book(cell, h, 0.32 - i * 0.03, 0.24 - i * 0.02, x0 + 0.34, t + (0, 0.05, 0.095)[i] + h / 2 + 0.001, minZ + 0.38, yaw=0.1 - i * 0.14, lying=True)
    mug(COFFEE["x"], t, COFFEE["z"], yaw=-0.6)
    pot(x0 + 0.75, t, minZ + 0.3, 0.06, 0.08, "#c96a43")
    ball(0.05, x0 + 0.75, t + 0.14, minZ + 0.3, "smooth", "#6e9a5c", scale=(1, 1.4, 1))
    part("desk-lamp")
    lx, lz = x0 + 0.28, minZ + 0.85
    cyl(0.09, 0.035, lx, t + 0.018, lz, "smooth", BRASS, cap=0.5)
    rod((lx, t + 0.03, lz), (lx + 0.02, t + 0.42, lz - 0.14), 0.014, BRASS)
    ball(0.028, lx + 0.02, t + 0.42, lz - 0.14, "smooth", BRASS)
    rod((lx + 0.02, t + 0.42, lz - 0.14), (lx + 0.24, t + 0.5, lz + 0.1), 0.014, BRASS)
    cyl(0.04, 0.13, lx + 0.28, t + 0.46, lz + 0.14, "smooth", CREAM, top=0.09, cap=0.3, rot=(0.5, 0, 0))
    part("bin")
    cyl(0.14, 0.32, x0 - 0.2, 0.16, minZ + 0.36, "fabric", "#c99a5f", top=0.16, cap=0.2)
    cyl(0.165, 0.04, x0 - 0.2, 0.32, minZ + 0.36, "fabric", "#a87842", cap=0.5)


def chair():
    part("chair")
    cx, cz, a = 4.35, -1.55, -0.55
    ca, sa = math.cos(a), math.sin(a)

    def at(x, y, z):
        return (cx + x * ca + z * sa, y, cz - x * sa + z * ca)

    # A log chair with a puffy teal cushion and a spindle back.
    soft(0.56, 0.07, 0.52, *at(0, 0.46, 0), "wood", HONEY, r=0.03, rot=(0, a, 0))
    soft(0.5, 0.09, 0.46, *at(0, 0.53, -0.02), "plaid", TEAL, r=0.04, puff=0.04, rot=(0, a, 0))
    for sx in (-0.22, 0.22):
        log(at(sx, 0, -0.2), at(sx, 0.44, -0.2), 0.035, jitter(PINE), cap=0.4)
        X, _, Z = at(sx, 0, 0.22)
        post(X, Z, 0, 0.98, 0.038, PINE_LIGHT)
    log(at(-0.22, 0.9, 0.22), at(0.22, 0.9, 0.22), 0.035, PINE, cap=0.4)
    for k in range(1, 4):
        sx = -0.22 + 0.44 * k / 4
        log(at(sx, 0.5, 0.22), at(sx, 0.9, 0.22), 0.018, PINE_LIGHT, verts=8, cap=0.3, cap_seg=1)


def shelves_right():
    part("shelf-right")
    for y in (1.6, 2.3):
        soft(0.32, 0.06, 2.6, maxX - 0.16, y, 1.3, "wood", HONEY, r=0.025)
        for z in (0.2, 2.4):
            soft(0.24, 0.16, 0.05, maxX - 0.13, y - 0.1, z, "wood", HONEY_DARK, r=0.03)
    r = random.Random(21)
    normals = [(c, r.uniform(0.045, 0.075), r.uniform(0.27, 0.34)) for c in (0, 2, 4, 6, 8, 10)]
    manga = [(SERIES["lamina"] + k, 0.034, 0.19) for k in range(8)] + [(SERIES["folha"] + k, 0.034, 0.19) for k in range(7)]
    zend = book_row(normals, 0.06, 1.63, maxX - 0.18, depth=0.22, seed=1)
    zend = book_row(manga, zend + 0.03, 1.63, maxX - 0.14, depth=0.13, seed=2)
    # One more book leaning back on the end of the row.
    book(12, 0.045, 0.27, 0.2, maxX - 0.18, 1.63 + 0.134 * math.cos(0.5) + 0.025, zend + 0.022 + 0.135 * math.sin(0.5), roll=-0.5)
    book_row([(SERIES["maldicao"] + k, 0.034, 0.19) for k in range(6)], 1.9, 2.33, maxX - 0.14, depth=0.13, seed=3)
    picture(0, 0.14, 0.2, (maxX - 0.14, 2.47, 1.0), "-x", depth=0.02)
    pot(maxX - 0.18, 2.33, 0.45, 0.075, 0.13, CREAM)
    bush(maxX - 0.18, 2.42, 0.45, 9, 0.12, 0.2, 0.15, 0.08, ["#5e9b4f", "#4f8a44"], 3, droop=0.4)
    pot(maxX - 0.18, 2.33, 1.55, 0.06, 0.09, "#c96a43")
    ball(0.055, maxX - 0.18, 2.48, 1.55, "smooth", "#6e9a5c", scale=(1, 1.3, 1))


def wardrobe():
    part("wardrobe")
    x, z = maxX - 0.55, 4.6
    soft(1.06, 2.96, 2.06, x, 1.6, z, "wood", HONEY, r=0.1)
    soft(1.18, 0.14, 2.22, x - 0.02, 3.14, z, "wood", HONEY_DARK, r=0.06)
    soft(1.12, 0.14, 2.12, x, 0.07, z, "wood", HONEY_DARK, r=0.05)
    for sz in (-0.5, 0.5):
        soft(0.05, 2.7, 0.96, x - 0.54, 1.62, z + sz, "wood", PINE, r=0.04)
        for py, ph in ((2.3, 1.0), (0.98, 1.3)):
            soft(0.04, ph, 0.7, x - 0.575, py, z + sz, "wood", HONEY, r=0.05)
        ball(0.05, x - 0.62, 1.6, z + sz * 0.15, "wood", HONEY_DARK)
    for zz in (z - 1.03, z + 1.03):
        post(x - 0.53, zz, 0, 3.2, 0.07, PINE_LIGHT)
    part("plant-wardrobe")
    # A pothos trailing over the top and down the front.
    pot(maxX - 0.55, 3.21, 4.2, 0.12, 0.17, CREAM)
    r = random.Random(5)
    vine = [(maxX - 0.55 - 0.6 * t, 3.42 - max(0.0, t - 0.25) * 1.6, 4.2 + 0.08 * math.sin(t * 9)) for t in np.linspace(0, 0.85, 12)]
    for k in range(len(vine) - 1):
        rod(vine[k], vine[k + 1], 0.008, "#4f7a3a")
    for p in vine:
        leaf(p, r.uniform(0, 6.28), r.uniform(-0.4, 0.3), 0.13, 0.11, r.choice(["#5e9b4f", "#7bb35e"]), droop=0.2)
    bush(maxX - 0.55, 3.3, 4.2, 8, 0.1, 0.3, 0.16, 0.13, ["#5e9b4f", "#7bb35e"], 6, droop=0.5, pitch=(-0.1, 0.4))


def chest():
    part("chest")
    x, z, length, h = minX + 0.31, 1.7, 2.2, 0.72
    soft(0.56, h - 0.08, length, x, (h - 0.08) / 2 + 0.08, z, "wood", HONEY, r=0.08)
    soft(0.64, 0.06, length + 0.08, x + 0.02, h + 0.01, z, "wood", PINE, r=0.03)
    for sz in (-0.95, 0.95):
        for sx in (-0.18, 0.18):
            ball(0.05, x + sx, 0.05, z + sz, "wood", HONEY_DARK, scale=(1, 0.9, 1))
    for dz in (-0.73, 0, 0.73):
        soft(0.05, 0.5, 0.66, x + 0.28, 0.4, z + dz, "wood", PINE_LIGHT, r=0.05)
        for kz in (-0.18, 0.18):
            ball(0.035, x + 0.32, 0.45, z + dz + kz, "wood", HONEY_DARK)
    top = h + 0.04
    part("chest-items")
    # A record player, two records, and a little autumn tree in a pot.
    soft(0.44, 0.11, 0.38, x, top + 0.055, z + 0.15, "wood", HONEY_DARK, r=0.035)
    cyl(0.155, 0.014, x, top + 0.118, z + 0.15, "smooth", "#26282c", verts=24, cap=0.2)
    cyl(0.045, 0.016, x, top + 0.12, z + 0.15, "smooth", "#c95c45", verts=14, cap=0)
    rod((x + 0.15, top + 0.13, z + 0.3), (x + 0.04, top + 0.13, z + 0.06), 0.008, "#c9ccd1")
    rbox(0.34, 0.03, 0.3, x, top + 0.015, z - 0.55, "smooth", "#4f7f8f", r=0.008, rot=(0, 0.2, 0))
    rbox(0.3, 0.03, 0.26, x, top + 0.045, z - 0.55, "smooth", "#d8b450", r=0.008, rot=(0, -0.1, 0))
    for i in range(3):
        book(SERIES["folha"] + 3 + i, 0.03, 0.19, 0.13, x - 0.02, top + 0.016 + i * 0.031, z - 0.15, yaw=1.6 + i * 0.2, lying=True)
    pot(x, top, z + 0.85, 0.1, 0.16, TEAL)
    rod((x, top + 0.14, z + 0.85), (x + 0.03, top + 0.42, z + 0.86), 0.012, "#6b4a32", mat="wood")
    bush(x, top + 0.2, z + 0.85, 16, 0.32, 0.4, 0.1, 0.06, ["#e08a3c", "#d96f35", "#e9a84e"], 9, droop=0.2)
    part("shelf-left")
    soft(0.28, 0.05, 1.7, minX + 0.15, 1.775, z, "wood", HONEY, r=0.02)
    for dz in (-0.7, 0.7):
        soft(0.2, 0.14, 0.05, minX + 0.11, 1.68, z + dz, "wood", HONEY_DARK, r=0.025)
    r = random.Random(31)
    row = [(c, r.uniform(0.04, 0.07), r.uniform(0.24, 0.3)) for c in (3, 5, 7, 11, 13, 15)]
    zend = book_row(row, z - 0.8, 1.8, minX + 0.13, depth=0.19, yaw=math.pi, seed=4)
    book_row([(SERIES["folha"] + 7, 0.034, 0.19), (SERIES["lamina"] + 0, 0.034, 0.19)], zend + 0.05, 1.8, minX + 0.11, depth=0.13, yaw=math.pi, seed=5)


def beanbag():
    part("beanbag")
    x, z = -2.45, 1.75
    # A big round floor cushion, tufted in the middle, and a plaid pillow.
    obj = cyl_mesh(0.55, 0.28, 24, 0.9, cap_seg=4)
    for v in obj.data.vertices:
        rr = math.hypot(v.co.x, v.co.y) / 0.55
        if v.co.z > 0:
            v.co.z -= 0.06 * math.exp(-(rr / 0.25) ** 2)
    place(obj, x, 0.15, z)
    finish(obj, "fabric", "#d9a77a")
    ball(0.035, x, 0.25, z, "fabric", "#b98257")
    soft(0.42, 0.14, 0.42, x + 0.12, 0.38, z - 0.12, "plaid", PLAID_RUST, r=0.07, puff=0.07, rot=(0.6, 0.4, 0))
    part("floor-books")
    for i, cell in enumerate((5, 3, 12, 7)):
        book(cell, 0.06, 0.32 - i * 0.03, 0.23, minX + 2.55, 0.031 + i * 0.061, minZ + 3.25, yaw=-0.3 + i * 0.2, lying=True)
    # Manga spread by the cushion: one stack, two left where they were read.
    for i in range(3):
        book(SERIES["lamina"] + 3 + i, 0.03, 0.19, 0.13, x + 0.75, RUG + 0.016 + i * 0.031, z + 0.45, yaw=0.3 + i * 0.3, lying=True)
    book(SERIES["maldicao"] + 2, 0.03, 0.19, 0.13, x + 0.35, RUG + 0.016, z + 0.75, yaw=2.4, lying=True)
    book(SERIES["folha"] + 0, 0.03, 0.19, 0.13, x - 0.7, 0.016, z - 0.5, yaw=-0.7, lying=True)
    # An open book face up on the rug.
    rbox(0.36, 0.012, 0.26, x + 0.55, RUG + 0.007, z - 0.65, "smooth", "#6e8a5c", r=0.004)
    for s in (-1, 1):
        rbox(0.17, 0.02, 0.24, x + 0.55 + s * 0.085, RUG + 0.023, z - 0.65, "pages", "#faf4e8", r=0.006, rot=(0, 0, s * 0.1))
    # Fluffy slippers by the bed.
    for k, dz in enumerate((0, 0.15)):
        soft(0.11, 0.07, 0.24, minX + 2.5 + k * 0.04, 0.035, minZ + 2.7 + dz, "fabric", CREAM, r=0.035, puff=0.02, rot=(0, 0.3 + k * 0.15, 0))


def rug():
    part("rug")
    obj = soft(4.6, 0.04, 3.6, 0, 0.02, 0.9, "rug", "#ffffff", r=0.018)
    obj["uv"] = "fit"


def plants():
    part("plant-corner")
    # A fiddle-leaf fig: a slim trunk and big, droopy leaves up the stem.
    cx, cz = -2.15, minZ + 0.45
    pot(cx, 0, cz, 0.24, 0.48, TEAL)
    rod((cx, 0.4, cz), (cx + 0.04, 1.45, cz + 0.03), 0.028, "#7a5634", mat="wood", verts=8)
    bush(cx + 0.02, 0.55, cz, 22, 1.0, 0.5, 0.36, 0.22, ["#5e9b4f", "#4f8a44", "#6faa58"], 11, droop=0.3, pitch=(0.0, 0.8))
    part("plant-snake")
    sx, sz = maxX - 0.35, 7.95
    pot(sx, 0, sz, 0.16, 0.3, CREAM)
    r = random.Random(13)
    for k in range(9):
        yaw = k * 2.4
        base = (sx + math.cos(yaw) * 0.05, 0.28, sz - math.sin(yaw) * 0.05)
        leaf(base, yaw, 1.25 + r.uniform(-0.15, 0.15), 0.6 + r.uniform(-0.15, 0.1), 0.09, r.choice(["#4f7a3a", "#6b8f3e"]), droop=-0.05, fold=0.3)
    part("plant-sill")
    hx, hy, hz = WIN["x1"] - 0.32, WIN["y0"] - 0.07, minZ + 0.12
    pot(hx, hy, hz, 0.08, 0.13, "#c96a43")
    bush(hx, hy + 0.12, hz, 12, 0.1, 0.25, 0.12, 0.07, ["#6faa58", "#5e9b4f"], 17, droop=0.4)


def wall_bits():
    part("clock")
    cz = -1.7
    cyl(0.32, 0.08, minX + 0.05, 2.75, cz, "wood", HONEY, verts=28, cap=0.5, rot=(0, 0, math.pi / 2))
    cyl(0.26, 0.02, minX + 0.1, 2.75, cz, "smooth", CREAM, verts=28, cap=0, rot=(0, 0, math.pi / 2))
    rbox(0.02, 0.18, 0.025, minX + 0.12, 2.82, cz, "smooth", "#4a3326", r=0.006)
    rbox(0.02, 0.025, 0.14, minX + 0.12, 2.75, cz + 0.06, "smooth", "#4a3326", r=0.006)
    part("curtains")
    ry = WIN["y1"] + 0.36
    log((WIN["x0"] - 0.8, ry, minZ + 0.2), (WIN["x1"] + 0.8, ry, minZ + 0.2), 0.025, HONEY_DARK, cap=0)
    for sx in (WIN["x0"] - 0.82, WIN["x1"] + 0.82):
        ball(0.05, sx, ry, minZ + 0.2, "wood", HONEY_DARK)
    top, bottom = ry - 0.03, WIN["y0"] - 0.25
    for sign in (-1, 1):
        edge = WIN["x0"] if sign < 0 else WIN["x1"]
        inner, outer = edge + sign * 0.02, edge + sign * 0.62
        cols, rows = 28, 8
        bm = bmesh.new()
        grid = []
        for j in range(rows + 1):
            t = j / rows
            y = top + (bottom - top) * t
            row = []
            for i in range(cols + 1):
                s = i / cols
                xx = inner + (outer - inner) * s + sign * 0.12 * (t ** 2) * (1 - s)
                depth = 0.05 * math.sin(s * math.pi * 7) * (0.8 + 0.4 * t)
                row.append(bm.verts.new(P(xx, y, minZ + 0.19 + depth)))
            grid.append(row)
        for j in range(rows):
            for i in range(cols):
                bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.solidify(bm, geom=bm.faces, thickness=0.02)
        finish(new_obj("curtain", bm), "fabric", "#f1e6d2")
    part("pendant")
    # A geometric wooden pendant: an icosahedron of thin rods around a bulb.
    cy, pz = H - 0.95, 2.6
    rod((0, H - 0.3, pz), (0, cy + 0.27, pz), 0.008, "#3a2b20")
    cyl(0.08, 0.05, 0, H - 0.33, pz, "wood", HONEY_DARK, cap=0.5)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.27)
    edges = [(e.verts[0].co.copy(), e.verts[1].co.copy()) for e in bm.edges]
    bm.free()
    for a, b in edges:
        rod((a.x, cy + a.z, pz - a.y), (b.x, cy + b.z, pz - b.y), 0.011, PINE_LIGHT, mat="wood")
    ball(0.085, 0, cy, pz, "glow", "#fff1c4")


def wall_art():
    """Framed posters: the lab's robot over the desk, and nods to favourite
    games and anime around the room (see tools/blender/paint_textures.py)."""
    part("wall-art")
    off = 0.02
    picture(0, 0.62, 0.93, (CRT["x"], 2.85, minZ + off), "+z")
    bx = minX + 1.125
    picture(1, 0.4, 0.6, (bx - 0.45, 2.15, minZ + off), "+z")
    picture(2, 0.4, 0.6, (bx + 0.45, 2.15, minZ + off), "+z")
    picture(3, 0.5, 0.75, (minX + off, 2.7, 1.15), "+x")
    picture(4, 0.5, 0.75, (minX + off, 2.7, 2.25), "+x")
    picture(6, 0.56, 0.84, (minX + off, 2.4, 4.1), "+x")
    picture(7, 0.56, 0.84, (minX + off, 2.4, 5.6), "+x")
    picture(5, 0.56, 0.84, (maxX - off, 2.35, 3.08), "-x")


# --------------------------------------------------------------------------
# UVs, colours, join, AO bake, split per part, export.
# --------------------------------------------------------------------------
def project_uvs(obj):
    me = obj.data
    if obj["uv"] == "own":
        return
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    uv = me.uv_layers.new(name="UVMap")
    co = np.array([v.co[:] for v in me.vertices])
    lo, hi = co.min(0), co.max(0)
    ext = hi - lo
    order = np.argsort(-ext)
    tile = TILE[obj["mat"]] or 1.0
    for poly in me.polygons:
        drop = int(np.argmax(np.abs(np.array(poly.normal[:]))))
        axes = [a for a in order if a != drop]
        for li in poly.loop_indices:
            p = co[me.loops[li].vertex_index]
            if obj["uv"] == "fit":
                u = (p[0] - lo[0]) / max(ext[0], 1e-6)
                v = (p[1] - lo[1]) / max(ext[1], 1e-6)
            elif obj["mat"] == "floor":
                u, v = p[0] / tile, p[1] / tile
            else:
                u, v = p[axes[0]] / tile, p[axes[1]] / tile
            uv.data[li].uv = (u, v)


def paint(obj):
    me = obj.data
    attr = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
    attr.data.foreach_set("color", np.tile(np.array(srgb(obj["tint"]) + [1.0], dtype=np.float32), len(me.loops)))


def bake_ao(target):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.render.bake.target = "VERTEX_COLORS"
    scene.world = scene.world or bpy.data.worlds.new("w")
    scene.world.light_settings.distance = 0.8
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
    a = np.clip(a.reshape(-1, 4)[:, :1], 0, 1)
    # Soft, warm occlusion: never black, a touch of amber in the shadow.
    occl = 0.5 + 0.5 * a
    c = c.reshape(-1, 4)
    c[:, 0:1] *= occl ** 0.8
    c[:, 1:2] *= occl
    c[:, 2:3] *= occl ** 1.3
    col.data.foreach_set("color", c.ravel())
    me.color_attributes.remove(me.color_attributes["AO"])
    me.color_attributes.active_color = me.color_attributes["Col"]


def split_parts(room, names):
    """One object per room part, named after it (room_parts.json)."""
    pieces = []
    for index, name in enumerate(names):
        obj = room.copy()
        obj.data = room.data.copy()
        obj.name = obj.data.name = name
        bpy.context.collection.objects.link(obj)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        layer = bm.faces.layers.int["part_id"]
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[layer] != index], context="FACES")
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.attributes.remove(obj.data.attributes["part_id"])
        pieces.append(obj)
    bpy.data.objects.remove(room, do_unlink=True)
    return pieces


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build_materials()
    for build in (shell, wall_panels, window, door, bed, nightstand, desk, chair, shelves_right,
                  wardrobe, chest, beanbag, rug, plants, wall_bits, wall_art):
        build()
    names = list(dict.fromkeys(obj["part"] for obj in PARTS))
    for obj in PARTS:
        project_uvs(obj)
        paint(obj)
        obj.data.materials.clear()
        obj.data.materials.append(MATS[obj["mat"]])
        ids = obj.data.attributes.new("part_id", "INT", "FACE")
        ids.data.foreach_set("value", [names.index(obj["part"])] * len(obj.data.polygons))
    bpy.ops.object.select_all(action="DESELECT")
    for obj in PARTS:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    room = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(room.data)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(70):
            e.smooth = False
    bm.to_mesh(room.data)
    bm.free()
    # Baked once over everything, so each piece is shaded by its neighbours
    # and the walls and floor darken softly in the corners.
    bake_ao(room)
    tris = sum(len(p.vertices) - 2 for p in room.data.polygons)
    print("ROOM_FURNITURE tris", tris, "verts", len(room.data.vertices))
    pieces = split_parts(room, names)
    for o in pieces:
        print("ROOM_FURNITURE part", o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in pieces:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", use_selection=True, export_apply=True,
        export_image_format="WEBP", export_image_quality=85,
        export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_normals=True, export_tangents=False, export_yup=True,
    )
    print("ROOM_FURNITURE bytes", os.path.getsize(OUT))
    if PREVIEW:
        render_preview()


def render_preview():
    """Rough renders from about where the page's camera stands."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = 1280, 800
    out = os.path.join(ROOT, "tools", "blender", "out")
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 2.0
    sun.data.color = (1, 0.9, 0.75)
    sun.rotation_euler = (math.radians(50), 0, math.radians(20))
    scene.collection.objects.link(sun)
    for pos, energy in (((0, 3.4, 2.6), 700), ((0, 2.5, 6.5), 500), ((-3.5, 2.0, -1.5), 200)):
        lamp = bpy.data.objects.new("lamp", bpy.data.lights.new("lamp", "POINT"))
        lamp.data.energy = energy
        lamp.data.color = (1, 0.82, 0.6)
        lamp.location = P(*pos)
        scene.collection.objects.link(lamp)
    scene.world.color = (0.5, 0.42, 0.34)
    for name, eye, look in (("preview", (0, 2.6, 7.6), (0, 1.2, -1.0)), ("preview-left", (2.0, 2.4, 6.0), (-4.5, 0.9, -0.5)), ("preview-right", (-2.0, 2.4, 5.5), (4.5, 1.0, 2.5)),
            ("close-bed", (-3.2, 1.5, 0.6), (-4.9, 0.6, -2.0)), ("close-desk", (2.0, 1.35, -1.6), (2.5, 1.0, -2.7)),
            ("close-shelf", (3.6, 2.0, 1.4), (6.0, 1.9, 1.2)), ("close-wardrobe", (3.0, 1.8, 3.4), (6.0, 1.6, 4.6))):
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        cam.data.lens = 20
        scene.collection.objects.link(cam)
        cam.location = P(*eye)
        cam.rotation_euler = (P(*look) - P(*eye)).to_track_quat("-Z", "Y").to_euler()
        scene.camera = cam
        scene.render.filepath = os.path.join(out, name + ".png")
        bpy.ops.render.render(write_still=True)


main()
