import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,statSync} from 'node:fs';
import * as T from '../static/vendor/three.module.min.js';
import {glassGeometry} from '../static/js/crt-glass.js';
import {drawText} from '../static/js/pixel-font.js';
import {gardenPlants,BOAT,BOUNDS,CARPORT,CHAIR,COVE,CRT,DECK,DECK_DOOR,DRAUGHT,FRONT,FRONT_DOOR,FURNITURE,GATE,HOUSE,MEADOW,PADS,PATH,RAIL,ROAD,SEA,SEA_LEVEL_GLSL,SEA_REACH,SWIM,TUNNEL,cameraBlock,cameraRoom,ceilingAt,groundHeight,headroom,hilltop,inHouse,meadowDistance,plantSeaside,rooted,seasideObstacles,shoreDistance,soilAt,walkHeight,walkable,waterDepth,waterLevel} from '../static/js/seaside-layout.js';
import {reefObstacles,reefPlan} from '../static/js/seaside-reef.js';
import {TERRAIN} from '../static/js/home-seaside.js';
import {terrainSteps} from '../static/js/scenic-terrain.js';
import {whole} from '../static/js/in-slices.js';
import {SWELL,seaGeometry} from '../static/js/seaside-water.js';
import {FAR,NEAR,createWaterline,outline} from '../static/js/waterline.js';
import {CROWNS,ISLET,crownSpots,createRange,isletHeight} from '../static/js/coast-range.js';
import {HAZE} from '../static/js/seaside-sky.js';
import {SURFACES} from '../static/js/seaside-house.js';
import {bedsAt,indoors,seasideFile,underfoot} from '../static/js/seaside-sound.js';
import {RANGE,FAR_ROAD,coastDistance,coastHeight,farRoadAt,footOf} from '../static/js/coast-map.js';
import {FLOAT} from '../static/js/forest-layout.js';
import {HEIGHT,createMotor,groundOf} from '../static/js/robot-motor.js';
import {navigationInWorld} from '../static/js/scene-scale.js';
import {createScenicSound} from '../static/js/scenic-sound.js';
import {createSeasideSound} from '../static/js/seaside-sound.js';
import {BITS,LOOPS} from '../static/js/seaside-sound-map.js';
import {allowedPosition,slideAround} from '../static/js/home-navigation.js';

const text=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const items=plantSeaside(),area={...BOUNDS,obstacles:seasideObstacles(items),inside:walkable},free=(x,z)=>allowedPosition(x,z,area,.45);
// Everywhere the robot can get to from the rug, on a grid of 20 cm.
const reached=(()=>{
 const seen=new Set(['0,0']),queue=[[0,0]],step=(i,j)=>walkHeight(i*.2,j*.2);
 while(queue.length){const [i,j]=queue.pop();for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=`${i+a},${j+b}`;if(!seen.has(k)&&Math.abs(i+a)<170&&j+b>-170&&j+b<320&&step(i+a,j+b)-step(i,j)<.25&&free((i+a)*.2,(j+b)*.2)){seen.add(k);queue.push([i+a,j+b]);}}}
 return [...seen].map(k=>k.split(',').map(v=>v*.2));
})();
const near=(x,z,by=.5)=>reached.some(([a,b])=>Math.hypot(a-x,b-z)<by);

test('from the rug one can walk to every room, out of both doors, up the road and into the sea',()=>{
 for(const [name,x,z,by] of [
  ['the computer',PADS.red,-1.5,.7],['the kitchen',-3.2,-2.1,.7],['the sofa',3.2,2.8,.8],['the bed',-2,4.6,.8],['the big window',0,-2.4,.6],
  ['the front steps',FRONT_DOOR.x,HOUSE.z1+1,.6],['the garden gate',(GATE[0][0]+GATE[1][0])/2,GATE[0][1],.6],['the road',5.2,12.8,1],['the carport',CARPORT.x,CARPORT.z+3.4,1],
  ['the veranda',-6,2.6,.7],['the stairs',PATH.points[30][0],PATH.points[30][1],.5],['the sand',COVE.x,COVE.z,1],['the sea',SWIM.x,SWIM.z-3,1],
 ])assert.ok(near(x,z,by),`${name} cannot be reached`);
 // And not through the walls, onto the furniture or out past the bay.
 for(const f of Object.values(FURNITURE))if(f.minX!==undefined)assert.ok(!free((f.minX+f.maxX)/2,(f.minZ+f.maxZ)/2));
 assert.ok(reached.every(([x,z])=>x>BOUNDS.minX&&x<BOUNDS.maxX&&z>BOUNDS.minZ&&z<BOUNDS.maxZ));
 for(const [x,z] of [[HOUSE.x1+.1,0],[HOUSE.x0-.1,-2],[0,HOUSE.z0-.1],[-2,HOUSE.z1+.1]])assert.ok(!free(x,z),'a wall is open');
});

