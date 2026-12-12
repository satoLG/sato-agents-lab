import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../static/vendor/three.module.min.js';
import {applyTrack,beat,glide,smooth,viewFrom,shot} from '../static/js/game-cutscene.js';

const size={width:800,height:600};

test('a track starts on the first shot and ends on the last one', () => {
  const camera=new T.PerspectiveCamera(50,4/3,.1,100);
  const a=viewFrom(new T.Vector3(0,2,8),new T.Vector3(0,1,0),50),b=viewFrom(new T.Vector3(4,3,2),new T.Vector3(0,1,0),40);
  const keys=[[0,a],[1,b]];
  applyTrack(camera,keys,0,size);
  assert.ok(camera.position.distanceTo(a.position)<1e-6);
  applyTrack(camera,keys,2,size);
  assert.ok(camera.position.distanceTo(b.position)<1e-6);
  assert.equal(camera.fov,40);
});

test('the camera moves without jumps along the track', () => {
  const camera=new T.PerspectiveCamera(50,4/3,.1,100);
  const keys=[[0,viewFrom(new T.Vector3(0,2,8),new T.Vector3(),50)],[1.2,viewFrom(new T.Vector3(-3,1,2),new T.Vector3(),45)],[2.4,viewFrom(new T.Vector3(2,4,6),new T.Vector3(),55)]];
  let prev=null,max=0;
  for(let t=0;t<=2.5;t+=1/60){applyTrack(camera,keys,t,size);if(prev)max=Math.max(max,camera.position.distanceTo(prev));prev=camera.position.clone();}
  assert.ok(max<.2,`largest step ${max}`);
});

test('a stage view offset eases out to the full canvas', () => {
  const camera=new T.PerspectiveCamera(50,4/3,.1,100);
  const staged=shot(new T.Vector3(0,2,8),new T.Quaternion(),50,900),plain=shot(new T.Vector3(0,2,8),new T.Quaternion(),50,0);
  applyTrack(camera,[[0,staged],[1,plain]],0,size);
  assert.equal(camera.view.enabled,true);assert.equal(camera.view.fullHeight,900);
  applyTrack(camera,[[0,staged],[1,plain]],1,size);
  assert.ok(!camera.view||!camera.view.enabled);
});

test('glide lands on the target, turned the way it was asked to face', () => {
  const rig={root:new T.Object3D()};
  const from=new T.Vector3(0,0,0),to=new T.Vector3(2,0,1);
  assert.equal(glide(rig,from,to,0,{endYaw:1}),0);
  const mid=glide(rig,from,to,.5,{endYaw:1,duration:1});
  assert.ok(mid>0);
  glide(rig,from,to,1,{endYaw:1});
  assert.ok(rig.root.position.distanceTo(to)<1e-6);
  assert.ok(Math.abs(rig.root.rotation.y-1)<1e-6);
});

test('beats and easing stay between zero and one', () => {
  assert.equal(beat(0,1,2),0);assert.equal(beat(3,1,2),1);assert.equal(beat(1.5,1,2),.5);
  assert.equal(smooth(-1),0);assert.equal(smooth(2),1);
});
