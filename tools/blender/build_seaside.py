"""Build the files of the house by the sea: paintings, models, light.

`npm run build:seaside` writes the map (static/js/seaside-layout.js) to
tools/blender/out/seaside-layout.json and runs this in Blender (or with the
`bpy` module). It writes

  static/textures/seaside/surfaces.webp, art.webp    seaside_textures.py
  tools/blender/out/seaside.raw.glb                  the house, the garden, the ship
  static/textures/seaside/light-{in,out}-{day,night}.webp   light on them
  static/textures/seaside/light.webp                 the light on the ground

and the npm script compresses the GLB into static/models/seaside/seaside.glb.

The house is painted twice over: a small tiling surface, tinted by the colours
of its vertices, times a light map traced by Cycles, by day and by night. The
two have their own UVs, so the brush strokes stay sharp and the light soft.

Options after `--`: --only=textures,models,light,ground,preview
(default: all but preview); --samples=N; --size=N, --when=day,night and
--maps=in,out for the light maps.
"""
import json
import math
import os
import struct
import sys

import bpy  # before bmesh, which it brings along
import bmesh
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import seaside_kit as kit  # noqa: E402
import seaside_textures  # noqa: E402
from seaside_garden import Garden, coffee, computer, ship  # noqa: E402
from seaside_house import House  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(HERE, "out")
TEX = os.path.join(ROOT, "static", "textures", "seaside")
option = lambda name, default: next((a.split("=", 1)[1] for a in sys.argv if a.startswith(f"--{name}=")), default)
ONLY = option("only", "textures,models,light,ground").split(",")
SAMPLES, SIZE = int(option("samples", "64")), int(option("size", "2048"))
BLEND = os.path.join(OUT, "seaside.blend")
SCALE = {"day": 3.0, "night": 1.5}  # what a light map's white stands for
GLOW_NIGHT = 3.2
P, lin = kit.P, kit.lin


# ---- the scene ------------------------------------------------------------------
def model(layout):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    g = layout["ground"]
    heights = np.array(g["heights"]).reshape(g["rows"], g["columns"])

    def ground_at(x, z):
        i, j = (x - g["minX"]) / g["step"], (z - g["minZ"]) / g["step"]
        a, b = int(np.clip(i, 0, g["columns"] - 2)), int(np.clip(j, 0, g["rows"] - 2))
        u, v = i - a, j - b
        return float((heights[b, a] * (1 - u) + heights[b, a + 1] * u) * (1 - v) + (heights[b + 1, a] * (1 - u) + heights[b + 1, a + 1] * u) * v)

    layout["ground_at"] = ground_at
    house = House(layout)
    house.everything()
    computer(layout["crt"], layout["pads"]["z"], 0.955)
    coffee(layout["coffee"], 0.955)
    Garden(layout, house).everything()
    ship()
    groups = {}
    for o in kit.PIECES:
        me = o.data
        n = len(me.loops)
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        col.data.foreach_set("color", np.tile(np.array([*lin(o["tint"]), o["glow"]], "f"), n))
        for name, kind, value in (("layer", "INT", kit.LAYERS.index(o["layer"]) if o["layer"] != "art" else 99), ("density", "FLOAT", o["density"]), ("part", "INT", o["part"])):
            me.attributes.new(name, kind, "FACE").data.foreach_set("value", [value] * len(me.polygons))
        groups.setdefault(o["map"], []).append(o)
    made = {}
    for name, objects in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in objects:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.join()
        o = bpy.context.active_object
        o.name = o.data.name = name
        o.data.materials.clear()
        for layer in [*range(len(kit.LAYERS)), 99]:
            o.data.materials.append(material(layer))
        ids = np.empty(len(o.data.polygons), "i")
        o.data.attributes["layer"].data.foreach_get("value", ids)
        o.data.polygons.foreach_set("material_index", np.where(ids == 99, len(kit.LAYERS), ids))
        o.data.set_sharp_from_angle(angle=math.radians(52))
        made[name] = o
        print("SEASIDE", name, "pieces", len(objects), "triangles", sum(len(p.vertices) - 2 for p in o.data.polygons))
    return made