test('the way has slopes, no steps: nothing jumps under its feet',()=>{
 const known=new Set(reached.map(([x,z])=>`${Math.round(x*5)},${Math.round(z*5)}`));
 for(const [x,z] of reached)for(const [a,b] of [[1,0],[0,1]]){
  if(!known.has(`${Math.round(x*5)+a},${Math.round(z*5)+b}`))continue;
  const rise=Math.abs(walkHeight(x+a*.1,z+b*.1)-walkHeight(x,z));if(hilltop(x,z)>.6&&z<56)assert.ok(rise<.16,`${rise.toFixed(2)} at ${x.toFixed(1)},${z.toFixed(1)}`);
 }
 // Indoors the floor is flat; in the sea it floats, in up to its waist.
 for(const [x,z] of reached){if(inHouse(x,z))assert.equal(walkHeight(x,z),0);assert.ok(SEA-walkHeight(x,z)<=DRAUGHT+1e-6);if(waterDepth(x,z)>=DRAUGHT)assert.ok(Math.abs(walkHeight(x,z)-SEA+DRAUGHT)<1e-6);}
});

test('the house stands on the hill, the hill in the sea, and the road leads away over land',()=>{
 assert.ok(groundHeight(0,12)>SEA+5&&groundHeight(COVE.x,COVE.z)<SEA+1.4);
 for(let z=-3;z>-5.5;z-=.5)assert.ok(groundHeight(8.4,z)>SEA+3);
 for(const p of ROAD.points)if(p.along<70)assert.ok(shoreDistance(p[0],p[1])>2,`the road is wet at ${p.along}`);
 // The beach slopes gently, so that one wades in little by little.
 let last=walkHeight(COVE.x,COVE.z);for(let z=COVE.z;z>SWIM.z;z-=.25){const y=groundHeight(SWIM.x,z);assert.ok(Math.abs(y-last)<.2||z===COVE.z);last=y;}
 // No pool of sea behind the shore line.
 for(let x=-22;x<22;x+=.5)for(let z=-18;z<30;z+=.5)if(shoreDistance(x,z)>.6)assert.ok(groundHeight(x,z)>SEA,`a pool at ${x},${z}`);
});

// Planted by hand in the garden, in pots and by the walls.
const tended=new Set(gardenPlants().map(p=>p.kind));
test('plants keep off the house, the way down, the road and the view from the window',()=>{
 for(const p of items){
  assert.ok(tended.has(p.kind)||!inHouse(p.x,p.z,.2),`${p.kind} in the house`);
  if(!/^rock/.test(p.kind)&&p.z<TUNNEL.z){assert.ok(PATH.near(p.x,p.z).d>1,`${p.kind} on the stairs`);assert.ok(p.y>groundHeight(p.x,p.z)+.8||ROAD.near(p.x,p.z).d>(tended.has(p.kind)?1.5:2.2),`${p.kind} on the road`);assert.ok(shoreDistance(p.x,p.z)>1,`${p.kind} in the sea`);}
 }
 // Looking out over the seat, only low things stand before the sea.
 const tall={fig:7,jequitiba:9,jucara:8,cecropia:7};
 for(const p of items)if(tall[p.kind]&&p.z<-3.6&&p.y+tall[p.kind]*p.size>.9)assert.ok(Math.abs(p.x-.2)>2.4+.4*(-3.6-p.z),`${p.kind} hides the sea`);
});

test('a plant grows where it could live: on gentle, green ground, and only palms on sand',()=>{
 const slope=(x,z,r)=>Math.hypot(groundHeight(x+r,z)-groundHeight(x-r,z),groundHeight(x,z+r)-groundHeight(x,z-r))/(2*r),trees=/^(fig|jequitiba|jucara|cecropia)$/;
 for(const p of items.filter(p=>!tended.has(p.kind))){
  if(/^rock/.test(p.kind)){assert.ok(Math.hypot(p.x-BOAT.x,p.z-BOAT.z)>1.8,'a stone in the boat');continue;}assert.ok(rooted(p.kind,p.x,p.z,p.size),`${p.kind} at ${p.x}, ${p.z}`);
  const steep=slope(p.x,p.z,.4);assert.ok(steep<=1.2,`${p.kind} on a cliff`);if(!trees.test(p.kind))continue;
  assert.ok(steep<=.8&&p.y<=groundHeight(p.x,p.z),`${p.kind} hangs over the slope`);
  if(p.kind==='jucara')assert.ok(p.y>SEA,'a palm in the waves');else assert.ok(soilAt(p.x,p.z)[0]<.5,`${p.kind} on sand`);
 }
 // None on the sand of the cove. A few round crowns on the hill and low clumps
 // about them: no undergrowth of ferns and broad leaves.
 assert.equal(rooted('fig',COVE.x,COVE.z),false);
 const crowns=items.filter(p=>trees.test(p.kind)).length,low=items.filter(p=>!trees.test(p.kind)&&!/^rock/.test(p.kind)&&!tended.has(p.kind));
 assert.ok(crowns>12&&crowns<30,`${crowns} trees`);assert.ok(low.length>60&&low.length<180,`${low.length} plants`);assert.ok(low.every(p=>/^shrub/.test(p.kind)));
});

