import {CAMPFIRE,CAVE,CREEK,FALLS,creekAt,creekRapid,shoreDistance,smoothstep,soilAt} from './forest-layout.js';
import {BITS,EDGE,LOOPS} from './forest-sound-map.js';
import {createScenicSound,near,panTo} from './scenic-sound.js';

export {panTo};

// How the forest sounds from where the robot stands. Every place has its own
// voice: the creek from its nearest bend, the falls from afar as a low murmur
// and up close as a roar, the fire by the camp, the wind in the crowns, birds
// by day, crickets, frogs and an owl by night. The robot answers to what it
// goes through: grass, dry leaves, shrubs, pebbles, water, the falls, and the
// echo of the cave. The sounds come from tools/audio/build_forest_sounds.py.
const {hypot,min,max}=Math;

// ---- what is heard, in numbers (no audio here, so it can be tested) --------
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
// ---- the score (scenic-sound.js plays it) ------------------------------------
const VOICES={day:[['thrush',3],['kiskadee',2],['tanager',3],['bellbird',1]],night:[['potoo',1],['owl',2],['treefrog',4],['hammer',3]]};
const wetAt=({x,z})=>underfoot(x,z)==='glide',behindAt=({z})=>z<FALLS.z-.7;
const SCORE={bits:BITS,edge:EDGE,loops:LOOPS,beds:bedsAt,underfoot,
 level:{creek:.8,falls:1,fire:.9,leaves:.52,day:.6,night:.42},wide:{falls:.55},
 tone:(name,beds)=>name==='falls'?beds.fallsTone:(name==='creek'?2600+11000*beds.creek:15000)*(1-.86*beds.inside),
 send:(name,beds)=>beds.inside*(name==='falls'?.5:.3),touchEcho:depthIn,
 strides:{glide:.62,gravel:.36},loud:{glide:.42,gravel:.28},
 next:{bird:2,creak:9,drip:1},
 // The wood's own voices, now and then, each from somewhere around.
 chance(next,{x,z,yaw,night=0},beds,play,{random,vary,pick}){
  if(next.bird<0){
   next.bird=night>.5?vary(6.5,.6):vary(5.5,.7);
   if(beds.inside<.5&&random()>beds.falls*.6){
    const name=pick(night>.5?VOICES.night:VOICES.day),far=name==='bellbird'||name==='potoo'?.95:random();let pan=random()*1.7-.85,loud=.34*(1-.72*far);
    if(name==='hammer'||name==='treefrog'){const at=creekNear(x,z);pan=panTo(x,z,at,yaw);loud=.26*near(at.d,6);}
    if(name==='bellbird')loud=.07;
    play(name,{loud,pan,pitch:vary(1,.05),dull:9500-6800*far,echo:.12+.35*far});
   }
  }
  if(next.creak<0){next.creak=vary(19,.5);if(beds.inside<.3)play('creak',{loud:.13,pan:random()*1.6-.8,pitch:vary(.9,.15),dull:3200,echo:.2});}
  if(next.drip<0){next.drip=vary(1.5,.8);if(beds.inside>.35)play('drip',{loud:vary(.3,.5)*beds.inside,pan:random()*1.6-.8,pitch:vary(1,.25),echo:1.1});}
 },
 cross(from,to,play,vary){
  const wet=wetAt(to),behind=behindAt(to);
  if(wet!==wetAt(from)&&!behind)play(wet?'splash':'plip',{loud:wet?.34:.3,pitch:vary(1,.08)});
  // Through the falls: the water breaks over the hood.
  if(behind!==behindAt(from)&&Math.abs(to.x-FALLS.x)<2.4){play('plunge',{loud:.75,pitch:vary(1,.06),echo:.45});play('cloth',{loud:.4,delay:.25});}
 }};
export const createForestSound=(context,buses,load,random)=>createScenicSound(SCORE,context,buses,load,random);
