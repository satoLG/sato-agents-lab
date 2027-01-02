import {BITS,EDGE,LOOPS} from './thing-sound-map.js';
import {near,panTo} from './scenic-sound.js';
import {shuffled} from './water-sound.js';

// What the robot picks up, throws and knocks over, the ball, the child, the
// doors of the tunnel; and the two places behind them, each with its air: the
// shrine and the hilltop above the town. The recordings are in
// static/audio/things; the wind, the birds and the crickets are the forest's.
//
// `outputs` are the page's buses, effects and ambient. Distances are in the
// scenery's metres, as x and z are.
const {min,max}=Math,clamp=(v,a=0,b=1)=>max(a,min(b,v)),force=(speed,most)=>clamp(speed/most);
// The least time between two of a kind, seconds.
const GAP={cushion:.12,book:.12,sand:.14,hit:.09,take:.2,cloth:.15,whoosh:.2,stone:.16,earth:.16,kidSyllable:0,kidHello:.8,kidYes:.5,kidNo:.5,kidCheer:1,kidAww:1,kidEffort:.25,doorOpen:1,doorShut:1,enter:2,arrive:2,drip:.5};
const LENGTH={...LOOPS,leaves:12,day:28,night:26},MIN_BLOW=.25,LOST=20;
const SAY={hello:'kidHello',yes:'kidYes',no:'kidNo',cheer:'kidCheer',aww:'kidAww',effort:'kidEffort'};
export const KINDS=new Set(['grab','throw','thud','volley','npc','door','passage']);
// The forest's loops are not kept twice.
export const thingFile=name=>name in LOOPS||name==='bits'?`things/${name}`:`forest/${name}`;
export function createThingSound(context,outputs,load,random=Math.random){
 let bits=null,asked=false,stopped=false,spot=null,tuned=9,crossing=0,drop=3,side=1,hall=null,echo=0;
 const live=new Set(),loops=new Map(),wanted=new Set(),last=new Map(),take=shuffled(BITS,random);
 const vary=(base,by)=>base*(1+(random()*2-1)*by),glide=(param,value,time)=>param.setTargetAtTime(value,context.currentTime,time);
 // The stones answer, in the shrine.
 function answer(){
  if(hall)return hall;const n=Math.floor(context.sampleRate*1.9),buffer=context.createBuffer(2,n,context.sampleRate);let seed=41;
  for(let c=0;c<2;c++){const data=buffer.getChannelData(c);let dull=0;for(let i=0;i<n;i++){seed=(seed*16807)%2147483647;const t=i/n;dull+=(seed/1073741823.5-1-dull)*(.42-.34*t);data[i]=dull*(1-t)**3;}}
  hall=context.createConvolver();hall.buffer=buffer;hall.connect(outputs.effects);return hall;
 }
 // Where a sound comes from: to which side, and how much of it gets here.
 function from(at){
  if(!at||!spot)return {pan:0,far:1};const d=Math.hypot(at.x-spot.x,at.z-spot.z);
  return {pan:panTo(spot.x,spot.z,at,spot.yaw||0)*.8,far:near(d,7)};
 }
 function play(kind,{loud=.5,pitch=1,pan=0,far=1,dull=16000,delay=0,loose=.06,wet=1}={}){
  const now=context.currentTime;if(!bits||stopped||now+delay-(last.get(kind)??-9)<GAP[kind])return;last.set(kind,now+delay);
  const [start,length]=take(kind),source=context.createBufferSource(),tone=context.createBiquadFilter(),gain=context.createGain(),place=context.createStereoPanner(),nodes=[source,tone,gain,place],speed=vary(pitch,loose);
  source.buffer=bits;source.playbackRate.value=speed;tone.type='lowpass';tone.Q.value=.3;tone.frequency.value=min(dull,1800+14200*far);gain.gain.value=vary(loud,loose*2)*far;place.pan.value=clamp(pan,-1,1);
  source.connect(tone).connect(gain).connect(place).connect(outputs.effects);
  if(echo*wet>.02){const send=context.createGain();send.gain.value=echo*wet;gain.connect(send).connect(answer());nodes.push(send);}
  live.add(source);source.onended=()=>{live.delete(source);for(const node of nodes)node.disconnect();};source.start(now+delay,max(0,start-.02),length+.04);
 }
 // A bed is fetched the first time it can be heard and turns only meanwhile.
 async function fetchBed(name){
  if(wanted.has(name))return;wanted.add(name);const buffer=await load(name).catch(()=>null);
  if(!buffer){wanted.delete(name);return;}if(!stopped){loops.set(name,{buffer,voice:null});tuned=9;}
 }
 function bed(name,loud,{time=.5,pan=0}={}){
  if(loud>.004)fetchBed(name);const loop=loops.get(name);if(!loop)return;
  if(!loop.voice){
   if(loud<.004)return;
   const source=context.createBufferSource(),gain=context.createGain(),place=context.createStereoPanner();source.buffer=loop.buffer;source.loop=true;source.loopStart=EDGE;source.loopEnd=EDGE+LENGTH[name];gain.gain.value=0;
   source.connect(gain).connect(place).connect(outputs.ambient);source.onended=()=>{for(const node of [source,gain,place])node.disconnect();};source.start(0,EDGE+random()*LENGTH[name]);loop.voice={source,gain,place,still:0};
  }
  const voice=loop.voice;glide(voice.gain.gain,loud,time);glide(voice.place.pan,pan,.3);
  voice.still=loud<.004?voice.still+1:0;if(voice.still>60){voice.source.stop();loop.voice=null;}
 }
 function beds({area,candle=Infinity,dark=Infinity,night=0,quiet=false}){
  const on=quiet?0:1,shrine=area==='shrine'?on:0,top=area==='lookout'?on:0,through=crossing>0?on:0,hush=through?0:1,time=through?.9:.6,t=context.currentTime;
  const gust=.65+.35*Math.sin(t*.29+1.2*Math.sin(t*.16));
  bed('shrine',.6*shrine*hush,{time});bed('candles',shrine*hush*(.1+.55*near(candle,1.1)),{time:through?.9:.25});
  // The dark breathes before one goes in, and is all there is on the way.
  bed('void',through?.8:(shrine||top)*.42*near(dark,1.5),{time:through?1.1:.5});
  bed('city',.34*top*hush,{time});bed('leaves',.17*top*hush*gust,{time:.9});bed('day',.13*top*hush*(1-night),{time});bed('night',.13*top*hush*night,{time});
 }
 function thud({what='book',speed=0,at}){
  const how=from(at),hard=force(speed,6);if(speed<MIN_BLOW)return;
  const loud=.12+.68*hard**.7;
  if(what==='ball')play('sand',{...how,loud:loud*.8,pitch:1.12});
  else if(what==='cushion')play('cushion',{...how,loud,pitch:.94+.12*hard});
  else play('book',{...how,loud:loud*.9,pitch:.94+.12*hard});
 }
 function volley({how='hit',speed=6,at}){
  const where=from(at),hard=force(speed,9);
  if(how==='drop'){play('sand',{...where,loud:.75,pitch:.92});play('hit',{...where,loud:.16,pitch:.72,dull:1400,delay:.01});}
  else if(how==='serve'){play('hit',{...where,loud:.62,pitch:.94});play('whoosh',{...where,loud:.2,pitch:1.1,delay:.03});}
  else if(how==='net')play('cloth',{...where,loud:.5,pitch:.9});
  else play('hit',{...where,loud:.42+.3*hard,pitch:.98+.1*hard});
 }
 // The child: a syllable for every few letters, its voice falling at the end.
 function npc({say='talk',length=12,at}){
  const how={...from(at),loose:.03};
  if(SAY[say]){play(SAY[say],{...how,loud:say==='effort'?.5:.78});return;}
  const n=clamp(Math.round(length/5),2,8);let wait=0;
  for(let i=0;i<n;i++){play('kidSyllable',{...how,loud:i%3?.57:.7,pitch:1.04-.1*i/n+(i===n-1?.05:0),delay:wait,loose:.06});wait+=.15+random()*.05+(random()<.18?.12:0);}
 }
 const ask=()=>{if(asked)return;asked=true;load('bits').then(buffer=>{bits=buffer;if(!buffer)asked=false;}).catch(()=>{asked=false;});};
 return {
  get ready(){return !!bits;},from,
  // True for what is heard here (KINDS): the page has no other sound for it.
  event(kind,detail={}){
   if(!KINDS.has(kind))return false;if(stopped)return true;ask();
   const how=from(detail.at),soft=detail.what!=='book';
   if(kind==='grab'){play(soft?'cloth':'take',{...how,loud:soft?.6:.5});if(!soft)play('cloth',{...how,loud:.22,pitch:1.15});}
   else if(kind==='throw'){const hard=force(detail.speed??6,8);play('whoosh',{...how,loud:.4+.3*hard,pitch:(soft?.88:1.08)+.1*hard});if(soft)play('cloth',{...how,loud:.3,pitch:1.1});}
   else if(kind==='thud')thud(detail);else if(kind==='volley')volley(detail);else if(kind==='npc')npc(detail);
   else if(kind==='door')play(detail.open===false?'doorShut':'doorOpen',{...how,loud:.75,loose:.02});
   else if(detail.phase==='arrive'){crossing=0;play('arrive',{loud:.6,loose:0,wet:0});if(spot)beds(spot);}
   else{crossing=LOST;play('enter',{loud:.7,loose:0,wet:0});if(spot)beds(spot);}
   return true;
  },
  // Every frame: where the robot is, the `area` it is in ('shrine', 'lookout',
  // none at the house), how far the nearest candle and the dark are, its steps.
  hear(pose,dt){
   if(stopped)return;spot=pose;const {area,steps=0,airborne=false,close=false,quiet=false}=pose;if(close||area)ask();
   echo=area==='shrine'?.34:0;if(crossing>0)crossing=max(0,crossing-dt);
   if(area&&close&&steps>0&&!airborne){side=-side;play(area==='shrine'?'stone':'earth',{loud:area==='shrine'?.48:.54,pan:side*.1,loose:.08});}
   if(area==='shrine'&&!crossing&&!quiet){drop-=dt;if(drop<0){drop=vary(7,.6);play('drip',{loud:.16,pan:random()*1.5-.75,pitch:vary(1,.15),wet:2.2});}}
   if((tuned+=dt)<.05)return;tuned=0;beds(pose);
  },
  stop(){
   if(stopped)return;stopped=true;const end=context.currentTime+.4;
   for(const {voice} of loops.values())if(voice){glide(voice.gain.gain,0,.08);voice.source.stop(end);}
   for(const source of live)try{source.stop(end);}catch{}loops.clear();setTimeout(()=>hall?.disconnect(),2500);
  },
 };
}
