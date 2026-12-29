import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../static/vendor/three.module.min.js';

// The robot's grain texture draws on a canvas; node has none.
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){}})})};
globalThis.self??=globalThis;
const {crossings}=await import('./cloth-crossings.mjs');
const {createCompanionBot,poseCompanion}=await import('../static/js/companion-bot.js');
const {createSceneArt}=await import('../static/js/scene-art.js');
const {createCloak}=await import('../static/js/companion-cloak.js');
const {createSpawn,SPAWN_SECONDS,SPAWN_STAGES,bounceTrack}=await import('../static/js/companion-spawn.js');
const {GLTFLoader,MeshoptDecoder}=await import('../static/vendor/gltf-loader.module.js');

// The versioned cloak, without its images (node cannot decode them).
async function cloakModel(){
 const file=readFileSync(new URL('../static/models/companion/cloak.glb',import.meta.url)),data=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);loader.register(()=>({name:'no-images',loadTexture:()=>Promise.resolve(new T.Texture())}));
 return new Promise((resolve,reject)=>loader.parse(data,'',gltf=>resolve(gltf.scene),reject));
}
async function stage(){
 const world=new T.Scene(),art=createSceneArt(),rig=createCompanionBot(art,{});rig.root.rotation.y=.12;world.add(rig.root);
 const cloak=createCloak(rig,await cloakModel());
 const looseArms=rig.arms.map(arm=>{const mesh=new T.Mesh(arm.mesh.geometry,arm.mesh.material);world.add(mesh);return mesh;});
 return {world,rig,cloak,looseArms};
}
// Runs the entrance at 60 fps the way home-scene does, calling probe(age).
function play({rig,cloak,looseArms},until,probe,cues=[],{home=new T.Vector3(),yaw=0,floor=()=>home.y,onImpact}={}){
 const spawn=createSpawn({rig,cloak,looseArms,home,yaw,floor,onImpact,onCue:kind=>cues.push(kind)});
 const dt=1/60;let finished=false;
 for(let age=0;age<=until;age+=dt){
  poseCompanion(rig,age,dt,{});rig.root.rotation.set(0,yaw+.12,0);
  let name='settled';
  if(age<SPAWN_SECONDS)name=spawn.update(age);else{if(!finished){spawn.finish();finished=true;}rig.root.position.copy(home).y+=Math.sin(age*1.65)*.045;}
  rig.root.updateMatrixWorld(true);
  if(cloak.group.visible&&rig.root.visible)cloak.update(dt,{floor:floor(rig.root.position.x,rig.root.position.z),arms:looseArms.filter(mesh=>mesh.visible)});
  probe?.(age,name);
 }
 return cues;
}
const ballCentre=rig=>new T.Vector3().setFromMatrixPosition(rig.spine.matrixWorld);

test('a dropped part bounces lower each time and comes to rest on the floor',()=>{
 const track=bounceTrack({y0:3,v0:2,floor:.5,e:.4});
 assert.ok(track.impacts.length>=2);assert.equal(track.at(track.settle+1),.5);
 const peaks=track.impacts.slice(0,-1).map((hit,i)=>{let top=0;for(let t=hit.at;t<track.impacts[i+1].at;t+=.002)top=Math.max(top,track.at(t));return top;});
 for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1]);
});

test('the entrance plays the five scenes in order, with every sound of the script',async()=>{
 const scene=await stage(),seen=[];
 const cues=play(scene,SPAWN_SECONDS+.5,(age,name)=>{if(seen.at(-1)!==name)seen.push(name);});
 assert.deepEqual(seen,SPAWN_STAGES.map(([name])=>name));
 for(const kind of ['skyFall','thump','poc','toc','cloakFwoosh','cloakPlop','rustle','hum','zap','chord'])assert.ok(cues.includes(kind),kind);
 assert.ok(cues.indexOf('skyFall')<cues.indexOf('thump')&&cues.indexOf('cloakPlop')<cues.indexOf('zap'));
});

test('the ball lands facing the camera with the LEDs dark, which come on only at the reveal',async()=>{
 const scene=await stage(),{rig}=scene;let landed=null,darkUntil=0,litAt=Infinity;
 play(scene,SPAWN_SECONDS+.2,(age,name)=>{
  if(age>3.7&&age<3.75)landed={centre:ballCentre(rig),yaw:rig.spine.rotation.y,roll:rig.spine.rotation.z};
  if(rig.face.power<.01)darkUntil=age;else litAt=Math.min(litAt,age);
 });
 assert.ok(Math.abs(landed.centre.y-.54)<.01,'resting on the floor');assert.ok(Math.abs(landed.yaw)<.05,'visor to the camera');
 assert.ok(darkUntil>7.65&&litAt>7.7&&litAt<7.85,`eyes on at ${litAt}`);
});

