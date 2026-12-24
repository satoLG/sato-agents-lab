import * as T from '../vendor/three.module.min.js';
import {CREEK,POOL,FALLS,creekAt,creekRapid,groundHeight,shoreDistance,randomFrom} from './forest-layout.js';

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

const noise=`
float hash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float wave(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
`;

export function createCreekMaterial({uniforms,shared}){
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,side:T.DoubleSide});
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`attribute float depth;attribute vec2 edges;attribute vec4 flow;varying float vDepth;varying vec2 vEdges;varying vec4 vFlow;${shared}\n${shader.vertexShader}`
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvForest=position;vDepth=depth;vEdges=edges;vFlow=flow;');
  shader.fragmentShader=`uniform vec3 cameraLocal;varying float vDepth;varying vec2 vEdges;varying vec4 vFlow;${shared}${noise}\n${shader.fragmentShader}`
   .replace('#include <color_fragment>',`
   vec4 forestLight=texture2D(uLight,lightAt(vForest.xz));float day=1.-uForestNight,sun=mix(.35,forestLight.r,day),sky=mix(.45,1.,forestLight.g);
   float t=uForestTime,rapid=vFlow.z;
   // The pool under the falls: rings spread from where the water lands.
   vec2 fromFall=vForest.xz-vec2(${FALLS.x.toFixed(2)},${(FALLS.z+.25).toFixed(2)});fromFall.x=max(0.,abs(fromFall.x)-1.);float fall=length(fromFall);
   float pool=smoothstep(-33.4,-35.2,vForest.z);
   // Ripples run down the current; in the pool they drift in every direction.
   vec2 p=mix(vec2(vFlow.x*1.5,vFlow.y*.9+t*(.55+.9*rapid)),vForest.xz*1.15+vec2(t*.07,t*.2),pool);
   float a=wave(p*2.3),b=wave(p*vec2(5.1,3.7)+vec2(7.,t*.35)),c=wave(p*vec2(3.1,2.2)-vec2(t*.21,3.)),e=.04;
   vec2 tilt=vec2(wave(p*2.3+vec2(e*6.,0.))-a,wave(p*2.3+vec2(0.,e*6.))-a)*1.5+vec2(b-.5,c-.5)*.34;
   tilt+=normalize(fromFall+1e-4)*sin(fall*7.-t*5.2)*.32*exp(-fall*.55)*pool;
   tilt*=.42+rapid*1.1;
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
   float boil=smoothstep(.5,.56,froth*.5+lace*.35+.62-fall*.42)*pool;
   float ring=smoothstep(.72,.8,sin(fall*4.6-t*3.4+froth*1.6)*.5+.5)*smoothstep(3.4,1.2,fall)*step(.42,lace)*pool;
   float foam=clamp(max(max(bank*.5*step(.3,lace+froth*.5),collar*.7),max(streak*.9,max(boil,ring*.6))),0.,1.);
   vec3 white=vec3(.86,.95,.93)*(sky*.6+sun*.5);
   diffuseColor=vec4(mix(colour,white,foam)+vec3(1.,.96,.82)*spark*.9,clamp(max(alpha,foam*.94)+spark,0.,1.));
   // The sheet ends where it meets the ground, softly.
   diffuseColor.a*=smoothstep(-.02,.035,vDepth);`);
 };
 material.customProgramCacheKey=()=>'forest-creek-v1';return material;
}

