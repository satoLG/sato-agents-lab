import test from 'node:test';
import assert from 'node:assert/strict';

// Just enough of a page for the playable mode to run without a browser.
const element=(more={})=>{const heard={};return {dataset:{},style:{},hidden:true,firstElementChild:{style:{}},heard,addEventListener(type,fn){(heard[type]??=[]).push(fn);},removeEventListener(){},querySelectorAll:()=>[],closest(){return this;},getBoundingClientRect:()=>({left:0,top:0,width:1000,height:600}),setPointerCapture(){},matches:()=>false,...more};};
const home=element(),buttons=['jump','dash','hit'].map(move=>element({dataset:{move}})),pad=element({querySelectorAll:()=>buttons}),stick=element(),page=element();
globalThis.window=page;globalThis.document={...element(),getElementById:id=>id==='home-moves'?pad:stick,querySelector:()=>null,hidden:false,activeElement:null,createElement:()=>({getContext:()=>({fillRect(){}})})};
const T=await import('../static/vendor/three.module.min.js');
const {createHomeNavigation}=await import('../static/js/home-navigation.js');
const {createCompanionBot,poseCompanion}=await import('../static/js/companion-bot.js');
const {HUB,poseFeet,footStep,stride}=await import('../static/js/companion-feet.js');
const {createBody}=await import('../static/js/robot-body.js');
const {createSceneArt}=await import('../static/js/scene-art.js');
const {MOVE}=await import('../static/js/robot-motor.js');

const DT=1/60;
function play(environment={}){
 const world=new T.Scene(),rig=createCompanionBot(createSceneArt(),{feet:true}),camera=new T.PerspectiveCamera(55,1.6,.1,100),said=[];world.add(rig.root);rig.root.rotation.y=0;camera.position.set(0,3,9);
 const set={navigation:{minX:-60,maxX:60,minZ:-60,maxZ:60,obstacles:[]},groundHeight:()=>0,...environment};
 const navigation=createHomeNavigation(home,rig,camera,{getEnvironment:()=>set,onMoves:events=>said.push(...events)}),body=createBody(rig);let time=0;
 const fire=(on,type,event)=>{for(const fn of on.heard[type]||[])fn({target:{closest:()=>null},preventDefault(){},stopPropagation(){},...event});};
 const key=(name,down=true)=>fire(page,down?'keydown':'keyup',{key:name});
 function run(seconds,each){for(let t=0;t<seconds;t+=DT){time+=DT;navigation.update(DT);poseCompanion(rig,time,DT,{speed:navigation.speed*.4});rig.root.rotation.x=rig.root.rotation.z=0;if(navigation.active)body.pose(navigation.motor.state,DT);body.lean(navigation.active?navigation.motor.state:null,DT,time);poseFeet(rig,DT,{floor:navigation.floorAt,swim:navigation.motor.state.swim,twirl:navigation.motor.state.twirl,tuck:body.tuck});rig.root.updateMatrixWorld(true);each?.(t);}}
 return {navigation,rig,camera,key,fire,run,said,body};
}
test('keys and buttons: run, jump twice, dash and punch, only while it is played',()=>{
 const game=play(),{navigation,rig,key,run,said}=game;
 key(' ');run(.2);assert.equal(rig.root.position.y,0);assert.equal(said.length,0);
 assert.equal(navigation.setActive(true),true);key('w');run(1.4);assert.ok(rig.root.position.z<-5,`${rig.root.position.z}`);assert.ok(navigation.speed>MOVE.run*.95);
 key(' ');run(.3);assert.ok(rig.root.position.y>1);key(' ',false);key(' ');run(.1);key('shift');run(.15);key('w',false);run(1.5);
 game.fire(buttons[2],'pointerdown',{pointerId:3});assert.equal(buttons[2].dataset.pressed,'true');game.fire(buttons[2],'pointerup',{pointerId:3});assert.equal(buttons[2].dataset.pressed,undefined);run(.5);
 assert.deepEqual(said.map(e=>e.kind),['jump','again','dash','land','swing','punch']);
 // The camera stays with it and nothing it wears has come loose.
 assert.ok(game.camera.position.distanceTo(rig.root.position)<17);for(const foot of rig.feet)assert.ok(foot.mesh.position.length()<.5&&Number.isFinite(foot.mesh.quaternion.w));
});

