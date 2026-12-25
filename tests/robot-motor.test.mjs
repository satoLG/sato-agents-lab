import test from 'node:test';
import assert from 'node:assert/strict';
import {allowedPosition,slideAround} from '../static/js/home-navigation.js';
import {FLOAT as DEEP} from '../static/js/forest-layout.js';
import {SCENE_SCALE} from '../static/js/scene-scale.js';
import {FLOAT,HEIGHT,MOVE,createMotor,groundOf} from '../static/js/robot-motor.js';

const DT=1/60,open={minX:-200,maxX:200,minZ:-200,maxZ:200,obstacles:[]};
const field=(more={},area={})=>groundOf({navigation:{...open,...area},...more},{allowedPosition,slideAround});
function run(motor,ground,seconds,stick={},each){
 const seen=[];for(let t=0;t<seconds-1e-6;t+=DT){const events=motor.step(DT,typeof stick==='function'?stick(t):stick,ground);seen.push(...events.map(e=>({...e,t})));each?.(motor.state,t);}
 return seen;
}
const kinds=events=>events.map(e=>e.kind);

test('how far the stick goes is how fast it goes, from a stroll to a run',()=>{
 const speeds=[.25,.55,.8,1].map(amount=>{const motor=createMotor();run(motor,field(),2,{z:amount});return motor.state.speed;});
 for(let i=1;i<speeds.length;i++)assert.ok(speeds[i]>speeds[i-1]+.5,speeds.join());
 assert.ok(Math.abs(speeds[1]-MOVE.walk)<.1&&Math.abs(speeds[3]-MOVE.run)<.1);assert.ok(MOVE.walk>3.6&&MOVE.run>2*3.5,'faster than it used to be');
 // Full on, it takes a moment to get there: a walk that breaks into a run.
 const motor=createMotor();run(motor,field(),.2,{z:1});assert.ok(motor.state.speed>1.5&&motor.state.speed<MOVE.run*.8);
 run(motor,field(),.6,{});assert.ok(motor.state.speed<.05,'it does not keep sliding');
});

test('a jump goes higher the longer it is held, a second one goes on from there and there is no third',()=>{
 const top=(hold,again)=>{const motor=createMotor();let high=0;motor.jump();const events=run(motor,field(),2.5,t=>{if(t>=hold)motor.jump(false);if(again&&t>.4&&t<.4+DT)motor.jump();if(again&&t>.8&&t<.8+DT)motor.jump();return {};},s=>{high=Math.max(high,s.y);});return {high,events:kinds(events)};};
 const tap=top(.05),full=top(1),twice=top(1,true);
 assert.ok(tap.high>.5&&tap.high<full.high*.7,`${tap.high} ${full.high}`);assert.ok(full.high>1.7&&full.high<2.3);assert.ok(twice.high>full.high+1.2);
 assert.deepEqual(full.events,['jump','land']);assert.deepEqual(twice.events,['jump','again','land']);
});

test('a press just before landing or just after a ledge still jumps',()=>{
 const early=createMotor();early.jump();let pressed=false;
 const events=run(early,field(),2.4,()=>{const s=early.state;if(!pressed&&!s.grounded&&s.jumps===2&&s.vy<0&&s.y<1.2){pressed=true;early.jump();}else if(s.jumps===1&&s.vy<1)early.jump();return {};});
 assert.ok(kinds(events).filter(k=>k==='jump').length>=2,kinds(events).join());
 const ledge=createMotor();ledge.place(0,2,0);let left=0;const cliff=field({groundHeight:(x,z)=>z<2?2:0});
 const off=run(ledge,cliff,2.5,()=>{if(!ledge.state.grounded&&!left){left=1;ledge.jump();}return {z:1};});
 assert.equal(off[0].kind,'jump');assert.ok(Math.abs(ledge.state.y)<1e-6);
});

test('the dash is a burst that rests in between, once in the air',()=>{
 const motor=createMotor();motor.dash();run(motor,field(),.25);const far=motor.state.z;assert.ok(far>2.8&&far<4,String(far));
 motor.dash();assert.deepEqual(kinds(run(motor,field(),.1)),[]);
 run(motor,field(),1);motor.jump();run(motor,field(),.3);motor.dash();const height=motor.state.y;run(motor,field(),.15);assert.ok(Math.abs(motor.state.y-height)<.05,'level while it lasts');
 // Into a wall it stops there.
 const wall=createMotor();wall.dash();assert.ok(kinds(run(wall,field({},{maxZ:2.5}),.4)).includes('bump'));assert.ok(wall.state.z<=1.6);
});

