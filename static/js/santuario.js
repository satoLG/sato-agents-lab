import * as T from '../vendor/three.module.min.js';
import {TUNNEL} from './seaside-layout.js';
import {createShapes} from './house-shapes.js';
import {sceneNight} from './scene-night.js';

// Behind the doors of the tunnel (ADR 0060): a small dark hall with slender
// pillars under round vaults, a few candles, and at its end a passage with
// nothing but black in it. It is part of the house's scenario, inside the hill.
//
//  createSanctuary(house,{reduced}) ->
//  root       add it to the scenario. It is drawn only while the doors stand
//             open or `within` was last told a spot in the hall
//  setOpen(k) the doors, 0 shut to 1 open: the bar slides first, then both
//             leaves turn inwards. This only moves them: what lets the robot
//             through is whoever asks `walkable` below
//  tick(t)    the candles flicker · setNight(0..1) what comes in by the doors
//  All of these take the LAYOUT's metres, as seaside-layout.js does:
//  within(x,z)        whether a spot is behind the doors; keeps the hall drawn
//  walkable(x,z,r)    where a round body may stand, from the doors to the black
//  groundHeight(x,z)  the floor and its two steps (null outside the hall)
//  ceiling(x,z)       how high the vault is there, for jumps and the camera
//  dusk(x,z)          0 outside to 1 inside, for the lights on the robot
//  colliders          pillars and candles, as seasideObstacles takes them
//  lights             [{x,y,z,color,power}] the candles, if the robot is to
//                     take light from them
//  points             {door,passage,inside}: {x,y,z,yaw}. At `door` one opens it,
//                     at `passage` one is asked, `inside` is where to come back to
const {sin,cos,PI,abs,min,max,sqrt,hypot,floor}=Math;
const lerp=(a,b,k)=>a+(b-a)*k,smooth=k=>{k=min(1,max(0,k));return k*k*(3-2*k);};
// In the tunnel's own metres: x across, z into the hill, y up from the road.
const HALF=5.4,Z0=1.56,BAY=3.14,BAYS=5,Z1=Z0+BAY*BAYS,AISLE=1.9,SPRING=2.65,RISE=1.95;
const DOOR={half:TUNNEL.half,spring:TUNNEL.height-1.9,top:TUNNEL.height};
export const PASSAGE={half:.82,spring:2.05,top:2.87,deep:4.5};const BLACK=PASSAGE;
export const HALL={half:HALF,z0:Z0,z1:Z1,deep:PASSAGE.deep,mouth:PASSAGE.half};
const STEPS=[[2.5,Z1-1.75,.14],[1.75,Z1-.95,.28]];
const AISLES=[[-HALF,-AISLE],[-AISLE,AISLE],[AISLE,HALF]];
const PILLARS=[1,2,3,4].flatMap(i=>[-1,1].map(s=>[s*AISLE,Z0+BAY*i]));
// Few, and not in pairs: beside a pillar, on a ledge, on the steps.
const CANDLES=[[-1.42,Z0+BAY+.12,4,.9],[1.4,Z0+BAY*2+.2,3,.75],[-1.38,Z0+BAY*3-.1,3,.8],[4.95,Z0+BAY*2.55,4,.95],[-4.98,Z0+BAY*3.5,3,.8],[-1.42,Z1-.62,5,1.05],[1.36,Z1-.5,4,.95],[2.16,Z1-1.35,2,.5]];
const bend=u=>sqrt(max(0,1-u*u));
const floorAt=(x,z)=>{let y=0;for(const [half,from,high] of STEPS)if(abs(x)<half&&z>from)y=high;return z>Z1?STEPS[1][2]:y;};
const vault=(x,z)=>{const [a,b]=AISLES.find(([,b])=>x<=b)||AISLES[2],u=(2*x-a-b)/(b-a),v=2*((z-Z0)/BAY%1)-1;return SPRING+RISE*max(bend(u),bend(v));};

