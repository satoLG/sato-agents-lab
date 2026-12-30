// The map of the forest, as plain numbers: where the creek runs, where the
// trail goes, how high the ground is and what grows where. The page draws
// from it (home-forest.js) and Blender lights it (tools/blender/build_forest.py
// reads the JSON that tools/blender/build-forest.mjs writes from this file), so
// both always agree. No three.js here.
//
// Metres, y up, the clearing around the origin, z towards the camera. Going
// up the trail is going towards -z: from the clearing (z -7) along the left
// bank, over the stepping stones (z -20), along the right bank and out by the
// pool under the waterfall (z -34). Behind the falls (z -43) a passage opens
// into a cave with the ruin of a small temple.
const {sin,cos,max,min,abs,hypot,sqrt,exp,PI}=Math;
export const clamp=(v,a,b)=>min(b,max(a,v));
export const smoothstep=(v,a,b)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
export const lerp=(a,b,t)=>a+(b-a)*t;
export function randomFrom(seed){let s=seed;return ()=>{s=(s*16807)%2147483647;return (s-1)/2147483646;};}

// A smooth curve through (z, value) points, sorted by z: Catmull-Rom.
function curve(points){
 return z=>{
  if(z<=points[0][0])return points[0][1];const last=points.length-1;if(z>=points[last][0])return points[last][1];
  let i=1;while(points[i][0]<z)i++;const [z0,a]=points[i-1],[z1,b]=points[i],before=points[i-2]||points[i-1],after=points[i+1]||points[i];
  const h=z1-z0,t=(z-z0)/h,m0=(b-before[1])/(z1-before[0]||1)*h,m1=(after[1]-a)/(after[0]-z0||1)*h,t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*a+(t3-2*t2+t)*m0+(-2*t3+3*t2)*b+(t3-t2)*m1;
 };
}
const creekX=curve([[-44,2.2],[-38,2.2],[-34,2.7],[-30,1.3],[-26,-1.3],[-22,-1.7],[-18,.6],[-14,3],[-10,4.5],[-6,5],[0,6.4],[6,8.2],[12,10.4],[20,13.6],[30,18]]);
const trailX=curve([[-36,5.6],[-33,5.5],[-30,4.3],[-26,1.9],[-23,.9],[-20.4,-1.05],[-17.6,-2.45],[-14,-.3],[-10,1.6],[-6,1.8],[-4,1.4]]);
const slope=(f,z)=>(f(z+.05)-f(z-.05))/.1;

export const CREEK={start:24,end:-42.6};
export const POOL={x:2.2,z:-38.2,rx:4.3,rz:4.6};
export const FALLS={x:2.2,z:-42.4,width:3.5,height:6.4};
export const CLEARING={x:-.6,z:.2,rx:7.8,rz:8.8};
export const CROSSING={from:-23.1,to:-17.6};
export const TRAIL={start:-5,end:-34};
export const BEACH={x:5.1,z:-33.4,radius:3};

