import * as T from '../vendor/three.module.min.js';

// A step straight into something round goes around it instead of stopping.
export function slideAround(x,z,dx,dz,area,radius=.65){
 let nx=x+dx,nz=z+dz;const step=Math.hypot(dx,dz);if(step<1e-6)return null;
 for(const o of area.obstacles){
  if(!o.radius)continue;const reach=o.radius+radius+1e-3,d=Math.hypot(nx-o.x,nz-o.z);
  if(d>=reach||d<1e-6)continue;nx=o.x+(nx-o.x)/d*reach;nz=o.z+(nz-o.z)/d*reach;
 }
 const moved=Math.hypot(nx-x,nz-z);if(moved>step*1.5||(nx-x)*dx+(nz-z)*dz<=0)return null;
 return allowedPosition(nx,nz,area,radius)?{x:nx,z:nz}:null;
}

// Sliding circle collision: both robot and camera remain inside the authored room.
export function allowedPosition(x,z,area,radius=.65){
 if(!area||x<area.minX+radius||x>area.maxX-radius||z<area.minZ+radius||z>area.maxZ-radius)return false;
 // A winding place (the forest's trail) says itself what is open ground.
 if(area.inside&&!area.inside(x,z,radius))return false;
 return !area.obstacles.some(o=>{
  if(o.radius)return Math.hypot(x-o.x,z-o.z)<o.radius+radius;
  const dx=Math.max(o.minX-x,0,x-o.maxX),dz=Math.max(o.minZ-z,0,z-o.maxZ);
  return dx*dx+dz*dz<radius*radius;
 });
}

// The camera may pass over low obstacles (a stump, a console) that the robot
// still walks around.
const cameraAreas=new WeakMap();
function cameraArea(area){
 if(!area)return area;if(!cameraAreas.has(area))cameraAreas.set(area,{...area,obstacles:area.obstacles.filter(o=>!o.low)});
 return cameraAreas.get(area);
}
// Exploring, the wheel and a two-finger pinch move the camera in and out.
// Play starts pulled back, so the robot is seen whole with room around it.
export const ZOOM={start:9.6,min:2.6,max:15};
const PITCH=.34,PACE=3.6;

