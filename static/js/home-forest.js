import * as T from '../vendor/three.module.min.js';
import {loadFoliageTexture} from './folio-foliage.js';
import {createTreeGrove,createContactShadows,seededRandom,createGroveResources,createShrubs} from './scene-grove.js';
import {createWaterMaterial,waterRibbon} from './scene-water.js';
import {createHomeGrass} from './home-grass.js';

export const FOREST_WATER_HEIGHT=-.10;
export function forestWaterProfile(z){
 const cap=Math.sqrt(Math.max(0,1-Math.pow((z+5.8)/5.1,2)));
 const creek=.46+.13*Math.sin(z*.7);
 return {center:3.7+Math.sin((z+5)*.22)*.85,width:z>-.7||z< -32?0:Math.max(cap*3.15*(1+.035*Math.sin(z*2)),creek*T.MathUtils.smoothstep(-z,3,9))};
}
export function forestGroundHeight(x,z){
 const {center,width}=forestWaterProfile(z),distance=Math.abs(x-center)-width;
 const relief=-.025+.075*Math.sin(x*.45+z*.3)+.065*Math.cos(z*.55-x*.28);
 if(width<=0)return relief;
 // The extra submerged border covers the interpolation between terrain vertices.
 const bank=T.MathUtils.smoothstep(distance,.05,.95);
 return T.MathUtils.lerp(FOREST_WATER_HEIGHT-.32,relief,bank);
}

export function createForestTerrain(){
 const geometry=new T.PlaneGeometry(120,120,192,192);geometry.rotateX(-Math.PI/2);geometry.translate(0,0,-12);
 const positions=geometry.attributes.position,colors=[],color=new T.Color();
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),z=positions.getZ(i);positions.setY(i,forestGroundHeight(x,z));
  const shore=forestWaterProfile(z),bank=Math.abs(x-shore.center)-shore.width;
  color.set(shore.width>0&&bank<1.2?'#e5b079':'#838340');colors.push(color.r,color.g,color.b);
 }
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
 return geometry;
}

// The archery range (see game-archery.js): the robot shoots from the stand
// toward the hedge; targets pop up behind bushes, slide behind the hedge or
// peek out from behind trunks. Heights are the target centre when up.
const range=(x,z,lift)=>({x,z,y:forestGroundHeight(x,z)+lift});
export const ARCHERY={
 stand:{x:-1.6,z:.4},aim:{x:-3,z:-6.5},stump:{x:-2.7,z:1.6},
 bushes:[[-5.7,-4.3,1.05],[-3.3,-4.9,.95],[-.9,-4.1,.85],[-6.2,-6.9,1.1],[-.6,-6.9,.95]],
 pop:[range(-5.75,-4.95,1.65),range(-3.3,-5.55,1.6),range(-.95,-4.7,1.5),range(-6.25,-7.6,1.7),range(-.6,-7.55,1.6),range(-3.7,-9.1,2.2)],
 move:[{a:range(-5.4,-9,2.2),b:range(-.9,-9.35,2.2)},{a:range(-5.6,-5.1,1.65),b:range(-3.4,-5.6,1.6)}],
 peek:[{tree:range(-4.9,-3.1,0),y:1.35},{tree:range(-2.7,-7.3,0),y:1.4}],
};

