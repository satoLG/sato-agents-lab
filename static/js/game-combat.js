import * as T from '../vendor/three.module.min.js';
import {createCompanionBot,poseCompanion} from './companion-bot.js';
import {COMBAT} from './home-laboratory.js';
import {t} from './i18n.js';
import {applyTrack,beat,glide,smooth,snapshot,viewFrom} from './game-cutscene.js';

// Lab combat test: the robot's right arm turns into a white sword and black
// test robots with red LED eyes come in waves, more and faster each time.
// Swings chain into a three-hit combo (the third spins all the way round),
// the dash slips through punches with afterimages, and every hit throws a
// robot about like a rag doll. Holding the attack charges a spin attack that
// hits everything around on release. Keyboard: WASD/arrows, J or click to
// attack (hold to charge), Shift or K to dash. Touch: drag on the left to
// move; the attack pad on the right is a stick that aims the strike, and
// holding it charges the spin.
const COUNTDOWN=3,MAX_HP=100,ORBIT=.76,DOWN=new T.Vector3(0,-1,0);
// The ball floats with its centre at hips (.54) + spine (.66). Tumbles pivot
// on that centre, and a fallen robot rests with the ball on the floor.
const SPINE=.66,LYING=-SPINE;
function centrePivot(rig){rig.hips.position.y+=SPINE;rig.spine.position.y=0;}
const SPEED=4.6,DASH={speed:15,time:.2,cooldown:.55,guard:.28},HURT={guard:.7,stun:.42};
// The sword: the arm paddle stretched long and thin, held out on its orbit,
// with a hilt (guard, grip, pommel) where it leaves the body.
const SWORD={length:3.6,width:1.25,reach:1.82,range:2.3,hilt:.153};
// Holding the attack this long charges the spin; it sweeps all the way round.
const CHARGE=.8,SPIN={from:0,to:-Math.PI*2.3,time:.48,damage:3,finisher:true,spin:true};
// Each swing sweeps the blade across body angles (0 is straight ahead).
const SWINGS=[{from:1.9,to:-1.5,time:.24,damage:1},{from:-1.5,to:1.9,time:.24,damage:1},{from:2.2,to:2.2-Math.PI*2.1,time:.42,damage:2,finisher:true}];
const COMBO_WINDOW=.42,COMBO_KEEP=2.5;

// What a wave throws at the robot.
export function waveRules(wave){
 return {count:Math.min(24,2+wave+Math.floor(wave*wave/6)),alive:Math.min(8,3+Math.floor(wave/2)),spawnEvery:Math.max(.45,1.1-.06*wave),
  hp:Math.min(6,2+Math.floor(wave/2)),speed:Math.min(3.9,2+.18*wave),windup:Math.max(.36,.78-.04*wave),recover:Math.max(.32,.75-.04*wave),
  damage:Math.min(26,8+2*wave),attackers:Math.min(3,1+Math.floor(wave/3))};
}
export const killPoints=(wave,combo)=>Math.round(100*wave*(1+Math.min(combo,20)*.05));
export const clearBonus=(wave,flawless)=>250*wave*(flawless?2:1);

const wrap=angle=>T.MathUtils.euclideanModulo(angle+Math.PI,Math.PI*2)-Math.PI;
const damp=(rate,dt)=>1-Math.exp(-rate*dt);
// A bearing lies inside the arc the blade swept this frame, either way round.
function inSweep(bearing,from,to,slack=.22){
 const span=to-from;if(Math.abs(span)>=Math.PI*2)return true;
 const rel=T.MathUtils.euclideanModulo((bearing-from)*Math.sign(span||1),Math.PI*2);
 return rel<=Math.abs(span)+slack||rel>=Math.PI*2-slack;
}
// One arm placed directly in body space: the orbit direction, the long axis
// (its local -y) and how far out it sits. Overrides the idle arm motion.
const sideAxis=new T.Vector3(),axisTurn=new T.Quaternion();
function placeArm(arm,dir,axis,reach){
 arm.dir.copy(dir);arm.target.copy(dir);arm.axis.copy(axis);arm.reach=reach;
 arm.upper.quaternion.setFromUnitVectors(sideAxis.set(arm.side,0,0),dir);arm.lower.position.x=arm.side*ORBIT*reach;
 axisTurn.setFromUnitVectors(DOWN,axis);arm.lower.quaternion.copy(arm.upper.quaternion).invert().multiply(axisTurn);
}
const v3=(x,y,z)=>new T.Vector3(x,y,z).normalize();

