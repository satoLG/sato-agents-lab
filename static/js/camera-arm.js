// The arm the playable camera hangs on: how far behind the robot, and how high.
// The visitor chooses the distance (the wheel, a pinch) and it is kept: a house
// with a `cut` opens its walls for the lens instead of pushing it in, so going
// through a door changes nothing (ADR 0058). Where there is nothing to open (a
// closed room, a cave), the arm gives way to the wall at once and comes back
// only after a while, so a gap between two pillars does not pump it.
// Lengths in metres of the world, y up.
const {min,max,abs,sin,cos,asin,exp}=Math;
export const ARM={margin:.3,least:.6,tight:2.6,wait:.35,back:3.5};
const inside=(box,{x,z},by=0)=>x>box.minX-by&&x<box.maxX+by&&z>box.minZ-by&&z<box.maxZ+by;

// The longest arm towards `angle` and `tilt` that stays in the room `view`.
export function reach(view,target,angle,tilt,limit,{walls=true}={}){
 const sx=sin(angle)*cos(tilt),sz=cos(angle)*cos(tilt),sy=sin(tilt),{margin}=ARM;
 if(walls){
  if(sx>1e-4)limit=min(limit,(view.maxX-margin-target.x)/sx);else if(sx<-1e-4)limit=min(limit,(view.minX+margin-target.x)/sx);
  if(sz>1e-4)limit=min(limit,(view.maxZ-margin-target.z)/sz);else if(sz<-1e-4)limit=min(limit,(view.minZ+margin-target.z)/sz);
 }
 if(view.ceiling&&sy>1e-4)limit=min(limit,(view.ceiling-target.y)/sy);
 // A ceiling that slopes: lines across x, [x, y, x, y], open upwards.
 for(const [xa,ya,xb,yb] of view.slopes||[]){const k=(yb-ya)/(xb-xa),climb=sy-k*sx,gap=ya+k*(target.x-xa)-margin-target.y;if(climb>1e-4)limit=min(limit,gap/climb);}
 return max(ARM.least,limit);
}

export function createCameraArm({length=9.6,pitch=.34}={}){
 let boom=length,lift=pitch,freed=9;
 return {
  get boom(){return boom;},get lift(){return lift;},
  set(next,tilt=lift){boom=next;lift=tilt;freed=9;},
  // `swing`: how fast the yaw should go to the side with more room, 0 mostly.
  step(dt,{area,view,target,yaw,pitch,zoom}){
   const ease=rate=>1-exp(-dt*rate);let swing=0;
   // Nothing opens in a place under the ground of it (`closed`).
   if(area.cut&&!view.closed){
    // Only the beams keep it down, and then it leans rather than comes closer.
    boom+=(zoom-boom)*ease(9);
    const room=(view.beam??Infinity)-target.y,flat=room<boom?asin(max(-1,room/boom)):Infinity,tilt=min(pitch,flat);
    lift+=(tilt-lift)*ease(6);lift=min(lift,max(tilt,lift-dt*2.5));
    return {boom,lift,swing};
   }
   const way=(angle,tilt)=>reach(view,target,angle,tilt,zoom);
   let tilt=pitch,room=way(yaw,tilt);
   // Pressed close by a wall it tilts up, so the robot stays in view from above.
   if(room<ARM.tight){tilt=min(1.05,pitch+(ARM.tight-room)*.28);room=way(yaw,tilt);}
   lift+=(tilt-lift)*ease(6);room=way(yaw,lift);
   // Squeezed, it swings gently to the side with more room.
   if(room<2.5){const left=way(yaw+.4,lift),right=way(yaw-.4,lift);if(max(left,right)>room+.05)swing=(left>right?1:-1)*(1-room/2.5)*3;}
   if(area.block){const eye={x:target.x+sin(yaw)*room*cos(lift),y:target.y+sin(lift)*room,z:target.z+cos(yaw)*room*cos(lift)},clear=max(1.2,room*area.block(target,eye));if(clear<room)room=clear<boom?boom+(clear-boom)*ease(9):clear;}
   if(room<boom+.02){freed=0;boom=room;}
   else{freed+=dt;if(freed>ARM.wait)boom+=(room-boom)*ease(ARM.back);}
   return {boom,lift,swing};
  },
 };
}

// What of a house is left out of the picture so that the lens sees the robot.
// `cut` is {minX,maxX,minZ,maxZ} of the room, with `wall` to its outer face and
// `top`, where the roof begins. With the robot in, whatever stands beyond a
// wall the lens is behind; with the robot out, the walls and the roof, for as
// long as they come between the two. Each fades on its own.
export const CUT={near:.5,fade:.22,hold:.45};
export function createCutaway(){
 const state={within:0,shell:0,lo:{x:-1e6,z:-1e6},hi:{x:1e6,z:1e6}};let blocked=0,clear=9;
 return {
  state,
  reset(){state.within=state.shell=0;blocked=0;clear=9;},
  step(dt,cut,target,eye,block){
   const home=inside(cut,target,cut.wall*.5),step=dt/CUT.fade,to=(from,goal)=>goal>from?min(goal,from+step):max(goal,from-step);
   if(home){
    const {lo,hi}=state,{near}=CUT;
    lo.x=eye.x<cut.minX+near?cut.minX:-1e6;hi.x=eye.x>cut.maxX-near?cut.maxX:1e6;lo.z=eye.z<cut.minZ+near?cut.minZ:-1e6;hi.z=eye.z>cut.maxZ-near?cut.maxZ:1e6;
   }
   // It answers at once to a wall in the way and waits before closing it again.
   const hides=!home&&(inside(cut,eye,cut.wall+1)&&eye.y<cut.roof||block?.(target,eye)<1);
   if(hides){blocked+=dt;clear=0;}else{blocked=0;clear+=dt;}
   state.within=to(state.within,home?1:0);state.shell=to(state.shell,!home&&(hides?blocked>.04:clear<CUT.hold&&state.shell>0)?1:0);
   return state;
  },
 };
}
