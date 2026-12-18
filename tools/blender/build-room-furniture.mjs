import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync} from 'node:fs';

// Models the room's furniture in Blender (headless), one object per room part,
// and compresses the GLB for the page (static/models/room/room.glb): meshopt + quantized attributes, textures kept as small WebP.
// BLENDER overrides the Blender executable; pass --preview to also render.
const blender=process.env.BLENDER||(process.platform==='win32'?'C:/Program Files/Blender Foundation/Blender 5.0/blender.exe':'blender');
if(process.platform==='win32'&&!process.env.BLENDER&&!existsSync(blender))throw new Error(`Blender not found at ${blender}; set BLENDER`);
const preview=process.argv.includes('--preview')?['--','--preview']:[];
execFileSync(blender,['-b','--factory-startup','--python','tools/blender/build_room_furniture.py',...preview],{stdio:'inherit'});
mkdirSync('static/models/room',{recursive:true});
const npx=process.platform==='win32'?'npx.cmd':'npx';
execFileSync(npx,['--yes','@gltf-transform/cli@4','optimize','tools/blender/out/room.raw.glb','static/models/room/room.glb',
 '--compress','meshopt','--texture-compress','false','--simplify','false','--join','false','--instance','false','--palette','false','--flatten','false'],{stdio:'inherit',shell:process.platform==='win32'});
