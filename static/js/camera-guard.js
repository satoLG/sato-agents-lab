// The last word on where the camera is, whoever moved it (the chat, the playable
// mode, a glide between the two, a game): never under the ground or the water,
// never inside a table, a trunk or a plant, and never with a rise of the ground
// between it and the robot. It only corrects the picture that is drawn; what
// steers the camera goes on from its own place (see home-scene.js).
//
// Two ways out are weighed against each other, going up and coming closer, so
// that on a hillside it does not end up looking straight down.
// Lengths in metres of the world, y up.
const {max,min,abs,hypot,atan2,exp}=Math;
export const CLEAR=.5;           // how far over the ground the lens stays
const CLOSEST=.38,WAYS=[1,.86,.72,.6,.48,CLOSEST],SIGHT=[.3,.42,.54,.66,.78,.9],CLIMB=.12,CLIMBS=26,STEEP=.95;

// `place`: {ground(x,z), solid?(x,y,z), roof?(x,z)}. `eye` and `target` are
// {x,y,z}, the target with the height of the robot itself as `body` when it
// looks elsewhere; `chat`: the robot has to be in plain view too (in the playable mode
// what hides it opens by itself, see see-through.js).
// How high the lens must be at a fraction `f` of the way out to stay over the
// ground, and to see over it.
export function clearHeight(place,eye,target,f=1){
 const x=target.x+(eye.x-target.x)*f,z=target.z+(eye.z-target.z)*f,body=target.body??target.y;let y=place.ground(x,z)+CLEAR;
 for(const s of SIGHT)y=max(y,body+(place.ground(target.x+(x-target.x)*s,target.z+(z-target.z)*s)+.4-body)/s);
 return y;
}
function weigh(place,eye,target,f,chat){
 const x=target.x+(eye.x-target.x)*f,z=target.z+(eye.z-target.z)*f,base=target.y+(eye.y-target.y)*f,low=max(base,clearHeight(place,eye,target,f)),roof=place.roof?.(x,z)??Infinity;
 let climb=0,best=null;const body=target.body??target.y,way=hypot(eye.x-target.x,eye.y-target.y,eye.z-target.z)||1;
 for(let k=0;k<CLIMBS;k++,climb=k*CLIMB){
  const y=low+climb;if(k&&y>roof)break;
  if(place.solid?.(x,y,z))continue;
  let hidden=0;if(chat&&place.solid)for(let s=.32;s<.96;s+=.08)for(const up of [body-.3,body+.8])if(place.solid(target.x+(x-target.x)*s,up+(y-up)*s,target.z+(z-target.z)*s))hidden++;
  const tilt=atan2(y-body,hypot(x-target.x,z-target.z)),cost=2.1*(1-f)+1.3*(y-base)/way+4*max(0,tilt-STEEP)+min(1.2,hidden*.12)+(y>max(roof,base+.01)?3:0);
  if(!best||cost<best.cost)best={f,climb,cost};if(!hidden)break;
 }
 return best||{f,climb:0,cost:9};
}
export function createCameraGuard(){
 // What it holds from one picture to the next: how far out, and how far up
 // over what the ground alone asks for.
 let near=1,climb=0,rise=0,goal={f:1,climb:0},last=null,hurry=1;
 return {
  reset(){near=1;climb=rise=0;goal={f:1,climb:0};last=null;},
  get state(){return {near,climb,rise};},
  // Where the lens goes instead of `eye`, or null when it is fine there.
  step(dt,place,eye,target,{chat=false}={}){
   const fresh=!last||hypot(target.x-last.tx,target.z-last.tz)>4;
   if(fresh||abs(eye.x-last.x)+abs(eye.y-last.y)+abs(eye.z-last.z)+abs(target.x-last.tx)+abs(target.y-last.ty)+abs(target.z-last.tz)>.02||chat!==last.chat){
    last={x:eye.x,y:eye.y,z:eye.z,tx:target.x,ty:target.y,tz:target.z,chat};
    // It stays with the way it took until another is clearly better.
    let best=weigh(place,eye,target,goal.f,chat);const kept=best.cost;
    if(kept>.02)for(const f of WAYS){const other=weigh(place,eye,target,f,chat);if(other.cost<best.cost-(best.f===goal.f?.14:0))best=other;}
    goal=best;
   }
   const pace=(from,to,quick,slow)=>fresh?to:from+(to-from)*(1-exp(-dt*hurry*(to>from?quick:slow)));
   near=fresh?goal.f:near+(goal.f-near)*(1-exp(-dt*hurry*(goal.f<near?9:3)));if(abs(near-goal.f)<.002)near=goal.f;
   climb=pace(climb,goal.climb,11,3.5);if(abs(climb-goal.climb)<.004)climb=goal.climb;
   const x=target.x+(eye.x-target.x)*near,z=target.z+(eye.z-target.z)*near,base=target.y+(eye.y-target.y)*near,need=max(0,clearHeight(place,eye,target,near)-base);
   rise=pace(rise,need,14,4);if(rise<.002)rise=0;
   // However quickly the ground comes up, the lens is never in it.
   const y=max(base+rise+climb,place.ground(x,z)+.3);
   // Something brushes the lens on its way there: get past it quickly.
   hurry=place.solid?.(x,y,z)?3:1;
   return near>.999&&y-base<.003?null:{x,y,z,near};
  },
 };
}
