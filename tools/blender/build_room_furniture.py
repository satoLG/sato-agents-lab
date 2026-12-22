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
(the wall art, the string lights) stay as the page builds them. Furniture is
a little over life size so the 12 m room doesn't look empty; the robot's
obstacles in home-room.js follow these footprints, so change both together.

Style, after life-sim cabin bedrooms: walls of thick round logs, a
herringbone floor, a plank ceiling on round beams, log furniture with domed
post tops, puffy plaid bedding, a soft rug with a teal floral border, plants
with real leaves, a geometric wooden pendant and honey-coloured wood
everywhere. Soft shapes come from subdivision, not tiny bevels. Wood and
cloth carry normal maps baked from the same height fields that paint them
(grain, knots, cracks, weave, rug pile), so light catches the relief. For a
phone, the whole room shares ten materials; each piece's colour and a baked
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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_lighting  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "tools", "blender", "out", "room.raw.glb")
PREVIEW = "--preview" in sys.argv
rng = random.Random(7)

minX, maxX, minZ, maxZ, H = -6.0, 6.0, -3.6, 8.6, 4.6
WIN = dict(x0=-1.3, x1=1.3, y0=1.35, y1=3.45)
DOOR = dict(z0=6.32, z1=7.48, top=2.42)
CRT = dict(x=3.2, y=1.44, z=-2.716)  # the screen, drawn by the page
PADS_Z = -2.42  # the two big buttons, drawn by the page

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