test('the ground has no holes and the sea covers its bed where it is wet',()=>{
 const geometry=whole(terrainSteps(TERRAIN)),ground=new T.Mesh(geometry,new T.MeshBasicMaterial()),ray=new T.Raycaster();ground.updateMatrixWorld();
 assert.ok(geometry.index.count/3<60000,`${geometry.index.count/3} triangles`);
 for(const [x,z] of [[0,9],[7,12],[-9,2],[-12,-8],[-13,-17],[-14,-24],[10,-3],[-6,20],[2,30],[-20,-30]]){
  ray.set(new T.Vector3(x,30,z),new T.Vector3(0,-1,0));const hit=ray.intersectObject(ground)[0];assert.ok(hit,`a hole at ${x},${z}`);
  assert.ok(Math.abs(hit.point.y-groundHeight(x,z))<.12,`the ground is off at ${x},${z}`);
 }
 geometry.dispose();
 const sea=seaGeometry();assert.ok(sea.index.count/3<40000);const reach=Math.max(...sea.attributes.position.array.filter((_,i)=>i%3===0));assert.ok(reach>1500,'the sea ends before the horizon');sea.dispose();
 // Sand by the water, grass on the hill, bare earth on the way.
 assert.ok(soilAt(COVE.x,COVE.z)[2]<.1&&soilAt(0,10.9)[2]>.6&&soilAt(...PATH.points[8].slice(0,2))[0]>.3);
 assert.match(SEA_LEVEL_GLSL,/float waterLevel\(vec2 p\)/);
});

test('the camera stays in the room, passes the doors and does not enter the house from the garden',()=>{
 const inside=cameraRoom(0,0);assert.ok(inside.minX>HOUSE.x0&&inside.maxX<HOUSE.x1&&inside.minZ>HOUSE.z0&&inside.maxZ<HOUSE.z1);
 for(const [x0,y0,x1,y1] of inside.slopes)for(const t of [0,.5,1])assert.ok(y0+(y1-y0)*t<=ceilingAt(x0+(x1-x0)*t));
 const out=cameraRoom(0,14);assert.ok(out.maxZ>25&&out.minZ<5&&out.slopes[0][1]>10);
 // No jump on the way through either door.
 for(const step of [t=>[FRONT_DOOR.x,HOUSE.z1-2+t*5],t=>[HOUSE.x0+2-t*5,DECK_DOOR.z]]){
  let last=null;for(let t=0;t<=1;t+=.01){const {minX,maxX,minZ,maxZ}=cameraRoom(...step(t)),now=[minX,maxX,minZ,maxZ];if(last)now.forEach((v,i)=>assert.ok(Math.abs(v-last[i])<1.2,`a jump at ${t.toFixed(2)}`));last=now;}
 }
 const eye=(x,z,y=.6)=>({x,y,z});
 assert.equal(cameraBlock(eye(0,0),eye(0,4)),1,'from inside nothing is blocked');
 assert.equal(cameraBlock(eye(0,14),eye(3,18)),1);
 const wall=cameraBlock(eye(-2,8),eye(-2,0,1.4));assert.ok(wall>.1&&wall<.4,'the front wall stops it');
 assert.equal(cameraBlock(eye(FRONT_DOOR.x,7.4),eye(FRONT_DOOR.x,2,1.4)),1,'the open door does not');
 assert.equal(cameraBlock(eye(0,20),eye(0,-2,14)),1,'over the roof is free');
 // In the world everything is twice as large.
 const world=navigationInWorld({...area,room:cameraRoom,block:cameraBlock});assert.equal(world.block(eye(-4,16,1.2),eye(-4,0,2.8)),wall);assert.equal(world.room(0,0).slopes[0][1],inside.slopes[0][1]*2);
});

