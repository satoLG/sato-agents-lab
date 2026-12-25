import * as T from '../vendor/three.module.min.js';
import {CREEK,POOL,FALLS,creekAt,creekLevel,creekRapid,groundHeight,shoreDistance,randomFrom} from './forest-layout.js';

// The creek: a clear, moving sheet over a bed the ground's own shader draws
// wavering underneath (forest-materials.js), so there is no second render of
// the scene and no framebuffer copy. Half real (it mirrors more at a glancing
// angle, tints with depth and glints in the sun), half drawn (crisp foam
// around the stones, along the banks and down the rapids).
export function creekGeometry(rocks,{rows=400,across=12}={}){
 const positions=[],depths=[],shores=[],flows=[],indices=[],cells=new Map();
 for(const rock of rocks){const key=Math.round(rock.z);for(const k of [key-1,key,key+1]){if(!cells.has(k))cells.set(k,[]);cells.get(k).push(rock);}}
 let along=0,last=null;
 for(let i=0;i<=rows;i++){
  const z=CREEK.start+(CREEK.end+.02-CREEK.start)*i/rows,{center,width,level}=creekAt(z),near=creekAt(Math.min(CREEK.start,z+.1)),wide=Math.max(.05,width)*1.12+.12;
  const s=(center-near.center)/.1;if(last)along+=Math.hypot(center-last.center,z-last.z);last={center,z};
  for(let j=0;j<=across;j++){
   const v=j/across*2-1,x=center+v*wide,shore=shoreDistance(x,z);
   let stone=9;for(const rock of cells.get(Math.round(z))||[])stone=Math.min(stone,Math.hypot(x-rock.x,(z-rock.z)*1.05)-rock.reach);
   positions.push(x,level,z);depths.push(level-groundHeight(x,z));shores.push(-shore,stone);flows.push(v*wide,along,creekRapid(z)*(z<-33.4?0:1),s);
   if(i&&j){const b=i*(across+1)+j,a=b-across-1;indices.push(a-1,a,b-1,b-1,a,b);}
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('depth',new T.Float32BufferAttribute(depths,1));
 geometry.setAttribute('edges',new T.Float32BufferAttribute(shores,2));geometry.setAttribute('flow',new T.Float32BufferAttribute(flows,4));
 geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

export const RIPPLES=8;
export const noise=`
float hash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float wave(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
`;

export function createCreekMaterial({uniforms,shared}){
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,side:T.DoubleSide});
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`attribute float depth;attribute vec2 edges;attribute vec4 flow;varying float vDepth;varying vec2 vEdges;varying vec4 vFlow;${shared}\n${shader.vertexShader}`
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvForest=position;vDepth=depth;vEdges=edges;vFlow=flow;');
  shader.fragmentShader=`uniform vec3 cameraLocal,uFloating;uniform vec4 uRipples[${RIPPLES}];varying float vDepth;varying vec2 vEdges;varying vec4 vFlow;${shared}${noise}\n${shader.fragmentShader}`
   .replace('#include <color_fragment>',`
   vec4 forestLight=texture2D(uLight,lightAt(vForest.xz));float day=1.-uForestNight,sun=mix(.35,forestLight.r,day),sky=mix(.45,1.,forestLight.g);
   float t=uForestTime,rapid=vFlow.z;
   // The pool under the falls: rings spread from where the water lands.
   vec2 fromFall=vForest.xz-vec2(${FALLS.x.toFixed(2)},${(FALLS.z+.25).toFixed(2)});fromFall.x=max(0.,abs(fromFall.x)-1.35);float fall=length(fromFall);
   float pool=smoothstep(-33.4,-35.2,vForest.z);
   // Ripples run down the current; in the pool they drift in every direction.
   vec2 p=mix(vec2(vFlow.x*1.5,vFlow.y*.9+t*(.55+.9*rapid)),vForest.xz*1.15+vec2(t*.07,t*.2),pool);
   float a=wave(p*2.3),b=wave(p*vec2(5.1,3.7)+vec2(7.,t*.35)),c=wave(p*vec2(3.1,2.2)-vec2(t*.21,3.)),e=.04;
   vec2 tilt=vec2(wave(p*2.3+vec2(e*6.,0.))-a,wave(p*2.3+vec2(0.,e*6.))-a)*1.5+vec2(b-.5,c-.5)*.34;
   tilt+=normalize(fromFall+1e-4)*sin(fall*7.-t*5.2)*.32*exp(-fall*.55)*pool;
   tilt*=.42+rapid*1.1;
   // What floats over the water stirs it: rings run out from under it, each a
   // dent in the surface and a thin bright line.
   vec2 stir=vec2(0.);float line=0.;
   for(int i=0;i<${RIPPLES};i++){
    vec4 drop=uRipples[i];float age=t-drop.z;if(drop.w<=0.||age<0.||age>2.8)continue;
    vec2 from=vForest.xz-drop.xy;float d=length(from)+.03*sin(atan(from.y,from.x)*6.+drop.z*9.);if(d>2.4)continue;
    float off=d-.18-age*.72,fade=drop.w*pow(1.-age/2.8,1.6);
    stir+=from/max(d,.05)*sin(off*15.)*exp(-off*off*22.)*fade;line=max(line,smoothstep(.05,.015,abs(off))*fade);line=max(line,smoothstep(.035,.01,abs(off+.24))*fade*.5);
   }
   tilt+=stir*.8;float under=smoothstep(.42,.08,length(vForest.xz-uFloating.xy))*uFloating.z;
   vec3 n=normalize(vec3(tilt.x,1.,tilt.y)),eye=normalize(cameraLocal-vForest),mirror=reflect(-eye,n);
   float fresnel=.05+.95*pow(1.-max(0.,dot(eye,n)),4.);
   // What it mirrors: leaves with light between them, brighter overhead.
   float gaps=smoothstep(.42,.7,wave(mirror.xz/max(.25,mirror.y)*2.4+vForest.xz*.35));
   vec3 above=mix(vec3(.09,.17,.1),vec3(.62,.8,.78),smoothstep(.25,.95,mirror.y+gaps*.5-.25))*mix(.5,1.15,forestLight.g);
   float deep=smoothstep(.04,.8,vDepth);
   vec3 body=mix(vec3(.36,.66,.6),vec3(.05,.3,.34),deep)*(sky*.55+sun*.5);
   float cover=mix(.05,.4,deep);
   vec3 colour=mix(body,above,clamp(fresnel*1.1,0.,.85));float alpha=mix(cover,1.,clamp(fresnel*.9,0.,.8));
   // Sparks of sun, cut hard like brush marks.
   float spark=smoothstep(.985,.992,dot(mirror,normalize(uSun+vec3(tilt.x*.4,0.,tilt.y*.4))))*forestLight.r*day;
   // Foam: a broken line at the banks, collars on the stones, streaks where
   // the water runs down and a boil where it falls.
   float froth=wave(p*vec2(6.,4.2)),lace=wave(p*vec2(8.,3.6)+3.);
   float bank=1.-smoothstep(.015,.05,vEdges.x-.05*froth+.01);
   float collar=1.-smoothstep(.0,.045,abs(vEdges.y-.05-.05*froth+.02*sin(t*2.+vForest.x*9.))-.02);
   collar*=step(.33,froth);
   float streak=smoothstep(.54,.6,wave(vec2(vFlow.x*3.1+1.3*a,vFlow.y*.7+t*1.7))*.42+wave(vec2(vFlow.x*8.3+.9*b+5.,vFlow.y*1.1+t*2.2))*.32+lace*.3)*smoothstep(.12,.6,rapid);
   // White water up close is lace, not a sheet.
   streak*=.12+.88*smoothstep(.4,.6,froth*.4+wave(vForest.xz*14.+vec2(a*3.,t*2.1))*.6);
   float boil=smoothstep(.46,.6,froth*.5+lace*.35+.86-fall*.4)*pool;
   float ring=smoothstep(.72,.8,sin(fall*4.6-t*3.4+froth*1.6)*.5+.5)*smoothstep(3.4,1.2,fall)*step(.42,lace)*pool;
   float foam=clamp(max(line*.6,max(max(bank*.5*step(.3,lace+froth*.5),collar*.7),max(streak*.9,max(boil,ring*.6)))),0.,1.);
   vec3 white=vec3(.86,.95,.93)*(sky*.6+sun*.5);colour*=1.-.38*under;alpha=max(alpha,.35*under);
   diffuseColor=vec4(mix(colour,white,foam)+vec3(1.,.96,.82)*spark*.9,clamp(max(alpha,foam*.94)+spark,0.,1.));
   // The sheet ends where it meets the ground, softly.
   diffuseColor.a*=smoothstep(-.02,.035,vDepth);`);
 };
 material.customProgramCacheKey=()=>'forest-creek-v3';return material;
}

