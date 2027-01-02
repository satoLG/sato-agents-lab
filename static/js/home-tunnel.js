import {TUNNEL,cameraBlock,cameraRoom,headroom,intoTunnel,walkHeight,walkable} from './seaside-layout.js';
import {HALL,PASSAGE} from './santuario.js';
import {createPassage} from './home-passage.js';

// The way into the mountain (ADR 0062): the doors at the end of the road, the
// hall behind them (santuario.js) and the black passage at its far end. It
// joins the hall to what the house says about its ground, so that the robot,
// the camera and whatever is thrown in there go by one map.
// Lengths in the layout's metres; `into` is how far inside the hill.
const {abs,sin,cos,hypot,min,max,PI}=Math;
export const DOOR_SECONDS=2;
const smooth=(a,b,v)=>{const k=min(1,max(0,(v-a)/(b-a)));return k*k*(3-2*k);};
const onTunnel=(across,into)=>({x:TUNNEL.x+across*cos(TUNNEL.yaw)+into*sin(TUNNEL.yaw),z:TUNNEL.z-across*sin(TUNNEL.yaw)+into*cos(TUNNEL.yaw)});
const rail=(a,b,c,d,half=.1)=>{const p=onTunnel(a,b),q=onTunnel(c,d);return {ax:p.x,az:p.z,bx:q.x,bz:q.z,half};};

