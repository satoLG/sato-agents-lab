import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync} from 'node:fs';

// Models the companion's cloak in Blender (headless) and compresses the GLB for
// the page (static/models/companion/cloak.glb): meshopt + quantized attributes,
// the fabric kept as WebP, the three objects kept apart (the page simulates
// the robe and the capelet as cloth and carries the rope knot with the head).
// BLENDER overrides the Blender executable; pass --preview to also render.
const blender=process.env.BLENDER||(process.platform==='win32'?'C:/Program Files/Blender Foundation/Blender 5.0/blender.exe':'blender');
if(process.platform==='win32'&&!process.env.BLENDER&&!existsSync(blender))throw new Error(`Blender not found at ${blender}; set BLENDER`);
const preview=process.argv.includes('--preview')?['--','--preview']:[];
execFileSync(blender,['-b','--factory-startup','--python','tools/blender/build_companion_cloak.py',...preview],{stdio:'inherit'});
mkdirSync('static/models/companion',{recursive:true});
const npx=process.platform==='win32'?'npx.cmd':'npx';
execFileSync(npx,['--yes','@gltf-transform/cli@4','optimize','tools/blender/out/cloak.raw.glb','static/models/companion/cloak.glb',
 '--compress','meshopt','--texture-compress','false','--simplify','false','--join','false','--instance','false','--palette','false','--flatten','false','--weld','false'],{stdio:'inherit',shell:process.platform==='win32'});