test('the painted meadow can be walked, and from its foot it is the painting',()=>{
 const {eye,crest,turn}=MEADOW,rad=Math.PI/180,from=groundHeight(eye.x,eye.z)+eye.up,walk=(a,b)=>{for(let i=0;i<=60;i++){const x=a.x+(b.x-a.x)*i/60,z=a.z+(b.z-a.z)*i/60;assert.ok(walkable(x,z),`stopped at ${x},${z}`);}};
 walk({x:5,z:42},eye);walk(eye,crest);
 // The highest thing along a look, in degrees over the horizon.
 const rise=(yaw,near,far,height)=>{let top=-90;for(let d=near;d<far;d+=.25){const x=eye.x+Math.sin(yaw*rad)*d,z=eye.z-Math.cos(yaw*rad)*d;top=Math.max(top,Math.atan2(height(x,z)-from,d)/rad);}return top;};
 const left=rise(turn-38,1,30,groundHeight),middle=rise(turn,1,30,groundHeight),right=rise(turn+22,1,30,groundHeight);
 assert.ok(left>-1&&middle>left+3&&right>middle,`the slope climbs to the right: ${left} ${middle} ${right}`);
 assert.ok(rise(turn-30,120,240,isletHeight)>rise(turn-30,1,30,groundHeight)-1,'the far wood is hidden');
 // Nothing tall grows there but the bushes behind the crest.
 for(const p of plantSeaside())if(!p.kind.startsWith('rock')&&p.x<crest.x+5)assert.ok(meadowDistance(p.x,p.z)<0,`${p.kind} in the open meadow at ${p.x},${p.z}`);
 assert.ok(coastDistance(ISLET.x,ISLET.z)<0,'the islet stands in the bay');
});

test('the story game finds its computer where it was',()=>{
 assert.deepEqual({...CRT},{x:3.2,y:1.44,z:-2.716,width:.66,height:.495});assert.deepEqual({...PADS},{y:1.08,z:-2.42,red:3.01,blue:3.39,radius:.12});
 const source=text('../static/js/home-seaside.js'),game=text('../static/js/game-story.js');
 assert.ok(game.includes("from './seaside-layout.js'"));for(const name of ['room-crt-screen','room-button-'])assert.ok(source.includes(name),name);
 assert.ok(free(2.4,-1.2),'where the robot stands to play');assert.ok(Math.hypot(CHAIR.x-3.2,CHAIR.z+1.5)>.8,'the chair is in the way');
});

test('the old computer has a glass screen, and no light drawn in front of its case',()=>{
 // A glow hung before the screen showed at its edges at night (ADR 0050).
 const source=text('../static/js/home-seaside.js');assert.ok(!source.includes('backlight'));assert.ok(source.includes('glassMaterial(')&&source.includes('crisp:crt'));
 const glass=glassGeometry(CRT.width,CRT.height,.02),{position,normal,uv}=glass.attributes;let deepest=0,middle=0;
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i),z=position.getZ(i);assert.ok(z>-1e-6&&z<.02+1e-6);middle=Math.max(middle,z);if(Math.abs(Math.abs(x)-CRT.width/2)<1e-6)deepest=Math.max(deepest,z);
  // The bulge moves the glass toward the visitor only: the game's picture stays where its buttons are.
  assert.ok(Math.abs(uv.getX(i)-(x/CRT.width+.5))<1e-6&&Math.abs(uv.getY(i)-(y/CRT.height+.5))<1e-6);assert.ok(normal.getZ(i)>.9&&normal.getX(i)*x>=0&&normal.getY(i)*y>=0,'rounded outward');
 }
 assert.ok(deepest<1e-6&&middle>.019);
 // Its letters, on the idle screen and in the story, are the same pixels.
 for(const user of ['old-computer','game-story'])assert.ok(text(`../static/js/${user}.js`).includes("from './pixel-font.js'"),user);
 const drawn=[];drawText({fillRect:(...box)=>drawn.push(box)},'LÁ',10,20,2);
 assert.ok(drawn.every(([x,y,w,h])=>x%2===0&&y%2===0&&w===2&&h===2));assert.equal(Math.min(...drawn.map(([x])=>x)),10);assert.ok(Math.min(...drawn.map(([,y])=>y))<20,'the accent stands over its letter');
});

