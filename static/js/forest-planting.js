import * as T from '../vendor/three.module.min.js';

// Draws the planted forest: a few thousand plants and rocks from some forty
// models. Each frame that the view has moved, the ones it can see are picked
// on the CPU (a sphere test and a distance), nearest first, and copied into
// one instance buffer per model and surface; far ones use a lighter model.
// So the cost follows what is on screen, not the size of the map.
const REACH={grass:17,fern:24,bromeliad:24,'rock-1':34,'rock-2':34,'rock-3':34,heliconia:32,philodendron:32,shrub:36,'shrub-tall':40};
// Rough radius around the middle of each model, for the view test.
const ROUND={fig:[5.5,4.5],jequitiba:[6,5.5],jucara:[5,4.6],cecropia:[4.6,4.2],treefern:[2.8,1.8],'shrub-tall':[1.9,1.4],shrub:[1.3,.7],heliconia:[1.9,1],philodendron:[1.3,.7],log:[2,.3]};

export function createPlanting(root,items,models,materials,{near=16,reach=1}={}){
 const kinds=new Map(),matrix=new T.Matrix4(),turn=new T.Quaternion(),euler=new T.Euler(),place=new T.Vector3(),size=new T.Vector3();
 for(const item of items){if(!kinds.has(item.kind))kinds.set(item.kind,[]);kinds.get(item.kind).push(item);}
 const groups=[];let drawn=0;
 for(const [kind,list] of kinds){
  const total=list.length,matrices=new Float32Array(total*16),tints=new Float32Array(total*3),centres=new Float32Array(total*4),beyond=new Float32Array(total),[round,middle]=ROUND[kind]||[1,.3];
  list.forEach((item,i)=>{
   place.set(item.x,item.y,item.z);turn.setFromEuler(euler.set(item.lean,item.turn,item.lean*.6,'YXZ'));size.setScalar(item.size);matrix.compose(place,turn,size).toArray(matrices,i*16);
   // What stands on top of the falls draws the skyline from the clearing.
   if(item.z<-41&&item.y>3)beyond[i]=30;
   // A little warmer or cooler, lighter or darker, each its own.
   const warm=Math.sin(item.x*12.9+item.z*7.7)*.09;tints.set([item.shade*(1+warm),item.shade,item.shade*(1-warm)],i*3);
   centres.set([item.x,item.y+middle*item.size,item.z,round*item.size],i*4);
  });
  const layers=['near','far'].map(level=>{
   const model=models.get(level==='far'?`${kind}-far`:kind);if(!model)return null;
   return Object.entries(model).map(([surface,geometry])=>{
    const mesh=new T.InstancedMesh(geometry,materials[surface],total);mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(total*3),3);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.name=`${kind}-${level}-${surface}`;mesh.frustumCulled=false;mesh.userData.dynamic=true;mesh.count=0;root.add(mesh);return mesh;
   });
  });
  groups.push({total,matrices,tints,centres,beyond,layers,reach:(REACH[kind]||48)*reach,near:layers[1]?near*(kind==='fern'||kind==='shrub'?.7:1):1e9,seen:new Int32Array(total),distance:new Float32Array(total)});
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
  for(const group of groups){
   const {centres,beyond,seen,distance,matrices,tints}=group;let n=0;
   for(let i=0;i<group.total;i++){
    const k=i*4,x=centres[k],y=centres[k+1],z=centres[k+2],r=centres[k+3]+.6,d=Math.hypot(x-eye.x,y-eye.y,z-eye.z);
    if(d-r>group.reach+beyond[i])continue;let inside=true;
    for(let p=0;p<5;p++){const {normal:m,constant}=planes[p];if(m.x*x+m.y*y+m.z*z+constant<-r){inside=false;break;}}
    if(inside){seen[n++]=i;distance[i]=d;}
   }
   const order=seen.subarray(0,n).sort((a,b)=>distance[a]-distance[b]);
   let split=0;while(split<n&&distance[order[split]]<group.near)split++;
   if(!group.layers[0])split=0;if(!group.layers[1])split=n;
   group.layers.forEach((meshes,level)=>{
    if(!meshes)return;const from=level?split:0,count=(level?n:split)-from;
    for(const mesh of meshes){
     mesh.count=count;mesh.visible=count>0;if(!count)continue;drawn+=count;const a=mesh.instanceMatrix,c=mesh.instanceColor;
     for(let i=0;i<count;i++){const s=order[from+i],m=s*16,o=i*16;for(let e=0;e<16;e++)a.array[o+e]=matrices[m+e];c.array[i*3]=tints[s*3];c.array[i*3+1]=tints[s*3+1];c.array[i*3+2]=tints[s*3+2];}
     a.clearUpdateRanges();a.addUpdateRange(0,count*16);a.needsUpdate=true;c.clearUpdateRanges();c.addUpdateRange(0,count*3);c.needsUpdate=true;
    }
   });
  }
  return true;
 }
 return {update,eye,get drawn(){return drawn;}};
}
function same(a,b,slack){for(let i=0;i<16;i++)if(Math.abs(a.elements[i]-b.elements[i])>(i>11?slack*4:slack))return false;return true;}
