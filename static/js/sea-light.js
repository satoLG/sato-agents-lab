import * as T from '../vendor/three.module.min.js';
import {SEA,SEA_LEVEL_GLSL,SUN,groundHeight} from './seaside-layout.js';
import {WAVES} from './seaside-foam.js';

// The sun on the sea bed. Every wave is a lens: this follows the light through
// the surface that is really there (the chop below, the rings of a splash, the
// hollow under the robot) down to the height of the ground under it, and adds up
// what arrives. Lines show where waves focus, slide as they pass, sharpen or
// blur with the depth and bend over the slopes, since nothing here is a pattern.
//
// A grid lies on the surface round the camera. Each of its points is sent where
// its light lands, and drawn there as bright as its patch was squeezed; where
// sheets of light fold over each other they add up. The result is a small
// picture (`uGathered`) that whatever is under water reads (GATHERED).
const {PI,sin,cos,hypot,sqrt,min,max,abs,exp}=Math;

// The chop: [kx, kz, pace, start, steepness, length], from long to short. They
// come in with the wind, towards the beach, the short ones from all over.
export const CHOP=Array.from({length:15},(_,i)=>{
 const long=6.4*.825**i,k=2*PI/long,spread=.4+1.15*i/14,way=.28+spread*2*(((i+1)*.61803)%1-.5)*1.25;
 return [k*sin(way),k*cos(way),-.62*sqrt(9.8*k),(i*2.399)%(2*PI),.064-.016*i/14+.02*sin(i*1.7),long];
});
const n=(v,d=4)=>{const s=v.toFixed(d);return s.includes('.')?s:`${s}.`;};
// `cell`: how coarse whatever asks is, in metres; waves too short for it are left out.
export const CHOP_GLSL=`
float gusts(vec2 p){return .78+.42*sin(p.x*.19+1.3*sin(p.y*.13+uForestTime*.05)+uForestTime*.09)*sin(p.y*.23-p.x*.07-uForestTime*.07);}
// Its slope, and how that slope turns (xx, zz, xz).
void chop(vec2 p,float cell,out vec2 slope,out vec3 turn){
 slope=vec2(0.);turn=vec3(0.);float a,c,s,t=uForestTime;
 ${CHOP.map(([kx,kz,pace,start,steep,long])=>{const k=hypot(kx,kz);return `c=${n(steep)}*smoothstep(2.2,5.,${n(long)}/cell);if(c>0.){a=${n(kx)}*p.x+${n(kz)}*p.y+${n(pace)}*t+${n(start)};s=sin(a)*c;c*=cos(a);slope+=c*vec2(${n(kx/k)},${n(kz/k)});turn-=s*vec3(${n(kx*kx/k)},${n(kz*kz/k)},${n(kx*kz/k)});}`;}).join('\n ')}
 float g=gusts(p);slope*=g;turn*=g;
}`;
// The same on this side, for whoever wants to check it.
export const chopSlope=(x,z,t)=>{let a=0,b=0;for(const [kx,kz,pace,start,steep] of CHOP){const k=hypot(kx,kz),c=steep*cos(kx*x+kz*z+pace*t+start);a+=c*kx/k;b+=c*kz/k;}return [a,b];};

// Snell: how far to the side light goes for each metre down, through water that
// slopes by (sx, sz).
const sunny=new T.Vector3(...SUN).normalize(),AIR=1/1.333;
export function bent(sx,sz){
 const l=hypot(sx,1,sz),nx=-sx/l,ny=1/l,nz=-sz/l,c=nx*sunny.x+ny*sunny.y+nz*sunny.z,k=AIR*c-sqrt(1-AIR*AIR*(1-c*c)),y=-AIR*sunny.y+k*ny;
 return [(-AIR*sunny.x+k*nx)/-y,(-AIR*sunny.z+k*nz)/-y];
}
// Through flat water, back up towards the sun; and how much a slope moves it.
export const UPWARDS=bent(0,0).map(v=>-v);
const E=.02,alongX=[bent(E,0),bent(-E,0)],alongZ=[bent(0,E),bent(0,-E)];
export const LENS=[0,1].map(i=>[(alongX[0][i]-alongX[1][i])/(2*E),(alongZ[0][i]-alongZ[1][i])/(2*E)]);

// The picture is fine in the middle and coarse at its edges, NEAR metres away
// half as fine: from `REACH` metres around to -1…1, and back.
export const REACH=52,NEAR=9,CLOSE=4.5;
export const inward=x=>x/(abs(x)+NEAR)*(REACH+NEAR)/REACH,outward=u=>{const v=abs(u)*REACH/(REACH+NEAR);return Math.sign(u)*NEAR*v/(1-v);};
const AREA={minX:-190,minZ:-190,width:380,depth:180,cell:1.9};

