import * as T from '../vendor/three.module.min.js';

// The companion's tattered brown cloak, simulated as cloth in the page.
// Its shape when worn, its fabric and how firmly each vertex keeps that shape
// come from tools/blender/build_companion_cloak.py (static/models/companion/
// cloak.glb). Here every vertex of the robe and the capelet is a particle
// (Verlet integration): springs along every triangle edge, softer ones across
// each pair of triangles to resist bending, gravity, air drag, a little wind,
// and collisions with the ball, the arms and the floor. Each particle is also
// pulled towards its place on the cloak's shape, as hard as `attach` says: at
// 1 it is worn, carried by the head as hard as its _PIN weight (the hood
// almost rigid, the torn hem nearly free); at 0 the air carries it (the
// spawn), all of it only lightly held (see `drift`).
// The cloth does not test itself for collisions, which a phone could not
// afford. Instead the shape the air gives it never folds over itself: from
// the worn cloak it only moves out or in from its own axis, by a factor that
// depends on the direction and the height, so what lies outside stays outside.
// The rope knot is rigid and sewn onto the cowl: it rides on three of its
// particles, so it is there from the moment the cloak falls. Two cords hang
// from it, each a short chain of particles of its own (gravity, drag, the
// robot's body and, when worn, the cloak's front), drawn as thin tubes.

export const CLOAK_MODEL=new URL('../models/companion/cloak.glb',import.meta.url).href;
export async function loadCloak(url=CLOAK_MODEL){
 const {GLTFLoader,MeshoptDecoder}=await import('../vendor/gltf-loader.module.js');
 return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)).scene;
}

// The centre of the ball in the robot's rest pose (hips .54 + spine .66).
const HEAD=new T.Vector3(0,1.2,0);
// Steps follow the frame (144 Hz screens take one short step a frame, 30 Hz
// two), so the cloth never lags the robot by a frame and then catches up.
const STEP=1/60,MAX_DT=.05,ITERATIONS=4,GRAVITY=9.8;
const BALL_RADIUS=.575,ARM_RADIUS=.075,ARM_HALF=.17,GLOW_RADIUS=.45;
const WORN_AIR=.985,BEND=.32,CARRY=.78,LIFT=.8,ALONG=.58;
// In the air: how firmly the shape holds the hem and, on top of that, the
// hood; how much of its fall is weight; how much of the way it goes along.
const DRIFT_HOLD=.035,DRIFT_FIRM=.16,DRIFT_WEIGHT=.12,DRIFT_ALONG=.86,DRIFT_AIR=.93;
// Gathered, the skirt is pulled in to GATHERED of its width in PLEATS folds,
// as deep as it takes for the same length of cloth to go round.
// Empty, the hood hangs in the same folds, SLACK narrower than with the ball.
// The hem trails the way it goes by TRAIL seconds, and each breath of air
// under it makes it wider and shorter by PUFF.
const PLEATS=7,GATHERED=.56,SLACK=.17,TRAIL=.16,PUFF=.07,SHOULDER=-.3,HEM=-1.12,WIDTH_BINS=48,WIDTH_TOP=.75,WIDTH_LOW=-1.2;
const ROPE_POINTS=8,ROPE_RADIUS=.016,ROPE_SIDES=6;

