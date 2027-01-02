import * as T from '../vendor/three.module.min.js';
import {CAVE,CREEK_LEVEL_GLSL,LIGHT_MAP,SKYLIGHT,groundHeight,soilAt} from './forest-layout.js';
import {BLADE_VERTEX} from './forest-grass.js';
import {BRUSH,brushUniform} from './foliage-touch.js';
import {rippleUniforms} from './forest-water.js';
import {SUNK} from './sea-air.js';
import {inSlices,pause} from './in-slices.js';

// Every surface of the forest is drawn by three materials: `ground` (blends
// tiling soils by weight), `solid` (trunks, rocks, wood, thatch) and `leaves`
// (cards cut from one atlas). They share two texture arrays (colour and
// relief; tools/blender/forest_textures.py) and the light map baked in
// Blender: how much sun and sky reaches each spot of the ground through the
// canopy. Anything above the ground looks the sun up where its own shadow
// would fall, so dapples climb the trunks as they do in a real wood.
export const LAYERS=['bark','pale','moss','rock','pebbles','stick','thatch','litter','earth'];
const layer=Object.fromEntries(LAYERS.map((name,i)=>[name,`${i}.`])),SIZE=512;
const SUN=new T.Vector3(-1.7,6,2.6).normalize();
// Where the skylight's shaft of sun lands: on the temple's steps.
export const SHAFT={y:CAVE.floor+CAVE.step,x:SKYLIGHT[0]+1.7/6*(4.3-CAVE.step),z:SKYLIGHT[1]-2.6/6*(4.3-CAVE.step)};
const at=name=>new URL(`../textures/forest/${name}.webp`,import.meta.url).href;
// What a place tells the materials: its map (heights, soils, baked light), its
// water, the light under a roof of rock and the soil where no other lies. The
// forest is one; the hill by the sea (home-seaside.js) is another, planted
// with the same models and painted with the same tiles.
const FOREST={name:'forest',light:at('light'),map:LIGHT_MAP,groundHeight,soilAt,sun:SUN,cell:.4,
 water:`${CREEK_LEVEL_GLSL}\nfloat waterLevel(vec2 p){return creekLevel(p.y);}`,
 // Inside the cave behind the falls the map's light, which is the light on the
 // hill above, gives way to its own: the glow of the mouth and one shaft of
 // sun (x: sun, y: sky, z: how much of this holds here).
 cave:`vec3 caveLight(vec3 p){
 float held=smoothstep(43.5,45.2,-p.z)*step(p.y,${(CAVE.floor+4.75).toFixed(2)})*step(abs(p.x-${CAVE.x.toFixed(2)}),4.6);
 vec2 off=p.xz-vec2(${SHAFT.x.toFixed(2)},${SHAFT.z.toFixed(2)})-uSun.xz/uSun.y*(p.y-${SHAFT.y.toFixed(2)});float d=length(off);
 return vec3(smoothstep(1.05,.5,d)*1.15,.44+.95*exp(-(-p.z-43.6)*.42)+.5*exp(-d*d*.22),held);
}`,
 // The lawn's colour, broad patches of it: the ground and the blades share it.
 meadow:`vec3 meadow(vec2 p){
 float a=.5+.5*sin(p.x*.31+1.7*sin(p.y*.23))*cos(p.y*.37-p.x*.12),b=.5+.5*sin(p.x*1.3+2.*sin(p.y*.9))*sin(p.y*1.1-p.x*.4);
 return mix(mix(vec3(.15,.31,.045),vec3(.27,.41,.06),a),vec3(.36,.43,.075),b*b*.4);
}`,
 base:soil=>soil('litter','.62','1.2'),
};

