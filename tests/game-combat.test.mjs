import {test} from 'node:test';
import assert from 'node:assert/strict';
import {waveRules,killPoints,clearBonus} from '../static/js/game-combat.js';

test('each wave brings more, tougher and faster robots, within fixed limits',()=>{
 let before=waveRules(1);
 assert.deepEqual([before.count,before.alive,before.hp,before.attackers],[3,3,2,1]);
 for(let wave=2;wave<=40;wave++){
  const rules=waveRules(wave);
  for(const key of ['count','alive','hp','speed','damage','attackers'])assert.ok(rules[key]>=before[key],`${key} at wave ${wave}`);
  for(const key of ['windup','recover','spawnEvery'])assert.ok(rules[key]<=before[key],`${key} at wave ${wave}`);
  before=rules;
 }
 // Never more robots on the floor than the pool, never an instant punch.
 assert.deepEqual([before.count,before.alive,before.attackers],[24,8,3]);
 assert.ok(before.windup>=.36&&before.speed<=3.9);
});

test('kills are worth more in later waves and in long combos; a flawless wave doubles its bonus',()=>{
 assert.equal(killPoints(1,0),100);
 assert.equal(killPoints(3,10),450);
 assert.equal(killPoints(1,50),killPoints(1,20));
 assert.equal(clearBonus(2,false),500);
 assert.equal(clearBonus(2,true),1000);
});
