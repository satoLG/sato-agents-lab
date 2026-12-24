"""Build the forest scenario's files: textures, models and baked light.

`npm run build:forest` writes the map (static/js/forest-layout.js) to
tools/blender/out/forest-layout.json and runs this in Blender (or with the
`bpy` module). It writes

  static/textures/forest/surfaces.webp, relief.webp   forest_textures.py
  static/textures/forest/leaves.webp                  forest_leaves.py
  static/textures/forest/light.webp                   the light on the ground
  tools/blender/out/forest.raw.glb                    forest_models.py

and the npm script compresses the GLB into static/models/forest/forest.glb.

The models carry ambient occlusion in their vertex colours, traced by Cycles.
The light map is the whole planted forest seen from above: red is how much sun
gets through the leaves to each spot, green how much open sky it sees, blue the sun
that only the canopy holds back (for what stands above the ground). The page
lights ground, trunks and leaves with it (forest-materials.js).

Options after `--`: --only=textures,leaves,models,light,preview (default: all
but preview); --samples=N for the light map.
"""
import json
import math
import os
import struct
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import forest_leaves  # noqa: E402
import forest_models  # noqa: E402
import forest_textures  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(HERE, "out")
TEX = os.path.join(ROOT, "static", "textures", "forest")
option = lambda name, default: next((a.split("=", 1)[1] for a in sys.argv if a.startswith(f"--{name}=")), default)
ONLY = option("only", "textures,leaves,models,light").split(",")
SUN = np.array([-1.7, 6.0, 2.6])  # towards the sun, a little higher than the page's key light
LEAF = "leaf"


def swap(p):
    """Site axes to Blender axes."""
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def clear():
    for group in (bpy.data.objects, bpy.data.meshes, bpy.data.lights, bpy.data.cameras):
        for item in list(group):
            group.remove(item)


def cycles(samples):
    scene = bpy.context.scene
    scene.render.engine, scene.cycles.device = "CYCLES", "CPU"
    scene.cycles.samples, scene.cycles.use_denoising = samples, False
    scene.cycles.transparent_max_bounces = 48
    return scene


# ---- models ----------------------------------------------------------------
def finish(model):
    """Lists to arrays, with one smooth normal per place, seams included."""
    done = {}
    for layer, p in model.parts.items():
        v, uv, c = np.array(p["v"], float), np.array(p["uv"], float), np.array(p["c"], float)
        tris = np.array([(f[0], f[i], f[i + 1]) for f in p["f"] for i in range(1, len(f) - 1)], int)
        a, b, d = v[tris[:, 0]], v[tris[:, 1]], v[tris[:, 2]]
        area = np.linalg.norm(np.cross(b - a, d - a), axis=1)
        tris = tris[area > 1e-9]
        face = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
        _, spot = np.unique(np.round(v * 4000).astype(int), axis=0, return_inverse=True)
        spot = spot.ravel()
        total = np.zeros((spot.max() + 1, 3))
        for k in range(3):
            np.add.at(total, spot[tris[:, k]], face)
        n = total[spot]
        given = np.array([x is not None for x in p["n"]])
        if given.any():
            n[given] = np.array([x for x in p["n"] if x is not None])
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        done[layer] = {"v": v, "n": n, "uv": uv, "c": c, "t": tris}
    return done


def blender_mesh(name, part):
    mesh = bpy.data.meshes.new(name)
    v, t = swap(part["v"]), part["t"]
    mesh.vertices.add(len(v))
    mesh.vertices.foreach_set("co", v.ravel())
    mesh.loops.add(t.size)
    mesh.loops.foreach_set("vertex_index", t.ravel())
    mesh.polygons.add(len(t))
    mesh.polygons.foreach_set("loop_start", np.arange(0, t.size, 3))
    mesh.polygons.foreach_set("use_smooth", np.ones(len(t), bool))
    uv = mesh.uv_layers.new(name="UV")
    flip = part["uv"] if not name.endswith("|" + LEAF) else part["uv"] * [1, -1] + [0, 1]
    uv.data.foreach_set("uv", flip[t.ravel()].ravel())
    col = mesh.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    col.data.foreach_set("color", part["c"].ravel())
    mesh.update()
    mesh.normals_split_custom_set_from_vertices(swap(part["n"]))
    return mesh


