import * as T from '../vendor/three.module.min.js';
import {randomFrom} from './forest-layout.js';

// The campfire's flames: two sheets that turn to face the camera, painted in
// flat bands from red to cream like a cartoon, but shaped by noise that
// rises, sways and tears off in licks, so they flow like real fire. Above
// them, sparks; under them, a bed of embers; around them, a soft glow. The
// logs and stones are a Blender model (tools/blender/forest_models.py).
const noise=`
float fHash(vec2 p){p=fract(p*vec2(127.31,311.73));p+=dot(p,p+27.19);return fract(p.x*p.y);}
float fWave(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fHash(i),fHash(i+vec2(1,0)),f.x),mix(fHash(i+vec2(0,1)),fHash(i+1.),f.x),f.y);}
float fCloud(vec2 p){return fWave(p)*.55+fWave(p*2.1+5.)*.3+fWave(p*4.3+11.)*.15;}
`;
// Turns a sheet about the vertical only, so the foot of the fire stays put.
const facing=`
 vec3 centre=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;vec2 look=normalize(cameraPosition.xz-centre.xz+1e-4);
 vec3 across=vec3(look.y,0.,-look.x),ahead=vec3(look.x,0.,look.y);
`;
export function createFire(){
 const uniforms={uFireTime:{value:0},uFireNight:{value:0}},group=new T.Group();group.name='forest-fire';
 function layer(name,geometry,order,{varyings,attributes='',vertex,fragment,additive=false}){
  const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,side:T.DoubleSide,fog:false,toneMapped:false,blending:additive?T.AdditiveBlending:T.NormalBlending});
  // The fire makes its own light: the night's tint leaves it alone. Being see-
  // through already, it neither hides the robot nor opens around it.
  material.userData.keepsLight=true;material.userData.staysWhole=true;
  material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms);
   shader.vertexShader=`uniform float uFireTime;${attributes}${varyings}\n${shader.vertexShader}`.replace('#include <begin_vertex>',vertex);
   shader.fragmentShader=`uniform float uFireTime,uFireNight;${varyings}${noise}\n${shader.fragmentShader}`.replace('#include <color_fragment>',fragment);
  };
  material.customProgramCacheKey=()=>`forest-${name}-v2`;
  const mesh=new T.Mesh(geometry,material);mesh.name=`forest-${name}`;mesh.userData.dynamic=true;mesh.renderOrder=order;group.add(mesh);return mesh;
 }
 // Embers: a glowing disc that breathes, seen between the logs.
 const disc=new T.CircleGeometry(.46,20);disc.rotateX(-Math.PI/2);disc.translate(0,.05,0);
 layer('embers',disc,2,{varyings:'varying vec2 vEmber;',vertex:'#include <begin_vertex>\nvEmber=position.xz;',fragment:`
  float r=length(vEmber)/.46,coal=fWave(vEmber*16.),breath=fCloud(vEmber*5.+uFireTime*.35);
  float heat=clamp(1.25-r*1.1+breath*.7-coal*.75,0.,1.);
  vec3 c=mix(vec3(.12,.05,.03),vec3(1.,.3,.06),smoothstep(.15,.55,heat));c=mix(c,vec3(1.,.8,.36),smoothstep(.62,.95,heat));
  diffuseColor=vec4(c,smoothstep(1.,.72,r+coal*.15));`});

 const card=()=>{const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));g.setAttribute('uv',new T.Float32BufferAttribute([-1,0,1,0,1,1,-1,1],2));g.setIndex([0,1,2,0,2,3]);g.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),2);return g;};
 // A round glow behind it all, faint by day.
 const halo=card();halo.instanceCount=1;halo.setAttribute('sheet',new T.InstancedBufferAttribute(new Float32Array([0]),1));
 layer('glow',halo,3,{additive:true,varyings:'varying vec2 vFlame;',vertex:`vFlame=vec2(uv.x,uv.y*2.-1.);${facing}
  vec3 transformed=transpose(mat3(modelMatrix)/length(modelMatrix[0].xyz))*(across*position.x*1.9+vec3(0.,position.y*3.8-1.3,0.)-ahead*.2);`,fragment:`
  float r=length(vFlame),beat=.86+.08*sin(uFireTime*9.)+.06*sin(uFireTime*13.7+1.);
  diffuseColor=vec4(vec3(1.,.5,.16)*pow(max(0.,1.-r),2.2)*mix(.16,.62,uFireNight)*beat,1.);`});

 // Flames. Each sheet: half width, height, how far it stands off, its moment.
 const flames=card();flames.setAttribute('sheet',new T.InstancedBufferAttribute(new Float32Array([.56,1.5,-.12,1, .5,1.32,.1,0]),4));flames.instanceCount=2;
 layer('flames',flames,4,{attributes:'attribute vec4 sheet;',varyings:'varying vec2 vFlame;varying float vMoment;',vertex:`vFlame=uv;vMoment=sheet.w;${facing}
  vec3 transformed=transpose(mat3(modelMatrix)/length(modelMatrix[0].xyz))*(across*position.x*sheet.x*1.6+vec3(0.,.03+position.y*sheet.y,0.)+ahead*sheet.z);`,fragment:`
  float t=uFireTime+vMoment*9.3,x=vFlame.x*1.6,y=vFlame.y,back=vMoment;
  // The whole fire leans and swells; its tips whip more than its foot.
  x+=y*y*(.34*sin(t*1.7)+.2*sin(t*3.1+1.3))+y*.12*sin(t*5.3-y*6.);
  vec2 p=vec2(x*1.7,y*1.9-t*1.35);
  vec2 curl=vec2(fCloud(p*1.3+vec2(0.,-t*.3)),fCloud(p*1.3+vec2(7.3,-t*.35)))-.5;
  float body=fCloud(p*1.5+curl*1.7),licks=fWave(vec2(x*4.2+curl.x*2.6,y*2.-t*2.7));
  // One tall tongue in the middle, lower ones at its sides that take turns,
  // each drawn out to a point.
  float side=.2*sin(t*2.3)+.5,reach=.92*exp(-pow(abs(x)*2.1,1.7))+(.5+.12*sin(t*3.1))*exp(-pow((x-side)*4.2,2.))+(.46+.12*sin(t*2.7+2.))*exp(-pow((x+.52)*4.4,2.));
  reach*=.72+.62*body;
  float belly=1.-pow(abs(x)/(.86-.3*y),2.6),rise=1.-y/max(.08,reach);
  float f=min(belly,rise*1.15)+(body-.5)*.6*(.4+y)+(licks-.5)*.85*y;
  // Licks that tear off above the tips and shrink as they go out.
  vec2 bit=vec2(x*3.+sin(t*1.9+y*4.)*.4,y*2.4-t*1.7);float torn=fWave(bit*1.7+3.);
  f=max(f,(torn-.66-.22*y)*3.4*smoothstep(.95,.6,y)*smoothstep(.35,.6,y)*smoothstep(.62,.2,abs(x)));
  // Its foot is a bowl sitting in the embers, not the edge of a sheet.
  float foot=y-.015-.26*pow(abs(vFlame.x*1.6)/.86,2.4)-.035*licks;f*=smoothstep(0.,.13,foot);
  float edge=max(fwidth(f),.004)*1.1;
  #define BAND(v) smoothstep(v-edge,v+edge,f)
  float outer=BAND(.12);if(outer<.01)discard;
  vec3 c=vec3(.86,.16,.05);c=mix(c,vec3(.98,.38,.07),BAND(.24));c=mix(c,vec3(1.,.63,.12),BAND(.42));c=mix(c,vec3(1.,.85,.33),BAND(.62));c=mix(c,vec3(1.,.97,.78),BAND(.86));
  // The sheet behind stays redder, so the two read as depth.
  c*=mix(vec3(1.),vec3(1.,.66,.5),back*.8);c*=c;
  diffuseColor=vec4(c,outer*mix(.97,.82,back)*smoothstep(-.005,.12,foot)*smoothstep(1.,.88,y)*smoothstep(1.,.86,abs(vFlame.x)));`});

 // Sparks spiral up and die out, each on its own clock.
 const random=randomFrom(19),sparks=card(),seeds=new Float32Array(26*4).map(()=>random());sparks.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4));sparks.instanceCount=26;
 layer('sparks',sparks,5,{additive:true,attributes:'attribute vec4 seed;',varyings:'varying vec2 vFlame;varying float vLife;',vertex:`vFlame=vec2(uv.x,uv.y*2.-1.);${facing}
  float life=fract(uFireTime*(.22+.3*seed.x)+seed.y);vLife=life;
  float turn=seed.z*6.28+life*(3.+4.*seed.w),out1=.1+.3*seed.x+.35*life;
  vec3 spot=vec3(cos(turn)*out1+.25*sin(uFireTime*.7+seed.w*6.)*life,.25+life*(1.5+1.5*seed.w),sin(turn)*out1);
  float s=.016*(1.-life*.6)*(.7+.6*seed.z);
  vec3 transformed=spot+transpose(mat3(modelMatrix)/length(modelMatrix[0].xyz))*(across*position.x*s+vec3(0.,(position.y*2.-1.)*s*1.5,0.));`,fragment:`
  float on=smoothstep(1.,.4,length(vFlame))*smoothstep(1.,.7,vLife)*smoothstep(0.,.06,vLife)*(.65+.35*sin(uFireTime*21.+vLife*50.));
  diffuseColor=vec4(mix(vec3(1.,.72,.25),vec3(1.,.28,.05),vLife)*on*mix(.75,1.3,uFireNight),1.);`});
 return {group,tick(t){uniforms.uFireTime.value=t;},setNight(n){uniforms.uFireNight.value=n;}};
}
