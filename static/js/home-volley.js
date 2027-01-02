import * as T from '../vendor/three.module.min.js';
import {createCompanionBot,poseCompanion} from './companion-bot.js';
import {getLang} from './i18n.js';
import {joinParts} from './join-parts.js';
import {painted} from './home-props.js';
import {BALL,COURT_SIZE,createRally} from './volley.js';
import {COURT} from './seaside-layout.js';
import {SCENE_SCALE} from './scene-scale.js';

// The beach court and the child who plays there: they talk, and keep the ball
// up together (volley.js). `stage` is what the page lends: `say` (a balloon over
// someone), `score`, `lead` (which way the camera looks) and `face` (the robot).
const {hypot,atan2,sin,cos,PI,min,max,exp}=Math;
const WORDS={
 pt:{hello:'Ei, um robô! Quer jogar vôlei comigo?',yes:'Bora!',no:'Agora não',rules:'É só não deixar a bola cair. Corre até a sombra dela e rebate pra cá!',later:'Tá bom! Tô sempre por aqui.',
  down:['Opa! De novo, de novo!','Quase! Mais uma!','Caiu! Lá vai outra!'],record:n=>`Uau, ${n}! Nosso recorde!`,good:n=>`${n} seguidas! Isso!`,bye:'Foi divertido! Volta depois, tá?'},
 en:{hello:'Hey, a robot! Want to play volleyball with me?',yes:"Let's go!",no:'Not now',rules:"Just don't let the ball fall. Run to its shadow and hit it back!",later:"Okay! I'm always around here.",
  down:['Oops! Again, again!','So close! One more!','It fell! Here comes another!'],record:n=>`Wow, ${n}! Our record!`,good:n=>`${n} in a row! Yes!`,bye:'That was fun! Come back later, okay?'},
};
const words=()=>WORDS[getLang()==='en'?'en':'pt'],KEY='sato-volley-best';
const wrap=a=>atan2(sin(a),cos(a)),REST={x:.95,z:COURT_SIZE.wide+.62},SIZE=.84/SCENE_SCALE;
export const KID=REST;

// Provisional shapes, in the house's paint, until the artist's modules come.
function provisionalCourt(house){
 const box=(w,h,d,x,y,z,colour,surface='smooth')=>painted(new T.BoxGeometry(w,h,d).translate(x,y,z),colour,surface),{long,wide,net}=COURT_SIZE,parts=[],strands=[];
 for(const z of [-wide-.25,wide+.25])parts.push(painted(new T.CylinderGeometry(.045,.055,net+.35,10).translate(0,(net+.35)/2-.15,z),'#a9713f','wood'));
 for(const [w,d,x,z] of [[long*2,.05,0,-wide],[long*2,.05,0,wide],[.05,wide*2,-long,0],[.05,wide*2,long,0]])parts.push(box(w,.018,d,x,.012,z,'#4f86a8'));
 parts.push(box(.03,.07,wide*2+.5,0,net-.03,0,'#f4ead2','cloth'),box(.022,.04,wide*2+.5,0,net-.6,0,'#f4ead2','cloth'));
 for(let k=1;k<5;k++)strands.push(box(.008,.008,wide*2+.5,0,net-.6+k*.115,0,'#e8dcc0'));
 for(let k=0;k<=34;k++)strands.push(box(.008,.55,.008,0,net-.32,-wide-.22+k*(wide*2+.44)/34,'#e8dcc0'));
 const root=new T.Group(),net_=house.cloth(joinParts(strands),'volley-net');net_.clear();root.add(house.cloth(joinParts(parts),'volley-court'),net_);return {root};
}
function provisionalBall(house){
 const g=new T.SphereGeometry(BALL.r,20,14);painted(g,'#f6efe0');const tones=['#f2b632','#f6efe0','#3f86b0'].map(c=>new T.Color().setStyle(c,T.LinearSRGBColorSpace)),at=g.attributes.position;
 for(let i=0;i<at.count;i++){const c=tones[Math.floor((atan2(at.getZ(i),at.getX(i))/PI+1)*3+.001)%3];g.attributes.color.setXYZ(i,c.r,c.g,c.b);}
 return {root:house.cloth(g,'volley-ball')};
}
// The robot's own body in white, with a yellow shirt and dark grey shorts.
function provisionalKid(art){
 const rig=createCompanionBot(art,{reduced:()=>false,feet:true}),band=(from,to,colour,r)=>{const m=new T.Mesh(new T.SphereGeometry(r,32,10,0,PI*2,from,to-from),new T.MeshStandardMaterial({color:colour,roughness:.85,side:T.DoubleSide}));m.castShadow=true;rig.spine.add(m);};
 band(PI*.69,PI*.83,'#f3c22e',.556);band(PI*.81,PI*.97,'#4a4e55',.562);return rig;
}
const blob=size=>{const m=new T.Mesh(new T.CircleGeometry(size,24).rotateX(-PI/2),new T.MeshBasicMaterial({color:'#2a2418',transparent:true,opacity:.34,depthWrite:false,fog:false,toneMapped:false}));m.renderOrder=2;m.userData.dynamic=true;m.material.userData.keepsLight=true;return m;};

