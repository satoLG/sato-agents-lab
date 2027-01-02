import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../static/vendor/three.module.min.js';
import {askToGoBack,downWords,headOnScreen,readingTime,volleyAgain,volleyCheer,volleyInvite} from '../static/js/scene-talk.js';
import {createTally} from '../static/js/volley-hud.js';
import {touchable,touchPicture,touchWords} from '../static/js/home-touch.js';

const talker=(...answers)=>{const asked=[],said=[];return {asked,said,ask:async q=>{asked.push(q);return answers.shift()??null;},say(text){said.push(text);return true;}};};

test('the head is found on the screen, and is nowhere behind the camera',()=>{
 const camera=new T.PerspectiveCamera(50,390/844,.1,100);camera.position.set(0,1,10);camera.updateMatrixWorld(true);
 const mid=headOnScreen(camera,new T.Vector3(0,1,0),.5,390,844);assert.ok(Math.abs(mid.x-195)<1e-6&&Math.abs(mid.y-422)<1e-6);
 const top=headOnScreen(camera,new T.Vector3(0,1.5,0),.5,390,844);assert.ok(Math.abs(mid.y-top.y-mid.r)<1e-6,'the radius is measured like the height');
 assert.ok(headOnScreen(camera,new T.Vector3(1,1,0),.5,390,844).x>195);assert.equal(headOnScreen(camera,new T.Vector3(0,1,12),.5,390,844),null);
});
test('only a clear yes starts a match or crosses the passage',async()=>{
 for(const [ask,yes,no] of [[volleyInvite,'play','later'],[t=>volleyAgain(t,{rallies:4,best:9,record:false}),'again','stop'],[askToGoBack,'yes','no']]){
  assert.equal(await ask(talker(yes)),true);assert.equal(await ask(talker(no)),false);const left=talker();assert.equal(await ask(left),false);assert.equal(left.said.length,0,'nobody talks to who walked away');
 }
 const talk=talker('no');await askToGoBack(talk);const [q]=talk.asked;assert.equal(q.choices[q.start].id,'no','a hurried key stays here');
});
test('what is said fits what happened, and is on the screen long enough',()=>{
 assert.match(downWords({rallies:12,record:true}),/12/);assert.doesNotMatch(downWords({rallies:0,record:false}),/0/);assert.doesNotMatch(downWords({rallies:1,record:false}),/1/);
 const talk=talker();for(let n=0;n<=30;n++)volleyCheer(talk,n);assert.equal(talk.said.length,3);
 assert.ok(readingTime('Oi')>=1700&&readingTime('a'.repeat(500))<=6000);
});
test('the count keeps the best of the visit',()=>{
 let kept=0;const keep={get:()=>kept,set:v=>{kept=v;}},tally=createTally(keep),play=n=>{tally.start();for(let i=0;i<n;i++)tally.hit();return tally.drop();};
 assert.deepEqual(play(2),{rallies:2,best:2,record:false});assert.deepEqual(play(5),{rallies:5,best:5,record:true});assert.deepEqual(play(5),{rallies:5,best:5,record:false});assert.equal(kept,5);
 assert.equal(tally.drop().record,false,'a ball falls once');assert.equal(tally.hit(),1,'after a fall it starts over by itself');
 assert.equal(createTally(keep).best,5);assert.equal(createTally({get:()=>'nonsense',set(){}}).best,0);
});
test('every new thing for the hand has words and a picture of its own',()=>{
 const ids=['grab:cushion','grab:book','throw:cushion','throw:book','talk:kid','volley','tunnel-door','passage'];
 for(const id of ids){assert.ok(touchable(id));assert.ok(touchWords(id,false,'pt')&&touchWords(id,false,'en')!==touchWords(id,false,'pt'));}
 assert.equal(new Set(['mailbox','grab:book','throw:book','talk:kid','volley','passage','dive'].map(touchPicture)).size,7);assert.equal(touchPicture('tunnel-door'),touchPicture('mailbox'));assert.ok(!touchable('grab:sofa'));
});
test('everything said in the scene is also written in English',()=>{
 const read=name=>readFileSync(new URL(`../static/js/${name}.js`,import.meta.url),'utf8'),table=read('i18n');
 for(const name of ['scene-talk','volley-hud'])for(const [,words] of read(name).matchAll(/\bt\('([^']+)'/g))assert.ok(table.includes(`'${words}':`),words);
});