// A picture decoded off the page's thread, its colours untouched by its alpha.
// Safari's bitmaps don't keep that promise; it decodes an image instead.
export async function picture(url){
 if(typeof createImageBitmap==='function'&&!/^((?!chrome|android).)*safari/i.test(navigator.userAgent)){
  const response=await fetch(url);if(!response.ok)throw new Error(`${response.status} ${url}`);
  return createImageBitmap(await response.blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
 }
 const image=new Image();image.src=url;await image.decode();return image;
}
// The tiles and the leaves are the same in every place: read and sent to the
// GPU once, and let go when the last place is.
const shelf=new Map();
function borrowTiles(size,sharp){
 let held=shelf.get(size);
 if(!held){
  held={users:0,ready:(async()=>{
   const [surfaces,reliefs,atlas]=await Promise.all([strip(at('surfaces'),size),strip(at('relief'),size),picture(at('leaves'))]);
   const leaves=new T.Texture(atlas);leaves.needsUpdate=true;leaves.colorSpace=T.SRGBColorSpace;leaves.flipY=false;leaves.anisotropy=sharp;leaves.userData.keepDetail=true;
   return {colour:tiles(surfaces,size,true,sharp),bumps:tiles(reliefs,size,false,sharp),leaves};
  })()};
  held.ready.catch(()=>shelf.delete(size));shelf.set(size,held);
 }
 held.users++;
 return {ready:held.ready,held,release(){if(--held.users)return;shelf.delete(size);held.ready.then(t=>Object.values(t).forEach(texture=>texture.dispose()),()=>{});}};
}
async function strip(url,size,count=LAYERS.length){
 // One tall image, a tile under another, read a tile at a time so that no
 // single step holds the page for long.
 const image=await picture(url),canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const context=canvas.getContext('2d',{willReadFrequently:true}),data=new Uint8Array(size*size*4*count);
 for(let i=0;i<count;i++){
  context.drawImage(image,0,i*SIZE,SIZE,SIZE,0,0,size,size);data.set(context.getImageData(0,0,size,size).data,i*size*size*4);
  await pause();
 }
 image.close?.();return data;
}
// The ground's height and how green it is, as a texture: coarse but smooth.
function* groundMap({map:{minX,minZ,width,depth},cell:wide,groundHeight,soilAt}){
 const w=Math.round(width/wide),h=Math.round(depth/wide),cell=width/w,heights=new Float32Array(w*h),data=new Uint16Array(w*h*2),half=T.DataUtils.toHalfFloat;
 for(let j=0;j<h;j++,yield)for(let i=0;i<w;i++)heights[j*w+i]=groundHeight(minX+(i+.5)*cell,minZ+(j+.5)*cell);
 for(let j=0;j<h;j++,yield)for(let i=0;i<w;i++){
  const at=(a,b)=>heights[Math.min(h-1,Math.max(0,j+b))*w+Math.min(w-1,Math.max(0,i+a))],k=j*w+i,rise=Math.hypot(at(1,0)-at(-1,0),at(0,1)-at(0,-1))/(2*cell);
  data[k*2]=half(heights[k]);data[k*2+1]=half(soilAt(minX+(i+.5)*cell,minZ+(j+.5)*cell,1/Math.hypot(1,rise))[2]);
 }
 const map=new T.DataTexture(data,w,h,T.RGFormat,T.HalfFloatType);map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;return map;
}
// Tiles stacked in one picture, as an array the shaders read by number.
export const tileArray=async(url,size,count,anisotropy)=>tiles(await strip(url,size,count),size,true,anisotropy,count);
function tiles(data,size,colour,anisotropy,count=LAYERS.length){
 const map=new T.DataArrayTexture(data,size,size,count);map.format=T.RGBAFormat;map.type=T.UnsignedByteType;if(colour)map.colorSpace=T.SRGBColorSpace;
 map.wrapS=map.wrapT=T.RepeatWrapping;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.anisotropy=anisotropy;map.needsUpdate=true;return map;
}

const sharedBy=({water,cave,meadow,map})=>`
uniform sampler2D uLight,uGround;uniform vec3 uSun;uniform float uForestNight,uForestTime;
varying vec3 vForest;
${water}
vec2 lightAt(vec2 p){return (p-vec2(${map.minX.toFixed(1)},${map.minZ.toFixed(1)}))/vec2(${map.width.toFixed(1)},${map.depth.toFixed(1)});}
// How far above the ground a point stands.
float aboveGround(vec3 p){return max(0.,p.y-textureLod(uGround,lightAt(p.xz),0.).r);}
${cave}
${meadow}
// One even value per pixel, for things that melt in and out as fine grain.
float grainAt(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
// Past the end of its reach a plant leaves over a walk of several metres
// (forest-planting.js): `melt` is how far it has left, 0 to 1. It sinks into the
// ground, its leaves drawn back into where they are held (`root`, made in
// forest-models.js), so nothing blinks and no screen of dots shows.
const MELT='attribute float melt;';
// Both passes are one program, or their depths would not agree to the last bit.
// The depth pass only needs the outline of each leaf, and a leaf right at the lens
// closes up as its plant thins: both fill the screen for nothing.
const GHOST={outline:'gl_FragColor=vec4(0.);return;',near:'(1.-(1.-veil)*(1.-smoothstep(1.6,5.5,distance(cameraLocal,forestPoint.xyz))))',vertex:'attribute float veil;varying float vVeil;',depth:{transparent:true,colorWrite:false},colour:{transparent:true,depthWrite:false}};
const sink='transformed*=vec3(1.-melt,1.-melt*melt,1.-melt);';
const WEBS=`
// Two drifting webs of light; where they cross, the sun gathers on the bed.
float web(vec2 p){p+=.35*sin(p.yx*1.7+uForestTime*.6);vec2 q=abs(fract(p*.5)-.5);return min(q.x,q.y);}
float caustic(vec2 p){float a=web(p*2.1+uForestTime*.11),b=web(mat2(.8,.6,-.6,.8)*p*2.7-uForestTime*.14);return pow(1.-clamp(min(a,b)*4.2,0.,1.),5.)+.35*pow(1.-clamp((a+b)*1.7,0.,1.),4.);}
vec3 lit(vec3 sunk,vec3 colour,float depth,float sun){vec2 grain=fwidth(vForest.xz);return sunk+colour*caustic(vForest.xz*.85)*(.18+1.05*sun)*(1.-.75*smoothstep(.015,.07,max(grain.x,grain.y)))*smoothstep(.02,.16,depth)*(1.-.85*uForestNight);}
`;
// `net`: how the light that comes through a place's water plays on what is below.
const caustics=({net=WEBS,absorbs='1.5,.34,.3'})=>`${SUNK}${net}
// What lies under the creek's surface goes green and dim with depth, and the
// line just above it stays dark and wet. Seen from under water (sea-air.js)
// hardly any of it is lost on the way down, or the deep would be black.
vec3 underwater(vec3 colour,float depth,float sun){
 float under=smoothstep(0.,.03,depth);
 colour*=mix(1.,.6,smoothstep(-.09,-.01,depth)*(1.-under));
 vec3 sunk=colour*exp(-max(depth,0.)*(uSunk<-.01?vec3(.1,.02,.012):vec3(${absorbs})))*vec3(.9,1.06,1.03);
 sunk=lit(sunk,colour,depth,sun);
 return mix(colour,sunk,under);
}
`;
// Bends the normal by the relief, from screen derivatives: no tangents.
const relief=`
vec3 bend(vec3 n,vec3 eye,vec2 slope,vec2 dx,vec2 dy){
 vec3 q0=dFdx(eye),q1=dFdy(eye),q1p=cross(q1,n),q0p=cross(n,q0);
 vec3 t=q1p*dx.x+q0p*dy.x,b=q1p*dx.y+q0p*dy.y;float d=max(dot(t,t),dot(b,b)),s=d==0.?0.:inversesqrt(d);
 return normalize(t*slope.x*s-b*slope.y*s+n);
}
`;
const shade=`
 // The baked sun only holds back the day's lights; at night the fire's
 // light goes where the lamps say.
 float sunny=mix(.2-.2*hollow,1.,forestLight.r),open=mix(.42-.34*hollow,1.,forestLight.g);
 reflectedLight.directDiffuse*=mix(sunny,(.55+.45*open)*(1.-.6*hollow),uForestNight);reflectedLight.indirectDiffuse*=open;
`;

export async function loadForestMaterials({small=false,software=false,place=FOREST}={}){
 const size=small?256:SIZE,sharp=software?1:4,shared=sharedBy(place),shelved=borrowTiles(size,sharp);
 const [{colour,bumps,leaves},baked]=await Promise.all([shelved.ready,typeof place.light==='function'?place.light():picture(place.light)]).catch(error=>{shelved.release();throw error;});
 const light=new T.Texture(baked),height=await inSlices(groundMap(place));light.needsUpdate=true;
 light.flipY=false;light.generateMipmaps=false;light.minFilter=T.LinearFilter;
 const uniforms={uSurface:{value:colour},uRelief:{value:bumps},uLight:{value:light},uGround:{value:height},uSun:{value:place.sun},uForestNight:{value:0},uForestTime:{value:0},uSunk:{value:0},cameraLocal:{value:new T.Vector3()},...rippleUniforms(),uAhead:{value:new T.Vector2(0,-1)},uBrush:brushUniform()};
 // three has no way to know the arrays belong to a material; this lets the
 // scene free them with everything else.
 const owned=[light,height];

 const wire=(material,key,vertex,fragment)=>{
  material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms);vertex(shader);fragment(shader);
   // A place may have an air of its own instead of the scene's fog.
   if(place.air)shader.fragmentShader=`${shader.fragmentShader.includes('uniform vec3 cameraLocal')?'':'uniform vec3 cameraLocal;'}\n${shader.fragmentShader}`.replace('void main() {',`${place.air}${SUNK}\nvoid main() {`)
    .replace('#include <fog_fragment>','if(uSunk<-.01)gl_FragColor.rgb=drowned(gl_FragColor.rgb,vForest,cameraLocal,1.-uForestNight,exteriorBrightness);else gl_FragColor.rgb=hazed('+(place.dry?'gl_FragColor.rgb':'steeped(gl_FragColor.rgb,vForest,cameraLocal,1.-uForestNight,exteriorBrightness)')+',length(cameraLocal-vForest),vForest.y,1.-uForestNight,exteriorBrightness);');
  };
  material.customProgramCacheKey=()=>`${place.name}-${key}-v9`;return material;
 };
 const spotAfter=change=>`#include <begin_vertex>\n${change}\nvec4 forestPoint=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nforestPoint=instanceMatrix*forestPoint;\n#endif\nvForest=forestPoint.xyz;`,spot=spotAfter('');

 const ground=wire(new T.MeshLambertMaterial({color:'#ffffff'}),'ground',shader=>{
  shader.vertexShader=`attribute vec4 soils;varying vec4 vSoils;${place.paint?'attribute vec2 lane;varying vec2 vLane;':''}${shared}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`${spot}\nvSoils=soils;${place.paint?'vLane=lane;':''}`);
 },shader=>{
  // Only the soils present at a spot are read. Each covers the next where it
  // stands higher, so edges follow the pebbles and leaves, not a blur.
  const add=(weight,name,scale,lift)=>`{float w=${weight};if(w>.004){vec3 uvw=vec3(uv*${scale},${layer[name]});vec2 a=dx*${scale},b=dy*${scale};vec3 r=textureGrad(uRelief,uvw,a,b).xyz;w*=.18+r.z*r.z*${lift};w*=w;sum+=w;colour+=w*textureGrad(uSurface,uvw,a,b).rgb;slope+=w*(r.xy*2.-1.);}}`;
  shader.fragmentShader=`precision highp sampler2DArray;uniform sampler2DArray uSurface,uRelief;varying vec4 vSoils;${place.paint?'varying vec2 vLane;':''}${shared}${caustics(place)}${relief}\n${shader.fragmentShader}`
   .replace('#include <map_fragment>',`
   float depth=waterLevel(vForest.xz)-vForest.y,hollow=0.;
   vec4 forestLight=texture2D(uLight,lightAt(vForest.xz));${place.open?'\n   // Past the edges of the map everything lies in the open.\n   {vec2 at=lightAt(vForest.xz),in01=smoothstep(vec2(0.),vec2(.05),at)*smoothstep(vec2(1.),vec2(.95),at);forestLight=mix(vec4(1.),forestLight,in01.x*in01.y);}':''}
   vec2 uv=vForest.xz,slope=vec2(0.),dx=dFdx(uv),dy=dFdy(uv);
   // The bed wavers under the moving water.
   uv+=smoothstep(0.,.3,depth)*.035*vec2(sin(vForest.z*7.+uForestTime*2.1+vForest.x*3.),cos(vForest.x*6.-uForestTime*1.7+vForest.z*4.));
   vec3 colour=vec3(0.);float sum=0.;
   ${place.base((name,scale,lift)=>add('max(0.,1.-vSoils.x-vSoils.y-vSoils.z-vSoils.w)',name,scale,lift),layer)}
   ${add('vSoils.x','earth','.55','1.')}
   ${add('vSoils.y','pebbles','.8','1.5')}
   {float w=vSoils.z;if(w>.004){vec3 r=textureGrad(uRelief,vec3(uv*.9,${layer.moss}),dx*.9,dy*.9).xyz;w*=.35+r.z*r.z*1.3;w*=w;sum+=w;colour+=w*meadow(vForest.xz)*(.84+.32*r.z);slope+=w*(r.xy*2.-1.)*.5;}}
   ${place.cliffs?`{float w=vSoils.w;if(w>.004){
    // Rock faces are looked at from the side, so the stone is laid on them from there.
    vec3 face=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));face=face*face*face*face;face/=face.x+face.y+face.z;vec3 r=vec3(0.),c=vec3(0.);
    ${['x|vForest.zy','y|uv','z|vForest.xy'].map(side=>{const [axis,at]=side.split('|');return `if(face.${axis}>.02){vec2 on=${at}*.42,a=dFdx(vForest).${at==='uv'?'xz':at.slice(8)}*.42,b=dFdy(vForest).${at==='uv'?'xz':at.slice(8)}*.42;vec3 uvw=vec3(on,${layer.rock});r+=face.${axis}*textureGrad(uRelief,uvw,a,b).xyz;c+=face.${axis}*textureGrad(uSurface,uvw,a,b).rgb;}`;}).join('\n    ')}
    w*=.18+r.z*r.z*1.2;w*=w;sum+=w;colour+=w*${place.stone||'c*vec3(1.16,1.04,.86)'};slope+=w*(r.xy*2.-1.)*(.4+.6*face.y);}}`:add('vSoils.w','rock','.5','1.2')}
   diffuseColor.rgb=colour/max(sum,1e-5);slope/=max(sum,1e-5);
   ${place.paint||''}
   diffuseColor.rgb=underwater(diffuseColor.rgb,depth,forestLight.r);`)
   .replace('#include <normal_fragment_maps>','normal=bend(normal,-vViewPosition,slope*.9,dx,dy);')
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>\n${shade}`)
   .replace('#include <opaque_fragment>',`${place.distance||''}\n#include <opaque_fragment>`);
 });

 const solid=wire(new T.MeshLambertMaterial({color:'#ffffff',vertexColors:true}),'solid',shader=>{
  shader.vertexShader=`${MELT}attribute float surface;varying float vSurface;varying vec2 vTile,vLightAt;${shared}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`${spotAfter(sink)}
   vSurface=surface;vTile=uv;
   float above=aboveGround(vForest);
   vLightAt=lightAt(vForest.xz-uSun.xz/uSun.y*min(above,5.));`);
 },shader=>{
  shader.fragmentShader=`precision highp sampler2DArray;uniform sampler2DArray uSurface,uRelief;varying float vSurface;varying vec2 vTile,vLightAt;${shared}${caustics(place)}${relief}\n${shader.fragmentShader}`
   .replace('#include <map_fragment>',`
   vec4 forestLight=texture2D(uLight,vLightAt).bgra;vec3 cave=caveLight(vForest);float hollow=cave.z;forestLight.rg=mix(forestLight.rg,cave.xy,hollow);
   vec2 dx=dFdx(vTile),dy=dFdy(vTile);float surface=floor(vSurface+.5);
   vec3 r=texture(uRelief,vec3(vTile,surface)).xyz,colour=texture(uSurface,vec3(vTile,surface)).rgb;vec2 slope=r.xy*2.-1.;
   // Moss settles on what stands out first and fills the cracks last.
   float moss=smoothstep(.34,.52,vColor.a+(r.z-.5)*.3)*${(place.moss??1).toFixed(2)};
   if(moss>.01){vec3 m=texture(uRelief,vec3(vTile*1.3,${layer.moss})).xyz;colour=mix(colour,texture(uSurface,vec3(vTile*1.3,${layer.moss})).rgb,moss);slope=mix(slope,m.xy*2.-1.,moss);}
   diffuseColor.rgb=colour*vColor.rgb*2.;
   diffuseColor.rgb=underwater(diffuseColor.rgb,waterLevel(vForest.xz)-vForest.y,forestLight.r);`)
   .replace('#include <color_fragment>','')
   .replace('#include <normal_fragment_maps>','normal=bend(normal,-vViewPosition,slope,dx,dy);')
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>\n${shade}`);
 });
 solid.userData.holeScale=1.25;

 // The blades of forest-grass.js: the ground's colour, normal and light.
 const grass=wire(new T.MeshLambertMaterial({color:'#ffffff'}),'grass',shader=>{
  shader.vertexShader=`${BLADE_VERTEX.head}${BRUSH}${shared}\n${shader.vertexShader}`.replace('#include <beginnormal_vertex>',BLADE_VERTEX.normal.replace('/* place */',place.blades||'')).replace('#include <begin_vertex>',BLADE_VERTEX.place);
 },shader=>{
  shader.fragmentShader=`varying float vTip;${shared}\n${shader.fragmentShader}`
   .replace('#include <map_fragment>',`float hollow=0.;vec4 forestLight=texture2D(uLight,lightAt(vForest.xz));\ndiffuseColor.rgb=meadow(vForest.xz)*${place.tips||'mix(.84,1.2,vTip*vTip)'};`)
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>\n${shade}`);
 });

 grass.userData.staysWhole=true;

 // Leaves: lit without the scene's lights. Sun on the side that faces it,
 // sun glowing through from behind, sky from above and the wood's green dusk.
 // Round masses of leaves as a brush would paint them (seaside-trees.js): cards
 // that turn to the eye, all lit as the one ball they stand on, in three tones
 // with a brushed edge between them.
 // `place.roofed`: GLSL that tells what of it stands in a room, 0 or 1.
 const ROOFED=`\nfloat roofed(vec3 p){${place.roofed||'return 0.;'}}`;
 const paintedTufts=(map,ghost='')=>{const painted=wire(new T.MeshBasicMaterial({color:'#ffffff',map,alphaTest:.5,side:T.DoubleSide,vertexColors:true,...ghost&&GHOST[ghost]}),`tufts${ghost&&`-${ghost}`}`,shader=>{
  shader.vertexShader=`${MELT}${BRUSH}${ghost&&GHOST.vertex}attribute vec3 root;attribute vec4 tuft;uniform vec3 cameraLocal;varying vec3 vRound;varying vec2 vShine;varying float vViewDepth;${shared}${ROOFED}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
   mat3 stance=mat3(1.);vec4 forestPoint=vec4(transformed,1.);
   #ifdef USE_INSTANCING
   stance=mat3(instanceMatrix);forestPoint=instanceMatrix*forestPoint;
   #endif
   float big=length(stance[0]),phase=stance[0].x*3.+forestPoint.x*.35+forestPoint.z*.3;vec3 swell=vec3(sin(uForestTime*.8+phase)+.5*sin(uForestTime*1.7+phase*1.7+position.y),.35*sin(uForestTime*1.1+phase*2.),cos(uForestTime*.7+phase*1.3))*color.a*(.02+.014*min(position.y,5.));
   vec2 pushed=brushed(forestPoint.xyz,1.3)+.5*brushed(vec3(instanceMatrix[3].x,forestPoint.y,instanceMatrix[3].z),2.1);swell+=vec3(pushed.x,-.35*length(pushed),pushed.y)*color.a*.55/big;
   vec3 toEye=normalize(cameraLocal-forestPoint.xyz),right=normalize(cross(vec3(.001,1.,0.),toEye)),over=cross(toEye,right);
   float turn=.12*sin(uForestTime*1.9+position.x*4.+position.z*3.+phase);vec2 corner=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*tuft.xy*tuft.z*big;
   vec3 reach=right*corner.x+over*corner.y+swell*big;${ghost&&`reach*=${GHOST.near};`}
   vRound=normalize(stance*normal)+reach/(tuft.w*big)*.8;
   transformed=mix(transformed+reach*stance/(big*big),root,melt);${sink}
   vForest=forestPoint.xyz+reach;float above=aboveGround(forestPoint.xyz);
   vec4 baked=textureLod(uLight,lightAt(vForest.xz-uSun.xz/uSun.y*min(above,5.)),0.);float high=smoothstep(.4,3.5,above);
   vShine=mix(vec2(mix(baked.b,.9,high),mix(baked.g,1.,high)),vec2(.5,.92),roofed(forestPoint.xyz));${ghost&&'vVeil=veil;'}`).replace('#include <project_vertex>','#include <project_vertex>\nvViewDepth=-mvPosition.z;');
 },shader=>{
  shader.fragmentShader=`${ghost&&'varying float vVeil;'}uniform vec3 cameraLocal;varying vec3 vRound;varying vec2 vShine;varying float vViewDepth;${shared}${ROOFED}\n${shader.fragmentShader}`
   .replace('#include <color_fragment>','')
   .replace('#include <alphatest_fragment>',`
   vec2 texel=vMapUv*${size.toFixed(1)};float mip=max(0.,.5*log2(max(dot(dFdx(texel),dFdx(texel)),dot(dFdy(texel),dFdy(texel)))));diffuseColor.a*=1.+mip*.16;
   if(diffuseColor.a<alphaTest||${ghost||place.veils?'vViewDepth<.16':'smoothstep(1.6,2.4,vViewDepth)<grainAt(gl_FragCoord.xy)'})discard;${ghost==='depth'?GHOST.outline:''}`)
   .replace('#include <opaque_fragment>',`
   vec3 at=vForest*1.25;float dab=diffuseColor.r-.68,brush=sin(at.x*2.1+2.*sin(at.y*1.7+at.z))*sin(at.z*2.3+1.7*sin(at.x*1.3)+at.y*1.9);
   float facing=dot(normalize(vRound),uSun)*.5+.5,lit=(facing+.045*brush+.28*dab)*mix(.55,1.,vShine.x);
   vec3 leaf=mix(vec3(.03,.12,.04),vec3(.1,.27,.04),smoothstep(.12,.56,lit));leaf=mix(leaf,vec3(.3,.5,.06),smoothstep(.62,.84,lit));
   float behind=pow(max(0.,dot(normalize(vForest-cameraLocal),uSun)*.5+.5),4.);
   outgoingLight=leaf*vColor.rgb*2.*(.94+.5*dab)*mix(.62,1.,vShine.y)+vec3(.1,.14,.01)*behind*vShine.x;
   // Indoors the lamps take over from the night outside.
   float room=roofed(vForest);outgoingLight*=mix(vec3(1.),mix(vec3(.92,.86,.74),vec3(3.,1.95,.9),uForestNight),room);
   #include <opaque_fragment>${ghost&&'\ngl_FragColor.a=vVeil;'}`).replace('#include <fog_fragment>','vec3 plain=gl_FragColor.rgb;\n#include <fog_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,plain,room);');
 });painted.userData.holeScale=2.1;painted.userData.staysWhole=!!place.veils;return painted;};
 const leafy=(ghost='')=>{const foliage=wire(new T.MeshBasicMaterial({color:'#ffffff',map:leaves,alphaTest:.42,side:T.DoubleSide,vertexColors:true,...ghost&&GHOST[ghost]}),`leaves${ghost&&`-${ghost}`}`,shader=>{
  shader.vertexShader=`${MELT}${BRUSH}${ghost&&GHOST.vertex}attribute vec3 root;varying vec3 vLeafLight;varying float vGlow;${shared}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
   transformed=mix(transformed,root,melt);
   vec3 base=vec3(0.),leafNormal=normal;
   #ifdef USE_INSTANCING
   base=instanceMatrix[3].xyz;leafNormal=mat3(instanceMatrix)*leafNormal;
   #endif
   leafNormal=normalize(leafNormal);
   // Slow swell of the whole plant, quick flutter at the leaf's tip.
   vec3 spot=position;float sway=color.a,phase=base.x*.7+base.z*.5;
   vec2 gust=vec2(sin(uForestTime*.8+phase)+.5*sin(uForestTime*1.9+phase*1.7+spot.y),cos(uForestTime*.7+phase*1.3)+.4*sin(uForestTime*2.3+spot.x*2.));
   transformed.xz+=gust*sway*(.018+.012*min(spot.y,4.));
   transformed.y+=sway*sway*.022*sin(uForestTime*3.1+spot.x*5.+spot.z*4.+phase);
   vec4 forestPoint=vec4(transformed,1.);
   #ifdef USE_INSTANCING
   forestPoint=instanceMatrix*forestPoint;
   #endif
   #ifdef USE_INSTANCING
   {vec2 pushed=brushed(forestPoint.xyz,1.1);vec3 by=vec3(pushed.x,-.4*length(pushed),pushed.y)*sway*.3;mat3 stance=mat3(instanceMatrix);forestPoint.xyz+=by;transformed+=by*stance/dot(stance[0],stance[0]);}
   #endif
   vForest=forestPoint.xyz;
   float above=aboveGround(vForest);
   vec4 baked=textureLod(uLight,lightAt(vForest.xz-uSun.xz/uSun.y*min(above,5.)),0.);
   vec3 cave=caveLight(vForest);baked.bg=mix(baked.bg,cave.xy,cave.z);
   // The map holds the canopy's own shadow: up there, leaves see the sun.
   float high=smoothstep(2.2,7.,above),sun=mix(baked.b,.74,high),sky=mix(baked.g,1.,high*.9);
   float facing=dot(leafNormal,uSun);
   // Cool in the shade, warm in the sun, one soft step between them.
   vLeafLight=mix(vec3(.15,.25,.25),vec3(.4,.54,.48),leafNormal.y*.5+.5)*mix(.5-.42*cave.z,1.,sky)+vec3(1.16,1.04,.58)*smoothstep(-.1,1.,facing)*sun;
   vGlow=sun*(.35+.65*smoothstep(.4,-.8,facing));${ghost&&'vVeil=veil;'}`);
 },shader=>{
  shader.fragmentShader=`${ghost&&'varying float vVeil;'}varying vec3 vLeafLight;varying float vGlow;${shared}\n${shader.fragmentShader}`
   .replace('#include <color_fragment>','')
   .replace('#include <alphatest_fragment>',`
   // Smaller mipmaps thin the leaves out: give the lost cover back. And
   // leaves right in front of the lens melt away.
   vec2 texel=vMapUv*vec2(2048.,1024.);float mip=max(0.,.5*log2(max(dot(dFdx(texel),dFdx(texel)),dot(dFdy(texel),dFdy(texel)))));
   diffuseColor.a*=1.+mip*.28;
   float lens=${ghost||place.veils?'step(.16,vViewDepth)':'smoothstep(2.2,2.9,vViewDepth)'},grain=grainAt(gl_FragCoord.xy);
   if(diffuseColor.a<alphaTest||lens<grain)discard;${ghost==='depth'?GHOST.outline:''}`)
   .replace('#include <opaque_fragment>',`
   vec3 leaf=diffuseColor.rgb*vColor.rgb*2.;
   float behind=pow(max(0.,dot(normalize(vForest-cameraLocal),uSun)*.5+.5),3.);
   outgoingLight=leaf*vLeafLight+leaf*vec3(1.2,1.35,.35)*vGlow*behind*.9;
   #include <opaque_fragment>${ghost&&'\ngl_FragColor.a=vVeil;'}`);
  shader.fragmentShader=`uniform vec3 cameraLocal;varying float vViewDepth;\n${shader.fragmentShader}`;
  shader.vertexShader=`varying float vViewDepth;\n${shader.vertexShader}`.replace('#include <project_vertex>','#include <project_vertex>\nvViewDepth=-mvPosition.z;');
 });
 foliage.userData.holeScale=2.1;foliage.userData.staysWhole=!!place.veils;return foliage;},foliage=leafy();
 const clump=place.tufts?.(size);if(clump)owned.push(clump);const tufts=clump&&paintedTufts(clump);
 // Where plants thin out round the robot (leaf-veil.js) no window is cut in them.
 const ghosts=place.veils?{leaves:['depth','colour'].map(leafy),...clump&&{tufts:['depth','colour'].map(pass=>paintedTufts(clump,pass))}}:null;
 // To the GPU one tile a frame, where all of them at once would drop some.
 async function upload(renderer){
  const frame=()=>new Promise(done=>requestAnimationFrame(done));
  if(!shelved.held.sent){
   shelved.held.sent=true;
   for(const texture of [colour,bumps])for(let i=0;i<LAYERS.length;i++){
    texture.addLayerUpdate(i);texture.needsUpdate=true;renderer.initTexture(texture);await frame();
   }
   renderer.initTexture(leaves);await frame();
  }
  for(const texture of [light,height]){renderer.initTexture(texture);await frame();}
 }
 return {ground,solid,grass,leaves:foliage,tufts,ghosts,uniforms,shared,caustics:caustics(place),upload,dispose(){owned.forEach(texture=>texture.dispose());shelved.release();}};
}
