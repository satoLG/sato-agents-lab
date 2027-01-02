import * as T from '../vendor/three.module.min.js';
import {createShapes,tone} from './house-shapes.js';
import {createRobotShadow} from './robot-shadow.js';

// Cushions and books left on the floor of the house, in its own paint and line
// (ADR 0060). They are only shapes here: who carries, throws and pushes them
// moves `root`, in the layout's metres (1 is two of the world's).
//
//  createCushion(house,{kind})  kind: 'round' | 'square' | 'plaid' | 'quilt'
//  createBook(house,{cover})    cover: 0 to 7, the drawings of the art sheet
//
// Both give the same back:
//  root      the group to move and turn. Its origin is the middle of the thing,
//            so at rest on a floor it stands at y = floor + half.y
//  half      half its size on each axis {x,y,z}, for a box that turns with it
//  radius    a ball around it · mass in kilos · bounce 0 to 1 · slide 0 to 1
//  colliders [{x,z,radius,bottom,top}] about the origin, for whoever walks by
//  points    {hold:[x,y,z]} where a hand takes it
//  squash(k) pressed flat, 0 to 1 (a cushion landed on); books ignore it
//  lay({floor,footing,shade}) each frame after moving it: its shadow
//  dispose()
// Where each one lies when one comes in is LOOSE_THINGS (seaside-layout.js).
const {abs,pow,sin,cos,PI,sign,max,min}=Math;
const LOOKS={
 round:{radius:.25,high:.085,cloth:'#2f8a8f',trim:'#f2c65c',surface:'cloth'},
 square:{side:.235,high:.08,cloth:'#f0b43c',trim:'#c9652f',surface:'cloth'},
 plaid:{side:.225,high:.08,cloth:'#ffffff',trim:'#e6604a',surface:'plaid'},
 quilt:{side:.245,high:.08,cloth:'#ffffff',trim:'#2f7f8a',surface:'quilt'},
};
const COVERS=['#e8674a','#2f7f8a','#f0b440','#6a5a9a','#3f8f5f','#26416b','#c9573f','#4a7fae'];

