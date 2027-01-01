import * as T from '../vendor/three.module.min.js';
import {createMotor,gapTo,groundOf} from './robot-motor.js';

// A step straight into something round goes around it instead of stopping.
export function slideAround(x,z,dx,dz,area,radius=.65){
 let nx=x+dx,nz=z+dz,thin=null;const step=Math.hypot(dx,dz);if(step<1e-6)return null;
 for(const o of area.around?.(x,z)||area.obstacles){
  if(!o.radius)continue;const reach=o.radius+radius+1e-3,d=Math.hypot(nx-o.x,nz-o.z);
  if(d>=reach||d<1e-6)continue;if(o.radius<.8)thin=o;nx=o.x+(nx-o.x)/d*reach;nz=o.z+(nz-o.z)/d*reach;
 }
 // Right at the middle of a trunk or a post there is no side to prefer: take one.
 if(thin&&(nx-x)*dx+(nz-z)*dz<step*step*.3){
  const ox=x-thin.x,oz=z-thin.z,far=Math.hypot(ox,oz)||1,side=ox*dz-oz*dx<0?-1:1,turn=side*step*.6/far,reach=Math.max(far,thin.radius+radius+1e-3)/far;
  nx=thin.x+(ox*Math.cos(turn)-oz*Math.sin(turn))*reach;nz=thin.z+(ox*Math.sin(turn)+oz*Math.cos(turn))*reach;
  return allowedPosition(nx,nz,area,radius)?{x:nx,z:nz}:null;
 }
 const moved=Math.hypot(nx-x,nz-z);if(moved>step*1.5||(nx-x)*dx+(nz-z)*dz<=0)return null;
 return allowedPosition(nx,nz,area,radius)?{x:nx,z:nz}:null;
}

