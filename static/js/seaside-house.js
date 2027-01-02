import * as T from '../vendor/three.module.min.js';
import {picture,tileArray} from './forest-materials.js';
import {sceneNight} from './scene-night.js';

// The house, its garden and all that stands in them (seaside.glb). A few
// painted surfaces (surfaces.webp) are tinted by the colours of the vertices
// and lit by light maps traced in Blender, one set by day and one by night;
// nothing here asks the scene's lamps for anything. A thin brown line around
// every shape, as if inked by hand, ties it together.
export const SEASIDE_MODEL=new URL('../models/seaside/seaside.glb',import.meta.url).href;
export const SURFACES=['paint','planks','wood','tiles','roof','cloth','plaid','quilt','rug','stone','paper','wicker','leafy','smooth','slab'];
// What a light map's white stands for (SCALE in tools/blender/build_seaside.py).
export const LIGHT_SCALE={day:3,night:1.5};
const at=name=>new URL(`../textures/seaside/${name}.webp`,import.meta.url).href;

// What every place painted by this hand shares: the surfaces and the pieces of
// the sky. Read once, let go when the last place is (the house, mirante.js).
const shelf=new Map();
const texture=(image,{mips=false}={})=>{
 const map=new T.Texture(image);map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=mips;map.minFilter=mips?T.LinearMipmapLinearFilter:T.LinearFilter;map.needsUpdate=true;return map;
};
function borrowPaint(small,software){
 const key=`${small}|${software}`;let held=shelf.get(key);
 if(!held){
  held={users:0,ready:(async()=>{
   const [surfaces,clouds,relief,brush]=await Promise.all([tileArray(at('surfaces'),small?256:512,SURFACES.length,software?1:4),picture(at('clouds')),picture(at('clouds-relief')),picture(at('brush'))]);
   const sky={clouds:texture(clouds,{mips:true}),relief:texture(relief),brush:texture(brush)};sky.brush.wrapS=sky.brush.wrapT=T.RepeatWrapping;sky.brush.colorSpace=sky.relief.colorSpace=T.NoColorSpace;return {surfaces,sky};
  })()};
  held.ready.catch(()=>shelf.delete(key));shelf.set(key,held);
 }
 held.users++;return {ready:held.ready,release(){if(--held.users)return;shelf.delete(key);held.ready.then(({surfaces,sky})=>{for(const map of [surfaces,...Object.values(sky)])map.dispose();},()=>{});}};
}
// The paint and the line, for shapes made here (house-shapes.js). `maps` and
// `pictures` are the house's own: its light maps and its sheet of art.
export async function loadPaint({small=false,software=false,maps={},pictures=null}={}){
 const shelved=borrowPaint(small,software),{surfaces,sky}=await shelved.ready.catch(error=>{shelved.release();throw error;});
 const uniforms={uPainted:{value:surfaces},uArt:{value:pictures},uPixel:{value:new T.Vector2(1/960,1/540)},uNight:sceneNight.uNight};

 // `where` is the pair of light maps, or null for what has none: the ship far
 // out at sea, and the cloth and the letter, which never hold still. Those are
 // lit by which way they face; `lamp` is what lights them by night.
 // `carried` is for what can be picked up and turned over: its light comes from
 // the same side however it lies, and dims under a roof (`roofed`, GLSL).
 const finish=(where,art,{lamp='vec3(.05,.07,.13)',side=T.FrontSide,carried=null}={})=>{
  const material=new T.MeshBasicMaterial({color:'#ffffff',toneMapped:false,side}),own=where?{uLightDay:{value:maps[`light-${where}-day`]},uLightNight:{value:maps[`light-${where}-night`]}}:{};
  // It carries its own night.
  material.userData.keepsLight=true;
  material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms,own);
   shader.vertexShader=`attribute vec4 color;${where?'attribute vec2 uv1;':''}${art?'':'attribute vec2 uv2;'}varying vec4 vPaint;varying vec2 vTile,vLit;varying float vSurface;${carried?`varying float vRoom;float roofed(vec3 p){${carried}}`:''}\n${shader.vertexShader}`
    .replace('#include <begin_vertex>',`#include <begin_vertex>\nvPaint=vec4(pow(color.rgb,vec3(2.2)),color.a);vTile=uv;vLit=${where?'uv1':carried?'normalize(mat3(modelMatrix)*normal).xy':'normal.xy'};${carried?'{vec3 here=(modelMatrix*vec4(position,1.)).xyz*.5;vRoom=roofed(here);}':''}vSurface=${art?'0.':'uv2.x*32.'};`);
   shader.fragmentShader=`precision highp sampler2DArray;uniform sampler2DArray uPainted;uniform sampler2D uArt,uLightDay,uLightNight;uniform float uNight;varying vec4 vPaint;varying vec2 vTile,vLit;varying float vSurface;${carried?'varying float vRoom;':''}\n${shader.fragmentShader}`
    .replace('#include <color_fragment>',`
    vec3 paint=${art?'texture2D(uArt,vTile).rgb':'texture(uPainted,vec3(vTile,floor(vSurface+.5))).rgb'}*vPaint.rgb;
    vec3 day=${where?`texture2D(uLightDay,vLit).rgb*${(LIGHT_SCALE.day*(where==='in'?1.65:1.08)).toFixed(2)}`:'mix(vec3(.62,.7,.8),vec3(1.5,1.4,1.2),clamp(vLit.y*.5+.5-vLit.x*.4,0.,1.))'};
    vec3 dark=${where?`texture2D(uLightNight,vLit).rgb*${(LIGHT_SCALE.night*(where==='in'?1.7:1.4)).toFixed(2)}${where==='in'?'+vec3(.012,.012,.022)':'+vec3(.004,.008,.02)'}`:lamp};${carried?'\n    day*=mix(vec3(1.),vec3(.66,.58,.48),vRoom);dark=mix(dark,vec3(.62,.42,.25)*(.72+.34*vLit.y),vRoom);':''}
    diffuseColor.rgb=paint*mix(day,dark,uNight)+vPaint.rgb*vPaint.a*mix(.22,1.5,uNight);
    // The brightest tones bend instead of burning out.
    diffuseColor.rgb=mix(diffuseColor.rgb,1.-.42*exp(-(diffuseColor.rgb-.58)/.42),step(.58,diffuseColor.rgb));`);
  };
  material.customProgramCacheKey=()=>`seaside-${where||`far${lamp}`}-${art?'art':'painted'}${carried?'-carried':''}-v3`;return material;
 };
 // The line: every shape once more, inside out and a hair larger.
 const ink=new T.MeshBasicMaterial({color:'#2c1a12',side:T.BackSide,toneMapped:false});ink.userData.keepsLight=true;
 // The window around the robot takes the line first, and a little behind it too,
 // or the line's inside would show.
 ink.userData.holeScale=1.5;ink.userData.holeBehind=.0005;
 ink.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`uniform vec2 uPixel;\n${shader.vertexShader}`.replace('#include <project_vertex>',`#include <project_vertex>
   vec2 outward=(projectionMatrix*vec4(normalMatrix*normal,0.)).xy;float reach=length(outward);
   // Thinner with distance, and none where it would only make things dirty.
   float width=mix(1.5,.35,smoothstep(3.,34.,gl_Position.w));
   if(reach>1e-5)gl_Position.xy+=outward/reach*uPixel*2.*width*gl_Position.w;`);
  shader.fragmentShader=`uniform float uNight;\n${shader.fragmentShader}`.replace('#include <color_fragment>','diffuseColor.rgb*=1.-.75*uNight;');
 };
 ink.customProgramCacheKey=()=>'seaside-ink-v1';

 // A sheet of cloth in the house's own paint and line. Its geometry brings the
 // same attributes as the models: `color` (alpha: how much it glows) and
 // `uv2`, whose first number is the surface.
 const cloth=(geometry,name,lamp)=>{const mesh=new T.Mesh(geometry,finish(null,false,{lamp}));mesh.name=name;mesh.userData.dynamic=true;if(!software){const line=new T.Mesh(geometry,ink);line.name=`${name}-ink`;line.userData.dynamic=true;mesh.add(line);}return mesh;};
 // A thing that can be carried about: painted, or with a picture of the art
 // sheet on it (uv of that sheet, no line of its own).
 const thing=(geometry,name,{picture=false,roofed='return 0.;',lamp}={})=>{const mesh=new T.Mesh(geometry,finish(null,picture,{lamp,carried:roofed}));mesh.name=name;mesh.userData.dynamic=true;if(!software&&!picture){const line=new T.Mesh(geometry,ink);line.name=`${name}-ink`;line.userData.dynamic=true;mesh.add(line);}return mesh;};
 // What brings its own light in the colours of its corners, and more of it from
 // outside in `uv2.y` (santuario.js). `light`: {uFlame, uOuter}, which whoever
 // made it moves. No line, which would shine in the dark.
 const lit=(geometry,name,light)=>{
  const material=new T.MeshBasicMaterial({color:'#ffffff',toneMapped:false,fog:false});material.userData.keepsLight=true;
  material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms,light);
   shader.vertexShader=`attribute vec4 color;attribute vec2 uv2;uniform float uFlame;uniform vec3 uOuter;varying vec4 vPaint;varying vec3 vLight;varying vec2 vTile;varying float vSurface;\n${shader.vertexShader}`
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvPaint=vec4(pow(color.rgb,vec3(2.2))*uFlame,color.a);vLight=uOuter*uv2.y;vTile=uv;vSurface=uv2.x*32.;');
   shader.fragmentShader=`precision highp sampler2DArray;uniform sampler2DArray uPainted;varying vec4 vPaint;varying vec3 vLight;varying vec2 vTile;varying float vSurface;\n${shader.fragmentShader}`
    .replace('#include <color_fragment>','vec3 paint=texture(uPainted,vec3(vTile,floor(vSurface+.5))).rgb;diffuseColor.rgb=paint*(vPaint.rgb+vLight)+vPaint.rgb*vPaint.a;');
  };
  material.customProgramCacheKey=()=>'seaside-lit-v1';const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.userData.dynamic=true;return mesh;
 };
 // What stands out in a planted place without light maps of its own: the sun and
 // the sky come from the place's map (forest-materials.js), looked up where its
 // shadow would fall, so that the trees' dapples climb it. `uv2.y` is how much
 // of a lamp reaches a corner by night. `picture`: its own painting, by its uv.
 const outdoors=(geometry,name,{uLight,uGround,uSun},{minX,minZ,width,depth},{picture=null,line=true,side=T.FrontSide}={})=>{
  const material=new T.MeshBasicMaterial({color:'#ffffff',toneMapped:false,side}),own={uLight,uGround,uSun,uPicture:{value:picture}},spot=`vec2 spotAt(vec2 p){return (p-vec2(${minX.toFixed(1)},${minZ.toFixed(1)}))/vec2(${width.toFixed(1)},${depth.toFixed(1)});}`;material.userData.keepsLight=true;
  material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms,own);
   shader.vertexShader=`attribute vec4 color;attribute vec2 uv2;uniform sampler2D uGround;uniform vec3 uSun;varying vec4 vPaint,vStand;varying vec3 vFace;varying vec2 vTile;varying float vSurface;${spot}
${shader.vertexShader}`
    .replace('#include <begin_vertex>',`#include <begin_vertex>
vPaint=vec4(pow(color.rgb,vec3(2.2)),color.a);vTile=uv;vSurface=uv2.x*32.;vFace=normal;
    {float above=max(0.,position.y-textureLod(uGround,spotAt(position.xz+normal.xz*.6),0.).r);vStand=vec4(spotAt(position.xz-uSun.xz/uSun.y*min(above,6.)),above,uv2.y);}`);
   shader.fragmentShader=`precision highp sampler2DArray;uniform sampler2DArray uPainted;uniform sampler2D uLight,uPicture;uniform vec3 uSun;uniform float uNight;varying vec4 vPaint,vStand;varying vec3 vFace;varying vec2 vTile;varying float vSurface;
${shader.fragmentShader}`
    .replace('#include <color_fragment>',`
    vec3 paint=${picture?'texture2D(uPicture,vTile).rgb':'texture(uPainted,vec3(vTile,floor(vSurface+.5))).rgb'}*vPaint.rgb,face=normalize(vFace),fallen=texture2D(uLight,vStand.xy).rgb;
    float sun=mix(fallen.r,fallen.b,smoothstep(.3,1.1,vStand.z))*pow(max(0.,dot(face,uSun)),.6),open=mix(.45,1.,fallen.g)*(.84+.16*face.y);
    vec3 day=vec3(.56,.62,.7)*open+vec3(1.25,1.08,.8)*sun,dark=vec3(.05,.072,.135)*open*(.8+.5*max(0.,face.y))+vec3(1.,.56,.2)*vStand.w;
    diffuseColor.rgb=paint*mix(day,dark,uNight)+vPaint.rgb*vPaint.a*mix(.22,1.5,uNight);
    diffuseColor.rgb=mix(diffuseColor.rgb,1.-.42*exp(-(diffuseColor.rgb-.58)/.42),step(.58,diffuseColor.rgb));`);
  };
  material.customProgramCacheKey=()=>`seaside-outdoors-${picture?'picture':'painted'}-v1`;
  const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.userData.dynamic=true;if(line&&!software){const edge=new T.Mesh(geometry,ink);edge.name=`${name}-ink`;edge.userData.dynamic=true;mesh.add(edge);}return mesh;
 };
 return {finish,ink,cloth,thing,lit,outdoors,sky,
  // The width of a pixel, for the line.
  setPixel(width,height){uniforms.uPixel.value.set(1/Math.max(1,width),1/Math.max(1,height));},
  async upload(renderer){for(const map of [surfaces,...Object.values(sky),...pictures?[pictures]:[],...Object.values(maps)]){renderer.initTexture(map);await new Promise(done=>requestAnimationFrame(done));}},
  dispose(){shelved.release();pictures?.dispose();for(const map of Object.values(maps))map.dispose();}};
}
export async function loadHouse({small=false,software=false}={}){
 const {GLTFLoader,MeshoptDecoder}=await import('../vendor/gltf-loader.module.js');
 const names=['light-in-day','light-in-night','light-out-day','light-out-night'];
 const [{scene},art,...lights]=await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(SEASIDE_MODEL),picture(at('art')),...names.map(name=>picture(at(name)))]);
 // Phones keep half of each light map: it is soft light, and four of them.
 const half=image=>{if(!small||image.width<=1024)return image;const canvas=document.createElement('canvas');canvas.width=image.width/2;canvas.height=image.height/2;canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);image.close?.();return canvas;};
 const maps=Object.fromEntries(names.map((name,i)=>[name,texture(half(lights[i]))])),pictures=texture(art,{mips:true});pictures.anisotropy=software?1:4;
 const paint=await loadPaint({small,software,maps,pictures}),{finish,ink}=paint;
 // What moves (home-props.js): `name` of each, as in tools/blender.
 scene.updateMatrixWorld(true);const meshes=[],parts={},LOOSE=['ship','loose'];
 scene.traverse(source=>{
  if(!source.isMesh)return;const [place,kind]=(source.name.includes('|')?source.name:source.parent?.name||'').split('|');if(!kind)return;
  const [where,part]=place.split('~');
  source.material.dispose?.();
  const mesh=new T.Mesh(source.geometry,finish(LOOSE.includes(where)?null:where,kind==='art'));mesh.name=`seaside-${part||`${where}-${kind}`}`;mesh.userData.dynamic=true;
  source.matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);if(part)parts[part]=mesh;else meshes.push(mesh);
  if(kind==='painted'&&!software&&where!=='ship'){const line=new T.Mesh(source.geometry,ink);line.name=`seaside-${where}-ink`;line.userData.dynamic=true;mesh.add(line);}
 });
 return {...paint,meshes,parts};
}
