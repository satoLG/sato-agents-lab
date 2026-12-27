import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../static/vendor/three.module.min.js';
import {createForestTerrain,overCave} from '../static/js/home-forest.js';
import {leavesOn,rootLeaves,joinSurfaces,partsOf} from '../static/js/forest-models.js';
import {creekGeometry,createRipples,rippleUniforms} from '../static/js/forest-water.js';
import {createPlanting} from '../static/js/forest-planting.js';
import {ARCHERY,BEACH,BOUNDS,CAMPFIRE,CREEK,CREEK_LEVEL_GLSL,CROSSING,CAVE,FLOAT,HOVER,RUIN,SHELTER,STONES,cameraRoom,caveFloor,creekAt,creekLevel,inCave,forestObstacles,groundHeight,openGround,plantForest,shoreDistance,soilAt,trailAt,walkHeight,waterDepth,walkable} from '../static/js/forest-layout.js';
import {allowedPosition} from '../static/js/home-navigation.js';
import {COVER,coverOf,opensAt,outline} from '../static/js/see-through.js';

const items=plantForest(),obstacles=forestObstacles(items);
const area={...BOUNDS,obstacles,inside:walkable},free=(x,z)=>allowedPosition(x,z,area,.9);
// Everywhere the robot can get to from the middle of the clearing, on a grid.
const reached=(()=>{
 const seen=new Set(['0,0']),queue=[[0,0]];
 while(queue.length){const [i,j]=queue.pop();for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=`${i+a},${j+b}`;if(!seen.has(k)&&free((i+a)*.2,(j+b)*.2)){seen.add(k);queue.push([i+a,j+b]);}}}
 return [...seen].map(k=>k.split(',').map(v=>v*.2));
})();

test('the creek stays above its bed, over the actual terrain triangles',()=>{
 const geometry=createForestTerrain(),ground=new T.Mesh(geometry,new T.MeshBasicMaterial()),ray=new T.Raycaster();ground.updateMatrixWorld();
 for(let z=9;z>-41;z-=1.13){
  const {center,width,level}=creekAt(z);
  for(const ratio of [-.6,0,.6]){
   ray.set(new T.Vector3(center+width*ratio,30,z),new T.Vector3(0,-1,0));const hit=ray.intersectObject(ground)[0];
   assert.ok(hit,`hole in the ground at ${z}`);assert.ok(hit.point.y<level-.01,`dry creek at ${z.toFixed(1)}, ${ratio}: ${hit.point.y} over ${level}`);
  }
 }
 geometry.dispose();
});

test('cells of different sizes meet without cracks',()=>{
 // Inside the map every edge belongs to exactly two triangles.
 const geometry=createForestTerrain(),index=geometry.index.array,p=geometry.attributes.position,edges=new Map();
 for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){const a=index[i+k],b=index[i+(k+1)%3],key=a<b?`${a}:${b}`:`${b}:${a}`;edges.set(key,(edges.get(key)||0)+1);}
 for(const [key,n] of edges){if(n===2)continue;const [a,b]=key.split(':'),rim=v=>[-32,36].includes(p.getX(v))||[-62,30].includes(p.getZ(v))||overCave(CAVE.x+(p.getX(v)-CAVE.x)*.8,-44.8+(p.getZ(v)+44.8)*.8);assert.ok(n===1&&rim(a)&&rim(b),`open edge at ${p.getX(a)}, ${p.getZ(a)}`);}
 assert.ok(index.length/3<30000);
});

