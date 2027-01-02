import * as T from '../vendor/three.module.min.js';
import {createCompanionBot,poseCompanion,dressForCloak} from './companion-bot.js';
import {createCloak,loadCloak} from './companion-cloak.js';
import {poseFeet} from './companion-feet.js';
import {createBody} from './robot-body.js';
import {createRobotFx} from './robot-fx.js';
import {FLOAT,floating} from './robot-motor.js';
import {createSpawn,SPAWN_SECONDS} from './companion-spawn.js';
import {createSceneArt} from './scene-art.js';
import {createHomeNavigation,allowedPosition} from './home-navigation.js';
import {createPortal,riftRadii} from './home-portal.js';
import {createPortalPower} from './portal-power.js';
import {aimCutaway,aimSeeThrough,createCover} from './see-through.js';
import {createCutaway} from './camera-arm.js';
import {sceneNight} from './scene-night.js';
import {SCENE_SCALE} from './scene-scale.js';
import {validMimicPlan} from './robot-mimic.js';
import {createMimicPerformer} from './mimic-performer.js';
import {createTouch} from './home-touch.js';
import {createSceneTalk,headOnScreen} from './scene-talk.js';
import {createVolleyHud} from './volley-hud.js';
import {createSceneDark} from './scene-dark.js';
import {createCrossing} from './home-crossing.js';
import {createCameraGuard} from './camera-guard.js';

