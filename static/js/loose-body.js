// Small loose things (a cushion, a book): they fall, bounce, slide, lie on what
// is under them and are pushed, carried and thrown. Not a physics engine: each
// is an upright disc that tumbles in the air for the eye only and settles flat
// (ADR 0059). Pure, in metres of the scenario's layout, y up; `at` is its middle.
import {gapTo} from './robot-motor.js';
const {PI,abs,min,max,sin,cos,hypot,exp,round}=Math,clamp=(v,a,b)=>min(b,max(a,v));
export const LOOSE={gravity:9.5,step:1/120,rest:.045,throwing:5.6,lift:1.9,reach:.95,hand:1.13,away:.1};
const ROBOT={r:.42,tall:1.05};

// The fixed world they live in. `floor(x,z)` is the bare ground, `water(x,z)` the
// level of the sea there or null, `ceiling(x,z)` what is overhead.
export function createLooseWorld({obstacles,floor,water=()=>null,ceiling=()=>Infinity}){
 // One edge for both: in the way from the side, a shelf from above.
 const shut=o=>!o.shut||o.shut(),holds=o=>o.top!==undefined&&o.top>-1e8;
 const near=(b)=>{if(b.near&&hypot(b.x-b.nearX,b.z-b.nearZ)<1)return b.near;b.nearX=b.x;b.nearZ=b.z;return b.near=obstacles.filter(o=>gapTo(o,b.x,b.z)<1.9);};
 const meets=(o,y,h)=>shut(o)&&!(o.top!==undefined&&y-h>=o.top-.06)&&!(o.base!==undefined&&y+h<=o.base);
 return {
  ceiling,water,
  under(b){let y=floor(b.x,b.z);for(const o of near(b))if(holds(o)&&shut(o)&&gapTo(o,b.x,b.z)<=.02&&b.y-b.tall>=o.top-.07)y=max(y,o.top);return y;},
  // The way out of whatever it overlaps, as {x,z,nx,nz}, or null.
  out(b){
   let x=b.x,z=b.z,hit=null;
   for(let k=0;k<3;k++){
    let worst=-1e-4,which=null;for(const o of near(b))if(meets(o,b.y,b.tall)){const gap=gapTo(o,x,z)-b.r;if(gap<worst){worst=gap;which=o;}}
    if(!which)break;
    // Downhill on the distance; right inside, back where it came from.
    const e=.01;let nx=gapTo(which,x+e,z)-gapTo(which,x-e,z),nz=gapTo(which,x,z+e)-gapTo(which,x,z-e),n=hypot(nx,nz);
    if(n<1e-5){const away=side(which,x,z);nx=away[0];nz=away[1];n=1;worst=-away[2]-b.r;}
    nx/=n;nz/=n;x-=nx*worst;z-=nz*worst;hit={nx,nz};
   }
   return hit&&{x,z,...hit};
  },
  // How far of the way from one spot to another a thing that size can go.
  free(from,to,b){let last=0;for(let k=1;k<=8;k++){const t=k/8,x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;if(obstacles.some(o=>meets(o,to.y,b.tall)&&gapTo(o,x,z)<b.r*.8))break;last=t;}return last;},
 };
}
// From deep inside a box, its nearest face: [nx, nz, how far].
function side(o,x,z){
 if(o.minX===undefined){const dx=x-(o.x??o.ax),dz=z-(o.z??o.az),n=hypot(dx,dz)||1;return [n>1e-6?dx/n:1,dz/n,(o.radius??o.half??0)-n];}
 return [[-1,0,x-o.minX],[1,0,o.maxX-x],[0,-1,z-o.minZ],[0,1,o.maxZ-z]].reduce((a,b)=>b[2]<a[2]?b:a);
}