export function createCombatGame({world,camera,rig,art,area,layer,entry=null,reduced=()=>false,sound=()=>{},onHud=()=>{},onHit=()=>{},onBanner=()=>{},onEnd=()=>{}}){
 const group=new T.Group();group.name='combat-game';world.add(group);
 const bounds={minX:area.minX+.7,maxX:area.maxX-.7,minZ:area.minZ+.7,maxZ:area.maxZ-.7},obstacles=area.obstacles.filter(o=>o.radius);
 function keepInside(p,radius=.6){
  p.x=T.MathUtils.clamp(p.x,bounds.minX,bounds.maxX);p.z=T.MathUtils.clamp(p.z,bounds.minZ,bounds.maxZ);
  for(const o of obstacles){const dx=p.x-o.x,dz=p.z-o.z,d=Math.hypot(dx,dz),min=o.radius+radius;if(d<min&&d>1e-4){p.x=o.x+dx/d*min;p.z=o.z+dz/d*min;}}
 }

 // ---- effects: blade trail, dash afterimages, sparks ----
 const TRAIL=18,trailPoints=[],trailGeometry=new T.BufferGeometry();
 trailGeometry.setAttribute('position',new T.BufferAttribute(new Float32Array(TRAIL*2*3),3).setUsage(T.DynamicDrawUsage));
 trailGeometry.setAttribute('alpha',new T.BufferAttribute(new Float32Array(TRAIL*2),1).setUsage(T.DynamicDrawUsage));
 const trailIndex=[];for(let i=0;i<TRAIL-1;i++){const a=i*2;trailIndex.push(a,a+1,a+2,a+1,a+3,a+2);}trailGeometry.setIndex(trailIndex);
 const trailMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{uColor:{value:new T.Color('#3fb6ff')}},
  vertexShader:'attribute float alpha;varying float vA;void main(){vA=alpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform vec3 uColor;varying float vA;void main(){gl_FragColor=vec4(mix(uColor,vec3(.85,.97,1.),vA*vA*.7)*vA,vA);}'});
 const trail=new T.Mesh(trailGeometry,trailMaterial);trail.name='sword-trail';trail.frustumCulled=false;trail.renderOrder=5;group.add(trail);
 const ballMesh=rig.spine.getObjectByName('companion-ball'),swordArm=rig.arms[1],guardArm=rig.arms[0];
 const ghosts=[];
 for(let i=0;i<10;i++){
  const material=new T.MeshBasicMaterial({color:'#4cc4ff',transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false});
  const ball=new T.Mesh(ballMesh.geometry,material),blade=new T.Mesh(swordArm.mesh.geometry,material);
  for(const m of [ball,blade]){m.matrixAutoUpdate=false;m.visible=false;m.renderOrder=4;group.add(m);}
  ghosts.push({ball,blade,material,age:1});
 }
 let ghostNext=0;
 // Charging, the blade glows through an additive copy of itself.
 const auraMaterial=new T.MeshBasicMaterial({color:'#8fe6ff',transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false});
 const aura=new T.Mesh(swordArm.mesh.geometry,auraMaterial);aura.name='sword-charge';aura.scale.set(1.18,1.04,1.18);aura.renderOrder=6;aura.visible=false;swordArm.mesh.add(aura);
 const metal=new T.MeshStandardMaterial({color:'#4a5562',metalness:.55,roughness:.35}),wrapMaterial=new T.MeshStandardMaterial({color:'#262b33',roughness:.8}),gemMaterial=new T.MeshBasicMaterial({color:'#3fb6ff'});
 const hilt=new T.Group();hilt.name='sword-hilt';swordArm.lower.add(hilt);
 const hiltParts=[[new T.BoxGeometry(.46,.075,.14),metal,0],[new T.CylinderGeometry(.045,.052,.26,8),wrapMaterial,.17],[new T.SphereGeometry(.068,10,8),metal,.32],[new T.OctahedronGeometry(.07),gemMaterial,0]];
 for(const [geometry,material,y] of hiltParts){const m=new T.Mesh(geometry,material);m.position.y=y;hilt.add(m);}
 hilt.children[3].scale.set(1,1,1.25);
 function afterimage(){
  const ghost=ghosts[ghostNext++%ghosts.length];rig.root.updateMatrixWorld(true);
  ghost.ball.matrix.copy(ballMesh.matrixWorld);ghost.blade.matrix.copy(swordArm.mesh.matrixWorld);ghost.blade.morphTargetInfluences[0]=swordArm.mesh.morphTargetInfluences[0];
  ghost.age=0;ghost.ball.visible=ghost.blade.visible=true;
 }
 const SPARKS=64,sparkGeometry=new T.BufferGeometry(),sparkPosition=new Float32Array(SPARKS*3).fill(-100),sparkColor=new Float32Array(SPARKS*3),sparks=[];
 sparkGeometry.setAttribute('position',new T.BufferAttribute(sparkPosition,3).setUsage(T.DynamicDrawUsage));sparkGeometry.setAttribute('color',new T.BufferAttribute(sparkColor,3).setUsage(T.DynamicDrawUsage));
 const sparkMaterial=new T.PointsMaterial({size:.13,vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 const sparkPoints=new T.Points(sparkGeometry,sparkMaterial);sparkPoints.frustumCulled=false;sparkPoints.name='combat-sparks';group.add(sparkPoints);
 for(let i=0;i<SPARKS;i++)sparks.push({life:0,velocity:new T.Vector3(),position:new T.Vector3()});
 let sparkNext=0;const tint=new T.Color();
 function burst(at,color,count=10,force=5){
  tint.set(color);
  for(let n=0;n<count;n++){
   const i=sparkNext++%SPARKS,s=sparks[i];s.life=.35+Math.random()*.3;s.position.copy(at);s.float=false;
   s.velocity.set(Math.random()*2-1,Math.random()*1.4-.2,Math.random()*2-1).normalize().multiplyScalar(force*(.4+Math.random()*.8));
   sparkColor.set([tint.r,tint.g,tint.b],i*3);
  }
  sparkGeometry.attributes.color.needsUpdate=true;
 }
 // Sparks drawn in from around a point, the way the blade gathers its light.
 function gather(at,color,count=4,radius=1.4,life=.45){
  tint.set(color);
  for(let n=0;n<count;n++){
   const i=sparkNext++%SPARKS,s=sparks[i],dir=new T.Vector3(Math.random()*2-1,Math.random()*1.6-.6,Math.random()*2-1).normalize(),r=radius*(.6+Math.random()*.4);
   s.life=life;s.float=true;s.position.copy(at).addScaledVector(dir,r);s.velocity.copy(dir).multiplyScalar(-r/life);
   sparkColor.set([tint.r,tint.g,tint.b],i*3);
  }
  sparkGeometry.attributes.color.needsUpdate=true;
 }

 // ---- enemies: black robots with red eyes, pooled ----
 const ringGeometry=new T.RingGeometry(.42,.62,32);ringGeometry.rotateX(-Math.PI/2);
 const enemies=[];
 function makeEnemy(){
  const bot=createCompanionBot(art,{reduced,shell:'#1d2024',led:'#ff2f2f'});bot.root.name='combat-enemy';bot.root.visible=false;group.add(bot.root);
  bot.setArms('both',{shape:0,reach:1.05});
  const ring=new T.Mesh(ringGeometry,new T.MeshBasicMaterial({color:'#ff3030',transparent:true,opacity:0,depthWrite:false}));ring.name='enemy-drop-mark';ring.position.y=.03;ring.visible=false;group.add(ring);
  return {rig:bot,ring,shell:bot.arms[0].mesh.material,state:'idle',pos:bot.root.position,vel:new T.Vector3(),yaw:0,hp:0,timer:0,token:false,cool:0,spin:new T.Vector3(),tilt:new T.Vector2(),flash:0,orbit:1,struck:false,hits:new Set()};
 }
 for(let i=0;i<8;i++)enemies.push(makeEnemy());
 const alive=e=>e.state==='chase'||e.state==='windup'||e.state==='punch'||e.state==='recover'||e.state==='stagger';

 // ---- state ----
 let width=1,height=1,running=false,phase=entry&&!reduced()?'intro':'countdown',cut=null,startQueued=false,introArm=null,introGlow=0,clock=0,time=0,disposed=false,freeze=0,shake=0,wave=0,waveState='intro',waveTimer=0,spawned=0,spawnIn=0,flawless=true,rules=waveRules(1),overAt=0,manual=false;
 const stats={score:0,kills:0,hits:0,best_combo:0};
 const player={pos:new T.Vector3(),vel:new T.Vector3(),yaw:Math.PI,hp:MAX_HP,swing:null,step:0,comboUntil:0,queued:false,dash:null,dashReady:0,guard:0,stun:0,dead:false,
  combo:0,comboAt:-9,tilt:new T.Vector2(),spin:new T.Vector2(),lean:new T.Vector2(),y:0,vy:0,ghostIn:0,charge:null};
 const input={keys:new Set(),stick:null,axis:new T.Vector2(),pad:null};
 const camTarget=new T.Vector3(),camPos=new T.Vector3();
 const controllable=()=>running&&phase==='play'&&!player.dead&&player.stun<=0;

 // ---- DOM bits: touch stick and the hurt flash ----
 const stick=document.createElement('div');stick.className='combat-stick';stick.hidden=true;stick.append(document.createElement('span'));stick.setAttribute('aria-hidden','true');
 const hurt=document.createElement('div');hurt.className='combat-hurt';hurt.setAttribute('aria-hidden','true');layer.append(stick,hurt);
 const attackButton=layer.querySelector('#combat-attack'),dashButton=layer.querySelector('#combat-dash'),padKnob=attackButton?.querySelector('.combat-aim-knob');

 function frame(w,h){
  width=w;height=h;camera.clearViewOffset();camera.aspect=w/h;
  // About 82 degrees across, whatever the screen shape.
  camera.fov=T.MathUtils.clamp(T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(41))/camera.aspect)),46,84);
  camera.updateProjectionMatrix();placeCamera(1,true);
  size.width=w;size.height=h;if(cut?.kind==='intro')cut.keys.at(-1)[1]=startView();
 }
 function placeCamera(dt,snap=false){
  camTarget.lerp(player.pos,snap?1:damp(7,dt));
  // High and behind, kept under the ceiling (5.4 m) and inside the near wall.
  const portrait=camera.aspect<1;camPos.set(camTarget.x,portrait?5.1:4.75,Math.min(camTarget.z+(portrait?5.9:6.4),bounds.maxZ+.4));
  camera.position.copy(camPos);
  if(shake>0&&!reduced()){camera.position.x+=(Math.random()*2-1)*shake*.35;camera.position.y+=(Math.random()*2-1)*shake*.25;}
  camera.lookAt(camTarget.x,.9,camTarget.z-(portrait?.6:1.3));camera.updateMatrixWorld(true);
 }

 // ---- player actions ----
 function moveInput(){
  const k=input.keys,x=input.axis.x+Number(k.has('d')||k.has('arrowright'))-Number(k.has('a')||k.has('arrowleft')),y=input.axis.y+Number(k.has('w')||k.has('arrowup'))-Number(k.has('s')||k.has('arrowdown'));
  const v=new T.Vector3(x,0,-y);if(v.lengthSq()>1)v.normalize();return v;
 }
 // The nearest robot in reach, preferring the way the player is heading.
 function lockOn(prefer,maxOff=Infinity){
  let best=null,score=Infinity;
  for(const e of enemies){
   if(!alive(e))continue;const dx=e.pos.x-player.pos.x,dz=e.pos.z-player.pos.z,d=Math.hypot(dx,dz);if(d>3.6)continue;
   const off=Math.abs(wrap(Math.atan2(dx,dz)-prefer)),s=d+off*1.2;if(off<=maxOff&&s<score){score=s;best=e;}
  }
  return best;
 }
 // aim: a bearing from the attack stick; the strike locks on only to a robot
 // near that bearing, else it goes where it was aimed.
 function attack(aim=null){
  if(!controllable())return;
  if(player.swing){if(player.swing.age/player.swing.time>.4){player.queued=true;player.queuedAim=aim;}return;}
  startSwing(aim);
 }
 function startSwing(aim=null){
  const step=clock<player.comboUntil?player.step:0,swing=SWINGS[step],heading=moveInput();
  const target=aim===null?lockOn(heading.lengthSq()>.01?Math.atan2(heading.x,heading.z):player.yaw):lockOn(aim,.75);
  if(target)player.yaw=Math.atan2(target.pos.x-player.pos.x,target.pos.z-player.pos.z);else if(aim!==null)player.yaw=aim;
  player.swing={...swing,step,age:0,angle:swing.from,hit:new Set()};player.step=(step+1)%SWINGS.length;player.queued=false;
  player.vel.x+=Math.sin(player.yaw)*(swing.finisher?2:3.2);player.vel.z+=Math.cos(player.yaw)*(swing.finisher?2:3.2);
  sound('swing',{pitch:1+step*.12});
 }
 // Charging starts with the press; a full charge released spins the blade.
 function charge(){if(!controllable())return;player.charge={age:0,full:false};}
 function release(){
  const c=player.charge;player.charge=null;
  if(c?.full&&controllable())spin();
 }
 function spin(){
  player.swing={...SPIN,step:0,age:0,angle:SPIN.from,hit:new Set()};player.step=0;player.queued=false;player.comboUntil=0;
  player.guard=Math.max(player.guard,.2);shake=Math.max(shake,.18);rig.face.mood('wide',.5);sound('swing',{pitch:.75});
  burst(player.pos.clone().setY(1.1),'#8fe6ff',18,6);
 }
 function dash(){
  if(!controllable()||clock<player.dashReady)return;
  const heading=moveInput(),dir=heading.lengthSq()>.01?heading.normalize():new T.Vector3(Math.sin(player.yaw),0,Math.cos(player.yaw));
  player.charge=null;player.dash={dir,age:0};player.yaw=Math.atan2(dir.x,dir.z);player.guard=Math.max(player.guard,DASH.guard);player.dashReady=clock+DASH.cooldown;
  player.swing=null;player.queued=false;player.ghostIn=0;rig.face.mood('wide',.35);sound('dash');
 }
 function hitPlayer(enemy){
  if(player.guard>0||player.dash||player.dead||phase!=='play')return false;
  player.hp=Math.max(0,player.hp-rules.damage);flawless=false;player.combo=0;
  const away=new T.Vector3(player.pos.x-enemy.pos.x,0,player.pos.z-enemy.pos.z).normalize();
  player.charge=null;player.vel.copy(away).multiplyScalar(7.5);player.vy=3.2;player.stun=HURT.stun;player.guard=HURT.guard;player.swing=null;player.queued=false;
  // Rag doll: tumble away from the punch, then right itself.
  player.spin.set(away.z*9,-away.x*9);rig.face.mood('ouch',.7);
  hurt.dataset.on='false';void hurt.offsetWidth;hurt.dataset.on='true';shake=Math.max(shake,.45);freeze=reduced()?0:.06;
  burst(player.pos.clone().setY(1.25),'#ff4a3a',12,4);sound('punch');
  if(player.hp<=0){player.dead=true;player.vel.multiplyScalar(1.3);player.vy=6;player.spin.multiplyScalar(1.6);overAt=clock+1.9;rig.face.mood('ouch',9);onBanner(t('Fim do teste'),1.9);}
  hud();return true;
 }
 function hitEnemy(enemy,swing){
  enemy.hp-=swing.damage;stats.hits++;
  if(clock-player.comboAt>COMBO_KEEP)player.combo=0;player.combo++;player.comboAt=clock;stats.best_combo=Math.max(stats.best_combo,player.combo);
  const away=new T.Vector3(enemy.pos.x-player.pos.x,0,enemy.pos.z-player.pos.z).normalize();
  const at=enemy.pos.clone().addScaledVector(away,-.35);at.y=1.25;burst(at,'#7fd8ff',swing.finisher?16:10,swing.finisher?7:5);
  enemy.flash=1;enemy.token=false;freeze=reduced()?0:swing.finisher?.09:.05;shake=Math.max(shake,swing.finisher?.25:.12);
  if(enemy.hp<=0){kill(enemy,away);return;}
  enemy.state='stagger';enemy.timer=swing.finisher?.6:.38;enemy.vel.copy(away).multiplyScalar(swing.finisher?7:3.8);
  enemy.spin.set(away.z*(swing.finisher?7:4),-away.x*(swing.finisher?7:4));enemy.rig.face.mood('ouch',.4);sound('slash',{pitch:1+Math.random()*.15});
 }
 function kill(enemy,away){
  stats.kills++;const points=killPoints(wave,player.combo);stats.score+=points;
  enemy.state='dead';enemy.timer=2.3;enemy.token=false;enemy.vel.copy(away).multiplyScalar(6.5);enemy.vy=5.5;
  enemy.spin.set(away.z*11+(Math.random()-.5)*4,-away.x*11+(Math.random()-.5)*4);enemy.rig.face.mood('ouch',9);
  enemy.rig.setArms('both',{spot:[Math.random()*2-1,Math.random(),Math.random()*2-1],shape:0,reach:1.4});
  sound('enemyDown',{pitch:.9+Math.random()*.2});
  const p=enemy.pos.clone().setY(1.9).project(camera);onHit({points,x:(p.x+1)*width/2,y:(1-p.y)*height/2});hud();
 }

 // ---- waves ----
 function nextWave(){
  wave++;rules=waveRules(wave);spawned=0;spawnIn=.6;flawless=true;waveState='intro';waveTimer=1.3;
  onBanner(t('Onda {n}').replace('{n}',wave),1.3);sound('wave');hud();
 }
 function spawnPoint(){
  const p=new T.Vector3();
  for(let i=0;i<30;i++){
   // The chamber is wide for a small robot: they come down within sight of it.
   const near=(at,from,to)=>T.MathUtils.lerp(Math.max(from,at-8),Math.min(to,at+8),Math.random());
   p.set(near(player.pos.x,bounds.minX+.6,bounds.maxX-.6),0,near(player.pos.z,bounds.minZ+.6,bounds.maxZ-.6));
   if(p.distanceTo(player.pos)<4.5)continue;if(obstacles.some(o=>Math.hypot(p.x-o.x,p.z-o.z)<o.radius+1))continue;
   if(enemies.some(e=>e.state!=='idle'&&e.pos.distanceTo(p)<1.5))continue;return p;
  }
  return p;
 }
 function spawn(at=spawnPoint(),{warn=.75}={}){
  const enemy=enemies.find(e=>e.state==='idle');if(!enemy)return null;
  enemy.pos.copy(at);enemy.vel.set(0,0,0);enemy.vy=0;enemy.hp=rules.hp;enemy.token=false;enemy.cool=.4+Math.random()*.6;enemy.orbit=Math.random()<.5?-1:1;enemy.flash=0;
  enemy.spin.set(0,0);enemy.tilt.set(0,0);enemy.rig.root.scale.setScalar(1);enemy.rig.hips.rotation.set(0,0,0);enemy.rig.spine.position.y=0;enemy.rig.setArms('both',{shape:0,reach:1.05});enemy.rig.face.mood('normal');enemy.rig.face.reset();
  enemy.yaw=Math.atan2(player.pos.x-at.x,player.pos.z-at.z);
  enemy.ring.position.set(at.x,.03,at.z);enemy.ring.visible=true;enemy.state='warn';enemy.timer=warn;enemy.rig.root.visible=false;return enemy;
 }

 // ---- per frame ----
 function updateWaves(dt){
  if(phase!=='play'||player.dead)return;
  if(waveState==='intro'){waveTimer-=dt;if(waveTimer<=0)waveState='fight';return;}
  if(waveState==='fight'){
   if(manual)return;
   const active=enemies.filter(e=>e.state!=='idle').length;spawnIn-=dt;
   if(spawned<rules.count&&active<rules.alive&&spawnIn<=0){if(spawn())spawned++;spawnIn=rules.spawnEvery;}
   if(spawned>=rules.count&&!enemies.some(e=>e.state!=='idle'&&e.state!=='dead')){
    const bonus=clearBonus(wave,flawless);stats.score+=bonus;player.hp=Math.min(MAX_HP,player.hp+20);waveState='clear';waveTimer=2.4;
    onBanner(t('Onda {n} concluída').replace('{n}',wave),2);onHit({points:bonus,x:width/2,y:height*.36,bullseye:flawless});hud();
   }
   return;
  }
  if(waveState==='clear'){waveTimer-=dt;if(waveTimer<=0)nextWave();}
 }
 function updatePlayer(dt){
  const p=player;p.guard=Math.max(0,p.guard-dt);p.stun=Math.max(0,p.stun-dt);
  if(clock-p.comboAt>COMBO_KEEP&&p.combo){p.combo=0;hud();}
  const heading=moveInput();
  if(p.dash){
   p.dash.age+=dt;p.vel.copy(p.dash.dir).multiplyScalar(DASH.speed);p.ghostIn-=dt;if(p.ghostIn<=0){afterimage();p.ghostIn=reduced()?.08:.03;}
   if(p.dash.age>=DASH.time){p.dash=null;p.vel.multiplyScalar(.25);}
  }else if(controllable()){
   const top=SPEED*(p.swing?.3:p.charge?.55:1);p.vel.x+=(heading.x*top-p.vel.x)*damp(p.swing?6:14,dt);p.vel.z+=(heading.z*top-p.vel.z)*damp(p.swing?6:14,dt);
   const aimed=input.pad?.aim??null;
   if(!p.swing&&aimed!==null)p.yaw+=wrap(aimed-p.yaw)*damp(18,dt);
   else if(!p.swing&&heading.lengthSq()>.01){const goal=Math.atan2(heading.x,heading.z);p.yaw+=wrap(goal-p.yaw)*damp(16,dt);}
  }else{p.vel.x*=Math.exp(-dt*(p.dead?2.2:3.5));p.vel.z*=Math.exp(-dt*(p.dead?2.2:3.5));}
  p.pos.addScaledVector(p.vel,dt);p.pos.y=0;keepInside(p.pos);
  // Hops and tumbles after a hit; lying still once fallen.
  const floor=p.dead?LYING:0;p.vy-=20*dt;p.y=Math.max(floor,p.y+p.vy*dt);if(p.y===floor&&p.vy<0)p.vy=Math.abs(p.vy)>2?-p.vy*.3:0;
  if(p.dead||p.stun>0){p.tilt.x+=p.spin.x*dt;p.tilt.y+=p.spin.y*dt;p.spin.multiplyScalar(Math.exp(-dt*(p.dead?1.6:4)));if(p.dead&&p.y===floor){p.tilt.x=T.MathUtils.lerp(p.tilt.x,Math.round(p.tilt.x/(Math.PI/2))*Math.PI/2,damp(6,dt));}}
  else{p.tilt.x=wrap(p.tilt.x)*Math.exp(-dt*10);p.tilt.y=wrap(p.tilt.y)*Math.exp(-dt*10);}
  if(p.charge){
   if(!controllable())p.charge=null;
   else{p.charge.age+=dt;if(!p.charge.full&&p.charge.age>=CHARGE){p.charge.full=true;sound('charge',{pitch:1.5});burst(p.pos.clone().setY(1.2),'#8fe6ff',8,2.5);}}
  }
  // The swing in progress, and what the blade crossed since the last frame.
  if(p.swing){
   const s=p.swing;s.age+=dt;const k=Math.min(1,s.age/s.time),eased=1-Math.pow(1-k,2.2),before=s.angle;s.angle=s.from+(s.to-s.from)*eased;
   for(const e of enemies){
    if(!alive(e)||s.hit.has(e))continue;const dx=e.pos.x-p.pos.x,dz=e.pos.z-p.pos.z,d=Math.hypot(dx,dz);
    if(d<SWORD.range+(s.spin?1:.5)&&inSweep(Math.atan2(dx,dz),p.yaw+before,p.yaw+s.angle)){s.hit.add(e);hitEnemy(e,s);}
   }
   if(k>=1){p.swing=null;p.comboUntil=s.spin?0:clock+COMBO_WINDOW;if(p.queued)startSwing(p.queuedAim??null);}
  }
  // Lean into the run.
  const local=new T.Vector3(p.vel.x,0,p.vel.z).applyAxisAngle(new T.Vector3(0,1,0),-p.yaw),lean=reduced()?0:.035;
  p.lean.x+=(local.z*lean-p.lean.x)*damp(8,dt);p.lean.y+=(-local.x*lean-p.lean.y)*damp(8,dt);
 }
 const bodyFront=new T.Vector3(),toPlayer=new T.Vector3();
 function updateEnemies(dt){
  const attackers=enemies.filter(e=>e.token).length;
  for(const e of enemies){
   if(e.state==='idle')continue;
   if(e.state==='warn'){
    e.timer-=dt;e.ring.material.opacity=.35+.45*Math.abs(Math.sin(e.timer*14));
    if(e.timer<=0){e.state='drop';e.pos.y=4.4;e.vy=0;e.rig.root.visible=true;}
    continue;
   }
   if(e.state==='drop'){
    e.vy-=24*dt;e.pos.y+=e.vy*dt;e.ring.material.opacity=Math.max(0,e.ring.material.opacity-dt*2);
    if(e.pos.y<=0){e.pos.y=0;e.vy=0;e.state='chase';e.ring.visible=false;sound('land',{pitch:.9+Math.random()*.2});shake=Math.max(shake,.08);burst(e.pos.clone().setY(.1),'#ff6a4a',6,3);}
    poseEnemy(e,dt);continue;
   }
   if(e.state==='dead'){
    e.timer-=dt;e.vy-=20*dt;e.pos.addScaledVector(e.vel,dt);e.pos.y=Math.max(LYING,e.pos.y+e.vy*dt);
    if(e.pos.y===LYING&&e.vy<0){e.vy=Math.abs(e.vy)>1.5?-e.vy*.38:0;e.vel.multiplyScalar(.6);e.spin.multiplyScalar(.6);}
    e.vel.multiplyScalar(Math.exp(-dt*1.2));keepInside(e.pos,.45);
    e.rig.hips.rotation.x+=e.spin.x*dt;e.rig.hips.rotation.z+=e.spin.y*dt;
    const visor=e.rig.visor.material.uniforms.uPower;visor.value=Math.max(0,visor.value-dt*.9);
    if(e.timer<.4)e.rig.root.scale.setScalar(Math.max(.001,e.timer/.4));
    if(e.timer<=0){burst(e.pos.clone().setY(.6),'#ff3b30',8,3);e.state='idle';e.rig.root.visible=false;}
    e.flash=Math.max(0,e.flash-dt*5);e.shell.emissive.setScalar(e.flash*.5);
    continue;
   }
   toPlayer.set(player.pos.x-e.pos.x,0,player.pos.z-e.pos.z);const d=toPlayer.length();toPlayer.normalize();
   const facing=Math.atan2(toPlayer.x,toPlayer.z);e.cool-=dt;
   if(e.state==='chase'){
    if(!e.token&&d<2&&e.cool<=0&&attackers<rules.attackers&&!player.dead){e.token=true;e.state='windup';e.timer=rules.windup;e.rig.face.mood('wide',rules.windup+.2);sound('charge',{pitch:.9+Math.random()*.2});}
    else{
     // Close in, or wait in a ring around the player for a turn to strike.
     const ring=player.dead?3.2:attackers>=rules.attackers?2.7:1.25,speed=rules.speed*(d>ring+.4?1:.55);
     const goal=toPlayer.clone().multiplyScalar(T.MathUtils.clamp((d-ring)*1.8,-1,1)*speed);
     goal.addScaledVector(new T.Vector3(-toPlayer.z,0,toPlayer.x),e.orbit*speed*(d<ring+.8?.55:0));
     e.vel.x+=(goal.x-e.vel.x)*damp(5,dt);e.vel.z+=(goal.z-e.vel.z)*damp(5,dt);
    }
    e.yaw+=wrap(facing-e.yaw)*damp(8,dt);
   }else if(e.state==='windup'){
    e.vel.multiplyScalar(Math.exp(-dt*8));e.yaw+=wrap(facing-e.yaw)*damp(12,dt);e.timer-=dt;
    if(e.timer<=0){e.state='punch';e.timer=.16;e.struck=false;bodyFront.set(Math.sin(e.yaw),0,Math.cos(e.yaw));e.vel.copy(bodyFront).multiplyScalar(7.5);}
   }else if(e.state==='punch'){
    e.timer-=dt;bodyFront.set(Math.sin(e.yaw),0,Math.cos(e.yaw));
    if(!e.struck&&d<1.8&&Math.abs(wrap(facing-e.yaw))<.85){e.struck=true;hitPlayer(e);}
    if(e.timer<=0){e.state='recover';e.timer=rules.recover;}
   }else if(e.state==='recover'){
    e.vel.multiplyScalar(Math.exp(-dt*7));e.timer-=dt;if(e.timer<=0){e.state='chase';e.token=false;e.cool=.5+Math.random()*.9;}
   }else if(e.state==='stagger'){
    e.vel.multiplyScalar(Math.exp(-dt*5));e.timer-=dt;e.tilt.x+=e.spin.x*dt;e.tilt.y+=e.spin.y*dt;e.spin.multiplyScalar(Math.exp(-dt*6));
    if(e.timer<=0){e.state='chase';e.cool=.3+Math.random()*.5;}
   }
   if(e.state!=='stagger'){e.tilt.x=wrap(e.tilt.x)*Math.exp(-dt*9);e.tilt.y=wrap(e.tilt.y)*Math.exp(-dt*9);}
   e.pos.addScaledVector(e.vel,dt);
   // Robots keep apart from each other and from the player's body.
   for(const o of enemies){if(o===e||!alive(o))continue;const dx=e.pos.x-o.pos.x,dz=e.pos.z-o.pos.z,dd=Math.hypot(dx,dz);if(dd<1.15&&dd>1e-4){const push=(1.15-dd)*.5;e.pos.x+=dx/dd*push;e.pos.z+=dz/dd*push;}}
   if(!player.dash&&d<1.05&&d>1e-4){e.pos.x-=toPlayer.x*(1.05-d);e.pos.z-=toPlayer.z*(1.05-d);}
   keepInside(e.pos,.55);e.flash=Math.max(0,e.flash-dt*5);e.shell.emissive.setScalar(e.flash*.5);
   poseEnemy(e,dt);
  }
 }
 const armDir=new T.Vector3(),armAxis=new T.Vector3();
 function poseEnemy(e,dt){
  const r=e.rig,speed=Math.hypot(e.vel.x,e.vel.z),travel=Math.atan2(e.vel.x,e.vel.z)-e.yaw;
  poseCompanion(r,reduced()?0:time+e.orbit,dt,{speed,travelAngle:travel,reduced:reduced()});
  r.root.rotation.set(0,e.yaw,0);r.hips.rotation.set(e.tilt.x,0,e.tilt.y);centrePivot(r);
  // Fists up; the right one draws back on the windup and drives forward.
  const [left,right]=r.arms;placeArm(left,armDir.set(-.75,.05,.66).normalize(),armAxis.copy(armDir),1);
  if(e.state==='windup'){const k=1-Math.max(0,e.timer)/rules.windup;placeArm(right,armDir.set(.8,.15,.6-1.3*k).normalize(),armAxis.copy(armDir),1-.08*k);r.hips.rotation.x-=.25*k;}
  else if(e.state==='punch'){const k=1-Math.max(0,e.timer)/.16;placeArm(right,armDir.set(.22,.05,1).normalize(),armAxis.copy(armDir),1+1.4*Math.min(1,k*1.6));r.hips.rotation.x+=.3;}
  else placeArm(right,armDir.set(.75,.05,.66).normalize(),armAxis.copy(armDir),1);
 }
 const swordDir=new T.Vector3(),swordAxis=new T.Vector3(),tip=new T.Vector3(),base=new T.Vector3();
 function posePlayer(dt){
  const p=player;
  rig.root.position.set(p.pos.x,p.y,p.pos.z);rig.root.rotation.set(0,p.yaw,0);
  rig.spine.rotation.x=p.lean.x;rig.spine.rotation.z=p.lean.y;rig.hips.rotation.set(p.tilt.x,0,p.tilt.y);centrePivot(rig);
  placeArm(guardArm,armDir.set(-.85,-.15,.5).normalize(),armAxis.set(-.3,-.6,.75).normalize(),1);
  if(p.swing)placeArm(swordArm,swordDir.set(Math.sin(p.swing.angle),-.05,Math.cos(p.swing.angle)).normalize(),swordAxis.copy(swordDir),SWORD.reach);
  else if(p.dead)placeArm(swordArm,swordDir.set(.9,-.4,.1).normalize(),swordAxis.set(.2,-1,.1).normalize(),1);
  else if(introArm)placeArm(swordArm,introArm.dir,introArm.axis,introArm.reach);
  else if(p.charge)placeArm(swordArm,swordDir.set(.75,.2,-.62).normalize(),swordAxis.set(.45,.25,-1).normalize(),1.75);
  else placeArm(swordArm,swordDir.set(.9,-.3,.3).normalize(),swordAxis.set(.3,.35,1).normalize(),1.85);
  // The hilt follows the blade's base as the arm stretches into it.
  const mesh=swordArm.mesh;hilt.visible=mesh.scale.y>2;hilt.position.copy(mesh.position);hilt.quaternion.copy(mesh.quaternion);hilt.translateY(SWORD.hilt*mesh.scale.y);
  aura.morphTargetInfluences[0]=mesh.morphTargetInfluences[0];
  const level=p.charge?(p.charge.full?.55+(reduced()?0:.25*Math.sin(time*22)):.35*p.charge.age/CHARGE):p.swing?.spin?.5:0;
  auraMaterial.opacity=Math.max(level,introGlow);aura.visible=Math.max(level,introGlow)>.01;gemMaterial.color.set(p.charge?.full||p.swing?.spin?'#e8fbff':'#3fb6ff');
  attackButton?.style.setProperty('--charge',p.charge?Math.min(1,p.charge.age/CHARGE).toFixed(3):'0');if(attackButton)attackButton.dataset.full=String(!!p.charge?.full);
  // The blade's edge leaves a short blue ribbon while it swings.
  rig.root.updateMatrixWorld(true);
  const recording=!!p.swing||!!p.dash;
  if(recording){swordArm.mesh.localToWorld(tip.set(0,-.2,0));swordArm.mesh.localToWorld(base.set(0,.08,0));trailPoints.unshift({tip:tip.clone(),base:base.clone(),age:0});}
  for(const point of trailPoints)point.age+=dt;
  while(trailPoints.length>TRAIL||trailPoints.length&&trailPoints.at(-1).age>.16)trailPoints.pop();
  const position=trailGeometry.attributes.position,alpha=trailGeometry.attributes.alpha;
  trailPoints.forEach((point,i)=>{const fade=Math.max(0,1-point.age/.16)*(1-i/TRAIL);position.setXYZ(i*2,point.tip.x,point.tip.y,point.tip.z);position.setXYZ(i*2+1,point.base.x,point.base.y,point.base.z);alpha.setX(i*2,fade);alpha.setX(i*2+1,fade*.15);});
  position.needsUpdate=alpha.needsUpdate=true;trailGeometry.setDrawRange(0,Math.max(0,trailPoints.length-1)*6);
 }
 function updateFx(dt){
  for(const ghost of ghosts){if(ghost.age>=1)continue;ghost.age+=dt/.3;ghost.material.opacity=Math.max(0,.45*(1-ghost.age));if(ghost.age>=1)ghost.ball.visible=ghost.blade.visible=false;}
  let moved=false;
  sparks.forEach((s,i)=>{if(s.life<=0)return;s.life-=dt;if(!s.float)s.velocity.y-=9*dt;s.position.addScaledVector(s.velocity,dt);if(s.life<=0)s.position.set(0,-100,0);sparkPosition.set([s.position.x,s.position.y,s.position.z],i*3);moved=true;});
  if(moved)sparkGeometry.attributes.position.needsUpdate=true;
  shake=Math.max(0,shake-dt*2.2);
 }

 let lastHud='';
 function hud(){
  const state={phase,score:stats.score,hp:player.hp,maxHp:MAX_HP,wave:Math.max(1,wave),combo:clock-player.comboAt>COMBO_KEEP?0:player.combo,countdown:phase==='countdown'?Math.ceil(COUNTDOWN-clock):0};
  const key=JSON.stringify(state);if(key!==lastHud){lastHud=key;onHud(state);}
 }

 // ---- input ----
 const MOVE_KEYS=['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'];
 const typing=event=>event.target.closest?.('input,textarea,dialog');
 function keydown(event){
  if(!running||typing(event))return;const key=event.key.toLowerCase();
  if(MOVE_KEYS.includes(key)){event.preventDefault();input.keys.add(key);}
  else if(key==='j'||event.code==='Space'){event.preventDefault();if(!event.repeat){attack();charge();}}
  else if(key==='k'||key==='shift'||key==='l'){event.preventDefault();if(!event.repeat)dash();}
 }
 function keyup(event){const key=event.key.toLowerCase();input.keys.delete(key);if(event.code==='Space')event.preventDefault();if(key==='j'||event.code==='Space')release();}
 function local(event){const r=layer.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};}
 function setStick(point){
  const dx=point.x-input.stick.x,dy=point.y-input.stick.y,length=Math.hypot(dx,dy),scale=Math.min(1,38/Math.max(1,length));
  input.axis.set(dx*scale/38,-dy*scale/38);stick.firstElementChild.style.transform=`translate(${dx*scale}px,${dy*scale}px)`;
 }
 function down(event){
  if(!running||event.target.closest('button'))return;event.preventDefault();
  if(event.pointerType==='mouse'){if(event.button===0){attack();charge();}else if(event.button===2)dash();return;}
  const point=local(event);
  if(point.x<width*.5&&!input.stick){try{layer.setPointerCapture(event.pointerId);}catch{}input.stick={id:event.pointerId,x:point.x,y:point.y};stick.style.left=`${point.x}px`;stick.style.top=`${point.y}px`;stick.hidden=false;setStick(point);}
  else attack();
 }
 function move(event){if(input.stick?.id===event.pointerId){event.preventDefault();setStick(local(event));}}
 function up(event){if(event.pointerType==='mouse'&&event.button===0)release();if(input.stick?.id===event.pointerId){input.stick=null;input.axis.set(0,0);stick.hidden=true;stick.firstElementChild.style.transform='';}}
 const menu=event=>event.preventDefault();
 const press=action=>event=>{event.preventDefault();event.stopPropagation();event.currentTarget.dataset.pressed='true';action();};
 const lift=event=>{event.currentTarget.dataset.pressed='false';};
 const onDash=press(dash);
 // The attack pad is a small stick: drag to aim, let go to strike that way;
 // held until it is charged, letting go spins the blade instead.
 function padPoint(event){
  const pad=input.pad,dx=event.clientX-pad.x,dy=event.clientY-pad.y,length=Math.hypot(dx,dy),scale=Math.min(1,30/Math.max(1,length));
  if(padKnob)padKnob.style.transform=`translate(${dx*scale}px,${dy*scale}px)`;
  // The camera looks along -z: screen right is +x and screen down is +z.
  pad.aim=length>12?Math.atan2(dx,dy):null;
 }
 function onAttack(event){
  event.preventDefault();event.stopPropagation();if(!running||input.pad)return;
  try{attackButton.setPointerCapture(event.pointerId);}catch{}
  const r=attackButton.getBoundingClientRect();input.pad={id:event.pointerId,x:r.left+r.width/2,y:r.top+r.height/2,aim:null};
  attackButton.dataset.pressed='true';padPoint(event);charge();
 }
 function onAttackMove(event){if(input.pad?.id===event.pointerId){event.preventDefault();padPoint(event);}}
 function onAttackUp(event){
  const pad=input.pad;if(pad?.id!==event.pointerId)return;input.pad=null;attackButton.dataset.pressed='false';if(padKnob)padKnob.style.transform='';
  if(event.type==='pointercancel'){player.charge=null;return;}
  if(player.charge?.full)release();else{player.charge=null;attack(pad.aim);}
 }
 layer.addEventListener('pointerdown',down);layer.addEventListener('pointermove',move);layer.addEventListener('pointerup',up);layer.addEventListener('pointercancel',up);layer.addEventListener('contextmenu',menu);
 attackButton?.addEventListener('pointerdown',onAttack);attackButton?.addEventListener('pointermove',onAttackMove);dashButton?.addEventListener('pointerdown',onDash);
 for(const type of ['pointerup','pointercancel'])attackButton?.addEventListener(type,onAttackUp);
 for(const type of ['pointerup','pointercancel','pointerleave'])dashButton?.addEventListener(type,lift);
 document.addEventListener('keydown',keydown);document.addEventListener('keyup',keyup);
 const blur=()=>{input.keys.clear();player.charge=null;up({pointerId:input.stick?.id});};window.addEventListener('blur',blur);


 // ---- cutscenes: one shot from the visitor's view into the test and back ----
 // In: the robot floats to its mark, raises its arm and the blade grows out of
 // it, gathering light until it flashes; then it drops into guard as the
 // camera rises behind it. Out: the test robots blink away and the blade
 // folds back into an arm. The scene owns the way home.
 const drive={speed:0},size={width:1,height:1},home=new T.Vector3(COMBAT.start.x,0,COMBAT.start.z),bladeMid=new T.Vector3();
 const GUARD={dir:v3(.9,-.3,.3),axis:v3(.3,.35,1),reach:1.85},RAISED={dir:v3(.5,.85,.15),axis:v3(.08,1,.18),reach:1.55};
 function startView(){
  const keep=player.pos.clone(),aim=camTarget.clone(),wobble=shake;shake=0;player.pos.copy(home);placeCamera(1,true);
  const view=snapshot(camera);player.pos.copy(keep);camTarget.copy(aim);shake=wobble;return view;
 }
 if(phase==='intro'){
  cut={kind:'intro',time:0,duration:3.6,from:new T.Vector3(entry.robot.x,0,entry.robot.z),yaw:entry.robot.yaw,flashed:false,next:0,
   keys:[[0,{...entry.view}],[1.1,viewFrom(new T.Vector3(home.x-1.5,1.15,home.z-3.5),new T.Vector3(home.x,1.45,home.z),55)],[2.5,viewFrom(new T.Vector3(home.x-.95,.72,home.z-2.6),new T.Vector3(home.x+.2,2.05,home.z),58)],[2.95,viewFrom(new T.Vector3(home.x-3.1,1.7,home.z+.3),new T.Vector3(home.x,1.25,home.z),56)],[3.5,null]]};
  player.pos.copy(cut.from);player.yaw=cut.yaw;rig.setArms('right',{shape:1,length:1,width:1});layer.dataset.cutscene='true';
 }
 function armBetween(a,b,k){return {dir:a.dir.clone().lerp(b.dir,k).normalize(),axis:a.axis.clone().lerp(b.axis,k).normalize(),reach:a.reach+(b.reach-a.reach)*k};}
 function playIntro(dt){
  const c=cut;if(!c.keys.at(-1)[1])return;const t=c.time+=dt,p=player;
  if(t<1.1){drive.speed=glide(rig,c.from,home,beat(t,0,1.1),{startYaw:c.yaw,endYaw:Math.PI,duration:1.1});p.pos.set(rig.root.position.x,0,rig.root.position.z);p.yaw=rig.root.rotation.y;}
  else{drive.speed=0;p.pos.copy(home);p.yaw=Math.PI;}
  const raise=smooth(beat(t,.9,1.35)),lower=smooth(beat(t,2.6,3.05)),grow=smooth(beat(t,1.35,2.45));
  introArm=lower>=1?null:lower>0?armBetween(RAISED,GUARD,lower):armBetween(GUARD,RAISED,raise);
  rig.setArms('right',{shape:1,length:1+(SWORD.length-1)*grow,width:1+(SWORD.width-1)*grow});
  rig.root.updateMatrixWorld(true);swordArm.mesh.localToWorld(bladeMid.set(0,-.12,0));
  if(t>1.3&&t<2.45&&t>=c.next){c.next=t+.06;gather(bladeMid,Math.random()<.5?'#8fe6ff':'#3fb6ff',3,1.5);if(Math.random()<.35)sound('charge',{pitch:.6+grow});}
  introGlow=c.flashed?Math.max(0,1-(t-2.5)/.6)*.9:.35*grow;
  if(!c.flashed&&t>=2.5){c.flashed=true;burst(bladeMid,'#e8fbff',24,6);burst(bladeMid,'#3fb6ff',14,3);shake=.35;sound('slash',{pitch:1.4});rig.face.mood('happy',1.2);}
  applyTrack(camera,c.keys,t,size);
  if(t>=c.duration){cut=null;introArm=null;introGlow=0;drive.speed=0;delete layer.dataset.cutscene;if(startQueued){startQueued=false;start();}}
 }
 function leave(){
  if(disposed||reduced())return 0;
  running=false;phase='leaving';Object.assign(player,{swing:null,charge:null,dash:null,dead:false,stun:0});player.vel.set(0,0,0);input.keys.clear();
  for(const e of enemies){if(e.rig.root.visible)burst(e.pos.clone().setY(1),'#ff3030',10,4);e.state='idle';e.token=false;e.rig.root.visible=false;e.ring.visible=false;}
  cut={kind:'outro',time:0,duration:1.6};sound('enemyDown');
  return cut.duration;
 }
 const look=new T.Vector3(),close=new T.Vector3();
 function playOutro(dt){
  const c=cut,t=c.time+=dt,p=player,shrink=smooth(beat(t,.25,1.05));
  p.y=Math.max(0,p.y-dt*2);p.tilt.multiplyScalar(Math.exp(-dt*7));p.lean.multiplyScalar(Math.exp(-dt*7));
  rig.setArms('right',{shape:1-shrink,length:SWORD.length+(1-SWORD.length)*shrink,width:SWORD.width+(1-SWORD.width)*shrink});
  if(t>.25&&t<1&&Math.random()<.5){rig.root.updateMatrixWorld(true);swordArm.mesh.localToWorld(bladeMid.set(0,-.12,0));burst(bladeMid,'#8fe6ff',2,1.5);}
  introGlow=.4*(1-shrink);
  // The camera keeps following and drifts in toward the robot.
  placeCamera(dt);const k=.38*smooth(t/c.duration);
  close.set(p.pos.x,1.4,p.pos.z+2.6);camera.position.lerp(close,k);
  look.set(camTarget.x,.9,camTarget.z-(camera.aspect<1?.6:1.3)).lerp(close.set(p.pos.x,1,p.pos.z),k);camera.lookAt(look);camera.updateMatrixWorld(true);
 }

 // The round runs on the wall clock; a hit freezes the action for a beat.
 let wall=performance.now();
 function update(){
  if(disposed)return;
  const now=performance.now(),real=Math.min(.1,(now-wall)/1000);wall=now;time+=real;
  let dt=real;if(freeze>0){freeze-=real;dt=real*.08;}
  if(cut){if(cut.kind==='intro')playIntro(real);else playOutro(real);posePlayer(real);updateFx(real);return;}
  if(running){
   clock+=dt;
   if(phase==='countdown'&&clock>=COUNTDOWN){phase='play';clock=0;sound('start');nextWave();}
   updateWaves(dt);
   if(player.dead&&clock>=overAt&&phase==='play')finish();
  }
  updatePlayer(dt);updateEnemies(dt);posePlayer(dt);updateFx(dt);placeCamera(real);
  if(running)hud();
 }
 function finish(){
  if(phase==='over')return;phase='over';running=false;hud();
  onEnd({score:stats.score,detail:{kills:stats.kills,wave:Math.max(1,wave),hits:stats.hits,best_combo:stats.best_combo}});
 }
 function start(){
  if(cut?.kind==='intro'){startQueued=true;return;}
  for(const e of enemies){e.state='idle';e.token=false;e.rig.root.visible=false;e.ring.visible=false;}
  Object.assign(stats,{score:0,kills:0,hits:0,best_combo:0});
  Object.assign(player,{hp:MAX_HP,swing:null,step:0,comboUntil:0,queued:false,queuedAim:null,charge:null,dash:null,dashReady:0,guard:0,stun:0,dead:false,combo:0,comboAt:-9,y:0,vy:0,yaw:Math.PI});
  player.pos.set(COMBAT.start.x,0,COMBAT.start.z);player.vel.set(0,0,0);player.tilt.set(0,0);player.spin.set(0,0);
  rig.face.mood('normal');rig.setArms('right',{shape:1,length:SWORD.length,width:SWORD.width});rig.setArms('left',{shape:0});
  phase='countdown';clock=0;wave=0;waveState='intro';rules=waveRules(1);running=true;wall=performance.now();lastHud='';trailPoints.length=0;
  placeCamera(1,true);hud();
 }
 function dispose(){
  if(disposed)return;disposed=true;running=false;
  layer.removeEventListener('pointerdown',down);layer.removeEventListener('pointermove',move);layer.removeEventListener('pointerup',up);layer.removeEventListener('pointercancel',up);layer.removeEventListener('contextmenu',menu);
  attackButton?.removeEventListener('pointerdown',onAttack);attackButton?.removeEventListener('pointermove',onAttackMove);dashButton?.removeEventListener('pointerdown',onDash);
  for(const type of ['pointerup','pointercancel'])attackButton?.removeEventListener(type,onAttackUp);
  for(const type of ['pointerup','pointercancel','pointerleave'])dashButton?.removeEventListener(type,lift);
  if(attackButton){attackButton.style.removeProperty('--charge');attackButton.dataset.pressed=attackButton.dataset.full='false';}if(padKnob)padKnob.style.transform='';
  aura.removeFromParent();hilt.removeFromParent();for(const m of [auraMaterial,metal,wrapMaterial,gemMaterial])m.dispose();for(const [geometry] of hiltParts)geometry.dispose();
  document.removeEventListener('keydown',keydown);document.removeEventListener('keyup',keyup);window.removeEventListener('blur',blur);
  stick.remove();hurt.remove();group.removeFromParent();delete layer.dataset.cutscene;
  // The robots share the companion's geometry; only their own materials go.
  for(const e of enemies){e.rig.face.dispose();e.rig.root.traverse(o=>{if(o.material&&o.material!==swordArm.mesh.material){o.material.map?.dispose();o.material.dispose();}});e.ring.material.dispose();}
  for(const ghost of ghosts)ghost.material.dispose();
  for(const item of [trailGeometry,trailMaterial,sparkGeometry,sparkMaterial,ringGeometry])item.dispose();
  rig.hips.rotation.set(0,0,0);rig.spine.rotation.set(0,0,0);rig.spine.position.y=SPINE;rig.face.mood('normal');rig.gesture('sides');
 }
 return {start,update,frame,dispose,finish,leave,drive,get intro(){return cut?.kind==='intro'?cut.duration-cut.time:0;},get phase(){return phase;},get stats(){return {...stats,wave,hp:player.hp};},
  // For tests: robots placed by hand, peaceful ones that never punch, time skips.
  qa:{player,enemies,attack,dash,charge,release,get hilt(){return hilt.visible;},get wave(){return wave;},get afterimages(){return ghosts.filter(g=>g.ball.visible).length;},get trail(){return trailPoints.length;},get waveState(){return waveState;},
   spawnAt(x,z,{hp=rules.hp,peaceful=false}={}){const e=spawn(new T.Vector3(x,0,z),{warn:0});if(!e)return -1;e.hp=hp;e.state='chase';e.pos.y=0;e.ring.visible=false;e.rig.root.visible=true;e.cool=peaceful?1e9:0;spawned++;return enemies.indexOf(e);},
   manual(){manual=true;waveState='fight';},clearWave(){manual=false;spawned=rules.count;for(const e of enemies){e.state='idle';e.token=false;e.rig.root.visible=false;e.ring.visible=false;}},skip(seconds){clock+=seconds;},hurt(enemyIndex){return hitPlayer(enemies[enemyIndex]);}}};
}
