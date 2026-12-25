// How the robot moves while it is played: a small, pure simulation (no
// three.js here, the tests run it as is). It walks or runs by how far the
// stick is pushed, builds up and brakes, slides a little when it turns back on
// itself, jumps (higher the longer the button is held), jumps once more in the
// air, dashes, punches, and floats where the water is deep.
//
// Metres of the world, seconds, y up; a yaw of 0 looks towards +z. The place
// is told by `ground`:
//  floor(x,z,y)   the height of what is under the feet of someone at height y
//                 (over deep water, the height it floats at)
//  allowed(x,z,y,air) whether the robot fits there; in the `air` it clears
//                 what its feet are nearly over
//  steep(x,z,dx,dz,y,air) whether the ground that way is too steep to go up
//  around(x,z,dx,dz,y,air)  the place a step into something round slides to, or null
//  depth(x,z)     how deep the water is, 0 on dry land
//  head(x,z)      the height nothing may pass (a ceiling), or Infinity
//  push(x,z,y)    the shortest way out of something it came down into, or null
// step() returns what happened on the way, for the sounds and the effects:
// {kind, x, y, z, yaw, ...}.
const {hypot,min,max,abs,sin,cos,atan2,exp}=Math;
const clamp=(x,a,b)=>min(b,max(a,x)),ease=(rate,dt)=>1-exp(-rate*dt),wrap=a=>atan2(sin(a),cos(a));
export const MOVE={walk:3.8,run:7.4,swim:5.2,stride:.55,
 // Up at `jump` metres a second, pulled down by `gravity`, harder on the way
 // down and harder still when the button is let go on the way up.
 jump:9.5,again:8.8,gravity:23,fall:31,cut:52,terminal:21,coyote:.1,buffer:.16,
 dash:17,dashTime:.2,dashRest:.42,
 punches:[{time:.27,hit:.07,lunge:5.2,reach:1.15},{time:.27,hit:.07,lunge:5.2,reach:1.15},{time:.44,hit:.12,lunge:6.4,reach:1.3}],chain:.42};
// Below FLOAT.from metres of water it walks on the bottom; from FLOAT.to on it
// floats (the scenarios' own FLOAT, in the world's metres).
export const FLOAT={from:.28,to:.64};
export const floating=depth=>{const t=clamp((depth-FLOAT.from)/(FLOAT.to-FLOAT.from),0,1);return t*t*(3-2*t);};
// The speed wanted for how far the stick is pushed: a stroll, then a run.
export const paceSpeed=p=>p<=MOVE.stride?MOVE.walk*p/MOVE.stride:MOVE.walk+(MOVE.run-MOVE.walk)*(p-MOVE.stride)/(1-MOVE.stride);

