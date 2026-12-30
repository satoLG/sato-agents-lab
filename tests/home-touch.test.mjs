import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../static/vendor/three.module.min.js';
import {createSheet,curtainRod,pushAside,breeze,WASHING} from '../static/js/home-cloth.js';
import {LEAF,clearance,createLeaf} from '../static/js/home-props.js';
import {touchable,touchWords} from '../static/js/home-touch.js';
import {CLEAR,clearHeight,createCameraGuard} from '../static/js/camera-guard.js';
import {boulder} from '../static/js/forest-layout.js';
import {createStones,solidSteps} from '../static/js/scene-solid.js';
import {BITS} from '../static/js/seaside-sound-map.js';
import {CURTAIN,DECK_CHAIRS,DOORSTEP,FENCE,FURNITURE,GATE,HOUSE,LINE,MAILBOX,STONES,TABLE_CHAIRS,WALK,WINDOW,plantSeaside} from '../static/js/seaside-layout.js';

const run=(steps,each,dt=1/60)=>{for(let i=0;i<steps;i++)each(dt,i);};
const away={x:20,y:0,z:20};

test('cloth hangs still, keeps its length and gives way to whoever walks through it',()=>{
 const drop=.9,sheet=createSheet({cols:9,rows:10,place:(c,r)=>[c*.1-.4,2-drop*r/9,0]}),low=sheet.id(4,9)*3;
 run(240,dt=>sheet.step(dt));assert.ok(sheet.moved<.002,'it comes to rest');
 const hangs=()=>2-sheet.at[low+1];assert.ok(hangs()>drop*.97&&hangs()<drop*1.08,`it hangs ${hangs()}`);
 // Somebody walks across it: it is pushed out of the way, never through them.
 let most=0;run(200,(dt,i)=>{const body={x:0,y:.6,z:-1+i*.01,r:.3,tall:1.2};sheet.step(dt,{keep:(at,k,was)=>pushAside(at,k,was,body)});most=Math.max(most,Math.abs(sheet.at[low+2]));
  for(let k=0;k<sheet.count*3;k+=3)if(sheet.at[k+1]<body.y+body.tall*.6&&sheet.at[k+1]>body.y)assert.ok(Math.hypot(sheet.at[k]-body.x,sheet.at[k+2]-body.z)>body.r*.8,'the cloth is inside the body');});
 assert.ok(most>.2,'it hardly moved');run(600,dt=>sheet.step(dt));assert.ok(Math.abs(sheet.at[low+2])<.03,'it hangs down again');
 for(const v of sheet.at)assert.ok(Number.isFinite(v));
});

test('a cut in the cloth stays empty, and the wind never stops blowing nor blows it away',()=>{
 for(const {from,to,drop,cut} of WASHING){assert.ok(from<to&&to<1&&drop>0);assert.ok(cut(.1,.1));}
 for(let i=1;i<WASHING.length;i++)assert.ok(WASHING[i].from>WASHING[i-1].to,'two things on one peg');
 for(let t=0;t<90;t+=.1){const w=breeze(t,t%4);assert.ok(w>-.2&&w<2.6);}
});

test('the curtains hang on a rod over the window, cover it shut and leave it free open',()=>{
 const rod=curtainRod({half:CURTAIN.half,meet:CURTAIN.meet,stack:CURTAIN.stack}),edge=open=>rod.spot(rod.cols-1,open)[0];
 assert.ok(CURTAIN.y>WINDOW.top,'the rod is over the arch');assert.ok(CURTAIN.half>WINDOW.x1);assert.ok(CURTAIN.hem<WINDOW.y0,'down past the sill');
 assert.ok(edge(0)<0,'the halves meet');assert.ok(edge(1)>=WINDOW.x1,'open, no cloth in front of the glass');
 // As wide shut as open: the folds take what the width gives up.
 for(const open of [0,.3,.7,1])for(let c=1;c<rod.cols;c++){const [xa,za]=rod.spot(c-1,open),[xb,zb]=rod.spot(c,open);assert.ok(Math.abs(Math.hypot(xa-xb,za-zb)-rod.length)<1e-6);}
});

