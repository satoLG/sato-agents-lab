import {execFileSync} from 'node:child_process';
import {mkdirSync,rmSync,writeFileSync} from 'node:fs';
import * as L from '../../static/js/seaside-layout.js';
import {treeShade} from '../../static/js/seaside-trees.js';

// Builds the files of the house by the sea (see build_seaside.py): writes the
// map for Blender, runs it headless and compresses the GLB (meshopt).
// BLENDER overrides the executable; BLENDER_PYTHON runs it with a Python that
// has the `bpy` module instead; GLTF_TRANSFORM is gltf-transform's own
// executable. Blender's own Python needs Pillow: PYTHONPATH may point to it.
// Extra options are passed on: `npm run build:seaside -- --only=models`.
const out='tools/blender/out';mkdirSync(out,{recursive:true});mkdirSync('static/models/seaside',{recursive:true});mkdirSync('static/textures/seaside',{recursive:true});
const step=.2,{minX,minZ,width,depth}=L.LIGHT_MAP,columns=Math.round(width/step)+1,rows=Math.round(depth/step)+1,heights=[];
for(let j=0;j<rows;j++)for(let i=0;i<columns;i++)heights.push(+L.groundHeight(minX+i*step,minZ+j*step).toFixed(3));
// The lamp over the mouth of the tunnel.
const t=L.TUNNEL,tunnelLamp=[t.x-.75*Math.sin(t.yaw),t.y+t.height+.8,t.z-.75*Math.cos(t.yaw),L.LAMPS[0][3],2.2];
const line=road=>road.points.map(p=>[p[0],p[2],p[1],p.along].map(v=>+v.toFixed(4)));
writeFileSync(`${out}/seaside-layout.json`,JSON.stringify({
 sea:L.SEA,house:L.HOUSE,frontDoor:L.FRONT_DOOR,deckDoor:L.DECK_DOOR,window:L.WINDOW,deck:L.DECK,carport:L.CARPORT,furniture:L.FURNITURE,chair:L.CHAIR,tableChairs:L.TABLE_CHAIRS,deckChairs:L.DECK_CHAIRS,curtain:L.CURTAIN,mailbox:L.MAILBOX,stones:L.STONES,crt:L.CRT,pads:L.PADS,coffee:L.COFFEE,
 road:line(L.ROAD),path:line(L.PATH),walk:line(L.WALK),garden:line(L.GARDEN),fence:L.FENCE,gate:L.GATE,line:L.LINE,rail:L.RAIL,rope:L.ROPE,tunnel:L.TUNNEL,blooms:L.BLOOMS,boat:L.BOAT,
 items:L.plantSeaside(),lightMap:L.LIGHT_MAP,sun:L.SUN,lamps:[...L.LAMPS,tunnelLamp],ground:{minX,minZ,step,columns,rows,heights},
}));
const tool=process.env.GLTF_TRANSFORM,run=options=>tool?execFileSync(tool,options,{stdio:'inherit'}):execFileSync(process.platform==='win32'?'npx.cmd':'npx',['--yes','@gltf-transform/cli@4',...options],{stdio:'inherit',shell:process.platform==='win32'});
const only=process.argv.find(a=>a.startsWith('--only=')),does=job=>!only||only.slice(7).split(',').includes(job);
// The forest's plants shade the ground here too; Blender needs them unpacked.
if(does('ground'))run(['dequantize','static/models/forest/forest.glb',`${out}/forest-shade.glb`]);
// So do the painted trees, which are made by the page itself (seaside-trees.js).
if(does('ground'))writeFileSync(`${out}/trees-shade.glb`,glb(treeShade()));
function glb(shapes){
 const views=[],accessors=[],blob=[];let at=0;const add=(array,target,more)=>{const data=Buffer.from(array.buffer);views.push({buffer:0,byteOffset:at,byteLength:data.length,target});accessors.push({bufferView:views.length-1,...more});blob.push(data);at+=data.length;return accessors.length-1;};
 const meshes=shapes.map(({name,position:p,index})=>{const ends=pick=>[0,1,2].map(k=>p.filter((_,i)=>i%3===k).reduce((a,b)=>pick(a,b)));return {name,primitives:[{attributes:{POSITION:add(Float32Array.from(p),34962,{componentType:5126,count:p.length/3,type:'VEC3',min:ends(Math.min).map(Math.fround),max:ends(Math.max).map(Math.fround)})},indices:add(Uint32Array.from(index),34963,{componentType:5125,count:index.length,type:'SCALAR'})}]};});
 let head=JSON.stringify({asset:{version:'2.0'},scene:0,scenes:[{nodes:meshes.map((_,i)=>i)}],nodes:meshes.map(({name},mesh)=>({name,mesh})),meshes,accessors,bufferViews:views,buffers:[{byteLength:at}]});head+=' '.repeat((4-Buffer.byteLength(head)%4)%4);
 const words=(...list)=>Buffer.from(Uint32Array.from(list).buffer);return Buffer.concat([words(0x46546c67,2,28+head.length+at,head.length,0x4e4f534a),Buffer.from(head),words(at,0x4e4942),...blob]);
}
const args=['--',...process.argv.slice(2)],python=process.env.BLENDER_PYTHON,script='tools/blender/build_seaside.py';
if(python)execFileSync(python,[script,...args],{stdio:'inherit'});
else execFileSync(process.env.BLENDER||(process.platform==='win32'?'C:/Program Files/Blender Foundation/Blender 5.0/blender.exe':'blender'),['-b','--factory-startup','--python-use-system-env','--python',script,...args],{stdio:'inherit'});
if(does('models')){
 // The light map's coordinates keep 14 bits: 12 would shift them half a texel.
 run(['quantize',`${out}/seaside.raw.glb`,`${out}/seaside.quantized.glb`,'--quantize-position','14','--quantize-normal','8','--quantize-texcoord','14','--quantize-color','8']);
 run(['meshopt',`${out}/seaside.quantized.glb`,'static/models/seaside/seaside.glb','--level','medium']);rmSync(`${out}/seaside.quantized.glb`);
}
