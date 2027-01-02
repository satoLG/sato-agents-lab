// How an outdoor scenario sounds: beds that swell and fade with the place the
// robot stands in, voices now and then, and what the robot stirs on its way.
// Each scenario brings its score (forest-sound.js, seaside-sound.js):
//
//  bits      where each short sound is in the file `bits` ([start, length])
//  edge      what a loop's file carries of itself before the start, seconds
//  loops     how long each bed runs, by name
//  level     how loud each bed is at its fullest
//  beds(x,z,night)  the loudness of each bed at a spot, 0 to 1; `places` says
//            where those that have a place are and `inside` how closed-in it is
//  tone(name,beds)  what the air takes from a bed: a low-pass, in Hz
//  send(name,beds)  how much of a bed echoes
//  wide      how far a bed leans to its side (1 when not given)
//  next      seconds until each kind of voice may be heard first
//  chance(next,pose,beds,play)  the place's own voices
//  underfoot(x,z), strides, loud   what the robot moves over, how often it is
//            heard, how loud
//  cross(from,to,play)  a line it crosses (into the water, through the falls)
const {hypot,min,max,sin,cos,atan2}=Math,FAR=.6;
// How much of it all reaches the settings' sliders: the place behind, the robot
// a little ahead of it.
const WOOD=.4,TOUCH=.55;
export const near=(d,half,power=2)=>1/(1+(d/half)**power);
// Left (-1) or right (1) of whoever looks along `yaw`, from the robot's place.
export function panTo(x,z,at,yaw){
 const dx=at.x-x,dz=at.z-z,d=hypot(dx,dz);if(d<.01)return 0;
 return sin(atan2(dx,-dz)-yaw)*min(1,d/2.5)*.85;
}
// `buses` are the page's: `ambient` for the place itself, `effects` for what the
// robot stirs. Each has its own echo, so one can be silent without the other.
export function createScenicSound(score,context,buses,load,random=Math.random){
 const tail=echo(),wood=bus(buses.ambient,0),touched=bus(buses.effects,TOUCH);
 function bus(output,level){
  const out=context.createGain(),wet=context.createGain(),room=context.createConvolver(),squeeze=context.createDynamicsCompressor();
  out.gain.value=level;squeeze.threshold.value=-14;squeeze.ratio.value=3;squeeze.attack.value=.01;squeeze.release.value=.25;
  room.buffer=tail;wet.connect(room).connect(out);out.connect(squeeze).connect(output);return {out,wet,end(){for(const node of [out,wet,room,squeeze])node.disconnect();}};
 }
 const loops=new Map(),wanted=new Map(),live=new Set();let bits=null,stopped=false,pose=null,last=null,next={...score.next},strideLeft=.2,rubbed=-9,idle=0;
 // The echo of a closed place: a dense, dark tail.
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
  source.buffer=buffer;source.loop=true;source.loopStart=score.edge;source.loopEnd=score.edge+score.loops[name];tone.type='lowpass';tone.frequency.value=16000;tone.Q.value=.3;gain.gain.value=0;send.gain.value=0;
  source.connect(tone).connect(gain).connect(pan).connect(wood.out);gain.connect(send).connect(wood.wet);source.start(0,score.edge+random()*score.loops[name]);
  loops.set(name,{source,tone,gain,pan,send});if(pose)place(pose);
 }
 function drop(name){wanted.delete(name);const voice=loops.get(name);if(!voice)return;loops.delete(name);glideTo(voice.gain.gain,0,.3);voice.source.stop(context.currentTime+1.5);}
 function place({x,z,yaw,night=0,quiet=false}){
  const beds=score.beds(x,z,night),t=context.currentTime,gust=.62+.38*sin(t*.31+1.3*sin(t*.17))*sin(t*.13+.8);
  for(const name of Object.keys(score.level)){
   const loud=quiet?0:beds[name]*(name==='leaves'?gust:1);
   if(loud>.012)bed(name);else if(loud<.004)drop(name);
   const voice=loops.get(name);if(!voice)continue;
   glideTo(voice.gain.gain,loud*score.level[name],name==='leaves'?.9:.18);
   glideTo(voice.tone.frequency,score.tone(name,beds));
   const at=beds.places[name];if(at)glideTo(voice.pan.pan,panTo(x,z,at,yaw)*(score.wide?.[name]??1));
   glideTo(voice.send.gain,score.send(name,beds));
  }
  return beds;
 }
 // One short sound: which, how loud, where, how far.
 function play(name,{loud=1,pan=0,pitch=1,dull=16000,echo:amount=0,delay=0,to=touched}={}){
  if(!bits||stopped||context.state==='suspended'&&!context.startRendering)return;
  const spots=score.bits[name],spot=spots[Math.floor(random()*spots.length)],at=context.currentTime+delay,length=spot[1]/pitch+.05;
  const source=context.createBufferSource(),tone=context.createBiquadFilter(),gain=context.createGain(),side=context.createStereoPanner();
  source.buffer=bits;source.playbackRate.value=pitch;tone.type='lowpass';tone.frequency.value=dull;gain.gain.value=loud;side.pan.value=max(-1,min(1,pan));
  source.connect(tone).connect(gain).connect(side).connect(to.out);const nodes=[source,tone,gain,side];
  if(amount>0){const send=context.createGain();send.gain.value=amount;gain.connect(send).connect(to.wet);nodes.push(send);}
  live.add(source);source.onended=()=>{live.delete(source);for(const node of nodes)node.disconnect();};source.start(at,max(0,spot[0]-.04),spot[1]+.1);
 }
 const vary=(base,by)=>base*(1+(random()*2-1)*by);
 const pick=list=>{let r=random()*list.reduce((sum,[,w])=>sum+w,0);for(const [name,w] of list)if((r-=w)<0)return name;return list[0][0];};
 const voice=(name,how)=>play(name,{...how,to:wood}),chances={random,vary,pick};
 // What the robot stirs: a sound each half a step of the way. `waded`: the
 // water under it is heard elsewhere (water-sound.js).
 function touch(dt,{x,z,leaves=0,steps,airborne=false,waded=false}){
  const jump=last?hypot(x-last.x,z-last.z):0,step=jump>1.5?0:jump,speed=step/max(dt,1e-3),t=context.currentTime;
  const kind=score.underfoot(x,z),wet=kind==='glide',echo=score.touchEcho?.(x,z)||0;
  if(last&&jump<=1.5&&!airborne){
   score.cross(last,{x,z},(name,how)=>{if(!waded||name!=='splash'&&name!=='plip')play(name,how);},vary);
  }
  // Its feet say when they land; without them, and floating, by the way it went.
  strideLeft-=step;const own=steps!==undefined&&!wet;
  if(own?steps>0:strideLeft<0&&speed>.3&&!airborne){
   const quick=min(1,speed/(own?3.6:1.8));strideLeft=score.strides[kind]||.46;
   if(!wet||!waded)play(kind,{loud:(score.loud[kind]||.34)*(.55+.45*quick),pan:random()*.3-.15,pitch:vary(1,.12),echo:echo*.7});
   if(random()<.3)play('cloth',{loud:.14,pitch:vary(1,.15),echo:echo*.4});
  }
  if(leaves>.15&&speed>.3&&t-rubbed>.42){rubbed=t;play('foliage',{loud:.34*leaves,pan:random()*.8-.4,pitch:vary(1,.12)});}
  if(wet&&!waded&&speed<.3&&!airborne){idle-=dt;if(idle<0){idle=vary(1.9,.35);play('plip',{loud:.13,pitch:vary(.95,.15),pan:random()*.4-.2});}}else idle=.8;
  last={x,z};
 }
 load('bits').then(buffer=>{bits=buffer;}).catch(()=>{});
 return {
  loops,
  // The robot's place, where the camera looks, the hour, and how much foliage
  // the robot is brushing. `close`: exploring; else the place stays behind the talk.
  hear(now,dt){if(stopped)return;pose=now;const beds=place(now);glideTo(wood.out.gain,WOOD*(now.close?1:FAR),.5);if(!now.quiet){for(const key in next)next[key]-=dt;score.chance(next,now,beds,voice,chances);}if(now.close)touch(dt,now);else last=null;
   // What was touched since: a door, a curtain. It sounds from where it stands.
   for(const {name,x,z,loud=1,pitch=1} of now.cues||[])if(score.bits[name]){const far=near(hypot(x-now.x,z-now.z),4.5);play(name,{loud:loud*far*(now.close?1:FAR),pan:panTo(now.x,now.z,{x,z},now.yaw),pitch:vary(pitch,.05),dull:2500+13500*far});}},
  play,
  stop(){if(stopped)return;stopped=true;glideTo(wood.out.gain,0,.15);glideTo(touched.out.gain,0,.15);const end=context.currentTime+.8;for(const voice of loops.values())voice.source.stop(end);for(const source of live)try{source.stop(end);}catch{}loops.clear();setTimeout(()=>{wood.end();touched.end();},1200);},
 };
}
