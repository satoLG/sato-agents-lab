import {CAMPFIRE,CAVE,CREEK,FALLS,creekAt,creekRapid,shoreDistance,smoothstep,soilAt} from './forest-layout.js';
import {BITS,EDGE,LOOPS} from './forest-sound-map.js';

// How the forest sounds from where the robot stands. Every place has its own
// voice: the creek from its nearest bend, the falls from afar as a low murmur
// and up close as a roar, the fire by the camp, the wind in the crowns, birds
// by day, crickets, frogs and an owl by night. The robot answers to what it
// goes through: grass, dry leaves, shrubs, pebbles, water, the falls, and the
// echo of the cave. The sounds come from tools/audio/build_forest_sounds.py.
const {hypot,min,max,sin,cos,atan2}=Math;

// ---- what is heard, in numbers (no audio here, so it can be tested) --------
const near=(d,half,power=2)=>1/(1+(d/half)**power);
// The nearest stretch of the creek, and how lively the water is there.
export function creekNear(x,z){
 let best={d:1e9,x,z,lively:0};
 for(let k=-9;k<=9;k++){const cz=min(CREEK.start,max(CREEK.end,z+k*.9)),{center,width}=creekAt(cz),cx=center+min(width,max(-width,x-center)),d=hypot(cx-x,cz-z);if(d<best.d)best={d,x:cx,z:cz,lively:0};}
 for(let k=-4;k<=4;k++)best.lively=max(best.lively,creekRapid(best.z+k*.6)*(1-Math.abs(k)*.15));
 return best;
}
// The loudness of each bed at a spot, 0 to 1. `inside` is how deep in the cave.
export function bedsAt(x,z,night=0){
 const inside=depthIn(x,z),creek=creekNear(x,z),toFalls=hypot(x-FALLS.x,z-FALLS.z),toFire=hypot(x-CAMPFIRE.x,z-CAMPFIRE.z);
 return {
  inside,creek:near(creek.d,2.4,1.5)*(.62+.38*creek.lively)*(1-.93*inside),falls:near(toFalls,6.5,1.7),fire:near(toFire,2.1),
  leaves:(1-.35*night)*(1-.92*inside),day:(1-night)*(1-.9*inside)*(1-.45*near(toFalls,6)),night:night*(1-.9*inside)*(1-.45*near(toFalls,6)),
  // What the air and the rock take from the falls: a murmur far off, dull behind the water.
  fallsTone:(650+11500*near(toFalls,9,2))*(1-inside)+1500*inside,places:{creek,falls:FALLS,fire:CAMPFIRE},
 };
}
const depthIn=(x,z)=>Math.abs(x-CAVE.x)<4.2?smoothstep(-z,43.3,45.6):0;
// What the robot is moving over.
export function underfoot(x,z){
 if(z<-43.6)return 'gravel';
 if(shoreDistance(x,z)<0&&z>CREEK.end-.6)return 'glide';
 const [litter,pebbles,lawn]=soilAt(x,z);
 return pebbles>.45?'gravel':lawn>.45?'grass':'litter';
}
// Left (-1) or right (1) of whoever looks along `yaw`, from the robot's place.
export function panTo(x,z,at,yaw){
 const dx=at.x-x,dz=at.z-z,d=hypot(dx,dz);if(d<.01)return 0;
 return sin(atan2(dx,-dz)-yaw)*min(1,d/2.5)*.85;
}

