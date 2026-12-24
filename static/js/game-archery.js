import * as T from '../vendor/three.module.min.js';
import {ARCHERY as LAYOUT} from './home-forest.js';
import {SCENE_SCALE as S,inWorld} from './scene-scale.js';
import {applyTrack,beat,glide,smooth,snapshot,viewFrom} from './game-cutscene.js';

// Forest archery: the robot stands still on the range with a bow and shoots
// at targets that pop up behind bushes, slide behind the hedge or peek out
// from behind trunks. Mouse and touch work the same: press where the arrow
// should land and hold; while the robot draws the string, the shot (its
// dotted path and the reticle) rises from short of that point up to it, and
// letting go shoots. Moving the pointer while holding only moves the aim, never
// the draw. Keyboard: arrows aim, hold and release Space. Arrows fly with
// gravity and land where the reticle stood.
export const ROUND_SECONDS=60;
// The range is the scenario's, so its places and targets come at its scale.
const ARCHERY=inWorld(LAYOUT);
const COUNTDOWN=3,GRAVITY=9.8,RADIUS=.5*S,MIN_POWER=.15,RELOAD=.3,DRAW_SECONDS=.9,PATH_DOTS=22,UP=new T.Vector3(0,1,0),FORWARD=new T.Vector3(0,0,1);
// Rings from the centre (fraction of the radius) and their points.
const RINGS=[[.2,10],[.45,7],[.7,5],[1,3]],KIND_BONUS={pop:1,peek:1.5,move:2};

export function scoreHit(distance,kind,streak){
 const ring=RINGS.find(([edge])=>distance<=edge)||RINGS[3];
 return {points:Math.round(ring[1]*10*KIND_BONUS[kind]*(1+.25*Math.min(streak,4))),bullseye:ring[0]===.2};
}

function targetTexture(){
 const size=64,canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d');
 for(const [edge,color] of [[1,'#f3efe2'],[.7,'#2f7fd6'],[.45,'#d63a2f'],[.2,'#f2c230']]){ctx.fillStyle=color;ctx.beginPath();ctx.arc(size/2,size/2,edge*size/2,0,Math.PI*2);ctx.fill();}
 ctx.strokeStyle='#1d1d1d';ctx.lineWidth=1.5;for(const edge of [.99,.7,.45,.2]){ctx.beginPath();ctx.arc(size/2,size/2,edge*size/2-.5,0,Math.PI*2);ctx.stroke();}
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;return map;
}

