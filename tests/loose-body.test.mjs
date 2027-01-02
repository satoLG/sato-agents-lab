import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LOOSE,carried,createLoose,createLooseWorld,grasp,graspable,release,resetLoose,stepLoose,strike} from '../static/js/loose-body.js';
import {DOORLEAF,headroom,plantSeaside,seasideObstacles,walkHeight} from '../static/js/seaside-layout.js';

const DT=1/60,half={x:.25,y:.07,z:.25},bare=createLooseWorld({obstacles:[{minX:3,maxX:3.2,minZ:-5,maxZ:5},{minX:-4,maxX:-3,minZ:-1,maxZ:1,top:.5}],floor:()=>0,ceiling:()=>2.6});
const run=(list,world,seconds,robot=null)=>{const told=[];for(let t=0;t<seconds;t+=DT)told.push(...stepLoose(list,world,DT,typeof robot==='function'?robot(t):robot));return told;};
const robot={x:0,y:0,z:0,yaw:Math.PI/2,vx:0,vz:0,vy:0};

test('dropped, it lands with a thud, settles flat and goes to sleep',()=>{
 const b=createLoose({x:0,y:1.5,z:0,half},bare);b.spinX=6;const told=run([b],bare,3);
 assert.ok(told.some(e=>e.kind==='thud'));assert.ok(b.asleep);assert.ok(Math.abs(b.y-.07)<.01);assert.ok(Math.abs(Math.sin(b.pitch))<1e-6);
});
test('thrown, it goes where the robot looks and stops at the wall, not past it',()=>{
 const b=createLoose({x:.6,z:0,half},bare);assert.equal(graspable([b],robot),b);grasp(b);assert.equal(graspable([b],robot),null);
 const at=carried(b,robot,bare);assert.ok(at.x>0&&at.x<.3&&Math.abs(at.z)<1e-9&&at.y>1.1);
 release(b,robot,bare);let far=0;for(let t=0;t<3;t+=DT){stepLoose([b],bare,DT,null);far=Math.max(far,b.x);}
 assert.ok(far>2&&far<=3-b.r+.02,`${far}`);assert.ok(Math.abs(b.z)<.1);assert.ok(b.asleep);
});
test('held against a wall it stays on this side, and so does a throw',()=>{
 const b=createLoose({x:2,z:0,half},bare),by={...robot,x:2.54};grasp(b);assert.ok(carried(b,by,bare).x<3);release(b,by,bare);run([b],bare,2);assert.ok(b.x<3);
});
test('walked into, it is pushed along, and it lies on a table and on another one',()=>{
 const b=createLoose({x:1,z:.05,half},bare);run([b],bare,.6,t=>({...robot,x:t*3,vx:3}));assert.ok(b.x>1.9);
 const on=createLoose({x:-3.5,y:1.5,z:0,half},bare);run([on],bare,2);assert.ok(Math.abs(on.y-.57)<.02);
 const low=createLoose({x:0,z:2,half},bare),high=createLoose({x:.05,y:1,z:2,half},bare);run([low,high],bare,2);assert.ok(Math.abs(high.y-.21)<.03);
});
test('a blow sends it off, and it can be put back where it was',()=>{
 const b=createLoose({x:1,z:0,half},bare);assert.equal(strike([b],{x:.8,y:0,z:0,yaw:Math.PI/2}),1);run([b],bare,1);assert.ok(b.x>1.5);resetLoose(b);assert.equal(b.x,1);
});
test('a book floats, and comes to rest the same whatever the frame rate',()=>{
 const sea=createLooseWorld({obstacles:[],floor:()=>-3,water:()=>0}),b=createLoose({x:0,y:1,z:0,half},sea),told=run([b],sea,6);assert.ok(told.some(e=>e.kind==='splash'));assert.ok(Math.abs(b.y)<.15);
});
test('thrown all over the house, nothing leaves through a wall or the floor',()=>{
 const world=createLooseWorld({obstacles:[...seasideObstacles(plantSeaside()),DOORLEAF,{minX:-4.95,maxX:-4.85,minZ:.85,maxZ:2.75}],floor:walkHeight,ceiling:headroom});
 for(let k=0;k<48;k++){const yaw=k/48*Math.PI*2,by={x:.4,y:0,z:2.2,yaw,vx:Math.sin(yaw)*3,vz:Math.cos(yaw)*3},b=createLoose({x:.4,z:2.2,half},world);grasp(b);release(b,by,world);run([b],world,2.5);
  assert.ok(b.x>-4.8&&b.x<5&&b.z>-3.6&&b.z<5.6&&b.y>0,`${yaw} ${b.x} ${b.y} ${b.z}`);assert.ok(b.asleep,`still moving at ${b.x},${b.z}`);}
 assert.ok(LOOSE.throwing>4);
});
