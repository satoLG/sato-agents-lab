import {randomFrom} from './forest-layout.js';
import {SUN} from './seaside-layout.js';
import {PASSAGE} from './santuario.js';
import {TREES} from './seaside-trees.js';

// The map of the far side of the passage (ADR 0060), in its own metres: an old
// red wall at the edge of a wood, on top of a rise. In front of it a worn
// pavement, then an earth road that goes down in a bend until barriers close
// it; from there on a town lies far below. The mouth of the passage is at
// (0,0), the wall runs along z 0 and the road leaves towards +z.
// What is drawn is in mirante.js, mirante-pecas.js and mirante-cidade.js.
const {sin,cos,PI,abs,min,max,hypot,sqrt,exp,floor}=Math;
const lerp=(a,b,k)=>a+(b-a)*k,smooth=(a,b,v)=>{const k=min(1,max(0,(v-a)/(b-a)));return k*k*(3-2*k);};
export {SUN};
export const WALL={half:9.4,deep:1.5,high:5.3};
export const ARCH=PASSAGE;
export const BARRIER=30.6,VALLEY=-17;
export const MAP={minX:-32,minZ:-20,width:64,depth:64};
export const LAND={X0:-44,Z0:-28,X1:44,Z1:76};
export const CAR={x:4.9,z:6.1,yaw:-2.35};
export const LANTERN={x:-2.35,z:1.5};
export const roadX=z=>-2.3*smooth(5,15,z)+6.4*smooth(14,33,z)-9*smooth(34,62,z);
// How far a spot is from the middle of the road, which has a side.
export const roadSide=(x,z)=>{const turn=(roadX(z+.1)-roadX(z-.1))/.2;return (x-roadX(z))/sqrt(1+turn*turn);};
const fall=z=>z<6?0:z<11?.022*(z-6)**2:.22*(z-8.5);
const wave=(x,z)=>.5*sin(x*.31+1.3*sin(z*.17))*cos(z*.27-x*.11)+.2*sin(x*.83+z*.6);
export function groundHeight(x,z){
 const near=min(z,46),road=-fall(near),side=x-roadX(near),d=abs(side);
 // Banks: the wood stands higher on the left; on the right the land opens.
 const left=3.4*smooth(2.6,15,-side)+1.4*smooth(15,40,-side),right=lerp(2.2*smooth(3.2,14,side),-2.4*smooth(2.6,13,side),smooth(11,21,z));
 let y=road+(side<0?left:right)+wave(x,z)*smooth(2.4,8,d);
 // The ruts of the road, and the grass between them.
 if(z>5&&z<46)y-=.05*exp(-(((d-.72)/.24)**2))*smooth(5,8,z);
 // Before the wall it is level, and behind it the hill begins at once.
 const court=smooth(8.5,4,z)*smooth(9.5,5.5,abs(x));y=lerp(y,0,court);
 const hill=4.7*smooth(-.35,-1.25,z)*smooth(WALL.half+.2,WALL.half-.6,abs(x))+5.2*smooth(0,-9,z)*smooth(WALL.half-1,WALL.half+1.5,abs(x))+5*smooth(-3,-26,z);y+=hill;
 // The valley, and the mountains that close it.
 const away=smooth(37,70,z+.12*abs(x));y=lerp(y,VALLEY+1.1*sin(x*.05+2)*cos(z*.043)+.0011*max(0,abs(x)-46)**2*smooth(60,95,z),away);
 if(z>150||abs(x)>100){const far=max(smooth(165,300,z),smooth(95,210,abs(x)));y+=far*(34+15*sin(x*.021+1)+9*sin(x*.049+z*.02)+6*sin(z*.05+x*.013));}
 return y;
}
// Weights of earth, pebbles, green and rock; what is left is leaf litter.
export function soilAt(x,z,up=1){
 const d=abs(roadSide(x,z)),torn=.16*sin(x*3.1+2*sin(z*1.7))+.1*sin(z*5.3-x*2.2),out=z>BARRIER+1.2;
 if(out&&d<2.1+torn*.3&&z<66)return [1,0,0,0];
 const steep=smooth(.72,.5,up);
 // Grass in the middle of the road, between the wheels.
 const road=z>4.5?smooth(1.5,1.2,d+torn)*(1-.9*smooth(.36,.2,d+torn*.7)*smooth(6,9,z)):0;
 const court=smooth(5.6,4.4,hypot(x*.82,max(0,z-.4)*.86)+torn*2),wood=smooth(9,15,abs(x+1))*smooth(26,12,z)*.55+.35*smooth(.3,-.2,sin(x*.7+z*.4)+torn)*smooth(20,8,z);
 const earth=max(road,court*.55),green=(1-max(road,court*.62))*(1-wood)*(1-steep);
 return [earth*(1-steep),court*.18,green,steep];
}
const inArch=(x,z,r)=>z>-PASSAGE.deep+r&&abs(x)<PASSAGE.half-min(r,.5);
export const walkable=(x,z,r=.45)=>{
 if(z<r+.05)return inArch(x,z,r);
 if(z>BARRIER-.35-r)return false;
 const side=roadSide(x,z);return z<9?abs(x)<8.2-r:side>-4.6+r&&side<4.4-r;
};
export const walkHeight=(x,z)=>z<.25&&abs(x)<PASSAGE.half+.2?0:groundHeight(x,z);
export const ceiling=(x,z)=>z<.05&&abs(x)<PASSAGE.half?PASSAGE.spring+(PASSAGE.top-PASSAGE.spring)*sqrt(max(0,1-(x/PASSAGE.half)**2)):1e9;

