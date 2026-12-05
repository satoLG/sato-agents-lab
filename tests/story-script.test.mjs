import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STORY,ENDINGS,START,exits,reachableEndings,wrap} from '../static/js/story-script.js';
import {missingGlyphs} from '../static/js/game-story.js';

test('all 8 endings are reachable from the start and every exit leads somewhere',()=>{
 assert.deepEqual(reachableEndings(),[0,1,2,3,4,5,6,7]);
 for(const [id,node] of Object.entries(STORY)){
  for(const to of exits(node))assert.ok(STORY[to],`${id} -> ${to}`);
  const kinds=[!!node.choices,!!node.next,node.ending!==undefined].filter(Boolean).length;
  assert.equal(kinds,1,`${id} needs exactly one of choices, next or ending`);
  if(node.choices)assert.equal(node.choices.length,2,`${id} offers two choices`);
 }
 assert.ok(STORY[START]);
});

test('each ending has exactly one node; one true ending, two good ones',()=>{
 const nodes=Object.values(STORY).filter(node=>node.ending!==undefined).map(node=>node.ending).sort();
 assert.deepEqual(nodes,[0,1,2,3,4,5,6,7]);
 assert.deepEqual(ENDINGS.map(e=>e.kind).filter(k=>k!=='bad'),['good','good','true']);
 assert.equal(STORY.fire.defend,true);
});

test('the sleep loop asks twice before hibernating',()=>{
 assert.equal(STORY.start.choices[0].to,'dream');assert.equal(STORY.dream.next,'again');
 assert.equal(STORY.again.choices[0].to,'hibernate');assert.equal(STORY.hibernate.ending,0);
});

test('texts fit the 8-bit screen in both languages',()=>{
 for(const [id,node] of Object.entries(STORY))for(const lang of ['pt','en']){
  const lines=wrap(node[lang].normalize('NFC'));
  assert.ok(lines.length<=4,`${id}/${lang} has ${lines.length} lines`);
  assert.ok(lines.every(line=>[...line].length<=41));
  assert.equal(node[lang],node[lang].toUpperCase(),`${id}/${lang} is in capitals`);
  for(const choice of node.choices||[])assert.ok([...`2 ${choice[lang]}`].length<=41,`${id} choice`);
 }
 for(const ending of ENDINGS)for(const lang of ['pt','en'])assert.ok([...ending[lang]].length<=41);
});

test('wrap breaks on words and splits words longer than a line',()=>{
 assert.deepEqual(wrap('UM DOIS TRES',7),['UM DOIS','TRES']);
 assert.deepEqual(wrap('ABCDEFGHIJ',4),['ABCD','EFGH','IJ']);
});

test('the pixel font draws every character of the story',()=>{
 const texts=Object.values(STORY).flatMap(node=>[node.pt,node.en,...(node.choices||[]).flatMap(c=>[c.pt,c.en])]).concat(ENDINGS.flatMap(e=>[e.pt,e.en]));
 assert.deepEqual(missingGlyphs(texts.join(' ')),[]);
 assert.deepEqual(missingGlyphs('CÓDIGO-FONTE ÀÉÊÍÕÚÇ 0123456789 #1 > * 03:00 ª º'),[]);
});
