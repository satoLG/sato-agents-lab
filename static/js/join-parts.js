import * as T from '../vendor/three.module.min.js';
// Several indexed geometries with the same attributes, made into one.
export function joinParts(parts){
 const out=new T.BufferGeometry(),index=[];let base=0;
 for(const part of parts){for(const i of part.index.array)index.push(i+base);base+=part.attributes.position.count;}
 for(const name of Object.keys(parts[0].attributes)){const size=parts[0].attributes[name].itemSize,all=new Float32Array(base*size);let at=0;for(const part of parts){all.set(part.attributes[name].array,at);at+=part.attributes[name].array.length;}out.setAttribute(name,new T.BufferAttribute(all,size));}
 out.setIndex(index);for(const part of parts)part.dispose();return out;
}
