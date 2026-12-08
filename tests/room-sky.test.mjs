import test from 'node:test';
import assert from 'node:assert/strict';
import {skyLight} from '../static/js/home-room.js';

const at=hour=>skyLight(new Date(2026,0,1,Math.floor(hour),Math.round((hour%1)*60)));

test('the window sky follows the local clock',()=>{
 assert.equal(at(0).day,0);assert.equal(at(22).day,0);
 assert.equal(at(12).day,1);assert.equal(at(9).day,1);
 assert.ok(at(6).glow>.8&&at(18).glow>.8,'dawn and dusk glow');
 assert.equal(at(12).glow,0);assert.equal(at(0).glow,0);
});
