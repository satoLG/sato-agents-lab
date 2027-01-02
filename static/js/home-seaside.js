import * as T from '../vendor/three.module.min.js';
import {HOUSE,BOUNDS,COURT,COFFEE,COMPUTER,CRT,LIGHT_MAP,FRONT,MEADOW,PADS,ROAD,SEA,SEA_LEVEL_GLSL,SUN,TUNNEL,TRAIL,inTunnel,courtDistance,CUTAWAY,DOORLEAF,groundHeight,inHouse,plantSteps,seasideObstacles,shoreDistance,soilAt,waterDepth,waterLevel,DRAUGHT} from './seaside-layout.js';
import {LAYERS,loadForestMaterials} from './forest-materials.js';
import {forestModels} from './forest-models.js';
import {createPlanting,foliage} from './forest-planting.js';
import {createTouch} from './foliage-touch.js';
import {createVeil} from './leaf-veil.js';
import {createGrass} from './forest-grass.js';
import {TREES,covered,treeModels,tuftTexture} from './seaside-trees.js';
import {createRipples} from './forest-water.js';
import {terrainSteps} from './scenic-terrain.js';
import {loadHouse} from './seaside-house.js';
import {thingsFor} from './props-casa.js';
import {createCourt} from './quadra-volei.js';
import {createSanctuary} from './santuario.js';
import {createTunnel} from './home-tunnel.js';
import {createKid} from './npc-crianca.js';
import {indoors as shelter,underfoot} from './seaside-sound.js';
import {SWELL,HEART,createSeaMaterial,seaGeometry} from './seaside-water.js';
import {createFoam} from './seaside-foam.js';
import {createGrain} from './sea-stir.js';
import {bedMesh,createDeep} from './seaside-deep.js';
import {createReef,reefSteps} from './seaside-reef.js';
import {createFish} from './seaside-fish.js';
import {FAR,SEA_AIR,THROUGH} from './sea-air.js';
import {SEA_NET,createSeaLight,sunOnBedSteps} from './sea-light.js';
import {createWaterline} from './waterline.js';
import {TERRAIN_X,TERRAIN_Z,createRange} from './coast-range.js';
import {PAINT} from './coast-paint.js';
import {coastDistance} from './coast-map.js';
import {HAZE,createSeasideSky} from './seaside-sky.js';
import {createClouds} from './seaside-clouds.js';
import {createBlossoms} from './seaside-blossoms.js';
import {createDaisies} from './seaside-daisies.js';
import {coffeeSteam,idleScreen} from './old-computer.js';
import {glassGeometry,glassMaterial} from './crt-glass.js';
import {inSlices,pause} from './in-slices.js';
import {createStones,solidSteps} from './scene-solid.js';
import {createProps} from './home-props.js';
import {createThings} from './home-things.js';
import {createVolley} from './home-volley.js';
import {COURT_SIZE} from './volley.js';
import {sceneNight} from './scene-night.js';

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
 tufts:tuftTexture,
 roofed:`return step(${HOUSE.x0.toFixed(2)},p.x)*step(p.x,${HOUSE.x1.toFixed(2)})*step(${HOUSE.z0.toFixed(2)},p.z)*step(p.z,${HOUSE.z1.toFixed(2)})*step(-.3,p.y)*step(p.y,${HOUSE.ridge.toFixed(2)});`,
 open:true,cliffs:true,
 // The light under the water comes through its real waves (sea-light.js).
 net:SEA_NET,veils:true,absorbs:'1.2,.3,.13',
 moss:.3,
 cave:'vec3 caveLight(vec3 p){return vec3(1.,1.,0.);}',
 // The headland is painted after a picture (MEADOW): softer greens laid on in
 // broad strokes that run along the slope, blue in the hollows, yellow on top.
 meadow:`float inPainting(vec2 p){return smoothstep(${(MEADOW.top+4).toFixed(1)},${(MEADOW.top-1).toFixed(1)},distance(p,vec2(${MEADOW.x.toFixed(1)},${MEADOW.z.toFixed(1)})))+smoothstep(7.5,4.,distance(p,vec2(${(MEADOW.eye.x+1.5).toFixed(1)},${(MEADOW.eye.z-1).toFixed(1)})));}
// The lawn grows in cushions, a stride wide each: 0 between them, 1 on top.
float cushion(vec2 p){vec2 q=p*1.15+.35*sin(p.yx*2.1);return .5+.5*sin(q.x*2.3+1.3*sin(q.y*1.1))*sin(q.y*2.1+1.1*sin(q.x*1.3));}
vec3 meadow(vec2 p){
 float a=.5+.5*sin(p.x*.31+1.7*sin(p.y*.23))*cos(p.y*.37-p.x*.12),b=.5+.5*sin(p.x*1.3+2.*sin(p.y*.9))*sin(p.y*1.1-p.x*.4);
 float patch_=smoothstep(.3,.75,a+.22*(b-.5));vec3 wild=mix(mix(vec3(.1,.27,.035),vec3(.2,.39,.045),patch_),vec3(.34,.48,.06),smoothstep(.45,1.,b)*.5);float soft=cushion(p),on=min(1.,inPainting(p));wild*=mix(vec3(.8,.87,.84),vec3(1.14,1.1,1.04),soft*soft*(3.-2.*soft));if(on<=0.)return wild;
 vec2 q=mat2(.78,.62,-.62,.78)*p;q.x+=.5*sin(q.y*1.9);float broad=.5+.5*sin(q.x*.34+1.3*sin(q.y*.5+1.))*sin(q.y*.62+.4*sin(q.x*.7)),dash=.5+.5*sin(q.y*5.2+2.4*sin(q.x*.9)+1.3*sin(q.x*2.7+q.y))*sin(q.x*1.6+1.4*sin(q.y*2.3)),fleck=.5+.5*sin(q.y*17.+3.*sin(q.x*3.1))*sin(q.x*6.3+2.*sin(q.y*5.));
 // Deepest at the right hand of who looks at the picture, as it is there.
 float light=.2+.5*broad+.26*(dash-.5)+.32*(fleck-.5)-.4*smoothstep(8.5,2.,distance(p,vec2(17.4,42.4))+1.6*(dash-.5));
 vec3 tone=mix(vec3(.052,.185,.055),vec3(.125,.285,.05),smoothstep(-.18,.52,light));tone=mix(tone,vec3(.25,.4,.075),smoothstep(.42,.95,light));
 return mix(wild,tone,on);
}`,
 // There the grass is short and fine, as a brush would have it.
 // Elsewhere it grows in cushions: round tufts a stride wide, full in the
 // middle and low between them, of many fine blades.
 blades:`{float on=min(1.,inPainting(stand));float full=cushion(stand);
  tall*=mix(.55+1.05*full*full,.58,on);wide*=mix(position.z>.5?.82:1.15,.5,on);}`,
 // Deep at the foot, pale and a little golden at the tip.
 tips:'mix(vec3(.9,.92,.9),vec3(1.42,1.3,1.12),vTip*vTip)',
 // The road: worn concrete the colour of warm stone, paler where the wheels go,
 // laid in slabs, with earth and grass eating into its edges. vLane: how far its
 // middle is and how far along it one stands, in metres (TERRAIN's `lane`).
 paint:`{float d=vLane.x+.07*sin(vForest.x*3.1+1.7*sin(vForest.z*2.3))+.05*sin(vForest.z*7.7-vForest.x*5.1),on=smoothstep(1.86,1.74,d);if(on>0.){
  vec3 r=textureGrad(uRelief,vec3(uv*.42,8.),dx*.42,dy*.42).xyz;float far=smoothstep(.02,.12,max(length(dx),length(dy)));
  float blot=.5+.5*sin(vForest.x*.8+2.*sin(vForest.z*.55))*sin(vForest.z*.7-vForest.x*.3),wheel=exp(-pow((abs(d)-.82)/.3,2.));
  vec3 slab=mix(vec3(.43,.355,.255),vec3(.55,.465,.35),blot)*(.86+.26*r.z)*(1.+.13*wheel);
  slab*=1.-.32*smoothstep(1.3,1.8,d)*(.5+r.z);float moss=smoothstep(.0,.12,d-1.5-.9*(r.z-.5)-.22*sin(vForest.x*5.3+2.*sin(vForest.z*4.1)));slab=mix(slab,meadow(vForest.xz)*.85,moss*.55*(1.-far));
  float seam=smoothstep(.045,.015,abs(fract(vLane.y/3.4)-.5)*3.4)*(1.-far);slab*=1.-.34*seam;
  diffuseColor.rgb=mix(diffuseColor.rgb,slab,on);slope=mix(slope,(r.xy*2.-1.)*.22,on);}}`,
 // Far off the ground is painted as the mountains are (coast-paint.js), and all
 // that stands on it is seen through the same air: the two meet without a line.
 air:PAINT,
 stone:'stoneTone(beds(vForest))*vec3(1.06,1.02,.95)*(.72+2.1*dot(c,vec3(.3,.6,.1)))',
 distance:`{float away=length(cameraLocal-vForest),rim=min(${TERRAIN_X.toFixed(1)}-abs(vForest.x),${TERRAIN_Z.toFixed(1)}-vForest.z),far=max(smoothstep(24.,56.,away),smoothstep(9.,1.,rim))*smoothstep(.02,-.12,depth)*smoothstep(1.75,2.5,vLane.x);
  if(far>0.)outgoingLight=mix(outgoingLight,landTone(vForest,inverseTransformDirection(normalize(vNormal),viewMatrix),vSoils.w,max(0.,1.-vSoils.x-vSoils.y-vSoils.z-vSoils.w),away,1.-uForestNight),far);}`,
 // Sand: pale and warm, combed by the wind, with a few darker grains.
 base:(soil,layer)=>`{float w=max(0.,1.-vSoils.x-vSoils.y-vSoils.z-vSoils.w);if(w>.004){
  vec3 r=textureGrad(uRelief,vec3(uv*.5,${layer.earth}),dx*.5,dy*.5).xyz;float comb=.5+.5*sin(vForest.z*7.+2.2*sin(vForest.x*.9+vForest.z*.4)+r.z*1.6);
  w*=.3+r.z*.45;w*=w;sum+=w;colour+=w*mix(vec3(.62,.46,.26),vec3(.86,.72,.47),clamp(.25+.5*r.z+.3*comb,0.,1.));slope+=w*(r.xy*2.-1.)*.35;}}`,
};
// Finer where feet, waves and light need it.
export const TERRAIN={X0:-TERRAIN_X,Z0:-36,X1:TERRAIN_X,Z1:TERRAIN_Z,groundHeight,soilAt,
 detail(x,z,size){
  const reach=size*.75,shore=Math.abs(shoreDistance(x,z)),home=Math.hypot(Math.max(0,Math.abs(x)-10),Math.max(0,Math.abs(z-1)-12)),cove=Math.max(0,Math.hypot(x+13,z+16)-9);
  // The road is painted on it, and where one can walk it follows every bump.
  const road=z>1&&z<TUNNEL.z+4?ROAD.near(x,z).d:99,mouth=Math.hypot(x-TUNNEL.x,z-TUNNEL.z-1);if(mouth<6+reach)return .5;if(road<2.6+reach||courtDistance(x,z)<3+reach||TRAIL.near(x,z).d<1.6+reach)return .5;
  const out=coastDistance(x,z);if(out>-3-reach&&Math.min(TERRAIN_X-Math.abs(x),TERRAIN_Z-z)<4+reach)return x<0&&out>14-reach&&out<36+reach?.5:1; // where coast-range.js goes on, finer where its road is cut into the slope
  if(x>MEADOW.x-4&&Math.abs(Math.hypot(x-MEADOW.x,z-MEADOW.z)-MEADOW.shore+2.5)<3.5+reach)return .5;
  if(z>8&&shoreDistance(x,z)>-1-reach&&out<5+reach)return 1;if(z>40&&out>=5)return 4;
  return Math.min(shore,cove)<.8+reach&&z<-8&&x<0?.25:Math.min(home,cove)<reach?.5:shore<3+reach||home<9+reach||cove<6+reach?1:z>30+reach||shore>12+reach&&shoreDistance(x,z)<0?4:2;
 },
 // Without a sign: two corners on different sides would have a road between them.
 lane(x,z){const {d,s}=ROAD.near(x,z);return [z>.5&&z<TUNNEL.z+1.4?d:Math.max(d,9),s];},
 // The house stands on its own foundations, and the tunnel is open.
 skip:(x,z,size)=>inHouse(x,z,-size*.75-.1)||inTunnel(x,z,.2)};

