import * as T from '../vendor/three.module.min.js';

// While exploring, what hides the companion almost whole (a wall, a wide
// trunk, a thicket) opens a round window around it: fragments nearer to the
// camera than the robot, inside a circle around it on screen, are dropped with
// an ordered dither that softens the rim. What leaves part of it in view (a
// campfire, a thin trunk) stays whole (ADR 0045). The floor under the robot
// stays too (only what rises above its feet opens), and nothing changes
// outside exploration. One set of uniforms is shared by every scenario; the
// scene fills it each frame (see home-scene.js).
// uHoleOpen: how open the window is, 0 to 1. uHoleCount: 1 only while the
// cover is measured (see createCover).
export const seeThrough={
 uHoleCenter:{value:new T.Vector2()},uHoleRadius:{value:0},uHoleDepth:{value:0},uHoleFloor:{value:0},uHoleOpen:{value:0},uHoleCount:{value:0},
 // The cutaway (camera-arm.js): the room, minX minZ maxX maxZ, and how far its
 // walls and eaves go beyond it; the sides the lens stands behind; the heights
 // of the floor, which stays, and of the roof; how far gone each part is.
 // uLens: nothing is drawn closer to the lens than this.
 uCutRoom:{value:new T.Vector4()},uCutSides:{value:new T.Vector4()},uCutWall:{value:0},uCutFloor:{value:0},uCutRoof:{value:0},uCutWithin:{value:0},uCutShell:{value:0},uLens:{value:0},
};

const vertexHead='varying vec3 vSeeWorld;\n';
const vertexBody=`
{vec4 seePoint=vec4(transformed,1.);
#ifdef USE_INSTANCING
seePoint=instanceMatrix*seePoint;
#endif
vSeeWorld=(modelMatrix*seePoint).xyz;}
`;
const fragmentHead=`
varying vec3 vSeeWorld;uniform vec2 uHoleCenter;uniform float uHoleRadius,uHoleDepth,uHoleFloor,uHoleOpen,uHoleCount,uCutWall,uCutFloor,uCutRoof,uCutWithin,uCutShell,uLens;uniform vec4 uCutRoom,uCutSides;
float seeBayer(vec2 p){
 ivec2 q=ivec2(mod(p,4.));int i=q.x+q.y*4;
 float m[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
 return (m[i]+.5)/16.;
}
// How much of this fragment the cutaway takes, 0 to 1.
float seeCut(vec3 p){
 float gone=uLens>0.?smoothstep(uLens,uLens*.7,distance(p,cameraPosition)):0.;
 if(uCutWithin+uCutShell>0.&&p.y>uCutFloor){
  bool house=all(greaterThan(p.xz,uCutRoom.xy-uCutWall))&&all(lessThan(p.xz,uCutRoom.zw+uCutWall)),nearer=gl_FragCoord.z<uHoleDepth;
  if((house||nearer)&&(any(lessThan(p.xz,uCutSides.xy))||any(greaterThan(p.xz,uCutSides.zw))))gone=max(gone,uCutWithin);
  if(house&&nearer&&(p.y>uCutRoof||any(lessThan(p.xz,uCutRoom.xy))||any(greaterThan(p.xz,uCutRoom.zw))))gone=max(gone,uCutShell);
 }
 return gone;
}
`;
const inFront=behind=>`gl_FragCoord.z<uHoleDepth+${behind.toFixed(5)}&&vSeeWorld.y>uHoleFloor`;
const fragmentBody=(scale,behind)=>`
{float gone=seeCut(vSeeWorld);if(gone>seeBayer(gl_FragCoord.xy))discard;}
if(uHoleRadius>0.&&uHoleOpen>0.&&${inFront(behind)}){
 float open=uHoleOpen*smoothstep(uHoleRadius*${scale.toFixed(2)},uHoleRadius*${(scale*(scale>2?.84:.62)).toFixed(2)},distance(gl_FragCoord.xy,uHoleCenter));
 if(open>seeBayer(gl_FragCoord.xy))discard;
}
`;

// Measuring, what would hide the robot is white and the rest black.
const fragmentCount=behind=>`
if(uHoleCount>.5)gl_FragColor=vec4(vec3(${inFront(behind)}?1.:0.),1.);
`;

