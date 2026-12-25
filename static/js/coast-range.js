import * as T from '../vendor/three.module.min.js';
import {FAR_ROAD,LEVEL,RANGE,coastHeight,farRoadAt,farRoadDistance,footOf} from './coast-map.js';
import {randomFrom,smoothstep} from './forest-layout.js';
import {SUN} from './seaside-layout.js';
import {HAZE} from './seaside-sky.js';

// The mountains by the sea (coast-map.js) as they look from afar: land, a wood
// of round crowns in a few tones, as a brush would dab them, and the road that
// goes on along their flank behind its pale parapet, with lamps by night. It
// is only ever seen across the water, so it has shape and light but no detail.
const {sin,cos,PI,abs,min,max}=Math;
// What the ground near the house covers (TERRAIN in home-seaside.js).
export const TERRAIN_X=56,TERRAIN_Z=84;
const linear=hex=>{const c=new T.Color(hex);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;};
const srgb=hex=>`vec3(${[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(4)).join(',')})`;
const sun=new T.Vector3(...SUN).normalize();
// The hand that paints all three: a surface has a colour, faces the sun or
// not, and gives way to the haze with distance.
function painted(name,{uniforms},{vertex='',colour,side=T.FrontSide}){
 const material=new T.MeshBasicMaterial({color:'#ffffff',side});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{uForestNight:uniforms.uForestNight,cameraLocal:uniforms.cameraLocal});
  shader.vertexShader=`attribute vec3 tint;varying vec3 vSpot,vFace,vTint;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec3 face=normal;vec4 spot=vec4(transformed,1.);${vertex}
   #ifdef USE_INSTANCING
   face=normalize(mat3(instanceMatrix)*face);spot=instanceMatrix*spot;
   #endif
   vSpot=spot.xyz;vFace=face;vTint=tint;`);
  shader.fragmentShader=`uniform float uForestNight;uniform vec3 cameraLocal;varying vec3 vSpot,vFace,vTint;
  float dab(vec3 p){return .5+.5*sin(p.x*1.3+2.*sin(p.z*.9+p.y*.7))*sin(p.z*1.1-p.y*.8+1.3*sin(p.x*.6));}
  ${shader.fragmentShader}`.replace('#include <color_fragment>',`
   float day=1.-uForestNight,away=length(cameraLocal-vSpot);vec3 face=normalize(vFace);float lit=dot(face,vec3(${sun.toArray().map(v=>v.toFixed(4)).join(',')})),open=.5+.5*face.y;
   ${colour}
   diffuseColor=vec4(tone,1.);`)
   .replace('#include <fog_fragment>',`gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(${srgb(HAZE.night)},${srgb(HAZE.day)},day)*exteriorBrightness,1.-exp(-max(0.,away-45.)*mix(.0062,.0042,day)));`);
 };
 material.customProgramCacheKey=()=>`coast-${name}-v1`;return material;
}
const NIGHT=`tone=mix(tone*vec3(.075,.12,.24)*(.75+.5*max(0.,face.y)),tone,day);`;

