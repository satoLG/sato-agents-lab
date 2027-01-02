import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../static/vendor/three.module.min.js';
import {allowedPosition,slideAround} from '../static/js/home-navigation.js';
import {HEIGHT,MOVE,createMotor,groundOf} from '../static/js/robot-motor.js';
import {SEA,groundHeight,plantSeaside,shoreDistance,waterDepth} from '../static/js/seaside-layout.js';
import {coastDistance} from '../static/js/coast-map.js';
import {ARCH,reefPlan,reefSteps} from '../static/js/seaside-reef.js';
import {createFish} from '../static/js/seaside-fish.js';
import {TREES,treeModels} from '../static/js/seaside-trees.js';
import {createRipples,rippleUniforms} from '../static/js/forest-water.js';
import {SPLASHES,createSplashes,lifeOf} from '../static/js/sea-stir.js';
import {bedMesh} from '../static/js/seaside-deep.js';

// Open water for the motor: its surface at 0, its bed where the test wants it.
const DT=1/60,DRAUGHT=1;
const sea=(floor=-10,{obstacles=[],swell=()=>0}={})=>{const bed=typeof floor==='function'?floor:()=>floor;return groundOf({navigation:{minX:-200,maxX:200,minZ:-200,maxZ:200,obstacles},groundHeight:(x,z)=>Math.max(bed(x,z),-DRAUGHT),waterDepth:(x,z)=>Math.max(0,-bed(x,z)),waterLevel:swell,bed,draught:DRAUGHT},{allowedPosition,slideAround});};
function run(motor,ground,seconds,stick={},each){const seen=[];for(let t=0;t<seconds-1e-6;t+=DT){seen.push(...motor.step(DT,stick,ground).map(e=>({...e,t})));each?.(motor.state,t);}return seen;}
const kinds=events=>events.map(e=>e.kind),afloat=(ground,y=-DRAUGHT)=>{const motor=createMotor();motor.place(0,y,0,0);run(motor,ground,1.5);return motor;};

test('at rest it floats on the swell, and going anywhere it is a fast boat',()=>{
 const swell=(x,z)=>.2*Math.sin(x*.3+z*.2),ground=sea(-10,{swell}),motor=afloat(ground);
 assert.equal(motor.state.under,false);assert.ok(Math.abs(motor.state.y+DRAUGHT)<.25,`it floats at ${motor.state.y}`);assert.ok(motor.state.boat<.05&&motor.state.speed<.05);
 run(motor,ground,2.5,{z:1});assert.ok(motor.state.boat>.9,'its feet are a propeller');assert.ok(motor.state.speed>MOVE.swim*1.15,`${motor.state.speed} m/s`);
 assert.ok(motor.state.y<swell(motor.state.x,motor.state.z)-.3,'still half in the water');
 // It glides on and is a float again.
 run(motor,ground,3);assert.ok(motor.state.boat<.05&&motor.state.speed<.6);
});

test('what falls in the water goes down, comes back up and settles',()=>{
 const ground=sea(),motor=afloat(ground);motor.jump(true);run(motor,ground,.35);motor.jump(true);let low=0,high=-9;
 const events=run(motor,ground,5,{},(s,t)=>{low=Math.min(low,s.y);if(t>1.9)high=Math.max(high,s.y);});
 assert.ok(kinds(events).includes('splash')&&!kinds(events).includes('land'));assert.ok(low<-DRAUGHT-.35,`down to ${low}`);assert.ok(high<1);assert.ok(Math.abs(motor.state.y+DRAUGHT)<.12&&!motor.state.under);
});

test('it dives only where the water is deep, swims below and surfaces again',()=>{
 const shallow=sea(-MOVE.dive*.8),wader=afloat(shallow);assert.equal(wader.state.deep,false,'no button to dive here');wader.dive(true);run(wader,shallow,.5);wader.dive(false);assert.equal(wader.state.under,false);
 const ground=sea(),motor=afloat(ground);assert.equal(motor.state.deep,true);motor.dive(true);const down=run(motor,ground,1.2);
 assert.ok(kinds(down).includes('dive')&&motor.state.under);assert.ok(motor.state.y<-3,`${motor.state.y}`);assert.ok(motor.state.y>=-10);
 motor.dive(false);run(motor,ground,1,{z:1});const from=motor.state.z,depth=motor.state.y;run(motor,ground,5,{z:1});assert.ok(motor.state.under&&motor.state.z-from>20,'it swims below');assert.ok(Math.abs(motor.state.y-depth)<.4,'and keeps its depth');
 run(motor,ground,5);assert.ok(motor.state.y>depth+.5,'left alone the water lifts it');
 motor.jump(true);const up=run(motor,ground,4);motor.jump(false);assert.ok(kinds(up).some(k=>k==='surface'||k==='breach'));run(motor,ground,2);assert.equal(motor.state.under,false);
});

