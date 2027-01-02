import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BALL,COURT_SIZE,RULES,createRally,passes,pressure,toss,untilTouch} from '../static/js/volley.js';

const seeded=(n=7)=>()=>{n=(n*16807)%2147483647;return n/2147483647;},DT=1/60;
// Plays like a visitor: runs to the shadow at `speed` and hits when the ball is low.
function play(seconds,{speed=3.5,hits=true,seed=7,dt=DT}={}){
 const rally=createRally({random:seeded(seed)}),robot={x:2,y:0,z:0},log=[];rally.start();
 for(let t=0;t<seconds;t+=dt){const s=rally.state;
  if(s.to==='robot'){const dx=s.spot.x-robot.x,dz=s.spot.z-robot.z,d=Math.hypot(dx,dz),go=Math.min(d,speed*dt);if(d>1e-6){robot.x+=dx/d*go;robot.z+=dz/d*go;}if(hits&&s.eta<.25&&s.pressed>.4)rally.press();}
  log.push(...rally.step(dt,robot));
  assert.ok(Number.isFinite(s.ball.x+s.ball.y+s.ball.z));}
 return {rally,log,robot};
}
test('a toss reaches its spot over the net',()=>{
 const from={x:2,y:1,z:-1},v=toss(from,{x:-2.5,z:1},2.6);assert.ok(passes(from,v));
 assert.ok(Math.abs(from.x+v.vx*v.time+2.5)<1e-9);assert.ok(Math.abs(from.y+v.vy*v.time-BALL.gravity*v.time**2/2-BALL.r)<1e-9);
});
test('who runs to the ball and hits it keeps it up, and the count goes up',()=>{
 for(const seed of [7,31,99]){const {rally,log}=play(60,{seed});const best=Math.max(...log.map(e=>e.count));assert.ok(best>=15,`${best}`);assert.ok(rally.playing);}
});
test('it lands on the robot\'s own half, and is always within a run',()=>{
 for(const seed of [3,11,23]){const rally=createRally({random:seeded(seed)}),robot={x:2,y:0,z:0};rally.start();
  let most=0;for(let t=0;t<90;t+=DT){const s=rally.state;most=Math.max(most,s.count);for(const e of rally.step(DT,robot))if(e.by==='kid'||e.kind==='serve'){const d=Math.hypot(s.spot.x-robot.x,s.spot.z-robot.z)-RULES.reach;assert.ok(s.spot.x>.5&&s.spot.x<COURT_SIZE.long&&Math.abs(s.spot.z)<COURT_SIZE.wide);assert.ok(d/3.7<s.flight-.3,`${d} in ${s.flight}`);}
   if(s.to==='robot'&&s.eta<.2){robot.x=s.spot.x;robot.z=s.spot.z;rally.press();}}
  assert.ok(most>20);}
 assert.ok(pressure(0)===0&&pressure(40)>.9);
});
test('not hit, it falls, the count starts again and the child serves',()=>{
 const {rally,log}=play(12,{hits:false});const kinds=log.map(e=>e.kind);assert.ok(kinds.filter(k=>k==='down').length>=2);assert.ok(kinds.filter(k=>k==='serve').length>=2);assert.equal(rally.state.count,0);
});
test('pressed far from the ball nothing happens, and walking off ends the game',()=>{
 const rally=createRally({random:seeded()}),robot={x:3.6,y:0,z:-2};rally.start();let hit=0;
 for(let t=0;t<2;t+=DT){if(Math.hypot(rally.state.ball.x-robot.x,rally.state.ball.z-robot.z)>1.2)rally.press();hit+=rally.step(DT,{x:3.9,y:0,z:9}).filter(e=>e.kind==='hit').length;}
 assert.equal(hit,0);const told=[];for(let t=0;t<RULES.join+RULES.leave;t+=DT)told.push(...rally.step(DT,{x:9,y:0,z:9}));assert.ok(!rally.playing);assert.equal(told.at(-1).kind,'left');
});
test('the child winds up before it serves, and its arms know when the ball comes',()=>{
 const {log}=play(8);const wind=log.findIndex(e=>e.kind==='wind'),serve=log.findIndex(e=>e.kind==='serve');assert.ok(wind>=0&&serve===wind+1);
 const rally=createRally({random:seeded(5)}),robot={x:2,y:0,z:0};rally.start();let soon=Infinity,hits=0;
 for(let t=0;t<30;t+=DT){const s=rally.state;if(s.to==='robot'&&s.eta<.2){robot.x=s.spot.x;robot.z=s.spot.z;rally.press();}
  for(const e of rally.step(DT,robot))if(e.by==='kid'){hits++;assert.ok(soon<.03,`${soon}`);}soon=untilTouch(rally.state);}
 assert.ok(hits>5);
});
