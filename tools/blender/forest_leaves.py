"""Model the forest's leaves and photograph them into one atlas.

Each kind of foliage (a spray of small leaves, a palm frond, a fern, a heliconia leaf…)
is built as real geometry, curved and folded, lit softly and rendered from
above by Cycles with a transparent background: `leaves.webp`, 2048 x 1024. The
plants in forest_models.py are cards cut from it by `TILES`.
"""
import math
import os
import random

import bpy
import numpy as np

W, H, UNIT = 2048, 1024, 512  # 512 px to one Blender unit
# name: (x, y, width, height) in pixels, from the top left corner.
TILES = {
    "branch": (0, 0, 512, 512), "legume": (512, 0, 512, 512),
    "cecropia": (0, 512, 512, 512), "philodendron": (512, 512, 512, 512),
    "palm": (1024, 0, 256, 1024), "treefern": (1280, 0, 256, 1024),
    "heliconia": (1536, 0, 256, 768),
    "fern": (1792, 0, 256, 384), "flower": (1792, 384, 128, 384), "bromeliad": (1920, 384, 128, 384),
}


def srgb(c):
    v = np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


class Sheet:
    def __init__(self):
        self.v, self.f, self.uv, self.c, self.tile = [], [], [], [], None

    def leaf(self, x, y, angle, length, width, colour, z=0.0, bend=0.0, fold=0.25, lift=0.0, twist=0.0, shape=None, nl=9, veins=1.0, side=0.0):
        """One blade from (x, y) along `angle`; `shape(t)` is its half width."""
        shape = shape or (lambda t: math.sin(math.pi * min(1, t * 1.02) ** 0.72) ** 0.8 * (1 - 0.12 * t) + (0.05 if t < 0.95 else 0))
        base, ca, sa = len(self.v), math.cos(angle), math.sin(angle)
        rgb = srgb(colour)
        for i in range(nl + 1):
            t = i / nl
            along, off = t * length, bend * length * t * t
            half = max(0.0, shape(t)) * width
            for j in range(5):
                s = (j - 2) / 2
                px, py = along, off + s * half
                pz = z + abs(s) * half * fold + lift * length * math.sin(t * math.pi * 0.9) * 0.4 + s * half * twist
                self.v.append((x + px * ca - py * sa, y + px * sa + py * ca, pz))
                self.uv.append((t, s))
                self.c.append((*(rgb * (0.9 + 0.2 * t)), veins))
            if i:
                a = base + (i - 1) * 5
                for j in range(4):
                    self.f.append((a + j, a + 5 + j, a + 6 + j, a + 1 + j))

    def stem(self, points, r0, r1, colour, z=0.03):
        for k in range(len(points) - 1):
            (x0, y0), (x1, y1) = points[k], points[k + 1]
            d = math.atan2(y1 - y0, x1 - x0)
            a = r0 + (r1 - r0) * k / (len(points) - 1)
            self.leaf(x0, y0, d, math.hypot(x1 - x0, y1 - y0) * 1.08, a, colour, z=z, fold=-0.7, shape=lambda t: 1, nl=1, veins=0)


def fit(sheet):
    """Shrink every drawing that spills out of its tile, about its foot."""
    if sheet.tile:
        name, first = sheet.tile
        x, y, w, h = cell(name)
        pts, mid, m = np.array(sheet.v[first:]), x + w / 2, 0.012
        k = min(1, (w / 2 - m) / np.abs(pts[:, 0] - mid).max(), (h - m) / (pts[:, 1] - y).max())
        for i in range(first, len(sheet.v)):
            a, b, c = sheet.v[i]
            sheet.v[i] = (mid + (a - mid) * k, y + (b - y) * k, c)


def cell(name):
    x, y, w, h = TILES[name]
    return x / UNIT, (H - y - h) / UNIT, w / UNIT, h / UNIT  # lower left corner


DEEP, MID, FRESH, YOUNG = "#46772f", "#5f933a", "#84ab40", "#a9bd4e"


