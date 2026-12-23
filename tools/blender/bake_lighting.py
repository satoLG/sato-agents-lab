"""Bake light into textures for the pieces of the room that get it.

build_room_furniture.py models the room; the pieces of the parts in
BAKED (the desk, the computer, the coffee) skip the vertex-colour occlusion of
the rest and get their light from Cycles instead: path traced, with soft
shadows, contact shadows and bounce, written into textures twice, once lit as
the page lights the room by day and once as by night. The page shows the day
texture, the night one, or a mix of both as its theme turns (home-room.js,
`bakedFinish`); no light in the page touches these pieces.

The page lights the room with a hemisphere and three directional lights that
nothing blocks, plus the bedside lamp and the monitor at night (home-scene.js
and home-room.js). The bake uses the same lights in the same units (a sun of
strength S in Blender is a three.js directional light of intensity S; a point
light of P watts is one of intensity P / 4pi), so the baked pieces sit in the
room at the brightness of their neighbours. The walls, floor and ceiling let
those lights through, as in the page; the furniture blocks them, which is the
shading the page cannot draw.

Each atlas is one material in the GLB: the day texture as its base colour,
the night texture as its emissive one, both on the only UV map. Textures hold
half the light (BAKE_SCALE), so a lit beige top stays below white.
"""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector

BAKE_SCALE = 2.0  # stored = light / BAKE_SCALE; the page multiplies back
SAMPLES = int(os.environ.get("BAKE_SAMPLES", "384"))  # fewer for a quick look
MARGIN = 4

# Parts whose shapes let the page's lights through: the cabin itself.
SHELL = {"shell", "wall-panels", "window", "curtains", "door"}


def srgb_lin(hex_color):
    c = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


# The page's lights (home-scene.js `looks.room` and the room's `night`).
DAY = dict(sky="#e3f4ff", ground="#536775", hemi=1.9,
           suns=[((-3, 5, 4), "#fff3e5", 3.4), ((4, 2, 1), "#95ceff", 2.2), ((1, 3, -4), "#79c6ff", 3.0)])
NIGHT = dict(sky="#51608f", ground="#07080d", hemi=0.1,
             suns=[((-3, 5, 4), "#7f97ff", 0.28), ((4, 2, 1), "#95ceff", 0.1), ((1, 3, -4), "#79c6ff", 0.55)])


