"""Install or update the blender-mcp add-on and enable it.

Run: blender -b --factory-startup=0 --python tools/blender/install_mcp_addon.py -- <path/to/addon.py>
The add-on comes from https://github.com/ahujasid/blender-mcp (addon.py).
"""
import sys

import addon_utils
import bpy

path = sys.argv[sys.argv.index("--") + 1]
bpy.ops.preferences.addon_install(overwrite=True, filepath=path)
addon_utils.modules_refresh()
bpy.ops.preferences.addon_enable(module="addon")
bpy.ops.wm.save_userpref()
mod = sys.modules.get("addon")
print("BLENDER_MCP_ADDON", getattr(mod, "bl_info", {}).get("version"))
