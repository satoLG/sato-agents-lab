import * as T from '../vendor/three.module.min.js';
import {createCompanionBot,poseCompanion} from './companion-bot.js';
import {poseFeet} from './companion-feet.js';
import {createRobotShadow} from './robot-shadow.js';
import {joinCast,leaveCast} from './cel-cast.js';
import {SCENE_SCALE} from './scene-scale.js';

// The boy on the side beach (ADR 0060): a robot of the same make as ours, a good
// deal smaller, in a yellow T-shirt and dark grey shorts. He only has a body
// here; what he says and how he plays volleyball is somebody else's.
//
//  createKid(art,{reduced}) ->
//  root       add it to the scenario (or to the court's root) and move and turn
//             it there, in the layout's metres; he looks along his own +z
//  rig        the robot inside (companion-bot.js): face, arms, feet
//  radius, height   .34 and .86 metres · eye, the height a balloon hangs from
//  pose(name,duration=0)  one of KID_POSES. With a duration he goes back to
//             'idle' after it; serve, bump, spike, wave and hop end by themselves
//  at         {name,age,contact}: `contact` turns true once, in the frame his hand
//             meets the ball in serve, bump and spike
//  step(t,dt,{speed,travelAngle,talk,look,floor,footing,height})  each frame
//             after moving him. speed in metres a second, travelAngle against
//             where he faces, look {x,y} -1 to 1 for his eyes, floor the ground
//             under him, footing(x,z) the ground around, height his jump
//  hand(target,side=1)    where a hand is, in the world's space
//  colliders  [{x:0,z:0,radius,top}] about root · points {talk:[x,y,z]}
//  dispose()
export const KID_POSES=['idle','talk','wave','ready','run','serve','bump','spike','cheer','hop','sad'];
const SIZE=.8,S=SIZE/SCENE_SCALE;
const {sin,cos,PI,min,max,exp,atan2,abs}=Math;
const ease=(rate,dt)=>1-exp(-rate*dt),soft=k=>{k=min(1,max(0,k));return k*k*(3-2*k);};
// How long the strokes last, and when the hand meets the ball.
const STROKES={serve:[.95,.56],bump:[.55,.2],spike:[.6,.24],hop:[.55,9],wave:[1.7,9]};
// The hands hang by the hem; HANG is how far out of the ball's reach that is.
const LOW=[[-.66,-.93,.16],[.66,-.93,.16]],HANG=1.5;

// Around the ball and below it: collar, shoulders, a hem that stands out.
function shirtShape(){
 const profile=[[.345,-.405],[.372,-.385],[.395,-.405],[.43,-.47],[.452,-.56],[.452,-.66],[.462,-.78],[.486,-.885],[.474,-.9],[.44,-.89],[.42,-.8]];
 const shape=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)).reverse(),36),p=shape.attributes.position;
 for(let i=0;i<p.count;i++){
  // Soft pleats towards the hem, a little longer behind.
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=atan2(x,z),down=soft((-y-.5)/.4),k=1+down*(.022*sin(a*7+.6)+.014*sin(a*3));p.setXYZ(i,x*k,y-.02*down*(1-cos(a)),z*k*.93);
 }
 shape.computeVertexNormals();return shape;
}
const sleeveShape=()=>new T.LatheGeometry([[.1,-.2],[.155,-.215],[.165,-.2],[.15,-.08],[.12,.03],[.06,.09]].map(([r,y])=>new T.Vector2(r,y)),18);
function hipsShape(){return new T.LatheGeometry([[.05,-1.045],[.25,-1.04],[.375,-.985],[.405,-.9],[.4,-.8],[.36,-.76]].map(([r,y])=>new T.Vector2(r,y)),30).scale(1,1,.9);}
const legShape=()=>new T.LatheGeometry([[.135,-.235],[.175,-.25],[.188,-.235],[.182,-.1],[.17,.03],[.1,.07]].map(([r,y])=>new T.Vector2(r,y)),20);

