import * as T from '../vendor/three.module.min.js';

// Surfaces that light like any Lambert material and, when the ASCII art
// setting is on, print the result as text: the screen is split into character
// cells and each cell shows the glyph whose ink density matches the light that
// reached it, printed in the surface's own colour. The geometry, depth, fog and the portal's clipping stay real 3D;
// only the last step of the fragment shader changes, so the room is
// explorable either way.
//
// Switching is a wave across the screen: the glyph cells grow while a front
// sweeps out from the middle of the view. Turning the art off, the cells
// break up from the centre outwards and the plain room shows through; turning
// it on, the cells appear from the centre and spread to the edges, shrinking
// back to their usual size as they settle. Cells at the front flare.
const RAMP=' .,:;-=+*%#@';
const RAIN='ｱｲｳｴｵｶｷｸｹｺｻｼｽｾ0123456789';
const GLYPHS=RAMP+RAIN;
// Seconds for a full switch; the scenario's own exposure (see home-scene.js).
const DURATION=1.4,EXPOSURE=1.2;

function glyphAtlas(){
 const w=24,h=36,canvas=document.createElement('canvas');canvas.width=w*GLYPHS.length;canvas.height=h;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 31px ui-monospace,"Cascadia Mono",Consolas,Menlo,monospace';
 [...GLYPHS].forEach((glyph,i)=>ctx.fillText(glyph,i*w+w/2,h/2+1));
 const map=new T.CanvasTexture(canvas);map.generateMipmaps=false;map.minFilter=map.magFilter=T.LinearFilter;return map;
}

const header=`
uniform sampler2D uGlyphs;uniform float uCell,uTime,uRain,uInkBoost,uAscii,uLeaving,uTone,uFilmic;uniform vec2 uView;
float asciiHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
// These materials skip the renderer's tone mapping (the glyph colours are
// final), so the plain look applies the same ACES filmic curve itself.
vec3 asciiFilmic(vec3 color){
 const mat3 inputMat=mat3(vec3(.59719,.07600,.02840),vec3(.35458,.90834,.13383),vec3(.04823,.01566,.83777));
 const mat3 outputMat=mat3(vec3(1.60475,-.10208,-.00327),vec3(-.53108,1.10813,-.07276),vec3(-.07367,-.00605,1.07602));
 color=inputMat*(color*${EXPOSURE.toFixed(2)}/.6);
 color=(color*(color+.0245786)-.000090537)/(color*(.983729*color+.4329510)+.238081);
 return clamp(outputMat*color,0.,1.);
}
vec3 asciiShade(vec3 light){
 vec3 plain=uFilmic>.5?asciiFilmic(light):light;
 if(uAscii<.001)return plain;
 // Cells grow in steps while the art is switching, and settle at uCell.
 float grow=1.+floor((1.-uAscii)*6.)*.75;
 vec2 size=vec2(uCell,uCell*1.55)*grow,cell=floor(gl_FragCoord.xy/size),f=fract(gl_FragCoord.xy/size);
 vec2 middle=(cell+.5)*size/uView-.5;
 float reach=clamp(length(middle*vec2(uView.x/uView.y,1.))/.95,0.,1.);
 float key=mix(reach,1.-reach,uLeaving)*.72+asciiHash(cell+17.)*.28;
 if(key>uAscii)return plain;
 float flare=1.-smoothstep(0.,.12,uAscii-key);
 float lum=smoothstep(0.,.85,1.-exp(-dot(light,vec3(.299,.587,.114))*uTone*1.8)),index,bright;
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
 // At the front even dark cells print a dense glyph, so the wave reads.
 index=mix(index,max(index,${RAMP.length-4}.+floor(asciiHash(cell+5.)*4.)),step(.35,flare)*(1.-uRain));
 float ink=texture2D(uGlyphs,vec2((index+f.x)/${GLYPHS.length}.,f.y)).r;
 // The text keeps the scene's own colours: each glyph is printed in the
 // colour the surface has at that spot, a little brighter so thin strokes read.
 vec3 inkColor=plain,text;
 if(uRain>.5){
  // Code rain takes the sky's hue, lit at each falling head.
  vec3 chroma=plain/max(max(plain.r,max(plain.g,plain.b)),1e-4);
  inkColor=mix(chroma*.55,mix(chroma,vec3(1.),.5),bright*bright);
  text=inkColor*ink*uInkBoost*(.45+bright*1.25);
 }else text=inkColor*ink*uInkBoost*1.6;
 return text*(1.+flare*1.6)+inkColor*flare*.07;
}
`;

