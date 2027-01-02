// The robot can hide in a bush. One that covers it stays whole for a moment, so
// that it is really hidden; then the whole bush thins out evenly, never cut, until
// the robot shows through it, and closes again behind it (ADR 0057). The same
// happens to what the lens itself goes into.
//
// All on the CPU: a plant is the few round masses it is made of (TREES in
// seaside-trees.js), and what hides the robot is found by straight lines from the
// eye to five points of it. forest-planting.js draws the result.
const {min,max,hypot,sin,cos}=Math;
export const VEIL={wait:.85,crown:.25,out:.55,back:.45,least:.3,lens:.16,near:[.35,1.5]};
// The robot as five points, in metres: [to its side, up].
const BODY=[[0,.14],[0,.5],[0,.9],[-.32,.5],[.32,.5]];

// Does the line from e to p go through the ball at c, `wide` across and `high` up,
// or through one `slack` times its size?
export function crosses(e,p,c,slack=1){
 const ax=(e.x-c.x)/c.wide,ay=(e.y-c.y)/c.high,az=(e.z-c.z)/c.wide,dx=(p.x-e.x)/c.wide,dy=(p.y-e.y)/c.high,dz=(p.z-e.z)/c.wide;
 const k=max(0,min(1,-(ax*dx+ay*dy+az*dz)/max(1e-9,dx*dx+dy*dy+dz*dz)));return hypot(ax+dx*k,ay+dy*k,az+dz*k)<slack;
}
// Roughly how far outside that ball a point is, in metres; negative within it.
export const outside=(p,c)=>(hypot((p.x-c.x)/c.wide,(p.y-c.y)/c.high,(p.z-c.z)/c.wide)-1)*min(c.wide,c.high);

// `masses`: for each kind [x, y, z, wide, high] of its balls, for a plant of size 1.
export function createVeil(items,masses){
 const plants=items.filter(item=>masses[item.kind]).map(item=>{
  const s=sin(item.turn||0),c=cos(item.turn||0),k=item.size,balls=masses[item.kind].map(([x,y,z,wide,high])=>({x:item.x+(x*c+z*s)*k,y:item.y+y*k,z:item.z+(z*c-x*s)*k,wide:wide*k,high:high*k}));
  return {item,balls,reach:max(...balls.map(b=>hypot(b.x-item.x,b.z-item.z)+b.wide)),bush:balls[0].y-item.y<1.6*k,veil:1};
 }),thin=new Map(),points=BODY.map(()=>({x:0,y:0,z:0}));let waited=0,hidden=0,over=0;
 const soft=(a,b,v)=>{const k=max(0,min(1,(v-a)/(b-a)));return k*k*(3-2*k);};
 return {
  // How much of each plant shows, 1 for all of it; only those that thin out are in it.
  thin,get hidden(){return hidden;},
  // How far what stands before the robot has thinned out, 0 to 1.
  get over(){return over;},of:item=>thin.get(item)??1,
  // `eye` and `robot` (its feet) in the scenario's metres. True if anything changed.
  update(dt,eye,robot,{still=false,active=true}={}){
   const dx=robot.x-eye.x,dz=robot.z-eye.z,l=hypot(dx,dz)||1,near=[];hidden=0;
   points.forEach((p,i)=>{const [side,up]=BODY[i];p.x=robot.x-dz/l*side;p.y=robot.y+up;p.z=robot.z+dx/l*side;});
   let sure=0;if(active)for(const plant of plants){
    const {item,reach}=plant,k=max(0,min(1,((item.x-eye.x)*dx+(item.z-eye.z)*dz)/(l*l)));
    if(hypot(eye.x+dx*k-item.x,eye.z+dz*k-item.z)>reach+1.7)continue;
    // One that has thinned out holds on a little longer, or it would come and
    // go with every small move at its edge.
    const slack=plant.veil<1?1.2:1.03;
    let hits=0,lens=9;points.forEach((p,i)=>{if(plant.balls.some(b=>crosses(eye,p,b,slack)))hits|=1<<i;});
    for(const b of plant.balls)lens=min(lens,outside(eye,b));
    if(hits||lens<VEIL.near[1])near.push([plant,hits,lens]);
    if(hits)points.forEach((p,i)=>{if(plant.balls.some(b=>crosses(eye,p,b,.86)))sure|=1<<i;});
   }
   const all=near.reduce((a,[,hits])=>a|hits,0);let deep=0;for(let i=0;i<BODY.length;i++){hidden+=all>>i&1;deep+=sure>>i&1;}
   // It counts as hidden with three of the five covered, and while it goes from
   // one bush to the next the wait does not start over.
   waited=hidden>2?min(1.2,waited+dt):max(0,waited-dt*(hidden?.5:1.6));
   let changed=false;const goals=new Map(near.map(([plant,hits,lens])=>{
    // Only while it is well behind the leaves does a plant start to, or one it is just
    // coming out from behind would blink.
    const open=hits&&(still||deep>2&&waited>=(plant.bush?VEIL.wait:VEIL.crown)||plant.goal<1&&hidden>1);
    return [plant,min(open?VEIL.least:1,VEIL.lens+(1-VEIL.lens)*soft(...VEIL.near,lens))];
   }));
   for(const plant of plants){
    const goal=goals.get(plant)??1;plant.goal=goal;if(plant.veil===goal)continue;
    const step=still?1:dt/(goal<plant.veil?VEIL.out:VEIL.back);plant.veil=goal<plant.veil?max(goal,plant.veil-step):min(goal,plant.veil+step);changed=true;
    if(plant.veil<1)thin.set(plant.item,plant.veil);else thin.delete(plant.item);
   }
   over=near.reduce((most,[plant,hits])=>hits?max(most,(1-plant.veil)/(1-VEIL.least)):most,0);
   return changed;
  },
 };
}
