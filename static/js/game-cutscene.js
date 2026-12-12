import * as T from '../vendor/three.module.min.js';

// Shared pieces of the mini games' cutscenes: entering and leaving a game is
// one continuous shot. A shot is a camera view (position, orientation, field of
// view and virtual canvas height, as in home-scene.js); a cutscene blends from
// the view the visitor was looking at into the game's own framing, and back.
// Every cutscene is skipped under prefers-reduced-motion.
export const smooth=p=>{p=Math.min(1,Math.max(0,p));return p*p*(3-2*p);};
export const easeOut=p=>{p=Math.min(1,Math.max(0,p));return 1-(1-p)**3;};
export const easeIn=p=>{p=Math.min(1,Math.max(0,p));return p*p*p;};
// Progress of a beat that runs from `from` to `to` seconds.
export const beat=(time,from,to)=>Math.min(1,Math.max(0,(time-from)/Math.max(1e-6,to-from)));
export const wrapAngle=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
export const lerpAngle=(a,b,p)=>a+wrapAngle(b-a)*p;

const lookMatrix=new T.Matrix4(),UP=new T.Vector3(0,1,0);
export function shot(position=new T.Vector3(),quaternion=new T.Quaternion(),fov=50,full=0){return {position:position.clone(),quaternion:quaternion.clone(),fov,full};}
// The camera as it is now; `full` is the virtual canvas height of a view offset (0: none).
export function snapshot(camera){return shot(camera.position,camera.quaternion,camera.fov,camera.view?.enabled?camera.view.fullHeight:0);}
// A view from a point toward another one.
export function viewFrom(position,target,fov){lookMatrix.lookAt(position,target,UP);return shot(position,new T.Quaternion().setFromRotationMatrix(lookMatrix),fov);}
export function copyShot(into,from){into.position.copy(from.position);into.quaternion.copy(from.quaternion);into.fov=from.fov;into.full=from.full;return into;}

// Puts the camera between two shots. The view offset (the home page's stage
// framing) eases out to none, so the first frame repeats the page's own.
export function applyBlend(camera,a,b,p,size){
 camera.position.lerpVectors(a.position,b.position,p);camera.quaternion.slerpQuaternions(a.quaternion,b.quaternion,p);
 camera.fov=a.fov+(b.fov-a.fov)*p;
 const fullA=a.full||size.height,fullB=b.full||size.height,full=fullA+(fullB-fullA)*p;
 camera.aspect=size.width/full;
 if(Math.abs(full-size.height)<.5)camera.clearViewOffset();else camera.setViewOffset(size.width,full,0,0,size.width,size.height);
 camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
}
// Several shots in a row: [[seconds, shot], ...]; each leg eases in and out.
export function applyTrack(camera,keys,time,size){
 if(time<=keys[0][0]){applyBlend(camera,keys[0][1],keys[0][1],1,size);return;}
 for(let i=1;i<keys.length;i++){
  const [t0,a]=keys[i-1],[t1,b]=keys[i];
  if(time<=t1){applyBlend(camera,a,b,smooth((time-t0)/Math.max(1e-6,t1-t0)),size);return;}
 }
 const last=keys.at(-1)[1];applyBlend(camera,last,last,1,size);
}

// The robot glides between two points on the floor, turned toward where it
// goes and, near the end, toward where it should face. Returns the speed, which
// the scene turns into the companion's lean.
export function glide(rig,from,to,p,{endYaw=null,startYaw=null,duration=1}={}){
 const e=smooth(p),dx=to.x-from.x,dz=to.z-from.z,distance=Math.hypot(dx,dz);
 rig.root.position.x=from.x+dx*e;rig.root.position.z=from.z+dz*e;
 const heading=distance>.05?Math.atan2(dx,dz):(endYaw??rig.root.rotation.y);
 const begin=startYaw??heading,turnIn=smooth(Math.min(1,p/.25)),turnOut=endYaw===null?0:smooth((p-.7)/.3);
 rig.root.rotation.y=lerpAngle(lerpAngle(begin,heading,turnIn),endYaw??heading,turnOut);
 // Speed is the derivative of the smoothstep: 6p(1-p) times distance over duration.
 return p<=0||p>=1?0:6*p*(1-p)*distance/Math.max(.05,duration);
}
