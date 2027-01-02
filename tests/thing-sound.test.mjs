import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createThingSound,thingFile} from '../static/js/thing-sound.js';
import {BITS,LOOPS} from '../static/js/thing-sound-map.js';

// A stand-in for Web Audio that only remembers what was started.
function stage(){
 const param=()=>({value:0,setTargetAtTime(v){this.value=v;}}),started=[];
 const node=extra=>({connect:to=>to,disconnect(){},...extra});
 const context={currentTime:0,sampleRate:100,createBuffer:(c,n)=>({getChannelData:()=>new Float32Array(n)}),createConvolver:()=>node({}),
  createGain(){return node({gain:param()});},createStereoPanner:()=>node({pan:param()}),createBiquadFilter:()=>node({frequency:param(),Q:param()}),
  createBufferSource(){const n=node({playbackRate:param(),connect(to){this.first??=to;return to;},start(at,offset){started.push({source:this,at,offset});},stop(){this.stopped=true;}});return n;}};
 let seed=9;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 return {context,started,sound:createThingSound(context,{effects:{},ambient:{}},async name=>({name}),random)};
}
const nameOf=({source,offset})=>source.loop?source.buffer.name:Object.entries(BITS).find(([,spots])=>spots.some(([start])=>Math.abs(start-.02-offset)<.002))?.[0];
const settle=()=>new Promise(done=>setTimeout(done));
const at={x:0,z:0},here={x:0,z:0,yaw:0,close:true};
async function ready(){const s=stage();s.sound.hear(here,.1);await settle();return s;}
const heard=(s,kind,detail)=>{const from=s.started.length;s.context.currentTime+=3;assert.equal(s.sound.event(kind,detail),true);return s.started.slice(from);};
async function spend(s,seconds,pose){for(let t=0;t<seconds;t+=1/30){s.context.currentTime+=1/30;s.sound.hear({...here,...pose},1/30);await null;}await settle();s.sound.hear({...here,...pose},.1);}
const turning=s=>s.started.filter(({source})=>source.loop&&!source.stopped&&source.first.gain.value>.004).map(nameOf).sort();

test('every sound has its file and every recording its licence',()=>{
 for(const name of ['bits',...Object.keys(LOOPS),'leaves','day','night'])assert.ok(existsSync(new URL(`../static/audio/${thingFile(name)}.mp3`,import.meta.url)),name);
 let end=0;for(const [name,spots] of Object.entries(BITS))for(const [start,length] of spots){assert.ok(start>=end&&length>0,name);end=start+length;}
 const notes=readFileSync(new URL('../static/audio/things/README.md',import.meta.url),'utf8'),tool=readFileSync(new URL('../tools/audio/build_thing_sounds.py',import.meta.url),'utf8');
 for(const [,id] of tool.matchAll(/"(\d{6})"/g))assert.match(notes,new RegExp(`/${id}/\\).*CC0`),id);
});

test('each name the game calls is heard as what it is',async()=>{
 const s=await ready(),first=(kind,detail)=>nameOf(heard(s,kind,detail)[0]);
 assert.equal(first('grab',{what:'book',at}),'take');assert.equal(first('grab',{what:'cushion',at}),'cloth');
 assert.equal(first('throw',{what:'cushion',speed:6,at}),'whoosh');
 for(const [what,name] of [['cushion','cushion'],['book','book'],['ball','sand']])assert.equal(first('thud',{what,speed:3,at}),name);
 for(const [how,name] of [['hit','hit'],['serve','hit'],['drop','sand']])assert.equal(first('volley',{how,at}),name);
 for(const [say,name] of [['hello','kidHello'],['yes','kidYes'],['no','kidNo'],['cheer','kidCheer'],['aww','kidAww'],['effort','kidEffort']])assert.equal(first('npc',{say,at}),name);
 assert.equal(first('door',{open:true,at}),'doorOpen');assert.equal(first('door',{open:false,at}),'doorShut');
 assert.equal(s.sound.event('splash',{}),false);
});

test('a longer line is more syllables, within reason',async()=>{
 const s=await ready(),n=length=>heard(s,'npc',{say:'talk',length,at}).length;
 assert.equal(n(3),2);assert.ok(n(30)>n(12));assert.equal(n(400),8);
});

test('what barely touches is silent, contacts in a row are one blow, far is softer',async()=>{
 const s=await ready();assert.equal(heard(s,'thud',{what:'book',speed:.1,at}).length,0);
 const from=s.started.length;s.context.currentTime+=2;for(let i=0;i<12;i++){s.context.currentTime+=1/60;s.sound.event('thud',{what:'book',speed:2,at});}
 assert.ok(s.started.length-from<=2);
 assert.ok(s.sound.from({x:20,z:0}).far<.2);assert.ok(s.sound.from({x:5,z:0}).pan>0);
});

test('each place has its air, and the way through is only the dark',async()=>{
 const s=await ready();await spend(s,1,{});assert.deepEqual(turning(s),[]);
 await spend(s,1,{area:'shrine',candle:1,dark:12});assert.deepEqual(turning(s).filter(n=>n!=='void'),['candles','shrine']);
 s.sound.event('passage',{phase:'enter'});await spend(s,1,{area:'shrine',candle:1,dark:0});assert.deepEqual(turning(s),['void']);
 await spend(s,6,{area:'lookout',dark:0});assert.deepEqual(turning(s),['void']);
 s.sound.event('passage',{phase:'arrive'});await spend(s,1,{area:'lookout',dark:30});assert.deepEqual(turning(s),['city','day','leaves']);
 await spend(s,1,{area:'lookout',dark:30,quiet:true});assert.deepEqual(turning(s),[]);
 const from=s.started.length;await spend(s,2,{area:'lookout',quiet:true,steps:1});assert.ok(s.started.slice(from).every(x=>nameOf(x)==='earth'));
 s.sound.stop();assert.ok(s.started.filter(x=>x.source.loop).every(x=>x.source.stopped));
});
