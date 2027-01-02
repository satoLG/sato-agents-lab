import * as T from '../vendor/three.module.min.js';
import {createShapes,tone} from './house-shapes.js';
import {createRobotShadow} from './robot-shadow.js';
import {COURT,groundHeight} from './seaside-layout.js';

// The volleyball court on the side beach (ADR 0060): two poles of driftwood with
// a net, a blue tape laid on the sand, the ball, and what the boy brought along.
// The game itself is not here.
//
//  createCourt(house) ->
//  root      add it to the scenario: it stands at COURT (seaside-layout.js), or
//            put it in a group of your own there and set its position to 0. In it
//            the net stands at x = 0, the robot plays at x > 0 and the boy, with
//            the sea behind him, at x < 0; y = 0 is the sand. In the layout's
//            metres (1 is two of the world's).
//  ball      {root,radius,lay({shade})} root is a child of `root`: move and turn
//            it there, then lay its shadow
//  net       {x:0,top,bottom,half} half its length; shake(z,y,force) makes it wave
//  size      {long,wide,net} half of the lines along x and z, the net's height
//  points    {player,kid,talk,serve,center} in the court's metres [x,z]
//  ground(x,z)        height of the sand in the court's metres
//  inside(x,z,by=0)   within the lines
//  colliders in the LAYOUT's metres, as seasideObstacles takes them
//  tick(t)   the wind in the net · dispose()
export const SIZE={long:4,wide:2.2,net:1.22};
const {sin,cos,abs,PI,max,exp,hypot}=Math;
const TOP=SIZE.net,LOW=.76,POLE=SIZE.wide+.36,BALL=.15;
// Built with x across and z along, the boy's side at z > 0, and turned a quarter.
const BASE=COURT.y,turned=(x,z)=>[-z,x];
const ground=(x,z)=>groundHeight(COURT.x+x,COURT.z+z)-BASE,sand=(x,z)=>ground(...turned(x,z));
const PARASOL=[-3.15,2.3],TOWEL=[-3.3,3.3],BUCKET=[-2.8,2.95];

