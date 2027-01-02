// From one side of the black passage to the other (ADR 0062): the robot walks
// in and everything goes dark; the place is changed while nothing can be seen;
// and the dark turns out to be the mouth of the passage on the other side, which
// the camera leaves behind while the robot comes out of it.
//
//  cross({from,to,pass})  from {x,y,z,yaw}: the mouth it goes into and the way
//                         out of it, in the world's metres, with its size
//  step(dt)               each frame, before the robot moves
// The scene gives it: load(kind) -> the set or an error, change(kind, place),
// film({eye,at}|null), steer({x,z}|null), rest(bool), robot() and dark.
export const CROSSING={in:1.9,wait:25,hold:.35,out:3.1,pace:.5,stand:4.4};
const {sin,cos,min,max,hypot,tan,atan2,PI}=Math;
const smooth=k=>{k=min(1,max(0,k));return k*k*k*(k*(6*k-15)+10);};
// From before a mouth: `out` metres along the way out of it, `side` beside it.
export const before=(mouth,out,side=0)=>({x:mouth.x+sin(mouth.yaw)*out+cos(mouth.yaw)*side,z:mouth.z+cos(mouth.yaw)*out-sin(mouth.yaw)*side});
// How far the lens may be for the black alone to fill the picture, and how far
// back it ends: about as far from the robot as the playable camera will be.
export const framing=(aspect,fov,{half,top})=>{const t=tan(fov*PI/360);return {near:max(.5,min(half*.72/(t*aspect),top*.4/t)),far:CROSSING.stand+9.2};};

export function createCrossing({dark,load,change,film,steer,rest,robot,lens,move,reduced=()=>false}){
 let now=null,time=0,done=Promise.resolve();const waits=new Set();
 // Waits by the scene's own clock, so a page put away in between just stops.
 const until=(test,limit=60)=>new Promise(ready=>waits.add({test,ready,limit:time+limit}));
 const after=seconds=>{const at=time+seconds;return until(()=>time>=at,seconds+1);};
 const walk=(spot,pace=CROSSING.pace)=>{now.goal={x:spot.x,z:spot.z,pace};const going=now.goal;return until(()=>!now||now.goal!==going,7);};
 const go=()=>{
  if(!now?.goal)return;const {x,z}=robot(),dx=now.goal.x-x,dz=now.goal.z-z,d=hypot(dx,dz);
  if(d<.16){now.goal=null;steer({x:0,z:0});return;}steer({x:dx/d*now.goal.pace,z:dz/d*now.goal.pace});
 };
 async function leave(mouth){
  const {near,far}=framing(...lens(),mouth),deep=before(mouth,-3.4),stand=before(mouth,CROSSING.stand);
  // The black fills the lens: taking the sheet away shows no difference.
  const y=mouth.y+min(mouth.top*.5,near*tan(lens()[1]*PI/360)+.4),shot=k=>{const e=before(mouth,near+(far-near)*k,.9*k),r=robot(),on=smooth((k-.03)/.6),to=(a,b)=>a+(b-a)*on;
   // It soon follows the robot, and ends as the playable camera begins.
   return {eye:{x:e.x,y:y+1.5*k,z:e.z},at:{x:to(mouth.x,r.x),y:to(y,mouth.y+1.15),z:to(mouth.z,r.z)}};};
  if(reduced()){change(now.to,{...stand,y:mouth.y,yaw:mouth.yaw});move('passage',{phase:'arrive'});film(shot(1));await after(.1);dark.set(0);return;}
  change(now.to,{...deep,y:mouth.y,yaw:mouth.yaw});film(shot(0));await after(CROSSING.hold);
  move('passage',{phase:'arrive'});dark.to(0,.5);const at=time+.3;walk(stand,.38);
  await until(()=>{const k=(time-at)/CROSSING.out;film(shot(smooth(k)));return k>=1;},CROSSING.out+2);
  now.goal=null;steer({x:0,z:0});
 }
 return {
  get active(){return !!now;},
  // Once whatever is under way is over.
  over:()=>done,
  step(dt){time+=dt;for(const w of [...waits])if(w.test()||time>w.limit){waits.delete(w);w.ready();}go();},
  cross(way){return now?Promise.resolve(false):done=run(way);},
  dispose(){waits.clear();now=null;dark.dispose();},
 };
 async function run({from,to,pass}){
  now={to,goal:null};rest(true);pass(true);let set=null,failed=false,open=null;load(to).then(v=>{set=v;},()=>{failed=true;});
  try{
   move('passage',{phase:'enter'});await walk(before(from,.9));walk(before(from,-4.6));
   if(reduced())dark.set(1);else{await after(.55);dark.to(1,CROSSING.in);await until(()=>dark.value>=1,CROSSING.in+1);dark.set(1);}
   await until(()=>set||failed,CROSSING.wait);now.goal=null;steer({x:0,z:0});
   if(set){open=set.passage;open.pass(true);set.arrived();await leave(open.at);}
   // The other side did not come: out again the way it went in.
   else{dark.to(0,1);await walk(before(from,5));}
  }finally{
   // Whatever happened, nobody is left in the dark without a hand on the robot.
   if(now){open?.pass(false);pass(false);film(null);steer(null);rest(false);if(dark.value===1)dark.set(0);now=null;}
  }
  return !!set;
 }
}