export function createTunnel(sanctuary,{move=()=>{},drop=()=>{}}={}){
 let goal=0,open=0,stage=null,robot={x:0,z:0,playing:false};
 const mouth={...onTunnel(0,HALL.z1),yaw:TUNNEL.yaw+PI,half:PASSAGE.half,top:PASSAGE.top};mouth.y=sanctuary.groundHeight(onTunnel(0,HALL.z1+.2).x,onTunnel(0,HALL.z1+.2).z);
 const passage=createPassage({at:mouth,to:'overlook',enter(on){if(on)drop();}});
 const within=(across,into)=>into>TUNNEL.shut-.45&&into<HALL.z1+HALL.deep+1&&abs(across)<HALL.half+1.4;
 // While it closes it is already shut; it lets one through once well open.
 const shut=()=>!goal||open<.8;
 const {half,z0,z1}=HALL,w=TUNNEL.half;
 const obstacles=[
  {...rail(-w,TUNNEL.shut,w,TUNNEL.shut),low:true,shut},
  // Both leaves, folded back into the hall.
  ...[-1,1].map(s=>({...rail(s*(w+.1),TUNNEL.shut+.1,s*(w+.5),TUNNEL.shut+2.4,.08),low:true})),
  // Its walls, and the mouth of the black, which only opens for who said yes.
  ...[-1,1].flatMap(s=>[rail(s*(half+.1),z0,s*(half+.1),z1),rail(s*(w+.1),z0-.1,s*half,z0-.1),rail(s*(HALL.mouth+.1),z1+.1,s*half,z1+.1)]),
  {...rail(-HALL.mouth,z1+.1,HALL.mouth,z1+.1),shut:()=>!passage.open},
  ...sanctuary.colliders,
 ];
 // The two steps before the passage are walked up as a slope.
 const floor=(x,z)=>{
  const [across,into]=intoTunnel(x,z);if(into<=TUNNEL.shut||into>HALL.z1+HALL.deep||abs(across)>HALL.half)return walkHeight(x,z);
  let sum=0;for(const k of [-.24,-.12,0,.12,.24]){const p=onTunnel(across,min(HALL.z1+HALL.deep-.1,max(TUNNEL.shut+.05,into+k)));sum+=sanctuary.groundHeight(p.x,p.z)??TUNNEL.y;}return sum/5;
 };
 const robotOut=()=>intoTunnel(robot.x,robot.z)[1]<=TUNNEL.shut;
 // Whether a spot of the hall is air, for the line between the robot and the lens.
 const air=(x,y,z)=>{
  const [across,into]=intoTunnel(x,z),by=.22;if(into<-.4)return true;if(shut()&&into>TUNNEL.shut-.3&&robotOut())return false;
  if(into<z0+by)return abs(across)<w-by&&y<sanctuary.ceiling(x,z)-by;
  return (into<z1-.1?abs(across)<half-by:abs(across)<HALL.mouth-.1)&&into<z1+HALL.deep-.1&&y<sanctuary.ceiling(x,z)-by;
 };
 const inside=(x,z)=>{const [across,into]=intoTunnel(x,z);return into>TUNNEL.shut&&within(across,into);};
 // Closer to the black than to the last candle nothing lights the robot.
 const gloom=(x,z)=>{const [across,into]=intoTunnel(x,z);return within(across,into)?max(.8*smooth(.8,5,into),smooth(z1-.5,z1+1.6,into)):0;};
 return {
  obstacles,passage,inside,gloom,
  walkable(x,z,r=.45){const [across,into]=intoTunnel(x,z);if(!within(across,into))return walkable(x,z,r);if(into<=TUNNEL.shut)return abs(across)<w-r&&(into<TUNNEL.shut-r||!shut());return sanctuary.walkable(x,z,r)&&(passage.open||into<z1-r);},
  floor,headroom:(x,z)=>inside(x,z)?sanctuary.ceiling(x,z):headroom(x,z),
  room(x,z){
   const [across,into]=intoTunnel(x,z);if(!within(across,into))return cameraRoom(x,z);
   // Its walls stand askew to the map: `block` is what measures them.
   return {minX:x-14,maxX:x+14,minZ:z-14,maxZ:z+14,closed:true};
  },
  block(from,to){
   // From before the doors too: the lens may be left behind in there.
   const [across,into]=intoTunnel(from.x,from.z);if(!inside(from.x,from.z)&&(abs(across)>w-.25||into<-4||into>TUNNEL.shut+.1))return cameraBlock(from,to);
   const n=28;for(let i=1;i<=n;i++){const k=i/n;if(!air(from.x+(to.x-from.x)*k,from.y+(to.y-from.y)*k,from.z+(to.z-from.z)*k))return (i-1)/n;}return 1;
  },
  get open(){return open;},get opening(){return !!goal;},
  meet(value){stage=value;passage.meet(value);},
  play(next){robot=next;passage.step(next);},
  reach(){const [across,into]=intoTunnel(robot.x,robot.z);return passage.reach()||(robot.playing&&abs(across)<w+.3&&into>-1.5&&into<=(goal?TUNNEL.shut-.6:TUNNEL.shut)?'tunnel-door':null);},
  isOpen:id=>id==='tunnel-door'&&!!goal,
  interact(id){
   if(id==='passage')return passage.interact(id);if(id!=='tunnel-door')return false;
   goal=goal?0:1;move('door',{open:!!goal,at:{x:TUNNEL.x,z:TUNNEL.z}});if(goal)stage?.load?.('overlook');return true;
  },
  // Who comes back through the black finds it open, as it was left.
  arrived(){goal=open=1;sanctuary.setOpen(1);passage.arrived();},
  // Whatever moves the robot elsewhere leaves nobody shut in.
  step(dt,{x,z}){if(inside(x,z)&&!goal){goal=1;}if(open!==goal){open=goal?min(1,open+dt/DOOR_SECONDS):max(0,open-dt/DOOR_SECONDS);sanctuary.setOpen(open);}},
  hear(x,z){
   if(!inside(x,z))return {};let candle=Infinity;for(const c of sanctuary.lights)candle=min(candle,hypot(c.x-x,c.z-z));
   return {area:'shrine',candle,dark:passage.far(x,z)};
  },
  // The candle that lights the robot: the nearest, or null out there.
  candle(x,z){if(!inside(x,z))return null;let best=null,d=Infinity;for(const c of sanctuary.lights){const far=hypot(c.x-x,c.z-z);if(far<d){d=far;best=c;}}return best;},
 };
}
