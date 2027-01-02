// The map of the house by the sea, as plain numbers: the house and its rooms,
// the hill it stands on, the road that climbs to it, the stairs down to the
// cove and the sea around it all. The page draws from it (home-seaside.js),
// Blender models and lights it (tools/blender/build_seaside.py reads the JSON
// that tools/blender/build-seaside.mjs writes from this file) and the tests
// walk it. No three.js here.
//
// Metres, y up, the robot's rug at the origin and the living room's floor at
// 0. The sea is towards -z, behind the big window; the road comes from +z;
// the veranda and the way down to the beach are on the left (-x).
import {coastDistance,coastHeight} from './coast-map.js';
import {boulder,clamp,lerp,randomFrom,smoothstep} from './forest-layout.js';
const {sin,cos,max,min,abs,hypot,PI}=Math;

export const SEA=-6.6;
// ---- the house ---------------------------------------------------------------
export const HOUSE={x0:-4.8,x1:5,z0:-3.6,z1:5.6,mid:.1,eave:2.65,ridge:4.5,wall:.22};
export const FRONT_DOOR={x:1.5,z:HOUSE.z1,width:1.35,height:2.15};
// The front door's leaf while shut. The robot pushes it open; a thing thrown at it does not.
export const DOORLEAF={minX:FRONT_DOOR.x-.68,maxX:FRONT_DOOR.x+.68,minZ:HOUSE.z1,maxZ:HOUSE.z1+HOUSE.wall};
export const DECK_DOOR={x:HOUSE.x0,z:1.8,width:1.8,height:2.2};
export const WINDOW={x0:-1.45,x1:1.45,y0:.78,y1:2.35,top:3};
export const DECK={x0:-7.3,x1:HOUSE.x0,z0:-1.2,z1:4.2,steps:1.5};
export const CARPORT={x:7.9,z:4.1,width:3.1,depth:5.2};
// The old computer: its screen (4:3) and the two big buttons, where the story
// game (game-story.js) looks for them, and the cafezinho beside it.
export const CRT={x:3.2,y:1.44,z:-2.716,width:.66,height:.495};
export const PADS={y:1.08,z:-2.42,red:3.01,blue:3.39,radius:.12};
export const COMPUTER={x:CRT.x,y:1.4,z:-2.75};
export const COFFEE={x:2.38,y:1.035,z:-2.42};
// The ceiling follows the roof.
export const ceilingAt=x=>lerp(HOUSE.eave,HOUSE.ridge,1-abs(x-HOUSE.mid)/((HOUSE.x1-HOUSE.x0)/2));
export const inHouse=(x,z,by=0)=>x>HOUSE.x0-by&&x<HOUSE.x1+by&&z>HOUSE.z0-by&&z<HOUSE.z1+by;
const onDeck=(x,z,by=0)=>x>DECK.x0-by&&x<=DECK.x1&&z>DECK.z0-by&&z<DECK.z1+by;
// What stands on the floor, as boxes and rounds on the map: Blender puts the
// furniture there and the robot walks around it.
export const FURNITURE={
 desk:{minX:2.02,maxX:4.62,minZ:-3.6,maxZ:-2.16},
 bookcase:{minX:4.6,maxX:5,minZ:-1.75,maxZ:-.35},
 seat:{minX:-1.5,maxX:1.5,minZ:-3.6,maxZ:-3.02},
 counter:{minX:-4.8,maxX:-1.75,minZ:-3.6,maxZ:-2.94},
 stove:{minX:-4.8,maxX:-4.12,minZ:-2.94,maxZ:-.62},
 fridge:{minX:-4.8,maxX:-4.05,minZ:-.56,maxZ:.26},
 table:{x:-2.72,z:-.62,radius:.62},
 sofa:{minX:3.98,maxX:4.95,minZ:.35,maxZ:2.55},
 low:{minX:2.55,maxX:3.2,minZ:.85,maxZ:2.05},
 heater:{x:4.32,z:3.72,radius:.44},
 bed:{minX:-4.8,maxX:-2.55,minZ:3.95,maxZ:5.6},
 nightstand:{minX:-4.8,maxX:-4.28,minZ:3.38,maxZ:3.9},
 chest:{minX:2.95,maxX:4.3,minZ:5.12,maxZ:5.6},
};
// What lies on the floor and can be picked up (home-things.js): {kind, look, x,
// z, yaw}; `on` is how many lie under it. The looks are numbers of props-casa.js.
export const LOOSE_THINGS=[
 {kind:'cushion',look:0,x:.35,z:1.55,yaw:.4},{kind:'cushion',look:1,x:-1.35,z:1.05,yaw:-.5},{kind:'cushion',look:2,x:1.95,z:.25,yaw:.9},{kind:'cushion',look:3,x:-2.15,z:4.6,yaw:.15},
 {kind:'book',look:0,x:.95,z:1.95,yaw:-.35},{kind:'book',look:3,x:1.03,z:1.99,yaw:.2,on:1},{kind:'book',look:5,x:-.45,z:.72,yaw:1.1},{kind:'book',look:2,x:-2.2,z:4.05,yaw:.7},{kind:'book',look:6,x:3.72,z:-1.72,yaw:-1.2}];
export const CHAIR={x:4.12,z:-1.62,turn:-.5};
// The chairs at the round table, each drawn up to it and facing it, and the two
// on the deck, which look out to sea with room to walk around them.
export const TABLE_CHAIRS=[[.83,.56],[-.5,.87]].map(([a,b])=>({x:FURNITURE.table.x+a*.96,z:FURNITURE.table.z+b*.96,turn:Math.atan2(a,b)}));
export const DECK_CHAIRS=[{x:-6.92,z:.02,turn:.16},{x:-6.32,z:-.02,turn:-.12}];
// Where the curtains of the big window hang: the rod runs over its arch, and
// each half gathers beside the glass (home-props.js moves them). Drawn, one
// laps over the other a little in the middle.
export const CURTAIN={y:3.2,z:HOUSE.z0+.135,hem:.7,half:1.78,stack:.3,meet:-.07};

// Towards the sun: high on the left, a little behind whoever looks at the sea.
export const SUN=[-3.1,4.8,1.9];
// What lights the house after dark, in the light maps (build_seaside.py) and,
// the first two, on the robot (home-seaside.js): [x, y, z, colour, strength].
export const LAMPS=[[-2.5,2.2,-1.55,'#ffd08a',1],[-7.3,1.2,1.5,'#ffbe6a',.55],[4.55,1.44,.06,'#ffc57a',.5],[-4.54,.8,3.66,'#ffb768',.35],[4.35,1.38,-3.03,'#ffd9a0',.3],[4,.53,3.72,'#ff8a3a',.3],[-3.35,1.95,-3.3,'#ffe3b0',.35],[.48,1.95,6.05,'#ffbe6a',.45],[1.72,.95,9.9,'#ffd9a0',.4]];