// Rings on the water under the robot: the last few places it stirred, kept in
// the creek's own uniforms. Moving it leaves one every 40 cm, still it
// bobs and sends one out now and then.
export function createRipples({uniforms},afloat=(x,z,y)=>z>CREEK.end-.6&&shoreDistance(x,z)<0&&y<creekLevel(z)+.3){
 const drops=uniforms.uRipples.value,last={x:1e9,z:1e9,t:-9};let next=0;
 return {visit({x,y,z},t){
  const wet=afloat(x,z,y);uniforms.uFloating.value.set(x,z,wet?1:0);
  if(!wet||t<=0){last.t=-9;last.x=1e9;return;}
  const moved=Math.hypot(x-last.x,z-last.z);if(moved<.4&&t-last.t<1.25&&t>=last.t)return;
  drops[next].set(x,z,t,moved<.4?.55:1);next=(next+1)%RIPPLES;last.x=x;last.z=z;last.t=t;
 }};
}
export const rippleUniforms=()=>({uRipples:{value:Array.from({length:RIPPLES},()=>new T.Vector4(0,0,0,0))},uFloating:{value:new T.Vector3()}});

// The falls are two sheets of water, one in front of the other: a heavy one,
// and a torn one that flies clear of it.
export function fallsGeometry(sheet){
 const {position,uv}=sheet.attributes,n=position.count,places=new Float32Array(n*6),uvs=new Float32Array(n*4),veil=new Float32Array(n*2),index=[];
 for(let k=0;k<2;k++)for(let i=0;i<n;i++){
  const o=k*n+i,u=uv.getX(i),fall=uv.getY(i);
  places.set([position.getX(i)+(u-.5)*(k?-.3:.0),position.getY(i),position.getZ(i)+k*.2*Math.min(1,fall)],o*3);uvs.set([u,fall],o*2);veil[o]=k;
 }
 for(let k=0;k<2;k++)for(const i of sheet.index.array)index.push(i+k*n);
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(places,3));geometry.setAttribute('uv',new T.BufferAttribute(uvs,2));geometry.setAttribute('veil',new T.BufferAttribute(veil,1));geometry.setIndex(index);
 sheet.dispose();return geometry;
}
// The water gathers speed: its pattern runs along the square root of the drop,
// so it is short and slow at the lip, long and quick at the foot.
const falling=`
float fallRun(float d){return sqrt(d*2.+.5)*1.9-uForestTime*2.3;}
`;
export function createFallsMaterial({uniforms,shared}){
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,side:T.DoubleSide});
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`attribute float veil;varying vec2 vFall;varying float vVeil;${shared}${noise}${falling}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
   vForest=position;vFall=uv;vVeil=veil;
   float run=fallRun(uv.y),loose=smoothstep(.2,2.4,uv.y);
   // Heavy folds roll down it, and it opens out as it falls.
   transformed.z+=((wave(vec2(uv.x*3.6+veil*5.,run*.7))-.28)*.6+(wave(vec2(uv.x*9.,run*1.4+veil*3.))-.5)*.22)*loose*sin(3.1416*uv.x);
   transformed.x+=(uv.x-.5)*.55*smoothstep(1.,6.5,uv.y);`);
  shader.fragmentShader=`varying vec2 vFall;varying float vVeil;${shared}${noise}${falling}
  float curtain(vec2 p){return wave(p*vec2(8.,.85))*.46+wave(p*vec2(19.,1.7)+4.)*.3+wave(p*vec2(43.,3.1)+9.)*.17+wave(p*vec2(88.,6.)+2.)*.1;}
  ${shader.fragmentShader}`.replace('#include <color_fragment>',`
   vec4 forestLight=texture2D(uLight,lightAt(vec2(${FALLS.x.toFixed(2)},${(FALLS.z+3.4).toFixed(2)})));float day=1.-uForestNight;
   float d=vFall.y,run=fallRun(d)+vVeil*7.,u=vFall.x+(wave(vec2(vFall.x*5.,run*.55))-.5)*.07;
   float body=curtain(vec2(u,run)),beside=curtain(vec2(u+.016,run+.05));
   // Tattered sides, wider at the foot.
   float rag=wave(vec2(vFall.x*4.+3.,run*1.1)),edge=smoothstep(0.,.05+.15*rag,vFall.x-.03*rag)*smoothstep(0.,.05+.15*rag,1.-vFall.x-.03*rag);
   // Lit across the folds, dark and green between them, white where it breaks.
   float fold=clamp(.5+(body-beside)*5.5,0.,1.),broken=smoothstep(3.8,6.4,d+rag*1.6);
   vec3 tone=mix(vec3(.15,.3,.33),vec3(.5,.68,.71),smoothstep(.31,.56,body));tone=mix(tone,vec3(.95,1.,1.),smoothstep(.53,.78,body+.34*(fold-.5)+.06*broken));
   tone*=.72+.42*fold;tone=mix(tone,vec3(.86,.95,.95),broken*.2);
   float sheet=edge*mix(.86,.98,smoothstep(.3,.55,body)),torn=edge*smoothstep(.54,.72,body+.05*broken)*.7;
   // From the cave the day shines through it.
   if(!gl_FrontFacing){tone=tone*.62+vec3(.03,.1,.1)*day;sheet*=.9;}
   diffuseColor=vec4(tone*mix(.74,1.12,forestLight.r),mix(sheet,torn,vVeil)*smoothstep(0.,.3,d+.12*rag));`);
 };
 material.customProgramCacheKey=()=>'forest-falls-v3';return material;
}

