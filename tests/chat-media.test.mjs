import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inlineUnits,joinUnits,plainText,hasInlineMedia,hasBigMedia} from '../static/js/chat-media.js';

test('a registered image token is one unit between characters', () => {
  const units = inlineUnits('Léo [[img:sato-head]]!');
  assert.deepEqual(units, ['L', 'é', 'o', ' ', {image: 'sato-head', big: false}, '!']);
  assert.equal(joinUnits(units.slice(0, 5)), 'Léo [[img:sato-head]]');
});

test('unknown tokens never render and plain text drops every token', () => {
  assert.deepEqual(inlineUnits('a[[img:https-evil]]b'), ['a', 'b']);
  assert.equal(plainText('Oi [[img:sato-head]] e [[img:nada]]'), 'Oi  e ');
  assert.equal(plainText('sem imagem'), 'sem imagem');
  assert.equal(hasInlineMedia('[[img:sato-head]]'), true);
  assert.equal(hasInlineMedia('[img:sato-head]'), false);
});

test('the big variant survives cutting and joining', () => {
  const text = 'Leonardo Sato[[img:sato-head big]]';
  assert.equal(joinUnits(inlineUnits(text)), text);
  assert.equal(hasBigMedia(text), true);
  assert.equal(hasBigMedia('a [[img:sato-head]]'), false);
  assert.equal(plainText(text), 'Leonardo Sato');
});
