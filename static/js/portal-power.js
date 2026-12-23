import * as T from '../vendor/three.module.min.js';

// The robot's portal power. Streaks of blue energy spiral in from all around
// and wind into a spinning ball between its hands (a whirl of lines around a
// white core, like a rasengan). The robot turns and drives the ball into the
// space behind it: the ball flattens into a vortex on the spot it hits, sparks
// fly, and that spot cracks like glass (home-portal.js draws the cracks and
// tears the rift open along them). The vortex spins on inside the opening
// until the rift's own swirling edge takes over.
// Everything is additive light, drawn premultiplied like the rift's edge so
// it also works over the transparent page of the default scenario. No light
// is added, so no material of the scene ever recompiles for it.
const DEEP='vec3(.13,.42,1.)',CYAN='vec3(.58,.86,.91)';
const STREAKS=96;
const additive={transparent:true,depthWrite:false,blending:T.AdditiveBlending,premultipliedAlpha:true,toneMapped:false,fog:false};
const billboardVertex='varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

export function createPortalPower(world){
 const group=new T.Group();group.name='portal-power';group.visible=false;world.add(group);
 const quad=new T.PlaneGeometry(1,1);
 // The ball: a white core inside a shell of thin lines that whirl around it.
 const ball=new T.Group();ball.name='portal-orb';group.add(ball);
 const shared={uTime:{value:0},uHeat:{value:0}};
 const core=new T.Mesh(new T.SphereGeometry(.06,16,12),new T.ShaderMaterial({...additive,uniforms:{...shared,uAmount:{value:0}},
  vertexShader:'varying vec3 vN,vV;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader:`uniform float uAmount,uHeat;varying vec3 vN,vV;void main(){float f=dot(normalize(vN),normalize(vV));float a=uAmount*(.55+.35*f);vec3 c=mix(${CYAN},vec3(1.),.55+.35*uHeat);gl_FragColor=vec4(c*a,a);}`}));
 core.name='portal-orb-core';core.renderOrder=22;ball.add(core);
 const shell=new T.Mesh(new T.SphereGeometry(.2,40,24),new T.ShaderMaterial({...additive,side:T.DoubleSide,uniforms:{...shared,uAmount:{value:0}},
  vertexShader:'varying vec3 vP,vN,vV;void main(){vP=position/.2;vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader:`
uniform float uAmount,uTime,uHeat;varying vec3 vP,vN,vV;
// Thin lines winding round the ball, two layers spinning on different axes.
float whirl(vec3 p,float speed,float turns){float a=atan(p.z,p.x),k=sin(a*2.+p.y*turns-uTime*speed);return pow(abs(k),26.)+.35*pow(abs(sin(a*5.-p.y*turns*1.3-uTime*speed*1.4)),40.);}
void main(){
 vec3 p=normalize(vP),q=vec3(p.x,p.y*.8+p.z*.6,p.z*.8-p.y*.6);
 float rim=1.-abs(dot(normalize(vN),normalize(vV)));
 float lines=whirl(p,16.+10.*uHeat,7.)+whirl(q.yzx,-21.-12.*uHeat,6.);
 float a=uAmount*(lines*(.5+.5*rim)+pow(rim,3.)*.3+.04);
 vec3 c=mix(${DEEP}*.8,${CYAN},clamp(lines*.8,0.,1.));c=mix(c,vec3(1.),clamp(lines-.6,0.,1.)*.5+uHeat*.12);
 gl_FragColor=vec4(c*a,a);
}`}));
 shell.name='portal-orb-shell';shell.renderOrder=21;ball.add(shell);
 // A flat whirl and a soft glow that always face the camera; at the strike
 // the whirl stays on the rift's plane as the vortex.
 const whirlMaterial=new T.ShaderMaterial({...additive,side:T.DoubleSide,uniforms:{...shared,uAmount:{value:0},uSpin:{value:1}},vertexShader:billboardVertex,fragmentShader:`
uniform float uAmount,uTime,uSpin,uHeat;varying vec2 vUv;
void main(){
 float r=length(vUv),a=atan(vUv.y,vUv.x);if(r>1.)discard;
 float f=a*3.+log(r+.03)*5.-uTime*uSpin*13.;
 float arms=pow(.5+.5*sin(f),7.),thin=pow(.5+.5*sin(f*2.+1.),22.);
 float fall=smoothstep(1.,.2,r),core=exp(-r*r*30.),ring=exp(-pow((r-.62)*9.,2.))*.25;
 float alpha=uAmount*((arms*.5+thin*.35)*fall+core*.45+ring*fall);
 vec3 c=mix(${DEEP},${CYAN},arms*.7+core);c=mix(c,vec3(1.),core*.6+uHeat*.1);
 gl_FragColor=vec4(c*alpha,alpha);
}`});
 const whirl=new T.Mesh(quad,whirlMaterial);whirl.name='portal-whirl';whirl.renderOrder=23;group.add(whirl);
 const glowMaterial=new T.ShaderMaterial({...additive,uniforms:{uAmount:{value:0}},vertexShader:billboardVertex,fragmentShader:`
uniform float uAmount;varying vec2 vUv;
void main(){float r=length(vUv);if(r>1.)discard;float a=uAmount*(exp(-r*r*5.)-exp(-5.))*.35;gl_FragColor=vec4(mix(${DEEP},${CYAN},exp(-r*r*9.))*a,a);}`});
 const glow=new T.Mesh(quad,glowMaterial);glow.name='portal-glow';glow.renderOrder=20;group.add(glow);
 // Streaks: each one a ribbon facing the camera between a tail and a head,
 // widened in the vertex shader. Gathering, they spiral into the ball;
 // after the strike they fly off as sparks.
 const geometry=new T.BufferGeometry(),position=new Float32Array(STREAKS*12),other=new Float32Array(STREAKS*12),side=new Float32Array(STREAKS*4),end=new Float32Array(STREAKS*4),alpha=new Float32Array(STREAKS*4),index=[];
 for(let i=0;i<STREAKS;i++){const v=i*4;side.set([-1,1,-1,1],v);end.set([0,0,1,1],v);index.push(v,v+2,v+1,v+1,v+2,v+3);}
 geometry.setAttribute('position',new T.BufferAttribute(position,3).setUsage(T.DynamicDrawUsage));geometry.setAttribute('other',new T.BufferAttribute(other,3).setUsage(T.DynamicDrawUsage));
 geometry.setAttribute('side',new T.BufferAttribute(side,1));geometry.setAttribute('end',new T.BufferAttribute(end,1));geometry.setAttribute('alpha',new T.BufferAttribute(alpha,1).setUsage(T.DynamicDrawUsage));geometry.setIndex(index);
 const streaks=new T.Mesh(geometry,new T.ShaderMaterial({...additive,uniforms:{uWidth:{value:.006}},vertexShader:`
attribute vec3 other;attribute float side,end,alpha;uniform float uWidth;varying float vAlpha,vEnd,vSide;
void main(){
 vec4 a=projectionMatrix*viewMatrix*vec4(position,1.),b=projectionMatrix*viewMatrix*vec4(other,1.);
 float aspect=projectionMatrix[1][1]/projectionMatrix[0][0];
 vec2 d=(a.xy/max(a.w,1e-4)-b.xy/max(b.w,1e-4))*vec2(aspect,1.);d*=end>.5?1.:-1.;
 d=length(d)>1e-6?normalize(d):vec2(1.,0.);
 vec2 n=vec2(-d.y,d.x)*uWidth*mix(.25,1.,end)*side;a.xy+=vec2(n.x/aspect,n.y)*a.w;
 vAlpha=alpha;vEnd=end;vSide=side;gl_Position=a;
}`,fragmentShader:`varying float vAlpha,vEnd,vSide;void main(){float a=vAlpha*(1.-vSide*vSide)*(.25+.75*vEnd);vec3 c=mix(${DEEP},mix(${CYAN},vec3(1.),.35),vEnd);gl_FragColor=vec4(c*a,a);}`}));
 streaks.name='portal-streaks';streaks.frustumCulled=false;streaks.renderOrder=21;group.add(streaks);
 const live=Array.from({length:STREAKS},()=>({u:1,life:1,radius:1,turn:0,axis:new T.Vector3(),from:new T.Vector3(),velocity:new T.Vector3(),spark:false}));
 const head=new T.Vector3(),tail=new T.Vector3(),tmp=new T.Vector3();
 const random=()=>tmp.set(Math.random()*2-1,Math.random()*2-1,Math.random()*2-1);
 // A point on a spiral into the centre: radius shrinks, the direction turns.
 function spiral(s,u,center,out){
  const r=s.radius*Math.pow(1-u,1.7),angle=s.turn*u,c=Math.cos(angle),n=Math.sin(angle),k=s.axis,d=s.from;
  // Rodrigues' rotation of the start direction about the streak's axis.
  const dot=k.x*d.x+k.y*d.y+k.z*d.z;
  out.set(d.x*c+(k.y*d.z-k.z*d.y)*n+k.x*dot*(1-c),d.y*c+(k.z*d.x-k.x*d.z)*n+k.y*dot*(1-c),d.z*c+(k.x*d.y-k.y*d.x)*n+k.z*dot*(1-c));
  return out.multiplyScalar(r).add(center);
 }
 function spawnInflow(s,stagger){
  s.spark=false;s.from.copy(random()).normalize();s.from.y=s.from.y*.7+.15;s.from.normalize();
  s.axis.copy(random()).cross(s.from).normalize();if(s.axis.lengthSq()<.5)s.axis.set(0,1,0);
  s.radius=.75+Math.random()*1.1;s.turn=(1.6+Math.random()*2.4)*(Math.random()<.5?-1:1);s.life=.45+Math.random()*.5;s.u=stagger?Math.random():0;
 }
 const state={inflow:0,center:new T.Vector3(),spread:new T.Vector3(),quaternion:new T.Quaternion()};
 function writeStreak(i,a,b,value){
  const v=i*12;for(let k=0;k<2;k++){position.set([a.x,a.y,a.z],v+k*3);other.set([b.x,b.y,b.z],v+k*3);position.set([b.x,b.y,b.z],v+6+k*3);other.set([a.x,a.y,a.z],v+6+k*3);}
  alpha.fill(value,i*4,i*4+4);
 }
 function stepStreaks(dt){
  let any=false;
  for(let i=0;i<STREAKS;i++){
   const s=live[i];
   if(s.spark){
    s.u+=dt/s.life;if(s.u>=1){s.spark=false;s.u=1;}
    else{const t=s.u*s.life;head.copy(s.from).addScaledVector(s.velocity,t*(1-.5*s.u));head.y-=.9*t*t;tail.copy(head).addScaledVector(s.velocity,-.045*(1-s.u));writeStreak(i,tail,head,(1-s.u)*(1-s.u)*1.3);any=true;continue;}
   }
   if(s.u>=1){if(state.inflow>.02&&Math.random()<dt*14*state.inflow+.02)spawnInflow(s,false);else{writeStreak(i,state.center,state.center,0);continue;}}
   s.u=Math.min(1,s.u+dt/s.life*(1+state.inflow));
   spiral(s,s.u,state.center,head);spiral(s,Math.max(0,s.u-.13),state.center,tail);
   writeStreak(i,tail,head,Math.pow(Math.sin(Math.PI*s.u),.6)*Math.min(1,state.inflow*1.4));any=true;
  }
  geometry.attributes.position.needsUpdate=geometry.attributes.other.needsUpdate=geometry.attributes.alpha.needsUpdate=true;
  return any;
 }
 const hide=()=>{state.inflow=0;for(const s of live){s.u=1;s.spark=false;}alpha.fill(0);geometry.attributes.alpha.needsUpdate=true;group.visible=false;};
 const facing=new T.Quaternion();
 return {group,
  // Gathering (or carried along): the ball at `at`, `size` 0…1, `heat` 0…1
  // as it is wound up and struck; `inflow` how strongly energy streams in.
  hold({at,size,heat=0,inflow=size,squash=0,spin=1}){
   group.visible=true;state.center.copy(at);state.inflow=inflow;
   ball.visible=size>.002;ball.position.copy(at);const big=size*1.25;ball.scale.set(big*(1+squash*.8),big*(1-squash*.55),big*(1+squash*.8));
   core.material.uniforms.uAmount.value=Math.min(1,size*1.6);shell.material.uniforms.uAmount.value=Math.min(1,size*1.3);shared.uHeat.value=heat;
   whirl.visible=size>.002;whirl.position.copy(at);whirl.scale.setScalar(.72*size*(1+heat*.25));whirlMaterial.uniforms.uAmount.value=Math.min(1,size*1.2);whirlMaterial.uniforms.uSpin.value=spin;whirl.userData.billboard=true;
   glow.visible=size>.002;glow.position.copy(at);glow.scale.setScalar(1.5*size*(1+heat*.4));glowMaterial.uniforms.uAmount.value=Math.min(1,size)*(1+heat*.6);
  },
  // The strike: sparks burst from `at`, mostly along the plane of the rift
  // (its orientation `quaternion`) and a little towards the camera.
  burst(at,quaternion){
   state.inflow=0;state.quaternion.copy(quaternion);
   live.forEach(s=>{
    s.spark=true;s.u=0;s.life=.3+Math.random()*.45;s.from.copy(at);
    const angle=Math.random()*Math.PI*2,speed=2.2+Math.random()*4.2;
    s.velocity.set(Math.cos(angle)*speed,Math.sin(angle)*speed,(Math.random()*.9+.1)*speed*.45).applyQuaternion(quaternion);
   });
  },
  // After the strike: the ball is gone and its whirl lies flat on the rift,
  // `size` metres across at `at`, fading with `amount`; `flash` 0…1 the
  // glow of the hit.
  vortex({at,quaternion,size,amount,flash=0}){
   group.visible=true;ball.visible=false;state.inflow=0;
   whirl.visible=amount>.002;whirl.position.copy(at);whirl.quaternion.copy(quaternion);whirl.scale.setScalar(size);whirlMaterial.uniforms.uAmount.value=amount;whirlMaterial.uniforms.uSpin.value=1.4;whirl.userData.billboard=false;
   glow.visible=flash>.002;glow.position.copy(at);glow.scale.setScalar(1.2+flash*3.2);glowMaterial.uniforms.uAmount.value=flash*1.6;
  },
  // Every frame while shown: particles, billboards and time.
  step(dt,time,camera){
   if(!group.visible)return;shared.uTime.value=time;
   facing.copy(camera.quaternion);glow.quaternion.copy(facing);if(whirl.userData.billboard)whirl.quaternion.copy(facing);
   const moving=stepStreaks(dt);streaks.visible=moving;
   if(!moving&&!ball.visible&&!whirl.visible&&!glow.visible)group.visible=false;
  },
  hide,
  get busy(){return group.visible;},
 };
}
