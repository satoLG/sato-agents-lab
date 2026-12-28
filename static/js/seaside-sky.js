import * as T from '../vendor/three.module.min.js';

// The sky over the sea: a gradient laid on with the strokes of a wide brush
// (brush.webp, from tools/painting/cut-clouds.py), far hills inland and, by
// night, stars and a low moon. The clouds are not in it: they stand in the
// scene (seaside-clouds.js). It is worked out from the direction each
// pixel looks in, so it stays infinitely far away wherever the camera goes.
//
// The haze on the horizon is the fog's colour (home-scene.js), so that the sea
// melts into the sky without a line.
export const HAZE={day:'#cfe7ec',night:'#31456f'};
// Towards the moon, low over the sea on the left.
export const MOON=new T.Vector3(-.42,.3,-1).normalize();
const linear=hex=>{const c=new T.Color(hex);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;};
const SKY=`
uniform sampler2D uBrush;uniform float uSkyTime,uSkyNight,uSkyLevel;varying vec3 vToward;
float skyHash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
vec3 skyAt(vec3 d){
 float day=1.-uSkyNight,h=max(d.y,0.),up=degrees(asin(clamp(d.y,-1.,1.))),turn=atan(d.x,-d.z)/6.2832;
 vec3 haze=mix(${linear(HAZE.night)},${linear(HAZE.day)},day);
 vec3 low=mix(${linear('#22366a')},${linear('#76bde2')},day),mid=mix(${linear('#14224c')},${linear('#4da5da')},day),high=mix(${linear('#0c1638')},${linear('#358dcf')},day),top=mix(${linear('#0a1230')},${linear('#2168b2')},day);
 vec3 sky=mix(haze,low,smoothstep(-1.,4.6,up));sky=mix(sky,mid,smoothstep(2.,17.,up));sky=mix(sky,high,smoothstep(12.,34.,up));sky=mix(sky,top,smoothstep(34.,85.,up));
 // Strokes, 16 tiles to a turn; round the top they would crowd together.
 float stroke=texture2D(uBrush,vec2(turn*16.,up/22.5)).r-.5+.6*(texture2D(uBrush,vec2(turn*5.+.3,up/72.)).r-.5);
 sky*=1.+stroke*mix(.2,.22,day)*smoothstep(1.,9.,up)*smoothstep(84.,60.,up);
 if(uSkyNight>.02){
  // Stars, a few of them breathing, and the moon in its ring of haze.
  vec2 cell=vec2(turn*220.,up*.62),id=floor(cell);float pick=skyHash(id);vec2 at=vec2(skyHash(id+7.),skyHash(id+19.))*.7+.15;
  float star=step(.86,pick)*smoothstep(.09,.0,length((fract(cell)-at)*vec2(max(.25,cos(radians(up))),1.)))*(.45+.55*fract(pick*57.));
  star*=.75+.25*sin(uSkyTime*1.3+pick*400.);sky+=vec3(.75,.82,1.)*star*smoothstep(2.,14.,up)*uSkyNight*.8;
  float off=distance(d,vec3(${MOON.toArray().map(v=>v.toFixed(4)).join(',')}));
  sky+=(vec3(.98,.93,.76)*smoothstep(.047,.044,off)*(.86+.14*skyHash(floor(d.xy*70.)))+vec3(.2,.26,.42)*exp(-off*7.)*.6)*uSkyNight;
 }
 // The land behind: hills in the haze, where the road goes.
 float back=smoothstep(.27,.34,abs(turn)),a=turn*6.2832;
 float land=min(1.,back*3.),far=back*(4.6+1.6*sin(a*5.+1.)+1.1*sin(a*11.+2.)+.5*sin(a*23.)),near=smoothstep(.3,.38,abs(turn))*(2.6+1.1*sin(a*7.+4.)+.7*sin(a*17.));
 sky=mix(sky,mix(${linear('#26375e')},${linear('#a5cbd0')},day),smoothstep(-.12,.12,far-up)*land);
 sky=mix(sky,mix(${linear('#1b2a45')},${linear('#7fb3a0')},day),smoothstep(-.12,.12,near-up)*land);
 return mix(sky,haze,smoothstep(.6,-.4,up));
}
`;
export function createSeasideSky(brush){
 const uniforms={uBrush:{value:brush},uSkyTime:{value:0},uSkyNight:{value:0},uSkyLevel:{value:0}};
 const material=new T.MeshBasicMaterial({color:'#ffffff',side:T.BackSide,depthWrite:false,toneMapped:false,fog:false});
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`varying vec3 vToward;\n${shader.vertexShader}`.replace('#include <project_vertex>','#include <project_vertex>\nvToward=((modelMatrix*vec4(transformed,1.)).xyz-cameraPosition)*mat3(modelMatrix);');
  shader.fragmentShader=`${SKY}\n${shader.fragmentShader}`.replace('#include <color_fragment>','diffuseColor.rgb=skyAt(normalize(vToward))*uSkyLevel;');
 };
 material.customProgramCacheKey=()=>'seaside-sky-v2';
 const mesh=new T.Mesh(new T.BoxGeometry(140,140,140),material);mesh.name='room-skybox';mesh.renderOrder=-10;mesh.visible=false;mesh.frustumCulled=false;
 return {mesh,
  // It has no place of its own: it goes along with whoever looks.
  follow(camera){mesh.position.setFromMatrixPosition(camera.matrixWorld);},setLevel(value){uniforms.uSkyLevel.value=value;},setNight(n){uniforms.uSkyNight.value=n;},tick(t){uniforms.uSkyTime.value=t;}};
}