// The floor shader multiplies by mix(1, photo, .23); the grass uses the
// photo's average colour (linear) in the same proportion.
function floorAverage(map){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=8;const ctx=canvas.getContext('2d');ctx.drawImage(map.image,0,0,8,8);
 const data=ctx.getImageData(0,0,8,8).data,sum=[0,0,0];for(let i=0;i<data.length;i+=4)for(let c=0;c<3;c++)sum[c]+=data[i+c]/255;
 const average=new T.Color().setRGB(sum[0]/64,sum[1]/64,sum[2]/64,T.SRGBColorSpace);
 return new T.Color(1,1,1).lerp(average,.23);
}
export async function createHomeForest(root,art){
 await loadFoliageTexture();
 const map=await new T.TextureLoader().loadAsync(new URL('../textures/polyhaven/forest-floor.jpg',import.meta.url).href);
 map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(22,24);map.anisotropy=4;
 const geometry=createForestTerrain(),color=new T.Color();
 const groundMaterial=new T.MeshStandardMaterial({map,roughness:1,vertexColors:true,color:'#d1d5b0'});
 // Broad dappled shade gives the floor depth without a home shadow-map pass.
 groundMaterial.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 vForestGround;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvForestGround=position.xz;');
  shader.fragmentShader='varying vec2 vForestGround;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','diffuseColor.rgb*=mix(vec3(1.),texture2D(map,vMapUv).rgb,.23);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float shade=sin(vForestGround.x*1.2+sin(vForestGround.y*.8))*sin(vForestGround.y*1.5-vForestGround.x*.5);
   diffuseColor.rgb*=.78+.22*smoothstep(-.6,.6,shade);`);
 };groundMaterial.customProgramCacheKey=()=> 'forest-dapple-v1';
 const terrain=art.mesh(root,geometry,groundMaterial);terrain.name='forest-terrain';
 const water=createWaterMaterial(),lake=art.mesh(root,waterRibbon({start:-.7,end:-32,profile:forestWaterProfile,height:FOREST_WATER_HEIGHT}),water);lake.name='forest-river';lake.userData.dynamic=true;
 const random=seededRandom(4091),trees=[];
 const add=(x,z,height,radius)=>trees.push({x,z,y:forestGroundHeight(x,z),height,radius});
 // An open foreground and a curved shore frame the companion; irregular groves
 // recede into cool fog instead of a flat background photograph.
 add(-4.9,-3.1,6.4,2);add(7.7,-6.8,8.2,2.5);add(-2.7,-7.3,4.1,1.35);
 add(-8,-7,7.4,2.1);add(-.1,-11,6.6,2);add(7.2,-12,5.3,1.75);
 for(let row=0;row<5;row++)for(let i=0;i<8;i++){
  const x=-21+i*6+(random()-.5)*3,z=-12-row*5.8-random()*3,p=forestWaterProfile(z);
  if(Math.abs(x-p.center)<p.width+1.5)continue;
  add(x,z,4.1+random()*6.7,1.3+random()*1.8);
 }
 // Continue the grove around the clearing, including behind the default camera.
 for(let i=0;i<68;i++){
  const angle=i/68*Math.PI*2,radius=13+random()*18,x=Math.cos(angle)*radius,z=Math.sin(angle)*radius,p=forestWaterProfile(z);
  if(p.width>0&&Math.abs(x-p.center)<p.width+1.5)continue;
  add(x,z,5+random()*5,1.7+random()*1.7);
 }
 const resources=createGroveResources(true);
 createTreeGrove(root,trees,{seed:627,detail:true,shadows:false,resources});
 createContactShadows(root,trees);
 // Round-topped tufts in the ground's own colour: the same tint, soil photo
 // average and dappled shade, lit with the terrain's normal, so the grass
 // reads as the floor rising into blades.
 const floorTint=floorAverage(map),base=new T.Color('#838340').multiply(new T.Color('#d1d5b0')).multiply(floorTint),tuft=new T.Color();
 const dapple=(x,z)=>{const shade=Math.sin(x*1.2+Math.sin(z*.8))*Math.sin(z*1.5-x*.5);return .78+.22*T.MathUtils.smoothstep(shade,-.6,.6);};
 const groundNormal=(x,z)=>new T.Vector3(forestGroundHeight(x-.05,z)-forestGroundHeight(x+.05,z),.1,forestGroundHeight(x,z-.05)-forestGroundHeight(x,z+.05)).normalize();
 const grass=createHomeGrass(root,{heightAt:forestGroundHeight,waterAt:forestWaterProfile,density:150,widthScale:2.6,heightScale:1.15,rounded:true,velvet:true,tipShade:[1,1.06],
  colorAt:(x,z)=>tuft.copy(base).multiplyScalar(dapple(x,z)),normalAt:groundNormal});
 const shrubs=[];
 for(let i=0;i<54;i++){
  const z=-2-random()*25,p=forestWaterProfile(z),x=i%3===0?-4-random()*8:p.center+(i%2?1:-1)*(p.width+1.3+random()*2.2);
  if(Math.abs(x)<1.8&&z>-7||x>-7&&x<.5&&z>-6.5&&z<2.5)continue;
  shrubs.push({x,z,y:forestGroundHeight(x,z),size:.38+random()*.72,tint:['#b4b536','#aaa62a','#d58b37','#c28296'][i%4]});
 }
 const obstacles=[];
 // A dense, visible hedge blocks passage well before the fog-hidden terrain edge.
 for(let i=0;i<76;i++){
  const angle=i/76*Math.PI*2,x=-2+Math.cos(angle)*9,z=Math.sin(angle)*8.5;
  const shore=forestWaterProfile(z);if(shore.width>0&&Math.abs(x-shore.center)<shore.width+.55)continue;
  shrubs.push({x,z,y:forestGroundHeight(x,z),size:1.35+random()*.45,tint:i%3?'#829847':'#b0ae44'});
  obstacles.push({x,z,radius:.95});
 }
 // Range cover, and a stump by the stand with the bow on it.
 for(const [x,z,size] of ARCHERY.bushes){shrubs.push({x,z,y:forestGroundHeight(x,z),size,tint:'#8f9f45'});obstacles.push({x,z,radius:size*.75});}
 const {stump}=ARCHERY,stumpY=forestGroundHeight(stump.x,stump.z),bark=new T.MeshStandardMaterial({color:'#6b4f36',roughness:1,flatShading:true}),rings=new T.MeshStandardMaterial({color:'#c8a873',roughness:1});
 const stumpMesh=new T.Mesh(new T.CylinderGeometry(.34,.42,.5,9),[bark,rings,rings]);stumpMesh.position.set(stump.x,stumpY+.22,stump.z);stumpMesh.name='archery-stump';root.add(stumpMesh);
 const bowRest=new T.Mesh(new T.TorusGeometry(.42,.022,5,14,1.9),new T.MeshStandardMaterial({color:'#8a5a2e',roughness:.8}));bowRest.rotation.set(-Math.PI/2,0,.4);bowRest.position.set(stump.x-.05,stumpY+.49,stump.z);bowRest.name='archery-bow-rest';root.add(bowRest);
 obstacles.push({x:stump.x,z:stump.z,radius:.42,low:true});
 // Shore and trunks inside the playable clearing are solid too.
 for(const tree of trees)if(tree.x>-12&&tree.x<9&&tree.z>-11&&tree.z<11)obstacles.push({x:tree.x,z:tree.z,radius:.3});
 for(let z=-9;z<-.7;z+=.35){const p=forestWaterProfile(z);obstacles.push({minX:p.center-p.width-.35,maxX:p.center+p.width+.35,minZ:z-.2,maxZ:z+.2});}
 createShrubs(root,shrubs,resources);
 const stones=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({color:'#89938b',roughness:1,flatShading:true}),68),dummy=new T.Object3D();
 for(let i=0;i<68;i++){
  const z=-1.5-random()*24,p=forestWaterProfile(z),x=p.center+(i%2?1:-1)*(p.width+.55+random()*.65),r=.10+Math.pow(random(),3)*.55;
  dummy.position.set(x,forestGroundHeight(x,z)+r*.25,z);dummy.rotation.set(random()*.6,random()*6,random()*.5);dummy.scale.set(r*1.5,r*.75,r);dummy.updateMatrix();stones.setMatrixAt(i,dummy.matrix);stones.setColorAt(i,color.setHSL(.11+random()*.07,.08,.48+random()*.18));
 }
 stones.name='shore-stones';root.add(stones);
 // A campfire in the middle of the clearing, lit at night: a ring of stones,
 // crossed logs, embers and three flickering flames.
 const fire={x:.4,z:-2.4},fireY=forestGroundHeight(fire.x,fire.z),camp=new T.Group();camp.position.set(fire.x,fireY,fire.z);camp.name='forest-campfire';root.add(camp);
 const rock=new T.MeshStandardMaterial({color:'#7d817c',roughness:1,flatShading:true}),log=new T.MeshStandardMaterial({color:'#5a3d27',roughness:1,flatShading:true});
 for(let i=0;i<10;i++){const a=i/10*Math.PI*2,stone=new T.Mesh(new T.IcosahedronGeometry(.13,0),rock);stone.position.set(Math.cos(a)*.5,.05,Math.sin(a)*.5);stone.scale.set(1.2,.7,1);stone.rotation.y=a*3;camp.add(stone);}
 for(let i=0;i<4;i++){const a=i/4*Math.PI*2+.4,wood=new T.Mesh(new T.CylinderGeometry(.055,.07,.85,6),log);wood.position.set(Math.cos(a)*.16,.2,Math.sin(a)*.16);wood.rotation.set(Math.sin(a)*.95,0,-Math.cos(a)*.95);camp.add(wood);}
 const emberFinish=new T.MeshStandardMaterial({color:'#2a1408',emissive:'#ff5a1a',emissiveIntensity:0,roughness:1});emberFinish.userData.keepsLight=true;
 const embers=new T.Mesh(new T.CylinderGeometry(.3,.34,.06,10),emberFinish);embers.position.y=.04;embers.name='forest-embers';embers.userData.dynamic=true;camp.add(embers);
 const flames=[['#ffb347',.22,.75,0,0],['#ff7a26',.17,.55,.09,.05],['#ffd36b',.12,.45,-.08,-.04]].map(([color,radius,height,x,z],i)=>{
  const finish=new T.MeshBasicMaterial({color,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.9,fog:false});finish.userData.keepsLight=true;
  const flame=new T.Mesh(new T.ConeGeometry(radius,height,7,1,true),finish);flame.geometry.translate(0,height/2,0);flame.position.set(x,.06,z);flame.name=`forest-flame-${i}`;flame.userData.dynamic=true;flame.visible=false;camp.add(flame);return flame;});
 obstacles.push({x:fire.x,z:fire.z,radius:.75,low:true});
 const FIRE=new T.Vector3(fire.x,fireY+.6,fire.z);
 return {navigation:{minX:-11,maxX:7,minZ:-8.5,maxZ:8.5,obstacles},groundHeight:forestGroundHeight,
  interactions:[{id:'archery',position:new T.Vector3(stump.x,stumpY+.5,stump.z),radius:1.9,marker:{y:stumpY+1.35,size:1.1}}],game:'archery',
  // Night: moonlit blue, the sky deepens and the campfire lights the clearing.
  night:{
   look:{sky:.2,skyColor:'#3d4c78',ground:'#0b100e',sun:'#8ea6ff',key:.5,fill:.06,rim:.35,exposure:1.15,fog:'#0a1220'},
   tint:'#15203a',emissive:.2,sky:'#0e1730',
   glow:{position:FIRE,color:'#ffb070',range:7.5},
   lights:[{position:FIRE,color:'#ff8a3a',distance:16,intensity:(n,t)=>n*(16+3*Math.sin(t*13)+2*Math.sin(t*7.3+1))}],
  },
  setNight(n,t){
   const lit=Math.max(0,(n-.25)/.75),live=root.getObjectByName('forest-embers');
   if(live)live.material.emissiveIntensity=lit*(1.6+.4*Math.sin(t*5));
   flames.forEach((flame,i)=>{const mesh=root.getObjectByName(`forest-flame-${i}`);if(!mesh)return;mesh.visible=lit>.01;
    const flicker=1+.18*Math.sin(t*(11+i*3)+i)+.1*Math.sin(t*(23+i*5));mesh.scale.set(lit*(1-.08*Math.sin(t*9+i)),lit*flicker,lit);mesh.rotation.y=t*(.8+i*.3);});
  },
  tick(t){water.userData.waterTime.value=t;grass.tick(t);}};
}
