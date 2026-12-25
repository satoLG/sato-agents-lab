import * as T from '../vendor/three.module.min.js';

// The sky over the sea: a painted gradient, heaped clouds that drift by
// (clouds.webp, from tools/blender/seaside_clouds.py), far hills inland and,
// by night, stars and a low moon. It is worked out from the direction each
// pixel looks in, so it stays infinitely far away wherever the camera goes.
//
// The haze on the horizon is the fog's colour (home-scene.js), so that the sea
// melts into the sky without a line.
export const HAZE={day:'#cfe7ec',night:'#31456f'};
// Towards the moon, low over the sea on the left.
export const MOON=new T.Vector3(-.42,.3,-1).normalize();
const linear=hex=>{const c=new T.Color(hex);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;};
// A turn of the sky is three times the picture: 17 pixels to a degree.
const SKY=`
uniform sampler2D uClouds;uniform float uSkyTime,uSkyNight,uSkyLevel;varying vec3 vToward;
float skyHash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
vec4 cloudStrip(float turn,float up,float tall,vec2 rows){
 if(up<0.||up>tall)return vec4(0.);
 return texture2D(uClouds,vec2(fract(turn),mix(rows.y,rows.x,up/tall)));
}
void layCloud(inout vec3 sky,vec4 c,float up,float haze,float strength){
 float sun=smoothstep(.12,.82,c.r),day=1.-uSkyNight;
 vec3 lit=mix(${linear('#54699f')},${linear('#fffaf0')},day),shade=mix(${linear('#22335f')},${linear('#a9c2e2')},day);
 // Warm low down, where the light comes through more air.
 lit=mix(lit,mix(lit,${linear('#ffeccd')},.75*day),smoothstep(24.,2.,up));
 vec3 tone=mix(shade,lit,sun);tone=mix(tone,lit,c.g*.55)*mix(1.,.94,c.b);
 tone=mix(tone,mix(${linear(HAZE.night)},${linear(HAZE.day)},day),haze*smoothstep(16.,1.,up));
 sky=mix(sky,tone,c.a*strength);
}
vec3 skyAt(vec3 d){
 float day=1.-uSkyNight,h=max(d.y,0.),up=degrees(asin(clamp(d.y,-1.,1.))),turn=atan(d.x,-d.z)/6.2832;
 vec3 haze=mix(${linear(HAZE.night)},${linear(HAZE.day)},day);
 vec3 low=mix(${linear('#22366a')},${linear('#8ecdea')},day),mid=mix(${linear('#14224c')},${linear('#4fa3e0')},day),high=mix(${linear('#0a1230')},${linear('#2872c4')},day);
 vec3 sky=mix(haze,low,smoothstep(0.,.15,h));sky=mix(sky,mid,smoothstep(.1,.42,h));sky=mix(sky,high,smoothstep(.35,1.,h));
 if(uSkyNight>.02){
  // Stars, a few of them breathing, and the moon in its ring of haze.
  vec2 cell=vec2(turn*220.,up*.62),id=floor(cell);float pick=skyHash(id);vec2 at=vec2(skyHash(id+7.),skyHash(id+19.))*.7+.15;
  float star=step(.86,pick)*smoothstep(.09,.0,length((fract(cell)-at)*vec2(max(.25,cos(radians(up))),1.)))*(.45+.55*fract(pick*57.));
  star*=.75+.25*sin(uSkyTime*1.3+pick*400.);sky+=vec3(.75,.82,1.)*star*smoothstep(2.,14.,up)*uSkyNight*.8;
  float off=distance(d,vec3(${MOON.toArray().map(v=>v.toFixed(4)).join(',')}));
  sky+=(vec3(.98,.93,.76)*smoothstep(.047,.044,off)*(.86+.14*skyHash(floor(d.xy*70.)))+vec3(.2,.26,.42)*exp(-off*7.)*.6)*uSkyNight;
 }
 layCloud(sky,cloudStrip(turn*3.+uSkyTime*.00016+.2,up,15.,vec2(.8008,.9995)),up,.7,.95);
 layCloud(sky,cloudStrip(turn*3.+uSkyTime*.0005+.36,up-1.5,58.,vec2(.0005,.7992)),up,.55,1.);
 // The land behind: hills in the haze, where the road goes.
 float back=smoothstep(.27,.34,abs(turn)),a=turn*6.2832;
 float far=back*(4.6+1.6*sin(a*5.+1.)+1.1*sin(a*11.+2.)+.5*sin(a*23.)),near=smoothstep(.3,.38,abs(turn))*(2.6+1.1*sin(a*7.+4.)+.7*sin(a*17.));
 sky=mix(sky,mix(${linear('#26375e')},${linear('#a5cbd0')},day),smoothstep(-.12,.12,far-up));
 sky=mix(sky,mix(${linear('#1b2a45')},${linear('#7fb3a0')},day),smoothstep(-.12,.12,near-up));
 return mix(sky,haze,smoothstep(.6,-.4,up));
}
`;
export function createSeasideSky(clouds){
 const uniforms={uClouds:{value:clouds},uSkyTime:{value:0},uSkyNight:{value:0},uSkyLevel:{value:0}};
 const material=new T.MeshBasicMaterial({color:'#ffffff',side:T.BackSide,depthWrite:false,toneMapped:false,fog:false});
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`varying vec3 vToward;\n${shader.vertexShader}`.replace('#include <project_vertex>','#include <project_vertex>\nvToward=((modelMatrix*vec4(transformed,1.)).xyz-cameraPosition)*mat3(modelMatrix);');
  shader.fragmentShader=`${SKY}\n${shader.fragmentShader}`.replace('#include <color_fragment>','diffuseColor.rgb=skyAt(normalize(vToward))*uSkyLevel;');
 };
 material.customProgramCacheKey=()=>'seaside-sky-v1';
 const mesh=new T.Mesh(new T.BoxGeometry(140,140,140),material);mesh.name='room-skybox';mesh.renderOrder=-10;mesh.visible=false;mesh.frustumCulled=false;
 return {mesh,
  // It has no place of its own: it goes along with whoever looks.
  follow(camera){mesh.position.setFromMatrixPosition(camera.matrixWorld);},setLevel(value){uniforms.uSkyLevel.value=value;},setNight(n){uniforms.uSkyNight.value=n;},tick(t){uniforms.uSkyTime.value=t;}};
}
