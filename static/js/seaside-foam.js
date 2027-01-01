import * as T from '../vendor/three.module.min.js';
import {SEA_LEVEL_GLSL,waterDepth,waterLevel} from './seaside-layout.js';
import {noise} from './forest-water.js';

// What the robot does to the sea: waves that run out from where it goes in, a
// crown of water, drops, foam that stays behind and melts, the wake of the
// little boat it turns into, and bubbles below. In the scenario's metres.
//
// The waves are in the surface itself: seaside-water.js reads `waves` and lifts
// and dips its mesh, and paints their foam. The rest are three meshes: drops
// and bubbles, crowns, and the wake.
const {PI,sin,cos,min,max,exp,hypot,random}=Math;
export const SPLASHES=6,SPLASH_TIME=4.6;
const TRAIL=44,TRAIL_TIME=3.4,CROWNS=4,CROWN_TIME=.85;

// Each splash: a hollow that closes and throws a hump up, and rings that leave
// it. The boat: water heaped up at its bow, pressed down under it.
export const WAVES=`
uniform vec4 uSplash[${SPLASHES}],uBoat;uniform vec2 uSeaAt;
float pushed(vec2 p){
 float h=0.;
 for(int i=0;i<${SPLASHES};i++){
  vec4 s=uSplash[i];float age=uForestTime-s.z;if(s.w<=0.||age<0.||age>${SPLASH_TIME.toFixed(1)})continue;
  float r=distance(p,s.xy);if(r>11.)continue;
  float front=.2+age*2.1,off=r-front;
  h+=s.w*.24*exp(-age*1.05)/(1.+.3*front)*cos(off*3.6)*exp(-off*off*.8);
  h+=s.w*exp(-r*r*2.6/max(s.w,.5))*(.34*sin(age*6.5)*exp(-age*2.3)-.3*exp(-age*6.));
 }
 if(uBoat.w>.01){
  vec2 d=p-uBoat.xy;if(dot(d,d)<9.){float c=cos(uBoat.z),s=sin(uBoat.z);vec2 q=vec2(d.x*c-d.y*s,d.x*s+d.y*c);
   h+=uBoat.w*(.15*exp(-dot(q-vec2(0.,.62),q-vec2(0.,.62))*5.5)-.13*exp(-dot(q*vec2(1.5,1.),q*vec2(1.5,1.))*2.2)+.06*exp(-dot(q+vec2(0.,1.1),q+vec2(0.,1.1))*3.)*sin(uForestTime*17.));}
 }
 return h;
}`;

// How far the nearest of some scattered points is: round holes in the foam.
const cells=`
float cells(vec2 p){vec2 i=floor(p),f=fract(p);float d=9.;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++){vec2 o=vec2(a,b),r=o+.12+.76*vec2(hash(i+o),hash(i+o+17.3))-f;d=min(d,dot(r,r));}return sqrt(d);}`;

