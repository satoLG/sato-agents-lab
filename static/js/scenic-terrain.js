import * as T from '../vendor/three.module.min.js';

// The ground in square cells, small where feet, water and light need the
// detail and large under the far trees. A cell next to smaller ones takes
// their corners in, so no crack opens between sizes.
// `detail(x,z,size)` says how large a cell may be there; `skip(x,z,size)` leaves
// one out.
// `lane(x,z)`, where there is one, says how far a road's middle is, with its
// side, and how far along it a spot lies.
export function* terrainSteps({X0,Z0,X1,Z1,detail,groundHeight,soilAt,skip,lane}){
 const ROOT=4,UNIT=.25,cells=[],corners=new Map(),key=(i,j)=>i*100003+j;
 for(let x=X0;x<X1;x+=ROOT){for(let z=Z0;z<Z1;z+=ROOT)(function split(x,z,size){
  if(size>detail(x+size/2,z+size/2,size)+1e-6){const h=size/2;split(x,z,h);split(x+h,z,h);split(x,z+h,h);split(x+h,z+h,h);return;}
  const i=Math.round((x-X0)/UNIT),j=Math.round((z-Z0)/UNIT),n=Math.round(size/UNIT);cells.push([i,j,n]);
  for(const [a,b] of [[i,j],[i+n,j],[i,j+n],[i+n,j+n]])if(!corners.has(key(a,b)))corners.set(key(a,b),-1);
 })(x,z,ROOT);yield;}
 const positions=[],normals=[],soils=[],lanes=[],indices=[],normal=new T.Vector3();
 function vertex(i,j,store=true){
  const k=key(i,j);if(store&&corners.get(k)>=0)return corners.get(k);
  const x=X0+i*UNIT,z=Z0+j*UNIT,y=groundHeight(x,z),e=.12,id=positions.length/3;positions.push(x,y,z);
  normal.set(groundHeight(x-e,z)-groundHeight(x+e,z),2*e,groundHeight(x,z-e)-groundHeight(x,z+e)).normalize();normals.push(normal.x,normal.y,normal.z);
  soils.push(...soilAt(x,z,normal.y));if(lane)lanes.push(...lane(x,z));if(store)corners.set(k,id);return id;
 }
 let laid=0;
 for(const [i,j,n] of cells){
  if(++laid%64===0)yield;
  if(skip?.(X0+(i+n/2)*UNIT,Z0+(j+n/2)*UNIT,n*UNIT))continue;
  // Walk the four sides, picking up any corner a smaller neighbour left.
  const ring=[];
  for(let s=0;s<n;s++)if(s===0||corners.has(key(i,j+s)))ring.push([i,j+s]);
  for(let s=0;s<n;s++)if(s===0||corners.has(key(i+s,j+n)))ring.push([i+s,j+n]);
  for(let s=0;s<n;s++)if(s===0||corners.has(key(i+n,j+n-s)))ring.push([i+n,j+n-s]);
  for(let s=0;s<n;s++)if(s===0||corners.has(key(i+n-s,j)))ring.push([i+n-s,j]);
  const ids=ring.map(([a,b])=>vertex(a,b));
  if(ids.length===4){indices.push(ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]);continue;}
  const middle=vertex(i+n/2,j+n/2,false);for(let s=0;s<ids.length;s++)indices.push(middle,ids[s],ids[(s+1)%ids.length]);
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(positions.length/3*2),2));geometry.setAttribute('soils',new T.Float32BufferAttribute(soils,4));if(lane)geometry.setAttribute('lane',new T.Float32BufferAttribute(lanes,2));geometry.setIndex(indices);return geometry;
}
