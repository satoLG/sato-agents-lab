import * as T from '../vendor/three.module.min.js';
import {FAR_ROAD,LEVEL,RANGE,coastHeight,farRoadAt,farRoadDistance,footOf} from './coast-map.js';
import {PAINT,linear} from './coast-paint.js';
import {randomFrom,smoothstep} from './forest-layout.js';

// The mountains behind the bay (coast-map.js), painted rather than built: one
// skin of land with rock at its foot, trees whose crowns are tufts of leaves on
// a round core, and the road that follows the shore on their flank until the
// haze has it. No textures but the leaves the plants already use, no shadow
// maps; a few draws in all.
const {sin,cos,PI,abs,min,max}=Math;
// What the ground near the house covers (TERRAIN in home-seaside.js).
export const TERRAIN_X=56,TERRAIN_Z=84;
// The hand that paints all three: a surface has a colour, faces the sun or
// not, and gives way to the haze with distance.
function painted(name,{uniforms},{head='',vertex='',colour,side=T.FrontSide,air=1}){
 const material=new T.MeshBasicMaterial({color:'#ffffff',side});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{uForestNight:uniforms.uForestNight,cameraLocal:uniforms.cameraLocal});
  shader.vertexShader=`uniform vec3 cameraLocal;attribute vec3 tint;varying vec3 vSpot,vFace,vTint;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec3 face=normal;vec4 spot=vec4(transformed,1.);
   #ifdef USE_INSTANCING
   face=normalize(mat3(instanceMatrix)*face);spot=instanceMatrix*spot;
   #endif
   vTint=tint;${vertex}
   vSpot=spot.xyz;vFace=face;`).replace('#include <project_vertex>','vec4 mvPosition=modelViewMatrix*spot;gl_Position=projectionMatrix*mvPosition;');
  shader.fragmentShader=`uniform float uForestNight;uniform vec3 cameraLocal;varying vec3 vSpot,vFace,vTint;
  ${head}${PAINT}
  ${shader.fragmentShader}`.replace('#include <color_fragment>',`
   float day=1.-uForestNight,away=length(cameraLocal-vSpot);vec3 face=normalize(vFace);
   ${colour}
   diffuseColor=vec4(tone,1.);`)
   .replace('#include <fog_fragment>',`gl_FragColor.rgb=hazed(gl_FragColor.rgb,away*${air.toFixed(2)},vSpot.y,day,exteriorBrightness);`);
 };
 material.customProgramCacheKey=()=>`coast-${name}-v2`;return material;
}

