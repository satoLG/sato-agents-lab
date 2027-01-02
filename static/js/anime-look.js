import * as T from '../vendor/three.module.min.js';
import {GLASS_FRAGMENT,GLASS_VERTEX} from './crt-glass.js';
import {sceneNight} from './scene-night.js';
import {shadowEdge} from './robot-shadow.js';
import {setLook} from './cel-cast.js';

// The retro anime look (ADR 0042): the robot becomes a painted cel over a
// painted background, and the whole frame goes through old film. Nothing of
// the scene is rebuilt. The robot wears cel materials while the look is on,
// the world is drawn into a texture instead of the canvas, and a few full
// screen passes turn that texture into the frame.
//
// The alpha of that texture says what each pixel is: 1 is background, 0 is
// the page behind the canvas (the default scenario has no backdrop) and
// anything below .9 is a piece of the robot, each piece with a number of its
// own, so ink lines can run between them.
//
// One thing is printed after the film instead of under it: the old computer's
// screen, which has to be read (ADR 0050, see `crispFragment`).
//
// It is the only look of the scene (ADR 0047). Where it cannot run, the scene is
// shown as it is.
const DRAWINGS=12,FILM=24;
const NOISE=`
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
const PIECES=[.50,.30,.70,.20,.60,.40,.80,.10];
// Light and shadow of the cel: by day, at night under a lamp, at night outside.
const TONES={
 day:{lit:new T.Color(1.08,1.04,.96),shade:new T.Color(.40,.40,.60)},
 lamp:{lit:new T.Color(.62,.44,.34),shade:new T.Color(.24,.16,.24)},
 moon:{lit:new T.Color(.15,.22,.43),shade:new T.Color(.05,.08,.20)},
};

// A material of the robot as a cel: flat colour, a hard step between light
// and shadow, and its piece number in the alpha. `userData.celShade` tints its
// shadow, for the colours a cool grey turns to mud (yellow).
function celOf(source,piece,shared){
 const material=source.clone(),before=source.onBeforeCompile,tint=source.userData.celShade||null;
 // Fog never reaches the robot, and without it one program does for every scenario.
 material.toneMapped=false;material.fog=false;
 material.onBeforeCompile=(shader,renderer)=>{
  before.call(material,shader,renderer);Object.assign(shader.uniforms,shared);
  shader.fragmentShader=`uniform float uSeed,uPlain;uniform vec2 uAnchor;uniform vec3 uKey,uLit,uShade;${NOISE}\n`+shader.fragmentShader
   // A little of the texture is left, the rest is one flat tone.
   .replace('#include <map_fragment>',`#ifdef USE_MAP
    {vec4 broad=texture2D(map,vMapUv,4.),sharp=texture2D(map,vMapUv);diffuseColor*=vec4(mix(broad.rgb,sharp.rgb,.12),sharp.a);}
   #endif`)
   .replace('#include <opaque_fragment>',`{
    vec3 key=normalize((viewMatrix*vec4(uKey,0.)).xyz);
    float l=dot(normal,key)+(vn((gl_FragCoord.xy-uAnchor)/46.+90.+uSeed)-.5)*.13;
    float lit=smoothstep(.10,.125,l),deep=1.-smoothstep(-.42,-.395,l),high=smoothstep(.90,.915,l);
    vec3 c=diffuseColor.rgb,dark=c*uShade${tint?`*vec3(${tint.map(v=>v.toFixed(2))})`:''},tone=mix(dark,c*uLit,lit);
    tone=mix(tone,dark*vec3(.72,.7,.86),deep);outgoingLight=mix(tone,min(tone*1.18+.05,vec3(1.)),high);
   }
   #include <opaque_fragment>`)
   // Drawn straight to the canvas (uPlain), it is as solid as anything else.
   .replace('#include <dithering_fragment>',`#include <dithering_fragment>\ngl_FragColor.a=mix(${piece.toFixed(3)},1.,uPlain);`);
 };
 material.customProgramCacheKey=()=>`${source.customProgramCacheKey()}-cel-${piece}${tint||''}`;
 return material;
}