test('a blow from the second jump goes straight to the bottom at sea, and pounds on land',()=>{
 const blow=(ground,y)=>{const motor=afloat(ground,y);motor.jump(true);run(motor,ground,.3);motor.jump(true);run(motor,ground,.15);motor.jump(false);assert.equal(motor.state.jumps,2);motor.hit();let low=9;const events=run(motor,ground,2,{},s=>{low=Math.min(low,s.y);});return {events,low,motor};};
 const wet=blow(sea(-9));assert.deepEqual(kinds(wet.events).filter(k=>/slam|splash|bottom|pound/.test(k)),['slam','splash','bottom']);assert.ok(wet.low<-8.9,`it only got to ${wet.low}`);assert.ok(wet.motor.state.under);
 // With a rock down there, that is the bottom.
 const rock=blow(sea(-9,{obstacles:[{x:0,z:0,radius:2,top:-6}]}));assert.ok(Math.abs(rock.low+6)<.1,`${rock.low}`);
 const dry=blow(sea(1),1);assert.ok(kinds(dry.events).includes('pound')&&!kinds(dry.events).includes('splash'));assert.equal(dry.motor.state.under,false);assert.ok(Math.abs(dry.low-1)<.01);
 // One jump and a blow is the blow it always was.
 const ground=sea(1),motor=afloat(ground,1);motor.jump(true);motor.jump(false);run(motor,ground,.3);motor.hit();assert.equal(kinds(run(motor,ground,.3)).includes('slam'),false);
});

test('the reef grows on the shelf of the island and leaves the open sea bare',()=>{
 const {list,rocks}=reefPlan(),living=list.filter(p=>!/rock|arch/.test(p.kind));
 assert.ok(living.length>300&&rocks.length>15);for(const kind of ['plates','branches','tubes','domes','kelp','weed','star'])assert.ok(living.some(p=>p.kind===kind),kind);
 for(const p of list){assert.ok(waterDepth(p.x,p.z)>1.2,`${p.kind} out of the water at ${p.x}, ${p.z}`);assert.ok(Math.abs(p.y-groundHeight(p.x,p.z))<1e-9);assert.ok(-shoreDistance(p.x,p.z)<70&&coastDistance(p.x,p.z)<-2,`${p.kind} out at sea`);}
 assert.ok(!list.some(p=>p.z<-75),'past the shelf there is only sand');
 // No rock sticks out, and there is a way through the arch.
 for(const o of rocks){assert.ok(o.top<SEA-.5);assert.ok(Math.hypot(o.x-ARCH.x,o.z-ARCH.z)-o.wide>1.2,'the arch is shut');}
});

test('the reef is a handful of light meshes, lighter still on weak machines',()=>{
 const weigh=share=>{const steps=reefSteps(share);let step;do step=steps.next();while(!step.done);const n=step.value.pieces.reduce((n,g)=>n+g.index.count/3,0);for(const g of step.value.pieces)assert.ok(g.attributes.position.array.every(Number.isFinite)&&g.boundingSphere.radius<30);return {n,pieces:step.value.pieces.length};};
 const full=weigh(1),less=weigh(.5);assert.ok(full.pieces<=32,`${full.pieces} meshes`);assert.ok(full.n<450000,`${full.n} triangles`);assert.ok(less.n<full.n*.8);
});