export function createFallsMaterial({uniforms,shared}){
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,side:T.DoubleSide});
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`varying vec2 vFall;${shared}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
   vForest=position;vFall=uv;transformed.z+=.05*sin(uForestTime*3.+uv.y*4.+uv.x*7.)*sin(3.1416*uv.x);`);
  shader.fragmentShader=`varying vec2 vFall;${shared}${noise}\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   vec4 forestLight=texture2D(uLight,lightAt(vec2(${FALLS.x.toFixed(2)},${(FALLS.z+3.4).toFixed(2)})));float day=1.-uForestNight;
   // Threads of water: long and slow at the lip, torn and quick below.
   float d=vFall.y,run=d*.62-uForestTime*1.25,u=vFall.x;
   float long1=wave(vec2(u*13.+.6*sin(d*.7),run*1.5)),long2=wave(vec2(u*29.+4.,run*2.6)),fine=wave(vec2(u*52.,run*5.));
   float body=long1*.55+long2*.32+fine*.2;
   // It leaves the lip narrow and spreads as it breaks up on the ledges.
   float inset=.17*smoothstep(2.6,.2,d)+.05*wave(vec2(d*1.3,3.)),far=.17*smoothstep(3.4,.2,d)+.07*wave(vec2(d*1.1,9.));
   float edge=smoothstep(inset,inset+.1+.12*long1,u)*smoothstep(far,far+.1+.12*long2,1.-u);
   // Knobs of rock behind it thin the water into strands, never to a hole.
   float knob=wave(vec2(u*5.2+1.7,d*.62+2.))*smoothstep(.8,2.2,d)*smoothstep(7.4,5.2,d),thin=smoothstep(.55,.9,knob);
   float split=smoothstep(.2,.34,body+edge*.42-.12)*(1.-.3*thin);
   // Three flat tones, as a painter would lay them.
   vec3 tone=mix(vec3(.3,.6,.62),vec3(.6,.83,.84),smoothstep(.44,.48,body));tone=mix(tone,vec3(.93,.99,.98),smoothstep(.57,.61,body+.05*smoothstep(1.,6.,d)));
   float base=smoothstep(5.2,6.8,d+long2*1.2);tone=mix(tone,vec3(.95,1.,1.),base*.8);
   tone*=mix(.72,1.1,forestLight.r);
   diffuseColor=vec4(tone,split*edge*mix(.74,.96,smoothstep(.45,.62,body)));
   diffuseColor.a*=smoothstep(0.,.35,d);`);
 };
 material.customProgramCacheKey=()=>'forest-falls-v1';return material;
}

// Spray where the falls land: soft puffs that swell and fade, and drops that
// leap out in small arcs. One draw, all of it worked out on the GPU.
export function createSpray({uniforms,shared},level){
 const random=randomFrom(77),corners=[[-1,-1],[1,-1],[1,1],[-1,1]],position=[],corner=[],seed=[],index=[];
 for(let i=0;i<58;i++){
  const puff=i<16;for(const [x,y] of corners){position.push(FALLS.x+(random()-.5)*0,level,FALLS.z+.3);corner.push(x,y);}
  const values=[random(),random(),random(),puff?1:0];for(let k=0;k<4;k++)seed.push(...values);const b=i*4;index.push(b,b+1,b+2,b,b+2,b+3);
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(corner,2));geometry.setAttribute('seed',new T.Float32BufferAttribute(seed,4));geometry.setIndex(index);
 geometry.boundingSphere=new T.Sphere(new T.Vector3(FALLS.x,level+.8,FALLS.z+.6),3);
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`attribute vec4 seed;varying vec2 vPuff;varying float vLife,vKind;${shared}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
   vKind=seed.w;vPuff=uv;float life=fract(uForestTime*mix(.95,.22,vKind)+seed.x*7.3);vLife=life;
   float side=(seed.y-.5)*2.;
   if(vKind>.5){transformed+=vec3(side*1.5,.15+life*(.7+seed.z*.8),.1+life*.7+seed.z*.4);}
   else{float up=1.6+seed.z*1.3;transformed+=vec3(side*1.25+side*life*.5,up*life-2.9*life*life,.1+life*(.6+seed.x*.9));}
   vForest=transformed;`).replace('#include <project_vertex>',`
   vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
   mvPosition.xy+=uv*mix(.022,.5+.75*vLife,vKind);gl_Position=projectionMatrix*mvPosition;`);
  shader.fragmentShader=`varying vec2 vPuff;varying float vLife,vKind;${shared}\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   float r=length(vPuff),puff=smoothstep(1.,0.,r)*sin(3.1416*vLife)*.2,drop=smoothstep(1.,.7,r)*smoothstep(1.,.75,vLife)*.85;
   diffuseColor=vec4(vec3(.88,.97,.97)*mix(1.,.4,uForestNight),mix(drop,puff,vKind));`);
 };
 material.customProgramCacheKey=()=>'forest-spray-v1';
 const mesh=new T.Mesh(geometry,material);mesh.name='falls-spray';mesh.userData.dynamic=true;mesh.renderOrder=3;return mesh;
}
export const POOL_LEVEL=creekAt(POOL.z).level;
