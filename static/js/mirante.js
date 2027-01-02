import * as T from '../vendor/three.module.min.js';
import {ARCH,BARRIER,CAR,LAND,LANTERN,MAP,SUN,WALL,ceiling,groundHeight,lightSteps,obstacles,plants,roadSide,roadX,soilAt,walkHeight,walkable} from './mirante-layout.js';
import {barrierPieces,oldCar,wallFace,wallPicture,wallPieces} from './mirante-pecas.js';
import {createTown} from './mirante-cidade.js';
import {blackPassage,flameMesh} from './santuario.js';
import {loadForestMaterials} from './forest-materials.js';
import {forestModels} from './forest-models.js';
import {createPlanting,foliage} from './forest-planting.js';
import {createTouch} from './foliage-touch.js';
import {createVeil} from './leaf-veil.js';
import {createGrass} from './forest-grass.js';
import {TREES,covered,treeModels,tuftTexture} from './seaside-trees.js';
import {terrainSteps} from './scenic-terrain.js';
import {loadPaint} from './seaside-house.js';
import {createSeasideSky,HAZE} from './seaside-sky.js';
import {createClouds} from './seaside-clouds.js';
import {PAINT} from './coast-paint.js';
import {inSlices,pause} from './in-slices.js';
import {createStones,solidSteps} from './scene-solid.js';
import {createPassage} from './home-passage.js';