// Rows of the land by how far up from the water they lie; those between 16 and
// 40 follow the road, so that its bed is flat and its edges are clean.
const ROWS=[-13,-7,-3,-1.2,0,1,2.2,3.6,5.5,8,12,16],BESIDE=[-7.5,-5.6,-4,-2.4,2.4,4,7.5],BEYOND=[42,50,58,68,80,95,112,135];
function landGeometry(step){
 const columns=Math.round((RANGE.to-RANGE.from)/step),position=[],normal=[],tint=[],index=[],n=ROWS.length+BESIDE.length+BEYOND.length,up=new T.Vector3(),inside=[];
 for(let i=0;i<=columns;i++){
  const turn=RANGE.from+(RANGE.to-RANGE.from)*i/columns,a=turn*PI/180,foot=footOf(turn),road=farRoadDistance(turn);
  for(const d of [...ROWS,...BESIDE.map(d=>road+d),...BEYOND]){
   const x=sin(a)*(foot+d),z=cos(a)*(foot+d),e=.8,y=coastHeight(x,z);
   // It goes under the ground near the house, deeper the farther in: side by
   // side they would leave a crack between them.
   const under=min(TERRAIN_X-abs(x),TERRAIN_Z-z);inside.push(under>6);position.push(x,y-max(0,under-.5)*.5,z);
   up.set(coastHeight(x-e,z)-coastHeight(x+e,z),2*e,coastHeight(x,z-e)-coastHeight(x,z+e)).normalize();normal.push(up.x,up.y,up.z);
   // Sand by the same rule as the ground near the house (soilAt).
   const sand=smoothstep(y-LEVEL,1.6,.9)*smoothstep(up.y,.62,.84);
   // Rock too, close to it; farther on, where only the shape tells, more of it.
   const at=smoothstep(under,-22,-2),bare=max(smoothstep(up.y,.84-.12*at,.58-.02*at),(1-.2*at)*smoothstep(y-LEVEL,2.2-.6*at,.6-.4*at)*smoothstep(up.y,.97-.11*at,.86-.16*at));tint.push(bare*(1-sand),sand,0);
  }
  // Where the ground near the house covers the same land there is none of this one.
  if(i)for(let k=1;k<n;k++){const b=i*n+k,c=b-n;if(!(inside[b]&&inside[b-1]&&inside[c]&&inside[c-1]))index.push(c-1,c,b-1,c,b,b-1);}
 }
 return build(position,normal,tint,index);
}
function build(position,normal,tint,index){
 const geometry=new T.BufferGeometry();for(const [name,list] of [['position',position],['normal',normal],['tint',tint]])geometry.setAttribute(name,new T.Float32BufferAttribute(list,3));
 if(index)geometry.setIndex(index);geometry.computeBoundingSphere();return geometry;
}
// A round, lumpy crown: a dark core and, all over it, tufts of leaves that turn
// to whoever looks, each lit as the spot of the ball it grows from. So the
// outline is made of leaves and the light still models one round volume.
function crownGeometry(tufts,detail){
 const ball=new T.IcosahedronGeometry(1,detail),p=ball.attributes.position,v=new T.Vector3(),n=new T.Vector3(),q=new T.Vector3(),position=[],normal=[],tint=[],card=[],index=[],e=.05,random=randomFrom(77+tufts);
 // Bumps, as of a crown made of several.
 const bumps=[[.1,1,.1,.34],[.75,.45,.3,.3],[-.6,.5,.55,.32],[-.35,.45,-.8,.3],[.5,.55,-.65,.28],[.2,.25,.95,.26],[-.95,.2,-.1,.24]].map(([x,y,z,h])=>({at:new T.Vector3(x,y,z).normalize(),h}));
 const reach=d=>{let r=.8;for(const {at,h} of bumps)r=max(r,.8+h*(1-min(1,d.distanceTo(at)/.78)**2));return r;};
 // `at`: how far out; the card's corner and its place in the atlas, or none.
 const put=(at,corner=[0,0],uv=[-1,-1])=>{
  const r=reach(v);n.copy(v);for(const axis of ['x','y','z']){q.copy(v);q[axis]+=e;n[axis]-=(reach(q.normalize())-r)/e*.6;}n.normalize();
  position.push(v.x*r*at,max(-.62,v.y)*r*at*.92,v.z*r*at);normal.push(n.x,n.y,n.z);tint.push(v.y*(.6+.5*(r-.8)/.3)-(uv[0]<0?.3:0),...uv);card.push(...corner);
 };
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).normalize();put(tufts?.86:1);index.push(i);}
 for(let k=0;k<tufts;k++){
  // Even over the ball, down to a little under its middle.
  const y=1-1.72*(k+.5)/tufts,a=k*2.39996+random()*.5,s=Math.sqrt(1-y*y),tile=k%2*.25,half=.34+.1*random(),spin=random()*6.283,first=position.length/3;
  v.set(cos(a)*s,y,sin(a)*s).normalize();
  for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])put(.89,[half*(i*cos(spin)-j*sin(spin)),half*(i*sin(spin)+j*cos(spin))],[tile+.125+i*.118,.246+j*.232]);
  index.push(first,first+1,first+2,first,first+2,first+3);
 }
 ball.dispose();const geometry=build(position,normal,tint,index);geometry.setAttribute('card',new T.Float32BufferAttribute(card,2));return geometry;
}
// The road: its surface, a low parapet on the side of the sea and the cut in
// the slope behind it.
function roadGeometry(step){
 const position=[],normal=[],tint=[],{half}=FAR_ROAD,colours={lane:[.46,.42,.35],wall:[.5,.44,.33],rail:[.72,.66,.52],cut:[.42,.37,.27]};
 let last=null;
 for(let turn=FAR_ROAD.from;turn<=FAR_ROAD.to+1e-6;turn+=step){
  const a=turn*PI/180,[x,y,z]=farRoadAt(turn),o=[sin(a),cos(a)],at=(d,h)=>[x+o[0]*d,y+h,z+o[1]*d];
  const now={a:at(-half,-1.3),b:at(-half,.55),c:at(-half+.35,.55),d:at(-half+.35,0),e:at(half,0),f:at(half+.6,1),out:[-o[0],0,-o[1]],in:[o[0],0,o[1]]};
  if(last)for(const [p,q,colour,face] of [['a','b','wall','out'],['b','c','rail',null],['c','d','rail','in'],['d','e','lane',null],['e','f','cut','out']]){
   const n=face?now[face]:[0,1,0],c=colours[colour];for(const v of [last[p],now[p],now[q],last[p],now[q],last[q]]){position.push(...v);normal.push(...n);tint.push(...(colour==='wall'&&(v===now[q]||v===last[q])?colours.rail:c));}
  }
  last=now;
 }
 return build(position,normal,tint,null);
}
const NEARBY={full:125,small:90,software:0};
export const CROWNS={full:1450,small:720,software:160};
// Where the crowns stand, thick on the slopes, clear of the road and the shore.
export function crownSpots(count){
 const random=randomFrom(5521),list=[];
 for(let tries=0;tries<count*12&&list.length<count;tries++){
  const turn=RANGE.from+4+random()*(RANGE.to-RANGE.from-8),d=4+90*random()**1.35,a=turn*PI/180,r=footOf(turn)+d,x=sin(a)*r,z=cos(a)*r,small=d<20?.62:1,size=(2.4+2.4*random())*small*(count<1000?1.25:1)*(d>45?1.25:1);
  // Between two arms of the same length the farther coast gets its share.
  if(random()>r/230)continue;
  if(abs(x)<54&&z<82&&d<15)continue;const near=turn>FAR_ROAD.from-3&&turn<FAR_ROAD.to+2?d-farRoadDistance(turn):99;if(near>-2.4-size*.75&&near<2.6+size*.8)continue;
  // Not on the rock, and not where the haze has the last headland.
  const y=coastHeight(x,z),e=.8,rise=Math.hypot(coastHeight(x+e,z)-coastHeight(x-e,z),coastHeight(x,z+e)-coastHeight(x,z-e))/(2*e);if(y<LEVEL+2.2||rise>1.15||turn<-116||turn>86)continue;
  list.push({x,y:y+size*.34,z,size,turn:random()*6.3,shade:random()});
 }
 return list;
}
// A wooded islet out in the bay, long and low: from the painted meadow (MEADOW in
// seaside-layout.js) its trees stand behind the grass, where the painting has them.
export const ISLET={x:81.5,z:-150.5,along:[.94,.342],half:64,wide:17,high:18};
export function isletHeight(x,z){
 const {along:[a,b],half,wide,high}=ISLET,dx=x-ISLET.x,dz=z-ISLET.z,t=(dx*a+dz*b)/half,w=(dz*a-dx*b)/(wide*(1+.16*sin(t*7+1)+.1*sin(t*17)));
 return LEVEL-3+(high*(.8+.24*t)+1.3*sin(t*9+2)+.8*sin(t*21))*smoothstep(1-t*t*t*t-w*w,0,.8);
}
function isletGeometry(step){
 const position=[],normal=[],tint=[],index=[],up=new T.Vector3(),{along:[a,b],half,wide}=ISLET,rows=Math.round(2.6*wide/step),columns=Math.round(2.3*half/step/1.6),e=.8;
 for(let i=0;i<=columns;i++)for(let j=0;j<=rows;j++){
  const t=(i/columns-.5)*2.3*half,w=(j/rows-.5)*2.6*wide,x=ISLET.x+t*a-w*b,z=ISLET.z+t*b+w*a,y=isletHeight(x,z);position.push(x,y,z);
  up.set(isletHeight(x-e,z)-isletHeight(x+e,z),2*e,isletHeight(x,z-e)-isletHeight(x,z+e)).normalize();normal.push(up.x,up.y,up.z);
  const sand=smoothstep(y-LEVEL,1.5,.8);tint.push(smoothstep(up.y,.86,.6)*(1-sand),sand*.8,0);
  if(i&&j){const k=i*(rows+1)+j,c=k-rows-1;index.push(c-1,c,k-1,c,k,k-1);}
 }
 return build(position,normal,tint,index);
}
export function isletSpots(count){
 const random=randomFrom(907),list=[],{along:[a,b],half,wide}=ISLET;
 for(let tries=0;tries<count*14&&list.length<count;tries++){
  const t=(random()*2-1)*half*.95,w=(random()*2-1)*wide*.9,x=ISLET.x+t*a-w*b,z=ISLET.z+t*b+w*a,y=isletHeight(x,z);if(y<LEVEL+1.9||list.some(o=>Math.hypot(o.x-x,o.z-z)<o.size*.62))continue;
  // Clumps of it stand higher, and here and there a tall one.
  const tall=random()<.07&&t>half*.1,size=(2.5+1.6*random()+1.5*sin(t*.16)*sin(t*.07+1))*(count<90?1.3:1)*(tall?1.05:1);list.push({x,y:y+size*(tall?.95:.3),z,size,turn:random()*6.3,shade:random()*.8,tall:tall?1.7:1});
 }
 return list;
}
export function createRange(materials,quality='full'){
 const meshes=[],put=(name,mesh)=>{mesh.name=`coast-${name}`;mesh.userData.dynamic=true;meshes.push(mesh);return mesh;};
 // The islet is nearer than the mountains and keeps more of its colour.
 const NEAR=.3,land=(name,air)=>painted(name,materials,{air,colour:`
  vec3 tone=landTone(vSpot,face,vTint.x,vTint.y,away,day);
  // Wet at its foot, and a line of surf that comes and goes along it.
  float up=vSpot.y-(${LEVEL.toFixed(2)}),n=dab(vSpot*.6),wide=mix(.3,1.,smoothstep(25.,110.,away));tone*=mix(.78,1.,smoothstep(.1,.75,up/wide+.3*n));
  tone=mix(tone,mix(vec3(.12,.17,.32),vec3(.93,.95,.92),day),smoothstep(.42,.2,up/wide-.3*n*n)*mix(.55,.85,wide));`});
 put('land',new T.Mesh(landGeometry(quality==='full'?.75:1.2),land('land',1)));
 put('islet',new T.Mesh(isletGeometry(quality==='full'?1.6:2.6),land('islet',NEAR)));
 const spots=crownSpots(CROWNS[quality]),atlas=materials.leaves?.map,tufted=atlas&&quality!=='software',crowns=[crownGeometry(tufted?38:0,1),tufted?crownGeometry(22,0):crownGeometry(0,1)];
 const foliage=(name,air)=>{const leaves=painted(name,materials,{air,head:'uniform sampler2D uTufts;varying vec3 vCrown;varying float vDepth;\n',vertex:`
   vCrown=crownTone;vec3 toEye=normalize(cameraLocal-spot.xyz),across=normalize(cross(vec3(0.,1.,0.),toEye));
   #ifdef USE_INSTANCING
   // A tuft on the far side would show its shaded back over the edge.
   spot.xyz+=(across*card.x+cross(toEye,across)*card.y)*length(instanceMatrix[0].xyz)*smoothstep(-.5,-.1,dot(face,toEye));
   #endif
  `,colour:`
  float shade=1.;
  if(vTint.y>=0.){
   // Smaller mipmaps thin the leaves out: give the lost cover back.
   vec4 tuft=texture2D(uTufts,vTint.yz);vec2 texel=vTint.yz*vec2(2048.,1024.);float mip=max(0.,.5*log2(max(dot(dFdx(texel),dFdx(texel)),dot(dFdy(texel),dFdy(texel)))));
   if(tuft.a*(1.+mip*.2)<.45)discard;shade=mix(1.,.62+1.5*dot(tuft.rgb,vec3(.3,.6,.1)),.6*exp(-away*.006));
  }
  // Three tones with soft borders: in the light, half in it, and the cool shade below.
  float lit=dot(face,sunwards),k=lit*.58+.4*vTint.x+.22*(dab(vSpot*.9)-.5);
  vec3 tone=mix(${linear('#2f6a4c')},${linear('#4f9040')},smoothstep(-.22,.12,k));tone=mix(tone,${linear('#8ab84a')},smoothstep(.32,.8,k));
  tone=nightTone(tone*vCrown*shade,face,day);`});
  const base=leaves.onBeforeCompile;leaves.onBeforeCompile=shader=>{base(shader);shader.uniforms.uTufts={value:atlas||null};shader.vertexShader='attribute vec3 crownTone;attribute vec2 card;varying vec3 vCrown;\n'+shader.vertexShader;};return leaves;};
 const leaves=foliage('crowns',1),nearLeaves=foliage('islet-crowns',NEAR);
 // In a few arcs, so that what is behind the camera costs nothing; thicker with
 // leaves on the slopes that are near.
 const wood=isletSpots({full:200,small:100,software:30}[quality]);
 const arcs=5,m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),p=new T.Vector3(),s=new T.Vector3();
 for(let k=0;k<=arcs*2;k++){
  const far=k>=arcs;
  const part=k===arcs*2?wood:spots.filter(o=>min(arcs-1,Math.floor((Math.atan2(o.x,o.z)*180/PI-RANGE.from)/(RANGE.to-RANGE.from)*arcs))===k%arcs&&(Math.hypot(o.x,o.z)>NEARBY[quality])===far);if(!part.length)continue;
  const geometry=crowns[far?1:0].clone(),tones=new Float32Array(part.length*3),mesh=new T.InstancedMesh(geometry,part===wood?nearLeaves:leaves,part.length);
  part.forEach((o,i)=>{mesh.setMatrixAt(i,m.compose(p.set(o.x,o.y,o.z),q.setFromAxisAngle(up,o.turn),s.set(o.size,o.size*(o.tall||1)*(.85+.4*o.shade),o.size)));tones.set(part===wood?[.4+.2*o.shade,.52+.18*o.shade,.95]:[.84+.36*o.shade,.86+.24*o.shade,.9+.12*(1-o.shade)],i*3);});
  geometry.setAttribute('crownTone',new T.InstancedBufferAttribute(tones,3));mesh.computeBoundingSphere();put(`crowns-${k}`,mesh);
 }
 for(const crown of crowns)crown.dispose();
 put('road',new T.Mesh(roadGeometry(quality==='software'?2:.5),painted('road',materials,{side:T.DoubleSide,colour:`
  float lit=dot(face,sunwards);vec3 tone=nightTone(vTint*mix(vec3(.74,.74,.78),vec3(1.2,1.12,.96),smoothstep(-.2,.6,lit))*(.84+.3*dab(vSpot*1.7)),face,day);`})));
 // Lamps along it, only by night.
 const lamps=[];for(let turn=FAR_ROAD.from+4;turn<FAR_ROAD.to-5;turn+=3.1){const [x,y,z]=farRoadAt(turn);lamps.push(x,y+3.4,z);}
 const spot=new T.PointsMaterial({color:'#ffd79a',size:7,sizeAttenuation:false,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,fog:false});spot.userData.keepsLight=true;
 spot.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat rim=length(gl_PointCoord-.5)*2.;diffuseColor.a*=exp(-rim*rim*3.2)*step(rim,1.);');};spot.customProgramCacheKey=()=>'coast-lamps-v1';
 const glow=put('lamps',new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(lamps,3)),spot));glow.renderOrder=2;glow.visible=false;
 return {meshes,setNight(n){spot.opacity=.95*n;glow.visible=n>.02;},dispose(){for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose();}}};
}
