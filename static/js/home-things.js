import {LOOSE_THINGS} from './seaside-layout.js';
import {carried,createLoose,createLooseWorld,grasp,graspable,release,resetLoose,stepLoose,strike} from './loose-body.js';

// The cushions and books on the floor of the house: what the robot picks up,
// carries, throws and bumps into. How they move is loose-body.js; here they get
// their shape and what the hand button does with them (ADR 0059).
// `make` draws them (props-casa.js): {cushion(look), book(look)}.
export function createThings(root,make,{obstacles,floor,water,ceiling,move}){
 const world=createLooseWorld({obstacles,floor,water,ceiling}),list=[],props=[],rest=[],give=[];
 for(const {kind,look,x,z,yaw,on} of LOOSE_THINGS){
  const prop=make[kind](look),{half}=prop,b=createLoose({kind,x,z,half,yaw,y:on?floor(x,z)+half.y*3+.002:null,soft:kind==='cushion'},world);
  prop.root.name=`loose-${kind}-${list.length}`;prop.root.rotation.order='YXZ';root.add(prop.root);list.push(b);props.push(prop);give.push(0);
 }
 let hand=null,robot={x:0,y:-99,z:0,yaw:0,vx:0,vz:0,vy:0},grip=0,lost=0;
 // Each lies still or is drawn where it went, its shadow on what is under it.
 const draw=all=>list.forEach((b,i)=>{
  if(b.asleep&&rest[i]&&!all)return;rest[i]=b.asleep;const {root:mesh,lay}=props[i],under=world.under(b);mesh.position.set(b.x,b.y,b.z);mesh.rotation.set(b.pitch,b.yaw,b.roll);
  lay({floor:under,footing:under>floor(b.x,b.z)+.02?null:floor});
 });
 draw(true);
 const drop=()=>{if(!hand)return;const b=hand;hand=null;release(b,robot,world,{power:.12});};
 const place=({x,z})=>({x,z});
 return {
  list,world,props,get hand(){return hand;},
  // What the button offers from here: to throw what is held, or to take what is near.
  // `nearer`: how far a door or a curtain within reach is; the closest one wins.
  reach(nearer=Infinity){if(hand)return `throw:${hand.kind}`;const b=graspable(list,robot);return b&&Math.hypot(b.x-robot.x,b.z-robot.z)<nearer?`grab:${b.kind}`:null;},
  interact(id){
   const does=id.split(':')[0];
   if(does==='throw'&&hand){const b=hand;hand=null;release(b,robot,world);move('throw',{what:b.kind,speed:Math.hypot(b.vx,b.vy,b.vz),at:place(b)});robot.rig?.gesture('strike',.42);return true;}
   if(does==='grab'&&!hand){const b=graspable(list,robot);if(!b)return false;hand=b;grasp(b);grip=0;move('grab',{what:b.kind,at:place(b)});return true;}
   return false;
  },
  punch(e){if(strike(list,e))move('thud',{what:'cushion',speed:4,at:place(e)});},
  drop,
  // Each frame, after the robot has moved; `playing` while the visitor leads it.
  step(dt,next){
   robot=next;if(hand&&(!next.playing||next.under))drop();
   for(const {kind,body,speed} of stepLoose(list,world,dt,next.playing?next:null)){move(kind==='thud'?'thud':'plop',{what:body.kind,speed,at:place(body)});give[list.indexOf(body)]=Math.min(1,speed/7);}
   // A cushion gives where it lands, and fills again.
   give.forEach((k,i)=>{if(k)props[i].squash(give[i]=k<.02?0:k*Math.exp(-dt*9));});
   if(hand){
    grip=Math.min(1,grip+dt/.22);const at=carried(hand,next,world),k=1-(1-grip)**3,soft=k>=1?1:1-Math.exp(-dt*26*Math.max(.3,k));
    hand.x+=(at.x-hand.x)*soft;hand.y+=(at.y-hand.y)*soft;hand.z+=(at.z-hand.z)*soft;const turn=Math.atan2(Math.sin(next.yaw-hand.yaw),Math.cos(next.yaw-hand.yaw));hand.yaw+=turn*(1-Math.exp(-dt*18));
    hand.pitch+=(0-hand.pitch)*(1-Math.exp(-dt*12));hand.roll+=(0-hand.roll)*(1-Math.exp(-dt*12));
    next.rig?.setArms('both',{shape:1,aim:'out',reach:1.16},.25);next.rig?.arms.forEach(arm=>arm.target.set(arm.side*.55,.84,.06).normalize());
   }
   // What was left far off, or at sea, is back in its place once nobody looks.
   if((lost+=dt)>3){lost=0;for(const b of list)if(!b.held&&Math.hypot(b.x-next.x,b.z-next.z)>24&&Math.hypot(b.x-b.home.x,b.z-b.home.z)>12)resetLoose(b);}
   draw();
  },
  dispose(){for(const prop of props)prop.dispose();},
 };
}