// ---- the mixer -------------------------------------------------------------
const BED={creek:.8,falls:1,fire:.9,leaves:.52,day:.6,night:.42},FAR=.6;
// How much of it all reaches the settings' sliders: the wood behind, the robot a
// little ahead of it.
const WOOD=.4,TOUCH=.55;
const VOICES={day:[['thrush',3],['kiskadee',2],['tanager',3],['bellbird',1]],night:[['potoo',1],['owl',2],['treefrog',4],['hammer',3]]};
// `buses` are the page's: `ambient` for the wood itself, `effects` for what the
// robot stirs. Each has its own echo, so one can be silent without the other.
export function createForestSound(context,buses,load,random=Math.random){
 const tail=echo(),wood=bus(buses.ambient,0),touched=bus(buses.effects,TOUCH);
 function bus(output,level){
  const out=context.createGain(),wet=context.createGain(),room=context.createConvolver(),squeeze=context.createDynamicsCompressor();
  out.gain.value=level;squeeze.threshold.value=-14;squeeze.ratio.value=3;squeeze.attack.value=.01;squeeze.release.value=.25;
  room.buffer=tail;wet.connect(room).connect(out);out.connect(squeeze).connect(output);return {out,wet,end(){for(const node of [out,wet,room,squeeze])node.disconnect();}};
 }
 const loops=new Map(),wanted=new Map(),live=new Set();let bits=null,stopped=false,pose=null,last=null,next={bird:2,creak:9,drip:1,pop:0},strideLeft=.2,rubbed=-9,idle=0,wasWet=false,wasBehind=false;
 // The cave's echo: a dense, dark tail.
 function echo(){
  const n=Math.floor(context.sampleRate*2.1),buffer=context.createBuffer(2,n,context.sampleRate);let seed=77;
  for(let c=0;c<2;c++){const data=buffer.getChannelData(c);let dull=0;for(let i=0;i<n;i++){seed=(seed*16807)%2147483647;const t=i/n,cut=.5-.42*t;dull+=(seed/1073741823.5-1-dull)*cut;data[i]=dull*(1-t)**3.2*(i<context.sampleRate*.012?i/(context.sampleRate*.012):1);}}
  return buffer;
 }
 const glideTo=(param,value,time=.18)=>param.setTargetAtTime(value,context.currentTime,time);
 // A bed starts the first time it can be heard, and stops when it no longer can.
 async function bed(name){
  if(wanted.has(name))return;wanted.set(name,true);
  const buffer=await load(name).catch(()=>null);if(stopped||!wanted.has(name))return;if(!buffer){wanted.delete(name);return;}
  const source=context.createBufferSource(),tone=context.createBiquadFilter(),gain=context.createGain(),pan=context.createStereoPanner(),send=context.createGain();
  source.buffer=buffer;source.loop=true;source.loopStart=EDGE;source.loopEnd=EDGE+LOOPS[name];tone.type='lowpass';tone.frequency.value=16000;tone.Q.value=.3;gain.gain.value=0;send.gain.value=0;
  source.connect(tone).connect(gain).connect(pan).connect(wood.out);gain.connect(send).connect(wood.wet);source.start(0,EDGE+random()*LOOPS[name]);
  loops.set(name,{source,tone,gain,pan,send});if(pose)place(pose);
 }
 function drop(name){wanted.delete(name);const voice=loops.get(name);if(!voice)return;loops.delete(name);glideTo(voice.gain.gain,0,.3);voice.source.stop(context.currentTime+1.5);}
 function place({x,z,yaw,night=0,quiet=false}){
  const beds=bedsAt(x,z,night),t=context.currentTime,gust=.62+.38*sin(t*.31+1.3*sin(t*.17))*sin(t*.13+.8);
  for(const name of Object.keys(BED)){
   const loud=quiet?0:beds[name]*(name==='leaves'?gust:1);
   if(loud>.012)bed(name);else if(loud<.004)drop(name);
   const voice=loops.get(name);if(!voice)continue;
   glideTo(voice.gain.gain,loud*BED[name],name==='leaves'?.9:.18);
   glideTo(voice.tone.frequency,name==='falls'?beds.fallsTone:(name==='creek'?2600+11000*beds.creek:15000)*(1-.86*beds.inside));
   const at=beds.places[name];if(at)glideTo(voice.pan.pan,panTo(x,z,at,yaw)*(name==='falls'?.55:1));
   glideTo(voice.send.gain,beds.inside*(name==='falls'?.5:.3));
  }
  return beds;
 }
 // One short sound: which, how loud, where, how far.
 function play(name,{loud=1,pan=0,pitch=1,dull=16000,echo:amount=0,delay=0,to=touched}={}){
  if(!bits||stopped||context.state==='suspended'&&!context.startRendering)return;
  const spots=BITS[name],spot=spots[Math.floor(random()*spots.length)],at=context.currentTime+delay,length=spot[1]/pitch+.05;
  const source=context.createBufferSource(),tone=context.createBiquadFilter(),gain=context.createGain(),side=context.createStereoPanner();
  source.buffer=bits;source.playbackRate.value=pitch;tone.type='lowpass';tone.frequency.value=dull;gain.gain.value=loud;side.pan.value=max(-1,min(1,pan));
  source.connect(tone).connect(gain).connect(side).connect(to.out);const nodes=[source,tone,gain,side];
  if(amount>0){const send=context.createGain();send.gain.value=amount;gain.connect(send).connect(to.wet);nodes.push(send);}
  live.add(source);source.onended=()=>{live.delete(source);for(const node of nodes)node.disconnect();};source.start(at,max(0,spot[0]-.04),spot[1]+.1);
 }
 const vary=(base,by)=>base*(1+(random()*2-1)*by);
 function pick(list){let r=random()*list.reduce((sum,[,w])=>sum+w,0);for(const [name,w] of list)if((r-=w)<0)return name;return list[0][0];}
 // The wood's own voices, now and then, each from somewhere around.
 function chance(dt,{x,z,yaw,night=0},beds){
  for(const key in next)next[key]-=dt;
  if(next.bird<0){
   next.bird=night>.5?vary(6.5,.6):vary(5.5,.7);
   if(beds.inside<.5&&random()>beds.falls*.6){
    const name=pick(night>.5?VOICES.night:VOICES.day),far=name==='bellbird'||name==='potoo'?.95:random();let pan=random()*1.7-.85,loud=.34*(1-.72*far);
    if(name==='hammer'||name==='treefrog'){const at=creekNear(x,z);pan=panTo(x,z,at,yaw);loud=.26*near(at.d,6);}
    if(name==='bellbird')loud=.07;
    play(name,{loud,pan,pitch:vary(1,.05),dull:9500-6800*far,echo:.12+.35*far,to:wood});
   }
  }
  if(next.creak<0){next.creak=vary(19,.5);if(beds.inside<.3)play('creak',{loud:.13,pan:random()*1.6-.8,pitch:vary(.9,.15),dull:3200,echo:.2,to:wood});}
  if(next.drip<0){next.drip=vary(1.5,.8);if(beds.inside>.35)play('drip',{loud:vary(.3,.5)*beds.inside,pan:random()*1.6-.8,pitch:vary(1,.25),echo:1.1,to:wood});}
 }
 // What the robot stirs: a sound each half a step of the way.
 function touch(dt,{x,z,leaves=0}){
  const jump=last?hypot(x-last.x,z-last.z):0,step=jump>1.5?0:jump,speed=step/max(dt,1e-3),t=context.currentTime;
  const behind=z<FALLS.z-.7,wet=underfoot(x,z)==='glide',inside=depthIn(x,z);
  if(last&&jump<=1.5){
   if(wet!==wasWet&&!behind)play(wet?'splash':'plip',{loud:wet?.34:.3,pitch:vary(1,.08)});
   // Through the falls: the water breaks over the hood.
   if(behind!==wasBehind&&Math.abs(x-FALLS.x)<2.4){play('plunge',{loud:.75,pitch:vary(1,.06),echo:.45});play('cloth',{loud:.4,delay:.25});}
  }
  strideLeft-=step;
  if(strideLeft<0&&speed>.3){
   const kind=underfoot(x,z),quick=min(1,speed/2.5);strideLeft=kind==='glide'?.62:kind==='gravel'?.36:.46;
   play(kind,{loud:(kind==='glide'?.42:kind==='gravel'?.28:.34)*(.55+.45*quick),pan:random()*.3-.15,pitch:vary(1,.12),echo:inside*.7});
   if(random()<.3)play('cloth',{loud:.14,pitch:vary(1,.15),echo:inside*.4});
  }
  if(leaves>.15&&speed>.3&&t-rubbed>.42){rubbed=t;play('foliage',{loud:.34*leaves,pan:random()*.8-.4,pitch:vary(1,.12)});}
  if(wet&&speed<.3){idle-=dt;if(idle<0){idle=vary(1.9,.35);play('plip',{loud:.13,pitch:vary(.95,.15),pan:random()*.4-.2});}}else idle=.8;
  wasWet=wet;wasBehind=behind;last={x,z};
 }
 load('bits').then(buffer=>{bits=buffer;}).catch(()=>{});
 return {
  loops,
  // The robot's place, where the camera looks, the hour, and how much foliage
  // the robot is brushing. `close`: exploring; else the wood stays behind the talk.
  hear(now,dt){if(stopped)return;pose=now;const beds=place(now);glideTo(wood.out.gain,WOOD*(now.close?1:FAR),.5);if(!now.quiet)chance(dt,now,beds);if(now.close)touch(dt,now);else last=null;},
  play,
  stop(){if(stopped)return;stopped=true;glideTo(wood.out.gain,0,.15);glideTo(touched.out.gain,0,.15);const end=context.currentTime+.8;for(const voice of loops.values())voice.source.stop(end);for(const source of live)try{source.stop(end);}catch{}loops.clear();setTimeout(()=>{wood.end();touched.end();},1200);},
 };
}