def draw(sheet):
    r = random.Random(12)

    def tile(name):
        fit(sheet)
        sheet.tile = (name, len(sheet.v))
        return cell(name)

    # Sprays of small, separate leaves, turned every way, for the round crowns
    # and bushes: flat and plain, so that the light on the clump draws them.
    def spray(name, count, length, breadth, colours, reach=0.4):
        ox, oy, w, h = tile(name)
        spots = []
        for i in range(count * 40):
            if len(spots) == count:
                break
            a, d = r.random() * math.tau, reach * r.random() ** 0.6
            x, y = ox + 0.5 + math.cos(a) * d, oy + 0.5 + math.sin(a) * d
            if all(math.hypot(x - p, y - q) > length * 0.5 for p, q in spots):
                spots.append((x, y))
        for i, (x, y) in enumerate(spots):
            a, l = r.random() * math.tau, length * r.uniform(0.85, 1.2)
            sheet.leaf(x - math.cos(a) * l / 2, y - math.sin(a) * l / 2, a, l, breadth * r.uniform(0.9, 1.15), r.choice(colours), z=0.02 + 0.1 * i / count, bend=r.uniform(-0.12, 0.12), fold=0.18, lift=0.15, nl=8, veins=0.25, shape=lambda t: math.sin(math.pi * min(1, 0.04 + 0.95 * t) ** 0.85) ** 0.75)

    greens = ["#6c9a37", "#77a33b", "#82ab3f", "#6f9e3b", "#8db446"]
    spray("branch", 58, 0.145, 0.037, greens, 0.42)
    spray("legume", 88, 0.108, 0.029, greens + ["#97ba4c"], 0.42)

    # Embaúba: a hand of long lobes, paler underneath.
    ox, oy, w, h = tile("cecropia")
    for k in range(9):
        a = 1.57 + (k - 4) * 0.62
        l = 0.46 * (1 - 0.055 * abs(k - 4)) * (0.86 if abs(k - 4) == 4 else 1)
        sheet.leaf(ox + 0.5, oy + 0.45, a, l, 0.088, r.choice(["#6b9a45", "#77a64b", "#63923f"]), z=0.02 * (k % 2) + 0.03, fold=0.35, lift=0.25, shape=lambda t: (0.22 + 0.78 * min(1, t / 0.62) ** 1.2) * (1 - max(0, (t - 0.62) / 0.38) ** 2.4), nl=12)
    sheet.leaf(ox + 0.47, oy + 0.45, 0, 0.06, 0.03, "#9fb070", z=0.12, veins=0, shape=lambda t: math.sin(math.pi * t) + 0.05)

    # Philodendron: a big heart with deep cuts.
    ox, oy, w, h = tile("philodendron")
    for k in range(17):
        q = (k - 8) / 8
        a = 1.57 + q * 2.25
        y0 = oy + 0.36 + 0.16 * (1 - abs(q)) ** 1.0
        l = (0.42 - 0.15 * abs(q) ** 1.6) * (1.05 if k % 2 else 0.94)
        sheet.leaf(ox + 0.5 + 0.03 * q, y0, a, l, 0.056 + 0.02 * (1 - abs(q)), r.choice(["#4c8a3f", "#569646", "#468039"]), z=0.03 + 0.012 * (k % 2), fold=0.3, lift=0.35, bend=-0.12 * q, shape=lambda t: (0.55 + 0.45 * math.sin(math.pi * min(1, t * 1.05))) * (1 - max(0, (t - 0.7) / 0.3) ** 2), nl=9)
    sheet.stem([(ox + 0.5, oy + 0.3), (ox + 0.5, oy + 0.62), (ox + 0.5, oy + 0.9)], 0.011, 0.003, "#8fae5a", z=0.13)

    # Fronds: a spine with leaflets; `feather` cuts each leaflet again.
    def frond(name, count, spread, breadth, colours, feather=0, tilt=0.95, start=0.05, rib="#8c9a4c", droop=0.0):
        ox, oy, w, h = tile(name)
        mid, size = ox + w / 2, h * 0.95
        sheet.stem([(mid, oy), (mid, oy + size * 0.5), (mid, oy + size * 0.97)], 0.011 * h / 2 + 0.003, 0.003, rib, z=0.07)
        for i in range(count):
            t = start + (1 - start) * i / (count - 1)
            for s in (-1, 1):
                a = 1.57 + s * (tilt + 0.35 * (1 - t) - 0.45 * t ** 3)
                l = spread * w * (math.sin(math.pi * min(1, 0.16 + 0.8 * t)) ** 0.6) * r.uniform(0.93, 1.05)
                x, y, colour, z = mid, oy + size * t * 0.97, r.choice(colours), r.uniform(0.02, 0.06)
                if not feather:
                    sheet.leaf(x, y, a, l, breadth, colour, z=z, bend=s * droop, fold=0.55, twist=s * 0.5, nl=6, veins=0.5, shape=lambda t: math.sin(math.pi * (0.12 + 0.86 * t)) ** 0.7)
                    continue
                for k in range(1, feather + 1):
                    q = k / feather
                    for e in (-1, 1):
                        sheet.leaf(x + math.cos(a) * l * q * 0.97, y + math.sin(a) * l * q * 0.97, a + e * 0.95, breadth * (1.15 - 0.85 * q) + 0.004, breadth * 0.3, colour, z=z, fold=0.3, nl=3, veins=0)
                sheet.leaf(x, y, a, l, 0.003, rib, z=z + 0.01, nl=2, veins=0, shape=lambda t: 1 - 0.6 * t)

    frond("palm", 44, 0.5, 0.0125, [DEEP, "#4f8233", MID, "#6b9f3e"], droop=-0.22, tilt=0.86)
    frond("treefern", 34, 0.48, 0.03, ["#5a9437", "#68a13b", "#7bb043", "#609a38"], feather=11, tilt=1.2, start=0.03, rib="#6a5a30")
    frond("fern", 21, 0.48, 0.05, ["#6faa3d", "#83bb48", "#64a039"], feather=7, tilt=1.12, start=0.05, rib="#7f8a3c")

    # Heliconia: one long paddle, torn here and there.
    ox, oy, w, h = tile("heliconia")
    mid = ox + w / 2
    cuts = [0.23, 0.37, 0.58, 0.71, 0.86]
    for s in (-1, 1):
        edge = [0.1] + [c + r.uniform(-0.04, 0.04) for c in cuts] + [1.0]
        for k in range(len(edge) - 1):
            a, b = edge[k], edge[k + 1] - 0.008
            base = len(sheet.v)
            for i in range(7):
                t = a + (b - a) * i / 6
                half = 0.232 * math.sin(math.pi * min(1, 0.05 + 0.93 * t) ** 0.85) ** 0.55
                for j in range(5):
                    q = j / 4
                    sheet.v.append((mid + s * half * q, oy + h * 0.97 * t + half * q * 0.32, 0.06 - 0.05 * q * q + 0.012 * math.sin(q * 9 + t * 60)))
                    sheet.uv.append((t * 2.4, s * q))
                    sheet.c.append((*(srgb("#5b993c" if k % 2 else "#67a542") * (1.05 - 0.15 * q)), 1.6))
                if i:
                    p = base + (i - 1) * 5
                    for j in range(4):
                        f = (p + j, p + 5 + j, p + 6 + j, p + 1 + j)
                        sheet.f.append(f if s < 0 else f[::-1])
    sheet.stem([(mid, oy), (mid, oy + 0.7), (mid, oy + 1.42)], 0.014, 0.004, "#a8bd62", z=0.09)

    # The lobster-claw flower: red bracts tipped with yellow, zigzagging up.
    ox, oy, w, h = tile("flower")
    mid = ox + w / 2
    sheet.stem([(mid, oy), (mid, oy + 0.35), (mid, oy + 0.7)], 0.009, 0.005, "#b8452c", z=0.03)
    for i in range(7):
        s, t = (-1 if i % 2 else 1), i / 6
        sheet.leaf(mid, oy + 0.2 + 0.42 * t, 1.57 - s * 0.72, 0.19 - 0.09 * t, 0.028, "#d63a24" if i % 3 else "#e2552a", z=0.05, bend=s * 0.15, fold=-0.7, veins=0, shape=lambda t: (1 - t) ** 0.55)
        sheet.leaf(mid + s * 0.075 * (1 - 0.45 * t), oy + 0.2 + 0.42 * t + 0.09 * (1 - 0.4 * t), 1.57 - s * 0.72, 0.06, 0.012, "#f0c63c", z=0.08, fold=-0.5, veins=0, shape=lambda t: (1 - t) ** 0.55)

    # One bromeliad blade, green running to red at the heart (its foot).
    ox, oy, w, h = tile("bromeliad")
    for k, (colour, y0, l) in enumerate([("#5c9340", 0.0, 0.735)]):
        sheet.leaf(ox + w / 2, oy + y0, 1.57, l, 0.1, colour, z=0.02, fold=0.7, veins=0.7, shape=lambda t: (0.72 + 0.28 * math.sin(math.pi * t)) * (1 - max(0, (t - 0.55) / 0.45) ** 1.7), nl=12)
    fit(sheet)