// ---- the hill ----------------------------------------------------------------
const smax=(a,b,k)=>{const h=clamp(.5+.5*(a-b)/k,0,1);return lerp(b,a,h)+k*h*(1-h);};
// A smooth line through points [x,z,...rest], as short straight pieces.
function line(points,step=.7){
 const at=(i)=>points[clamp(i,0,points.length-1)],list=[];
 for(let i=0;i<points.length-1;i++){
  const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)],n=Math.ceil(hypot(c[0]-b[0],c[1]-b[1])/step);
  for(let k=0;k<n+(i===points.length-2?1:0);k++){
   const t=k/n;list.push(b.map((_,j)=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)));
  }
 }
 let along=0;list.forEach((p,i)=>{if(i)along+=hypot(p[0]-list[i-1][0],p[1]-list[i-1][1]);p.along=along;});
 const reach=6,box=list.reduce((b,p)=>[min(b[0],p[0]),max(b[1],p[0]),min(b[2],p[1]),max(b[3],p[1])],[1e9,-1e9,1e9,-1e9]);
 return {points:list,length:along,
  // The nearest spot of it: how far, how high, how far along, on which side.
  near(x,z){
   if(x<box[0]-reach||x>box[1]+reach||z<box[2]-reach||z>box[3]+reach)return FAR;
   let best=1e9,y=0,s=0,side=0;
   for(let i=1;i<list.length;i++){
    const p=list[i-1],q=list[i],dx=q[0]-p[0],dz=q[1]-p[1],t=clamp(((x-p[0])*dx+(z-p[1])*dz)/(dx*dx+dz*dz),0,1),ex=x-p[0]-dx*t,ez=z-p[1]-dz*t,d=ex*ex+ez*ez;
    if(d<best){best=d;y=lerp(p[2],q[2],t);s=lerp(p.along,q.along,t);side=dx*ez-dz*ex>0?1:-1;}
   }
   return {d:Math.sqrt(best),y,s,side};
  }};
}
const FAR={d:99,y:0,s:0,side:1};
const LAWN=-.16;
export const ROAD=line([[7.9,1.7,LAWN],[7.9,5.4,LAWN],[7.7,9,LAWN],[5.6,12.7,-.28],[1,15.6,-.65],[-3.9,19,-1.1],[-5.6,24,-1.6],[-3,29.4,-2.1],[3,34.6,-2.5],[6.4,41,-2.8],[4.4,47.6,-3],[.4,53.4,-3.1],[-2.1,59,-3.1],[-2.9,64,-3.1],[-3.4,70,-3.1]],1);
// A way from the front steps to the road, and around the house to the deck.
export const WALK=line([[1.5,6.7,LAWN],[1.7,8.6,LAWN],[3.2,10.6,LAWN],[5.2,11.6,-.22]],.6);
export const GARDEN=line([[.7,7.55,LAWN],[-2.4,7.5,LAWN],[-5.6,6.6,LAWN],[-7.9,4.6,LAWN],[-8.3,2,LAWN]],.6);
// Where the road goes into the mountain: the middle of the tunnel's mouth, half
// its width, and how far in one can go before the boards that close it.
export const TUNNEL=(()=>{const i=ROAD.points.findIndex(p=>p[1]>=60.4),p=ROAD.points[i],q=ROAD.points[i-1],yaw=Math.atan2(p[0]-q[0],p[1]-q[1]);return {x:p[0],y:p[2],z:p[1],yaw,half:2.5,height:4.1,deep:9,shut:1.5};})();
// A spot as the tunnel sees it: across and into the mountain.
export const intoTunnel=(x,z)=>{const dx=x-TUNNEL.x,dz=z-TUNNEL.z,c=cos(TUNNEL.yaw),s=sin(TUNNEL.yaw);return [dx*c-dz*s,dx*s+dz*c];};
export const inTunnel=(x,z,by=.3)=>{const [across,into]=intoTunnel(x,z);return abs(across)<TUNNEL.half+by&&into>.05&&into<1.6;};
// The volleyball court on the side beach (quadra-volei.js, home-volley.js): its
// middle, its level sand (half of it along x, where the players face each other,
// and along z) and how far that reaches before it gives way to the slope around.
// A beach of its own goes around it, and a trail comes down to it from the road.
export const COURT={x:-16.9,z:25.4,y:SEA+.56,long:4.6,wide:3.3,soft:3};
export const TRAIL=line([[-6.3,22.6,-1.5],[-8.6,21.6,-2.3],[-10.6,19.4,-3.45],[-11.7,16.8,-4.6],[-13.6,15.9,-5.4],[-15.2,17.6,-5.8],[-16,20,-6]],.6);
// How far outside the level sand a spot is.
export const courtDistance=(x,z)=>hypot(max(0,abs(x-COURT.x)-COURT.long),max(0,abs(z-COURT.z)-COURT.wide));
// The low rail on the road's seaward bends: where its line runs.
export const RAIL=ROAD.points.map((p,i,all)=>{const a=all[max(0,i-1)],b=all[min(all.length-1,i+1)],l=hypot(b[0]-a[0],b[1]-a[1]);return {x:p[0]-(b[1]-a[1])/l*2.25,z:p[1]+(b[0]-a[0])/l*2.25,y:p[2],along:p.along};}).filter(p=>p.along>11&&p.along<40&&WALK.near(p.x,p.z).d>1.15&&TRAIL.near(p.x,p.z).d>1.05);
export const PATH=line([[-7.3,1.5,LAWN+.02],[-9.4,.5,-.4],[-11.1,-2.4,-1.2],[-11.5,-6,-2.2],[-10.4,-9.4,-3.2],[-11.2,-12.6,-4.2],[-13,-14.9,-5.1],[-13.8,-16.8,-5.55]],.6);
// The rope beside the stairs, on the side of the sea all the way: were it to
// change sides, it would cross the steps. A post to every third plank.
export const ROPE=(()=>{
 const list=[];let last=-1,k=0;
 PATH.points.forEach((p,i,all)=>{
  if(p.along<=1.3||p.along-last<.46||p.along>=PATH.length-1.2)return;last=p.along;if(k++%3!==1)return;
  const a=all[max(0,i-1)],b=all[min(all.length-1,i+1)],l=hypot(b[0]-a[0],b[1]-a[1]);list.push([p[0]+(b[1]-a[1])/l*1.1,p[1]-(b[0]-a[0])/l*1.1]);
 });
 return list;
})();
// The flat stones they are laid with: one to a step, each lying across the way
// and clear of the next, of the doorstep and of the road. An outline is points
// [x,z] around the stone; Blender makes them from this and nothing grows there.
export const DOORSTEP={x0:FRONT_DOOR.x-1.15,x1:FRONT_DOOR.x+1.15,z:HOUSE.z1+HOUSE.wall+.95};
export const STONES=(()=>{
 const random=randomFrom(907),list=[];
 for(const [way,wide,long,gap,from] of [[WALK,.4,.27,.13,.62],[GARDEN,.33,.23,.14,0]]){
  for(let s=from;s<way.length;){
   const i=max(1,way.points.findIndex(p=>p.along>=s)),a=way.points[i-1],b=way.points[i],t=(s-a.along)/(b.along-a.along),x=lerp(a[0],b[0],t),z=lerp(a[1],b[1],t),l=hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/l,dz=(b[1]-a[1])/l;
   const across=wide*(.9+random()*.2),along=long*(.9+random()*.2),tilt=(random()-.5)*.3,c=cos(tilt),n=sin(tilt),ring=[];
   for(let k=0;k<9;k++){const q=k/9*PI*2,r=.93+random()*.09,u=Math.sign(cos(q))*abs(cos(q))**.8*across*r,v=Math.sign(sin(q))*abs(sin(q))**.8*along*r,m=u*c-v*n,o=u*n+v*c;ring.push([x-dz*m+dx*o,z+dx*m+dz*o]);}
   s+=along*2+gap;
   if(z-along<DOORSTEP.z+.06&&x+across>DOORSTEP.x0-.06||ROAD.near(x,z).d<2.35||onDeck(x,z,.5)||abs(z-DECK.steps)<.8+along&&x+across>DECK.x0-.8||list.some(o=>hypot(o.x-x,o.z-z)<o.r+across+.04&&o.way!==way))continue;
   list.push({x,z,r:max(across,along),ring,way});
  }
 }
 return list.map(({x,z,r,ring})=>({x,z,r,ring}));
})();
// How far a spot is from the nearest stone's edge (0 on it), up to a metre.
export function stoneDistance(x,z){
 let best=1;for(const o of STONES){if(hypot(o.x-x,o.z-z)>best+o.r)continue;let d=1e9,left=0;
  for(let k=0;k<o.ring.length;k++){const a=o.ring[k],b=o.ring[(k+1)%o.ring.length],ex=b[0]-a[0],ez=b[1]-a[1],t=clamp(((x-a[0])*ex+(z-a[1])*ez)/(ex*ex+ez*ez),0,1);d=min(d,hypot(x-a[0]-ex*t,z-a[1]-ez*t));if((x-a[0])*ez-(z-a[1])*ex>0)left++;}
  best=min(best,left===0||left===o.ring.length?0:d);}
 return best;
}
export const COVE={x:-13.5,z:-16.8,rx:8.7,rz:7.6};
export const SWIM={x:-14,z:-24.6,rx:9.2,rz:8.2};
const covering=(x,z)=>COVE.rz-hypot((x-COVE.x)/(COVE.rx/COVE.rz),z-COVE.z);
const beach=(x,z)=>9-hypot((x-COURT.x)*1.18,(z-COURT.z)*1.12);
// The painted meadow: a headland east of the road, one open slope of grass under
// a great cloud. Seen from `eye` towards `look` it is a painting: the crest
// climbs from left to right and hides the sea, a far wood stands low on the
// left and the cloud (seaside-clouds.js) heaps up behind the top.
export const MEADOW={x:21,z:34,shore:17.5,top:11.5,crest:{x:25.5,z:39,rise:3.7,wide:10},eye:{x:11.4,z:42.2,up:1.25},turn:47,pitch:13.5,fov:50};
// Where the site opens: the robot stands a little way into the painting, its
// back to the cloud, and the camera is where `eye` is. `yaw` is the way it
// faces. The rest is where things are on the screen, whatever its shape:
// the horizon and the feet, down from the top, and how much of its height the
// robot takes, so that the sky above its head is free for the page's words.
export const FRONT={x:MEADOW.eye.x+4.25*Math.sin(MEADOW.turn*Math.PI/180),z:MEADOW.eye.z-4.25*Math.cos(MEADOW.turn*Math.PI/180),yaw:-MEADOW.turn*Math.PI/180,fov:MEADOW.fov,horizon:.64,feet:.83,size:.265};
const headland=(x,z)=>hypot(x-MEADOW.x,z-MEADOW.z);
// How far inside its open grass a spot is.
export const meadowDistance=(x,z)=>max(MEADOW.top+1.5-headland(x,z),6.5-hypot(x-MEADOW.eye.x-1.5,z-MEADOW.eye.z+1));
// How far inland a spot is; negative out at sea.
export function shoreDistance(x,z){
 const a=Math.atan2(x-1.2,z-1.5),lobe=17.4-hypot((x-1.2)*.95,z-1.5)+.55*sin(a*5+1)+.35*sin(a*9);
 const neck=min(16+.5*(z-10)-abs(x-1),z-3)+.8*sin(z*.21);
 const b=Math.atan2(x-MEADOW.x,z-MEADOW.z),field=MEADOW.shore-headland(x,z)+.7*sin(b*4+.6)+.4*sin(b*9+2);
 return smax(smax(smax(lobe,neck,3),field,3),smax(covering(x,z),beach(x,z),1)+.25*sin(x*.9),1.6);
}
// How far inside the hill's flat top a spot is.
export function hilltop(x,z){
 const lobe=11-hypot((x-1.2)*.95,z-1.5),z1=clamp(z,14,70),spine=7+.1*(z-12)-abs(x-(1+3*sin((z1-12)*.09)));
 return smax(smax(lobe,min(spine,z-9),3),MEADOW.top-headland(x,z),3);
}
const topAt=(x,z)=>{const {x:cx,z:cz,rise,wide}=MEADOW.crest,d=hypot(x-cx,z-cz)/wide;return LAWN-2.94*smoothstep(z,13,56)+rise*Math.exp(-d*d);};
// The bed: a shelf where the reef grows (seaside-reef.js), then down to the floor
// of the open sea, in long dunes.
export const SEA_FLOOR=-9;
export function groundHeight(x,z){
 const shore=shoreDistance(x,z),top=hilltop(x,z);
 // Below: a beach that leans gently into the sea, deeper farther out.
 const low=SEA+(shore>0?min(1.9,.115*shore+.012*shore*shore):max(SEA_FLOOR,.125*shore-.004*shore*shore));
 let y=lerp(low,topAt(x,z),smoothstep(top,-8.2,.4)*smoothstep(shore,-.3,1.3));
 const rough=smoothstep(top,.6,-2)*smoothstep(shore,.4,2.4);
 y+=.05*sin(x*.45+z*.31)*sin(z*.5)*smoothstep(top,-.5,2)+rough*(.3*sin(x*.62+1)*sin(z*.55)+.14*sin(x*1.5+z*1.1));
 y+=.03*sin(x*1.9+z*.7)*sin(z*1.6-x*.4)*smoothstep(shore,3,0);
 if(shore<-3)y+=smoothstep(shore,-3,-11)*(.24*sin(x*.33+z*.21)*sin(z*.29-x*.12)+.07*sin(x*.9-z*.5)*sin(z*1.1+x*.3));
 if(shore>0)y=max(y,SEA+min(.22,.115*shore)); // no pools behind the shore
 const path=PATH.near(x,z);if(path.d<3.2)y=lerp(path.y,y,smoothstep(path.d,.8,2.6));
 const trail=TRAIL.near(x,z);if(trail.d<3)y=lerp(trail.y,y,smoothstep(trail.d,.7,2.5));
 const court=courtDistance(x,z);if(court<COURT.soft)y=lerp(COURT.y+.03*sin(x*1.7+z*.6)*sin(z*1.3-x*.5),y,smoothstep(court,0,COURT.soft));
 const road=ROAD.near(x,z);if(road.d<5)y=lerp(road.y,y,smoothstep(road.d,1.9,4.6));
 // The mountains beyond, and the face of rock over the tunnel.
 if(z>40||hypot(x,z)>48){
  y=smax(y,coastHeight(x,z),1.2);const [across,into]=intoTunnel(x,z);
  if(into>-6&&into<30){const over=smoothstep(abs(across),11,6.5);y=lerp(y,max(y,TUNNEL.y+5.4+.3*into),over*smoothstep(into,.35,.95));y=lerp(y,min(y,TUNNEL.y),smoothstep(abs(across),5.4,3.6)*smoothstep(into,.7,.2));}
 }
 // The house hides the ground it stands on.
 const under=smoothstep(max(HOUSE.x0-x,x-HOUSE.x1,HOUSE.z0-z,z-HOUSE.z1),0,-.5);
 return y-.3*under;
}
// The sea breathes, and out of the bay it heaves: a long, slow swell that runs up the sand and back. The
// ground's shader and the water's both read it.
export const SEA_LEVEL_GLSL=`float waterLevel(vec2 p){return ${SEA.toFixed(2)}+.05*sin(uForestTime*.62+p.x*.21-p.y*.33)+.035*sin(uForestTime*.43-p.x*.17-p.y*.22+1.7)+smoothstep(32.,66.,-p.y)*(.13*sin(uForestTime*.9+p.x*.12-p.y*.31)+.07*sin(uForestTime*1.27-p.x*.37-p.y*.19));}`;
export const waterLevel=(x,z,t)=>SEA+.05*sin(t*.62+x*.21-z*.33)+.035*sin(t*.43-x*.17-z*.22+1.7)+(z>-32?0:smoothstep(-z,32,66)*(.13*sin(t*.9+x*.12-z*.31)+.07*sin(t*1.27-x*.37-z*.19)));
// How deep the robot sits in the water where it is carried by it (robot-motor.js).
export const DRAUGHT=.5;
export const waterDepth=(x,z)=>shoreDistance(x,z)>.6||coastDistance(x,z)>-1||inHouse(x,z)||onDeck(x,z)?0:max(0,SEA-groundHeight(x,z));
// Where feet go: floors, the ground, the bottom while the water is shallow and
// as deep as it sits in the water where that is deeper.
export function walkHeight(x,z){
 if(inHouse(x,z)||onDeck(x,z))return 0;if(z>TUNNEL.z-2&&inTunnel(x,z))return TUNNEL.y;
 // On the way down to the cove, the tops of the planks.
 const path=PATH.near(x,z),plank=.14*smoothstep(path.d,.98,.7)*smoothstep(path.s,.9,1.4)*smoothstep(PATH.length-path.s,.7,1.3);
 const ground=groundHeight(x,z),land=(waterDepth(x,z)>0?max(ground,SEA-DRAUGHT):ground)+plank;
 // Up the steps of the front door and of the deck.
 const front=max(abs(x-FRONT_DOOR.x)-.95,0),steps=min(z<HOUSE.z1-.5?9:hypot(front,max(0,z-HOUSE.z1)),x>DECK.x1?9:hypot(max(0,DECK.x0-x),max(0,DECK.z0-z,z-DECK.z1)));
 return lerp(0,land,smoothstep(steps,.05,.75));
}
// What stops a jump: the slope of the ceiling, the tops of the doorways.
export function headroom(x,z){
 const {x0,x1,z0,z1,wall:w}=HOUSE;if(x<x0-w-.3||x>x1+w||z<z0-w||z>z1+w+.3)return Infinity;
 return z>z1-.35?FRONT_DOOR.height+.05:x<x0+.35?abs(z-DECK_DOOR.z)<1.2?DECK_DOOR.height+.05:ceilingAt(x0)-.1:ceilingAt(clamp(x,x0,x1))-.12;
}
// Where a round body may stand: anywhere on the hill and out at sea. What is in
// the way stops it (seasideObstacles) and so does a slope too steep to climb;
// the world ends at the mountains' foot, at the doors of the tunnel (behind them, home-tunnel.js) and
// far out on the water, SEA_REACH from the house.
export const SEA_REACH=120;
export function walkable(x,z,radius=.45){
 if(inHouse(x,z,.5)||onDeck(x,z,.6))return true;
 const far=coastDistance(x,z);if(hypot(x,z)>SEA_REACH-radius)return false;
 if(z>TUNNEL.z-4){const [across,into]=intoTunnel(x,z);if(abs(across)<TUNNEL.half+1&&into>-1)return into<TUNNEL.shut-radius&&abs(across)<TUNNEL.half-radius;}
 return shoreDistance(x,z)>.4?far<=1.5-radius:far<=-4-radius;
}
// What else stands about, measured on the drawn models: [x, z, radius, top].
// What has no top is too tall to get on. The backs of the chairs, the sofa and
// the bed, and the computer, rise from something the robot can stand on.
const STANDING=[[1.72,-2.55,.24],[-4.4,.6,.24,.95],[-2.02,5.08,.24],[4.56,4.58,.24,.5],[-.12,5.42,.16],
 [-.1,6.3,.34,.42],[-6.9,3.6,.2,.62],[8.95,1.8,.26,.28],
 [-9.65,-17.45,.38,-5.42],[-11.64,-19.28,.08],[-17.12,-17.12,.3,-5.35],[-18.15,-19.15,.42,-5.45],
 [-2.12,21.2,.14],[7.52,14.64,.1],[.04,28.6,.14]];
