import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../static/vendor/three.module.min.js';
import {placeModels,ROOM_MODEL} from '../static/js/home-room.js';

// A tiny stand-in for the room built in code: a bed part with a plain frame,
// and the computer part with the screen the story game draws on.
function room(){
 const base=new T.Group(),mesh=name=>{const m=new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial());m.name=name;return m;};
 const bed=new T.Group();bed.name='room-part-bed';bed.add(mesh(''),mesh(''));
 const computer=new T.Group();computer.name='room-part-computer';computer.add(mesh(''),mesh('room-crt-screen'),mesh('room-button-red'));
 base.add(bed,computer);return base;
}
function model(...names){
 const scene=new T.Group();
 for(const name of names){const node=new T.Group();node.name=name;const map=new T.Texture();node.add(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map})));scene.add(node);}
 return scene;
}
const meshes=group=>{const list=[];group.traverse(o=>{if(o.isMesh)list.push(o);});return list;};

test('a Blender object named after a part replaces the pieces built for it',()=>{
 const base=room(),placed=placeModels(base,model('bed'));
 assert.deepEqual(placed,['bed']);
 const bed=base.getObjectByName('room-part-bed');
 assert.equal(meshes(bed).length,1);assert.ok(meshes(bed)[0].material.isMeshStandardMaterial);
 assert.equal(meshes(base.getObjectByName('room-part-computer')).length,3,'other parts stay as built');
});

test('what the games and the night drive survives a replaced part',()=>{
 const base=room();placeModels(base,model('computer'));
 const names=meshes(base.getObjectByName('room-part-computer')).map(m=>m.name);
 assert.ok(names.includes('room-crt-screen'));assert.ok(names.includes('room-button-red'));assert.equal(names.length,3);
});

test('extra objects are added and their textures skip the retro shrink',()=>{
 const base=room(),placed=placeModels(base,model('cat','bed'));
 assert.deepEqual(placed,['cat','bed']);
 const cat=base.getObjectByName('cat');assert.equal(cat.parent,base);
 assert.equal(meshes(cat)[0].material.map.userData.keepDetail,true);
});

test('the model is looked up next to the other static assets',()=>{
 assert.match(ROOM_MODEL,/\/static\/models\/room\/room\.glb$/);
});

test('the Blender parts list matches the parts the room builds',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../static/js/home-room.js',import.meta.url),'utf8');
 const built=[...new Set([...source.matchAll(/part\('([a-z-]+)'\)/g)].map(m=>m[1]))].sort();
 const listed=JSON.parse(await readFile(new URL('../tools/blender/room_parts.json',import.meta.url),'utf8')).parts.map(p=>p.name).sort();
 assert.deepEqual(listed,built);
});
