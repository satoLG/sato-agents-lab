import * as T from '../vendor/three.module.min.js';
import {SEA_LEVEL_GLSL,groundHeight,soilAt} from './seaside-layout.js';
import {STIR} from './sea-stir.js';
import {coastDistance} from './coast-map.js';
import {noise} from './forest-water.js';
import {SUNK} from './sea-air.js';
import {BED,CHOP_GLSL,GATHER_UV} from './sea-light.js';

// The sea from below: its surface as a bright window overhead, the water that
// hides what is far, the bed out to where nobody swims, shafts of light and
// what drifts in them. It is there only while the camera is under the surface
// (`show`); what stands above it is not drawn then. The bed alone is also there
// from above, as far as one sees through the water.
const REACH=188,LAND={x:54,north:-33,south:82},SOUTH=96,CHUNK=40;

// The bed in all directions, but for where the land's own mesh is (TERRAIN in
// home-seaside.js) and far up the mountains. In squares of CHUNK metres, so
// that only those near the eye are drawn.
function* bedSteps({groundHeight:height,soilAt:soil},cell){
 const positions=[],normals=[],soils=[],lanes=[],squares=new Map(),{x:side,north,south}=LAND;
 // Fine where the reef is, coarse out in the open; `through` are lines it must have.
 const marks=(from,to,step,through)=>{const list=[from];let v=from;while(v<to-.5){let next=Math.min(to,v+step(v));for(const t of through)if(v<t-.01&&next>t-.8)next=Math.min(next,t);v=next;list.push(v);}return list;};
 const xs=marks(-REACH,REACH,x=>Math.abs(x+8)<64?cell:Math.abs(x)<124?cell*2:cell*4,[-side,side]),zs=marks(-REACH,SOUTH,z=>z<-124?cell*4:z<-74||z>-24?cell*2:cell,[north,south]),w=xs.length;
 for(const z of zs){for(const x of xs){const e=.6,y=height(x,z),sx=(height(x+e,z)-y)/e,sz=(height(x,z+e)-y)/e,l=Math.hypot(1,sx,sz);
  // Its edge hides under the land's mesh, and its shallows under the mountains'.
  const under=Math.abs(x)<=side&&z>=north&&z<=south||coastDistance(x,z)>-13;
  positions.push(x,y-(under?.12:0),z);normals.push(-sx/l,1/l,-sz/l);soils.push(...soil(x,z,1/l));lanes.push(9,0);}yield;}
 for(let j=0;j<zs.length-1;j++)for(let i=0;i<w-1;i++){
  const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2;if(Math.abs(x)<side&&z>north&&z<south||coastDistance(x,z)>12)continue;
  const key=`${Math.floor(x/CHUNK)}:${Math.floor(z/CHUNK)}`;if(!squares.has(key))squares.set(key,[]);const a=j*w+i;squares.get(key).push(a,a+w,a+1,a+1,a+w,a+w+1);
 }
 const shared={position:[positions,3],normal:[normals,3],soils:[soils,4],lane:[lanes,2]};for(const name in shared)shared[name]=new T.Float32BufferAttribute(...shared[name]);
 return [...squares.values()].map(index=>{
  const geometry=new T.BufferGeometry(),box=new T.Box3(),v=new T.Vector3();for(const name in shared)geometry.setAttribute(name,shared[name]);geometry.setIndex(index);
  for(const i of index)box.expandByPoint(v.fromBufferAttribute(shared.position,i));geometry.boundingSphere=box.getBoundingSphere(new T.Sphere());return geometry;
 });
}
export const bedMesh=(small=false)=>bedSteps({groundHeight,soilAt},small?3.4:2.4);