export function createMotor(){
 const s={x:0,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,pace:0,speed:0,travel:0,turn:0,push:0,
  grounded:true,swim:0,jumps:0,air:0,twirl:9,dash:0,dashed:9,skid:0,skidded:9,attack:null,land:0,floor:0};
 let wantJump=9,held=false,wantDash=false,wantHit=9,combo=-1,rested=9,dashYaw=0,airDash=true,ahead=0;
 const events=[],tell=(kind,more={})=>events.push({kind,x:s.x,y:s.y,z:s.z,yaw:s.yaw,...more});
 function place(x,y,z,yaw=s.yaw){Object.assign(s,{x,y,z,yaw,vx:0,vy:0,vz:0,pace:0,speed:0,turn:0,push:0,grounded:true,jumps:0,air:0,twirl:9,dash:0,skid:0,attack:null,land:0,floor:y});wantJump=wantHit=9;held=wantDash=false;combo=-1;airDash=true;ahead=0;}
 // Buttons. A press just before it can be answered still counts (`buffer`).
 function jump(down=true){if(down)wantJump=0;held=down;}
 function dash(){wantDash=true;}
 function hit(){wantHit=0;}
 // One small step; dir is a unit vector on the ground, amount 0 to 1.
 function advance(dt,dirX,dirZ,amount,ground){
  const depth=ground.depth?.(s.x,s.z)||0,beforeSwim=s.swim;s.swim=s.y-ground.floor(s.x,s.z,s.y)>.5?0:floating(depth);
  const wet=s.swim>.5,facing=atan2(dirX,dirZ);
  wantJump+=dt;wantHit+=dt;rested+=dt;s.dashed+=dt;s.skidded+=dt;s.twirl+=dt;s.air=s.grounded?0:s.air+dt;s.land*=exp(-7*dt);
  if(wet&&beforeSwim<=.5)tell('swim');

  // Dash: a straight, level burst; one in the air until it lands again.
  if(wantDash){
   wantDash=false;
   if(s.dash<=0&&s.dashed>MOVE.dashRest+MOVE.dashTime&&(s.grounded||airDash)){
    dashYaw=amount>.05?facing:s.yaw;s.dash=MOVE.dashTime;s.dashed=0;s.yaw=dashYaw;s.attack=null;s.skid=0;if(!s.grounded)airDash=false;tell('dash',{wet});
   }
  }
  // Punches: right, left, then a spin with both; each steps into the blow.
  if(s.attack){s.attack.age+=dt;if(s.attack.age>=MOVE.punches[s.attack.index].time){s.attack=null;rested=0;}}
  if(wantHit<MOVE.buffer+.1&&!s.attack&&s.dash<=0){
   wantHit=9;combo=!s.grounded&&!wet?2:rested<MOVE.chain?(combo+1)%3:0;if(amount>.05)s.yaw=facing;
   s.attack={index:combo,age:0,done:false};if(!s.grounded&&!wet)s.vy=max(s.vy,2.2);tell('swing',{index:combo});
  }

  // Along the ground. The pace builds up from a stroll to a run.
  const goal=amount<.02?0:clamp(amount,0,1);
  if(goal>s.pace)s.pace=min(goal,max(s.pace,min(goal,.4))+dt*1.5);else s.pace+=(goal-s.pace)*ease(9,dt);
  let want=goal?paceSpeed(s.pace):0;if(wet)want=min(want,MOVE.swim);else if(depth>.05&&s.grounded)want*=1-.35*min(1,depth/FLOAT.from);
  let speed=hypot(s.vx,s.vz);
  if(s.dash>0){
   s.dash-=dt;s.vx=sin(dashYaw)*MOVE.dash;s.vz=cos(dashYaw)*MOVE.dash;if(!s.grounded)s.vy=0;
   if(s.dash<=0){const out=goal?MOVE.run*1.08:MOVE.walk*.7;s.vx=sin(dashYaw)*out;s.vz=cos(dashYaw)*out;s.pace=goal?1:.5;}
  }else{
   // Turning back on itself at a run, it brakes and slides before it goes.
   if(s.skid>0){s.skid-=dt;const slow=exp(-9*dt);s.vx*=slow;s.vz*=slow;if(s.skid<=0){s.yaw=goal?facing:s.yaw;s.pace=max(s.pace,.7);if(goal){s.vx=dirX*MOVE.walk;s.vz=dirZ*MOVE.walk;}}}
   else if(s.grounded&&!wet&&goal>.3&&speed>MOVE.walk*1.25&&!s.attack&&(s.vx*dirX+s.vz*dirZ)/speed<-.45&&s.skidded>.4){s.skid=.17;s.skidded=0;tell('skid');}
   else{
    let tx=dirX*want,tz=dirZ*want,rate=wet?4.2:s.grounded?goal?11:13:goal?4.6:1.2;
    if(s.attack){
     const blow=MOVE.punches[s.attack.index],k=max(0,1-s.attack.age/(blow.time*.55));tx=tx*.45+sin(s.yaw)*blow.lunge*k;tz=tz*.45+cos(s.yaw)*blow.lunge*k;if(s.grounded)rate=16;
    }
    s.vx+=(tx-s.vx)*ease(rate,dt);s.vz+=(tz-s.vz)*ease(rate,dt);
   }
  }

  // The body turns to where it is steered: quick at a stroll, in a curve at a run.
  const before=s.yaw;
  if(goal&&s.dash<=0&&s.skid<=0&&!s.attack)s.yaw+=wrap(facing-s.yaw)*ease(s.grounded?wet?6:15-5*min(1,hypot(s.vx,s.vz)/MOVE.run):8,dt);
  s.yaw=wrap(s.yaw);const turned=clamp(wrap(s.yaw-before)/dt,-14,14);s.turn+=(turned-s.turn)*ease(12,dt);

  // Where it goes, sliding along what is in the way.
  const x0=s.x,z0=s.z,y=s.y+.02,dx=s.vx*dt,dz=s.vz*dt;
  const air=!s.grounded||s.floor-s.y>.05,out=ground.push?.(s.x,s.z,y,air);
  if(out){s.x+=clamp(out.x,-7*dt,7*dt);s.z+=clamp(out.z,-7*dt,7*dt);}
  else{
   // Up a face too steep it goes along it, not at all if it is met head on.
   let ax=dx,az=dz;
   if(ground.steep?.(x0,z0,dx,dz,s.y,air)){
    if(!ground.steep(x0,z0,dx,0,s.y,air))az=0;else if(!ground.steep(x0,z0,0,dz,s.y,air))ax=0;else ax=az=0;
   }
   if(ground.allowed(s.x+ax,s.z,y,air))s.x+=ax;
   if(ground.allowed(s.x,s.z+az,y,air))s.z+=az;
   let slid=false;if(hypot(s.x-x0,s.z-z0)<.3*hypot(ax,az)){const way=ground.around?.(x0,z0,ax,az,y,air);if(way){s.x=way.x;s.z=way.z;slid=true;}}
   // Stopped by a wall, it loses the speed it had into it.
   const mx=(s.x-x0)/dt,mz=(s.z-z0)/dt;
   if(abs(mx-s.vx)>.01||abs(mz-s.vz)>.01){
    if(s.dash>0&&hypot(mx,mz)<MOVE.dash*.3){s.dash=0;tell('bump');}
    // Going round something it keeps a brisk pace instead.
    const pace=hypot(mx,mz),brisk=slid&&pace>1e-3?max(1,min(MOVE.walk,hypot(s.vx,s.vz)+1)/pace):0;
    if(brisk){s.vx=mx*brisk;s.vz=mz*brisk;}else{s.vx=mx+(s.vx-mx)*.15;s.vz=mz+(s.vz-mz)*.15;}
   }
  }

  // Up and down.
  const floor=ground.floor(s.x,s.z,s.y+.02,!s.grounded&&s.vy<=0),roof=(ground.head?.(s.x,s.z)??Infinity);s.floor=floor;
  if(wantJump<MOVE.buffer&&s.dash<=0){
   const from=s.grounded||s.air<MOVE.coyote&&!s.jumps;
   if(from||s.jumps<2){
    // In the air without having jumped (off a ledge), only the second is left.
    s.jumps=from?1:2;s.vy=from?MOVE.jump:MOVE.again;s.grounded=false;s.air=max(s.air,.001);wantJump=9;s.attack=null;
    if(!from){s.twirl=0;airDash=true;if(goal){const v=max(hypot(s.vx,s.vz),want*.8);s.vx=dirX*v;s.vz=dirZ*v;}}
    tell(from?'jump':'again',{wet});
   }
  }
  if(s.grounded){
   if(wet){
    // Afloat: the water carries it, springy after a plunge.
    s.vy+=((floor-s.y)*70-s.vy*9)*dt;s.y+=s.vy*dt;
   }else if(s.y-floor>.45+hypot(s.vx,s.vz)*dt*1.4){s.grounded=false;s.vy=0;s.air=0;}
   else{s.y+=(floor-s.y)*ease(floor>s.y?26:20,dt);if(floor-s.y>.4)s.y=floor-.4;s.vy=0;}
  }else if(s.dash<=0){
   s.vy=max(-MOVE.terminal,s.vy-(s.vy>0?held||s.jumps!==1?MOVE.gravity:MOVE.cut:MOVE.fall)*dt);
   s.y+=s.vy*dt;
   if(s.y+HEIGHT>roof&&s.vy>0){s.y=max(floor,roof-HEIGHT);s.vy=0;tell('roof');}
   if(s.y<=floor&&s.vy<=0){
    const fell=-s.vy,deep=floating(ground.depth?.(s.x,s.z)||0)>.5;
    s.grounded=true;s.jumps=0;airDash=true;s.air=0;s.twirl=9;
    if(deep){s.vy=-min(fell*.55,7);tell('splash',{speed:fell});}else{s.y=max(s.y,floor-LEDGE);s.vy=0;s.land=clamp((fell-3)/14,.12,1);tell('land',{speed:fell});}
   }
  }

  // The blow lands on what stands in front of it.
  if(s.attack&&!s.attack.done&&s.attack.age>=MOVE.punches[s.attack.index].hit){
   const {reach}=MOVE.punches[s.attack.index];s.attack.done=true;
   const hx=s.x+sin(s.yaw)*reach,hz=s.z+cos(s.yaw)*reach,solid=[.35,.7,1].some(k=>!ground.allowed(s.x+sin(s.yaw)*reach*k,s.z+cos(s.yaw)*reach*k,y));
   tell(solid?'hit':'punch',{index:s.attack.index,x:hx,z:hz});
  }
  const now=hypot(s.x-x0,s.z-z0)/dt;s.speed+=(now-s.speed)*ease(30,dt);if(now>.05)s.travel=wrap(atan2(s.x-x0,s.z-z0)-s.yaw);
  const forward=(s.vx*sin(s.yaw)+s.vz*cos(s.yaw)),gain=clamp((forward-ahead)/dt,-40,40);ahead=forward;s.push+=(gain-s.push)*ease(9,dt);
 }
 return {state:s,place,jump,dash,hit,
  // x, z: where the stick points on the ground (any length up to 1).
  step(dt,{x=0,z=0}={},ground){
   events.length=0;const amount=min(1,hypot(x,z)),dirX=amount?x/hypot(x,z):0,dirZ=amount?z/hypot(x,z):0,n=max(1,Math.ceil(dt/(1/90)-1e-6));
   for(let i=0;i<n;i++)advance(dt/n,dirX,dirZ,amount,ground);
   return events.slice();
  }};
}
// How much room the robot takes up from its feet to the tip of the hood.
export const HEIGHT=2.15;