test('the built files are there, within their budget, and the page reads them as Blender wrote them',()=>{
 const size=path=>statSync(new URL(path,import.meta.url)).size/1e6;
 assert.ok(size('../static/models/seaside/seaside.glb')<3.2);
 const pictures=['surfaces','art','clouds','clouds-relief','brush','light','light-in-day','light-in-night','light-out-day','light-out-night'];
 assert.ok(pictures.reduce((n,name)=>n+size(`../static/textures/seaside/${name}.webp`),0)<4);
 const glb=readFileSync(new URL('../static/models/seaside/seaside.glb',import.meta.url)),head=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
 const names=head.nodes.map(n=>n.name).filter(n=>n?.includes('|')).sort();assert.deepEqual(names,['in|art','in|painted','loose~mail-letter|painted','out|art','out|painted','out~deck-door-0|painted','out~deck-door-1|painted','out~front-door|painted','out~mail-flag|painted','out~mail-flap|painted','out~tunnel-bar|painted','out~tunnel-door-0|painted','out~tunnel-door-1|painted','ship|painted']);
 const triangles=head.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+head.accessors[p.indices].count/3,0);assert.ok(triangles<170000,`${triangles} triangles`);
 // The surfaces are numbered in the order they are painted in.
 const layers=text('../tools/blender/seaside_textures.py').match(/LAYERS = \[([^\]]*)\]/)[1].match(/"\w+"/g).map(name=>name.slice(1,-1));assert.deepEqual(SURFACES,layers);
 const scale=text('../tools/blender/build_seaside.py').match(/SCALE = \{"day": ([\d.]+), "night": ([\d.]+)\}/);assert.match(text('../static/js/seaside-house.js'),new RegExp(`LIGHT_SCALE=\\{day:${+scale[1]},night:${+scale[2]}\\}`));
 assert.ok(text('../static/js/home-scene.js').includes(`FogExp2('${HAZE.day}'`),'the fog and the horizon part');
});

test('the sea is heard where it is, softer indoors, and never jumps',()=>{
 const rug=bedsAt(0,0),yard=bedsAt(0,9.5),beach=bedsAt(COVE.x,COVE.z-7),stove=bedsAt(3.4,3.4);
 assert.ok(beach.surf>.7&&beach.surf>rug.surf*5&&yard.sea>rug.sea*1.5&&rug.sea>.1);assert.ok(stove.fire>.35&&yard.fire<.01);
 assert.ok(indoors(0,0)===1&&indoors(0,12)===0);assert.ok(bedsAt(0,9,1).night>.6&&bedsAt(0,9,1).day===0&&bedsAt(0,9,0).night===0);
 let last=null;for(const p of [...Array.from({length:60},(_,i)=>[-i*.12,1.6]),...PATH.points,...Array.from({length:12},(_,i)=>[-13.8,-15-i*.6])]){const now=bedsAt(p[0],p[1]);if(last)for(const k of ['sea','surf','leaves','inside'])assert.ok(Math.abs(now[k]-last[k])<.22,`${k} jumps at ${p}`);last=now;}
 assert.equal(underfoot(0,0),'plank');assert.equal(underfoot(DECK.x0+1,1),'plank');assert.equal(underfoot(COVE.x,COVE.z),'sand');assert.equal(underfoot(SWIM.x,SWIM.z),'glide');assert.equal(underfoot(-1,11),'grass');
 for(const name of ['surf','sea','bits','leaves','day','night','fire'])assert.ok(existsSync(new URL(`../static/audio/${seasideFile(name)}.mp3`,import.meta.url)),name);
 let end=0;for(const [name,spots] of Object.entries(BITS))for(const [start,length] of spots){assert.ok(start>=end&&length>0,name);end=start+length;}
 assert.ok(LOOPS.surf>20&&typeof createScenicSound==='function'&&typeof createSeasideSound==='function');
});

const sea={waterDepth:(x,z)=>waterDepth(x/2,z/2)*2,waterLevel:(x,z)=>waterLevel(x/2,z/2,0)*2,bed:(x,z)=>groundHeight(x/2,z/2)*2,draught:DRAUGHT*2};
test('playing, it runs from the sand into the sea and out to where it floats',()=>{
 const area={...BOUNDS,obstacles:seasideObstacles(plantSeaside()),inside:walkable},ground=groundOf({navigation:navigationInWorld(area),groundHeight:(x,z)=>walkHeight(x/2,z/2)*2,...sea,headroom:(x,z)=>headroom(x/2,z/2)*2},{allowedPosition,slideAround});
 let through=0;
 for(let x=-16.5;x<=-11.5;x+=.5){const motor=createMotor();motor.place(x*2,ground.floor(x*2,-40),-40);for(let t=0;t<5;t+=1/60)motor.step(1/60,{z:-1},ground);if(motor.state.z<-54&&motor.state.swim>.9)through++;}
 assert.ok(through>=9,`${through} of 11 ways in`);
 // Indoors a double jump never goes through the roof or a doorway's lintel.
 for(const [x,z,stick] of [[0,0,{x:.4}],[1.5,3,{z:1}],[-3,1.8,{x:-1}],[-4,-1.6,{}]]){
  const motor=createMotor();motor.place(x*2,ground.floor(x*2,z*2),z*2);
  for(let t=0;t<2.4;t+=1/60){if(Math.abs(t-.3)<.009||Math.abs(t-.7)<.009)motor.jump();motor.step(1/60,stick,ground);const s=motor.state;if(inHouse(s.x/2,s.z/2))assert.ok((s.y+HEIGHT)/2<=headroom(s.x/2,s.z/2)+.08,`head at ${s.x/2}, ${s.y/2+HEIGHT/2}, ${s.z/2}`);}
 }
 // Onto the bed, and onto the bench under the window.
 for(const [x,z,stick] of [[FURNITURE.bed.maxX+.9,4.3,{x:-1}],[0,FURNITURE.seat.maxZ+.9,{z:-1}]]){const motor=createMotor();motor.place(x*2,0,z*2);motor.jump();for(let t=0;t<1.2;t+=1/60)motor.step(1/60,t<.55?stick:{},ground);assert.ok(motor.state.y>.8,`${x},${z}: ${motor.state.y}`);}
});

