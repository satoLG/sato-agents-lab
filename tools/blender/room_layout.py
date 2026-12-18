"""Prepara a cena do Blender para modelar o quarto do site.

Rode dentro do Blender (aba Scripting, ou pelo MCP do Blender):

    ROOM_REPO = r"C:\caminho\para\sato-agents-lab"
    exec(open(ROOM_REPO + "/tools/blender/room_layout.py", encoding="utf-8").read())

Cria duas coleções:
- "referencia-site": uma caixa em arame para cada parte do quarto, no lugar e
  no tamanho que ela ocupa hoje no site (tools/blender/room_parts.json). Não é
  exportada; serve de gabarito.
- "quarto": vazia. Cada móvel modelado entra aqui como um objeto de topo com o
  nome exato da parte (bed, desk, rug...). Objetos com outros nomes também
  vão para o site, como enfeites a mais.

O site usa y para cima e z para a câmera; o Blender usa z para cima. A
conversão é x -> x, z do site -> -y do Blender, y do site -> z do Blender, e o
exportador do glTF desfaz isso sozinho (export_yup).
"""
import json
import math
from pathlib import Path

import bpy

# Com exec(), defina antes ROOM_REPO com o caminho do repositório.
HERE = Path(__file__).resolve().parent if "__file__" in globals() else Path(globals()["ROOM_REPO"]) / "tools/blender"


def site_to_blender(x, y, z):
    return (x, -z, y)


def collection(name):
    found = bpy.data.collections.get(name)
    if found is None:
        found = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(found)
    return found


def build(parts_file=None):
    parts_file = Path(parts_file) if parts_file else HERE / "room_parts.json"
    parts = json.loads(parts_file.read_text(encoding="utf-8"))["parts"]
    guide = collection("referencia-site")
    collection("quarto")
    for old in list(guide.objects):
        bpy.data.objects.remove(old, do_unlink=True)
    for part in parts:
        w, h, d = part["size"]
        mesh = bpy.data.meshes.new(f"ref-{part['name']}")
        verts = [(sx * w / 2, sy * d / 2, sz * h / 2) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
        faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        mesh.from_pydata(verts, [], faces)
        obj = bpy.data.objects.new(f"ref-{part['name']}", mesh)
        obj.location = site_to_blender(*part["center"])
        obj.display_type = "WIRE"
        obj.hide_render = True
        obj["what"] = part["what"]
        guide.objects.link(obj)
    # Uma câmera perto da vista de frente do site: atrás do robô, olhando a janela.
    cam = bpy.data.objects.get("camera-site")
    if cam is None:
        cam = bpy.data.objects.new("camera-site", bpy.data.cameras.new("camera-site"))
        guide.objects.link(cam)
    cam.location = site_to_blender(0, 1.7, 6.2)
    cam.rotation_euler = (math.radians(86), 0, 0)
    cam.data.angle = math.radians(42)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0
    print(f"referencia-site: {len(parts)} partes; modele em 'quarto' com os mesmos nomes")


build()
