import * as T from '../vendor/three.module.min.js';
import {ARCHERY,BOUNDS,CAMPFIRE,CAVE,SHELTER,SKYLIGHT,STUMP_AT,cameraRoom,caveHeight,creekLevel,FALLS,forestObstacles,groundHeight,headroom,openGround,plantSteps,shoreDistance,soilAt,walkHeight,walkable,waterDepth} from './forest-layout.js';
import {SHAFT,loadForestMaterials} from './forest-materials.js';
import {forestModels} from './forest-models.js';
import {terrainSteps} from './scenic-terrain.js';
import {createWaterline} from './waterline.js';
import {createStones} from './scene-solid.js';
import {POOL_LEVEL,createCreekMaterial,createFallsMaterial,createRipples,createSpray,creekGeometry,fallsGeometry} from './forest-water.js';
import {createFire} from './forest-fire.js';
import {underfoot} from './forest-sound.js';
import {createPlanting,foliage} from './forest-planting.js';
import {createGrass} from './forest-grass.js';
import {inSlices,pause,whole} from './in-slices.js';

// The forest: a clearing with a lean-to and a campfire, closed in by Atlantic
// forest, and a trail that follows a clear creek, over stepping stones, to a
// waterfall with a ruin in the cave behind it. The map is forest-layout.js; models, textures and the baked
// light come from Blender (tools/blender/build_forest.py).
export {ARCHERY};
// The archery range waits: the stump and the bow stay as scenery and the game
// (game-archery.js) is not offered. True brings it back.
export const RANGE_OPEN=false;

// The ground is finer where feet, water and light need the detail; the slope
// behind the falls opens where the cave goes in.
const TERRAIN={X0:-32,Z0:-62,X1:36,Z1:30,groundHeight,soilAt,
 detail(x,z,size){
  const shore=Math.abs(shoreDistance(x,z)),open=-openGround(x,z),reach=size*.75;
  if(z<-36&&z>-47&&Math.abs(x-2)<10)return .5;
  return shore<1.5+reach?.25:open<.6+reach?.5:open<10+reach||shore<5+reach?1:open<13+reach?2:4;
 },
 skip:(x,z,size)=>overCave(x,z)&&Math.min(groundHeight(x,z),groundHeight(x,z+size/2))<CAVE.floor+4.6};
// What a step kicks up: dry leaves, blades, grit, spray.
const DUST={litter:'#c2a27c',grass:'#b4c983',gravel:'#cfc4ae',glide:'#f2fbff'};
export const createForestTerrain=()=>whole(terrainSteps(TERRAIN));
// The passage behind the falls, where the hill's own slope would fill it.
export const overCave=(x,z)=>z<-43&&z>-46.6&&Math.abs(x-CAVE.x)<(z<-43.8?3.3:2.1);