export function createKid(art,{reduced=()=>false}={}){
 const root=new T.Group(),holder=new T.Group(),rig=createCompanionBot(art,{reduced,shell:'#f3ead6',led:'#43e0b4',feet:true});
 root.name='beach-kid';holder.scale.setScalar(S);root.add(holder);holder.add(rig.root);rig.root.rotation.y=0;rig.root.name='beach-kid-body';
 const cloth=(colour,celShade)=>Object.assign(new T.MeshStandardMaterial({color:colour,roughness:.95,metalness:0,side:T.DoubleSide}),{userData:{celShade}});
 const yellow=cloth('#ffcb2e',[1.95,1.5,.45]),grey=cloth('#585b60',[1.3,1.2,.85]),hem=cloth('#f08a1c',[1.7,1.3,.5]);
 const put=(parent,shape,material,name)=>{const mesh=new T.Mesh(shape,material);mesh.name=name;mesh.castShadow=false;parent.add(mesh);return mesh;};
 // The clothes hang from the body's middle, not from the ball, which nods.
 const torso=new T.Group();rig.spine.parent.add(torso);torso.position.copy(rig.spine.position);
 const shirt=new T.Group();torso.add(shirt);shirt.position.y=.085;put(shirt,shirtShape(),yellow,'kid-shirt');
 put(shirt,new T.TorusGeometry(.372,.02,6,36).rotateX(PI/2).scale(1,1,.94),hem,'kid-collar').position.y=-.392;
 const sleeves=[-1,1].map(side=>{const sleeve=put(shirt,sleeveShape(),yellow,'kid-sleeve');sleeve.position.set(side*.4,-.56,.02);return sleeve;});
 const shorts=put(torso,hipsShape(),grey,'kid-shorts');
 const legs=[-1,1].map(side=>{const leg=new T.Group();leg.position.set(side*.2,-1.0,0);torso.add(leg);put(leg,legShape(),grey,'kid-leg');return leg;});
 // Coral straps over the feet.
 const strap=cloth('#f0634a',[1.7,1.1,.7]);for(const {mesh} of rig.feet){mesh.updateWorldMatrix(true,false);const box=new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position),wide=(box.max.x-box.min.x)/2,tall=box.max.y-box.min.y;
  const band=put(mesh,new T.TorusGeometry(1,.1,6,20,PI).scale(wide*1.04,tall*.62,wide*.5),strap,'kid-foot-strap');band.position.set(0,box.min.y+tall*.3,(box.min.z+box.max.z)/2+.06);}
 const shadow=createRobotShadow(.4);joinCast(rig.root);rig.idleStyles=['cloaked'];
 rig.arms.forEach((arm,i)=>arm.rest.set(...LOW[i]).normalize());

 const state={name:'idle',since:0,until:0,contact:false,crouch:0,lean:0,lift:0,droop:0,sway:0,turn:0},look={x:0,y:0};let clock=0,struck=false;
 const arms=(left,right=null)=>{const m=x=>x&&{shape:1,aim:'hang',reach:1,spin:0,tumble:0,length:.92,width:1,twist:0,...x};rig.setArms(0,m(left));if(right)rig.setArms(1,m(right));};
 const both=(x,y,z,more)=>arms({spot:[-x,y,z],...more},{spot:[x,y,z],...more});
 const rest=()=>both(...LOW[1],{reach:HANG});
 function pose(name,duration=0){
  if(!KID_POSES.includes(name))name='idle';const stroke=STROKES[name];
  Object.assign(state,{name,since:clock,until:duration||stroke?clock+(duration||stroke[0]):0,contact:false});struck=false;
  rig.face.mood({wave:'happy',cheer:'happy',hop:'happy',spike:'wide',sad:'ouch'}[name]||'normal');
  if(name==='wave')arms({spot:LOW[0],reach:HANG},{spot:[.7,.8,.3],aim:'out'});else if(name==='ready')both(.5,-.55,.85,{aim:'out',reach:1.12});else if(name==='bump')both(.17,-.8,.75,{aim:'out',reach:1.3});
  else if(name==='serve')arms({spot:[-.25,-.35,1],aim:'out',reach:1.15},{spot:[.75,-.3,-.75],aim:'out',reach:1.1});else if(name==='spike')arms({spot:[-.55,.55,.6],aim:'out'},{spot:[.45,.85,-.45],aim:'out',reach:1.15});
  else if(name==='cheer'||name==='hop')both(.62,.9,.2,{aim:'out',reach:1.1});else if(name==='sad')both(.5,-1,.1,{reach:HANG});else rest();
 }
 // The strokes, moment by moment, and what never stands still.
 function act(t,age,speed){
  const still=reduced(),n=state.name;let crouch=0,lean=0,lift=0,droop=0,sway=0,turn=0;
  if(n==='idle'){sway=.035*sin(t*1.1);if(speed>.25){const s=sin(rig.gait.phase*2*PI)*.55;both(.66,-.9,.15,{reach:HANG});rig.arms[0].target.set(-.66,-.9,.15+s).normalize();rig.arms[1].target.set(.66,-.9,.15-s).normalize();state.ran=true;}else if(state.ran){state.ran=false;rest();}}
  else if(n==='run'){lean=.16;const s=sin(rig.gait.phase*2*PI)*.8;both(.74,-.7,.1,{aim:'out',reach:1.35});rig.arms[0].target.set(-.74,-.7,.1+s).normalize();rig.arms[1].target.set(.74,-.7,.1-s).normalize();}
  else if(n==='talk'){const k=sin(t*2.6);sway=.05*sin(t*2.1);rig.arms[0].target.set(-.66,-.78+.16*k,.5).normalize();rig.arms[1].target.set(.66,-.7-.2*k,.55).normalize();}
  else if(n==='wave'){rig.arms[1].target.set(.62+.3*sin(age*11),.8,.3).normalize();sway=.06*sin(age*5.5);}
  else if(n==='ready'){crouch=.11+.015*sin(t*5.5);lean=.2;sway=.05*sin(t*2.75);}
  else if(n==='serve'){const up=soft(age/.42),hit=soft((age-.44)/.13);turn=-.45*up*(1-hit)+.25*hit*(1-soft((age-.62)/.3));crouch=.09*up*(1-hit);lean=-.14*up+.34*hit;rig.arms[0].target.set(-.25,-.35+1.35*up*(1-hit),1-.35*up).normalize();if(age>.44)arms({spot:[-.7,-.5,.2]},{spot:age<.66?[.2,.55,1]:[.1,-.5,1],aim:'out',reach:1.35});lift=.07*hit*(1-soft((age-.6)/.25));}
  else if(n==='bump'){const up=soft((age-.1)/.14),down=soft((age-.32)/.23);crouch=.14*(1-up)+.05*down;lean=.26-.2*up;both(.17,-.8+.62*up-.3*down,.8,{aim:'out',reach:1.3});}
  else if(n==='spike'){const hit=soft((age-.16)/.1);lean=-.2+.5*hit*(1-.5*soft((age-.35)/.25));turn=-.3*(1-hit)+.2*hit;if(age>.16)arms({spot:[-.8,-.3,.1]},{spot:age<.36?[.15,.35,1]:[.05,-.5,1],aim:'out',reach:1.4});}
  else if(n==='cheer'||n==='hop'){const k=abs(sin(age*(n==='hop'?PI/.55:6.2)));lift=(n==='hop'?.3:.2)*k;crouch=.07*(1-k);sway=n==='cheer'?.07*sin(age*6.2):0;}
  else if(n==='sad'){droop=.3;crouch=.05;sway=.04*sin(t*1.3);}
  return still?{crouch:crouch*.5,lean,lift:0,droop,sway:0,turn}:{crouch,lean,lift,droop,sway,turn};
 }
 const place=new T.Vector3(),q=new T.Quaternion();
 const kid={root,rig,radius:.34,height:.86,eye:.66,at:state,pose,
  colliders:[{x:0,z:0,radius:.3,top:.86}],points:{talk:[0,0,.95]},
  step(t,dt,{speed=0,travelAngle=0,talk=false,look:gaze=null,floor=root.position.y,footing=null,height=0}={}){
   clock+=dt;if(dt<=0)return;if(state.until&&clock>=state.until)pose('idle');
   const age=clock-state.since,to=act(clock,age,speed),stroke=STROKES[state.name],quick=ease(stroke?26:9,dt);
   state.contact=!!stroke&&!struck&&age>=stroke[1];if(state.contact)struck=true;
   for(const key of ['crouch','lean','lift','droop','sway','turn'])state[key]+=(to[key]-state[key])*quick;
   if(gaze){look.x+=(gaze.x-look.x)*ease(9,dt);look.y+=(gaze.y-look.y)*ease(9,dt);rig.face.look(look.x,look.y);}else rig.face.look(null);
   // His feet walk in the robots' own measure, wherever he is set down.
   const k=1/S,up=height+state.lift;
   poseCompanion(rig,reduced()?0:t+4,dt,{speed:speed*k,travelAngle,talk:talk||state.name==='talk'&&talk!==null&&talk,reduced:reduced()});
   holder.position.y=up;rig.root.position.set(root.position.x*k,(floor+up)*k,root.position.z*k);rig.root.rotation.y=root.rotation.y;
   poseFeet(rig,dt,{floor:footing?(x,z)=>footing(x*S,z*S)*k:()=>floor*k,tuck:up>.08?.6:0,reduced:reduced()});
   rig.root.position.set(0,0,0);rig.root.rotation.y=0;
   rig.hips.position.y-=state.crouch;rig.spine.rotation.x+=state.lean+state.droop;rig.spine.rotation.z+=state.sway;rig.spine.rotation.y+=state.turn;
   // The clothes follow the body a little behind it, the legs follow the feet.
   torso.position.copy(rig.spine.position);torso.rotation.set(rig.spine.rotation.x*.42,rig.spine.rotation.y*.75,-rig.spine.rotation.z*.1+rig.spine.rotation.z*.5);
   shirt.rotation.x+=((-state.lean*.2-rig.move*.06)-shirt.rotation.x)*ease(7,dt);shirt.scale.y=1-state.crouch*.5;
   legs.forEach((leg,i)=>{const foot=rig.feet[i].mesh.position,hip=rig.hips.position.y+torso.position.y-1.0,drop=max(.2,hip-foot.y);leg.rotation.x=-max(-.9,min(.9,atan2(foot.z-.03,drop)))*.75-torso.rotation.x;leg.rotation.z=max(-.4,min(.4,atan2(foot.x-leg.position.x,drop)))*.6;leg.scale.y=max(.72,min(1.25,drop/.62));});
   sleeves.forEach((sleeve,i)=>{const arm=rig.arms[i];place.copy(arm.dir).multiplyScalar(.76*arm.reach).applyEuler(rig.spine.rotation).sub(sleeve.position).normalize().negate();q.setFromUnitVectors(T.Object3D.DEFAULT_UP,place);sleeve.quaternion.slerp(q,ease(16,dt));});
   if(!shadow.mesh.parent&&root.parent)root.parent.add(shadow.mesh);if(shadow.mesh.parent){shadow.raise(rig.root);shadow.lay({x:root.position.x,y:floor+up,z:root.position.z},{floor,footing,shade:1});}
  },
  hand(target=new T.Vector3(),side=1){return rig.arms[side>0?1:0].mesh.getWorldPosition(target);},
  dispose(){leaveCast(rig.root);shadow.dispose();rig.face.dispose();root.removeFromParent();for(const m of [yellow,grey,hem,strap])m.dispose();torso.traverse(o=>o.geometry?.dispose());}};
 root.userData.kid=kid;return kid;
}
