import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {CAMPFIRE,CAVE,FALLS,creekAt,trailAt} from '../static/js/forest-layout.js';
import {BITS,EDGE,LOOPS} from '../static/js/forest-sound-map.js';
import {bedsAt,createForestSound,creekNear,panTo,underfoot} from '../static/js/forest-sound.js';

test('each place is heard where it is',()=>{
 const camp=bedsAt(CAMPFIRE.x-1.2,CAMPFIRE.z),creek=bedsAt(creekAt(-10).center,-10),pool=bedsAt(FALLS.x,-39.5),cave=bedsAt(CAVE.x,-47.5);
 assert.ok(camp.fire>.6&&camp.fire>creek.fire*3&&pool.fire<.01);
 assert.ok(creek.creek>.5&&creek.creek>camp.creek*2);
 assert.ok(pool.falls>.75&&camp.falls>.01&&camp.falls<.1,'a murmur at the camp, a roar at the pool');
 assert.ok(cave.creek<.05&&cave.day<.15&&cave.leaves<.15&&cave.falls>.3&&cave.fallsTone<2000,'in the cave the falls come through, dull');
 // The falls only grow on the way to them, with no jump.
 let before=0;for(let z=-5;z>-39;z-=.25){const {falls}=bedsAt(trailAt(z),z);assert.ok(falls>=before-.002&&falls-before<.06,`falls at ${z}`);before=falls;}
 let last=bedsAt(CAVE.x,-41);for(let z=-41;z>-49;z-=.05){const now=bedsAt(CAVE.x,z);for(const k of ['creek','falls','day','inside'])assert.ok(Math.abs(now[k]-last[k])<.06,`${k} jumps at ${z}`);last=now;}
});

test('day and night trade voices',()=>{
 const day=bedsAt(0,2,0),night=bedsAt(0,2,1);assert.ok(day.day>.8&&day.night===0&&night.night>.8&&night.day===0);
});

test('the robot sounds like what it goes over, and sides follow the camera',()=>{
 assert.equal(underfoot(creekAt(-10).center,-10),'glide');assert.equal(underfoot(FALLS.x,-38),'glide');assert.equal(underfoot(CAVE.x,-46),'gravel');
 assert.equal(underfoot(-1,-4.5),'litter','the camp is bare earth');
 const kinds=new Set();for(let x=-7;x<4;x+=.5)for(let z=-6;z<7;z+=.5)kinds.add(underfoot(x,z));assert.ok(kinds.has('grass')&&kinds.has('litter'));
 assert.ok(panTo(0,0,{x:3,z:0},0)>.5&&panTo(0,0,{x:3,z:0},Math.PI)<-.5&&Math.abs(panTo(0,0,{x:0,z:-9},0))<1e-9);
 const near=creekNear(3,-10);assert.ok(near.d<3&&near.x>3);
});

test('every sound on the map has its file',()=>{
 for(const name of [...Object.keys(LOOPS),'bits'])assert.ok(existsSync(new URL(`../static/audio/forest/${name}.mp3`,import.meta.url)),name);
 let end=0;for(const [name,spots] of Object.entries(BITS))for(const [start,length] of spots){assert.ok(start>=end&&length>0,name);end=start+length;}
 assert.ok(EDGE>.1&&readFileSync(new URL('../static/audio/forest/README.md',import.meta.url),'utf8').includes('CC0'));
});

// A stand-in for Web Audio that only remembers what was started.
function fakeContext(){
 const param=()=>({value:0,setTargetAtTime(v){this.value=v;}}),started=[];
 const node=extra=>({connect(to){return to;},disconnect(){},...extra});
 const context={currentTime:0,sampleRate:8000,state:'running',started,
  createGain:()=>node({gain:param()}),createConvolver:()=>node({}),createStereoPanner:()=>node({pan:param()}),createBiquadFilter:()=>node({frequency:param(),Q:param()}),
  createDynamicsCompressor:()=>node({threshold:param(),ratio:param(),attack:param(),release:param()}),
  createBuffer:(channels,n)=>({getChannelData:()=>new Float32Array(n)}),
  createBufferSource(){const source=node({playbackRate:param(),start(at,offset){started.push({source:this,at:context.currentTime,offset});},stop(at){this.stopped=at;}});return source;}};
 return context;
}
const nameAt=offset=>Object.entries(BITS).find(([,spots])=>spots.some(([start])=>Math.abs(start-.04-offset)<.002))?.[0];

test('a walk to the cave: steps, water, the falls and the echo, one voice per bed',async()=>{
 const context=fakeContext();let seed=9;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const forest=createForestSound(context,{ambient:{},effects:{}},async name=>({name}),random);await new Promise(done=>setTimeout(done));
 const walk=async(from,to,seconds)=>{for(let t=0;t<seconds;t+=.05){const u=t/seconds;context.currentTime+=.05;forest.hear({x:from[0]+(to[0]-from[0])*u,z:from[1]+(to[1]-from[1])*u,yaw:0,night:0,close:true,leaves:0},.05);await null;}};
 const heard=()=>new Set(context.started.map(s=>nameAt(s.offset)));
 await walk([-1,-1],[-1,-1],1);assert.ok(!['grass','litter','glide'].some(k=>heard().has(k)),'standing still is silent');
 await walk([-1,-4.5],[1,-4.8],1);assert.ok(heard().has('litter'));
 await walk([2.2,-36],[2.2,-41],2);assert.ok(heard().has('glide')&&!heard().has('plunge'));
 await walk([2.2,-41],[2.2,-46],2);assert.ok(heard().has('plunge')&&heard().has('gravel'));
 await walk([2.2,-47],[2.2,-47],9);assert.ok(heard().has('drip'));
 const beds=context.started.filter(s=>s.source.loop);assert.equal(new Set(beds.map(s=>s.source.buffer.name)).size,beds.length,'a bed plays twice');
 assert.ok(!forest.loops.has('fire'),'the fire is out of reach');
 // The settings can silence the wood and leave the robot's steps.
 const before=context.started.length;for(let t=0;t<30;t+=.05){context.currentTime+=.05;forest.hear({x:0,z:-1+Math.sin(t*.7),yaw:0,night:0,close:true,leaves:0,quiet:true},.05);await null;}
 const since=new Set(context.started.slice(before).filter(s=>!s.source.loop).map(s=>nameAt(s.offset)));assert.ok(since.has('litter')||since.has('grass'));for(const wild of ['bird','frog','creak','drip'])assert.ok(![...since].some(name=>name?.startsWith(wild)),wild);
 const count=context.started.length;forest.stop();forest.hear({x:0,z:0,yaw:0,close:true},.05);assert.equal(context.started.length,count);
 assert.ok(beds.every(s=>s.source.stopped!==undefined||!forest.loops.size));
});
