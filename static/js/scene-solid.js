// What a modelled place is made of, worked out once from its own triangles:
// how high the thing under a foot really is (a cushion bulges, a rug has its
// thickness, a stone its round top) and which small cubes of space hold
// something, so that the camera never ends up inside a table or a plant.
// Everything is in the metres of the layout.
import * as T from '../vendor/three.module.min.js';
import {planted} from './forest-planting.js';

const {floor,ceil,max,min,hypot}=Math;
const CELL=.25,CUBE=.125;

// `meshes`: {geometry, matrix}, `box`: the space kept as cubes,
// `top`: nothing higher than this is stood upon.
export function* solidSteps(meshes,{box,top=1.8}){
 const {minX,maxX,minY,maxY,minZ,maxZ}=box,nx=ceil((maxX-minX)/CUBE),ny=ceil((maxY-minY)/CUBE),nz=ceil((maxZ-minZ)/CUBE);
 let full=new Uint8Array(nx*ny*nz);const faces=[],cells=new Map(),key=(i,j)=>i*4099+j;let done=0;
 for(const {geometry,matrix} of meshes){
  const p=geometry.attributes.position,index=geometry.index,count=index?index.count:p.count,at=k=>index?index.getX(k):k,e=matrix?.elements||[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],spots=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);for(let r=0;r<3;r++)spots[i*3+r]=e[r]*x+e[4+r]*y+e[8+r]*z+e[12+r];}
  for(let k=0;k<count;k+=3){
   if(++done%4000===0)yield;
   const a=at(k),b=at(k+1),c=at(k+2),[ax,ay,az]=[spots[a*3],spots[a*3+1],spots[a*3+2]],[bx,by,bz]=[spots[b*3],spots[b*3+1],spots[b*3+2]],[cx,cy,cz]=[spots[c*3],spots[c*3+1],spots[c*3+2]];
   const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az,up=uz*vx-ux*vz,size=hypot(uy*vz-uz*vy,up,ux*vy-uy*vx);if(size<1e-9)continue;
   // A face that looks up, low enough to be stood on.
   if(up>size*.35&&min(ay,by,cy)<top){
    const id=faces.length/9;faces.push(ax,ay,az,bx,by,bz,cx,cy,cz);
    for(let i=floor(min(ax,bx,cx)/CELL);i<=floor(max(ax,bx,cx)/CELL);i++)for(let j=floor(min(az,bz,cz)/CELL);j<=floor(max(az,bz,cz)/CELL);j++){const q=key(i,j);if(!cells.has(q))cells.set(q,[]);cells.get(q).push(id);}
   }
   if(max(ax,bx,cx)<minX||min(ax,bx,cx)>maxX||max(az,bz,cz)<minZ||min(az,bz,cz)>maxZ||max(ay,by,cy)<minY||min(ay,by,cy)>maxY)continue;
   const n=max(1,ceil(max(hypot(ux,uy,uz),hypot(vx,vy,vz),hypot(ux-vx,uy-vy,uz-vz))/(CUBE*.8)));
   for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){
    const x=floor((ax+(ux*i+vx*j)/n-minX)/CUBE),y=floor((ay+(uy*i+vy*j)/n-minY)/CUBE),z=floor((az+(uz*i+vz*j)/n-minZ)/CUBE);
    if(x>=0&&y>=0&&z>=0&&x<nx&&y<ny&&z<nz)full[x+nx*(y+ny*z)]=1;
   }
  }
 }
 // Grown by one cube every way: the room the lens itself takes up.
 for(const step of [1,nx,nx*ny]){const wide=full.slice();for(let i=step;i<full.length-step;i++)if(full[i-step]||full[i+step])wide[i]=1;full=wide;yield;}
 const flat=new Float32Array(faces);
 return {
  // The highest face at (x,z) between two heights, or null.
  surface(x,z,low,high){
   let best=null;const near=cells.get(key(floor(x/CELL),floor(z/CELL)));if(!near)return best;
   for(const id of near){
    const o=id*9,ax=flat[o],az=flat[o+2],ux=flat[o+3]-ax,uz=flat[o+5]-az,vx=flat[o+6]-ax,vz=flat[o+8]-az,det=ux*vz-uz*vx;if(det>-1e-9&&det<1e-9)continue;
    const s=((x-ax)*vz-(z-az)*vx)/det,t=(ux*(z-az)-uz*(x-ax))/det;if(s<-1e-4||t<-1e-4||s+t>1.0001)continue;
    const y=flat[o+1]+s*(flat[o+4]-flat[o+1])+t*(flat[o+7]-flat[o+1]);if(y>=low&&y<=high&&(best===null||y>best))best=y;
   }
   return best;
  },
  // Whether something stands there, or right next to it.
  solid(x,y,z){
   const i=floor((x-minX)/CUBE),j=floor((y-minY)/CUBE),k=floor((z-minZ)/CUBE);
   return i>=0&&j>=0&&k>=0&&i<nx&&j<ny&&k<nz&&full[i+nx*(j+ny*k)]===1;
  },
 };
}

// The same for the loose stones and logs of a planted place, some hundreds:
// each is worked out the first time something stands by it. Gives how high
// the stone is at (x,z) between two heights, or null.
export function createStones(items,models){
 const SIDE=2,near=new Map(),made=new Map(),nowhere={minX:0,maxX:0,minY:0,maxY:0,minZ:0,maxZ:0},key=(i,j)=>i*4099+j;
 for(const item of items){
  if(!/^rock|^log$/.test(item.kind)||!models.get(item.kind))continue;const r=item.size*(item.kind==='log'?2.2:1.2);
  for(let i=floor((item.x-r)/SIDE);i<=floor((item.x+r)/SIDE);i++)for(let j=floor((item.z-r)/SIDE);j<=floor((item.z+r)/SIDE);j++){const k=key(i,j);if(!near.has(k))near.set(k,[]);near.get(k).push(item);}
 }
 const build=item=>{const steps=solidSteps([{geometry:models.get(item.kind).solid,matrix:planted(item,new T.Matrix4())}],{box:nowhere,top:Infinity});let step;do step=steps.next();while(!step.done);made.set(item,step.value);return step.value;};
 return (x,z,low,high)=>{let best=null;for(const item of near.get(key(floor(x/SIDE),floor(z/SIDE)))||[]){if(hypot(x-item.x,z-item.z)>item.size*(item.kind==='log'?2.2:1.2))continue;const y=(made.get(item)||build(item)).surface(x,z,low,high);if(y!==null&&(best===null||y>best))best=y;}return best;};
}
