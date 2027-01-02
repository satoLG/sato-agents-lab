import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ARM,CUT,createCameraArm,createCutaway} from '../static/js/camera-arm.js';
import {BOUNDS,CUTAWAY,DECK_DOOR,FRONT_DOOR,cameraBlock,cameraRoom} from '../static/js/seaside-layout.js';
import {navigationInWorld} from '../static/js/scene-scale.js';

const area=navigationInWorld({...BOUNDS,obstacles:[],room:cameraRoom,block:cameraBlock,cut:CUTAWAY}),DT=1/60;
// Walks a line (layout metres) at 5 m/s with the camera behind, and answers the distances.
function walk([x0,z0],[x1,z1],yaw,zoom=9.6){
 const arm=createCameraArm(),time=Math.hypot(x1-x0,z1-z0)*2/5,list=[];
 for(let t=-1;t<time+1;t+=DT){const k=Math.min(1,Math.max(0,t/time)),target={x:2*(x0+(x1-x0)*k),y:1.15,z:2*(z0+(z1-z0)*k)},view=area.room(target.x,target.z),{boom,lift}=arm.step(DT,{area,view,target,yaw,pitch:.34,zoom});
  if(t>0)list.push({boom,lift,eye:{x:target.x+Math.sin(yaw)*boom*Math.cos(lift),y:target.y+Math.sin(lift)*boom,z:target.z+Math.cos(yaw)*boom*Math.cos(lift)},target,view});}
 return list;
}
test('the camera keeps its distance through both doors and along a wall',()=>{
 const f=FRONT_DOOR.x,d=DECK_DOOR.z;
 for(const way of [[[f,0],[f,12],Math.PI],[[f,12],[f,0],0],[[0,d],[-9,d],Math.PI/2],[[-9,d],[0,d],-Math.PI/2],[[-3.5,4.9],[3.5,4.9],0],[[3,4],[-3,-2],Math.PI/4]])for(const {boom,eye,view} of walk(...way)){assert.ok(Math.abs(boom-9.6)<.05,`${boom}`);assert.ok(eye.y<=view.beam+.05,'over the beams');}
});
test('looked at from high up indoors, it leans under the beams instead of coming closer',()=>{
 const arm=createCameraArm(),target={x:0,y:1.15,z:0},view=area.room(0,0);let last;for(let i=0;i<120;i++)last=arm.step(DT,{area,view,target,yaw:0,pitch:.85,zoom:12});
 assert.ok(Math.abs(last.boom-12)<.01);assert.ok(target.y+Math.sin(last.lift)*last.boom<=view.beam+.01);
});
test('in a closed room a wall still stops it, and a gap does not pump it',()=>{
 const arm=createCameraArm(),closed={obstacles:[]},room={minX:-10,maxX:10,minZ:-10,maxZ:4},open={...room,maxZ:20},step=view=>arm.step(DT,{area:closed,view,target:{x:0,y:1,z:0},yaw:0,pitch:.3,zoom:9}).boom;
 let b=step(room);assert.ok(b*Math.cos(arm.lift)<=4-ARM.margin+.01);for(let i=0;i<60;i++)b=step(room);
 for(let i=0;i<Math.floor(ARM.wait/DT)-1;i++)assert.ok(step(open)<=b+1e-6,'let out too soon');for(let i=0;i<240;i++)b=step(open);assert.ok(b>8.9);
});
test('the walls open on the side of the lens, and come back a little after',()=>{
 const cut=area.cut,view=createCutaway(),run=(target,eye,seconds)=>{let s;for(let t=0;t<seconds;t+=DT)s=view.step(DT,cut,target,eye,area.block);return s;};
 const at=(x,z,y=1.15)=>({x:x*2,y,z:z*2});
 let s=run(at(0,4.5),at(0,9,4.3),.5);assert.equal(s.within,1);assert.equal(s.shell,0);assert.ok(s.hi.z===cut.maxZ&&s.lo.z<-1e5&&s.lo.x<-1e5&&s.hi.x>1e5);
 s=run(at(-2.5,7),at(-2.5,2.4,4.3),.5);assert.equal(s.within,0);assert.equal(s.shell,1);
 s=run(at(-2.5,16),at(-2.5,11.4,4.3),CUT.hold*.8);assert.equal(s.shell,1,'closed at once');s=run(at(-2.5,16),at(-2.5,11.4,4.3),1);assert.equal(s.shell,0);
});
