import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../static/vendor/three.module.min.js';
import {placeModels,ROOM_MODEL,BAKE_SCALE} from '../static/js/home-room.js';
import {sceneNight} from '../static/js/scene-night.js';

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

// Pieces baked in Blender come as a material named baked-*, the day light as
// its map and the night light as its emissive map.
test('baked pieces are drawn unlit and fade from the day light to the night light',()=>{
 const scene=new T.Group(),node=new T.Group();node.name='desk';
 const day=new T.Texture(),night=new T.Texture();
 const geometry=new T.BoxGeometry();geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*3),3));
 node.add(new T.Mesh(geometry,new T.MeshStandardMaterial({name:'baked-desk',map:day,emissiveMap:night})));scene.add(node);
 const base=room();placeModels(base,scene);
 const [mesh]=meshes(base.getObjectByName('desk'));
 assert.ok(mesh.material.isMeshBasicMaterial);assert.equal(mesh.material.map,day);
 assert.equal(mesh.material.userData.keepsLight,true,'the night tint leaves it alone');
 assert.equal(mesh.material.color.r,BAKE_SCALE);assert.equal(mesh.geometry.hasAttribute('color'),false);
 assert.equal(day.userData.keepDetail,true);assert.equal(night.userData.keepDetail,true);
 const shader={uniforms:{},vertexShader:'',fragmentShader:'#include <map_fragment>'};mesh.material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.uBakedNight.value,night);assert.equal(shader.uniforms.uNight,sceneNight.uNight);
 assert.match(shader.fragmentShader,/mix\(texture2D\(map,vMapUv\),texture2D\(uBakedNight,vMapUv\),uNight\)/);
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

// The Blender computer frames the screen the page draws; nothing of it may sit
// in front of the screen, or the screen goes dark behind it.
test('nothing of the Blender computer covers its screen',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {MeshoptDecoder}=await import('../static/vendor/gltf-loader.module.js');
 const {CRT}=await import('../static/js/home-room.js');
 await MeshoptDecoder.ready;
 const glb=await readFile(new URL('../static/models/room/room.glb',import.meta.url));
 const jsonLength=glb.readUInt32LE(12),gltf=JSON.parse(glb.subarray(20,20+jsonLength).toString('utf8'));
 const binStart=20+jsonLength+8,bin=glb.subarray(binStart,binStart+glb.readUInt32LE(20+jsonLength));
 const node=gltf.nodes.find(n=>n.name==='computer');assert.ok(node,'the model has a computer');
 const [tx,ty,tz]=node.translation||[0,0,0],[sx,sy,sz]=node.scale||[1,1,1];
 const scale={5120:127,5121:255,5122:32767,5123:65535,5126:1};
 for(const primitive of gltf.meshes[node.mesh].primitives){
  const accessor=gltf.accessors[primitive.attributes.POSITION],view=gltf.bufferViews[accessor.bufferView];
  const packed=view.extensions?.EXT_meshopt_compression;
  let bytes;
  if(packed){
   bytes=new Uint8Array(packed.count*packed.byteStride);
   MeshoptDecoder.decodeGltfBuffer(bytes,packed.count,packed.byteStride,new Uint8Array(bin.buffer,bin.byteOffset+(packed.byteOffset||0),packed.byteLength),packed.mode,packed.filter||'NONE');
  }else bytes=new Uint8Array(bin.buffer,bin.byteOffset+(view.byteOffset||0),view.byteLength);
  const data=new DataView(bytes.buffer,bytes.byteOffset),stride=view.byteStride||12,size={5120:1,5121:1,5122:2,5123:2,5126:4}[accessor.componentType];
  const read={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5126:'getFloat32'}[accessor.componentType];
  const div=accessor.normalized?scale[accessor.componentType]:1;
  for(let i=0;i<accessor.count;i++){
   const at=(accessor.byteOffset||0)+i*stride,v=k=>data[read](at+k*size,true)/div;
   const x=tx+sx*v(0),y=ty+sy*v(1),z=tz+sz*v(2);
   if(Math.abs(x-CRT.x)<CRT.width/2&&Math.abs(y-CRT.y)<CRT.height/2)assert.ok(z<CRT.z-.004,`a vertex at z ${z.toFixed(4)} covers the screen`);
  }
 }
});
