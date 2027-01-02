import * as T from '../vendor/three.module.min.js';
import {randomFrom} from './forest-layout.js';

// Procedural grass: blades that turn to the camera, with wind only at the tip
// (after folio-2025's Grass.js, by Bruno Simon, MIT: vendor/FOLIO-2025-LICENSE.txt). They stand only where the
// ground is green (soilAt in forest-layout.js, read from the ground map) and
// take the ground's own colour, normal and baked light, so the lawn reads as
// the floor rising into blades.
//
// There is no blade per square metre of map: two carpets of blades slide along
// in front of the camera, each blade jumping one carpet's length ahead when it
// falls behind, so every spot always grows the same blade. The small carpet is
// dense, the large one thin; both sink into the ground with distance, and as
// they share its colour no edge shows.
const CARPETS={
 full:[{side:111,size:16,reach:13},{side:108,size:38,reach:31}],
 small:[{side:78,size:13,reach:11},{side:80,size:30,reach:24}],
 software:[{side:40,size:20,reach:16}],
};
// With `tuft` every near blade becomes a small bunch of that many, fanned out from
// one foot (`position.z` tells them apart): softer, for the price of a lookup.
export function createGrass({grass,uniforms},quality='full',{tuft=1}={}){
 const random=randomFrom(6109);
 const meshes=CARPETS[quality].map(({side:full,size,reach},far)=>{
  const many=far?1:tuft,side=many>1?Math.round(full*.93):full;
  const total=side*side,blade=new Float32Array(total*4),carpet=new Float32Array(total*2);
  for(let i=0;i<total;i++){blade.set([(i%side+random())/side*size,(Math.floor(i/side)+random())/side*size,random(),random()],i*4);carpet.set([size,reach],i*2);}
  // Near blades belly out below a point, in a bunch to one side only; far ones
  // are a plain triangle.
  let points=far?[-1,0,0,1,0,0,0,1,0]:many>1?[-1,0,0,1,0,0,1.1,.5,0,0,1,0]:[-1,0,0,1,0,0,.8,.55,0,-.8,.55,0,0,1,0],one=far?[0,1,2]:many>1?[0,1,2,0,2,3]:[0,1,2,0,2,3,3,2,4],index=[],corners=points.length/3;
  const bunch=[];for(let k=0;k<many;k++){for(let i=0;i<points.length;i+=3)bunch.push(points[i],points[i+1],many>1?k+1:0);index.push(...one.map(i=>i+k*corners));}points=bunch;
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(points.map((_,k)=>k%3===1?1:0),3));
  geometry.setIndex(index);
  geometry.setAttribute('blade',new T.InstancedBufferAttribute(blade,4));geometry.setAttribute('carpet',new T.InstancedBufferAttribute(carpet,2));
  geometry.instanceCount=total;geometry.boundingSphere=new T.Sphere(new T.Vector3(0,0,-16),60);
  const mesh=new T.Mesh(geometry,grass);mesh.name=`forest-grass-${far?'far':'near'}`;mesh.userData.dynamic=true;mesh.frustumCulled=false;return mesh;
 });
 const ahead=new T.Vector3(),inverse=new T.Matrix4();
 return {meshes,
  // Where the camera looks, in the scenario's own space like cameraLocal.
  update(camera,root){camera.getWorldDirection(ahead).transformDirection(inverse.copy(root.matrixWorld).invert());const l=Math.hypot(ahead.x,ahead.z)||1;uniforms.uAhead.value.set(ahead.x/l,ahead.z/l);}};
}

// The blade's place, worked out before its normal so that both can use it.
export const BLADE_VERTEX={
 head:'attribute vec4 blade;attribute vec2 carpet;uniform vec2 uAhead;uniform vec3 cameraLocal;varying float vTip;\n',
 normal:`
  vec2 span=vec2(carpet.x),centre=cameraLocal.xz+uAhead*carpet.x*.4;
  vec2 stand=blade.xy+span*floor((centre-blade.xy)/span+.5);
  vec2 soil=textureLod(uGround,lightAt(stand),0.).rg,toEye=cameraLocal.xz-stand;float away=length(toEye);
  // How tall: full where the ground is green, thinning out and sinking with
  // distance; never right in front of the lens.
  float rank=blade.z,grown=smoothstep(.34,.8,soil.g+.12*(blade.w-.5));
  grown*=1.-smoothstep(carpet.y*.42,carpet.y,away+rank*carpet.y*.22);
  grown*=smoothstep(.5,1.5,distance(cameraLocal,vec3(stand.x,soil.r+.1,stand.y)));
  // The map ends there, and with it what is known of the ground.
  vec2 at=abs(lightAt(stand)-.5);grown*=step(max(at.x,at.y),.497);
  float wild=.62+.38*sin(stand.x*.39+sin(stand.y*.3))*cos(stand.y*.42);
  float tall=(.13+.17*blade.w)*(.55+.75*wild)*grown,wide=(.016+.013*rank)*(1.+away*.1)*smoothstep(0.,.3,grown);
  /* place */
  vec3 objectNormal=normalize(vec3(soil.r-textureLod(uGround,lightAt(stand+vec2(.4,0.)),0.).r,.4,soil.r-textureLod(uGround,lightAt(stand+vec2(0.,.4)),0.).r));`,
 place:`
  float yaw=(fract(blade.w*7.3)-.5)*1.1;vec2 face=toEye/max(away,.001);face=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*face;
  vec3 transformed=vec3(stand.x,soil.r-.012,stand.y);vForest=transformed;vTip=position.y;
  vec2 fan=vec2(0.);if(position.z>.5){float a=position.z*2.4+blade.w*6.3;fan=vec2(cos(a),sin(a));tall*=.8+.3*fract(position.z*.37+rank*5.);transformed.xz+=fan*.05;}
  if(grown<.02)transformed=vec3(stand.x,soil.r-1.,stand.y);
  else{
   transformed.xz+=vec2(face.y,-face.x)*position.x*wide;transformed.y+=position.y*tall;
   float phase=stand.x*.49+stand.y*.32,gust=sin(uForestTime*.85+phase)*.64+sin(uForestTime*1.63+phase*.57)*.36;
   vec2 lean=vec2(gust,sin(uForestTime*.73+phase)*.4)*.34+(vec2(fract(blade.w*31.7),fract(rank*17.3))-.5)*.7;
   vec2 pushed=brushed(vec3(stand.x,soil.r,stand.y),.8);lean+=pushed*1.8;transformed.y-=min(.45,.4*dot(pushed,pushed))*position.y*tall;
   transformed.xz+=(lean+fan*.55)*position.y*position.y*tall;
  }`,
};