const wall=(minX,maxX,minZ,maxZ)=>({minX,maxX,minZ,maxZ}),rail=(ax,az,bx,bz,top,half=.05)=>({ax,az,bx,bz,half,low:true,top});
export function seasideObstacles(items=[]){
 const {x0,x1,z0,z1,wall:w}=HOUSE,f=FRONT_DOOR,d=DECK_DOOR,list=[
  wall(x0-w,x1+w,z0-w,z0),wall(x1,x1+w,z0-w,z1+w),
  wall(x0-w,x0,z0-w,d.z-d.width/2),wall(x0-w,x0,d.z+d.width/2,z1+w),
  wall(x0-w,f.x-f.width/2,z1,z1+w),wall(f.x+f.width/2,x1+w,z1,z1+w),
  // The deck's railing, open where its steps are.
  rail(DECK.x0,DECK.z0,DECK.x0,DECK.steps-.75,.92),rail(DECK.x0,DECK.steps+.75,DECK.x0,DECK.z1,.92),
  rail(DECK.x0,DECK.z0,DECK.x1,DECK.z0,.92),rail(DECK.x0,DECK.z1,DECK.x1,DECK.z1,.92),
  // The car, the pantry of tools and what stands in the garden.
  wall(CARPORT.x-.78,CARPORT.x+.78,CARPORT.z-1.75,CARPORT.z+1.65),
  ...Object.values(FURNITURE),{x:CHAIR.x,z:CHAIR.z,radius:.33,top:.59},
  ...TABLE_CHAIRS.map(c=>({x:c.x,z:c.z,radius:.24,top:.52})),...DECK_CHAIRS.map(c=>({x:c.x,z:c.z+.04,radius:.3,top:.36})),
 ].map(o=>({...o,low:true}));
 // What can be jumped onto: how high it is.
 for(const [thing,top] of [[FURNITURE.bed,.64],[FURNITURE.sofa,.51],[FURNITURE.seat,.57],[FURNITURE.low,.41],[FURNITURE.nightstand,.52],[FURNITURE.chest,.82],[FURNITURE.counter,.92],[FURNITURE.stove,.92],[FURNITURE.desk,.955]])list.find(o=>o.minX===thing.minX&&o.minZ===thing.minZ).top=top;
 list.find(o=>o.maxZ===CARPORT.z+1.65).top=LAWN+1.58;
 list.find(o=>o.x===FURNITURE.table.x&&o.z===FURNITURE.table.z).top=.74;
 for(let i=0;i<6;i++)list[i].low=false;
 const trunk={fig:.62,jequitiba:.45,jucara:.17,cecropia:.2,treefern:.24};
 for(const p of items){
  // What grows over the hall in the hill (santuario.js) is not in it.
  {const [across,into]=intoTunnel(p.x,p.z);if(abs(across)<7&&into>1.2&&into<24)continue;}
  if(trunk[p.kind])list.push({x:p.x,z:p.z,radius:trunk[p.kind]*p.size});
  else if(/^rock/.test(p.kind)&&p.size>.45)list.push(...boulder(p,.82));
 }
 for(const [x,z,radius,top] of STANDING)list.push({x,z,radius,low:true,top});
 const back=({x,z,turn},off,half,top)=>{const s=sin(turn),c=cos(turn),mx=x+s*off,mz=z+c*off;list.push(rail(mx-c*half,mz+s*half,mx+c*half,mz-s*half,top,.04));};
 back(CHAIR,.27,.19,1.14);for(const chair of TABLE_CHAIRS)back(chair,.2,.17,.92);for(const chair of DECK_CHAIRS)back(chair,.34,.24,.78);
 for(const [box,top] of [[wall(CRT.x-.45,CRT.x+.45,-3.25,-2.66),1.72],[wall(4.66,4.95,.35,2.55),1.1],[wall(-4.8,-4.66,3.95,5.6),1.2],[wall(CARPORT.x-.72,CARPORT.x+.72,CARPORT.z-2.5,CARPORT.z-1.75),LAWN+.86]])list.push({...box,low:true,top});
 // The corners of both doorways are round, so that whoever comes in a little
 // to one side slides on through instead of hanging on the frame.
 for(const side of [-1,1]){for(const z of [z1+.02,z1+w-.02])list.push({x:f.x+side*(f.width/2+.02),z,radius:.04});for(const x of [x0-.02,x0-w+.02])list.push({x,z:d.z+side*(d.width/2+.02),radius:.04});}
 // Fences and rails: too high to step over, low enough to leap.
 for(const run of FENCE)for(let i=1;i<run.length;i++){const [a,b]=[run[i-1],run[i]];list.push(rail(...a,...b,max(groundHeight(...a),groundHeight(...b))+.74));}
 for(let i=1;i<RAIL.length;i++){const a=RAIL[i-1],b=RAIL[i];if(b.along-a.along>1.5)continue;list.push(rail(a.x,a.z,b.x,b.z,max(a.y,b.y)+.62,.06));}
 for(let i=1;i<ROPE.length;i++){const [a,b]=[ROPE[i-1],ROPE[i]];list.push(rail(...a,...b,max(groundHeight(...a),groundHeight(...b))+.7));}
 for(const [x,z] of GATE)list.push({x,z,radius:.16,low:true,top:groundHeight(x,z)+.96});
 for(const [x,z] of LINE)list.push({x,z,radius:.08,low:true});
 list.push({x:MAILBOX.x,z:MAILBOX.z,radius:.2,low:true});
 for(const [x,z,r] of BLOOMS)if(r>.3)list.push({x,z,radius:r*.7,low:true,top:groundHeight(x,z)+r*1.25});
 for(const side of [-1,1]){const c=cos(TUNNEL.yaw),n=sin(TUNNEL.yaw),w=side*(TUNNEL.half+.45);list.push(rail(TUNNEL.x+w*c-.6*n,TUNNEL.z-w*n-.6*c,TUNNEL.x+w*c+1.1*n,TUNNEL.z-w*n+1.1*c,undefined,.45));}
 list.push({x:BOAT.x,z:BOAT.z,radius:.95,low:true,top:groundHeight(BOAT.x,BOAT.z)+.42});
 for(const [x,z] of CARPORT_POSTS)list.push({x,z,radius:.09,low:true});
 return list;
}
// The garden's white fence and its gate, where the washing dries, and the round
// bushes in bloom: [x, z, radius, colours].
export const GATE=[[1.72,9.9],[3.7,9.9]];
export const FENCE=[[[-6.3,9.1],[-4.2,9.75],[-1.4,9.95],[1.6,9.9]],[[3.82,9.9],[5.3,9.75]]];
export const LINE=[[-6.9,7.9],[-3.4,9]];
// The mailbox by the gate, on its own post; it opens towards the way.
export const MAILBOX={x:4.25,z:10.5,turn:-.55,height:.92};
const PINK='pink',BLUE='blue',GOLD='gold',LILAC='lilac';
export const BLOOMS=[[-5.35,5.2,.5,BLUE],[-3.9,6.25,.42,PINK],[-2.7,6.25,.36,BLUE],[-1.75,6.25,.4,GOLD],[3.4,6.5,.42,BLUE],[4.3,6.45,.5,PINK],[5.75,4.7,.4,LILAC],[5.65,3.1,.36,GOLD],[5.7,-1.4,.45,PINK],
 [-5.7,9,.42,PINK],[-3.1,9.35,.36,GOLD],[-.4,9.4,.42,BLUE],[4.6,9.2,.4,LILAC],[-2.6,-4.45,.34,GOLD],[2.7,-4.5,.38,BLUE],[-.6,-4.35,.26,PINK],[.9,-4.4,.24,GOLD],[-7.9,-1.9,.42,BLUE],[-8.75,5.1,.42,LILAC],[9.95,6.9,.45,PINK]];