const TRUNK={fig:.5,jequitiba:.44,cecropia:.2,treefern:.16,'shrub-tall':.35,log:.5,'rock-1':.7,'rock-2':.7,'rock-3':.6},WIDE={fig:3.3,jequitiba:2.2,cecropia:1.6};
export function plants(){
 const random=randomFrom(70211),items=[],spread=(kind,x,z,r)=>items.some(p=>hypot(p.x-x,p.z-z)<r+(p.reach||0));
 const put=(kind,x,z,size=1,{turn=random()*PI*2,lean=0,sink=.05,shade=.88+random()*.24,y=null,...more}={})=>{const t=(TRUNK[kind]||.1)*size;items.push({kind,x,z,y:y??min(...[[0,0],[t,0],[-t,0],[0,t],[0,-t]].map(([a,b])=>groundHeight(x+a,z+b)))-sink,size,turn,lean,shade,...more});};
 // What frames the wall and closes the view until the road bends.
 for(const [kind,x,z,size,lean=0] of [
  ['fig',-7.9,4.6,1.02],['jequitiba',-10.8,1.6,1.15],['cecropia',-6.1,8.6,.95,.1],['fig',8.9,3.2,1.1],['jequitiba',11.6,.6,1.2],['cecropia',7.4,9.4,1.05,-.16],['fig',4,14.2,.92],['jequitiba',6.6,16.6,1.05],['fig',-7.4,14.4,1],['jequitiba',-9.5,19.5,1.1],['cecropia',-6.2,18.2,.9],
  ['fig',-6.4,25.5,.95],['jequitiba',-8.2,31,1.1],['fig',5.7,22.6,.72],
  ['jequitiba',-4.6,-4.4,1.05],['fig',1.4,-5.2,1.1],['jequitiba',6.3,-4,.95],['fig',-9.8,-4.2,1.15],['fig',10.6,-5.4,1.05],['cecropia',-1.9,-3.1,.8],
 ])if(size)put(kind,x,z,size,{lean,sink:.1});
 for(const [kind,x,z,size] of [
  ['shrub-tall',-6.6,.95,.85],['shrub',-5,.8,.7],['fern',-3.7,.7,.6],['fern',1.55,.55,.42],['shrub',6.1,.9,.8],['shrub-tall',7.7,1.1,.9],['fern',4.4,.65,.65],['fern',-1.5,.5,.36],['shrub',2.9,.6,.45],
  ['shrub',6.6,7.3,.75],['fern',3.5,7.6,.6],['shrub-tall',6.7,5,.7],['fern',5.9,3.9,.7],['shrub',3.3,4.7,.42],['fern',6.5,8.2,.6],
  ['rock-1',-4.4,4.3,.42],['rock-3',-5.1,5.2,.5],['rock-2',2.6,10.4,.4],['rock-1',-4.9,12.6,.5],['rock-3',-2.3,22.5,.55],['rock-2',5.6,25.5,.5],['log',-6.3,10.9,.7],
  ['shrub-tall',4.9,21.2,1.25],['shrub-tall',4.2,18.9,1],['shrub',.9,16.4,.75],['shrub',2.2,18.8,.7],['fern',-.2,14.4,.6],
 ])put(kind,x,z,size);
 // The wood took the car: on its roof, through its engine, out of its boot.
 {const c=cos(CAR.yaw),s=sin(CAR.yaw),on=(kind,x,y,z,size,more)=>put(kind,CAR.x+x*c+z*s,CAR.z-x*s+z*c,size,{y:groundHeight(CAR.x,CAR.z)+y,sink:0,...more});
  on('climber',-.3,1.36,-.62,.6);on('climber',.32,.84,1.1,.45);on('posy',-.34,.84,.92,1.4);on('posy',.1,1.42,-.2,1.3);on('climber',-.42,.8,-1.4,.46);on('posy',.58,.66,-1.28,1.3);on('cecropia',-.12,.52,1.08,.36,{lean:.14});}
 const clear=(x,z,r)=>abs(roadSide(x,z))>r+1.9&&(z>1.2||abs(x)>WALL.half+r)&&hypot(x*.8,z-1)>r+4.4&&hypot(x-CAR.x,z-CAR.z)>r+1.9;
 // The wood itself: thick behind and on the left, open to the right below.
 const wanted=(x,z)=>z<12?.95:x<roadX(z)?lerp(.95,.45,smooth(20,46,z)):lerp(.85,.05,smooth(13,24,z));
 for(let k=0;k<900;k++){const x=-40+80*random(),z=-22+64*random(),pick=random(),kind=pick<.42?'fig':pick<.8?'jequitiba':'cecropia',size=.85+.5*random();if(random()>wanted(x,z)||z>26&&abs(x-roadX(min(z,33)))<9||z<-.5&&abs(x)<WALL.half+1&&z>-3||!clear(x,z,2.1)||spread(kind,x,z,3.3+1.6*random())||z>44)continue;put(kind,x,z,size,{sink:.1});items.at(-1).reach=.6;}
 for(let k=0;k<1500;k++){const x=-24+48*random(),z=-9+52*random(),pick=random(),kind=pick<.34?'shrub':pick<.5?'shrub-tall':pick<.84?'fern':pick<.9?'treefern':pick<.95?'rock-2':'rock-3',size=(kind.startsWith('rock')?.35:.6)+.45*random();if(random()>wanted(x,z)*.62||z<-.2&&abs(x)<WALL.half+1&&z>-1.9||!clear(x,z,.75*size)||spread(kind,x,z,.9+.9*random()))continue;put(kind,x,z,size);}
 return items;
}
export const obstacles=items=>items.filter(p=>TRUNK[p.kind]&&(p.size>.5||p.kind.startsWith('rock'))&&walkable(p.x,p.z,-1.4)).map(p=>({x:p.x,z:p.z,radius:TRUNK[p.kind]*p.size,...p.kind.startsWith('rock')?{top:p.y+.75*p.size}:p.kind==='shrub-tall'?{low:true,top:p.y+.9*p.size}:{}}));

