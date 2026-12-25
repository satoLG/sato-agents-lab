import * as T from '../vendor/three.module.min.js';

// The companion's entrance, about ten seconds, on a fixed camera:
// 1. tube (0-1.4 s): the glass delivery tube glides in, settles and locks: CLANK.
// 2. drop (1.4-3.6 s): the ball, the two arms and the two feet come down the glass from
//    the top of the tube, out of sight, and it shudders as it spits them out:
//    loose parts that fall, bounce and roll; the ball spins to a stop facing
//    the camera, its visor dark, the arms beside it, the feet in front.
// 3. cloak (3.6-5.3 s): the cloak drops down the tube fast and bunched up,
//    opens out a little as it leaves the mouth and floats down, half open,
//    over everything (cloth, see companion-cloak.js); the tube zips away.
// 4. rise (5.3-8 s): the pile jolts and the robot stands up inside it: the
//    ball lifts the cloth with it onto its feet, the arms come up under it, and the cloak,
//    landed askew, is turned to the front by the arms at the hood.
// 5. reveal (8 s on): a still beat, the hem swaying, then the LED eyes come
//    on at once: ZAP-BEEP, and a short chord.
// Everything but the cloth is scripted, so it ends the same way every time.
// The scene calls update(age) every frame after the robot's own pose; the
// companion's home spot is home (its root position at rest).

export const SPAWN_STAGES=[['tube',0],['drop',1.4],['cloak',3.6],['rise',5.3],['reveal',8.0],['settled',9.9]];
export const SPAWN_SECONDS=9.9;
const MOUTH=3.05,BALL=.54,G=9.8;
// Height inside the tube of something that comes down from far above and
// leaves the mouth at y0 with downward speed v0 at `exit`: it slides fast and
// slows as it nears the mouth. Above the screen before that.
const IN_TUBE=.55,TUBE_DEPTH=5.5;
function inTube(age,exit,y0,v0){
 const s=exit-age;if(s<=0)return y0;
 const fast=2*TUBE_DEPTH/IN_TUBE-v0,a=(fast-v0)/IN_TUBE;
 return s>=IN_TUBE?y0+TUBE_DEPTH+fast*(s-IN_TUBE):y0+v0*s+a*s*s/2;
}
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

// Height of something dropped at y0 with downward speed v0, bouncing on a
// floor with restitution e; t seconds after release. Also the impact times.
export function bounceTrack({y0,v0,floor,e,stop=.35}){
 const segments=[];let y=y0,v=-v0,start=0;
 for(let n=0;n<12;n++){
  const impact=Math.sqrt(v*v+2*G*(y-floor)),tau=(v+impact)/G;
  segments.push({start,y,v,end:start+tau});start+=tau;v=impact*e;y=floor;if(v<stop)break;
 }
 const impacts=segments.map((s,i)=>({at:s.end,speed:i?segments[i].v:v0}));
 return {impacts,settle:start,at(t){if(t>=start)return floor;for(const s of segments)if(t<s.end){const d=t-s.start;return s.y+s.v*d-G*d*d/2;}return floor;}};
}
// An angle that spins at w0 and slows evenly to stop at `final` after `length` seconds.
const spinDown=(t,length,w0,final)=>{const s=Math.max(0,length-t);return final+w0*s*s/(2*length);};