// How far a spot is from an obstacle on the map: something round {x, z, radius},
// a box {minX, maxX, minZ, maxZ} or a rail {ax, az, bx, bz, half}.
export function gapTo(o,x,z){
 if(o.radius!==undefined)return Math.hypot(x-o.x,z-o.z)-o.radius;
 if(o.half!==undefined){const dx=o.bx-o.ax,dz=o.bz-o.az,t=Math.min(1,Math.max(0,((x-o.ax)*dx+(z-o.az)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-o.ax-dx*t,z-o.az-dz*t)-o.half;}
 return Math.hypot(Math.max(o.minX-x,0,x-o.maxX),Math.max(o.minZ-z,0,z-o.maxZ));
}
// What the motor needs to know of a scenario (see home-environments.js), given
// how home-navigation.js tests a step. Something with a `top` can be stood on:
// it stops who is below it and carries who is above; one who leaps at it gets
// over it once the feet are within LEDGE of the top. The ground itself stops
// who would walk up a face steeper than CLIMB, or leap into one.
export const LEDGE=.55,CLIMB=1.25;
const REACH=.45,CROWN=.12,CELL=6,RISE=.35;
export function groundOf(environment,{allowedPosition,slideAround,radius=.9}){
 const area=environment.navigation,ground=environment.groundHeight||(()=>0);
 // What stands near a spot, in squares of the map: a wood has hundreds.
 const cells=new Map(),none=[],key=(i,j)=>i*4099+j,reach=radius+.6;
 for(const o of area.obstacles){
  const [x0,x1,z0,z1]=o.radius!==undefined?[o.x-o.radius,o.x+o.radius,o.z-o.radius,o.z+o.radius]:o.half!==undefined?[min(o.ax,o.bx)-o.half,max(o.ax,o.bx)+o.half,min(o.az,o.bz)-o.half,max(o.az,o.bz)+o.half]:[o.minX,o.maxX,o.minZ,o.maxZ];
  for(let i=Math.floor((x0-reach)/CELL);i<=Math.floor((x1+reach)/CELL);i++)for(let j=Math.floor((z0-reach)/CELL);j<=Math.floor((z1+reach)/CELL);j++){const k=key(i,j);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(o);}
 }
 const near=(x,z)=>cells.get(key(Math.floor(x/CELL),Math.floor(z/CELL)))||none;
 // The obstacles that count at a height, for the tests of home-navigation.js.
 let height=0,ledge=.12;const standing={...area,around:(x,z)=>{const all=near(x,z);return all.some(o=>o.top<=height+ledge)?all.filter(o=>!(o.top<=height+ledge)):all;}};
 const at=(y,air)=>{height=y;ledge=air?LEDGE:.12;return standing;};
 const floor=(x,z,y=Infinity,air=false)=>{let h=ground(x,z);for(const o of near(x,z))if(o.top>h&&o.top<=y+(air?LEDGE:.3)&&gapTo(o,x,z)<(o.radius!==undefined?CROWN:REACH))h=o.top;return h;};
 // How steep the way there is, over a hand's breadth, so a bump is no wall.
 const steep=(x,z,dx,dz,y,air)=>{
  const way=hypot(dx,dz);if(way<1e-7)return false;const ux=dx/way,uz=dz/way;
  if(air)return ground(x+dx+ux*.2,z+dz+uz*.2)>y+LEDGE;
  const here=ground(x,z);return ground(x+ux*RISE,z+uz*RISE)-here>CLIMB*RISE&&ground(x+ux*RISE*2,z+uz*RISE*2)-here>CLIMB*RISE*2;
 };
 return {floor,depth:environment.waterDepth,head:environment.headroom,steep,
  allowed:(x,z,y,air)=>allowedPosition(x,z,at(y,air),radius),around:(x,z,dx,dz,y,air)=>slideAround(x,z,dx,dz,at(y,air),radius),
  // Come down beside something it stood on, it slips off the nearest free side.
  push(x,z,y,air){
   const close=near(x,z);if(!close.length||allowedPosition(x,z,at(y,air),radius))return null;
   for(const o of close){
    if(o.top===undefined||o.top<=y+(air?LEDGE:.12)||gapTo(o,x,z)>=radius)continue;const r=radius+.02;
    if(o.radius!==undefined){const d=hypot(x-o.x,z-o.z)||1e-3,k=(o.radius+r-d)/d;return {x:(x-o.x)*k,z:(z-o.z)*k};}
    let ways;
    if(o.half!==undefined){const dx=o.bx-o.ax,dz=o.bz-o.az,l=hypot(dx,dz)||1,nx=-dz/l,nz=dx/l,off=(x-o.ax)*nx+(z-o.az)*nz;ways=[o.half+r-off,-o.half-r-off].map(k=>[nx*k,nz*k]);}
    else ways=[[o.minX-r-x,0],[o.maxX+r-x,0],[0,o.minZ-r-z],[0,o.maxZ+r-z]];
    ways.sort((a,b)=>hypot(...a)-hypot(...b));
    const way=ways.find(([dx,dz])=>allowedPosition(x+dx,z+dz,at(y,air),radius-.02))||ways[0];return {x:way[0],z:way[1]};
   }
   return null;
  }};
}
export {clamp,ease,wrap};