// The light of the candles on every corner, traced against the pillars, and how
// much of the day comes in through the doors.
const WARM=[1,.56,.2];
const sources=CANDLES.map(([x,z,,power])=>[x,floorAt(x,z)+.24,z,power]);
const hidden=(x,z,lx,lz)=>{
 const dx=lx-x,dz=lz-z,far=dx*dx+dz*dz;if(far<1e-4)return 1;let open=1;
 for(const [px,pz] of PILLARS){const t=((px-x)*dx+(pz-z)*dz)/far;if(t<.02||t>.98)continue;const off=hypot(x+dx*t-px,z+dz*t-pz);if(off<.34)open=min(open,smooth((off-.13)/.2));}
 return open;
};
function lightOn(x,y,z,nx,ny,nz){
 let sum=0;
 for(const [lx,ly,lz,power] of sources){
  const dx=lx-x,dy=ly-y,dz=lz-z,d=sqrt(dx*dx+dy*dy+dz*dz),facing=(dx*nx+dy*ny+dz*nz)/max(.05,d);if(facing<-.2)continue;
  sum+=power*max(0,.12+.88*facing)/(.3+1.15*d*d)*(ny>.9||y<SPRING?hidden(x,z,lx,lz):1);
 }
 // Corners keep less of it.
 const nook=(.55+.45*smooth(y/.5+abs(ny)))*(.6+.4*smooth((HALF-abs(x))/.9+abs(nx)));
 const dx=-x*.72,dy=1.9-y,dz=Z0-z,d=sqrt(dx*dx+dy*dy+dz*dz)+.01,door=max(0,.1+.9*(dx*nx+dy*ny+dz*nz)/d)*max(0,(z-Z0+.25)/d)*9/(4+d*d*(1+d*.12))*hidden(x,z,0,Z0);
 const dim=.017*nook,out=WARM.map((w,i)=>((dim*[1,.86,.72][i]+sum*w*.62)*nook)**(1/2.2));out.outer=door*nook;return out;
}

