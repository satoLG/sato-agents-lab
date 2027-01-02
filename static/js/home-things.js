import * as T from '../vendor/three.module.min.js';
import {painted} from './home-props.js';
import {joinParts} from './join-parts.js';
import {LOOSE_THINGS} from './seaside-layout.js';
import {carried,createLoose,createLooseWorld,grasp,graspable,release,resetLoose,stepLoose,strike} from './loose-body.js';

// The cushions and books on the floor of the house: what the robot picks up,
// carries, throws and bumps into. How they move is loose-body.js; here they get
// their shape and what the hand button does with them (ADR 0059).
const CUSHIONS=['#e0953a','#4f7f78','#c9574a'],BOOKS=[['#a63d35','#e9c46a'],['#2f5d73','#e8dcc0'],['#567a46','#f0d9a0'],['#6a4a78','#e7c9a5']];
const SIZE={cushion:{x:.25,y:.085,z:.25},book:{x:.13,y:.03,z:.17}};

// A square pillow: thick in the middle, pinched at its corners, with a piped edge.
function pillow(colour){
 const n=10,g=new T.BoxGeometry(1,1,1,n,2,n),{x:hx,y:hy,z:hz}=SIZE.cushion,at=g.attributes.position;
 for(let i=0;i<at.count;i++){const u=at.getX(i)*2,w=at.getZ(i)*2,v=at.getY(i)*2,full=Math.sqrt(Math.max(0,(1-u*u*.97)*(1-w*w*.97))),waist=1-.09*(1-u*u)*(Math.abs(w)>.99?1:0)-.09*(1-w*w)*(Math.abs(u)>.99?1:0);at.setXYZ(i,u*hx*waist*1.04,v*hy*(.16+.98*full),w*hz*waist*1.04);}
 g.computeVertexNormals();return painted(g,colour,'cloth');
}
// Two boards, a spine and the pages, in one geometry.
function volume([cover,mark]){
 const {x,y,z}=SIZE.book,box=(w,h,d,px,py,pz,colour,surface)=>painted(new T.BoxGeometry(w,h,d).translate(px,py,pz),colour,surface);
 const parts=[box(x*2,.009,z*2,0,y-.0045,0,cover,'smooth'),box(x*2,.009,z*2,0,-y+.0045,0,cover,'smooth'),box(.012,y*2,z*2,-x+.006,0,0,cover,'smooth'),box(x*2-.022,y*2-.018,z*2-.024,.002,0,0,'#f3e7cb','paper'),box(x*1.1,.002,.014,.01,y+.0006,-z*.45,mark,'smooth'),box(x*.8,.002,.01,.01,y+.0006,-z*.28,mark,'smooth')];
 return joinParts(parts);
}

// `make` lets another module bring the models: {cushion(look), book(look)} → {root, half}.
export function createThings(root,house,{obstacles,floor,water,ceiling,cue,make={}}){
 const world=createLooseWorld({obstacles,floor,water,ceiling}),shapes=new Map();
 const provisional=(kind,look)=>{const key=`${kind}${look}`;if(!shapes.has(key))shapes.set(key,kind==='cushion'?pillow(CUSHIONS[look%3]):volume(BOOKS[look%4]));return {root:house.cloth(shapes.get(key),`loose-${kind}`,'vec3(.4,.27,.18)'),half:SIZE[kind]};};
 const list=[],meshes=[];
 for(const {kind,look,x,z,yaw,on} of LOOSE_THINGS){
  const {root:mesh,half}=make[kind]?.(look)||provisional(kind,look),b=createLoose({kind,x,z,half,yaw,y:on?floor(x,z)+half.y*3+.002:null,soft:kind==='cushion'},world);
  mesh.name=`loose-${kind}-${list.length}`;mesh.rotation.order='YXZ';mesh.userData.dynamic=true;root.add(mesh);list.push(b);meshes.push(mesh);
 }
 let hand=null,robot={x:0,y:-99,z:0,yaw:0,vx:0,vz:0,vy:0},grip=0,lost=0;
 const draw=()=>list.forEach((b,i)=>{const mesh=meshes[i];mesh.position.set(b.x,b.y,b.z);mesh.rotation.set(b.pitch,b.yaw,b.roll);mesh.updateMatrix();});
 draw();
 const drop=()=>{if(!hand)return;const b=hand;hand=null;release(b,robot,world,{power:.12});};
 const pitch=b=>b.kind==='book'?1.25:.8;
 return {
  list,world,meshes,get hand(){return hand;},
  // What the button offers from here: to throw what is held, or to take what is near.
  // `nearer`: how far a door or a curtain within reach is; the closest one wins.
  reach(nearer=Infinity){if(hand)return 'throw';const b=graspable(list,robot);return b&&Math.hypot(b.x-robot.x,b.z-robot.z)<nearer?'grab':null;},
  interact(id){
   if(id==='throw'&&hand){const b=hand;hand=null;release(b,robot,world);cue('throw',b.x,b.z,{loud:.8,pitch:pitch(b)});robot.rig?.gesture('strike',.42);return true;}
   if(id==='grab'&&!hand){const b=graspable(list,robot);if(!b)return false;hand=b;grasp(b);grip=0;cue('grab',b.x,b.z,{loud:.6,pitch:pitch(b)});return true;}
   return false;
  },
  punch(e){for(const _ of Array(strike(list,e)))cue('thud',e.x,e.z,{loud:.7,pitch:1});},
  drop,
  // Each frame, after the robot has moved; `playing` while the visitor leads it.
  step(dt,next){
   robot=next;if(hand&&(!next.playing||next.under))drop();
   for(const {kind,body,loud} of stepLoose(list,world,dt,next.playing?next:null))cue(kind==='thud'?'thud':'plop',body.x,body.z,{loud:loud*(body.soft?.7:1),pitch:pitch(body)});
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
  dispose(){for(const g of shapes.values())g.dispose();},
 };
}