test('by a wall the camera stays in the room; only a doorway lets it out',()=>{
 for(const x of [-4.3,-3,-2,4]){const room=cameraRoom(x,HOUSE.z1-.46);assert.ok(room.maxZ<=HOUSE.z1-.1,`${x}: ${room.maxZ}`);}
 assert.ok(cameraRoom(-4.3,4.5).minX>=HOUSE.x0+.1);assert.ok(cameraRoom(FRONT_DOOR.x,HOUSE.z1+.1).maxZ>HOUSE.z1+1);
});

test('the camera stays under the beams of the house, and only there',()=>{
 for(const [x,z] of [[0,0],[-3,4],[3,-2]])assert.ok(cameraRoom(x,z).beam<2.63&&cameraRoom(x,z).beam>2.1);
 assert.ok(cameraRoom(0,14).beam>10);
 // Nor does its roof reach out over the sea.
 for(const [x,z] of [[-70,20],[-110,-60],[60,-30]]){const [[xa,ya,xb,yb]]=cameraRoom(x,z).slopes;assert.ok(ya+(yb-ya)*(x-xa)/(xb-xa)>50);}
});

const world=()=>groundOf({navigation:navigationInWorld({...BOUNDS,obstacles:seasideObstacles(items),inside:walkable}),groundHeight:(x,z)=>walkHeight(x/2,z/2)*2,...sea,headroom:(x,z)=>headroom(x/2,z/2)*2},{allowedPosition,slideAround});
// Runs from one place towards another, leaping (twice, if it must) at what stops it.
function cross(ground,[x0,z0],[x1,z1],{leap=true,seconds=8}={}){
 const motor=createMotor(),s=motor.state;motor.place(x0*2,ground.floor(x0*2,z0*2,(groundHeight(x0,z0)+.4)*2),z0*2);let stuck=0,air=9;
 for(let t=0;t<seconds;t+=1/60){
  const dx=x1*2-s.x,dz=z1*2-s.z,l=Math.hypot(dx,dz);if(l<1)return true;motor.step(1/60,{x:dx/l,z:dz/l},ground);air+=1/60;
  stuck=s.speed<1?stuck+1/60:0;if(leap&&stuck>.05&&(s.grounded||s.jumps<2&&air>.3)){motor.jump();air=0;stuck=0;}
 }
 return false;
}
test('fences, rails, bushes and boulders stop who walks and let over who leaps',()=>{
 const ground=world();
 for(const [name,from,to] of [
  ['the garden fence',[-1.9,8.6],[-1.9,12]],['the fence, coming back',[-1.9,12],[-1.9,8.4]],['the railing of the veranda',[-6,1.5],[-6,6.4]],['the sofa',[3,1.4],[4.4,1.4]],
  ['the guard rail',[RAIL[12].x*.5+ROAD.near(RAIL[12].x,RAIL[12].z).d*0+ROAD.points.find(p=>p.along>=RAIL[12].along)[0]*.5,(RAIL[12].z+ROAD.points.find(p=>p.along>=RAIL[12].along)[1])/2],[RAIL[12].x*2-ROAD.points.find(p=>p.along>=RAIL[12].along)[0],RAIL[12].z*2-ROAD.points.find(p=>p.along>=RAIL[12].along)[1]]],
 ]){assert.ok(!cross(ground,from,to,{leap:false,seconds:4}),`${name} stops nobody`);assert.ok(cross(ground,from,to),`${name} cannot be leapt`);}
 // Every boulder no higher than a double jump has a top to land on.
 for(const o of seasideObstacles(items))if(o.top!==undefined&&o.radius)assert.ok(o.top-groundHeight(o.x,o.z)<2.4);
});
test('the hill, the bay and the open sea are free, up to the mountains',()=>{
 const ground=world();
 // Straight out to sea for a long while, west past the cove and round the hill.
 for(const to of [[-14,-100],[-90,-60],[60,-70],[95,-10]])assert.ok(cross(ground,[-14,-24],to,{seconds:75}),`${to}`);
 for(const [x,z] of [[-14,-100],[-90,-60],[60,-70],[-20,14],[14,-6],[9,24],[-9,30]])assert.ok(walkable(x,z),`${x},${z} is out of bounds`);
 assert.ok(!walkable(0,-SEA_REACH)&&!walkable(0,66)&&!walkable(-60,90));
 // Down to the tunnel by the road, and no farther than its boards.
 for(const p of ROAD.points)if(p[1]<TUNNEL.z)assert.ok(walkable(p[0],p[1])&&Math.abs(groundHeight(p[0],p[1])-p[2])<.12,`the road at ${p.along}`);
 assert.ok(cross(ground,[ROAD.points[70][0],ROAD.points[70][1]],[TUNNEL.x,TUNNEL.z+.6],{leap:false}));assert.ok(!walkable(TUNNEL.x+Math.sin(TUNNEL.yaw)*3,TUNNEL.z+Math.cos(TUNNEL.yaw)*3));
 // What is too steep is not climbed, but it can be walked down.
 assert.ok(!cross(ground,[TUNNEL.x+14,54],[TUNNEL.x+14,68],{leap:false,seconds:6}),'the mountains can be walked up');
});
test('the mountains rise by the sea, with a road on their flank',()=>{
 for(let turn=RANGE.from;turn<RANGE.to;turn+=1.5){const a=turn*Math.PI/180,r=footOf(turn);assert.ok(r>55&&r<320);assert.ok(coastHeight(Math.sin(a)*(r-12),Math.cos(a)*(r-12))<SEA-2,`no water before the coast at ${turn}`);}
 assert.ok(coastHeight(Math.sin(-1.2)*230,Math.cos(-1.2)*230)>18);
 let last=null;{const [x,y,z]=farRoadAt(FAR_ROAD.to);assert.ok(coastHeight(x,z)>y+4,'the road does not come out of the mountain');}
 for(let turn=FAR_ROAD.from+6;turn<=FAR_ROAD.to-6;turn+=.5){const [x,y,z]=farRoadAt(turn);assert.ok(y>SEA+4&&coastHeight(x,z)<y+.05&&coastHeight(x,z)>y-1.2,`the far road floats or sinks at ${turn}: ${y} ${coastHeight(x,z)}`);if(last)assert.ok(Math.abs(y-last)<.5);last=y;}
 // It never closes the view of the sea, from the window or the beach.
 for(const z of [0,-17])for(let a=-40;a<=40;a+=5){const t=a*Math.PI/180;for(let d=20;d<118;d+=6)assert.ok(coastDistance(-13+Math.sin(t)*d,z-Math.cos(t)*d)<0);}
});

