import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import * as L from '../../static/js/forest-layout.js';

// Builds the forest scenario's files (see build_forest.py): writes the map for
// Blender, runs it headless and compresses the GLB for the page (meshopt).
// BLENDER overrides the executable; BLENDER_PYTHON runs it with a Python that
// has the `bpy` module instead. Extra options are passed on, as in
// `npm run build:forest -- --only=models`.
const out='tools/blender/out';mkdirSync(out,{recursive:true});mkdirSync('static/models/forest',{recursive:true});
const step=.25,minX=-26,minZ=-56,columns=217,rows=329,heights=[];
for(let j=0;j<rows;j++)for(let i=0;i<columns;i++)heights.push(+L.groundHeight(minX+i*step,minZ+j*step).toFixed(3));
const at=(x,z)=>({x,z,y:L.groundHeight(x,z)});
// The top of the wall around the pool: the ground a little behind it.
const cliff=[];for(let a=-1.95;a<=1.951;a+=.078){const top=L.groundHeight(L.POOL.x+Math.sin(a)*7.9*1.12,L.POOL.z-Math.cos(a)*7.9)+.12;if(top>L.creekLevel(L.POOL.z)+1)cliff.push([a,top]);}
// The cave's skin, a slice every 25 cm; the last ones close it.
const slices=[];for(let z=-42.6;z>L.CAVE.back;z-=.25)slices.push([z,Math.max(.05,L.caveWidth(z)+.12),L.caveHeight(z)*(z<-50?.35+.65*Math.sqrt(Math.max(0,(z-L.CAVE.back)/(-50-L.CAVE.back))):1)]);slices.push([L.CAVE.back,.04,.6]);
// A plain sheet of water, for the previews only.
const points=[],faces=[];
for(let i=0;i<=220;i++){const z=L.CREEK.start+(L.CREEK.end-L.CREEK.start)*i/220,{center,width,level}=L.creekAt(z);for(let j=0;j<=6;j++){points.push([center+(j/3-1)*width,level,z]);if(i&&j){const b=i*7+j;faces.push([b-1,b,b-7,b-8]);}}}
const eye=(x,z,up,tx,tz,tup,fov=50)=>[[x,L.walkHeight(x,z)+up,z],[tx,L.walkHeight(tx,tz)+tup,tz],fov];
writeFileSync(`${out}/forest-layout.json`,JSON.stringify({
 items:L.plantForest(),pool:L.POOL,poolLevel:L.creekLevel(L.POOL.z),falls:L.FALLS,cliff,lightMap:L.LIGHT_MAP,water:{points,faces},
 shelter:{...at(L.SHELTER.x,L.SHELTER.z),yaw:L.SHELTER.yaw},
 cave:{x:L.CAVE.x,floor:L.CAVE.floor,step:L.CAVE.step,skylight:L.SKYLIGHT,rows:slices},campfire:at(L.CAMPFIRE.x,L.CAMPFIRE.z),stump:at(L.STUMP_AT.x,L.STUMP_AT.z),
 ground:{minX,minZ,step,columns,rows,heights},
 views:{front:[[.45,3.27,7],[0,2.67,0],42],camp:eye(3.6,1.2,1.7,.2,-4.2,.7),fire:eye(2.9,-1.1,1.5,1.6,-2.9,.45,45),shelter:eye(-1.4,-2.4,1.5,-3.7,-6.1,.7),cave:eye(2.2,-44.6,1.9,2.2,-49.6,1.5,60),trail:eye(1.9,-7.2,2.2,.3,-14,1),creek:eye(1.2,-9.6,1.6,3.6,-15,.2),crossing:eye(-2.6,-15.4,2.2,-.6,-21.5,.3),valley:eye(2.6,-26.5,2.4,3.2,-34,1),falls:eye(5.6,-32.2,2.2,2.2,-41.5,2.6,62),fallsup:eye(5.4,-34.6,1.4,2.2,-42.5,3.4,62),back:eye(0,-3,2.4,0,8,2)},
}));
const args=['--',...process.argv.slice(2)],python=process.env.BLENDER_PYTHON,script='tools/blender/build_forest.py';
if(python)execFileSync(python,[script,...args],{stdio:'inherit'});
else execFileSync(process.env.BLENDER||(process.platform==='win32'?'C:/Program Files/Blender Foundation/Blender 5.0/blender.exe':'blender'),['-b','--factory-startup','--python',script,...args],{stdio:'inherit'});
const only=process.argv.find(a=>a.startsWith('--only='));
if(!only||/[=,]models/.test(only)){
 const tool=process.env.GLTF_TRANSFORM,options=['optimize',`${out}/forest.raw.glb`,'static/models/forest/forest.glb','--compress','meshopt','--texture-compress','false','--simplify','false','--join','false','--instance','false','--palette','false','--flatten','false','--prune','false'];
 if(tool)execFileSync(tool,options,{stdio:'inherit'});
 else execFileSync(process.platform==='win32'?'npx.cmd':'npx',['--yes','@gltf-transform/cli@4',...options],{stdio:'inherit',shell:process.platform==='win32'});
}