// The smoke of water at the foot of the falls: a bank of soft, billowing puffs
// that rise, spread over the pool and thin out, with drops leaping through it.
// One draw, all of it worked out on the GPU.
export function createSpray({uniforms,shared},level,light=false){
 const random=randomFrom(77),corners=[[-1,-1],[1,-1],[1,1],[-1,1]],position=[],corner=[],seed=[],index=[],puffs=light?26:44,total=puffs+(light?36:64);
 for(let i=0;i<total;i++){
  for(const [x,y] of corners){position.push(FALLS.x,level,FALLS.z+.1);corner.push(x,y);}
  const values=[(i<puffs?i/puffs:random()),random(),random(),i<puffs?1:0];for(let k=0;k<4;k++)seed.push(...values);const b=i*4;index.push(b,b+1,b+2,b,b+2,b+3);
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(corner,2));geometry.setAttribute('seed',new T.Float32BufferAttribute(seed,4));geometry.setIndex(index);
 geometry.boundingSphere=new T.Sphere(new T.Vector3(FALLS.x,level+1.2,FALLS.z+1.5),6);
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`attribute vec4 seed;varying vec2 vPuff;varying vec3 vMist;varying float vLife,vKind;${shared}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
   vKind=seed.w;vPuff=uv;float life=fract(uForestTime*mix(.95,.13+.05*seed.y,vKind)+seed.x+seed.z*3.*(1.-vKind));vLife=life;
   float side=(seed.y-.5)*2.,size;
   if(vKind>.5){
    // Low ones creep out over the pool, the others climb the curtain.
    float low=step(.45,seed.z);size=mix(.55+1.5*life,.7+1.9*life,low);
    transformed+=vec3(side*(1.9+life*mix(.6,1.9,low)),.1+life*mix(1.4+1.5*seed.z*2.,.35,low),.1+life*mix(.8,3.1,low)+.3*seed.z);
   }else{float up=2.+seed.z*1.7;size=.02+.02*seed.x;transformed+=vec3(side*1.7+side*life*.7,up*life-3.4*life*life,.15+life*(.8+seed.x*1.3));}
   vForest=transformed;vMist=vec3(transformed.y+uv.y*size-${level.toFixed(3)},seed.x*17.+seed.y*5.,size);`).replace('#include <project_vertex>',`
   vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
   mvPosition.xy+=uv*vMist.z*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*mvPosition;`);
  shader.fragmentShader=`varying vec2 vPuff;varying vec3 vMist;varying float vLife,vKind;${shared}${noise}\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   float r=length(vPuff);
   vec2 q=vPuff*1.5+vMist.y+vec2(0.,-uForestTime*.12);float cloud=wave(q)*.55+wave(q*2.3+3.)*.3+wave(q*4.9+7.)*.15;
   // Billows with a soft edge, bright on top; none cuts the water in a line.
   float puff=smoothstep(.2,.75,cloud+.75*(1.-r)-.32)*smoothstep(1.,.35,r)*sin(3.1416*min(1.,vLife*1.02))*.52*smoothstep(-.05,.5,vMist.x);
   float drop=smoothstep(1.,.7,r)*smoothstep(1.,.75,vLife)*.85;
   vec3 tone=mix(vec3(.72,.85,.87),vec3(.98,1.,.99),clamp(.45+.4*vPuff.y+.5*(cloud-.4),0.,1.));
   diffuseColor=vec4(tone*mix(vec3(1.),vec3(.16,.23,.34),uForestNight),mix(drop,puff,vKind));`);
 };
 material.customProgramCacheKey=()=>'forest-spray-v4';
 const mesh=new T.Mesh(geometry,material);mesh.name='falls-spray';mesh.userData.dynamic=true;mesh.renderOrder=3;return mesh;
}
export const POOL_LEVEL=creekAt(POOL.z).level;
