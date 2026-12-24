import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allowedPosition,slideAround} from '../static/js/home-navigation.js';
import {SCENE_SCALE as S,inWorld,navigationInWorld} from '../static/js/scene-scale.js';

test('robot radius cannot cross room walls, furniture corners or shrub circles',()=>{
 const area={minX:-9,maxX:9,minZ:-10,maxZ:10,obstacles:[{minX:2,maxX:4,minZ:2,maxZ:4},{x:-3,z:-3,radius:1}]};
 assert.equal(allowedPosition(0,0,area),true);
 for(const [x,z]of [[8.5,0],[-8.5,0],[0,9.5],[0,-9.5],[2,3],[1.6,1.6],[-3,-3],[-3,-1.4]])assert.equal(allowedPosition(x,z,area),false,`${x},${z}`);
 assert.equal(allowedPosition(1.4,1.4,area),true);
 assert.equal(allowedPosition(-3,-1.3,area),true);
 assert.equal(allowedPosition(8.5,0,area,.22),true,'camera uses its own smaller collision radius');
});

test('a step into something round goes around it and never through it',()=>{
 const area={minX:-9,maxX:9,minZ:-10,maxZ:10,obstacles:[{x:0,z:0,radius:1}]};
 let at={x:-.6,z:-1.85};
 for(let i=0;i<400&&at.x<2.2;i++){
  const free=allowedPosition(at.x+.02,at.z,area,.9);at=free?{x:at.x+.02,z:at.z}:slideAround(at.x,at.z,.02,0,area,.9);
  assert.ok(at&&allowedPosition(at.x,at.z,area,.9),'it is stuck or inside');
 }
 assert.ok(at.x>=2.2,'it never got past');
 assert.equal(slideAround(8,0,.2,0,area,.9),null,'walls still stop it');
});

test('a scenario keeps its own metres while the robot walks it at half the size',()=>{
 const seen=[],area=navigationInWorld({minX:-9,maxX:9,minZ:-10,maxZ:10,ceiling:5,obstacles:[{x:3,z:0,radius:.5,low:true},{minX:-4,maxX:-3,minZ:1,maxZ:2}],
  inside:(x,z,radius)=>{seen.push([x,z,radius]);return z<8;},room:(x,z)=>({minX:x-1,maxX:x+1,minZ:z-1,maxZ:z+1,ceiling:undefined})});
 assert.equal(S,2);assert.deepEqual([area.minX,area.maxZ,area.ceiling],[-18,20,10]);
 assert.deepEqual(area.obstacles,[{x:6,z:0,radius:1,low:true},{minX:-8,maxX:-6,minZ:2,maxZ:4}]);
 assert.equal(allowedPosition(0,0,area,.9),true);assert.deepEqual(seen.at(-1),[0,0,.45],'its own ground test still hears its own metres');
 assert.equal(allowedPosition(0,17,area,.9),false);assert.equal(allowedPosition(4.5,0,area,.9),false);assert.equal(allowedPosition(4,0,area,.9),true);
 assert.deepEqual(area.room(4,6),{minX:2,maxX:6,minZ:4,maxZ:8,ceiling:undefined});
 assert.deepEqual(inWorld({a:{x:1},list:[2,{y:3}],name:'x'}),{a:{x:2},list:[4,{y:6}],name:'x'});
});
