// How the robot's body carries what its motor does (robot-motor.js) while it is
// played: it leans into a start, banks into a curve with the head leading it,
// stretches as it leaps, squashes as it lands, twirls in a second jump and
// throws itself into a punch. Springs, so every pose runs a little over and
// settles. No three.js here; it only turns the rig's bones.
import {MOVE,clamp,ease,wrap} from './robot-motor.js';
const {abs,min,sin,PI}=Math,soft=k=>{k=clamp(k,0,1);return k*k*(3-2*k);};
function spring(stiff,drag){let x=0,v=0;return {step(goal,dt){for(let left=dt;left>1e-6;left-=1/120){const h=min(left,1/120);v+=((goal-x)*stiff-v*drag)*h;x+=v*h;}return x;},kick(by){v+=by;},reset(){x=v=0;},get at(){return x;}};}

export function createBody(rig){
 const pitch=spring(150,17),bank=spring(120,15),lead=spring(170,20),squash=spring(260,17),turn=spring(210,22);
 let posed='',tuck=0;
 const arms=name=>{if(posed===name)return;posed=name;rig.gesture(name||'sides',name?600:0);};
 // What just happened to it, from the motor's own list.
 function react(events){
  for(const e of events){
   if(e.kind==='jump')squash.kick(3.4);else if(e.kind==='again')squash.kick(4.2);
   else if(e.kind==='land'){squash.kick(-1.6-5.4*min(1,e.speed/18));if(e.speed>15)rig.face.mood('ouch',.35);}
   else if(e.kind==='splash')squash.kick(-3.5);
   else if(e.kind==='dash'){squash.kick(-2.4);rig.face.mood('wide',.4);}
   else if(e.kind==='swing'){posed='';rig.face.mood('ouch',.24);}
   else if(e.kind==='hit'||e.kind==='bump')squash.kick(-3);
  }
 }
 return {react,
  get tuck(){return tuck;},
  // Lets go of the robot: the arms go back to their own poses.
  rest(){arms('');for(const s of [pitch,bank,lead,squash,turn])s.reset();tuck=0;for(const arm of rig.arms)arm.sway=0;},
  pose(s,dt,{reduced=false}={}){
   const run=min(1.2,s.speed/MOVE.run),flying=!s.grounded,dashing=s.dash>0,wet=s.swim>.5,hit=s.attack,blow=hit&&MOVE.punches[hit.index];
   if(reduced){rig.spine.rotation.set(0,0,0);return;}
   // Pitch: into the run and the push of it, back in a skid, level in the air.
   const forward=dashing?.52:s.skid>0?-.42:flying?.1*run-clamp(s.vy*.016,-.16,.2):(wet?.1:.17)*run+clamp(s.push*.0085,-.2,.2);
   rig.spine.rotation.x=pitch.step(forward+(hit&&hit.index<2?.16*sin(PI*min(1,hit.age/blow.time)):0),dt);
   rig.spine.rotation.z=bank.step(clamp(-s.turn*s.speed*.0125,-.46,.46)*(flying?.6:1),dt);
   rig.head.rotation.y=lead.step(hit?0:clamp(s.turn*.055,-.42,.42),dt);
   // Squash and stretch, volume kept.
   const q=clamp(squash.step(flying?clamp(abs(s.vy)*.006,0,.09):0,dt),-.3,.26);rig.hips.scale.set(1-q*.5,1+q,1-q*.5+(dashing?.1:0));
   // Turns of the whole body: the twirl, the spinning blow, a shoulder thrown in.
   let yaw=0;
   if(s.twirl<.52)yaw+=PI*2*soft(s.twirl/.5);
   if(hit?.index===2)yaw+=PI*2*soft(hit.age/(blow.time*.92));
   const swing=hit&&hit.index<2?(hit.index?1:-1)*(hit.age<blow.hit+.05?-.25+.85*soft(hit.age/(blow.hit+.03)):.6*(1-soft((hit.age-blow.hit-.05)/.14))):0;
   rig.hips.rotation.y+=wrap(yaw)+turn.step(swing,dt);
   // Arms: fists, trailing in a dash, spread in the air, swinging in a run.
   arms(hit?['punchRight','punchLeft','whirl'][hit.index]:dashing||s.dashed<.32?'trail':flying&&s.air>.06?s.vy>-3?'rise':'glide':'');
   tuck+=((dashing?1:0)-tuck)*ease(dashing?26:9,dt);
   const beat=(rig.gait?.phase||0)*PI*2,going=flying||wet||hit?0:min(1,run*1.5);for(const arm of rig.arms)arm.sway=(arm.sway||0)+(arm.side*sin(beat)*(.18+.62*soft(run))*going-(arm.sway||0))*ease(18,dt);
  }};
}
