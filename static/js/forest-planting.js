import * as T from '../vendor/three.module.min.js';
import {CAVE,inCave} from './forest-layout.js';

// Draws the planted forest: a few thousand plants and rocks from some forty
// models. Each frame that the view has moved, the ones it can see are picked
// on the CPU (a sphere test and a distance), nearest first, and copied into
// one instance buffer per model and surface; far ones use a lighter model.
// So the cost follows what is on screen, not the size of the map.
//
// Nothing changes at once: over a stretch of several metres, well into the
// haze, a plant and its lighter twin are both drawn and trade places a few
// leaves at a time, and at the end of its reach it melts away the same way (`melt`,
// see forest-materials.js). Rocks have no leaves to hide a change: they keep one
// model all the way (a browser that draws in software gets the light one).
const REACH={fern:34,bromeliad:34,'rock-1':42,'rock-2':42,'rock-3':42,heliconia:44,philodendron:44,shrub:48,'shrub-tall':52};
// How early the small ones may change, as a share of `near`.
const NEAR={fern:.75,shrub:.75,philodendron:.75};
const TRADE=.36,LEAVE=.24;
// Rough radius around the middle of each model, for the view test.
const ROUND={fig:[5.5,4.5],jequitiba:[6,5.5],jucara:[5,4.6],cecropia:[4.6,4.2],treefern:[2.8,1.8],'shrub-tall':[1.9,1.4],shrub:[1.3,.7],heliconia:[1.9,1],philodendron:[1.3,.7],log:[2,.3]};