def material(layer):
    name = f"surface-{layer}"
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links.new
    bsdf = n["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.8
    bsdf.inputs["Specular IOR Level"].default_value = 0.15
    uv, attr, tex, mul = n.new("ShaderNodeUVMap"), n.new("ShaderNodeAttribute"), n.new("ShaderNodeTexImage"), n.new("ShaderNodeMix")
    uv.uv_map, attr.attribute_name = "UV", "Col"
    mul.data_type, mul.blend_type = "RGBA", "MULTIPLY"
    mul.inputs["Factor"].default_value = 1
    from PIL import Image
    if layer == 99:
        a = np.asarray(Image.open(os.path.join(TEX, "art.webp")).convert("RGBA"), "f") / 255
    else:
        s = seaside_textures.SIZE
        a = np.asarray(Image.open(os.path.join(TEX, "surfaces.webp")).convert("RGBA").crop((0, s * layer, s, s * layer + s)), "f") / 255
    img = bpy.data.images.new(name, a.shape[1], a.shape[0])
    img.pixels.foreach_set(a[::-1].ravel())
    img.pack()
    tex.image = img
    link(uv.outputs[0], tex.inputs[0]), link(tex.outputs[0], mul.inputs["A"]), link(attr.outputs["Color"], mul.inputs["B"])
    link(mul.outputs["Result"], bsdf.inputs["Base Color"]), link(attr.outputs["Color"], bsdf.inputs["Emission Color"])
    glow = n.new("ShaderNodeMath")
    glow.operation, glow.name = "MULTIPLY", "glow"
    glow.inputs[1].default_value = 0
    link(attr.outputs["Alpha"], glow.inputs[0]), link(glow.outputs[0], bsdf.inputs["Emission Strength"])
    # Lampshades let the light of their lamp out.
    path, shade, through, clear, out = n.new("ShaderNodeLightPath"), n.new("ShaderNodeMath"), n.new("ShaderNodeMath"), n.new("ShaderNodeBsdfTransparent"), n.new("ShaderNodeMixShader")
    shade.operation, through.operation = "GREATER_THAN", "MULTIPLY"
    shade.inputs[1].default_value = 0.3
    link(attr.outputs["Alpha"], shade.inputs[0]), link(shade.outputs[0], through.inputs[0]), link(path.outputs["Is Shadow Ray"], through.inputs[1])
    link(through.outputs[0], out.inputs[0]), link(bsdf.outputs[0], out.inputs[1]), link(clear.outputs[0], out.inputs[2]), link(out.outputs[0], n["Material Output"].inputs[0])
    return m


# ---- light map coordinates --------------------------------------------------------
def unwrap(o):
    """Flat islands, all at the same scale but for each piece's `density`;
    undersides and backs get less."""
    me = o.data
    uv = me.uv_layers.new(name="Light")
    me.uv_layers.active = uv
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(78), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    nl, np_ = len(me.loops), len(me.polygons)
    co = np.empty(nl * 2, "f")
    me.uv_layers["Light"].data.foreach_get("uv", co)
    co = co.reshape(-1, 2).astype("f8")
    vert, start, total = np.empty(nl, "i"), np.empty(np_, "i"), np.empty(np_, "i")
    me.loops.foreach_get("vertex_index", vert), me.polygons.foreach_get("loop_start", start), me.polygons.foreach_get("loop_total", total)
    face = np.repeat(np.arange(np_), total)
    # Islands: faces that share a vertex at the same spot of the map.
    key = np.stack([vert, np.round(co[:, 0] * 1e5).astype("i8"), np.round(co[:, 1] * 1e5).astype("i8")], 1)
    _, node = np.unique(key, axis=0, return_inverse=True)
    node = node.ravel()
    label = np.arange(np_)
    for _ in range(400):
        low = np.full(node.max() + 1, np_, "i8")
        np.minimum.at(low, node, label[face])
        fresh = np.full(np_, np_, "i8")
        np.minimum.at(fresh, face, low[node])
        if (fresh == label).all():
            break
        label = fresh
    _, island = np.unique(label, return_inverse=True)
    island = island.ravel()
    area, density, normal = np.empty(np_, "f"), np.empty(np_, "f"), np.empty(np_ * 3, "f")
    me.polygons.foreach_get("area", area), me.attributes["density"].data.foreach_get("value", density), me.polygons.foreach_get("normal", normal)
    n = island.max() + 1
    sums = np.bincount(island, area, n)
    down = np.bincount(island, area * (normal.reshape(-1, 3)[:, 2] < -0.7), n) / np.maximum(sums, 1e-9)
    scale = np.bincount(island, area * density, n) / np.maximum(sums, 1e-9) * np.where(down > 0.6, 0.4, 1) * np.where(sums < 4e-4, 0.45, np.where(sums < 4e-3, 0.75, 1))
    loops = island[face]
    count = np.bincount(loops, minlength=n)
    centre = np.stack([np.bincount(loops, co[:, k], n) / count for k in (0, 1)], 1)
    co = centre[loops] + (co - centre[loops]) * scale[loops][:, None]
    print("SEASIDE islands", o.name, n)
    pack(co, loops, n, me)


def pack(co, loops, n, me, gap=2.0):
    """Shelf packing of the islands' boxes, tallest first, each turned to lie
    flat: quick, and good enough for thousands of small ones."""
    lo, hi = np.full((n, 2), 1e9), np.full((n, 2), -1e9)
    for k in (0, 1):
        np.minimum.at(lo[:, k], loops, co[:, k]), np.maximum.at(hi[:, k], loops, co[:, k])
    size = hi - lo
    turn = size[:, 1] > size[:, 0]
    wide, high = np.where(turn, size[:, 1], size[:, 0]), np.where(turn, size[:, 0], size[:, 1])
    order = np.lexsort((-wide, -high))
    def layout(texels):
        """Shelves on a square of SIZE texels, at `texels` per unit."""
        w, h = np.ceil(wide * texels) + 2 * gap, np.ceil(high * texels) + 2 * gap
        spots = np.zeros((n, 2))
        shelves, top = [], 0.0  # [y, height, x]
        for i in order:
            if w[i] > SIZE:
                return None
            best = None
            for shelf in shelves[-60:]:
                if shelf[1] >= h[i] and shelf[2] + w[i] <= SIZE and (best is None or shelf[1] < best[1]):
                    best = shelf
            if best is None:
                if top + h[i] > SIZE:
                    return None
                best = [top, h[i], 0.0]
                shelves.append(best)
                top += h[i]
            spots[i] = best[2], best[0]
            best[2] += w[i]
        return spots
    a, b = 1.0, SIZE * 40.0
    good = None
    for _ in range(26):
        mid = math.sqrt(a * b)
        spots = layout(mid)
        if spots is None:
            b = mid
        else:
            a, good = mid, (mid, spots)
    texels, spots = good
    local = (co - lo[loops]) * texels
    t = turn[loops]
    local = np.where(t[:, None], np.stack([local[:, 1], size[loops][:, 0] * texels - local[:, 0]], 1), local)
    out = (local + spots[loops] + gap) / SIZE
    me.uv_layers["Light"].data.foreach_set("uv", out.astype("f").ravel())
    # Texels a metre, for whoever tunes the densities.
    p, c = np.empty(len(me.vertices) * 3, "f"), None
    print("SEASIDE packed", round(float((wide * high * texels ** 2).sum() / SIZE ** 2), 3), "full")


# ---- the file for the page ---------------------------------------------------------
def arrays(o):
    """Corners merged where everything they carry agrees."""
    me = o.data
    me.calc_loop_triangles()
    nl, nt = len(me.loops), len(me.loop_triangles)
    vert, tri, poly = np.empty(nl, "i"), np.empty(nt * 3, "i"), np.empty(nt, "i")
    me.loops.foreach_get("vertex_index", vert), me.loop_triangles.foreach_get("loops", tri), me.loop_triangles.foreach_get("polygon_index", poly)
    co, no, col = np.empty(len(me.vertices) * 3, "f"), np.empty(nl * 3, "f"), np.empty(nl * 4, "f")
    me.vertices.foreach_get("co", co), me.corner_normals.foreach_get("vector", no), me.color_attributes["Col"].data.foreach_get("color", col)
    uvs = []
    for name in ("UV", "Light"):
        uv = np.empty(nl * 2, "f")
        if name in me.uv_layers:
            me.uv_layers[name].data.foreach_get("uv", uv)
        uvs.append(uv.reshape(-1, 2))
    layer = np.empty(len(me.polygons), "i")
    me.attributes["layer"].data.foreach_get("value", layer)
    start, total = np.empty(len(me.polygons), "i"), np.empty(len(me.polygons), "i")
    me.polygons.foreach_get("loop_start", start), me.polygons.foreach_get("loop_total", total)
    face = np.repeat(np.arange(len(me.polygons)), total)
    no = np.nan_to_num(no)
    swap = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    data = {"v": swap(co.reshape(-1, 3))[vert], "n": swap(no.reshape(-1, 3)), "uv": uvs[0] * [1, -1] + [0, 1], "light": uvs[1] * [1, -1] + [0, 1], "c": col.reshape(-1, 4), "layer": layer[face]}
    part = np.empty(len(me.polygons), "i")
    me.attributes["part"].data.foreach_get("value", part)
    return data, tri.reshape(-1, 3), layer[poly], part[poly]


def linear_to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


def write_glb(objects, path):
    """One mesh per light map and kind (`in|painted`, `in|art`...), and one for
    each thing that moves (`out:front-door|painted`). COLOR_0 is
    the tint (sRGB, as painted) with its glow in alpha; the number of the
    surface travels in TEXCOORD_2, for glTF has no other place for it."""
    views, accessors, meshes, nodes, blob = [], [], [], [], bytearray()

    def add(array, kind, component, target, normalized=False, bounds=False):
        while len(blob) % 4:
            blob.append(0)
        data = array.tobytes()
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), "target": target})
        blob.extend(data)
        a = {"bufferView": len(views) - 1, "componentType": component, "count": len(array), "type": kind}
        if normalized:
            a["normalized"] = True
        if bounds:
            a["min"], a["max"] = array.min(0).tolist(), array.max(0).tolist()
        accessors.append(a)
        return len(accessors) - 1

    for name, o in objects.items():
        d, tris, layer, part = arrays(o)
        moving = [(f"{name}~{kit.PARTS[k]}" if k else name, part == k) for k in np.unique(part)]
        for name, kind, keep in [(n, kind, of & only) for n, of in moving for kind, only in (("painted", layer != 99), ("art", layer == 99))]:
            if not keep.any():
                continue
            used = tris[keep]
            rows = np.concatenate([np.round(d["v"] * 5000), np.round(d["n"] * 60), np.round(d["uv"] * 4000), np.round(d["light"] * 16384), np.round(d["c"] * 255), d["layer"][:, None]], 1)[used.ravel()].astype("i4")
            _, first, back = np.unique(rows, axis=0, return_index=True, return_inverse=True)
            corner, index = used.ravel()[first], back.ravel().astype("<u4")
            tint = d["c"][corner].copy()
            tint[:, :3] = linear_to_srgb(tint[:, :3])
            uv = d["uv"][corner]
            attributes = {
                "POSITION": add(d["v"][corner].astype("<f4"), "VEC3", 5126, 34962, bounds=True),
                "NORMAL": add(d["n"][corner].astype("<f4"), "VEC3", 5126, 34962),
                "TEXCOORD_0": add(uv.astype("<f4"), "VEC2", 5126, 34962),
                "TEXCOORD_1": add(d["light"][corner].astype("<f4"), "VEC2", 5126, 34962),
                "COLOR_0": add((np.clip(tint, 0, 1) * 255 + 0.5).astype("u1"), "VEC4", 5121, 34962, True),
            }
            if kind == "painted":
                attributes["TEXCOORD_2"] = add(np.stack([d["layer"][corner] / 32, np.zeros(len(corner))], 1).astype("<f4"), "VEC2", 5126, 34962)
            meshes.append({"name": f"{name}|{kind}", "primitives": [{"attributes": attributes, "indices": add(index, "SCALAR", 5125, 34963)}]})
            nodes.append({"name": f"{name}|{kind}", "mesh": len(meshes) - 1})
            print("SEASIDE mesh", f"{name}|{kind}", len(used), "triangles", len(corner), "corners")
    head = json.dumps({"asset": {"version": "2.0", "generator": "tools/blender/build_seaside.py"}, "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}],
                       "nodes": nodes, "meshes": meshes, "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}).encode()
    head += b" " * (-len(head) % 4)
    blob += b"\0" * (-len(blob) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(blob)))
        f.write(struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    print("SEASIDE glb", os.path.getsize(path))


# ---- light -------------------------------------------------------------------------
def rig(layout, when):
    """The sky, the sun or the moon, and after dark the lamps."""
    scene = bpy.context.scene
    for o in [o for o in scene.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(o)
    day = when == "day"
    world = bpy.data.worlds.get(when) or bpy.data.worlds.new(when)
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    coords, split, ramp = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeSeparateXYZ"), nt.nodes.new("ShaderNodeValToRGB")
    stops = [(0.0, "#7f9a86"), (0.47, "#9db9a8"), (0.5, "#fbead0"), (0.6, "#d3e9f2"), (1.0, "#8fc4ea")] if day else [(0.0, "#141d2c"), (0.48, "#1d2a40"), (0.5, "#4b5f8c"), (0.62, "#37497a"), (1.0, "#1d2a55")]
    e = ramp.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for el, (at, c) in zip(e, stops):
        el.position, el.color = at, (*lin(c), 1)
    half = nt.nodes.new("ShaderNodeMath")
    half.operation = "MULTIPLY_ADD"
    half.inputs[1].default_value = half.inputs[2].default_value = 0.5
    nt.links.new(coords.outputs["Generated"], split.inputs[0]), nt.links.new(split.outputs["Z"], half.inputs[0]), nt.links.new(half.outputs[0], ramp.inputs[0]), nt.links.new(ramp.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = 1.15 if day else 0.42

    def light(kind, energy, color, at=None, aim=None, size=None):
        d = bpy.data.lights.new("rig", kind)
        d.energy, d.color = energy, lin(color)
        o = bpy.data.objects.new("rig", d)
        scene.collection.objects.link(o)
        if at is not None:
            o.location = P(*at)
        if aim is not None:
            o.rotation_euler = Vector(P(*aim)).to_track_quat("Z", "Y").to_euler()
        if kind == "SUN":
            d.angle = size
        elif kind == "POINT":
            d.shadow_soft_size = size
        return o

    light("SUN", 5.0 if day else 0.55, "#ffe6bd" if day else "#a9c0ff", aim=layout["sun"], size=math.radians(2.2 if day else 4))
    # The windows let in more sky than so few rays would find. The front door is
    # shut here, and as bright inside as if it were not: it opens in the page.
    w, h = layout["window"], layout["house"]
    for x, y, z, sx, sy, aim in ((0, 1.9, h["z0"] - 0.3, 2.9, 2.2, (0, 0, -1)), (h["x0"] - 0.35, 1.15, layout["deckDoor"]["z"], 1.8, 2.1, (-1, 0, 0)), (layout["frontDoor"]["x"], 1.1, h["z1"] - 0.05, 1.3, 2.0, (0, 0, 1))):
        d = bpy.data.lights.new("rig", "AREA")
        d.shape, d.size, d.size_y = "RECTANGLE", sx, sy
        d.energy, d.color = (95 if day else 3.4) * sx * sy / 6, lin("#dcecf2" if day else "#8ea6e0")
        o = bpy.data.objects.new("rig", d)
        o.location, o.rotation_euler = P(x, y, z), Vector(P(*aim)).to_track_quat("Z", "Y").to_euler()
        o.visible_camera = False
        scene.collection.objects.link(o)
    if day:  # the glow of a bright room, from its middle to its corners
        for y, energy, turn in ((2.62, 60, 1), (0.95, 42, -1)):
            d = bpy.data.lights.new("rig", "AREA")
            d.shape, d.size, d.size_y = "RECTANGLE", 7.0, 8.0
            d.energy, d.color = energy, lin("#fff0d2")
            o = bpy.data.objects.new("rig", d)
            o.location, o.rotation_euler = P((h["x0"] + h["x1"]) / 2, y, (h["z0"] + h["z1"]) / 2), Vector(P(0, turn, 0)).to_track_quat("Z", "Y").to_euler()
            o.visible_camera = False
            scene.collection.objects.link(o)
    if not day:
        for x, y, z, color, strength in layout["lamps"]:
            light("POINT", 95 * strength, color, at=(x, y, z), size=0.09)
        c = layout["crt"]
        d = bpy.data.lights.new("rig", "AREA")
        d.shape, d.size, d.size_y, d.energy, d.color = "RECTANGLE", c["width"], c["height"], 5.0, lin("#7f88ff")
        o = bpy.data.objects.new("rig", d)
        o.location, o.rotation_euler = P(c["x"], c["y"], c["z"] + 0.05), Vector(P(0, 0, -1)).to_track_quat("Z", "Y").to_euler()
        scene.collection.objects.link(o)
    for m in bpy.data.materials:
        if m.use_nodes and "glow" in m.node_tree.nodes:
            m.node_tree.nodes["glow"].inputs[1].default_value = 0.0


def graphics_card():
    """Turns on a card that traces rays, when there is one: the same picture, in a fraction of the time."""
    try:
        settings = bpy.context.preferences.addons["cycles"].preferences
        settings.compute_device_type = "OPTIX"
        settings.get_devices()
    except (KeyError, TypeError):
        return False
    for device in settings.devices:
        device.use = device.type == "OPTIX"
    return any(device.use for device in settings.devices)


def cycles(samples):
    scene = bpy.context.scene
    scene.render.engine, scene.cycles.device = "CYCLES", "GPU" if graphics_card() else "CPU"
    scene.cycles.samples, scene.cycles.use_denoising = samples, False
    scene.cycles.max_bounces, scene.cycles.diffuse_bounces, scene.cycles.glossy_bounces = 6, 5, 0
    scene.cycles.sample_clamp_indirect = 4.0
    scene.cycles.caustics_reflective = scene.cycles.caustics_refractive = False
    return scene


def ground_mesh(layout):
    g = layout["ground"]
    h = np.array(g["heights"]).reshape(g["rows"], g["columns"])[::2, ::2]
    xs, zs = g["minX"] + np.arange(h.shape[1]) * g["step"] * 2, g["minZ"] + np.arange(h.shape[0]) * g["step"] * 2
    x, z = np.meshgrid(xs, zs)
    i = np.arange(h.size).reshape(h.shape)
    quads = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    # The tunnel is open, as in the page's own ground.
    t = layout["tunnel"]
    c, n = math.cos(t["yaw"]), math.sin(t["yaw"])
    mx, mz = (x[:-1, :-1] + x[1:, 1:]) / 2 - t["x"], (z[:-1, :-1] + z[1:, 1:]) / 2 - t["z"]
    across, into = np.abs(mx * c - mz * n), mx * n + mz * c
    quads = quads[~((across < t["half"] + 0.2) & (into > 0.05) & (into < 1.6)).ravel()]
    me = bpy.data.meshes.new("ground")
    me.from_pydata(np.stack([x, -z, h], -1).reshape(-1, 3).tolist(), [], quads.tolist())
    me.polygons.foreach_set("use_smooth", np.ones(len(quads), bool))
    uv = me.uv_layers.new(name="UV")
    m = layout["lightMap"]
    u = np.stack([(x - m["minX"]) / m["width"], 1 - (z - m["minZ"]) / m["depth"]], -1).reshape(-1, 2)
    uv.data.foreach_set("uv", u[quads.ravel()].astype("f").ravel())
    mat = bpy.data.materials.new("ground")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*lin("#8fa85c"), 1)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1
    me.materials.append(mat)
    o = bpy.data.objects.new("ground", me)
    bpy.context.scene.collection.objects.link(o)
    sea = bpy.data.meshes.new("sea")
    sea.from_pydata([tuple(P(a, layout["sea"], b)) for a, b in ((-200, -200), (200, -200), (200, 200), (-200, 200))], [], [(0, 3, 2, 1)])
    wet = bpy.data.materials.new("sea")
    wet.use_nodes = True
    wet.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*lin("#2f86a0"), 1)
    sea.materials.append(wet)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("sea", sea))
    return o


def spread(rgb, mask):
    """Fill the gaps between islands from their edges."""
    fill, have = rgb * mask[..., None], mask.astype("f4")
    for _ in range(6):
        total, weight = fill.copy(), have.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            total += np.roll(fill, (dy, dx), (0, 1))
            weight += np.roll(have, (dy, dx), (0, 1))
        grown = (have == 0) & (weight > 0)
        fill[grown] = total[grown] / weight[grown][:, None]
        have[grown] = 1
    return fill


def oidn(rgb):
    """Cycles' own denoiser on a light map: the map on a glowing plane, taken by
    a flat camera, one pixel to a texel."""
    h, w = rgb.shape[:2]
    src = bpy.data.images.new("noisy", w, h, alpha=False, float_buffer=True)
    src.colorspace_settings.name = "Non-Color"
    src.pixels.foreach_set(np.dstack([rgb, np.ones((h, w), "f4")]).astype("f4").ravel())
    src.pack()
    scene = bpy.data.scenes.new("denoise")
    r, c = scene.render, scene.cycles
    r.engine, r.resolution_x, r.resolution_y, r.resolution_percentage = "CYCLES", w, h, 100
    c.samples, c.use_adaptive_sampling, c.use_denoising, c.denoiser = 1, False, True, "OPENIMAGEDENOISE"
    c.pixel_filter_type, c.filter_width = "BOX", 0.01
    me = bpy.data.meshes.new("denoise")
    me.from_pydata([(-0.5, -0.5 * h / w, 0), (0.5, -0.5 * h / w, 0), (0.5, 0.5 * h / w, 0), (-0.5, 0.5 * h / w, 0)], [], [(0, 1, 2, 3)])
    me.uv_layers.new().data.foreach_set("uv", [0, 0, 1, 0, 1, 1, 0, 1])
    m = bpy.data.materials.new("denoise")
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links.new
    n.clear()
    tex, glow, end = n.new("ShaderNodeTexImage"), n.new("ShaderNodeEmission"), n.new("ShaderNodeOutputMaterial")
    tex.image, tex.interpolation = src, "Closest"
    link(tex.outputs[0], glow.inputs[0]), link(glow.outputs[0], end.inputs[0])
    me.materials.append(m)
    cam = bpy.data.objects.new("denoise", bpy.data.cameras.new("denoise"))
    cam.data.type, cam.data.ortho_scale, cam.location = "ORTHO", 1 if w >= h else h / w, (0, 0, 1)
    for o in (bpy.data.objects.new("denoise", me), cam):
        scene.collection.objects.link(o)
    scene.camera, scene.view_settings.view_transform = cam, "Raw"
    r.image_settings.file_format, r.image_settings.color_depth, r.filepath = "OPEN_EXR", "32", os.path.join(OUT, f"denoised-{os.getpid()}.exr")
    bpy.ops.render.render(write_still=True, scene=scene.name)
    out = bpy.data.images.load(r.filepath)
    out.colorspace_settings.name = "Non-Color"
    px = np.empty(w * h * 4, "f")
    out.pixels.foreach_get(px)
    os.remove(r.filepath)
    bpy.data.images.remove(out), bpy.data.images.remove(src), bpy.data.scenes.remove(scene)
    return np.maximum(0, px.reshape(h, w, 4)[..., :3])


def bake_house(layout, objects):
    from PIL import Image
    scene = cycles(SAMPLES)
    ground_mesh(layout)
    objects["ship"].hide_render = True
    # The mailbox is lit with its door held off in front of it, or it would be
    # pitch dark inside when it opens in the page.
    me, m = objects["out"].data, layout["mailbox"]
    owner = np.empty(len(me.polygons), "i")
    me.attributes["part"].data.foreach_get("value", owner)
    held = {v for k in np.flatnonzero(owner == list(objects["out"]["parts"]).index("mail-flap")) for v in me.polygons[k].vertices}
    away = Vector(P(1.2 * math.sin(m["turn"]), 0, 1.2 * math.cos(m["turn"])))
    for v in held:
        me.vertices[v].co += away
    for when in option("when", "day,night").split(","):
        rig(layout, when)
        for name in option("maps", "in,out").split(","):
            o = objects[name]
            size = SIZE
            image = bpy.data.images.new(f"{name}-{when}", size, size, alpha=True, float_buffer=True)
            image.colorspace_settings.name = "Non-Color"
            nodes = []
            for slot in o.material_slots:
                node = slot.material.node_tree.nodes.new("ShaderNodeTexImage")
                node.image = image
                slot.material.node_tree.nodes.active = node
                nodes.append((slot.material, node))
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            scene.render.bake.margin = 0
            bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, uv_layer="Light", margin=0, use_clear=True, target="IMAGE_TEXTURES")
            for mat, node in nodes:
                mat.node_tree.nodes.remove(node)
            px = np.empty(size * size * 4, "f")
            image.pixels.foreach_get(px)
            px = px.reshape(size, size, 4)
            mask = px[..., 3] > 0.5
            rgb = oidn(spread(px[..., :3], mask))
            print("SEASIDE light", name, when, "used", round(float(mask.mean()), 3), "median", np.median(rgb[mask], 0).round(3), "99%", np.percentile(rgb[mask], 99, 0).round(2))
            pic = (linear_to_srgb(np.clip(rgb / SCALE[when], 0, 1)) * 255 + 0.5).astype("uint8")[::-1]
            path = os.path.join(TEX, f"light-{name}-{when}.webp")
            Image.fromarray(pic).save(path, quality=88, method=6)
            print("SEASIDE", path, os.path.getsize(path))
            bpy.data.images.remove(image)