// Who is under water and lit: `at`, its depth. Around 1 the light is even, less
// between the lines, several times that on them.
export const GATHER_UV=`uniform sampler2D uGathered;uniform vec3 uGatherAt;
const vec2 upwards=vec2(${n(UPWARDS[0],5)},${n(UPWARDS[1],5)});
vec2 gatherUv(vec2 q){q-=uGatherAt.xy;return q/(abs(q)+${n(NEAR)})*${n((REACH+NEAR)/REACH,6)}*.5+.5;}`;
export const GATHERED=`
#ifndef GATHERED
#define GATHERED
${GATHER_UV}
float gathered(vec2 at,float depth){
 vec2 uv=gatherUv(at+upwards*depth),edge=smoothstep(vec2(.5),vec2(.46),abs(uv-.5));
 return mix(1.,texture2D(uGathered,uv).r*.7+texture2D(uGathered,uv,2.6).r*.3,edge.x*edge.y*uGatherAt.z);
}
#endif
`;
// How things under the sea take it (see \`lit\` in forest-materials.js): dim and
// a little blue between the lines, warm where the light gathers.
export const BED=`uniform sampler2D uBed;float bedFar(vec2 p){return textureLod(uBed,clamp((p-vec2(${n(AREA.minX)},${n(AREA.minZ)}))/vec2(${n(AREA.width)},${n(AREA.depth)}),0.,1.),0.).r;}`;
export const SEA_NET=`${GATHERED}
vec3 lit(vec3 sunk,vec3 colour,float depth,float sun){
 float c=gathered(vForest.xz,depth),on=smoothstep(.02,.3,depth)*(.25+.75*sun)*exp(-depth*.035)*(1.-.72*uForestNight),more=max(0.,c-1.);
 vec3 light=vec3(1.)-vec3(.68,.5,.42)*max(0.,1.-c)+vec3(1.,.94,.78)*.95*more;
 return sunk*mix(vec3(1.),light,on);
}
`;

function* bedMap(){
 const {minX,minZ,width,depth,cell}=AREA,w=Math.round(width/cell),h=Math.round(depth/cell),data=new Uint16Array(w*h);
 for(let j=0;j<h;j++,yield)for(let i=0;i<w;i++)data[j*w+i]=T.DataUtils.toHalfFloat(groundHeight(minX+(i+.5)*width/w,minZ+(j+.5)*depth/h));
 const map=new T.DataTexture(data,w,h,T.RedFormat,T.HalfFloatType);map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;return map;
}
export const sunOnBedSteps=bedMap;