export function createPlanting(root,items,models,materials,{near=24,reach=1,beyond:farther=item=>item.z<-41&&item.y>3?30:0,cover:hidden=eye=>inCave(eye.x,eye.z)?CAVE.mouth:-1e9}={}){
 const kinds=new Map(),matrix=new T.Matrix4(),turn=new T.Quaternion(),euler=new T.Euler(),place=new T.Vector3(),size=new T.Vector3();
 for(const item of items){if(!kinds.has(item.kind))kinds.set(item.kind,[]);kinds.get(item.kind).push(item);}
 const groups=[];let drawn=0;
 for(const [kind,list] of kinds){
  const total=list.length,matrices=new Float32Array(total*16),tints=new Float32Array(total*3),centres=new Float32Array(total*4),beyond=new Float32Array(total),[round,middle]=ROUND[kind]||[1,.3];
  list.forEach((item,i)=>{
   place.set(item.x,item.y,item.z);turn.setFromEuler(euler.set(item.lean,item.turn,item.lean*.6,'YXZ'));size.setScalar(item.size);matrix.compose(place,turn,size).toArray(matrices,i*16);
   // What stands on top of the falls draws the skyline from the clearing.
   beyond[i]=farther(item);
   // A little warmer or cooler, lighter or darker, each its own.
   const warm=Math.sin(item.x*12.9+item.z*7.7)*.09;tints.set([item.shade*(1+warm),item.shade,item.shade*(1-warm)],i*3);
   centres.set([item.x,item.y+middle*item.size,item.z,round*item.size],i*4);
  });
  const layers=['near','far'].map(level=>{
   const model=models.get(level==='far'?`${kind}-far`:kind);if(!model||level==='far'&&near>0&&kind.startsWith('rock'))return null;const melt=new T.InstancedBufferAttribute(new Float32Array(total),1);melt.setUsage(T.DynamicDrawUsage);
   return Object.entries(model).map(([surface,geometry])=>{
    const mesh=new T.InstancedMesh(geometry,materials[surface],total);mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(total*3),3);
    geometry.setAttribute('melt',melt);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.name=`${kind}-${level}-${surface}`;mesh.frustumCulled=false;mesh.userData.dynamic=true;mesh.count=0;root.add(mesh);return mesh;
   });
  });
  groups.push({total,matrices,tints,centres,beyond,layers,reach:(REACH[kind]||54)*reach,near:!layers[1]?1e9:near*(NEAR[kind]||1),seen:new Int32Array(total),distance:new Float32Array(total)});
 }
 const view=new T.Matrix4(),inverse=new T.Matrix4(),frustum=new T.Frustum(),eye=new T.Vector3(),last=new T.Matrix4(),lastProjection=new T.Matrix4();let first=true;
 // `camera` in world space; the scenario may be parked elsewhere while a
 // portal is open, so everything is tested in the scenario's own space.
 function update(camera){
  inverse.copy(root.matrixWorld).invert();view.multiplyMatrices(camera.matrixWorldInverse,root.matrixWorld);
  if(!first&&same(view,last,.03)&&same(camera.projectionMatrix,lastProjection,.002))return false;
  first=false;last.copy(view);lastProjection.copy(camera.projectionMatrix);
  frustum.setFromProjectionMatrix(view.premultiply(camera.projectionMatrix));eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
  drawn=0;const planes=frustum.planes;
  // In the cave the hill over it hides what grows there.
  const cover=hidden(eye);
  for(const group of groups){
   const {centres,beyond,seen,distance,matrices,tints}=group;let n=0;
   for(let i=0;i<group.total;i++){
    const k=i*4,x=centres[k],y=centres[k+1],z=centres[k+2],r=centres[k+3]+.6;if(z<cover)continue;const d=Math.hypot(x-eye.x,y-eye.y,z-eye.z);
    if(d-r>group.reach+beyond[i])continue;let inside=true;
    for(let p=0;p<5;p++){const {normal:m,constant}=planes[p];if(m.x*x+m.y*y+m.z*z+constant<-r){inside=false;break;}}
    if(inside){seen[n++]=i;distance[i]=d;}
   }
   const order=seen.subarray(0,n).sort((a,b)=>distance[a]-distance[b]);
   // Near models up to the end of the trade, far ones from its start.
   const {near,reach}=group,trade=near*TRADE,fade=reach*LEAVE;
   let from=0,to=0;while(from<n&&distance[order[from]]<near)from++;to=from;while(to<n&&distance[order[to]]<near+trade)to++;
   if(!group.layers[0])from=to=0;if(!group.layers[1])from=to=n;
   group.layers.forEach((meshes,level)=>{
    if(!meshes)return;const start=level?from:0,count=(level?n:to)-start;
    meshes.forEach((mesh,part)=>{
     mesh.count=count;mesh.visible=count>0;if(!count)return;drawn+=count;const a=mesh.instanceMatrix,c=mesh.instanceColor,melt=mesh.geometry.attributes.melt;
     for(let i=0;i<count;i++){
      const s=order[start+i],m=s*16,o=i*16;for(let e=0;e<16;e++)a.array[o+e]=matrices[m+e];c.array[i*3]=tints[s*3];c.array[i*3+1]=tints[s*3+1];c.array[i*3+2]=tints[s*3+2];
      if(part)continue;const d=distance[s],traded=trade?Math.min(1,Math.max(0,(d-near)/trade)):1,left=Math.max(0,(d-centres[s*4+3]-reach-beyond[s]+fade)/fade);
      melt.array[i]=traded<1&&d>=near?(level?-Math.min(1,Math.max(1e-4,traded/.65)):Math.max(0,(traded-.35)/.65)):left>0?2+Math.min(1,left):0;
     }
     for(const [attribute,size] of part?[[a,16],[c,3]]:[[a,16],[c,3],[melt,1]]){attribute.clearUpdateRanges();attribute.addUpdateRange(0,count*size);attribute.needsUpdate=true;}
    });
   });
  }
  return true;
 }
 return {update,eye,get drawn(){return drawn;}};
}
function same(a,b,slack){for(let i=0;i<16;i++)if(Math.abs(a.elements[i]-b.elements[i])>(i>11?slack*4:slack))return false;return true;}

// How much foliage a body at (x,z) brushes, 0 to 1.
const LEAFY={shrub:.62,'shrub-tall':.7,philodendron:.75,heliconia:.7,fern:.6,treefern:.35};
export function foliage(items){
 const cells=new Map(),key=(x,z)=>`${Math.floor(x/2)}:${Math.floor(z/2)}`;
 for(const p of items)if(LEAFY[p.kind]){const k=key(p.x,p.z);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(p);}
 return (x,z)=>{let most=0;for(const i of [-2,0,2])for(const j of [-2,0,2])for(const p of cells.get(key(x+i,z+j))||[])most=Math.max(most,Math.min(1,(.4+LEAFY[p.kind]*p.size-Math.hypot(p.x-x,p.z-z))/.5));return Math.max(0,most);};
}
