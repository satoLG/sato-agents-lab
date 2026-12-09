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
uniform float uOpen,uTime,uTear;uniform vec2 uRadius;
varying vec2 vPlane;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
// Edge of the portal: negative inside, with a slow living wobble.
float rift(vec2 p){
 float a=atan(p.y,p.x),wobble=.012*sin(a*5.+uTime*2.1)+.007*sin(a*9.-uTime*3.3);
 return length(p/max(uRadius,vec2(1e-4)))+wobble-1.;
}`;
const planeVertex='varying vec2 vPlane;void main(){vPlane=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const screenVertex='void main(){gl_Position=vec4(position.xy,.99999,1.);}';
const DEEP='vec3(.13,.42,1.)',CYAN='vec3(.58,.86,.91)';

export function createPortal(world){
 const uniforms={uOpen:{value:0},uRadius:{value:new T.Vector2()},uTime:{value:0},uTear:{value:0},uGlow:{value:1},uFloor:{value:-1e3},uCeil:{value:1e3},uOn:{value:1}};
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
 vec3 color=mix(mix(${DEEP},${CYAN},swirl*.8),vec3(1.),core*.65);
 gl_FragColor=vec4(color*alpha,alpha);
}`}));
 rim.name='portal-rim';rim.position.z=.02;rim.renderOrder=20;group.add(rim);
 // Below the ground the edge is only seen once the ground in front gives way
 // (see home-scene.js). There the ground would hide it, so this copy skips
 // the depth test and is kept by the scene to the hole it cut.
 const rimBelow=new T.Mesh(plane,rim.material.clone());const below={value:0};
 rimBelow.material.uniforms={...uniforms,uFloor:{value:-1e3},uCeil:uniforms.uFloor,uOn:below};rimBelow.material.depthTest=false;
 rimBelow.name='portal-rim-below';rimBelow.position.z=.02;rimBelow.renderOrder=21;group.add(rimBelow);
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
  set({open,time,tear,glow=1}){uniforms.uOpen.value=open;uniforms.uRadius.value.set(...riftRadii(open));uniforms.uTime.value=time;uniforms.uTear.value=tear;uniforms.uGlow.value=glow;},
  set flash(value){flash.uFlash.value=value;glitch.visible=value>.001;},get flash(){return flash.uFlash.value;},
 };
}