test('the robot can go from the clearing to the waterfall, over the water and into the cave',()=>{
 assert.ok(reached.some(([x,z])=>Math.hypot(x-BEACH.x,z-BEACH.z)<1.2),'the trail is blocked');
 // It floats over the creek from the clearing's bend up to the pool, always
 // clear of the surface, with no step in the way it rises and falls.
 const afloat=reached.filter(([x,z])=>shoreDistance(x,z)<-.2);
 for(let z=6;z>-41;z-=4)assert.ok(afloat.some(p=>Math.abs(p[1]-z)<1.2),`the water is closed near ${z}`);
 for(const [x,z] of reached){
  if(waterDepth(x,z)>=FLOAT[1])assert.ok(walkHeight(x,z)>=creekLevel(z)+HOVER*.8,`sinks at ${x}, ${z}`);
  // Where it can stand it does, never deeper than its knees.
  else assert.ok(creekLevel(z)-walkHeight(x,z)<=FLOAT[1],`drowns at ${x}, ${z}`);
  for(const [a,b] of [[.1,0],[0,.1]])if(walkable(x+a,z+b,.9))assert.ok(Math.abs(walkHeight(x+a,z+b)-walkHeight(x,z))<.2,`a step at ${x}, ${z}`);
 }
 assert.ok(CROSSING.from<CROSSING.to);
 // Behind the falls: through the passage, up the temple's steps, never into a column.
 assert.ok(reached.some(([x,z])=>inCave(x,z)&&z<-48.1),'the cave is closed');assert.ok(Math.abs(caveFloor(CAVE.x,-49)-CAVE.floor-CAVE.step)<1e-6);
 for(const c of RUIN)assert.ok(!free(c.x,c.z));
 // The camera follows into the cave without a jump and stays inside it there.
 let before=cameraRoom(CAVE.x,-38);for(let z=-38;z>-50;z-=.1){const room=cameraRoom(CAVE.x,z);assert.ok(room.minZ<z&&room.maxZ>z,`no room for the camera at ${z}`);for(const k of ['minX','maxX','minZ','maxZ'])assert.ok(Math.abs(room[k]-before[k])<1.6,`${k} jumps at ${z}`);before=room;}
 assert.ok(before.maxZ<-43&&before.ceiling<CAVE.floor+3.6);
 for(const {x,z} of STONES)assert.ok(Math.abs(x-trailAt(z))<.5);
 // Straight down the middle of the trail nothing makes it step aside.
 for(let z=-6;z>-34;z-=.25)assert.ok(free(trailAt(z),z),`something on the trail at ${z}`);
 // Trees keep their feet dry.
 for(const p of items)if(/^(fig|jequitiba|cecropia|jucara|treefern)$/.test(p.kind))assert.ok(shoreDistance(p.x,p.z)>.4,`${p.kind} in the creek at ${p.x}, ${p.z}`);
});

test('the archery stand, its pick-up spot and the camp are clear of the woods',()=>{
 const {stand,stump}=ARCHERY;assert.ok(free(stand.x,stand.z));assert.ok(free(stump.x,2.95),'beside the stump');
 // Nothing solid between the stand and any place a target shows.
 for(const spot of [...ARCHERY.pop,...ARCHERY.move.flatMap(m=>[m.a,m.b])])for(const o of items){
  if(!['fig','jequitiba','cecropia','treefern'].includes(o.kind))continue;const dx=spot.x-stand.x,dz=spot.z-stand.z,t=((o.x-stand.x)*dx+(o.z-stand.z)*dz)/(dx*dx+dz*dz);
  if(t>.05&&t<.97&&!ARCHERY.peek.some(p=>p.tree.x===o.x))assert.ok(Math.hypot(stand.x+dx*t-o.x,stand.z+dz*t-o.z)>.45,`${o.kind} in the line of fire at ${o.x}, ${o.z}`);
 }
 assert.ok(!free(SHELTER.x,SHELTER.z));
});

