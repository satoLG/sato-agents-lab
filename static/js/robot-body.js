// How the robot's body carries what its motor does (robot-motor.js) while it is
// played: it leans into a start, banks into a curve with the head leading it,
// stretches as it leaps, squashes as it lands, twirls in a second jump and
// throws itself into a punch. Springs, so every pose runs a little over and
// settles. In open water the whole of it leans about its waist: a little boat
// with its feet for a propeller, a swimmer under the surface, a spear on its way
// down. No three.js here; it only turns the rig's bones.
import {MOVE,clamp,ease,wrap} from './robot-motor.js';
const {abs,min,sin,cos,atan2,hypot,PI}=Math,WAIST=1,BOATING=1.14,PLANE=.3,soft=k=>{k=clamp(k,0,1);return k*k*(3-2*k);};
function spring(stiff,drag){let x=0,v=0;return {step(goal,dt){for(let left=dt;left>1e-6;left-=1/120){const h=min(left,1/120);v+=((goal-x)*stiff-v*drag)*h;x+=v*h;}return x;},kick(by){v+=by;},reset(){x=v=0;},get at(){return x;}};}

export function createBody(rig){
 const pitch=spring(150,17),bank=spring(120,15),lead=spring(170,20),squash=spring(260,17),turn=spring(210,22);
 let posed='',tuck=0,lean=0,bore=0,rocking=0,planing=0,ahead=0;
 const arms=name=>{if(posed===name)return;posed=name;rig.gesture(name||'sides',name?600:0);};
 // What just happened to it, from the motor's own list.
 function react(events){
  for(const e of events){
   if(e.kind==='jump')squash.kick(3.4);else if(e.kind==='again')squash.kick(4.2);
   else if(e.kind==='land'){squash.kick(-1.6-5.4*min(1,e.speed/18));if(e.speed>15)rig.face.mood('ouch',.35);}
   else if(e.kind==='splash')squash.kick(e.slam?2.6:-3.5);
   else if(e.kind==='slam'){squash.kick(-2.6);posed='';rig.face.mood('ouch',.5);}
   else if(e.kind==='pound'){squash.kick(-8);rig.face.mood('ouch',.35);}
   else if(e.kind==='bottom')squash.kick(-4.5);
   else if(e.kind==='dive'){squash.kick(2.2);rig.face.mood('wide',.5);}
   else if(e.kind==='stroke')squash.kick(1.6);
   else if(e.kind==='breach'){squash.kick(3.8);rig.face.mood('happy',.9);}
   else if(e.kind==='dash'){squash.kick(-2.4);rig.face.mood('wide',.4);}
   else if(e.kind==='swing'){posed='';rig.face.mood('ouch',.24);}
   else if(e.kind==='hit'||e.kind==='bump')squash.kick(-3);
  }
 }
 return {react,
  get tuck(){return tuck;},
  // Leans the whole rig, its waist staying where it is. Out of the playable
  // mode (`s` null) it straightens up.
  lean(s,dt,time,reduced=false){
   const root=rig.root,shift=rig.shift;root.position.x-=shift.x;root.position.z-=shift.z;let goal=0,rate=5;
   if(s&&!reduced){
    const flow=hypot(s.vx,s.vz),v=hypot(flow,s.vy);
    if(s.slam==='dive'){goal=2.85*soft(s.slammed/(MOVE.hang*1.5));rate=40;}
    else if(s.slam==='pound'){goal=PI*2*soft(s.slammed/.3);lean=goal;}
    else if(s.under){goal=min(2.85,atan2(flow,s.vy+.15*v))*soft(v/2.6);rate=s.plunge?16:4.6;}
    else goal=BOATING*s.boat*soft(s.speed/2.4);
    if(!s.slam&&lean>4)lean-=PI*2;
    // Carried by the water and at rest, it rocks with it.
    rocking+=((s.swim>.5?1-s.boat*.6:0)-rocking)*ease(3,dt);
    // Going straight for the bottom it bores its way down.
    if(s.slam==='dive'||s.plunge)bore+=dt*15;else bore=wrap(bore)*Math.exp(-6*dt);
   }else{rocking*=Math.exp(-4*dt);bore=0;if(lean>4)lean-=PI*2;}
   // At speed it comes up out of the water, its blades just under it.
   planing+=((s&&!reduced&&!s.under&&s.grounded?PLANE*s.boat*soft(s.speed/4):0)-planing)*ease(4,dt);
   lean+=(goal-lean)*ease(rate,dt);if(!goal&&abs(lean)<1e-3)lean=0;
   root.rotation.order='YXZ';root.rotation.x+=lean+rocking*.055*sin(time*1.45);root.rotation.z+=rocking*.07*sin(time*1.05+.8);
   const back=-WAIST*sin(lean),yaw=root.rotation.y;root.position.y+=WAIST*(1-cos(lean))+planing;shift.x=sin(yaw)*back;shift.z=cos(yaw)*back;root.position.x+=shift.x;root.position.z+=shift.z;
   // It looks where it goes, not at the water under its chin: flat out below the
   // surface its face is straight ahead.
   ahead+=((s?.under?1:0)-ahead)*ease(5,dt);
   if(lean)rig.head.rotation.x-=clamp(lean*(.72+.25*ahead),-.4,1.12+.3*ahead)*(lean>PI?0:1);
  },
  // Lets go of the robot: the arms go back to their own poses.
  rest(){arms('');for(const s of [pitch,bank,lead,squash,turn])s.reset();tuck=lean=bore=rocking=planing=ahead=0;for(const arm of rig.arms)arm.sway=0;},
  pose(s,dt,{reduced=false}={}){
   const run=min(1.2,s.speed/MOVE.run),flying=!s.grounded,dashing=s.dash>0,wet=s.swim>.5,hit=s.attack,blow=hit&&MOVE.punches[hit.index];
   if(reduced){rig.spine.rotation.set(0,0,0);return;}
   // Pitch: into the run and the push of it, back in a skid, level in the air.
   const forward=s.under?clamp(s.push*.006,-.15,.15):dashing?.52:s.skid>0?-.42:flying?.1*run-clamp(s.vy*.016,-.16,.2):(wet?.1*(1-s.boat):.17)*run+clamp(s.push*.0085,-.2,.2);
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
   rig.hips.rotation.y+=wrap(yaw+bore)+turn.step(swing,dt);
   // Arms: fists, trailing in a dash, spread in the air, swinging in a run.
   arms(hit?['punchRight','punchLeft','whirl'][hit.index]:dashing||s.dashed<.32?'trail':s.slam==='dive'||s.plunge?'rise':s.slam?'trail':s.under?hypot(s.vx,s.vz)>1.6?'trail':'glide':s.boat>.5?'trail':flying&&s.air>.06?s.vy>-3?'rise':'glide':'');
   tuck+=((dashing?1:0)-tuck)*ease(dashing?26:9,dt);
   const beat=(rig.gait?.phase||0)*PI*2,going=flying||wet||hit?0:min(1,run*1.5);for(const arm of rig.arms)arm.sway=(arm.sway||0)+(arm.side*sin(beat)*(.18+.62*soft(run))*going-(arm.sway||0))*ease(18,dt);
  }};
}