// Brush strokes that tile: two directions to smear along and how thick the paint is.
function brushTexture(){
 const n=512,canvas=document.createElement('canvas');canvas.width=canvas.height=n;
 const x=canvas.getContext('2d');x.fillStyle='#808080';x.fillRect(0,0,n,n);
 let seed=11;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let i=0;i<1500;i++){
  const at=[random()*n,random()*n],angle=(random()-.5)*1.1+.35,long=36+random()*80,wide=6+random()*15;
  const color=[random()*255,random()*255,70+random()*115].map(v=>v|0).join();
  for(const ox of [-n,0,n])for(const oy of [-n,0,n]){
   if(Math.abs(at[0]+ox-n/2)>n/2+80||Math.abs(at[1]+oy-n/2)>n/2+80)continue;
   x.save();x.translate(at[0]+ox,at[1]+oy);x.rotate(angle);x.fillStyle=`rgb(${color})`;
   for(let k=0;k<7;k++){x.globalAlpha=.10+.16*((k*37%7)/7);x.beginPath();x.ellipse(0,(k/7-.5)*wide,long*(.8+.2*((k*53%7)/7))/2,wide/9,0,0,7);x.fill();}
   x.restore();
  }
 }
 const texture=new T.CanvasTexture(canvas);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.colorSpace=T.NoColorSpace;texture.minFilter=T.LinearMipmapLinearFilter;return texture;
}
// The robot's shadow with a hard, slightly uneven edge.
function hardShadow(){
 const n=128,data=new Uint8Array(n*n*4).fill(255);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const dx=x-63.5,dy=y-63.5,r=Math.hypot(dx,dy)/63.5+Math.sin(Math.atan2(dy,dx)*5)*.012;data[(y*n+x)*4+3]=255*Math.max(0,Math.min(1,(.60-r)*22));}
 const texture=new T.DataTexture(data,n,n);texture.magFilter=T.LinearFilter;texture.needsUpdate=true;return texture;
}