// The creek at a given z: its middle, half width and the height of the water.
export function creekAt(z){
 const pool=1-((z-POOL.z)/POOL.rz)**2,wide=pool>0?POOL.rx*sqrt(pool)*(1+.05*sin(z*2.3)):0;
 const width=1.12+.2*sin(z*.55+1)+.12*sin(z*1.7);
 return {center:creekX(z),width:z>CREEK.start||z<CREEK.end?0:max(wide,z<POOL.z?0:width),level:creekLevel(z)};
}
// Flat reaches joined by short rapids, as a rocky creek steps down: how much
// the water rises between two places, going upstream (towards -z).
const REACHES=[[.3,-11,-9],[.2,12.4,13.8],[.36,26,27.8],[.36,31.6,33]],LOWEST=-.57;
export function creekLevel(z){return REACHES.reduce((y,[rise,from,to])=>y+rise*smoothstep(-z,from,to),LOWEST);}
// The same height for the shaders, which wet and tint whatever is under it.
export const CREEK_LEVEL_GLSL=`float creekLevel(float z){return ${LOWEST.toFixed(3)}${REACHES.map(([rise,from,to])=>`+${rise.toFixed(3)}*smoothstep(${from.toFixed(3)},${to.toFixed(3)},-z)`).join('')};}`;
// How steep the water is (0 flat, 1 the middle of a rapid).
export function creekRapid(z){return clamp(abs(creekLevel(z-.15)-creekLevel(z+.15))/.09,0,1);}
export const trailAt=z=>trailX(z);
// Distance to the water's edge, across the current; negative in the water.
export function shoreDistance(x,z){
 const {center,width}=creekAt(z);if(width<=0)return z<POOL.z?hypot(x-POOL.x,z-CREEK.end)-1:99;
 const s=slope(creekX,z);return abs(x-center)/sqrt(1+s*s)-width;
}
export function trailDistance(x,z){
 const inside=clamp(z,TRAIL.end,TRAIL.start),s=slope(trailX,inside),dx=x-trailX(inside);
 return z>TRAIL.start||z<TRAIL.end?hypot(dx,z-inside):abs(dx)/sqrt(1+s*s);
}
// The archery range runs from the stand to the left, a lane cut in the woods.
// It is the original range turned about its stump.
const STUMP={x:-2.7,z:1.6},TURN=1.4;
const turned=(x,z)=>{const dx=x-STUMP.x,dz=z-STUMP.z;return {x:STUMP.x+dx*cos(TURN)+dz*sin(TURN),z:STUMP.z-dx*sin(TURN)+dz*cos(TURN)};};
export const LANE={stand:turned(-1.6,.4),aim:turned(-3,-6.5)};
export function laneDistance(x,z){
 // A wedge: narrow by the stand, about 3.6 m to each side at its far end.
 const {stand,aim}=LANE,l=hypot(aim.x-stand.x,aim.z-stand.z),ux=(aim.x-stand.x)/l,uz=(aim.z-stand.z)/l,dx=x-stand.x,dz=z-stand.z;
 const along=dx*ux+dz*uz,across=abs(-dx*uz+dz*ux);
 return max(across-1.4-.24*clamp(along,0,10),-along-1,along-10.6);
}
// How far (x, z) is inside the open ground: the clearing, the trail and the
// beach by the pool. Positive inside.
export function openGround(x,z){
 const c=CLEARING,q=hypot((x-c.x)/c.rx,(z-c.z)/c.rz)*(1+.035*sin(Math.atan2(x-c.x,z-c.z)*5+.6));
 return max((1-q)*min(c.rx,c.rz),2-trailDistance(x,z)+.18*sin(z*1.3),BEACH.radius-hypot(x-BEACH.x,z-BEACH.z));
}
export const onStones=(x,z)=>z>CROSSING.from&&z<CROSSING.to&&trailDistance(x,z)<1.25;
// The cave behind the falls: a passage that widens into a chamber, closed by a
// round back. Half its width and its height at a given z.
export const CAVE={x:2.2,mouth:-43.2,back:-51.6,floor:creekLevel(POOL.z)+.16,step:.42};
// Where the cave's roof is open and the sun comes in.
export const SKYLIGHT=[CAVE.x-1.05,-47];
export function caveWidth(z){
 const t=-z,end=clamp((t-48)/(-CAVE.back-48),0,1);return t<42.4?0:lerp(1.55,3.8,smoothstep(t,44.4,46.9))*sqrt(1-end*end);
}
// The rock itself opens out right behind the way in, so the camera has a place
// to stand there.
export const caveHeight=z=>-z<44?2.75:lerp(3.7,4.25,smoothstep(-z,44.2,46.8));
export const caveRoom=z=>-z<44?caveWidth(z):max(caveWidth(z),2.7*smoothstep(-z,43.2,44)*(z>-48?1:0));
export const inCave=(x,z)=>z<CAVE.mouth&&z>CAVE.back&&abs(x-CAVE.x)<caveWidth(z);
// The temple stands on a platform two steps high at the end of the chamber.
export const caveFloor=(x,z)=>CAVE.floor+CAVE.step*smoothstep(-z,47.1,47.9)*smoothstep(2.75-abs(x-CAVE.x),0,.35);
// Where a round body may stand: on open ground, over the creek (the robot
// floats), into the wood as far as WOOD metres, up to the bank that closes the
// valley, and in the cave. Trunks and boulders stop it (forestObstacles).
export const WOOD=9.2;
export function walkable(x,z,radius=.65){
 const open=openGround(x,z),shore=shoreDistance(x,z);
 if(open>=radius*.95||onStones(x,z))return true;
 if(z>CREEK.end+.4&&shore<=-.25)return true;
 // Beside the falls the cliff begins.
 const ring=hypot((x-POOL.x)/1.12,z-POOL.z),cliff=z<-36&&ring>5.5-radius;
 if(z>CREEK.end+.4&&!cliff&&min(-open,shore+1.2)<=WOOD-radius)return true;
 return z<-41.6&&z>CAVE.back+radius*.9&&abs(x-CAVE.x)<=max(z>CAVE.mouth-.6?1.55:0,caveWidth(z))-radius*.9;
}