// The far side of the passage (ADR 0060): an old red wall where a wood begins,
// at the top of a road that goes down to a town. A scenario of its own, loaded
// only when somebody is about to go through; it shares the paint, the plants
// and the sky with the house by the sea, and costs no download of its own.
// Besides what every scenario returns (home-environments.js):
//  points     {arch,inside,car,barrier,view}: {x,y,z,yaw}, in the layout's metres.
//             `inside` is in the dark, where one comes out of and goes back into;
//             `arch` is the first spot in the daylight
//  colliders  the same as navigation.obstacles
//  dusk(x,z)  0 in the open to 1 in the dark of the arch
const {min,max,abs,hypot,PI,sin,cos,atan2}=Math;
const smooth=(a,b,v)=>{const k=min(1,max(0,(v-a)/(b-a)));return k*k*(3-2*k);};
const LAMP=new T.Vector3(LANTERN.x,.85,LANTERN.z+.25);
// Finer where one walks; large cells for the valley and the mountains.
const TERRAIN={X0:-168,Z0:-44,X1:168,Z1:300,groundHeight,soilAt,
 detail(x,z,size){
  const reach=size*.75,road=abs(roadSide(x,z)),near=z>-3-reach&&z<BARRIER+6+reach;
  if(near&&(road<2.6+reach||z<8+reach&&abs(x)<WALL.half+1.5+reach))return .5;if(z>0&&z<66+reach&&road<3+reach||near&&abs(x)<16+reach)return 1;
  return x>LAND.X0-reach&&x<LAND.X1+reach&&z>LAND.Z0-reach&&z<LAND.Z1+reach?2:4;
 },
 lane:(x,z)=>[z>BARRIER-3&&z<80?abs(roadSide(x,z)):9,z],
 // The passage goes under the hill.
 skip:(x,z,size)=>abs(x)<1.3+size/2&&z>-1.6&&z<.05&&size<=.5,
};
const place=light=>({name:'overlook',light,map:MAP,groundHeight,soilAt,sun:new T.Vector3(...SUN).normalize(),cell:.36,
 // No sea here: what lies lower than that one is not under water.
 dry:true,water:'float waterLevel(vec2 p){return -999.;}',
 cave:'vec3 caveLight(vec3 p){return vec3(1.,1.,0.);}',
 tufts:tuftTexture,open:true,cliffs:true,veils:true,moss:.8,
 // Deeper greens than by the sea: most of it lies in the shade.
 meadow:`float cushion(vec2 p){vec2 q=p*1.15+.35*sin(p.yx*2.1);return .5+.5*sin(q.x*2.3+1.3*sin(q.y*1.1))*sin(q.y*2.1+1.1*sin(q.x*1.3));}
vec3 meadow(vec2 p){
 float a=.5+.5*sin(p.x*.31+1.7*sin(p.y*.23))*cos(p.y*.37-p.x*.12),b=.5+.5*sin(p.x*1.3+2.*sin(p.y*.9))*sin(p.y*1.1-p.x*.4),soft=cushion(p);
 return mix(mix(vec3(.085,.235,.04),vec3(.17,.35,.05),smoothstep(.3,.75,a+.22*(b-.5))),vec3(.31,.44,.07),smoothstep(.45,1.,b)*.45)*mix(vec3(.8,.87,.84),vec3(1.12,1.08,1.03),soft*soft*(3.-2.*soft));
}`,
 blades:'{float full=cushion(stand);tall*=.5+.95*full*full;wide*=position.z>.5?.82:1.15;}',
 tips:'mix(vec3(.9,.92,.9),vec3(1.42,1.3,1.12),vTip*vTip)',
 base:soil=>soil('litter','.62','1.2'),
 // Past the barriers the road is asphalt, grey and patched, with a worn line.
 paint:`{float d=vLane.x+.06*sin(vForest.z*2.3+1.7*sin(vForest.x*3.1)),on=smoothstep(1.95,1.85,d)*smoothstep(${(BARRIER-1.6).toFixed(1)},${(BARRIER-.9).toFixed(1)},vLane.y+.5*sin(vForest.x*3.7));if(on>0.){
  vec3 r=textureGrad(uRelief,vec3(uv*.6,8.),dx*.6,dy*.6).xyz;float blot=.5+.5*sin(vForest.x*.8+2.*sin(vForest.z*.55))*sin(vForest.z*.7-vForest.x*.3);
  vec3 tar=mix(vec3(.2,.2,.205),vec3(.3,.29,.275),blot)*(.86+.26*r.z);tar=mix(tar,vec3(.72,.66,.5),smoothstep(.085,.06,d)*step(.42,fract(vLane.y/2.6))*.75*(.5+r.z));tar=mix(tar,vec3(.66,.63,.56),smoothstep(.06,.03,abs(d-1.62))*.6);
  diffuseColor.rgb=mix(diffuseColor.rgb,tar,on);slope=mix(slope,(r.xy*2.-1.)*.18,on);}}`,
 air:PAINT,stone:'stoneTone(beds(vForest))*vec3(.86,.9,.8)*(.72+2.1*dot(c,vec3(.3,.6,.1)))',
 // Far off it is painted as the coast is; among the houses it is pale.
 distance:`{float away=length(cameraLocal-vForest),far=max(smoothstep(26.,60.,away),smoothstep(70.,86.,vForest.z))*max(smoothstep(1.95,2.6,vLane.x),smoothstep(70.,80.,vForest.z));if(far>0.){
  float town=smoothstep(64.,26.,length((vForest.xz-vec2(5.,132.))*vec2(.72,1.)));
  outgoingLight=mix(outgoingLight,landTone(vForest,inverseTransformDirection(normalize(vNormal),viewMatrix),vSoils.w,.42*town,away,1.-uForestNight),far);}}`,
});
const SOLID={minX:-11,maxX:11,minZ:-2.5,maxZ:9.5,minY:-.8,maxY:6.6};
const DUST={earth:'#c9a982',litter:'#b39a6c',grass:'#9fb877',stone:'#c9c2ae'};
const underfoot=(x,z)=>{if(z<5.8&&hypot(x/4.7,z/5.6)<.8)return 'stone';const [earth,,green]=soilAt(x,z);return earth>.45?'earth':green>.5?'grass':'litter';};
const spot=(x,z,yaw)=>({x,y:walkHeight(x,z),z,yaw});

