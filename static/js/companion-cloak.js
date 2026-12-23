import * as T from '../vendor/three.module.min.js';

// The companion's tattered brown cloak, simulated as cloth in the page.
// Its shape when worn, its fabric and how firmly each vertex keeps that shape
// come from tools/blender/build_companion_cloak.py (static/models/companion/
// cloak.glb). Here every vertex of the robe and the capelet is a particle
// (Verlet integration): springs along every triangle edge, softer ones across
// each pair of triangles to resist bending, gravity, air drag, a little wind,
// and collisions with the ball, the arms, the floor and, while it falls out
// of it, the delivery tube. Each particle is also pulled towards its place on
// the worn cloak, carried by the head, as hard as its _PIN weight says times
// `attach`: 0 lets the whole cloak fall free (the spawn), 1 wears it (the
// hood almost rigid, the torn hem nearly free).
// The rope knot is rigid and rides with the head, in front of the cowl.

export const CLOAK_MODEL=new URL('../models/companion/cloak.glb',import.meta.url).href;
export async function loadCloak(url=CLOAK_MODEL){
 const {GLTFLoader,MeshoptDecoder}=await import('../vendor/gltf-loader.module.js');
 return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)).scene;
}

// The centre of the ball in the robot's rest pose (hips .54 + spine .66).
const HEAD=new T.Vector3(0,1.2,0);
const STEP=1/60,MAX_STEPS=3,ITERATIONS=4,GRAVITY=9.8;
const BALL_RADIUS=.575,ARM_RADIUS=.075,ARM_HALF=.17,GLOW_RADIUS=.45;
const WORN_AIR=.985,BEND=.32;

