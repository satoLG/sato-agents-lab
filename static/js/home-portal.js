import * as T from '../vendor/three.module.min.js';

// A rift "in the matrix" behind the companion. The scene draws the next
// scenario first; this mask then writes depth only inside the rift, so the
// current scenario covers everything except that hole. No render target and
// no stencil: the view through the rift is the real next world, lit as it
// will be after the crossing.
// The portal is a smooth upright oval. Its size comes from riftRadii(), shared
// with the scene so its screen-cover test and ground cut follow the same shape.
export const riftRadii=open=>[1.02*open,1.62*open];
const shape=`
uniform float uOpen,uTime,uTear,uJag;uniform vec2 uRadius,uShift;
varying vec2 vPlane;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
// Broken open by the robot's strike, the hole has the outline of a smashed
// wall (uJag): straight edges between 13 corners at random depths, with
// smaller notches between them, centred where the strike landed (uShift
// from the oval's centre, normally zero). It smooths into the oval as uJag
// falls. SHARDS is the number of big cracks round it.
const float SHARDS=7.;
float corners(float a,float n,float k){float s=(a+3.14159265)/6.2831853*n,i=floor(s);return mix(hash(vec2(i,k)),hash(vec2(mod(i+1.,n),k)),s-i);}
float shard(float a){return .7*corners(a,13.,4.1)+.3*corners(a,29.,8.3);}
// Edge of the portal: negative inside, with a slow living wobble.
float rift(vec2 p){
 p-=uShift;float a=atan(p.y,p.x),wobble=.012*sin(a*5.+uTime*2.1)+.007*sin(a*9.-uTime*3.3);
 return length(p/max(uRadius,vec2(1e-4)))*(1.+uJag*(shard(a)*1.4-.45))+wobble-1.;
}`;
const planeVertex='varying vec2 vPlane;void main(){vPlane=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const screenVertex='void main(){gl_Position=vec4(position.xy,.99999,1.);}';
const DEEP='vec3(.13,.42,1.)',CYAN='vec3(.58,.86,.91)';

