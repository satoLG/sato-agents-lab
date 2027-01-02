import * as T from '../vendor/three.module.min.js';
import {BRUSH} from './foliage-touch.js';
import {PAINT} from './coast-paint.js';
import {randomFrom} from './forest-layout.js';
import {TREES} from './seaside-trees.js';

// What flowers on the garden's bushes (`flowers` of a planted thing, see
// gardenPlants in seaside-layout.js): dabs of colour among the painted leaves
// (seaside-trees.js), each a card that turns to whoever looks. Blue, pink and
// lilac grow in round heads, the rest as single flowers.
const {sin,cos,sqrt,floor,hypot}=Math;
// Colour in the light and in the shade; round heads first.
const HUES={blue:['.36,.5,.95','.13,.2,.56'],pink:['.95,.42,.55','.55,.12,.26'],lilac:['.66,.47,.92','.3,.17,.55'],coral:['1.,.25,.11','.55,.07,.05'],gold:['1.02,.72,.1','.72,.33,.02'],white:['1.,.97,.88','.5,.58,.72']},NAMES=Object.keys(HUES),HEADS=3;
const MANY={bloom:15,posy:7,climber:5},SIZE={bloom:.088,posy:.05,climber:.07};
export function blossomSpots(items,share=1){
 const random=randomFrom(6173),list=[];
 for(const item of items){
  const hue=NAMES.indexOf(item.flowers);if(hue<0)continue;
  const masses=TREES[item.kind].masses,single=hue>=HEADS,c=cos(item.turn),s=sin(item.turn),add=(x,y,z,size,nx,ny,nz)=>list.push([item.x+(x*c+z*s)*item.size,item.y+y*item.size,item.z+(z*c-x*s)*item.size,size,nx*c+nz*s,ny,nz*c-nx*s,hue+floor(random()*16)*8]);
  const many=Math.max(3,Math.round(MANY[item.kind]*(single?1.7:1)*share)),size=SIZE[item.kind]*(single&&item.kind!=='posy'?.66:1)*sqrt(item.size);
  for(let k=0;k<many;k++){
   const [x,y,z,wide,high]=masses[k%3===2&&masses.length>1?1+floor(random()*(masses.length-1)):0],up=-.12+1.05*((k+.5)/many)**.8,a=k*2.4+random(),r=sqrt(Math.max(0,1-up*up)),n=[cos(a)*r,up,sin(a)*r];
   add(x+n[0]*wide*1.16,y+n[1]*high*1.16,z+n[2]*wide*1.16,size*(.78+.5*random()),...n);
  }
  // Bunches that hang from the climber, thinner and thinner.
  if(item.kind==='climber')for(let b=0;b<3;b++){const a=b*2.1+item.turn*3,r=.3+.2*random();for(let k=0;k<4;k++)add(cos(a)*r+.02*sin(k*2),-.2-.085*k,sin(a)*r,(.075-.014*k),cos(a),-.1,sin(a));}
 }
 return list;
}
export function createBlossoms({uniforms},items,share=1){
 const spots=blossomSpots(items,share),geometry=new T.InstancedBufferGeometry(),put=(name,from,size)=>geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(spots.flatMap(s=>s.slice(from,from+size))),size));
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));geometry.setIndex([0,1,2,0,2,3]);put('spot',0,4);put('facing',4,4);geometry.instanceCount=spots.length;
 const far=Math.max(1,...spots.map(([x,,z])=>hypot(x,z)));geometry.boundingSphere=new T.Sphere(new T.Vector3(),far+1);
 const material=new T.MeshBasicMaterial({color:'#ffffff'});material.userData.keepsLight=true;
 const pick=side=>NAMES.slice(0,-1).map((name,i)=>`h<${i}.5?vec3(${HUES[name][side]}):`).join('')+`vec3(${HUES[NAMES.at(-1)][side]})`;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{uForestNight:uniforms.uForestNight,uForestTime:uniforms.uForestTime,uSun:uniforms.uSun,cameraLocal:uniforms.cameraLocal,uBrush:uniforms.uBrush});
  shader.vertexShader=`uniform vec3 cameraLocal;uniform float uForestTime;attribute vec4 spot,facing;varying vec3 vSpot,vRound;varying vec2 vCard;varying float vSeed,vHue;${BRUSH}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`
   vHue=mod(facing.w,8.);vSeed=floor(facing.w/8.);vec3 toEye=cameraLocal-spot.xyz;float away=length(toEye);toEye/=max(away,.001);
   vec3 right=normalize(cross(vec3(.001,1.,0.),toEye)),over=cross(toEye,right);float phase=spot.x*.35+spot.z*.3,size=spot.w*(1.+away*.012);
   // It gives way to the robot and sways with the leaves around it.
   vec2 pushed=brushed(spot.xyz,1.3);vec3 sway=vec3(sin(uForestTime*.8+phase)+.5*sin(uForestTime*1.7+phase*1.7),.3*sin(uForestTime*1.1+phase*2.),cos(uForestTime*.7+phase*1.3))*.012+vec3(pushed.x,-.35*length(pushed),pushed.y)*.27;
   vec3 transformed=spot.xyz+sway+toEye*.02+(right*position.x+over*position.y)*size*step(away,46.);
   vCard=position.xy;vRound=normalize(facing.xyz*.9+right*position.x*.7+over*position.y*.7+toEye*.35);vSpot=transformed;`);
  shader.fragmentShader=`uniform float uForestNight;uniform vec3 cameraLocal,uSun;varying vec3 vSpot,vRound;varying vec2 vCard;varying float vSeed,vHue;\n${PAINT}\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   float day=1.-uForestNight,away=length(cameraLocal-vSpot),h=vHue,r=length(vCard),a=atan(vCard.y,vCard.x)+vSeed;
   vec3 light=${pick(0)},shade=${pick(1)},tone;
   float lit=dot(normalize(vRound),uSun)*.5+.5;
   if(h<${HEADS-1}.5){
    // A head of many small flowers: a scalloped edge, petals as lighter dabs.
    if(r>.86+.09*sin(a*6.)+.05*sin(a*11.+vSeed*2.))discard;
    vec2 g=mat2(.8,.6,-.6,.8)*vCard*2.3+vSeed*.37,cell=fract(g)-.5;float petal=1.-smoothstep(.3,.44,length(cell)*(1.+.3*cos(4.*atan(cell.y,cell.x)+vSeed)));
    lit+=.17*(petal-.55)*smoothstep(16.,5.,away)-.1*r;
   }else{
    float edge=.66+.3*cos(a*5.);if(r>edge)discard;
    lit+=.12-.12*r;if(r<.24){light=vec3(.95,.62,.08);shade=vec3(.62,.3,.02);if(h>3.5&&h<4.5){light=vec3(.6,.25,.03);shade=vec3(.35,.12,.02);}}
   }
   tone=mix(shade,light,smoothstep(.3,.66,lit));tone=mix(tone,min(vec3(1.05),light*1.1+.12),smoothstep(.74,.86,lit)*.7);
   diffuseColor=vec4(nightTone(tone,vec3(0.,1.,0.),day),1.);`)
   .replace('#include <fog_fragment>','gl_FragColor.rgb=hazed(gl_FragColor.rgb,away,vSpot.y,day,exteriorBrightness);');
 };
 material.customProgramCacheKey=()=>'seaside-blossoms-v1';
 const mesh=new T.Mesh(geometry,material);mesh.name='seaside-blossoms';mesh.userData.dynamic=true;
 return {mesh,dispose(){geometry.dispose();material.dispose();}};
}