export function createHomeNavigation(container,rig,camera,{getEnvironment,onChange}){
 const home=container.closest('#home'),stick=document.getElementById('home-joystick'),knob=stick.firstElementChild;
 const keys=new Set(),axis={x:0,y:0},pointers=new Map(),target=new T.Vector3(),desired=new T.Vector3(),front=new T.Vector3(),orbit=new T.Vector3(),aim=new T.Vector3();
 let alignFront=false,held=false,active=false,yaw=Math.PI,viewYaw=0,pitch=PITCH,viewPitch=PITCH,lift=PITCH,speed=0,travelAngle=0,returning=false,stickPointer=null,frontYaw=0,boom=ZOOM.start,zoom=ZOOM.start,pinch=null;
 const listeners=[];
 const listen=(el,event,fn,options)=>{el.addEventListener(event,fn,options);listeners.push(()=>el.removeEventListener(event,fn,options));};
 const controls=()=>!held&&!document.querySelector('dialog[open]')&&home.dataset.history!=='true'&&!document.hidden&&!document.activeElement?.matches('input,textarea,[contenteditable=true]');
 const background=event=>!event.target.closest('button,a,input,textarea,dialog,#home-chat,#home-history,#home-speech');
 function reset(){keys.clear();pointers.clear();pinch=null;axis.x=axis.y=0;stickPointer=null;stick.hidden=true;knob.style.transform='';speed=0;container.dataset.moving='false';}
 function setActive(value){
  value=!!value&&!!getEnvironment();if(active===value)return active;
  active=value;reset();returning=!active;home.dataset.exploring=String(active);container.dataset.exploring=String(active);
  if(active){yaw=Math.atan2(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z);viewYaw=yaw;pitch=viewPitch=lift=PITCH;zoom=ZOOM.start;boom=Math.hypot(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z);document.activeElement?.blur();}
  // Leaving, the robot turns to face the camera where it stands; the camera
  // keeps its side and only settles to the usual distance and height.
  if(!active)alignFront=true;
  onChange?.(active);return active;
 }
 const editable=event=>event.target.closest('input,textarea,[contenteditable=true]');
 listen(window,'keydown',event=>{
  if(!active||editable(event))return;if(event.key==='Escape'){if(!event.defaultPrevented)setActive(false);return;}
  if(!controls())return;const key=event.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){event.preventDefault();keys.add(key);}
 });
 listen(window,'keyup',event=>keys.delete(event.key.toLowerCase()));listen(window,'blur',reset);listen(document,'visibilitychange',reset);
 function joystick(event,p){
  const dx=event.clientX-p.x,dy=event.clientY-p.y,length=Math.hypot(dx,dy),scale=Math.min(1,38/Math.max(1,length));
  axis.x=dx*scale/38;axis.y=-dy*scale/38;knob.style.transform=`translate(${dx*scale}px,${dy*scale}px)`;
 }
 listen(home,'pointerdown',event=>{
  if(!active||!controls()||!background(event)||event.button>0)return;
  event.preventDefault();const rect=home.getBoundingClientRect(),touch=event.pointerType!=='mouse';
  const p={x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,stick:touch&&event.clientX-rect.left<rect.width*.4&&stickPointer===null};
  const other=[...pointers.values()].find(o=>o.touch);p.touch=touch;p.at=performance.now();
  // A second finger landing right after a first one that has not moved yet,
  // or beside another look finger, pinches to zoom; a stick the first one
  // started turns back into a finger.
  if(touch&&other&&((p.at-other.at<220&&Math.hypot(other.lastX-other.x,other.lastY-other.y)<12)||(!other.stick&&!p.stick))){
   p.stick=false;if(other.stick){stickPointer=null;axis.x=axis.y=0;stick.hidden=true;knob.style.transform='';other.stick=false;}
   pinch={distance:Math.hypot(p.x-other.lastX,p.y-other.lastY),zoom};
  }
  pointers.set(event.pointerId,p);try{home.setPointerCapture(event.pointerId);}catch{}
  if(p.stick){stickPointer=event.pointerId;stick.style.left=`${p.x-rect.left}px`;stick.style.top=`${p.y-rect.top}px`;stick.hidden=false;joystick(event,p);}
 });
 listen(home,'pointermove',event=>{
  const p=pointers.get(event.pointerId);if(!active||!p||!controls())return;event.preventDefault();
  if(pinch&&!p.stick){
   const other=[...pointers.entries()].find(([id,o])=>id!==event.pointerId&&!o.stick)?.[1];
   if(other){const d=Math.hypot(event.clientX-other.lastX,event.clientY-other.lastY);zoom=T.MathUtils.clamp(pinch.zoom*pinch.distance/Math.max(20,d),ZOOM.min,ZOOM.max);}
  }else if(p.stick)joystick(event,p);else{yaw-=(event.clientX-p.lastX)*.006;pitch=T.MathUtils.clamp(pitch+(event.clientY-p.lastY)*.004,.08,.85);}
  p.lastX=event.clientX;p.lastY=event.clientY;
 });
 const release=event=>{pointers.delete(event.pointerId);if([...pointers.values()].filter(o=>!o.stick).length<2)pinch=null;if(stickPointer===event.pointerId){stickPointer=null;axis.x=axis.y=0;stick.hidden=true;knob.style.transform='';}};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])listen(home,event,release);
 listen(home,'wheel',event=>{
  if(!active||!controls()||!background(event))return;event.preventDefault();
  const step=event.deltaMode===1?event.deltaY*16:event.deltaMode===2?event.deltaY*400:event.deltaY;
  zoom=T.MathUtils.clamp(zoom*Math.exp(step*.0012),ZOOM.min,ZOOM.max);
 },{passive:false});
 // Safari's own pinch would zoom the page instead.
 for(const type of ['gesturestart','gesturechange'])listen(document,type,event=>{if(active||home.dataset.game)event.preventDefault();},{passive:false});
 listen(home,'contextmenu',event=>{if(active&&background(event))event.preventDefault();});
 // Held (while the robot opens a portal) the playable mode stays on, but
 // nothing moves the robot or the camera; let go, the camera is taken from
 // wherever it was left, so nothing jumps.
 function hold(value){
  held=!!value;reset();if(held||!active)return;
  yaw=viewYaw=Math.atan2(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z);
  boom=Math.hypot(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z)/Math.cos(lift);
 }
 function update(dt){
  const environment=getEnvironment();speed=0;if(held)return speed;
  if(active&&environment){
   const area=environment.navigation,view=area.room?.(rig.root.position.x,rig.root.position.z)||cameraArea(area),a=controls()?axis.x+Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')):0;
   const b=controls()?axis.y+Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown')):0;
   const magnitude=Math.min(1,Math.hypot(a,b)),normal=Math.max(1,Math.hypot(a,b));
   const dx=(Math.cos(yaw)*a-Math.sin(yaw)*b)/normal*PACE*dt,dz=(-Math.sin(yaw)*a-Math.cos(yaw)*b)/normal*PACE*dt;
   const oldX=rig.root.position.x,oldZ=rig.root.position.z;
   if(allowedPosition(oldX+dx,oldZ,area,.9))rig.root.position.x+=dx;
   if(allowedPosition(rig.root.position.x,oldZ+dz,area,.9))rig.root.position.z+=dz;
   if((dx||dz)&&rig.root.position.x===oldX&&rig.root.position.z===oldZ){const around=slideAround(oldX,oldZ,dx,dz,area,.9);if(around){rig.root.position.x=around.x;rig.root.position.z=around.z;}}
   speed=Math.hypot(rig.root.position.x-oldX,rig.root.position.z-oldZ)/dt;
   if(speed>.01){const heading=Math.atan2(rig.root.position.x-oldX,rig.root.position.z-oldZ),delta=Math.atan2(Math.sin(heading-rig.root.rotation.y),Math.cos(heading-rig.root.rotation.y));rig.root.rotation.y+=delta*(1-Math.exp(-dt*10));travelAngle=Math.atan2(Math.sin(heading-rig.root.rotation.y),Math.cos(heading-rig.root.rotation.y));}
   rig.root.position.y=environment.groundHeight?.(rig.root.position.x,rig.root.position.z)||0;
   target.copy(rig.root.position);target.y+=1.15;
   viewYaw+=Math.atan2(Math.sin(yaw-viewYaw),Math.cos(yaw-viewYaw))*(1-Math.exp(-dt*9));viewPitch+=(pitch-viewPitch)*(1-Math.exp(-dt*9));
   // A spring arm: the camera keeps the yaw the visitor chose and only the
   // arm's length gives way, against the walls and under the ceiling, worked
   // out exactly rather than by trial angles, so turning by a wall never
   // jumps or shakes. Furniture and trees in between do not stop it: they
   // open around the robot instead (see see-through.js). Pressed close by a
   // wall, the arm tilts up so the robot stays in view from above.
   const reach=(angle,tilt)=>{
    const sx=Math.sin(angle)*Math.cos(tilt),sz=Math.cos(angle)*Math.cos(tilt),sy=Math.sin(tilt),margin=.3;let limit=zoom;
    if(sx>1e-4)limit=Math.min(limit,(view.maxX-margin-target.x)/sx);else if(sx<-1e-4)limit=Math.min(limit,(view.minX+margin-target.x)/sx);
    if(sz>1e-4)limit=Math.min(limit,(view.maxZ-margin-target.z)/sz);else if(sz<-1e-4)limit=Math.min(limit,(view.minZ+margin-target.z)/sz);
    if(view.ceiling&&sy>1e-4)limit=Math.min(limit,(view.ceiling-target.y)/sy);
    // A ceiling that slopes: lines across x, [x, y, x, y], open upwards.
    for(const [xa,ya,xb,yb] of view.slopes||[]){const k=(yb-ya)/(xb-xa),climb=sy-k*sx,gap=ya+k*(target.x-xa)-margin-target.y;if(climb>1e-4)limit=Math.min(limit,gap/climb);}
    return Math.max(.6,limit);
   };
   let tilt=viewPitch,room=reach(viewYaw,tilt);
   if(room<2.6){tilt=Math.min(1.05,viewPitch+(2.6-room)*.28);room=reach(viewYaw,tilt);}
   lift+=(tilt-lift)*(1-Math.exp(-dt*6));
   room=reach(viewYaw,lift);
   // Pulled in at once (never through a wall), let out gently. What stands in
   // the open (a house seen from its garden) comes in between smoothly.
   if(area.block){aim.set(target.x+Math.sin(viewYaw)*room*Math.cos(lift),target.y+Math.sin(lift)*room,target.z+Math.cos(viewYaw)*room*Math.cos(lift));const clear=Math.max(1.2,room*area.block(target,aim));if(clear<room){room=clear<boom?boom+(clear-boom)*(1-Math.exp(-dt*9)):clear;}}
   boom=room<boom?room:boom+(room-boom)*(1-Math.exp(-dt*3.5));
   aim.set(target.x+Math.sin(viewYaw)*boom*Math.cos(lift),target.y+Math.sin(lift)*boom,target.z+Math.cos(viewYaw)*boom*Math.cos(lift));
   // Over uneven ground (the forest) the camera keeps clear of the slope.
   const ground=(environment.groundHeight?.(aim.x,aim.z)||0)+.35;if(aim.y<ground)aim.y=ground;
   camera.position.copy(aim);camera.lookAt(target);camera.updateMatrixWorld(true);
   container.dataset.moving=String(magnitude>.02&&speed>.01);
  }else if(returning){
   const delta=Math.atan2(Math.sin(frontYaw+.12-rig.root.rotation.y),Math.cos(frontYaw+.12-rig.root.rotation.y));rig.root.rotation.y+=delta*(1-Math.exp(-dt*7));
  }
  return speed;
 }
 function frameFront(basePosition,baseTarget,dt,baseFov){
  if(active)return;
  // Framing follows ground translation, never the fall or hover animation.
  const floor=getEnvironment()?.groundHeight?.(rig.root.position.x,rig.root.position.z)||0;
  desired.set(rig.root.position.x,floor,rig.root.position.z);
  if(alignFront){
   // Keep the camera's side when the view from there is clear; by a wall,
   // take the nearest clear angle instead.
   alignFront=false;const base=Math.atan2(basePosition.x-baseTarget.x,basePosition.z-baseTarget.z),current=Math.atan2(camera.position.x-desired.x,camera.position.z-desired.z)-base;
   const area=cameraArea(getEnvironment()?.navigation),need=Math.hypot(basePosition.x-baseTarget.x,basePosition.z-baseTarget.z);frontYaw=current;
   if(area){
    let best=-Infinity;
    for(let i=0;i<32;i++){
     const offset=(i<16?i:i-32)*Math.PI/16,angle=current+offset,viewAngle=angle+base;let distance=0;
     for(let d=.2;d<=need+.2;d+=.2){if(!allowedPosition(desired.x+Math.sin(viewAngle)*d,desired.z+Math.cos(viewAngle)*d,area,.25+.5*Math.min(1,d/1.5)))break;distance=d;}
     const score=Math.min(distance,need)-Math.abs(offset)*.3;if(score>best){best=score;frontYaw=angle;}
    }
   }
  }
  front.copy(basePosition).applyAxisAngle(T.Object3D.DEFAULT_UP,frontYaw).add(desired);target.copy(baseTarget).add(desired);
  const area=cameraArea(getEnvironment()?.navigation);
  if(area){
   orbit.copy(front).sub(target);let fraction=1;
   for(let f=.06;f<=1;f+=.02){if(!allowedPosition(target.x+orbit.x*f,target.z+orbit.z*f,area,.25+.5*Math.min(1,orbit.length()*f/1.5))){fraction=Math.max(.06,f-.02);break;}}
   front.copy(target).addScaledVector(orbit,fraction);
  }
  if(returning){
   const currentAngle=Math.atan2(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z),goalAngle=Math.atan2(front.x-rig.root.position.x,front.z-rig.root.position.z);
   const angle=currentAngle+Math.atan2(Math.sin(goalAngle-currentAngle),Math.cos(goalAngle-currentAngle))*(1-Math.exp(-dt*5));
   const radius=Math.hypot(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z),goalRadius=Math.hypot(front.x-rig.root.position.x,front.z-rig.root.position.z);
   const r=radius+(goalRadius-radius)*(1-Math.exp(-dt*5));camera.position.set(rig.root.position.x+Math.sin(angle)*r,camera.position.y+(front.y-camera.position.y)*(1-Math.exp(-dt*5)),rig.root.position.z+Math.cos(angle)*r);
   if(area){orbit.copy(camera.position).sub(target);for(let f=.08;f<=1;f+=.04)if(!allowedPosition(target.x+orbit.x*f,target.z+orbit.z*f,area,.22)){camera.position.copy(target).addScaledVector(orbit,Math.max(.08,f-.04));break;}}
   if(camera.position.distanceTo(front)<.015){returning=false;camera.position.copy(front);rig.root.rotation.y=frontYaw+.12;}
  }
  else camera.position.copy(front);
  // Preserve the companion's screen size when a corner requires a shorter boom.
  const fov=Math.min(70,T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(baseFov)/2)*basePosition.distanceTo(baseTarget)/Math.max(.5,camera.position.distanceTo(target)))));
  if(Math.abs(camera.fov-fov)>.001){camera.fov=fov;camera.updateProjectionMatrix();}
  camera.lookAt(target);camera.updateMatrixWorld(true);
 }
 return {setActive,hold,get held(){return held;},get active(){return active;},get speed(){return speed;},get travelAngle(){return travelAngle;},get returning(){return returning;},get facingYaw(){return frontYaw+.12;},get zoom(){return zoom;},update,frameFront,reset,resetFront(){frontYaw=0;alignFront=false;returning=false;},dispose(){reset();listeners.forEach(remove=>remove());}};
}
