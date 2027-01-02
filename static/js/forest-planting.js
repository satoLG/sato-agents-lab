import * as T from '../vendor/three.module.min.js';
import {CAVE,inCave} from './forest-layout.js';

// Draws the planted forest: a few thousand plants and rocks from some twenty
// models. Each frame that the view has moved, the ones it can see are picked
// on the CPU (a sphere test and a distance), nearest first, and copied into
// one instance buffer per model and surface. So the cost follows what is on
// screen, not the size of the map.
//
// A plant looks the same from every distance. Lighter models for the far ones
// saved next to nothing (all plants in view are a few per cent of what the
// scene draws, see ADR 0054), and trading one for the other always showed:
// leaves grew, shrank and slid as one walked up. Only a browser that draws in
// software gets the light models, for good. Past the end of its reach, far off
// in the haze, a plant draws back into the ground (`melt`, see
// forest-materials.js).
//
// Plants that thin out so the robot shows through them (`veil`, leaf-veil.js) are
// taken out of their buffers and drawn on their own, blended: first their depth
// alone, so only the nearest leaf of each pixel counts, and then their colour.
const REACH={fern:34,bromeliad:34,'rock-1':42,'rock-2':42,'rock-3':42,heliconia:44,philodendron:44,shrub:48,'shrub-tall':52,bloom:44,climber:46,posy:16,potted:16};
const LEAVE=.24,GHOSTS=12;
// Rough radius around the middle of each model, for the view test.
const ROUND={fig:[5.5,4.5],jequitiba:[6,5.5],jucara:[5,4.6],cecropia:[4.6,4.2],treefern:[2.8,1.8],'shrub-tall':[1.9,1.4],shrub:[1.3,.7],heliconia:[1.9,1],philodendron:[1.3,.7],log:[2,.3],bloom:[.9,.3],climber:[1,.1],posy:[.35,.1],potted:[.5,.3]};

// Where a planted thing stands, how it leans and how big it is.
const turned=new T.Quaternion(),angles=new T.Euler(),spot=new T.Vector3(),scale=new T.Vector3();
export const planted=(item,matrix)=>matrix.compose(spot.set(item.x,item.y,item.z),turned.setFromEuler(angles.set(item.lean,item.turn,item.lean*.6,'YXZ')),scale.setScalar(item.size));

