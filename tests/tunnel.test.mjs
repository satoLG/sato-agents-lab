import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../static/vendor/three.module.min.js';
import {allowedPosition,slideAround} from '../static/js/home-navigation.js';
import {createMotor,groundOf} from '../static/js/robot-motor.js';
import {navigationInWorld} from '../static/js/scene-scale.js';
import {createSanctuary,HALL} from '../static/js/santuario.js';
import {BOUNDS,TUNNEL,intoTunnel,plantSteps,seasideObstacles} from '../static/js/seaside-layout.js';
import {whole} from '../static/js/in-slices.js';
import {DOOR_SECONDS,createTunnel} from '../static/js/home-tunnel.js';
import {AWAY,NEAR,createPassage} from '../static/js/home-passage.js';
import {before,createCrossing,framing} from '../static/js/home-crossing.js';

const mesh=geometry=>new T.Mesh(geometry,new T.MeshBasicMaterial()),house={parts:{},lit:mesh,thing:mesh,finish:mesh};
const planted=seasideObstacles(whole(plantSteps())),at=(across,into)=>({x:TUNNEL.x+across*Math.cos(TUNNEL.yaw)+into*Math.sin(TUNNEL.yaw),z:TUNNEL.z-across*Math.sin(TUNNEL.yaw)+into*Math.cos(TUNNEL.yaw)});
function place(){
 const told=[],tunnel=createTunnel(createSanctuary(house),{move:(kind,detail)=>told.push([kind,detail])});
 const navigation=navigationInWorld({...BOUNDS,obstacles:[...planted,...tunnel.obstacles],inside:tunnel.walkable});
 const ground=groundOf({navigation,groundHeight:(x,z)=>tunnel.floor(x/2,z/2)*2,headroom:(x,z)=>tunnel.headroom(x/2,z/2)*2},{allowedPosition,slideAround}),motor=createMotor();
 const stand=(across,into)=>{const p=at(across,into);motor.place(p.x*2,ground.floor(p.x*2,p.z*2),p.z*2,0);};
 const go=(across,into,seconds=8)=>{const goal=at(across,into);for(let t=0;t<seconds;t+=1/60){const dx=goal.x*2-motor.state.x,dz=goal.z*2-motor.state.z,d=Math.hypot(dx,dz);if(d<.3)break;motor.step(1/60,{x:dx/d*.7,z:dz/d*.7},ground);}return intoTunnel(motor.state.x/2,motor.state.z/2);};
 const robot=()=>({x:motor.state.x/2,z:motor.state.z/2,playing:true}),pass=seconds=>{for(let t=0;t<seconds;t+=1/30){tunnel.play(robot());tunnel.step(1/30,robot());}};
 return {tunnel,told,stand,go,pass};
}

test('the doors keep the robot out until they are open, and nobody is shut in',()=>{
 const {tunnel,told,stand,go,pass}=place();stand(0,-3);
 assert(go(0,4)[1]<TUNNEL.shut,'shut');pass(.1);assert.equal(tunnel.reach(),'tunnel-door');assert.equal(tunnel.isOpen('tunnel-door'),false);
 tunnel.interact('tunnel-door');assert.deepEqual(told.at(-1)[0],'door');assert.equal(told.at(-1)[1].open,true);
 pass(DOOR_SECONDS*.4);assert(go(0,4,2)[1]<TUNNEL.shut,'still opening');
 pass(DOOR_SECONDS);assert(go(0,4)[1]>3.7,'open');pass(.1);assert.equal(tunnel.reach(),null,'from within it cannot be shut');
 go(0,-2);pass(.1);tunnel.interact('tunnel-door');assert.equal(told.at(-1)[1].open,false);assert(go(0,4,3)[1]<TUNNEL.shut,'shut at once');
});

test('the hall is walked up to the black, which lets in only who said yes',()=>{
 const {tunnel,stand,go,pass}=place();stand(0,0);tunnel.interact('tunnel-door');pass(3);
 assert(go(0,HALL.z1+2,14)[1]<HALL.z1,'nobody said yes');assert(go(0,HALL.z1+2,2)[1]>HALL.z1-1,'the steps are climbed');
 for(const s of [-1,1]){stand(s*3.6,6);assert(Math.abs(go(s*8,6,5)[0])<HALL.half,'the walls');}
 stand(0,HALL.z1-1);tunnel.passage.pass(true);assert(go(0,HALL.z1+2.3,6)[1]>HALL.z1+2,'through');tunnel.passage.pass(false);
});