export function createPortal(world){
 const uniforms={uOpen:{value:0},uRadius:{value:new T.Vector2()},uShift:{value:new T.Vector2()},uJag:{value:0},uTime:{value:0},uTear:{value:0},uGlow:{value:1},uFloor:{value:-1e3},uCeil:{value:1e3},uOn:{value:1}};
 const group=new T.Group();group.name='scenario-portal';group.visible=false;world.add(group);
 const plane=new T.PlaneGeometry(70,70);
 const mask=new T.Mesh(plane,new T.ShaderMaterial({uniforms,vertexShader:planeVertex,fragmentShader:shape+'void main(){if(rift(vPlane)>0.)discard;gl_FragColor=vec4(0.);}',colorWrite:false}));
 mask.name='portal-mask';mask.renderOrder=-1000;group.add(mask);
 // Flickering blocks around the edge and code rain falling beside it.
 const rim=new T.Mesh(plane,new T.ShaderMaterial({uniforms,vertexShader:planeVertex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,premultipliedAlpha:true,toneMapped:false,fragmentShader:shape+`
uniform float uGlow,uFloor,uCeil,uOn;
void main(){
 // Above the ground only; the part below is drawn by rimBelow.
 if(uOn<.5||vPlane.y<uFloor||vPlane.y>uCeil)discard;
 float h=rift(vPlane),a=atan(vPlane.y,vPlane.x);
 // A bright core on the edge, a soft halo outside, a faint glow inside,
 // brightened by bands that swirl around the oval.
 float swirl=.62+.38*sin(a*6.-uTime*3.2+length(vPlane)*2.4);
 float core=smoothstep(.05,0.,abs(h)),halo=exp(-max(h,0.)*10.)*step(0.,h),inner=smoothstep(-.18,0.,h)*step(h,0.);
 float alpha=(core*.95+halo*.55*swirl+inner*.32*swirl)*uGlow;
 // Freshly torn, the edge burns white.
 alpha*=1.+uJag*.8;
 vec3 color=mix(mix(${DEEP},${CYAN},swirl*.8),vec3(1.),min(1.,core*.65+uJag*.5));
 gl_FragColor=vec4(color*alpha,alpha);
}`}));
 rim.name='portal-rim';rim.position.z=.02;rim.renderOrder=20;group.add(rim);
 // Below the ground the edge is only seen once the ground in front gives way
 // (see home-scene.js). There the ground would hide it, so this copy skips
 // the depth test and is kept by the scene to the hole it cut.
 const rimBelow=new T.Mesh(plane,rim.material.clone());const below={value:0};
 rimBelow.material.uniforms={...uniforms,uFloor:{value:-1e3},uCeil:uniforms.uFloor,uOn:below};rimBelow.material.depthTest=false;
 rimBelow.name='portal-rim-below';rimBelow.position.z=.02;rimBelow.renderOrder=21;group.add(rimBelow);

 // Where the strike lands, the wall of space breaks like thick glass: a few
 // heavy cracks run out from the point of impact (uOrigin) in straight,
 // broken segments, with rings of shorter cracks round the hit, the space
 // round it dulled as if bruised, and a shock wave spreading from it. Inside
 // the torn hole a dark band along its edge gives the wall its thickness.
 // uTear grows the cracks, uFade dims them once the rift takes them in; uAge
 // is the time since the hit. Drawn over (not added to) what is behind, so
 // the cracks can be dark as well as bright.
 const crackUniforms={...uniforms,uOrigin:{value:new T.Vector2()},uFade:{value:0},uAge:{value:0}};
 const crack=new T.Mesh(new T.PlaneGeometry(11,11),new T.ShaderMaterial({uniforms:crackUniforms,vertexShader:planeVertex,transparent:true,depthWrite:false,premultipliedAlpha:true,toneMapped:false,fragmentShader:shape+`
uniform vec2 uOrigin;uniform float uFade,uAge;
float segment(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}
void main(){
 if(uFade<.002)discard;
 float h=rift(vPlane);vec2 p=vPlane-uOrigin;float r=length(p);
 const vec3 DARK=vec3(.01,.025,.07);
 if(h<0.){
  // The broken wall's thickness, just inside the hole's edge.
  float band=1.-smoothstep(0.,.16+.1*uJag,-h),a=band*.82*uFade;
  gl_FragColor=vec4(mix(DARK,${CYAN}*.5,smoothstep(.035,0.,-h)*.5)*a,a);return;
 }
 // Distance to the nearest crack, in units of its own width.
 float c=1e3;
 for(float i=0.;i<SHARDS;i++){
  float angle=(i+.5*hash(vec2(i,9.)))/SHARDS*6.2831853-3.14159265,len=(1.2+1.5*hash(vec2(i,2.)))*uTear;
  vec2 a=vec2(0.),fork=vec2(0.);float forkAngle=0.;
  for(float j=0.;j<3.;j++){
   angle+=(hash(vec2(i,j+11.))-.5)*.75;vec2 b=a+vec2(cos(angle),sin(angle))*len/3.;
   c=min(c,segment(p,a,b)/mix(.055,.014,(j+.5)/3.));
   if(j==0.){fork=b;forkAngle=angle+(hash(vec2(i,30.))<.5?-1.:1.)*(.5+.4*hash(vec2(i,31.)));}
   a=b;
  }
  // A thinner crack forks off where the first piece ends.
  vec2 f=fork+vec2(cos(forkAngle),sin(forkAngle))*len*.22,g=f+vec2(cos(forkAngle+.3),sin(forkAngle+.3))*len*.16;
  c=min(c,min(segment(p,fork,f)/.022,segment(p,f,g)/.012));
 }
 // Rings of shorter cracks round the hit, broken into a few arcs.
 float a=atan(p.y,p.x),cell=floor((a+3.14159265)/6.2831853*11.);
 for(float k=0.;k<2.;k++){
  float ring=(.34+.42*k)*uTear*(1.+.12*(hash(vec2(cell,k+40.))-.5)),keep=step(.3,hash(vec2(cell,k+50.)));
  c=min(c,mix(1e3,abs(r-ring)/.016,keep));
 }
 float core=smoothstep(1.,.35,c),edge=smoothstep(2.8,1.,c)-core,halo=exp(-c*.35);
 // The space round the hit, dulled.
 float bruise=(1.-smoothstep(.2,1.,r/max(uTear,.01)))*.22;
 float alpha=max(core,edge*.7+bruise),wave=exp(-pow((r-uAge*5.5)*7.,2.))*exp(-uAge*3.5);
 vec3 color=DARK*(edge*.7+bruise)+mix(${CYAN},vec3(1.),.65)*core+${DEEP}*halo*.25+${CYAN}*wave*.7;
 gl_FragColor=vec4(color,alpha)*uFade;
}`}));
 crack.name='portal-crack';crack.position.z=.03;crack.renderOrder=22;group.add(crack);
 const screen=new T.BufferGeometry();screen.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 // The default scenario has no backdrop: outside the rift this clears the
 // next world back to the transparent page behind the canvas.
 const eraser=new T.Mesh(screen,new T.ShaderMaterial({vertexShader:screenVertex,fragmentShader:'void main(){gl_FragColor=vec4(0.);}',blending:T.NoBlending,depthWrite:false,toneMapped:false}));
 eraser.name='portal-eraser';eraser.frustumCulled=false;eraser.renderOrder=-999;eraser.visible=false;world.add(eraser);
 // Screen-wide block noise and torn rows, used as a flash on the crossing.
 const flash={uFlash:{value:0},uTime:uniforms.uTime};
 const glitch=new T.Mesh(screen,new T.ShaderMaterial({uniforms:flash,vertexShader:screenVertex,transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,premultipliedAlpha:true,toneMapped:false,fragmentShader:`
uniform float uFlash,uTime;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
 vec2 f=gl_FragCoord.xy;float row=floor(f.y/5.),tick=floor(uTime*20.);
 f.x+=(hash(vec2(row,tick))-.5)*48.;vec2 cell=floor(f/vec2(6.,3.));
 float on=step(1.-uFlash*.2,hash(cell+tick*1.3)),bar=step(.97-uFlash*.12,hash(vec2(row,tick+5.)));
 float a=uFlash*(on*.55+bar*.22);
 gl_FragColor=vec4(mix(${DEEP},${CYAN},hash(cell*1.7))*a,a);
}`}));
 glitch.name='portal-glitch';glitch.frustumCulled=false;glitch.renderOrder=999;glitch.visible=false;world.add(glitch);
 return {group,eraser,glitch,
  place(x,y,z,yaw,floor=y-1e3){group.position.set(x,y,z);group.rotation.set(0,yaw,0);uniforms.uFloor.value=floor-y;},
  // The planes that keep the edge below the ground to the hole (set once, so
  // its program compiles with the rest of the rift), and whether it shows.
  keepBelow(planes){rimBelow.material.clippingPlanes=planes;},
  set below(on){below.value=on?1:0;},
  // open: size of the oval; tear: how far the cracks have run; jag: how
  // broken the hole's outline still is; shift: where the hole is centred
  // (the strike's spot, easing to the oval's centre); origin: where the
  // strike landed; fade: how bright the cracks still are; age: time since it.
  set({open,time,tear=0,glow=1,jag=0,shift=null,origin=null,fade=0,age=0}){
   uniforms.uOpen.value=open;uniforms.uRadius.value.set(...riftRadii(open));uniforms.uTime.value=time;uniforms.uTear.value=tear;uniforms.uGlow.value=glow;uniforms.uJag.value=jag;
   if(shift)uniforms.uShift.value.copy(shift);else uniforms.uShift.value.set(0,0);if(origin)crackUniforms.uOrigin.value.copy(origin);
   crackUniforms.uFade.value=fade;crackUniforms.uAge.value=age;crack.visible=fade>.002;
  },
  set flash(value){flash.uFlash.value=value;glitch.visible=value>.001;},get flash(){return flash.uFlash.value;},
 };
}