test('a planted foot stays where it is while the other swings past it',()=>{
 const game=play();game.navigation.setActive(true);game.key('w');game.run(1.2);
 const slips=[],lifted=[],before=[null,null],at=new T.Vector3();
 game.run(1.5,()=>{let up=0;game.rig.feet.forEach((foot,i)=>{foot.mesh.getWorldPosition(at);const planted=foot.mesh.position.y<.012;if(!planted)up++;if(planted&&before[i]?.planted)slips.push(at.distanceTo(before[i].at));before[i]={planted,at:at.clone()};});lifted.push(up);});
 slips.sort((a,b)=>a-b);assert.ok(slips.length>20);assert.ok(slips[Math.floor(slips.length*.8)]<.035,`it slides ${slips[Math.floor(slips.length*.8)].toFixed(3)} m a frame`);
 assert.ok(lifted.includes(2),'at a run both feet leave the ground');assert.ok(lifted.includes(1));
});

test('steps meet the ground exactly, and grow with the speed',()=>{
 for(const speed of [1.5,3.8,7.4]){const s=stride(speed),a=footStep(0,s),b=footStep(s.stance-1e-6,s);assert.ok(Math.abs(a.along+b.along)<1e-3&&a.lift===0);for(let k=0;k<1;k+=.01)assert.ok(footStep(k,s).lift>=-1e-9);}
 assert.ok(stride(7.4).length>stride(3.8).length&&stride(7.4).stance<.5&&stride(2).stance>.5);
});

test('over deep water the feet spin and hold it up; back on land they stop',()=>{
 const deep=(x,z)=>z<-4&&z>-20?1.4:0,game=play({groundHeight:(x,z)=>0,waterDepth:deep});game.navigation.setActive(true);game.key('w');
 let fast=0;game.run(2.2,()=>{fast=Math.max(fast,game.rig.gait.rate);});assert.ok(game.rig.gait.swim>.9&&fast>12);
 // One propeller: the feet face away from each other across the same middle.
 let round=0,was=null;game.run(1,()=>{const [a,b]=game.rig.feet.map(f=>f.mesh.position),way=Math.atan2(a.x-b.x,a.z-b.z);assert.ok(Math.hypot(a.x+b.x,a.z+b.z+.04)<.02,`${a.x+b.x}, ${a.z+b.z}`);assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-2*HUB)<.05);if(was!==null)round+=Math.atan2(Math.sin(way-was),Math.cos(way-was));was=way;});
 assert.ok(round>Math.PI*3,`${round}`);
 game.run(4);game.key('w',false);game.run(2);assert.ok(game.rig.root.position.z<-20);assert.ok(game.rig.gait.rate<.5);
});

test('below the surface it swims with the same propeller and its face where it goes',()=>{
 const game=play({groundHeight:()=>-1,waterDepth:()=>14,waterLevel:()=>0,bed:()=>-14,draught:1}),{rig,navigation}=game,look=new T.Vector3();navigation.setActive(true);game.run(1.5);
 game.key('c');game.run(1.2);game.key('c',false);game.key('w');game.run(2);assert.ok(navigation.motor.state.under);
 let low=9,high=-9;game.run(1,()=>{rig.head.getWorldDirection(look);const up=Math.asin(look.y)*180/Math.PI;low=Math.min(low,up);high=Math.max(high,up);assert.ok(look.z<-.97,`off its way: ${look.z}`);});
 assert.ok(navigation.motor.state.under&&low>-12&&high<12,`it looks ${low} to ${high} degrees up`);assert.ok(rig.gait.swim>.9&&rig.gait.rate>12,`${rig.gait.rate}`);
});