// What else grows by the house, all of the same painted green as the hill's:
// pots {x, y of the rim, z, radius}, window boxes {middle, length along x or z}.
export const POTS=[[-5.36,.24,3.92,.15,'coral'],[-6.95,.32,3.84,.2,PINK],[-6.99,.224,3.3,.14,GOLD],[-5.32,.224,-.92,.14,'white'],
 [.02,null,HOUSE.z1+HOUSE.wall+.42,.2,'coral'],[-.36,null,HOUSE.z1+HOUSE.wall+.34,.13,PINK],[3.75,null,HOUSE.z1+HOUSE.wall+.4,.19,LILAC]];
const BOXES=[[-2.9,.9,HOUSE.z1+HOUSE.wall+.15,1.7,0],[HOUSE.x1+HOUSE.wall+.15,1.02,1.45,0,1.66],[-3.35,1.12,HOUSE.z0-HOUSE.wall-.15,1.4,0]];
// Few plants indoors, each by a wall or a window.
export const ROOM_PLANTS=[['potted',-4.42,.66,.62,1],['potted',1.76,.78,-3.24,1.05],['posy',-4.24,1.04,-3.36,.5],['posy',4.8,1.66,-.63,.72]];
export function gardenPlants(){
 const list=[],put=(kind,x,y,z,size,flowers=null,more)=>list.push({kind,x,y,z,size,turn:(x*7.3+z*3.1)%6.283,lean:0,shade:.94+.1*sin(x*5+z*3),flowers,...more});
 for(const [x,z,r,tone] of BLOOMS)put('bloom',x,groundHeight(x,z)-.04,z,r/.4,tone);
 for(const [x,y,z,r,tone] of POTS)put('posy',x,y??groundHeight(x,z)+.02+r*1.7,z,r/.13,tone);
 for(const [x,y,z,wide,deep] of BOXES)for(let k=0;k<5;k++)put('posy',x+wide*((k+.5)/5-.5),y,z+deep*((k+.5)/5-.5),.95+.12*(k%2),['coral',GOLD,PINK][k%3]);
 // Over the edges of the carport's roof, and up two of its posts.
 const {x,z,width:w,depth:d}=CARPORT;
 for(let k=0;k<17;k++){const t=k/17*4,side=Math.floor(t),f=(t-side)*2-1,[a,b]=[[f,-1],[1,f],[-f,1],[-1,-f]][side];put('climber',x+a*w*.52,2.47+.05*sin(k*2.3),z+b*d*.53,.82+.24*sin(k*1.9)**2,LILAC);}
 for(const s of [-1,1])for(let k=0;k<4;k++)put('posy',x+s*w/2+.07*sin(k*2.1),.35+k*.45,z+s*d/2+.07*cos(k*2.1),.62);
 for(const [kind,x,y,z,size] of ROOM_PLANTS)put(kind,x,y,z,size);
 return list;
}
// A little rowing boat pulled up on the sand, and the ship far out at sea.
export const BOAT={x:-17.6,z:-18.1,turn:.55};
export const CARPORT_POSTS=[-1,1].flatMap(a=>[-1,1].map(b=>[CARPORT.x+a*CARPORT.width/2,CARPORT.z+b*CARPORT.depth/2]));
export const BOUNDS={minX:-SEA_REACH,maxX:SEA_REACH,minZ:-SEA_REACH,maxZ:SEA_REACH};
// What opens for the camera (camera-arm.js): the room, to its walls' inner face
// and what hangs on them, how far the walls and the eaves go beyond, and the
// heights between which it opens: over the floor, and where the roof begins.
export const CUTAWAY={minX:HOUSE.x0+.15,maxX:HOUSE.x1-.15,minZ:HOUSE.z0+.15,maxZ:HOUSE.z1-.15,wall:HOUSE.wall+.15,eaves:1.1,floor:.03,roof:HOUSE.eave-.25};
// The space the camera may use around a visitor at (x,z): the room while they
// are in, more of the outside the farther out they are.
export function cameraRoom(x,z){
 const {x0,x1,z0,z1}=HOUSE,wide={minX:x-14,maxX:x+14,minZ:z-14,maxZ:z+14};
 // The view starts to leave the house with a visitor who comes up to a
 // doorway, not with one who only stands by the wall.
 const byFront=smoothstep(abs(x-FRONT_DOOR.x),2,1),byDeck=smoothstep(abs(z-DECK_DOOR.z),2.2,1.2);
 const outZ=smoothstep(z-z1,lerp(0,-.7,byFront),.6),outX=smoothstep(x0-x,lerp(0,-.7,byDeck),.6),away=max(smoothstep(z-z1,.3,2.4),smoothstep(x0-x,.3,2.4),smoothstep(x-x1,-.4,.2),smoothstep(z0-z,-.4,.2));
 // Outside there is no ceiling: the lines of the roof, drawn on, would come down
 // on whoever is far from the house.
 const lift=14*away+(away>=1?1e3:0);
 return {minX:lerp(x0+.12,wide.minX,max(outX,away)),maxX:lerp(x1-.12,wide.maxX,away),minZ:lerp(z0+.12,wide.minZ,away),maxZ:lerp(z1-.12,wide.maxZ,max(outZ,away)),
  // Both halves of the ceiling, as lines from wall to ridge: [x, y, x, y].
  slopes:[x0,x1].map(x=>[x,HOUSE.eave-.1+lift,HOUSE.mid,HOUSE.ridge-.1+lift]),
  // The beams that cross the room: the view rises no higher than under them.
  beam:HOUSE.eave-.3+lift};
}
// How much of the way from a visitor outside to the camera is clear of the
// house, 0 to 1. A doorway lets the look through.
export function cameraBlock(a,b){
 if(inHouse(a.x,a.z,.3))return 1;
 const by=.25,w=HOUSE.wall+by,rise=(HOUSE.ridge-HOUSE.eave)/((HOUSE.x1-HOUSE.x0)/2);
 // The house as the inside of six planes: [nx, ny, nz, d].
 const planes=[[-1,0,0,w-HOUSE.x0],[1,0,0,HOUSE.x1+w],[0,0,-1,w-HOUSE.z0],[0,0,1,HOUSE.z1+w],[rise,1,0,HOUSE.ridge+.3+by+rise*HOUSE.mid],[-rise,1,0,HOUSE.ridge+.3+by-rise*HOUSE.mid]];
 let enter=0,leave=1,wall=-1;
 planes.forEach(([x,y,z,d],i)=>{
  const from=a.x*x+a.y*y+a.z*z-d,to=b.x*x+b.y*y+b.z*z-d;if(from<=0&&to<=0)return;if(from>0&&to>0){enter=2;return;}
  const t=from/(from-to);if(from>0){if(t>enter){enter=t;wall=i;}}else leave=min(leave,t);
 });
 if(enter>=leave||wall<0)return 1;
 const x=lerp(a.x,b.x,enter),y=lerp(a.y,b.y,enter),z=lerp(a.z,b.z,enter);
 if(wall===3&&abs(x-FRONT_DOOR.x)<FRONT_DOOR.width/2&&y<FRONT_DOOR.height)return 1;
 if(wall===0&&abs(z-DECK_DOOR.z)<DECK_DOOR.width/2&&y<DECK_DOOR.height)return 1;
 return enter;
}