test('fish swim under water, turn where they go and shy away from the robot',()=>{
 const value=v=>({value:v}),uniforms={uForestTime:value(0),uForestNight:value(0),cameraLocal:value(new T.Vector3()),uSunk:value(-1)},{rocks}=reefPlan(),fish=createFish({uniforms},rocks),at=new T.Vector3(),m=new T.Matrix4();
 assert.ok(fish.meshes.length>=3);assert.ok(fish.meshes.reduce((n,o)=>n+o.count,0)>100);assert.ok(fish.meshes.reduce((n,o)=>n+o.count*(o.geometry.index?.count??o.geometry.attributes.position.count)/3,0)<60000);
 fish.show(true);const small=fish.meshes[0],spot=i=>{small.getMatrixAt(i,m);return at.setFromMatrixPosition(m).clone();};
 let t=0;const go=s=>{for(let k=0;k<s*30;k++)fish.tick(t+=1/30,1/30);};go(3);
 for(const mesh of fish.meshes)for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,m);at.setFromMatrixPosition(m);assert.ok(at.y<SEA&&at.y>groundHeight(at.x,at.z)-.05,`${mesh.name} at ${at.toArray()}`);}
 const before=spot(0);fish.mind({x:before.x+.3,y:before.y-.5,z:before.z,speed:6,under:true,plunge:0});go(.5);const scared=spot(0);assert.ok(scared.distanceTo(new T.Vector3(before.x+.3,before.y,before.z))>.8,'it does not care');fish.dispose();
});

test('a boat leaves a wake and no rings; a swimmer at rest leaves rings',()=>{
 const uniforms=rippleUniforms(),ripples=createRipples({uniforms},()=>true),rings=()=>uniforms.uRipples.value.filter(v=>v.w>0).length;
 for(let i=1;i<9;i++)ripples.visit({x:i,y:0,z:0},i*.2,true);assert.equal(rings(),0);for(let i=1;i<4;i++)ripples.visit({x:9+i,y:0,z:0},2+i*.2);assert.ok(rings()>=3);
});

test('the foam of a dive is there until it has faded, whatever else stirs the water',()=>{
 const slots=Array.from({length:SPLASHES},()=>new T.Vector4()),splashes=createSplashes(slots),dive=()=>slots.slice(0,splashes.live).some(s=>s.x===99);
 splashes.add(99,0,1,0);assert.ok(lifeOf(1)>4&&lifeOf(.2)<lifeOf(1));
 // Swimming off at once: small waves, far more of them than there is room for.
 for(let t=.05;t<lifeOf(1)-.05;t+=.05){splashes.settle(t);splashes.add(t,1,.2,t);assert.ok(splashes.live<=SPLASHES);const left=1-t/lifeOf(1);if(left>.25)assert.ok(dive(),`cut short after ${t.toFixed(2)} s`);}
 assert.equal(splashes.settle(60),0);
});

test('there is a bed under all of the sea, whatever way one swims',()=>{
 for(const small of [false,true]){
  const steps=bedMesh(small);let r;do r=steps.next();while(!r.done);const cells=new Set(),cell=4;let n=0;
  for(const g of r.value){const p=g.attributes.position,x=g.index;n+=x.count/3;
   for(let i=0;i<x.count;i+=3){const t=[0,1,2].map(k=>x.getX(i+k)),xs=t.map(k=>p.getX(k)),zs=t.map(k=>p.getZ(k));
    for(let a=Math.floor(Math.min(...xs)/cell);a<=Math.floor(Math.max(...xs)/cell);a++)for(let b=Math.floor(Math.min(...zs)/cell);b<=Math.floor(Math.max(...zs)/cell);b++)cells.add(`${a}:${b}`);}
   assert.ok(g.boundingSphere.radius<60,'a square too wide to be left out');}
  assert.ok(n<60000,`${n} triangles`);
  // The land's own mesh covers x within 54, z from -33 to 82.
  for(let x=-150;x<=150;x+=3)for(let z=-150;z<=80;z+=3){if(Math.abs(x)<54&&z>-33&&z<82||waterDepth(x,z)<=.2||coastDistance(x,z)>0)continue;assert.ok(cells.has(`${Math.floor(x/cell)}:${Math.floor(z/cell)}`),`nothing under ${x}, ${z}`);}
 }
});

test('the trees are soft shapes of few cards, and every plant of the house but the palm has one',()=>{
 const models=treeModels();for(const kind of new Set(plantSeaside().map(p=>p.kind)))if(!/^rock|^jucara/.test(kind))assert.ok(TREES[kind],`${kind} has no shape`);
 for(const [kind,{solid,tufts}] of models){const n=((solid?.index.count||0)+tufts.index.count)/3;assert.ok(n<9000,`${kind}: ${n} triangles`);assert.ok(tufts.attributes.position.array.every(Number.isFinite));}
 assert.ok(HEIGHT>1);
});
