import * as T from '../vendor/three.module.min.js';
import {ARCHERY} from './home-forest.js';

// Forest archery: the robot stands still on the range with a bow and shoots
// at targets that pop up behind bushes, slide behind the hedge or peek out
// from behind trunks. Mouse: aim with the pointer, hold to draw, release to
// shoot. Keyboard: arrows aim, hold and release Space. Touch: drag back from
// anywhere like a slingshot and let go. Arrows fly with gravity.
export const ROUND_SECONDS=60;
const COUNTDOWN=3,GRAVITY=9.8,RADIUS=.5,MIN_POWER=.15,RELOAD=.3,UP=new T.Vector3(0,1,0),FORWARD=new T.Vector3(0,0,1);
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

export function createArcheryGame({world,camera,rig,groundHeight,layer,reduced=()=>false,sound=()=>{},onHud=()=>{},onHit=()=>{},onEnd=()=>{}}){
 const group=new T.Group();group.name='archery-game';world.add(group);
 // Thinner fog while playing, so far targets stay readable.
 const fog=world.fog,fogDensity=fog?.density;if(fog?.isFogExp2)fog.density=Math.min(fogDensity,.03);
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

 const ringMap=targetTexture(),face=new T.MeshStandardMaterial({map:ringMap,roughness:.8}),rim=new T.MeshStandardMaterial({color:'#c8b48a',roughness:.9});
 const discGeometry=new T.CylinderGeometry(RADIUS,RADIUS,.07,24);discGeometry.rotateX(Math.PI/2);
 const targets=[],arrows=[];
 function makeTarget(){
  const root=new T.Group(),disc=new T.Mesh(discGeometry,[rim,face,rim]),post=new T.Mesh(new T.BoxGeometry(.06,1.6,.05),dark);
  post.position.set(0,-.8-RADIUS*.7,-.05);root.add(disc,post);root.visible=false;group.add(root);
  return {root,disc,state:'idle'};
 }
 for(let i=0;i<5;i++)targets.push(makeTarget());

 // Screen aim in CSS pixels; the world point it names on a plane 10 m out.
 let width=1,height=1,running=false,phase='countdown',clock=0,shotAt=-1,spawnIn=1,disposed=false;
 const aim={x:0,y:0},input={draw:false,power:0,mode:null,anchor:null,keys:new Set()},stats={score:0,streak:0,hits:0,shots:0,best_streak:0,bullseyes:0};
 const ray=new T.Raycaster(),plane=new T.Plane(),aimPoint=new T.Vector3(),ndc=new T.Vector2();
 let yaw=baseYaw,pitch=0;
 const reticle=document.createElement('div');reticle.className='archery-reticle';reticle.setAttribute('aria-hidden','true');layer.append(reticle);
 function defaultAim(){const p=stand.clone().addScaledVector(baseDir,10);p.y+=1.3;p.project(camera);return {x:(p.x+1)*width/2,y:(1-p.y)*height/2};}
 function frame(w,h){
  width=w;height=h;camera.clearViewOffset();camera.aspect=w/h;
  // About 70 degrees across, whatever the screen shape.
  camera.fov=T.MathUtils.clamp(T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(35))/camera.aspect)),38,72);
  const side=new T.Vector3(-baseDir.z,0,baseDir.x);
  // Over the left shoulder, on the bow's side, so the bow and the draw show.
  // Narrow (portrait) screens move the camera farther back and higher so the robot fits.
  const wide=Math.min(1,camera.aspect/1.4);
  camera.position.copy(stand).addScaledVector(baseDir,-3.4-1.8*(1-wide)).addScaledVector(side,-.75-wide);camera.position.y+=2.45+.6*(1-wide);
  camera.lookAt(stand.clone().addScaledVector(baseDir,11).addScaledVector(side,.6-wide).setY(stand.y+.75));camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  if(!input.mode||input.mode==='hold'&&!input.draw){const d=defaultAim();if(!aim.set){aim.x=d.x;aim.y=d.y;}}
 }
 // Turn from the range's direction toward a heading, the short way round
 // (headings near ±π wrap), limited to what the stand allows.
 function turn(heading){return T.MathUtils.clamp(T.MathUtils.euclideanModulo(heading-baseYaw+Math.PI,2*Math.PI)-Math.PI,-.6,.6);}
 function worldAim(){
  // The reticle names a point on a target under it, else on a plane 7 m out
  // (about where targets stand): the arrow is sent there, not along the ray.
  ndc.set(aim.x/width*2-1,1-aim.y/height*2);ray.setFromCamera(ndc,camera);
  const [hit]=ray.intersectObjects(targets.filter(t=>t.state==='up'||t.state==='rise').map(t=>t.disc),false);
  plane.setFromNormalAndCoplanarPoint(baseDir,stand.clone().addScaledVector(baseDir,7));
  if(hit)aimPoint.copy(hit.point);else if(!ray.ray.intersectPlane(plane,aimPoint))aimPoint.copy(stand).addScaledVector(baseDir,7);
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
  const {tree,y}=pick,back=toStand(tree.x,tree.z).negate(),side=new T.Vector3(-back.z,0,back.x).multiplyScalar(Math.random()<.5?.8:-.8);
  const from=new T.Vector3(tree.x,tree.y+y,tree.z).addScaledVector(back,.45);return {key:pick,from,to:from.clone().add(side)};
 }
 function spawn(progress){
  const active=targets.filter(t=>t.state!=='idle').length,limit=progress<.3?2:progress<.7?3:4;if(active>=limit)return;
  const roll=Math.random(),kind=roll<.5-progress*.15?'pop':roll<.78?'move':'peek';
  const target=targets.find(t=>t.state==='idle'),place=spot(kind);if(!target||!place)return;
  Object.assign(target,place,{kind,state:'rise',age:0,stay:(kind==='move'?2.6:2.3)-progress*.8,hit:false,fall:0});
  target.root.position.copy(place.from);target.root.position.y-=1.7;target.root.rotation.set(0,0,0);target.root.visible=true;
  for(const child of [...target.root.children])if(child.userData.stuck)recycle(child);
  sound('targetUp');
 }
 function faceStand(target){target.root.rotation.y=Math.atan2(stand.x-target.root.position.x,stand.z-target.root.position.z);}
 function moveTargets(dt){
  for(const target of targets){
   if(target.state==='idle')continue;target.age+=dt;const p=target.root.position;
   if(target.state==='rise'){
    const k=Math.min(1,target.age/.32),back=1.70158,e=1+(back+1)*Math.pow(k-1,3)+back*Math.pow(k-1,2);
    p.copy(target.from);p.y+=-1.7*(1-e);if(k>=1){target.state='up';target.age=0;}
   }else if(target.state==='up'){
    if(target.to){const k=Math.min(1,target.age/(target.kind==='peek'?.35:target.stay)),e=k*k*(3-2*k);p.lerpVectors(target.from,target.to,e);}
    if(target.age>target.stay+(target.kind==='peek'?.6:0)){target.state='drop';target.age=0;target.base=p.y;}
   }else if(target.state==='drop'||target.state==='hit'){
    const k=Math.min(1,target.age/(target.state==='hit'?.55:.28));
    if(target.state==='hit')target.disc.rotation.x=-1.3*Math.min(1,target.age/.18);
    p.y=target.base-1.8*k*k;if(k>=1){target.state='idle';target.root.visible=false;target.disc.rotation.x=0;}
   }
   faceStand(target);
  }
 }

 function shoot(){
  const power=input.power;input.power=0;input.draw=false;
  if(phase!=='play'||power<MIN_POWER||clock-shotAt<RELOAD)return;
  shotAt=clock;stats.shots++;worldAim();
  // A full enough draw lands on the reticle: the launch angle allows for
  // gravity. Too weak a draw cannot reach it and falls short.
  const arrow=arrowMesh(),speed=13+25*power;nocked.getWorldPosition(arrow.position);
  const d=aimPoint.clone().sub(arrow.position),reach=Math.hypot(d.x,d.z),square=speed**4-GRAVITY*(GRAVITY*reach*reach+2*d.y*speed*speed);
  const angle=square>=0?Math.atan((speed*speed-Math.sqrt(square))/(GRAVITY*reach)):pitch,heading=baseYaw+turn(Math.atan2(d.x,d.z));
  const dir=new T.Vector3(Math.sin(heading)*Math.cos(angle),Math.sin(angle),Math.cos(heading)*Math.cos(angle));
  arrow.quaternion.setFromUnitVectors(FORWARD,dir);group.add(arrow);
  arrows.push({mesh:arrow,velocity:dir.multiplyScalar(speed),age:0,live:true});
  while(arrows.length>14)recycle(arrows[0].mesh);
  nocked.visible=false;sound('release',{power});hud();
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
 function poseRobot(){
  rig.root.position.x=stand.x;rig.root.position.z=stand.z;rig.root.rotation.y=yaw;
  bowTurn.set(-pitch,0,0);bow.rotation.copy(bowTurn);
  const pull=input.power;
  stringGeometry.attributes.position.setZ(1,-pull*.45);stringGeometry.attributes.position.needsUpdate=true;
  nocked.position.z=-pull*.45;nocked.visible=phase==='play'&&clock-shotAt>=RELOAD||phase==='countdown';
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
 function down(event){
  if(event.button!==0||!running)return;event.preventDefault();try{layer.setPointerCapture(event.pointerId);}catch{}
  const point=local(event);input.mode=event.pointerType==='touch'?'sling':'hold';input.draw=true;input.power=0;
  if(input.mode==='sling')input.anchor={...point,aim:{...aim}};else{aim.x=point.x;aim.y=point.y;aim.set=true;}
  if(phase==='play')sound('draw');
 }
 function move(event){
  if(!running)return;const point=local(event);
  if(input.mode==='sling'&&input.anchor&&input.draw){
   const dx=input.anchor.x-point.x,dy=input.anchor.y-point.y,reach=Math.min(width,height)*.24;
   input.power=Math.min(1,Math.hypot(dx,dy)/reach);aim.x=T.MathUtils.clamp(input.anchor.aim.x+dx*1.6,0,width);aim.y=T.MathUtils.clamp(input.anchor.aim.y+dy*1.6,0,height);aim.set=true;
  }else if(event.pointerType!=='touch'){aim.x=point.x;aim.y=point.y;aim.set=true;}
 }
 function up(event){if(!input.draw)return;if(event.type==='pointerup')shoot();else{input.draw=false;input.power=0;}input.anchor=null;}
 const AIM_KEYS={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1],a:[-1,0],d:[1,0],w:[0,-1],s:[0,1]};
 function keydown(event){
  if(!running||event.target.closest?.('input,textarea,dialog'))return;
  const key=event.key.length===1?event.key.toLowerCase():event.key;
  if(AIM_KEYS[key]){event.preventDefault();input.keys.add(key);}
  if(event.code==='Space'){event.preventDefault();if(!event.repeat&&!input.draw){input.mode='hold';input.draw=true;input.power=0;if(phase==='play')sound('draw');}}
 }
 function keyup(event){
  const key=event.key.length===1?event.key.toLowerCase():event.key;input.keys.delete(key);
  if(event.code==='Space'&&input.draw&&input.mode==='hold'){event.preventDefault();shoot();}
 }
 layer.addEventListener('pointerdown',down);layer.addEventListener('pointermove',move);layer.addEventListener('pointerup',up);layer.addEventListener('pointercancel',up);
 document.addEventListener('keydown',keydown);document.addEventListener('keyup',keyup);

 // The round runs on the wall clock, even when frames are slow.
 // Tests can freeze it and step the round by hand, so a slow machine cannot
 // change what happens between two checks.
 let wall=performance.now(),frozen=false;
 function update(){
  if(disposed)return;
  const now=performance.now(),dt=frozen?0:Math.min(.25,(now-wall)/1000);wall=now;
  advance(dt);
  reticle.style.translate=`${aim.x}px ${aim.y}px`;reticle.style.setProperty('--power',input.power.toFixed(3));reticle.dataset.drawing=String(input.draw);
 }
 function advance(dt){
  if(running){
   clock+=dt;
   for(const key of input.keys){const [x,y]=AIM_KEYS[key];aim.x=T.MathUtils.clamp(aim.x+x*dt*Math.min(width,height)*.55,0,width);aim.y=T.MathUtils.clamp(aim.y+y*dt*Math.min(width,height)*.55,0,height);aim.set=true;}
   if(input.draw&&input.mode==='hold')input.power=Math.min(1,input.power+dt/.75);
   if(phase==='countdown'&&clock>=COUNTDOWN){phase='play';clock=0;spawnIn=.4;sound('start');}
   if(phase==='play'){
    const progress=clock/ROUND_SECONDS;spawnIn-=dt;if(spawnIn<=0){spawn(progress);spawnIn=1.15-.5*progress;}
    if(clock>=ROUND_SECONDS)finish();
   }
   hud();
  }
  worldAim();poseRobot();moveTargets(dt);flyArrows(dt);
 }
 function finish(){
  if(phase==='over')return;phase='over';running=false;input.draw=false;input.power=0;hud();
  onEnd({score:stats.score,detail:{hits:stats.hits,shots:stats.shots,best_streak:stats.best_streak,bullseyes:stats.bullseyes}});
 }
 function start(){
  for(const target of targets){target.state='idle';target.root.visible=false;}
  for(const arrow of [...arrows])recycle(arrow.mesh);
  Object.assign(stats,{score:0,streak:0,hits:0,shots:0,best_streak:0,bullseyes:0});
  phase='countdown';clock=0;shotAt=-1;running=true;wall=performance.now();aim.set=false;const d=defaultAim();aim.x=d.x;aim.y=d.y;lastHud='';hud();
 }
 function dispose(){
  if(disposed)return;disposed=true;running=false;if(fog?.isFogExp2)fog.density=fogDensity;
  layer.removeEventListener('pointerdown',down);layer.removeEventListener('pointermove',move);layer.removeEventListener('pointerup',up);layer.removeEventListener('pointercancel',up);
  document.removeEventListener('keydown',keydown);document.removeEventListener('keyup',keyup);reticle.remove();
  bow.removeFromParent();group.removeFromParent();
  for(const root of [bow,group])root.traverse(o=>o.geometry?.dispose());
  for(const material of [wood,dark,shaftMaterial,fletch,face,rim,string.material])material.dispose();ringMap.dispose();
  rig.gesture('sides');
 }
 return {start,update,frame,dispose,finish,get phase(){return phase;},get stats(){return {...stats};},
  // For tests: aim at a world point, and hold the draw for a given power.
  qa:{targets,arrows,aimAt(point){const p=point.clone().project(camera);aim.x=(p.x+1)*width/2;aim.y=(1-p.y)*height/2;aim.set=true;},draw(power){input.mode='hold';input.draw=true;input.power=power;},release:shoot,skip(seconds){clock+=seconds;},freeze(value){frozen=value;wall=performance.now();},step(seconds,dt=1/60){for(let left=seconds;left>1e-9&&!disposed;left-=dt)advance(Math.min(dt,left));}}};
}
