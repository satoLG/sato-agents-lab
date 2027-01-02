import * as T from '../vendor/three.module.min.js';

// A robot's shadow: a small cloth laid over whatever is there, right under the
// soles: on a cushion, over a step, down a slope. It thins out where the ground
// drops away, as over the edge of a bed.
//
// The ground is drawn coarser than it is walked on, so a cloth at the walked
// height sank into it here and there and came out cut. It is now painted over
// whatever lies within PULL of it on the way to the eye, before the robots are
// drawn: they cover it, the ground can't.
const FOLDS=8,DARK='#0b1a22',PULL=.55,STEEP=1.1,AHEAD=1;
const {min,max,abs,hypot,PI}=Math;
const cloths=new Set();let hard=null;
function softMap(){
 const n=64,data=new Uint8Array(n*n*4).fill(255);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=max(0,1-hypot(x-31.5,y-31.5)/31.5);data[(y*n+x)*4+3]=255*a*a*(3-2*a);}
 const map=new T.DataTexture(data,n,n);map.magFilter=T.LinearFilter;map.needsUpdate=true;return map;
}
// The look of the scene may give every shadow an edge of its own; null takes it back.
export function shadowEdge(map){hard=map;for(const cloth of cloths)cloth.material.map=map||cloth.soft;}
// pull: less of it for what lies about a room, among the legs of chairs.
export function createRobotShadow(size=1,{pull=PULL}={}){
 const geometry=new T.PlaneGeometry(2,2,FOLDS,FOLDS).rotateX(-PI/2),lie=geometry.attributes.position,flat=lie.array.slice(),tones=new Float32Array(lie.count*4).fill(1),soft=softMap();
 geometry.setAttribute('color',new T.BufferAttribute(tones,4));
 // Not among the see-through things, which come after the robots.
 const material=new T.MeshBasicMaterial({color:DARK,map:hard||soft,vertexColors:true,opacity:0,depthWrite:false,transparent:false,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor});
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
  {float far=length(mvPosition.xyz);vec4 nearer=projectionMatrix*vec4(mvPosition.xyz*max(.3,1.-${pull.toFixed(2)}/far),1.);gl_Position.z=nearer.z/nearer.w*gl_Position.w;}`);
 };
 material.customProgramCacheKey=()=>`robot-shadow-${pull}`;
 const mesh=new T.Mesh(geometry,material),cloth={material,soft},laid={x:NaN,z:0,floor:0,wide:0};
 mesh.name='robot-shadow';mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=AHEAD/2;cloths.add(cloth);
 // What is drawn of a robot goes after its shadow.
 const raised=new WeakSet(),raise=root=>{if(raised.has(root))return;raised.add(root);root.traverse(o=>{if(o.isMesh&&!o.renderOrder)o.renderOrder=AHEAD;});};
 return {mesh,raise,
  // Each frame: where the soles are, the floor under them, the heights around
  // (`footing(x,z)`) and how strongly it shows.
  lay({x,y,z},{floor=0,footing=null,shade=0}){
   mesh.visible=shade>.01;if(!mesh.visible)return;
   const high=max(0,y-floor),wide=(.82+.12*min(4,high))*size;mesh.position.set(x,floor,z);material.opacity=shade*(.42/(1+high*.28));
   if(abs(x-laid.x)+abs(z-laid.z)+abs(floor-laid.floor)+abs(wide-laid.wide)<=.01)return;
   Object.assign(laid,{x,z,floor,wide});
   // How the ground leans here: on a slope the cloth follows it whole, and only
   // what falls away from that lean counts as an edge.
   const r=wide*.45,lean=(a,b)=>{const up=a-floor,down=floor-b,k=(up+down)/(2*r);return abs(up-down)<.12&&abs(k)<STEEP?k:0;};
   const sx=footing?lean(footing(x+r,z),footing(x-r,z)):0,sz=footing?lean(footing(x,z+r),footing(x,z-r)):0;
   for(let i=0;i<lie.count;i++){
    const fx=flat[i*3],fz=flat[i*3+2],dx=fx*wide,dz=fz*wide,level=sx*dx+sz*dz,off=footing&&fx*fx+fz*fz<1.2?footing(x+dx,z+dz)-floor-level:0;
    lie.setXYZ(i,dx,level+max(-.5,min(.5,off))+.012,dz);tones[i*4+3]=1-min(1,max(0,abs(off)-.22)/.18);
   }
   lie.needsUpdate=geometry.attributes.color.needsUpdate=true;
  },
  dispose(){cloths.delete(cloth);geometry.dispose();material.dispose();soft.dispose();mesh.removeFromParent();}};
}