// `half` is half its size lying flat; `soft` things bounce little and grip.
export function createLoose({kind='cushion',x,y=null,z,half,yaw=0,soft=true,weight=soft?.5:1},world){
 const b={kind,x,y:0,z,half,tall:half.y,r:min(half.x,half.z)*.92,vx:0,vy:0,vz:0,yaw,pitch:0,roll:0,spin:0,spinX:0,spinZ:0,held:false,asleep:false,still:0,wet:false,weight,soft,home:{x,z,yaw,y},near:null};
 b.y=y??1e3;if(y===null){b.y=world.under({...b,y:.3+half.y,near:null})+half.y;b.home.y=b.y;}
 return b;
}
const wake=b=>{b.asleep=false;b.still=0;};
export function resetLoose(b){Object.assign(b,b.home,{vx:0,vy:0,vz:0,pitch:0,roll:0,spin:0,spinX:0,spinZ:0,held:false,near:null});wake(b);}

// Moves them all on and answers what was heard: {kind:'thud'|'splash', body, loud}.
// `robot` is {x,y,z,vx,vz} or null.
export function stepLoose(list,world,dt,robot){
 const told=[];for(const b of list){
  if(b.held)continue;
  if(robot)shove(b,robot,world);
  if(b.asleep)continue;
  let left=min(dt,.1);while(left>1e-6){const h=min(left,LOOSE.step);left-=h;advance(b,list,world,h,told);}
 }
 return told;
}
function shove(b,robot,world){
 let dx=b.x-robot.x,dz=b.z-robot.z,d=hypot(dx,dz);const reach=ROBOT.r+b.r;
 if(d>=reach||b.y-b.tall>robot.y+ROBOT.tall||b.y+b.tall<robot.y-.02)return;
 const pace=hypot(robot.vx,robot.vz);if(pace<.05&&d>reach*.55)return;
 if(d<1e-3){dx=sin(b.yaw);dz=cos(b.yaw);d=1;}dx/=d;dz/=d;
 // It gives way at the pace it is met with, and a little more.
 const into=robot.vx*dx+robot.vz*dz,want=max(.35,into*(b.soft?1.25:1.1)),has=b.vx*dx+b.vz*dz;
 if(has<want){b.vx+=(want-has)*dx;b.vz+=(want-has)*dz;b.spin+=clamp((robot.vx*dz-robot.vz*dx)*1.6,-5,5)*.3;}
 const gone=min(reach-d,.06);b.x+=dx*gone;b.z+=dz*gone;const out=world.out(b);if(out){b.x=out.x;b.z=out.z;}
 wake(b);
}
function advance(b,list,world,dt,told){
 const sea=world.water(b.x,b.z),deep=sea!==null&&b.y-b.tall*.2<sea;
 b.vy-=LOOSE.gravity*dt;
 if(deep){if(!b.wet){b.wet=true;if(b.vy<-1)told.push({kind:'splash',body:b,loud:min(1,-b.vy/6)});}b.vy+=(LOOSE.gravity+(sea-b.y)*18)*dt;const drag=exp(-3.2*dt);b.vx*=drag;b.vz*=drag;b.vy*=exp(-4*dt);}else b.wet=false;
 b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.yaw+=b.spin*dt;
 const out=world.out(b);
 if(out){b.x=out.x;b.z=out.z;const into=b.vx*out.nx+b.vz*out.nz;if(into<0){const back=1+(b.soft?.22:.34);b.vx-=into*back*out.nx;b.vz-=into*back*out.nz;b.spin*=.6;if(into<-1.4)told.push({kind:'thud',body:b,loud:min(1,-into/6)});}}
 const roof=world.ceiling(b.x,b.z)-b.tall;if(b.y>roof&&b.vy>0){b.y=roof;b.vy*=-.2;}
 // On the floor, on a table, or on one of its own kind.
 let floor=world.under(b);
 for(const o of list)if(o!==b&&!o.held){
  const dx=b.x-o.x,dz=b.z-o.z,d=hypot(dx,dz),reach=(b.r+o.r)*.86;if(d>=reach)continue;
  if(b.y-b.tall>=o.y+o.tall-.07&&d<reach*.8){floor=max(floor,o.y+o.tall);continue;}
  if(abs(b.y-o.y)>=b.tall+o.tall-.02)continue;
  const nx=d>1e-3?dx/d:1,nz=d>1e-3?dz/d:0,push=(reach-d)*.5,rel=(b.vx-o.vx)*nx+(b.vz-o.vz)*nz;b.x+=nx*push;b.z+=nz*push;o.x-=nx*push;o.z-=nz*push;
  if(rel<0){const share=o.weight/(b.weight+o.weight);b.vx-=rel*1.1*share*nx;b.vz-=rel*1.1*share*nz;o.vx+=rel*1.1*(1-share)*nx;o.vz+=rel*1.1*(1-share)*nz;}
  wake(o);
 }
 const low=floor+b.tall;let down=false;
 if(b.y<=low){
  down=true;b.y=low;
  if(b.vy<0){const hit=-b.vy;if(hit>.9)told.push({kind:'thud',body:b,loud:min(1,hit/6)});b.vy=hit>.9?hit*(b.soft?.26:.2):0;}
  const grip=exp(-(b.soft?5.2:4.2)*dt),hold=(b.soft?2.2:1.6)*dt,pace=hypot(b.vx,b.vz),k=pace>hold?grip*(pace-hold)/pace:0;b.vx*=k;b.vz*=k;b.spin*=exp(-6*dt);
 }
 // In the air it turns over; touching down it falls flat on its nearest face.
 if(down||deep){b.spinX=b.spinZ=0;const flat=1-exp(-14*dt);b.pitch+=(round(b.pitch/PI)*PI-b.pitch)*flat;b.roll+=(round(b.roll/PI)*PI-b.roll)*flat;}
 else{b.pitch+=b.spinX*dt;b.roll+=b.spinZ*dt;}
 const moving=hypot(b.vx,b.vz)+abs(b.vy)+abs(b.spin)*.1;b.still=down&&moving<LOOSE.rest?b.still+dt:0;
 if(b.still>.35&&!deep){b.asleep=true;b.vx=b.vy=b.vz=b.spin=0;b.pitch=round(b.pitch/PI)*PI;b.roll=round(b.roll/PI)*PI;}
}

