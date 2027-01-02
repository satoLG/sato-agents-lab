import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../static/vendor/three.module.min.js';
import {allowedPosition} from '../static/js/home-navigation.js';
import {PASSAGE,createSanctuary} from '../static/js/santuario.js';
import {TUNNEL} from '../static/js/seaside-layout.js';
import {ARCH,BARRIER,CAR,LAND,MAP,WALL,ceiling,groundHeight,lightSteps,obstacles,plants,roadX,walkHeight,walkable} from '../static/js/mirante-layout.js';
import {barrierPieces,oldCar,wallFace,wallPieces} from '../static/js/mirante-pecas.js';
import {createTown,townPlan} from '../static/js/mirante-cidade.js';
import {whole} from '../static/js/in-slices.js';

const mesh=geometry=>new T.Mesh(geometry,new T.MeshBasicMaterial()),house={parts:{},lit:mesh,thing:mesh,finish:mesh};
const sanctuary=createSanctuary(house),items=plants();
const sound=(geometry,name)=>{for(const key of ['position','normal','color'])assert(geometry.attributes[key].array.every(Number.isFinite),`${name}: ${key}`);return (geometry.index?.count??geometry.attributes.position.count)/3;};
// Walks straight from one spot to another, in steps of a few centimetres.
const way=(from,to,free)=>{for(let k=0;k<=200;k++){const x=from.x+(to.x-from.x)*k/200,z=from.z+(to.z-from.z)*k/200;if(!free(x,z))return [x,z];}return null;};

test('from the tunnel door one walks through the sanctuary to the passage, and into the dark',()=>{
 const {points,colliders}=sanctuary,free=(x,z)=>sanctuary.walkable(x,z,.34)&&!colliders.some(c=>Math.hypot(c.x-x,c.z-z)<c.radius+.34);
 assert.equal(way(points.door,points.passage,free),null);assert(free(points.inside.x,points.inside.z));
 const on=k=>[TUNNEL.x+k*Math.sin(TUNNEL.yaw),TUNNEL.z+k*Math.cos(TUNNEL.yaw)],far=Math.hypot(points.passage.x-TUNNEL.x,points.passage.z-TUNNEL.z);
 assert(sanctuary.walkable(...on(far+2.5),.34),'the passage goes on behind its mouth');assert(!sanctuary.walkable(...on(far+1.1+PASSAGE.deep),.34),'but not for ever');
 for(const k of [3,7,11,far]){const [x,z]=on(k),y=sanctuary.groundHeight(x,z);assert(Math.abs(y-TUNNEL.y)<.7&&sanctuary.ceiling(x,z)-y>1.6,`${k}`);}
 assert.equal(sanctuary.groundHeight(0,0),null);assert(sanctuary.dusk(...on(far))>.95&&sanctuary.dusk(...on(0))<.05);
});

test('the sanctuary is drawn only while its door is open or somebody is in it',()=>{
 sanctuary.within(0,0);sanctuary.setOpen(0);assert.equal(sanctuary.root.visible,false);
 sanctuary.setOpen(1);assert.equal(sanctuary.root.visible,true);assert.equal(sanctuary.open,1);
 sanctuary.setOpen(0);assert(sanctuary.within(sanctuary.points.inside.x,sanctuary.points.inside.z));assert.equal(sanctuary.root.visible,true);
 assert(sanctuary.lights.length>=4&&sanctuary.lights.every(l=>[l.x,l.y,l.z,l.power].every(Number.isFinite)));
});

test('on the other side one leaves the arch, walks down the road and is stopped by the barriers',()=>{
 const area={minX:-10,maxX:14,minZ:-ARCH.deep,maxZ:BARRIER,obstacles:obstacles(items),inside:walkable},free=(x,z)=>allowedPosition(x,z,area,.34);
 assert.equal(way({x:0,z:-ARCH.deep+.6},{x:0,z:4},free),null);
 for(let z=4;z<BARRIER-1;z+=.2)assert(free(roadX(z),z),`the road at ${z.toFixed(1)}`);
 for(let x=-12;x<16;x+=.25)for(const z of [BARRIER-.3,BARRIER+2])assert(!walkable(x,z,.34),`${x}`);
 for(let x=-WALL.half;x<WALL.half;x+=.25)if(Math.abs(x)>ARCH.half)assert(!walkable(x,-.1,.34),'the wall is whole');
 assert(free(CAR.x-1.75,CAR.z+1.1),'one can stand beside the old car');
 assert(ceiling(0,-2)>2.5&&walkHeight(0,-2)===0);
});

test('the way down has slopes, no steps, and the town lies well below it',()=>{
 for(let z=.3;z<BARRIER;z+=.1)assert(Math.abs(walkHeight(roadX(z),z+.1)-walkHeight(roadX(z),z))<.06,`${z}`);
 assert(walkHeight(roadX(20),20)<-2);const houses=townPlan();assert(houses.length>120);
 for(const {x,z} of houses)assert(groundHeight(x,z)<walkHeight(roadX(29),29)-6);
});

test('the wood stays within its map, off the road, and lets sun through',()=>{
 assert(items.length>200&&items.length<520);
 for(const {kind,x,y,z} of items){assert([x,y,z].every(Number.isFinite),kind);assert(x>LAND.X0&&x<LAND.X1&&z>LAND.Z0&&z<LAND.Z1,kind);}
 const light=whole(lightSteps(items,96)),mean=list=>list.reduce((s,v)=>s+v,0)/list.length;
 assert(light.sun.every(v=>v>=0&&v<=1)&&light.sky.every(v=>v>=0&&v<=1));const sun=mean(light.sun);assert(sun>.3&&sun<.9,`${sun}`);
 assert.equal(light.sun[Math.floor((-1-MAP.minZ)/MAP.depth*96)*96+48],0,'none of it in the passage');
});

test('what stands there is sound and cheap enough for a phone',()=>{
 const flames=[],uniforms={uForestNight:{value:0},cameraLocal:{value:new T.Vector3()}},town=createTown({uniforms},.7);
 const faces={wall:sound(wallFace(),'wall'),pieces:sound(wallPieces(flames,.7),'pieces'),car:sound(oldCar(),'car'),barriers:sound(barrierPieces(),'barriers'),town:town.mesh.geometry.index.count/3};
 assert(town.mesh.geometry.attributes.position.array.every(Number.isFinite));assert.equal(flames.length,1);
 assert(Object.values(faces).reduce((a,b)=>a+b)<90000,JSON.stringify(faces));
});