test('it slides before turning back on itself at a run, not at a stroll',()=>{
 const turn=amount=>{const motor=createMotor();run(motor,field(),1.4,{z:amount});const events=run(motor,field(),1,{z:-amount});assert.ok(motor.state.vz<0&&Math.abs(Math.abs(motor.state.yaw)-Math.PI)<.2);return kinds(events);};
 assert.deepEqual(turn(1),['skid']);assert.deepEqual(turn(.5),[]);
});

test('three punches in a row, felt by what stands in front',()=>{
 const motor=createMotor(),tree=field({},{obstacles:[{x:0,z:3.2,radius:.5}]});motor.place(0,0,1.6);
 const events=run(motor,tree,1.2,t=>{if(Math.abs(t%.3)<DT)motor.hit();return {};});
 assert.deepEqual(events.filter(e=>e.kind==='swing').slice(0,3).map(e=>e.index),[0,1,2]);assert.ok(events.some(e=>e.kind==='hit'));assert.ok(!events.some(e=>e.kind==='punch'));
 const air=createMotor();air.hit();assert.deepEqual(kinds(run(air,field(),.4)),['swing','punch']);assert.ok(air.state.z>.2,'it steps into the blow');
});

test('it walks on the bottom while it can stand and floats where the water is deep',()=>{
 // A beach that sinks away towards +z, with the water at 0.
 const bed=z=>-Math.max(0,z*.2),depth=(x,z)=>-bed(z),floatAt=(x,z)=>{const d=depth(x,z),k=Math.min(1,Math.max(0,(d-FLOAT.from)/(FLOAT.to-FLOAT.from)));return bed(z)*(1-k)+.05*k;};
 const sea=field({groundHeight:floatAt,waterDepth:depth}),motor=createMotor();let low=0;
 const events=run(motor,sea,4,{z:1},s=>{low=Math.min(low,s.y);});
 assert.ok(low<-.25,'feet on the bottom first');assert.ok(motor.state.swim===1&&Math.abs(motor.state.y-.05)<.03);assert.ok(motor.state.speed<=MOVE.swim+.05);assert.ok(kinds(events).includes('swim'));
 motor.jump();const jump=kinds(run(motor,sea,3));assert.equal(jump[0],'jump');assert.ok(jump.includes('splash')&&!jump.includes('land'));assert.ok(Math.abs(motor.state.y-.05)<.1);
});

test('it can stand on what has a top, slips off its edge and stays under a ceiling',()=>{
 const room=field({headroom:()=>3.6},{obstacles:[{minX:-1,maxX:1,minZ:3,maxZ:5,top:1}]}),motor=createMotor();
 run(motor,room,1.5,{z:.5});assert.ok(motor.state.z<2.2,'from the floor it is in the way');
 motor.jump();let high=0;run(motor,room,1.2,{z:.5},s=>{high=Math.max(high,s.y);});assert.ok(high+HEIGHT<=3.6+1e-6);
 assert.ok(Math.abs(motor.state.y-1)<1e-6);assert.ok(motor.state.z>2.5&&motor.state.z<5.5);
 run(motor,room,2.5,{x:1});assert.ok(Math.abs(motor.state.y)<1e-6&&room.allowed(motor.state.x,motor.state.z,0),`${motor.state.x} ${motor.state.y}`);
});

test('the motor floats at the depth the scenarios float at',()=>{
 assert.ok(Math.abs(FLOAT.from-DEEP[0]*SCENE_SCALE)<1e-9&&Math.abs(FLOAT.to-DEEP[1]*SCENE_SCALE)<1e-9);
});

test('nobody gets stuck behind a trunk, however straight they walk at it',()=>{
 for(const off of [0,.01,-.01,.2,-.3])for(const radius of [.2,.35,.6]){
  const motor=createMotor();motor.state.x=off;motor.state.z=-4;run(motor,field({},{obstacles:[{x:0,z:0,radius}]}),2.4,{z:1});assert.ok(motor.state.z>3,`stuck at ${motor.state.z} (${off}, ${radius})`);
 }
});