function clothMaterial(source,glow){
 const material=source.clone();
 material.side=T.DoubleSide;material.transparent=false;material.alphaTest=.5;material.depthWrite=true;
 material.metalness=0;material.roughness=.95;
 material.onBeforeCompile=shader=>{
  shader.uniforms.uGlow=glow.amount;shader.uniforms.uGlowAt=glow.at;
  shader.vertexShader='varying vec3 vCloakWorld;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvCloakWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='varying vec3 vCloakWorld;\nuniform float uGlow;\nuniform vec3 uGlowAt;\n'+shader.fragmentShader
   // The inside of the cloak is deep in its own shadow: a mystery.
   .replace('#include <map_fragment>','#include <map_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb*=.32;')
   // The LED eyes light the inside of the hood around the visor.
   .replace('#include <opaque_fragment>',`float cloakGlow=uGlow*exp(-pow(distance(vCloakWorld,uGlowAt)/${GLOW_RADIUS.toFixed(2)},2.))*(gl_FrontFacing?.3:1.);
    outgoingLight+=vec3(.12,.45,1.)*cloakGlow*.9;
    #include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>'companion-cloak-v1';
 return material;
}

export function createCloak(rig,model,{reduced=()=>false}={}){
 model.updateMatrixWorld(true);
 const cloths=[],rigid=[];
 model.traverse(o=>{if(o.isMesh)(o.geometry.getAttribute('_pin')?cloths:rigid).push(o);});
 if(!cloths.length)throw new Error('cloak.glb has no cloth');
 const glow={amount:{value:0},at:{value:new T.Vector3()}};
 const group=new T.Group();group.name='companion-cloak';rig.root.add(group);

 // Particles: vertices of each cloth welded by position (never across cloths).
 const restList=[],pinList=[],parts=[];
 const v=new T.Vector3();
 for(const source of cloths){
  const position=source.geometry.getAttribute('position'),pins=source.geometry.getAttribute('_pin'),map=new Map(),index=new Int32Array(position.count);
  for(let i=0;i<position.count;i++){
   v.fromBufferAttribute(position,i).applyMatrix4(source.matrixWorld);
   const key=`${Math.round(v.x*2000)},${Math.round(v.y*2000)},${Math.round(v.z*2000)}`;
   if(!map.has(key)){map.set(key,restList.length/3);restList.push(v.x,v.y,v.z);pinList.push(pins.getX(i));}
   index[i]=map.get(key);
  }
  const triangles=source.geometry.index?Array.from(source.geometry.index.array):Array.from({length:position.count},(_,i)=>i);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(position.count*3),3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('uv',source.geometry.getAttribute('uv').clone());
  geometry.setIndex(triangles);
  const mesh=new T.Mesh(geometry,clothMaterial(source.material,glow));mesh.name=source.name||'cloak-cloth';mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=false;group.add(mesh);
  parts.push({mesh,index,triangles});
 }
 const count=restList.length/3,rest=Float32Array.from(restList),pin=Float32Array.from(pinList);
 const local=new Float32Array(count*3);for(let i=0;i<count*3;i++)local[i]=rest[i]-HEAD.getComponent(i%3);
 const shared=new Float32Array(count*3);
 for(const part of parts){const seen=new Uint8Array(count),twice=new Uint8Array(count);for(const p of part.index){if(seen[p])twice[p]=1;seen[p]=1;}part.seams=[...part.index.keys()].filter(i=>twice[part.index[i]]);}
 const pos=new Float32Array(count*3),prev=new Float32Array(count*3),target=new Float32Array(count*3),inv=new Float32Array(count);

 // Springs: every edge, then across every pair of triangles sharing one.
 const edges=new Map(),opposite=new Map(),springs=[];
 const restDistance=(a,b)=>Math.hypot(rest[a*3]-rest[b*3],rest[a*3+1]-rest[b*3+1],rest[a*3+2]-rest[b*3+2]);
 const link=(a,b,k)=>{if(a===b)return;const key=a<b?`${a},${b}`:`${b},${a}`;if(edges.has(key))return;edges.set(key,springs.length/4);springs.push(a,b,restDistance(a,b),k);};
 for(const part of parts){
  const t=part.triangles,ix=part.index;
  for(let i=0;i<t.length;i+=3){
   const tri=[ix[t[i]],ix[t[i+1]],ix[t[i+2]]];
   for(let e=0;e<3;e++){
    const a=tri[e],b=tri[(e+1)%3],c=tri[(e+2)%3];link(a,b,1);
    const key=a<b?`${a},${b}`:`${b},${a}`;if(!opposite.has(key))opposite.set(key,[]);opposite.get(key).push(c);
   }
  }
 }
 for(const ends of opposite.values())if(ends.length===2)link(ends[0],ends[1],BEND);
 // Zips: vertices that touch on the worn cloak but share no triangle, like
 // the two front edges of the hood above the face, stay together.
 const partOf=new Int32Array(count);parts.forEach((part,p)=>{for(const i of part.index)partOf[i]=p;});
 for(let a=0;a<count;a++)for(let b=a+1;b<count;b++){
  if(partOf[a]!==partOf[b])continue;const d=restDistance(a,b);if(d<.03)link(a,b,1);
 }
 // Tethers: loose cloth may swing, but never hang farther from the nearest
 // held point (the neck, the cowl, the capelet's top) than it was at rest,
 // so the robe does not stretch under its own weight. Only on the robot:
 // a loose pile (the spawn) is crumpled, and pulling it taut drags it off.
 const anchor=new Int32Array(count).fill(-1),reach=new Float32Array(count);
 for(let i=0;i<count;i++){if(pin[i]>=.29)continue;let best=Infinity;for(let j=0;j<count;j++){if(pin[j]<.29||partOf[j]!==partOf[i])continue;const d=restDistance(i,j);if(d<best){best=d;anchor[i]=j;}}reach[i]=best*1.03;}
 const springCount=springs.length/4,sa=new Int32Array(springCount),sb=new Int32Array(springCount),sl=new Float32Array(springCount),sk=new Float32Array(springCount),bend=new Uint8Array(springCount);
 for(let s=0;s<springCount;s++){sa[s]=springs[s*4];sb[s]=springs[s*4+1];sl[s]=springs[s*4+2];sk[s]=springs[s*4+3];bend[s]=sk[s]<1?1:0;}

 // The rope knot is rigid and goes with the head: it sits on the cowl,
 // which hardly moves, and never swings on its own.
 const fromRest=new T.Matrix4().makeTranslation(-HEAD.x,-HEAD.y,-HEAD.z);
 const ties=rigid.map(source=>{
  const mesh=source.clone();mesh.matrixAutoUpdate=false;mesh.material=source.material.clone();mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=false;group.add(mesh);
  return {mesh,sourceMatrix:source.matrixWorld.clone()};
 });

 // A dark core inside the robe, under the ball: through a rip or under the
 // hem there is something in there, never the hollow cloth.
 const core=new T.Mesh(new T.LatheGeometry([[0,-.7],[.46,-.68],[.48,-.45],[.4,-.2],[.25,0],[0,.04]].map(([x,y])=>new T.Vector2(x,y)),16),new T.MeshBasicMaterial({color:'#0d0906'}));
 core.name='cloak-core';core.matrixAutoUpdate=false;core.frustumCulled=false;group.add(core);
 const coreAt=new T.Matrix4().makeTranslation(0,-.25,0);
 const head=new T.Matrix4(),rootInverse=new T.Matrix4(),lastHead=new T.Vector3(),headAt=new T.Vector3();
 const state={attach:1,air:WORN_AIR,clock:0,acc:0,spheres:[],capsules:[],floor:0,tube:null,wind:1.6,limp:1};
 let ready=false;

 function readTargets(){
  rig.head.updateWorldMatrix(true,false);head.copy(rig.head.matrixWorld);const e=head.elements;
  for(let i=0;i<count;i++){
   const x=local[i*3],y=local[i*3+1],z=local[i*3+2];
   target[i*3]=e[0]*x+e[4]*y+e[8]*z+e[12];target[i*3+1]=e[1]*x+e[5]*y+e[9]*z+e[13];target[i*3+2]=e[2]*x+e[6]*y+e[10]*z+e[14];
  }
  headAt.setFromMatrixPosition(head);
 }
 // Snap the cloak onto the robot, at rest.
 function wear(){readTargets();pos.set(target);prev.set(target);state.attach=1;state.air=WORN_AIR;state.limp=1;lastHead.copy(headAt);ready=true;}
 // Let the cloak go: it starts squeezed into the tube above the mouth and
 // falls out, limp. at is the tube's axis at its mouth; turn spins it about
 // the vertical (radians), so the hood lands with its opening to one side.
 // lift starts it that much higher up the tube (out of sight), falling.
 function drop(at,{radius=.75,squeeze=.5,speed=2.4,turn=0,limp=.2,lift=0}={}){
  state.attach=0;state.air=.94;state.limp=limp;state.tube={x:at.x,z:at.z,y:at.y,radius};
  const c=Math.cos(turn),s=Math.sin(turn);
  // The worn shape, turned, lifted above the mouth and squeezed.
  for(let i=0;i<count;i++){
   const rx=rest[i*3]*c+rest[i*3+2]*s,rz=-rest[i*3]*s+rest[i*3+2]*c;
   const x=at.x+rx*squeeze,y=at.y+lift+.12+(rest[i*3+1]-.1),z=at.z+rz*squeeze;
   pos[i*3]=x;pos[i*3+1]=y;pos[i*3+2]=z;prev[i*3]=x;prev[i*3+1]=y+speed*STEP;prev[i*3+2]=z;
  }
  readTargets();lastHead.copy(headAt);ready=true;
 }

 function collide(friction){
  const spheres=state.spheres,capsules=state.capsules,floor=state.floor,tube=state.tube;
  for(let i=0;i<count;i++){
   const ix=i*3;let x=pos[ix],y=pos[ix+1],z=pos[ix+2],hit=0;
   for(const s of spheres){
    const dx=x-s.x,dy=y-s.y,dz=z-s.z,d2=dx*dx+dy*dy+dz*dz,r=s.r;
    if(d2<r*r){const d=Math.sqrt(d2)||1e-6,k=r/d;x=s.x+dx*k;y=s.y+dy*k;z=s.z+dz*k;hit=Math.max(hit,friction*.3);}
   }
   for(const c of capsules){
    const ax=c.ax,ay=c.ay,az=c.az,bx=c.bx-ax,by=c.by-ay,bz=c.bz-az,len=bx*bx+by*by+bz*bz||1;
    let t=((x-ax)*bx+(y-ay)*by+(z-az)*bz)/len;t=t<0?0:t>1?1:t;
    const px=ax+bx*t,py=ay+by*t,pz=az+bz*t,dx=x-px,dy=y-py,dz=z-pz,d2=dx*dx+dy*dy+dz*dz,r=c.r;
    if(d2<r*r){const d=Math.sqrt(d2)||1e-6,k=r/d;x=px+dx*k;y=py+dy*k;z=pz+dz*k;}
   }
   if(tube&&y>tube.y){const dx=x-tube.x,dz=z-tube.z,d=Math.hypot(dx,dz),r=tube.radius;if(d>r){x=tube.x+dx*r/d;z=tube.z+dz*r/d;}}
   if(y<floor+.012){y=floor+.012;hit=friction;}
   pos[ix]=x;pos[ix+1]=y;pos[ix+2]=z;
   // Friction: what touches loses part of its motion along the surface.
   if(hit){prev[ix]+=(x-prev[ix])*hit;prev[ix+2]+=(z-prev[ix+2])*hit;if(y<=floor+.012)prev[ix+1]=y;}
  }
 }
 function tether(){
  for(let i=0;i<count;i++){
   const a=anchor[i];if(a<0)continue;
   const ix=i*3,ax=a*3,dx=pos[ix]-pos[ax],dy=pos[ix+1]-pos[ax+1],dz=pos[ix+2]-pos[ax+2],d=Math.sqrt(dx*dx+dy*dy+dz*dz),r=reach[i];
   if(d>r){const k=r/d;pos[ix]=pos[ax]+dx*k;pos[ix+1]=pos[ax+1]+dy*k;pos[ix+2]=pos[ax+2]+dz*k;}
  }
 }
 function step(){
  state.clock+=STEP;const air=state.air,g=GRAVITY*STEP*STEP,attach=state.attach,t=state.clock,wind=state.wind*STEP*STEP,limp=state.limp;
  for(let i=0;i<count;i++){
   const ix=i*3,x=pos[ix],y=pos[ix+1],z=pos[ix+2],free=1-pin[i];
   // A slow breeze that only the loose fabric feels.
   const gust=free*free*wind*(.55+.45*Math.sin(t*.7));
   pos[ix]+=(x-prev[ix])*air+gust*Math.sin(t*1.3+y*2.1+z)*1.1;
   pos[ix+1]+=(y-prev[ix+1])*air-g;
   pos[ix+2]+=(z-prev[ix+2])*air+gust*Math.cos(t*.9+x*2.7)*.9;
   prev[ix]=x;prev[ix+1]=y;prev[ix+2]=z;
   const hold=pin[i]*attach;inv[i]=hold>=.99?0:1;
   if(hold>0){const k=hold>=.99?1:hold;pos[ix]+=(target[ix]-pos[ix])*k;pos[ix+1]+=(target[ix+1]-pos[ix+1])*k;pos[ix+2]+=(target[ix+2]-pos[ix+2])*k;}
  }
  for(let it=0;it<ITERATIONS;it++){
   for(let s=0;s<springCount;s++){
    const a=sa[s]*3,b=sb[s]*3,wa=inv[sa[s]],wb=inv[sb[s]],w=wa+wb;if(!w)continue;
    const dx=pos[b]-pos[a],dy=pos[b+1]-pos[a+1],dz=pos[b+2]-pos[a+2],d=Math.sqrt(dx*dx+dy*dy+dz*dz);if(d<1e-7)continue;
    const f=(d-sl[s])/(d*w)*(bend[s]?sk[s]*limp:sk[s]);
    pos[a]+=dx*f*wa;pos[a+1]+=dy*f*wa;pos[a+2]+=dz*f*wa;pos[b]-=dx*f*wb;pos[b+1]-=dy*f*wb;pos[b+2]-=dz*f*wb;
   }
   if(state.attach>.5)tether();
   collide(it===ITERATIONS-1?.85:0);
  }
 }
 function draw(){
  rig.root.updateWorldMatrix(true,false);rootInverse.copy(rig.root.matrixWorld).invert();const e=rootInverse.elements;
  for(const part of parts){
   const array=part.mesh.geometry.attributes.position.array,ix=part.index;
   for(let i=0;i<ix.length;i++){
    const p=ix[i]*3,x=pos[p],y=pos[p+1],z=pos[p+2];
    array[i*3]=e[0]*x+e[4]*y+e[8]*z+e[12];array[i*3+1]=e[1]*x+e[5]*y+e[9]*z+e[13];array[i*3+2]=e[2]*x+e[6]*y+e[10]*z+e[14];
   }
   part.mesh.geometry.attributes.position.needsUpdate=true;part.mesh.geometry.computeVertexNormals();
   // Copies of one particle (a seam, the tip of the hood) share one normal,
   // so a closed seam shades as one piece of cloth.
   const normal=part.mesh.geometry.attributes.normal.array;shared.fill(0);
   for(let i=0;i<ix.length;i++){const p=ix[i]*3;shared[p]+=normal[i*3];shared[p+1]+=normal[i*3+1];shared[p+2]+=normal[i*3+2];}
   for(const i of part.seams){const p=ix[i]*3,x=shared[p],y=shared[p+1],z=shared[p+2],l=Math.hypot(x,y,z)||1;normal[i*3]=x/l;normal[i*3+1]=y/l;normal[i*3+2]=z/l;}
  }
  // While the cloak is loose (falling, piled up) its rope stays out of
  // sight, until the cloak sits on the robot.
  for(const tie of ties){tie.mesh.visible=state.attach>.85;tie.mesh.matrix.copy(rootInverse).multiply(head).multiply(fromRest).multiply(tie.sourceMatrix);tie.mesh.matrixWorldNeedsUpdate=true;}
  glow.at.value.set(0,.06,.42).applyMatrix4(head);
  core.visible=state.attach>.95;core.matrix.copy(rootInverse).multiply(head).multiply(coreAt);core.matrixWorldNeedsUpdate=true;
 }
 // Colliders from the robot itself: the ball and each visible arm.
 function bodyColliders(extra){
  const spheres=[],capsules=[];
  rig.spine.updateWorldMatrix(true,false);const ball=new T.Vector3().setFromMatrixPosition(rig.spine.matrixWorld);
  spheres.push({x:ball.x,y:ball.y,z:ball.z,r:BALL_RADIUS});
  // The core holds the robe out like a body would, once the cloak is worn.
  if(state.attach>.95){const c=new T.Vector3(0,-.75,0).applyMatrix4(rig.spine.matrixWorld);spheres.push({x:c.x,y:c.y,z:c.z,r:.48});}
  const arms=rig.arms.filter(arm=>arm.mesh.visible).map(arm=>arm.mesh);
  for(const object of [...arms,...(extra||[])]){
   object.updateWorldMatrix(true,false);
   const a=new T.Vector3(0,-ARM_HALF,0).applyMatrix4(object.matrixWorld),b=new T.Vector3(0,ARM_HALF,0).applyMatrix4(object.matrixWorld);
   capsules.push({ax:a.x,ay:a.y,az:a.z,bx:b.x,by:b.y,bz:b.z,r:ARM_RADIUS});
  }
  return {spheres,capsules};
 }

 return {
  group,wear,drop,
  get attach(){return state.attach;},set attach(value){state.attach=Math.max(0,Math.min(1,value));},
  get air(){return state.air;},set air(value){state.air=value;},
  set limp(value){state.limp=value;},
  set tube(value){state.tube=value;},
  set glow(value){glow.amount.value=value;},
  get particles(){return count;},get springs(){return springCount;},
  // One frame: dt in seconds; floor is the ground height under the robot;
  // arms adds loose arm meshes (the spawn) as colliders.
  update(dt,{floor=0,arms=null}={}){
   if(!ready)wear();
   readTargets();
   if(reduced()){pos.set(target);prev.set(target);draw();return;}
   // A jump (a portal, a new scenario, a reset) carries the cloak along.
   if(state.attach>.9&&headAt.distanceTo(lastHead)>1.2){pos.set(target);prev.set(target);}
   lastHead.copy(headAt);
   const {spheres,capsules}=bodyColliders(arms);state.spheres=spheres;state.capsules=capsules;state.floor=floor;
   state.acc=Math.min(state.acc+dt,STEP*MAX_STEPS);
   while(state.acc>=STEP){step();state.acc-=STEP;}
   draw();
  },
  // For tests: how many particles sit under a height, and the lowest one.
  stats(){let low=Infinity,high=-Infinity,bad=0;for(let i=0;i<count;i++){const y=pos[i*3+1];if(!Number.isFinite(y))bad++;low=Math.min(low,y);high=Math.max(high,y);}return {low,high,bad};},
  positions:pos,
  dispose(){for(const part of parts){part.mesh.geometry.dispose();part.mesh.material.dispose();}for(const tie of ties)tie.mesh.material.dispose();core.geometry.dispose();core.material.dispose();group.removeFromParent();}
 };
}
