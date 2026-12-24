import * as T from '../vendor/three.module.min.js';
import {COVE,SEA,groundHeight} from './seaside-layout.js';
import {RIPPLES,noise} from './forest-water.js';
import {HAZE,MOON} from './seaside-sky.js';

// The sea, in the manner of the forest's creek (forest-water.js): a clear sheet
// over a bed that the ground's own shader draws wavering underneath, half
// real (depth, reflection, glints) and half drawn (soft crests that roll in,
// lace on the sand, collars around the rocks).
//
// Rings of triangles around the cove, small by the beach and huge at the
// horizon, where the far plane would cut them: the shader holds them inside.
export const HEART={x:COVE.x,z:COVE.z-6};
export function seaGeometry(rocks,{around=168,fine=52}={}){
 const radii=[0];for(let i=1;i<=fine;i++)radii.push(i*17/fine);let r=17;while(r<2600){r*=r<60?1.12:1.35;radii.push(r);}
 const positions=[],stones=[],indices=[],cells=new Map();
 for(const rock of rocks)for(const i of [-1,0,1])for(const j of [-1,0,1]){const key=`${Math.floor(rock.x/3)+i}:${Math.floor(rock.z/3)+j}`;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(rock);}
 for(const radius of radii)for(let k=0;k<around;k++){
  const a=k/around*Math.PI*2,x=HEART.x+Math.sin(a)*radius,z=HEART.z+Math.cos(a)*radius;
  let stone=9;if(radius<90)for(const rock of cells.get(`${Math.floor(x/3)}:${Math.floor(z/3)}`)||[])stone=Math.min(stone,Math.hypot(x-rock.x,z-rock.z)-rock.reach);
  positions.push(x,SEA,z);stones.push(stone);
 }
 for(let i=1;i<radii.length;i++)for(let k=0;k<around;k++){
  const a=(i-1)*around+k,b=(i-1)*around+(k+1)%around,c=i*around+k,d=i*around+(k+1)%around;if(i>1)indices.push(a,c,b);indices.push(b,c,d);
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('stone',new T.Float32BufferAttribute(stones,1));geometry.setIndex(indices);
 geometry.boundingSphere=new T.Sphere(new T.Vector3(HEART.x,SEA,HEART.z),3000);return geometry;
}
// Where a rock cuts the surface, and how wide it is there.
export const seaRocks=items=>items.filter(p=>p.kind.startsWith('rock')&&groundHeight(p.x,p.z)<SEA+.5).map(p=>{const up=(SEA-p.y)/(p.size*.72);return {x:p.x,z:p.z,reach:up>.95||up<-1?-9:p.size*.95*Math.sqrt(1-up*up)};}).filter(p=>p.reach>0);

const linear=hex=>{const c=new T.Color(hex);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;};
export function createSeaMaterial({uniforms,shared}){
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`attribute float stone;varying float vStone;${shared}\n${shader.vertexShader}`
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvForest=position;vStone=stone;transformed.y=waterLevel(position.xz);vForest.y=transformed.y;')
   // The horizon lies beyond the far plane: keep it just inside.
   .replace('#include <project_vertex>','#include <project_vertex>\ngl_Position.z=min(gl_Position.z,gl_Position.w*.99999);');
  shader.fragmentShader=`uniform vec3 cameraLocal,uFloating;uniform vec4 uRipples[${RIPPLES}];varying float vStone;${shared}${noise}
  float fbm(vec2 p){return wave(p)*.55+wave(p*2.1+4.7)*.3+wave(p*4.3-2.9)*.15;}
  ${shader.fragmentShader}`
   .replace('#include <color_fragment>',`
   float t=uForestTime,day=1.-uForestNight;vec2 p=vForest.xz,map=lightAt(p);
   vec3 toEye=cameraLocal-vForest;float away=length(toEye);vec3 eye=toEye/away;
   // How deep: from the ground's map, and open sea where the map ends.
   vec2 border=smoothstep(vec2(0.),vec2(.06),map)*smoothstep(vec2(1.),vec2(.94),map);float known=border.x*border.y;
   float depth=mix(4.,vForest.y-texture2D(uGround,clamp(map,0.,1.)).r,known);
   vec4 baked=mix(vec4(1.),texture2D(uLight,clamp(map,0.,1.)),known);float sun=mix(.4,1.,baked.r);
   // Small chop near the eye, long slow swells farther out.
   float near=smoothstep(46.,8.,away),e=.09;
   vec2 q=p*.62+vec2(t*.09,t*.13),s=p*.13-vec2(t*.028,-t*.045);
   float a=fbm(q),swell=fbm(s);
   vec2 tilt=vec2(fbm(q+vec2(e,0.))-a,fbm(q+vec2(0.,e))-a)*mix(.5,1.6,near)+vec2(fbm(s+vec2(e,0.))-swell,fbm(s+vec2(0.,e))-swell)*1.6;
   // What floats over the water stirs it (as in the creek).
   vec2 stir=vec2(0.);float line=0.;
   for(int i=0;i<${RIPPLES};i++){
    vec4 drop=uRipples[i];float age=t-drop.z;if(drop.w<=0.||age<0.||age>2.8)continue;
    vec2 from=p-drop.xy;float d=length(from)+.03*sin(atan(from.y,from.x)*6.+drop.z*9.);if(d>2.4)continue;
    float off=d-.18-age*.72,fade=drop.w*pow(1.-age/2.8,1.6);
    stir+=from/max(d,.05)*sin(off*15.)*exp(-off*off*22.)*fade;line=max(line,smoothstep(.05,.015,abs(off))*fade);
   }
   tilt+=stir*.5;vec3 n=normalize(vec3(tilt.x,1.,tilt.y)),mirror=reflect(-eye,n);
   float fresnel=.03+.97*pow(1.-max(0.,dot(eye,n)),5.);
   // Colours by depth, laid on in soft patches as with a wide brush.
   float deep=smoothstep(.1,1.5,depth+.5*(swell-.45)),abyss=smoothstep(1.4,5.,depth+2.6*(swell-.4))*smoothstep(14.,60.,away+20.*swell);
   vec3 body=mix(${linear('#63cfc4')},${linear('#1f9ab2')},deep);body=mix(body,${linear('#1270ab')},abyss);
   body=mix(body,body*1.22,smoothstep(.5,.72,a)*.55);body*=mix(.72,1.,sun);
   vec3 sky=mix(${linear('#d5edf0')},${linear('#6db4e2')},smoothstep(.02,.5,mirror.y));
   vec3 nightBody=mix(${linear('#1d4558')},${linear('#10264a')},max(deep,abyss)),nightSky=mix(${linear('#3d5285')},${linear('#16244f')},smoothstep(.0,.45,mirror.y));
   body=mix(nightBody,body,day);sky=mix(nightSky,sky,day);
   float clear=mix(.16,.9,smoothstep(.05,1.7,depth));
   vec3 colour=mix(body,sky,clamp(fresnel*.7,0.,.6));float alpha=mix(clear,1.,clamp(fresnel,0.,.85));alpha=max(alpha,smoothstep(18.,40.,away));
   // Crests: far out, short strokes of white that come and go; near the shore,
   // long rounded lines that roll in over the shallows and break into lace.
   float lace=wave(p*3.4+vec2(t*.13,-t*.1)),torn=wave(p*7.+3.);
   vec2 stroke=vec2(p.x*.2,p.y*.95+t*.16)+swell*3.;
   float crest=smoothstep(.79,.86,wave(stroke)+.12*torn-.085)*smoothstep(8.,22.,away)*smoothstep(1.,2.4,depth)*smoothstep(150.,50.,away)*.34;
   float run=depth*4.6+t*.42+2.1*fbm(p*.27),turnOf=fract(run),wavelet=smoothstep(.0,.1,turnOf)*smoothstep(.34,.1,turnOf);
   float roll=wavelet*smoothstep(1.25,.45,depth)*smoothstep(.04,.2,depth)*smoothstep(.38,.62,wave(p*.42+floor(run)*7.3));
   roll*=mix(1.,smoothstep(.32,.62,lace*.6+torn*.4),smoothstep(.05,.26,turnOf));
   // The edge on the sand: a bright line, and a net of foam left behind it.
   float edge=smoothstep(.085+.03*torn,.03,depth)*smoothstep(-.02,.012,depth);
   float net=smoothstep(.36,.5,abs(fract(lace*2.6+torn*.7)-.5)+.12)*smoothstep(.34,.08,depth)*.42;
   float collar=(1.-smoothstep(.0,.07,abs(vStone-.07-.06*torn+.03*sin(t*1.4+p.x*3.))-.03))*step(.28,torn)*step(vStone,1.);
   float foam=clamp(max(max(crest,roll*.92),max(max(edge*.9,net),max(collar*.8,line*.55))),0.,1.);
   vec3 white=mix(${linear('#5f77a8')},${linear('#fbfaf2')},day)*mix(.8,1.,sun);
   colour=mix(colour,white,foam);alpha=max(alpha,foam*.95);
   // Glints: the sun's by day, scattered; by night a path under the moon.
   vec2 bent=p+.35*vec2(sin(p.y*2.3+t*.7),sin(p.x*1.9-t*.5));
   float glint=wave(vec2(bent.x*1.1+t*.2,bent.y*3.1-t*.35))*wave(vec2(bent.x*2.3-t*.26,bent.y*5.7+t*.3)+9.);
   float sparkle=smoothstep(.6,.8,glint)*smoothstep(110.,20.,away)*smoothstep(5.,13.,away)*smoothstep(.25,.9,depth)*day*.45*(1.-foam);
   vec2 flatEye=normalize(-eye.xz),moon=normalize(vec2(${MOON.x.toFixed(4)},${MOON.z.toFixed(4)}));float path=pow(max(0.,dot(flatEye,moon)),90.)+.4*pow(max(0.,dot(flatEye,moon)),700.);
   float moonlit=smoothstep(.3,.62,glint+.16*path+.12*(1.-near))*path*smoothstep(4.,20.,away)*uForestNight;
   colour+=vec3(1.,.97,.86)*sparkle+vec3(.72,.76,.7)*moonlit;
   diffuseColor=vec4(colour,clamp(alpha+sparkle+moonlit,0.,1.)*smoothstep(-.03,.03,depth));`)
   // The far sea takes the haze of the sky, whatever the fog does to the land;
   // `exteriorBrightness` is the scenario's own (createExteriorFade).
   .replace('#include <fog_fragment>',`gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(${srgb(HAZE.night)},${srgb(HAZE.day)},day)*exteriorBrightness,smoothstep(70.,900.,away)*.94);`);
 };
 material.customProgramCacheKey=()=>'seaside-sea-v1';return material;
}
// Colours as they reach the screen: the haze is mixed in after everything else.
const srgb=hex=>`vec3(${[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(4)).join(',')})`;