// Whether WebGL runs on a software rasterizer (SwiftShader, llvmpipe…).
function softwareRenderer(){
 try{
  const gl=document.createElement('canvas').getContext('webgl2');if(!gl)return true;
  const info=gl.getExtension('WEBGL_debug_renderer_info'),name=String(gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|softpipe|software/i.test(name);
 }catch{return true;}
}
const smooth=p=>{p=Math.max(0,Math.min(1,p));return p*p*(3-2*p);};
// Portal crossing: the rift sits GAP behind the companion and the next world's
// origin DEPTH behind it; times are seconds since the rift started to open.
// The rift is centred on the spot the robot strikes (IMPACT up, see below;
// PORTAL_Y up if there was no strike) and the companion
// hops HOP high on its way in.
const PORTAL_Y=1.95,HOP=1.05,GAP=1.15,DEPTH=1.8,ENTER=.5,DIVE=1.25,ARRIVE=2,UP=new T.Vector3(0,1,0);
// Before that, the robot gathers its power for at least GATHER seconds, then
// turns and winds up (WIND) and drives it into space (THRUST): the rift opens
// the instant it lands, IMPACT up from the ground, as the robot LUNGEs in.
// It strikes half turned (TWIST from facing the rift), almost in profile, so
// the ball held out in front of it and the spot it hits stay in view.
const TWIST=.85,GATHER=1.5,WIND=.36,THRUST=.13,IMPACT=1.75,LUNGE=.22;

export async function createCompanionScene(container,{scenario='room',onProgress,onFrame,onArrival,onScenario,onExplore,onPortal,onNear,onSpawnCue,onHear,onMove}={}){
 // Nintendo 64 era textures with smooth edges: MSAA is nearly free on the
 // tile-based GPUs of phones, so it stays on unless the browser draws in
 // software (no GPU, or test runners), where it would cost every frame.
 // The buffer uses up to 1.5 device pixels per CSS pixel, within a pixel
 // budget (see applyResize); sustained slow frames shrink it by up to two
 // more steps of 30%.
 const software=softwareRenderer(),renderer=new T.WebGLRenderer({antialias:!software,alpha:true,powerPreference:'low-power'});
 // The retro anime look (anime-look.js), fetched while the robot is put
 // together. Without it, or if the graphics chip refuses it, the scene is shown
 // as it is.
 const light=software||matchMedia('(pointer: coarse)').matches;let anime=null;
 const lookModule=import('./anime-look.js').catch(error=>{console.warn('Anime look unavailable',error);return null;});
 let coarseness=0,qualityTimes=[],slowWindows=0,fastWindows=0,downgrades=0,refresh=1000/60;
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
 container.append(renderer.domElement);onProgress?.(40,'Montando o robô…');
 const world=new T.Scene();renderer.setClearColor('#111b21',0);
 const hemisphere=new T.HemisphereLight('#e3f4ff','#536775',1.9);world.add(hemisphere);
 const key=new T.DirectionalLight('#fff3e5',3.4);key.position.set(-3,5,4);world.add(key);
 const fill=new T.DirectionalLight('#95ceff',2.2);fill.position.set(4,2,1);world.add(fill);
 const rim=new T.DirectionalLight('#79c6ff',3);rim.position.set(1,3,-4);world.add(rim);
 // Lamps of the scenarios (a bedside lamp, a monitor, a campfire): always two
 // point lights in the world, dark when unused, so the number of lights, and
 // with it every shader, stays the same from one scenario to another.
 const practicals=[0,1].map(()=>{const light=new T.PointLight('#ffffff',0,10,2);world.add(light);return light;});
 const camera=new T.PerspectiveCamera(42,1,.2,460*SCENE_SCALE),art=createSceneArt();art.software=software;
 // The scenario the site opens in is fetched and built while the robot is put
 // together (see loadSet), so it hardly makes the opening any longer.
 const building=new Map(),build=kind=>import('./home-environments.js').then(module=>module.createMiniEnvironment(kind,art));
 if(scenario!=='black'){const early=build(scenario);early.catch(()=>{});building.set(scenario,early);}
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 const rig=createCompanionBot(art,{reduced:()=>reducedMotion.matches,feet:true});rig.root.name='sato-companion';rig.root.rotation.y=.12;rig.root.visible=false;world.add(rig.root);
 const performer=createMimicPerformer(rig);
 // The cloak is cloth (companion-cloak.js); without its model the robot
 // still arrives, bare.
 const cloak=await loadCloak().then(model=>createCloak(rig,model,{reduced:()=>reducedMotion.matches})).catch(error=>{console.warn('Cloak unavailable',error);return null;});
 if(cloak){cloak.group.visible=false;dressForCloak(rig);}
 // During the entrance the arms and feet fall from the sky as loose parts.
 const looseArms=rig.arms.map(arm=>{const mesh=new T.Mesh(arm.mesh.geometry,arm.mesh.material);mesh.name='loose-arm';mesh.morphTargetInfluences[0]=0;mesh.visible=false;world.add(mesh);return mesh;});
 const looseFeet=rig.feet.map(({mesh:foot})=>{const loose=foot.clone();loose.name='loose-foot';loose.visible=false;loose.userData.ball=.2;world.add(loose);return loose;});
 // What it does while it is played: its body's answer and what it stirs up.
 const mover=createBody(rig),fx=createRobotFx(world);
 const reduced=reducedMotion,sets=new Map(),pendingSets=new Map();
 let width=1,height=1,frame=0,last=0,time=0,speakingUntil=0,reaction=null,disposed=false,lookYaw=0,body,resizePending=true;
 let bufferWidth=0,bufferHeight=0,lookPitch=0,frontFov=42,transition=null,opening=false,pixelScale=1,near=null,game=null,leaving=null,homing=null,exploreAfter=false;
 // Once the rift covers the whole screen, a plane sweeps from it to the camera
 // and cuts away what is left of the world being left in front of it, so
 // nothing of it remains once the rift is gone. Before that, the next world
 // only shows inside the rift.
 // The plane stays installed (keeping everything when idle) so no program
 // ever recompiles for it mid-crossing.
 const sweep=new T.Plane(),sweepPoint=new T.Vector3(),keepAll=()=>sweep.set(T.Object3D.DEFAULT_UP,1e6);
 keepAll();renderer.clippingPlanes=[sweep];
 // When the rift swallows the view, whatever of the world being left stands
 // in front of it, the ground included, gives way inside the rift's own
 // outline as seen from the camera: it is clipped inside a cone from the
 // camera through a polygon around the rift's ellipse, in front of the rift.
 // So the whole rift grows at once, never a strip along the ground. Every
 // scenario material carries these planes from the start (intersected, so
 // only the cone is cut); idle, the first plane keeps everything.
 renderer.localClippingEnabled=true;
 const SIDES=24,reveal=Array.from({length:SIDES+1},()=>new T.Plane()),revealShape=reveal.map(()=>new T.Plane()),revealIdle=()=>reveal[0].set(T.Object3D.DEFAULT_UP,1e6);
 revealIdle();
 const portal=createPortal(world);
 // Opening a portal (portal-power.js): the robot turns to the camera and
 // gathers a spinning ball of blue energy between its hands while the next
 // scenario gets ready, turns its back to the camera and drives the ball into
 // the space behind it; the rift tears open from that spot.
 const power=createPortalPower(world);
 let charge=null;const orbAt=new T.Vector3(),flatOn=new T.Quaternion(),riftCore=new T.Vector3(),riftRight=new T.Vector3();
 const turnTo=(from,to)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from));
 // Where the ball sits: `ahead` metres in front of the robot, `up` high.
 function ballAt(ahead=1.02,up=.78){const yaw=rig.root.rotation.y;return orbAt.set(rig.root.position.x+Math.sin(yaw)*ahead,rig.root.position.y+up,rig.root.position.z+Math.cos(yaw)*ahead);}
 // Where the rift will open: behind the robot as seen from the camera,
 // wherever the camera is (exploring, it does not swing round to the front).
 function riftFrame(){
  const start=rig.root.position.clone().setY(0),exploring=navigation.active;
  const yaw=exploring?Math.atan2(camera.position.x-start.x,camera.position.z-start.z):navigation.facingYaw-.12;
  const back=new T.Vector3(0,0,-1).applyAxisAngle(UP,yaw),floor=navigation.floorAt(start.x,start.z);
  return {start,yaw,back,floor,exploring,center:start.clone().addScaledVector(back,GAP).setY(floor+PORTAL_Y)};
 }
 function startCharge(){
  if(charge||transition||reduced.matches||!rig.root.visible||arrival)return;
  charge={at:time,strike:null};container.dataset.power='gather';if(navigation.active)navigation.hold(true);
  rig.gesture('charge',600);rig.face.mood('wide',600);power.hold({at:ballAt(),size:.01});
 }
 function endCharge(){
  if(!charge)return;const strike=charge.strike;charge=null;delete container.dataset.power;power.hide();rig.gesture('sides');rig.face.mood('normal');
  // A strike cut short puts the robot back where and how it stood.
  if(strike){rig.root.position.x=strike.frame.start.x;rig.root.position.z=strike.frame.start.z;rig.root.rotation.y=strike.turnFrom;}
  if(!transition&&navigation.held)navigation.hold(false);
 }
 // The robot turns half away from the camera, towards the spot of the rift.
 function beginStrike(){
  const frame=riftFrame();
  charge.strike={at:time,frame,turnFrom:rig.root.rotation.y,face:turnTo(rig.root.rotation.y,frame.yaw+Math.PI+TWIST),from:null,to:null};
  container.dataset.power='strike';rig.gesture('windup',WIND+.05);rig.face.mood('wide',WIND+THRUST+.6);
 }
 function updateCharge(dt){
  if(!charge)return;const age=time-charge.at,strike=charge.strike;
  if(!strike){
   // Exploring, the robot turns to the camera where it stands; the camera stays.
   if(navigation.active){const face=Math.atan2(camera.position.x-rig.root.position.x,camera.position.z-rig.root.position.z);rig.root.rotation.y+=(turnTo(rig.root.rotation.y,face)-rig.root.rotation.y)*(1-Math.exp(-dt*7));}
   // The ball starts as a speck and visibly grows as the energy whirls into
   // it, reaching its full size as the gathering ends; then it keeps pulsing.
   const grow=Math.min(1,age/(GATHER-.05)),size=.06+.94*grow*grow*(3-2*grow);
   power.hold({at:ballAt(),size:size*(1+.05*grow*Math.sin(age*15)),heat:.25*grow,inflow:1});
   return;
  }
  const s=time-strike.at,{frame}=strike,wind=smooth(s/WIND),thrust=smooth((s-WIND)/THRUST);
  rig.root.rotation.y=strike.turnFrom+(strike.face-strike.turnFrom)*wind;
  rig.root.position.x=frame.start.x+frame.back.x*LUNGE*thrust;rig.root.position.z=frame.start.z+frame.back.z*LUNGE*thrust;
  if(s<WIND){
   // Wound up: the energy is all in the ball now (no more streaks), drawn
   // in a little, higher, hotter.
   power.hold({at:ballAt(1.02-.2*wind,.78+.2*wind),size:1.06+.1*wind+.05*Math.sin(s*30),heat:.25+.6*wind,inflow:0,spin:1+wind});
   return;
  }
  if(!strike.from){
   // The thrust drives the ball onto the rift's plane, IMPACT up.
   strike.from=orbAt.clone();riftRight.set(1,0,0).applyAxisAngle(UP,frame.yaw);
   const across=T.MathUtils.clamp(strike.from.clone().sub(frame.center).dot(riftRight)*1.25,-.7,.7);
   strike.to=frame.center.clone().addScaledVector(riftRight,across).setY(frame.floor+IMPACT);
   rig.gesture('strike',.9);
  }
  power.hold({at:orbAt.lerpVectors(strike.from,strike.to,thrust),size:1.16-.1*thrust,heat:.85+.15*thrust,inflow:0,squash:thrust*thrust*.5,spin:2});
 }
 // Whether the rift already spans every screen corner, using the shader's own
 // ellipse (see home-portal.js) with room for its jitter and torn rows.
 const corner=new T.Vector3(),riftNormal=new T.Vector3(),ray=new T.Ray(),riftPlane=new T.Plane();
 function riftCoversScreen(open,jag=0){
  // A still broken outline reaches in up to 1.95 times closer than the oval.
  const [rx,ry]=riftRadii(open).map(r=>r/(1+.95*jag));
  riftPlane.setFromNormalAndCoplanarPoint(riftNormal.set(0,0,1).applyQuaternion(portal.group.quaternion),portal.group.position);
  for(const [x,y] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
   ray.origin.copy(camera.position);ray.direction.set(x,y,.5).unproject(camera).sub(camera.position).normalize();
   if(!ray.intersectPlane(riftPlane,corner))return false;
   portal.group.worldToLocal(corner);
   if(Math.hypot((Math.abs(corner.x)+.2)/rx,(Math.abs(corner.y)+.2)/ry)>.95)return false;
  }
  return true;
 }
 // The cone: in front of the rift, inside the planes through the camera and
 // each side of a polygon drawn around the rift's ellipse (the shader's own).
 const revealSide=new T.Vector3(),revealCorners=Array.from({length:SIDES},()=>new T.Vector3()),revealA=new T.Vector3(),revealB=new T.Vector3(),revealCenter=new T.Vector3();
 function shapeReveal(tr,open){
  const rift=portal.group.position,back=tr.back,eye=camera.position,grow=1/Math.cos(Math.PI/SIDES);
  // It ends under the portal's glowing edge: any wider, a strip of the next
  // world's ground shows outside the oval.
  const [rx,ry]=riftRadii(open).map(r=>r*grow*1.01);
  revealSide.set(back.z,0,-back.x);
  revealShape[0].setFromNormalAndCoplanarPoint(back,revealA.copy(rift).addScaledVector(back,.02));
  revealCorners.forEach((corner,i)=>{const angle=i/SIDES*Math.PI*2;corner.copy(rift).addScaledVector(revealSide,Math.cos(angle)*rx).addScaledVector(UP,Math.sin(angle)*ry);});
  revealCenter.copy(rift).sub(eye);
  revealCorners.forEach((corner,i)=>{
   revealA.copy(corner).sub(eye);revealB.copy(revealCorners[(i+1)%SIDES]).sub(eye);
   revealA.cross(revealB).normalize();if(revealA.dot(revealCenter)>0)revealA.negate();
   revealShape[i+1].setFromNormalAndCoplanarPoint(revealA,eye);
  });
 }
 // Nothing of the world being left writes depth where the ground gave way, so
 // its skybox would show there. Like the rift's mask, a depth-only floor at
 // the ground, kept to the cone, holds the next world in place.
 const revealKeep=reveal.map(()=>new T.Plane());
 const revealFloor=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({colorWrite:false,clippingPlanes:revealKeep}));
 portal.keepBelow(revealKeep);revealFloor.name='portal-reveal-floor';revealFloor.renderOrder=-1000;revealFloor.frustumCulled=false;revealFloor.visible=false;world.add(revealFloor);
 // Each scenario already owns its materials (copied by its exterior fade), so
 // the companion never carries these planes.
 function prepareReveal(set){
  set.root.traverse(o=>{for(const m of [o.material].flat())if(m){m.clippingPlanes=reveal;m.clipIntersection=true;}});
 }
 // compileAsync builds programs with whatever clipping state the last frame
 // left, not the planes each material carries, so the programs actually used
 // were built only on first draw: in the middle of a crossing, a long stall.
 // Each new scenario is instead drawn into a single pixel, a few materials at
 // a time over several frames, before its portal opens.
 const warming=[];let wanted=null;
 const clippedProbe=new T.Mesh(new T.PlaneGeometry(.01,.01),new T.MeshBasicMaterial({clippingPlanes:reveal,clipIntersection:true}));clippedProbe.visible=false;world.add(clippedProbe);
 // The companion, the rift and its pieces are drawn in every world, so they
 // are warmed with each world's fog too.
 const drawables=(...roots)=>{const list=[];for(const root of roots)root.traverse(o=>{if(o.isMesh||o.isPoints||o.isLine)list.push(o);});return list;};
 function warmSet(kind,set){
  const groups=new Map();
  for(const root of [set.root,set.skybox,rig.root,portal.group,power.group,fx.group,revealFloor])root.traverse(o=>{if(!(o.isMesh||o.isPoints||o.isLine))return;const key=[o.material].flat().map(m=>m?.uuid).join();if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);});
  return new Promise(resolve=>warming.push({kind,set,groups:[...groups.values()],resolve}));
 }
 function warmDraw(meshes,fog){
  const hidden=[];for(const child of world.children)if(!child.isLight&&child.visible){hidden.push(child);child.visible=false;}
  const shown=[];for(const mesh of meshes){let o=mesh;while(o&&o!==world){if(!o.visible){o.visible=true;shown.push(o);}o=o.parent;}}
  const culled=meshes.map(mesh=>mesh.frustumCulled);for(const mesh of meshes)mesh.frustumCulled=false;
  const before=world.fog;world.fog=fog;renderer.setScissor(0,0,1,1);renderer.setScissorTest(true);
  try{renderer.render(world, camera);}finally{renderer.setScissorTest(false);world.fog=before;meshes.forEach((mesh,i)=>{mesh.frustumCulled=culled[i];});for(const o of shown)o.visible=false;for(const child of hidden)child.visible=true;}
 }
 // The canvas keeps nothing between two frames: a draw outside the frame loop,
 // even of a single pixel, shows a canvas with nothing else on it until the
 // next frame, and the robot blinks. What has to draw waits for its turn here,
 // right before a whole frame is drawn.
 const turns=[],myTurn=draws=>new Promise((resolve,reject)=>turns.push(()=>{try{resolve(draws());}catch(error){reject(error);}}));
 function warmStep(){
  for(const turn of turns.splice(0))turn();
  // A crossing already draws two worlds a frame; a new program built in the
  // middle of it (on a phone, or a software renderer) stalls the dive.
  // Scenarios still warming wait for it to end.
  // The scenario the visitor picked goes ahead of any loaded in the background.
  const job=warming.find(j=>j.kind===wanted)||warming[0];if(!job||transition)return;const start=performance.now();
  // Every sibling of the meshes below the set's root is hidden for the draw.
  const all=job.groups.flat();
  while(job.groups.length&&performance.now()-start<(opening?40:8)){
   const group=job.groups.shift(),others=all.filter(mesh=>!group.includes(mesh)&&mesh.visible);
   for(const mesh of others)mesh.visible=false;
   try{warmDraw(group,looks[job.kind].fog);}finally{for(const mesh of others)mesh.visible=true;}
  }
  if(!job.groups.length){warming.splice(warming.indexOf(job),1);job.resolve();}
 }
 const frontPosition=new T.Vector3(),frontTarget=new T.Vector3(),MIDDLE={x:0,z:0,yaw:0},ROBOT_HEIGHT=2.2;
 // Where the robot stands in a scenario while it is not played, and which way
 // the view looks there (the front of home-environments.js).
 const spotOf=kind=>sets.get(kind)?.front||MIDDLE;
 function standAt(kind){const spot=spotOf(kind);rig.root.position.set(spot.x,sets.get(kind)?.groundHeight?.(spot.x,spot.z)||0,spot.z);rig.root.rotation.y=spot.yaw+.12;return spot;}
 // Entering or leaving exploration never cuts: the first frame repeats the
 // last one shown and the view glides to the new framing. The view offset is
 // a virtual canvas height (stage height in front view, the viewport while
 // exploring), so it interpolates with position, orientation and fov.
 const CAMERA_BLEND=.8,EXIT_BLEND=1.5,shot=()=>({position:new T.Vector3(),quaternion:new T.Quaternion(),fov:42,full:1});
 const shown=shot(),goal=shot(),blend={from:shot(),at:-1,restore:false,seconds:CAMERA_BLEND};
 function project3(fov,full){camera.fov=fov;camera.aspect=width/full;if(Math.abs(full-height)<.5)camera.clearViewOffset();else camera.setViewOffset(width,full,0,0,width,height);camera.updateProjectionMatrix();}
 function capture(view){view.position.copy(camera.position);view.quaternion.copy(camera.quaternion);view.fov=camera.fov;view.full=camera.view?.enabled?camera.view.fullHeight:height;return view;}
 function apply(view){camera.position.copy(view.position);camera.quaternion.copy(view.quaternion);project3(view.fov,view.full);camera.updateMatrixWorld(true);}
 function blendCamera(){
  capture(goal);const p=blend.at<0||transition?1:smooth((time-blend.at)/blend.seconds);
  if(p>=1){blend.at=-1;blend.seconds=CAMERA_BLEND;capture(shown);return false;}
  const from=blend.from;
  camera.position.lerpVectors(from.position,goal.position,p);camera.quaternion.slerpQuaternions(from.quaternion,goal.quaternion,p);
  project3(from.fov+(goal.fov-from.fov)*p,from.full+(goal.full-from.full)*p);camera.updateMatrixWorld(true);capture(shown);return true;
 }
 let arrival=null,arrivalResolve,arrivalPromise,currentScenario='black',desiredScenario='black',scenarioRevision=0;
 container.dataset.scenario='black';container.dataset.arrival='waiting';
 const navigation=createHomeNavigation(container,rig,camera,{getEnvironment:()=>sets.get(currentScenario),onMoves:moved,onChange(active){stopMimic();if(!active)mover.rest();reaction=null;lookYaw=lookPitch=0;resizePending=true;if(!reduced.matches&&!transition){blend.from.position.copy(shown.position);blend.from.quaternion.copy(shown.quaternion);blend.from.fov=shown.fov;blend.from.full=shown.full;blend.at=time;}onExplore?.(active);}});
 const point=new T.Vector3(),bodyCorners=[];
 for(const x of [-1.05,1.05])for(const y of [.26,1.87])for(const z of [-.3,.65])bodyCorners.push(new T.Vector3(x,y,z));
 function project(x,y,z){point.set(x,y,z).applyMatrix4(rig.root.matrixWorld).project(camera);return {x:(point.x+1)*width/2,y:(1-point.y)*height/2};}
 function report(){rig.root.updateMatrixWorld(true);const corners=bodyCorners.map(v=>project(v.x,v.y,v.z)),xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);body={left:Math.max(0,Math.min(...xs)),top:Math.max(0,Math.min(...ys)),right:Math.min(width,Math.max(...xs)),bottom:Math.min(height,Math.max(...ys))};onFrame?.({head:project(0,1.78,.2),speechAnchor:project(0,performer.active?2.6:1.78,.2),body,width,height});}
 function resize(){resizePending=true;}
 function applyResize(){
  resizePending=false;
  const bounds=container.getBoundingClientRect();width=Math.max(1,Math.round(bounds.width));height=Math.max(1,Math.round(bounds.height));
  // Framing depends only on the viewport, never on message or history height.
  const spot=spotOf(currentScenario),{x,z}=arrival?.home||rig.root.position;
  if(spot.horizon&&(sets.get(currentScenario).shelter(x,z)||0)<.5){
   // Out in the open of such a scenario the view is mostly sky: the camera is
   // low and far enough for the robot to stand small at the bottom, and looks
   // up until the horizon and the feet are where the scenario wants them.
   const tan=Math.tan(T.MathUtils.degToRad(spot.fov)/2),up=Math.atan((2*spot.horizon-1)*tan),away=ROBOT_HEIGHT/(2*tan*spot.size),eye=away*Math.tan(Math.atan((2*spot.feet-1)*tan)-up);
   camera.fov=spot.fov;camera.aspect=width/height;camera.clearViewOffset();
   frontPosition.set(0,eye,away);frontTarget.set(0,eye+away*Math.tan(up),0);
  }else{
   const stageHeight=Math.max(height*.35,height-98),span=width<600?5.4:5.6,aim=span/2-.13;
   camera.fov=T.MathUtils.radToDeg(2*Math.atan(span/(2*Math.hypot(7,.6))));camera.aspect=width/stageHeight;
   camera.setViewOffset(width,stageHeight,0,0,width,height);
   frontPosition.set(.45,aim+.6,7);frontTarget.set(0,aim,0);
  }
  frontFov=camera.fov;
  const owner=game||leaving?.game;
  if(owner)owner.frame(width,height);
  else if(navigation.active){camera.clearViewOffset();camera.fov=55;camera.aspect=width/height;}else navigation.frameFront(frontPosition,frontTarget,.033,frontFov,arrival?.home);
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  // At most 2 device pixels per CSS pixel and about 2.4 million pixels in
  // all: a phone renders near its own sharpness (with MSAA on top) and a big
  // desktop window costs no more than that phone screen.
  // The anime look melts fine detail anyway: on a phone it draws fewer pixels,
  // which pays for its passes.
  const scale=Math.min(devicePixelRatio,2,Math.sqrt((anime?.on&&light?1.5e6:2.4e6)/(width*height)))*Math.pow(.8,coarseness),columns=Math.ceil(width*scale),lines=Math.ceil(height*scale);
  if(bufferWidth!==columns||bufferHeight!==lines){renderer.setSize(columns,lines,false);bufferWidth=columns;bufferHeight=lines;}
  pixelScale=scale;for(const set of sets.values())set.setPixelScale(scale,bufferWidth,bufferHeight);
  report();
 }
 const observer=new ResizeObserver(resize);observer.observe(container);applyResize();
 function stage(name){if(container.dataset.arrival===name)return;container.dataset.arrival=name;onArrival?.(name);}
 function arrive(){
  if(arrivalPromise)return arrivalPromise;
  arrivalPromise=new Promise(resolve=>{arrivalResolve=resolve;});rig.root.visible=true;
  if(reduced.matches){if(cloak){cloak.group.visible=true;cloak.wear();}stage('settled');arrivalResolve();return arrivalPromise;}
  const home=rig.root.position.clone().setY(footing());
  arrival={at:time,home,spawn:createSpawn({rig,cloak,looseArms,looseFeet,home,yaw:navigation.facingYaw-.12,floor:footing,onCue:onSpawnCue,onImpact:landed})};stage('sky');return arrivalPromise;
 }
 // A part hits the ground: what lies there jumps up around it.
 function landed({x,y,z,hard}){
  const color=sets.get(currentScenario)?.dust?.(x,z)||'#e8ecee';
  fx.burst(x,y+.05,z,Math.round(4+12*hard),{speed:1.2+2*hard,rise:.6+1.2*hard,size:.08+.08*hard,life:.5+.2*hard,color});
  if(hard>.3)fx.ring(x,y+.05,z,{from:.3,to:.8+1.3*hard,life:.4,color});
  if(hard>.6)kick=Math.max(kick,.06*hard);
 }
 function arrivalPose(){
  const age=time-arrival.at;
  if(age>=SPAWN_SECONDS){arrival.spawn.finish();arrival=null;stage('settled');arrivalResolve?.();setTimeout(preload,2500);return;}
  stage(arrival.spawn.update(age));
 }
 // What is under a spot: the ground, or what the robot stands on; between two
 // worlds, the way from one ground to the other.
 function footing(x=rig.root.position.x,z=rig.root.position.z){
  if(transition){const tr=transition;return tr.floorFrom+(tr.floorTo-tr.floorFrom)*smooth((time-tr.at-ENTER)/.85);}
  const set=sets.get(currentScenario),ground=set?.groundHeight?.(x,z)||0,level=game||leaving?ground:navigation.floorAt(x,z);
  // What it walks on is simpler than what is drawn: the feet go by the drawing.
  const drawn=set?.surface?.(x,z,level);return drawn===null||drawn===undefined?level:level>ground+.05?drawn:Math.max(drawn,ground);
 }
 // In a house that opens for the lens (ADR 0058) nothing solid pushes it while
 // playing: the guard only keeps it over the ground.
 const cutaway=createCutaway(),chest=new T.Vector3(),openViews=new WeakMap();
 function openView(){
  const set=sets.get(currentScenario),place=set?.view;if(!place||!navigation.active||!set.navigation?.cut)return place;
  if(!openViews.has(place))openViews.set(place,{...place,solid:null});return openViews.get(place);
 }
 // Nothing the visitor does takes the picture under the map or into things.
 const guard=createCameraGuard(),looking=new T.Vector3(),eye=new T.Vector3();
 function guardView(dt){
  const place=openView();if(!place||transition||crossing.active){guard.reset();return;}
  const sunk=navigation.active&&navigation.motor.state.under;if(place.under!==sunk){place.under=sunk;guard.reset();}
  const keep=()=>{if(!blend.restore){capture(goal);blend.restore=true;}};
  // A game sets its own views; they only keep clear of the ground.
  if(game||leaving){const low=place.ground(camera.position.x,camera.position.z)+.3;guard.reset();if(camera.position.y<low){keep();camera.position.y=low;camera.updateMatrixWorld(true);}return;}
  // It looks at the spot of its line of sight that is right over the robot.
  camera.getWorldDirection(looking);const flat=Math.hypot(looking.x,looking.z);if(flat<.05)return;
  const {x,z}=rig.root.position,out=((x-camera.position.x)*looking.x+(z-camera.position.z)*looking.z)/(flat*flat);if(out<.3)return;
  looking.multiplyScalar(out).add(camera.position);eye.copy(camera.position);
  const room=sets.get(currentScenario).navigation?.room?.(x,z);
  place.roof=room?spot=>Math.min(room.beam??Infinity,room.ceiling??Infinity,...(room.slopes||[]).map(([xa,ya,xb,yb])=>ya+(yb-ya)/(xb-xa)*(spot-xa)))-.15:null;
  looking.body=footing()+.8;const to=guard.step(dt,place,eye,looking,{chat:!navigation.active});if(!to)return;
  keep();const before=eye.distanceTo(looking);camera.position.set(to.x,to.y,to.z);const after=camera.position.distanceTo(looking);
  // A view that looks over the robot's head comes down to it as it rises, or it would leave the picture.
  if(looking.y>looking.body+.3)looking.y-=(looking.y-looking.body-.3)*Math.min(1,(to.y-eye.y)/2.4)*(to.y>eye.y?1:0);
  camera.lookAt(looking);
  // Closer, it takes in more, so that the robot keeps its size on the screen.
  if(!navigation.active){if(after<before){camera.fov=Math.max(camera.fov,Math.min(66,T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(camera.fov)/2)*before/after))));camera.updateProjectionMatrix();}}
  camera.updateMatrixWorld(true);
 }
 // Its feet, last: they read their steps off where everything else has put it.
 let steps=0;
 function moveFeet(dt){
  const {x,y,z}=rig.root.position,playing=navigation.active&&!navigation.held&&!transition,state=navigation.motor.state,floor=footing(),environment=transition?null:sets.get(currentScenario);
  const open=!!environment?.waterLevel,swim=environment?.waterDepth&&y-floor<.6?floating(environment.waterDepth(x,z),environment.draught):0,adrift=open&&(playing?state.under||state.grounded&&state.swim>.5:swim>.5);
  const power=!playing?0:state.under?Math.min(1,.35+Math.hypot(state.vx,state.vy,state.vz)/5):state.boat;
  poseFeet(rig,dt,{floor:footing,swim:playing?state.swim:swim,adrift,power,twirl:playing?state.twirl:9,tuck:playing?mover.tuck:0,reduced:reduced.matches});
  steps=0;
  for(const step of rig.gait.steps){
   steps++;const run=step.run,depth=environment?.waterDepth?.(step.x,step.z)||0;
   if(!playing||reduced.matches)continue;
   if(depth>.04&&open)environment.splash({kind:'step',x:step.x,y:floor+depth,z:step.z,yaw:state.yaw,strength:.35+.65*run});
   else if(depth>.04)fx.burst(step.x,floor+depth,step.z,3+Math.round(run*4),{speed:.9+run,rise:1.6+1.5*run,size:.05,life:.45,color:'#f2fbff',fall:9,floor:floor+depth-.05});
   else if(run>.25)fx.burst(step.x,step.y??floor,step.z,1+Math.round(run*2),{speed:.6,rise:.45,size:.05+.035*run,life:.4,color:environment?.dust?.(step.x,step.z)});
  }
  // Skimming the water at speed it throws up a little spray behind its feet.
  if(playing&&!open&&state.swim>.5&&state.speed>2.4&&!reduced.matches&&Math.random()<dt*26)for(const foot of rig.feet)fx.burst(x+foot.side*.28*Math.cos(state.yaw),floor+.05,z-foot.side*.28*Math.sin(state.yaw),2,{way:state.yaw+Math.PI,speed:1.6,rise:1.7,size:.05,life:.4,color:'#f2fbff',fall:8,floor:floor-.05});
  // The sea answers to it all the time: its wake, its bubbles (seaside-foam.js).
  if(open&&!reduced.matches)environment.swimmer({x:playing?state.x:x,y:playing?state.y:y,z:playing?state.z:z,yaw:rig.root.rotation.y,speed:playing?state.speed:0,swim:rig.root.visible&&!arrival?playing?state.swim:swim:0,boat:playing?state.boat:0,under:playing&&state.under,plunge:playing?state.plunge:0,rising:playing?state.vy/SCENE_SCALE:0},dt);
  // Under water its shadow lies on the bed.
  // and over the sea, in the air, on the surface.
  const below=playing&&state.under&&environment?.bed,over=!below&&open&&environment.waterDepth(x,z)>.1;
  fx.step(dt,{rig,floor:below?environment.bed(x,z):over?environment.waterLevel(x,z)+.03:floor,footing:below?environment.bed:over?environment.waterLevel:footing,blur:adrift&&!below&&!environment.submerged?.on?.7*power:1,shade:rig.root.visible&&!transition&&currentScenario!=='black'?below?.8:1-(open?1:.85)*(playing?state.swim:swim):0,dash:playing&&state.dash>0&&!reduced.matches});
 }
 // What the motor says happened: the body's answer, the dust and the sound.
 let kick=0;const facing=new T.Vector3(),SEA_MOVES=new Set(['splash','land','jump','dive','breach','surface','dash','stroke','bottom','swim']);
 // How the robot is in the water, for the sound.
 function inWater(){const {x,z,swim,boat,under,speed,vx,vy,vz}=navigation.motor.state;return {depth:sets.get(currentScenario)?.waterDepth?.(x,z)||0,swim,boat,under,speed:under?Math.hypot(vx,vy,vz):speed};}
 function moved(events){
  if(!reduced.matches)mover.react(events);
  const environment=sets.get(currentScenario);
  for(const e of events){
   const depth=environment?.waterDepth?.(e.x,e.z)||0,wet=depth>.04,dust=wet?'#f2fbff':environment?.dust?.(e.x,e.z)||'#e8ecee',spray={rise:2.8,size:.06,life:.55,color:'#f2fbff',fall:9,floor:e.y-.1};
   if(e.kind==='punch')environment?.punch?.(e);
   onMove?.(e.kind,{...e,depth});if(reduced.matches)continue;
   // In the sea the water itself answers, drops, rings and foam (seaside-foam.js).
   const sea=wet&&!!environment.waterLevel,level=sea?environment.waterLevel(e.x,e.z):0,stir=(kind,strength,y=level)=>environment.splash({kind,strength,x:e.x,y,z:e.z,yaw:e.yaw});
   if(sea&&SEA_MOVES.has(e.kind)&&(e.kind!=='dash'||e.wet)){
    if(e.kind==='splash'){stir('plunge',e.slam?1.6:Math.min(1.25,.25+e.speed/15));if(e.slam)kick=Math.max(kick,.09);}
    else if(e.kind==='land')stir('step',Math.min(1.6,.4+e.speed/9));
    else if(e.kind==='jump')stir('hop',.55);
    else if(e.kind==='dive')stir('plunge',.6);
    else if(e.kind==='breach')stir('hop',1.1);
    else if(e.kind==='surface')stir('hop',Math.min(.7,.2+e.speed*.12));
    else if(e.kind==='dash')e.under?stir('bubbles',1,e.y+1):stir('dash',1);
    else if(e.kind==='stroke')stir('bubbles',.6,e.y+1);
    else if(e.kind==='bottom'){stir('bubbles',1.2,e.y+.6);fx.burst(e.x,e.y+.05,e.z,16,{speed:2.6,rise:.9,size:.2,life:1.3,color:'#d9cba0'});fx.ring(e.x,e.y+.06,e.z,{from:.4,to:2.6,life:.7,color:'#eef6e4'});kick=Math.max(kick,.08);}
    continue;
   }
   if(e.kind==='slam'){fx.ring(e.x,e.y+1,e.z,{from:1.5,to:.3,life:.24,color:'#dff4ff',gap:10});fx.ring(e.x,e.y+.2,e.z,{from:.3,to:1.2,life:.3,color:'#bfeaff'});continue;}
   if(e.kind==='pound'){fx.burst(e.x,e.y+.05,e.z,18,{speed:3.4,rise:.9,size:.2,life:.6,color:dust});fx.ring(e.x,e.y+.05,e.z,{from:.4,to:2.5,life:.42,color:'#ffe9a8',gap:12});fx.ring(e.x,e.y+.07,e.z,{from:.2,to:1.7,life:.5,color:dust});kick=Math.max(kick,.13);continue;}
   const top=e.y+(depth>FLOAT.to?0:depth)+.05;facing.set(Math.sin(e.yaw),0,Math.cos(e.yaw));
   if(e.kind==='jump'){fx.burst(e.x,top,e.z,wet?10:7,wet?{...spray,speed:1.7}:{speed:1.7,size:.12,color:dust});fx.ring(e.x,top,e.z,{from:.3,to:1.05,life:.32,color:dust});}
   else if(e.kind==='again'){fx.ring(e.x,e.y+.05,e.z,{from:.25,to:1.15,life:.36,color:'#bfeaff'});fx.ring(e.x,e.y-.12,e.z,{from:.15,to:.75,life:.3,color:'#ffffff'});fx.burst(e.x,e.y,e.z,6,{speed:1.2,rise:-1.4,size:.09,life:.4,color:'#e6f7ff'});}
   else if(e.kind==='land'){const hard=Math.min(1,e.speed/16);if(hard>.3){fx.burst(e.x,top,e.z,Math.round(5+9*hard),wet?{...spray,speed:1.4+hard}:{speed:1.5+2*hard,rise:.5,size:.1+.07*hard,color:dust});fx.ring(e.x,top,e.z,{from:.3,to:.9+.9*hard,life:.36,color:dust});}kick=Math.max(kick,hard>.7?.05*hard:0);}
   else if(e.kind==='splash'){const hard=Math.min(1,e.speed/14);fx.burst(e.x,top,e.z,Math.round(10+14*hard),{...spray,speed:1.4+1.6*hard,rise:2.6+3*hard,size:.07+.03*hard,life:.75});fx.ring(e.x,top,e.z,{from:.3,to:1.4+hard,life:.55,color:'#f2fbff'});}
   else if(e.kind==='dash'){fx.burst(e.x,top,e.z,8,wet?{...spray,way:e.yaw+Math.PI,speed:3}:{way:e.yaw+Math.PI,speed:2.8,rise:.6,size:.13,color:dust});fx.ring(e.x-facing.x*.2,e.y+1.05,e.z-facing.z*.2,{from:.3,to:1.25,life:.34,color:'#bfeaff',facing});}
   else if(e.kind==='skid')fx.burst(e.x,top,e.z,9,{way:e.yaw,speed:2.4,rise:.6,size:.12,color:dust});
   else if(e.kind==='swing'&&e.index===2)fx.ring(e.x,e.y+1.05,e.z,{from:.5,to:1.75,life:.36,color:'#dff4ff',gap:9});
   else if(e.kind==='punch'&&e.index<2)fx.ring(e.x,e.y+1.1,e.z,{from:.12,to:.6,life:.2,color:'#dff4ff',facing});
   else if(e.kind==='hit'||e.kind==='bump'){fx.ring(e.x+(e.kind==='bump'?facing.x*.8:0),e.y+1.1,e.z+(e.kind==='bump'?facing.z*.8:0),{from:.15,to:1.1,life:.28,color:'#ffe9a8',gap:12,facing});fx.burst(e.x,e.y+1.05,e.z,7,{speed:2.4,rise:1.2,size:.085,life:.4,color:'#fff3c8'});kick=Math.max(kick,.05);}
  }
 }
 // The cloak follows the robot every frame, and the LED eyes light its hood.
 function dressCloak(dt){
  if(!cloak||!cloak.group.visible||!rig.root.visible)return;
  if(!arrival)cloak.glow=rig.face.power;
  const floor=footing();
  rig.root.updateMatrixWorld(true);const environment=transition?null:sets.get(currentScenario),{x,z}=rig.root.position,wet=!arrival&&environment?.waterLevel&&environment.waterDepth(x,z)>0;
  cloak.update(dt,{floor:wet?Math.min(floor,environment.bed(x,z)):floor,water:wet?environment.waterLevel(x,z):null,arms:arrival?[...looseArms,...looseFeet].filter(mesh=>mesh.visible):null});
 }
 const drop={high:0,speed:0};let settle=0;
 function pose(dt){
  // While exploring, the LED eyes lead into the travel direction.
  const travel=navigation.active?{x:-Math.sin(navigation.travelAngle)*Math.min(1,navigation.speed/2.2),y:0}:null;
  const imitation=performer.update(time,{reduced:reduced.matches});
  // A game's cutscene or the walk back after it sets the robot's speed itself.
  const drive=homing?homing.speed:(game||leaving?.game)?.drive?.speed;
  poseCompanion(rig,reduced.matches?0:time,dt,{speed:drive??navigation.speed*(navigation.active?.4:1),travelAngle:drive===undefined?navigation.travelAngle:0,talk:time<speakingUntil,reduced:reduced.matches,travel});
  if(!navigation.active&&!navigation.returning)rig.root.rotation.y=navigation.facingYaw;
  if(homing)walkHome();
  rig.root.rotation.x=rig.root.rotation.z=0;rig.root.scale.setScalar(1);rig.head.rotation.z=0;
  if(arrival){arrivalPose();return;}
  const floor=footing(),state=navigation.motor.state,playing=navigation.active&&!navigation.held;
  // Stopped in the middle of a jump, it comes down where it is.
  // The body goes with the feet: where what is drawn lies a little higher or
  // lower than what it walks on, it stands on the drawing.
  const lies=playing&&state.grounded&&state.swim<.05?T.MathUtils.clamp(floor-navigation.floorAt(rig.root.position.x,rig.root.position.z),-.36,.36):0;settle+=(lies-settle)*(1-Math.exp(-dt*(playing?16:60)));
  if(playing){drop.high=state.under?state.y-floor:Math.max(0,state.y+settle-floor);drop.speed=state.vy;}
  // Left under water, it floats up.
  else if(drop.high<0)drop.high=Math.min(0,drop.high+3.2*dt);
  else if(drop.high>0){drop.speed-=26*dt;drop.high=Math.max(0,drop.high+drop.speed*dt);}
  rig.root.position.y=playing?state.y+settle:floor+drop.high;
  if(playing)mover.pose(state,dt,{reduced:reduced.matches});
  if(!reduced.matches&&!(playing&&!state.grounded)){rig.root.position.y+=Math.sin(time*1.65)*.045;if(navigation.speed<.01&&!playing)rig.spine.rotation.z+=Math.sin(time*.8)*.025;}
  mover.lean(playing?state:null,dt,time,reduced.matches);
  if(navigation.active)return;
  if(imitation){rig.root.position.y=floor+imitation.lift;rig.root.rotation.x=imitation.pitch;rig.root.rotation.y=navigation.facingYaw+imitation.yaw;rig.root.rotation.z=imitation.roll;return;}
  if(!performer.active&&container.dataset.mimic==='playing'){container.dataset.mimic='idle';container.dataset.reaction='idle';}
  if(!reaction)return;
  const elapsed=time-reaction.at,p=Math.min(1,elapsed/reaction.duration),envelope=Math.sin(p*Math.PI);
  if(p>=1){stopMimic();reaction=null;container.dataset.reaction='idle';return;}
  if(reduced.matches){rig.spine.rotation.z=envelope*.08;return;}
  switch(reaction.kind){
   case 'wave':case 'hello':rig.spine.rotation.z=-.1*envelope;break;
   case 'boop':rig.root.position.y=floor+envelope*.16;rig.spine.rotation.x=-.16*envelope;break;
   case 'dance':{
    // One complete body turn while both arms orbit the ball (see companion-bot).
    const turn=smooth(p),beat=Math.sin(elapsed*10);
    rig.root.rotation.y=navigation.facingYaw+turn*Math.PI*2;rig.hips.rotation.z=beat*.07*envelope;rig.root.position.y=floor+Math.abs(beat)*.055*envelope;
    for(const leg of rig.legs){leg.upper.rotation.x=Math.sin(elapsed*10+leg.side)*.15*envelope;leg.ankle.rotation.x=-Math.max(0,beat*leg.side)*.18*envelope;}break;
   }
   case 'shy':rig.spine.rotation.z=.22*envelope;rig.spine.rotation.x=.1*envelope;break;
  }
 }
 // Lights, exposure and fog of each scenario; the crossing renders both.
 const looks={
  black:{sky:1.9,ground:'#536775',sun:'#fff3e5',key:3.4,fill:2.2,rim:3,exposure:1.2,fog:null},
  room:{sky:1.5,ground:'#7d8a5c',sun:'#fff0d2',key:3.2,fill:.4,rim:.5,exposure:1.1,fog:new T.FogExp2('#cfe7ec',.0052/SCENE_SCALE)},
  overlook:{sky:1.5,ground:'#7d8a5c',sun:'#fff0d2',key:3.2,fill:.4,rim:.5,exposure:1.1,fog:new T.FogExp2('#cfe7ec',.0052/SCENE_SCALE)},
  lab:{sky:1.4,ground:'#536775',sun:'#fff3e5',key:2.6,fill:.8,rim:1,exposure:1.1,fog:new T.FogExp2('#c0d2df',.017/SCENE_SCALE)},
  forest:{sky:1.35,ground:'#43552f',sun:'#ffeccb',key:3.1,fill:.35,rim:.5,exposure:1.08,fog:new T.FogExp2('#b3d6cf',.024/SCENE_SCALE)},
 };
 for(const look of Object.values(looks))if(look.fog){look.fogDay=look.fog.color.clone();look.haze=look.fog.density;}
 // Day and night follow the page's theme: `night` eases toward its target and
 // each scenario's `night` description says what changes in the dark.
 let night=0,nightTarget=0;
 const nightColor=new T.Color(),SKY='#e3f4ff';
 function applyLook(kind){
  const look=looks[kind],set=sets.get(kind),spec=set?.night,n=spec?night*night*(3-2*night):0,dark=spec?.look||{};
  const blend=(day,dusk)=>dusk===undefined?day:day+(dusk-day)*n,tone=(color,day,dusk)=>{color.set(day);if(dusk)color.lerp(nightColor.set(dusk),n);};
  hemisphere.intensity=blend(look.sky,dark.sky);tone(hemisphere.color,SKY,dark.skyColor);tone(hemisphere.groundColor,look.ground,dark.ground);
  tone(key.color,look.sun,dark.sun);key.intensity=blend(look.key,dark.key);fill.intensity=blend(look.fill,dark.fill);rim.intensity=blend(look.rim,dark.rim);
  renderer.toneMappingExposure=blend(look.exposure,dark.exposure);world.fog=look.fog;if(look.fog){look.fog.density=look.haze;tone(look.fog.color,look.fogDay,dark.fog);}
  sceneNight.uNight.value=n;sceneNight.uNightTint.value.set(spec?.tint||'#ffffff');sceneNight.uNightEmissive.value=spec?.emissive??1;
  const glow=spec?.glow;sceneNight.uGlowRange.value=glow?glow.range*SCENE_SCALE:0;
  if(glow){set.root.localToWorld(sceneNight.uGlowPos.value.copy(glow.position));sceneNight.uGlowColor.value.set(glow.color);}
  practicals.forEach((light,i)=>{const lamp=spec?.lights?.[i];if(!lamp){light.intensity=0;return;}light.color.set(lamp.color);light.distance=(lamp.distance||0)*SCENE_SCALE;light.intensity=lamp.intensity(n,time)*SCENE_SCALE**2;set.root.localToWorld(light.position.copy(lamp.position));});
  // Inside the mountain the day does not get to the robot.
  const gloom=kind===currentScenario&&set?.gloom?.(rig.root.position.x,rig.root.position.z);if(gloom){const left=1-.93*gloom;for(const lamp of [hemisphere,key,fill,rim])lamp.intensity*=left;if(gloom>.9)practicals[0].intensity*=(1-gloom)*10;}
  set?.setNight?.(n,time);
 }
 // Below the surface of the sea the light is the water's own, and so is the air.
 const SEA_LIGHT={day:{sky:new T.Color('#a5ecf2'),ground:new T.Color('#3d8c9c'),key:new T.Color('#e2fff4')},night:{sky:new T.Color('#5f86d0'),ground:new T.Color('#142a52'),key:new T.Color('#9fb9ff')}};
 function lookUnder(){
  const sea=sets.get(currentScenario)?.submerged;if(!sea?.on||transition)return;const n=sceneNight.uNight.value;
  for(const [color,name] of [[hemisphere.color,'sky'],[hemisphere.groundColor,'ground'],[key.color,'key']])color.copy(SEA_LIGHT.day[name]).lerp(SEA_LIGHT.night[name],n);
  hemisphere.intensity=1.75-.5*n;key.intensity=2.1-1.1*n;rim.intensity=.9;
  if(world.fog){world.fog.density=sea.haze/SCENE_SCALE;world.fog.color.copy(sea.color);}
 }
 function updateNight(dt){if(night===nightTarget)return;const step=reduced.matches?1:dt/1.8;night=nightTarget>night?Math.min(nightTarget,night+step):Math.max(nightTarget,night-step);}
 const home=container.closest('#home');
 function portalStage(name){if(transition.stage===name)return;transition.stage=name;container.dataset.portal=name;onPortal?.(name,transition.to);}
 function updateScenario(dt){
  if(portal.flash>0)portal.flash=Math.max(0,portal.flash-dt/.4);
  if(transition){crossPortal();return;}
  if(currentScenario===desiredScenario||crossing.active)return;
  // Without motion, or before the companion has landed, the swap is instant.
  if(reduced.matches||!rig.root.visible){endCharge();const keep=navigation.active;sets.get(currentScenario)?.setLevel(0);activateScenario(desiredScenario,{keep});sets.get(desiredScenario)?.setLevel(1);return;}
  if(arrival||navigation.returning)return;
  // Even a scenario already loaded is gathered and struck open first: the
  // gathering always lasts at least GATHER, however fast the scenario loads.
  if(!charge)startCharge();if(!charge||time-charge.at<GATHER)return;
  if(!charge.strike)beginStrike();if(time-charge.strike.at<WIND+THRUST)return;
  openPortal(desiredScenario,charge.strike);
 }
 // The rift opens where the strike landed, behind the companion as seen from
 // the camera, and the next world is parked so that its origin lies just
 // beyond it.
 function openPortal(to,strike){
  const {start,yaw,back,floor:floorFrom,exploring}=strike?.frame||riftFrame(),next=sets.get(to);
  // The two grounds meet at the rift: the next world is parked as high as needed.
  const spot=spotOf(to),ground=next?.groundHeight?.(spot.x,spot.z)||0,floorTo=floorFrom;
  transition={to,at:time,yaw,start,back,floorFrom,floorTo,camera:camera.position.clone(),stage:'',inNext:false,inFrom:true,coverAt:null,exploring,face:strike?rig.root.rotation.y:yaw+.12+Math.PI,lunge:strike?LUNGE:0};
  charge=null;delete container.dataset.power;
  // The rift is drawn this very frame, before crossPortal sizes it: closed,
  // not still swallowing the view at the size the last crossing left it.
  // The rift is the hole the strike breaks, so it is centred on the spot hit
  // and never moves from there: `side` is how far that spot is from straight
  // behind the robot. The robot, the camera and the next world all shift
  // that far as they go through, so it comes out where it always does.
  const hit=strike?.to||start.clone().addScaledVector(back,GAP).setY(floorFrom+PORTAL_Y),side=hit.clone().sub(start).setY(0).addScaledVector(back,-GAP);
  transition.side=side;transition.hitAt=hit.clone();
  portal.place(hit.x,hit.y,hit.z,yaw,floorFrom);
  portal.set({open:0,time,jag:1});
  flatOn.copy(portal.group.quaternion);power.burst(hit,flatOn);portal.flash=Math.max(portal.flash,.16);
  // Its own spot, seen from its own side, is what lies beyond the rift.
  if(next){
   const turn=yaw-spot.yaw;next.root.position.set(-spot.x,floorFrom-ground,-spot.z).applyAxisAngle(UP,turn).add(start).addScaledVector(back,DEPTH).add(side);
   next.skybox.position.copy(next.root.position);next.root.rotation.y=next.skybox.rotation.y=turn;
  }
  reaction=null;container.dataset.reaction='idle';home.dataset.portal=to;rig.face.mood('wide',ENTER+.2);portalStage('open');
 }
 function crossPortal(){
  const tr=transition,age=time-tr.at,opening=smooth((age-.05)/.62),enter=smooth((age-ENTER)/.85),dive=smooth((age-DIVE)/(ARRIVE-DIVE));
  if(age>=ARRIVE){arrivePortal();return;}
  if(age>=DIVE){if(tr.stage!=='dive'){rig.face.mood('happy',1.6);rig.gesture('up',ARRIVE-DIVE+.5);}portalStage('dive');}
  else if(age>=ENTER){if(tr.stage!=='enter')rig.gesture('tuck',DIVE-ENTER);portalStage('enter');}
  // Struck, space cracks out from the hit (tear) and breaks open where the
  // cracks meet: a hole with the broken outline of a smashed wall (jag), in
  // the middle of the cracks, that grows with a small overshoot and stays
  // broken while the robot goes in. Only as it rushes over the camera does it
  // round off, widening evenly until it swallows the whole view; its glow
  // softens as it passes the camera. The cracks fade as the dive takes them.
  const open=dive>0?1+dive*dive*11:opening*(1+.1*Math.sin(opening*Math.PI));
  const tear=smooth(age/.12),jag=(1-.25*smooth((age-.15)/.5))*(1-smooth((age-DIVE+.15)/.2));
  portal.set({open,time,tear,glow:1-dive*.55,jag,fade:1-smooth((age-DIVE+.1)/.35),age});
  // The ball's whirl lies flat where it hit and spins on as the hole's core,
  // growing with it, until the rift's own swirling edge takes over.
  portal.group.localToWorld(riftCore.set(0,0,.05));
  power.vortex({at:riftCore,quaternion:flatOn,size:.55+riftRadii(open)[0]*1.7,amount:(1-smooth((age-.15)/.55))*1.2,flash:1-smooth(age/.22)});
  // Thrown back by the blast, then the hop through.
  const depth=DEPTH*enter,recoil=tr.lunge*(1-smooth(age/.28))-.14*Math.sin(Math.PI*smooth(age/.5));
  rig.root.position.set(tr.start.x+tr.back.x*(depth+recoil)+tr.side.x*enter,tr.floorFrom+(tr.floorTo-tr.floorFrom)*enter+Math.sin(Math.PI*enter)*HOP+Math.sin(time*1.65)*.045,tr.start.z+tr.back.z*(depth+recoil)+tr.side.z*enter);
  // Facing the rift since the strike; it looks back at the camera as it dives.
  rig.root.rotation.y=tr.face+Math.PI*smooth((age-DIVE-.05)/.6);
  // Each world draws the companion while any part of it is on its side.
  tr.inNext=depth>GAP-.95;tr.inFrom=depth<GAP+.95;
  camera.position.copy(tr.camera).addScaledVector(tr.back,DEPTH*dive).addScaledVector(tr.side,dive);camera.position.y+=(tr.floorTo-tr.floorFrom)*dive;
  // The hit shakes the view for a moment.
  const shake=age<.5?.07*Math.exp(-age*8):0;if(shake){camera.position.x+=shake*Math.sin(age*97);camera.position.y+=shake*.8*Math.sin(age*71+1.3);}
  camera.updateMatrixWorld(true);
  // The cut waits until the rift fills the screen (or the very end, on an
  // unusually wide view), then reaches from just past it to beyond the camera.
  if(tr.coverAt===null&&age>=DIVE&&(riftCoversScreen(open,jag)||age>=ARRIVE-.25))tr.coverAt=age;
  const rift=portal.group.position,reach=tr.camera.clone().sub(rift).dot(tr.back)*-1+1.5,cut=tr.coverAt===null?0:smooth((age-tr.coverAt)/Math.max(.12,ARRIVE-tr.coverAt-.02));
  tr.cut=cut;tr.sweepAt=rift.clone().addScaledVector(tr.back,.2-(reach+.2)*cut);
  // The ground in front gives way with the rift's dive, all of it at once.
  tr.reveal=dive>0?1:0;tr.shape=revealShape;
  portal.below=!!tr.reveal;if(tr.reveal)shapeReveal(tr,open);
 }
 function arrivePortal(){
  const tr=transition,next=sets.get(tr.to);sets.get(currentScenario)?.setLevel(0);
  // The camera moves with the next world as it is put back at the origin, so
  // the view after the crossing is exactly the last one inside it.
  if(next){
   camera.position.sub(next.root.position).applyAxisAngle(UP,-next.root.rotation.y);camera.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(UP,-next.root.rotation.y));camera.updateMatrixWorld(true);
   next.root.position.set(0,0,0);next.skybox.position.set(0,0,0);next.root.rotation.y=next.skybox.rotation.y=0;
   // Scenarios are not all framed alike: from there the view glides to its own.
   if(!tr.exploring){capture(blend.from);capture(shown);blend.at=time;blend.restore=false;}
  }
  power.hide();
  portalStage('arrive');transition=null;portal.group.visible=portal.eraser.visible=revealFloor.visible=false;portal.below=false;revealIdle();rig.root.visible=true;delete home.dataset.portal;
  activateScenario(tr.to,{keep:tr.exploring});next?.setLevel(1);rig.gesture('sides');rig.face.mood('normal');
 }
 // Two passes while a rift is open: the next world, then the current one
 // around the rift. The second pass is the frame's regular draw.
 function drawPortal(){
  renderer.autoClear=true;keepAll();revealIdle();fx.group.visible=!transition;if(!transition)return;
  const tr=transition,from=sets.get(currentScenario),next=sets.get(tr.to);
  world.updateMatrixWorld();next?.draw(camera);
  applyLook(tr.to);from?.setLevel(0);next?.setLevel(1);portal.group.visible=portal.eraser.visible=false;const powered=power.group.visible;power.group.visible=fx.group.visible=false;portal.glitch.visible=revealFloor.visible=false;rig.root.visible=tr.inNext;
  renderer.render(world,camera);
  applyLook(currentScenario);next?.setLevel(0);from?.setLevel(1);portal.group.visible=true;power.group.visible=powered;portal.eraser.visible=currentScenario==='black';portal.glitch.visible=portal.flash>.001;rig.root.visible=tr.inFrom;
  if(tr.reveal>0){
   reveal.forEach((plane,i)=>{plane.copy(revealShape[i]);revealKeep[i].copy(plane).negate();});
   revealFloor.position.set(portal.group.position.x,tr.floorFrom,portal.group.position.z);revealFloor.scale.set(160,1,160);
   revealFloor.visible=true;
  }
  renderer.autoClear=false;renderer.clearDepth();if(tr.cut>0)sweep.setFromNormalAndCoplanarPoint(sweepPoint.copy(tr.back).negate(),tr.sweepAt);
 }
 function activateScenario(kind,{keep=false}={}){
  // Arriving in the playable mode it carries on, the camera taken from where
  // the crossing left it; a scenario without ground to walk ends it.
  const walkable=sets.has(kind);
  if(keep&&walkable){standAt(kind);currentScenario=kind;navigation.hold(false);}
  else{navigation.hold(false);navigation.setActive(false);}
  currentScenario=kind;navigation.resetFront(standAt(kind).yaw);applyLook(kind);container.dataset.scenario=kind;home.dataset.scenario=kind;resizePending=true;nearby(null);onScenario?.(kind,sets.has(kind),sets.get(kind)?.game||null);}
 // While exploring, the closest interactive object within reach (the room's
 // book) is offered to the page, which shows the prompt and handles E/tap.
 function nearby(id){if(near===id){if(id)touch.show(id,true);return;}near=id;sets.get(currentScenario)?.highlight?.(id);container.dataset.near=id||'';onNear?.(id);touch.show(id);}
 // Doors, curtains and the like answer to the same button as the games.
 const touch=createTouch({near:()=>navigation.active?near:null,open:id=>!!sets.get(currentScenario)?.isOpen?.(id),use:id=>sets.get(currentScenario)?.interact?.(id),hold:(id,down)=>id==='dive'&&navigation.press('dive',down)});
 // What the robot carries, bumps into or plays with goes by the same step.
 function playWith(dt){const s=navigation.motor.state,playing=navigation.active&&!navigation.held&&!game&&!arrival&&!crossing.active,{x,y,z}=rig.root.position;sets.get(currentScenario)?.play?.(dt,{x,y,z,vx:playing?s.vx:0,vy:playing?s.vy:0,vz:playing?s.vz:0,yaw:rig.root.rotation.y,under:playing&&s.under,playing,rig});}
 // What a set may ask of the page: a talk with somebody, the count of the
 // volleyball, a sound, where to look.
 const mouth=new T.Vector3(),talk=createSceneTalk(home,{onLine(who,text){lent.speaker=who;sets.get(currentScenario)?.line?.(who,text);},onChoice:id=>sets.get(currentScenario)?.choice?.(id)});
 const lent={talk,hud:createVolleyHud(home,{onQuit:()=>sets.get(currentScenario)?.quit?.()}),speaker:null,lead:navigation.lead,get viewYaw(){return navigation.viewYaw;},face:yaw=>navigation.motor.turn?.(yaw),move:(kind,detail)=>onMove?.(kind,detail),load(kind){loadSet(kind).catch(()=>{});},cross(way){home.dataset.crossing='true';return crossing.cross(way).finally(()=>{if(!crossing.active)delete home.dataset.crossing;});}};
 // Through the black passage, to the scenario on its other side.
 const crossing=createCrossing({dark:createSceneDark(home),load:loadSet,change:stepInto,film:navigation.film,steer:navigation.steer,rest:navigation.rest,robot:()=>rig.root.position,lens:()=>[camera.aspect,camera.fov],move:lent.move,reduced:()=>reduced.matches});
 function stepInto(kind,{x,y,z,yaw}){
  sets.get(currentScenario)?.setLevel(0);scenarioRevision++;wanted=desiredScenario=kind;endCharge();activateScenario(kind,{keep:true});sets.get(kind).setLevel(1);
  rig.root.position.set(x,y,z);rig.root.rotation.y=yaw;navigation.motor.place(x,y,z,yaw);rig.shift.x=rig.shift.z=0;guard.reset();
 }
 // Nobody walks with a question before them; the balloon keeps to its speaker.
 let asked=false;
 function updateTalk(){
  if(talk.asking&&(!navigation.active||transition))talk.close();
  if(talk.asking!==asked){asked=talk.asking;navigation.rest(asked||crossing.active);};
  if(talk.opened){const radius=sets.get(currentScenario)?.mouth?.(lent.speaker,mouth);talk.point(radius?headOnScreen(camera,mouth,radius,width,height):null);}
 }
 function updateNear(){
  const set=sets.get(currentScenario);if(!navigation.active||game||transition||crossing.active||!set||talk.asking){nearby(null);return;}
  const p=rig.root.position;let best=null,distance=Infinity;
  for(const item of set.interactions||[]){const d=Math.hypot(item.position.x-p.x,item.position.z-p.z);if(d<item.radius&&d<distance){best=item.id;distance=d;}}
  // Over deep water it can be told to dive; under it, to go deeper.
  const sea=navigation.motor.state,own=navigation.held?null:set.reach?.(distance);if(own)best=own;if(!best&&!navigation.held&&sea.deep&&(sea.under||sea.swim>.5))best='dive';
  nearby(best);
 }
 // A scenario is built, compiled and warmed (see warmSet) once, then kept.
 function loadSet(kind){
  if(kind==='black'||sets.has(kind))return Promise.resolve(sets.get(kind));
  if(!pendingSets.has(kind))pendingSets.set(kind,(async()=>{
   const early=building.get(kind);building.delete(kind);const set=await (early||build(kind));if(disposed){disposeSet(set);return;}prepareReveal(set);set.setPixelScale(pixelScale,bufferWidth,bufferHeight);world.add(set.root,set.skybox);
   await set.prepare(renderer);if(disposed){disposeSet(set);return;}
   // Built off the page's thread, and with the planes its materials carry:
   // compileAsync keeps whatever clipping the last draw left (see warmSet).
   // The promise goes in a box: awaited here, not by the frame that starts it.
   const {compiled}=await myTurn(()=>{
    warmDraw([clippedProbe],looks[kind].fog);
    const fog=world.fog;world.fog=looks[kind].fog;try{return {compiled:renderer.compileAsync(set.root,camera,world)};}finally{world.fog=fog;}
   });
   await compiled;if(disposed){disposeSet(set);return;}
   await warmSet(kind,set);if(disposed){disposeSet(set);return;}set.meet?.(lent);sets.set(kind,set);return set;
  })().finally(()=>pendingSets.delete(kind)));
  return pendingSets.get(kind);
 }
 // Once the robot has landed, the other scenarios load one by one while the
 // page is idle, so a portal rarely waits.
 let preloading=null;
 function preload(){
  if(preloading||disposed)return;
  const idle=fn=>('requestIdleCallback' in window?requestIdleCallback(fn,{timeout:4000}):setTimeout(fn,600));
  // Background loads never start while the robot arrives, gathers a portal
  // for a scenario the visitor picked, or crosses a rift:
  // building and compiling a scenario steals those frames.
  const calm=async()=>{do await new Promise(done=>idle(done));while(!disposed&&(arrival||transition||charge));};
  preloading=(async()=>{for(const kind of ['room']){await calm();if(disposed)return;try{await loadSet(kind);}catch{}}})();
 }
 async function setScenario(kind,{immediate=false}={}){
  if(!['black','room','lab','forest','overlook'].includes(kind))throw new Error('Cenário inválido.');
  await crossing.over();if(disposed)return false;
  stopMimic();stopGame();settleExit();
  const revision=++scenarioRevision;wanted=kind;
  // The playable mode carries on into the next scenario; the robot gathers
  // the portal's energy while it loads.
  if(kind!==currentScenario&&!immediate)startCharge();
  try{await loadSet(kind);}catch(error){if(revision===scenarioRevision)endCharge();throw error;}
  if(disposed||revision!==scenarioRevision)return false;
  desiredScenario=kind;if(kind===currentScenario)endCharge();
  if(immediate&&!transition){endCharge();sets.get(currentScenario)?.setLevel(0);activateScenario(kind);sets.get(kind)?.setLevel(1);draw();}
  return true;
 }
 // How much of the robot is hidden while it is played (see-through.js).
 const cover=createCover(renderer,world,{every:software?.6:.2});
 // Every frame goes through here: straight to the canvas, or through the look.
 let crispness=1,crispAt=0;
 function draw(){
  if(!anime?.on){drawPortal();renderer.render(world,camera);return;}
  const {x,z}=rig.root.position,dark=sceneNight.uNight.value;
  anime.tone(dark,sets.get(currentScenario)?.shelter?.(x,z)||0);
  // The robot is held between drawings only when nothing but its own body
  // moves it: not as loose parts, with a ball of energy, or in a game.
  anime.begin(camera,time,{still:!!(arrival||transition||charge||game||leaving||reduced.matches)});
  drawPortal();renderer.render(world,camera);
  // What has to be read (the old computer's screen) is printed over the film,
  // while nothing see-through crosses it (a portal, a ball of energy).
  crispness=T.MathUtils.clamp(crispness+(transition||charge||arrival?-1:1)*(time-crispAt)*4,0,1);crispAt=time;
  anime.finish(camera,time,{dark,screen:sets.get(currentScenario)?.crisp,amount:crispness,folds:1-(sets.get(currentScenario)?.veiled?.()||0)});
 }
 // Put on before the first shaders are compiled, behind the loading screen.
 async function putLookOn(){
  const module=await lookModule;if(!module||disposed)return;
  anime=module.createAnimeLook(renderer,{world,rig,parts:[...looseArms,...looseFeet],light,samples:software?0:light?2:4,reduced:()=>reduced.matches,onFail(){delete container.dataset.look;resizePending=true;}});
  anime.set(true);container.dataset.look='anime';resizePending=true;
 }
 function render(stamp){
  if(disposed)return;frame=requestAnimationFrame(render);if(document.hidden){last=stamp;return;}
  // 30 frames a second at rest; 60 while something moves on its own (the
  // arrival, a portal, the playable mode, a game).
  // Frames are drawn on a whole number of display refreshes, the nearest to
  // that rate: on a 144 Hz screen 72 and 29 a second (a fixed 1000/fps
  // threshold fell between refreshes there and gave 48), on 60 and 120 Hz
  // exactly 60 and 30.
  const fps=opening||arrival||transition||charge||navigation.active||game||leaving||homing?60:30;
  const tick=stamp-(render.tickStamp??stamp);render.tickStamp=stamp;if(tick>2&&tick<refresh*1.6)refresh+=(tick-refresh)*.05;
  const every=Math.max(1,Math.round(1000/fps/refresh));
  if(stamp-last<(every-.5)*refresh&&!resizePending)return;const dt=Math.min(.06,(stamp-last)/1000||.033);last=stamp;time+=dt;
  // Navigation keeps steering its own camera; only the drawn frame blended.
  if(blend.restore){apply(goal);blend.restore=false;}
  if(resizePending)applyResize();crossing.step(dt);navigation.update(dt);pose(dt);if(!transition)playWith(dt);game?.update(dt);if(leaving){leaving.game.update(dt);if(time>=leaving.until)finishLeaving();}updateNight(dt);updateCharge(dt);updateScenario(dt);power.step(dt,time,camera);if(!transition)applyLook(currentScenario);updateNear();updateTalk();if(!transition&&!game&&!leaving)navigation.frameFront(frontPosition,frontTarget,dt,frontFov,arrival?.home);sets.get(currentScenario)?.tick(reduced.matches?0:time);
  // Adapt fill resolution to sustained speed, never the CSS size. The loop
  // targets 30 fps. Each window of 30 frames is judged by its median, so a
  // page hiccup (loading, a theme switch) never costs sharpness. Two slow
  // windows in a row make the pixels one step coarser (twice at most);
  // plenty of headroom for a while brings a step back, but a screen that
  // keeps flipping between the two stays on the safe side.
  qualityTimes.push(stamp-(render.previousStamp||stamp));render.previousStamp=stamp;
  if(qualityTimes.length>=30){
   const median=qualityTimes.sort((a,b)=>a-b)[15];qualityTimes=[];
   if(transition||game){slowWindows=fastWindows=0;}
   else if(median>42){fastWindows=0;if(++slowWindows>=2&&coarseness<2){coarseness++;downgrades++;slowWindows=0;resizePending=true;}}
   else if(median<35){slowWindows=0;if(++fastWindows>=8&&coarseness>0&&downgrades<3){coarseness--;fastWindows=0;resizePending=true;}}
   else slowWindows=fastWindows=0;
  }
  if(!game&&!leaving)blend.restore=blendCamera();
  // A blow or a hard landing shakes the view a little.
  if(kick>.002){if(!blend.restore){capture(goal);blend.restore=true;}camera.position.y+=kick*Math.sin(time*88);camera.position.x+=kick*.6*Math.sin(time*71);camera.updateMatrixWorld(true);kick*=Math.exp(-dt*11);}
  guardView(dt);moveFeet(dt);dressCloak(dt);
  // Paused behind a bush it still has to be seen: the window opens there too.
  const walking=!game&&!leaving&&!transition&&!arrival&&!crossing.active;aimSeeThrough(camera,rig.root,{width:bufferWidth,height:bufferHeight,active:walking,lens:navigation.active,floor:navigation.floorAt});
  {const area=walking&&navigation.active?sets.get(currentScenario)?.navigation:null;if(area?.cut){chest.copy(rig.root.position);chest.y+=1.15;aimCutaway(area.cut,cutaway.step(reduced.matches?1:dt,area.cut,chest,camera.position,area.block));}else{cutaway.reset();aimCutaway(null);}}
  warmStep();if(!transition){const set=sets.get(currentScenario);set?.visit(rig.root.position);const rustle=set?.rustle();if(rustle&&rig.gait.air<.5)onMove?.(rustle.kind,{speed:rustle.speed});}sets.get(currentScenario)?.draw(camera);lookUnder();
  cover.update(dt,time,{root:sets.get(currentScenario)?.root,camera,robot:rig.root,active:walking,still:reduced.matches});
  if(onHear&&!transition){const heard=sets.get(currentScenario)?.hearing(camera);if(heard)onHear({...heard,night,under:!!sets.get(currentScenario).submerged?.on,close:navigation.active||!!game,steps,airborne:rig.gait.air>.5,water:navigation.active?inWater():null},dt);}
  draw();report();
 }
 // A scenario's mini game takes over the robot, the camera and the input
 // layer until it is stopped; the page owns the menus and the ranking.
 async function startGame(kind,hooks){
  const set=sets.get(currentScenario);
  if(disposed||game||transition||crossing.active||arrival||set?.game!==kind||currentScenario!==desiredScenario)return null;
  settleExit();
  const module=kind==='combat'?await import('./game-combat.js'):kind==='story'?await import('./game-story.js'):await import('./game-archery.js');if(disposed||game)return null;
  settleExit();
  // The cutscene starts from the frame on screen and from where the robot stands.
  // From far off, such as the meadow where the site opens, it starts there at
  // once: gliding across the whole map would go through every wall.
  const entry=reduced.matches||(kind==='story'&&Math.hypot(rig.root.position.x,rig.root.position.z)>FAR)?null:{view:{position:camera.position.clone(),quaternion:camera.quaternion.clone(),fov:camera.fov,full:camera.view?.enabled?camera.view.fullHeight:0},robot:{x:rig.root.position.x,y:rig.root.position.y,z:rig.root.position.z,yaw:rig.root.rotation.y}};
  gameReturn={x:rig.root.position.x,y:rig.root.position.y,z:rig.root.position.z,yaw:rig.root.rotation.y};stopMimic();navigation.setActive(false);reaction=null;nearby(null);blend.at=-1;blend.restore=false;
  const create=kind==='combat'?module.createCombatGame:kind==='story'?module.createStoryGame:module.createArcheryGame;
  game=create({world,camera,rig,art,area:set.navigation,groundHeight:set.groundHeight,reduced:()=>reduced.matches,entry,...hooks});
  container.dataset.game=kind;resizePending=true;return game;
 }
 // Leaving a game is one shot too: the game plays its own way out (the bow
 // goes back on the stump, the blade folds away, the screen switches off),
 // then the camera glides from the game's last frame back to the robot. Back
 // in the playable mode the robot stays where the game left it when it can
 // move from there; otherwise it walks back to where it stood.
 const FAR=16;let gameReturn=null;
 function stopGame({keepPlace=false}={}){
  if(!game)return;const ending=game;game=null;delete container.dataset.game;
  const target=keepPlace&&gameReturn?{...gameReturn,explore:true}:{...frontPlace(),explore:false};
  const seconds=reduced.matches||disposed?0:ending.leave?.()||0;
  if(seconds>0){leaving={game:ending,until:time+seconds,target};home.dataset.gameLeaving='true';return;}
  ending.dispose();returnFrom(target);
 }
 function frontPlace(){const spot=spotOf(currentScenario);return {x:spot.x,y:sets.get(currentScenario)?.groundHeight?.(spot.x,spot.z)||0,z:spot.z,yaw:spot.yaw+.12};}
 function finishLeaving(){if(!leaving)return;const {game:ending,target}=leaving;leaving=null;ending.dispose();returnFrom(target);}
 function returnFrom(target){
  rig.hips.rotation.set(0,0,0);navigation.resetFront(spotOf(currentScenario).yaw);resizePending=true;
  const place=()=>{rig.root.position.set(target.x,target.y,target.z);rig.root.rotation.set(0,target.yaw,0);};
  if(reduced.matches||disposed){place();homing=null;delete home.dataset.gameLeaving;return;}
  // The camera starts from the game's last frame.
  capture(blend.from);capture(shown);blend.at=time;blend.seconds=EXIT_BLEND;blend.restore=false;
  const area=sets.get(currentScenario)?.navigation,{x,z}=rig.root.position;
  if(target.explore&&area&&allowedPosition(x,z,area,.9)){homing=null;delete home.dataset.gameLeaving;if(exploreAfter){exploreAfter=false;navigation.setActive(true);}return;}
  const distance=Math.hypot(target.x-x,target.z-z);
  if(distance<.05||distance>FAR){if(distance>FAR)blend.at=-1;place();homing=null;delete home.dataset.gameLeaving;if(exploreAfter){exploreAfter=false;navigation.setActive(true);}return;}
  if(target.explore)home.dataset.gameLeaving='true';else delete home.dataset.gameLeaving;
  homing={from:{x,z,yaw:rig.root.rotation.y},target,at:time,duration:Math.min(1.8,Math.max(.9,.5+distance*.3)),speed:0};
  rig.root.rotation.x=rig.root.rotation.z=0;
 }
 function walkHome(){
  const {from,target,at,duration}=homing,p=Math.min(1,(time-at)/duration),e=smooth(p),dx=target.x-from.x,dz=target.z-from.z;
  rig.root.position.x=from.x+dx*e;rig.root.position.z=from.z+dz*e;
  const heading=Math.atan2(dx,dz),turn=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
  rig.root.rotation.y=turn(turn(from.yaw,heading,smooth(p/.25)),target.yaw,smooth((p-.7)/.3));
  homing.speed=p<1?6*p*(1-p)*Math.hypot(dx,dz)/duration:0;
  if(p>=1){homing=null;delete home.dataset.gameLeaving;if(exploreAfter&&target.explore){exploreAfter=false;navigation.setActive(true);}exploreAfter=false;}
 }
 // A new game, a new scenario or the page going away skip what is left of the way out.
 function settleExit(){
  if(leaving)finishLeaving();
  if(homing){const {target}=homing;homing=null;rig.root.position.set(target.x,target.y,target.z);rig.root.rotation.set(0,target.yaw,0);}
  exploreAfter=false;delete home.dataset.gameLeaving;blend.at=-1;blend.seconds=CAMERA_BLEND;
 }
 const reactionFaces={wave:['happy',1.6],hello:['happy',2.2],boop:['ouch',.45],dance:['happy',4.2],shy:['happy',1.8]};
 function stopMimic(){const wasActive=performer.active;performer.stop();if(container.dataset.mimic==='playing'){container.dataset.mimic='idle';container.dataset.reaction='idle';}return wasActive;}
 function mimic(plan,options={}){
  if(disposed||arrival||transition||crossing.active||game||leaving||homing)return {ok:false,answer:'Só um instante, estou terminando meu movimento. Tente de novo já já!'};
  if(!validMimicPlan(plan))return {ok:false,answer:'Não consegui interpretar os movimentos dessa imitação.'};
  navigation.setActive(false);reaction=null;performer.start(plan,time,options);speakingUntil=0;
  container.dataset.mimic='playing';container.dataset.reaction=plan.id;return {ok:true};
 }
 function react(kind='wave'){if(transition||crossing.active||game||leaving||homing)return;stopMimic();const [face,duration]=reactionFaces[kind]||['happy',1.4];rig.face.mood(face,duration);if(kind==='boop')setTimeout(()=>{if(!disposed)rig.face.mood('wide',.7);},450);reaction={kind,at:time,duration:kind==='dance'?4.2:kind==='hello'?2.6:1.8};rig.gesture({wave:'wave',hello:'wave',boop:'front',dance:'dance',shy:'shy'}[kind]||'wave',reaction.duration);container.dataset.reaction=kind;}
 function look(event){if(navigation.active||event.target.closest('dialog'))return;const bounds=container.getBoundingClientRect(),head=project(0,1.2,.4);lookYaw=T.MathUtils.clamp((event.clientX-bounds.left-head.x)/Math.max(100,bounds.width*.4),-.3,.3);lookPitch=T.MathUtils.clamp((head.y-event.clientY+bounds.top)/Math.max(100,bounds.height*.4),-.3,.3);rig.face.look(lookYaw/.3,lookPitch/.3);}
 function disposeSet(set){set.dispose?.();for(const root of [set.root,set.skybox]){root.traverse(o=>{o.geometry?.dispose();for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){for(const value of Object.values(m))if(value?.isTexture)value.dispose();m.dispose();}});root.removeFromParent();}}
 const leave=()=>{lookYaw=lookPitch=0;rig.face.look(null);};home.addEventListener('pointermove',look);home.addEventListener('pointerdown',look);home.addEventListener('pointerleave',leave);
 onProgress?.(75,'Acendendo as luzes…');await putLookOn();rig.root.visible=true;if(cloak)cloak.group.visible=true;await renderer.compileAsync(world,camera);warmDraw(drawables(rig.root,portal.group,revealFloor,power.group,fx.group,...looseArms,...looseFeet),world.fog);rig.root.visible=false;if(cloak)cloak.group.visible=false;draw();report();frame=requestAnimationFrame(render);
 // The scenario the site opens in is got ready behind the loading screen, with
 // most of each frame for it. Without it, or if it takes too long to come, the
 // site opens on the drawn wallpaper.
 if(scenario!=='black'){
  opening=true;onProgress?.(85,'Pintando a campina…');
  const PATIENCE=30000;let late;
  try{await Promise.race([loadSet(scenario),new Promise((_,reject)=>{late=setTimeout(()=>reject(new Error('It took too long.')),PATIENCE);})]);if(!disposed){desiredScenario=scenario;activateScenario(scenario);sets.get(scenario).setLevel(1);}}
  catch(error){console.warn('Opening scenario unavailable',error);}
  clearTimeout(late);opening=false;
 }
 return {arrive,react,setScenario,mimic,stopMimic,resize,startGame,stopGame,get game(){return game;},get leaving(){return !!(leaving||homing);},get near(){return near;},get robot(){return rig.root.position;},setNight(dark,{immediate=false}={}){nightTarget=dark?1:0;if(immediate)night=nightTarget;},setExploring(value){if(crossing.active)return navigation.active;if(arrival||transition||game||currentScenario!==desiredScenario)return false;if(leaving||homing){exploreAfter=!!value;return !!value;}return navigation.setActive(value);},get exploring(){return navigation.active;},speak(duration=2){speakingUntil=time+duration;},dispose(){touch.dispose();
  stopMimic();disposed=true;stopGame();settleExit();anime?.dispose();cover.dispose();rig.face.dispose();arrivalResolve?.();cancelAnimationFrame(frame);observer.disconnect();navigation.dispose();crossing.dispose();talk.dispose();lent.hud.dispose();home.removeEventListener('pointermove',look);home.removeEventListener('pointerdown',look);home.removeEventListener('pointerleave',leave);
  const geometries=new Set(),materials=new Set(),textures=new Set();world.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){materials.add(m);for(const value of Object.values(m))if(value?.isTexture)textures.add(value);}});
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer.dispose();renderer.domElement.remove();
 }};
}
