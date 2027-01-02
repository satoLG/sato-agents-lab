import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createWaterSound} from '../static/js/water-sound.js';
import {BITS,LOOPS} from '../static/js/water-sound-map.js';

// A stand-in for Web Audio that only remembers what was started, and where to.
function stage(){
 const param=()=>({value:0,setTargetAtTime(v){this.value=v;}}),started=[];
 const node=extra=>({to:[],connect(to){this.to.push(to);return to;},disconnect(){},...extra});
 const context={currentTime:0,createGain:()=>node({gain:param()}),createStereoPanner:()=>node({pan:param()}),createBiquadFilter:()=>node({frequency:param(),Q:param()}),
  createBufferSource(){return node({playbackRate:param(),start(at,offset){started.push({source:this,offset});},stop(){this.stopped=true;}});}};
 const outputs={effects:{},deepFx:{},deepAmb:{}};let seed=9;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 return {context,started,outputs,water:createWaterSound(context,outputs,async name=>({name}),random)};
}
const nameOf=({source,offset})=>source.loop?source.buffer.name:Object.entries(BITS).find(([,spots])=>spots.some(([start])=>Math.abs(start-.03-offset)<.002))?.[0];
const settle=()=>new Promise(done=>setTimeout(done));
async function run(s,seconds,pose){const from=s.started.length;let n=0;for(let t=0;t<seconds;t+=1/60){s.context.currentTime+=1/60;const now=typeof pose==='function'?pose(n++):pose;s.water.hear(now,1/60);if(n%10===0||t===0)await null;}return s.started.slice(from);}
const sea=extra=>({depth:1,swim:1,boat:0,under:false,speed:0,...extra});

test('every sound on the map has its file and its licence',()=>{
 for(const name of [...Object.keys(LOOPS),'bits'])assert.ok(existsSync(new URL(`../static/audio/water/${name}.mp3`,import.meta.url)),name);
 let end=0;for(const [name,spots] of Object.entries(BITS))for(const [start,length] of spots){assert.ok(start>=end&&length>0,name);end=start+length;}
 assert.ok(readFileSync(new URL('../static/audio/water/README.md',import.meta.url),'utf8').includes('CC0'));
});

test('wading: each foot is heard, never the same take twice in a row, silent when still',async()=>{
 const s=stage();await settle();const feet=await run(s,8,n=>({water:sea({depth:.2,swim:0,speed:3.8}),steps:n%20===0?1:0}));
 assert.ok(feet.length>=20&&feet.length<=27,`${feet.length}`);assert.ok(feet.every(f=>nameOf(f)==='wade'));
 feet.slice(1).forEach((f,i)=>assert.notEqual(f.offset,feet[i].offset));assert.ok(new Set(feet.map(f=>f.offset)).size>=10);
 assert.equal((await run(s,2,{water:sea({depth:.2,swim:0})})).length,0);
});

test('the propeller turns with the boat and stops; a diver has the deep and its bubbles',async()=>{
 const s=stage();await settle();await run(s,.2,{water:sea()});await settle();
 const sail=await run(s,2,{water:sea({boat:1,speed:6})});assert.deepEqual(sail.filter(f=>f.source.loop).map(nameOf),['propeller']);
 await run(s,3,{water:sea()});assert.ok(sail.find(f=>f.source.loop).source.stopped);
 s.water.event('dive',{depth:3});const dive=await run(s,6,{under:true,water:sea({under:true,speed:4})}),names=dive.map(nameOf);
 assert.ok(names.includes('deep')&&names.includes('bubbles')&&!names.includes('wade'));
 // Silencing the ambience takes the deep and leaves the robot.
 const bed=dive.find(f=>nameOf(f)==='deep').source;await run(s,3,{under:true,quiet:true,water:sea({under:true,speed:4})});assert.ok(bed.stopped);
 s.water.stop();const after=s.started.length;assert.equal(s.water.event('splash',{speed:8}),false);assert.equal(s.started.length,after);
});

test('splashes by force; plants are not a machine gun; dry moves are left to others',async()=>{
 const s=stage();assert.equal(s.water.event('splash',{speed:8,depth:1}),false,'not loaded yet');await settle();
 const heard=(kind,data)=>{s.context.currentTime+=2;const from=s.started.length,done=s.water.event(kind,data);return [done,...s.started.slice(from).map(nameOf)];};
 assert.deepEqual(heard('splash',{speed:2,depth:1}),[true,'plop']);assert.deepEqual(heard('splash',{speed:6,depth:1}),[true,'splash']);assert.deepEqual(heard('splash',{speed:14,depth:1}),[true,'plunge']);
 assert.deepEqual(heard('splash',{slam:true,depth:1}),[true,'plunge','dive']);assert.deepEqual(heard('jump',{depth:0}),[false]);assert.deepEqual(heard('hit',{depth:1}),[false]);
 for(const kind of ['bush','grass']){s.context.currentTime+=2;const from=s.started.length;for(let i=0;i<60;i++){s.context.currentTime+=1/60;assert.equal(s.water.event(kind,{speed:7}),true);}const n=s.started.length-from;assert.ok(n>=3&&n<=4,`${kind} ${n}`);}
});
