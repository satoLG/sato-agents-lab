import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../static/vendor/three.module.min.js';
import {createThings} from '../static/js/home-things.js';
import {LOOSE_THINGS,FURNITURE,headroom,inHouse,plantSeaside,seasideObstacles,walkHeight} from '../static/js/seaside-layout.js';
import {gapTo} from '../static/js/robot-motor.js';

const HALF={cushion:{x:.25,y:.08,z:.25},book:{x:.088,y:.019,z:.122}};
const model=kind=>()=>({root:new T.Group(),half:HALF[kind],squash(){},lay(){},dispose(){}});
const room=()=>{const told=[];return {told,things:createThings(new T.Group(),{cushion:model('cushion'),book:model('book')},{obstacles:seasideObstacles(plantSeaside()),floor:walkHeight,ceiling:headroom,water:()=>null,move:(kind,detail)=>told.push({kind,...detail})})};};

test('the cushions and books lie on the open floor of the house',()=>{
 for(const {kind,x,z} of LOOSE_THINGS){assert.ok(inHouse(x,z));for(const [name,box] of Object.entries(FURNITURE))if(box.minX!==undefined)assert.ok(gapTo(box,x,z)>HALF[kind].x*.9,`${kind} ${x},${z} in the ${name}`);}
 const {things}=room();for(let i=0;i<120;i++)things.step(1/60,{x:0,y:-50,z:0,vx:0,vz:0,playing:false});
 things.list.forEach((b,i)=>assert.ok(Math.hypot(b.x-LOOSE_THINGS[i].x,b.z-LOOSE_THINGS[i].z)<.03&&b.y<.12,`${i}: ${b.x},${b.y},${b.z}`));
});
test('the hand button takes, then always throws, and each step is heard',()=>{
 const {things,told}=room(),{x,z}=LOOSE_THINGS[0],robot={x,y:walkHeight(x,z-.6),z:z-.6,yaw:0,vx:0,vy:0,vz:0,playing:true};
 things.step(1/60,robot);assert.equal(things.reach(),'grab:cushion');assert.equal(things.reach(.1),null,'a door closer by comes first');
 assert.ok(things.interact('grab:cushion'));for(let i=0;i<30;i++)things.step(1/60,robot);
 assert.equal(things.reach(.1),'throw:cushion');assert.ok(things.interact('throw:cushion'));for(let i=0;i<150;i++)things.step(1/60,robot);
 const [grab,thrown,thud]=told;assert.equal(grab.kind,'grab');assert.equal(grab.what,'cushion');assert.equal(thrown.kind,'throw');assert.ok(thrown.speed>4);
 assert.equal(thud.kind,'thud');assert.ok(thud.speed>.9&&Number.isFinite(thud.at.x)&&Math.hypot(things.list[0].x-x,things.list[0].z-z)>1);
});