export function createSeaLight({uniforms},waves,bed,ripples,{small=false,software=false}={}){
 const size=software?256:small?768:1024,fine=software?72:small?192:320;
 const kind={type:T.HalfFloatType,format:T.RedFormat,depthBuffer:false},raw=new T.WebGLRenderTarget(size,size,{...kind,samples:software?0:4,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
 const target=new T.WebGLRenderTarget(size,size,{...kind,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,anisotropy:software?1:small?2:8});
 uniforms.uGathered={value:target.texture};uniforms.uBed={value:bed};uniforms.uGatherAt={value:new T.Vector3()};
 const spots=new Float32Array((fine+1)**2*3),faces=new Uint32Array(fine*fine*6);let k=0;
 for(let j=0;j<=fine;j++)for(let i=0;i<=fine;i++){spots[k++]=i/fine*2-1;spots[k++]=j/fine*2-1;k++;}
 k=0;for(let j=0;j<fine;j++)for(let i=0;i<fine;i++){const a=j*(fine+1)+i,b=a+fine+1;faces.set((i+j)%2?[a,a+1,b,a+1,b+1,b]:[a,a+1,b+1,a,b+1,b],k);k+=6;}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(spots,3));geometry.setIndex(new T.BufferAttribute(faces,1));
 const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,side:T.DoubleSide,toneMapped:false,fog:false,transparent:true,blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
  uniforms:{uForestTime:uniforms.uForestTime,uGround:uniforms.uGround,uGatherAt:uniforms.uGatherAt,uRipples:uniforms.uRipples,uBed:uniforms.uBed,uMap:{value:new T.Vector4(...ripples.map)},...waves},
  vertexShader:`uniform float uForestTime;uniform sampler2D uGround;${BED}uniform vec3 uGatherAt;uniform vec4 uMap,uRipples[${ripples.count}];varying float vSqueeze,vDeep;
   ${SEA_LEVEL_GLSL}${WAVES}${CHOP_GLSL}
   const mat2 lens=mat2(${[LENS[0][0],LENS[1][0],LENS[0][1],LENS[1][1]].map(v=>n(v,5)).join(',')});const vec2 upwards=vec2(${UPWARDS.map(v=>n(v,5)).join(',')});
   float bedAt(vec2 p){
    vec2 near=(p-uMap.xy)/uMap.zw,e=smoothstep(vec2(.5),vec2(.47),abs(near-.5));
    return mix(bedFar(p),textureLod(uGround,clamp(near,0.,1.),0.).r,e.x*e.y);
   }
   // What the robot does to the water: its splashes and the rings it leaves.
   float touched(vec2 p){
    float h=pushed(p);
    for(int i=0;i<${ripples.count};i++){vec4 drop=uRipples[i];float age=uForestTime-drop.z;if(drop.w<=0.||age<0.||age>2.8)continue;
     float d=distance(p,drop.xy);if(d>2.6)continue;float off=d-.18-age*.72;h-=.012*cos(off*11.)*exp(-off*off*14.)*drop.w*pow(1.-age/2.8,1.6);}
    return h;
   }
   bool near(vec2 p){
    if(uBoat.w>.01&&distance(p,uBoat.xy)<3.4)return true;
    for(int i=0;i<${ripples.splashes};i++){vec4 s=uSplash[i];float age=uForestTime-s.z;if(s.w>0.&&age>=0.&&age<${n(ripples.time)}&&distance(p,s.xy)<11.5)return true;}
    for(int i=0;i<${ripples.count};i++){vec4 s=uRipples[i];if(s.w>0.&&uForestTime-s.z<2.8&&distance(p,s.xy)<2.8)return true;}
    return false;
   }
   void main(){
    vec2 v=abs(position.xy)*${n(REACH/(REACH+CLOSE),6)},far=${n(CLOSE)}*v/(1.-v),p=uGatherAt.xy+sign(position.xy)*far;
    vec2 wide=(far+${n(CLOSE)})*(far+${n(CLOSE)})*${n(2/fine*REACH/(REACH+CLOSE)/CLOSE,7)};float cell=max(wide.x,wide.y);
    float level=waterLevel(p),deep=level-bedAt(p);deep=level-bedAt(p-upwards*max(deep,0.));
    vec2 slope;vec3 turn;
    // The sun is a disc, not a point: deep down the smallest waves blur away.
    chop(p,max(cell,max(deep,0.)*.03),slope,turn);
    if(cell<.5&&near(p)){
     float e=max(.07,cell*.7),h=touched(p),a=touched(p+vec2(e,0.)),b=touched(p-vec2(e,0.)),c=touched(p+vec2(0.,e)),d=touched(p-vec2(0.,e)),x=touched(p+e);
     slope+=vec2(a-b,c-d)/(2.*e);turn+=vec3(a+b-2.*h,c+d-2.*h,x-a-c+h)/(e*e);
    }
    deep=max(0.,level-bedAt(p+(lens*slope-upwards)*max(deep,0.)));
    // In the shallows the finest ripples, too small for the grid, do the same.
    float fall=deep+1.1*(1.-exp(-deep*2.2));
    vec2 q=p+lens*slope*fall;mat2 squeeze=mat2(1.)+fall*lens*mat2(turn.x,turn.z,turn.z,turn.y);
    vSqueeze=determinant(squeeze);vDeep=deep;
    q-=uGatherAt.xy;gl_Position=vec4(q/(abs(q)+${n(NEAR)})*${n((REACH+NEAR)/REACH,6)},0.,1.);
   }`,
  fragmentShader:'varying float vSqueeze,vDeep;void main(){gl_FragColor=vec4(1./sqrt(vSqueeze*vSqueeze+.02+.006*vDeep));}'});
 const stage=new T.Scene(),grid=new T.Mesh(geometry,material),eye=new T.OrthographicCamera(-1,1,1,-1,0,1);grid.frustumCulled=false;stage.add(grid);stage.matrixWorldAutoUpdate=false;
 // What was added up, as the eye takes it: the brightest held back, each spot
 // softened with its neighbours, so that the lines have no steps.
 const sheet=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,fog:false,uniforms:{uRaw:{value:raw.texture}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D uRaw;float seen(ivec2 o){float c=texelFetch(uRaw,clamp(ivec2(gl_FragCoord.xy)+o,ivec2(0),ivec2(${size-1})),0).r;return c*1.28/(1.+.28*c);}
  void main(){float c=0.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)c+=seen(ivec2(i,j))*float((2-abs(i))*(2-abs(j)));gl_FragColor=vec4(c/16.);}`})),develop=new T.Scene();sheet.frustumCulled=false;develop.add(sheet);develop.matrixWorldAutoUpdate=false;
 const clear=new T.Color(),ahead=new T.Vector3();let able=null;
 return {target,
  // `at`: the camera in the scenario's metres; `facing`: a point ahead of it.
  draw(renderer,at,facing){
   able??=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
   const spot=uniforms.uGatherAt.value;if(!able){spot.z=0;return;}
   // The finest part lies on the bed a few steps ahead of the eye.
   ahead.copy(facing).sub(at).normalize();const x=at.x+ahead.x*5,z=at.z+ahead.z*5,deep=max(0,SEA-groundHeight(x,z));
   spot.set(Math.round((x+UPWARDS[0]*deep)*4)/4,Math.round((z+UPWARDS[1]*deep)*4)/4,1);
   const before=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),auto=renderer.autoClear;renderer.getClearColor(clear);
   renderer.setClearColor(0,0);renderer.autoClear=true;renderer.setRenderTarget(raw);renderer.render(stage,eye);renderer.setRenderTarget(target);renderer.render(develop,eye);
   renderer.setRenderTarget(before);renderer.setClearColor(clear,alpha);renderer.autoClear=auto;
  },
  dispose(){raw.dispose();target.dispose();geometry.dispose();material.dispose();sheet.geometry.dispose();sheet.material.dispose();bed.dispose();}};
}
