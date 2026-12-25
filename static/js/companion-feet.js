import * as T from '../vendor/three.module.min.js';

// The robot's two feet. Like its arms they are not joined to the body: they
// float under it, below the hem of the cloak. Whatever moves the robot (the
// playable mode, a game, the walk home), the feet read it off the way its root
// went since the last frame: on the ground they take steps, one planted while
// the other swings forward; off the ground they trail and get ready to land;
// over deep water, and for a moment in a second jump, they spin like two small
// propellers and hold it up.
export const STAND=.18;
const {sin,cos,abs,min,max,hypot,PI,atan2,exp}=Math;
const clamp=(x,a,b)=>min(b,max(a,x)),mix=(a,b,k)=>a+(b-a)*k,ease=(rate,dt)=>1-exp(-rate*dt),soft=k=>{k=clamp(k,0,1);return k*k*(3-2*k);},wrap=a=>atan2(sin(a),cos(a));
const APART=.225,AHEAD=.03;

// A stubby rounded shoe, longer than wide, with a dark sole. The origin is in
// the middle of the sole.
function footGeometry(){
 const geometry=new T.SphereGeometry(1,22,16),p=geometry.attributes.position,v=new T.Vector3();
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i);
  const toe=soft((v.z+1)/2),wide=.115+.028*toe,tall=.098+.022*(1-toe);
  const y=v.y<0?-Math.pow(-v.y,.55)*.62:v.y;
  p.setXYZ(i,v.x*wide,y*tall+.062,v.z*.2+.02);
 }
 geometry.computeVertexNormals();return geometry;
}
function soleGeometry(){
 const geometry=new T.CylinderGeometry(1,.94,1,26,1),p=geometry.attributes.position;
 for(let i=0;i<p.count;i++){const z=p.getZ(i),toe=soft((z+1)/2);p.setXYZ(i,p.getX(i)*(.112+.028*toe),p.getY(i)*.034+.017,z*.198+.02);}
 geometry.computeVertexNormals();return geometry;
}
export function createFeet(rig,{mesh,geo},shell){
 const sole=new T.MeshStandardMaterial({color:'#2b3238',roughness:.7,metalness:0});
 rig.stand=STAND;
 rig.feet=[-1,1].map(side=>{
  const foot=mesh(rig.root,geo('companion-foot',footGeometry),shell);foot.name='robot-foot';mesh(foot,geo('companion-sole',soleGeometry),sole).name='robot-sole';
  foot.position.set(side*APART,0,AHEAD);return {mesh:foot,side,down:true};
 });
 rig.gait={x:null,z:0,yaw:0,phase:0,side:0,ahead:0,speed:0,moving:0,run:0,air:0,swim:0,spin:0,rate:0,vy:0,y:0,sway:0,bounce:0,steps:[]};
 return rig;
}
// Where a foot is in its step: `phase` 0 to 1 from one landing to the next.
// `along` and `lift` in metres, `pitch` the toes down (+) or up (-).
export function footStep(phase,{length,stance,lift,run}){
 const reach=length*stance;
 if(phase<stance){const u=phase/stance;return {along:reach*(.5-u),lift:0,pitch:-.38*max(0,1-u*5)+(.3+.35*run)*max(0,(u-.72)/.28)};}
 const w=(phase-stance)/(1-stance),up=sin(PI*Math.pow(w,mix(1,.72,run)));
 return {along:reach*(-.5+soft(w)),lift:lift*up,pitch:(.3+.35*run)*cos(PI*min(1,w*1.15))*(w<.87?1:0)+(run*.5)*sin(PI*w)-.38*soft((w-.6)/.4)};
}
// The length of a whole stride (both feet), how much of it a foot is planted
// and how high it swings, at a speed.
export const stride=speed=>{const run=soft((speed-3.4)/3.4);return {length:.62+.29*speed,stance:mix(.62,.36,run),lift:mix(.1,.34,run)*min(1,.45+speed*.2),run};};