// Where it is held: over the head, so that it is seen from behind as well, and never past a wall.
export function carried(b,robot,world){
 const far=LOOSE.away,to={x:robot.x+sin(robot.yaw)*far,y:min(robot.y+LOOSE.hand+b.tall,world.ceiling(robot.x,robot.z)-b.tall),z:robot.z+cos(robot.yaw)*far},t=world.free(robot,to,b);
 return {x:robot.x+(to.x-robot.x)*t,y:to.y,z:robot.z+(to.z-robot.z)*t};
}
// The one within reach that it looks at most.
export function graspable(list,robot){
 let best=null,score=Infinity;
 for(const b of list){if(b.held)continue;const dx=b.x-robot.x,dz=b.z-robot.z,d=hypot(dx,dz);if(d>LOOSE.reach+b.r||b.y<robot.y-.5||b.y>robot.y+1.3)continue;const s=d-.35*(dx*sin(robot.yaw)+dz*cos(robot.yaw))/(d||1);if(s<score){score=s;best=b;}}
 return best;
}
export function grasp(b){wake(b);b.held=true;b.vx=b.vy=b.vz=b.spin=b.spinX=b.spinZ=0;b.near=null;}
export function release(b,robot,world,{power=1}={}){
 const at=carried(b,robot,world),fx=sin(robot.yaw),fz=cos(robot.yaw);Object.assign(b,at);b.near=null;b.held=false;wake(b);
 b.vx=fx*LOOSE.throwing*power+(robot.vx||0)*.6;b.vz=fz*LOOSE.throwing*power+(robot.vz||0)*.6;b.vy=LOOSE.lift*power+max(0,robot.vy||0)*.4;
 b.yaw=robot.yaw;b.spinX=b.soft?7:9;b.spin=b.soft?1.2:-2;return b;
}
// A blow from (x,z) towards `yaw` sends what it meets flying.
export function strike(list,{x,y,z,yaw,reach=.5}){
 let n=0;for(const b of list){if(b.held||hypot(b.x-x,b.z-z)>reach+b.r||b.y<y-.3||b.y>y+1.4)continue;wake(b);b.vx+=sin(yaw)*4.6;b.vz+=cos(yaw)*4.6;b.vy=max(b.vy,2.4);b.spinX=8;n++;}return n;
}