export function createVolley(root,art,house,{cue,make={}}){
 const place=new T.Group();place.name='volley';place.position.set(COURT.x,COURT.y,COURT.z);root.add(place);
 const court=make.court?.()||provisionalCourt(house),ball=make.ball?.()||provisionalBall(house),rig=make.kid?.(art)||provisionalKid(art);
 const shade=blob(.24),under=blob(.3),mark=new T.Mesh(new T.RingGeometry(.86,1,40).rotateX(-PI/2),new T.MeshBasicMaterial({color:'#fff3c8',transparent:true,opacity:0,depthWrite:false,fog:false,toneMapped:false}));mark.renderOrder=2;mark.material.userData.keepsLight=true;mark.userData.dynamic=true;
 place.add(court.root,ball.root,rig.root,shade,under,mark);rig.root.scale.setScalar(SIZE);
 // What moves must not be joined to the still things of the set.
 place.traverse(o=>{if(o.isMesh&&o!==court.root)o.userData.dynamic=true;});ball.root.rotation.order='YXZ';
 let best=0;try{best=max(0,Math.floor(Number(localStorage.getItem(KEY))||0));}catch{}
 const rally=createRally({best}),s=rally.state,still=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const led=rig.visor?.material.uniforms||{};
 const at={x:REST.x,z:REST.z,yaw:PI/2};let stage=null,robot={x:99,y:0,z:99,playing:false},clock=0,talk=null,ends=0,route=[],near=false,greeted=-99,lines=0;
 const head=new T.Vector3(),look={yaw:PI/2,pitch:.47,back:1.55,at:{x:0,z:0}};
 const mouth=()=>rig.root.getWorldPosition(head).setY(head.y+1.2*.84);
 function say(text,{options,onPick,stay=2.4}={}){talk?.close();cue('npc',COURT.x+at.x,COURT.z+at.z,{loud:.8,pitch:.95+.12*Math.random()});ends=options?Infinity:clock+stay;talk=stage?.say({text,options,at:mouth,onPick:id=>{talk=null;onPick?.(id);}})||null;}
 const hush=()=>{talk?.close();talk=null;};
 function start(){rally.start();route=[{x:.35,z:COURT_SIZE.wide+.75},{x:-.6,z:COURT_SIZE.wide+.75},{x:-2.3,z:.3}];stage?.lead(look);stage?.score({count:0,best:s.best,onLeave:stop});say(words().rules,{stay:4.2});lines=0;}
 function stop(){if(!rally.playing&&!route.length)return;rally.stop();stage?.lead(null);stage?.score(null);route=[{x:-.6,z:COURT_SIZE.wide+.75},{x:.35,z:COURT_SIZE.wide+.75},{...REST}];if(robot.playing)say(words().bye);try{localStorage.setItem(KEY,String(s.best));}catch{}}
 const answer=e=>{
  const x=COURT.x+e.x,z=COURT.z+e.z;
  if(e.kind==='hit'||e.kind==='serve'){
   const mine=e.by==='robot';cue('volley',x,z,{loud:mine?.9:.7,pitch:(mine?1:1.12)+min(.3,s.count*.008)});(mine?robot.rig:rig)?.gesture('up',.34);if(mine){stage?.face(-PI/2);stage?.score({count:s.count,best:s.best,onLeave:stop});if(s.count%10===0)say(words().good(s.count),{stay:1.6});}
  }else if(e.kind==='down'){cue('thud',x,z,{loud:.6,pitch:.9});if(e.count||lines)say(e.record&&e.count>2?words().record(e.count):words().down[lines%3],{stay:1.8});lines++;stage?.score({count:e.count,best:s.best,state:'down',onLeave:stop});rig.gesture(e.record&&e.count>2?'dance':'shy',1.4);rig.face?.mood(e.record&&e.count>2?'happy':'wide',1.2);}
  else if(e.kind==='thud')cue('thud',x,z,{loud:.25,pitch:1});
  else if(e.kind==='ready'&&lines)stage?.score({count:0,best:s.best,onLeave:stop});
  else if(e.kind==='left'){stop();}
 };
 return {
  rally,rig,place,at,
  // The child stands in the way only where it waits.
  obstacle:{x:COURT.x+REST.x,z:COURT.z+REST.z,radius:.34,low:true,shut:()=>!rally.playing&&hypot(at.x-REST.x,at.z-REST.z)<.05},
  meet(value){stage=value;},stop,
  reach(){if(rally.playing)return 'volley';return !talk&&!route.length&&hypot(robot.x-at.x,robot.z-at.z)<1.75?'kid':null;},
  interact(id){
   if(id==='volley'){rally.press();return true;}if(id!=='kid')return false;
   say(words().hello,{options:[{id:'yes',label:words().yes},{id:'no',label:words().no}],onPick:pick=>pick==='yes'?start():say(words().later)});rig.gesture('wave',1.2);return true;
  },
  // A blow is a hit too.
  punch(){if(rally.playing)rally.press();},
  step(dt,next){
   clock+=dt;robot={...next,x:next.x-COURT.x,y:next.y-COURT.y,z:next.z-COURT.z};const d=hypot(robot.x-at.x,robot.z-at.z);
   if(rally.playing&&!next.playing)stop();if(talk&&(!next.playing||clock>ends||!rally.playing&&d>4.5))hush();
   place.visible=d<75;if(!place.visible)return;
   const x0=at.x,z0=at.z;let face=null;
   if(route.length){const to=route[0],dx=to.x-at.x,dz=to.z-at.z,far=hypot(dx,dz),go=min(far,2.9*dt);if(far>1e-4){at.x+=dx/far*go;at.z+=dz/far*go;}if(far-go<.03)route.shift();if(!route.length&&rally.playing){s.kid.x=at.x;s.kid.z=at.z;}}
   // The camera looks between the robot and where the ball comes down; held
   // upright a phone shows little to the sides.
   if(rally.playing){
    const aim=s.to==='robot'&&s.phase==='rally'?s.spot:{x:robot.x,z:0},most=.7,lean=(v,far)=>max(-far,min(far,v));look.at.x=(COURT.x+robot.x+lean((aim.x-robot.x)*.35-.5,most))*SCENE_SCALE;look.at.z=(COURT.z+robot.z+lean((aim.z-robot.z)*.5,most))*SCENE_SCALE;
    // Until it is on its side, the ball waits with it.
    if(route.length){s.kid.x=at.x;s.kid.z=at.z;if(s.ball.y<.6)s.ball.y=1;}
    else{for(const e of rally.step(dt,robot))answer(e);if(rally.playing){at.x=s.kid.x;at.z=s.kid.z;}}
    if(!route.length)face=PI/2;
   }else if(!route.length&&d<6.5)face=atan2(robot.x-at.x,robot.z-at.z);else if(!route.length)face=PI/2;
   const vx=(at.x-x0)/max(dt,1e-4),vz=(at.z-z0)/max(dt,1e-4),pace=hypot(vx,vz);if(face===null)face=atan2(vx,vz);
   at.yaw+=wrap(face-at.yaw)*(1-exp(-dt*9));
   // It waves at whoever comes, now and then.
   const close=d<6;if(close&&!near&&clock-greeted>12&&!rally.playing){greeted=clock;rig.gesture('wave',1.8);}near=close;
   poseCompanion(rig,still?0:clock,dt,{speed:pace*.8,travelAngle:pace>.05?wrap(atan2(vx,vz)-at.yaw):0,talk:!!talk&&ends<Infinity&&ends-clock>.8||!!talk&&ends===Infinity&&clock%3<1.4,reduced:still});
   // The set draws copies of its materials (createExteriorFade): the face reaches its own.
   const drawn=rig.visor?.material.uniforms;if(drawn&&drawn!==led)for(const name in led)drawn[name].value=led[name].value;
   const hop=rally.playing&&!still?max(0,sin(min(1,(s.flight-s.eta)*4)*PI))*(s.to==='robot'?.12:0):0;
   rig.root.position.set(at.x,hop+(still?0:.02*sin(clock*1.7)),at.z);rig.root.rotation.y=at.yaw;under.position.set(at.x,.02,at.z);
   const b=s.ball,held=!rally.playing||route.length>0;if(held){const a=at.yaw;b.x=at.x+sin(a+1.1)*.5;b.z=at.z+cos(a+1.1)*.5;b.y=rally.playing?.62:BALL.r;}
   ball.root.position.set(b.x,b.y,b.z);if(!held&&!still){ball.root.rotation.x+=b.vz*dt*2.2+dt*b.spin*.2;ball.root.rotation.z-=b.vx*dt*2.2;}
   shade.position.set(b.x,.025,b.z);shade.scale.setScalar(1+.35*min(3,b.y));shade.material.opacity=.42/(1+.35*b.y);
   // Where it comes down on the robot's side: a ring that closes as it nears.
   const on=rally.playing&&s.to==='robot'&&s.phase==='rally',k=on?s.eta/s.flight:0;mark.position.set(s.spot.x,.03,s.spot.z);mark.scale.setScalar(.34+.62*k);mark.material.opacity+=((on?.85:0)-mark.material.opacity)*(1-exp(-dt*12));mark.visible=mark.material.opacity>.02;
  },
  dispose(){hush();stage?.score(null);},
 };
}