// Flat-topped stones across the creek, at an even stride along the trail.
export const STONES=(()=>{
 const random=randomFrom(431),list=[];
 for(let i=0;i<6;i++){const z=-18.35-i*.72,x=trailX(z)+(random()-.5)*.35;list.push({x,z,y:creekLevel(z)+.13+random()*.03,size:.5+random()*.12,turn:random()*6});}
 return list;
})();
const relief=(x,z)=>-.02+.07*sin(x*.45+z*.3)+.06*cos(z*.55-x*.28)+.035*sin(x*1.3-z*.9);
// The ground itself, carved by the creek. `pebbles` lumps up the bed.
export function groundHeight(x,z){
 const shore=shoreDistance(x,z),out=-openGround(x,z),level=creekLevel(z);
 let y=1.0*smoothstep(-z,8,34)+relief(x,z);
 // The valley's sides: gentle by the path, steep farther out.
 const away=max(0,min(out,shore+1.2,laneDistance(x,z)+1));
 y+=.35*smoothstep(away,.2,2.6)+3.4*smoothstep(away,2,15)+(away>1?.3*sin(x*.6)*sin(z*.5)*smoothstep(away,1,5):0);
 // Far in among the trees the valley ends at a bank of rock.
 y+=4.6*smoothstep(away,9.6,12.2);
 // The escarpment the water falls from, a half circle around the pool.
 const ring=hypot((x-POOL.x)/1.12,z-POOL.z);
 y+=(FALLS.height-.1)*smoothstep(ring,5.7,7.3)*smoothstep(-z+.22*abs(x-POOL.x),39.2,41.6);
 if(shore<1.6){
  const deep=z<-33.5?.75:.34,bank=smoothstep(shore,-.55,1.05);
  const bed=level-deep*smoothstep(-shore,-.25,.9)-.05+.05*sin(x*2.7+z*1.1)*sin(z*2.3);
  y=lerp(min(bed,level-.09-.12*smoothstep(-shore,0,.3)),max(y,level+.1*smoothstep(shore,.2,1)),bank);
 }
 return y;
}
// In the shallows feet go along the bottom; from FLOAT[0] metres of water on it
// starts to carry the robot, and past FLOAT[1] it does, HOVER over the surface.
export const FLOAT=[.14,.32];
export const afloat=(bed,level,hover)=>bed+max(0,level+hover-bed)*smoothstep(level-bed,...FLOAT);
// Where feet go: the ground, the tops of the stepping stones, the bottom of the
// creek or, where it is deep, the water, and the floor of the cave.
export const HOVER=.04;
export function walkHeight(x,z){
 const level=creekLevel(z);
 if(z<-42.6&&abs(x-CAVE.x)<7)return lerp(level+HOVER,caveFloor(x,z),smoothstep(-z,42.8,43.8));
 const y=dryHeight(x,z);return shoreDistance(x,z)>.75?y:afloat(y,level,HOVER);
}
export const waterDepth=(x,z)=>z<-42.9||shoreDistance(x,z)>.75?0:max(0,creekLevel(z)-(z<-42.6?groundHeight(x,z):dryHeight(x,z)));
// The rock over the cave.
export const headroom=(x,z)=>z<-43.1&&abs(x-CAVE.x)<7?CAVE.floor+caveHeight(z)-.25:Infinity;
// How high up a boulder feet find a hold (its model is a lumpy ball).
// A boulder is a dome: three rounds, one on the other, each as high as the
// model is there on average. The feet then go by its own triangles.
const DOME={'rock-1':[.26,.52,.74],'rock-2':[.3,.46,.53],'rock-3':[.34,.58,.77]};
export const boulder=(p,wide)=>DOME[p.kind].map((top,i)=>({x:p.x,z:p.z,radius:p.size*wide*[1,.74,.46][i],low:true,top:p.y+p.size*top}));
function dryHeight(x,z){
 const y=groundHeight(x,z);if(!onStones(x,z)&&!(z>CROSSING.from-.6&&z<CROSSING.to+.6))return y;
 const deck=creekLevel(z)+.14,over=smoothstep(1.6-trailDistance(x,z),0,.5)*smoothstep(1.1-shoreDistance(x,z),0,.8);
 return max(y,lerp(y,deck,over));
}