def normal_map(height, strength):
    """Tangent-space normals (glTF: +u, +v, out) from a tiling height field;
    strength is how many pixels of rise a full step of height means."""
    du = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5 * strength
    dv = -(np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5 * strength
    n = np.stack([-du, -dv, np.ones_like(height)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def wrapped(d, size):
    """Shortest distance on a tiling texture."""
    return (d + size / 2) % size - size / 2


def knots(size, count, seed, rx=(10, 22), stretch=3.2):
    """Knots for a tiling wood grain along u: a dark eye, swirled rings, and
    how far the grain bends around each (returned as a row offset)."""
    r = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:size, 0:size].astype(float)
    eye = np.zeros((size, size))
    bend = np.zeros((size, size))
    for _ in range(count):
        cx, cy, k = r.uniform(0, size), r.uniform(0, size), r.uniform(*rx) * size / 512
        dx, dy = wrapped(xx - cx, size) / stretch, wrapped(yy - cy, size)
        d = np.hypot(dx, dy) / k
        eye = np.maximum(eye, np.maximum(np.exp(-d ** 2 * 2.2), 0.45 * np.exp(-((d - 1.25) / 0.3) ** 2)))
        bend += np.sign(dy + 1e-6) * k * 1.4 * np.exp(-(d / 2.6) ** 2)
    return eye, bend


def grain_field(size, seed, lines=40, wave=0.06, knot_count=3, knot_size=(10, 22)):
    """Shared grain: the row coordinate bent by low noise and by knots, then
    early and late wood as bands across it."""
    yy, _ = np.mgrid[0:size, 0:size].astype(float)
    eye, bend = knots(size, knot_count, seed + 100, knot_size)
    warp = (tile_noise(size, 2, seed) - 0.5) * size * wave + (tile_noise(size, 6, seed + 1) - 0.5) * size * 0.015
    row = (yy + warp + bend) % size
    phase = row / size * lines
    band = np.mod(phase + 0.35 * tile_noise(size, 4, seed + 2), 1.0)
    late = np.clip(1 - np.abs(band - 0.5) * 3, 0, 1)
    streak = tile_noise(size, lines, seed + 3, octaves=2)[:, 0][row.astype(int) % size]
    return late, streak, eye


def tex_wood(size=512):
    """Furniture wood: long, calm grain along u, a knot or two, fine pores."""
    late, streak, eye = grain_field(size, 1, lines=34, knot_count=2, knot_size=(8, 14))
    pores = tile_noise(size, 96, 6, octaves=1)
    v = 0.93 + 0.05 * (streak - 0.5) - 0.07 * late + 0.04 * (tile_noise(size, 3, 5) - 0.5) - 0.35 * eye
    col = np.clip(np.stack([v, v * 0.97, v * 0.93], -1), 0, 1)
    height = 0.6 * (1 - late) + 0.25 * streak + 0.15 * pores - 0.8 * eye
    return col, normal_map(height, 2.2)


def tex_logs(size=1024):
    """Peeled logs: wide, wavy grain, knots, long drying cracks, the shallow
    scallops of the drawknife and a rough surface. Grain runs along u."""
    late, streak, eye = grain_field(size, 31, lines=26, wave=0.1, knot_count=3, knot_size=(7, 13))
    yy, xx = np.mgrid[0:size, 0:size].astype(float)
    r = np.random.default_rng(37)
    crack = np.zeros((size, size))
    for _ in range(7):
        cy, x0, length = r.uniform(0, size), r.uniform(0, size), r.uniform(0.25, 0.6) * size
        t = wrapped(xx - x0, size) / length
        along = np.clip(1 - np.abs(t) * 2, 0, 1)
        y = cy + 6 * np.sin(t * 5 + r.uniform(0, 6)) * size / 1024
        width = (0.6 + 2.2 * along ** 0.7) * size / 1024
        crack = np.maximum(crack, np.exp(-(wrapped(yy - y, size) / width) ** 2) * (along > 0))
    scallop = np.abs(np.sin((xx / size * 9 + 0.6 * tile_noise(size, 3, 41)) * math.pi))
    rough = tile_noise(size, 128, 43, octaves=2)
    tone = tile_noise(size, 3, 44)
    v = 0.9 + 0.06 * (streak - 0.5) - 0.09 * late + 0.1 * (tone - 0.5) - 0.22 * eye - 0.45 * crack
    col = np.clip(np.stack([v, v * 0.965, v * 0.91], -1), 0, 1)
    height = 0.55 * (1 - late) + 0.2 * streak + 0.35 * scallop + 0.25 * rough - 0.9 * eye - 2.2 * crack
    return col, normal_map(height, 2.6)


def tex_herringbone(size=1024, k=4, n=8):
    """Planks at 45 degrees in a herringbone, each its own tone and grain,
    with eased edges, deep gaps, a few knots and fine scratches. Seamless: n
    is a multiple of k."""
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
    h = np.abs(h)
    tone = 0.82 + 0.16 * ((h % 1000) / 1000.0)
    # Grain along each plank: wavy bands, offset per plank.
    ph = (h % 97) / 97.0
    wav = v * (5 + (h % 5)) + 0.5 * np.sin(u * (5 + h % 7) + ph * 6.28) + 0.25 * np.sin(u * 23 + ph * 3)
    band = np.mod(wav + ph, 1.0)
    late = np.clip(1 - np.abs(band - 0.5) * 5, 0, 1) ** 1.5
    # A knot on one plank in five.
    kx, ky = 0.2 + 0.6 * ((h // 7) % 100) / 100.0, 0.25 + 0.5 * ((h // 13) % 100) / 100.0
    kd = np.hypot((u - kx) * k / 0.9, (v - ky) / 0.5)
    eye = np.where(h % 5 == 0, np.exp(-(kd / 0.18) ** 2 * 1.6), 0.0)
    fine = tile_noise(size, 96, 61, octaves=2)
    scratch = np.clip(1 - np.abs(np.mod(X * 3.1 + Y * 0.7 + 7 * tile_noise(size, 4, 62), 1) - 0.5) * 60, 0, 1) * (tile_noise(size, 8, 63) > 0.7)
    val = tone - 0.08 * late + 0.03 * (fine - 0.5) - 0.3 * eye
    ev = np.minimum(v, 1 - v)
    eu = np.minimum(u * k, (1 - u) * k)
    edge = np.minimum(ev, eu)
    val *= 1 - 0.3 * np.exp(-(edge / 0.06) ** 2)
    gap = edge < 0.02
    val = np.where(gap, 0.45, val)
    col = np.clip(np.stack([val, val * 0.965, val * 0.9], -1), 0, 1)
    # Each plank a little cupped, its edges eased, the gaps sunk.
    height = 1.0 - 0.9 * np.exp(-(edge / 0.07) ** 2) + 0.12 * (1 - late) + 0.1 * fine - 0.4 * eye - 0.15 * scratch
    height = np.where(gap, -0.4, height)
    return col, normal_map(height, 3.0)


def tex_fabric(size=512):
    """Linen: a plain weave of slightly uneven threads, with slubs."""
    x = np.arange(size)[None, :].astype(float)
    y = np.arange(size)[:, None].astype(float)
    p = 5.0
    warp = np.abs(np.sin(x * math.pi / p)) ** 0.7
    weft = np.abs(np.sin(y * math.pi / p)) ** 0.7
    over = (np.floor(x / p) + np.floor(y / p)) % 2
    slub_x = tile_noise(size, 64, 13, octaves=1)[0][None, :] * np.ones((size, 1))
    slub_y = tile_noise(size, 64, 14, octaves=1)[:, 0][:, None] * np.ones((1, size))
    height = np.where(over > 0, warp * (0.8 + 0.4 * slub_x), weft * (0.8 + 0.4 * slub_y))
    v = 0.9 + 0.06 * (height - 0.5) + 0.06 * (tile_noise(size, 6, 11) - 0.5) + 0.04 * (tile_noise(size, 48, 12) - 0.5)
    col = np.clip(np.stack([v, v, v * 0.98], -1), 0, 1)
    return col, normal_map(height, 1.6)


def tex_plaid(size=512):
    """A soft tartan: wide light and dark bands both ways, thin lines, in a
    twill weave you can feel."""
    t = np.arange(size) / size
    f = np.mod(t * 4, 1)
    wide = (f < 0.5).astype(float)
    thin = ((f > 0.72) & (f < 0.77)).astype(float)
    v = 1.0 - 0.16 * (wide[None, :] + wide[:, None]) - 0.12 * np.maximum(thin[None, :], thin[:, None])
    yy, xx = np.mgrid[0:size, 0:size]
    rib = 0.5 + 0.5 * np.sin((xx + yy) * 2 * math.pi / 6)
    v += 0.04 * (rib - 0.5)
    fuzz = tile_noise(size, 96, 72, octaves=2)
    v += 0.05 * (tile_noise(size, 16, 71) - 0.5)
    col = np.clip(np.stack([v, v * 0.97, v * 0.93], -1), 0, 1)
    return col, normal_map(rib + 0.4 * fuzz, 1.4)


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
    height = 0.3 * rings - 1.5 * crack + 0.8 * (r > 0.86) * tile_noise(size, 40, 92, octaves=1)
    return np.clip(img, 0, 1), normal_map(height, 2.0)


def tex_rug(size=1024):
    """A cream rug with a teal border and teal flowers and leaves, like a
    Hawaiian quilt; fitted once over the whole rug. Knitted: rows of little
    V stitches run through the colours, so the pattern reads as yarn."""
    yy, xx = np.mgrid[0:size, 0:size] / size
    img = np.tile(rgb("#efe6d4"), (size, size, 1)).astype(float)
    edge = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy))
    teal, light = rgb("#3f9aa6"), rgb("#86c6c6")
    img[edge < 0.06] = teal
    img[(edge >= 0.075) & (edge < 0.085)] = light
    inside = edge > 0.09

    def flower(cx, cy, s, color):
        d = np.hypot((xx - cx) * 1.3, yy - cy)
        a = np.arctan2(yy - cy, (xx - cx) * 1.3)
        img[(d < s * (0.62 + 0.38 * np.abs(np.cos(2.5 * a)))) & inside] = color
        img[(d < s * 0.22) & inside] = rgb("#efe6d4")

    def leaf(cx, cy, s, ang):
        c, sn = math.cos(ang), math.sin(ang)
        lx = (xx - cx) * 1.3 * c + (yy - cy) * sn
        ly = -(xx - cx) * 1.3 * sn + (yy - cy) * c
        shape = ((lx / s) ** 2 + (ly / (s * 0.5)) ** 2 < 1) & inside
        img[shape] = teal
        img[shape & (np.abs(ly) < s * 0.04)] = light

    for cx, cy in ((0.18, 0.2), (0.82, 0.2), (0.18, 0.8), (0.82, 0.8)):
        for k in range(4):
            a = k * math.pi / 2 + 0.4
            leaf(cx + 0.085 * math.cos(a) / 1.3, cy + 0.085 * math.sin(a), 0.06, a)
        flower(cx, cy, 0.06, teal)
    for k in range(8):
        a = k * math.pi / 4
        leaf(0.5 + 0.16 * math.cos(a) / 1.3, 0.5 + 0.16 * math.sin(a), 0.075, a)
    flower(0.5, 0.5, 0.09, teal)
    flower(0.5, 0.5, 0.045, light)
    for cx in (0.34, 0.66):
        flower(cx, 0.17, 0.035, light)
        flower(cx, 0.83, 0.035, light)
    # Knit stitches, about 2.5 cm, as light and shade in the yarn.
    py, px = np.mgrid[0:size, 0:size].astype(float)
    row = np.mod(py, 5) / 5
    col = np.mod(px, 6) / 6
    vee = np.abs(np.abs(col - 0.5) * 2 - row)
    stitch = 0.5 + 0.5 * np.cos(np.clip(vee * 2.2, 0, 1) * math.pi)
    img *= (0.93 + 0.09 * stitch)[..., None]
    img *= (0.95 + 0.07 * (tile_noise(size, 64, 52, octaves=2) - 0.5))[..., None]
    return np.clip(img, 0, 1)


def tex_pile(size=512):
    """The rug's feel, tiled small: rows of soft yarn loops of uneven height,
    with stray fibres over them."""
    r = np.random.default_rng(53)
    pu, pv = 16, 13
    nu, nv = size // pu, size // pv + 1
    lift = r.uniform(0.5, 1.0, (nv + 2, nu + 2))
    jit = r.uniform(-0.15, 0.15, (nv + 2, nu + 2, 2))
    y, x = np.mgrid[0:size, 0:size].astype(float)
    best = np.zeros((size, size))
    cv0 = np.floor(y / pv).astype(int)
    for dv in (-1, 0, 1):
        cv = cv0 + dv
        shift = (cv % 2) * 0.5
        cu0 = np.floor(x / pu - shift).astype(int)
        for du in (-1, 0, 1):
            cu = cu0 + du
            iv, iu = cv % nv, cu % nu
            cx = (cu + 0.5 + shift + jit[iv, iu, 0]) * pu
            cy = (cv + 0.5 + jit[iv, iu, 1]) * pv
            d = np.hypot(wrapped(x - cx, size) / (pu * 0.55), (y - cy) / (pv * 0.6))
            best = np.maximum(best, np.clip(1 - d * d, 0, 1) ** 0.6 * lift[iv, iu])
    fibre = tile_noise(size, 128, 54, octaves=2)
    tufts = tile_noise(size, 24, 55, octaves=2)
    height = best * (0.75 + 0.5 * tufts) + 0.45 * fibre
    return normal_map(height, 3.2)


def make_image(name, pixels, data=False):
    h, w, _ = pixels.shape
    img = bpy.data.images.new(name, w, h, alpha=False, is_data=data)
    if data:
        # Set before the pixels: changing it afterwards wipes them.
        img.colorspace_settings.name = "Non-Color"
    rgba = np.concatenate([pixels, np.ones((h, w, 1))], -1)
    img.pixels.foreach_set(rgba[::-1].astype(np.float32).ravel())
    img.file_format = "PNG"
    img.pack()
    return img


def make_material(name, image, rough=0.85, emission=None, double=False, normal=None, bump=1.0, normal_repeat=None):
    """Texture times vertex colour into the base colour; an optional normal
    map, which may repeat more often than the colour (normal_repeat)."""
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
    if normal is not None:
        ntex = nt.nodes.new("ShaderNodeTexImage")
        ntex.image = normal
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = bump
        nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
        if normal_repeat:
            coords = nt.nodes.new("ShaderNodeUVMap")
            mapping = nt.nodes.new("ShaderNodeMapping")
            mapping.inputs["Scale"].default_value = (normal_repeat[0], normal_repeat[1], 1.0)
            nt.links.new(coords.outputs["UV"], mapping.inputs["Vector"])
            nt.links.new(mapping.outputs["Vector"], ntex.inputs["Vector"])
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    return m


# World size of one texture repeat, per material (None: the piece's own UVs).
TILE = {"wood": 0.9, "logs": 1.6, "floor": 2.036, "fabric": 0.35, "plaid": 0.42, "smooth": 1.0, "glow": 1.0,
        "led-green": 1.0, "led-amber": 1.0,
        "rug": None, "leaf": None, "rings": None}
MATS = {}
RUG = dict(w=5.2, d=4.0, z=0.9)
PILE_TILE = 0.3


def build_materials():
    def textured(key, name, maker, rough, bump):
        color, normal = maker()
        MATS[key] = make_material(name, make_image(key, color), rough,
                                  normal=make_image(key + "-normal", normal, data=True), bump=bump)
    textured("wood", "room-wood", tex_wood, 0.7, 0.8)
    textured("logs", "room-logs", tex_logs, 0.8, 1.0)
    textured("floor", "room-floor", tex_herringbone, 0.6, 0.9)
    textured("fabric", "room-fabric", tex_fabric, 0.95, 0.7)
    textured("plaid", "room-plaid", tex_plaid, 0.95, 0.6)
    textured("rings", "room-rings", tex_rings, 0.8, 0.8)
    MATS["smooth"] = make_material("room-smooth", make_image("smooth", tex_smooth()), 0.6)
    MATS["leaf"] = make_material("room-leaf", make_image("leafcard", tex_leafcard()), 0.7, double=True)
    MATS["rug"] = make_material("room-rug", make_image("rug", tex_rug()), 1.0,
                                normal=make_image("rug-pile", tex_pile(), data=True), bump=1.0,
                                normal_repeat=(RUG["w"] / PILE_TILE, RUG["d"] / PILE_TILE))
    MATS["glow"] = make_material("room-glow", make_image("glow", np.ones((8, 8, 3))), 0.5, emission=(1.0, 0.86, 0.6))
    # The computer's little lights: they glow in its baked texture.
    MATS["led-green"] = make_material("room-led-green", make_image("led", np.ones((8, 8, 3))), 0.5, emission=(0.25, 1.6, 0.45))
    MATS["led-amber"] = make_material("room-led-amber", MATS["led-green"].node_tree.nodes["Image Texture"].image, 0.5, emission=(1.6, 0.8, 0.15))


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
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=2, profile=0.5, affect="EDGES", clamp_overlap=True)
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


def book(w, h, d, x, y, z, color, rot=(0, 0, 0)):
    rbox(w, h, d, x, y, z, "smooth", color, r=min(0.012, 0.25 * min(w, h, d)), rot=rot, seg=1)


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
        log((minX, H - 0.16, z), (maxX, H - 0.16, z), 0.14, jitter(HONEY), mat="logs", verts=14)
    for x, z in ((minX + 0.04, minZ + 0.04), (maxX - 0.04, minZ + 0.04), (minX + 0.04, maxZ - 0.04), (maxX - 0.04, maxZ - 0.04)):
        log((x, 0, z), (x, H, z), 0.2, HONEY, mat="logs", verts=14, cap=0.2)


def wlog(a, b, color):
    log(a, b, LOG_R, color, mat="logs", verts=10, cap=0.5, cap_seg=1)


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
        soft(x1 - x0 + 0.46, 0.16, 0.4, cx, y, z, "wood", HONEY, r=0.05)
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
    rbox(0.05, 0.13, math.hypot(dy, dz), x - 0.055, (top - 0.05) / 2, zc, "wood", HONEY_DARK, r=0.03, rot=(-math.atan2(dy, dz), 0, 0))
    ball(0.055, x - 0.12, 1.1, z0 + 0.2, "wood", HONEY_DARK)
    for zz in (z0 - 0.06, z1 + 0.06):
        log((maxX - 0.04, 0, zz), (maxX - 0.04, top + 0.12, zz), 0.1, PINE, cap=0.3)
    log((maxX - 0.04, top + 0.1, z0 - 0.18), (maxX - 0.04, top + 0.1, z1 + 0.18), 0.11, PINE)


# Sizes are a little over life size: the robot stands 1.8 m and the room is
# 12 m across, so furniture at true size looked lost in it.
BED = dict(x0=minX, x1=minX + 2.8, z0=minZ, z1=minZ + 3.6)
STAND = dict(x=BED["x1"] + 0.4, z=minZ + 0.4, top=0.72)
WARDROBE = dict(x=maxX - 0.66, z=4.6, w=1.26, h=3.5, d=2.5)
CHEST = dict(x=minX + 0.37, z=1.7, len=2.6, h=0.88, d=0.68)
BEAN = dict(x=-2.65, z=1.85, r=0.74)


def bed():
    part("bed")
    x0, x1, z0, z1 = BED["x0"], BED["x1"], BED["z0"], BED["z1"]
    bx = (x0 + x1) / 2
    px0, px1 = x0 + 0.17, x1 - 0.17
    hz, fz = z0 + 0.17, z1 - 0.15
    # Four thick posts with domed tops: tall at the head, lower at the foot.
    for x in (px0, px1):
        post(x, hz, 0, 1.55, 0.125, PINE_LIGHT)
        post(x, fz, 0, 1.1, 0.125, PINE_LIGHT)
    # Head and foot: two round rails with spindles between them.
    for z, low, high in ((hz, 0.62, 1.3), (fz, 0.52, 0.95)):
        for y in (low, high):
            log((px0, y, z), (px1, y, z), 0.075, jitter(PINE), cap=0.4)
        for k in range(1, 7):
            x = px0 + (px1 - px0) * k / 7
            log((x, low, z), (x, high, z), 0.04, jitter(PINE_LIGHT, 0.03), verts=8, cap=0.3, cap_seg=1)
    for x in (px0, px1):
        log((x, 0.37, hz), (x, 0.37, fz), 0.09, jitter(PINE), cap=0.4)
    # A deep mattress, a puffy plaid duvet folded back, plaid pillows.
    soft(x1 - x0 - 0.42, 0.3, fz - hz - 0.15, bx, 0.58, (hz + fz) / 2, "fabric", CREAM, r=0.12, puff=0.04)
    soft(x1 - x0 - 0.2, 0.2, 2.3, bx, 0.78, fz - 1.25, "plaid", PLAID_BEIGE, r=0.1, puff=0.09)
    soft(x1 - x0 - 0.15, 0.25, 0.42, bx, 0.86, fz - 2.45, "plaid", PLAID_BEIGE, r=0.12, puff=0.04)
    for x, ry in ((bx - 0.56, 0.05), (bx + 0.56, -0.06)):
        soft(1.0, 0.2, 0.62, x, 0.92, hz + 0.5, "plaid", "#efe2cf", r=0.1, puff=0.11, level=2, rot=(0.25, ry, 0))
    soft(0.55, 0.16, 0.5, bx + 0.31, 1.02, hz + 0.92, "plaid", PLAID_RUST, r=0.07, puff=0.1, rot=(0.35, -0.3, 0))
    soft(x1 - x0 - 0.36, 0.07, 0.62, bx, 0.9, fz - 0.5, "fabric", PLAID_RUST, r=0.035, puff=0.025)


def nightstand():
    part("nightstand")
    x, z, top = STAND["x"], STAND["z"], STAND["top"]
    # A tree stump: bark sides, a ringed top.
    cyl(0.32, top, x, top / 2, z, "logs", "#9a6a43", top=0.3, verts=18, cap=0.15)
    disc(0.29, x, top + 0.002, z)
    # The lamp's brass base and stem; the shade glows on the page.
    cyl(0.12, 0.06, x, top + 0.03, z, "smooth", BRASS, top=0.1, cap=0.4)
    ball(0.06, x, top + 0.09, z, "smooth", BRASS)
    rod((x, top + 0.09, z), (x, top + 0.4, z), 0.017, BRASS)
    cyl(0.05, 0.1, x + 0.18, top + 0.05, z + 0.1, "smooth", "#c95c45", cap=0.3)
    book(0.2, 0.045, 0.27, x - 0.15, top + 0.023, z + 0.08, "#4f7f8f", rot=(0, 0.35, 0))


def desk():
    part("desk")
    x0, x1, z0, z1, top = 1.45, 5.05, minZ, minZ + 1.7, 0.92
    dx, dz = (x0 + x1) / 2, (z0 + z1) / 2
    # A thick slab on four round legs with low stretchers.
    soft(x1 - x0, 0.12, z1 - z0, dx, top - 0.03, dz, "wood", HONEY, r=0.05)
    for x in (x0 + 0.2, x1 - 0.2):
        for z in (z0 + 0.26, z1 - 0.2):
            log((x, 0, z), (x, top - 0.08, z), 0.085, jitter(PINE), cap=0.3)
        log((x, 0.26, z0 + 0.26), (x, 0.26, z1 - 0.2), 0.05, PINE, cap=0.3)
    log((x0 + 0.2, 0.26, dz), (x1 - 0.2, 0.26, dz), 0.055, PINE, cap=0.3)
    t = top + 0.03
    computer(t)
    coffee(t)
    part("desk-items")
    for i, (h, color) in enumerate(((0.085, "#4f7f8f"), (0.07, "#d8b450"), (0.095, "#b8574a"))):
        book(0.44 - i * 0.04, h, 0.32 - i * 0.025, x0 + 0.42, t + (0, 0.085, 0.155)[i] + h / 2, minZ + 0.42, color, rot=(0, i * 0.18, 0))
    pot(x0 + 0.92, t, minZ + 0.32, 0.075, 0.1, "#c96a43")
    ball(0.062, x0 + 0.92, t + 0.17, minZ + 0.32, "smooth", "#6e9a5c", scale=(1, 1.4, 1))
    part("desk-lamp")
    lx, lz = x0 + 0.34, minZ + 1.05
    cyl(0.11, 0.042, lx, t + 0.021, lz, "smooth", BRASS, cap=0.5)
    rod((lx, t + 0.035, lz), (lx + 0.025, t + 0.52, lz - 0.17), 0.017, BRASS)
    ball(0.034, lx + 0.025, t + 0.52, lz - 0.17, "smooth", BRASS)
    rod((lx + 0.025, t + 0.52, lz - 0.17), (lx + 0.3, t + 0.62, lz + 0.12), 0.017, BRASS)
    cyl(0.05, 0.16, lx + 0.35, t + 0.57, lz + 0.17, "smooth", CREAM, top=0.11, cap=0.3, rot=(0.5, 0, 0))
    part("bin")
    cyl(0.17, 0.4, x0 - 0.25, 0.2, minZ + 0.42, "fabric", "#c99a5f", top=0.2, cap=0.2)
    cyl(0.205, 0.05, x0 - 0.25, 0.4, minZ + 0.42, "fabric", "#a87842", cap=0.5)


# --------------------------------------------------------------------------
# The desk corner, lit in Cycles and baked into textures (bake_lighting.py).
# An old beige computer after the 90s desktops: a CRT whose screen sits in a
# recess of its bezel, on a flat case with drive bays and lights; a cafezinho
# on its saucer beside it. Light, shadow and bounce come from the bake, so
# these shapes need clean silhouettes more than many polygons.
# --------------------------------------------------------------------------
BEIGE = "#e6dcc2"
BEIGE_DARK = "#d3c7a8"
BEIGE_SHADE = "#bfb293"
CHARCOAL = "#34363b"
FACE_Z = CRT["z"] + 0.026   # the monitor's front, in front of the screen
COFFEE = dict(x=2.0, z=-2.25)  # home-room.js puts the steam here


def revolve(profile, x, y, z, mat, color, segs=28, rot=(0, 0, 0)):
    """A turned shape (cup, saucer) from a profile of (radius, height)
    points, closed on the axis at both ends."""
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0.0, h)) for r, h in profile]
    edges = [bm.edges.new((verts[k], verts[k + 1])) for k in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * math.pi, steps=segs, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_obj("turned", bm)
    place(obj, x, y, z, rot)
    return finish(obj, mat, color)


def tube_arc(centre, radius, tube, a0, a1, yaw, mat, color, segs=10, sides=8):
    """A bent tube (a cup's handle): an arc of radius `radius` in the
    vertical plane turned by `yaw`, from angle a0 to a1 (0 is outwards)."""
    bm = bmesh.new()
    rings = []
    for i in range(segs + 1):
        a = a0 + (a1 - a0) * i / segs
        c = Vector((math.cos(a) * radius, 0.0, math.sin(a) * radius))
        out = Vector((math.cos(a), 0.0, math.sin(a)))
        side = Vector((0.0, 1.0, 0.0))
        rings.append([bm.verts.new(c + (out * math.cos(b) + side * math.sin(b)) * tube)
                      for b in (2 * math.pi * k / sides for k in range(sides))])
    for i in range(segs):
        for k in range(sides):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k]))
    for ring in (rings[0], rings[-1]):
        bm.faces.new(ring)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_obj("handle", bm)
    obj.data.transform(Matrix.Translation(P(*centre)) @ Matrix.Rotation(yaw, 4, "Z"))
    return finish(obj, mat, color)