def occlusion(name, parts, samples=48):
    """Trace the ambient occlusion of a model's solid surfaces."""
    solid = [layer for layer in parts if layer not in (LEAF, "water")]
    if not solid:
        return
    clear()
    scene = cycles(samples)
    world = scene.world or bpy.data.worlds.new("w")
    scene.world = world
    world.light_settings.distance = 1.2
    objects = []
    for layer in solid:
        mesh = blender_mesh(f"{name}|{layer}", parts[layer])
        mesh.materials.append(bpy.data.materials.get("ao") or bpy.data.materials.new("ao"))
        o = bpy.data.objects.new(layer, mesh)
        scene.collection.objects.link(o)
        objects.append(o)
    if name not in ("cliff", "cave", "temple") and not name.startswith("rock"):
        bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -0.02))
    for o, layer in zip(objects, solid):
        attr = o.data.color_attributes.new("AO", "FLOAT_COLOR", "POINT")
        o.data.color_attributes.active_color = attr
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        scene.render.bake.target = "VERTEX_COLORS"
        bpy.ops.object.bake(type="AO")
        values = np.empty(len(o.data.vertices) * 4, "f")
        o.data.color_attributes["AO"].data.foreach_get("color", values)
        ao = values.reshape(-1, 4)[:, 0]
        parts[layer]["c"][:, :3] *= (0.26 + 0.74 * np.clip(ao * 1.15, 0, 1) ** 1.2)[:, None]