// Sliding circle collision: both robot and camera remain inside the authored room.
export function allowedPosition(x,z,area,radius=.65){
 if(!area||x<area.minX+radius||x>area.maxX-radius||z<area.minZ+radius||z>area.maxZ-radius)return false;
 // A winding place (the forest's trail) says itself what is open ground.
 if(area.inside&&!area.inside(x,z,radius))return false;
 for(const o of area.around?.(x,z)||area.obstacles)if(gapTo(o,x,z)<radius)return false;
 return true;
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
const PITCH=.34;
// Under water it may also look up at the surface, from closer.
const DIVING={pitch:-.75,zoom:7.6};
// Keys and buttons that do something (robot-motor.js): jump, dash, punch, dive.
const ACTIONS={' ':'jump',shift:'dash',k:'dash',f:'hit',j:'hit',c:'dive',q:'dive'},HELD=new Set(['jump','dive']);

export function createHomeNavigation(container,rig,camera,{getEnvironment,onChange,onMoves}){
 const home=container.closest('#home'),stick=document.getElementById('home-joystick'),knob=stick.firstElementChild,pad=document.getElementById('home-moves');
 // The robot's own movement, and what it needs to know of each scenario.
 const motor=createMotor(),grounds=new WeakMap(),ground=()=>{const environment=getEnvironment();if(!environment)return null;if(!grounds.has(environment))grounds.set(environment,groundOf(environment,{allowedPosition,slideAround}));return grounds.get(environment);};
 const keys=new Set(),axis={x:0,y:0},pointers=new Map(),target=new T.Vector3(),desired=new T.Vector3(),front=new T.Vector3(),orbit=new T.Vector3(),aim=new T.Vector3();
 let alignFront=false,held=false,active=false,yaw=Math.PI,viewYaw=0,pitch=PITCH,viewPitch=PITCH,lift=PITCH,speed=0,travelAngle=0,returning=false,stickPointer=null,frontYaw=0,boom=ZOOM.start,zoom=ZOOM.start,pinch=null,height=0,looked=-9,clock=0,sunk=0;
 const listeners=[];
 const listen=(el,event,fn,options)=>{el.addEventListener(event,fn,options);listeners.push(()=>el.removeEventListener(event,fn,options));};
 const controls=()=>!held&&!document.querySelector('dialog[open]')&&home.dataset.history!=='true'&&!document.hidden&&!document.activeElement?.matches('input,textarea,[contenteditable=true]');
 const background=event=>!event.target.closest('button,a,input,textarea,dialog,#home-chat,#home-history,#home-speech');
 // With the buttons folded away, the screen is split in two halves and a tap jumps.
 const bare=()=>home.dataset.collapsed==='true';let hop=0;
 function reset(){clearTimeout(hop);keys.clear();pointers.clear();pinch=null;axis.x=axis.y=0;stickPointer=null;stick.hidden=true;knob.style.transform='';speed=0;motor.jump(false);motor.dive(false);container.dataset.moving='false';}
 // `act` is one of ACTIONS' values; a jump and a dive care how long they are held.
 function press(act,down=true){if(down&&(!active||!controls()))return false;if(HELD.has(act))motor[act](down);else if(down)motor[act]();return true;}
 function setActive(value){
  value=!!value&&!!getEnvironment();if(active===value)return active;
  active=value;reset();returning=!active;home.dataset.exploring=String(active);container.dataset.exploring=String(active);
  if(active){const {x,y,z}=rig.root.position;motor.place(x,ground().floor(x,z,y+.1),z,rig.root.rotation.y);height=motor.state.y;yaw=Math.atan2(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z);viewYaw=yaw;pitch=viewPitch=lift=PITCH;zoom=ZOOM.start;boom=Math.hypot(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z);document.activeElement?.blur();}
  // Leaving, the robot turns to face the camera where it stands; the camera
  // keeps its side and only settles to the usual distance and height.
  if(!active)alignFront=true;
  onChange?.(active);return active;
 }
 const editable=event=>event.target.closest('input,textarea,[contenteditable=true]');
 listen(window,'keydown',event=>{
  if(!active||editable(event))return;if(event.key==='Escape'){if(!event.defaultPrevented)setActive(false);return;}
  if(!controls())return;const key=event.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){event.preventDefault();keys.add(key);}
  else if(ACTIONS[key]&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();if(!event.repeat)press(ACTIONS[key]);}
 });
 listen(window,'keyup',event=>{const key=event.key.toLowerCase();keys.delete(key);if(HELD.has(ACTIONS[key]))press(ACTIONS[key],false);});
 // The buttons on a touch screen, answered the moment a finger lands.
 for(const button of pad?.querySelectorAll('[data-move]')||[]){
  const up=()=>{delete button.dataset.pressed;press(button.dataset.move,false);};
  listen(button,'pointerdown',event=>{event.preventDefault();event.stopPropagation();try{button.setPointerCapture(event.pointerId);}catch{}button.dataset.pressed='true';press(button.dataset.move);});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(button,type,up);
 }
 listen(window,'blur',reset);listen(document,'visibilitychange',reset);
 function joystick(event,p){
  const dx=event.clientX-p.x,dy=event.clientY-p.y,length=Math.hypot(dx,dy),scale=Math.min(1,38/Math.max(1,length));
  axis.x=dx*scale/38;axis.y=-dy*scale/38;knob.style.transform=`translate(${dx*scale}px,${dy*scale}px)`;
 }
 listen(home,'pointerdown',event=>{
  if(!active||!controls()||!background(event)||event.button>0)return;
  event.preventDefault();const rect=home.getBoundingClientRect(),touch=event.pointerType!=='mouse';
  const p={x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,stick:touch&&event.clientX-rect.left<rect.width*(bare()?.5:.4)&&stickPointer===null};
  const half=x=>x-rect.left<rect.width/2;p.moved=0;
  const other=[...pointers.values()].find(o=>o.touch);p.touch=touch;p.at=performance.now();p.way=0;
  // A second finger landing right after a first one that has not moved yet,
  // or beside another look finger, pinches to zoom; a stick the first one
  // started turns back into a finger.
  if(touch&&other&&!(bare()&&half(p.x)!==half(other.x))&&((p.at-other.at<220&&Math.hypot(other.lastX-other.x,other.lastY-other.y)<12)||(!other.stick&&!p.stick))){
   p.stick=false;if(other.stick){stickPointer=null;axis.x=axis.y=0;stick.hidden=true;knob.style.transform='';other.stick=false;}
   other.pinched=p.pinched=true;pinch={distance:Math.hypot(p.x-other.lastX,p.y-other.lastY),zoom};
  }
  pointers.set(event.pointerId,p);try{home.setPointerCapture(event.pointerId);}catch{}
  if(p.stick){stickPointer=event.pointerId;stick.style.left=`${p.x-rect.left}px`;stick.style.top=`${p.y-rect.top}px`;stick.hidden=false;joystick(event,p);}
 });
 listen(home,'pointermove',event=>{
  const p=pointers.get(event.pointerId);if(!active||!p||!controls())return;event.preventDefault();p.moved=Math.max(p.moved,Math.hypot(event.clientX-p.x,event.clientY-p.y));
  if(pinch&&!p.stick){
   const other=[...pointers.entries()].find(([id,o])=>id!==event.pointerId&&!o.stick)?.[1];
   if(other){const d=Math.hypot(event.clientX-other.lastX,event.clientY-other.lastY);zoom=T.MathUtils.clamp(pinch.zoom*pinch.distance/Math.max(20,d),ZOOM.min,ZOOM.max);}
  }else if(p.stick)joystick(event,p);else{p.way+=Math.abs(event.clientX-p.lastX)+Math.abs(event.clientY-p.lastY);looked=clock;yaw-=(event.clientX-p.lastX)*.006;pitch=T.MathUtils.clamp(pitch+(event.clientY-p.lastY)*.004,motor.state.under?DIVING.pitch:.08,.85);}
  p.lastX=event.clientX;p.lastY=event.clientY;
 });
 const release=event=>{
  // A click that does not turn the camera is a punch.
  const p=pointers.get(event.pointerId);if(p&&!p.touch&&event.type==='pointerup'&&p.way<6&&performance.now()-p.at<350)press('hit');
  if(p&&p.touch&&!p.pinched&&bare()&&event.type==='pointerup'&&p.moved<12&&performance.now()-p.at<300&&press('jump')){clearTimeout(hop);hop=setTimeout(()=>press('jump',false),240);}
  pointers.delete(event.pointerId);if([...pointers.values()].filter(o=>!o.stick).length<2)pinch=null;if(stickPointer===event.pointerId){stickPointer=null;axis.x=axis.y=0;stick.hidden=true;knob.style.transform='';}};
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
  {const {x,y,z}=rig.root.position;motor.place(x,ground()?.floor(x,z,y+.1)||0,z,rig.root.rotation.y);height=motor.state.y;}
  yaw=viewYaw=Math.atan2(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z);
  boom=Math.hypot(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z)/Math.cos(lift);
 }
 function update(dt){
  const environment=getEnvironment();speed=0;if(held)return speed;
  if(active&&environment){
   const area=environment.navigation,view=area.room?.(rig.root.position.x,rig.root.position.z)||cameraArea(area),a=controls()?axis.x+Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')):0;
   const b=controls()?axis.y+Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown')):0;
   const magnitude=Math.min(1,Math.hypot(a,b)),normal=Math.max(1,Math.hypot(a,b)),state=motor.state,root=rig.root;clock+=dt;
   // Moved from elsewhere (a crossing, a game that ends), the motor goes on from there.
   const moved=rig.shift;root.position.x-=moved.x;root.position.z-=moved.z;moved.x=moved.z=0;
   if(Math.hypot(root.position.x-state.x,root.position.z-state.z)>.02)motor.place(root.position.x,ground().floor(root.position.x,root.position.z,root.position.y+.1),root.position.z,root.rotation.y);
   const happened=motor.step(dt,{x:(Math.cos(yaw)*a-Math.sin(yaw)*b)/normal,z:(-Math.sin(yaw)*a-Math.cos(yaw)*b)/normal},ground());
   root.position.set(state.x,state.y,state.z);root.rotation.y=state.yaw;speed=state.speed;travelAngle=speed>.05?state.travel:0;
   if(happened.length)onMoves?.(happened);
   // On a touch screen a thumb steers and the camera comes round behind a
   // curve by itself, unless the other hand has just turned it.
   if(stickPointer!==null&&clock-looked>1.1&&speed>1)yaw-=a*Math.min(1,speed/5)*.75*dt;
   // The camera rides a jump softly: it follows the ground, and the robot
   // only when it leaves the picture.
   const lifted=state.y-height,hold=state.under?6:state.grounded?9:lifted>1.5||lifted<-.4?7:2.2;height+=lifted*(1-Math.exp(-dt*hold));
   sunk+=((state.under?1:0)-sunk)*(1-Math.exp(-dt*5));if(!state.under&&pitch<.08)pitch+=(.1-pitch)*(1-Math.exp(-dt*4));
   target.set(root.position.x,height+1.15,root.position.z);
   viewYaw+=Math.atan2(Math.sin(yaw-viewYaw),Math.cos(yaw-viewYaw))*(1-Math.exp(-dt*9));viewPitch+=(pitch-viewPitch)*(1-Math.exp(-dt*9));
   // A spring arm: the camera keeps the yaw the visitor chose and only the
   // arm's length gives way, against the walls and under the ceiling, worked
   // out exactly rather than by trial angles, so turning by a wall never
   // jumps or shakes. Furniture and trees in between do not stop it: they
   // open around the robot instead (see see-through.js). Pressed close by a
   // wall, the arm tilts up so the robot stays in view from above.
   const reach=(angle,tilt)=>{
    const sx=Math.sin(angle)*Math.cos(tilt),sz=Math.cos(angle)*Math.cos(tilt),sy=Math.sin(tilt),margin=.3;let limit=zoom+(Math.min(zoom,DIVING.zoom)-zoom)*sunk;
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
   // Squeezed against a wall, it swings gently to the side with more room,
   // unless the visitor has just turned it.
   if(room<2.5&&clock-looked>.6){const left=reach(viewYaw+.4,lift),right=reach(viewYaw-.4,lift);if(Math.max(left,right)>room+.05)yaw+=(left>right?1:-1)*(1-room/2.5)*3*dt;}
   // Pulled in at once (never through a wall), let out gently. What stands in
   // the open (a house seen from its garden) comes in between smoothly.
   if(area.block){aim.set(target.x+Math.sin(viewYaw)*room*Math.cos(lift),target.y+Math.sin(lift)*room,target.z+Math.cos(viewYaw)*room*Math.cos(lift));const clear=Math.max(1.2,room*area.block(target,aim));if(clear<room){room=clear<boom?boom+(clear-boom)*(1-Math.exp(-dt*9)):clear;}}
   boom=room<boom?room:boom+(room-boom)*(1-Math.exp(-dt*3.5));
   aim.set(target.x+Math.sin(viewYaw)*boom*Math.cos(lift),target.y+Math.sin(lift)*boom,target.z+Math.cos(viewYaw)*boom*Math.cos(lift));
   // Over uneven ground (the forest) the camera keeps clear of the slope.
   // Over the sea that is its surface, waves and all; with the robot under it,
   // the camera goes down with it and stays between the surface and the bed.
   const open=environment.waterLevel&&environment.waterDepth?.(aim.x,aim.z)>0,surface=open?environment.waterLevel(aim.x,aim.z):0,ground0=environment.groundHeight?.(aim.x,aim.z)||0;
   if(open&&state.under){const bed=environment.bed(aim.x,aim.z)+.35,top=Math.max(bed,surface-.45);aim.y+=(Math.min(aim.y,top)-aim.y)*Math.min(1,sunk*1.6);if(aim.y<bed)aim.y=bed;}
   else{const low=Math.max(ground0,open?surface:-Infinity)+.35;if(aim.y<low)aim.y=low;}
   // Under beams that cross the room it stays low and looks up at a jump.
   if(aim.y>view.beam)aim.y=view.beam;
   camera.position.copy(aim);camera.lookAt(target);camera.updateMatrixWorld(true);
   container.dataset.moving=String(magnitude>.02&&speed>.01);
  }else if(returning){
   const delta=Math.atan2(Math.sin(frontYaw+.12-rig.root.rotation.y),Math.cos(frontYaw+.12-rig.root.rotation.y));rig.root.rotation.y+=delta*(1-Math.exp(-dt*7));
  }
  return speed;
 }
 // Out of the playable mode it stays on what it stood on.
 const perch=(x,z)=>Math.hypot(x-motor.state.x,z-motor.state.z)<.3?motor.state.y:-Infinity;
 function frameFront(basePosition,baseTarget,dt,baseFov,{x,z}=rig.root.position){
  if(active)return;
  // Framing follows ground translation, never the fall or hover animation;
  // while the robot arrives in pieces, the spot where it will stand.
  const floor=ground()?.floor(x,z,perch(x,z)+.02)||0;
  desired.set(x,floor,z);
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
 return {setActive,hold,press,motor,
  // The height the robot stands at where it is: what it jumped onto counts.
  floorAt(x,z){return ground()?.floor(x,z,(active?motor.state.y:perch(x,z))+.02)||0;},get held(){return held;},get active(){return active;},get speed(){return speed;},get travelAngle(){return travelAngle;},get returning(){return returning;},get facingYaw(){return frontYaw+.12;},get zoom(){return zoom;},update,frameFront,reset,resetFront(yaw=0){frontYaw=yaw;alignFront=false;returning=false;},dispose(){reset();listeners.forEach(remove=>remove());}};
}