// ---- soils and plants ----------------------------------------------------------
const patchy=(x,z)=>.5+.5*sin(x*.62+1.9*sin(z*.41+.6))*cos(z*.55-x*.21+1.1*sin(x*.33));
// How much earth, pebbles, grass and rock covers a spot; the rest is sand.
export function soilAt(x,z,up=1){
 const shore=shoreDistance(x,z),y=groundHeight(x,z)-SEA,n=patchy(x*2.1,z*2.3),path=PATH.near(x,z),road=ROAD.near(x,z),trail=TRAIL.near(x,z);
 // Sand lies where it can lie: a steep face stays bare rock down to the water.
 const sand=smoothstep(y+.5*(n-.5),1.55,.95)*smoothstep(up,.62,.84),pebbles=.55*smoothstep(abs(y-.12-.1*n),.16,.03)*smoothstep(n,.3,.8)*(shore>-2?1:0);
 const rock=smoothstep(up,.72,.56)*(1-sand)+.8*smoothstep(up,.86,.7)*smoothstep(y,1.6,.2)*(1-sand)*(covering(x,z)>-1.5?0:1);
 const stony=clamp(rock,0,1)*(1-pebbles);
 const worn=max(smoothstep(path.d+.15*n,1.15,.9),smoothstep(trail.d+.3*n,1.05,.7),abs(z-DECK.steps)<.95&&x>DECK.x0-.9&&x<DECK.x0+.1?.95:0,smoothstep(WALK.near(x,z).d+.2*n,.95,.45)*.75,smoothstep(GARDEN.near(x,z).d+.35*n,.8,.25)*.65,WALK.near(x,z).d<.8||GARDEN.near(x,z).d<.8?smoothstep(stoneDistance(x,z)+.08*n,.24,.12):0,x>DOORSTEP.x0-.16&&x<DOORSTEP.x1+.16&&z>HOUSE.z1&&z<DOORSTEP.z+.16?.95:0,z<TUNNEL.z+1.4?smoothstep(road.d+.35*n,2.7,1.7):0,onDeck(x,z,.35)||inHouse(x,z,.35)?.9:0);
 const bare=1-pebbles-stony,earth=clamp(worn*(1-sand),0,1)*bare;
 return [earth,pebbles,(1-sand)*(bare-earth),stony];
}

