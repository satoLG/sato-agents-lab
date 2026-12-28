import * as T from '../vendor/three.module.min.js';
import {MEADOW,groundHeight} from './seaside-layout.js';
import {HAZE} from './seaside-sky.js';

// The great clouds round the bay: not a picture on the sky but shapes that
// stand in the scene, hundreds of metres long. Each is a skin of the painting's
// own brushwork (clouds.webp, cut by tools/painting/cut-clouds.py) pushed out
// towards the shore by as much as the painted puffs stand out
// (clouds-relief.webp), so that they turn as one walks by.
//
// A cloud is laid out from one spot, its `from`: whatever its relief, seen from
// there it is the painting, stroke by stroke. The first one is the painting of
// the meadow (MEADOW in seaside-layout.js), seen from its `eye`.
const {tan,sin,cos,PI}=Math,rad=PI/180;
// Where each piece lies in the atlas: x, y, width, height, in pixels.
const ATLAS=[2048,1024],PIECES={great:[4,4,996,716],tower:[1008,4,572,476],bank:[1008,500,714,344],wisps:[4,850,500,98],wisp:[520,850,345,144]};
const EYE=[MEADOW.eye.x,groundHeight(MEADOW.eye.x,MEADOW.eye.z)+MEADOW.eye.up,MEADOW.eye.z],HOME=[0,3.2,0];
// How the painting was seen: its width and height in pixels, and where in it
// its clouds were.
const PAINTING=[1672,941],THERE={wisps:[340,592],wisp:[0,468],great:[676,84]};
// piece, from, which way (degrees from -z to +x), how high its middle, how wide
// it is, both in degrees, how far, and whether it is turned over: the light of
// the sun must stay on the side the sun is on.
const HEAP=[
 ['bank',HOME,-14,7.4,34,350],['tower',HOME,-34,15.5,38,330],['wisp',HOME,-3,19,9,352],
 ['bank',HOME,-72,8,42,340],['great',HOME,-104,15,54,345],['wisp',HOME,-60,25,12,352],
 ['tower',HOME,128,16,40,345,true],['bank',HOME,102,8.5,40,352,true],['great',HOME,176,19,58,350,true],['tower',HOME,218,20,42,345,true],['wisps',HOME,150,31,20,352,true],
];
const linear=hex=>{const c=new T.Color(hex);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;};

