import * as T from '../vendor/three.module.min.js';

// O Sato em 3D, no mesmo estilo de brinquedo liso dos robôs do time: cabeça e ombros,
// cabelo castanho, barba cheia e óculos de armação escura. Mesma interface do robô
// (rig.root, rig.face.look/mood, rig.gesture) para a página Time, o chat e os Ajustes
// usarem o mesmo palco de team-bots.js. A cabeça fica centrada em y≈1.2, como a bola
// do robô, para caber no mesmo enquadramento de câmera.
const SKIN='#e8b48e',SKIN_SHADE='#d79f7a',HAIR='#6b4226',BEARD='#5a3a24',BROW='#4a2e1b',FRAME='#15181c',COAT='#1f2328';
const damp=(a,b,dt,rate=6)=>a+(b-a)*(1-Math.exp(-rate*dt));

function roundedFrame(w,h,r,thick){
 const outer=new T.Shape(),hole=new T.Path();
 const rect=(p,x,y,W,H,R)=>{p.moveTo(x+R,y);p.lineTo(x+W-R,y);p.quadraticCurveTo(x+W,y,x+W,y+R);p.lineTo(x+W,y+H-R);p.quadraticCurveTo(x+W,y+H,x+W-R,y+H);p.lineTo(x+R,y+H);p.quadraticCurveTo(x,y+H,x,y+H-R);p.lineTo(x,y+R);p.quadraticCurveTo(x,y,x+R,y);};
 rect(outer,-w/2,-h/2,w,h,r);rect(hole,-w/2+thick,-h/2+thick,w-thick*2,h-thick*2,Math.max(.005,r-thick));
 outer.holes.push(hole);
 const g=new T.ExtrudeGeometry(outer,{depth:.025,bevelEnabled:true,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:8});
 g.translate(0,0,-.0125);return g;
}

export function createSatoHead({reduced=()=>false}={}){
 const std=(color,roughness=.55,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness:0,...extra});
 const skin=std(SKIN,.6),shade=std(SKIN_SHADE,.65),hair=std(HAIR,.8),beard=std(BEARD,.85),brow=std(BROW,.8),frame=std(FRAME,.35,{metalness:.2});
 const coat=std(COAT,.7),white=std('#f7f4ef',.3),iris=std('#3a2416',.35),pupil=std('#0c0806',.2);
 const add=(parent,geometry,material,x=0,y=0,z=0,s=[1,1,1])=>{const m=new T.Mesh(geometry,material);m.position.set(x,y,z);m.scale.set(...s);parent.add(m);return m;};
 const ball=new T.SphereGeometry(1,40,28);

 const root=new T.Group();
 // ombros e pescoço: ficam parados, só a cabeça mexe
 add(root,ball,coat,0,.12,-.05,[.74,.5,.46]);
 add(root,new T.CylinderGeometry(.17,.19,.4,24),shade,0,.62,-.02);

 const neck=new T.Group();neck.position.set(0,.78,0);root.add(neck);   // pivô da cabeça
 const head=new T.Group();head.position.set(0,.42,0);neck.add(head);     // centro da cabeça em y≈1.2

 add(head,ball,skin,0,0,0,[.42,.5,.44]);
 for(const s of [-1,1])add(head,ball,shade,s*.41,-.02,-.02,[.07,.12,.06]);   // orelhas
 add(head,ball,shade,0,-.03,.43,[.075,.09,.08]);                              // nariz

 // cabelo: calota por cima e por trás, topete na frente
 add(head,new T.SphereGeometry(1,40,20,0,Math.PI*2,0,Math.PI*.5),hair,0,.04,-.02,[.445,.5,.465]).rotation.x=-.5;
 add(head,ball,hair,0,-.02,-.12,[.43,.45,.36]);
 for(const [x,y,z,r]of [[-.19,.34,.22,.13],[.02,.38,.25,.14],[.2,.33,.2,.12],[-.06,.42,.06,.14],[.13,.41,.04,.13]])
  add(head,ball,hair,x,y,z,[r*1.2,r*.7,r]);

 // barba: casca na metade de baixo, só na frente e dos lados
 add(head,new T.SphereGeometry(1,40,24,-Math.PI*.05,Math.PI*1.1,Math.PI*.55,Math.PI*.45),beard,0,-.03,0,[.455,.56,.47]);
 for(const x of [-1,1])add(head,ball,beard,x*.39,-.04,0,[.06,.15,.13]);   // costeletas
 const mouth=add(head,new T.TorusGeometry(.07,.016,8,24,Math.PI),std('#2a160c',.6),0,-.2,.47);mouth.rotation.z=Math.PI;
 const stache=[];
 for(const s of [-1,1]){const m=add(head,ball,beard,s*.075,-.13,.43,[.1,.045,.05]);m.rotation.z=s*-.25;stache.push(m);}

 // olhos
 const eyes=[];
 for(const s of [-1,1]){
  const socket=new T.Group();socket.position.set(s*.15,.06,.385);head.add(socket);
  const ball2=add(socket,ball,white,0,0,0,[.065,.065,.04]);
  const look=new T.Group();socket.add(look);
  add(look,ball,iris,0,0,.032,[.036,.036,.014]);add(look,ball,pupil,0,0,.042,[.018,.018,.006]);
  eyes.push({socket,ball:ball2,look});
 }
 const brows=[];
 for(const s of [-1,1]){const b=add(head,new T.CapsuleGeometry(.022,.1,4,10),brow,s*.15,.17,.41);b.rotation.z=Math.PI/2+s*.1;brows.push({mesh:b,side:s});}

 // óculos
 const glasses=new T.Group();glasses.position.set(0,.06,.445);head.add(glasses);
 const lensFrame=roundedFrame(.2,.14,.045,.022);
 for(const s of [-1,1]){
  add(glasses,lensFrame,frame,s*.15,0,0).rotation.y=s*.12;
  add(glasses,new T.PlaneGeometry(.17,.11),std('#bfe3ff',.05,{transparent:true,opacity:.16}),s*.15,0,-.004).rotation.y=s*.12;
  const arm=add(glasses,new T.BoxGeometry(.016,.018,.4),frame,s*.255,.015,-.21);arm.rotation.y=s*-.08;
 }
 add(glasses,new T.TorusGeometry(.035,.011,8,16,Math.PI),frame,0,.01,.0);

 // ----- expressões -----
 const state={look:new T.Vector2(),target:new T.Vector2(),pointer:null,nextGlance:1.2,blink:0,nextBlink:2.4,mood:'normal',moodUntil:0,clock:0,gesture:null,gestureAt:0,gestureUntil:0};
 const face={
  look(x,y){state.pointer=x===null||x===undefined?null:new T.Vector2(Math.max(-1,Math.min(1,x)),Math.max(-1,Math.min(1,y)));},
  mood(kind,duration=0){state.mood=kind;state.moodUntil=duration?state.clock+duration:0;},
 };
 const rig={type:'sato',root,neck,head,eyes,brows,mouth,stache,face,state,reduced};
 rig.gesture=(name,duration=1.2)=>{state.gesture=name;state.gestureAt=state.clock;state.gestureUntil=state.clock+duration;};
 return rig;
}