def _world(P, spec):
    """The page's hemisphere light as a sky: radiance hemi/pi, from the
    ground colour below to the sky colour above (the slope is set so a
    surface's light leans the way three.js's does)."""
    world = bpy.data.worlds.new("bake-sky")
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    coords = nt.nodes.new("ShaderNodeTexCoord")
    split = nt.nodes.new("ShaderNodeSeparateXYZ")
    lean = nt.nodes.new("ShaderNodeMath")
    lean.operation = "MULTIPLY_ADD"
    lean.inputs[1].default_value = 0.75
    lean.inputs[2].default_value = 0.5
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.clamp_factor = False
    mix.inputs[6].default_value = (*srgb_lin(spec["ground"]), 1)
    mix.inputs[7].default_value = (*srgb_lin(spec["sky"]), 1)
    nt.links.new(coords.outputs["Generated"], split.inputs[0])
    nt.links.new(split.outputs["Z"], lean.inputs[0])
    nt.links.new(lean.outputs[0], mix.inputs["Factor"])
    nt.links.new(mix.outputs[2], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = spec["hemi"] / math.pi
    bpy.context.scene.world = world
    return world


def _light(kind, name, energy, color, at=None, aim=None, size=None):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    if at is not None:
        obj.location = at
    if aim is not None:
        obj.rotation_euler = aim.to_track_quat("Z", "Y").to_euler()
    if size is not None:
        if kind == "AREA":
            data.shape = "RECTANGLE"
            data.size, data.size_y = size
        else:
            data.shadow_soft_size = size
    return obj


def rig(P, spec, extras):
    """Lights for one bake. extras are (kind, name, energy, colour, at, aim,
    size) for the lamps, the monitor and the window."""
    made = [_world(P, spec)]
    for i, (direction, color, strength) in enumerate(spec["suns"]):
        sun = _light("SUN", f"bake-sun-{i}", strength, srgb_lin(color), aim=P(*direction).normalized())
        sun.data.angle = math.radians(14 if i == 0 else 24)  # soft, cosy shadows
        made.append(sun)
    for kind, name, energy, color, at, aim, size in extras:
        made.append(_light(kind, name, energy, srgb_lin(color), at, aim, size))
    return made


def clear_rig(made):
    for thing in made:
        if isinstance(thing, bpy.types.World):
            bpy.data.worlds.remove(thing)
        else:
            data = thing.data
            bpy.data.objects.remove(thing, do_unlink=True)
            bpy.data.lights.remove(data)


def let_light_through(objects, on=True):
    """The cabin neither blocks nor bounces the page's lights (in the page
    nothing does); turn back to normal with on=False."""
    for obj in objects:
        obj.visible_diffuse = obj.visible_shadow = obj.visible_glossy = not on
        obj.visible_transmission = obj.visible_volume_scatter = not on


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = obj.data.name = name
    # Corners stay crisp, curves smooth: the bake reads these normals.
    obj.data.set_sharp_from_angle(angle=math.radians(48))
    return obj


def unwrap(objects, density):
    """A second UV map, "Bake", shared by every object of one atlas. Islands
    get the same texel size everywhere, then `density` (per object name)
    makes some pieces sharper than others before they are packed."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        uv = obj.data.uv_layers.new(name="Bake")
        obj.data.uv_layers.active = uv
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    # A wide angle keeps bevels with the faces they round off: fewer, bigger
    # islands, and light bends smoothly over the edge.
    bpy.ops.uv.smart_project(angle_limit=math.radians(80), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    for obj in objects:
        weigh_islands(obj, density.get(obj.name, 1.0))
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin_method="FRACTION", margin=2 * MARGIN / 1024, rotate=True, scale=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    for obj in objects:
        # Textures in the materials keep reading the first map.
        obj.data.uv_layers["UVMap"].active_render = True


def weigh_islands(obj, k):
    """Scale each island of the "Bake" map: by k for the whole object, and
    down to a third where it faces the floor (the underside of a desk top,
    the bottom of a case) or is too small to show detail anyway."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv = bm.loops.layers.uv["Bake"]
    bm.faces.ensure_lookup_table()
    parent = list(range(len(bm.faces)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for e in bm.edges:
        if len(e.link_faces) != 2:
            continue
        f0, f1 = e.link_faces
        ends0 = {l.vert.index: l[uv].uv.copy() for l in f0.loops if l.vert in e.verts}
        if all((ends0[l.vert.index] - l[uv].uv).length < 1e-5 for l in f1.loops if l.vert in e.verts):
            parent[find(f0.index)] = find(f1.index)
    islands = {}
    for f in bm.faces:
        islands.setdefault(find(f.index), []).append(f)
    for faces in islands.values():
        area = sum(f.calc_area() for f in faces)
        down = sum(f.calc_area() for f in faces if f.normal.z < -0.7) / max(area, 1e-9)
        scale = k * (0.35 if down > 0.6 else 1.0) * (0.6 if area < 2e-4 else 1.0)
        if abs(scale - 1.0) < 1e-6:
            continue
        loops = [l for f in faces for l in f.loops]
        centre = sum((l[uv].uv for l in loops), Vector((0.0, 0.0))) / len(loops)
        for l in loops:
            l[uv].uv = centre + (l[uv].uv - centre) * scale
    bm.to_mesh(obj.data)
    bm.free()


def _targets(objects, image):
    nodes = []
    for mat in {slot.material for obj in objects for slot in obj.material_slots if slot.material}:
        node = mat.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        for n in mat.node_tree.nodes:
            n.select = False
        node.select = True
        mat.node_tree.nodes.active = node
        nodes.append((mat, node))
    return nodes


def bake_into(objects, image):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = SAMPLES
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 1
    scene.cycles.sample_clamp_indirect = 3.0
    scene.render.bake.use_selected_to_active = False
    nodes = _targets(objects, image)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    # Diffuse light (direct and bounced, with the surface's own colour) and
    # what glows; no glossy, which would only be right from one viewpoint.
    bpy.ops.object.bake(type="COMBINED", pass_filter={"DIRECT", "INDIRECT", "DIFFUSE", "EMIT"},
                        uv_layer="Bake", margin=MARGIN, margin_type="EXTEND", use_clear=True, target="IMAGE_TEXTURES")
    for mat, node in nodes:
        mat.node_tree.nodes.remove(node)


def _smooth(rgb, mask, passes=2):
    """A light, edge-aware smoothing of the bake's leftover grain: each texel
    moves toward neighbours of similar light, inside the islands only."""
    out = rgb.copy()
    for _ in range(passes):
        acc = out * 1.0
        wsum = np.ones(out.shape[:2])
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            n = np.roll(np.roll(out, dy, 0), dx, 1)
            nm = np.roll(np.roll(mask, dy, 0), dx, 1)
            diff = np.abs(n - out).sum(-1) / (out.sum(-1) + 0.05)
            w = np.exp(-(diff / 0.18) ** 2) * nm * (0.7 if dx and dy else 1.0)
            acc += n * w[..., None]
            wsum += w
        out = acc / wsum[..., None]
    return out


def finish_image(image, name, size):
    """Float bake -> 8-bit sRGB texture holding light / BAKE_SCALE."""
    px = np.array(image.pixels[:], dtype=np.float32).reshape(size, size, 4)
    mask = (px[..., 3] > 0.5).astype(np.float32)
    rgb = _smooth(px[..., :3], mask) / BAKE_SCALE
    rgb = np.clip(rgb, 0, 1)
    rgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(rgb, 1 / 2.4) - 0.055)
    out = bpy.data.images.new(name, size, size, alpha=False)
    out.pixels.foreach_set(np.concatenate([rgb, np.ones((size, size, 1))], -1).astype(np.float32).ravel())
    out.file_format = "PNG"
    out.pack()
    bpy.data.images.remove(image)
    return out


def baked_material(name, day, night):
    """The day light as base colour and the night light as emission, both on
    the one UV map; the page turns this into its own unlit material."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Metallic"].default_value = 0.0
    for image, socket in ((day, "Base Color"), (night, "Emission Color")):
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        nt.links.new(tex.outputs["Color"], bsdf.inputs[socket])
    bsdf.inputs["Emission Strength"].default_value = 1.0
    return m


def bake_atlas(name, objects, density, size, day_rig, night_rig, shell, P):
    """Unwrap `objects` into one atlas, bake it by day and by night, and give
    them the baked material, as the only UV map and the only material."""
    unwrap(objects, density)
    let_light_through(shell)
    images = []
    for label, make in (("day", day_rig), ("night", night_rig)):
        image = bpy.data.images.new(f"{name}-{label}-raw", size, size, alpha=True, float_buffer=True)
        made = make()
        bake_into(objects, image)
        clear_rig(made)
        images.append(finish_image(image, f"{name}-{label}", size))
    let_light_through(shell, on=False)
    material = baked_material(f"baked-{name}", *images)
    for obj in objects:
        me = obj.data
        me.materials.clear()
        me.materials.append(material)
        for poly in me.polygons:
            poly.material_index = 0
        me.uv_layers.remove(me.uv_layers["UVMap"])
        me.uv_layers["Bake"].name = "UVMap"
        for attr in list(me.color_attributes):
            me.color_attributes.remove(attr)
    return material