test('the front door opens by hand, gives way to a push and shuts by itself',()=>{
 for(const side of [1,-1]){
  const leaf=createLeaf(),{state}=leaf,robot={x:LEAF.x-.65,y:0,z:LEAF.z+side*1.2};
  assert.equal(leaf.use(robot),'open');const said=[];run(150,dt=>said.push(leaf.step(dt,robot)));
  assert.ok(said.includes('opened'));assert.ok(Math.abs(state.angle)>1.4&&Math.sign(state.angle)===-side,'it opens away from whoever opens it');
  assert.equal(leaf.use(robot),'shut');said.length=0;run(400,dt=>said.push(leaf.step(dt,robot)));assert.ok(said.includes('latched'));assert.equal(state.angle,0);
  // Walking straight through it.
  said.length=0;run(150,dt=>{robot.z-=side*2.4*dt;said.push(leaf.step(dt,robot));
   const d=Math.hypot(robot.x-LEAF.x,robot.z-LEAF.z),at=Math.atan2(robot.z-LEAF.z,-(robot.x-LEAF.x)),gap=clearance(d,.3);assert.ok(!gap||Math.abs(state.angle-at)>gap*.75,'the leaf goes through the robot');});
  assert.ok(said.includes('pushed'));assert.ok(Math.sign(state.angle)===-side);
  said.length=0;run(500,dt=>said.push(leaf.step(dt,away)));assert.ok(said.includes('latched'),'left ajar');assert.equal(state.angle,0);
 }
});

test('the hand says what it will do, in both languages, and only for what can be touched',()=>{
 for(const id of ['front-door','deck-door','curtains','mailbox'])for(const lang of ['pt','en']){assert.ok(touchable(id));const [shut,open]=[touchWords(id,false,lang),touchWords(id,true,lang)];assert.ok(shut&&open&&shut!==open);}
 assert.ok(!touchable('old-computer'));assert.equal(touchWords('old-computer',false,'pt'),'');
});

test('the camera stays over the ground and sees over a hill, wherever it is asked to be',()=>{
 // A hill between the robot and the lens, and one the lens would be inside of.
 const hills=[(x,z)=>3*Math.exp(-((z-4)**2)/3),(x,z)=>4*Math.exp(-((z-9)**2)/12),(x,z)=>z*.8,(x,z)=>-z*.5];
 for(const ground of hills){
  const guard=createCameraGuard(),target={x:0,y:ground(0,0)+1,z:0};
  for(let k=0;k<240;k++){const a=k*.02,eye={x:Math.sin(a)*9,y:target.y+.4,z:Math.cos(a)*9},to=guard.step(1/60,{ground},eye,target)||eye;assert.ok(to.y>=ground(to.x,to.z)+.299,'under the ground');}
  // At rest it has the whole of its margin, and the robot in plain view.
  const eye={x:0,y:target.y+.4,z:9};let to;run(400,dt=>{to=guard.step(dt,{ground},eye,target)||eye;});assert.ok(to.y>=ground(to.x,to.z)+CLEAR-.02);
  for(let s=.3;s<1;s+=.1)assert.ok(target.y+(to.y-target.y)*s>ground(to.x*s,to.z*s),'the hill hides the robot');
 }
 const flat={ground:()=>0};assert.equal(createCameraGuard().step(1/60,flat,{x:0,y:3,z:6},{x:0,y:1,z:0}),null,'nothing in the way, nothing done');
 assert.ok(clearHeight(flat,{x:0,y:0,z:6},{x:0,y:1,z:0})>=CLEAR);
});

test('the camera leaves a table it would be inside of, and never through the roof',()=>{
 const table=(x,y,z)=>z>4&&z<7&&y<2.4,place={ground:()=>0,solid:table},guard=createCameraGuard();let to;
 run(300,dt=>{to=guard.step(dt,place,{x:0,y:1.6,z:6},{x:0,y:1,z:0})||{x:0,y:1.6,z:6};});assert.ok(!table(to.x,to.y,to.z));
 const low=createCameraGuard();run(300,dt=>{to=low.step(dt,{...place,roof:()=>2.2},{x:0,y:1.6,z:6},{x:0,y:1,z:0});});assert.ok(!table(to.x,to.y,to.z)&&to.y<2.3,`up at ${to.y}`);
});