def render(folder, samples=48):
    """Render the atlas; returns its path."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    sheet = Sheet()
    draw(sheet)
    mesh = bpy.data.meshes.new("leaves")
    mesh.from_pydata(sheet.v, [], sheet.f)
    uv = mesh.uv_layers.new(name="UV")
    loops = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get("vertex_index", loops)
    uv.data.foreach_set("uv", np.array(sheet.uv)[loops].ravel())
    colour = mesh.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    colour.data.foreach_set("color", np.array(sheet.c).ravel())
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new("leaves", mesh)
    scene = bpy.context.scene
    scene.collection.objects.link(obj)

    mat = bpy.data.materials.new("leaf")
    mat.use_nodes = True
    nt = mat.node_tree
    n, link = nt.nodes, nt.links.new
    bsdf = n["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.5
    bsdf.inputs["Specular IOR Level"].default_value = 0.25

    def math_node(op, a, b=None, c=None):
        m = n.new("ShaderNodeMath")
        m.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                link(v, m.inputs[i])
        return m.outputs[0]

    attr, uvn, sep = n.new("ShaderNodeAttribute"), n.new("ShaderNodeUVMap"), n.new("ShaderNodeSeparateXYZ")
    attr.attribute_name = "Col"
    uvn.uv_map = "UV"
    link(uvn.outputs[0], sep.inputs[0])
    t, s = sep.outputs[0], math_node("ABSOLUTE", sep.outputs[1])
    # Midrib and side veins, lighter; between them the blade swells.
    rib = math_node("SMOOTH_MIN", 1.0, math_node("MULTIPLY", math_node("LESS_THAN", s, 0.09), 1.0), 0.05)
    wave = math_node("ABSOLUTE", math_node("SINE", math_node("MULTIPLY", math_node("SUBTRACT", t, math_node("MULTIPLY", s, 0.16)), 30.0)))
    vein = math_node("MULTIPLY", math_node("LESS_THAN", wave, 0.16), 0.45)
    amount = math_node("MULTIPLY", math_node("MAXIMUM", rib, vein), math_node("MULTIPLY", attr.outputs["Alpha"], 0.34))
    noise = n.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 26
    mix = n.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    link(amount, mix.inputs["Factor"])
    link(attr.outputs["Color"], mix.inputs["A"])
    mix.inputs["B"].default_value = (*srgb("#c2d37a"), 1)
    hsv = n.new("ShaderNodeHueSaturation")
    link(mix.outputs["Result"], hsv.inputs["Color"])
    link(math_node("ADD", 0.78, math_node("MULTIPLY", noise.outputs[0], 0.44)), hsv.inputs["Value"])
    link(hsv.outputs[0], bsdf.inputs["Base Color"])
    mesh.materials.append(mat)

    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.93, 1.0, 0.95, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.62
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.data.color = 1.7, 0.35, (1, 0.96, 0.86)
    sun.rotation_euler = (math.radians(-38), math.radians(-30), 0)
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type, cam.data.ortho_scale = "ORTHO", W / UNIT
    cam.location = (W / UNIT / 2, H / UNIT / 2, 5)
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = samples, False
    scene.cycles.device = "CPU"
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format, scene.render.image_settings.color_mode = "PNG", "RGBA"
    raw = os.path.join(folder, "leaves.png")
    scene.render.filepath = raw
    bpy.ops.render.render(write_still=True)
    return raw


def spread(raw, path, quality=82):
    """Grow each leaf's colour into the empty space around it, so smaller
    mipmaps never mix in black, and save as WebP."""
    from PIL import Image
    a = np.asarray(Image.open(raw), float) / 255
    rgb, alpha = a[..., :3] * (a[..., 3:] > 0.02), a[..., 3]
    weight = (alpha > 0.02) * alpha
    rgb = rgb * weight[..., None]
    out, known = np.divide(rgb, weight[..., None], where=weight[..., None] > 0, out=np.zeros_like(rgb)), weight > 0.5
    acc, w = rgb.copy(), weight.copy()
    for _ in range(9):
        for ax in (0, 1):
            acc = acc + np.roll(acc, 1, ax) + np.roll(acc, -1, ax)
            w = w + np.roll(w, 1, ax) + np.roll(w, -1, ax)
        acc, w = acc / 9, w / 9
        fill = np.divide(acc, w[..., None], where=w[..., None] > 1e-6, out=np.zeros_like(acc))
        new = ~known & (w > 1e-6)
        out[new] = fill[new]
        known |= new
    out[~known] = np.array([0.2, 0.33, 0.14])
    image = Image.fromarray((np.dstack([out, alpha]) * 255 + 0.5).clip(0, 255).astype("uint8"), "RGBA")
    image.save(path, quality=quality, method=6, exact=True, alpha_quality=80)
    print("FOREST leaves", image.size, os.path.getsize(path))