test('foam follows the outline of what breaks the surface, and only that',async()=>{
 const ball=new T.IcosahedronGeometry(1,3),models=new Map([['rock-1',{solid:ball}]]),at=(line,x,z,channel=0)=>{const {data,width,height}=line.map.image,i=Math.floor((x+4)/8*width),j=Math.floor((z+4)/8*height);return data[(j*width+i)*2+channel]/255*(FAR-NEAR)+NEAR;};
 const rock=(x,y,z,size=1)=>({kind:'rock-1',x,y,z,size,turn:.7,lean:0}),make=list=>createWaterline(list,models,{minX:-4,minZ:-4,width:8,depth:8,cell:.05,levels:()=>[-.1,.1]});
 // Half out: a circle where the surface cuts it. Under water: nothing at all.
 const line=await make([rock(-2,0,0),rock(2,-1.5,0)]);assert.ok(Math.abs(at(line,-2+.995,0))<.06&&at(line,-2,0)<-.3&&Math.abs(at(line,-2+1.3,0)-.3)<.06);
 for(let x=.4;x<3.6;x+=.2)assert.ok(at(line,x,0)>FAR-.01,`foam over a sunken rock at ${x}`);
 // One whose top the swell uncovers has its foam only at low water.
 const swell=await make([rock(0,-1,0)]);assert.ok(Math.abs(at(swell,.43,0))<.08&&at(swell,0,0)<-.2&&at(swell,0,0,1)>FAR-.01);
 assert.ok(outline(rock(0,0,0),ball,0).length>=40&&outline(rock(0,0,0),ball,2).length===0);assert.ok(SWELL>.08);
});
test('the coast is drawn within its budget, clear of the road',()=>{
 for(const [quality,most] of [['full',280000],['small',130000]]){
  const uniforms={uForestNight:{value:0},cameraLocal:{value:new T.Vector3()}},range=createRange({uniforms},quality);let triangles=0;
  for(const mesh of range.meshes)if(mesh.isMesh){const g=mesh.geometry;triangles+=(g.index?g.index.count:g.attributes.position.count)/3*(mesh.count||1);for(const v of g.attributes.position.array)assert.ok(Number.isFinite(v),mesh.name);}
  // The land faces up, and so is seen.
  const land=range.meshes[0].geometry,p=land.attributes.position,[a,b,c]=[0,1,2].map(()=>new T.Vector3());let up=0;for(let i=0;i<land.index.count;i+=3){a.fromBufferAttribute(p,land.index.getX(i));b.fromBufferAttribute(p,land.index.getX(i+1));c.fromBufferAttribute(p,land.index.getX(i+2));if(b.sub(a).cross(c.sub(a)).y>0)up++;}
  assert.ok(up>land.index.count/3*.97,`${up} of ${land.index.count/3}`);
  assert.ok(triangles<most,`${quality}: ${triangles}`);console.log(quality,triangles);range.dispose();
 }
 assert.ok(crownSpots(CROWNS.full).length>CROWNS.full*.8,`${crownSpots(CROWNS.full).length}`);
});

