import * as T from '../vendor/three.module.min.js';

// What plants feel of the robot going by: they give way to it and swing back to
// rest behind it. `uBrush` is six round pushes, [x, z, how hard, height]: the
// robot itself and the last five spots it went through, each a spring that dies
// out. Grass, leaves and flowers ask `brushed` for how far they are moved, and
// those away from all of it leave after one comparison.
const {hypot,exp,cos,min,max}=Math;
export const PUSHES=6,STEP=.45,RECOIL=2.4,SWING=10;
export const BRUSH=`
uniform vec4 uBrush[${PUSHES}];
vec2 brushed(vec3 p,float wide){
 vec2 off=p.xz-uBrush[0].xy,push=vec2(0.);if(dot(off,off)>30.||abs(p.y-uBrush[0].w-.6)>1.6)return push;
 for(int i=0;i<${PUSHES};i++){vec4 b=uBrush[i];vec2 d=p.xz-b.xy;float r=length(d);push+=d/max(r,.06)*b.z*smoothstep(wide,wide*.1,r);}
 return push;
}
`;
export const brushUniform=()=>({value:Array.from({length:PUSHES},()=>new T.Vector4(0,0,0,-99))});
// The swing of a plant let go `age` seconds ago.
export const recoil=age=>exp(-age*RECOIL)*cos(age*SWING);

// `uBrush` is the uniform to fill; `leaves(x,z)` how much foliage is against a
// body there, 0 to 1 (`foliage` in forest-planting.js), `grassy(x,z)` whether
// grass grows there. `rustle` tells what there is to hear, a few times a second.
export function createTouch(uBrush,{leaves=()=>0,grassy=()=>false}={}){
 const pushes=uBrush.value,left=pushes.map(()=>({age:99,hard:0}));let next=1,speed=0,quiet=0,heard=null,known=false;
 return {
  get speed(){return speed;},
  visit({x,y,z},dt,still=false){
   const live=pushes[0],moved=known?hypot(x-live.x,z-live.y):0;
   // A jump across the map is no walk.
   if(!known||moved>3){known=true;live.set(x,z,0,y);left.forEach(p=>{p.age=99;});speed=0;return;}
   if(still){live.set(x,z,0,y);for(const p of pushes)p.z=0;return;}
   if(dt<=0)return;
   speed+=(min(12,moved/dt)-speed)*(1-exp(-dt*9));
   // It parts what it stands in a little, and much more on the move.
   const hard=.35+.65*min(1,speed/3.2);live.set(x,z,live.z+(hard-live.z)*(1-exp(-dt*10)),y);
   left.forEach((p,i)=>{if(!i)return;p.age+=dt;pushes[i].z=p.age<2.2?p.hard*recoil(p.age):0;});
   const back=pushes[(next+PUSHES-3)%(PUSHES-1)+1];
   if(speed>.5&&hypot(x-back.x,z-back.y)>max(STEP,speed*.24)){const p=pushes[next];p.set(x,z,0,y);left[next]={age:0,hard:.9*min(1,speed/3)};next=next%(PUSHES-1)+1;}
   quiet-=dt;
   if(quiet<=0&&speed>.45){const kind=leaves(x,z)>.25?'bush':grassy(x,z)?'grass':null;if(kind){heard={kind,speed};quiet=max(.26,.5-.06*speed);}}
  },
  rustle(){const e=heard;heard=null;return e;},
 };
}