// Slanting bars of light where the canopy opens: over the clearing, along
// the creek and by the falls. By day only.
const SUNBEAMS=[[-4.6,-3.4,1.5,8],[4.2,-7.4,1.1,8],[-1.4,-7.6,.8,7],[2.4,-13.6,1,7],[-1.6,-21,1.3,8],[2.4,-27,.9,7],[5.4,-35,1.4,9],[.4,-37.6,1.6,9],[-7,3.6,1.3,8]];
const seenFrom=new T.Vector3();
const CAVE_BEAM=[[SHAFT.x,SHAFT.z,.8,4.6,SHAFT.y,2.1]];
function createSunbeams({uniforms},spots,order){
 const geometry=new T.InstancedBufferGeometry(),foot=new Float32Array(spots.length*4),height=new Float32Array(spots.length*2);
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));geometry.setIndex([0,1,2,0,2,3]);
 spots.forEach(([x,z,w,h,y=groundHeight(x,z)-.1,strength=1],i)=>{foot.set([x,y,z,w],i*4);height.set([h,strength],i*2);});
 geometry.setAttribute('foot',new T.InstancedBufferAttribute(foot,4));geometry.setAttribute('high',new T.InstancedBufferAttribute(height,2));geometry.instanceCount=spots.length;geometry.boundingSphere=new T.Sphere(new T.Vector3(0,3,-16),34);
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,fog:false});
 material.userData.keepsLight=true;material.userData.staysWhole=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`attribute vec4 foot;attribute vec2 high;uniform vec3 uSun,cameraLocal;varying vec2 vBeam;varying float vSeed,vNear,vStrength;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`
   vBeam=uv;vSeed=foot.x*3.7+foot.z;vStrength=high.y;vec3 axis=uSun*(high.x/uSun.y),middle=foot.xyz+axis*.4;
   vec3 side=normalize(cross(axis,cameraLocal-middle));vNear=distance(cameraLocal,middle);
   vec3 transformed=foot.xyz+axis*position.y+side*position.x*foot.w;`);
  shader.fragmentShader=`uniform float uForestNight,uForestTime;varying vec2 vBeam;varying float vSeed,vNear,vStrength;\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   float x=vBeam.x*2.-1.,rays=.55+.25*sin(vBeam.x*17.+vSeed+uForestTime*.21)+.2*sin(vBeam.x*41.-uForestTime*.13+vSeed*2.);
   float a=pow(1.-x*x,2.)*rays*smoothstep(0.,.12,vBeam.y)*smoothstep(1.,.45,vBeam.y)*smoothstep(2.,6.,vNear*(1.+step(1.5,vStrength)))*smoothstep(34.,18.,vNear)*vStrength;
   diffuseColor=vec4(vec3(1.,.95,.76)*a*.055*(1.-uForestNight),1.);`);
 };
 material.customProgramCacheKey=()=>'forest-sunbeams-v2';
 const mesh=new T.Mesh(geometry,material);mesh.name='forest-sunbeams';mesh.userData.dynamic=true;mesh.renderOrder=order;return mesh;
}

export async function createHomeForest(root,art){
 // Phones get smaller tiles and a shorter view; a browser that draws in
 // software (test runners) gets the light models only.
 const small=matchMedia('(pointer:coarse)').matches,software=!!art.software;
 const [materials,models]=await Promise.all([loadForestMaterials({small:small||software,software}),forestModels()]);
 const {uniforms}=materials;
 const put=(name,geometry,material,order=0)=>{const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.userData.dynamic=true;mesh.renderOrder=order;root.add(mesh);return mesh;};
 put('forest-terrain',await inSlices(terrainSteps(TERRAIN)),materials.ground);await pause();
 const items=await inSlices(plantSteps());await pause();
 const planting=createPlanting(root,items,models,materials,{light:software,reach:software?.32:1.3});
 const lawn=createGrass(materials,software?'software':small?'small':'full');root.add(...lawn.meshes);
 await pause();
 // The camp and the wall of the falls stand once each. The shaders work in
 // the scenario's own space, so their places are baked into the geometry.
 for(const [name,at] of [['shelter',SHELTER],['campfire',CAMPFIRE],['stump',STUMP_AT],['cliff',null],['cave',null],['temple',null]])for(const [surface,geometry] of Object.entries(models.get(name)||{})){
  if(at)geometry.copy(geometry.clone()).applyMatrix4(new T.Matrix4().makeRotationY(at.yaw||0).setPosition(at.x,groundHeight(at.x,at.z),at.z));
  put(`forest-${name}-${surface}`,geometry,materials[surface]);
 }
 await pause();
 // The outline of every stone that breaks the surface, for the foam around it.
 const line=await createWaterline(items.filter(p=>/^rock|^stone/.test(p.kind)&&shoreDistance(p.x,p.z)<1.4),models,{minX:-8,minZ:-44,width:26,depth:64,cell:software?.2:.08,levels:p=>[creekLevel(p.z),creekLevel(p.z)]});await pause();
 put('forest-river',creekGeometry(software?{rows:200,across:8}:{}),createCreekMaterial(materials,line),1);
 const falls=models.get('falls')?.water;if(falls){
  // Seen from the cave, the water comes before everything that glows outside.
  const curtain=put('forest-falls',fallsGeometry(falls),createFallsMaterial(materials),2);
  curtain.onBeforeRender=(_,__,camera)=>{curtain.renderOrder=curtain.worldToLocal(seenFrom.setFromMatrixPosition(camera.matrixWorld)).z<FALLS.z-1?7:2;};
 }
 await pause();
 root.add(createSpray(materials,POOL_LEVEL,small||software),createSunbeams(materials,SUNBEAMS,6),createSunbeams(materials,CAVE_BEAM,1.5));
 const ripples=createRipples(materials);
 // Daylight at the top of the cave's shaft, and the water in the altar's bowl.
 const glow=(name,radius,color,x,y,z)=>{const finish=new T.MeshBasicMaterial({color,fog:false});const disc=put(name,new T.CircleGeometry(radius,20),finish);disc.rotation.x=name==='cave-sky'?Math.PI/2:-Math.PI/2;disc.position.set(x,y,z);return disc;};
 glow('cave-sky',1.1,'#d9f2ee',SKYLIGHT[0],CAVE.floor+caveHeight(SKYLIGHT[1])+1.25,SKYLIGHT[1]);
 const bowl=glow('temple-bowl',.29,'#5fd3c4',CAVE.x,CAVE.floor+CAVE.step+.77,-49.72);bowl.material.userData.keepsLight=true;
 // The survivor's bow leans on the stump. One name for the whole of it, so
 // that the game can take it away in the robot's hand.
 const stumpY=groundHeight(STUMP_AT.x,STUMP_AT.z),bowRest=new T.Group();bowRest.name='archery-bow-rest';root.add(bowRest);
 for(const [surface,geometry] of Object.entries(models.get('bow')||{})){const bow=geometry.clone().applyMatrix4(new T.Matrix4().makeTranslation(STUMP_AT.x,stumpY,STUMP_AT.z));bowRest.add(put(`forest-bow-${surface}`,bow,materials[surface]));}
 const fire=createFire(),fireY=groundHeight(CAMPFIRE.x,CAMPFIRE.z);fire.group.position.set(CAMPFIRE.x,fireY,CAMPFIRE.z);root.add(fire.group);
 const FIRE=new T.Vector3(CAMPFIRE.x,fireY+.75,CAMPFIRE.z);
 const here=new T.Vector3(),ahead=new T.Vector3(),middle=new T.Vector3(),rubs=foliage(items);
 return {stones:createStones(items,models),navigation:{...BOUNDS,obstacles:forestObstacles(items,{range:RANGE_OPEN}),inside:walkable,room:cameraRoom},groundHeight:walkHeight,waterDepth,headroom,dust:(x,z)=>DUST[underfoot(x,z)],
  interactions:RANGE_OPEN?[{id:'archery',position:new T.Vector3(STUMP_AT.x,stumpY+.5,STUMP_AT.z),radius:1.9}]:[],game:RANGE_OPEN?'archery':null,
  // Night: moonlit blue, the sky deepens and the campfire lights the clearing.
  night:{
   look:{sky:.95,skyColor:'#5f7cb4',ground:'#16241f',sun:'#9ab4ff',key:1.15,fill:.12,rim:.6,exposure:1.15,fog:'#12242f'},
   tint:'#6f8bc0',emissive:.2,sky:'#1d3346',
   glow:{position:FIRE,color:'#ffb070',range:12},
   lights:[{position:FIRE,color:'#ff8a3a',distance:17,intensity:(n,t)=>(3+15*n)*(1+.12*Math.sin(t*13)+.09*Math.sin(t*7.3+1)+.05*Math.sin(t*23))}],
  },
  setNight(n){uniforms.uForestNight.value=n;fire.setNight(n);},
  // Before every draw: which plants this camera sees, from where it stands.
  view(camera){planting.update(camera);lawn.update(camera,root);uniforms.cameraLocal.value.setFromMatrixPosition(camera.matrixWorld);root.worldToLocal(uniforms.cameraLocal.value);},
  tick(t){uniforms.uForestTime.value=t;fire.tick(t);},
  // Where the robot is: it stirs the water it floats over.
  visit(position){here.copy(position);root.worldToLocal(here);ripples.visit(here,uniforms.uForestTime.value);},
  // What there is to hear (forest-sound.js): the robot's place, which way the
  // camera looks and how much foliage is against the robot.
  hearing(camera){root.worldToLocal(ahead.set(0,0,-1).applyMatrix4(camera.matrixWorld));root.worldToLocal(middle.setFromMatrixPosition(camera.matrixWorld));ahead.sub(middle);return {x:here.x,z:here.z,yaw:Math.atan2(ahead.x,-ahead.z),leaves:rubs(here.x,here.z)};},prepare:materials.upload,dispose(){line.map.dispose();materials.dispose();}};
}
