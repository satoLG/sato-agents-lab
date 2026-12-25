import * as T from '../vendor/three.module.min.js';
import {BOUNDS,COFFEE,COMPUTER,CRT,LIGHT_MAP,PADS,SEA,SEA_LEVEL_GLSL,SUN,SWIM,cameraBlock,cameraRoom,groundHeight,headroom,inHouse,plantSteps,seasideObstacles,shoreDistance,soilAt,walkHeight,walkable,waterDepth} from './seaside-layout.js';
import {LAYERS,loadForestMaterials} from './forest-materials.js';
import {forestModels} from './forest-models.js';
import {createPlanting,foliage} from './forest-planting.js';
import {createGrass} from './forest-grass.js';
import {createRipples} from './forest-water.js';
import {terrainSteps} from './scenic-terrain.js';
import {loadHouse} from './seaside-house.js';
import {underfoot} from './seaside-sound.js';
import {createSeaMaterial,seaGeometry,seaRocks} from './seaside-water.js';
import {HAZE,createSeasideSky} from './seaside-sky.js';
import {coffeeSteam,idleScreen,softPatch} from './old-computer.js';
import {inSlices,pause} from './in-slices.js';

// The house by the sea: a small cottage on a green hill, with a bed, a living
// room, a kitchen and the corner of the old computer; a veranda, a road that
// climbs to the carport, and stairs down to a cove where one can wade in.
// The map is seaside-layout.js; the models, the paintings and the traced light
// come from Blender (tools/blender/build_seaside.py). The hill is planted and
// painted with the forest's own plants, soils and grass, so that both belong
// to one world.
export {CRT,PADS,COFFEE} from './seaside-layout.js';

// The forest's materials, told about this place (see FOREST in
// forest-materials.js): sunlit meadow, sand, and a level that breathes.
const PLACE={name:'seaside',light:new URL('../textures/seaside/light.webp',import.meta.url).href,map:LIGHT_MAP,groundHeight,soilAt,sun:new T.Vector3(...SUN).normalize(),cell:.36,
 water:SEA_LEVEL_GLSL,
 // Pale sand throws back more of the light that plays under the water.
 web:.42,
 moss:.3,
 cave:'vec3 caveLight(vec3 p){return vec3(1.,1.,0.);}',
 meadow:`vec3 meadow(vec2 p){
 float a=.5+.5*sin(p.x*.31+1.7*sin(p.y*.23))*cos(p.y*.37-p.x*.12),b=.5+.5*sin(p.x*1.3+2.*sin(p.y*.9))*sin(p.y*1.1-p.x*.4);
 return mix(mix(vec3(.13,.31,.045),vec3(.23,.4,.06),a),vec3(.35,.45,.08),b*b*.45);
}`,
 // Sand: pale and warm, combed by the wind, with a few darker grains.
 base:(soil,layer)=>`{float w=max(0.,1.-vSoils.x-vSoils.y-vSoils.z-vSoils.w);if(w>.004){
  vec3 r=textureGrad(uRelief,vec3(uv*.5,${layer.earth}),dx*.5,dy*.5).xyz;float comb=.5+.5*sin(vForest.z*7.+2.2*sin(vForest.x*.9+vForest.z*.4)+r.z*1.6);
  w*=.3+r.z*.45;w*=w;sum+=w;colour+=w*mix(vec3(.62,.46,.26),vec3(.86,.72,.47),clamp(.25+.5*r.z+.3*comb,0.,1.));slope+=w*(r.xy*2.-1.)*.35;}}`,
};
// Finer where feet, waves and light need it.
export const TERRAIN={X0:-40,Z0:-36,X1:40,Z1:60,groundHeight,soilAt,
 detail(x,z,size){
  const reach=size*.75,shore=Math.abs(shoreDistance(x,z)),home=Math.hypot(Math.max(0,Math.abs(x)-10),Math.max(0,Math.abs(z-1)-12)),cove=Math.max(0,Math.hypot(x+13,z+16)-9);
  return Math.min(shore,cove)<.8+reach&&z<-8&&x<0?.25:Math.min(home,cove)<reach?.5:shore<3+reach||home<9+reach||cove<6+reach?1:z>30+reach||shore>12+reach&&shoreDistance(x,z)<0?4:2;
 },
 // The house stands on its own foundations.
 skip:(x,z,size)=>inHouse(x,z,-size*.75-.1)};