test('trunks and shrubs stay off the paths, and the wood closes around them',()=>{
 for(const p of items)if(/^(fig|jequitiba|cecropia|shrub|heliconia|philodendron)/.test(p.kind))assert.ok(openGround(p.x,p.z)<0||ARCHERY.peek.some(t=>t.tree.x===p.x),`${p.kind} on the path at ${p.x}, ${p.z}`);
 // From the clearing, every direction ends in leaves well before the fog does.
 const bushes=items.filter(p=>/^(shrub|philodendron|heliconia|treefern|fig|jequitiba)/.test(p.kind));
 for(let i=0;i<36;i++){const a=i/36*Math.PI*2;assert.ok(bushes.some(p=>{const along=p.x*Math.sin(a)+p.z*Math.cos(a),across=Math.abs(p.x*Math.cos(a)-p.z*Math.sin(a));return along>4&&along<22&&across<1.2;}),`a gap in the woods at ${i*10} degrees`);}
});

test('the shader reads the same water level as the page',()=>{
 const run=new Function('smoothstep',`${CREEK_LEVEL_GLSL.replace('float creekLevel(float z)','return z=>')}`)((a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);});
 for(let z=CREEK.start;z>CREEK.end;z-=.7)assert.ok(Math.abs(run(z)-creekLevel(z))<1e-3);
});

test('the water surface knows its depth and its banks',()=>{
 const g=creekGeometry(),p=g.attributes.position;
 for(const name of ['position','depth','edges','flow'])for(const v of g.attributes[name].array)assert.ok(Number.isFinite(v),name);
 for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getY(i)-creekLevel(p.getZ(i)))<1e-6);
 g.dispose();
});

test('only plants in view are drawn, near ones first, far ones with the light model',()=>{
 const root=new T.Group(),box=()=>new T.BoxGeometry(),models=new Map([['fig',{solid:box()}],['fig-far',{solid:box()}]]);
 const list=[[0,-8],[1,-4],[0,-30],[0,20]].map(([x,z])=>({kind:'fig',x,z,y:0,size:1,turn:0,lean:0,shade:1}));
 const planting=createPlanting(root,list,models,{solid:new T.MeshBasicMaterial()},{near:16}),camera=new T.PerspectiveCamera(50,1,.1,100);
 camera.position.set(0,1.6,6);camera.lookAt(0,1.6,-10);camera.updateMatrixWorld();root.updateMatrixWorld();
 assert.equal(planting.update(camera),true);const [near,far]=root.children;
 assert.equal(near.count,2);assert.equal(near.instanceMatrix.array[14],-4,'the nearest first');assert.equal(far.count,1);
 assert.equal(planting.update(camera),false,'a still view costs nothing');
 camera.rotation.y+=Math.PI;camera.updateMatrixWorld();planting.update(camera);assert.equal(near.count,1);
});

test('a plant turns into its light twin little by little, and one stands in for the other only then',()=>{
 const root=new T.Group(),box=()=>new T.BoxGeometry(),models=new Map([['fig',{solid:box()}],['fig-far',{solid:box()}]]);
 const planting=createPlanting(root,[{kind:'fig',x:0,z:0,y:0,size:1,turn:0,lean:0,shade:1}],models,{solid:new T.MeshBasicMaterial()},{near:16}),camera=new T.PerspectiveCamera(50,1,.1,200),[near,far]=root.children;root.updateMatrixWorld();
 // How far it has turned into the twin: the twin itself counts as all the way.
 let last=null,turning=0;
 for(let d=70;d>6;d-=.2){
  camera.position.set(0,4.5,d);camera.updateMatrixWorld();planting.update(camera);assert.ok(near.count+far.count<2,`drawn twice at ${d.toFixed(1)} m`);
  const mesh=near.count?near:far,melt=mesh.count?mesh.geometry.attributes.melt.array[0]:3,left=melt>=2?melt-2:0,turned=melt>=2||mesh===far?1:melt,now=[left,turned];
  if(last)now.forEach((v,k)=>assert.ok(Math.abs(v-last[k])<.12,`a jump at ${d.toFixed(1)} m`));
  if(turned>0&&turned<1)turning++;last=now;
 }
 assert.ok(turning>10);assert.deepEqual(last,[0,0]);assert.equal(near.count,1);
});