test('the road is painted where the road is, and nowhere else',async()=>{
 const {TERRAIN}=await import('../static/js/home-seaside.js');
 for(let x=-40;x<=40;x+=1.7)for(let z=-20;z<=80;z+=1.3){const [d]=TERRAIN.lane(x,z);assert.ok(d>=0);if(d<2)assert.ok(ROAD.near(x,z).d<2&&z<62);}
 const mid=ROAD.points[Math.floor(ROAD.points.length/2)];assert.ok(TERRAIN.lane(mid[0],mid[1])[0]<.05);
});

test('the page opens on the meadow: open flat grass, the robot facing the camera with the cloud behind it',()=>{
 const {x,z,yaw,horizon,feet,size}=FRONT,here=groundHeight(x,z);
 assert.ok(meadowDistance(x,z)<MEADOW.top&&!inHouse(x,z));
 // Room to land, to stand and to be seen: every part that falls and the way
 // from the camera, which stands in front of the robot, are clear.
 for(let a=0;a<12;a++)for(const r of [.5,1]){const px=x+Math.sin(a*Math.PI/6)*r,pz=z+Math.cos(a*Math.PI/6)*r;assert.ok(walkable(px,pz),`${px},${pz}`);assert.ok(Math.abs(groundHeight(px,pz)-here)<.45,`${groundHeight(px,pz)-here}`);}
 for(let d=0;d<=4.6;d+=.2)assert.ok(walkable(x+Math.sin(yaw)*d,z+Math.cos(yaw)*d));
 // Behind it, the way the painting is looked at from its eye.
 assert.ok(Math.abs(Math.atan2(x-MEADOW.eye.x,MEADOW.eye.z-z)*180/Math.PI-MEADOW.turn)<.01);
 // Its head leaves the upper half of the screen to the words.
 assert.ok(feet-size>.54&&feet<.86&&horizon>.6);
});

test('what stands on the furniture, the backs of the chairs and the corals stop the robot',()=>{
 const ground=world(),push=([x,y,z],stick,t=1.2)=>{const motor=createMotor();motor.place(x*2,y*2,z*2);for(let i=0;i<t*60;i++)motor.step(1/60,stick,ground);return [motor.state.x/2,motor.state.y/2,motor.state.z/2];};
 assert.ok(push([2.3,.955,-2.9],{x:1})[0]<2.75-.4,'through the computer');
 assert.ok(push([4.25,.51,1.4],{x:1})[0]<4.66-.4,'through the back of the sofa');
 assert.ok(!ground.allowed((CHAIR.x-.48*.27)*2,(CHAIR.z+.88*.27)*2,1.18,false),'through the back of the chair');
 assert.ok(push([1.72,0,-1.5],{z:-1})[2]>-2.1,'through the plant');
 const plan=reefPlan(.6),all=reefObstacles(plan),corals=plan.list.filter(o=>['plates','branches','tubes','domes'].includes(o.kind));
 assert.equal(all.length,plan.rocks.length+corals.length+1);for(const c of corals)assert.ok(all.some(o=>o.x===c.x&&o.z===c.z&&o.top>c.y+.1));
 // Through the arch, and not through its span.
 const arch=all.at(-1),sea={navigation:navigationInWorld({...BOUNDS,obstacles:[arch]}),groundHeight:()=>0},near=groundOf(sea,{allowedPosition,slideAround}),{x,z}={x:arch.ax+arch.bx,z:arch.az+arch.bz};
 const bed=(arch.base-1.75)*2;assert.ok(near.allowed(x,z,bed,false));assert.ok(!near.allowed(x,z,bed+3,false));assert.ok(near.allowed(x,z,bed+7,false));
});