export function createSanctuary(house,{reduced=()=>false}={}){
 const kit=createShapes(),shade=lightOn,WALL='#a88f62',LOW='#6d5846',STONE='#a39176',RIB='#8f7b58';
 // A sheet through rows of points, facing the side its first two edges turn to.
 const sheet=(rows,colour,surface,flip=false,split=()=>false)=>{
  const g=new T.BufferGeometry(),p=rows.flat().flat(),index=[],w=rows[0].length;
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<w-1;i++){const a=j*w+i,b=a+1,c=a+w,d=c+1,quad=split(i,j)?[a,b,c,b,d,c]:[a,b,d,a,d,c];index.push(...flip?quad.reverse():quad);}
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(p.length/3*2),2));g.setIndex(index);g.computeVertexNormals();kit.add(g,colour,surface,{shade});
 };
 const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>lerp(a,b,i/n));
 // The floor, close enough for the pillars' shadows to have an edge.
 const acrossF=range(-HALF,HALF,48),alongF=range(Z0-.1,Z1,70);
 sheet(alongF.map(z=>acrossF.map(x=>[x,.012,z])),'#8e8472','slab',true);
 for(const [half,from,high] of STEPS){
  const xs=range(-half,half,18);sheet(range(from,Z1,8).map(z=>xs.map(x=>[x,high,z])),'#9b917e','slab',true);
  sheet([high-.14,high].map(y=>xs.map(x=>[x,y,from])),'#857b69','slab',true);
  for(const s of [-1,1])sheet([high-.14,high].map(y=>range(from,Z1,6).map(z=>[s*half,y,z])),'#857b69','slab',s<0);
 }
 // The joints of its old slabs, and the cracks: thin dark lines on the stone.
 const line=(points,wide,y=.017)=>{const rows=points.map(([x,z],i)=>{const [ax,az]=points[max(0,i-1)],[bx,bz]=points[min(points.length-1,i+1)],l=hypot(bx-ax,bz-az)||1,w=wide*(i&&i<points.length-1?1:.3)/2;return [[x+(bz-az)/l*w,y,z-(bx-ax)/l*w],[x-(bz-az)/l*w,y,z+(bx-ax)/l*w]];});sheet(rows,'#1d1610','smooth');};
 const dice=n=>{const v=sin(n*127.1+11.7)*43758.5453;return v-floor(v);},ROW=1.12;
 for(let j=0,z=Z0+.5;z<Z1-.2;j++,z+=ROW*(.9+.2*dice(j))){
  const next=min(Z1,z+ROW*(.9+.2*dice(j)));line(Array.from({length:23},(_,i)=>[-HALF+HALF*2*i/22,z+.012*sin(i*2.1+j)]),.032);
  for(let x=-HALF+.3+1.1*dice(j+40),i=0;x<HALF;i++,x+=1+.7*dice(j*7+i)){if(abs(x)<STEPS[0][0]&&next>STEPS[0][1])continue;line([[x,z],[x+.01,(z+next)/2],[x,next]],.03);}
 }
 for(const [x,z,turn,size] of [[-.7,4.1,.4,1.5],[2.9,6.4,2.3,1.3],[.6,8.9,5.1,1.7],[-3.6,7.7,1.2,1.4],[-.9,12.4,3.4,1.2],[3.7,12.2,.2,1.6]])for(let arm=0;arm<3;arm++){
  let px=x,pz=z,a=turn+arm*2.1;const way=[[x,z]];for(let i=0;i<5;i++){a+=(dice(i+arm*9+x*3)-.5)*1.5;px+=cos(a)*size*.17;pz+=sin(a)*size*.17;way.push([px,pz]);}line(way,.034,.018);}
 // Walls: from the floor, or from the edge of a doorway, up to the vault.
 const N=12,wall=(points,opening,flip)=>{
  // points: [along, to xyz]; opening(along) is the height a doorway leaves free.
  const cuts=[...new Set(points)].sort((a,b)=>a-b);
  for(const [low,high,colour,surface] of [[0,.95,LOW,'paint'],[.95,9,WALL,'paint']]){
   const rows=Array.from({length:low?9:4},(_,j)=>cuts.map(a=>{const from=opening.at(a),top=min(high,opening.top(a)),base=max(low,from);return opening.to(a,lerp(min(base,top),top,j/(low?8:3)));}));
   sheet(rows,colour,surface,flip);
  }
 };
 const bays=Array.from({length:BAYS},(_,i)=>range(Z0+BAY*i,Z0+BAY*(i+1),N)).flat().map((z,i)=>i%(N+1)===N?z-1e-4:z);
 for(const s of [-1,1])wall(bays,{at:()=>0,top:z=>SPRING+RISE*bend(2*(((z-Z0)/BAY)%1)-1),to:(z,y)=>[s*HALF,y,z]},s<0);
 const arch=({half,spring,top},x)=>abs(x)<half?spring+(top-spring)*bend(x/half):0;
 const ends=(hole,more)=>[...AISLES.flatMap(([a,b])=>range(a,b,N)),...range(-hole.half,hole.half,more),-hole.half-1e-3,hole.half+1e-3,-hole.half+1e-3,hole.half-1e-3];
 const aisleTop=x=>{const [a,b]=AISLES.find(([,b])=>x<=b)||AISLES[2];return SPRING+RISE*bend((2*x-a-b)/(b-a));};
 wall(ends(DOOR,20),{at:x=>arch(DOOR,x),top:x=>max(aisleTop(x),arch(DOOR,x)),to:(x,y)=>[x,y,Z0]},false);
 wall(ends(BLACK,14),{at:x=>abs(x)<BLACK.half?arch(BLACK,x)+STEPS[1][2]:0,top:aisleTop,to:(x,y)=>[x,y,Z1]},true);
 // The vaults, and the ribs where they meet.
 for(const [a,b] of AISLES)for(let i=0;i<BAYS;i++){
  const from=Z0+BAY*i,M=12,at=(u,v)=>[lerp(a,b,(u+1)/2),SPRING+RISE*max(bend(u),bend(v)),from+BAY*(v+1)/2];
  sheet(range(-1,1,M).map(v=>range(-1,1,M).map(u=>at(u,v))),'#94805a','paint',false,(i,j)=>(i<M/2)!==(j<M/2));
  const rib=(list,r)=>kit.tube(list.map(([u,v])=>{const p=at(u,v);p[1]-=.02;return p;}),r,RIB,'slab',{rings:14,sides:5,shade});
  const turn=range(0,PI,10).map(q=>-cos(q));
  rib(turn.map(u=>[u,u]),.038);rib(turn.map(u=>[u,-u]),.038);if(i)rib(turn.map(u=>[u,-1]),.075);if(a>-HALF)rib(turn.map(v=>[-1,v]),.075);
 }
 // Pillars: a square foot, rings, a slender shaft, a capital that opens out.
 const column=(x,z,r)=>{
  kit.box(r*3.1,.12,r*3.1,STONE,'slab',{at:[x,.06,z],round:.015,shade});
  const shaft=range(.34,2.3,8).map((y,i)=>[r*(1-.14*i/8),y]);
  kit.turned([[r*1.5,.12],[r*1.52,.17],[r*1.38,.2],[r*1.22,.215],[r*1.32,.25],[r*1.24,.29],[r*1.02,.31],...shaft,[r*1.02,2.31],[r*1.05,2.35],[r*.9,2.37],[r*.98,2.44],[r*1.3,2.54],[r*1.62,2.6]],STONE,'slab',{sides:14,shade,at:[x,0,z]});
  kit.box(r*3.5,.1,r*3.5,STONE,'slab',{at:[x,2.64,z],round:.012,shade});
 };
 for(const [x,z] of PILLARS)column(x,z,.165);
 // Against the walls only half of one shows.
 for(const s of [-1,1])for(let i=1;i<BAYS;i++)column(s*HALF,Z0+BAY*i,.13);
 for(const s of [-1,1])for(const z of [Z0,Z1])if(z===Z1)column(s*AISLE,z,.13);
 // The frame of the dark passage: old stones, one by one.
 {const {half,spring,top}=BLACK,base=STEPS[1][2],n=11;
  for(const s of [-1,1])for(let j=0;j<4;j++)kit.box(.24+.03*(j%2),spring/4-.02,.2,'#cdb98f','slab',{at:[s*(half+.1),base+spring*(j+.5)/4,Z1-.05],round:.02,shade});
  for(let j=0;j<n;j++){const q=PI*(j+.5)/n;kit.box(.27,.26,.2+.05*(j===5),'#cdb98f','slab',{at:[-cos(q)*(half+.11),base+spring+sin(q)*(top-spring+.11),Z1-.05],turn:[0,0,-(PI/2-q)*-1],round:.02,shade});}
 }
 // Candles, short and uneven, each in the wax of those before it.
 const flames=[];
 CANDLES.forEach(([cx,cz,count],k)=>{
  const y=floorAt(cx,cz)+.012,ledge=abs(cx)>4.5?.62:0;
  if(ledge)kit.box(.5,ledge,.95,'#8f7e63','slab',{at:[cx+Math.sign(cx)*.18,ledge/2,cz],round:.03,shade}).box(.6,.07,1.05,'#a39176','slab',{at:[cx+Math.sign(cx)*.16,ledge+.03,cz],round:.02,shade});
  const up=y+(ledge?ledge+.055:0);
  kit.turned([[0,.012],[.1,.01],[.15,.004],[.16,0]].reverse(),'#d9b878','smooth',{at:[cx,up,cz],scale:[1,1,ledge?2:1.2],sides:12,glow:.12});
  for(let i=0;i<count;i++){
   const a=i*2.4+k*1.3,r=count>1?.09+.035*(i%2):0,x=cx+cos(a)*r*(ledge?.7:1),z=cz+sin(a)*r*(ledge?2.3:1.15),high=.055+.15*((i*.618+k*.37)%1),wide=.019+.008*((i*.37+k*.2)%1);
   kit.turned([[wide*1.5,0],[wide*1.15,.012],[wide,.03],[wide*.97,high],[wide*.7,high+.004],[0,high-.004]],'#f2d9a0','smooth',{at:[x,up,z],sides:9,glow:.42});
   kit.rod([x,up+high-.004,z],[x+.002,up+high+.014,z],.002,'#2a1a10','smooth',{sides:4});flames.push([x,up+high+.012,z,.8+.4*((i*.73+k*.51)%1)]);
  }
 });
 // What the wind brought in when the doors last stood open.
 for(let i=0;i<46;i++){const a=i*2.399,r=.5+3.6*sqrt(i/46),x=cos(a)*r*.95,z=Z0+.35+abs(sin(a))*r*.9;if(PILLARS.some(([px,pz])=>hypot(x-px,z-pz)<.3))continue;kit.add(new T.CircleGeometry(.035+.02*(i%3)/2,5).rotateX(-PI/2+.16*sin(i)),['#8a6a35','#7d4a2a','#6d7038'][i%3],'leafy',{at:[x,.022+.004*(i%4),z],turn:[a*3,0,0],scale:[1,1,1.7],shade});}

 const light={uFlame:{value:1},uOuter:{value:new T.Color(0,0,0)}},root=new T.Group(),hall=house.lit(kit.done(),'sanctuary-hall',light);root.name='sanctuary';
 root.position.set(TUNNEL.x,TUNNEL.y,TUNNEL.z);root.rotation.y=TUNNEL.yaw;root.add(hall);
 const black=blackPassage(BLACK);black.position.set(0,STEPS[1][2]-.02,Z1+.01);root.add(black);
 const fire=flameMesh(flames);root.add(fire.mesh);

 // The doors, each on its own side, and the bar that goes along with one of them.
 const c=cos(TUNNEL.yaw),n=sin(TUNNEL.yaw),toLayout=(x,z)=>({x:TUNNEL.x+x*c+z*n,z:TUNNEL.z-x*n+z*c}),toHall=(x,z)=>{const dx=x-TUNNEL.x,dz=z-TUNNEL.z;return [dx*c-dz*n,dx*n+dz*c];};
 const doors=new T.Group();doors.name='sanctuary-doors';
 const leaves=[-1,1].map((side,k)=>{const at=toLayout(side*TUNNEL.half,TUNNEL.shut),pivot=new T.Group(),mesh=house.parts[`tunnel-door-${k}`];pivot.position.set(at.x,0,at.z);if(mesh){mesh.position.x-=at.x;mesh.position.z-=at.z;pivot.add(mesh);}doors.add(pivot);return pivot;});
 const bar=house.parts['tunnel-bar'],rest=new T.Vector3();if(bar){bar.position.x-=leaves[1].position.x;bar.position.z-=leaves[1].position.z;rest.copy(bar.position);leaves[1].add(bar);}
 // Between the planks of the shut doors there is only dark: the hall is not drawn.
 const behind=new T.Mesh(new T.PlaneGeometry(DOOR.half*2+.4,DOOR.top+.3).rotateY(PI),new T.MeshBasicMaterial({color:'#07070a',fog:false}));{const at=toLayout(0,TUNNEL.shut+.3);behind.position.set(at.x,TUNNEL.y+(DOOR.top+.1)/2,at.z);behind.rotation.y=TUNNEL.yaw;}doors.add(behind);
 let open=0,near=false,night=0;const show=()=>{root.visible=open>.001||near;behind.visible=!root.visible;light.uOuter.value.setRGB(lerp(1.5,.05,night),lerp(1.34,.075,night),lerp(1.02,.14,night)).multiplyScalar(smooth(open*1.25-.25));};show();
 const spot=(x,z,yaw)=>{const p=toLayout(x,z);return {x:p.x,y:TUNNEL.y+(z>Z0?floorAt(x,z):0),z:p.z,yaw:TUNNEL.yaw+yaw};};
 const colliders=[...PILLARS.map(([x,z])=>({...toLayout(x,z),radius:.27})),...CANDLES.map(([x,z])=>({...toLayout(abs(x)>4.5?x+Math.sign(x)*.15:x,z),radius:abs(x)>4.5?.48:.2,low:true,top:TUNNEL.y+floorAt(x,z)+(abs(x)>4.5?.68:.22)})),...[-1,1].flatMap(s=>[1,2,3,4].map(i=>({...toLayout(s*HALF,Z0+BAY*i),radius:.24})))];
 return {root,doors,colliders,lights:sources.map(([x,y,z,power])=>({...toLayout(x,z),y:TUNNEL.y+y,color:'#ffb050',power})),
  points:{door:spot(0,.55,0),passage:spot(0,Z1-1.1,0),inside:spot(0,Z1-1.5,PI)},
  get open(){return open;},setOpen(k){open=min(1,max(0,k));const slide=smooth(open/.25),turn=smooth((open-.22)/.78)*1.78;leaves[0].rotation.y=-turn;leaves[1].rotation.y=turn;if(bar)bar.position.set(rest.x+.98*slide*c,rest.y,rest.z-.98*slide*n);show();},
  setNight(k){night=k;show();},
  within(x,z){const [a,k]=toHall(x,z);near=k>TUNNEL.shut&&k<Z1+BLACK.deep&&abs(a)<HALF+.5;show();return near;},
  walkable(x,z,r=.45){
   const [a,k]=toHall(x,z);if(k>Z1-r)return k<Z1+BLACK.deep-r&&abs(a)<BLACK.half-min(r,.5);
   return k>Z0+r?abs(a)<HALF-r:k>-.5&&abs(a)<TUNNEL.half-r;
  },
  groundHeight(x,z){const [a,k]=toHall(x,z);return k>TUNNEL.shut&&k<Z1+BLACK.deep&&abs(a)<=HALF?TUNNEL.y+floorAt(a,k):null;},
  ceiling(x,z){const [a,k]=toHall(x,z);return TUNNEL.y+(k<=Z0?max(DOOR.spring,arch(DOOR,a)):k>=Z1?STEPS[1][2]+max(BLACK.spring,arch(BLACK,a)):vault(a,min(k,Z1-.01)));},
  dusk(x,z){const [a,k]=toHall(x,z);return abs(a)<HALF+.5&&k<Z1+BLACK.deep?smooth((k-.6)/4.2):0;},
  tick(t){if(!root.visible)return;const still=reduced();light.uFlame.value=still?1:1+.045*sin(t*7.3)*sin(t*3.1+1)+.03*sin(t*13.7);fire.uniforms.uTime.value=still?0:t;},
  dispose(){for(const mesh of [hall,black,fire.mesh,behind]){mesh.geometry.dispose();mesh.material.dispose();}}};
}
// The passage: no walls, no floor, no end. Its mouth is at z 0, and it goes on
// towards +z. Both sides of it have one (mirante.js).
export function blackPassage({half,spring,top,deep}){
 const mouth=new T.Shape();mouth.moveTo(-half-.06,0);mouth.lineTo(-half-.06,spring);mouth.absellipse(0,spring,half+.06,top-spring+.06,PI,0,true);mouth.lineTo(half+.06,0);mouth.closePath();
 // Seen from inside only: its near end is left out.
 const whole=new T.ExtrudeGeometry(mouth,{depth:deep,bevelEnabled:false,curveSegments:14}),p=whole.attributes.position,kept=[];
 for(let i=0;i<p.count;i+=3)if([0,1,2].some(k=>p.getZ(i+k)>1e-4))for(const k of [0,1,2])kept.push(p.getX(i+k),p.getY(i+k),p.getZ(i+k));
 // Its near end closes around the opening, so nothing shows beside it from within.
 const rim=new T.Path();rim.moveTo(-half,0);rim.lineTo(-half,spring);rim.absellipse(0,spring,half,top-spring,PI,0,true);rim.lineTo(half,0);rim.closePath();mouth.holes.push(rim);
 const ring=new T.ShapeGeometry(mouth,14),q=ring.attributes.position;for(let i=ring.index.count-1;i>=0;i--){const v=ring.index.getX(i);kept.push(q.getX(v),q.getY(v),0);}ring.dispose();
 whole.dispose();const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(kept,3));
 const black=new T.Mesh(geometry,new T.MeshBasicMaterial({color:'#000000',side:T.BackSide,fog:false,toneMapped:false}));black.name='passage-black';black.userData.dynamic=true;black.material.userData.keepsLight=true;return black;
}
// Every flame: a drop of fire and the glow around it, turned to the eye.
export function flameMesh(list){
 const position=[],corner=[],index=[],uniforms={uTime:{value:0}};
 list.forEach(([x,y,z,size],i)=>{for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){position.push(x,y,z);corner.push(u,v,size,i*1.7);}index.push(...[0,1,2,0,2,3].map(k=>i*4+k));});
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('corner',new T.Float32BufferAttribute(corner,4));geometry.setIndex(index);geometry.computeBoundingSphere();geometry.boundingSphere.radius+=.5;
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false,toneMapped:false});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`attribute vec4 corner;varying vec3 vFlame;\n${shader.vertexShader}`.replace('#include <project_vertex>',`vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);vFlame=corner.xyw;float scale=length(modelMatrix[0].xyz);
   // The view is never so steep that a flame would lie down.
   mvPosition.xyz+=vec3(corner.x,0.,0.)*.3*corner.z*scale+(viewMatrix*vec4(0.,corner.y*.3*corner.z*scale,0.,0.)).xyz;mvPosition.z+=.02;gl_Position=projectionMatrix*mvPosition;`);
  shader.fragmentShader=`uniform float uTime;varying vec3 vFlame;\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   vec2 p=vFlame.xy*.3;float s=vFlame.z;p.x+=(.006*sin(uTime*6.+s)+.004*sin(uTime*11.3+s*2.))*smoothstep(0.,.1,p.y);float tall=.088*(1.+.12*sin(uTime*8.1+s*3.)),h=p.y/tall;
   float wide=.016*sqrt(max(0.,h+.08))*(1.-h)*2.1,body=smoothstep(.004,-.004,abs(p.x)-wide)*step(-.08,h)*step(h,1.);
   vec3 fire=mix(vec3(1.,.44,.07),vec3(1.,.86,.45),smoothstep(.95,.2,h+abs(p.x)*30.));
   float off=length(p-vec2(0.,.035));diffuseColor.rgb=fire*body*1.1+vec3(1.,.5,.15)*(.2*exp(-off*16.)+.05*exp(-off*9.))*smoothstep(.3,.2,off);`);
 };
 material.customProgramCacheKey=()=>'sanctuary-flame-v1';
 const mesh=new T.Mesh(geometry,material);mesh.name='sanctuary-flames';mesh.userData.dynamic=true;mesh.renderOrder=3;return {mesh,uniforms};
}
