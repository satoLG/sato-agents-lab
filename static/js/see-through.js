import * as T from '../vendor/three.module.min.js';

// While exploring, whatever stands between the camera and the companion
// opens a round window around it: fragments nearer to the camera than the
// robot, inside a circle around it on screen, are dropped with an ordered
// dither that softens the rim. The floor under the robot stays (only what
// rises above its feet opens), and nothing changes outside exploration.
// One set of uniforms is shared by every scenario; the scene fills it each
// frame (see home-scene.js).
export const seeThrough={
 uHoleCenter:{value:new T.Vector2()},uHoleRadius:{value:0},uHoleDepth:{value:0},uHoleFloor:{value:0},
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
varying vec3 vSeeWorld;uniform vec2 uHoleCenter;uniform float uHoleRadius,uHoleDepth,uHoleFloor;
float seeBayer(vec2 p){
 ivec2 q=ivec2(mod(p,4.));int i=q.x+q.y*4;
 float m[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
 return (m[i]+.5)/16.;
}
`;
const fragmentBody=(scale,behind)=>`
if(uHoleRadius>0.&&gl_FragCoord.z<uHoleDepth+${behind.toFixed(5)}&&vSeeWorld.y>uHoleFloor){
 float open=smoothstep(uHoleRadius*${scale.toFixed(2)},uHoleRadius*${(scale*(scale>2?.84:.62)).toFixed(2)},distance(gl_FragCoord.xy,uHoleCenter));
 if(open>seeBayer(gl_FragCoord.xy))discard;
}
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
     :shader.fragmentShader.replace('void main() {','void main() {'+fragmentBody(scale,behind)));
   };
   m.customProgramCacheKey=()=>`${key}-see-v4-${scale}-${behind}-${m.transparent}`;m.needsUpdate=true;
  }
 });
}

// Fills the uniforms for this frame: the robot's centre and size on screen
// (in drawing-buffer pixels) and the depth of its front, as the camera sees it.
const centre=new T.Vector3(),probe=new T.Vector3(),toCamera=new T.Vector3();
export function aimSeeThrough(camera,robot,{width,height,active,floor=()=>0}){
 if(!active){seeThrough.uHoleRadius.value=0;return;}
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