test('the falling cloak covers the ball and the arms, then the hood ends on the head',async()=>{
 const scene=await stage(),{rig,cloak,looseArms}=scene;let covered=null,lowest=Infinity;
 play(scene,SPAWN_SECONDS+2,(age)=>{
  if(cloak.group.visible)lowest=Math.min(lowest,cloak.stats().low);
  if(age>5.15&&age<5.17){
   // Over the ball and each arm there is cloth.
   const p=cloak.positions,over=point=>{for(let i=0;i<p.length;i+=3)if(Math.hypot(p[i]-point.x,p[i+2]-point.z)<.12&&p[i+1]>point.y)return true;return false;};
   covered={ball:over(ballCentre(rig).add(new T.Vector3(0,.54,0))),arms:looseArms.map(arm=>over(arm.getWorldPosition(new T.Vector3())))};
  }
 });
 assert.equal(covered.ball,true);assert.deepEqual(covered.arms,[true,true]);
 assert.ok(lowest>=0,'never through the floor');
 const {bad,high}=cloak.stats();assert.equal(bad,0);
 const top=ballCentre(rig).y+.54;assert.ok(high>top&&high<top+.5,`hood above the ball (${high.toFixed(2)})`);
 assert.equal(cloak.attach,1);
});

// The particles of each triangle: the drawn vertices lie on them once worn.
function clothTriangles({rig,cloak}){
 cloak.wear();rig.root.updateMatrixWorld(true);cloak.update(0);
 const p=cloak.positions,at=new Map(),key=(x,y,z)=>[x,y,z].map(v=>Math.round(v*1e4)).join(),v=new T.Vector3(),out=[];
 // The capelet and the robe may share a spot: a particle of each, no matter which.
 for(let i=0;i<p.length;i+=3)at.set(key(p[i],p[i+1],p[i+2]),i/3);
 cloak.group.updateWorldMatrix(true,true);
 cloak.group.traverse(o=>{if(!/^cloak-(robe|cape|cowl)$/.test(o.name))return;const position=o.geometry.getAttribute('position');for(const i of o.geometry.index.array){v.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);let id;for(const dx of [0,-1,1])for(const dy of [0,-1,1])for(const dz of [0,-1,1])id??=at.get([Math.round(v.x*1e4)+dx,Math.round(v.y*1e4)+dy,Math.round(v.z*1e4)+dz].join());assert.notEqual(id,undefined);out.push(id);}});
 return out;
}
test('the cloak floats down open: it never folds through itself, and is taken from the air without a jolt',async()=>{
 const scene=await stage(),{cloak}=scene,triangles=clothTriangles(scene),worn=crossings(cloak.positions,triangles);
 cloak.group.visible=false;
 let most=0,next=2.5,before=null,speeds=null,jolt=0,lastHigh=Infinity;
 play(scene,8,age=>{
  if(!cloak.group.visible)return;const p=cloak.positions;
  if(age>=next&&age<7){next+=.3;most=Math.max(most,crossings(p,triangles));}
  // Always on its way down, and slower and slower.
  const {high}=cloak.stats();if(age<4.8){assert.ok(high<lastHigh+.004,`it rises at ${age.toFixed(2)} s`);lastHigh=high;}
  const now=Float32Array.from(p);
  if(before){const speed=now.map((v,i)=>(v-before[i])*60);if(speeds&&age>3.6){let sum=0;for(let i=0;i<speed.length;i+=3)sum+=Math.hypot(speed[i]-speeds[i],speed[i+1]-speeds[i+1],speed[i+2]-speeds[i+2]);jolt=Math.max(jolt,sum/(speed.length/3));}speeds=speed;}
  before=now;
 });
 // As worn, the layers of the torn cloak already touch here and there; the
 // crumpled fall it had before went up to twenty times that.
 assert.ok(most<worn*1.8,`${most} crossings, ${worn} when worn`);
 assert.ok(jolt<.5,`${jolt.toFixed(2)} m/s from one frame to the next`);
});

test('its parts fall from the sky onto the ground of wherever it lands, facing the camera there',async()=>{
 const scene=await stage(),{rig,cloak,looseArms}=scene,home=new T.Vector3(29,-1.4,78),yaw=-.82,floor=(x,z)=>-1.4+.1*(x-29),hits=[];let start=null,rest=null;
 play(scene,SPAWN_SECONDS+2,age=>{
  if(age>.13&&!start)start=ballCentre(rig);
  if(age>3.7&&age<3.72)rest={ball:ballCentre(rig),arms:looseArms.map(arm=>arm.position.clone())};
 },[],{home,yaw,floor,onImpact:hit=>hits.push(hit)});
 assert.ok(start.y>home.y+12,'from high up');
 // Seen from the camera: right is (cos,-sin) of the yaw, towards it (sin,cos).
 const side=v=>(v.x-home.x)*Math.cos(yaw)-(v.z-home.z)*Math.sin(yaw),near=v=>(v.x-home.x)*Math.sin(yaw)+(v.z-home.z)*Math.cos(yaw);
 assert.ok(near(start)<-10,'out of the sky behind');assert.ok(Math.abs(side(rest.ball))<.1&&Math.abs(near(rest.ball))<.1);
 assert.ok(side(rest.arms[0])<-.4&&side(rest.arms[1])>.4,'an arm on each side of it');
 for(const arm of rest.arms)assert.ok(Math.abs(arm.y-floor(arm.x,arm.z)-.07)<.02,'lying on the slope');
 assert.ok(hits.length>=6);for(const hit of hits){assert.ok(Math.abs(hit.y-floor(hit.x,hit.z))<1e-6);assert.ok(Math.hypot(hit.x-home.x,hit.z-home.z)<2);}
 const {bad,low,high}=cloak.stats();assert.equal(bad,0);assert.ok(low>home.y-.1&&high<home.y+2.4);
 const p=cloak.positions;let far=0;for(let i=0;i<p.length;i+=3)far=Math.max(far,Math.hypot(p[i]-home.x,p[i+2]-home.z));assert.ok(far<1.2,'worn where it stands');
});