// One frame, after everything else has moved the robot. `floor` is the height
// under a spot, `swim` 0 to 1, `twirl` seconds since a second jump, `tuck` how
// much the feet trail behind (a dash). The robot's hips are rocked in time
// with its steps. rig.gait.steps lists the feet that landed in this frame.
const at=new T.Vector3(),euler=new T.Euler(0,0,0,'YXZ');
export function poseFeet(rig,dt,{floor=()=>0,swim=0,twirl=9,tuck=0,reduced=false}={}){
 const g=rig.gait;if(!g||dt<=0)return;const root=rig.root,{x,y,z}=root.position,yaw=root.rotation.y;g.steps.length=0;
 let dx=g.x===null?0:x-g.x,dz=g.x===null?0:z-g.z,dy=g.x===null?0:y-g.y;if(hypot(dx,dz)>1.5||g.x===null)dx=dz=dy=0;
 const turned=g.x===null?0:wrap(yaw-g.yaw);g.x=x;g.z=z;g.y=y;g.yaw=yaw;g.vy+=(clamp(dy/dt,-20,20)-g.vy)*ease(18,dt);
 const under=floor(x,z),over=y-under,c=cos(yaw),s=sin(yaw);
 // The way it goes, seen from the robot.
 const way=hypot(dx,dz),speed=way/dt;g.speed+=(speed-g.speed)*ease(14,dt);
 if(speed>.05){g.side+=((dx*c-dz*s)/way-g.side)*ease(12,dt);g.ahead+=((dx*s+dz*c)/way-g.ahead)*ease(12,dt);}
 const round=min(2.2,abs(turned)/dt*.22),pace=max(g.speed,round),{length,stance,lift,run}=stride(pace);
 g.moving+=((reduced?0:soft(pace/.7))-g.moving)*ease(pace>.1?14:9,dt);g.run=run;
 g.air+=((over>.16?1:0)-g.air)*ease(over>.16?16:26,dt);g.swim+=(swim-g.swim)*ease(8,dt);
 const before=g.phase;if(g.air<.5&&g.swim<.5)g.phase=(g.phase+(way+min(.05,abs(turned)*.2))/length)%1;
 // Propellers.
 const whirl=twirl<.5?1-soft((twirl-.3)/.2):0,rate=reduced?0:max(g.swim*(15+2.4*g.speed),whirl*40);
 g.rate+=(rate-g.rate)*ease(rate>g.rate?9:5,dt);g.spin=(g.spin+g.rate*dt)%(PI*2);const blade=max(g.swim,whirl),settled=g.rate<1?ease(10,dt):0;if(settled)g.spin-=wrap(g.spin)*settled;
 const way1=hypot(g.side,g.ahead)||1,sx=g.side/way1,sz=g.ahead/way1,slow=1-g.air*(1-blade*0);
 for(const [i,foot] of rig.feet.entries()){
  const k=(g.phase+i*.5)%1,k0=(before+i*.5)%1,step=footStep(k,{length,stance,lift,run}),m=g.moving*(1-g.air)*(1-g.swim);
  if(k<k0&&g.moving>.35&&g.air<.3&&g.swim<.4)g.steps.push({side:foot.side,x:x+(foot.side*APART)*c+sz*step.along*s,z:z-(foot.side*APART)*s+sz*step.along*c,run});
  // On the ground: closer together the faster it goes.
  const near=APART*mix(1,.62,run*m);let fx=foot.side*near+sx*step.along*m,fz=AHEAD+sz*step.along*m,fy=step.lift*m,pitch=step.pitch*m*(sz<-.3?-1:1),out=foot.side*mix(.16,.05,m),roll=0;
  // In the air: a leap with one foot ahead, then both reach for the ground.
  if(g.air>.001){
   const rise=clamp(g.vy/7,-1,1),leap=min(1,g.speed/5)*(foot.side*(g.phase<.5?1:-1)),fall=max(0,-rise);
   const ax=foot.side*mix(.2,.27,fall),az=mix(-.06,.1,fall)+leap*.3*(1-fall*.6)-tuck*.42,ay=-.1*max(0,rise)+.05*fall+leap*.06+.04,ap=.75*max(0,rise)-.35*fall-leap*.4+tuck*.9;
   fx=mix(fx,ax,g.air);fz=mix(fz,az,g.air);fy=mix(fy,ay,g.air);pitch=mix(pitch,ap,g.air);
  }else if(tuck>0){fz-=tuck*.3;fy+=tuck*.12;pitch+=tuck*.7;}
  // Spinning: level, a little apart so that the blades clear each other.
  const b=blade;if(b>.001){fx=mix(fx,foot.side*.37,b);fz=mix(fz,.02-.1*min(1,g.speed/5)*g.swim,b);fy=mix(fy,.02+.012*sin(g.spin*.5+i*2)*g.swim,b);pitch=mix(pitch,.12*min(1,g.speed/4),b);roll=0;}
  // Stand on the slope, on the step of the stairs, not through it.
  const wx=x+fx*c+fz*s,wz=z-fx*s+fz*c,ground=clamp(floor(wx,wz)-y,-.4,.4)*(1-g.air)*(1-g.swim);
  at.set(fx,ground+fy,fz);foot.mesh.position.copy(at);
  euler.set(pitch,out*(1-b)+foot.side*g.spin,roll);foot.mesh.quaternion.setFromEuler(euler);
 }
 // Over the water it rides higher, clear of the blades.
 rig.hips.position.y+=.17*g.swim*(1-g.air);
 // The body answers: down as a foot lands, up as it passes, over the planted
 // foot at a stroll.
 const m=g.moving*(1-g.air)*(1-g.swim),beat=g.phase*PI*2;
 g.bounce=(mix(.028,.062,run)*cos(beat*2+mix(.4,1.4,run))-.01)*m;g.sway=sin(beat+.5)*m;
 rig.hips.position.y+=g.bounce;rig.hips.rotation.z+=g.sway*mix(.045,.03,run);rig.hips.rotation.y+=sin(beat)*mix(.05,.1,run)*m;
}