def tapered(w0, h0, w1, h1, depth, x, y, z, mat, color, r=0.05, drop=0.0):
    """A rounded box narrowing from w0 x h0 at its front (room +z) to
    w1 x h1 at its back, its back dropped by `drop`: a CRT's rear shell."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(r, 0.2), segments=2, profile=0.5, affect="EDGES", clamp_overlap=True)
    for v in bm.verts:
        t = v.co.y + 0.5  # 0 at the front (Blender -y is room +z), 1 at the back
        v.co.x *= w0 + (w1 - w0) * t
        v.co.z = v.co.z * (h0 + (h1 - h0) * t) - drop * t
        v.co.y *= depth
    obj = new_obj("shell", bm)
    apply_subsurf(obj, 1)
    place(obj, x, y, z)
    return finish(obj, mat, color)


def cut(obj, cutter):
    """Carve `cutter` out of `obj` and drop the cutter."""
    mod = obj.modifiers.new("cut", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "EXACT"
    mod.object = cutter
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.clear()
    old = obj.data
    obj.data = me
    bpy.data.meshes.remove(old)
    PARTS.remove(cutter)
    bpy.data.objects.remove(cutter, do_unlink=True)
    for poly in obj.data.polygons:
        poly.use_smooth = True


def label(text, size, x, y, z, color, mat="smooth"):
    """Raised lettering facing the room (+z), centred on (x, y)."""
    curve = bpy.data.curves.new("label", "FONT")
    curve.body = text
    curve.size = size
    curve.resolution_u = 2
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    tmp = bpy.data.objects.new("label", curve)
    bpy.context.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp, do_unlink=True)
    bpy.data.curves.remove(curve)
    obj = bpy.data.objects.new("label", me)
    bpy.context.collection.objects.link(obj)
    # Text lies in Blender's xy plane; stand it up to face the room.
    obj.data.transform(Matrix.Translation(P(x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
    return finish(obj, mat, color, smooth=False)


def computer(t):
    part("computer")
    cx, sy = CRT["x"], CRT["y"]
    # The flat desktop case, the monitor standing on it.
    case_y = t + 0.0625
    soft(0.94, 0.125, 0.78, cx, case_y, -3.01, "smooth", BEIGE, r=0.025)
    front = -2.62
    rbox(0.9, 0.004, 0.006, cx, t + 0.105, front + 0.001, "smooth", BEIGE_SHADE, r=0.001, seg=1)
    # Power switch and two lights on the left, a floppy drive on the right, a
    # grille between them (the big buttons stand in front of the middle).
    rbox(0.04, 0.036, 0.012, cx - 0.4, t + 0.055, front + 0.004, "smooth", BEIGE_DARK, r=0.006)
    rbox(0.012, 0.006, 0.006, cx - 0.35, t + 0.068, front + 0.002, "led-green", "#ffffff", r=0.002, seg=1)
    rbox(0.012, 0.006, 0.006, cx - 0.35, t + 0.048, front + 0.002, "led-amber", "#ffffff", r=0.002, seg=1)
    rbox(0.18, 0.05, 0.006, cx + 0.33, t + 0.058, front + 0.001, "smooth", BEIGE_DARK, r=0.006)
    rbox(0.12, 0.008, 0.008, cx + 0.32, t + 0.064, front + 0.003, "smooth", CHARCOAL, r=0.003, seg=1)
    rbox(0.022, 0.012, 0.01, cx + 0.39, t + 0.046, front + 0.004, "smooth", BEIGE_SHADE, r=0.003, seg=1)
    for k in range(6):
        rbox(0.004, 0.05, 0.004, cx - 0.1 + k * 0.04, t + 0.058, front + 0.001, "smooth", BEIGE_SHADE, r=0.0015, seg=1)
    rbox(0.2, 0.015, 0.3, cx, t + 0.132, -3.0, "smooth", BEIGE_DARK, r=0.007)  # swivel foot
    # The monitor's face: a rounded block with a recess the screen sits in.
    face_d = 0.24
    face = soft(0.9, 0.72, face_d, cx, sy + 0.01, FACE_Z - face_d / 2, "smooth", BEIGE, r=0.05)
    # The recess narrows a little inwards and stops just behind the screen.
    hole = tapered(0.72, 0.555, 0.68, 0.515, 0.04, cx, sy, FACE_Z - 0.015, "smooth", BEIGE, r=0.015)
    cut(face, hole)
    # The dark glass around the screen, at the bottom of the recess.
    rbox(0.69, 0.525, 0.004, cx, sy, FACE_Z - 0.0335, "smooth", CHARCOAL, r=0.002, seg=1)
    # A badge and the maker's name on the chin, knobs on the right.
    chin = sy - 0.2675 - 0.04
    rbox(0.15, 0.03, 0.004, cx - 0.22, chin, FACE_Z + 0.001, "smooth", CHARCOAL, r=0.006, seg=1)
    # The lettering is too fine for the atlas: it stays a piece of its own,
    # shaded like the rest of the room.
    part("computer-label")
    label("SATO-80", 0.02, cx - 0.22, chin - 0.001, FACE_Z + 0.0032, CREAM)
    part("computer")
    for k, kx in enumerate((cx + 0.28, cx + 0.33)):
        cyl(0.01, 0.01, kx, chin, FACE_Z + 0.004, "smooth", BEIGE_DARK, verts=10, cap=0.4, rot=(math.pi / 2, 0, 0))
    rbox(0.034, 0.02, 0.008, cx + 0.385, chin, FACE_Z + 0.003, "smooth", BEIGE_DARK, r=0.004)
    rbox(0.01, 0.006, 0.004, cx + 0.385, chin + 0.022, FACE_Z + 0.002, "led-green", "#ffffff", r=0.002, seg=1)
    # The deep rear of the tube, and vents across its top.
    tapered(0.86, 0.68, 0.52, 0.42, 0.52, cx, sy + 0.005, FACE_Z - face_d - 0.24, "smooth", BEIGE, r=0.08, drop=0.06)
    for k in range(9):
        rbox(0.05, 0.006, 0.012, cx - 0.2 + k * 0.05, sy + 0.371, FACE_Z - 0.15, "smooth", BEIGE_SHADE, r=0.002, seg=1)
    # The box under the two big buttons, white like the computer; its cable
    # runs back to the case. The buttons themselves are drawn by the page.
    soft(0.8, 0.09, 0.3, cx, t + 0.045, PADS_Z, "smooth", BEIGE, r=0.04)
    for px in (3.01, 3.39):
        cyl(0.145, 0.025, px, t + 0.1, PADS_Z, "smooth", BEIGE_DARK, cap=0.3, verts=18)
    rod((cx, t + 0.02, PADS_Z - 0.15), (cx, t + 0.02, front), 0.01, CHARCOAL)


def coffee(t):
    """A cafezinho: a small cup on a teal saucer, a spoon and a sugar cube."""
    part("coffee")
    x, z = COFFEE["x"], COFFEE["z"]
    saucer = [(0.0, 0.004), (0.045, 0.004), (0.05, 0.0), (0.056, 0.0), (0.06, 0.004), (0.098, 0.012),
              (0.112, 0.0175), (0.11, 0.02), (0.098, 0.016), (0.06, 0.0095), (0.048, 0.009), (0.0, 0.009)]
    revolve(saucer, x, t, z, "smooth", TEAL, segs=24)
    y0 = t + 0.009
    cup = [(0.0, 0.0), (0.024, 0.0), (0.028, 0.004), (0.03, 0.008), (0.039, 0.022), (0.046, 0.045),
           (0.05, 0.066), (0.052, 0.074), (0.0505, 0.0765), (0.048, 0.0745), (0.044, 0.05),
           (0.036, 0.024), (0.028, 0.013), (0.0, 0.013)]
    revolve(cup, x, y0, z, "smooth", CREAM, segs=24)
    # Coffee to just under the rim, with a lighter edge where it meets the cup.
    disc(0.0455, x, y0 + 0.063, z, "smooth", "#6b4228", verts=24)
    disc(0.037, x, y0 + 0.0633, z, "smooth", "#3a2214", verts=24)
    handle_yaw = math.radians(-35)  # towards the room, to the right
    hx, hz = x + math.cos(handle_yaw) * 0.052, z - math.sin(handle_yaw) * 0.052
    tube_arc((hx, y0 + 0.042, hz), 0.02, 0.0055, -2.3, 2.3, handle_yaw, "smooth", CREAM)
    # A teaspoon resting on the saucer, and one sugar cube.
    sx, sz = x - 0.03, z + 0.075
    rod((sx - 0.035, y0 + 0.006, sz - 0.01), (sx + 0.045, y0 + 0.012, sz + 0.012), 0.0035, "#c9c3b6", mat="smooth", verts=6)
    ball(0.013, sx - 0.048, y0 + 0.004, sz - 0.014, "smooth", "#c9c3b6", scale=(1.0, 0.35, 0.7))
    rbox(0.018, 0.016, 0.018, x + 0.07, y0 + 0.008, z + 0.035, "smooth", "#fbf7ee", r=0.003, rot=(0, 0.4, 0))


def chair():
    part("chair")
    cx, cz, a, s = 4.45, -1.2, -0.55, 1.2
    ca, sa = math.cos(a), math.sin(a)

    def at(x, y, z):
        x, z = x * s, z * s
        return (cx + x * ca + z * sa, y, cz - x * sa + z * ca)

    # A log chair with a puffy teal cushion and a spindle back.
    soft(0.56 * s, 0.08, 0.52 * s, *at(0, 0.5, 0), "wood", HONEY, r=0.035, rot=(0, a, 0))
    soft(0.5 * s, 0.1, 0.46 * s, *at(0, 0.58, -0.02), "plaid", TEAL, r=0.045, puff=0.05, rot=(0, a, 0))
    for sx in (-0.22, 0.22):
        log(at(sx, 0, -0.2), at(sx, 0.48, -0.2), 0.042, jitter(PINE), cap=0.4)
        X, _, Z = at(sx, 0, 0.22)
        post(X, Z, 0, 1.12, 0.045, PINE_LIGHT)
    log(at(-0.22, 1.02, 0.22), at(0.22, 1.02, 0.22), 0.042, PINE, cap=0.4)
    for k in range(1, 4):
        sx = -0.22 + 0.44 * k / 4
        log(at(sx, 0.55, 0.22), at(sx, 1.02, 0.22), 0.022, PINE_LIGHT, verts=8, cap=0.3, cap_seg=1)


def shelves_right():
    part("shelf-right")
    for y in (1.6, 2.3):
        soft(0.34, 0.07, 2.6, maxX - 0.17, y, 1.3, "wood", HONEY, r=0.028)
        for z in (0.2, 2.4):
            soft(0.26, 0.18, 0.06, maxX - 0.13, y - 0.11, z, "wood", HONEY_DARK, r=0.03)
    z = 0.12
    for i in range(12):
        h = 0.4 + ((i * 37) % 11) / 40
        w = 0.1 + ((i * 13) % 5) / 100
        book(0.25, h, w, maxX - 0.18, 1.635 + h / 2, z + w / 2, SPINES[i % 6])
        z += w + 0.01
    rbox(0.035, 0.3, 0.24, maxX - 0.2, 2.49, 1.2, "wood", HONEY_DARK, r=0.012, rot=(0, 0, 0.12))
    pot(maxX - 0.18, 2.335, 0.45, 0.095, 0.16, CREAM)
    bush(maxX - 0.18, 2.46, 0.45, 9, 0.15, 0.24, 0.19, 0.1, ["#5e9b4f", "#4f8a44"], 3, droop=0.4)
    pot(maxX - 0.18, 2.335, 1.8, 0.075, 0.11, "#c96a43")
    ball(0.07, maxX - 0.18, 2.51, 1.8, "smooth", "#6e9a5c", scale=(1, 1.3, 1))


def wardrobe():
    part("wardrobe")
    x, z, w, h, d = WARDROBE["x"], WARDROBE["z"], WARDROBE["w"], WARDROBE["h"], WARDROBE["d"]
    front = x - w / 2
    soft(w, h, d, x, h / 2 + 0.12, z, "wood", HONEY, r=0.12)
    soft(w + 0.14, 0.17, d + 0.18, x - 0.02, h + 0.2, z, "wood", HONEY_DARK, r=0.07)
    soft(w + 0.06, 0.16, d + 0.08, x, 0.08, z, "wood", HONEY_DARK, r=0.06)
    for sz in (-0.6, 0.6):
        soft(0.06, h - 0.3, 1.16, front - 0.01, h / 2 + 0.14, z + sz, "wood", PINE, r=0.045)
        for py, ph in ((h * 0.74, h * 0.34), (h * 0.3, h * 0.44)):
            soft(0.05, ph, 0.86, front - 0.045, py, z + sz, "wood", HONEY, r=0.06)
        ball(0.06, front - 0.1, h * 0.52, z + sz * 0.15, "wood", HONEY_DARK)
    for zz in (z - d / 2, z + d / 2):
        post(front + 0.02, zz, 0, h + 0.22, 0.085, PINE_LIGHT)
    part("plant-wardrobe")
    # A pothos trailing over the top and down the front.
    top = h + 0.29
    pot(x, top, z - 0.45, 0.15, 0.2, CREAM)
    r = random.Random(5)
    vine = [(x - 0.75 * t, top + 0.24 - max(0.0, t - 0.25) * 2.0, z - 0.45 + 0.1 * math.sin(t * 9)) for t in np.linspace(0, 0.85, 12)]
    for k in range(len(vine) - 1):
        rod(vine[k], vine[k + 1], 0.009, "#4f7a3a")
    for p in vine:
        leaf(p, r.uniform(0, 6.28), r.uniform(-0.4, 0.3), 0.16, 0.13, r.choice(["#5e9b4f", "#7bb35e"]), droop=0.2)
    bush(x, top + 0.11, z - 0.45, 8, 0.12, 0.36, 0.2, 0.16, ["#5e9b4f", "#7bb35e"], 6, droop=0.5, pitch=(-0.1, 0.4))


def chest():
    part("chest")
    x, z, length, h, dd = CHEST["x"], CHEST["z"], CHEST["len"], CHEST["h"], CHEST["d"]
    soft(dd, h - 0.1, length, x, (h - 0.1) / 2 + 0.1, z, "wood", HONEY, r=0.09)
    soft(dd + 0.08, 0.07, length + 0.1, x + 0.02, h + 0.01, z, "wood", PINE, r=0.035)
    for sz in (-1.12, 1.12):
        for sx in (-0.22, 0.22):
            ball(0.06, x + sx, 0.06, z + sz, "wood", HONEY_DARK, scale=(1, 0.9, 1))
    for dz in (-0.86, 0, 0.86):
        soft(0.06, 0.62, 0.78, x + dd / 2, 0.49, z + dz, "wood", PINE_LIGHT, r=0.06)
        for kz in (-0.21, 0.21):
            ball(0.042, x + dd / 2 + 0.05, 0.55, z + dz + kz, "wood", HONEY_DARK)
    top = h + 0.045
    part("chest-items")
    # A record player, two records, and a little autumn tree in a pot.
    soft(0.53, 0.13, 0.46, x, top + 0.065, z + 0.18, "wood", HONEY_DARK, r=0.04)
    cyl(0.19, 0.016, x, top + 0.138, z + 0.18, "smooth", "#26282c", verts=24, cap=0.2)
    cyl(0.055, 0.018, x, top + 0.141, z + 0.18, "smooth", "#c95c45", verts=14, cap=0)
    rod((x + 0.18, top + 0.15, z + 0.36), (x + 0.05, top + 0.15, z + 0.07), 0.009, "#c9ccd1")
    rbox(0.4, 0.035, 0.36, x, top + 0.018, z - 0.66, "smooth", "#4f7f8f", r=0.009, rot=(0, 0.2, 0))
    rbox(0.36, 0.035, 0.31, x, top + 0.053, z - 0.66, "smooth", "#d8b450", r=0.009, rot=(0, -0.1, 0))
    pot(x, top, z + 1.0, 0.12, 0.19, TEAL)
    rod((x, top + 0.17, z + 1.0), (x + 0.035, top + 0.5, z + 1.01), 0.014, "#6b4a32", mat="wood")
    bush(x, top + 0.24, z + 1.0, 16, 0.36, 0.46, 0.12, 0.07, ["#e08a3c", "#d96f35", "#e9a84e"], 9, droop=0.2)
    part("shelf-left")
    # The plank and its brackets; its books and frame are the page's wall art.
    soft(0.28, 0.05, 1.7, minX + 0.15, 1.775, z, "wood", HONEY, r=0.02)
    for dz in (-0.7, 0.7):
        soft(0.2, 0.14, 0.05, minX + 0.11, 1.68, z + dz, "wood", HONEY_DARK, r=0.025)


def beanbag():
    part("beanbag")
    x, z, br = BEAN["x"], BEAN["z"], BEAN["r"]
    # A big round floor cushion, tufted in the middle, and a plaid pillow.
    obj = cyl_mesh(br, 0.38, 24, 0.9, cap_seg=4)
    for v in obj.data.vertices:
        rr = math.hypot(v.co.x, v.co.y) / br
        if v.co.z > 0:
            v.co.z -= 0.08 * math.exp(-(rr / 0.25) ** 2)
    place(obj, x, 0.2, z)
    finish(obj, "fabric", "#d9a77a")
    ball(0.045, x, 0.33, z, "fabric", "#b98257")
    soft(0.54, 0.18, 0.54, x + 0.16, 0.5, z - 0.16, "plaid", PLAID_RUST, r=0.09, puff=0.09, rot=(0.6, 0.4, 0))
    part("floor-books")
    for i in range(4):
        book(0.4 - i * 0.035, 0.08, 0.3, BED["x1"] + 0.3, 0.04 + i * 0.08, BED["z1"] + 0.25, SPINES[(i + 2) % 6], rot=(0, i * 0.25 - 0.3, 0))
    rbox(0.42, 0.014, 0.3, x + 0.7, 0.007, z - 0.85, "smooth", "#6e8a5c", r=0.005)
    for s in (-1, 1):
        rbox(0.2, 0.024, 0.28, x + 0.7 + s * 0.1, 0.026, z - 0.85, "fabric", "#faf4e8", r=0.007, rot=(0, 0, s * 0.1))
    # Fluffy slippers by the bed.
    for k, dz in enumerate((0, 0.18)):
        soft(0.13, 0.085, 0.29, BED["x1"] + 0.28 + k * 0.05, 0.042, BED["z1"] - 0.7 + dz, "fabric", CREAM, r=0.04, puff=0.025, rot=(0, 0.3 + k * 0.15, 0))


def rug():
    part("rug")
    w, d, z = RUG["w"], RUG["d"], RUG["z"]
    obj = soft(w, 0.045, d, 0, 0.0225, z, "rug", "#ffffff", r=0.02)
    obj["uv"] = "fit"
    # Yarn fringe on the two short ends: little tassels lying on the floor.
    bm = bmesh.new()
    for side in (-1, 1):
        for k in range(44):
            zz = z - d / 2 + 0.08 + (d - 0.16) * k / 43
            x0 = side * (w / 2 - 0.01)
            sway = math.sin(k * 1.7) * 0.012
            length = 0.11 + 0.025 * math.sin(k * 2.3)
            pts = [P(x0, 0.012, zz - 0.012), P(x0, 0.012, zz + 0.012),
                   P(x0 + side * length, 0.006, zz + 0.016 + sway), P(x0 + side * length, 0.006, zz - 0.016 + sway)]
            f = bm.faces.new([bm.verts.new(p) for p in pts])
            f.normal_update()
            if f.normal.z < 0:
                f.normal_flip()
    finish(new_obj("fringe", bm), "fabric", "#efe6d4", smooth=False)


def plants():
    part("plant-corner")
    # A fiddle-leaf fig: a slim trunk and big, droopy leaves up the stem.
    cx, cz = -2.0, minZ + 0.5
    pot(cx, 0, cz, 0.3, 0.6, TEAL)
    rod((cx, 0.5, cz), (cx + 0.05, 1.85, cz + 0.04), 0.034, "#7a5634", mat="wood", verts=8)
    bush(cx + 0.02, 0.7, cz, 26, 1.3, 0.62, 0.44, 0.27, ["#5e9b4f", "#4f8a44", "#6faa58"], 11, droop=0.3, pitch=(0.0, 0.8))
    part("plant-snake")
    sx, sz = maxX - 0.38, 7.95
    pot(sx, 0, sz, 0.2, 0.38, CREAM)
    r = random.Random(13)
    for k in range(9):
        yaw = k * 2.4
        base = (sx + math.cos(yaw) * 0.06, 0.36, sz - math.sin(yaw) * 0.06)
        leaf(base, yaw, 1.25 + r.uniform(-0.15, 0.15), 0.8 + r.uniform(-0.18, 0.12), 0.11, r.choice(["#4f7a3a", "#6b8f3e"]), droop=-0.05, fold=0.3)
    part("plant-sill")
    hx, hy, hz = WIN["x1"] - 0.32, WIN["y0"] - 0.07, minZ + 0.12
    pot(hx, hy, hz, 0.08, 0.13, "#c96a43")
    bush(hx, hy + 0.12, hz, 12, 0.1, 0.25, 0.12, 0.07, ["#6faa58", "#5e9b4f"], 17, droop=0.4)


def wall_bits():
    part("clock")
    cz = -1.7
    cyl(0.4, 0.1, minX + 0.06, 2.85, cz, "wood", HONEY, verts=28, cap=0.5, rot=(0, 0, math.pi / 2))
    cyl(0.33, 0.02, minX + 0.12, 2.85, cz, "smooth", CREAM, verts=28, cap=0, rot=(0, 0, math.pi / 2))
    rbox(0.02, 0.23, 0.03, minX + 0.14, 2.94, cz, "smooth", "#4a3326", r=0.006)
    rbox(0.02, 0.03, 0.18, minX + 0.14, 2.85, cz + 0.075, "smooth", "#4a3326", r=0.006)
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
    cy, pz = H - 1.1, 2.6
    rod((0, H - 0.3, pz), (0, cy + 0.35, pz), 0.009, "#3a2b20")
    cyl(0.1, 0.06, 0, H - 0.33, pz, "wood", HONEY_DARK, cap=0.5)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.35)
    edges = [(e.verts[0].co.copy(), e.verts[1].co.copy()) for e in bm.edges]
    bm.free()
    for a, b in edges:
        rod((a.x, cy + a.z, pz - a.y), (b.x, cy + b.z, pz - b.y), 0.014, PINE_LIGHT, mat="wood")
    ball(0.11, 0, cy, pz, "glow", "#fff1c4")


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


# Parts lit in Cycles and baked into textures, and the atlas each goes to.
BAKED = {"desk": "desk", "computer": "computer", "coffee": "computer"}
# Texel density inside an atlas: the coffee is small and seen close.
DENSITY = {"coffee": 1.7}
ATLAS = 1024


def string_bulbs():
    """Where the page hangs its string of lights (home-room.js)."""
    top, bulbs = H - 0.35, []
    for a, b, count, sag in (((minX + 0.15, minZ + 0.12), (-0.2, minZ + 0.12), 14, 0.32),
                             ((-0.2, minZ + 0.12), (maxX - 0.15, minZ + 0.12), 14, 0.32),
                             ((minX + 0.12, minZ + 0.15), (minX + 0.12, maxZ - 0.6), 18, 0.38)):
        for i in range(count):
            t = (i + 0.5) / count
            bulbs.append((a[0] + (b[0] - a[0]) * t, top - sag * math.sin(math.pi * t), a[1] + (b[1] - a[1]) * t))
    return bulbs


def bake_rigs():
    """By day the page's lights and the window; by night its moonlight, the
    bedside lamp, the monitor and the string of lights (home-room.js)."""
    into_room = P(0, 0, -1)
    day = [("AREA", "bake-window", 60.0, "#fff3e0", P(0, 2.4, minZ + 0.05), into_room, (2.6, 2.1))]
    night = [("POINT", "bake-lamp", 4 * math.pi * 7, "#ffae5c", P(-2.8, 1.22, -3.06), None, 0.08),
             ("AREA", "bake-screen", math.pi * 2.6 * 1.5, "#6c76ff", P(CRT["x"], CRT["y"], CRT["z"] + 0.003), into_room, (0.66, 0.495))]
    palette = ["#ffd27a", "#ffb36b", "#ff8fa3", "#9fe0ff", "#fff1c4"]
    for i, at in enumerate(string_bulbs()):
        night.append(("POINT", f"bake-bulb-{i}", 1.2, palette[i % 5], P(*at), None, 0.045))
    return (lambda: bake_lighting.rig(P, bake_lighting.DAY, day),
            lambda: bake_lighting.rig(P, bake_lighting.NIGHT, night))


def bake_parts():
    """Join each baked part, bake its atlas with the whole room around it,
    and take it out of PARTS (it skips the vertex occlusion)."""
    baked = [obj for obj in PARTS if obj["part"] in BAKED]
    rest = [obj for obj in PARTS if obj["part"] not in BAKED]
    shell_objects = [obj for obj in rest if obj["part"] in bake_lighting.SHELL]
    if os.environ.get("BAKE_DEBUG"):
        for obj in baked:
            print("PIECE", obj["part"], obj.name, sum(len(p.vertices) - 2 for p in obj.data.polygons))
    groups = {}
    for obj in baked:
        groups.setdefault(obj["part"], []).append(obj)
    joined = {name: bake_lighting.join(objects, name) for name, objects in groups.items()}
    day, night = bake_rigs()
    for atlas in dict.fromkeys(BAKED.values()):
        objects = [joined[p] for p, a in BAKED.items() if a == atlas and p in joined]
        bake_lighting.bake_atlas(atlas, objects, DENSITY, ATLAS, day, night, shell_objects, P)
    PARTS[:] = rest
    return list(joined.values())


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build_materials()
    for build in (shell, wall_panels, window, door, bed, nightstand, desk, chair, shelves_right,
                  wardrobe, chest, beanbag, rug, plants, wall_bits):
        build()
    for obj in PARTS:
        project_uvs(obj)
        paint(obj)
        obj.data.materials.clear()
        obj.data.materials.append(MATS[obj["mat"]])
    baked = bake_parts()
    for o in baked:
        print("ROOM_FURNITURE baked", o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
    names = list(dict.fromkeys(obj["part"] for obj in PARTS))
    for obj in PARTS:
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
    tris = sum(len(p.vertices) - 2 for p in room.data.polygons) + sum(len(p.vertices) - 2 for o in baked for p in o.data.polygons)
    print("ROOM_FURNITURE tris", tris, "verts", len(room.data.vertices))
    pieces = split_parts(room, names) + baked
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
    for name, eye, look in (("preview", (0, 2.6, 7.6), (0, 1.2, -1.0)), ("preview-left", (2.0, 2.4, 6.0), (-4.5, 0.9, -0.5)), ("preview-right", (-2.0, 2.4, 5.5), (4.5, 1.0, 2.5))):
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        cam.data.lens = 20
        scene.collection.objects.link(cam)
        cam.location = P(*eye)
        cam.rotation_euler = (P(*look) - P(*eye)).to_track_quat("-Z", "Y").to_euler()
        scene.camera = cam
        scene.render.filepath = os.path.join(out, name + ".png")
        bpy.ops.render.render(write_still=True)


main()
