import * as T from '../vendor/three.module.min.js';
import {SURFACES} from './seaside-house.js';

// Shapes made by the page in the house's own paint (seaside-house.js): each
// piece takes a colour and one of the painted surfaces, and all of them become
// one geometry, drawn at once. What the models of tools/blender get from their
// builder, cushions, the net on the beach or the pillars of the sanctuary get here.
const {abs,sin,cos,PI,hypot,max}=Math;
// Metres a surface takes before it repeats, as in tools/blender/seaside_kit.py.
const TILE={paint:2.4,planks:1.6,wood:.9,tiles:.62,roof:1.35,cloth:.8,plaid:.8,quilt:1.3,rug:1,stone:1.5,paper:1.2,wicker:.42,leafy:.8,smooth:1,slab:2.2};
export const tone=colour=>new T.Color().setStyle(colour,T.LinearSRGBColorSpace);
const place=new T.Matrix4(),spin=new T.Quaternion(),euler=new T.Euler(),spot=new T.Vector3(),size=new T.Vector3();

export function createShapes(){
 const position=[],normal=[],uv=[],color=[],uv2=[],index=[];const a=new T.Vector3(),n=new T.Vector3(),turned=new T.Matrix3(),tint=new T.Color();
 const kit={
  // geometry: one of three's own, thrown away. own: keep its uv, in tiles.
  // shade(x,y,z,nx,ny,nz): how much light a corner gets, 1 as painted; or [r,g,b],
  // with `outer`, the share of what comes in from outside (house.lit).
  add(geometry,colour,surface='smooth',{at=[0,0,0],turn=[0,0,0],scale=1,glow=0,own=false,shade=null,tile=TILE[surface]||1}={}){
   place.compose(spot.set(...at),spin.setFromEuler(euler.set(...turn,'YXZ')),typeof scale==='number'?size.setScalar(scale):size.set(...scale));turned.getNormalMatrix(place);
   const p=geometry.attributes.position,q=geometry.attributes.normal,t=geometry.attributes.uv,first=position.length/3,layer=SURFACES.indexOf(surface)/32;tint.copy(colour.isColor?colour:tone(colour));
   for(let i=0;i<p.count;i++){
    a.fromBufferAttribute(p,i);const lx=a.x*size.x,ly=a.y*size.y,lz=a.z*size.z;n.fromBufferAttribute(q,i);const mx=abs(n.x),my=abs(n.y),mz=abs(n.z);
    a.applyMatrix4(place);n.applyMatrix3(turned).normalize();position.push(a.x,a.y,a.z);normal.push(n.x,n.y,n.z);
    if(own&&t)uv.push(t.getX(i),t.getY(i));else if(my>=mx&&my>=mz)uv.push(lx/tile,lz/tile);else if(mx>mz)uv.push(lz/tile,ly/tile);else uv.push(lx/tile,ly/tile);
    const k=shade?shade(a.x,a.y,a.z,n.x,n.y,n.z):1,[r,g,b]=typeof k==='number'?[k,k,k]:k;color.push(tint.r*r,tint.g*g,tint.b*b,glow);uv2.push(layer,k.outer||0);
   }
   if(geometry.index)for(const i of geometry.index.array)index.push(first+i);else for(let i=0;i<p.count;i++)index.push(first+i);
   // A mirrored piece would show its inside.
   if(place.determinant()<0)for(let i=index.length-(geometry.index?.count??p.count);i<index.length;i+=3)[index[i],index[i+1]]=[index[i+1],index[i]];
   geometry.dispose();return kit;
  },
  box:(w,h,d,colour,surface,more)=>kit.add(softBox(w,h,d,more?.round??.012),colour,surface,more),
  // A round bar from one spot to another.
  rod(from,to,radius,colour,surface='smooth',{top=radius,sides=8,...more}={}){
   const dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2],long=hypot(dx,dy,dz);
   const geometry=new T.CylinderGeometry(top,radius,long,sides,max(1,more.rings||1));geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,dy,dz).divideScalar(long)));
   geometry.translate((from[0]+to[0])/2,(from[1]+to[1])/2,(from[2]+to[2])/2);return kit.add(geometry,colour,surface,more);
  },
  // Turned on a lathe: [radius, height] from the bottom up.
  turned:(profile,colour,surface,{sides=16,...more}={})=>kit.add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),sides),colour,surface,more),
  tube:(points,radius,colour,surface,{rings=points.length*4,sides=6,closed=false,...more}={})=>kit.add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed),rings,radius,sides,closed),colour,surface,more),
  done(){
   const geometry=new T.BufferGeometry();for(const [name,list,n] of [['position',position,3],['normal',normal,3],['uv',uv,2],['color',color,4],['uv2',uv2,2]])geometry.setAttribute(name,new T.Float32BufferAttribute(list,n));
   geometry.setIndex(index);geometry.computeBoundingSphere();return geometry;
  },
 };
 return kit;
}
// A box whose edges are cut, with faces that keep their flat shade: the line of
// the house runs along them without breaking at the corners.
export function softBox(w,h,d,r=.012){
 r=Math.min(r,w/2.2,h/2.2,d/2.2);const shape=new T.BoxGeometry(w,h,d,3,3,3),p=shape.attributes.position,n=shape.attributes.normal,v=new T.Vector3();
 const half=[w/2,h/2,d/2];
 for(let i=0;i<p.count;i++){
  const c=[p.getX(i),p.getY(i),p.getZ(i)].map((x,k)=>abs(x)<1e-6?0:abs(x)>half[k]-1e-5?Math.sign(x)*half[k]:Math.sign(x)*(half[k]-r));
  const inside=c.map((x,k)=>Math.max(-half[k]+r,Math.min(half[k]-r,x)));v.set(c[0]-inside[0],c[1]-inside[1],c[2]-inside[2]);
  if(v.lengthSq()>1e-12){v.normalize();p.setXYZ(i,inside[0]+v.x*r,inside[1]+v.y*r,inside[2]+v.z*r);n.setXYZ(i,v.x,v.y,v.z);}else p.setXYZ(i,...c);
 }
 return shape;
}