// Adds the window to every material under `root`, in place: call it on a
// scenario's own copies (after its exterior fade), never on shared finishes.
export function addSeeThrough(root){
 const done=new WeakSet();
 root.traverse(o=>{
  for(const m of o.material?[o.material].flat():[]){
   if(done.has(m)||m.isShaderMaterial||m.userData.staysWhole)continue;done.add(m);
   // Dense cover (leaves) asks for a wider window than a wall does, with a
   // narrow rim: over so many edges a wide one reads as a screen of dots.
   const compile=m.onBeforeCompile,key=m.customProgramCacheKey(),scale=m.userData.holeScale||1,behind=m.userData.holeBehind||0;
   m.onBeforeCompile=(shader,renderer)=>{
    compile.call(m,shader,renderer);
    if(!shader.vertexShader.includes('#include <project_vertex>')||!shader.fragmentShader.includes('void main() {'))return;
    Object.assign(shader.uniforms,seeThrough);
    shader.vertexShader=vertexHead+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>'+vertexBody);
    // What blends (water, falling or not) thins out instead of dithering.
    shader.fragmentShader=fragmentHead+(m.transparent
     ?shader.fragmentShader.replace('#include <opaque_fragment>',fragmentBody(scale,behind).replace('if(open>seeBayer(gl_FragCoord.xy))discard;','diffuseColor.a*=1.-open;')+'#include <opaque_fragment>')
     :shader.fragmentShader.replace('void main() {','void main() {'+fragmentBody(scale,behind)))
     .replace('#include <dithering_fragment>','#include <dithering_fragment>'+fragmentCount(behind));
   };
   m.customProgramCacheKey=()=>`${key}-see-v6-${scale}-${behind}-${m.transparent}`;m.needsUpdate=true;
  }
 });
}

// Fills the uniforms for this frame: the robot's centre and size on screen
// (in drawing-buffer pixels) and the depth of its front, as the camera sees it.
const LENS=1.1;
const centre=new T.Vector3(),probe=new T.Vector3(),toCamera=new T.Vector3();
export function aimSeeThrough(camera,robot,{width,height,active,lens=false,floor=()=>0}){
 if(!active){seeThrough.uHoleRadius.value=seeThrough.uLens.value=0;return;}
 seeThrough.uLens.value=lens?LENS:0;
 centre.copy(robot.position);centre.y+=1.05;
 toCamera.copy(camera.position).sub(centre).normalize();
 probe.copy(centre).addScaledVector(toCamera,.75).project(camera);
 seeThrough.uHoleDepth.value=probe.z*.5+.5;
 probe.copy(centre).project(camera);
 seeThrough.uHoleCenter.value.set((probe.x+1)/2*width,(probe.y+1)/2*height);
 const top=probe.y;probe.copy(centre);probe.y+=1.05;probe.project(camera);
 seeThrough.uHoleRadius.value=Math.max(40,Math.abs(probe.y-top)/2*height*1.7);
 // On a slope the ground between the robot and the camera is higher than the
 // robot's feet, and it stays too.
 const {x,z}=robot.position;let ground=floor(x,z);for(const step of [1,2,3.5])ground=Math.max(ground,floor(x+toCamera.x*step,z+toCamera.z*step));
 seeThrough.uHoleFloor.value=ground+.22;
}

// Fills in the house the lens looks through, from what createCutaway answers.
export function aimCutaway(cut,state){
 const {uCutRoom,uCutSides,uCutWall,uCutFloor,uCutRoof,uCutWithin,uCutShell}=seeThrough;
 uCutWithin.value=cut?state.within:0;uCutShell.value=cut?state.shell:0;if(!cut)return;
 uCutRoom.value.set(cut.minX,cut.minZ,cut.maxX,cut.maxZ);uCutSides.value.set(state.lo.x,state.lo.z,state.hi.x,state.hi.z);
 uCutWall.value=cut.eaves;uCutFloor.value=cut.floor;uCutRoof.value=cut.roof;
}

