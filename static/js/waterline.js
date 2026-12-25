import * as T from '../vendor/three.module.min.js';
import {pause} from './in-slices.js';

// Where the rocks really cut the water: each one's own model is sliced at the
// water's height and the outlines are kept as a map of distances (negative
// inside a rock), which the water's shaders read to lay foam along them. What
// lies wholly under the surface has no outline, and so no foam.
//
// Two heights go into the two channels, the lowest and the highest the water
// swells to; in between, the shader mixes them.
export const NEAR=-.4,FAR=.6;
const corners=[new T.Vector3(),new T.Vector3(),new T.Vector3()],matrix=new T.Matrix4(),turn=new T.Quaternion(),euler=new T.Euler(),place=new T.Vector3(),size=new T.Vector3();

// The outline of a planted item at a height, as pieces of line [x0,z0,x1,z1]...
// It stands as forest-planting.js draws it.
export function outline(item,geometry,level){
 matrix.compose(place.set(item.x,item.y,item.z),turn.setFromEuler(euler.set(item.lean||0,item.turn||0,(item.lean||0)*.6,'YXZ')),size.setScalar(item.size));
 const {position}=geometry.attributes,{index}=geometry,count=index?index.count:position.count,list=[];
 for(let i=0;i<count;i+=3){
  for(let k=0;k<3;k++)corners[k].fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(matrix);
  const cut=[];
  for(let k=0;k<3;k++){const a=corners[k],b=corners[(k+1)%3];if(a.y<level!==b.y<level){const t=(level-a.y)/(b.y-a.y);cut.push(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);}}
  if(cut.length===4)list.push(...cut);
 }
 return list;
}
// Lays the outline into the map: how far each spot near it is from it.
function lay(data,channel,{minX,minZ,cell,w,h},lines){
 let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let i=0;i<lines.length;i+=2){x0=Math.min(x0,lines[i]);x1=Math.max(x1,lines[i]);z0=Math.min(z0,lines[i+1]);z1=Math.max(z1,lines[i+1]);}
 const i0=Math.max(0,Math.floor((x0-FAR-minX)/cell)),i1=Math.min(w-1,Math.ceil((x1+FAR-minX)/cell)),j0=Math.max(0,Math.floor((z0-FAR-minZ)/cell)),j1=Math.min(h-1,Math.ceil((z1+FAR-minZ)/cell));
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
  const x=minX+(i+.5)*cell,z=minZ+(j+.5)*cell;let best=FAR*FAR,inside=false;
  for(let k=0;k<lines.length;k+=4){
   const ax=lines[k],az=lines[k+1],bx=lines[k+2],bz=lines[k+3],dx=bx-ax,dz=bz-az,t=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1))),ex=x-ax-dx*t,ez=z-az-dz*t,d=ex*ex+ez*ez;if(d<best)best=d;
   if(az>z!==bz>z&&x<ax+(z-az)/dz*dx)inside=!inside;
  }
  const d=inside?-Math.sqrt(best):Math.sqrt(best),v=Math.round((Math.max(NEAR,d)-NEAR)/(FAR-NEAR)*255),at=(j*w+i)*2+channel;if(v<data[at])data[at]=v;
 }
}
// `levels(item)` gives the lowest and the highest water at an item.
export async function createWaterline(items,models,{minX,minZ,width,depth,cell=.1,levels}){
 const w=Math.round(width/cell),h=Math.round(depth/cell),data=new Uint8Array(w*h*2).fill(255),area={minX,minZ,cell,w,h};let laid=0;
 for(const item of items){
  const geometry=models.get(item.kind)?.solid;if(!geometry||item.size<.1)continue;
  const [low,high]=levels(item);if(item.y-item.size>high||item.y+item.size*1.2<low)continue;
  for(const [channel,level] of [low,high].entries()){const lines=outline(item,geometry,level);if(lines.length>=12)lay(data,channel,area,lines);}
  if(++laid%12===0)await pause();
 }
 const map=new T.DataTexture(data,w,h,T.RGFormat,T.UnsignedByteType);map.minFilter=map.magFilter=T.LinearFilter;map.unpackAlignment=1;map.needsUpdate=true;
 return {map,laid,
  // For the shaders: the distance to the nearest rock's edge at the water's
  // own height, `swell` 0 at its lowest and 1 at its highest.
  glsl:`uniform sampler2D uWaterline;float rockEdge(vec2 p,float swell){vec2 at=(p-vec2(${minX.toFixed(2)},${minZ.toFixed(2)}))/vec2(${width.toFixed(2)},${depth.toFixed(2)});if(at.x<0.||at.y<0.||at.x>1.||at.y>1.)return ${FAR.toFixed(2)};vec2 d=texture2D(uWaterline,at).rg;return mix(d.r,d.g,clamp(swell,0.,1.))*${(FAR-NEAR).toFixed(2)}-${(-NEAR).toFixed(2)};}`};
}
// Foam against the rocks: a torn band that hugs the edge and swells with the
// water, and now and then a thinner line it has let go of.
export const rockFoam=`
float rockFoam(float edge,vec2 p,float t,float torn,float lace){
 float beat=.5+.5*sin(t*1.1+p.x*.9-p.y*.7),wide=.028+.075*torn*torn+.03*beat;
 float band=smoothstep(wide,wide*.4,edge)*mix(.55,1.,smoothstep(.2,.5,lace));
 float loose=1.-smoothstep(.0,.028,abs(edge-(.12+.1*beat+.05*(lace-.5)))-.004);
 return clamp(max(band,loose*step(.5,torn)*.55*(1.-beat*.6)),0.,1.);
}
`;
