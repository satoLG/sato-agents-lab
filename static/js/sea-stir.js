import * as T from '../vendor/three.module.min.js';
import {inSlices} from './in-slices.js';

// What moves the sea about the robot, worked out once a frame in one small
// picture: how far the water is pushed up or down (r), which way that slopes
// (g, b), and how much foam lies on it (a). Whoever needs it reads a texel
// (`stirred`), where each pixel of the sea used to go through every splash and
// ring again, several times over. So waves cost the same whether there is one
// or a dozen, and next to nothing when the water is calm.
//
// The picture is fine in the middle, where the robot is, and coarse at its
// edges, as the one of sea-light.js.
const {min,max,floor}=Math;
export const SPLASHES=16,AROUND=24,NEARBY=9;
const n=v=>Number.isInteger(v)?`${v}.`:String(v);

// How long a splash of this strength lasts: a small one goes sooner.
export const lifeOf=strength=>1.9+3.3*min(1,strength*1.3);
export const STIR=`
#ifndef STIR
#define STIR
uniform sampler2D uStir;uniform vec3 uStirAt;
vec4 stirred(vec2 p){
 vec2 q=p-uStirAt.xy,far=abs(q);if(uStirAt.z<.5||max(far.x,far.y)>${n(AROUND)})return vec4(0.);
 return textureLod(uStir,q/(far+${n(NEARBY)})*${n((AROUND+NEARBY)/AROUND)}*.5+.5,0.)*smoothstep(${n(AROUND)},${n(AROUND-4)},max(far.x,far.y));
}
#endif
`;

// Which splashes are going on. A new one takes a free place or, when there is
// none, that of the one with the least left to show: the foam of a dive is never
// cut short by the small waves that come after it.
export function createSplashes(slots){
 const left=(s,now)=>{const life=lifeOf(s.w);return s.w*max(0,1-(now-s.z)/life);};
 let live=0;
 return {get live(){return live;},
  add(x,z,strength,now){
   let at=live;if(live<slots.length)live++;else{at=0;for(let i=1;i<live;i++)if(left(slots[i],now)<left(slots[at],now))at=i;}
   slots[at].set(x,z,now,strength);return at;
  },
  // Those that are over make room, and the rest stays packed at the front.
  settle(now){for(let i=live-1;i>=0;i--)if(now<slots[i].z||now-slots[i].z>=lifeOf(slots[i].w)){live--;const over=slots[i];slots[i]=slots[live];slots[live]=over;}return live;},
 };
}

const SHEET='void main(){gl_Position=vec4(position.xy,0.,1.);}';
// `splash`: [x, z, when, strength] of each; `boat`: where the robot floats, its
// heading and how much of a boat it is; `ripples`: the rings it leaves.
export function createStir({uniforms},{splash,boat,live},ripples,{small=false,software=false}={}){
 const size=software?128:small?288:512,target=new T.WebGLRenderTarget(size,size,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 const uStir={value:target.texture},uStirAt={value:new T.Vector3()};
 const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,fog:false,blending:T.NoBlending,uniforms:{uForestTime:uniforms.uForestTime,uRipples:uniforms.uRipples,uSplash:splash,uBoat:boat,uLive:live,uStirAt},vertexShader:SHEET,fragmentShader:`
  uniform float uForestTime;uniform vec4 uSplash[${SPLASHES}],uBoat,uRipples[${ripples}];uniform vec3 uStirAt;uniform int uLive;
  float h=0.,foam=0.;vec2 slope=vec2(0.);
  void heap(vec2 q,vec2 at,vec2 tight,float high){vec2 d=q-at;float e=high*exp(-dot(d*d,tight));h+=e;slope-=2.*d*tight*e;}
  void main(){
   vec2 u=gl_FragCoord.xy/${n(size)}*2.-1.,v=abs(u)*${n(AROUND/(AROUND+NEARBY))},p=uStirAt.xy+sign(u)*${n(NEARBY)}*v/(1.-v);
   // The boat: water heaped up at its bow, pressed down under it.
   if(uBoat.w>.01){vec2 d=p-uBoat.xy;if(dot(d,d)<12.){float c=cos(uBoat.z),s=sin(uBoat.z);vec2 q=vec2(d.x*c-d.y*s,d.x*s+d.y*c);
    heap(q,vec2(0.,.62),vec2(5.5),uBoat.w*.15);heap(q,vec2(0.),vec2(4.95,2.2),-uBoat.w*.13);heap(q,vec2(0.,-1.1),vec2(3.),uBoat.w*.06*sin(uForestTime*17.));slope=vec2(slope.x*c+slope.y*s,slope.y*c-slope.x*s);}}
   // Each splash: a hollow that closes and throws a hump up, and rings that leave it.
   for(int i=0;i<${SPLASHES};i++){
    if(i>=uLive)break;vec4 s=uSplash[i];float age=uForestTime-s.z,life=1.9+3.3*min(1.,s.w*1.3);if(age<0.||age>=life)continue;
    vec2 d=p-s.xy;float r=length(d);if(r>13.)continue;
    float left=1.-age/life,front=.2+age*2.1,off=r-front,rest=smoothstep(0.,.2,left);
    float ring=rest*s.w*.24*exp(-age*1.05)/(1.+.3*front)*exp(-off*off*.8),c=cos(off*3.6),k=2.6/max(s.w,.5),hump=rest*s.w*exp(-r*r*k)*(.34*sin(age*6.5)*exp(-age*2.3)-.3*exp(-age*6.));
    h+=ring*c+hump;slope+=d/max(r,.01)*(ring*(-3.6*sin(off*3.6)-1.6*off*c)-2.*r*k*hump);
    // Its foam: a patch that spreads where it went in, a crest that runs out, and
    // the lace that crest leaves behind. All of it thins out to nothing.
    float wide=(.5+.62*sqrt(age))*sqrt(s.w)*1.15,pool=smoothstep(wide,wide*.3,r);
    float crest=smoothstep(.55,0.,abs(off+.1))*exp(-age*.55),lace=.62*smoothstep(.2,-.5,off)*smoothstep(-2.6-.6*age,-.3,off);
    foam=max(foam,min(1.,s.w*1.45)*max(pool*pow(left,.8),max(crest,lace)*pow(left,.65)*smoothstep(0.,.25,age)));
   }
   // The rings it sends out as it floats.
   for(int i=0;i<${ripples};i++){
    vec4 s=uRipples[i];float age=uForestTime-s.z;if(s.w<=0.||age<0.||age>2.8)continue;vec2 d=p-s.xy;float r=length(d);if(r>2.8)continue;
    float off=r-.18-age*.72,fade=s.w*pow(1.-age/2.8,1.6);slope-=d/max(r,.05)*sin(off*13.)*exp(-off*off*17.)*.26*fade;h-=.012*cos(off*13.)*exp(-off*off*17.)*fade;
    foam=max(foam,.3*smoothstep(.13,.02,abs(off))*fade);
   }
   gl_FragColor=vec4(h,slope,foam);
  }`});
 const sheet=new T.Mesh(new T.PlaneGeometry(2,2),material),stage=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1);sheet.frustumCulled=false;stage.add(sheet);stage.matrixWorldAutoUpdate=false;
 let able=null;
 return {uniforms:{uStir,uStirAt},
  draw(renderer){
   able??=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
   const now=uniforms.uForestTime.value,busy=live.value>0||boat.value.w>.01||uniforms.uRipples.value.some(s=>s.w>0&&now>=s.z&&now-s.z<2.8);
   uStirAt.value.set(Math.round(boat.value.x*4)/4,Math.round(boat.value.y*4)/4,able&&busy?1:0);if(!uStirAt.value.z)return;
   const before=renderer.getRenderTarget(),auto=renderer.autoClear;renderer.autoClear=false;renderer.setRenderTarget(target);renderer.render(stage,eye);renderer.setRenderTarget(before);renderer.autoClear=auto;
  },
  dispose(){target.dispose();material.dispose();sheet.geometry.dispose();}};
}

