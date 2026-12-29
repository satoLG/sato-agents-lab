import * as T from '../vendor/three.module.min.js';

// The companion's entrance, a little over nine seconds, on a fixed camera:
// 1. sky (0-1.5 s): the ball comes out of the cloud, tumbling, bigger and
//    bigger, and thumps into the ground.
// 2. drop (1.5-3 s): the two arms and the two feet follow it down: loose parts
//    that fall, bounce and roll; the ball spins to a stop facing the camera,
//    its visor dark, the arms beside it, the feet in front.
// 3. cloak (3-4.7 s): the cloak drops in gathered like a closed umbrella,
//    then the air catches it: it opens with a flap and floats down, swaying
//    and turning slowly like a leaf (cloth, see companion-cloak.js).
// 4. rise (4.7-7.4 s): hidden by the skirt, the ball wakes up and rises into
//    the hood while the cloak comes to rest around it; feet and arms slide in
//    under it, and the arms turn the hood, landed a little askew, to the front.
// 5. reveal (7.4 s on): a still beat, the hem swaying, then the LED eyes come
//    on at once: ZAP-BEEP, and a short chord.
// Everything but the cloth is scripted, so it ends the same way every time.
// The scene calls update(age) every frame after the robot's own pose; the
// companion's home spot is home (its root position at rest). Places here are
// written as the camera sees them: x to its right, z towards it, from home,
// turned by `yaw` into the world. `floor(x,z)` is the ground under a spot.

export const SPAWN_STAGES=[['sky',0],['drop',1.5],['cloak',3],['rise',4.7],['reveal',7.4],['settled',9.3]];
export const SPAWN_SECONDS=9.3;
const BALL=.54,G=9.8,UP=new T.Vector3(0,1,0);
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

// Height of something dropped at y0 with downward speed v0, bouncing on a
// floor with restitution e; t seconds after release. Also the impact times.
export function bounceTrack({y0,v0,floor,e,stop=.35}){
 const segments=[];let y=y0,v=-v0,start=0;
 for(let n=0;n<12;n++){
  const impact=Math.sqrt(v*v+2*G*(y-floor)),tau=(v+impact)/G;
  segments.push({start,y,v,end:start+tau,impact});start+=tau;v=impact*e;y=floor;if(v<stop)break;
 }
 const impacts=segments.map(s=>({at:s.end,speed:s.impact}));
 return {impacts,settle:start,at(t){if(t>=start)return floor;for(const s of segments)if(t<s.end){const d=t-s.start;return s.y+s.v*d-G*d*d/2;}return floor;}};
}
// An angle that spins at w0 and slows evenly to stop at `final` after `length` seconds.
const spinDown=(t,length,w0,final)=>{const s=Math.max(0,length-t);return final+w0*s*s/(2*length);};
// A part's way from the sky: from `far` (off the picture, by the cloud) it
// comes evenly closer while it falls, hits the ground at `hit` and rolls on
// from there to `rest`.
function falling({release,far,hit,rest,track,roll=.3}){
 const first=track.impacts[0].at;
 return {release,track,settle:track.settle,first,place(t,out){
  const y=track.at(Math.max(0,t));
  if(t<first){const p=Math.max(0,t)/first;return out.set(far[0]+(hit[0]-far[0])*p,y,far[1]+(hit[1]-far[1])*p);}
  const p=1-Math.exp(-(t-first)/roll);return out.set(hit[0]+(rest[0]-hit[0])*p,y,hit[1]+(rest[1]-hit[1])*p);
 }};
}