export function createSpawn({rig,chute,cloak,looseArms,looseFeet=[],home,onCue}){
 // The centre of the ball once it hovers (hips .54 + spine .66, over the feet).
 const stand=rig.stand||0,REST_BALL=1.2+stand;
 const ballTrack=bounceTrack({y0:MOUTH+.15,v0:2.6,floor:BALL,e:.42});
 const armTracks=[-1,1].map(side=>({side,release:side<0?1.92:2.12,track:bounceTrack({y0:MOUTH-.05,v0:1.2,floor:.07,e:.36,stop:.5}),
  out:side*(.5+(side>0?.03:0)),forward:side<0?.1:.16,spin:side*13,final:new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(side*.42,0,1).normalize())}));
 // The two feet come last and land on their soles, side by side in front.
 const footTracks=[-1,1].map(side=>({side,release:side<0?2.36:2.52,track:bounceTrack({y0:MOUTH-.05,v0:1.2,floor:.062,e:.34,stop:.5}),out:side*.27,forward:.42+side*.03,turn:side*.5}));
 // CLOAK_RELEASE lets it go high up the tube, so it is out of the mouth
 // around CLOAK_DROP.
 // CLOAK_OUT is about when it leaves the mouth. TURN is how far round the
 // cloak lands; the arms turn it to the front over ADJUST, while it is held
 // only loosely (GUIDE) as the robot rises, so the robot carries it up.
 const BALL_OUT=1.6,CLOAK_RELEASE=3.3,CLOAK_LIFT=3.2,CLOAK_OUT=3.65,CLOAK_DROP=4.0,TURN=-1.25,STIR=5.45,RISE=[5.85,7.0],ARMS=[6.2,7.0],FEET=[5.95,6.75],ADJUST=[7.05,7.85],GUIDE=.2,EYES=8.35;
 // Sound cues: the scene plays them; offsets follow the parts' own impacts.
 const cues=[['tubeWhoosh',0],['tubeClank',1.12],['spit',BALL_OUT],['spit',1.9],['spit',2.1],...footTracks.map(foot=>['spit',foot.release-.02,1.12]),
  ...ballTrack.impacts.slice(0,4).map((hit,i)=>['poc',BALL_OUT+hit.at,1-i*.12]),
  ...armTracks.flatMap(arm=>arm.track.impacts.slice(0,3).map((hit,i)=>['toc',arm.release+hit.at,1.1+arm.side*.06-i*.08])),
  ...footTracks.flatMap(foot=>foot.track.impacts.slice(0,3).map((hit,i)=>['toc',foot.release+hit.at,.8+foot.side*.05-i*.06])),
  ['cloakFwoosh',CLOAK_OUT],['cloakPlop',5.05],['tubeZip',4.75],['rustle',STIR],['hum',STIR+.15],['rustle',ADJUST[0]+.1,1.15],['zap',EYES],['chord',EYES+.08]]
  .map(([kind,at,pitch=1])=>({kind,at,pitch,done:false})).sort((a,b)=>a.at-b.at);
 const ball=new T.Vector3(),q=new T.Quaternion(),spin=new T.Quaternion(),axis=new T.Vector3(),from=new T.Vector3(),to=new T.Vector3(),fromQ=new T.Quaternion(),toQ=new T.Quaternion();
 const middle=new T.Vector3(0,.062,0),yawing=new T.Quaternion();
 let dropped=false,swapped=false,settledArms=false;
 const loosePose=(arm,age,i)=>{
  const mesh=looseArms[i],t=age-arm.release;
  if(t<0){
   // Still coming down the glass, upright.
   mesh.visible=age>arm.release-IN_TUBE*1.4;mesh.position.set(home.x+arm.side*.05,home.y+inTube(age,arm.release,arm.track.at(0),1.2),home.z);mesh.quaternion.copy(arm.final);return;
  }
  mesh.visible=true;
  const drift=1-Math.exp(-t/.36),settle=arm.track.settle+.25;
  mesh.position.set(home.x+arm.side*.05+arm.out*drift,home.y+arm.track.at(t),home.z+arm.forward*drift);
  axis.set(.3,.2,1).normalize();spin.setFromAxisAngle(axis,spinDown(t,settle,arm.spin,0));
  mesh.quaternion.copy(arm.final).multiply(spin);
 };
 // A loose foot at an age; it turns about its middle, not its sole.
 const looseFoot=(foot,age,i)=>{
  const mesh=looseFeet[i],t=age-foot.release;mesh.visible=age>foot.release-IN_TUBE*1.4;
  const drift=t<0?0:1-Math.exp(-t/.34),settle=foot.track.settle+.2;
  from.set(home.x+foot.side*.05*(1-drift)+foot.out*drift,home.y+(t<0?inTube(age,foot.release,foot.track.at(0),1.2):foot.track.at(t)),home.z+foot.forward*drift);
  yawing.setFromAxisAngle(axis.set(0,1,0),foot.turn);q.setFromAxisAngle(axis.set(1,0,foot.side*.35).normalize(),t<0?-.9:spinDown(t,settle,9,0)-.9*Math.max(0,1-t*2));
  mesh.quaternion.copy(yawing).multiply(q);mesh.position.copy(from).sub(to.copy(middle).applyQuaternion(mesh.quaternion));
 };
 return {
  cues,
  stage(age){let name='tube';for(const [stage,at] of SPAWN_STAGES)if(age>=at)name=stage;return name;},
  update(age){
   for(const cue of cues)if(!cue.done&&age>=cue.at){cue.done=true;onCue?.(cue.kind,cue.pitch);}
   // The tube: in with an overshoot, a shudder for each part it spits, then away.
   // It glides in, slowing as it comes, and settles with a small dip.
   let tubeY=MOUTH+5,tubeX=0;
   if(age<1.12)tubeY=MOUTH+5*(1-age/1.12)**3;
   else if(age<1.42){const p=(age-1.12)/.3;tubeY=MOUTH-.05*Math.sin(p*Math.PI)*(1-p*.5);}
   else tubeY=MOUTH;
   for(const at of [1.44,BALL_OUT-.04,1.88,2.08,...(looseFeet.length?[2.32,2.48]:[])])if(age>at&&age<at+.18){const p=(age-at)/.18;tubeY+=.035*Math.sin(p*Math.PI*3)*(1-p);tubeX+=.025*Math.sin(p*Math.PI*5)*(1-p);}
   if(age>3.78&&age<CLOAK_DROP){const p=(age-3.78)/.22;tubeY+=.03*Math.sin(p*Math.PI*2);}
   // Then away, unhurried.
   if(age>4.75)tubeY=MOUTH+6*smooth(4.75,5.95,age)**1.4;
   chute.position.set(home.x+tubeX,tubeY,home.z);chute.visible=age<6;

   // The ball: hidden in the tube, then loose; its centre and its spin.
   const t=age-BALL_OUT;rig.root.visible=age>=BALL_OUT-IN_TUBE*1.4;
   let yaw=0,roll=0,pitch=0;
   if(t<0)ball.set(home.x,home.y+inTube(age,BALL_OUT,ballTrack.at(0),2.6),home.z);
   else if(age<STIR){
    ball.set(home.x+.05*Math.min(1,t/.8),home.y+ballTrack.at(t),home.z+.06*Math.min(1,t/.8));
    const length=Math.min(ballTrack.settle+.3,1.75);yaw=spinDown(t,length,9,0);
    // Clumsy rolling: it rocks on the floor and the rocking dies out.
    const rock=Math.exp(-Math.max(0,t-.3)*1.6);roll=Math.sin(t*8.5)*.55*rock;pitch=-.25*rock*Math.sin(t*6+1);
   }else{
    const jolt=age<5.8?.07*Math.sin(smooth(STIR,5.8,age)*Math.PI):0,rise=smooth(RISE[0],RISE[1],age);
    // Settling into the usual hover as it arrives.
    const hover=Math.sin(age*1.65)*.035*smooth(RISE[1]-.4,RISE[1]+.4,age);
    ball.set(home.x+.05*(1-rise),home.y+BALL+jolt+(REST_BALL-BALL)*rise+hover,home.z+.06*(1-rise));
    roll=Math.sin(age*3)*.05*(1-rise);
   }
   // The root carries the ball's centre (hips .54 + spine .66 above it).
   rig.hips.position.y=.54+stand;rig.root.position.set(ball.x,ball.y-REST_BALL,ball.z);
   rig.spine.rotation.set(pitch,yaw,roll);
   // The feet slide back under the body as it stands up on them.
   for(const [i,foot] of (looseFeet.length?footTracks:[]).entries()){
    const own=rig.feet[i].mesh,slid=age>=FEET[1];own.visible=slid;if(slid){looseFeet[i].visible=false;continue;}
    looseFoot(foot,Math.min(age,FEET[0]),i);if(age<=FEET[0])continue;
    const p=smooth(FEET[0],FEET[1],age),mesh=looseFeet[i],yawRoot=rig.root.rotation.y;
    to.set(home.x+foot.side*.225*Math.cos(yawRoot)+.03*Math.sin(yawRoot),home.y,home.z-foot.side*.225*Math.sin(yawRoot)+.03*Math.cos(yawRoot));toQ.setFromAxisAngle(axis.set(0,1,0),yawRoot+foot.side*.16);
    mesh.position.lerp(to,p);mesh.position.y+=Math.sin(p*Math.PI)*.1;mesh.quaternion.slerp(toQ,p);
   }
   // The robot's own arms wait hidden in the front pose; loose ones play.
   // With a cloak they come up to the hood's sides, to turn it to the front.
   if(!swapped){for(const arm of rig.arms)arm.mesh.visible=false;rig.gesture(cloak?'fixHood':'front');}
   if(age<ARMS[0])armTracks.forEach((arm,i)=>loosePose(arm,age,i));
   else if(!swapped){
    // They slide in under the cloth and come out in front, onto the pose.
    const p=smooth(ARMS[0],ARMS[1],age);
    armTracks.forEach((arm,i)=>{
     loosePose(arm,ARMS[0],i);const mesh=looseArms[i];from.copy(mesh.position);fromQ.copy(mesh.quaternion);
     rig.root.updateMatrixWorld(true);rig.arms[i].mesh.getWorldPosition(to);rig.arms[i].mesh.getWorldQuaternion(toQ);
     mesh.position.lerpVectors(from,to,p);mesh.position.y+=Math.sin(p*Math.PI)*-.04;mesh.quaternion.slerpQuaternions(fromQ,toQ,smooth(.25,1,p));
    });
    if(age>=ARMS[1]){swapped=true;for(const mesh of looseArms)mesh.visible=false;for(const arm of rig.arms)arm.mesh.visible=true;rig.gesture(cloak?'fixHood':'front',3.5);}
   }
   if(cloak&&swapped&&!settledArms&&age>=ADJUST[1]){settledArms=true;rig.gesture('cloaked',3.5);}

   // The cloak: let go from the mouth, then worn as the ball rises.
   if(cloak){
    if(!dropped&&age>=CLOAK_RELEASE){dropped=true;cloak.group.visible=true;cloak.drop(new T.Vector3(home.x,MOUTH,home.z),{radius:(chute.userData.radius||.78)-.05,squeeze:.36,turn:TURN,limp:.08,lift:CLOAK_LIFT,speed:6});}
    if(!dropped)cloak.group.visible=false;
    if(age>4.75)cloak.tube=null;
    // Floating down, then a still pile; it flows when the robot lifts it.
    if(dropped){cloak.air=age<STIR?.9:.985;cloak.limp=.08+.92*smooth(RISE[0],RISE[1],age);}
    // Held only loosely while the robot stands up in it, so the ball and the
    // arms lift it, then the arms turn it to the front and it sits.
    const adjust=smooth(ADJUST[0],ADJUST[1],age);
    cloak.attach=GUIDE*Math.pow(smooth(RISE[0]+.1,RISE[1],age),1.4)+(1-GUIDE)*adjust;
    cloak.twist=TURN*(1-adjust);
   }
   // Eyes off until the reveal, then on at once with a flicker.
   const e=age-EYES,power=e<0?0:e<.05?1:e<.1?.2:e<.14?1:1;
   rig.face.setPower(age>=SPAWN_SECONDS?null:power);if(cloak)cloak.glow=power;
   return this.stage(age);
  },
  finish(){
   for(const mesh of [...looseArms,...looseFeet])mesh.visible=false;for(const arm of rig.arms)arm.mesh.visible=true;for(const foot of rig.feet||[])foot.mesh.visible=true;
   rig.face.setPower(null);chute.visible=false;if(cloak){cloak.group.visible=true;cloak.tube=null;cloak.attach=1;cloak.twist=0;cloak.air=.985;cloak.glow=1;rig.gesture('cloaked');}
  },
 };
}