def bake_ground(layout, objects):
    """How much sun (red; blue without what stands low) and open sky (green)
    each spot of the ground gets: as in build_forest.py."""
    from PIL import Image, ImageFilter
    scene = cycles(max(48, SAMPLES // 2))
    g = ground_mesh(layout)
    bpy.data.objects.remove(bpy.data.objects["sea"])
    objects["ship"].hide_render = True
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, "forest-shade.glb"))
    models = {o.name.split("|")[0] + "|" + o.name.split("|")[1].split(".")[0]: o for o in bpy.context.selected_objects if "|" in o.name}
    # The hill's own trees take the place of the forest's (seaside-trees.js).
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, "trees-shade.glb"))
    own = {o.name.split(".")[0]: o for o in bpy.context.selected_objects if "|" in o.name}
    for o in [o for k, o in models.items() if k.split("|")[0] in {n.split("|")[0] for n in own}]:
        o.hide_render = True
    models = {k: o for k, o in models.items() if k.split("|")[0] not in {n.split("|")[0] for n in own}} | own
    leaf = bpy.data.materials.new("leaf-shade")
    leaf.use_nodes = True
    nt = leaf.node_tree
    tex, cut, clear, mix = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeMath"), nt.nodes.new("ShaderNodeBsdfTransparent"), nt.nodes.new("ShaderNodeMixShader")
    tex.image = bpy.data.images.load(os.path.join(ROOT, "static", "textures", "forest", "leaves.webp"))
    cut.operation = "GREATER_THAN"
    cut.inputs[1].default_value = 0.4
    nt.links.new(tex.outputs["Alpha"], cut.inputs[0]), nt.links.new(cut.outputs[0], mix.inputs[0]), nt.links.new(clear.outputs[0], mix.inputs[1]), nt.links.new(nt.nodes["Principled BSDF"].outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes["Material Output"].inputs[0])
    scene.cycles.transparent_max_bounces = 40
    low = [objects["out"], objects["in"]]
    for o in models.values():
        o.hide_render = True
        if o.name.split("|")[1].startswith("leaf"):
            o.data.materials.clear()
            o.data.materials.append(leaf)
    high = ("fig", "jequitiba", "jucara", "cecropia")
    for i in layout["items"]:
        for key, o in models.items():
            if key.split("|")[0] != i["kind"]:
                continue
            c = bpy.data.objects.new("plant", o.data)
            c.location, c.rotation_euler, c.scale = P(i["x"], i["y"], i["z"]), (i["lean"], 0, i["turn"]), (i["size"],) * 3
            scene.collection.objects.link(c)
            if i["kind"] not in high or not key.split("|")[1].startswith(("leaf", "crown")):
                low.append(c)
    m = layout["lightMap"]
    image = bpy.data.images.new("ground-light", m["pixelsX"], m["pixelsZ"], float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    nt = g.data.materials[0].node_tree
    nt.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 1, 1, 1)
    node = nt.nodes.new("ShaderNodeTexImage")
    node.image = image
    nt.nodes.active = node
    for o in [o for o in scene.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(o)
    world = bpy.data.worlds.new("plain")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[1].default_value = 0
    d = bpy.data.lights.new("sun", "SUN")
    d.energy, d.angle = math.pi, 0.03
    sun = bpy.data.objects.new("sun", d)
    sun.rotation_euler = Vector(P(*layout["sun"])).to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(sun)
    bpy.ops.object.select_all(action="DESELECT")
    g.select_set(True)
    bpy.context.view_layer.objects.active = g
    out = []
    for kind in ("sun", "canopy", "sky"):
        for o in low:
            o.hide_render = kind == "canopy" and o not in (objects["out"],)
        if kind == "sky":
            bpy.data.objects.remove(sun)
            bg.inputs[0].default_value, bg.inputs[1].default_value = (1, 1, 1, 1), 1
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT"}, uv_layer="UV", margin=4, target="IMAGE_TEXTURES")
        px = np.empty(m["pixelsX"] * m["pixelsZ"] * 4, "f")
        image.pixels.foreach_get(px)
        a = px.reshape(m["pixelsZ"], m["pixelsX"], 4)[::-1, :, 0]
        a = oidn(np.repeat(a[..., None], 3, 2).astype("f4"))[..., 0] if kind == "sky" else a
        print("SEASIDE ground", kind, float(a.min()), float(np.median(a)), float(a.max()))
        out.append(a)
    # As much sun as level ground gets: the page's own light does the slopes.
    full = layout["sun"][1] / math.hypot(*layout["sun"])
    pic = np.dstack([np.clip(out[0] / full, 0, 1), np.clip(out[2], 0, 1) ** 0.6, np.clip(out[1] / full, 0, 1)])
    path = os.path.join(TEX, "light.webp")
    Image.fromarray((pic * 255 + 0.5).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8)).save(path, quality=82, method=6)
    print("SEASIDE", path, os.path.getsize(path))