test('a foot finds the top of what it stands on, and the lens finds what is in its way',()=>{
 const seat=new T.BoxGeometry(1,.4,1),steps=solidSteps([{geometry:seat,matrix:new T.Matrix4().makeTranslation(1,.2,0)}],{box:{minX:-2,maxX:3,minY:0,maxY:2,minZ:-2,maxZ:2}});
 let step;do step=steps.next();while(!step.done);const {surface,solid}=step.value;
 assert.ok(Math.abs(surface(1.2,.1,-1,1)-.4)<1e-5);assert.equal(surface(-1,0,-1,1),null);assert.equal(surface(1.2,.1,-1,.3),null,'too high to step on');
 assert.ok(solid(1,.4,0)&&solid(.45,.2,0));assert.ok(!solid(1,1.2,0)&&!solid(-1,.2,0));
});

test('nothing in the garden or at the table stands in anything else',()=>{
 const inside=(ring,[x,z])=>{let odd=false;for(let k=0,j=ring.length-1;k<ring.length;j=k++){const [ax,az]=ring[k],[bx,bz]=ring[j];if(az>z!==bz>z&&x<(bx-ax)*(z-az)/(bz-az)+ax)odd=!odd;}return odd;};
 for(const a of STONES)for(const b of STONES)if(a!==b)assert.ok(!a.ring.some(p=>inside(b.ring,p)),`two stones in one at ${a.x.toFixed(2)}, ${a.z.toFixed(2)}`);
 // The way in is a gate, not a fence.
 const cross=(p,q)=>{for(let t=0;t<=1;t+=.05){const x=p[0]+(q[0]-p[0])*t,z=p[1]+(q[1]-p[1])*t;if(WALK.near(x,z).d<.35)return true;}return false;};
 for(const run of FENCE)for(let i=1;i<run.length;i++)assert.ok(!cross(run[i-1],run[i]),'a fence over the path');assert.ok(cross(...GATE));
 assert.ok(WALK.near(MAILBOX.x,MAILBOX.z).d>.4&&WALK.near(MAILBOX.x,MAILBOX.z).d<2.2,'the mailbox is by the way in');
 const {table}=FURNITURE;for(const c of TABLE_CHAIRS)assert.ok(Math.hypot(c.x-table.x,c.z-table.z)>.9,'a chair in the table');
 assert.ok(Math.hypot(DECK_CHAIRS[0].x-DECK_CHAIRS[1].x,DECK_CHAIRS[0].z-DECK_CHAIRS[1].z)>.5);
 // No bush grows out of a stone.
 for(const p of plantSeaside())if(/shrub|philodendron|heliconia|fig|jucara/.test(p.kind))for(const s of STONES)assert.ok(Math.hypot(p.x-s.x,p.z-s.z)>.45,`${p.kind} on a stone at ${p.x}, ${p.z}`);
 assert.ok(LINE.length===2&&DOORSTEP.z>HOUSE.z1);
});

test('on a boulder the feet are given the stone itself, wherever it is touched',()=>{
 const dome=new T.SphereGeometry(1,24,12),stones=createStones([{kind:'rock-1',x:5,y:2,z:-3,size:2,turn:.7,lean:0,shade:1},{kind:'fern',x:0,y:0,z:0,size:1,turn:0,lean:0}],new Map([['rock-1',{solid:dome}]]));
 assert.ok(Math.abs(stones(5,-3,3,5)-4)<.05);const side=stones(6,-3,2,5);assert.ok(Math.abs(side-(2+Math.sqrt(3)))<.08,`${side}`);
 assert.equal(stones(5,-3,0,1),null);assert.equal(stones(0,0,-9,9),null);
 // What it walks on is a stack of rounds, each narrower and higher.
 const rounds=boulder({kind:'rock-3',x:1,y:1,z:1,size:1},.8);for(let i=1;i<3;i++)assert.ok(rounds[i].radius<rounds[i-1].radius&&rounds[i].top>rounds[i-1].top);
});

test('every thing that moves has its sound',()=>{
 const code=readFileSync(new URL('../static/js/home-props.js',import.meta.url),'utf8'),names=[...code.matchAll(/cue\(([^,]*),/g)].flatMap(m=>[...m[1].matchAll(/'(\w+)'/g)].map(q=>q[1]));
 for(const name of ['doorOpen','doorShut','slideOpen','slideShut','curtain','mailCreak','mailClank','rustle'])assert.ok(names.includes(name),name);
 for(const name of names)assert.ok(BITS[name]?.length,`no recording of ${name}`);
});