def write_glb(models, path):
    """One mesh per model and surface, named `model|surface`. Colours keep half
    of their value, so tints above 1 fit in a byte."""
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

    for name, parts in models.items():
        for layer, p in parts.items():
            attributes = {
                "POSITION": add(p["v"].astype("<f4"), "VEC3", 5126, 34962, bounds=True),
                "NORMAL": add(p["n"].astype("<f4"), "VEC3", 5126, 34962),
                "TEXCOORD_0": add(p["uv"].astype("<f4"), "VEC2", 5126, 34962),
                "COLOR_0": add((np.clip(p["c"] * [0.5, 0.5, 0.5, 1], 0, 1) * 255 + 0.5).astype("u1"), "VEC4", 5121, 34962, True),
            }
            index = add(p["t"].astype("<u4").ravel(), "SCALAR", 5125, 34963)
            meshes.append({"name": f"{name}|{layer}", "primitives": [{"attributes": attributes, "indices": index}]})
            nodes.append({"name": f"{name}|{layer}", "mesh": len(meshes) - 1})
    head = json.dumps({"asset": {"version": "2.0", "generator": "tools/blender/build_forest.py"}, "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}],
                       "nodes": nodes, "meshes": meshes, "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}).encode()
    head += b" " * (-len(head) % 4)
    blob += b"\0" * (-len(blob) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(blob)))
        f.write(struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    print("FOREST glb", os.path.getsize(path))


def build_models(layout, ao=True):
    models, total = {}, 0
    for model in forest_models.everything(layout):
        parts = finish(model)
        if ao:
            occlusion(model.name, parts)
        n = sum(len(p["t"]) for p in parts.values())
        total += n
        print("FOREST model", model.name, n, sorted(parts))
        models[model.name] = parts
    print("FOREST triangles", total)
    return models


# ---- the planted forest, for the light map and the previews -----------------
def material(name, layer=None, white=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    n, link = nt.nodes, nt.links.new
    bsdf, out = n["Principled BSDF"], n["Material Output"]
    bsdf.inputs["Roughness"].default_value = 0.85
    bsdf.inputs["Specular IOR Level"].default_value = 0.2
    attr = n.new("ShaderNodeAttribute")
    attr.attribute_name = "Col"

    def image(path, data=False, crop=None):
        img = bpy.data.images.load(path) if crop is None else crop
        if data:
            img.colorspace_settings.name = "Non-Color"
        t = n.new("ShaderNodeTexImage")
        t.image = img
        return t

    def mul(a, b):
        m = n.new("ShaderNodeMix")
        m.data_type, m.blend_type = "RGBA", "MULTIPLY"
        m.inputs["Factor"].default_value = 1
        link(a, m.inputs["A"]), link(b, m.inputs["B"])
        return m.outputs["Result"]

    if layer == LEAF:
        t = image(os.path.join(TEX, "leaves.webp"))
        cut = n.new("ShaderNodeMath")
        cut.operation = "GREATER_THAN"
        cut.inputs[1].default_value = 0.4
        link(t.outputs["Alpha"], cut.inputs[0])
        clearing, mix = n.new("ShaderNodeBsdfTransparent"), n.new("ShaderNodeMixShader")
        link(cut.outputs[0], mix.inputs[0]), link(clearing.outputs[0], mix.inputs[1])
        if not white:
            link(mul(t.outputs["Color"], attr.outputs["Color"]), bsdf.inputs["Base Color"])
        both = n.new("ShaderNodeAddShader")
        back = n.new("ShaderNodeBsdfTranslucent")
        back.inputs[0].default_value = (0.1, 0.16, 0.03, 1)
        link(bsdf.outputs[0], both.inputs[0]), link(back.outputs[0], both.inputs[1])
        link(both.outputs[0], mix.inputs[2]), link(mix.outputs[0], out.inputs[0])
    elif layer and not white:
        t = image(None, crop=tile_image(layer))
        moss = image(None, crop=tile_image("moss"))
        m = n.new("ShaderNodeMix")
        m.data_type = "RGBA"
        cut = n.new("ShaderNodeMapRange")
        cut.inputs[1].default_value, cut.inputs[2].default_value = 0.3, 0.6
        link(attr.outputs["Alpha"], cut.inputs[0]), link(cut.outputs[0], m.inputs["Factor"])
        link(mul(t.outputs["Color"], attr.outputs["Color"]), m.inputs["A"]), link(mul(moss.outputs["Color"], attr.outputs["Color"]), m.inputs["B"])
        link(m.outputs["Result"], bsdf.inputs["Base Color"])
    return mat


def tile_image(layer):
    name = "tile-" + layer
    if name in bpy.data.images:
        return bpy.data.images[name]
    from PIL import Image
    s, k = forest_textures.SIZE, forest_textures.LAYERS.index(layer)
    a = np.asarray(Image.open(os.path.join(TEX, "surfaces.webp")).convert("RGBA").crop((0, s * k, s, s * (k + 1))), "f") / 255
    img = bpy.data.images.new(name, s, s)
    img.pixels.foreach_set(a[::-1].ravel())
    img.pack()
    return img


def plant(layout, models, white, far=None):
    """Stand every model where the map says."""
    scene = bpy.context.scene
    mats, meshes = {}, {}

    def stand(name, at, turn=0, size=1, tilt=0, shade=1):
        for layer, part in models[name].items():
            key = f"{name}|{layer}"
            if key not in meshes:
                if layer not in mats:
                    mats[layer] = material("m-" + layer, layer, white)
                meshes[key] = blender_mesh(key, part)
                meshes[key].materials.append(mats[layer])
            o = bpy.data.objects.new(key, meshes[key])
            o.location, o.rotation_euler, o.scale = swap(at), (tilt, 0, turn), (size,) * 3
            scene.collection.objects.link(o)

    for i in layout["items"]:
        stand(i["kind"], (i["x"], i["y"], i["z"]), i["turn"], i["size"], i["lean"])
    h, c, s = layout["shelter"], layout["campfire"], layout["stump"]
    stand("shelter", (h["x"], h["y"], h["z"]), h["yaw"])
    stand("campfire", (c["x"], c["y"], c["z"]))
    stand("stump", (s["x"], s["y"], s["z"]))
    for name in ("cliff", "cave", "temple"):
        stand(name, (0, 0, 0))


def ground(layout, mat):
    g = layout["ground"]
    h = np.array(g["heights"]).reshape(g["rows"], g["columns"])
    xs, zs = g["minX"] + np.arange(g["columns"]) * g["step"], g["minZ"] + np.arange(g["rows"]) * g["step"]
    x, z = np.meshgrid(xs, zs)
    v = swap(np.stack([x, h, z], -1).reshape(-1, 3))
    i = np.arange(g["rows"] * g["columns"]).reshape(g["rows"], g["columns"])
    q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    mesh = bpy.data.meshes.new("ground")
    mesh.from_pydata(v.tolist(), [], q.tolist())
    mesh.polygons.foreach_set("use_smooth", np.ones(len(q), bool))
    uv = mesh.uv_layers.new(name="UV")
    m = layout["lightMap"]
    u = np.stack([(x - m["minX"]) / m["width"], 1 - (z - m["minZ"]) / m["depth"]], -1).reshape(-1, 2)
    uv.data.foreach_set("uv", u[q.ravel()].ravel())
    mesh.materials.append(mat)
    o = bpy.data.objects.new("ground", mesh)
    bpy.context.scene.collection.objects.link(o)
    return o


def sunlight(energy=math.pi, angle=0.02):
    o = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    o.data.energy, o.data.angle = energy, angle
    from mathutils import Vector
    o.rotation_euler = Vector(swap(SUN)).to_track_quat("Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def bake_light(layout, models, samples):
    from PIL import Image, ImageFilter
    clear()
    scene = cycles(samples)
    m = layout["lightMap"]
    white = material("ground-white")
    white.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 1, 1, 1)
    white.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0
    image = bpy.data.images.new("light", m["pixelsX"], m["pixelsZ"], float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    node = white.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    white.node_tree.nodes.active = node
    g = ground(layout, white)
    plant(layout, models, True)
    world = scene.world or bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[1].default_value = 0
    sunlight(angle=0.03)
    bpy.ops.object.select_all(action="DESELECT")
    g.select_set(True)
    bpy.context.view_layer.objects.active = g
    bake = scene.render.bake
    bake.target, bake.margin = "IMAGE_TEXTURES", 4
    out = []
    # Standing things must not find themselves in their own shadow, so a third
    # pass keeps only what shades them from above: the canopy and the cliff.
    canopy = [f"{kind}|{LEAF}" for kind in ("fig", "jequitiba", "jucara", "cecropia")] + ["cliff|rock"]
    low = [o for o in scene.objects if "|" in o.name and o.data.name.split(".")[0] not in canopy]
    for kind in ("sun", "canopy", "sky"):
        for o in low:
            o.hide_render = kind == "canopy"
        if kind == "sky":  # an even sky, no sun
            bpy.data.objects.remove(bpy.data.objects["sun"])
            world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
            world.node_tree.nodes["Background"].inputs[1].default_value = 1
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT"})
        px = np.empty(m["pixelsX"] * m["pixelsZ"] * 4, "f")
        image.pixels.foreach_get(px)
        a = px.reshape(m["pixelsZ"], m["pixelsX"], 4)[::-1, :, 0]
        print("FOREST light", kind, float(a.min()), float(np.median(a)), float(a.max()))
        out.append(a)
    full = SUN[1] / np.linalg.norm(SUN)
    sun, canopy = np.clip(out[0] / full, 0, 1), np.clip(out[1] / full, 0, 1)
    sky = np.clip(out[2], 0, 1) ** 0.6
    pic = Image.fromarray((np.dstack([sun, sky, canopy]) * 255 + 0.5).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8))
    path = os.path.join(TEX, "light.webp")
    pic.save(path, quality=80, method=6)
    print("FOREST light", pic.size, os.path.getsize(path))


def preview(layout, models, samples=24):
    """Cycles renders of the main views, without the page's shaders."""
    clear()
    scene = cycles(samples)
    scene.cycles.use_denoising = True
    mat = material("ground-look")
    nt = mat.node_tree
    a, b = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeMapping")
    a.image = tile_image("litter")
    uv = nt.nodes.new("ShaderNodeTexCoord")
    b.inputs["Scale"].default_value = (0.8, 0.8, 0.8)
    nt.links.new(uv.outputs["Object"], b.inputs[0]), nt.links.new(b.outputs[0], a.inputs[0])
    nt.links.new(a.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"])
    ground(layout, mat)
    plant(layout, models, False)
    w = layout["water"]
    mesh = bpy.data.meshes.new("water")
    mesh.from_pydata([tuple(swap(p)) for p in w["points"]], [], [tuple(f) for f in w["faces"]])
    wet = bpy.data.materials.new("wet")
    wet.use_nodes = True
    n = wet.node_tree.nodes["Principled BSDF"].inputs
    n["Base Color"].default_value, n["Alpha"].default_value, n["Roughness"].default_value = (0.12, 0.35, 0.36, 1), 0.5, 0.08
    mesh.materials.append(wet)
    scene.collection.objects.link(bpy.data.objects.new("water", mesh))
    world = scene.world or bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.82, 0.86, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sunlight(5, 0.02)
    from mathutils import Vector
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.sensor_fit = "VERTICAL"
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.view_settings.view_transform = "AgX"
    wanted = option("views", "")
    for name, (eye, look, fov) in layout["views"].items():
        if wanted and name not in wanted.split(","):
            continue
        cam.location = swap(eye)
        cam.data.angle = math.radians(fov)
        cam.rotation_euler = Vector(swap(np.subtract(look, eye))).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(OUT, f"forest-{name}.png")
        bpy.ops.render.render(write_still=True)
        print("FOREST preview", name)


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(TEX, exist_ok=True)
    layout = json.load(open(os.path.join(OUT, "forest-layout.json"), encoding="utf-8"))
    if "textures" in ONLY:
        forest_textures.write(TEX, os.path.join(ROOT, "static", "textures", "polyhaven", "forest-floor.jpg"))
    if "leaves" in ONLY:
        forest_leaves.spread(forest_leaves.render(OUT), os.path.join(TEX, "leaves.webp"))
    if {"models", "light", "preview"} & set(ONLY):
        models = build_models(layout, ao="models" in ONLY or "ao" in ONLY)
        if "models" in ONLY:
            write_glb(models, os.path.join(OUT, "forest.raw.glb"))
        if "light" in ONLY:
            bake_light(layout, models, int(option("samples", "96")))
        if "preview" in ONLY:
            preview(layout, models, int(option("samples", "24")))


main()
