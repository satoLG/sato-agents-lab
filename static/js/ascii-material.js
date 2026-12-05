import * as T from '../vendor/three.module.min.js';

// Surfaces that light like any Lambert material, then print the result as
// text: the screen is split into character cells and each cell shows the
// glyph whose ink density matches the light that reached it. The geometry,
// depth, fog and the portal's clipping stay real 3D; only the last step of
// the fragment shader becomes ASCII, so the room is explorable.
const RAMP=' .,:;-=+*%#@';
const RAIN='ｱｲｳｴｵｶｷｸｹｺｻｼｽｾ0123456789';
const GLYPHS=RAMP+RAIN;

function glyphAtlas(){
 const w=24,h=36,canvas=document.createElement('canvas');canvas.width=w*GLYPHS.length;canvas.height=h;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 31px ui-monospace,"Cascadia Mono",Consolas,Menlo,monospace';
 [...GLYPHS].forEach((glyph,i)=>ctx.fillText(glyph,i*w+w/2,h/2+1));
 const map=new T.CanvasTexture(canvas);map.generateMipmaps=false;map.minFilter=map.magFilter=T.LinearFilter;return map;
}

const header=`
uniform sampler2D uGlyphs;uniform float uCell,uTime,uRain,uInkBoost;uniform vec3 uInk;
float asciiHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 asciiShade(vec3 light){
 vec2 size=vec2(uCell,uCell*1.55),cell=floor(gl_FragCoord.xy/size),f=fract(gl_FragCoord.xy/size);
 float lum=smoothstep(0.,.85,1.-exp(-dot(light,vec3(.299,.587,.114))*1.8)),index,bright;
 if(uRain>.5){
  // Code rain: columns of glyphs falling at their own pace, a bright head
  // and a fading tail, swapping characters as they fall.
  float speed=.5+asciiHash(vec2(cell.x,3.))*1.3,lane=step(.3,asciiHash(vec2(cell.x,floor(uTime*.15+asciiHash(vec2(cell.x,1.))*9.))));
  float head=fract(cell.y*.045+uTime*speed*.4+asciiHash(vec2(cell.x,9.)));
  bright=max(pow(head,5.)*lane,.05);
  index=${RAMP.length}.+floor(asciiHash(cell+floor(uTime*5.+asciiHash(cell)*3.))*${RAIN.length}.);
 }else{
  bright=lum;
  // A little static noise per cell keeps flat walls from printing one glyph.
  index=clamp(floor(lum*${RAMP.length}.+(asciiHash(cell)-.5)*.5),0.,${RAMP.length-1}.);
 }
 float ink=texture2D(uGlyphs,vec2((index+f.x)/${GLYPHS.length}.,f.y)).r;
 vec3 tone=mix(uInk*.6,mix(uInk,vec3(1.),.45),bright*bright)*uInkBoost;
 return tone*ink*(.45+bright*1.25)+uInk*.006;
}
`;

export function createAsciiKit(){
 const uniforms={uGlyphs:{value:glyphAtlas()},uCell:{value:8},uTime:{value:0}},cache=new Map();
 // One material per finish; materials share the atlas, cell size and clock.
 function material({color='#777',ink='#38f08a',emissive='#000',map=null,rain=false,boost=1}={}){
  const key=`${color}:${ink}:${emissive}:${map?.uuid||''}:${rain}:${boost}`;if(cache.has(key))return cache.get(key);
  const m=new T.MeshLambertMaterial({color,emissive,map});m.toneMapped=false;
  const own={uInk:{value:new T.Color(ink)},uRain:{value:rain?1:0},uInkBoost:{value:boost}};
  m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms,own);
   shader.fragmentShader=header+shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=asciiShade(outgoingLight);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey=()=>'ascii-v1';m.userData.ascii=own;cache.set(key,m);return m;
 }
 return {material,uniforms,
  // Cells are about ten CSS pixels wide whatever the buffer resolution.
  setPixelScale(scale){uniforms.uCell.value=Math.max(5,10*scale);},
  tick(time){uniforms.uTime.value=time;},
 };
}