// In the forest the canopy hides the palms' dry stalks; against the sky they
// look like something left hanging there.
function without(geometry,layer){
 const {surface}=geometry.attributes,skip=LAYERS.indexOf(layer),kept=[],{array}=geometry.index;
 for(let i=0;i<array.length;i+=3)if(surface.getX(array[i])!==skip)kept.push(array[i],array[i+1],array[i+2]);
 geometry.setIndex(kept);return geometry;
}

const canvasMaterial=options=>{const material=new T.MeshBasicMaterial({fog:false,toneMapped:false,...options});material.userData.keepsLight=true;return material;};

const DUST={plank:'#ecdcc0',sand:'#eeddb4',grass:'#b9cc86',gravel:'#d3c2a2',glide:'#f2fbff'};
export async function createHomeSeaside(root,art){
 // Phones get smaller tiles and a shorter view; a browser that draws in
 // software (test runners) gets the light models only.
 const small=matchMedia('(pointer:coarse)').matches,software=!!art.software;
 const [materials,models,house]=await Promise.all([loadForestMaterials({small:small||software,software,place:PLACE}),forestModels(),loadHouse({small:small||software,software})]);
 const {uniforms}=materials,put=(name,geometry,material,order=0)=>{const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.userData.dynamic=true;mesh.renderOrder=order;root.add(mesh);return mesh;};
 put('seaside-terrain',await inSlices(terrainSteps(TERRAIN)),materials.ground);await pause();
 const items=await inSlices(plantSteps());await pause();
 const palm=models.get('jucara');if(palm)palm.solid=without(palm.solid,'stick');
 const planting=createPlanting(root,items,models,materials,{near:software?0:small?14:21,reach:software?.32:small?.8:1,
  // Trees and boulders draw the outline of the land from far away.
  beyond:item=>/^(rock|fig|jequitiba|jucara|cecropia)/.test(item.kind)&&item.size>.6?26:0,cover:()=>-1e9});
 const lawn=createGrass(materials,software?'software':small?'small':'full');root.add(...lawn.meshes);await pause();
 const ship=new T.Group();ship.name='seaside-ship';root.add(ship);
 for(const mesh of house.meshes)(mesh.name.startsWith('seaside-ship')?ship:root).add(mesh);
 put('seaside-sea',seaGeometry(seaRocks(items),software?{around:72,fine:22}:{}),createSeaMaterial(materials),1);await pause();
 const ripples=createRipples(materials,(x,z,y)=>shoreDistance(x,z)<.25&&Math.abs(x-SWIM.x)<12&&y<SEA+.3),sky=createSeasideSky(house.clouds);

 // The computer keeps what moves: its screen, the halo it throws by night and
 // the two big buttons. The names are the story game's (game-story.js).
 const idle=idleScreen(),crt=put('room-crt-screen',new T.PlaneGeometry(CRT.width,CRT.height),canvasMaterial({map:idle}));crt.position.set(CRT.x,CRT.y,CRT.z);
 const halo=put('room-crt-backlight',new T.PlaneGeometry(CRT.width*2.4,CRT.height*2.6),canvasMaterial({map:softPatch({inset:.27,blur:14,hole:[1/2.4,1/2.6]}),color:'#5d7bff',transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false}),3);
 halo.position.set(CRT.x,CRT.y,CRT.z+.03);halo.visible=false;
 const pads=[['red','#e0283a','#6a0812'],['blue','#2a62e8','#0c2470']].map(([side,color,emissive])=>{
  const pad=put(`room-button-${side}`,new T.CylinderGeometry(PADS.radius,PADS.radius*1.02,.07,28),new T.MeshLambertMaterial({color,emissive}));pad.position.set(PADS[side],PADS.y,PADS.z);pad.userData.rest=PADS.y;return pad;
 });
 const steam=coffeeSteam();for(const mesh of steam.meshes){mesh.position.set(COFFEE.x,COFFEE.y+.11,COFFEE.z);root.add(mesh);}

 // The ship crosses the bay in a quarter of an hour, and comes back. It takes
 // its place at once: through a portal the house is seen before its first tick.
 const sail=t=>{const way=t/290+.35;ship.position.set(Math.sin(way)*78+6,SEA-.15+.12*Math.sin(t*.5),-128);ship.rotation.set(.012*Math.sin(t*.7),Math.cos(way)>0?Math.PI:0,.014*Math.sin(t*.45));};
 sail(0);

 const here=new T.Vector3(),ahead=new T.Vector3(),middle=new T.Vector3(),rubs=foliage(items);let close=false;
 const indoors=new T.Vector3(.2,2.3,.8);
 return {navigation:{...BOUNDS,obstacles:seasideObstacles(items),inside:walkable,room:cameraRoom,block:cameraBlock},groundHeight:walkHeight,waterDepth,headroom,dust:(x,z)=>DUST[underfoot(x,z)],
  interactions:[{id:'story',position:new T.Vector3(COMPUTER.x,COMPUTER.y,COMPUTER.z),radius:2.05}],game:'story',sky,
  // Night: a clear one, with the moon over the sea and the lamps lit. The two
  // lights are for the robot; the house has its own in the light maps.
  night:{
   look:{sky:.95,skyColor:'#6f8acb',ground:'#1b2740',sun:'#a9bfff',key:.95,fill:.12,rim:.6,exposure:1.2,fog:HAZE.night},
   tint:'#5c74b2',emissive:.3,
   lights:[
    {position:indoors,color:'#ffb868',distance:11,intensity:n=>n*10},
    {position:new T.Vector3(CRT.x,CRT.y,CRT.z+.4),color:'#7c88ff',distance:4.5,intensity:(n,t)=>n*(1.8+.2*Math.sin(t*9)+.12*Math.sin(t*23))},
   ],
  },
  setNight(n){uniforms.uForestNight.value=n;sky.setNight(n);halo.material.opacity=.5*n;halo.visible=n>.005;steam.meshes[0].material.opacity=.6-.25*n;},
  setPixelScale(_,width,height){house.setPixel(width,height);},
  // While the robot is close the buttons breathe and the cursor blinks faster.
  highlight(id){close=id==='story';},
  view(camera){planting.update(camera);lawn.update(camera,root);uniforms.cameraLocal.value.setFromMatrixPosition(camera.matrixWorld);root.worldToLocal(uniforms.cameraLocal.value);},
  tick(t){
   uniforms.uForestTime.value=t;sky.tick(t);steam.tick(t);
   if(crt.material.map===idle)idle.userData.paint(Math.floor(t*(close?4:2))%2===0,close);for(const pad of pads)pad.material.emissiveIntensity=close?1.6+Math.sin(t*3)*.6:1;
   sail(t);
  },
  // Where the robot is: it stirs the water it floats over.
  visit(position){here.copy(position);root.worldToLocal(here);ripples.visit(here,uniforms.uForestTime.value);},
  // What there is to hear (seaside-sound.js): the robot's place, which way the
  // camera looks and how much foliage is against the robot.
  hearing(camera){root.worldToLocal(ahead.set(0,0,-1).applyMatrix4(camera.matrixWorld));root.worldToLocal(middle.setFromMatrixPosition(camera.matrixWorld));ahead.sub(middle);return {x:here.x,z:here.z,yaw:Math.atan2(ahead.x,-ahead.z),leaves:rubs(here.x,here.z)};},
  async prepare(renderer){await materials.upload(renderer);await house.upload(renderer);},dispose(){materials.dispose();house.dispose();}};
}