// Optional, so modules that import this one load outside a browser (tests).
const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const ease=p=>p*p*(3-2*p);

export function createAsciiKit({ascii=false}={}){
 const uniforms={uGlyphs:{value:glyphAtlas()},uCell:{value:8},uTime:{value:0},uAscii:{value:ascii?1:0},uLeaving:{value:0},uView:{value:new T.Vector2(1,1)}},cache=new Map();
 let shift=null;
 // One material per finish; materials share the atlas, cell size, clock and
 // switch. Glyphs take the surface's own colour; `print` is the colour whose
 // brightness sets the glyph density, when that differs from its plain colour;
 // `tone` scales the light the glyphs read directly, for finishes lit mostly
 // by their own glow.
 function material({color='#777',print=null,tone=null,emissive='#000',map=null,emissiveMap=null,rain=false,boost=1,flat=false}={}){
  const key=`${color}:${print}:${tone}:${emissive}:${map?.uuid||''}:${emissiveMap?.uuid||''}:${rain}:${boost}:${flat}`;if(cache.has(key))return cache.get(key);
  const m=new T.MeshLambertMaterial({color,emissive,map,emissiveMap,flatShading:flat});m.toneMapped=false;
  const luminance=c=>{const v=new T.Color(c);return v.r*.299+v.g*.587+v.b*.114;};
  const scale=tone??(print?luminance(print)/Math.max(.002,luminance(color)):1);
  const own={uRain:{value:rain?1:0},uInkBoost:{value:boost},uTone:{value:scale},uFilmic:{value:1}};
  m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms,own);
   shader.fragmentShader=header+shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=asciiShade(outgoingLight);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey=()=>'ascii-v3';m.userData.ascii=own;cache.set(key,m);return m;
 }
 return {material,uniforms,
  get ascii(){return shift?shift.to===1:uniforms.uAscii.value>.5;},
  // How far the art has taken over (0 plain, 1 text), for the scene's fog.
  get level(){return uniforms.uAscii.value;},
  // Cells are about ten CSS pixels wide whatever the buffer resolution; the
  // wave needs the buffer size to find the middle of the view.
  setPixelScale(scale,width,height){uniforms.uCell.value=Math.max(5,10*scale);if(width&&height)uniforms.uView.value.set(width,height);},
  // Turns the art on or off; animated unless `instant` or reduced motion.
  setAscii(on,{instant=false}={}){
   const to=on?1:0,from=uniforms.uAscii.value;
   if(instant||reducedMotion?.matches||from===to){uniforms.uAscii.value=to;shift=null;return;}
   uniforms.uLeaving.value=on?0:1;
   shift={from,to,at:performance.now(),duration:DURATION*1000*Math.abs(to-from)};
  },
  tick(time){
   uniforms.uTime.value=time;
   if(!shift)return;
   const p=Math.min(1,(performance.now()-shift.at)/shift.duration);
   uniforms.uAscii.value=shift.from+(shift.to-shift.from)*ease(p);
   if(p>=1){uniforms.uAscii.value=shift.to;shift=null;}
  },
 };
}

// Prints a scenario built from ordinary three.js materials (the lab, the
// forest) with a kit's art: every material under `root` is swapped for a
// copy whose last fragment step goes through the same ASCII shading, after
// whatever its own onBeforeCompile does. Copies, so finishes shared with the
// companion never change. These materials keep the renderer's tone mapping,
// so the plain look is untouched. `rain` prints code rain instead (skies).
export function asciify(root,kit,{tone=1,boost=1.15,rain=false}={}){
 const copies=new Map();
 const swap=source=>{
  if(source.userData?.ascii||source.isShaderMaterial)return source;
  if(!copies.has(source)){
   const m=source.clone(),key=source.customProgramCacheKey(),compile=source.onBeforeCompile;
   const own={uRain:{value:rain?1:0},uInkBoost:{value:boost},uTone:{value:tone},uFilmic:{value:0}};
   m.onBeforeCompile=(shader,renderer)=>{
    compile.call(m,shader,renderer);
    if(!shader.fragmentShader.includes('#include <opaque_fragment>'))return;
    Object.assign(shader.uniforms,kit.uniforms,own);
    shader.fragmentShader=header+shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=asciiShade(outgoingLight);\n#include <opaque_fragment>');
   };
   m.customProgramCacheKey=()=>key+'-ascii-v3';m.userData.ascii=own;copies.set(source,m);
  }
  return copies.get(source);
 };
 root.traverse(o=>{if(o.material)o.material=Array.isArray(o.material)?o.material.map(swap):swap(o.material);});
}