test('the lens stays in the hall, and does not look through its doors when they are shut',()=>{
 const {tunnel,stand,pass}=place(),see=(a,b,h=1)=>tunnel.block({...at(...a),y:TUNNEL.y+h},{...at(...b),y:TUNNEL.y+h});
 stand(0,0);pass(.1);assert(see([0,0],[0,6])<1);assert.equal(see([0,0],[0,-5]),1);tunnel.interact('tunnel-door');pass(3);
 assert.equal(see([0,0],[0,6]),1);assert.equal(see([0,8],[0,3]),1);assert(see([3,8],[9,8])<.5);assert(see([0,8],[0,8],9)<1);
 assert(tunnel.gloom(at(0,8).x,at(0,8).z)>.7);assert.equal(tunnel.gloom(0,0),0);assert(tunnel.room(at(0,8).x,at(0,8).z).closed);
 const {area,candle,dark}=tunnel.hear(at(0,8).x,at(0,8).z);assert.equal(area,'shrine');assert(candle<4&&Math.abs(dark-(HALL.z1-8))<.01);assert.deepEqual(tunnel.hear(0,0),{});
});

const settle=()=>new Promise(done=>setImmediate(done));
test('the passage asks once each time one comes to it, and goes only with a yes',async()=>{
 let answer='no',asked=0;const crossed=[],passage=createPassage({at:{x:0,y:0,z:0,yaw:0,half:.8,top:2.9},to:'room'}),near={x:0,z:1,playing:true},far={x:0,z:AWAY+1,playing:true};
 passage.meet({talk:{ask:async()=>{asked++;return answer;}},cross:way=>crossed.push(way.to)});
 passage.step(far);assert.equal(passage.reach(),null);assert(near.z<NEAR);passage.step(near);await settle();passage.step(near);await settle();
 assert.equal(asked,1);assert.equal(crossed.length,0);assert.equal(passage.reach(),'passage');
 passage.step(far);passage.step(near);await settle();assert.equal(asked,2);answer='yes';assert(passage.interact('passage'));await settle();assert.deepEqual(crossed,['room']);
 passage.arrived();passage.step(near);await settle();assert.equal(asked,3,'just arrived, it does not ask');
});

// The crossing with everything about it pretended, second by second.
function stageOf(load,still=false){
 const log=[],robot={x:0,z:2},dark={value:0,to(v,s=.8){const from=dark.value,t0=clock;dark.run=()=>{const k=Math.min(1,(clock-t0)/s);dark.value=from+(v-from)*k;};return Promise.resolve();},set(v){dark.run=null;dark.value=v;},dispose(){}};let clock=0,push=null;
 const other={passage:{at:{x:100,y:0,z:100,yaw:0,half:1.64,top:5.74},pass:on=>log.push(`there ${on}`)},arrived(){}};
 const crossing=createCrossing({dark,load:()=>load(other),change(kind,at){log.push(kind);assert.equal(dark.value,1,'it is changed in the dark');Object.assign(robot,{x:at.x,z:at.z});},film(v){if(v)for(const p of [v.eye,v.at])for(const q of Object.values(p))assert(Number.isFinite(q));log.film=v;},steer(v){push=v;},rest(v){log.rest=v;},robot:()=>robot,lens:()=>[.46,46],move:(kind,{phase})=>log.push(phase),reduced:()=>still});
 const run=async seconds=>{for(let t=0;t<seconds;t+=1/30){clock+=1/30;dark.run?.();crossing.step(1/30);if(push){robot.x+=push.x*.2;robot.z+=push.z*.2;}await settle();}};
 return {crossing,log,robot,dark,run,from:{x:0,y:0,z:0,yaw:0,half:1.64,top:5.74}};
}
test('the crossing changes the place in the dark and gives the robot back on the other side',async()=>{
 for(const still of [false,true]){
  const s=stageOf(async other=>other,still),over=s.crossing.cross({from:s.from,to:'overlook',pass:on=>s.log.push(`here ${on}`)});
  assert.equal(await s.crossing.cross({from:s.from,to:'overlook',pass(){}}),false,'one at a time');await s.run(12);assert.equal(await over,true);
  assert.deepEqual([...s.log],['here true','enter','there true','overlook','arrive','there false','here false']);
  assert(s.robot.z>103.5,'out of the dark');assert.equal(s.dark.value,0);assert.equal(s.log.film,null);assert.equal(s.log.rest,false);assert.equal(s.crossing.active,false);
 }
});
test('without the other side it comes back out the way it went in',async()=>{
 const s=stageOf(async()=>{throw new Error('offline');}),over=s.crossing.cross({from:s.from,to:'overlook',pass(){}});await s.run(14);
 assert.equal(await over,false);assert(s.robot.z>4);assert.equal(s.dark.value,0);assert.equal(s.log.rest,false);
});
test('the black fills the lens when the sheet goes, on a phone and on a desk',()=>{
 for(const aspect of [.46,1,1.78]){const size={half:1.64,top:5.74},{near,far}=framing(aspect,46,size),t=Math.tan(23*Math.PI/180);assert(near*t*aspect<size.half&&near*t<size.top/2&&far>near);}
 const p=before({x:1,z:2,yaw:Math.PI/2},3);assert(Math.abs(p.x-4)<1e-9&&Math.abs(p.z-2)<1e-9);
});