const screenVertex='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const paintFragment=`varying vec2 u;${NOISE}
uniform sampler2D tScene,tDepth,tBrush;uniform vec2 px,uAnchor;uniform mat4 uUnproject;uniform vec3 uEye;uniform float uSeed,uScale,uFolds;
float cel(vec2 p){float a=textureLod(tScene,p,0.).a;return (1.-smoothstep(.9,.97,a))*step(.05,a);}
vec3 spot(vec2 p,float d){vec4 v=uUnproject*vec4(p*2.-1.,d*2.-1.,1.);return v.xyz/v.w;}
float away(vec2 p){return distance(spot(p,textureLod(tDepth,p,0.).r),uEye);}
void main(){
 vec4 here=textureLod(tScene,u,0.);float d=textureLod(tDepth,u,0.).r,mask=cel(u);vec3 col=here.rgb;
 if(mask<.99&&here.a>.05){
  vec3 world=spot(u,d);float far=distance(world,uEye);
  // The strokes belong to the world, so they never slide as the camera moves;
  // their size follows the distance in octaves.
  vec2 q=vec2(world.x+.73*world.y,world.z+.61*world.y)/exp2(floor(log2(max(far,1.5))))*.62;
  if(d>=.99999){vec3 way=normalize(world-uEye);q=vec2(atan(way.x,-way.z)*2.4,way.y*3.2);}
  vec3 brush=textureLod(tBrush,q,1.).rgb-.5;
  vec2 at=u+brush.xy*px*5.5*uScale;if(cel(at)>.01)at=u;
  // A small Kuwahara filter: of the four corners round the pixel, the calmest
  // one gives its mean colour, so detail melts into patches with clean edges.
  vec3 paint=here.rgb;float calmest=1e9;
  for(int s=0;s<4;s++){
   vec2 way=vec2(s==0||s==3?-1.:1.,s<2?-1.:1.);vec3 m=vec3(0.),v=vec3(0.);float n=0.;
   for(int i=0;i<TAPS;i++)for(int j=0;j<TAPS;j++){vec4 c=textureLod(tScene,at+way*vec2(float(i),float(j))*px*SPREAD*uScale,0.);float k=step(.93,c.a)+1e-4;m+=c.rgb*k;v+=c.rgb*c.rgb*k;n+=k;}
   m/=n;v=abs(v/n-m*m);float e=v.r+v.g+v.b;if(e<calmest){calmest=e;paint=m;}
  }
  float g=dot(paint,vec3(.3,.59,.11));paint*=1.+brush.z*.30*(1.-.5*g);
  // Gouache: the tones gather in steps, and the stroke moves where a step falls.
  float level=g*9.+brush.z*1.6,tone=(floor(level)+smoothstep(.3,.7,fract(level))-brush.z*1.6)/9.;
  paint*=mix(1.,clamp(tone/max(g,.04),.7,1.35),.5);
  // The cel lies on the painting and throws a thin shadow on it.
  paint*=1.-.26*(cel(u+vec2(-5.,6.)*px*uScale)*.6+cel(u+vec2(-3.,3.5)*px*uScale)*.4);
  col=mix(paint,col,mask);
 }
 // What has depth is solid; only light and glass let the page show through.
 float solid=d<.99999?1.:here.a;
 // Ink round the robot, between its pieces and along its folds: uneven, with gaps.
 vec2 ink=u/px-uAnchor+4000.,p=u+(vec2(vn(ink/38.+uSeed),vn(ink/38.+17.+uSeed))-.5)*1.8*uScale*px,reach=3.*px*uScale;
 float near=max(max(cel(p+vec2(reach.x,0.)),cel(p-vec2(reach.x,0.))),max(cel(p+vec2(0.,reach.y)),cel(p-vec2(0.,reach.y))));
 if(near>.01){
  float thick=(.75+.75*vn(ink/60.+uSeed))*uScale,edge=0.,a0=textureLod(tScene,p,0.).a,z0=away(p);
  for(int i=0;i<8;i++){
   float t=float(i)*.7854;vec2 o=vec2(cos(t),sin(t))*px*thick*1.35;float a=textureLod(tScene,p+o,0.).a;
   edge+=smoothstep(.05,.12,abs(a-a0))+smoothstep(.012,.03,abs(away(p+o)+away(p-o)-2.*z0)/z0*step(min(a,a0),.9))*uFolds;
  }
  float line=smoothstep(1.2,3.2,edge)*(1.-.75*smoothstep(.74,.86,vn(ink/21.+uSeed*.6)))*.93;
  col=mix(col,vec3(.115,.07,.10),line);solid=max(solid,line);
 }
 gl_FragColor=vec4(col,solid);
}`;
const brightFragment=`varying vec2 u;uniform sampler2D tPaint;uniform vec2 px;uniform float uNight;
void main(){
 vec3 c=vec3(0.);for(int i=0;i<4;i++)c+=texture2D(tPaint,u+(vec2(i%2,i/2)-.5)*px*2.).rgb*.25;
 float peak=max(c.r,max(c.g,c.b)),l=dot(c,vec3(.3,.59,.11));
 gl_FragColor=vec4(c*smoothstep(mix(.86,.52,uNight),mix(1.,.85,uNight),mix(l,peak,mix(.25,.7,uNight))),1.);
}`;
const blurFragment=`varying vec2 u;uniform sampler2D tFrom;uniform vec2 uStep;
void main(){
 vec3 c=texture2D(tFrom,u).rgb*.227;
 c+=(texture2D(tFrom,u+uStep*1.385).rgb+texture2D(tFrom,u-uStep*1.385).rgb)*.316;
 c+=(texture2D(tFrom,u+uStep*3.231).rgb+texture2D(tFrom,u-uStep*3.231).rgb)*.0703;
 gl_FragColor=vec4(c,1.);
}`;
// The colour of the film: more contrast, blacks lifted and cold, whites warm.
const PRINT=`
vec3 printed(vec3 col){
 col=mix(col,col*col*(3.-2.*col),.28);col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,.93);
 return col*vec3(1.,.972,.905)+vec3(.030,.026,.048)*(1.-col);
}`;
const filmFragment=`varying vec2 u;${NOISE}${PRINT}
uniform sampler2D tPaint,tGlow,tHalo;uniform vec2 px;uniform float uFrame,uNight,uScale;
void main(){
 // Printed a touch soft, the red and the blue not quite on top of the green.
 vec2 c=u-.5,shift=c*dot(c,c)*.005+vec2(.45,0.)*px*uScale,soft=px*.4*uScale;
 vec4 frame=(texture2D(tPaint,u+soft)+texture2D(tPaint,u-soft))*.5;float solid=frame.a;
 if(solid<.004){gl_FragColor=vec4(0.);return;}
 vec3 col=frame.rgb;
 col.r=mix(col.r,texture2D(tPaint,u+shift).r,.85);col.b=mix(col.b,texture2D(tPaint,u-shift).b,.85);col=min(col/solid,vec3(1.));
 // Light bleeds through the film, and red furthest.
 vec3 glow=texture2D(tGlow,u).rgb,halo=texture2D(tHalo,u).rgb;float l=dot(col,vec3(.3,.59,.11));
 col+=(1.-col)*(glow*mix(.22,.6,uNight)+halo*vec3(1.,.42,.22)*mix(.20,.55,uNight))*(1.-.75*smoothstep(.75,1.,l));
 col=printed(col);
 vec2 grain=floor(u/px/(1.35*uScale));
 col+=(h21(grain+uFrame*7.13)+h21(grain*1.7+3.+uFrame*3.7)-1.)*.052*(1.-.55*l);
 col*=1.-dot(c,c)*.30;gl_FragColor=vec4(clamp(col,0.,1.)*solid,solid);
}`;

// The old computer's screen, drawn again over the finished frame: straight
// from its picture, at the full size of the canvas, with the film's colours
// but none of its brush, softness or colour shift. It shows only where the
// scene's depth says the screen itself is what is seen, and it stops short of
// the robot, so the ink round it stays whole.
const crispVertex=`${GLASS_VERTEX}
void main(){glassVertex();gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const crispFragment=`${NOISE}${PRINT}${GLASS_FRAGMENT}
uniform sampler2D map,tScene,tDepth,tGlow,tHalo;uniform vec2 px,uReach;uniform float uFrame,uNight,uScale,uAmount;
float cel(vec2 p){float a=textureLod(tScene,p,0.).a;return (1.-smoothstep(.9,.97,a))*step(.05,a);}
float shown(vec2 p){float z=textureLod(tDepth,p,0.).r*2.-1.;return step(abs(2.*uReach.x*uReach.y/(uReach.y+uReach.x-z*(uReach.y-uReach.x))-vGlassDepth),.035);}
void main(){
 vec2 u=gl_FragCoord.xy*px,o=px*.6;
 vec3 col=glassScreen(map,uNight);
 float seen=(shown(u+vec2(o.x,o.y*.4))+shown(u+vec2(-o.x*.4,o.y))+shown(u-vec2(o.x,o.y*.4))+shown(u+vec2(o.x*.4,-o.y)))*.25;
 float robot=cel(u);vec2 reach=px*uScale;
 for(int i=0;i<8;i++){float t=float(i)*.7854;robot=max(robot,cel(u+vec2(cos(t),sin(t))*reach*3.6));}
 vec2 border=min(vGlassUv,1.-vGlassUv)/max(fwidth(vGlassUv),vec2(1e-5));
 float amount=uAmount*seen*(1.-robot)*clamp(min(border.x,border.y),0.,1.);
 if(amount<.004)discard;
 col=sRGBTransferOETF(vec4(min(col,vec3(1.)),1.)).rgb;
 col*=1.-.26*(cel(u+vec2(-5.,6.)*reach)*.6+cel(u+vec2(-3.,3.5)*reach)*.4);
 // A trace of the light that bleeds and of the grain, to sit in the same film.
 float l=dot(col,vec3(.3,.59,.11));
 col+=(1.-col)*(textureLod(tGlow,u,0.).rgb*mix(.05,.12,uNight)+textureLod(tHalo,u,0.).rgb*vec3(1.,.42,.22)*mix(.04,.12,uNight));
 col=printed(col);vec2 grain=floor(u/px/(1.35*uScale)),c=u-.5;
 col+=(h21(grain+uFrame*7.13)+h21(grain*1.7+3.+uFrame*3.7)-1.)*.016*(1.-.55*l);
 gl_FragColor=vec4(clamp(col*(1.-dot(c,c)*.30),0.,1.),amount);
}`;

// light: fewer samples and a smaller filter, for phones. samples: MSAA of the
// world's texture. reduced: whether the visitor asked for less motion, which
// stills the grain and the ink. onFail: the graphics driver refused a shader.
export function createAnimeLook(renderer,{world,rig,parts=[],light=false,samples=4,reduced=()=>false,onFail}={}){
 const shared={uSeed:{value:0},uPlain:{value:1},uAnchor:{value:new T.Vector2()},uKey:{value:new T.Vector3(-.42,.7,.57)},uLit:{value:new T.Color()},uShade:{value:new T.Color()}};
 const px={value:new T.Vector2()},scale={value:1},night={value:0},tPaint={value:null};
 const quad=new T.Mesh(new T.PlaneGeometry(2,2)),flat=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false;flat.add(quad);
 const pass=(fragmentShader,uniforms,defines={})=>new T.ShaderMaterial({vertexShader:screenVertex,fragmentShader,uniforms,defines,depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped:false});
 const brush=brushTexture();
 const paint=pass(paintFragment,{tScene:{value:null},tDepth:{value:null},tBrush:{value:brush},px,uUnproject:{value:new T.Matrix4()},uEye:{value:new T.Vector3()},uScale:scale,uFolds:{value:1},uSeed:shared.uSeed,uAnchor:shared.uAnchor},light?{TAPS:2,SPREAD:'1.7'}:{TAPS:3,SPREAD:'1.1'});
 const bright=pass(brightFragment,{tPaint,px,uNight:night}),blur=pass(blurFragment,{tFrom:{value:null},uStep:{value:new T.Vector2()}});
 const film=pass(filmFragment,{tPaint,tGlow:{value:null},tHalo:{value:null},px,uFrame:{value:0},uNight:night,uScale:scale});
 const {tGlow,tHalo,uFrame}=film.uniforms;
 const crisp=new T.ShaderMaterial({vertexShader:crispVertex,fragmentShader:crispFragment,depthTest:false,depthWrite:false,transparent:true,toneMapped:false,
  uniforms:{map:{value:null},tScene:paint.uniforms.tScene,tDepth:paint.uniforms.tDepth,tGlow,tHalo,px,uReach:{value:new T.Vector2()},uFrame,uNight:sceneNight.uNight,uScale:scale,uAmount:{value:0}}});
 const pane=new T.Mesh(quad.geometry,crisp),front=new T.Scene();pane.frustumCulled=false;pane.matrixAutoUpdate=front.matrixWorldAutoUpdate=false;front.add(pane);
 // Drawn once with nothing to show, its shader is ready before it is needed.
 let paneReady=false;
 function printCrisp(camera,screen,amount){
  if(!screen||amount<.004){if(paneReady)return;pane.geometry=quad.geometry;crisp.uniforms.uAmount.value=0;}
  else{pane.geometry=screen.geometry;pane.matrixWorld.copy(screen.matrixWorld);crisp.uniforms.map.value=screen.material.map;crisp.uniforms.uAmount.value=amount;}
  paneReady=true;crisp.uniforms.uReach.value.set(camera.near,camera.far);
  renderer.autoClear=false;renderer.setRenderTarget(null);renderer.render(front,camera);
 }

 // The textures follow the canvas; they exist only while the look is on.
 let targets=null,width=0,height=0;const canvas=new T.Vector2();
 function fit(){
  renderer.getDrawingBufferSize(canvas);if(targets&&canvas.x===width&&canvas.y===height)return;
  drop();width=canvas.x;height=canvas.y;
  const plain=by=>new T.WebGLRenderTarget(Math.max(1,width>>by),Math.max(1,height>>by),{depthBuffer:false});
  const scene=new T.WebGLRenderTarget(width,height,{samples,colorSpace:T.SRGBColorSpace,internalFormat:'RGBA8',depthTexture:new T.DepthTexture(width,height,T.UnsignedIntType)});
  // Drawn like the canvas: same tone mapping, same colours, same programs.
  scene.isXRRenderTarget=true;
  targets={scene,paint:plain(0),glow:[plain(2),plain(2)],halo:[plain(4),plain(4)]};
  px.value.set(1/width,1/height);scale.value=Math.max(.7,height/1100);
 }
 function drop(){if(!targets)return;targets.scene.depthTexture.dispose();for(const target of [targets.scene,targets.paint,...targets.glow,...targets.halo])target.dispose();targets=null;}
 const run=(material,to)=>{quad.material=material;renderer.setRenderTarget(to);renderer.render(flat,eye);};
 function soften(from,[a,b],reach){
  const {tFrom,uStep}=blur.uniforms;
  tFrom.value=from.texture;uStep.value.set(reach/a.width,0);run(blur,b);
  tFrom.value=b.texture;uStep.value.set(0,reach/a.height);run(blur,a);
 }

 let on=false;
 // The robot's cels: one for each material, and one more for its arms and its
 // feet, so the ink runs between them and the body.
 const swaps=[],cels=new Map(),visors=[];
 const dress=root=>root.traverse(o=>{
  if(!o.isMesh)return;const from=o.material;
  if(from.isShaderMaterial){visors.push(from);if(on)visorBlend(from,true);return;}
  if(!from.isMeshStandardMaterial)return;
  const key=from.uuid+(/arm/.test(o.name)?'arm':/foot/.test(o.name)?'foot':'');
  if(!cels.has(key))cels.set(key,celOf(from,PIECES[cels.size%PIECES.length],shared));
  swaps.push({o,from,to:cels.get(key)});if(on)o.material=cels.get(key);
 });
 const hardMap=hardShadow();
 // The visor blends over the head and leaves the head's number in the alpha.
 function visorBlend(material,on){material.blending=on?T.CustomBlending:T.NormalBlending;material.blendSrc=T.SrcAlphaFactor;material.blendDst=T.OneMinusSrcAlphaFactor;material.blendSrcAlpha=on?T.ZeroFactor:null;material.blendDstAlpha=on?T.OneFactor:null;}

 // The robot is redrawn 12 times a second, like the cartoons; in between it
 // shows the same drawing, carried along by where it is. Only what is shown
 // is held: cloth, gaze and steps go on at every frame, or the cloth would
 // whip about. The feet are left out, to stay planted on the ground.
 const actors=[];
 function follow(root){
  const held=[];
  root.traverse(o=>{if(!o.isMesh||/foot|sole/.test(o.name))return;const cloth=o.geometry.attributes.position.usage!==T.StaticDrawUsage;held.push({o,at:new T.Matrix4(),live:o.geometry,shown:cloth?o.geometry.clone():null});});
  actors.push({root,held,drawing:-1});
 }
 const inverse=new T.Matrix4();let holding=false;
 const seenAt=root=>{for(let o=root;o;o=o.parent)if(!o.visible)return false;return true;};
 function hold(time){
  const now=Math.floor(time*DRAWINGS+1e-4);
  for(const actor of actors){
   const {root,held}=actor;actor.held12=seenAt(root);if(!actor.held12){actor.drawing=-1;continue;}
   if(now!==actor.drawing){
    actor.drawing=now;inverse.copy(root.matrixWorld).invert();
    for(const h of held){
     h.at.multiplyMatrices(inverse,h.o.matrixWorld);
     if(h.shown)for(const name of ['position','normal']){
      const live=h.live.attributes[name];if(!live)continue;
      if(!h.shown.attributes[name])h.shown.setAttribute(name,live.clone());
      h.shown.attributes[name].array.set(live.array);h.shown.attributes[name].needsUpdate=true;
     }
    }
   }
   for(const h of held){h.o.matrixWorld.multiplyMatrices(root.matrixWorld,h.at);if(h.shown)h.o.geometry=h.shown;}
  }
  holding=true;
 }
 const redraw=()=>{for(const actor of actors)actor.drawing=-1;};
 function letGo(){if(!holding)return;holding=false;for(const actor of actors)if(actor.held12)for(const h of actor.held)if(h.shown)h.o.geometry=h.live;}

 // The ink trembles only while the robot or the camera moves.
 const seen=new T.Matrix4(),stood=new T.Vector3(),spot=new T.Vector3();let beat=-1;
 function tremble(camera,time){
  const now=Math.floor(time*DRAWINGS);if(now===beat||reduced())return;beat=now;
  if(seen.equals(camera.matrixWorld)&&stood.distanceTo(rig.root.position)<=.002)return;
  shared.uSeed.value=[0,.16,.32,.16][(now>>1)%4];seen.copy(camera.matrixWorld);stood.copy(rig.root.position);
 }

 let broken=false,planes=null;
 const refused=(gl,program,vertex,fragment)=>{broken=true;console.warn('Anime look unavailable',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment));};
 function set(value){
  value=!!value&&!broken;if(on===value)return;on=value;
  for(const {o,from,to} of swaps)o.material=on?to:from;
  for(const visor of visors)visorBlend(visor,on);
  shadowEdge(on?hardMap:null);
  renderer.debug.onShaderError=on?refused:null;
  if(!on){drop();shared.uPlain.value=1;}redraw();
 }
 for(const root of [rig.root,...parts])dress(root);follow(rig.root);
 // Someone else comes on, or leaves (cel-cast.js).
 const adopt=root=>{if(actors.some(actor=>actor.root===root))return;dress(root);follow(root);};
 const release=root=>{
  const i=actors.findIndex(actor=>actor.root===root);if(i<1)return;for(const h of actors.splice(i,1)[0].held)h.shown?.dispose();
  for(let k=swaps.length;k--;){let o=swaps[k].o;while(o&&o!==root)o=o.parent;if(o)swaps[k].o.material=swaps.splice(k,1)[0].from;}
 };
 setLook({adopt,release});
 return {
  set,get on(){return on;},get size(){return targets?{width,height,samples,light}:null;},
  // Between begin and finish the scene draws as usual, once or (through a
  // portal) twice; it lands in the look's texture instead of the canvas.
  begin(camera,time,{still=false}={}){
   fit();shared.uPlain.value=0;tremble(camera,time);renderer.setRenderTarget(targets.scene);
   world.updateMatrixWorld();camera.updateMatrixWorld();
   spot.setFromMatrixPosition(rig.root.matrixWorld).project(camera);shared.uAnchor.value.set((spot.x*.5+.5)*width,(spot.y*.5+.5)*height).round();
   if(!still){hold(time);world.matrixWorldAutoUpdate=false;}else redraw();
  },
  // dark: 0 by day, 1 at night. screen: the mesh to print after the film, and
  // how much of it.
  // folds: 0 while leaves one sees through hang before the robot; the depth there
  // is theirs, and would draw lines of its own.
  finish(camera,time,{dark=0,screen=null,amount=1,folds=1}={}){
   world.matrixWorldAutoUpdate=true;letGo();
   const auto=renderer.autoClear;planes=renderer.clippingPlanes;renderer.clippingPlanes=[];renderer.autoClear=true;
   night.value=dark;film.uniforms.uFrame.value=reduced()?0:Math.floor(time*FILM)%97;
   const {uniforms}=paint;uniforms.uFolds.value=folds;uniforms.tScene.value=targets.scene.texture;uniforms.tDepth.value=targets.scene.depthTexture;
   uniforms.uUnproject.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).invert();uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld);
   run(paint,targets.paint);tPaint.value=targets.paint.texture;
   const {glow,halo}=targets;run(bright,glow[0]);soften(glow[0],glow,1);if(!light)soften(glow[0],glow,2);
   soften(glow[0],halo,1);soften(halo[0],halo,2);
   film.uniforms.tGlow.value=glow[0].texture;film.uniforms.tHalo.value=halo[0].texture;run(film,null);
   printCrisp(camera,screen,amount);
   renderer.clippingPlanes=planes;renderer.autoClear=auto;shared.uPlain.value=1;
   if(broken){set(false);onFail?.();}
  },
  // The light on the robot. lamp: how much of it comes from under a roof, 0 to 1.
  tone(dark,lamp){for(const [uniform,part] of [[shared.uLit,'lit'],[shared.uShade,'shade']]){uniform.value.copy(TONES.moon[part]).lerp(TONES.lamp[part],lamp);uniform.value.lerp(TONES.day[part],1-dark);}},
  dispose(){
   setLook(null);set(false);drop();for(const cel of cels.values())cel.dispose();for(const {held} of actors)for(const h of held)h.shown?.dispose();
   for(const material of [paint,bright,blur,film,crisp])material.dispose();brush.dispose();hardMap.dispose();quad.geometry.dispose();
  },
 };
}
