// The robot is half as tall as the scenarios were first drawn for. It keeps
// its own units (it is one unit in every scenario, and so are its cloak, its
// games and its portal); the scenarios are the ones drawn twice as large
// around it. A scenario is still written in its own metres:
// home-environments.js turns what it says about places into the world's.
export const SCENE_SCALE=2;
// Every length in a layout (plain objects, lists and numbers).
export function inWorld(value,scale=SCENE_SCALE){
 if(typeof value==='number')return value*scale;
 if(Array.isArray(value))return value.map(item=>inWorld(item,scale));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,inWorld(item,scale)]));
 return value;
}
// Where the robot and the camera may go: a scenario's box, its obstacles and,
// for a winding place, its own test of what is open ground.
export function navigationInWorld(area,scale=SCENE_SCALE){
 if(!area)return area;const {inside,room,block,obstacles=[],...box}=area,own=({x,y,z})=>({x:x/scale,y:y/scale,z:z/scale});
 return {...inWorld(box,scale),obstacles:obstacles.map(({low,shut,...shape})=>{
  const o={...inWorld(shape,scale),...(low?{low}:{})};
  // A door is only in the way while it is shut: open, it is as flat as nothing.
  if(shut)Object.defineProperty(o,'top',{get:()=>shut()?undefined:-1e9});
  return o;}),
  ...(inside?{inside:(x,z,radius)=>inside(x/scale,z/scale,radius===undefined?undefined:radius/scale)}:{}),
  ...(block?{block:(from,to)=>block(own(from),own(to))}:{}),
  ...(room?{room:(x,z)=>inWorld(room(x/scale,z/scale),scale)}:{})};
}