function ballShape(){
 // Three bands of cloth on each side, as on the balls of the beach.
 const shape=new T.SphereGeometry(BALL,28,18),colours=[tone('#f6c93f'),tone('#f4f1e4'),tone('#3a86b4')];
 const flat=shape.toNonIndexed(),q=flat.attributes.position,col=new Float32Array(q.count*4),two=new Float32Array(q.count*2);
 for(let i=0;i<q.count;i+=3){
  const x=(q.getX(i)+q.getX(i+1)+q.getX(i+2))/3,y=(q.getY(i)+q.getY(i+1)+q.getY(i+2))/3,z=(q.getZ(i)+q.getZ(i+1)+q.getZ(i+2))/3,ax=abs(x),ay=abs(y),az=abs(z);
  const [u,main]=ax>=ay&&ax>=az?[y,ax]:ay>=az?[z,ay]:[x,az],band=u/main<-.33?0:u/main<.33?1:2,tint=colours[band];
  for(let k=0;k<3;k++){col.set([tint.r,tint.g,tint.b,0],(i+k)*4);two[(i+k)*2]=13/32;}
 }
 shape.dispose();flat.setAttribute('color',new T.BufferAttribute(col,4));flat.setAttribute('uv2',new T.BufferAttribute(two,2));return flat;
}
export function createCourt(house){
 const root=new T.Group(),inner=new T.Group(),kit=createShapes();root.name='volleyball-court';root.position.set(COURT.x,BASE,COURT.z);inner.rotation.y=-PI/2;root.add(inner);
 const across=SIZE.wide,along=SIZE.long;
 // The poles, a little crooked, held by ropes to pegs in the sand.
 for(const side of [-1,1]){
  const x=side*POLE,g=sand(x,0);
  kit.tube([[x+.02*side,g-.35,0],[x,g+.3,.012],[x+.014*side,.86,-.01],[x+.03*side,TOP+.16,.004]],.052,'#c9ae86','wood',{sides:9});
  kit.add(new T.SphereGeometry(.055,10,6),'#bfa27a','wood',{at:[x+.03*side,TOP+.16,.004],scale:[1,.5,1]});
  for(const z of [-.62,.62]){const px=x+side*.72,y=sand(px,z);kit.rod([x+.02*side,TOP+.03,0],[px,y+.05,z],.0085,'#e9dcc0','cloth',{sides:5}).rod([px-.02*side,y-.1,z*.97],[px+.03*side,y+.11,z*1.06],.021,'#a9804f','wood',{sides:7});}
  for(const y of [TOP,LOW])kit.turned([[.058,-.02],[.066,0],[.058,.02]],'#e9dcc0','cloth',{at:[x+.012*side,y,0],sides:10});
 }
 // The tape of the lines, half in the sand.
 const line=(x0,z0,x1,z1)=>{const points=[],steps=Math.ceil(hypot(x1-x0,z1-z0)/.3);for(let i=0;i<=steps;i++){const x=x0+(x1-x0)*i/steps,z=z0+(z1-z0)*i/steps;points.push([x,sand(x,z)+.012,z]);}
  kit.tube(points,.024,'#3f86ad','cloth',{rings:steps*2,sides:6});};
 line(-across,-along,across,-along);line(across,-along,across,along);line(across,along,-across,along);line(-across,along,-across,-along);
 for(const x of [-across,across])for(const z of [-along,along])kit.add(new T.SphereGeometry(.05,10,7),'#e6604a','smooth',{at:[x,sand(x,z)+.02,z],scale:[1,.7,1]});
 // The boy's corner: a parasol, a towel and a bucket.
 {
  const [x,z]=PARASOL,g=sand(x,z),top=1.62,lean=.16,foot=[x,g-.25,z],head=[x+lean,g+top,z+.05];kit.rod(foot,head,.022,'#f1e6cf','paint',{sides:8});
  for(let k=0;k<8;k++){
   // Eight gores, each hanging a little between its ribs.
   const a0=k/8*2*PI,position=[],uv=[],index=[];for(let j=0;j<=4;j++)for(let i=0;i<=5;i++){const a=a0+i/5*PI/4,r=j/4*.92,dip=.035*sin(i/5*PI)*(j/4);position.push(cos(a)*r,-.36*Math.pow(j/4,1.7)-dip,sin(a)*r);uv.push(a,r);}
   for(let j=0;j<4;j++)for(let i=0;i<5;i++){const q=j*6+i;index.push(q,q+1,q+6,q+1,q+7,q+6);}
   for(const under of [0,1]){const shape=new T.BufferGeometry();shape.setAttribute('position',new T.Float32BufferAttribute(position.map((v,i)=>i%3===1?v-under*.012:v),3));shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));shape.setIndex(under?index.slice().reverse():index);shape.computeVertexNormals();kit.add(shape,tone(k%2?'#f4ead2':'#e6654c').multiplyScalar(under?.62:1),'cloth',{at:head,turn:[.03,0,-.1]});}
  }
  kit.turned([[0,-.02],[.03,-.02],[.022,.05],[0,.075]],'#f0b43c','paint',{at:head,sides:10});
 }
 {
  const [x,z]=TOWEL,position=[],uv=[],index=[],W=.34,L=.72;for(let j=0;j<=8;j++)for(let i=0;i<=4;i++){const lx=(i/4*2-1)*W,lz=(j/8*2-1)*L,a=.3,wx=x+lx*cos(a)+lz*sin(a),wz=z-lx*sin(a)+lz*cos(a);position.push(wx,sand(wx,wz)+.026+.012*sin(j*1.9+i),wz);uv.push(lx/.8,lz/.8);}
  for(let j=0;j<8;j++)for(let i=0;i<4;i++){const q=j*5+i;index.push(q,q+5,q+1,q+1,q+5,q+6);}
  const shape=new T.BufferGeometry();shape.setAttribute('position',new T.Float32BufferAttribute(position,3));shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));shape.setIndex(index);shape.computeVertexNormals();kit.add(shape,'#ffffff','plaid',{own:true});
 }
 {
  const [x,z]=BUCKET,g=sand(x,z);kit.turned([[0,0],[.075,0],[.105,.17],[.113,.172],[.113,.188],[.098,.186],[.07,.02],[0,.02]],'#4aa3a0','smooth',{at:[x,g-.01,z],turn:[.05,0,.04]});
  kit.tube([[x-.1,g+.17,z],[x-.07,g+.27,z+.03],[x+.07,g+.27,z+.03],[x+.1,g+.17,z]],.008,'#f1e6cf','smooth').turned([[0,0],[.03,.01],[.045,.1],[.02,.12],[0,.12]],'#e6604a','smooth',{at:[x+.2,g+.02,z+.06],turn:[0,0,1.35],sides:10});
 }
 const stand=house.thing(kit.done(),'court-stand');inner.add(stand);

 // The net: cords between two bands of cloth. It sags and the wind moves it.
 const mesh=createShapes(),cells=36,wide=POLE-.03;
 const sag=x=>.045*(1-(x/POLE)**2);
 const run=(y,r,colour)=>{const points=[];for(let i=0;i<=18;i++){const x=-wide+2*wide*i/18;points.push([x,y-sag(x),0]);}mesh.tube(points,r,colour,'cloth',{rings:36,sides:4});};
 for(let j=1;j<4;j++)run(LOW+(TOP-LOW)*j/4,.0055,'#e8dcc2');
 for(let i=1;i<cells;i++){const x=-wide+2*wide*i/cells;mesh.rod([x,LOW-sag(x),0],[x,TOP-sag(x),0],.0055,'#e8dcc2','cloth',{sides:4,rings:4});}
 for(const y of [LOW,TOP]){const shape=new T.BoxGeometry(wide*2,y===TOP?.06:.035,.012,36,1,1),p=shape.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+y-sag(p.getX(i)));mesh.add(shape,y===TOP?'#fbf6e8':'#e6604a','cloth');}
 const netMesh=house.thing(mesh.done(),'court-net');inner.add(netMesh);
 const lie=netMesh.geometry.attributes.position,still=lie.array.slice();lie.setUsage(T.DynamicDrawUsage);const hits=[];let clock=0;

 const ball={root:new T.Group(),radius:BALL},shadow=createRobotShadow(.3);ball.root.name='volleyball';ball.root.add(house.thing(ballShape(),'volleyball'));
 {const [x,z]=turned(BUCKET[0]+.75,2.1);ball.root.position.set(x,ground(x,z)+BALL,z);}ball.root.rotation.set(.5,.3,.2);root.add(ball.root,shadow.mesh);
 // Each frame after moving it: its shadow on the sand.
 ball.lay=({shade=1}={})=>{const p=ball.root.position,floor=ground(p.x,p.z);shadow.lay({x:p.x,y:max(floor,p.y-BALL),z:p.z},{floor,footing:ground,shade});};ball.lay();

 const at=(x,z)=>{const [a,b]=turned(x,z);return {x:COURT.x+a,z:COURT.z+b};},colliders=[];
 for(const side of [-1,1]){const w=at(side*POLE,0);colliders.push({x:w.x,z:w.z,radius:.09,top:BASE+TOP+.16});for(const z of [-.62,.62]){const peg=at(side*(POLE+.72),z);colliders.push({x:peg.x,z:peg.z,radius:.05,low:true,top:BASE+.1});}}
 {const a=at(-POLE,0),b=at(POLE,0);colliders.push({ax:a.x,az:a.z,bx:b.x,bz:b.z,half:.03,low:true,top:BASE+TOP,name:'net'});}
 {const p=at(...PARASOL),b=at(...BUCKET);colliders.push({x:p.x,z:p.z,radius:.07},{x:b.x,z:b.z,radius:.13,low:true,top:BASE+.19});}
 return {root,ball,size:SIZE,ground,colliders,
  net:{x:0,top:TOP,bottom:LOW,half:POLE,shake(z,y=TOP,force=1){hits.push({x:z,y,force,at:clock});if(hits.length>3)hits.shift();}},
  points:{player:[2.3,0],kid:[-2.3,0],talk:[-1.1,1.1],serve:[along-.35,0],center:[0,0]},
  inside:(x,z,by=0)=>abs(x)<=along+by&&abs(z)<=across+by,
  tick(t){
   clock=t;while(hits.length&&t-hits[0].at>2.2)hits.shift();
   for(let i=0;i<lie.count;i++){
    const x=still[i*3],y=still[i*3+1],free=(1-(x/POLE)**2)*(.35+.65*sin(PI*Math.min(1,max(0,(y-LOW+.05)/(TOP-LOW+.1)))));let push=.018*sin(t*1.5+x*1.3)+.008*sin(t*3.1-x*2.7+y*4);
    for(const h of hits){const age=t-h.at,d=hypot(x-h.x,(y-h.y)*1.5);push+=h.force*.2*exp(-d*d*3)*exp(-age*2.4)*cos(age*11);}
    lie.array[i*3+2]=still[i*3+2]+push*free;
   }
   lie.needsUpdate=true;
  },
  dispose(){shadow.dispose();root.removeFromParent();root.traverse(o=>{if(!/-ink$/.test(o.name)){o.geometry?.dispose();o.material?.dispose();}});}};
}