export function createSpawn({rig,cloak,looseArms,looseFeet=[],home,yaw=0,floor=()=>home.y,onCue,onImpact}){
 // The centre of the ball once it hovers (hips .54 + spine .66, over the feet).
 const stand=rig.stand||0,REST_BALL=1.2+stand;
 const ballFall=falling({release:.12,far:[-1.6,-15],hit:[-.05,-1.1],rest:[.05,.06],roll:.42,track:bounceTrack({y0:18,v0:3.4,floor:BALL,e:.3})});
 const armFalls=[-1,1].map(side=>({side,...falling({release:side<0?.62:.86,far:[side*(side<0?6:5),-11],hit:[side*1.15,-.25],rest:[side*(.55+(side>0?.03:0)),side<0?.1:.16],track:bounceTrack({y0:17,v0:4,floor:.07,e:.25,stop:.5})}),
  spin:side*15,final:new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(side*.42,0,1).normalize())}));
 // The two feet come last and land on their soles, side by side in front.
 const footFalls=[-1,1].map(side=>({side,...falling({release:side<0?1.12:1.3,far:[side*2.2,-6],hit:[side*.62,.8],rest:[side*.27,.42+side*.03],track:bounceTrack({y0:15,v0:4.4,floor:.062,e:.22,stop:.5})}),turn:side*.5}));
 // The cloak shows at CLOAK_RELEASE, high up, out of the picture; at
 // CLOAK_OPENS the air catches it, and it floats the last FLOAT metres down
 // until LANDS. WEAR is when the robot takes it from the air. TURN is how far
 // round it lands (from SPUN); the arms turn it to the front over ADJUST.
 const CLOAK_RELEASE=2.45,CLOAK_OPENS=3.1,DROP_SPEED=6.5,FLOAT=2.7,LANDS=5.55,WEAR=[4.95,5.9],BRAKE=.09,SPUN=-2.7,TURN=-.5,STIR=4.6,RISE=[4.7,5.85],ARMS=[5.6,6.4],FEET=[5.35,6.15],ADJUST=[6.45,7.25],EYES=7.75;
 const hits=(fall,count)=>fall.track.impacts.slice(0,count).map(hit=>({at:fall.release+hit.at,speed:hit.speed}));
 // Sound cues: the scene plays them; offsets follow the parts' own impacts.
 const cues=[['skyFall',ballFall.release],['skyFall',armFalls[0].release+.1,1.35],['skyFall',footFalls[0].release+.1,1.6],
  ['thump',ballFall.release+ballFall.first],
  ...hits(ballFall,4).slice(1).map((hit,i)=>['poc',hit.at,.95-i*.12]),
  ...armFalls.flatMap(arm=>hits(arm,3).map((hit,i)=>['toc',hit.at,1.1+arm.side*.06-i*.08])),
  ...footFalls.flatMap(foot=>hits(foot,3).map((hit,i)=>['toc',hit.at,.8+foot.side*.05-i*.06])),
  ['cloakFwoosh',CLOAK_OPENS],['cloakPlop',5.3],['rustle',STIR],['hum',STIR+.15],['rustle',ADJUST[0]+.1,1.15],['zap',EYES],['chord',EYES+.08]]
  .map(([kind,at,pitch=1])=>({kind,at,pitch,done:false})).sort((a,b)=>a.at-b.at);
 // Where and how hard each part strikes, for the scene to throw up the ground.
 const strikes=[[ballFall,1.5,2],...armFalls.map(arm=>[arm,.55,1]),...footFalls.map(foot=>[foot,.5,1])]
  .flatMap(([fall,weight,count])=>hits(fall,count).map(hit=>({fall,at:hit.at,hard:Math.min(1,hit.speed/19*weight),done:false})));
 const ball=new T.Vector3(),q=new T.Quaternion(),spin=new T.Quaternion(),axis=new T.Vector3(),from=new T.Vector3(),to=new T.Vector3(),fromQ=new T.Quaternion(),toQ=new T.Quaternion();
 const cloakAt=new T.Vector3(),cloakTurn=new T.Quaternion(),leaning=new T.Quaternion(),lean=new T.Euler();
 const middle=new T.Vector3(0,.062,0),yawing=new T.Quaternion(),facing=new T.Quaternion().setFromAxisAngle(UP,yaw);
 let worn=false,swapped=false,settledArms=false;
 // From the camera's places to the world's; a part lies on the ground there.
 const inWorld=(v,uneven=true)=>{const high=v.y;v.applyAxisAngle(UP,yaw);v.x+=home.x;v.z+=home.z;v.y=home.y+high+(uneven?((floor(v.x,v.z)||0)-home.y)*(1-smooth(1.5,6,high)):0);return v;};
 const loosePose=(arm,age,i)=>{
  const mesh=looseArms[i],t=age-arm.release;mesh.visible=t>0;
  inWorld(arm.place(t,mesh.position));
  axis.set(.3,.2,1).normalize();spin.setFromAxisAngle(axis,spinDown(Math.max(0,t),arm.settle+.25,arm.spin,0));
  mesh.quaternion.copy(facing).multiply(arm.final).multiply(spin);
 };
 // A loose foot at an age; it turns about its middle, not its sole.
 const looseFoot=(foot,age,i)=>{
  const mesh=looseFeet[i],t=age-foot.release;mesh.visible=t>0;
  inWorld(foot.place(t,from));
  yawing.setFromAxisAngle(UP,yaw+foot.turn);q.setFromAxisAngle(axis.set(1,0,foot.side*.35).normalize(),spinDown(Math.max(0,t),foot.settle+.2,11,0));
  mesh.quaternion.copy(yawing).multiply(q);mesh.position.copy(from).sub(to.copy(middle).applyQuaternion(mesh.quaternion));
 };
 return {
  cues,
  stage(age){let name='sky';for(const [stage,at] of SPAWN_STAGES)if(age>=at)name=stage;return name;},
  update(age){
   for(const cue of cues)if(!cue.done&&age>=cue.at){cue.done=true;onCue?.(cue.kind,cue.pitch);}
   for(const strike of strikes)if(!strike.done&&age>=strike.at){strike.done=true;const {x,z}=inWorld(strike.fall.place(strike.at-strike.fall.release,to));onImpact?.({x,y:floor(x,z)||0,z,hard:strike.hard});}

   // The ball: loose in the air, then on the ground; its centre and its spin.
   const t=age-ballFall.release;rig.root.visible=t>=0;
   let turn=0,roll=0,pitch=0;
   if(age<STIR){
    ballFall.place(t,ball);inWorld(ball);
    turn=spinDown(Math.max(0,t),ballFall.settle+.3,8,0);
    // Clumsy rolling: it rocks on the floor and the rocking dies out.
    const rock=Math.exp(-Math.max(0,t-ballFall.first)*1.6);roll=Math.sin(t*8.5)*.55*rock;pitch=-.25*rock*Math.sin(t*6+1);
   }else{
    const rise=smooth(RISE[0],RISE[1],age);
    // Settling into the usual hover as it arrives.
    const hover=Math.sin(age*1.65)*.035*smooth(RISE[1]-.4,RISE[1]+.4,age);
    inWorld(ball.set(.05*(1-rise),BALL+(REST_BALL-BALL)*rise+hover,.06*(1-rise)),false);
    roll=Math.sin(age*3)*.05*(1-rise);
   }
   // The root carries the ball's centre (hips .54 + spine .66 above it).
   rig.hips.position.y=.54+stand;rig.root.position.set(ball.x,ball.y-REST_BALL,ball.z);
   rig.spine.rotation.set(pitch,turn,roll);
   // The feet slide back under the body as it stands up on them.
   for(const [i,foot] of (looseFeet.length?footFalls:[]).entries()){
    const own=rig.feet[i].mesh,slid=age>=FEET[1];own.visible=slid;if(slid){looseFeet[i].visible=false;continue;}
    looseFoot(foot,Math.min(age,FEET[0]),i);if(age<=FEET[0])continue;
    const p=smooth(FEET[0],FEET[1],age),mesh=looseFeet[i],yawRoot=rig.root.rotation.y;
    to.set(home.x+foot.side*.225*Math.cos(yawRoot)+.03*Math.sin(yawRoot),home.y,home.z-foot.side*.225*Math.sin(yawRoot)+.03*Math.cos(yawRoot));toQ.setFromAxisAngle(UP,yawRoot+foot.side*.16);
    mesh.position.lerp(to,p);mesh.position.y+=Math.sin(p*Math.PI)*.1;mesh.quaternion.slerp(toQ,p);
   }
   // The robot's own arms wait hidden in the front pose; loose ones play.
   // With a cloak they come up to the hood's sides, to turn it to the front.
   if(!swapped){for(const arm of rig.arms)arm.mesh.visible=false;rig.gesture(cloak?'fixHood':'front');}
   if(age<ARMS[0])armFalls.forEach((arm,i)=>loosePose(arm,age,i));
   else if(!swapped){
    // They slip out from under the hem to each side, without dragging it,
    // and come up outside the cloak onto the pose.
    const p=smooth(ARMS[0],ARMS[1],age);
    armFalls.forEach((arm,i)=>{
     loosePose(arm,ARMS[0],i);const mesh=looseArms[i];from.copy(mesh.position);fromQ.copy(mesh.quaternion);
     rig.root.updateMatrixWorld(true);rig.arms[i].mesh.getWorldPosition(to);rig.arms[i].mesh.getWorldQuaternion(toQ);
     const wide=.5*Math.sin(Math.PI*Math.pow(p,.55));mesh.position.lerpVectors(from,to,p);mesh.position.x+=arm.side*wide*Math.cos(yaw);mesh.position.z-=arm.side*wide*Math.sin(yaw);mesh.position.y-=.12*Math.sin(Math.PI*Math.pow(p,.7));mesh.quaternion.slerpQuaternions(fromQ,toQ,smooth(.25,1,p));
    });
    if(age>=ARMS[1]){swapped=true;for(const mesh of looseArms)mesh.visible=false;for(const arm of rig.arms)arm.mesh.visible=true;rig.gesture(cloak?'fixHood':'front',3.5);}
   }
   if(cloak&&swapped&&!settledArms&&age>=ADJUST[1]){settledArms=true;rig.gesture('cloaked',3.5);}

   // The cloak: let go high above, carried by the air, then worn.
   if(cloak){cloak.group.visible=age>=CLOAK_RELEASE;cloak.twist=TURN*(1-smooth(ADJUST[0],ADJUST[1],age));}
   if(cloak&&age>=CLOAK_RELEASE&&!worn){
    // Its height over where it is worn: a fast drop that the air brakes, then
    // slower and slower down to nothing.
    const float=Math.max(0,1-(age-CLOAK_OPENS)/(LANDS-CLOAK_OPENS)),high=FLOAT*Math.pow(float,1.55)+DROP_SPEED*BRAKE*Math.log(1+Math.exp((CLOAK_OPENS-age)/BRAKE));
    // It slides from side to side on the air, leaning into each slide.
    const swaying=smooth(CLOAK_OPENS-.1,CLOAK_OPENS+.7,age)*smooth(LANDS-.5,LANDS-1.8,age),beat=(age-CLOAK_OPENS)*2.9;
    cloakAt.set(.5*Math.sin(beat)*swaying,REST_BALL+high,.16*Math.sin(beat*.5+.6)*swaying);inWorld(cloakAt,false);
    leaning.setFromEuler(lean.set(.13*Math.cos(beat*.5+.6)*swaying,0,-.3*Math.cos(beat)*swaying));
    const opening=age-CLOAK_OPENS,landed=TURN+(SPUN-TURN)*Math.pow(float,1.3);
    cloakTurn.copy(facing).multiply(leaning).multiply(q.setFromAxisAngle(UP,landed));
    cloak.drift({at:cloakAt,turn:cloakTurn,gather:1-smooth(-.12,.8,opening),slack:1-smooth(LANDS-.9,LANDS-.1,age),
     // Caught by the air it opens wider than it hangs, then eases; and once
     // more, softly, when the air under it has to come out at the end.
     flare:.42*smooth(-.05,.5,opening)*(1-.7*smooth(.5,1.6,opening))+.16*Math.sin(Math.PI*Math.max(0,Math.min(1,(age-LANDS+.5)/1.2))),
     ripple:.02+.05*smooth(-.2,.3,opening)*(1-.6*smooth(.5,1.8,opening)),
     puff:Math.sin(opening*5.2-.6)*Math.exp(-Math.max(0,opening)*.75)*smooth(-.1,.2,opening)});
    cloak.attach=smooth(WEAR[0],WEAR[1],age);worn=cloak.attach===1;
   }
   // Eyes off until the reveal, then on at once with a flicker.
   const e=age-EYES,power=e<0?0:e<.05?1:e<.1?.2:e<.14?1:1;
   rig.face.setPower(age>=SPAWN_SECONDS?null:power);if(cloak)cloak.glow=power;
   return this.stage(age);
  },
  finish(){
   for(const mesh of [...looseArms,...looseFeet])mesh.visible=false;for(const arm of rig.arms)arm.mesh.visible=true;for(const foot of rig.feet||[])foot.mesh.visible=true;
   rig.face.setPower(null);if(cloak){cloak.group.visible=true;cloak.attach=1;cloak.twist=0;cloak.glow=1;rig.gesture('cloaked');}
  },
 };
}