test('the leaves of a plant end up exactly on those of its light twin, whatever their number',()=>{
 // Three leaves of three spans each turn into two of one span; a fourth shows another picture.
 const leaves=(places,spans,tile=()=>0)=>{const position=[],normal=[],uv=[],color=[],index=[];places.forEach((x,k)=>{const from=position.length/3;for(let i=0;i<=spans;i++)for(const side of [0,1]){position.push(x+side,i/spans*2,0);normal.push(0,0,1,0);uv.push((side+tile(k))*.25,i/spans*.5);color.push(.5,.5,.5,i/spans);}for(let i=0;i<spans;i++){const a=from+i*2;index.push(a,a+1,a+2,a+1,a+3,a+2);}});
  const geometry=new T.BufferGeometry().setIndex(index);for(const [name,data,size] of [['position',position,3],['normal',normal,4],['uv',uv,2],['color',color,4]])geometry.setAttribute(name,new T.Float32BufferAttribute(data,size));return geometry;};
 const near=leaves([0,2,5,9],3,k=>k===3?1:0),far=leaves([.4,5.5],1);rootLeaves(near);leavesOn(near,far);
 const {rest,root}=near.attributes,q=far.attributes.position,a=new T.Vector3(),b=new T.Vector3();
 for(let i=0;i<q.count;i++){a.fromBufferAttribute(q,i);let least=9;for(let k=0;k<rest.count;k++)least=Math.min(least,a.distanceTo(b.fromBufferAttribute(rest,k)));assert.ok(least<1e-5,`vertex ${i} of the twin is left bare`);}
 for(let k=0;k<24;k++){const x=rest.getX(k);assert.ok(x>.399&&x<1.401||x>5.499&&x<6.501,'on a leaf of the twin');}
 for(let k=24;k<32;k++)assert.deepEqual([rest.getX(k),rest.getY(k)],[root.getX(k),root.getY(k)],'a leaf of its own draws back to where it is held');
});

test('a rock keeps one model at every distance, and what leaves sinks instead of breaking up',()=>{
 const root=new T.Group(),box=()=>new T.BoxGeometry(),models=new Map(['rock-1','rock-1-far'].map(k=>[k,{solid:box()}]));
 const planting=createPlanting(root,[{kind:'rock-1',x:0,z:0,y:0,size:1,turn:0,lean:0,shade:1}],models,{solid:new T.MeshBasicMaterial()},{near:16}),camera=new T.PerspectiveCamera(50,1,.1,200);root.updateMatrixWorld();
 assert.equal(root.children.length,1);const [rock]=root.children;let sinking=0;
 for(let d=70;d>3;d-=.2){camera.position.set(0,2,d);camera.updateMatrixWorld();planting.update(camera);if(!rock.count)continue;const melt=rock.geometry.attributes.melt.array[0];assert.ok(melt===0||melt>=2,`melts at ${d.toFixed(1)} m`);if(melt)sinking++;}
 assert.ok(sinking>3);assert.equal(rock.count,1);
});

test('the pieces of a model are told apart, whatever its seams',()=>{
 // A box has its own vertices on each face: six patches, one piece.
 const at=x=>{const geometry=new T.BoxGeometry().translate(x,0,0),n=geometry.attributes.position.count;geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(n*4),4));return {surface:'bark',geometry,matrix:new T.Matrix4()};};
 assert.deepEqual(partsOf(joinSurfaces([at(0),at(3)])).map(part=>part.length),[24,24]);
});

