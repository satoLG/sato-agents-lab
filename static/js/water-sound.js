import {BITS,EDGE,LOOPS} from './water-sound-map.js';

// What the robot is heard doing in the water, on it and under it, and the
// leaves and grass it brushes. The recordings are in static/audio/water; the
// place itself (surf, wind, gulls) is scenic-sound.js.
//
// `outputs` are the page's buses: `effects` and, for what is heard by a camera
// that is itself under the sea, `deepFx` and `deepAmb`, which skip the muffling
// of what comes from above: those sounds are already of down there.
const {min,max}=Math,clamp=(v,a=0,b=1)=>max(a,min(b,v));
// The least time between two of a kind, seconds.
const GAP={wade:.2,bush:.38,grass:.28,bubbles:.3,plop:.22,splash:.25,plunge:.4,dive:.5};
// Down there, those that belong to the water itself.
const OWN=new Set(['bubbles','dive']);
// Every take is heard once before any comes back, and never twice in a row.
export function shuffled(bits,random){
 const bags=new Map();
 return kind=>{
  let bag=bags.get(kind);
  if(!bag?.list.length){const list=bits[kind].map((_,i)=>i);for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}if(bag&&list.length>1&&list[list.length-1]===bag.before)list.reverse();bag={list,before:-1};bags.set(kind,bag);}
  return bits[kind][bag.before=bag.list.pop()];
 };
}
export function createWaterSound(context,outputs,load,random=Math.random){
 let bits=null,stopped=false,sunk=false,below=false,walked=0,side=1,tuned=9,breath=1.5,lap=2;
 const live=new Set(),loops=new Map(),asked=new Set(),last=new Map(),take=shuffled(BITS,random);
 const vary=(base,by)=>base*(1+(random()*2-1)*by),glide=(param,value,time)=>param.setTargetAtTime(value,context.currentTime,time);
 function play(kind,{loud=.5,pitch=1,pan=0,dull=16000,delay=0}={}){
  const now=context.currentTime;if(!bits||stopped||now-(last.get(kind)??-9)<GAP[kind])return false;last.set(kind,now);
  const [start,length]=take(kind),source=context.createBufferSource(),tone=context.createBiquadFilter(),gain=context.createGain(),place=context.createStereoPanner(),speed=vary(pitch,.07);
  source.buffer=bits;source.playbackRate.value=speed;tone.type='lowpass';tone.Q.value=.3;tone.frequency.value=dull;gain.gain.value=vary(loud,.14);place.pan.value=clamp(pan,-1,1);
  source.connect(tone).connect(gain).connect(place).connect(sunk&&OWN.has(kind)?outputs.deepFx:outputs.effects);
  live.add(source);source.onended=()=>{live.delete(source);for(const node of [source,tone,gain,place])node.disconnect();};source.start(now+delay,max(0,start-.03),length+.06);return true;
 }
 // A loop is fetched the first time it may be needed, and only turns while it
 // is heard. It has a way up (the page's effects) and a way down.
 async function ready(name){
  if(asked.has(name))return;asked.add(name);const buffer=await load(name).catch(()=>null);
  if(!buffer){asked.delete(name);return;}if(!stopped)loops.set(name,{buffer,voice:null});
 }
 function turn(name,{up=0,down=0,rate=1,dull=16000,time=.12}){
  const loop=loops.get(name);if(!loop)return;const loud=up+down;
  if(!loop.voice){
   if(loud<.01)return;
   const source=context.createBufferSource(),tone=context.createBiquadFilter(),air=context.createGain(),sea=context.createGain();
   source.buffer=loop.buffer;source.loop=true;source.loopStart=EDGE;source.loopEnd=EDGE+LOOPS[name];source.playbackRate.value=rate;tone.type='lowpass';tone.Q.value=.3;tone.frequency.value=dull;air.gain.value=sea.gain.value=0;
   source.connect(tone);tone.connect(air).connect(outputs.effects);tone.connect(sea).connect(name==='deep'?outputs.deepAmb:outputs.deepFx);
   source.onended=()=>{for(const node of [source,tone,air,sea])node.disconnect();};source.start(0,EDGE+random()*LOOPS[name]);loop.voice={source,tone,air,sea,still:0};
  }
  const voice=loop.voice;glide(voice.air.gain,up,time);glide(voice.sea.gain,down,time);glide(voice.source.playbackRate,rate,.2);glide(voice.tone.frequency,dull,.1);
  voice.still=loud<.01?voice.still+1:0;if(voice.still>30){voice.source.stop();loop.voice=null;}
 }
 const force=(speed,most)=>clamp(speed/most);
 load('bits').then(buffer=>{bits=buffer;}).catch(()=>{});
 return {
  get ready(){return !!bits;},
  // Leaves were just heard: the place need not rustle them again.
  get brushed(){return context.currentTime-(last.get('bush')??-9)<1;},
  // What the robot does (robot-motor.js). True when it was heard here.
  event(kind,{speed=0,depth=0,slam=false,under=below,pan=0,far=1}={}){
   if(!bits||stopped)return false;const wet=depth>.04;
   if(kind==='bush'){play('bush',{loud:.34+.4*force(speed,7),pitch:.94+.14*force(speed,7),pan:random()*.5-.25});return true;}
   if(kind==='grass'){play('grass',{loud:.24+.18*force(speed,7),pitch:.95+.13*force(speed,7),pan:random()*.4-.2});return true;}
   // Something else that falls in, off to a side.
   if(kind==='plop'){play(speed>4?'splash':'plop',{loud:(.4+.3*force(speed,7))*far,pitch:1.08,pan,dull:2000+14000*far});return true;}
   if(kind==='splash'){
    if(slam){play('plunge',{loud:.95,pitch:.86});play('dive',{loud:.7,pitch:.92,delay:.12});}
    else if(speed>9)play('plunge',{loud:.55+.3*force(speed-9,10)});
    else if(speed>4)play('splash',{loud:.5+.35*force(speed,10)});
    else play('plop',{loud:.45});
    return true;
   }
   if(kind==='dive'){play('dive',{loud:.75});play('bubbles',{loud:.45,delay:.35});return true;}
   if(kind==='surface'){play('splash',{loud:.4,pitch:1.1});return true;}
   if(kind==='breach'){play('splash',{loud:.7,pitch:1.04});return true;}
   if(kind==='stroke'){play('bubbles',{loud:.55,pitch:.95});return true;}
   if(kind==='swim'){play('plop',{loud:.3,pitch:.9});return true;}
   if(kind==='bottom'){play('bubbles',{loud:.6,pitch:.85});return false;}
   if(!wet)return false;
   if(kind==='dash'){if(under)play('dive',{loud:.5,pitch:1.25});else play('splash',{loud:.45,pitch:1.12});return true;}
   if(kind==='jump'){play('plop',{loud:.45,pitch:1.1});return true;}
   if(kind==='land'){play(speed>7?'splash':'plop',{loud:.35+.25*force(speed,14)});return true;}
   return false;
  },
  // Every frame: `under`, the camera is; `water`, how the robot is in it
  // ({depth,swim,boat,under,speed}, null when nobody plays); `steps` of its feet.
  hear({under=false,water=null,steps=0,airborne=false,quiet=false},dt){
   if(stopped)return;sunk=under;const {depth=0,swim=0,boat=0,speed=0}=water||{};below=!!water?.under;
   const afloat=swim>.5&&!below&&!airborne;
   if(depth>.04)ready('propeller');if(under||swim>.3||below)ready('deep');
   // In the shallows each foot is heard; the deeper, the fuller and lower.
   if(depth>.04&&swim<.5&&!below&&!airborne&&speed>.3){
    walked+=speed*dt;
    if(steps>0||walked>1.9){const d=clamp(depth/.5),fast=force(speed,7.4);side=-side;if(play('wade',{loud:(.6+.34*fast)*(.75+.35*d),pitch:1.1-.22*d+.05*fast,pan:side*.12}))walked=0;}
   }else walked=1;
   // Afloat and still, the sea laps at it; down there it lets go of some air.
   if(afloat&&speed<.6){lap-=dt;if(lap<0){lap=vary(4.2,.45);play('plop',{loud:.13,pitch:.85,dull:2600,pan:random()*.5-.25});}}
   if(below){breath-=dt*(.5+.5*force(speed,5));if(breath<0){breath=vary(2.6,.5);play('bubbles',{loud:.3,pitch:vary(1,.12),pan:random()*.5-.25});}}else breath=1;
   if((tuned+=dt)<.05)return;tuned=0;
   const push=below?.2+.34*force(speed,6.2):afloat||boat>.05?.68*clamp(boat)*force(speed,6.9)**.7:0,far=below&&!under;
   turn('propeller',{up:under?0:push*(far?.7:1),down:under?push:0,rate:.72+.5*force(speed,6.9),dull:far?900:below?2200:6500});
   turn('deep',{down:under&&!quiet?1.1:0,time:under?.5:.12});
  },
  stop(){
   if(stopped)return;stopped=true;const end=context.currentTime+.3;
   for(const {voice} of loops.values())if(voice){glide(voice.air.gain,0,.06);glide(voice.sea.gain,0,.06);voice.source.stop(end);}
   for(const source of live)try{source.stop(end);}catch{}loops.clear();
  },
 };
}
