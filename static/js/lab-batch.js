import * as T from '../vendor/three.module.min.js';

// Compressed models (glTF with quantized attributes: normalized integers,
// sometimes interleaved) are turned into plain floats before merging, so the
// batch neither copies raw integers nor clips them when moved.
const readers = ['getX','getY','getZ','getW'];
function floatAttributes(geometry) {
  for (const name of ['position','normal','uv','color']) {
    const source = geometry.getAttribute(name);
    if (!source || (source.array instanceof Float32Array && !source.normalized && !source.isInterleavedBufferAttribute)) continue;
    const size = source.itemSize, count = source.count, array = new Float32Array(count * size);
    for (let i = 0; i < count; i++) for (let c = 0; c < size; c++) array[i * size + c] = source[readers[c]](i);
    geometry.setAttribute(name, new T.BufferAttribute(array, size));
  }
  return geometry;
}

// Collapse the stationary chamber by material. Bones, screens with moving parts,
// status rings and interactive signs are kept separate by their caller.
export function batchStatic(scene) {
  scene.updateMatrixWorld(true);
  const toLocal=scene.matrixWorld.clone().invert();
  const buckets = new Map();
  scene.traverse(object => {
    if (!object.isMesh || object.isInstancedMesh || object.userData.dynamic || object.userData.walkable || object.userData.station || Array.isArray(object.material) || object.material.transparent) return;
    const key = `${object.material.uuid}:${object.castShadow}:${object.receiveShadow}`;
    if (!buckets.has(key)) buckets.set(key,[]);
    buckets.get(key).push(object);
  });
  for (const objects of buckets.values()) {
    if (objects.length < 2) continue;
    const parts = objects.map(m => { const g = floatAttributes(m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()); return g.applyMatrix4(toLocal.clone().multiply(m.matrixWorld)); });
    const geometry = new T.BufferGeometry();
    for (const attribute of ['position','normal','uv','color']) {
      if (!parts.every(g => g.hasAttribute(attribute))) continue;
      const length = parts.reduce((n,g) => n + g.getAttribute(attribute).array.length,0);
      const merged = new Float32Array(length); let offset = 0;
      for (const g of parts) { const source = g.getAttribute(attribute).array; merged.set(source,offset); offset += source.length; }
      geometry.setAttribute(attribute,new T.BufferAttribute(merged,parts[0].getAttribute(attribute).itemSize));
    }
    geometry.computeBoundingSphere();
    const batch = new T.Mesh(geometry,objects[0].material); batch.castShadow = objects[0].castShadow; batch.receiveShadow = objects[0].receiveShadow; scene.add(batch);
    for (const object of objects) object.removeFromParent();
    for (const part of parts) part.dispose();
  }
}

// Batch by original material at each rigid joint; retain finish maps and metalness.
export function batchRobot(rig) {
 const parents=[];rig.root.traverse(o=>{if(o.children.length)parents.push(o);});
 rig.ownedGeometry=[];
 for(const parent of parents){
  const pieces=parent.children.filter(o=>o.isMesh&&!o.userData.dynamic&&!o.material.transparent);
  if(pieces.length<2)continue;
  const temporary=new T.Group();pieces.forEach(piece=>temporary.add(piece));
  batchStatic(temporary);
  for(const child of [...temporary.children]){parent.add(child);if(!pieces.includes(child))rig.ownedGeometry.push(child.geometry);}
 }
}
