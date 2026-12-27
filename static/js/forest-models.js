import * as T from '../vendor/three.module.min.js';
import {LAYERS} from './forest-materials.js';
import {pause} from './in-slices.js';

export const FOREST_MODELS=new URL('../models/forest/forest.glb',import.meta.url).href;

// The forest and the hill by the sea are planted from the same file, read once.
// Each gets geometries of its own over the same numbers, so that both can add
// what is theirs; whoever moves the numbers themselves takes a clone.
let models=null;
export async function forestModels(){
 models||=loadModels();models.catch(()=>{models=null;});
 return new Map([...await models].map(([model,parts])=>[model,Object.fromEntries(Object.entries(parts).map(([surface,source])=>{
  const geometry=new T.BufferGeometry();for(const [name,attribute] of Object.entries(source.attributes))geometry.setAttribute(name,attribute);
  geometry.setIndex(source.index);geometry.boundingSphere=source.boundingSphere;return [surface,geometry];
 }))]));
}
// forest.glb holds one mesh per model and surface, named `model|surface`.
// Surfaces other than leaves share one material, so they become one geometry
// that knows which tile each vertex shows.
async function loadModels(){
 const {GLTFLoader,MeshoptDecoder}=await import('../vendor/gltf-loader.module.js');
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(FOREST_MODELS),parts=new Map();
 scene.updateMatrixWorld(true);
 scene.traverse(object=>{
  if(!object.isMesh)return;const [model,surface]=(object.name.includes('|')?object.name:object.parent?.name||'').split('|');if(!surface)return;
  if(!parts.has(model))parts.set(model,[]);parts.get(model).push({surface,geometry:object.geometry,matrix:object.matrixWorld});object.material.dispose?.();
 });
 const models=new Map();
 for(const [model,list] of parts){
  await pause();
  const made={},solids=list.filter(p=>LAYERS.includes(p.surface));
  if(solids.length)made.solid=joinSurfaces(solids);
  for(const p of list)if(!LAYERS.includes(p.surface))made[p.surface==='leaf'?'leaves':p.surface]=joinSurfaces([p]);
  models.set(model,made);
 }
 for(const [model,{solid}] of models)if(solid&&models.has(`${model}-far`))await restOn(solid,models.get(`${model}-far`).solid);
 for(const [model,{leaves}] of models)if(leaves&&!ONCE.has(model)){await pause();rootLeaves(leaves);const twin=models.get(`${model}-far`)?.leaves;if(twin)leavesOn(leaves,twin);}
 return models;
}
// What stands in one place and is always drawn whole.
const ONCE=new Set(['cliff','temple','cave','shelter','campfire','stump','bow']);
// Where each leaf (a card, or a frond of a few) is held: a plant that leaves
// draws its leaves back into there (`melt` in forest-materials.js).
export function rootLeaves(leaves){
 const {position:p,color:c}=leaves.attributes,root=new Float32Array(p.count*3),at=new T.Vector3(),spot=new T.Vector3();
 for(const part of partsOf(leaves)){
  // The wind moves the tip most and the stalk least.
  let still=1;for(const i of part)still=Math.min(still,c.getW(i));
  const held=part.filter(i=>c.getW(i)<=still+.06);at.set(0,0,0);for(const i of held)at.add(spot.fromBufferAttribute(p,i));at.divideScalar(held.length);
  for(const i of part)at.toArray(root,i*3);
 }
 leaves.setAttribute('root',new T.BufferAttribute(root,3));
}
// Where each leaf goes as the plant takes the shape of its lighter twin: onto
// the nearest leaf of the twin that shows the same picture, spot by spot of
// that picture. Every leaf of the twin gets at least one, so that at the end
// one model stands exactly where the other does. A leaf with no such twin (a
// climber on the trunk) draws back into where it is held.
export function leavesOn(leaves,twin){
 const {position:p,normal:n,color:c,uv,root}=leaves.attributes,rest=root.array.slice(),restNormal=n.array.slice(),restColor=c.array.slice();
 const cards=geometry=>{const {position:q,uv:u}=geometry.attributes;return partsOf(geometry).map(part=>{
  const box=new T.Box2(),at=new T.Vector2();for(const i of part)box.expandByPoint(at.fromBufferAttribute(u,i));
  const corners=[[box.min.x,box.min.y],[box.max.x,box.min.y],[box.min.x,box.max.y],[box.max.x,box.max.y]].map(([x,y])=>{let best=part[0],least=9;for(const i of part){const d=Math.hypot(u.getX(i)-x,u.getY(i)-y);if(d<least){least=d;best=i;}}return new T.Vector3().fromBufferAttribute(q,best);});
  return {part,corners,tile:[box.min.x,box.min.y,box.max.x,box.max.y].map(v=>Math.round(v*32)).join()};
 });};
 const mine=cards(leaves),theirs=cards(twin),pairs=[],owner=new Map(),turned=new Map();
 mine.forEach((a,i)=>theirs.forEach((b,k)=>{if(a.tile===b.tile)pairs.push([a.corners.reduce((sum,v,m)=>sum+v.distanceTo(b.corners[m]),0),i,k]);}));
 pairs.sort((a,b)=>a[0]-b[0]);
 for(const [,i,k] of pairs)if(!turned.has(i)&&!owner.has(k)){turned.set(i,k);owner.set(k,i);}
 for(const [,i,k] of pairs)if(!turned.has(i))turned.set(i,k);
 // The twin's leaves by triangle, to look a spot of the picture up.
 const faces=new Map(theirs.flatMap(({part},k)=>part.map(i=>[i,k]))),sheets=theirs.map(()=>[]),{index,attributes:t}=twin;
 for(let i=0;i<index.count;i+=3){const at=[0,1,2].map(m=>index.getX(i+m));sheets[faces.get(at[0])].push(at);}
 const spot=new T.Vector3(),weight=new T.Vector3(),corner=[0,1,2].map(()=>new T.Vector3());
 for(const [i,k] of turned){
 // A bend of the twin goes to the nearest vertex, the rest lies in between.
 const bends=new Map(theirs[k].part.map(w=>{let near=0,least=9;for(const v of mine[i].part){const d=Math.hypot(uv.getX(v)-t.uv.getX(w),uv.getY(v)-t.uv.getY(w));if(d<least){least=d;near=v;}}return [near,w];}));
 for(const v of mine[i].part){
  const w=bends.get(v);w===undefined?spot.set(uv.getX(v),uv.getY(v),0):spot.set(t.uv.getX(w),t.uv.getY(w),0);let on=null,inside=-1e9,share=null;
  for(const at of sheets[k]){at.forEach((w,m)=>corner[m].set(t.uv.getX(w),t.uv.getY(w),0));if(!T.Triangle.getBarycoord(spot,...corner,weight))continue;const least=Math.min(weight.x,weight.y,weight.z);if(least>inside){inside=least;on=at;share=weight.toArray();}}
  if(!on)continue;
  for(const [name,size,to] of [['position',3,rest],['normal',4,restNormal],['color',4,restColor]])for(let e=0;e<size;e++)to[v*size+e]=on.reduce((sum,w,m)=>sum+t[name].array[w*size+e]*share[m],0);
 }
 }
 leaves.setAttribute('rest',new T.BufferAttribute(rest,3));leaves.setAttribute('restNormal',new T.BufferAttribute(restNormal,4,true));leaves.setAttribute('restColor',new T.BufferAttribute(restColor,4,true));
}
// Where each vertex of a model goes as it takes the shape of its lighter twin
// (`melt` in forest-materials.js): the nearest spot of the twin's skin. A part
// the twin does not have, such as a hanging vine, is drawn in where it grows
// from; without a twin a model shrinks to its own middle.
async function restOn(solid,twin){
 const {position:p,normal:n}=solid.attributes,rest=new Float32Array(p.count*3),off=new Float32Array(p.count),face=new Int8Array(p.count*4),at=new T.Vector3(),spot=new T.Vector3(),best=new T.Vector3(),up=new T.Vector3(),triangles=[];
 if(twin){const {position:q}=twin.attributes,{index}=twin;for(let i=0;i<index.count;i+=3){const [a,b,c]=[0,1,2].map(k=>index.getX(i+k)),t=new T.Triangle(...[a,b,c].map(k=>new T.Vector3().fromBufferAttribute(q,k)));t.of=[a,b,c].map(k=>new T.Vector3().fromBufferAttribute(twin.attributes.normal,k));t.ball=new T.Box3().setFromPoints([t.a,t.b,t.c]).getBoundingSphere(new T.Sphere());triangles.push(t);}}
 for(let i=0;i<p.count;i++){
  if(i%200===199)await pause();
  at.fromBufferAttribute(p,i);let least=1e9,on=null;
  for(const t of triangles){const {center,radius}=t.ball,far=center.distanceTo(at)-radius;if(far>0&&far*far>=least)continue;t.closestPointToPoint(at,spot);const d=spot.distanceToSquared(at);if(d<least){least=d;on=t;best.copy(spot);}}
  if(on){on.getInterpolation(best,...on.of,up);if(!(up.lengthSq()>1e-6))up.fromBufferAttribute(n,i);up.normalize();}else{best.set(0,at.y,0);up.fromBufferAttribute(n,i);}
  off[i]=on?Math.sqrt(least):0;best.toArray(rest,i*3);face.set([up.x*127,up.y*127,up.z*127],i*4);
 }
 for(const part of partsOf(solid)){
  let most=0,root=part[0];for(const i of part){most=Math.max(most,off[i]);if(off[i]<off[root])root=i;}
  if(most>STRAY)for(const i of part)rest.copyWithin(i*3,root*3,root*3+3);
 }
 solid.setAttribute('rest',new T.BufferAttribute(rest,3));solid.setAttribute('restNormal',new T.BufferAttribute(face,4,true));
}
// How far from its twin's skin, in metres, a part may lie and still turn into it.
const STRAY=.3;
// The vertices of each piece that hangs together, seams included.
export function partsOf({attributes:{position:p},index}){
 const above=Array.from({length:p.count},(_,i)=>i),top=i=>{while(above[i]!==i)i=above[i]=above[above[i]];return i;},same=new Map(),parts=new Map();
 for(let i=0;i<p.count;i++){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e3)).join();if(same.has(key))above[top(i)]=top(same.get(key));else same.set(key,i);}
 for(let i=0;i<index.count;i+=3)for(const k of [1,2])above[top(index.getX(i+k))]=top(index.getX(i));
 for(let i=0;i<p.count;i++){const t=top(i);if(!parts.has(t))parts.set(t,[]);parts.get(t).push(i);}
 return [...parts.values()];
}
// Plain floats for places, small integers for the rest.
export function joinSurfaces(parts){
 const total=parts.reduce((n,p)=>n+p.geometry.attributes.position.count,0),count=parts.reduce((n,p)=>n+p.geometry.index.count,0);
 const position=new Float32Array(total*3),normal=new Int8Array(total*4),uv=new Float32Array(total*2),color=new Uint8Array(total*4),surface=new Uint8Array(total),index=new (total>65535?Uint32Array:Uint16Array)(count);
 const point=new T.Vector3(),turned=new T.Matrix3();let v=0,f=0;
 for(const {geometry,matrix,surface:name} of parts){
  const {position:p,normal:n,uv:u,color:c}=geometry.attributes;turned.getNormalMatrix(matrix);
  for(let i=0;i<p.count;i++){
   const k=v+i;point.fromBufferAttribute(p,i).applyMatrix4(matrix).toArray(position,k*3);
   point.fromBufferAttribute(n,i).applyMatrix3(turned).normalize();normal[k*4]=point.x*127;normal[k*4+1]=point.y*127;normal[k*4+2]=point.z*127;
   uv[k*2]=u.getX(i);uv[k*2+1]=u.getY(i);color[k*4]=c.getX(i)*255+.5;color[k*4+1]=c.getY(i)*255+.5;color[k*4+2]=c.getZ(i)*255+.5;color[k*4+3]=c.getW(i)*255+.5;
   surface[k]=Math.max(0,LAYERS.indexOf(name));
  }
  for(let i=0;i<geometry.index.count;i++)index[f+i]=geometry.index.getX(i)+v;
  v+=p.count;f+=geometry.index.count;geometry.dispose();
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(position,3));geometry.setAttribute('normal',new T.BufferAttribute(normal,4,true));
 geometry.setAttribute('uv',new T.BufferAttribute(uv,2));geometry.setAttribute('color',new T.BufferAttribute(color,4,true));geometry.setAttribute('surface',new T.BufferAttribute(surface,1));geometry.setIndex(new T.BufferAttribute(index,1));geometry.computeBoundingSphere();return geometry;
}
