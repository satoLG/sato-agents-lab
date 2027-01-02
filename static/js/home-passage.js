import {SCENE_SCALE} from './scene-scale.js';
import {askToGoBack} from './scene-talk.js';

// The black passage, seen from either of its two sides (ADR 0062). Nobody walks
// straight into it: coming close, a balloon asks first, and only who says yes
// is taken through (home-crossing.js). Who says no may ask again with the hand
// button, or by going away and coming back.
//
//  at     {x,y,z,yaw,half,top} the middle of its mouth on the floor and how
//         large it is, in the layout's metres; yaw is the way out of it
//  to     the scenario on the other side
//  enter  told when the way into the black opens and shuts
export const NEAR=1.75,AWAY=2.9;
export function createPassage({at,to,enter=()=>{}}){
 let stage=null,armed=true,asking=false,open=false,near=false;
 const far=(x,z)=>Math.hypot(x-at.x,z-at.z),world={x:at.x*SCENE_SCALE,y:at.y*SCENE_SCALE,z:at.z*SCENE_SCALE,yaw:at.yaw,half:at.half*SCENE_SCALE,top:at.top*SCENE_SCALE};
 const pass=on=>{open=on;enter(on);};
 async function ask(){
  if(asking||open||!stage?.cross)return false;asking=true;armed=false;stage.load?.(to);stage.face?.(at.yaw+Math.PI);
  const yes=await askToGoBack(stage.talk);asking=false;if(yes&&near)stage.cross({from:world,to,pass});return true;
 }
 return {
  at:world,pass,far,get open(){return open;},
  meet(value){stage=value;},
  // Each frame with the robot, in the layout's metres.
  step(robot){
   const d=far(robot.x,robot.z);near=!!robot.playing&&d<NEAR&&!open;if(d>AWAY&&!open)armed=true;
   if(near&&armed&&!asking&&!stage?.talk?.opened)ask();
  },
  // Just arrived here: it asks nothing until one has been away from it.
  arrived(){armed=false;},
  reach:()=>near&&!asking?'passage':null,
  interact(id){if(id!=='passage')return false;ask();return true;},
  // The balloon speaks out of the dark itself.
  mouth(target){target.set(world.x,world.y+2.2*SCENE_SCALE,world.z);return .2*SCENE_SCALE;},
 };
}