test('the worn cloak swings behind a moving robot and catches up after a jump',async()=>{
 const scene=await stage(),{rig,cloak}=scene;cloak.group.visible=true;cloak.wear();
 // The same particles throughout: the low part of the robe as worn.
 const hemSet=[];for(let i=0;i<cloak.positions.length;i+=3)if(cloak.positions[i+1]<.4)hemSet.push(i);
 const hem=()=>{const p=cloak.positions;let z=0;for(const i of hemSet)z+=p[i+2];return z/hemSet.length;};
 const dt=1/60;for(let i=0;i<60;i++){poseCompanion(rig,i*dt,dt,{});rig.root.updateMatrixWorld(true);cloak.update(dt);}
 const still=hem();
 for(let i=0;i<20;i++){rig.root.position.z+=2*dt;poseCompanion(rig,1+i*dt,dt,{});rig.root.updateMatrixWorld(true);cloak.update(dt);}
 const lag=rig.root.position.z-(hem()-still);assert.ok(lag>.005,`the hem trails when it moves (${lag.toFixed(3)})`);
 for(let i=0;i<90;i++){poseCompanion(rig,2+i*dt,dt,{});rig.root.updateMatrixWorld(true);cloak.update(dt);}
 assert.ok(Math.abs(rig.root.position.z-(hem()-still))<.03,'and catches up once it stops');
 rig.root.position.set(5,0,-3);rig.root.updateMatrixWorld(true);cloak.update(dt);
 const {low,high}=cloak.stats();assert.ok(low>-.05&&high<2.3);
 const p=cloak.positions;let far=0;for(let i=0;i<p.length;i+=3)far=Math.max(far,Math.hypot(p[i]-5,p[i+2]+3));assert.ok(far<1.2,'all of it came along');
});

test('with reduced motion the cloak is worn rigidly',async()=>{
 const world=new T.Scene(),rig=createCompanionBot(createSceneArt(),{});world.add(rig.root);
 const cloak=createCloak(rig,await cloakModel(),{reduced:()=>true});cloak.group.visible=true;
 rig.root.position.x=3;rig.root.updateMatrixWorld(true);cloak.update(1/60);const first=Float32Array.from(cloak.positions);
 cloak.update(1/60);assert.deepEqual(Array.from(cloak.positions),Array.from(first));
});

test('jumping, falling and twirling, the cloak stays on: never over the hood, never flat out',async()=>{
 const {rig,cloak}=await stage(),dt=1/60;cloak.group.visible=true;cloak.wear();cloak.attach=1;
 let y=0,vy=0,yaw=.12,raised=-Infinity,widest=0,hem=null;
 for(let t=0;t<4;t+=dt){
  if(Math.abs(t-.6)<dt/2)vy=9.5;if(Math.abs(t-1.1)<dt/2)vy=8.8;
  vy-=(vy>0?23:31)*dt;y=Math.max(0,y+vy*dt);if(y===0)vy=0;const twirl=Math.min(1,Math.max(0,(t-1.1)/.5));yaw=.12+Math.PI*2*twirl*twirl*(3-2*twirl)+(t>2.6?Math.PI*Math.min(1,(t-2.6)/.2):0);
  poseCompanion(rig,t,dt,{});rig.root.position.y=y;rig.root.rotation.y=yaw;rig.root.updateMatrixWorld(true);cloak.update(dt,{floor:0});
  const p=cloak.positions,centre=ballCentre(rig).y;hem??=[...Array(cloak.particles).keys()].sort((a,b)=>p[a*3+1]-p[b*3+1]).slice(0,240);
  // The hem, in the mean, against the middle of the ball.
  raised=Math.max(raised,hem.reduce((sum,i)=>sum+p[i*3+1],0)/hem.length-centre);for(let i=0;i<cloak.particles;i++)widest=Math.max(widest,Math.hypot(p[i*3],p[i*3+2]));
 }
 assert.equal(cloak.stats().bad,0);assert.ok(raised<-.3,`the hem goes up to ${raised.toFixed(2)}`);assert.ok(widest<1.2,`${widest.toFixed(2)} m wide`);
});