// How the light falls through the trees: worked out here from the same masses
// the trees are drawn with, instead of a picture to download. For the map of
// forest-materials.js: r the sun, g the sky, b the sun above the undergrowth.
export const LIGHT=224;
export function* lightSteps(items,size=LIGHT){
 const sun=new Float32Array(size*size).fill(1),high=new Float32Array(size*size).fill(1),sky=new Float32Array(size*size).fill(1),cell=MAP.width/size,sx=SUN[0]/SUN[1],sz=SUN[2]/SUN[1];
 const splat=(x,z,rx,rz,turn,each)=>{const r=max(rx,rz),c=cos(turn),s=sin(turn);for(let j=max(0,floor((z-r-MAP.minZ)/cell));j<=min(size-1,(z+r-MAP.minZ)/cell);j++)for(let i=max(0,floor((x-r-MAP.minX)/cell));i<=min(size-1,(x+r-MAP.minX)/cell);i++){const px=MAP.minX+(i+.5)*cell-x,pz=MAP.minZ+(j+.5)*cell-z,q=hypot((px*c+pz*s)/rx,(pz*c-px*s)/rz);if(q<1)each(j*size+i,q,px+x,pz+z);}};
 const lean=Math.atan2(sz,sx);let n=0;
 for(const p of items){
  const masses=TREES[p.kind]?.masses;if(!masses)continue;const tall=TRUNK[p.kind]&&p.kind!=='shrub-tall',c=cos(p.turn),s=sin(p.turn);
  for(const [mx,my,mz,wide,tallness] of masses){
   const x=p.x+(mx*c+mz*s)*p.size,z=p.z+(mz*c-mx*s)*p.size,h=max(0,p.y+my*p.size-groundHeight(p.x,p.z)),r=wide*p.size*1.12,long=r+.55*tallness*p.size*hypot(sx,sz);
   splat(x-sx*h,z-sz*h,long,r,lean,(k,q,wx,wz)=>{
    // Ragged at the edge, with spots of sun that get through.
    const leaf=.5+.5*sin(wx*3.7+2.1*sin(wz*2.9+p.x))*sin(wz*4.3+1.7*sin(wx*3.1)),hole=tall?smooth(.66,.9,leaf)*.62:0,through=1-smooth(1,.72,q+.22*(leaf-.5))*(1-hole)*(tall?.86:.6);
    sun[k]=min(sun[k],max(.1,sun[k]*.55+.45*through)*through);if(tall)high[k]=min(high[k],max(.1,high[k]*.55+.45*through)*through);});
   splat(x,z,r*1.5,r*1.5,0,(k,q)=>{sky[k]*=1-(tall?.3:.16)*(1-q*q);});
  }
  if(++n%12===0)yield;
 }
 // The wall keeps half the sky from its foot, and all of the sun from the passage.
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){const x=MAP.minX+(i+.5)*cell,z=MAP.minZ+(j+.5)*cell;if(abs(x)<WALL.half&&z>-1)sky[j*size+i]*=lerp(.6,1,smooth(0,2.6,z));if(abs(x)<PASSAGE.half+.2&&z<.1)sun[j*size+i]=high[j*size+i]=sky[j*size+i]=0;}
 const at=(list,x,z)=>{const u=min(size-1.001,max(0,(x-MAP.minX)/cell-.5)),v=min(size-1.001,max(0,(z-MAP.minZ)/cell-.5)),i=floor(u),j=floor(v),a=u-i,b=v-j,k=j*size+i;return lerp(lerp(list[k],list[k+1],a),lerp(list[k+size],list[k+size+1],a),b);};
 return {size,sun,high,sky,
  // For what stands up: the sun and the sky at a height above the ground.
  light(x,y,z){const h=max(0,y-max(walkHeight(x,max(z,.3)),-50));return {sun:at(h>.8?high:sun,x-sx*h,z-sz*h),sky:at(sky,x,z)+(1-at(sky,x,z))*smooth(1,6,h)};}};
}