// Noise, made once. `uGrain` holds one random value a cell, and the sampler
// blends them (`wave`). `uDrift` is three sizes of that added up, with its slope,
// so that soft swells and their light are a single read.
export const DRIFT=32;
export const GRAIN=`uniform sampler2D uGrain,uDrift;
float wave(vec2 p){vec2 i=floor(p),f=p-i;return textureLod(uGrain,(i+f*f*(3.-2.*f)+.5)/256.,0.).r;}
// Value, and how it changes along x and z.
vec3 drift(vec2 p){vec3 v=texture2D(uDrift,p/${n(DRIFT)}).rgb;return vec3(v.r,(v.gb-.5)*6.);}
`;
export async function createGrain({small=false}={}){
 let seed=4242;const next=()=>{seed=seed*16807%2147483647;return seed/2147483647;},grid=new Uint8Array(256*256);for(let i=0;i<grid.length;i++)grid[i]=floor(next()*256);
 const wrap=(data,size,format)=>{const map=new T.DataTexture(data,size,size,format);map.wrapS=map.wrapT=T.RepeatWrapping;map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;return map;};
 const size=small?256:512,sum=new Float32Array(size*size),data=new Uint8Array(size*size*4);
 await inSlices(function*(){
  for(let j=0;j<size;j++){
   for(const [each,much,from] of [[1,.55,0],[2,.3,71],[4,.15,139]]){
    const cells=DRIFT*each,y=j/size*cells,v=floor(y),g=y-v,sy=g*g*(3-2*g),a=(v+from)%256*256,b=((v+1)%cells+from)%256*256;
    for(let i=0;i<size;i++){const x=i/size*cells,u=floor(x),f=x-u,sx=f*f*(3-2*f),c=(u+from)%256,d=((u+1)%cells+from)%256;sum[j*size+i]+=much/255*((grid[a+c]*(1-sx)+grid[a+d]*sx)*(1-sy)+(grid[b+c]*(1-sx)+grid[b+d]*sx)*sy);}
   }
   if(j%24===0)yield;
  }
  const step=2*DRIFT/size,byte=v=>min(255,max(0,Math.round(v*255)));
  for(let j=0;j<size;j++){
   for(let i=0;i<size;i++){const at=j*size+i,row=j*size,x=sum[row+(i+1)%size]-sum[row+(i+size-1)%size],z=sum[(j+1)%size*size+i]-sum[(j+size-1)%size*size+i];data.set([byte(sum[at]),byte(x/step/6+.5),byte(z/step/6+.5),255],at*4);}
   if(j%24===0)yield;
  }
 }());
 const uGrain={value:wrap(grid,256,T.RedFormat)},uDrift={value:wrap(data,size,T.RGBAFormat)};uDrift.value.generateMipmaps=true;uDrift.value.minFilter=T.LinearMipmapLinearFilter;uDrift.value.anisotropy=small?2:4;uDrift.value.needsUpdate=true;
 return {uGrain,uDrift,dispose(){uGrain.value.dispose();uDrift.value.dispose();}};
}