export const SHELTER={x:-3.7,z:-6.1,yaw:.5,radius:1.5};
export const CAMPFIRE={x:1.6,z:-2.9};
export const STUMP_AT=STUMP;
const range=(x,z,lift)=>{const p=turned(x,z);return {...p,y:groundHeight(p.x,p.z)+lift};};
export const ARCHERY={
 stand:LANE.stand,aim:LANE.aim,stump:STUMP,
 bushes:[[-5.7,-4.3,1.05],[-3.3,-4.9,.95],[-.9,-4.1,.85],[-6.2,-6.9,1.1],[-.6,-6.9,.95]].map(([x,z,size])=>{const p=turned(x,z);return [p.x,p.z,size];}),
 pop:[range(-5.75,-4.95,1.65),range(-3.3,-5.55,1.6),range(-.95,-4.7,1.5),range(-6.25,-7.6,1.7),range(-.6,-7.55,1.6),range(-3.7,-9.1,2.2)],
 move:[{a:range(-5.4,-9,2.2),b:range(-.9,-9.35,2.2)},{a:range(-5.6,-5.1,1.65),b:range(-3.4,-5.6,1.6)}],
 peek:[{tree:range(-4.9,-3.1,0),y:1.35},{tree:range(-2.7,-7.3,0),y:1.4}],
};

// How much earth, pebbles, grass and rock covers a spot; the rest is leaf
// litter. `up` is how level the ground is (1 flat). The camp is bare, trodden
// earth; grass keeps to patches in the rest of the clearing, to the edges and
// to the banks, and the blades (forest-grass.js) stand exactly where this says
// the ground is green.
const campDistance=(x,z)=>{const ax=SHELTER.x,az=SHELTER.z,bx=CAMPFIRE.x-ax,bz=CAMPFIRE.z-az,t=clamp(((x-ax)*bx+(z-az)*bz)/(bx*bx+bz*bz),0,1);return hypot(x-ax-bx*t,z-az-bz*t);};
export function soilAt(x,z,up=1){
 const shore=shoreDistance(x,z),trail=trailDistance(x,z),open=openGround(x,z),n=.5+.5*sin(x*1.9+sin(z*1.3)*2)*cos(z*1.7-x*.6);
 const pebbles=smoothstep(shore,.55+.35*n,.02),mouth=z<-42.4&&z>-46.2&&abs(x-CAVE.x)<2.6?1:0,rock=max(mouth,smoothstep(up,.8,.6),smoothstep(hypot((x-FALLS.x)/1.6,(z-FALLS.z+3)/2.4),1.3,.8))*(1-pebbles);
 // Broad, wandering patches; the camp's rim follows them too.
 const patch=.5+.5*sin(x*.62+1.9*sin(z*.41+.6))*cos(z*.55-x*.21+1.1*sin(x*.33)),camp=campDistance(x,z)+1.5*(patch-.5)+.5*(n-.5);
 const worn=max(smoothstep(trail,1.15,.3)*.9*(z<-3?1:0),smoothstep(camp,3.3,1.5)*.92,smoothstep(hypot(x-STUMP.x,z-STUMP.z)+.6*n,1.7,.8)*.6);
 const bare=1-pebbles-rock,earth=clamp(worn*(.72+.42*n),0,1)*bare;
 const lawn=smoothstep(patch+.35*smoothstep(open,2.2,.4),.42,.62)*smoothstep(open,-2.6,-.4)*smoothstep(camp,2.6,3.9);
 // Far out among the bushes the ground is green too, so no bare hill shows.
 const green=max(lawn,smoothstep(-open,4,9),smoothstep(shore,2.6,.6)*smoothstep(n,.15,.5));
 return [earth,pebbles,green*(bare-earth),rock];
}

