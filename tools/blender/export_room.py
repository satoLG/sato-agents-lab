"""Exporta a coleção "quarto" do Blender para static/models/room/room.glb.

Rode dentro do Blender depois de modelar:

    ROOM_REPO = r"C:\caminho\para\sato-agents-lab"
    exec(open(ROOM_REPO + "/tools/blender/export_room.py", encoding="utf-8").read())

Confere os nomes contra tools/blender/room_parts.json e o orçamento do celular
(docs/quarto-blender.md) e avisa o que passar dele. Não exporta câmeras, luzes
nem a coleção "referencia-site".
"""
import json
from pathlib import Path

import bpy

# Com exec(), defina antes ROOM_REPO com o caminho do repositório.
HERE = Path(__file__).resolve().parent if "__file__" in globals() else Path(globals()["ROOM_REPO"]) / "tools/blender"
BUDGET = {"triangles": 60000, "megabytes": 3.0, "materials": 24, "texture_px": 1024}


def export(repo=None):
    repo = Path(repo) if repo else HERE.parent.parent
    known = {p["name"] for p in json.loads((repo / "tools/blender/room_parts.json").read_text(encoding="utf-8"))["parts"]}
    room = bpy.data.collections.get("quarto")
    if room is None or not room.all_objects:
        raise SystemExit("A coleção 'quarto' está vazia. Rode room_layout.py e modele dentro dela.")
    top = [o for o in room.objects if o.parent is None]
    extras = sorted(o.name for o in top if o.name not in known)
    replaced = sorted(o.name for o in top if o.name in known)

    depsgraph = bpy.context.evaluated_depsgraph_get()
    triangles, materials, big = 0, set(), []
    for obj in room.all_objects:
        if obj.type != "MESH":
            continue
        mesh = obj.evaluated_get(depsgraph).to_mesh()
        mesh.calc_loop_triangles()
        triangles += len(mesh.loop_triangles)
        obj.evaluated_get(depsgraph).to_mesh_clear()
        for slot in obj.material_slots:
            if slot.material:
                materials.add(slot.material.name)
                for node in slot.material.node_tree.nodes if slot.material.use_nodes else []:
                    if node.type == "TEX_IMAGE" and node.image and max(node.image.size) > BUDGET["texture_px"]:
                        big.append(f"{node.image.name} {tuple(node.image.size)}")

    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    for obj in room.all_objects:
        obj.select_set(True)
    out = repo / "static/models/room/room.glb"
    out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
        export_cameras=False, export_lights=False, export_image_format="AUTO", export_texcoords=True,
        export_normals=True, export_materials="EXPORT", export_draco_mesh_compression_enable=False,
    )
    size = out.stat().st_size / 1e6
    print(f"room.glb: {size:.2f} MB, {triangles} triângulos, {len(materials)} materiais")
    print("substitui:", ", ".join(replaced) or "nada")
    print("extras:", ", ".join(extras) or "nenhum")
    for problem in [
        triangles > BUDGET["triangles"] and f"triângulos acima de {BUDGET['triangles']}",
        size > BUDGET["megabytes"] and f"arquivo acima de {BUDGET['megabytes']} MB",
        len(materials) > BUDGET["materials"] and f"materiais acima de {BUDGET['materials']} (cada um é um draw a mais)",
        big and "texturas acima de 1024 px: " + ", ".join(big),
    ]:
        if problem:
            print("AVISO:", problem)


export()