export function createDeep({uniforms},waves,surface,bed,{small=false,software=false}={}){
 const pick={uForestTime:uniforms.uForestTime,uForestNight:uniforms.uForestNight,cameraLocal:uniforms.cameraLocal,uSunk:uniforms.uSunk,uGathered:uniforms.uGathered,uBed:uniforms.uBed,uGatherAt:uniforms.uGatherAt,...waves},meshes=[];
 const head=`uniform float uForestTime,uForestNight;uniform vec3 cameraLocal;uniform vec2 uSeaAt;${SEA_LEVEL_GLSL}${STIR}${CHOP_GLSL}${GATHER_UV}${BED}${noise}${SUNK}varying vec3 vAt;`;
 const put=(name,geometry,key,options,vertex,fragment,order=0)=>{
  const material=new T.MeshBasicMaterial({color:'#ffffff',...options});material.userData.keepsLight=true;material.userData.staysWhole=true;
  material.onBeforeCompile=shader=>{Object.assign(shader.uniforms,pick);
   shader.vertexShader=`${head}${vertex.head||''}\n${shader.vertexShader}`.replace('#include <begin_vertex>',vertex.main).replace('#include <project_vertex>','#include <project_vertex>\ngl_Position.z=min(gl_Position.z,gl_Position.w*.99999);');
   shader.fragmentShader=`${head}${vertex.head?.replace(/attribute [^;]+;/g,'')||''}\n${shader.fragmentShader}`.replace('#include <color_fragment>',fragment).replace('#include <fog_fragment>',options.blending?'':'gl_FragColor.rgb=drowned(gl_FragColor.rgb,vAt,cameraLocal,1.-uForestNight,exteriorBrightness);');
  };
  material.customProgramCacheKey=()=>`seaside-${key}-v5`;const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.userData.dynamic=true;mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=order;meshes.push(mesh);return mesh;
 };
 // The water itself, all round: what there is to see where nothing is near.
 put('seaside-deep',new T.IcosahedronGeometry(150,3),'deep',{side:T.BackSide,depthWrite:false},{main:'vec3 transformed=position+cameraLocal;vAt=transformed;'},'diffuseColor.rgb=vec3(.1,.4,.5);',-9);
 // Its surface from below. Straight up one sees out through it, in a round
 // window that the waves bend; beyond that it mirrors the deep, with patches of light.
 put('seaside-ceiling',surface,'ceiling',{side:T.BackSide},{main:'vec3 transformed=position;transformed.xz+=uSeaAt;transformed.y=waterLevel(transformed.xz)+stirred(transformed.xz).r;vAt=transformed;'},`
  float t=uForestTime,day=1.-uForestNight;vec2 p=vAt.xz;vec3 d=vAt-cameraLocal;float away=length(d);d/=away;float fine=smoothstep(60.,8.,away);
  float a=wave(p*.55+vec2(t*.16,t*.1)),c=wave(p*3.1+vec2(-t*.22,t*.27));
  // The waves that gather the light on the bed (sea-light.js), from their other side.
  vec4 stir=stirred(p);vec2 rise;vec3 turn;chop(p,away*.01/max(.12,d.y),rise,turn);rise+=stir.gb;
  float face=-dot(rise,d.xz),up=d.y+face*1.5+(a-.5)*.2;
  float window=smoothstep(.5,.78,up),bright=smoothstep(.44,.74,a*.6+.2+face*1.6)*smoothstep(.02,.5,d.y);
  vec3 mirror=mix(vec3(.045,.12,.27),vec3(.06,.42,.53),day),sky=mix(vec3(.2,.34,.62),vec3(.72,.97,.96),day);
  float crease=smoothstep(.25,1.1,-turn.x-turn.y)*fine;
  vec3 tone=mix(mirror,sky,clamp(window*.8+bright*.42,0.,1.));tone+=sky*crease*.3*(.35+window);
  // Foam up there is a pale cloud with the light behind it.
  float foam=stir.a;if(foam>.01)tone=mix(tone,vec3(.9,1.,1.)*mix(.4,1.,day),smoothstep(.1,.75,foam+.45*(c-.5))*.8);
  diffuseColor.rgb=tone;`);
 // The bed beyond the land's own mesh, in the same sand.
 const squares=bed.squares.map(geometry=>{const mesh=new T.Mesh(geometry,bed.material);mesh.name='seaside-bed';mesh.userData.dynamic=true;mesh.visible=false;return mesh;}),within=(mesh,eye,far)=>{const s=mesh.geometry.boundingSphere;return s.center.distanceTo(eye)-s.radius<far;};
 // Shafts of light that lean with the sun and come and go.
 const beams=software?0:small?9:16,cards=[],wall=[];
 for(let i=0;i<beams;i++){for(const [x,y] of [[-1,0],[1,0],[1,1],[-1,1]])cards.push(x,y,i);const k=i*4;wall.push(k,k+1,k+2,k,k+2,k+3);}
 if(beams){const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(cards,3));geometry.setIndex(wall);
  put('seaside-shafts',geometry,'shafts',{side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending},{head:'varying vec3 vRay;',main:`
   float id=position.z,k=fract(id*.61803)*6.2832,wide=.3+.95*fract(id*.377);
   // They stand about the eye, in a square that wraps as it moves.
   vec2 home=vec2(sin(k),cos(k))*(4.+15.*fract(id*.7548)),at=mod(home-cameraLocal.xz+18.,36.)-18.+cameraLocal.xz;
   float top=waterLevel(at);vec3 lean=normalize(vec3(upwards.x,1.,upwards.y)),low=vec3(at.x,top,at.y)-lean*(8.5/lean.y);
   vec3 mid=mix(low,vec3(at.x,top,at.y),position.y),toEye=normalize(cameraLocal-mid),side=normalize(cross(lean,toEye));
   vec3 transformed=mid+side*position.x*wide*(1.5-.6*position.y);vAt=transformed;vRay=vec3(position.xy,id);`},`
   float t=uForestTime,far=length(vAt-cameraLocal),soft=1.-vRay.x*vRay.x,down=max(0.,waterLevel(vAt.xz)-vAt.y);
   // As bright as what the waves above let through there, broad first, then its streaks.
   vec2 from=gatherUv(vAt.xz+upwards*down);float broad=textureLod(uGathered,from,5.).r,thin=textureLod(uGathered,from,3.).r;
   float beat=smoothstep(.55,1.5,broad)*.6+smoothstep(.7,2.2,thin)*.9;
   float on=soft*soft*beat*pow(vRay.y,1.2)*smoothstep(0.,2.2,vAt.y-bedFar(vAt.xz))*smoothstep(0.,.4,1.-vRay.y)*smoothstep(1.6,5.,far)*smoothstep(26.,13.,far);
   diffuseColor=vec4(mix(vec3(.16,.26,.5),vec3(.62,.95,.88),1.-uForestNight)*on*.34,1.);`,6);}
 // Specks that hang in the water, and small bubbles that rise through them.
 const motes=software?60:small?190:340,grain=[],quads=[];
 for(let i=0;i<motes;i++){for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]])grain.push(x,y,i);const k=i*4;quads.push(k,k+1,k+2,k,k+2,k+3);}
 {const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(grain,3));geometry.setIndex(quads);
  put('seaside-motes',geometry,'motes',{transparent:true,depthWrite:false},{head:'varying vec3 vMote;',main:`
   float id=position.z,t=uForestTime,bubble=step(.86,fract(id*.7321));vec3 seed=fract(vec3(id*.61803,id*.75488,id*.56984)+.5);
   vec3 box=vec3(18.,9.,18.),spot=seed*box;spot.y+=t*mix(-.035,.5+.3*seed.x,bubble);spot.xz+=vec2(sin(t*.31+id),cos(t*.27+id*1.7))*mix(.5,.14,bubble);
   spot=mod(spot-cameraLocal+box*.5,box)-box*.5+cameraLocal;float away=distance(spot,cameraLocal);
   float size=mix(.011+.016*seed.y,.018+.035*seed.z*seed.z,bubble)*smoothstep(.5,1.6,away)*step(spot.y,waterLevel(spot.xz)-.05);
   vec3 toEye=normalize(cameraLocal-spot),side=normalize(cross(vec3(0.,1.,0.),toEye));
   vec3 transformed=spot+(side*position.x+cross(toEye,side)*position.y)*size;vAt=transformed;vMote=vec3(position.xy,bubble);`},`
   float r=length(vMote.xy);if(r>1.)discard;float away=distance(vAt,cameraLocal);
   float ring=max(smoothstep(.6,.85,r)*smoothstep(1.,.93,r),smoothstep(.3,.14,length(vMote.xy-vec2(-.35,.4))));
   diffuseColor=vec4(mix(vec3(.5,.62,.9),vec3(.9,1.,.96),1.-uForestNight),mix(smoothstep(1.,.2,r)*.6,ring*.85,vMote.z)*smoothstep(9.,6.,away));`,5);}
 return {meshes:[...meshes,...squares],
  // `far`: how far the eye sees in the water, 0 when it sees none of it.
  show(on,eye,far){for(const mesh of meshes)mesh.visible=on;for(const mesh of squares)mesh.visible=far>0&&within(mesh,eye,far);},
  dispose(){for(const mesh of [...meshes,...squares]){mesh.geometry.dispose();if(mesh.material!==bed.material)mesh.material.dispose();}}};
}