// Everything that grows or lies on the ground. `kind` is the model's name in
// forest.glb; `far` thins the wood where it can only be seen through fog.
export const plantForest=()=>{const steps=plantSteps();for(;;){const step=steps.next();if(step.done)return step.value;}};
// The same, put down now and then so that the page can draw (in-slices.js).
export function* plantSteps(){
 const random=randomFrom(90217),items=[],cells=new Map();
 const near=(x,z,r,group)=>{for(let i=Math.floor((x-r)/2);i<=Math.floor((x+r)/2);i++)for(let j=Math.floor((z-r)/2);j<=Math.floor((z+r)/2);j++)for(const p of cells.get(`${group}:${i}:${j}`)||[])if(hypot(p.x-x,p.z-z)<r)return true;return false;};
 const keep=(p,group)=>{const key=`${group}:${Math.floor(p.x/2)}:${Math.floor(p.z/2)}`;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(p);};
 function put(kind,x,z,{size=1,group=kind,turn=random()*PI*2,sink=0,lean=0,shade=.85+random()*.3}={}){const p={kind,x,z,y:groundHeight(x,z)-sink,size,turn,lean,shade};items.push(p);keep(p,group);return p;}
 const steep=(x,z)=>hypot(groundHeight(x+.4,z)-groundHeight(x-.4,z),groundHeight(x,z+.4)-groundHeight(x,z-.4))/.8;
 // A jittered walk over the map; `fits` gets how far outside the open ground
 // a spot is, how far from the water, and may refuse it.
 function* scatter(kind,step,reach,fits){
  for(let z=-54;z<26;z+=step){yield;for(let x=-24;x<28;x+=step){
   const px=x+random()*step,pz=z+random()*step,out=-openGround(px,pz),shore=shoreDistance(px,pz),lane=laneDistance(px,pz);
   const roll=random();if(out>reach||shore<.1||lane<0)continue;
   const options=fits(px,pz,out,shore,roll,lane);if(!options)continue;
   if(options.space&&near(px,pz,options.space,options.group||kind))continue;
   put(typeof options.kind==='string'?options.kind:kind,px,pz,options);
  }}
 }
 const hut=(x,z)=>hypot(x-SHELTER.x,z-SHELTER.z),cliff=(x,z)=>hypot((x-POOL.x)/1.12,z-POOL.z)<8.6&&z<-38;
 // Trees that frame the views, placed by hand.
 for(const [kind,x,z,size,turn] of [
  ['fig',-7.4,-7.9,1.12,.4],['fig',6.9,-11.2,1,2.6],['jequitiba',-1.9,-10.2,1.05,1],['jucara',2.9,-9,1,0],['jucara',-5.9,-9.6,1.1,2],['jucara',3.1,-7.7,.85,4],
  ['treefern',7.7,-5.2,1.05,1],['treefern',-.6,-9,.9,3],['cecropia',8.8,-8.6,1,.5],['jequitiba',8.9,-1.6,1,3],['fig',-9.2,8,1,5],['jequitiba',7.4,8.9,1.05,2],
  ['treefern',4.9,-16.2,1,2],['jucara',-3.4,-14.6,1,1],['fig',-5.4,-19.4,1.1,3.4],['treefern',2.6,-20.6,1.05,5],['jequitiba',4.4,-25.4,1.1,.2],['jucara',-4.6,-25.6,1,2.2],
  ['treefern',7.2,-28.4,1,1.5],['fig',9.4,-33.4,1.1,4.2],['treefern',-2.6,-34.2,1.1,.3],['treefern',8.4,-37,.95,2],['jucara',-4,-37.6,1.05,1.2],
 ])put(kind,x,z,{size,turn,group:'tree',sink:.05});
 // Peeking targets hide behind these two trunks.
 for(const {tree} of ARCHERY.peek)put('jequitiba',tree.x,tree.z,{size:.72,group:'tree',sink:.05,turn:1});
 yield* scatter('jequitiba',2.1,18,(x,z,out,shore,roll,lane)=>{
  if(out<1.7||shore<1.3||lane<.9||hut(x,z)<3.2||cliff(x,z)||roll>.95)return null;
  const pick=random(),deep=out>9;if(steep(x,z)>1.1)return null;
  return {kind:deep?(pick<.6?'jequitiba':'fig'):pick<.38?'jequitiba':pick<.6?'fig':pick<.86?'jucara':'cecropia',size:.82+random()*.42,space:pick>.6&&!deep?1.8:2.6,group:'tree',lean:(random()-.5)*.1,sink:.06};
 });
 yield* scatter('treefern',2.6,9,(x,z,out,shore,roll,lane)=>out<1||shore<.7||lane<.6||hut(x,z)<2.8||cliff(x,z)||roll>.5?null:{size:.65+random()*.5,space:1.5,group:'tree',lean:(random()-.5)*.2,sink:.05});
 // The understory closes the view between the trunks.
 yield* scatter('shrub',1.05,15,(x,z,out,shore,roll,lane)=>{
  if(out<.55||shore<.45||lane<.25||hut(x,z)<2.4||cliff(x,z)||roll>(out<6?.9:.62))return null;const pick=random();
  // Far out the tall ones stand in for the leaves that hide the horizon.
  const tall=out>7?.4:.62;
  return {kind:pick<tall?'shrub':pick<.84?'shrub-tall':'philodendron',size:(.8+random()*.65)*(out<1.5?.72:out>7?1.5:out>5?1.25:1),space:.72,group:'low'};
 });
 yield* scatter('heliconia',1.3,7,(x,z,out,shore,roll,lane)=>out<.5||lane<.4||hut(x,z)<2.4||cliff(x,z)||roll>(shore<3?.6:.24)||shore<.35?null:{size:.75+random()*.5,space:.9,group:'low'});
 yield* scatter('fern',.82,10,(x,z,out,shore,roll,lane)=>out<-.25&&!(shore<.9&&shore>.3)||hypot(x-CAMPFIRE.x,z-CAMPFIRE.z)<1.6||hut(x,z)<2.1||shore<.25||cliff(x,z)||trailDistance(x,z)<1.15&&z<-5&&z>-34||roll>(out<2.5?.62:.3)?null:{size:.55+random()*.6,space:.5});
 yield* scatter('bromeliad',1.7,4,(x,z,out,shore,roll,lane)=>out<.1||lane<.3||shore<.4||hut(x,z)<2.2||cliff(x,z)||roll>.3?null:{size:.6+random()*.5,space:.8,group:'low'});
 // Rocks: a rocky bed, banks lined with stones and boulders at the falls.
 const rock=(x,z,size,sink=.32)=>put(`rock-${1+Math.floor(random()*3)}`,x,z,{size,sink:size*sink,group:'rock'});
 for(let z=20;z>-42;z-=.36){
  yield;
  const c=creekAt(z);if(c.width<=0)continue;
  for(const side of [-1,1]){
   const s=slope(creekX,z),edge=c.width+(random()-.35)*.75,x=c.center+side*edge*sqrt(1+s*s);let size=.13+random()**2.4*.62;
   // Beside the trail only stones the robot steps past.
   if(trailDistance(x,z)<1.9&&z<-6)size=min(size,.4);
   if(onStones(x,z)||size>.3&&near(x,z,size*1.2,'rock'))continue;rock(x,z,size);
   if(random()<.4){const x2=c.center+side*(c.width+.5+random()*.7);if(!onStones(x2,z)&&trailDistance(x2,z)>.9)rock(x2,z,.1+random()*.2);}
  }
  // In the current, more of them where it runs down.
  if(z<8&&z>-33&&random()<.16+.75*creekRapid(z)){const x=c.center+(random()-.5)*1.7*c.width;if(!onStones(x,z)&&!near(x,z,.5,'rock'))rock(x,z,.2+random()*.3,.25);}
 }
 for(const [x,z,size] of [[-2.3,-39.6,1.3],[-1.6,-36,.95],[6.9,-39.2,1.25],[6.4,-36.6,.8],[-.2,-41.5,.9],[4.6,-41.6,1],[2.9,-33,.6],[.1,-34.2,.75],[.6,-40.9,.5],[3.9,-40.7,.55],[7.6,-12.8,.9],[5.9,-14.6,.7],[-1.1,-27.6,.8],[1.2,-28.6,.6],[-3.9,-20.4,1],[3.1,-18.6,.7]])rock(x,z,size,.3);
 // A few stones in the trail and flat ones for the crossing.
 for(let i=0;i<46;i++){const z=-6.5-random()*27,x=trailX(z)+(random()-.5)*2.6;if(shoreDistance(x,z)>.15&&!onStones(x,z))put('rock-2',x,z,{size:.09+random()*.13,sink:.05,group:'rock'});}
 for(const s of STONES)items.push({kind:'stone-step',x:s.x,z:s.z,y:s.y,size:s.size,turn:s.turn,lean:0,shade:1});
 for(const [x,z,size,turn] of [[-6.6,4.2,1,.5],[6.1,-11.7,1.1,1.9],[-3.1,-22.3,1,.2],[8.1,-30.9,1,2.4]])put('log',x,z,{size,turn,sink:.02,group:'log'});
 // Downstream, where the map ends, boulders and a fallen trunk close the creek.
 for(const [x,dz,size] of [[-1.5,0,1.5],[.2,.5,1.7],[1.8,.1,1.45],[3.1,.9,1.2],[-2.9,.8,1.2]])rock(creekX(19.4)+x,19.4+dz,size,.25);
 put('log',creekX(18.9),18.9,{size:1.25,turn:1.35,sink:-.55,group:'log'});
 return items;
}