function clothMaterial(source,glow){
 const material=source.clone();
 material.side=T.DoubleSide;material.transparent=false;material.alphaTest=.5;material.depthWrite=true;
 material.metalness=0;material.roughness=.95;
 material.onBeforeCompile=shader=>{
  shader.uniforms.uGlow=glow.amount;shader.uniforms.uGlowAt=glow.at;
  shader.vertexShader='attribute float wet;varying float vWet;varying vec3 vCloakWorld;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvWet=wet;vCloakWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='varying float vWet;varying vec3 vCloakWorld;\nuniform float uGlow;\nuniform vec3 uGlowAt;\n'+shader.fragmentShader
   // The inside of the cloak is deep in its own shadow: a mystery.
   .replace('#include <map_fragment>',`#include <map_fragment>
    if(!gl_FrontFacing)diffuseColor.rgb*=.32;
    // Soaked cloth is darker and deeper in colour, with an uneven edge where the
    // water reached, and it shines.
    float soaked=smoothstep(.32,.62,vWet+.07*sin(vCloakWorld.x*11.+vCloakWorld.z*7.)+.05*sin(vCloakWorld.z*19.-vCloakWorld.y*6.));
    {float lum=dot(diffuseColor.rgb,vec3(.3,.59,.11));diffuseColor.rgb=mix(diffuseColor.rgb,max(vec3(0.),mix(vec3(lum),diffuseColor.rgb,1.35))*vec3(.46,.5,.58),soaked);}`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.34,soaked);')
   // The LED eyes light the inside of the hood around the visor.
   .replace('#include <opaque_fragment>',`float cloakGlow=uGlow*exp(-pow(distance(vCloakWorld,uGlowAt)/${GLOW_RADIUS.toFixed(2)},2.))*(gl_FrontFacing?.3:1.);
    outgoingLight+=vec3(.12,.45,1.)*cloakGlow*.9;
    #include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>'companion-cloak-v2';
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
  geometry.setAttribute('wet',new T.BufferAttribute(new Float32Array(position.count),1).setUsage(T.DynamicDrawUsage));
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
 // so the robe does not stretch under its own weight. Only on the robot: in
 // the air the cloak opens wider than it is worn.
 const anchor=new Int32Array(count).fill(-1),reach=new Float32Array(count);
 for(let i=0;i<count;i++){if(pin[i]>=.29)continue;let best=Infinity;for(let j=0;j<count;j++){if(pin[j]<.29||partOf[j]!==partOf[i])continue;const d=restDistance(i,j);if(d<best){best=d;anchor[i]=j;}}reach[i]=best*1.03;}
 const springCount=springs.length/4,sa=new Int32Array(springCount),sb=new Int32Array(springCount),sl=new Float32Array(springCount),sk=new Float32Array(springCount);
 for(let s=0;s<springCount;s++){sa[s]=springs[s*4];sb[s]=springs[s*4+1];sl[s]=springs[s*4+2];sk[s]=springs[s*4+3];}

 // The knot rides on a frame of three cowl particles next to its centre,
 // its frontmost point, and is drawn from the start.
 const cowlPart=parts.findIndex(part=>/cowl/.test(part.mesh.name));
 const ties=rigid.map(source=>{
  const centre=new T.Vector3(0,0,-Infinity),vertex=new T.Vector3(),position=source.geometry.getAttribute('position');
  for(let i=0;i<position.count;i++){vertex.fromBufferAttribute(position,i).applyMatrix4(source.matrixWorld);if(vertex.z>centre.z)centre.copy(vertex);}
  centre.z-=.04;
  const near=[...Array(count).keys()].filter(i=>cowlPart<0||partOf[i]===cowlPart).map(i=>({i,d:Math.hypot(rest[i*3]-centre.x,rest[i*3+1]-centre.y,rest[i*3+2]-centre.z)})).sort((p,q)=>p.d-q.d);
  const a=near[0].i,pick=test=>near.find(p=>test(p.i))?.i??near[1].i;
  const b=pick(i=>Math.abs(rest[i*3]-rest[a*3])>.06),c=pick(i=>Math.abs(rest[i*3+1]-rest[a*3+1])>.06&&i!==b);
  const mesh=source.clone();mesh.matrixAutoUpdate=false;mesh.material=source.material.clone();mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=false;group.add(mesh);
  const frame=new T.Matrix4();particleFrame(rest,a,b,c,frame);
  return {mesh,a,b,c,centre,restInverse:frame.clone().invert(),sourceMatrix:source.matrixWorld.clone()};
 });
 const knot=ties[0]||null,knotFrame=new T.Matrix4();
 // The cords: where they hang from on the knot, in its rest frame.
 const ropeMaterial=knot?knot.mesh.material:new T.MeshStandardMaterial({color:'#c8b089',roughness:.9});
 const ropes=(knot?[[.36,-.022],[.3,.024]]:[]).map(([length,side])=>{
  const from=knot.centre.clone().add(new T.Vector3(side,-.035,.01)),segment=length/(ROPE_POINTS-1);
  const p=new Float32Array(ROPE_POINTS*3),q=new Float32Array(ROPE_POINTS*3);
  const rings=ROPE_POINTS,geometry=new T.BufferGeometry(),index=[];
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(rings*ROPE_SIDES*3),3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('normal',new T.BufferAttribute(new Float32Array(rings*ROPE_SIDES*3),3).setUsage(T.DynamicDrawUsage));
  for(let r=0;r<rings-1;r++)for(let k=0;k<ROPE_SIDES;k++){const a=r*ROPE_SIDES+k,b=r*ROPE_SIDES+(k+1)%ROPE_SIDES,c=a+ROPE_SIDES,d=b+ROPE_SIDES;index.push(a,c,b,b,c,d);}
  geometry.setIndex(index);
  const mesh=new T.Mesh(geometry,ropeMaterial);mesh.name='cloak-cord';mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=false;group.add(mesh);
  // A knot and a frayed tassel at the end.
  const end=new T.Mesh(new T.SphereGeometry(.021,10,6),ropeMaterial),tassel=new T.Mesh(new T.ConeGeometry(.024,.07,7,1,true).translate(0,-.035,0),ropeMaterial);
  for(const o of [end,tassel]){o.matrixAutoUpdate=false;o.frustumCulled=false;group.add(o);}
  tassel.material=ropeMaterial.clone();tassel.material.side=T.DoubleSide;
  return {from,segment,p,q,mesh,end,tassel,ready:false};
 });
 // The cloak's front, as a radius by height in the head's frame, for the
 // cords to lie on once it is worn.
 const FRONT_BINS=24,frontRadius=new Float32Array(FRONT_BINS);
 for(let i=0;i<count;i++){const x=local[i*3],y=local[i*3+1],z=local[i*3+2];if(z<=0||Math.abs(x)>z*.6)continue;const bin=Math.round((y+1.2)/1.2*(FRONT_BINS-1));if(bin<0||bin>=FRONT_BINS)continue;frontRadius[bin]=Math.max(frontRadius[bin],Math.hypot(x,z));}

 // How narrow the cloak is by height, for the ball to come up inside it.
 const narrow=new Float32Array(WIDTH_BINS).fill(Infinity),binOf=y=>Math.max(0,Math.min(WIDTH_BINS-1,Math.round((y-WIDTH_LOW)/(WIDTH_TOP-WIDTH_LOW)*(WIDTH_BINS-1))));
 for(let i=0;i<count;i++){const bin=binOf(local[i*3+1]),radius=Math.hypot(local[i*3],local[i*3+2]);for(let b=Math.max(0,bin-1);b<=Math.min(WIDTH_BINS-1,bin+1);b++)narrow[b]=Math.min(narrow[b],radius);}
 // Each particle's direction from the axis, and how much of the skirt it is.
 const around=new Float32Array(count),skirt=new Float32Array(count),hood=new Float32Array(count);
 for(let i=0;i<count;i++){around[i]=Math.atan2(local[i*3],local[i*3+2]);const p=Math.max(0,Math.min(1,(SHOULDER-local[i*3+1])/(SHOULDER-HEM)));skirt[i]=p*(2-p);const u=Math.max(0,Math.min(1,(local[i*3+1]-SHOULDER-.05)/.35));hood[i]=u*u*(3-2*u)*Math.min(1,Math.hypot(local[i*3],local[i*3+2])/.3)*Math.min(1,Math.max(0,(.68-local[i*3+1])/.25));}

 // Nothing is drawn inside the robe: an invisible body (see bodyColliders)
 // holds it out, and through a rip or under the hem only cloth shows.
 const head=new T.Matrix4(),rootInverse=new T.Matrix4(),lastHead=new T.Vector3(),headAt=new T.Vector3(),ballAt=new T.Vector3();
 const state={attach:1,clock:0,lastStep:STEP,spheres:[],capsules:[],floor:0,wind:1.6,twist:0};
 // Where the air has the cloak: its middle (the head's place in it), which way
 // it is turned, and its shape: gather (0 open, 1 folded in), slack (how empty
 // it hangs), flare (the hem lifted open), ripple (waves running down the
 // skirt) and puff (a breath of air under it). speed is its own, smoothed.
 const air={on:false,at:new T.Vector3(),turn:new T.Quaternion(),gather:0,slack:0,flare:0,ripple:0,puff:0},lastAir=new T.Vector3(),speed=new T.Vector3();
 const carrier=new T.Matrix4(),carrierAt=new T.Vector3(),carrierTurn=new T.Quaternion(),headTurn=new T.Quaternion(),twisting=new T.Quaternion(),ONE=new T.Vector3(1,1,1),widen=new Float32Array(WIDTH_BINS);
 let ready=false;

 function readTargets(){
  rig.head.updateWorldMatrix(true,false);head.copy(rig.head.matrixWorld);headAt.setFromMatrixPosition(head);
  if(air.on){readDrift();return;}
  const e=head.elements;
  // twist turns the worn shape about the head's vertical: the spawn starts it
  // at how the cloak landed and the arms turn it to the front.
  const c=Math.cos(state.twist),s=Math.sin(state.twist);
  for(let i=0;i<count;i++){
   const lx=local[i*3],y=local[i*3+1],lz=local[i*3+2],x=lx*c+lz*s,z=-lx*s+lz*c;
   target[i*3]=e[0]*x+e[4]*y+e[8]*z+e[12];target[i*3+1]=e[1]*x+e[5]*y+e[9]*z+e[13];target[i*3+2]=e[2]*x+e[6]*y+e[10]*z+e[14];
  }
 }
 // The shape in the air, which becomes the worn one as attach goes to 1.
 function readDrift(){
  const worn=state.attach,loose=1-worn,t=state.clock;
  headTurn.setFromRotationMatrix(head).multiply(twisting.setFromAxisAngle(T.Object3D.DEFAULT_UP,state.twist));
  carrierAt.lerpVectors(air.at,headAt,worn);carrierTurn.slerpQuaternions(air.turn,headTurn,worn);
  const e=carrier.compose(carrierAt,carrierTurn,ONE).elements;
  // The ball is wider than the neck: that opens as much as the ball needs to
  // come through, at each height, all the way round.
  const ball=ballAt.setFromMatrixPosition(rig.spine.matrixWorld).y-carrierAt.y;
  for(let b=0;b<WIDTH_BINS;b++){const y=WIDTH_LOW+b/(WIDTH_BINS-1)*(WIDTH_TOP-WIDTH_LOW)-ball,wide=Math.sqrt(Math.max(0,BALL_RADIUS*BALL_RADIUS-y*y));widen[b]=1+loose*(Math.min(1.6,Math.max(1,(wide+.02)/Math.max(.05,narrow[b])))-1);}
  for(let b=1;b<WIDTH_BINS-1;b++)widen[b]=Math.max(widen[b],(widen[b-1]+widen[b+1])/2);
  const gather=air.gather*loose,slack=air.slack*loose,flare=air.flare*loose,ripple=air.ripple*loose,puff=air.puff*loose*PUFF,tx=-speed.x*TRAIL*loose,tz=-speed.z*TRAIL*loose;
  for(let i=0;i<count;i++){
   const y=local[i*3+1],s=skirt[i],a=around[i],inwards=1-(1-GATHERED)*gather*s-slack*(SLACK*hood[i]+.07*s);
   const pleat=Math.sqrt(2*(1-inwards*inwards))/PLEATS*Math.cos(PLEATS*a+.35*Math.sin(2*a+1));
   const wave=ripple*s*(Math.sin(2*a+y*3.2+t*4.3)+.7*Math.sin(3*a-y*4+t*5.9)),out=flare*s*s+wave;
   // What the hem gains outwards it loses in height.
   const k=(inwards+pleat+out+puff)*widen[binOf(y)],x=local[i*3]*k,z=local[i*3+2]*k,up=y*(1-puff)+Math.max(0,out)*s*.35;
   target[i*3]=e[0]*x+e[4]*up+e[8]*z+e[12]+tx*s*s;target[i*3+1]=e[1]*x+e[5]*up+e[9]*z+e[13];target[i*3+2]=e[2]*x+e[6]*up+e[10]*z+e[14]+tz*s*s;
  }
 }
 // Snap the cloak onto the robot, at rest.
 function wear(){air.on=false;state.twist=0;readTargets();pos.set(target);prev.set(target);state.attach=1;lastHead.copy(headAt);for(const rope of ropes)rope.ready=false;ready=true;}
 // Let the air carry the cloak: called every frame with where and how it is
 // (see `air`), from the first one, which puts it there, until attach is 1.
 function drift({at,turn,gather=0,slack=0,flare=0,ripple=0,puff=0}){
  const first=!air.on;air.on=true;air.at.copy(at);air.turn.copy(turn);Object.assign(air,{gather,slack,flare,ripple,puff});
  if(!first)return;
  state.attach=0;state.lastStep=STEP;for(const rope of ropes)rope.ready=false;
  speed.set(0,0,0);rig.spine.updateWorldMatrix(true,false);readTargets();pos.set(target);prev.set(target);lastAir.copy(carrierAt);lastHead.copy(headAt);ready=true;
 }

 function collide(friction,r=1){
  const spheres=state.spheres,capsules=state.capsules,floor=state.floor;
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
   if(y<floor+.012){y=floor+.012;hit=friction;}
   pos[ix]=x;pos[ix+1]=y;pos[ix+2]=z;
   // Friction: what touches loses part of its motion along the surface.
   if(hit){hit=1-Math.pow(1-hit,r);prev[ix]+=(x-prev[ix])*hit;prev[ix+2]+=(z-prev[ix+2])*hit;if(y<=floor+.012)prev[ix+1]=y;}
  }
 }
 function tether(){
  for(let i=0;i<count;i++){
   const a=anchor[i];if(a<0)continue;
   const ix=i*3,ax=a*3,dx=pos[ix]-pos[ax],dy=pos[ix+1]-pos[ax+1],dz=pos[ix+2]-pos[ax+2],d=Math.sqrt(dx*dx+dy*dy+dz*dz),r=reach[i];
   if(d>r){const k=r/d;pos[ix]=pos[ax]+dx*k;pos[ix+1]=pos[ax+1]+dy*k;pos[ix+2]=pos[ax+2]+dz*k;}
  }
 }
 // Per particle weights for a step, kept until attach or the step changes.
 const pinDamp=new Float32Array(count),pinPull=new Float32Array(count);let weightsFor='';
 function weights(attach,r){
  const key=attach+','+r+','+air.on;if(key===weightsFor)return;weightsFor=key;
  for(let i=0;i<count;i++){const hold=pin[i]*attach+(air.on?(1-attach)*(DRIFT_HOLD+DRIFT_FIRM*pin[i]):0);pinDamp[i]=Math.pow(1-.4*hold,r);pinPull[i]=hold>=.99?1:hold>0?1-Math.pow(1-hold,r):0;inv[i]=hold>=.99?0:1;}
 }
 let lastFacing=null;
 function swirl(angle){
  const c=Math.cos(angle),n=Math.sin(angle),{x:cx,z:cz}=headAt;
  for(const list of [pos,prev])for(let i=0;i<count;i++){const p=i*3,x=list[p]-cx,z=list[p+2]-cz;list[p]=cx+x*c+z*n;list[p+2]=cz-x*n+z*c;}
 }
 // How wet each bit of cloth is, 0 to 1: at once under the surface, then it
 // dries slowly, the hem last, as the water runs down.
 const soak=new Float32Array(count);let soaking=false,surface=null;const DRY=1/9;
 function wetten(dt){
  if(surface===null&&!soaking)return;let any=surface!==null;
  for(let i=0;i<count;i++){const under=surface!==null&&pos[i*3+1]<surface;if(under)soak[i]=Math.min(1,soak[i]+dt*9);else if(soak[i]>0){soak[i]=Math.max(0,soak[i]-dt*DRY*(.7+.6*pin[i]));any=true;}}
  soaking=any;
 }
 function step(h){
  // r: this step against the 60 Hz step that the weights were tuned for.
  const r=h/STEP,ratio=h/state.lastStep;state.lastStep=h;state.clock+=h;
  const attach=state.attach,loose=air.on?1-attach:0,drag=Math.pow(WORN_AIR+(DRIFT_AIR-WORN_AIR)*loose,r),g=GRAVITY*h*h*(1-(1-DRIFT_WEIGHT)*loose),t=state.clock,wind=state.wind*h*h;
  weights(attach,Math.round(r*1000)/1000);
  for(let i=0;i<count;i++){
   const ix=i*3,x=pos[ix],y=pos[ix+1],z=pos[ix+2],free=1-pin[i];
   // A slow breeze that only the loose fabric feels.
   const gust=free*free*wind*(.55+.45*Math.sin(t*.7));
   // The firmer the fabric (the hood) the more its own motion dies out, so it
   // follows the head without trembling; the loose hem keeps swinging.
   const damp=drag*pinDamp[i]*ratio,vx=(x-prev[ix])*damp,vy=(y-prev[ix+1])*damp,vz=(z-prev[ix+2])*damp;
   // In water it hardly weighs, moves slowly and waves like weed.
   if(surface!==null&&y<surface){
    const slow=Math.pow(.93,r),sway=free*free*h*h;
    pos[ix]+=vx*slow+sway*2.6*Math.sin(t*1.5+y*3.1+z*2.);pos[ix+1]+=vy*slow-g*.06;pos[ix+2]+=vz*slow+sway*2.6*Math.cos(t*1.25+x*2.7+y*2.);
   }else{
    pos[ix]+=vx+gust*Math.sin(t*1.3+y*2.1+z)*1.1;
    pos[ix+1]+=vy-g*(1+.35*soak[i]);
    pos[ix+2]+=vz+gust*Math.cos(t*.9+x*2.7)*.9;
   }
   prev[ix]=x;prev[ix+1]=y;prev[ix+2]=z;
   const k=pinPull[i];
   if(k>0){pos[ix]+=(target[ix]-pos[ix])*k;pos[ix+1]+=(target[ix+1]-pos[ix+1])*k;pos[ix+2]+=(target[ix+2]-pos[ix+2])*k;}
  }
  for(let it=0;it<ITERATIONS;it++){
   for(let s=0;s<springCount;s++){
    const a=sa[s]*3,b=sb[s]*3,wa=inv[sa[s]],wb=inv[sb[s]],w=wa+wb;if(!w)continue;
    const dx=pos[b]-pos[a],dy=pos[b+1]-pos[a+1],dz=pos[b+2]-pos[a+2],d=Math.sqrt(dx*dx+dy*dy+dz*dz);if(d<1e-7)continue;
    const f=(d-sl[s])/(d*w)*sk[s];
    pos[a]+=dx*f*wa;pos[a+1]+=dy*f*wa;pos[a+2]+=dz*f*wa;pos[b]-=dx*f*wb;pos[b+1]-=dy*f*wb;pos[b+2]-=dz*f*wb;
   }
   if(state.attach>.5)tether();
   collide(it===ITERATIONS-1?.85:0,r);
  }
  stepRopes(h,r,ratio);
 }
 // The cords: a chain from the knot, pulled by gravity and pushed out of the
 // body and, when the cloak is worn, out of its front.
 const anchorAt=new T.Vector3(),headInverse=new T.Matrix4(),probe=new T.Vector3();
 function stepRopes(h,r,ratio){
  if(!knot)return;
  particleFrame(pos,knot.a,knot.b,knot.c,knotFrame);knotFrame.multiply(knot.restInverse);
  headInverse.copy(head).invert();
  const drag=Math.pow(.975,r)*ratio,g=GRAVITY*h*h,worn=state.attach>.85;
  for(const rope of ropes){
   const p=rope.p,q=rope.q;anchorAt.copy(rope.from).applyMatrix4(knotFrame);
   if(!rope.ready){for(let k=0;k<ROPE_POINTS;k++){p[k*3]=q[k*3]=anchorAt.x;p[k*3+1]=q[k*3+1]=anchorAt.y-k*rope.segment;p[k*3+2]=q[k*3+2]=anchorAt.z;}rope.ready=true;}
   for(let k=1;k<ROPE_POINTS;k++){const i=k*3;for(let c=0;c<3;c++){const x=p[i+c];p[i+c]+=(x-q[i+c])*drag-(c===1?g:0);q[i+c]=x;}}
   p[0]=anchorAt.x;p[1]=anchorAt.y;p[2]=anchorAt.z;
   for(let it=0;it<6;it++){
    for(let k=1;k<ROPE_POINTS;k++){
     const a=(k-1)*3,b=k*3,dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2],d=Math.sqrt(dx*dx+dy*dy+dz*dz)||1e-6,f=(d-rope.segment)/d;
     if(k===1){p[b]-=dx*f;p[b+1]-=dy*f;p[b+2]-=dz*f;}else{p[a]+=dx*f*.5;p[a+1]+=dy*f*.5;p[a+2]+=dz*f*.5;p[b]-=dx*f*.5;p[b+1]-=dy*f*.5;p[b+2]-=dz*f*.5;}
    }
    for(let k=1;k<ROPE_POINTS;k++){
     const i=k*3;let x=p[i],y=p[i+1],z=p[i+2];
     for(const s of state.spheres){const dx=x-s.x,dy=y-s.y,dz=z-s.z,d2=dx*dx+dy*dy+dz*dz,rr=s.r+ROPE_RADIUS;if(d2<rr*rr){const d=Math.sqrt(d2)||1e-6,f=rr/d;x=s.x+dx*f;y=s.y+dy*f;z=s.z+dz*f;}}
     if(worn){
      // On the cloak's front: out to its radius at that height.
      probe.set(x,y,z).applyMatrix4(headInverse);const bin=Math.round((probe.y+1.2)/1.2*(FRONT_BINS-1));
      if(probe.z>0&&bin>=0&&bin<FRONT_BINS&&frontRadius[bin]>0){const radius=Math.hypot(probe.x,probe.z),want=frontRadius[bin]+ROPE_RADIUS+.01;if(radius<want){probe.x*=want/radius;probe.z*=want/radius;probe.applyMatrix4(head);x=probe.x;y=probe.y;z=probe.z;}}
     }
     if(y<state.floor+ROPE_RADIUS){y=state.floor+ROPE_RADIUS;q[i]+=(x-q[i])*.5;q[i+2]+=(z-q[i+2])*.5;}
     p[i]=x;p[i+1]=y;p[i+2]=z;
    }
   }
  }
 }
 function draw(){
  rig.root.updateWorldMatrix(true,false);rootInverse.copy(rig.root.matrixWorld).invert();const e=rootInverse.elements;
  for(const part of parts){
   const array=part.mesh.geometry.attributes.position.array,ix=part.index;
   if(soaking){const wet=part.mesh.geometry.attributes.wet;for(let i=0;i<ix.length;i++)wet.array[i]=soak[ix[i]];wet.needsUpdate=true;}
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
  for(const tie of ties){particleFrame(pos,tie.a,tie.b,tie.c,knotFrame);tie.mesh.matrix.copy(rootInverse).multiply(knotFrame).multiply(tie.restInverse).multiply(tie.sourceMatrix);tie.mesh.matrixWorldNeedsUpdate=true;}
  for(const rope of ropes)if(rope.ready)drawRope(rope);
  glow.at.value.set(0,.06,.42).applyMatrix4(head);
 }
 const ropeTangent=new T.Vector3(),ropeNormal=new T.Vector3(),ropeBinormal=new T.Vector3(),ropePoint=new T.Vector3(),ropeUp=new T.Vector3(),ropeQuat=new T.Quaternion();
 function drawRope(rope){
  const p=rope.p,position=rope.mesh.geometry.attributes.position.array,normal=rope.mesh.geometry.attributes.normal.array,e=rootInverse.elements;
  ropeNormal.set(1,0,0);
  for(let k=0;k<ROPE_POINTS;k++){
   const a=Math.max(0,k-1)*3,b=Math.min(ROPE_POINTS-1,k+1)*3;ropeTangent.set(p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]).normalize();
   // Carry the side direction along the rope so the tube does not twist.
   ropeNormal.addScaledVector(ropeTangent,-ropeNormal.dot(ropeTangent));if(ropeNormal.lengthSq()<1e-6)ropeNormal.set(0,0,1).addScaledVector(ropeTangent,-ropeTangent.z);ropeNormal.normalize();
   ropeBinormal.crossVectors(ropeTangent,ropeNormal);
   // Thinner towards the end, where it frays.
   const radius=ROPE_RADIUS*(1-.25*k/(ROPE_POINTS-1));
   for(let s=0;s<ROPE_SIDES;s++){
    const angle=s/ROPE_SIDES*Math.PI*2,cx=Math.cos(angle),sx=Math.sin(angle),nx=ropeNormal.x*cx+ropeBinormal.x*sx,ny=ropeNormal.y*cx+ropeBinormal.y*sx,nz=ropeNormal.z*cx+ropeBinormal.z*sx;
    ropePoint.set(p[k*3]+nx*radius,p[k*3+1]+ny*radius,p[k*3+2]+nz*radius).applyMatrix4(rootInverse);
    const o=(k*ROPE_SIDES+s)*3;position[o]=ropePoint.x;position[o+1]=ropePoint.y;position[o+2]=ropePoint.z;
    normal[o]=e[0]*nx+e[4]*ny+e[8]*nz;normal[o+1]=e[1]*nx+e[5]*ny+e[9]*nz;normal[o+2]=e[2]*nx+e[6]*ny+e[10]*nz;
   }
  }
  rope.mesh.geometry.attributes.position.needsUpdate=true;rope.mesh.geometry.attributes.normal.needsUpdate=true;
  // The end knot and the tassel, along the last bit of cord.
  const last=(ROPE_POINTS-1)*3,before=(ROPE_POINTS-2)*3;
  ropeUp.set(p[before]-p[last],p[before+1]-p[last+1],p[before+2]-p[last+2]).normalize();ropeQuat.setFromUnitVectors(new T.Vector3(0,1,0),ropeUp);
  ropePoint.set(p[last],p[last+1],p[last+2]);
  rope.end.matrix.compose(ropePoint,ropeQuat,new T.Vector3(1,1,1)).premultiply(rootInverse);rope.end.matrixWorldNeedsUpdate=true;
  rope.tassel.matrix.copy(rope.end.matrix);rope.tassel.matrixWorldNeedsUpdate=true;
 }
 // Colliders from the robot itself: the ball and each visible arm.
 function bodyColliders(extra){
  const spheres=[],capsules=[];
  rig.spine.updateWorldMatrix(true,false);const ball=new T.Vector3().setFromMatrixPosition(rig.spine.matrixWorld);
  spheres.push({x:ball.x,y:ball.y,z:ball.z,r:BALL_RADIUS});
  // The core holds the robe out like a body would, once the cloak is worn.
  if(state.attach>.5){const c=new T.Vector3(0,-.75,0).applyMatrix4(rig.spine.matrixWorld);spheres.push({x:c.x,y:c.y,z:c.z,r:.48*Math.min(1,state.attach*2-1)});}
  const arms=rig.arms.filter(arm=>arm.mesh.visible).map(arm=>arm.mesh);
  // Its feet, kicking at the hem, and loose round parts.
  const feet=rig.feet?rig.feet.filter(foot=>foot.mesh.visible).map(foot=>foot.mesh):[];
  for(const object of [...feet,...(extra||[]).filter(o=>o.userData.ball)]){object.updateWorldMatrix(true,false);const c=new T.Vector3(0,.07,0).applyMatrix4(object.matrixWorld);spheres.push({x:c.x,y:c.y,z:c.z,r:object.userData.ball||.13});}
  for(const object of [...arms,...(extra||[]).filter(o=>!o.userData.ball)]){
   object.updateWorldMatrix(true,false);
   const a=new T.Vector3(0,-ARM_HALF,0).applyMatrix4(object.matrixWorld),b=new T.Vector3(0,ARM_HALF,0).applyMatrix4(object.matrixWorld);
   capsules.push({ax:a.x,ay:a.y,az:a.z,bx:b.x,by:b.y,bz:b.z,r:ARM_RADIUS});
  }
  return {spheres,capsules};
 }

 return {
  group,wear,drift,
  get attach(){return state.attach;},set attach(value){state.attach=Math.max(0,Math.min(1,value));if(state.attach===1)air.on=false;},
  get twist(){return state.twist;},set twist(value){state.twist=value;},
  set glow(value){glow.amount.value=value;},
  // How much of the cloak is wet, 0 to 1.
  get wet(){let sum=0;for(let i=0;i<count;i++)sum+=soak[i];return sum/count;},
  get particles(){return count;},get springs(){return springCount;},
  // One frame: dt in seconds; floor is the ground height under the robot;
  // arms adds loose arm meshes (the spawn) as colliders.
  update(dt,{floor=0,arms=null,water=null}={}){
   surface=water;wetten(dt);
   if(!ready)wear();
   rig.spine.updateWorldMatrix(true,false);readTargets();
   if(reduced()){pos.set(target);prev.set(target);stepRopes(STEP,1,1);draw();return;}
   // A jump (a portal, a new scenario, a reset) carries the cloak along.
   if(state.attach>.9&&headAt.distanceTo(lastHead)>1.2){pos.set(target);prev.set(target);for(const rope of ropes)rope.ready=false;}
   // Going fast it takes the cloak along for most of the way: the hem still
   // streams behind a run and billows in a leap, but the cloak never blows
   // flat out or turns inside out over the hood.
   if(state.attach>.9&&dt>0&&headAt.distanceTo(lastHead)<=1.2){
    const dx=headAt.x-lastHead.x,dy=headAt.y-lastHead.y,dz=headAt.z-lastHead.z,fast=(v,from,over)=>Math.min(1,Math.max(0,v/dt-from)/over);
    const along=fast(Math.hypot(dx,dz),2,4)*ALONG,by=fast(Math.abs(dy),1.6,3.5)*LIFT;
    if(along||by)for(const list of [pos,prev])for(let i=0;i<count*3;i+=3){list[i]+=dx*along;list[i+1]+=dy*by;list[i+2]+=dz*along;}
   }
   lastHead.copy(headAt);
   // In the air it goes along with itself, the hem a little behind.
   if(air.on){for(const list of [pos,prev])for(let i=0;i<count;i++)for(let c=0;c<3;c++)list[i*3+c]+=(carrierAt.getComponent(c)-lastAir.getComponent(c))*DRIFT_ALONG;if(dt>0){const k=1-Math.exp(-dt*7);for(const c of 'xyz')speed[c]+=((carrierAt[c]-lastAir[c])/dt-speed[c])*k;}lastAir.copy(carrierAt);}
   // The robot turning on its own axis takes most of the cloak round with it,
   // so a quick turn or a twirl swirls the hem instead of throwing it flat out.
   const facing=Math.atan2(head.elements[8],head.elements[10]),spun=lastFacing===null?0:Math.atan2(Math.sin(facing-lastFacing),Math.cos(facing-lastFacing));lastFacing=facing;
   if(state.attach>.9&&Math.abs(spun)>1e-4)swirl(spun*CARRY);
   const {spheres,capsules}=bodyColliders(arms);state.spheres=spheres;state.capsules=capsules;state.floor=floor;
   const total=Math.min(dt,MAX_DT);
   if(total>0){const n=Math.max(1,Math.ceil(total/STEP-1e-6)),h=total/n;for(let k=0;k<n;k++)step(h);}
   draw();
  },
  // For tests: how many particles sit under a height, and the lowest one.
  stats(){let low=Infinity,high=-Infinity,bad=0;for(let i=0;i<count;i++){const y=pos[i*3+1];if(!Number.isFinite(y))bad++;low=Math.min(low,y);high=Math.max(high,y);}return {low,high,bad};},
  positions:pos,
  dispose(){for(const part of parts){part.mesh.geometry.dispose();part.mesh.material.dispose();}for(const tie of ties)tie.mesh.material.dispose();for(const rope of ropes){rope.mesh.geometry.dispose();rope.end.geometry.dispose();rope.tassel.geometry.dispose();rope.tassel.material.dispose();}group.removeFromParent();}
 };
}

// An orthonormal frame on three particles: origin a, x towards b, y towards c.
function particleFrame(p,a,b,c,out){
 const o=new T.Vector3(p[a*3],p[a*3+1],p[a*3+2]),x=new T.Vector3(p[b*3],p[b*3+1],p[b*3+2]).sub(o).normalize(),y=new T.Vector3(p[c*3],p[c*3+1],p[c*3+2]).sub(o);
 const z=new T.Vector3().crossVectors(x,y).normalize();y.crossVectors(z,x);
 return out.makeBasis(x,y,z).setPosition(o);
}