export function createFoam({uniforms},{share=1}={}){
 const time=uniforms.uForestTime,waves={uSplash:{value:Array.from({length:SPLASHES},()=>new T.Vector4(0,0,-99,0))},uBoat:{value:new T.Vector4()},uSeaAt:{value:new T.Vector2()}};
 const shared={uForestTime:time,uForestNight:uniforms.uForestNight,cameraLocal:uniforms.cameraLocal,...waves};
 const basic=(key,options,vertex,fragment)=>{
  const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,...options});material.userData.keepsLight=true;material.userData.staysWhole=true;
  material.onBeforeCompile=shader=>{Object.assign(shader.uniforms,shared);
   shader.vertexShader=`uniform float uForestTime;uniform vec3 cameraLocal;${SEA_LEVEL_GLSL}${WAVES}\n${shader.vertexShader}`.replace('void main() {',`${vertex.head}\nvoid main() {`).replace('#include <begin_vertex>',vertex.main);
   shader.fragmentShader=`uniform float uForestTime,uForestNight;uniform vec3 cameraLocal;${noise}\n${shader.fragmentShader}`.replace('void main() {',`${fragment.head}\nvoid main() {`).replace('#include <color_fragment>',fragment.main);
  };
  material.customProgramCacheKey=()=>`seaside-${key}-v3`;return material;
 };
 const meshes=[],put=(name,geometry,material,order)=>{const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.userData.dynamic=true;mesh.frustumCulled=false;mesh.renderOrder=order;mesh.visible=false;meshes.push(mesh);return mesh;};

 // Drops and bubbles: cards that turn to the eye; a drop is drawn out along
 // its flight, a bubble is a ring with a glint.
 const DROPS=Math.round(220*share),drops=Array.from({length:DROPS},()=>({left:0}));let nextDrop=0;
 const at=new Float32Array(DROPS*4),look=new Float32Array(DROPS*4),drawn=new T.InstancedBufferGeometry();
 drawn.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));drawn.setIndex([0,1,2,0,2,3]);
 const atSlot=new T.InstancedBufferAttribute(at,4).setUsage(T.DynamicDrawUsage),lookSlot=new T.InstancedBufferAttribute(look,4).setUsage(T.DynamicDrawUsage);drawn.setAttribute('at',atSlot);drawn.setAttribute('look',lookSlot);drawn.instanceCount=0;
 const dropMesh=put('seaside-drops',drawn,basic('drops',{},{
  head:'attribute vec4 at,look;varying vec2 vCard;varying vec2 vLook;',
  main:`vCard=position.xy;vLook=vec2(look.w,look.x);
   vec3 toEye=normalize(cameraLocal-at.xyz),side=normalize(cross(vec3(0.,1.,0.),toEye)),up=cross(toEye,side);
   // look: how much is left of it, its speed across and up the view, drop 0 or bubble 1.
   vec2 run=look.yz;float fast=length(run);vec2 along=fast>.01?run/fast:vec2(0.,1.);
   vec2 q=position.xy*at.w*min(1.,distance(cameraLocal,at.xyz)*.3)*vec2(1.,1.+min(1.6,fast*.16)*(1.-look.w));q=vec2(q.x*along.y+q.y*along.x,-q.x*along.x+q.y*along.y);
   vec3 transformed=at.xyz+side*q.x+up*q.y;`},{
  head:'varying vec2 vCard;varying vec2 vLook;',
  main:`float r=length(vCard);if(r>1.)discard;float day=1.-uForestNight;
   vec3 white=mix(vec3(.3,.42,.68),vec3(.97,.99,.97),day),tint=mix(vec3(.12,.22,.42),vec3(.5,.84,.88),day);
   float glint=smoothstep(.3,.16,length(vCard-vec2(-.36,.4)));
   if(vLook.x>.5)diffuseColor=vec4(mix(tint*1.25,white,max(glint,smoothstep(.66,.9,r))),min(1.,vLook.y*3.)*max(max(smoothstep(.62,.86,r)*smoothstep(1.,.94,r),glint),.16));
   else diffuseColor=vec4(mix(tint,white,smoothstep(.9,.1,length(vCard-vec2(-.2,.28)))),smoothstep(1.,.86,r)*min(1.,vLook.y*3.)*.95);`}),4);
 function drop(x,y,z,vx,vy,vz,size,life,bubble=0){
  const d=drops[nextDrop];nextDrop=(nextDrop+1)%DROPS;Object.assign(d,{x,y,z,vx,vy,vz,size,life,left:life,bubble,wob:random()*9});
 }

 // Crowns: a thin wall of water that flares as it rises and falls in tatters.
 const wall=new T.InstancedBufferGeometry(),ring=28,rows=4,spots=[],faces=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=ring;i++)spots.push(i/ring,j/rows,0);
 for(let j=0;j<rows;j++)for(let i=0;i<ring;i++){const a=j*(ring+1)+i;faces.push(a,a+1,a+ring+1,a+1,a+ring+2,a+ring+1);}
 wall.setAttribute('position',new T.Float32BufferAttribute(spots,3));wall.setIndex(faces);
 const crown=new T.InstancedBufferAttribute(new Float32Array(CROWNS*4),4).setUsage(T.DynamicDrawUsage);for(let i=0;i<CROWNS;i++)crown.setXYZW(i,0,0,-99,0);wall.setAttribute('crown',crown);wall.instanceCount=CROWNS;let nextCrown=0,crowned=-99;
 const crownMesh=put('seaside-crown',wall,basic('crown',{side:T.DoubleSide},{
  head:'attribute vec4 crown;varying vec3 vCrown;varying vec2 vOn;',
  main:`float age=(uForestTime-crown.z)/${CROWN_TIME.toFixed(2)},s=crown.w,a=position.x*6.28318,up=position.y;
   float jag=.72+.2*sin(a*5.+crown.z*7.)+.13*sin(a*9.+crown.z*3.)+.1*sin(a*14.);
   float high=s*.95*sin(3.14159*min(1.,pow(max(age,0.),.62)))*jag,wide=(.34+.2*s)+s*.62*age+up*up*(.16+.5*age)*s;
   float on=step(0.,age)*step(age,1.)*step(.01,s);vCrown=vec3(a,up,age);vOn=vec2(s,jag);
   vec3 transformed=vec3(crown.x+sin(a)*wide,0.,crown.y+cos(a)*wide);transformed.y=waterLevel(transformed.xz)-.12+(up*high+.1)*on;transformed*=on;`},{
  head:'varying vec3 vCrown;varying vec2 vOn;',
  main:`float day=1.-uForestNight,up=vCrown.y,age=vCrown.z,torn=wave(vec2(vCrown.x*3.2,up*2.6-age*3.)+vOn.x*9.)*.65+wave(vec2(vCrown.x*8.,up*6.-age*5.))*.35;
   float holes=smoothstep(.02,.12,torn-(.1+.62*age*age+.3*up*age));if(holes<.02)discard;
   vec3 white=mix(vec3(.3,.42,.68),vec3(.97,.99,.96),day),water=mix(vec3(.1,.24,.42),vec3(.34,.77,.8),day);
   diffuseColor=vec4(mix(water,white,smoothstep(.2,.75,up+.5*(torn-.4)+.35*age)),holes*mix(.72,.95,up)*smoothstep(1.,.7,age));`}),3);

 // The wake: a strip along the way it went, which widens and comes apart.
 const strip=new T.BufferGeometry(),strand=new T.BufferAttribute(new Float32Array(TRAIL*3*3),3).setUsage(T.DynamicDrawUsage),foam=new T.BufferAttribute(new Float32Array(TRAIL*3*3),3).setUsage(T.DynamicDrawUsage),links=[];
 for(let i=0;i<TRAIL-1;i++)for(const k of [0,1]){const a=i*3+k;links.push(a,a+3,a+1,a+1,a+3,a+4);}
 strip.setAttribute('position',strand);strip.setAttribute('foam',foam);strip.setIndex(links);strip.setDrawRange(0,0);
 const wakeMesh=put('seaside-wake',strip,basic('wake',{side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2},{
  // foam: across it -1 to 1, its age 0 to 1, how strong it was made.
  head:'attribute vec3 foam;varying vec3 vFoam;varying vec2 vSpot;',
  main:'vec3 transformed=position;vFoam=foam;vSpot=position.xz;transformed.y=waterLevel(position.xz)+pushed(position.xz)+.03;'},{
  head:`varying vec3 vFoam;varying vec2 vSpot;${cells}`,
  main:`float day=1.-uForestNight,age=vFoam.y,side=abs(vFoam.x);
   // Foam is a skin full of round holes, and it goes as the holes grow.
   vec2 spot=vSpot+.16*vec2(wave(vSpot*2.1+3.),wave(vSpot*2.3+9.));float big=cells(spot*2.3),fine=cells(spot*5.1+4.),hole=.1+.4*age;
   float skin=smoothstep(hole,hole+.14,big)*smoothstep(hole*.8-.06,hole*.8+.1,fine);
   // Two bright arms that open behind it, one torn stroke each, and between them
   // the churn of the blades, which falls apart into islands.
   float torn=wave(vSpot*1.5+21.),rough=wave(vSpot*4.3);
   float arm=smoothstep(.2,.07,abs(side-.76+.16*(torn-.5))+.1*rough)*smoothstep(.12+.5*age,.3+.5*age,torn*.6+rough*.5);
   float churn=smoothstep(.62,.12,side+.35*(torn-.5))*smoothstep(.85,.1,age)*smoothstep(1.15*age-.1,1.15*age+.12,torn*.65+rough*.35)*skin;
   float on=max(arm*(1.-.35*age),churn*.95);
   diffuseColor=vec4(mix(vec3(.32,.43,.68),vec3(.97,.99,.96),day),on*vFoam.z*smoothstep(1.,.3,age)*.95);`}),2);
 const trail=[];let sown=0,spray=0,breath=0,idle=0;

 let nextWave=0;
 const level=(x,z)=>waterLevel(x,z,time.value);
 function wave(x,z,strength){const s=waves.uSplash.value[nextWave];nextWave=(nextWave+1)%SPLASHES;s.set(x,z,time.value,strength);}
 function wallAt(x,z,strength){crown.setXYZW(nextCrown,x,z,time.value,strength);crown.needsUpdate=true;nextCrown=(nextCrown+1)%CROWNS;crowned=time.value;}
 // Drops thrown up in a ring, leaning `lean` of their speed along `yaw`.
 function throwUp(x,z,count,{up=3,out=1.2,from=.3,size=.05,yaw=0,lean=0}={}){
  const y=level(x,z);for(let i=0;i<count*share;i++){const a=random()*PI*2,r=from*(.6+.6*random()),o=out*(.35+random()),s=.55+.75*random();
   drop(x+sin(a)*r,y+.05,z+cos(a)*r,sin(a)*o+sin(yaw)*lean*s,up*s,cos(a)*o+cos(yaw)*lean*s,size*(.55+.9*random()),1.6);}
 }
 function bubbles(x,y,z,count,{wide=.4,size=.045,down=0}={}){for(let i=0;i<count*share;i++)drop(x+(random()-.5)*wide*2,y+(random()-.5)*wide*1.6,z+(random()-.5)*wide*2,(random()-.5)*.8,-down*random()+.3,(random()-.5)*.8,size*(.4+1.3*random()**2),1.6+random()*1.8,1);}

 return {meshes,waves,
  // Something happened at a spot: see `moved` and `moveFeet` in home-scene.js.
  splash({kind,strength:s=1,x,y,z,yaw=0}){
   if(kind==='bubbles'){bubbles(x,y,z,16*s,{wide:.5});return;}
   if(waterDepth(x,z)<=0)return;
   if(kind==='plunge'){wave(x,z,min(1.7,.35+s*.85));if(s>.3)wallAt(x,z,.4+.6*s);throwUp(x,z,12+26*s,{up:2.2+2*s,out:.6+1.1*s,from:.3+.15*s,size:.045+.025*s});bubbles(x,level(x,z)-.5,z,10+16*s,{wide:.35+.2*s,down:3*s});}
   else if(kind==='hop'){wave(x,z,.25+.5*s);if(s>.8)wallAt(x,z,.5*s);throwUp(x,z,8+16*s,{up:1.6+1.9*s,out:.5,from:.28});}
   else if(kind==='dash'){wave(x,z,.55);throwUp(x-sin(yaw)*.3,z-cos(yaw)*.3,22,{up:2.3,out:.7,lean:-2.6,size:.055});}
   else if(kind==='step'){if(waterDepth(x,z)>.12)wave(x,z,.1+.22*s);throwUp(x,z,2+6*s,{up:.9+1.3*s,out:.5+.5*s,from:.1,size:.034,yaw,lean:.8*s});}
  },
  // Where the robot is and how it goes through the water, every frame.
  swimmer({x,y,z,yaw,speed,swim,boat,under,plunge,rising},dt){
   const now=time.value,deep=waterDepth(x,z),{uBoat,uSeaAt}=waves;
   // The fine middle of the sea's mesh goes along with it, in steps.
   if(deep>-6)uSeaAt.value.set(Math.round(x*2)/2,Math.round(z*2)/2);
   const sails=under?0:swim*min(1,boat*min(1,speed/2));
   uBoat.value.set(x,z,yaw,uBoat.value.w+((under?0:swim*(.3+.7*boat))-uBoat.value.w)*(1-exp(-5*dt)));
   sown+=dt;
   if(sails>.15&&sown>.07){sown=0;trail.unshift({x:x-sin(yaw)*.5,z:z-cos(yaw)*.5,nx:cos(yaw),nz:-sin(yaw),t:now,s:sails});trail.length=min(trail.length,TRAIL);}
   else if(sails<=.15&&trail.length&&trail[0].s>0&&sown>.07){sown=0;trail.unshift({...trail[0],s:0,t:trail[0].t});trail.length=min(trail.length,TRAIL);}
   if(sails>.3){
    // The bow throws water to both sides, the blades behind beat it up.
    spray+=dt*(16+14*speed)*sails*share;
    while(spray>1){spray--;const side=random()<.5?-1:1,back=random()<.45,c=cos(yaw),s=sin(yaw),l=level(x,z)+.05;
     if(back)drop(x-s*(.85+.3*random()),l,z-c*(.85+.3*random()),-s*1.6*random()+(random()-.5)*1.3,1.4+1.9*random(),-c*1.6*random()+(random()-.5)*1.3,.028+.03*random(),1);
     else{const o=.9+1.1*random();drop(x+s*.55+c*side*.22,l+.05,z+c*.55-s*side*.22,c*side*o+s*speed*.55,.8+1.2*random(),-s*side*o+c*speed*.55,.024+.03*random(),.9);}
    }
   }else if(swim>.6&&!under){idle+=dt;if(idle>1.5){idle=0;wave(x,z,.16);}}
   if(under){breath+=dt*(plunge?46:2.5+speed*5)*share;while(breath>1){breath--;
    // From the blades at its feet as it swims, from all of it as it dives.
    const back=plunge?0:.5;drop(x-sin(yaw)*back+(random()-.5)*.5,y+(plunge?.9*random():.3+.3*random()),z-cos(yaw)*back+(random()-.5)*.5,(random()-.5)*.5,.4,(random()-.5)*.5,.016+.05*random()**2,1.4+1.6*random(),1);}}
  },
  // `sunk`: the camera is below the surface, where there are only bubbles.
  tick(dt,sunk){
   const now=time.value;let n=0;
   const cam=uniforms.cameraLocal.value;
   for(const d of drops){
    if(d.left<=0)continue;d.left-=dt;const top=level(d.x,d.z);
    if(d.bubble){const slow=exp(-3.2*dt);d.vx*=slow;d.vz*=slow;d.vy+=(.75+d.size*9-d.vy)*(1-exp(-3*dt));d.x+=dt*.25*sin(now*5+d.wob);d.z+=dt*.25*cos(now*4.3+d.wob);if(d.y>top-.03)d.left=0;}
    else{d.vy-=7.5*dt;if(d.y<top-.04&&d.vy<0)d.left=0;}
    d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;if(d.left<=0||!d.bubble===sunk)continue;
    const ex=cam.x-d.x,ez=cam.z-d.z,l=hypot(ex,ez)||1;at.set([d.x,d.y,d.z,d.size],n*4);look.set([d.left/d.life,(d.vx*ez-d.vz*ex)/l,d.vy,d.bubble],n*4);n++;
   }
   drawn.instanceCount=n;dropMesh.visible=n>0;if(n){atSlot.needsUpdate=lookSlot.needsUpdate=true;}
   crownMesh.visible=!sunk&&now-crowned<CROWN_TIME;
   while(trail.length&&now-trail[trail.length-1].t>TRAIL_TIME)trail.pop();
   wakeMesh.visible=!sunk&&trail.length>1;
   if(wakeMesh.visible){trail.forEach((p,i)=>{const age=min(1,(now-p.t)/TRAIL_TIME),half=.2+1.15*age**.75;for(const k of [-1,0,1]){const v=i*3+k+1;strand.setXYZ(v,p.x+p.nx*k*half,0,p.z+p.nz*k*half);foam.setXYZ(v,k,age,p.s*min(1,i/2+.25));}});strand.needsUpdate=foam.needsUpdate=true;strip.setDrawRange(0,(trail.length-1)*12);}
  },
  dispose(){for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose();}}};
}
