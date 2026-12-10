import * as T from '../vendor/three.module.min.js';

// Day and night of the scenarios follow the page's light and dark theme.
// One set of uniforms is shared by every scenario; the scene eases `uNight`
// from 0 (day) to 1 (night) and fills the rest from the current scenario
// each frame (see home-scene.js).
// Lit materials darken through the lights themselves; this only covers what
// the lights cannot reach: emissive finishes (a ceiling lamp, a lit panel)
// fade by `uNightEmissive`, and unlit ones (foliage, water, grass) take the
// night tint, plus the warm glow of a fire within `uGlowRange` of it.
export const sceneNight={
 uNight:{value:0},uNightTint:{value:new T.Color(1,1,1)},uNightEmissive:{value:1},
 uGlowPos:{value:new T.Vector3()},uGlowColor:{value:new T.Color(0,0,0)},uGlowRange:{value:0},
};

const vertexHead='varying vec3 vNightWorld;\n';
const vertexBody=`
{vec4 nightPoint=vec4(transformed,1.);
#ifdef USE_INSTANCING
nightPoint=instanceMatrix*nightPoint;
#endif
vNightWorld=(modelMatrix*nightPoint).xyz;}
`;
const uniformsHead='uniform float uNight,uNightEmissive,uGlowRange;uniform vec3 uNightTint,uGlowPos,uGlowColor;\n';
const unlitHead=`
varying vec3 vNightWorld;
vec3 nightUnlit(vec3 color){
 float glow=uGlowRange>0.?pow(smoothstep(uGlowRange,0.,distance(vNightWorld,uGlowPos)),2.):0.;
 return color*mix(vec3(1.),uNightTint,uNight)+color*uGlowColor*glow*uNight;
}
`;

// Adds the night to every material under `root`, in place: call it on a
// scenario's own copies (after its exterior fade). Materials marked
// `userData.keepsLight` (screens, buttons, the lamp, the fire) are left as
// they are; their scenario drives them.
export function addNight(root){
 const done=new WeakSet();
 root.traverse(object=>{
  if(!object.isMesh)return;
  for(const material of Array.isArray(object.material)?object.material:[object.material]){
   if(!material||done.has(material)||material.userData.keepsLight||material.isShaderMaterial)continue;done.add(material);
   const unlit=!!material.isMeshBasicMaterial,before=material.onBeforeCompile,key=material.customProgramCacheKey();
   material.onBeforeCompile=(shader,renderer)=>{
    before.call(material,shader,renderer);
    Object.assign(shader.uniforms,sceneNight);
    shader.fragmentShader=uniformsHead+(unlit?unlitHead:'')+shader.fragmentShader;
    if(unlit){
     shader.vertexShader=vertexHead+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>'+vertexBody);
     shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=nightUnlit(outgoingLight);\n#include <opaque_fragment>');
    }else{
     shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=mix(1.,uNightEmissive,uNight);');
    }
   };
   material.customProgramCacheKey=()=>key+(unlit?'-night-unlit-v1':'-night-lit-v1');
  }
 });
}