export function createClouds({clouds,relief},software=false){
 const uniforms={uPainting:{value:clouds},uRelief:{value:relief},uCloudNight:{value:0}};
 // (Not as the material's `map`: home-environments.js would make pixels of it.)
 // Drawn as an opaque thing, first of all after the sky, though its rim blends:
 // all that is on the land then simply covers it. (The canvas must stay solid under
 // that rim, or the page shows through: hence the blending of its own for alpha.)
 const material=new T.MeshBasicMaterial({fog:false,toneMapped:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`uniform sampler2D uRelief;attribute float deep,rank;varying float vUp;varying vec2 vPlace;\n${shader.vertexShader}`
   .replace('#include <begin_vertex>','vPlace=uv;vec3 transformed=position*(1.-deep*textureLod(uRelief,uv,0.).r);')
   // Behind everything, however far that is: each has a thin slice of the depth
   // to itself, so that its own puffs cover one another and no two clouds mix.
   .replace('#include <project_vertex>',`#include <project_vertex>
    vec3 sight=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition;vUp=degrees(asin(normalize(sight).y));
    gl_Position.z=gl_Position.w*(.99994+.000004*(rank+1.-textureLod(uRelief,uv,0.).r));`);
  shader.fragmentShader=`uniform sampler2D uPainting;uniform float uCloudNight;varying float vUp;varying vec2 vPlace;\n${shader.fragmentShader}`.replace('#include <map_fragment>',`
   vec4 painted=texture2D(uPainting,vPlace);painted.a*=smoothstep(.1,5.2,vUp);if(painted.a<.02)discard; // its foot is lost in the haze
   float day=1.-uCloudNight,sun=smoothstep(-.42,.12,painted.r-painted.b),light=dot(painted.rgb,vec3(.3,.6,.1));
   vec3 night=mix(${linear('#1d2c57')},${linear('#5d73a8')},sun*smoothstep(.2,.95,light))*(.7+.4*light);
   diffuseColor=vec4(mix(night,painted.rgb,day),painted.a);
   // The haze over the sea has its foot.
   diffuseColor.rgb=mix(diffuseColor.rgb,mix(${linear(HAZE.night)},${linear(HAZE.day)},day),.72*smoothstep(7.5,.4,vUp));`);
 };
 material.customProgramCacheKey=()=>'seaside-clouds-v4';
 const meshes=[],up=new T.Vector3(),right=new T.Vector3(),ahead=new T.Vector3();
 const lay=(name,piece,from,{turn,pitch,x,y,pixel,far,deep=.3,over=false,fine=1})=>{
  // x, y: its upper left corner on the plane across the look, in metres.
  const [px,py,w,h]=PIECES[piece],grid=software?12:Math.round(64*fine),rows=Math.max(4,Math.round(grid*h/w)),position=[],uv=[],depths=[],ranks=[],index=[];
  ahead.set(sin(turn*rad)*cos(pitch*rad),sin(pitch*rad),-cos(turn*rad)*cos(pitch*rad));right.set(cos(turn*rad),0,sin(turn*rad));up.crossVectors(right,ahead);
  for(let j=0;j<=rows;j++)for(let i=0;i<=grid;i++){
   const u=i/grid,v=j/rows,a=x+u*w*pixel,b=y-v*h*pixel;
   position.push(ahead.x*far+right.x*a+up.x*b,ahead.y*far+up.y*b,ahead.z*far+right.z*a+up.z*b);
   uv.push((px+.5+(over?1-u:u)*(w-1))/ATLAS[0],(py+.5+v*(h-1))/ATLAS[1]);depths.push(deep);ranks.push(HEAP.length-meshes.length);
   if(i&&j){const k=j*(grid+1)+i;index.push(k-grid-2,k-1,k-grid-1,k-1,k,k-grid-1);}
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setAttribute('deep',new T.Float32BufferAttribute(depths,1));geometry.setAttribute('rank',new T.Float32BufferAttribute(ranks,1));
  geometry.setIndex(index);geometry.computeBoundingSphere();geometry.boundingSphere.radius*=1.35;
  const mesh=new T.Mesh(geometry,material);mesh.name=`seaside-cloud-${name}`;mesh.position.set(...from);mesh.renderOrder=-9+meshes.length*.01;mesh.userData.dynamic=true;meshes.push(mesh);
 };
 for(const [i,[piece,from,turn,pitch,wide,far,over]] of [...HEAP.entries()].sort((a,b)=>b[1][5]-a[1][5])){
  const [,,w,h]=PIECES[piece],pixel=2*far*tan(wide/2*rad)/w;lay(i,piece,from,{turn,pitch,x:-w*pixel/2,y:h*pixel/2,pixel,far,over,deep:piece.startsWith('wisp')?.02:.26,fine:piece==='great'?.8:.6});
 }
 // The painting itself: the same look, the same size.
 for(const [piece,[x,y]] of Object.entries(THERE)){
  const great=piece==='great',far=great?300:345,pixel=2*far*tan(MEADOW.fov/2*rad)/PAINTING[1];
  lay(`painting-${piece}`,piece,EYE,{turn:MEADOW.turn,pitch:MEADOW.pitch,x:(x-PAINTING[0]/2)*pixel,y:(PAINTING[1]/2-y)*pixel,pixel,far,deep:great?.34:.02,fine:great?1.3:.4});
 }
 return {meshes,setNight(n){uniforms.uCloudNight.value=n;},dispose(){for(const mesh of meshes)mesh.geometry.dispose();material.dispose();}};
}
