import * as T from '../vendor/three.module.min.js';
import {BRUSH} from './foliage-touch.js';
import {PAINT} from './coast-paint.js';
import {randomFrom} from './forest-layout.js';
import {GARDEN,MEADOW,ROAD,WALK,groundHeight,inHouse,soilAt,meadowDistance,shoreDistance} from './seaside-layout.js';

// White daisies in the painted meadow and small flowers of four colours on the
// hill, in loose clumps: every flower a small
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
 // And all over the green of the hill, a few together: red, yellow, white and blue.
 for(let i=0;i<410*share;i++){
  const a=random()*6.283,r=6+random()*21,cx=1+Math.cos(a)*r,cz=5+Math.sin(a)*r*1.15,hue=1+Math.floor(random()*4),many=3+Math.floor(random()*7);
  for(let k=0;k<many;k++){
   const b=random()*6.283,far=.9*Math.sqrt(random()),x=cx+Math.cos(b)*far*1.3,z=cz+Math.sin(b)*far,size=.95+.5*random(),turn=random();
   if(meadowDistance(x,z)>-.8||shoreDistance(x,z)<2||inHouse(x,z,.5)||ROAD.near(x,z).d<2.3||Math.min(WALK.near(x,z).d,GARDEN.near(x,z).d)<.6||soilAt(x,z)[2]<.8)continue;
   list.push([x,groundHeight(x,z),z,size+Math.floor(turn*16)*4+hue*64]);
  }
 }
 return list;
}
export function createDaisies({uniforms},share=1){
 const spots=daisySpots(share),geometry=new T.InstancedBufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));geometry.setIndex([0,1,2,0,2,3]);
 geometry.setAttribute('spot',new T.InstancedBufferAttribute(new Float32Array(spots.flat()),4));geometry.instanceCount=spots.length;
 geometry.boundingSphere=new T.Sphere(new T.Vector3(8,0,22),58);
 const material=new T.MeshBasicMaterial({color:'#ffffff'});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{uForestNight:uniforms.uForestNight,uForestTime:uniforms.uForestTime,cameraLocal:uniforms.cameraLocal,uBrush:uniforms.uBrush});
  shader.vertexShader=`uniform vec3 cameraLocal;uniform float uForestTime;attribute vec4 spot;varying vec3 vSpot;varying vec2 vCard;varying float vKind,vHue;${BRUSH}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`
   float size=mod(spot.w,4.);vKind=mod(floor(spot.w/4.),16.);vHue=floor(spot.w/64.);vCard=position.xy;vec2 toEye=cameraLocal.xz-spot.xz;float away=length(toEye);toEye/=max(away,.001);
   // A flower keeps a pixel or two of its white from afar, as a dab of paint would.
   float wide=.031*size*(1.+away*.035),tall=(.1+.1*fract(vKind*.37))*size+wide;
   float phase=spot.x*.49+spot.z*.32,gust=sin(uForestTime*.85+phase)*.64+sin(uForestTime*1.63+phase*.57)*.36;
   vec3 transformed=vec3(spot.x,spot.y,spot.z);
   transformed.xz+=vec2(toEye.y,-toEye.x)*position.x*wide+vec2(gust,.4*sin(uForestTime*.73+phase))*.07*position.y*position.y+brushed(spot.xyz,.8)*.13*position.y*position.y;
   transformed.y+=position.y*tall;vCard.y=(position.y-1.)*tall/wide+1.;
   transformed*=mix(1.,0.,step(38.,away));vSpot=transformed;`);
  shader.fragmentShader=`uniform float uForestNight;uniform vec3 cameraLocal;varying vec3 vSpot;varying vec2 vCard;varying float vKind,vHue;\n${PAINT}\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   float day=1.-uForestNight,away=length(cameraLocal-vSpot);
   // Seen a little from the side: wider than high.
   vec2 at=vCard*vec2(1.,1.35);float r=length(at),a=atan(at.y,at.x)+vKind;
   float petals=.72+.24*cos(a*(7.+mod(vKind,3.)));vec3 tone;
   if(r<petals){tone=r<.27?mix(vec3(.62,.3,.02),vec3(.93,.62,.07),smoothstep(-.25,.2,at.y)):mix(vec3(.56,.68,.82),vec3(.98,.97,.9),smoothstep(-.75,.1,at.y+.3*cos(a*3.)));
    if(r>=.27&&vHue>.5)tone*=vHue<1.5?vec3(.95,.13,.07):vHue<2.5?vec3(1.02,.74,.1):vHue<3.5?vec3(1.):vec3(.3,.42,1.);}
   else if(abs(vCard.x)<.1&&vCard.y<0.)tone=vec3(.17,.36,.06);
   else discard;
   diffuseColor=vec4(nightTone(tone,vec3(0.,1.,0.),day),1.);`)
   .replace('#include <fog_fragment>','gl_FragColor.rgb=hazed(gl_FragColor.rgb,away,vSpot.y,day,exteriorBrightness);');
 };
 material.customProgramCacheKey=()=>'seaside-daisies-v3';
 const mesh=new T.Mesh(geometry,material);mesh.name='seaside-daisies';mesh.userData.dynamic=true;
 return {mesh,dispose(){geometry.dispose();material.dispose();}};
}