# ---- looking at it --------------------------------------------------------------------
VIEWS = {
    "tunnel": ((-1.6, -0.9, 51.5), (-2.6, -0.6, 61.0), 50),
    "front": ((0.22, 1.63, 3.5), (0, 1.335, 0), 43), "kitchen": ((-0.6, 1.7, 1.9), (-3.6, 0.95, -2.4), 58), "living": ((-1.6, 1.8, -1.6), (3.9, 0.7, 2.2), 62), "desk": ((1.6, 1.75, 0.3), (3.4, 1.15, -2.9), 55),
    "bed": ((0.4, 1.9, 1.2), (-3.6, 0.6, 5.0), 60), "outside": ((9.5, 1.6, 17.0), (1.2, 2.0, 4), 46), "garage": ((11.4, 1.8, 11.6), (6.6, 1.1, 3.4), 45), "deck": ((-13.4, 2.4, 6.4), (-4.4, 1.2, 0.6), 50),
    "cove": ((-9.0, -2.6, -10.8), (-14.0, -6.2, -19.0), 60), "top": ((-26, 16, -26), (0, -2, 2), 40), "car": ((10.4, 1.3, 7.6), (7.9, 0.5, 4.3), 42), "boat": ((-14.6, -4.4, -15.6), (-17.6, -5.8, -18.3), 45),
}


