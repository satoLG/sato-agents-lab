import * as T from '../vendor/three.module.min.js';
import {COURT_SIZE,RULES,createRally,untilTouch} from './volley.js';
import {COURT} from './seaside-layout.js';
import {SCENE_SCALE} from './scene-scale.js';
import {volleyBye,volleyCheer,volleyDown,volleyInvite} from './scene-talk.js';

// The beach court and the boy who plays there: they talk, and keep the ball up
// together (volley.js). `court` and `kid` are the artist's (quadra-volei.js,
// npc-crianca.js). `stage` is what the page lends: `talk` (scene-talk.js), `hud`
// (volley-hud.js), `lead` (which way the camera looks) and `face` (the robot).
const {hypot,atan2,sin,PI,min,max,exp}=Math,wrap=a=>atan2(sin(a),Math.cos(a));
// Where he waits, by the end of the trail, and his way round the net's ropes.
const REST={x:1.5,z:-3.1},ROUND=[{x:1.05,z:-3.85},{x:-.95,z:-3.85},{x:-1.3,z:-2.5}],SPOT={x:-2.3,z:.15};
// What his voice does with each of the lines he says (thing-sound.js).
const VOICE={play:'yes',later:'no'},STROKE={bump:.2,spike:.24};

export function createVolley(root,{court,kid},{move}){
 const mark=new T.Mesh(new T.RingGeometry(.86,1,40).rotateX(-PI/2),new T.MeshBasicMaterial({color:'#fff3c8',transparent:true,opacity:0,depthWrite:false,fog:false,toneMapped:false}));mark.renderOrder=2;mark.material.userData.keepsLight=true;mark.userData.dynamic=true;mark.name='volley-mark';court.root.add(mark);
 const ball=court.ball.root,rally=createRally(),s=rally.state,still=matchMedia('(prefers-reduced-motion: reduce)').matches;ball.rotation.order='YXZ';
 const at={x:REST.x,z:REST.z,yaw:PI/2};let stage=null,robot={x:99,y:0,z:99,playing:false},clock=0,asking=false,route=[],near=false,greeted=-99,voice='talk',swung=false;
 const look={yaw:PI/2,pitch:.47,back:1.55,at:{x:0,z:0}},palm=new T.Vector3(),from=new T.Vector3();
 const spot=()=>({x:COURT.x+at.x,z:COURT.z+at.z}),there=e=>({x:COURT.x+e.x,z:COURT.z+e.z});
 const say=(how,speak)=>{voice=how;speak(stage.talk);};
 function start(){rally.start();route=[...ROUND,SPOT];swung=false;stage.lead(look);stage.hud.show();}
 function stop(){
  if(!rally.playing)return;rally.stop();stage.lead(null);stage.hud.hide();
  // Back the way he came, from wherever he is.
  route=at.x<0||route.length?[...ROUND].reverse().filter(p=>at.x<0||p.x>at.x):[];route.push(REST);if(robot.playing)say('talk',volleyBye);
 }
 async function invite(){
  asking=true;voice='hello';kid.pose('wave');
  // The camera comes to one side, so that both are seen; the nearer one.
  const behind=atan2(robot.x-at.x,robot.z-at.z),side=wrap(stage.viewYaw-behind)<0?-1:1;
  stage.lead({yaw:behind+side*.85,pitch:.24,back:1,at:{x:(COURT.x+(robot.x+at.x)/2)*SCENE_SCALE,z:(COURT.z+(robot.z+at.z)/2)*SCENE_SCALE}});
  const yes=await volleyInvite(stage.talk);asking=false;if(yes&&robot.playing)start();else stage.lead(null);
 }
 const answer=e=>{
  const where=there(e),speed=hypot(s.ball.vx,s.ball.vy,s.ball.vz);
  if(e.kind==='wind')kid.pose('serve');
  else if(e.kind==='serve'){move('volley',{how:'serve',speed,at:where});swung=false;}
  else if(e.kind==='hit'){
   move('volley',{how:'hit',speed,at:where});
   if(e.by==='robot'){robot.rig?.gesture('up',.34);stage.face(-PI/2);say('cheer',talk=>volleyCheer(talk,stage.hud.hit()));swung=false;}
   else if(s.count%4===0)move('npc',{say:'effort',at:spot()});
  }else if(e.kind==='down'){
   move('volley',{how:'drop',speed,at:where});const result=stage.hud.drop();kid.pose(result.record?'cheer':'sad',1.5);say(result.record?'cheer':'aww',talk=>volleyDown(talk,result));
  }else if(e.kind==='thud')move('thud',{what:'ball',speed,at:where});
  else if(e.kind==='left')stop();
 };
 return {
  rally,kid,court,at,
  // The boy stands in the way only where he waits.
  obstacle:{x:COURT.x+REST.x,z:COURT.z+REST.z,radius:kid.radius,low:true,shut:()=>!rally.playing&&hypot(at.x-REST.x,at.z-REST.z)<.05},
  meet(value){stage=value;},stop,
  // Who speaks, for his voice; and where his head is, for the balloon.
  line(text){move('npc',{say:voice,length:text.length,at:spot()});voice='talk';},
  choice(id){voice=VOICE[id]||'talk';},
  head:target=>{kid.root.getWorldPosition(target).y+=kid.eye*SCENE_SCALE;return .3*SCENE_SCALE;},
  reach(){if(rally.playing)return 'volley';return !asking&&!route.length&&hypot(robot.x-at.x,robot.z-at.z)<1.75?'talk:kid':null;},
  interact(id){
   if(id==='volley'){rally.press();return true;}if(id!=='talk:kid')return false;
   if(!asking)invite();return true;
  },
  // A blow is a hit too.
  punch(){if(rally.playing)rally.press();},
  step(dt,next){
   clock+=dt;robot={...next,x:next.x-COURT.x,y:next.y-COURT.y,z:next.z-COURT.z};const d=hypot(robot.x-at.x,robot.z-at.z);
   if(rally.playing&&!next.playing)stop();if(d>14&&stage?.speaker==='kid'&&stage.talk.opened)stage.talk.close();
   kid.root.visible=d<60;if(d>75)return;
   const x0=at.x,z0=at.z;let face=null;
   if(route.length){const to=route[0],dx=to.x-at.x,dz=to.z-at.z,far=hypot(dx,dz),go=min(far,2.9*dt);if(far>1e-4){at.x+=dx/far*go;at.z+=dz/far*go;}if(far-go<.03)route.shift();}
   // The camera looks between the robot and where the ball comes down; held
   // upright a phone shows little to the sides.
   if(rally.playing){
    const aim=s.to==='robot'&&s.phase==='rally'?s.spot:{x:robot.x,z:0},most=.7,lean=(v,far)=>max(-far,min(far,v));look.at.x=(COURT.x+robot.x+lean((aim.x-robot.x)*.35-.5,most))*SCENE_SCALE;look.at.z=(COURT.z+robot.z+lean((aim.z-robot.z)*.5,most))*SCENE_SCALE;
    // Farther back only on the open court: by the trail the bank would be in the way.
    look.back=robot.x>.2&&max(Math.abs(robot.z)-COURT_SIZE.wide,robot.x-COURT_SIZE.long)<.6?1.55:1.05;
    // Until he is on his side, the ball waits with him.
    if(route.length){s.kid.x=at.x;s.kid.z=at.z;}
    else{
     for(const e of rally.step(dt,robot)){answer(e);if(!rally.playing)break;}
     // His arms set off before the ball is there.
     if(rally.playing){at.x=s.kid.x;at.z=s.kid.z;if(!swung&&untilTouch(s)<STROKE[s.stroke]){swung=true;kid.pose(s.stroke);}face=PI/2;}
    }
   }else if(!route.length)face=d<6.5?atan2(robot.x-at.x,robot.z-at.z):PI/2;
   const vx=(at.x-x0)/max(dt,1e-4),vz=(at.z-z0)/max(dt,1e-4),pace=hypot(vx,vz);if(face===null)face=pace>.01?atan2(vx,vz):at.yaw;
   const turn=wrap(face-at.yaw);at.yaw+=turn*(1-exp(-dt*9));
   // He waves at whoever comes, now and then.
   const close=d<6;if(close&&!near&&clock-greeted>12&&!rally.playing){greeted=clock;kid.pose('wave');}near=close;
   // Between strokes he keeps ready, or runs to where the ball will fall.
   const now=kid.at.name,idle=rally.playing?(pace>1.2?'run':route.length||s.phase!=='rally'?'idle':'ready'):pace>1.2?'run':'idle';if(['idle','ready','run'].includes(now)&&now!==idle)kid.pose(idle);
   const floor=COURT.y+court.ground(at.x,at.z);kid.root.position.set(COURT.x+at.x,floor,COURT.z+at.z);kid.root.rotation.y=at.yaw;
   const b=s.ball,away=rally.playing&&!route.length,gaze=away?{x:b.x-at.x,z:b.z-at.z,up:(b.y-.6)*.5}:d<6.5?{x:robot.x-at.x,z:robot.z-at.z,up:.25}:null,side=gaze&&wrap(atan2(gaze.x,gaze.z)-at.yaw);
   kid.step(clock,dt,{speed:pace,travelAngle:pace>.05?wrap(atan2(vx,vz)-at.yaw):0,talk:stage?.speaker==='kid'&&!!stage.talk.opened&&!rally.playing,look:gaze&&{x:max(-1,min(1,side)),y:max(-1,min(1,gaze.up))},floor,footing:(x,z)=>COURT.y+court.ground(x-COURT.x,z-COURT.z)});
   // The ball: in his hands until the serve, and by his feet while he waits.
   if(away&&s.phase!=='serve'){ball.position.set(b.x,max(b.y,court.ground(b.x,b.z)+court.ball.radius),b.z);if(!still){ball.rotation.x+=b.vz*dt*2.2+dt*b.spin*.2;ball.rotation.z-=b.vx*dt*2.2;}}
   else if(rally.playing){
    court.root.worldToLocal(kid.hand(palm,-1));palm.y+=court.ball.radius*.9;
    if(s.phase==='serve'&&s.wound>=0){const k=min(1,s.wound/RULES.wind);if(k<=.35)from.copy(palm);else{const u=(k-.35)/.65;palm.set(from.x+(at.x+.34-from.x)*u,from.y+(1.15-from.y)*u+.5*sin(u*PI)*(1-u*.3),from.z+(at.z-from.z)*u);}}
    ball.position.copy(palm);
   }else{const a=at.yaw+1.1,x=at.x+sin(a)*.45,z=at.z+Math.cos(a)*.45;ball.position.set(x,court.ground(x,z)+court.ball.radius,z);}
   court.ball.lay();
   // Where it comes down on the robot's side: a ring that closes as it nears.
   const on=rally.playing&&s.to==='robot'&&s.phase==='rally',k=on?s.eta/s.flight:0;mark.position.set(s.spot.x,court.ground(s.spot.x,s.spot.z)+.03,s.spot.z);mark.scale.setScalar(.34+.62*k);mark.material.opacity+=((on?.85:0)-mark.material.opacity)*(1-exp(-dt*12));mark.visible=mark.material.opacity>.02;
  },
  dispose(){mark.geometry.dispose();mark.material.dispose();},
 };
}
