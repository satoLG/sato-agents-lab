import * as T from '../vendor/three.module.min.js';
import {COVE,SEA} from './seaside-layout.js';
import {HAZE,MOON} from './seaside-sky.js';
import {rockFoam} from './waterline.js';
import {skin} from './seaside-foam.js';
import {GRAIN,STIR} from './sea-stir.js';
import {BED,CHOP_GLSL} from './sea-light.js';
import {FAR,THROUGH} from './sea-air.js';

// The sea, in the manner of the forest's creek (forest-water.js): a clear sheet
// over a bed that the ground's own shader draws wavering underneath, half
// real (depth, reflection, glints) and half drawn (soft crests that roll in,
// lace on the sand, collars around the rocks).
//
// Rings of triangles, small in the middle and huge at the horizon, where the far
// plane would cut them: the shader holds them inside. The middle goes along with
// the robot (`uSeaAt`), so that what it does to the water is there in full.
export const HEART={x:COVE.x,z:COVE.z-6};
export function seaGeometry({around=168,fine=52}={}){
 const radii=[0];for(let i=1;i<=fine;i++)radii.push(17*(i/fine)**1.45);let r=17;while(r<2600){r*=r<60?1.12:1.35;radii.push(r);}
 const positions=[],indices=[];
 for(const radius of radii)for(let k=0;k<around;k++){
  const a=k/around*Math.PI*2;positions.push(Math.sin(a)*radius,SEA,Math.cos(a)*radius);
 }
 for(let i=1;i<radii.length;i++)for(let k=0;k<around;k++){
  const a=(i-1)*around+k,b=(i-1)*around+(k+1)%around,c=i*around+k,d=i*around+(k+1)%around;if(i>1)indices.push(a,c,b);indices.push(b,c,d);
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(indices);
 geometry.boundingSphere=new T.Sphere(new T.Vector3(HEART.x,SEA,HEART.z),3200);return geometry;
}
// How far the water swells, up and down (SEA_LEVEL_GLSL).
export const SWELL=.085;

const linear=hex=>{const c=new T.Color(hex);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;};
export function createSeaMaterial({uniforms,shared},line,waves,{uGrain,uDrift}){
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms,waves,{uWaterline:{value:line.map},uGrain,uDrift});
  shader.vertexShader=`uniform vec2 uSeaAt;${shared}${STIR}\n${shader.vertexShader}`
   .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.xz+=uSeaAt;transformed.y=waterLevel(transformed.xz)+stirred(transformed.xz).r;vForest=transformed;')
   // The horizon lies beyond the far plane: keep it just inside.
   .replace('#include <project_vertex>','#include <project_vertex>\ngl_Position.z=min(gl_Position.z,gl_Position.w*.99999);');
  shader.fragmentShader=`uniform vec3 cameraLocal;${shared}${STIR}${CHOP_GLSL}${BED}${GRAIN}float hash(vec2 i){return texelFetch(uGrain,ivec2(i)&255,0).r;}${skin}${line.glsl}${rockFoam}
  ${shader.fragmentShader}`
   .replace('#include <color_fragment>',`
   float t=uForestTime,day=1.-uForestNight;vec2 p=vForest.xz,map=lightAt(p);
   vec3 toEye=cameraLocal-vForest;float away=length(toEye);vec3 eye=toEye/away;
   // How deep: from the ground's map, and a coarser one where that ends.
   vec2 border=smoothstep(vec2(0.),vec2(.06),map)*smoothstep(vec2(1.),vec2(.94),map);float known=border.x*border.y;
   float depth=mix(max(.9,vForest.y-bedFar(p)),vForest.y-texture2D(uGround,clamp(map,0.,1.)).r,known);
   vec4 baked=mix(vec4(1.),texture2D(uLight,clamp(map,0.,1.)),known);float sun=mix(.4,1.,baked.r);
   // Small chop near the eye, long slow swells farther out.
   float near=smoothstep(46.,8.,away);
   vec2 q=p*.62+vec2(t*.09,t*.13),s=p*.13-vec2(t*.028,-t*.045);
   vec3 chops=drift(q),broad=drift(s);float a=chops.r,swell=broad.r;
   // Near by, the very waves that gather the light on the bed (sea-light.js).
   vec2 rise=vec2(0.);vec3 turn;if(near>0.)chop(p,away*.012/max(.12,abs(eye.y)),rise,turn);
   vec2 tilt=chops.gb*.045+rise*near+broad.gb*.144;
   // What the robot does to it (sea-stir.js): waves, and foam that is a whole
   // skin at first and thins out to nothing, hole by hole, as that of the wake.
   vec4 stir=stirred(p);vec2 heave=stir.gb;float froth=0.;
   if(stir.a>.01){float left=clamp(stir.a*1.25,0.,1.);froth=skin(p,1.-left)*smoothstep(0.,.45,stir.a)*smoothstep(.02,.3,stir.a+.5*(wave(p*1.5+21.)-.35));}
   tilt-=heave*1.15;vec3 n=normalize(vec3(tilt.x,1.,tilt.y)),mirror=reflect(-eye,n);
   float fresnel=.03+.97*pow(1.-max(0.,dot(eye,n)),5.);
   // Colours by depth, laid on in soft patches as with a wide brush.
   float deep=smoothstep(.1,1.5,depth+.5*(swell-.45)),abyss=smoothstep(1.4,5.,depth+2.6*(swell-.4))*smoothstep(14.,60.,away+20.*swell);
   vec3 body=mix(${linear('#63cfc4')},${linear('#1f9ab2')},deep);body=mix(body,${linear('#1270ab')},abyss);
   body=mix(body,body*1.22,smoothstep(.5,.72,a)*.55);body*=mix(.72,1.,sun);
   vec3 sky=mix(${linear('#d5edf0')},${linear('#6db4e2')},smoothstep(.02,.5,mirror.y));
   vec3 nightBody=mix(${linear('#1d4558')},${linear('#10264a')},max(deep,abyss)),nightSky=mix(${linear('#3d5285')},${linear('#16244f')},smoothstep(.0,.45,mirror.y));
   body=mix(nightBody,body,day);sky=mix(nightSky,sky,day);
   // Close by one always sees what is down there; the water closes over it little
   // by little with distance.
   float clear=mix(.14,.55,smoothstep(.05,3.5,depth));clear+=(1.-clear)*smoothstep(${(THROUGH*.14).toFixed(1)},${(THROUGH-1).toFixed(1)},away);
   // Nor does one see farther than the bed is there to be seen (home-seaside.js).
   clear+=(1.-clear)*smoothstep(${(FAR*.6).toFixed(1)},${(FAR-2).toFixed(1)},away+depth/max(.02,eye.y));
   // A raised face lets the light through, a hollow is darker.
   body*=1.+clamp(dot(heave,-eye.xz)*.55,-.3,.5);
   vec3 colour=mix(body,sky,clamp(fresnel*.7,0.,.6));float alpha=mix(clear,1.,clamp(fresnel,0.,.85));
   // Crests: far out, short strokes of white that come and go; near the shore,
   // long rounded lines that roll in over the shallows and break into lace.
   float lace=wave(p*3.4+vec2(t*.13,-t*.1)),torn=wave(p*7.+3.);
   // Each is a sliver along a bent line, never the shape of a cell of the noise.
   vec2 stroke=vec2(p.x*.3,p.y*.8+t*.16)+vec2(.8*a,1.1*swell);
   float row=fract(stroke.y),thin=smoothstep(.11,.0,abs(row-.5)),cell=wave(vec2(stroke.x*1.6,floor(stroke.y)*5.7)+.35*torn);
   float crest=thin*smoothstep(.66,.82,cell)*smoothstep(8.,22.,away)*smoothstep(1.,2.4,depth)*smoothstep(120.,40.,away)*.4;
   float run=depth*4.6+t*.42+2.1*drift(p*.27).r,turnOf=fract(run),wavelet=smoothstep(.0,.1,turnOf)*smoothstep(.34,.1,turnOf);
   float roll=wavelet*smoothstep(1.25,.45,depth)*smoothstep(.04,.2,depth)*smoothstep(.38,.62,wave(p*.42+floor(run)*7.3));
   roll*=mix(1.,smoothstep(.32,.62,lace*.6+torn*.4),smoothstep(.05,.26,turnOf));
   // The edge on the sand: a bright line, and a net of foam left behind it.
   float edge=smoothstep(.085+.03*torn,.03,depth)*smoothstep(-.02,.012,depth);
   float net=smoothstep(.36,.5,abs(fract(lace*2.6+torn*.7)-.5)+.12)*smoothstep(.34,.08,depth)*.42;
   float collar=rockFoam(.55*rockEdge(p,(vForest.y-(${(SEA-SWELL).toFixed(3)}))/${(SWELL*2).toFixed(3)}),p,t,torn,lace);
   float foam=clamp(max(max(max(crest,roll*.92),max(max(edge*.9,net),collar*.9)),froth*.96),0.,1.);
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
 material.customProgramCacheKey=()=>'seaside-sea-v6';return material;
}
// Colours as they reach the screen: the haze is mixed in after everything else.
const srgb=hex=>`vec3(${[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(4)).join(',')})`;
