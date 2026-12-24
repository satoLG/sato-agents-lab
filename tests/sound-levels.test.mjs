import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULTS,LEVELS,gainOf,readLevels,writeLevels} from '../static/js/sound-levels.js';

const store=new Map();globalThis.localStorage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};

test('three volumes, kept between visits and safe against a broken store',()=>{
 assert.deepEqual(LEVELS,['all','effects','ambient']);
 for(const kind of LEVELS){assert.deepEqual(readLevels()[kind],{v:DEFAULTS[kind],on:true});assert.equal(gainOf(kind,readLevels()[kind]),1);}
 const levels=readLevels();levels.effects={v:.2,on:true};levels.ambient={v:.5,on:false};writeLevels(levels);assert.deepEqual(readLevels(),levels);
 assert.equal(gainOf('ambient',levels.ambient),0);assert.ok(gainOf('effects',levels.effects)<.1);assert.equal(gainOf('all',{v:0,on:true}),0);
 for(const broken of ['{','null','[]','{"all":{"v":9},"effects":{"v":"loud"}}']){store.set([...store.keys()][0],broken);for(const {v,on} of Object.values(readLevels()))assert.ok(v>=0&&v<=1&&on);}
});