export async function createHomeOverlook(root,art){
 const small=matchMedia('(pointer:coarse)').matches,software=!!art.software,share=software?.45:small?.7:1;
 const items=plants();await pause();const fallen=await inSlices(lightSteps(items,software?112:224));
 // The light map is painted here, from where the trees stand.
 const picture=()=>{const {size,sun,high,sky}=fallen,canvas=document.createElement('canvas');canvas.width=canvas.height=size;const c=canvas.getContext('2d'),pixels=c.createImageData(size,size);for(let i=0;i<size*size;i++)pixels.data.set([sun[i]*255,sky[i]*255,high[i]*255,255],i*4);c.putImageData(pixels,0,0);return canvas;};
 const [materials,models,paint]=await Promise.all([loadForestMaterials({small:small||software,software,place:place(picture)}),forestModels(),loadPaint({small:small||software,software})]);
 const {uniforms}=materials,put=(name,geometry,material,order=0)=>{const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.userData.dynamic=true;mesh.renderOrder=order;root.add(mesh);return mesh;};
 put('overlook-terrain',await inSlices(terrainSteps(TERRAIN)),materials.ground);await pause();
 for(const [kind,parts] of treeModels(software?.45:small?.75:1)){models.set(kind,parts);models.delete(`${kind}-far`);}
 const veil=createVeil(items,Object.fromEntries(Object.keys(TREES).map(kind=>[kind,covered(kind)])));
 const planting=createPlanting(root,items,models,materials,{light:software,veil,reach:software?.5:3,beyond:item=>/^(fig|jequitiba|cecropia)/.test(item.kind)?40:0,cover:()=>-1e9});
 const lawn=createGrass(materials,software?'software':small?'small':'full',{tuft:software?1:3});root.add(...lawn.meshes);await pause();

 const flames=[],plaster=new T.CanvasTexture(wallPicture(small||software?1024:1536));plaster.flipY=false;plaster.colorSpace=T.SRGBColorSpace;plaster.anisotropy=software?1:4;await pause();
 const made=[paint.outdoors(wallFace(),'overlook-wall',uniforms,MAP,{picture:plaster,line:false}),paint.outdoors(wallPieces(flames,share),'overlook-wall-pieces',uniforms,MAP)];await pause();
 made.push(paint.outdoors(oldCar(),'overlook-car',uniforms,MAP));await pause();made.push(paint.outdoors(barrierPieces(),'overlook-barriers',uniforms,MAP));root.add(...made);await pause();
 const solid=await inSlices(solidSteps(made.slice(0,3).map(mesh=>({geometry:mesh.geometry,matrix:mesh.matrix})),{box:SOLID}));await pause();
 const black=blackPassage(ARCH);black.rotation.y=PI;black.position.set(0,-.02,-1.02);root.add(black);
 const fire=flameMesh(flames);root.add(fire.mesh);
 const town=createTown(materials,share);root.add(town.mesh);await pause();
 const sky=createSeasideSky(paint.sky.brush),clouds=createClouds(paint.sky,software);root.add(...clouds.meshes);

 const here=new T.Vector3(),ahead=new T.Vector3(),middle=new T.Vector3(),rubs=foliage(items),touch=createTouch(uniforms.uBrush,{leaves:rubs,grassy:(x,z)=>underfoot(x,z)==='grass'});let past=1/30,stepped=null;
 const c=cos(CAR.yaw),s=sin(CAR.yaw),car=[-1.12,-.38,.38,1.1].map(k=>({x:CAR.x+k*s,z:CAR.z+k*c,radius:.78,low:true,top:groundHeight(CAR.x,CAR.z)+(abs(k)<.5?1.4:.85)}));
 const colliders=[...obstacles(items),...car,{x:LANTERN.x,z:LANTERN.z,radius:.42,top:1.3},{x:1.95,z:1.05,radius:.33,low:true,top:.66}];
 const points={arch:spot(0,1.5,0),inside:spot(0,-2.6,0),car:spot(CAR.x-1.75,CAR.z+1.1,atan2(1.75,-1.1)),barrier:spot(roadX(BARRIER-1.3),BARRIER-1.3,.16),view:spot(roadX(21),21,.1)};
 const passage=createPassage({at:{x:0,y:0,z:-1.02,yaw:0,half:ARCH.half,top:ARCH.top},to:'room'});
 return {front:{x:points.arch.x,z:points.arch.z+.6,yaw:0,fov:46,horizon:.5,feet:.84,size:.3},stones:createStones(items,models),points,colliders,dusk:(x,z)=>abs(x)<ARCH.half+.1?smooth(.5,-1.1,z):0,
  navigation:{minX:-10,maxX:14,minZ:-ARCH.deep,maxZ:BARRIER,obstacles:colliders,
   // Into the black only who said yes.
   inside:(x,z,r=.45)=>walkable(x,z,r)&&(passage.open||z>-.95+r),
   // The view keeps to the open side of the wall.
   room:(x,z)=>({minX:x-14,maxX:x+14,minZ:z<.6&&abs(x)<ARCH.half?z-14:max(z-14,.45),maxZ:z+14})},
  groundHeight:walkHeight,headroom:ceiling,solid,shelter:(x,z)=>z<.1&&abs(x)<1?1:0,dust:(x,z)=>DUST[underfoot(x,z)],
  interactions:[],interact:passage.interact,reach:passage.reach,isOpen:()=>false,passage,arrived:passage.arrived,meet:passage.meet,mouth:(who,target)=>who==='passage'?passage.mouth(target):0,play:(dt,robot)=>passage.step(robot),
  gloom:(x,z)=>abs(x)<ARCH.half+.1?smooth(.3,-2.2,z):0,game:null,sky,
  night:{
   look:{sky:.95,skyColor:'#6f8acb',ground:'#1b2740',sun:'#a9bfff',key:.95,fill:.12,rim:.6,exposure:1.2,fog:HAZE.night},tint:'#5c74b2',emissive:.3,
   lights:[{position:LAMP,color:'#ffb050',distance:6.5,intensity:(n,t)=>n*(5+.4*sin(t*7.3)*sin(t*3.1))}],
  },
  setNight(n){uniforms.uForestNight.value=n;sky.setNight(n);clouds.setNight(n);},
  setPixelScale(_,width,height){paint.setPixel(width,height);},
  view(camera){
   const eye=uniforms.cameraLocal.value.setFromMatrixPosition(camera.matrixWorld);root.worldToLocal(eye);
   if(veil.update(past,eye,here,{still:!uniforms.uForestTime.value}))planting.thinned();planting.update(camera);lawn.update(camera,root);sky.follow(camera);
  },
  tick(t){uniforms.uForestTime.value=t;sky.tick(t);fire.uniforms.uTime.value=t;},
  visit(position){here.copy(position);root.worldToLocal(here);const now=uniforms.uForestTime.value;past=stepped===null||now===0?1/30:min(.06,max(0,now-stepped));touch.visit(here,past,now===0);stepped=now;},
  rustle:touch.rustle,veiled:()=>veil.over,
  hearing(camera){root.worldToLocal(ahead.set(0,0,-1).applyMatrix4(camera.matrixWorld));root.worldToLocal(middle.setFromMatrixPosition(camera.matrixWorld));ahead.sub(middle);return {x:here.x,z:here.z,yaw:atan2(ahead.x,-ahead.z),leaves:rubs(here.x,here.z),cues:[],area:'lookout',dark:passage.far(here.x,here.z),candle:hypot(here.x-LANTERN.x,here.z-LANTERN.z)};},
  async prepare(renderer){await materials.upload(renderer);renderer.initTexture(plaster);await paint.upload(renderer);},
  dispose(){for(const mesh of [...made,black,fire.mesh]){mesh.geometry.dispose();mesh.material.dispose();}plaster.dispose();town.dispose();clouds.dispose();materials.dispose();paint.dispose();}};
}
