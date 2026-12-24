import {COVE,FURNITURE,HOUSE,inHouse,shoreDistance,soilAt} from './seaside-layout.js';
import {smoothstep} from './forest-layout.js';
import {EDGE,LOOPS as WOOD} from './forest-sound-map.js';
import {BITS,LOOPS} from './seaside-sound-map.js';
import {createScenicSound,near} from './scenic-sound.js';

// How the house by the sea sounds from where the robot stands: the open sea
// all around the hill, each wave breaking on the cove as one comes down to it,
// wind in the trees, a stove that crackles in the living room; gulls by day,
// crickets by night. Indoors the sea comes through the open doors, softer.
// The sounds are drawn by tools/audio/build_seaside_sounds.py; the wind, the
// birds, the night and the fire are the forest's.
const {hypot,min,max}=Math,STOVE=FURNITURE.heater;
// How far indoors a spot is, 0 to 1, with no step at the doors.
export const indoors=(x,z)=>smoothstep(min(x-HOUSE.x0,HOUSE.x1-x,z-HOUSE.z0,HOUSE.z1-z),-.5,1.3);
// The loudness of each bed at a spot, 0 to 1.
export function bedsAt(x,z,night=0){
 const inside=indoors(x,z),water=max(0,shoreDistance(x,z)),open=1-.62*inside;
 return {inside,sea:(.55+.45*near(water,14,1.5))*open,surf:near(water,4.6,1.7)*open,
  leaves:(.5+.3*smoothstep(z,8,24))*(1-.3*night)*(1-.85*inside),day:(1-night)*.55*(1-.8*inside)*(1-.7*near(water,7)),night:night*(1-.75*inside)*(1-.6*near(water,7)),
  fire:near(hypot(x-STOVE.x,z-STOVE.z),1.8)*inside,places:{surf:{x:COVE.x,z:COVE.z-7},fire:STOVE}};
}
const onDeck=(x,z)=>x>-7.35&&x<=HOUSE.x0&&z>-1.25&&z<4.25;
// What the robot is moving over.
export function underfoot(x,z){
 if(inHouse(x,z)||onDeck(x,z))return 'plank';
 if(shoreDistance(x,z)<.1)return 'glide';
 const [earth,pebbles,lawn,rock]=soilAt(x,z);
 return pebbles+rock>.45?'gravel':lawn>.45?'grass':earth>.45?'gravel':'sand';
}
const wetAt=({x,z})=>underfoot(x,z)==='glide';
const SCORE={bits:BITS,edge:EDGE,loops:{...LOOPS,leaves:WOOD.leaves,day:WOOD.day,night:WOOD.night,fire:WOOD.fire},beds:bedsAt,underfoot,
 level:{sea:.62,surf:.85,leaves:.36,day:.3,night:.34,fire:.42},wide:{surf:.7},
 // Walls take the hiss; so does the way up from the beach.
 tone:(name,{inside,surf})=>name==='fire'?14000:(name==='surf'?1800+13000*min(1,surf*1.4):name==='sea'?9000:15000)*(1-.84*inside),
 send:()=>0,strides:{glide:.62,gravel:.36,plank:.52,sand:.48},loud:{glide:.4,gravel:.24,plank:.3,sand:.3,grass:.3},
 next:{gull:3,sill:14},
 chance(next,{x,z,night=0},beds,play,{random,vary}){
  if(next.gull<0){
   next.gull=vary(13,.6);
   if(night<.4){const far=.35+.65*random();play('gull',{loud:.24*(1-.75*far)*(1-.7*beds.inside),pan:random()*1.7-.85,pitch:vary(1,.07),dull:(8500-6200*far)*(1-.7*beds.inside),echo:.1+.25*far});}
  }
  if(next.sill<0){next.sill=vary(26,.5);if(beds.inside>.6)play('sill',{loud:.09,pan:random()*1.4-.7,pitch:vary(.85,.12),dull:2400});}
 },
 cross(from,to,play,vary){const wet=wetAt(to);if(wet!==wetAt(from))play(wet?'splash':'plip',{loud:wet?.3:.26,pitch:vary(1,.08)});}};
// The forest's loops are not kept twice.
export const seasideFile=name=>name==='bits'||name in LOOPS?`seaside/${name}`:`forest/${name}`;
export const createSeasideSound=(context,buses,load,random)=>createScenicSound(SCORE,context,buses,load,random);