test('grass grows on green ground only: not in the water, on the path or by the fire',()=>{
 const green=(x,z)=>soilAt(x,z)[2];
 for(let x=-14;x<12;x+=.7)for(let z=-41;z<11;z+=.7){const s=soilAt(x,z);assert.ok(s.every(v=>v>=0)&&s.reduce((a,b)=>a+b)<1.001,`soils at ${x}, ${z}`);if(shoreDistance(x,z)<0)assert.ok(s[2]<.05,`grass in the creek at ${x}, ${z}`);}
 for(let z=-7;z>-33;z-=.5)assert.ok(green(trailAt(z),z)<.6,`grass over the trail at ${z}`);
 // The camp is trodden earth; grass keeps to the rest of the clearing.
 for(const spot of [CAMPFIRE,SHELTER,{x:-1,z:-4.4}])assert.ok(green(spot.x,spot.z)<.1&&soilAt(spot.x,spot.z)[0]>.5,`the camp is green at ${spot.x}, ${spot.z}`);
 let lawn=0,open=0;for(let x=-7;x<6;x+=.5)for(let z=-1;z<8;z+=.5)if(openGround(x,z)>0&&shoreDistance(x,z)>1){open++;if(green(x,z)>.6)lawn++;}
 assert.ok(lawn/open>.35&&lawn/open<.85,`${lawn} of ${open} spots are green`);
});

test('surfaces of a model join into one geometry that remembers its tiles',()=>{
 const part=surface=>{const geometry=new T.BoxGeometry(),n=geometry.attributes.position.count;geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(n*4).fill(.5),4));return {surface,geometry,matrix:new T.Matrix4().makeTranslation(0,2,0)};};
 const joined=joinSurfaces([part('bark'),part('stick')]),tiles=new Set(joined.attributes.surface.array);
 assert.equal(joined.attributes.position.count,48);assert.deepEqual([...tiles],[0,5]);assert.ok(joined.boundingSphere.center.y>1.9);assert.ok(Math.max(...joined.index.array)===47);
});

test('plants stand on the ground',()=>{for(const p of items)if(p.kind!=='stone-step')assert.ok(Math.abs(p.y-groundHeight(p.x,p.z))<.6,p.kind);});

test('floating over the creek leaves rings on it, standing on the ground none',()=>{
 const uniforms=rippleUniforms(),ripples=createRipples({uniforms}),live=()=>uniforms.uRipples.value.filter(v=>v.w>0).length,z=-10,x=creekAt(z).center,y=walkHeight(x,z);
 ripples.visit({x:trailAt(z),y:0,z},1);assert.equal(live(),0);assert.equal(uniforms.uFloating.value.z,0);
 for(let i=0;i<20;i++)ripples.visit({x,y,z:z-i*.1},1+i*.05);assert.equal(uniforms.uFloating.value.z,1);assert.ok(live()>=3&&live()<=5,`${live()} rings`);
 // In the air over it, none.
 const above=rippleUniforms();createRipples({uniforms:above}).visit({x,y:y+1,z},1);assert.ok(above.uRipples.value.every(v=>v.w===0));
 // With the clock stopped (reduced motion) the water stays still.
 const still=rippleUniforms();createRipples({uniforms:still}).visit({x,y,z},0);assert.ok(still.uRipples.value.every(v=>v.w===0));
});

// What hides the robot, as the scene reads it back: 12 by 20 pixels, white where
// something stands in front of it.
test('the window opens for what hides the robot almost whole, and never flutters',()=>{
 const picture=hides=>{const p=new Uint8Array(12*20*4);for(let y=0;y<20;y++)for(let x=0;x<12;x++)if(hides(x,y))p[(y*12+x)*4]=255;return p;};
 const wall=coverOf(picture(()=>true)),nothing=coverOf(picture(()=>false)),trunk=coverOf(picture(x=>x<6)),logs=coverOf(picture((x,y)=>y<7)),corners=coverOf(picture(x=>x===0||x===11));
 assert.equal(wall,1);assert.equal(nothing,0);assert.ok(Math.abs(trunk-.5)<.01);assert.ok(logs<.4);assert.ok(corners<.12);
 assert.ok(opensAt(wall,false));
 for(const some of [nothing,trunk,logs])for(const open of [true,false])assert.equal(opensAt(some,open),false);
 const between=(COVER.open+COVER.close)/2;assert.equal(opensAt(between,true),true);assert.equal(opensAt(between,false),false);
 assert.ok(outline.length>170&&outline.length<200);
});
