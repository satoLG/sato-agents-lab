import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../static/vendor/three.module.min.js';
import {VEIL,createVeil,crosses} from '../static/js/leaf-veil.js';
import {BRUSH,PUSHES,brushUniform,createTouch,recoil} from '../static/js/foliage-touch.js';
import {createPlanting} from '../static/js/forest-planting.js';
import {covered} from '../static/js/seaside-trees.js';

const DT=1/30,bush=(x,z,size=1.2)=>({kind:'shrub-tall',x,y:0,z,size,turn:0,lean:0,shade:1}),masses={'shrub-tall':covered('shrub-tall')};
const eye={x:0,y:1.6,z:6},run=(veil,robot,seconds,each,from=eye)=>{for(let t=0;t<seconds;t+=DT){veil.update(DT,from,robot);each?.(t);}};

test('a bush hides the robot for a moment, thins out evenly, and closes again',()=>{
 const before=bush(0,2),aside=bush(6,2),veil=createVeil([before,aside],masses),seen=[];
 run(veil,{x:0,y:0,z:0},2.5,t=>seen.push([t,veil.of(before)]));
 assert.ok(seen.filter(([t])=>t<VEIL.wait-.1).every(([,v])=>v===1),'it gives the robot away at once');
 assert.equal(veil.of(before),VEIL.least);assert.equal(veil.of(aside),1);assert.ok(veil.over>.99);
 for(let i=1;i<seen.length;i++)assert.ok(seen[i-1][1]-seen[i][1]<.1,'it jumps');
 run(veil,{x:5,y:0,z:5},1);assert.equal(veil.of(before),1);assert.equal(veil.thin.size,0);assert.equal(veil.over,0);
});

test('running past behind a bush does not make it blink, nor does standing at its edge',()=>{
 const low=bush(0,1,.9),quick=createVeil([low],masses),one=bush(0,2);let least=1;
 for(let x=-4;x<4;x+=4.5*DT){quick.update(DT,eye,{x,y:0,z:0});least=Math.min(least,quick.of(low));}assert.equal(least,1);
 // Somewhere at its edge, with the small moves of a robot at rest.
 for(let x=.4;x<2.2;x+=.1){const veil=createVeil([one],masses);let turns=0,way=0,last=1;run(veil,{x,y:0,z:0},2);last=veil.of(one);for(let t=0;t<3;t+=DT){veil.update(DT,eye,{x:x+.01*Math.sin(t*5),y:.02*Math.sin(t*3),z:0});const v=veil.of(one),w=Math.sign(v-last);if(w&&w!==way){turns++;way=w;}last=v;}assert.ok(turns<2,`it comes and goes at ${x.toFixed(1)}`);}
});

test('what the lens goes into thins out too, and with reduced motion nothing waits',()=>{
 const one=bush(0,2),veil=createVeil([one],masses);run(veil,{x:0,y:0,z:-2},1,null,{x:0,y:1,z:2});assert.ok(veil.of(one)<.3);
 const still=createVeil([one],masses);still.update(DT,eye,{x:0,y:0,z:0},{still:true});assert.equal(still.of(one),VEIL.least);
 assert.ok(crosses({x:0,y:0,z:5},{x:0,y:0,z:-5},{x:0,y:0,z:0,wide:1,high:1}));assert.ok(!crosses({x:0,y:0,z:5},{x:0,y:0,z:2},{x:0,y:0,z:0,wide:1,high:1}));
});

test('a thinned plant leaves its buffer whole: drawn once, by the blended pair',()=>{
 const box=()=>new T.BoxGeometry(),paints={tufts:new T.MeshBasicMaterial(),ghosts:{tufts:[new T.MeshBasicMaterial(),new T.MeshBasicMaterial()]}},one=bush(0,2),other=bush(1,-1),veil=createVeil([one,other],masses),root=new T.Group();
 const planting=createPlanting(root,[one,other],new Map([['shrub-tall',{tufts:box()}]]),paints,{veil}),camera=new T.PerspectiveCamera(50,1,.1,200);camera.position.set(0,1.6,6);camera.lookAt(0,.5,0);camera.updateMatrixWorld(true);root.updateMatrixWorld(true);
 const [leaves,...ghosts]=root.children,at=new T.Matrix4(),z=(mesh,i)=>{mesh.getMatrixAt(i,at);return at.elements[14];};
 assert.ok(planting.update(camera));assert.equal(leaves.count,2);assert.ok(ghosts.length===2&&ghosts.every(g=>!g.visible));
 run(veil,{x:0,y:0,z:0},2);planting.thinned();assert.ok(planting.update(camera),'the view is the same, the veil is not');
 const thin=veil.thin.size;assert.ok(thin>=1);assert.equal(leaves.count,2-thin);assert.ok(ghosts.every(g=>g.visible&&g.count===thin));
 const spots=[...Array(leaves.count).keys()].map(i=>z(leaves,i)).concat([...Array(thin).keys()].map(i=>z(ghosts[0],i)));assert.deepEqual(spots.sort((a,b)=>a-b),[-1,2]);
 assert.ok(ghosts[0].renderOrder<ghosts[1].renderOrder);
});

test('plants give way, swing and come to rest, and say what they sound like',()=>{
 const uBrush=brushUniform(),touch=createTouch(uBrush,{leaves:x=>x>4?1:0,grassy:()=>true}),hard=()=>Math.max(...uBrush.value.map(p=>Math.abs(p.z)));assert.equal(uBrush.value.length,PUSHES);assert.ok(BRUSH.includes(`uBrush[${PUSHES}]`));
 const heard=[];touch.visit({x:0,y:0,z:0},DT);assert.equal(hard(),0);
 for(let x=0;x<8;x+=3*DT){touch.visit({x,y:0,z:0},DT);const e=touch.rustle();if(e)heard.push(e);}
 assert.ok(hard()>.5);assert.deepEqual([...new Set(heard.map(e=>e.kind))],['grass','bush']);assert.ok(heard.length>4&&heard.length<12);assert.ok(heard.at(-1).speed>2&&heard.at(-1).speed<4);
 for(let t=0;t<4;t+=DT){touch.visit({x:8,y:0,z:0},DT);if(t<1)touch.rustle();}assert.ok(uBrush.value.slice(1).every(p=>Math.abs(p.z)<.01));assert.equal(touch.rustle(),null,'it rustles at rest');
 assert.ok(recoil(.3)<0&&Math.abs(recoil(2.2))<.01);
 // Nothing moves for those who asked for less motion, nor after a jump across the map.
 touch.visit({x:8.2,y:0,z:0},DT,true);assert.equal(hard(),0);touch.visit({x:60,y:0,z:0},DT);assert.equal(hard(),0);
});