def preview(layout, objects, samples=24):
    scene = cycles(samples)
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "Standard"
    ground_mesh(layout)
    objects["ship"].location = P(-40, layout["sea"], -110)
    when = "night" if "--night" in sys.argv else "day"
    rig(layout, when)
    for m in bpy.data.materials:
        if m.use_nodes and "glow" in m.node_tree.nodes:
            m.node_tree.nodes["glow"].inputs[1].default_value = GLOW_NIGHT if when == "night" else 0.9
    scene.render.resolution_x, scene.render.resolution_y = int(option("size", "720")), int(option("size", "720")) * 58 // 100
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.clip_start, cam.data.clip_end = 0.05, 500
    for name in option("views", ",".join(VIEWS)).split(","):
        eye, look, fov = VIEWS[name]
        cam.data.sensor_fit, cam.data.angle = "VERTICAL", math.radians(fov)
        cam.location = P(*eye)
        cam.rotation_euler = (P(*look) - P(*eye)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(OUT, f"seaside-{name}-{when}.png")
        bpy.ops.render.render(write_still=True)


def main():
    with open(os.path.join(OUT, "seaside-layout.json")) as f:
        layout = json.load(f)
    if "textures" in ONLY:
        seaside_textures.write(TEX)
    objects = None
    if "models" in ONLY:
        objects = model(layout)
        layout.pop("ground_at")
        for name in ("in", "out"):
            unwrap(objects[name])
        write_glb(objects, os.path.join(OUT, "seaside.raw.glb"))
        objects["out"]["parts"] = kit.PARTS
        bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    for job, run in (("light", bake_house), ("ground", bake_ground), ("preview", preview)):
        if job in ONLY:
            bpy.ops.wm.open_mainfile(filepath=BLEND)
            run(layout, {n: bpy.data.objects[n] for n in ("in", "out", "ship")})


if __name__ == "__main__":
    main()