// What the robot walks around: trunks, boulders, the camp and the hut.
export function forestObstacles(items,{range=false}={}){
 const solid={fig:.62,jequitiba:.45,jucara:.16,cecropia:.2,treefern:.24},list=[];
 for(const p of items){
  if(solid[p.kind]&&openGround(p.x,p.z)>-WOOD-2)list.push({x:p.x,z:p.z,radius:solid[p.kind]*p.size});
  // Floating, it passes over the stones that barely break the water.
  const wet=shoreDistance(p.x,p.z)<1.2;if(p.kind.startsWith('rock')&&p.size>(wet?.62:.42))list.push(...boulder(p,.8));
  if(p.kind==='log')list.push({x:p.x,z:p.z,radius:.7,low:true,top:p.y+.6*p.size});
 }
 list.push({x:STUMP.x,z:STUMP.z,radius:.42,low:true,top:groundHeight(STUMP.x,STUMP.z)+.62},{x:CAMPFIRE.x,z:CAMPFIRE.z,radius:.85,low:true},{x:SHELTER.x,z:SHELTER.z,radius:SHELTER.radius},...RUIN);
 // The archery's cover, only while the game is part of the scene.
 if(range)for(const [x,z,size] of ARCHERY.bushes)list.push({x,z,radius:size*.75});
 return list;
}
// The temple's columns, altar and fallen lintel (forest_ruins.py).
export const RUIN=[[-1.62,-48.35,.34],[1.62,-48.35,.34],[-1.62,-49.95,.34],[1.62,-49.95,.34],[0,-49.75,.62],[2.55,-46.9,.55]].map(([x,z,radius])=>({x:CAVE.x+x,z,radius,low:true}));
export const BOUNDS={minX:-22,maxX:24,minZ:-52,maxZ:18};
// The space the camera may use around a visitor at (x, z): never behind the
// cliff, but into the cave with them, drawing closer as they walk in.
export function cameraRoom(x,z){
 const inside=smoothstep(-z,45.2,47.2),gate=max(inside,abs(x-CAVE.x)<1.3?smoothstep(-z,41,43.4):0);
 return {minX:lerp(max(BOUNDS.minX-2,x-11),CAVE.x-2.1,inside),maxX:lerp(min(BOUNDS.maxX+2,x+11),CAVE.x+2.1,inside),minZ:lerp(min(-39.5,z-1.6),CAVE.back+.5,gate),maxZ:lerp(min(BOUNDS.maxZ+3,z+11),-44.5,inside),ceiling:inside>0?lerp(9,CAVE.floor+3.2,inside):undefined};
}
// The baked light on the ground (tools/blender/build_forest.py): the piece of
// the map it covers and its size in pixels.
export const LIGHT_MAP={minX:-24,minZ:-54,width:50,depth:78,pixelsX:1024,pixelsZ:1600};
