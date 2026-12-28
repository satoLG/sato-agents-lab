import * as T from '../vendor/three.module.min.js';
import {PAINT} from './coast-paint.js';
import {randomFrom} from './forest-layout.js';
import {MEADOW,ROAD,groundHeight,meadowDistance,shoreDistance} from './seaside-layout.js';

// White daisies in the painted meadow, in loose clumps: every flower a small
// card that turns to whoever looks, its petals and stalk drawn by the shader.
// They bow in the same wind as the grass (forest-grass.js).
export function daisySpots(share=1){
 const random=randomFrom(2207),list=[],{x:ex,z:ez}=MEADOW.eye;
 const clump=(x,z,wide,count)=>{
  for(let k=0;k<count*share;k++){
   const a=random()*6.283,r=wide*Math.sqrt(random())*(.5+.5*random()),px=x+Math.cos(a)*r*1.5,pz=z+Math.sin(a)*r,size=.7+.6*random(),turn=random();
   if(meadowDistance(px,pz)<-.8||shoreDistance(px,pz)<2.6||ROAD.near(px,pz).d<2.3)continue;
   list.push([px,groundHeight(px,pz),pz,size+Math.floor(turn*16)*4]);
  }
 };
 // By hand: those in the foreground of the painting.
 for(const [ahead,side,wide,count] of [[3.2,-.55,.3,26],[5.2,1,.5,34],[7.6,-3.1,.5,30],[9.8,1.2,.5,14],[11,5.6,.8,22]]){
  const t=MEADOW.turn*Math.PI/180;clump(ex+Math.sin(t)*ahead+Math.cos(t)*side,ez-Math.cos(t)*ahead+Math.sin(t)*side,wide,count);
 }
 for(let i=0;i<30;i++){const x=6+random()*32,z=20+random()*32,wide=.25+random()*.5;if(meadowDistance(x,z)>.2)clump(x,z,wide,6+random()*16);}
 return list;
}
export function createDaisies({uniforms},share=1){
 const spots=daisySpots(share),geometry=new T.InstancedBufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));geometry.setIndex([0,1,2,0,2,3]);
 geometry.setAttribute('spot',new T.InstancedBufferAttribute(new Float32Array(spots.flat()),4));geometry.instanceCount=spots.length;
 geometry.boundingSphere=new T.Sphere(new T.Vector3(MEADOW.x,groundHeight(MEADOW.x,MEADOW.z),MEADOW.z),28);
 const material=new T.MeshBasicMaterial({color:'#ffffff'});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{uForestNight:uniforms.uForestNight,uForestTime:uniforms.uForestTime,cameraLocal:uniforms.cameraLocal});
  shader.vertexShader=`uniform vec3 cameraLocal;uniform float uForestTime;attribute vec4 spot;varying vec3 vSpot;varying vec2 vCard;varying float vKind;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`
   float size=mod(spot.w,4.);vKind=floor(spot.w/4.);vCard=position.xy;vec2 toEye=cameraLocal.xz-spot.xz;float away=length(toEye);toEye/=max(away,.001);
   // A flower keeps a pixel or two of its white from afar, as a dab of paint would.
   float wide=.031*size*(1.+away*.035),tall=(.1+.1*fract(vKind*.37))*size+wide;
   float phase=spot.x*.49+spot.z*.32,gust=sin(uForestTime*.85+phase)*.64+sin(uForestTime*1.63+phase*.57)*.36;
   vec3 transformed=vec3(spot.x,spot.y,spot.z);
   transformed.xz+=vec2(toEye.y,-toEye.x)*position.x*wide+vec2(gust,.4*sin(uForestTime*.73+phase))*.07*position.y*position.y;
   transformed.y+=position.y*tall;vCard.y=(position.y-1.)*tall/wide+1.;
   transformed*=mix(1.,0.,step(38.,away));vSpot=transformed;`);
  shader.fragmentShader=`uniform float uForestNight;uniform vec3 cameraLocal;varying vec3 vSpot;varying vec2 vCard;varying float vKind;\n${PAINT}\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   float day=1.-uForestNight,away=length(cameraLocal-vSpot);
   // Seen a little from the side: wider than high.
   vec2 at=vCard*vec2(1.,1.35);float r=length(at),a=atan(at.y,at.x)+vKind;
   float petals=.72+.24*cos(a*(7.+mod(vKind,3.)));vec3 tone;
   if(r<petals)tone=r<.27?mix(vec3(.62,.3,.02),vec3(.93,.62,.07),smoothstep(-.25,.2,at.y)):mix(vec3(.56,.68,.82),vec3(.98,.97,.9),smoothstep(-.75,.1,at.y+.3*cos(a*3.)));
   else if(abs(vCard.x)<.1&&vCard.y<0.)tone=vec3(.17,.36,.06);
   else discard;
   diffuseColor=vec4(nightTone(tone,vec3(0.,1.,0.),day),1.);`)
   .replace('#include <fog_fragment>','gl_FragColor.rgb=hazed(gl_FragColor.rgb,away,vSpot.y,day,exteriorBrightness);');
 };
 material.customProgramCacheKey=()=>'seaside-daisies-v1';
 const mesh=new T.Mesh(geometry,material);mesh.name='seaside-daisies';mesh.userData.dynamic=true;
 return {mesh,dispose(){geometry.dispose();material.dispose();}};
}