export function createPlanting(root,items,models,materials,{light=false,reach=1,beyond:farther=item=>item.z<-41&&item.y>3?30:0,cover:hidden=eye=>inCave(eye.x,eye.z)?CAVE.mouth:-1e9,veil=null}={}){
 const kinds=new Map(),matrix=new T.Matrix4();
 for(const item of items){if(!kinds.has(item.kind))kinds.set(item.kind,[]);kinds.get(item.kind).push(item);}
 const groups=[];let drawn=0;
 for(const [kind,list] of kinds){
  const total=list.length,matrices=new Float32Array(total*16),tints=new Float32Array(total*3),centres=new Float32Array(total*4),beyond=new Float32Array(total),[round,middle]=ROUND[kind]||[1,.3];
  list.forEach((item,i)=>{
   planted(item,matrix).toArray(matrices,i*16);
   // What stands on top of the falls draws the skyline from the clearing.
   beyond[i]=farther(item);
   // A little warmer or cooler, lighter or darker, each its own.
   const warm=Math.sin(item.x*12.9+item.z*7.7)*.09;tints.set([item.shade*(1+warm),item.shade,item.shade*(1-warm)],i*3);
   centres.set([item.x,item.y+middle*item.size,item.z,round*item.size],i*4);
  });
  const melt=new T.InstancedBufferAttribute(new Float32Array(total),1);melt.setUsage(T.DynamicDrawUsage);
  const meshes=Object.entries(light&&models.get(`${kind}-far`)||models.get(kind)).map(([surface,geometry])=>{
   const mesh=new T.InstancedMesh(geometry,materials[surface],total);mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(total*3),3);
   geometry.setAttribute('melt',melt);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
   mesh.name=`${kind}-${surface}`;mesh.frustumCulled=false;mesh.userData.dynamic=true;mesh.count=0;root.add(mesh);return mesh;
  });
  // The same leaves once more, for the few plants that are being thinned out.
  const ghosts=[];
  if(veil)for(const mesh of meshes.filter(mesh=>materials.ghosts?.[mesh.name.slice(kind.length+1)])){
   const from=mesh.geometry,geometry=new T.BufferGeometry(),most=Math.min(total,GHOSTS);for(const [name,attribute] of Object.entries(from.attributes))geometry.setAttribute(name,attribute);geometry.setIndex(from.index);geometry.boundingSphere=from.boundingSphere;
   for(const name of ['melt','veil'])geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(most),1).setUsage(T.DynamicDrawUsage));
   const matrices=new T.InstancedBufferAttribute(new Float32Array(most*16),16).setUsage(T.DynamicDrawUsage),colours=new T.InstancedBufferAttribute(new Float32Array(most*3),3).setUsage(T.DynamicDrawUsage);
   materials.ghosts[mesh.name.slice(kind.length+1)].forEach((material,pass)=>{
    const ghost=new T.InstancedMesh(geometry,material,0);ghost.instanceMatrix=matrices;ghost.instanceColor=colours;ghost.name=`${mesh.name}-${pass?'veil':'depth'}`;ghost.renderOrder=8+pass;ghost.frustumCulled=false;ghost.visible=false;ghost.userData.dynamic=true;root.add(ghost);ghosts.push(ghost);
   });
  }
  groups.push({list,ghosts,total,matrices,tints,centres,beyond,meshes,melt,reach:(REACH[kind]||54)*reach,seen:new Int32Array(total),distance:new Float32Array(total)});
 }
 const view=new T.Matrix4(),inverse=new T.Matrix4(),frustum=new T.Frustum(),eye=new T.Vector3(),last=new T.Matrix4(),lastProjection=new T.Matrix4();let first=true,thinned=false;
 // `camera` in world space; the scenario may be parked elsewhere while a
 // portal is open, so everything is tested in the scenario's own space.
 function update(camera){
  inverse.copy(root.matrixWorld).invert();view.multiplyMatrices(camera.matrixWorldInverse,root.matrixWorld);
  if(!first&&!thinned&&same(view,last,.03)&&same(camera.projectionMatrix,lastProjection,.002))return false;
  first=thinned=false;last.copy(view);lastProjection.copy(camera.projectionMatrix);
  frustum.setFromProjectionMatrix(view.premultiply(camera.projectionMatrix));eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
  drawn=0;const planes=frustum.planes;
  // In the cave the hill over it hides what grows there.
  const cover=hidden(eye);
  for(const group of groups){
   const {centres,beyond,seen,distance,matrices,tints,meshes,melt,reach}=group,fade=reach*LEAVE;let n=0;
   for(let i=0;i<group.total;i++){
    const k=i*4,x=centres[k],y=centres[k+1],z=centres[k+2],r=centres[k+3]+.6;if(z<cover)continue;const d=Math.hypot(x-eye.x,y-eye.y,z-eye.z);
    if(d-r>reach+beyond[i])continue;let inside=true;
    for(let p=0;p<5;p++){const {normal:m,constant}=planes[p];if(m.x*x+m.y*y+m.z*z+constant<-r){inside=false;break;}}
    if(inside){seen[n++]=i;distance[i]=d;}
   }
   let order=seen.subarray(0,n).sort((a,b)=>distance[a]-distance[b]);
   const sunk=s=>Math.min(1,Math.max(0,(distance[s]-centres[s*4+3]-reach-beyond[s]+fade)/fade));
   if(group.ghosts.length)group.thin=veil.thin.size?[...order].filter(s=>veil.of(group.list[s])<1).slice(0,GHOSTS).reverse():[];
   // Those go last, where the leaves' own mesh can leave them out.
   const thin=group.ghosts.length?group.thin:[];if(thin.length)order=[...order.filter(s=>!thin.includes(s)),...thin];
   for(const ghost of group.ghosts){
    ghost.count=thin.length;ghost.visible=!!thin.length;if(!thin.length||ghost.renderOrder>8)continue;
    const {instanceMatrix:a,instanceColor:c,geometry:{attributes:{melt:m,veil:v}}}=ghost;
    thin.forEach((s,i)=>{for(let e=0;e<16;e++)a.array[i*16+e]=matrices[s*16+e];for(let e=0;e<3;e++)c.array[i*3+e]=tints[s*3+e];m.array[i]=sunk(s);v.array[i]=veil.of(group.list[s]);});
    for(const attribute of [a,c,m,v])attribute.needsUpdate=true;
   }
   meshes.forEach((mesh,part)=>{
    mesh.count=n-(group.ghosts.some(ghost=>ghost.name.startsWith(mesh.name))?thin.length:0);mesh.visible=mesh.count>0;if(!n)return;drawn+=n;const a=mesh.instanceMatrix,c=mesh.instanceColor;
    for(let i=0;i<n;i++){
     const s=order[i],m=s*16,o=i*16;for(let e=0;e<16;e++)a.array[o+e]=matrices[m+e];c.array[i*3]=tints[s*3];c.array[i*3+1]=tints[s*3+1];c.array[i*3+2]=tints[s*3+2];
     if(!part)melt.array[i]=sunk(s);
    }
    for(const [attribute,size] of part?[[a,16],[c,3]]:[[a,16],[c,3],[melt,1]]){attribute.clearUpdateRanges();attribute.addUpdateRange(0,n*size);attribute.needsUpdate=true;}
   });
  }
  return true;
 }
 // `thinned`: the veils are not as they were, though the view may be.
 return {update,eye,thinned(){thinned=true;},get drawn(){return drawn;}};
}
function same(a,b,slack){for(let i=0;i<16;i++)if(Math.abs(a.elements[i]-b.elements[i])>(i>11?slack*4:slack))return false;return true;}

// How much foliage a body at (x,z) brushes, 0 to 1.
const LEAFY={shrub:.62,'shrub-tall':.7,philodendron:.75,heliconia:.7,fern:.6,treefern:.35,bloom:.5};
export function foliage(items){
 const cells=new Map(),key=(x,z)=>`${Math.floor(x/2)}:${Math.floor(z/2)}`;
 for(const p of items)if(LEAFY[p.kind]){const k=key(p.x,p.z);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(p);}
 return (x,z)=>{let most=0;for(const i of [-2,0,2])for(const j of [-2,0,2])for(const p of cells.get(key(x+i,z+j))||[])most=Math.max(most,Math.min(1,(.4+LEAFY[p.kind]*p.size-Math.hypot(p.x-x,p.z-z))/.5));return Math.max(0,most);};
}