// Filled cloth: fat in the middle, a seam all around, its corners pulled in.
function pillow({side,radius,high}){
 const n=12,position=[],uv=[],index=[];
 for(const up of [1,-1])for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
  let u=i/n*2-1,w=j/n*2-1;let x,z,edge;
  if(radius){ // from a square grid to a disc
   const a=u*Math.sqrt(1-w*w/2),b=w*Math.sqrt(1-u*u/2),r=min(1,Math.hypot(a,b));x=a*radius;z=b*radius;edge=pow(max(0,1-pow(r,5)),.5)*(1-.3*Math.exp(-r*r*34));
  }else{
   u=sin(u*PI/2)*.35+u*.65;w=sin(w*PI/2)*.35+w*.65;
   x=side*u*(1-.075*(1-w*w));z=side*w*(1-.075*(1-u*u));edge=pow(max(0,(1-pow(abs(u),3.2))*(1-pow(abs(w),3.2))),.42);
   // A few folds run in from the corners.
   edge*=1-.05*sin(9*(u+w))*abs(u*w);
  }
  position.push(x,up*high*edge,z);uv.push(x,z);
 }
 const row=n+1,half=row*row;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*row+i,b=a+1,c=a+row,d=c+1;index.push(a,c,b,b,c,d,a+half,b+half,c+half,b+half,d+half,c+half);}
 const shape=new T.BufferGeometry();shape.setAttribute('position',new T.Float32BufferAttribute(position,3));shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));shape.setIndex(index);shape.computeVertexNormals();return shape;
}
function carried(house,name,{roofed,half,radius,mass,bounce,slide,hold,size}){
 const root=new T.Group(),body=new T.Group(),shadow=createRobotShadow(size,{pull:.16});root.name=name;root.add(body);
 return {root,body,shadow:shadow.mesh,roofed,half,radius,mass,bounce,slide,colliders:[{x:0,z:0,radius:max(half.x,half.z),bottom:-half.y,top:half.y}],points:{hold},
  squash(){},
  lay({floor=0,footing=null,shade=1}={}){if(!shadow.mesh.parent)root.parent?.add(shadow.mesh);shadow.lay({x:root.position.x,y:max(floor,root.position.y-half.y),z:root.position.z},{floor,footing,shade});},
  dispose(){shadow.dispose();root.removeFromParent();body.traverse(o=>{if(/-ink$/.test(o.name))return;o.geometry?.dispose();o.material?.dispose();});}};
}
export function createCushion(house,{kind='round',roofed}={}){
 const look=LOOKS[kind]||LOOKS.round,across=look.radius||look.side,half={x:across,y:look.high,z:across};
 const prop=carried(house,`cushion-${kind}`,{half,radius:across*1.1,mass:.6,bounce:.32,slide:.35,hold:[0,0,across*.8],size:across*1.6});
 const kit=createShapes();kit.add(pillow(look),look.cloth,look.surface);
 // The cord along the seam, and a button where the round one is tied down.
 const seam=[];for(let i=0;i<28;i++){const a=i/28*2*PI;if(look.radius)seam.push([cos(a)*across,0,sin(a)*across]);else{const c=cos(a),s=sin(a),k=1/max(abs(c),abs(s)),u=c*k,w=s*k;seam.push([across*u*(1-.075*(1-w*w)),0,across*w*(1-.075*(1-u*u))]);}}
 kit.tube(seam,.011,look.trim,'cloth',{closed:true,rings:56,sides:5});
 if(look.radius)for(const up of [1,-1])kit.add(new T.SphereGeometry(.026,10,6),look.trim,'cloth',{at:[0,up*look.high*.69,0],scale:[1,.5,1]});
 prop.body.add(house.thing(kit.done(),prop.root.name,{roofed}));prop.kind='cushion';
 prop.squash=k=>{prop.body.scale.set(1+.14*k,1-.42*k,1+.14*k);prop.body.position.y=-look.high*.42*k;};
 return prop;
}
export function createBook(house,{cover=0,roofed}={}){
 const w=.088,h=.019,d=.122,colour=COVERS[cover%8],dark=tone(colour).multiplyScalar(.72),half={x:w,y:h,z:d};
 const prop=carried(house,`book-${cover}`,{half,radius:.15,mass:.35,bounce:.12,slide:.6,hold:[w,0,0],size:.27});
 const kit=createShapes();
 for(const up of [1,-1])kit.box(w*2,.005,d*2,colour,'smooth',{at:[0,up*(h-.0025),0],round:.002});
 kit.box(.007,h*2,d*2,dark,'smooth',{at:[-w+.0035,0,0],round:.003}).box(w*2-.014,h*2-.011,d*2-.012,'#f4e7c6','paper',{at:[.001,0,0],round:.001});
 // A ribbon left between the pages.
 kit.box(.008,.0015,.05,'#d8503c','cloth',{at:[.03,0,d+.018],round:.0005});
 prop.body.add(house.thing(kit.done(),prop.root.name,{roofed}));
 // Its cover, from the same sheet as the pile on the low table.
 const i=cover%8,x=i<4?864:(i-4)*114,y=i<4?i*164:656,u0=(x+1.5)/1024,u1=(x+112.5)/1024,v0=(y+1.5)/1024,v1=(y+162.5)/1024,face=new T.PlaneGeometry(w*2-.012,d*2-.01);
 const {uv}=face.attributes;uv.setXY(0,u0,v0);uv.setXY(1,u1,v0);uv.setXY(2,u0,v1);uv.setXY(3,u1,v1);
 face.rotateX(-PI/2).translate(.003,h+.0008,0);face.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:4},()=>[1,1,1,0]).flat(),4));
 prop.body.add(house.thing(face,`${prop.root.name}-cover`,{picture:true,roofed}));prop.kind='book';
 return prop;
}
// The same two by number, as home-things.js asks for them: {cushion(look), book(look)}.
const KINDS=['round','square','plaid','quilt'];
export const thingsFor=(house,{roofed}={})=>({cushion:look=>createCushion(house,{kind:KINDS[look%4],roofed}),book:look=>createBook(house,{cover:look,roofed})});