function landGeometry(step){
 const across=[-13,-7,-3,-1,0,1.5,3,4.4,-3.6,-2.45,2.5,3.4,22,30,40,52,66,80,95,112,135],columns=Math.round((RANGE.to-RANGE.from)/step),position=[],normal=[],tint=[],index=[],n=across.length,up=new T.Vector3(),inside=[];
 for(let i=0;i<=columns;i++){
  const turn=RANGE.from+(RANGE.to-RANGE.from)*i/columns,a=turn*PI/180,foot=footOf(turn),road=farRoadDistance(turn),row=across.map((d,k)=>k>7&&k<12?road+d:d);
  for(const [k,d] of row.entries()){
   const x=sin(a)*(foot+d),z=cos(a)*(foot+d),e=.8;let y=coastHeight(x,z);
   // Outside the parapet the slope begins lower, at the foot of the road's wall.
   if((k===8||k===9)&&turn>FAR_ROAD.from+5&&turn<FAR_ROAD.to-6)y-=min(3.4,max(0,y-LEVEL-3))*(k===8?1.1:1)*smoothstep(-turn,38,50);
   inside.push(abs(x)<TERRAIN_X-1&&z<TERRAIN_Z-1);position.push(x,y,z);
   up.set(coastHeight(x-e,z)-coastHeight(x+e,z),2*e,coastHeight(x,z-e)-coastHeight(x,z+e)).normalize();normal.push(up.x,up.y,up.z);
   tint.push(smoothstep(up.y,.86,.62)*.8+smoothstep(y-LEVEL,3.6,1),0,0);
  }
  if(i)for(let k=1;k<n;k++){const b=i*n+k,c=b-n;index.push(c-1,c,b-1,c,b,b-1);}
 }
 // Where the ground near the house covers the same land, this one keeps out of its way.
 for(let i=0;i<inside.length;i++){const k=i%n;let all=true;for(const a of [-n,0,n])for(const b of [-1,0,1])if(k+b>=0&&k+b<n)all=all&&inside[i+a+b]!==false;if(inside[i])position[i*3+1]-=all?9:.7;}
 return build(position,normal,tint,index);
}
function build(position,normal,tint,index){
 const geometry=new T.BufferGeometry();for(const [name,list] of [['position',position],['normal',normal],['tint',tint]])geometry.setAttribute(name,new T.Float32BufferAttribute(list,3));
 if(index)geometry.setIndex(index);geometry.computeBoundingSphere();return geometry;
}
// A round, lumpy crown.
function crownGeometry(detail){
 const ball=new T.IcosahedronGeometry(1,detail),p=ball.attributes.position,v=new T.Vector3(),n=new T.Vector3(),q=new T.Vector3(),normal=[],tint=[],e=.05;
 // Bumps, as of a crown made of several.
 const bumps=[[.1,1,.1,.34],[.75,.45,.3,.3],[-.6,.5,.55,.32],[-.35,.45,-.8,.3],[.5,.55,-.65,.28],[.2,.25,.95,.26],[-.95,.2,-.1,.24]].map(([x,y,z,h])=>({at:new T.Vector3(x,y,z).normalize(),h}));
 const reach=d=>{let r=.8;for(const {at,h} of bumps)r=max(r,.8+h*(1-Math.min(1,d.distanceTo(at)/.78)**2));return r;};
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i).normalize();const r=reach(v);
  // Its slope there turns the normal.
  n.copy(v);for(const axis of ['x','y','z']){q.copy(v);q[axis]+=e;n[axis]-=(reach(q.normalize())-r)/e*.8;}n.normalize();
  normal.push(n.x,n.y,n.z);tint.push(v.y*(.6+.5*(r-.8)/.3),0,0);p.setXYZ(i,v.x*r,max(-.5,v.y)*r*.9,v.z*r);
 }
 ball.setAttribute('normal',new T.Float32BufferAttribute(normal,3));ball.setAttribute('tint',new T.Float32BufferAttribute(tint,3));ball.deleteAttribute('uv');return ball;
}
// The road: its surface, the wall it stands on, the parapet on the side of the
// sea and the cut in the slope behind it.
function roadGeometry(step){
 const position=[],normal=[],tint=[],{half}=FAR_ROAD,colours={lane:[.36,.35,.33],wall:[.46,.37,.25],rail:[.9,.8,.62],cut:[.4,.33,.22]};
 let last=null;
 for(let turn=FAR_ROAD.from;turn<=FAR_ROAD.to+1e-6;turn+=step){
  const a=turn*PI/180,[x,y,z]=farRoadAt(turn),o=[sin(a),cos(a)],at=(d,h)=>[x+o[0]*d,y+h,z+o[1]*d];
  const now={a:at(-half,-4.2),b:at(-half,1),c:at(-half+.35,1),d:at(-half+.35,0),e:at(half,0),f:at(half+.5,2.8),out:[-o[0],0,-o[1]],in:[o[0],0,o[1]]};
  if(last)for(const [p,q,colour,face] of [['a','b','wall','out'],['b','c','rail',null],['c','d','rail','in'],['d','e','lane',null],['e','f','cut','out']]){
   const n=face?now[face]:[0,1,0],c=colours[colour];for(const v of [last[p],now[p],now[q],last[p],now[q],last[q]]){position.push(...v);normal.push(...n);tint.push(...(colour==='wall'&&v===now[q]||colour==='wall'&&v===last[q]?colours.rail:c));}
  }
  last=now;
 }
 return build(position,normal,tint,null);
}
const NEARBY={full:165,small:120,software:0};
export const CROWNS={full:1500,small:850,software:160};
// Where the crowns stand, thick on the slopes, clear of the road and the shore.
export function crownSpots(count){
 const random=randomFrom(5521),list=[];
 for(let tries=0;tries<count*9&&list.length<count;tries++){
  const turn=RANGE.from+4+random()*(RANGE.to-RANGE.from-8),d=2.5+92*random()**1.35,a=turn*PI/180,r=footOf(turn)+d,x=sin(a)*r,z=cos(a)*r,size=(2.5+2.6*random())*(count<1000?1.25:1)*(d>30?1.25:1);
  // Between two arms of the same length the farther coast gets its share.
  if(random()>r/230)continue;
  if(abs(x)<54&&z<82&&d<15)continue;const near=turn>FAR_ROAD.from-3&&turn<FAR_ROAD.to+2?d-farRoadDistance(turn):99;if(near>-4.2-size*.8&&near<2.6+size*.9)continue;
  const y=coastHeight(x,z);if(y<LEVEL+2.2)continue;list.push({x,y:y+size*.06,z,size,turn:random()*6.3,shade:random()});
 }
 return list;
}
export function createRange(materials,quality='full'){
 const meshes=[],put=(name,mesh)=>{mesh.name=`coast-${name}`;mesh.userData.dynamic=true;meshes.push(mesh);return mesh;};
 put('land',new T.Mesh(landGeometry(quality==='full'?1.05:1.6),painted('land',materials,{colour:`
  float n=dab(vSpot*.23),rock=clamp(vTint.x+.25*(n-.5),0.,1.);
  vec3 green=mix(${linear('#4f8a34')},${linear('#86ad45')},n),strata=vec3(vSpot.x*.8,vSpot.y*1.1+dab(vSpot*.31)*2.,vSpot.z*.8);float grain=.4*dab(strata)+.35*dab(strata*2.7+3.)+.25*dab(strata*6.1+1.);
  green*=.86+.28*mix(.5,dab(vSpot*1.9),exp(-away*.006));vec3 stone=mix(${linear('#6c6a60')},${linear('#aca692')},grain);
  vec3 tone=mix(green,stone,smoothstep(.35,.7,rock))*mix(vec3(.5,.6,.78),vec3(1.16,1.1,.96),smoothstep(-.15,.75,lit));${NIGHT}`})));
 const spots=crownSpots(CROWNS[quality]),crowns=[crownGeometry(quality==='software'?1:2),crownGeometry(1)],leaves=painted('crowns',materials,{colour:`
  // Three tones with soft borders: in the light, half in it, and the cool shade below.
  float n=dab(vSpot*.9),leafy=dab(vSpot*2.7+4.)+.6*dab(vSpot*5.9)-.8,k=lit*.62+.42*vTint.x+.2*(n-.5)+.34*leafy*exp(-away*.004);
  vec3 tone=mix(${linear('#2f6a4a')},${linear('#4c8f3c')},smoothstep(-.12,.1,k));tone=mix(tone,${linear('#8dbb4a')},smoothstep(.42,.62,k));
  // Its edge is ragged with leaves, not the edge of a ball.
  float tuft=max(dab(vSpot*2.3+7.),.75*dab(vSpot*4.6)),facing=dot(normalize(cameraLocal-vSpot),face);if(facing<.52*(1.-tuft)*exp(-away*.0022))discard;
  tone*=instanceTone*mix(.78,1.,smoothstep(.0,.5,facing));${NIGHT}`});
 {const base=leaves.onBeforeCompile;leaves.onBeforeCompile=shader=>{base(shader);shader.vertexShader='attribute vec3 crownTone;varying vec3 instanceTone;\n'+shader.vertexShader.replace('vTint=tint;','vTint=tint;instanceTone=crownTone;');shader.fragmentShader='varying vec3 instanceTone;\n'+shader.fragmentShader;};}
 // In a few arcs, so that what is behind the camera costs nothing; rounder on
 // the slopes that are near.
 const arcs=5,m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),p=new T.Vector3(),s=new T.Vector3();
 for(let k=0;k<arcs*2;k++){
  const far=k>=arcs;
  const part=spots.filter(o=>min(arcs-1,Math.floor((Math.atan2(o.x,o.z)*180/PI-RANGE.from)/(RANGE.to-RANGE.from)*arcs))===k%arcs&&(Math.hypot(o.x,o.z)>NEARBY[quality])===far);if(!part.length)continue;
  const geometry=crowns[far?1:0].clone(),tones=new Float32Array(part.length*3),mesh=new T.InstancedMesh(geometry,leaves,part.length);
  part.forEach((o,i)=>{mesh.setMatrixAt(i,m.compose(p.set(o.x,o.y,o.z),q.setFromAxisAngle(up,o.turn),s.set(o.size,o.size*(.85+.4*o.shade),o.size)));tones.set([.84+.36*o.shade,.86+.24*o.shade,.9+.12*(1-o.shade)],i*3);});
  geometry.setAttribute('crownTone',new T.InstancedBufferAttribute(tones,3));mesh.computeBoundingSphere();put(`crowns-${k}`,mesh);
 }
 for(const crown of crowns)crown.dispose();
 put('road',new T.Mesh(roadGeometry(quality==='software'?2:.5),painted('road',materials,{side:T.DoubleSide,colour:`
  vec3 tone=vTint*mix(vec3(.74,.74,.78),vec3(1.24,1.14,.96),smoothstep(-.2,.6,lit))*(.84+.3*dab(vSpot*1.7));
  // Courses of stone, and a buttress every so often.
  float run=atan(vSpot.x,vSpot.z)*44.,course=vSpot.y*1.25,near=exp(-away*.007),wall=1.-step(.5,abs(face.y));
  float joint=max(smoothstep(.4,.48,abs(fract(course)-.5)),smoothstep(.45,.49,abs(fract(run+.5*step(1.,mod(course,2.)))-.5)));
  tone*=1.-wall*near*.24*joint;tone*=1.-wall*.2*smoothstep(.34,.4,abs(fract(run*.25)-.5));${NIGHT}`})));
 // Lamps along it, only by night.
 const lamps=[];for(let turn=FAR_ROAD.from+2;turn<FAR_ROAD.to;turn+=3.1){const [x,y,z]=farRoadAt(turn);lamps.push(x,y+4.4,z);}
 const spot=new T.PointsMaterial({color:'#ffd79a',size:7,sizeAttenuation:false,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,fog:false});spot.userData.keepsLight=true;
 spot.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat rim=length(gl_PointCoord-.5)*2.;diffuseColor.a*=exp(-rim*rim*3.2)*step(rim,1.);');};spot.customProgramCacheKey=()=>'coast-lamps-v1';
 const glow=put('lamps',new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(lamps,3)),spot));glow.renderOrder=2;glow.visible=false;
 return {meshes,setNight(n){spot.opacity=.95*n;glow.visible=n>.02;},dispose(){for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose();}}};
}