// How much of the robot is hidden, measured a few times a second: what stands
// in front of it is drawn once more, only the piece of the view it takes up,
// into a handful of pixels that are read back without waiting for the GPU.
// The window opens past OPEN and closes again under CLOSE; in between it stays
// as it is, so it never flutters at the edge of a trunk.
export const COVER={open:.82,close:.6};
export const opensAt=(cover,open)=>open?cover>COVER.close:cover>=COVER.open;
const COLUMNS=12,ROWS=20,FADE=.22;
// The robot's outline in that picture: an oval that fills it.
export const outline=(()=>{const list=[];for(let y=0;y<ROWS;y++)for(let x=0;x<COLUMNS;x++)if(((x+.5)/COLUMNS*2-1)**2+((y+.5)/ROWS*2-1)**2<=1)list.push(y*COLUMNS+x);return list;})();
export const coverOf=pixels=>outline.reduce((n,i)=>n+(pixels[i*4]>127),0)/outline.length;
export function createCover(renderer,world,{every=.2}={}){
 // Drawn like the canvas, so that it asks for no programs of its own.
 const target=new T.WebGLRenderTarget(COLUMNS,ROWS,{colorSpace:T.SRGBColorSpace,internalFormat:'RGBA8'});target.isXRRenderTarget=true;
 const pixels=new Uint8Array(COLUMNS*ROWS*4),view=new T.PerspectiveCamera(),crop=new T.Matrix4(),clear=new T.Color(),aside=new WeakMap(),eye=new T.Matrix4(),spot=new T.Vector3();view.matrixAutoUpdate=view.matrixWorldAutoUpdate=false;
 let next=0,busy=false,measured=false,round=0,wanted=false,cover=0;
 // What never opens (grass, light, flames) hides nothing either.
 function whole(root){
  if(!aside.has(root)){const list=[];root.traverse(o=>{if(o.material&&[o.material].flat().every(m=>m.isShaderMaterial||m.userData.staysWhole))list.push(o);});aside.set(root,list);}
  return aside.get(root);
 }
 function draw(root,camera,robot){
  // The robot's own box on screen becomes the whole picture.
  centre.copy(robot.position);centre.y+=1.05;probe.copy(centre).project(camera);const {x,y}=probe;
  probe.copy(centre);probe.y+=1.05;probe.project(camera);const high=Math.max(.01,Math.abs(probe.y-y)),wide=high*.7*camera.projectionMatrix.elements[0]/camera.projectionMatrix.elements[5];
  // It ends right behind the robot too, so what stands farther is not drawn.
  const depth=seeThrough.uHoleDepth.value,end=Math.min(1,depth+.001);
  crop.set(1/wide,0,0,-x/wide, 0,1/high,0,-y/high, 0,0,1/end,1/end-1, 0,0,0,1);
  view.matrixWorld.copy(camera.matrixWorld);view.matrixWorldInverse.copy(camera.matrixWorldInverse);
  view.projectionMatrix.multiplyMatrices(crop,camera.projectionMatrix);view.projectionMatrixInverse.copy(view.projectionMatrix).invert();
  const hidden=[];for(const o of [...world.children.filter(o=>o!==root&&!o.isLight),...whole(root)])if(o.visible){o.visible=false;hidden.push(o);}
  const before=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();renderer.getClearColor(clear);
  const auto=renderer.autoClear;renderer.autoClear=true;seeThrough.uHoleCount.value=1;seeThrough.uHoleDepth.value=depth/end;renderer.setRenderTarget(target);renderer.setClearColor('#000000',1);
  try{renderer.render(world,view);}finally{seeThrough.uHoleCount.value=0;seeThrough.uHoleDepth.value=depth;renderer.autoClear=auto;renderer.setRenderTarget(before);renderer.setClearColor(clear,alpha);for(const o of hidden)o.visible=true;}
 }
 return {
  get value(){return cover;},get open(){return wanted;},
  // Once a frame, after aimSeeThrough and with the scenario ready to draw.
  update(dt,time,{root,camera,robot,active,still=false}){
   const {uHoleOpen,uHoleRadius}=seeThrough;
   if(!active||!root){round++;measured=wanted=false;cover=0;next=0;uHoleOpen.value=0;return;}
   // Nobody moved since the last picture: it would come out the same.
   if(!busy&&time>=next&&!(measured&&spot.distanceToSquared(robot.position)<1e-4&&eye.elements.every((v,i)=>Math.abs(v-camera.matrixWorld.elements[i])<.01))){
    measured=true;spot.copy(robot.position);eye.copy(camera.matrixWorld);
    const mine=round,radius=uHoleRadius.value;busy=true;next=time+every;
    uHoleRadius.value=0;try{draw(root,camera,robot);}finally{uHoleRadius.value=radius;}
    renderer.readRenderTargetPixelsAsync(target,0,0,COLUMNS,ROWS,pixels).then(()=>{if(mine===round){cover=coverOf(pixels);wanted=opensAt(cover,wanted);}},()=>{measured=false;}).finally(()=>{busy=false;});
   }
   const goal=wanted?1:0,step=still?1:dt/FADE;uHoleOpen.value=goal>uHoleOpen.value?Math.min(goal,uHoleOpen.value+step):Math.max(goal,uHoleOpen.value-step);
  },
  dispose(){round++;target.dispose();},
 };
}