export function createArcheryGame({world,camera,rig,groundHeight,layer,entry=null,reduced=()=>false,sound=()=>{},onHud=()=>{},onHit=()=>{},onEnd=()=>{}}){
 const group=new T.Group();group.name='archery-game';world.add(group);
 // Thinner fog while playing, so far targets stay readable.
 const fog=world.fog,fogDensity=fog?.density;if(fog?.isFogExp2)fog.density=Math.min(fogDensity,.03/S);
 const stand=new T.Vector3(ARCHERY.stand.x,groundHeight(ARCHERY.stand.x,ARCHERY.stand.z),ARCHERY.stand.z);
 const baseYaw=Math.atan2(ARCHERY.aim.x-stand.x,ARCHERY.aim.z-stand.z),baseDir=new T.Vector3(Math.sin(baseYaw),0,Math.cos(baseYaw));
 const wood=new T.MeshStandardMaterial({color:'#8a5a2e',roughness:.75}),dark=new T.MeshStandardMaterial({color:'#3b2a1c',roughness:.9});
 const shaftMaterial=new T.MeshStandardMaterial({color:'#e7dcc2',roughness:.6}),fletch=new T.MeshBasicMaterial({color:'#38d6ff',side:T.DoubleSide});

 // The bow rides with the robot, in front of its chest; the arms hold it.
 const bow=new T.Group();bow.name='archery-bow';bow.position.set(.3,1.22,.9);rig.root.add(bow);
 const limbs=new T.TorusGeometry(.62,.028,6,18,1.9);limbs.rotateZ(-.95);limbs.rotateY(-Math.PI/2);limbs.translate(0,0,-.62*Math.cos(.95));
 bow.add(new T.Mesh(limbs,wood));const grip=new T.Mesh(new T.CylinderGeometry(.04,.04,.18,6),dark);grip.position.z=.62-.62*Math.cos(.95);bow.add(grip);
 const tip=.62*Math.sin(.95),stringGeometry=new T.BufferGeometry().setFromPoints([new T.Vector3(0,tip,0),new T.Vector3(),new T.Vector3(0,-tip,0)]);
 const string=new T.Line(stringGeometry,new T.LineBasicMaterial({color:'#f2f2e8'}));bow.add(string);
 function arrowMesh(){
  const arrow=new T.Group(),shaft=new T.Mesh(new T.CylinderGeometry(.013,.013,.82,5),shaftMaterial);shaft.rotation.x=Math.PI/2;shaft.position.z=.41;
  const head=new T.Mesh(new T.ConeGeometry(.032,.1,6),dark);head.rotation.x=Math.PI/2;head.position.z=.86;
  arrow.add(shaft,head);for(const roll of [0,Math.PI/2]){const vane=new T.Mesh(new T.PlaneGeometry(.07,.14),fletch);vane.position.z=.09;vane.rotation.set(Math.PI/2,0,roll);arrow.add(vane);}
  return arrow;
 }
 const nocked=arrowMesh();bow.add(nocked);
 // The bow the robot plays with is the one resting on the stump by the stand.
 const bowRest=world.getObjectByName('archery-bow-rest'),restVisible=bowRest?.visible??false;if(bowRest&&!entry)bowRest.visible=false;

 const ringMap=targetTexture(),face=new T.MeshStandardMaterial({map:ringMap,roughness:.8}),rim=new T.MeshStandardMaterial({color:'#c8b48a',roughness:.9});
 const discGeometry=new T.CylinderGeometry(RADIUS,RADIUS,.07*S,24);discGeometry.rotateX(Math.PI/2);
 const targets=[],arrows=[];
 function makeTarget(){
  const root=new T.Group(),disc=new T.Mesh(discGeometry,[rim,face,rim]),post=new T.Mesh(new T.BoxGeometry(.06*S,1.6*S,.05*S),dark);
  post.position.set(0,-.8*S-RADIUS*.7,-.05*S);root.add(disc,post);root.visible=false;group.add(root);
  return {root,disc,state:'idle'};
 }
 for(let i=0;i<5;i++)targets.push(makeTarget());

 // Screen aim in CSS pixels; the world point it names on a plane 10 m out.
 let width=1,height=1,running=false,phase=entry&&!reduced()?'intro':'countdown',gameView=null,cut=null,startQueued=false,clock=0,shotAt=-1,spawnIn=1,disposed=false;
 const aim={x:0,y:0},input={draw:false,power:0,mode:null,keys:new Set()},stats={score:0,streak:0,hits:0,shots:0,best_streak:0,bullseyes:0};
 const ray=new T.Raycaster(),plane=new T.Plane(),aimPoint=new T.Vector3(),ndc=new T.Vector2();
 let yaw=baseYaw,pitch=0;
 const reticle=document.createElement('div');reticle.className='archery-reticle';reticle.setAttribute('aria-hidden','true');
 // Where the visitor pressed: the shot climbs to it as the draw fills.
 const goal=document.createElement('div');goal.className='archery-goal';goal.setAttribute('aria-hidden','true');layer.append(goal,reticle);
 // The arrow's path while drawing, as a row of dots.
 const pathMaterial=new T.PointsMaterial({color:'#fff6d8',size:5,sizeAttenuation:false,transparent:true,opacity:.6,depthWrite:false,fog:false});
 const path=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(PATH_DOTS*3),3)),pathMaterial);
 path.frustumCulled=false;path.visible=false;path.renderOrder=4;group.add(path);
 function defaultAim(){const p=stand.clone().addScaledVector(baseDir,10*S);p.y+=1.3*S;p.project(camera);return {x:(p.x+1)*width/2,y:(1-p.y)*height/2};}
 function frame(w,h){
  width=w;height=h;size.width=w;size.height=h;camera.clearViewOffset();camera.aspect=w/h;
  // About 70 degrees across, whatever the screen shape.
  camera.fov=T.MathUtils.clamp(T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(35))/camera.aspect)),38,72);
  const side=new T.Vector3(-baseDir.z,0,baseDir.x);
  // Over the left shoulder, on the bow's side, so the bow and the draw show.
  // Narrow (portrait) screens move the camera farther back and higher so the robot fits.
  const wide=Math.min(1,camera.aspect/1.4);
  camera.position.copy(stand).addScaledVector(baseDir,-3.4-1.8*(1-wide)).addScaledVector(side,-.75-wide);camera.position.y+=2.45+.6*(1-wide);
  camera.lookAt(stand.clone().addScaledVector(baseDir,11*S).addScaledVector(side,.6-wide).setY(stand.y+.75*S));camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  if(!input.mode||input.mode==='hold'&&!input.draw){const d=defaultAim();if(!aim.set){aim.x=d.x;aim.y=d.y;}}
  gameView=snapshot(camera);if(cut?.kind==='intro')cut.keys.at(-1)[1]=gameView;
 }
 // Turn from the range's direction toward a heading, the short way round
 // (headings near ±π wrap), limited to what the stand allows.
 function turn(heading){return T.MathUtils.clamp(T.MathUtils.euclideanModulo(heading-baseYaw+Math.PI,2*Math.PI)-Math.PI,-.6,.6);}
 // How far below the pressed point an empty draw lands, in CSS pixels.
 const drop=()=>T.MathUtils.clamp(height*.24,90,230);
 // The draw eases in: the shot climbs fast first, then settles on the point.
 const rise=power=>1-(1-power)**2;
 // Where the arrow lands for the current draw: the pressed point at a full
 // draw, short of it (lower on screen) while the string is still coming back.
 function landing(){return {x:aim.x,y:Math.min(height,aim.y+(input.draw?drop()*(1-rise(input.power)):0))};}
 function worldAim(){
  // The reticle names a point on a target under it, else on a plane 7 m out
  // (about where targets stand): the arrow is sent there, not along the ray.
  const at=landing();ndc.set(at.x/width*2-1,1-at.y/height*2);ray.setFromCamera(ndc,camera);
  const [hit]=ray.intersectObjects(targets.filter(t=>t.state==='up'||t.state==='rise').map(t=>t.disc),false);
  plane.setFromNormalAndCoplanarPoint(baseDir,stand.clone().addScaledVector(baseDir,7*S));
  if(hit)aimPoint.copy(hit.point);else if(!ray.ray.intersectPlane(plane,aimPoint))aimPoint.copy(stand).addScaledVector(baseDir,7*S);
  const from=stand.clone();from.y+=1.2;const d=aimPoint.clone().sub(from);
  yaw=baseYaw+turn(Math.atan2(d.x,d.z));pitch=T.MathUtils.clamp(Math.atan2(d.y,Math.hypot(d.x,d.z)),-.35,.55);
 }

 function spot(kind){
  const list=ARCHERY[kind],pick=list[Math.floor(Math.random()*list.length)];
  const busy=t=>t.state!=='idle'&&t.key===pick;if(targets.some(busy))return null;
  const toStand=(x,z)=>new T.Vector3(stand.x-x,0,stand.z-z).normalize();
  if(kind==='pop')return {key:pick,from:new T.Vector3(pick.x,pick.y,pick.z),to:null};
  if(kind==='move'){const flip=Math.random()<.5,a=flip?pick.b:pick.a,b=flip?pick.a:pick.b;return {key:pick,from:new T.Vector3(a.x,a.y,a.z),to:new T.Vector3(b.x,b.y,b.z)};}
  // Peek: hidden right behind the trunk, then slides out to one side.
  const {tree,y}=pick,back=toStand(tree.x,tree.z).negate(),side=new T.Vector3(-back.z,0,back.x).multiplyScalar(Math.random()<.5?.8*S:-.8*S);
  const from=new T.Vector3(tree.x,tree.y+y,tree.z).addScaledVector(back,.45*S);return {key:pick,from,to:from.clone().add(side)};
 }
 function spawn(progress){
  const active=targets.filter(t=>t.state!=='idle').length,limit=progress<.3?2:progress<.7?3:4;if(active>=limit)return;
  const roll=Math.random(),kind=roll<.5-progress*.15?'pop':roll<.78?'move':'peek';
  const target=targets.find(t=>t.state==='idle'),place=spot(kind);if(!target||!place)return;
  Object.assign(target,place,{kind,state:'rise',age:0,stay:(kind==='move'?2.6:2.3)-progress*.8,hit:false,fall:0});
  target.root.position.copy(place.from);target.root.position.y-=1.7*S;target.root.rotation.set(0,0,0);target.root.visible=true;
  for(const child of [...target.root.children])if(child.userData.stuck)recycle(child);
  sound('targetUp');
 }
 function faceStand(target){target.root.rotation.y=Math.atan2(stand.x-target.root.position.x,stand.z-target.root.position.z);}
 function moveTargets(dt){
  for(const target of targets){
   if(target.state==='idle')continue;target.age+=dt;const p=target.root.position;
   if(target.state==='rise'){
    const k=Math.min(1,target.age/.32),back=1.70158,e=1+(back+1)*Math.pow(k-1,3)+back*Math.pow(k-1,2);
    p.copy(target.from);p.y+=-1.7*S*(1-e);if(k>=1){target.state='up';target.age=0;}
   }else if(target.state==='up'){
    if(target.to){const k=Math.min(1,target.age/(target.kind==='peek'?.35:target.stay)),e=k*k*(3-2*k);p.lerpVectors(target.from,target.to,e);}
    if(target.age>target.stay+(target.kind==='peek'?.6:0)){target.state='drop';target.age=0;target.base=p.y;}
   }else if(target.state==='drop'||target.state==='hit'){
    const k=Math.min(1,target.age/(target.state==='hit'?.55:.28));
    if(target.state==='hit')target.disc.rotation.x=-1.3*Math.min(1,target.age/.18);
    p.y=target.base-1.8*S*k*k;if(k>=1){target.state='idle';target.root.visible=false;target.disc.rotation.x=0;}
   }
   faceStand(target);
  }
 }

 function shoot(){
  const power=input.power;input.power=0;input.draw=false;
  if(phase!=='play'||power<MIN_POWER||clock-shotAt<RELOAD)return;
  input.power=power;input.draw=true;worldAim();input.power=0;input.draw=false;
  shotAt=clock;stats.shots++;
  // The arrow lands on the reticle: the launch angle allows for gravity.
  const arrow=arrowMesh();nocked.getWorldPosition(arrow.position);
  const velocity=launch(arrow.position,power);
  arrow.quaternion.setFromUnitVectors(FORWARD,launchDir.copy(velocity).normalize());group.add(arrow);
  arrows.push({mesh:arrow,velocity,age:0,live:true});
  while(arrows.length>14)recycle(arrows[0].mesh);
  nocked.visible=false;sound('release',{power});hud();
 }
 // Launch velocity from `from` to the aimed point; a stronger draw flies faster
 // and flatter. Even an empty draw is fast enough to reach the whole range.
 const launchDir=new T.Vector3();
 function launch(from,power){
  const speed=(20+18*power)*1.5,d=aimPoint.clone().sub(from),reach=Math.max(.01,Math.hypot(d.x,d.z)),square=speed**4-GRAVITY*(GRAVITY*reach*reach+2*d.y*speed*speed);
  const angle=square>=0?Math.atan((speed*speed-Math.sqrt(square))/(GRAVITY*reach)):pitch,heading=baseYaw+turn(Math.atan2(d.x,d.z));
  return new T.Vector3(Math.sin(heading)*Math.cos(angle),Math.sin(angle),Math.cos(heading)*Math.cos(angle)).multiplyScalar(speed);
 }
 const pathFrom=new T.Vector3();
 function drawPath(){
  const show=input.draw&&running&&!cut&&input.power>0;path.visible=show;if(!show)return;
  nocked.getWorldPosition(pathFrom);const v=launch(pathFrom,input.power),d=aimPoint.clone().sub(pathFrom),reach=Math.hypot(d.x,d.z),flat=Math.max(.01,Math.hypot(v.x,v.z)),time=reach/flat;
  const a=path.geometry.attributes.position;
  // From a little in front of the bow to just short of the landing point.
  for(let i=0;i<PATH_DOTS;i++){const t=time*(.08+.9*i/(PATH_DOTS-1));a.setXYZ(i,pathFrom.x+v.x*t,pathFrom.y+v.y*t-GRAVITY*t*t/2,pathFrom.z+v.z*t);}
  a.needsUpdate=true;pathMaterial.opacity=.25+.45*input.power;
 }
 function recycle(mesh){const i=arrows.findIndex(a=>a.mesh===mesh);if(i>=0)arrows.splice(i,1);mesh.removeFromParent();mesh.traverse(o=>o.geometry?.dispose());}
 const center=new T.Vector3(),normal=new T.Vector3(),hitPoint=new T.Vector3(),previous=new T.Vector3();
 function flyArrows(dt){
  for(const arrow of [...arrows]){
   arrow.age+=dt;if(!arrow.live){if(arrow.age>4)recycle(arrow.mesh);continue;}
   previous.copy(arrow.mesh.position);arrow.velocity.y-=GRAVITY*dt;arrow.mesh.position.addScaledVector(arrow.velocity,dt);
   arrow.mesh.quaternion.setFromUnitVectors(FORWARD,normal.copy(arrow.velocity).normalize());
   const now=arrow.mesh.position;let struck=null;
   for(const target of targets){
    if(target.state!=='up'&&target.state!=='rise')continue;
    target.disc.getWorldPosition(center);normal.set(Math.sin(target.root.rotation.y),0,Math.cos(target.root.rotation.y));
    const d0=normal.dot(previous.clone().sub(center)),d1=normal.dot(now.clone().sub(center));
    if(d0<0||d1>0)continue;
    hitPoint.lerpVectors(previous,now,d0/(d0-d1));const distance=hitPoint.distanceTo(center)/RADIUS;
    if(distance<=1){struck={target,distance};break;}
   }
   if(struck){
    const {target,distance}=struck,{points,bullseye}=scoreHit(distance,target.kind,stats.streak);
    stats.score+=points;stats.hits++;stats.streak++;stats.best_streak=Math.max(stats.best_streak,stats.streak);if(bullseye)stats.bullseyes++;
    arrow.live=false;arrow.age=0;arrow.mesh.position.copy(hitPoint);target.root.attach(arrow.mesh);arrow.mesh.userData.stuck=true;
    target.state='hit';target.age=0;target.base=target.root.position.y;
    const screen=hitPoint.clone().project(camera);onHit({points,bullseye,x:(screen.x+1)*width/2,y:(1-screen.y)*height/2,streak:stats.streak});
    sound(bullseye?'bullseye':'hit');if(bullseye)rig.face.mood('happy',.8);hud();continue;
   }
   if(now.y<groundHeight(now.x,now.z)||arrow.age>3.5){
    if(now.y<groundHeight(now.x,now.z))now.y=groundHeight(now.x,now.z)+.02;
    arrow.live=false;arrow.age=0;stats.streak=0;sound('miss');hud();
   }
  }
 }

 // The robot faces its aim; the arm on the bow's side (+x) holds it, the
 // other one draws the string back.
 const bowTurn=new T.Euler(),spotLeft=new T.Vector3(),spotRight=new T.Vector3();
 function poseRobot(facing=null){
  if(facing===null){rig.root.position.x=stand.x;rig.root.position.z=stand.z;rig.root.rotation.y=yaw;}
  bowTurn.set(-pitch,0,0);bow.rotation.copy(bowTurn);
  const pull=input.power;
  stringGeometry.attributes.position.setZ(1,-pull*.45);stringGeometry.attributes.position.needsUpdate=true;
  nocked.position.z=-pull*.45;if(!cut)nocked.visible=phase==='play'&&clock-shotAt>=RELOAD||phase==='countdown';
  const lift=Math.sin(pitch);
  spotLeft.set(.3,.05+lift,1);spotRight.set(-.2-pull*.3,.12+lift*(1-pull),1-pull*1.25);
  rig.setArms('right',{spot:spotLeft,shape:.3,aim:'out',reach:1.15});rig.setArms('left',{spot:spotRight,shape:.15,aim:'out',reach:1-.15*pull});
 }
 let lastHud='';
 function hud(){
  const left=phase==='countdown'?ROUND_SECONDS:Math.max(0,ROUND_SECONDS-clock);
  const state={phase,score:stats.score,streak:stats.streak,time:Math.ceil(left),countdown:phase==='countdown'?Math.ceil(COUNTDOWN-clock):0};
  const key=JSON.stringify(state);if(key!==lastHud){lastHud=key;onHud(state);}
 }

 function local(event){const r=layer.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};}
 // Press where the arrow should land and hold: the draw fills with time, and
 // moving while holding only moves that point.
 function down(event){
  if(event.button!==0||!running)return;event.preventDefault();try{layer.setPointerCapture(event.pointerId);}catch{}
  const point=local(event);input.mode='hold';input.draw=true;input.power=0;input.pointer=event.pointerId;
  aim.x=T.MathUtils.clamp(point.x,0,width);aim.y=T.MathUtils.clamp(point.y,0,height);aim.set=true;
  if(phase==='play')sound('draw');
 }
 function move(event){
  if(!running)return;
  if(input.draw?event.pointerId!==input.pointer:event.pointerType==='touch')return;
  const point=local(event);aim.x=T.MathUtils.clamp(point.x,0,width);aim.y=T.MathUtils.clamp(point.y,0,height);aim.set=true;
 }
 function up(event){if(!input.draw||event.pointerId!==input.pointer)return;input.pointer=null;if(event.type==='pointerup')shoot();else{input.draw=false;input.power=0;}}
 const AIM_KEYS={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1],a:[-1,0],d:[1,0],w:[0,-1],s:[0,1]};
 function keydown(event){
  if(!running||event.target.closest?.('input,textarea,dialog'))return;
  const key=event.key.length===1?event.key.toLowerCase():event.key;
  if(AIM_KEYS[key]){event.preventDefault();input.keys.add(key);}
  if(event.code==='Space'){event.preventDefault();if(!event.repeat&&!input.draw){input.mode='hold';input.draw=true;input.power=0;input.pointer='key';if(phase==='play')sound('draw');}}
 }
 function keyup(event){
  const key=event.key.length===1?event.key.toLowerCase():event.key;input.keys.delete(key);
  if(event.code==='Space'&&input.draw&&input.pointer==='key'){event.preventDefault();input.pointer=null;shoot();}
 }
 layer.addEventListener('pointerdown',down);layer.addEventListener('pointermove',move);layer.addEventListener('pointerup',up);layer.addEventListener('pointercancel',up);
 document.addEventListener('keydown',keydown);document.addEventListener('keyup',keyup);


 // ---- cutscenes: one shot from the visitor's view into the range and back ----
 // In: the robot glides to the stump, picks the bow up, nocks an arrow and
 // walks onto the stand while the camera settles over its shoulder. Out: it
 // walks back and lays the bow on the stump. The scene owns the way home.
 const drive={speed:0},stump=new T.Vector3(ARCHERY.stump.x,0,ARCHERY.stump.z);stump.y=groundHeight(stump.x,stump.z);
 const pick=stump.clone().add(new T.Vector3(stand.x-stump.x,0,stand.z-stump.z).setLength(.95));pick.y=groundHeight(pick.x,pick.z);
 const stumpYaw=Math.atan2(stump.x-pick.x,stump.z-pick.z),size={width:1,height:1};
 const BOW_HELD=new T.Vector3(.3,1.22,.9),BOW_LOW=new T.Vector3(.5,.62,1.05),reachSpot=new T.Vector3(.4,-.6,1);
 // A medium shot of the stump, from the side the visitor was looking from.
 function stumpShot(from,distance,height){
  const centre=pick.clone().lerp(stump,.5),side=new T.Vector3(from.x-centre.x,0,from.z-centre.z);
  if(side.lengthSq()<.01)side.set(stand.x-centre.x,0,stand.z-centre.z);side.setLength(distance);
  const position=centre.clone().add(side);position.y=Math.max(groundHeight(position.x,position.z)+.6,centre.y+height);
  return viewFrom(position,centre.clone().setY(centre.y+.75),50);
 }
 if(phase==='intro'){
  const from=new T.Vector3(entry.robot.x,0,entry.robot.z);
  cut={kind:'intro',time:0,duration:3.4,from,yaw:entry.robot.yaw,picked:false,nocked:false,
   keys:[[0,{...entry.view}],[1.2,stumpShot(entry.view.position,3.1,1.45)],[1.95,stumpShot(entry.view.position,2.6,1.1)],[3.2,null]]};
  bow.visible=false;nocked.visible=false;layer.dataset.cutscene='true';
 }
 function bowAt(p,turn){bow.position.lerpVectors(BOW_LOW,BOW_HELD,p);bow.rotation.set(0,0,(1-p)*turn);}
 function playIntro(dt){
  if(!gameView)return;
  const c=cut,t=c.time+=dt;
  if(t<1.2)drive.speed=glide(rig,c.from,pick,beat(t,0,1.2),{startYaw:c.yaw,endYaw:stumpYaw,duration:1.2});
  else if(t<2)drive.speed=0,rig.root.position.x=pick.x,rig.root.position.z=pick.z,rig.root.rotation.y=stumpYaw;
  else drive.speed=glide(rig,pick,stand,beat(t,2,3),{startYaw:stumpYaw,endYaw:baseYaw,duration:1});
  if(t<2){rig.setArms('right',{spot:reachSpot,shape:.3,aim:'out',reach:1.15+.2*smooth(beat(t,1.15,1.5))});rig.setArms('left',{shape:0,reach:1});}
  if(!c.picked&&t>=1.5){c.picked=true;if(bowRest)bowRest.visible=false;bow.visible=true;sound('draw',{pitch:.8});}
  if(t>=2)poseRobot(rig.root.rotation.y);
  if(c.picked)bowAt(smooth(beat(t,1.5,2.3)),.9);
  if(!c.nocked&&t>=2.1){c.nocked=true;nocked.visible=true;sound('draw',{pitch:1.3});}
  nocked.scale.setScalar(c.nocked?.2+.8*smooth(beat(t,2.1,2.35)):1);
  applyTrack(camera,c.keys,t,size);
  if(t>=c.duration){cut=null;drive.speed=0;nocked.scale.setScalar(1);bowAt(1,0);delete layer.dataset.cutscene;if(startQueued){startQueued=false;start();}}
 }
 function leave(){
  if(disposed||reduced())return 0;
  running=false;input.draw=false;input.power=0;phase='leaving';
  for(const target of targets)if(target.state==='up'||target.state==='rise'){target.state='drop';target.age=0;target.base=target.root.position.y;}
  const from=new T.Vector3(rig.root.position.x,0,rig.root.position.z);
  cut={kind:'outro',time:0,duration:2,from,yaw:rig.root.rotation.y,laid:false,keys:[[0,snapshot(camera)],[1.5,stumpShot(camera.position,3.3,1.5)]]};
  return cut.duration;
 }
 function playOutro(dt){
  const c=cut,t=c.time+=dt;
  drive.speed=t<1?glide(rig,c.from,pick,beat(t,0,1),{startYaw:c.yaw,endYaw:stumpYaw,duration:1}):0;
  if(t<1)poseRobot(rig.root.rotation.y);
  else if(!c.laid){rig.setArms('right',{spot:reachSpot,shape:.3,aim:'out',reach:1.3});rig.setArms('left',{shape:0,reach:1});bowAt(1-smooth(beat(t,1,1.3)),.9);}
  if(!c.laid&&t>=1.35){c.laid=true;bow.visible=false;if(bowRest)bowRest.visible=true;sound('draw',{pitch:.7});rig.gesture('sides');}
  applyTrack(camera,c.keys,t,size);
 }

 // The round runs on the wall clock, even when frames are slow.
 // Tests can freeze it and step the round by hand, so a slow machine cannot
 // change what happens between two checks.
 let wall=performance.now(),frozen=false;
 function update(){
  if(disposed)return;
  const now=performance.now(),dt=frozen?0:Math.min(.25,(now-wall)/1000);wall=now;
  if(cut?.kind==='intro')playIntro(dt);else if(cut)playOutro(dt);else advance(dt);
  if(cut)moveTargets(dt),flyArrows(dt);
  const at=landing(),drawing=String(input.draw&&running);
  reticle.style.translate=`${at.x}px ${at.y}px`;reticle.style.setProperty('--power',input.power.toFixed(3));reticle.dataset.drawing=drawing;
  goal.style.translate=`${aim.x}px ${aim.y}px`;goal.dataset.drawing=drawing;goal.dataset.full=String(input.power>=1);
 }
 function advance(dt){
  if(running){
   clock+=dt;
   for(const key of input.keys){const [x,y]=AIM_KEYS[key];aim.x=T.MathUtils.clamp(aim.x+x*dt*Math.min(width,height)*.55,0,width);aim.y=T.MathUtils.clamp(aim.y+y*dt*Math.min(width,height)*.55,0,height);aim.set=true;}
   if(input.draw)input.power=Math.min(1,input.power+dt/DRAW_SECONDS);
   if(phase==='countdown'&&clock>=COUNTDOWN){phase='play';clock=0;spawnIn=.4;sound('start');}
   if(phase==='play'){
    const progress=clock/ROUND_SECONDS;spawnIn-=dt;if(spawnIn<=0){spawn(progress);spawnIn=1.15-.5*progress;}
    if(clock>=ROUND_SECONDS)finish();
   }
   hud();
  }
  worldAim();poseRobot();drawPath();moveTargets(dt);flyArrows(dt);
 }
 function finish(){
  if(phase==='over')return;phase='over';running=false;input.draw=false;input.power=0;hud();
  onEnd({score:stats.score,detail:{hits:stats.hits,shots:stats.shots,best_streak:stats.best_streak,bullseyes:stats.bullseyes}});
 }
 function start(){
  if(cut?.kind==='intro'){startQueued=true;return;}
  for(const target of targets){target.state='idle';target.root.visible=false;}
  for(const arrow of [...arrows])recycle(arrow.mesh);
  Object.assign(stats,{score:0,streak:0,hits:0,shots:0,best_streak:0,bullseyes:0});
  phase='countdown';clock=0;shotAt=-1;running=true;wall=performance.now();aim.set=false;const d=defaultAim();aim.x=d.x;aim.y=d.y;lastHud='';hud();
 }
 function dispose(){
  if(disposed)return;disposed=true;running=false;if(fog?.isFogExp2)fog.density=fogDensity;
  layer.removeEventListener('pointerdown',down);layer.removeEventListener('pointermove',move);layer.removeEventListener('pointerup',up);layer.removeEventListener('pointercancel',up);
  document.removeEventListener('keydown',keydown);document.removeEventListener('keyup',keyup);reticle.remove();goal.remove();
  bow.removeFromParent();group.removeFromParent();if(bowRest)bowRest.visible=restVisible;delete layer.dataset.cutscene;
  for(const root of [bow,group])root.traverse(o=>o.geometry?.dispose());
  for(const material of [wood,dark,shaftMaterial,fletch,face,rim,string.material,pathMaterial])material.dispose();ringMap.dispose();
  rig.gesture('sides');
 }
 return {start,update,frame,dispose,finish,leave,drive,get intro(){return cut?.kind==='intro'?cut.duration-cut.time:0;},get phase(){return phase;},get stats(){return {...stats};},
  // For tests: aim at a world point, and hold the draw for a given power.
  qa:{targets,arrows,aimAt(point){const p=point.clone().project(camera);aim.x=(p.x+1)*width/2;aim.y=(1-p.y)*height/2;aim.set=true;},draw(power){input.mode='hold';input.draw=true;input.power=power;},get power(){return input.draw?input.power:0;},landing,release:shoot,skip(seconds){clock+=seconds;},freeze(value){frozen=value;wall=performance.now();},step(seconds,dt=1/60){for(let left=seconds;left>1e-9&&!disposed;left-=dt)advance(Math.min(dt,left));}}};
}