// Half the width of what a tree stands on at its foot, wide roots included.
const WOODY={fig:1.4,jequitiba:.9,jucara:.2,cecropia:.35};
const around=(x,z,r)=>[[0,0],[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]].map(([a,b])=>groundHeight(x+a*r,z+b*r));
// Whether a plant can live there: how steep it is at its foot and a stride
// around it, and how much of the ground is green.
export function rooted(kind,x,z,size=1){
 const slope=r=>{const [,e,w,n,s]=around(x,z,r);return hypot(e-w,n-s)/(2*r);},near=slope(.4),wide=slope(1.3),tree=WOODY[kind];
 if(max(near,wide)>(tree?.8:kind==='fern'?1.2:1))return false;
 // From soil to rock is a short way: look at it from every side.
 const green=(a,b)=>soilAt(x+a,z+b,1/hypot(1,max(near,wide)))[2],r=tree?.9*size:.45*size;
 return kind==='jucara'?shoreDistance(x,z)>1.8&&groundHeight(x,z)>SEA+.4:min(green(0,0),green(r,0),green(-r,0),green(0,r),green(0,-r))>.5;
}
export const plantSeaside=()=>{const steps=plantSteps();for(;;){const step=steps.next();if(step.done)return step.value;}};
export function* plantSteps(){
 const random=randomFrom(41233),items=[];
 const paved=(kind,x,z,size)=>courtDistance(x,z)<1.1+.5*size||TRAIL.near(x,z).d<(WOODY[kind]||.5)*size+.75||!kind.startsWith('rock')&&(min(WALK.near(x,z).d,GARDEN.near(x,z).d)<(WOODY[kind]||.72*size)+.42||x>DOORSTEP.x0-.7*size&&x<DOORSTEP.x1+.7*size&&z>HOUSE.z1&&z<DOORSTEP.z+.7*size);
 const put=(kind,x,z,{size=1,turn=random()*PI*2,sink=.04,lean=0,shade=.88+random()*.26}={})=>{
  // Nothing hides the stones of the ways, nor the doorstep.
  if(paved(kind,x,z,size))return;
  // No pebble comes up through the bottom of the boat.
  if(kind.startsWith('rock')){if(hypot(x-BOAT.x,z-BOAT.z)>1.9)items.push({kind,x,z,y:groundHeight(x,z)-sink,size,turn,lean,shade});return;}
  // Nothing takes root on rock, on a face too steep to hold it or, but for the
  // palms, on sand. A trunk stands on the lowest ground around it, so that no
  // root hangs in the air on the side of the slope.
  const broad=WOODY[kind],low=broad?min(...around(x,z,broad*size)):groundHeight(x,z);if(!rooted(kind,x,z,size))return;
  items.push({kind,x,z,y:low-sink,size,turn,lean,shade});
 };
 const clear=(x,z,r)=>!items.some(p=>hypot(p.x-x,p.z-z)<r),open=(x,z)=>meadowDistance(x,z)>-1.2;
 // By hand: what frames the house, the garden and the views.
 for(const [kind,x,z,size,turn] of [
  ['fig',9.6,-3.6,1.05,.6],['jequitiba',11.4,2.2,.9,2],['fig',-7.6,10.4,.8,2.4],['cecropia',12.4,8,.85,1],
  ['jucara',-17.3,-14,.95,.4],['jucara',-15.6,-13.6,.8,2],['jucara',-9.3,-17.2,.85,4],['jucara',-8.4,-6.2,.8,1.2],
  ['jequitiba',-11.6,21.4,1,3],['fig',5.4,23.6,1.05,1.4],['fig',-13.4,33,1.1,5],['cecropia',8.2,17.8,.9,2],
 ])put(kind,x,z,{size,turn,sink:.08});
 for(const [kind,x,z,size,turn] of [
  ['shrub',-4.1,-5.3,.62,1],['shrub',-5.6,-4.6,.8,2],['philodendron',4.4,-4.8,.7,1],['shrub',5.8,-5.2,.85,3],['shrub',6.2,-2.2,.75,4],['heliconia',5.7,.2,.7,1],
  ['shrub',-3.3,6.2,.5,2],['shrub',-1.05,6.3,.46,3],['shrub',3.95,6.7,.52,1],['shrub',5.6,7.4,.6,5],['shrub',-5.75,5.1,.6,4],['fern',-.35,6.25,.45,1],['fern',3.1,6.35,.45,3],
  ['shrub',-8.4,-2.4,.7,1],['heliconia',-8.7,-3.6,.75,2],['shrub',-9.7,5.6,.8,0],['shrub-tall',-9.6,7.6,.8,3],['shrub-tall',10.4,-.4,.8,2],
 ])put(kind,x,z,{size,turn});
 // Bushes behind the crest of the painted meadow: only their tops are seen from its foot.
 for(const [x,z,size,turn] of [[31.6,36.4,1.5,1],[32.6,37.6,1.25,3],[33.1,39.2,1.4,2],[33.4,41.2,1.1,5],[31.4,34.6,1.1,4],[30.6,32.2,.9,0]])put('shrub-tall',x,z,{size,turn,shade:.55});
 const byHand=items.length;
 const steep=(x,z)=>hypot(groundHeight(x+.4,z)-groundHeight(x-.4,z),groundHeight(x,z+.4)-groundHeight(x,z-.4))/.8;
 for(let z=-21;z<56;z+=1.35){yield;for(let x=-24;x<30;x+=1.35){
  const px=x+random()*1.35,pz=z+random()*1.35,roll=random(),pick=random(),top=hilltop(px,pz),shore=shoreDistance(px,pz),y=groundHeight(px,pz)-SEA;
  if(shore<1.2||y<1.5||top>-.2&&pz<14||PATH.near(px,pz).d<1.75||ROAD.near(px,pz).d<3.1||open(px,pz))continue;
  // The sea stays in sight from the window: nothing tall in front of it.
  const view=pz<-4&&abs(px-.2)<4.6+.55*(-4-pz);
  if(view&&(roll>.28||y>4.4))continue;
  const deep=pz>18&&ROAD.near(px,pz).d>6,s=steep(px,pz);if(s>1.5)continue;
  if(!view&&deep&&roll<.16&&clear(px,pz,3.4)){put(pick<.45?'jequitiba':pick<.8?'fig':'cecropia',px,pz,{size:.8+random()*.4,sink:.1});continue;}
  if(roll>(deep?.62:.5)||!clear(px,pz,1))continue;
  put(pick<(view?.9:.5)?'shrub':pick<.78?'shrub-tall':pick<.9?'philodendron':'heliconia',px,pz,{size:(.7+random()*.55)*(view?.7:1.05)});
 }}
 for(let i=0;i<150;i++){const a=random()*PI*2,r=8+random()*11,x=1.2+cos(a)*r,z=1.5+sin(a)*r;if(shoreDistance(x,z)<2||groundHeight(x,z)-SEA<1.7||PATH.near(x,z).d<1.1||ROAD.near(x,z).d<2.6||hilltop(x,z)>.4||!clear(x,z,.6))continue;put('fern',x,z,{size:.5+random()*.45});}
 yield;
 // Rocks: boulders at both ends of the cove, stones along the foot of the hill.
 const rock=(x,z,size,sink=.3)=>put(`rock-${1+Math.floor(random()*3)}`,x,z,{size,sink:size*sink});
 for(const [x,z,size] of [[-4.6,-19.2,2.1],[-6.3,-21.3,1.5],[-3.4,-21.9,1.25],[-5.4,-17.2,1.3],[-7.4,-19.4,.8],[-22.3,-19.2,1.9],[-23.6,-16.4,2],[-21.6,-22.2,1.15],[-22.9,-13.2,1.5],[-9.4,-26.4,.85],[-17.9,-27.2,.95],[-7.9,-24.2,.6],[-20,-23.9,.55],[-15.8,-24.7,.42],[-10.6,-22.9,.4]])rock(x,z,size,.34);
 for(let i=0;i<220;i++){
  const a=random()*PI*2,ring=17.2+random()*2.4,x=1.2+cos(a)*ring/.95,z=1.5+sin(a)*ring,s=shoreDistance(x,z);if(z>24||s<-3||s>2.2||covering(x,z)>-2.2)continue;
  const size=.3+random()**2.2*1.5;if(clear(x,z,size*.8))rock(x,z,size,.3);
 }
 for(let i=0;i<70;i++){const x=COVE.x+(random()-.5)*17,z=COVE.z-1+(random()-.5)*16,s=shoreDistance(x,z);if(s>4.5||s<-6||PATH.near(x,z).d<1.2)continue;rock(x,z,.07+random()**2*.2,.35);}
 for(const side of [-1,1])for(let k=2;k<PATH.length-1;k+=.8){const p=PATH.points.find(q=>q.along>=k),q=PATH.points[max(0,PATH.points.indexOf(p)-1)],l=hypot(p[0]-q[0],p[1]-q[1])||1;if(random()<.5)rock(p[0]-side*(p[1]-q[1])/l*(1.15+random()*.3),p[1]+side*(p[0]-q[0])/l*(1.15+random()*.3),.12+random()*.2,.3);}
 // The slopes by the road and the mountains' foot, out to where the crowns of
 // coast-range.js take over: a wood, thicker the farther up.
 const wild=randomFrom(7411);
 for(let z=14;z<78;z+=2.2){yield;for(let x=-43;x<43;x+=2.2){
  const px=x+wild()*2.2,pz=z+wild()*2.2,roll=wild(),pick=wild(),scale=wild(),turn=wild()*PI*2,shade=.88+wild()*.26,far=coastDistance(px,pz),old=pz<57.3&&px>-24&&px<31.3;
  if(old||open(px,pz)||shoreDistance(px,pz)<1.6||far>15||ROAD.near(px,pz).d<3.4&&pz<TUNNEL.z+2)continue;const [across,into]=intoTunnel(px,pz);if(abs(across)<6.6&&into>-7&&into<2.2)continue;
  const wood=far>-9;if(roll>(wood?.74:.4)||!clear(px,pz,wood?1.5:1.2))continue;
  const tree=wood&&pick<.5&&clear(px,pz,3);
  put(tree?(pick<.2?'jequitiba':pick<.42?'fig':'cecropia'):pick<.75?'shrub':pick<.92?'shrub-tall':'philodendron',px,pz,{size:tree?.72+scale*.4:.75+scale*.7,sink:tree?.1:.04,turn,shade});
 }}
 // Boulders at the foot of the painted meadow, where the sea eats at it.
 const worn=randomFrom(3301);
 for(let i=0;i<150;i++){
  const a=worn()*PI*1.25-.3,ring=MEADOW.shore+(worn()-.5)*4.4,x=MEADOW.x+cos(a-PI/2)*ring,z=MEADOW.z+sin(a-PI/2)*ring,s=shoreDistance(x,z),size=.35+worn()**2.4*1.7,kind=`rock-${1+Math.floor(worn()*3)}`,turn=worn()*PI*2,shade=.88+worn()*.26;
  if(s<-2.6||s>1.8||!clear(x,z,size*.85))continue;put(kind,x,z,{size,sink:size*.32,turn,shade});
 }
 return [...thinned(items,byHand),...gardenPlants()].filter(({x,z})=>courtDistance(x,z)>1.4);
}
// Few plants, each with room around it: what was set by hand stays, and of the
// rest a part, told by where it stands so that nothing else moves. No ferns and
// broad leaves: they belong to the forest.
const KEPT={fig:.6,jequitiba:.6,cecropia:.6,shrub:.34,'shrub-tall':.38,philodendron:0,heliconia:0,fern:0};
function thinned(items,byHand){
 return items.filter(({kind,x,z},i)=>{const keep=KEPT[kind]??1,lot=sin(x*12.9898+z*78.233)*43758.5453;return keep&&(i<byHand||lot-Math.floor(lot)<keep);});
}
// The baked light on the ground (tools/blender/build_seaside.py).
export const LIGHT_MAP={minX:-44,minZ:-34,width:92,depth:110,pixelsX:1262,pixelsZ:1508};