// Respira, balança devagar, olha em volta e pisca; com o ponteiro em cima, vira para ele.
export function poseSato(rig,t,dt,{reduced=false}={}){
 const s=rig.state;s.clock+=dt;const c=s.clock;
 if(s.moodUntil&&c>s.moodUntil){s.mood='normal';s.moodUntil=0;}
 if(s.gesture&&c>s.gestureUntil)s.gesture=null;
 // olhar: ponteiro manda; sem ponteiro, olhadas aleatórias de tempos em tempos
 if(s.pointer)s.target.copy(s.pointer);
 else if(!reduced&&c>s.nextGlance){s.target.set((Math.random()*2-1)*.7,(Math.random()*2-1)*.4);if(Math.random()<.35)s.target.set(0,0);s.nextGlance=c+1.4+Math.random()*2.8;}
 if(reduced&&!s.pointer)s.target.set(.15,.05);
 s.look.x=damp(s.look.x,s.target.x,dt,s.pointer?9:4);s.look.y=damp(s.look.y,s.target.y,dt,s.pointer?9:4);
 const happy=s.mood==='happy';
 // cabeça: segue o olhar, balanço leve, respiração
 const sway=reduced?0:Math.sin(t*.7)*.05,nod=s.gesture==='wave'?Math.sin((c-s.gestureAt)*11)*.12*Math.max(0,1-(c-s.gestureAt)/1.4):0;
 rig.neck.rotation.y=s.look.x*.42+sway;
 rig.neck.rotation.x=-s.look.y*.22+nod+(reduced?0:Math.sin(t*1.1)*.015);
 rig.neck.rotation.z=(reduced?0:Math.sin(t*.53)*.035)-s.look.x*.05+(happy?Math.sin(c*6)*.03:0);
 rig.root.position.y=reduced?0:Math.sin(t*1.65)*.012;
 // olhos acompanham um pouco além da cabeça
 for(const e of rig.eyes){e.look.position.set(s.look.x*.018,s.look.y*.014,0);}
 // piscar (às vezes duas vezes)
 if(!reduced&&c>s.nextBlink){s.blink=1;s.nextBlink=c+(Math.random()<.2?.25:2+Math.random()*3.5);}
 s.blink=Math.max(0,s.blink-dt*7);
 const lid=Math.max(s.blink>.5?1-(s.blink-.5)*2:s.blink*2,0),open=happy?.45:1;
 const sy=Math.max(.08,open*(1-Math.sin(Math.min(1,lid)*Math.PI)*.95));
 for(const e of rig.eyes)e.socket.scale.y=damp(e.socket.scale.y,sy,dt,30);
 // sobrancelhas e boca
 for(const b of rig.brows){b.mesh.position.y=damp(b.mesh.position.y,happy?.2:.17+s.look.y*.01,dt,10);b.mesh.rotation.z=Math.PI/2+b.side*(happy?.22:.1);}
 rig.mouth.scale.x=damp(rig.mouth.scale.x,happy?1.35:1,dt,10);rig.mouth.scale.y=damp(rig.mouth.scale.y,happy?1.6:1,dt,10);
}