// In the forest the canopy hides the palms' dry stalks; against the sky they
// look like something left hanging there.
function without(geometry,layer){
 const {surface}=geometry.attributes,skip=LAYERS.indexOf(layer),kept=[],{array}=geometry.index;
 for(let i=0;i<array.length;i+=3)if(surface.getX(array[i])!==skip)kept.push(array[i],array[i+1],array[i+2]);
 geometry.setIndex(kept);return geometry;
}

const canvasMaterial=options=>{const material=new T.MeshBasicMaterial({fog:false,toneMapped:false,...options});material.userData.keepsLight=true;return material;};

// The house and its garden, where the camera must mind what stands about.
const SOLID={minX:-11.5,maxX:11.5,minZ:-7,maxZ:13,minY:-1.6,maxY:3.6};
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
 // Painted trees and bushes of its own, in the forest's places.
 for(const [kind,parts] of treeModels(software?.45:small?.75:1)){models.set(kind,parts);models.delete(`${kind}-far`);}
 const masses=Object.fromEntries(Object.keys(TREES).map(kind=>[kind,covered(kind)]));
 if(palm?.leaves){palm.leaves.computeBoundingBox();const {min,max}=palm.leaves.boundingBox;masses.jucara=[[(min.x+max.x)/2,(min.y+max.y)/2,(min.z+max.z)/2,(max.x-min.x+max.z-min.z)*.2,(max.y-min.y)*.42]];}
 const veil=createVeil(items,masses);
 const planting=createPlanting(root,items,models,materials,{light:software,veil,reach:software?.32:3,
  // Trees and boulders draw the outline of the land from far away.
  beyond:item=>/^(rock|fig|jequitiba|jucara|cecropia)/.test(item.kind)&&item.size>.6?26:0,cover:()=>-1e9});
 const lawn=createGrass(materials,software?'software':small?'small':'full',{tuft:software?1:3});root.add(...lawn.meshes);await pause();
 const ship=new T.Group();ship.name='seaside-ship';root.add(ship);
 for(const mesh of house.meshes)(mesh.name.startsWith('seaside-ship')?ship:root).add(mesh);
 // What can be touched: doors, curtains, the mailbox, the washing.
 const props=createProps(root,house,{night:sceneNight.uNight,small,software});await pause();
 const solid=await inSlices(solidSteps(house.meshes.filter(mesh=>!mesh.name.startsWith('seaside-ship')).map(mesh=>{mesh.updateMatrix();return mesh;}),{box:SOLID}));await pause();
 const line=await createWaterline(items.filter(p=>p.kind.startsWith('rock')&&shoreDistance(p.x,p.z)<1.2),models,{minX:-28,minZ:-31,width:70,depth:86,cell:software?.2:.08,levels:()=>[SEA-SWELL,SEA+SWELL]});await pause();
 const foam=createFoam(materials,{share:software?.3:small?.65:1,small,software}),grain=await createGrain({small:software});
 foam.waves.uSeaAt.value.set(HEART.x,HEART.z);
 const sunlight=createSeaLight(materials,foam.waves,await inSlices(sunOnBedSteps()),[LIGHT_MAP.minX,LIGHT_MAP.minZ,LIGHT_MAP.width,LIGHT_MAP.depth],{small,software});
 const sea=put('seaside-sea',seaGeometry(software?{around:72,fine:22}:{}),createSeaMaterial(materials,line,foam.waves,grain),1);sea.frustumCulled=false;root.add(...foam.meshes);await pause();
 // What is under it: seaside-deep.js, -reef.js and -fish.js.
 const life=await inSlices(reefSteps(software?.3:small?.6:1));await pause();
 const deep=createDeep(materials,foam.waves,sea.geometry,{squares:await inSlices(bedMesh(small||software)),material:materials.ground},{small,software}),reef=createReef(materials,life),fish=createFish(materials,life.rocks,{share:software?.3:small?.6:1,splash:foam.splash});
 root.add(...deep.meshes,...reef.meshes,...fish.meshes);await pause();
 const range=createRange(materials,software?'software':small?'small':'full');root.add(...range.meshes);await pause();
 const ripples=createRipples(materials,(x,z,y)=>shoreDistance(x,z)<.25&&y<SEA+.3&&y>SEA-1),sky=createSeasideSky(house.sky.brush),clouds=createClouds(house.sky,software);root.add(...clouds.meshes);
 const daisies=createDaisies(materials,software?.3:small?.6:1);root.add(daisies.mesh);const blossoms=createBlossoms(materials,items,software?.5:1);root.add(blossoms.mesh);
 // What is played with (ADR 0060): the court on the side beach, the boy who
 // waits there (home-volley.js) and what lies inside the mountain.
 const still=()=>!uniforms.uForestTime.value,court=createCourt(house),kid=createKid(art,{reduced:still}),sanctuary=createSanctuary(house,{reduced:still});
 root.add(court.root,sanctuary.root,sanctuary.doors);

 // The computer keeps what moves: its screen and the two big buttons. By night
 // its light falls on the robot and the buttons (`night.lights`); nothing glows
 // in front of the glass, or it would show round the edge of the screen. The names are the story game's (game-story.js).
 const idle=idleScreen(),crt=put('room-crt-screen',glassGeometry(CRT.width,CRT.height,.02),glassMaterial(idle));crt.position.set(CRT.x,CRT.y,CRT.z);
 const pads=[['red','#e0283a','#6a0812'],['blue','#2a62e8','#0c2470']].map(([side,color,emissive])=>{
  const pad=put(`room-button-${side}`,new T.CylinderGeometry(PADS.radius,PADS.radius*1.02,.07,28),new T.MeshLambertMaterial({color,emissive}));pad.position.set(PADS[side],PADS.y,PADS.z);pad.userData.rest=PADS.y;return pad;
 });
 const steam=coffeeSteam();for(const mesh of steam.meshes){mesh.position.set(COFFEE.x,COFFEE.y+.11,COFFEE.z);root.add(mesh);}

 // The ship crosses the bay in a quarter of an hour, and comes back. It takes
 // its place at once: through a portal the house is seen before its first tick.
 const sail=t=>{const way=t/290+.35;ship.position.set(Math.sin(way)*78+6,SEA-.15+.12*Math.sin(t*.5),-128);ship.rotation.set(.012*Math.sin(t*.7),Math.cos(way)>0?Math.PI:0,.014*Math.sin(t*.45));};
 sail(0);

 const here=new T.Vector3(),ahead=new T.Vector3(),middle=new T.Vector3(),rubs=foliage(items),touch=createTouch(uniforms.uBrush,{leaves:rubs,grassy:(x,z)=>underfoot(x,z)==='grass'});let close=false,past=1/30;
 // While the camera is below the surface, what stands above it rests.
 const submerged={on:false,haze:SEA_AIR.haze*.8,color:new T.Color()},seaDay=new T.Color(SEA_AIR.colour),seaNight=new T.Color(SEA_AIR.night),below=new Set([...deep.meshes,...reef.meshes,...fish.meshes,...foam.meshes]);let sailing=false,ashore=null,painter=null;const facing=new T.Vector3();
 const dive=on=>{
  submerged.on=on;sea.visible=!on;
  if(on){ashore=root.children.filter(o=>o.isMesh&&!below.has(o)&&o.name!=='seaside-terrain'&&!o.name.startsWith('solid')&&o.layers.mask!==0);for(const o of ashore)o.layers.mask=0;}
  else{for(const o of ashore||[])o.layers.mask=1;ashore=null;}
 };
 const indoors=new T.Vector3(.2,2.3,.8);let stepped=null;
 // What can be carried about, and bumped into (home-things.js).
 let stage=null;const move=(kind,detail)=>stage?.move?.(kind,detail);
 const volley=createVolley(root,{court,kid},{move}),tunnel=createTunnel(sanctuary,{move,drop:()=>things.drop()}),obstacles=[...seasideObstacles(items),...life.obstacles,...props.obstacles,volley.obstacle,...court.colliders,...tunnel.obstacles];
 const things=createThings(root,thingsFor(house,{roofed:PLACE.roofed}),{obstacles:[...obstacles,{...DOORLEAF,shut:()=>Math.abs(props.leaf.state.angle)<.35}],floor:tunnel.floor,ceiling:tunnel.headroom,water:(x,z)=>waterDepth(x,z)>.05?waterLevel(x,z,uniforms.uForestTime.value):null,move});
 // By night the lamp of the house; in the hall, the candle nearest to the robot.
 const lamp={position:indoors,color:'#ffb868',distance:11,intensity:n=>n*10},flame=new T.Vector3();let candle=null;
 const byCandle={position:flame,color:'#ffb050',distance:5.5,intensity:(n,t)=>candle?candle.power*(2.6+.16*Math.sin(t*7.3)*Math.sin(t*3.1)):0},screen={position:new T.Vector3(CRT.x,CRT.y,CRT.z+.4),color:'#7c88ff',distance:4.5,intensity:(n,t)=>n*(1.8+.2*Math.sin(t*9)+.12*Math.sin(t*23))};
 const lights=[lamp,screen],inHall=()=>tunnel.inside(here.x,here.z);
 return {front:FRONT,stones:createStones(items,models),navigation:{...BOUNDS,obstacles,inside:tunnel.walkable,room:tunnel.room,block:tunnel.block,cut:CUTAWAY},groundHeight:tunnel.floor,waterDepth,bed:groundHeight,draught:DRAUGHT,waterLevel:(x,z)=>waterLevel(x,z,uniforms.uForestTime.value),headroom:tunnel.headroom,solid,gloom:tunnel.gloom,passage:tunnel.passage,arrived:tunnel.arrived,shelter:(x,z)=>Math.max(shelter(x,z),sanctuary.dusk(x,z)),dust:(x,z)=>DUST[underfoot(x,z)],
  interactions:[{id:'story',position:new T.Vector3(COMPUTER.x,COMPUTER.y,COMPUTER.z),radius:2.05},...props.interactions],interact:id=>tunnel.interact(id)||things.interact(id)||volley.interact(id)||props.interact(id),reach:nearer=>volley.rally.playing?volley.reach():tunnel.reach()||things.reach(nearer)||volley.reach(),meet(value){stage=value;volley.meet(value);tunnel.meet(value);},
  // Whoever speaks here: his voice, and his head for the balloon.
  line(who,text){if(who==='kid')volley.line(text);},choice:volley.choice,mouth:(who,target)=>who==='kid'?volley.head(target):who==='passage'?tunnel.passage.mouth(target):0,quit:volley.stop,
  // The robot as the visitor leads it, each frame, and its blows.
  play(dt,robot){if(volley.rally.playing)things.drop();things.step(dt,robot);volley.step(dt,robot);tunnel.play(robot);},punch:e=>{things.punch(e);volley.punch();},volley,things,isOpen:id=>tunnel.isOpen(id)||props.isOpen(id),game:'story',crisp:crt,sky,
  // Night: a clear one, with the moon over the sea and the lamps lit. The two
  // lights are for the robot; the house has its own in the light maps.
  night:{
   look:{sky:.95,skyColor:'#6f8acb',ground:'#1b2740',sun:'#a9bfff',key:.95,fill:.12,rim:.6,exposure:1.2,fog:HAZE.night},
   tint:'#5c74b2',emissive:.3,
   lights,
  },
  setNight(n){uniforms.uForestNight.value=n;sanctuary.setNight(n);sky.setNight(n);clouds.setNight(n);range.setNight(n);steam.meshes[0].material.opacity=.6-.25*n;},
  setPixelScale(_,width,height){house.setPixel(width,height);},
  // While the robot is close the buttons breathe and the cursor blinks faster.
  highlight(id){close=id==='story';},
  view(camera){
   const eye=uniforms.cameraLocal.value.setFromMatrixPosition(camera.matrixWorld);root.worldToLocal(eye);
   const on=waterDepth(eye.x,eye.z)>.2&&eye.y<waterLevel(eye.x,eye.z,uniforms.uForestTime.value)-.02;uniforms.uSunk.value=on?eye.y:0;if(on!==submerged.on)dive(on);
   submerged.color.copy(seaDay).lerp(seaNight,uniforms.uForestNight.value);
   // What is in the water is there as far as the water lets one see it, from
   // below as from above: never because of where the robot is.
   const far=on?FAR:eye.y-SEA<THROUGH&&shoreDistance(eye.x,eye.z)<THROUGH?THROUGH:0;deep.show(on,eye,far&&FAR);reef.show(eye,far);fish.show(far>0);
   // Needed only where the bed can be seen: below, or through the shallows.
   if(painter)foam.draw(painter);
   if(painter&&(on||shoreDistance(eye.x,eye.z)<24))sunlight.draw(painter,eye,root.worldToLocal(facing.set(0,0,-1).applyMatrix4(camera.matrixWorld)));
   if(!on&&veil.update(past,eye,here,{still:!uniforms.uForestTime.value}))planting.thinned();
   planting.update(camera);lawn.update(camera,root);props.camera.copy(uniforms.cameraLocal.value);sky.follow(camera);},
  tick(t){
   {const dt=Math.min(.05,Math.max(0,t-uniforms.uForestTime.value));foam.tick(dt,submerged.on);fish.tick(t,dt);}
uniforms.uForestTime.value=t;sky.tick(t);steam.tick(t);
   if(crt.material.map===idle)idle.userData.paint(Math.floor(t*(close?4:2))%2===0,close);for(const pad of pads)pad.material.emissiveIntensity=close?1.6+Math.sin(t*3)*.6:1;
   sail(t);sanctuary.tick(t);
  },
  splash:foam.splash,swimmer(e,dt){foam.swimmer(e,dt);fish.mind(e);sailing=!e.under&&e.boat>.4&&e.speed>1;},submerged,
  // Where the robot is: it stirs the water it floats over.
  visit(position){here.copy(position);root.worldToLocal(here);sanctuary.within(here.x,here.z);const now=uniforms.uForestTime.value;ripples.visit(here,now,sailing);
   // Without motion the clock stands still, but a door still opens.
   past=stepped===null||now===0?1/30:Math.min(.06,Math.max(0,now-stepped));props.step(past,here);tunnel.step(past,here);candle=tunnel.candle(here.x,here.z);lights[0]=candle?byCandle:lamp;if(candle)flame.set(candle.x,candle.y+.15,candle.z);if(Math.hypot(here.x-COURT.x,here.z-COURT.z)<26)court.tick(now);touch.visit(here,past,now===0);stepped=now;},
  // What the robot brushes against as it goes, for its sound: {kind, speed} or nothing.
  rustle:()=>inHall()?null:touch.rustle(),veiled:()=>submerged.on?0:veil.over,
  // What there is to hear (seaside-sound.js): the robot's place, which way the
  // camera looks and how much foliage is against the robot.
  hearing(camera){root.worldToLocal(ahead.set(0,0,-1).applyMatrix4(camera.matrixWorld));root.worldToLocal(middle.setFromMatrixPosition(camera.matrixWorld));ahead.sub(middle);return {x:here.x,z:here.z,yaw:Math.atan2(ahead.x,-ahead.z),leaves:inHall()?0:rubs(here.x,here.z),cues:props.cues.splice(0),...tunnel.hear(here.x,here.z)};},
  async prepare(renderer){painter=renderer;
   // He comes in once the scenario's own surfaces are settled: he is drawn as the robot is.
   root.add(kid.root);await materials.upload(renderer);await house.upload(renderer);},dispose(){line.map.dispose();range.dispose();clouds.dispose();daisies.dispose();blossoms.dispose();props.dispose();things.dispose();volley.dispose();court.dispose();kid.dispose();sanctuary.dispose();materials.dispose();house.dispose();foam.dispose();grain.dispose();sunlight.dispose();deep.dispose();reef.dispose();fish.dispose();}};
}
