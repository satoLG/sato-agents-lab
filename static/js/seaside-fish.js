import * as T from '../vendor/three.module.min.js';
import {randomFrom} from './forest-layout.js';
import {SEA,groundHeight,waterDepth} from './seaside-layout.js';
import {SUNK} from './sea-air.js';

// Fish: small round ones that live about the rocks, slender silver ones that
// go in shoals, a turtle and two rays that cross the open water, and jellyfish
// far out. They shy away from the robot. Now and then one leaps out of the sea.
const {PI,sin,cos,min,max,hypot,atan2,exp,random}=Math;
const rgb=hex=>{const c=new T.Color(hex);return [c.r,c.g,c.b];};

// A body along z, nose at +1, from rings [z, half height, half width, middle].
function bodyOf(rings,fins,dye,cols=8){
 const position=[],tint=[],index=[],push=(p,c)=>{position.push(...p);tint.push(...c);return position.length/3-1;};
 rings.forEach(([z,h,w,y=0],j)=>{for(let i=0;i<cols;i++){const a=i/cols*PI*2,p=[sin(a)*w,y+cos(a)*h,z];push(p,dye(p,j/(rings.length-1)));}});
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<cols;i++){const a=j*cols+i,b=j*cols+(i+1)%cols;index.push(a,b,a+cols,b,b+cols,a+cols);}
 for(const {points,colour} of fins){const k=points.map(p=>push(p,colour));for(let i=1;i<k.length-1;i++)index.push(k[0],k[i],k[i+1]);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('tint',new T.Float32BufferAttribute(tint,3));g.setIndex(index);g.computeVertexNormals();return g;
}
const mixed=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*min(1,max(0,t)));
// Round, with two pale bands, an eye and fins; white takes the fish's own colour.
const reefFish=()=>{const own=[1,1,1],band=[2.6,2.5,2.2],dark=[.05,.05,.1];return bodyOf([[1,.02,.02],[.86,.2,.11],[.55,.43,.19],[.18,.55,.22],[-.2,.48,.19],[-.55,.27,.12],[-.78,.13,.05]],
 [{points:[[0,0,-.7],[0,.5,-1.22],[0,.1,-1.02],[0,-.1,-1.02],[0,-.5,-1.22]],colour:[1.5,1.3,.9]},{points:[[0,.44,.35],[0,.86,-.1],[0,.62,-.55],[0,.3,-.5]],colour:[.75,.7,.7]},{points:[[0,-.42,.1],[0,-.78,-.25],[0,-.3,-.45]],colour:[.75,.7,.7]},{points:[[.19,-.05,.3],[.5,-.3,-.02],[.2,-.22,.05]],colour:[1.5,1.3,.9]},{points:[[-.19,-.05,.3],[-.5,-.3,-.02],[-.2,-.22,.05]],colour:[1.5,1.3,.9]},
  ...[-1,1].map(s=>({points:[[s*.15,.2,.74],[s*.17,.13,.66],[s*.185,.17,.58],[s*.165,.26,.62]],colour:dark}))],(p,v)=>v>.3&&v<.36||v>.64&&v<.7?band:p[1]<-.2?mixed(own,band,.4):own,8);};
const silverFish=()=>bodyOf([[1,.02,.02],[.8,.1,.06],[.45,.18,.1],[.05,.2,.1],[-.4,.13,.07],[-.75,.05,.03]],
 [{points:[[0,0,-.68],[0,.26,-1.08],[0,0,-.94],[0,-.26,-1.08]],colour:[.6,.8,.9]},{points:[[0,.18,.1],[0,.34,-.12],[0,.15,-.25]],colour:[.5,.7,.8]}],p=>p[1]>.05?[.35,.62,.75]:[1.5,1.6,1.55],6);
// A ray: one broad wing, thin at its edge, with a whip of a tail.
const ray=()=>{const position=[],tint=[],index=[],n=14;for(let j=0;j<=6;j++)for(let i=0;i<=n;i++){const s=i/n*2-1,v=j/6,a=Math.abs(s),front=.75-.55*a**1.3,back=-.55+.32*a,z=front+(back-front)*v;position.push(s*1.5,.17*(1-a**1.2)*sin(PI*min(1,v*.9+.1)),z);const edge=(1-a)*sin(PI*v);tint.push(...mixed([.3,.52,.66],[.11,.2,.36],edge*1.6));}
 for(let j=0;j<6;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;index.push(a,b,a+1,a+1,b,b+1);}
 const k=position.length/3;for(const p of [[-.04,.03,-.5],[.04,.03,-.5],[0,.02,-2]]){position.push(...p);tint.push(.12,.2,.34);}index.push(k,k+1,k+2);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('tint',new T.Float32BufferAttribute(tint,3));g.setIndex(index);g.computeVertexNormals();return g;};
const turtle=()=>{const skin=[.42,.5,.24],shell=[.36,.26,.12],pale=[.78,.68,.38],flip=(s,z,l,b)=>({points:[[s*.42,0,z],[s*(.42+l*.6),-.03,z+.16*b],[s*(.42+l),-.07,z-.28],[s*(.42+l*.55),-.04,z-.3],[s*.4,0,z-.28]],colour:skin});
 return bodyOf([[1.16,.02,.02],[1.08,.1,.1,.02],[.9,.13,.13,.02],[.72,.08,.09],[.66,.14,.34],[.35,.3,.56,.02],[-.05,.34,.62,.03],[-.45,.24,.48,.02],[-.78,.05,.12]],[flip(1,.46,.95,1),flip(-1,.46,.95,1),flip(1,-.42,.42,0),flip(-1,-.42,.42,0)],(p,v)=>v<.45?skin:p[1]<-.06?pale:(sin(p[0]*11)*sin(p[2]*9+1)>.1?[.5,.38,.17]:shell),12);};
const jelly=()=>{const position=[],tint=[],index=[],n=14,rows=[[0,.5],[.3,.46],[.5,.3],[.6,.08],[.56,-.02],[.3,.06]];rows.forEach(([r,y],j)=>{for(let i=0;i<=n;i++){const a=i/n*PI*2;position.push(sin(a)*r,y,cos(a)*r);tint.push(...mixed([1.3,.9,1.2],[.75,.55,1.1],j/5));}});
 for(let j=0;j<5;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;index.push(a,b,a+1,a+1,b,b+1);}
 for(let t=0;t<7;t++){const a=t*.9,r=.14+.26*(t%2);for(let s=0;s<5;s++){for(const w of [-1,1]){position.push(sin(a)*r+cos(a)*w*.03*(1-s/5),-s*.34,cos(a)*r-sin(a)*w*.03*(1-s/5));tint.push(1.1,.8,1.2);}if(s){const k=position.length/3-4;index.push(k,k+1,k+2,k+1,k+3,k+2);}}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('tint',new T.Float32BufferAttribute(tint,3));g.setIndex(index);g.computeVertexNormals();return g;};

const COLOURS=['#f0522f','#ffb52e','#3a7fe0','#f2c93c','#e8436d','#38b0a4'].map(rgb);
export function createFish({uniforms},rocks,{share=1,splash=()=>{}}={}){
 const r=randomFrom(811),meshes=[],kinds=[],matrix=new T.Matrix4(),turn=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ'),at=new T.Vector3(),size=new T.Vector3();
 const pick={uForestTime:uniforms.uForestTime,uForestNight:uniforms.uForestNight,cameraLocal:uniforms.cameraLocal,uSunk:uniforms.uSunk};
 // How each kind moves itself: 0 a tail that beats, 1 wings, 2 flippers, 3 a bell.
 const school=(name,geometry,motion,count)=>{
  const material=new T.MeshBasicMaterial({color:'#ffffff',side:T.DoubleSide,transparent:motion===3,depthWrite:motion!==3});material.userData.keepsLight=true;material.userData.staysWhole=true;
  material.onBeforeCompile=shader=>{Object.assign(shader.uniforms,pick);
   shader.vertexShader=`uniform float uForestTime;attribute vec3 tint;attribute float beat;varying vec3 vTint,vFace,vAt;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`
    vec3 transformed=position;float t=beat;
    ${['float back=smoothstep(.5,-1.1,position.z);transformed.x+=.34*back*back*sin(t+position.z*2.2)+.03*sin(t);','float out1=abs(position.x);transformed.y+=.42*out1*out1*sin(t-out1*1.1)*.6;','float out1=max(0.,abs(position.x)-.45);transformed.y+=out1*.75*sin(t);transformed.z-=out1*.35*cos(t);','float bell=.5+.5*sin(t);transformed.xz*=1.+(.2*bell-.1)*step(-.03,position.y);transformed.xz+=max(0.,-position.y)*.16*vec2(sin(t*.5+position.y*2.),cos(t*.43+position.y*2.4));'][motion]}
    vec4 spot=instanceMatrix*vec4(transformed,1.);vAt=spot.xyz;vFace=normalize(mat3(instanceMatrix)*normal);vTint=tint;`);
   shader.fragmentShader=`uniform float uForestTime,uForestNight;uniform vec3 cameraLocal;varying vec3 vTint,vFace,vAt;${SUNK}\n${shader.fragmentShader}`.replace('#include <color_fragment>',`#include <color_fragment>
    {vec3 n=normalize(vFace),eye=normalize(cameraLocal-vAt);if(dot(n,eye)<0.)n=-n;float day=1.-uForestNight,lit=smoothstep(.3,.72,n.y*.5+.5);
    diffuseColor.rgb=min(vec3(1.),diffuseColor.rgb*vTint)*mix(vec3(.42,.6,.72),vec3(1.1,1.08,1.),lit)*mix(vec3(.25,.34,.6),vec3(1.),day)+vec3(.3,.6,.62)*pow(1.-max(0.,dot(n,eye)),3.)*.35*day;
    ${motion===3?'diffuseColor.rgb+=vec3(.16,.1,.24)*(1.+uForestNight);diffuseColor.a=.3+.55*pow(1.-max(0.,dot(n,eye)),1.6);':''}}`)
    .replace('#include <fog_fragment>','if(uSunk<-.01)gl_FragColor.rgb=drowned(gl_FragColor.rgb,vAt,cameraLocal,1.-uForestNight,exteriorBrightness);else gl_FragColor.rgb=steeped(gl_FragColor.rgb,vAt,cameraLocal,1.-uForestNight,exteriorBrightness);');
  };
  material.customProgramCacheKey=()=>`seaside-fish-${motion}-v2`;
  const mesh=new T.InstancedMesh(geometry,material,count),beat=new T.InstancedBufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage);geometry.setAttribute('beat',beat);
  mesh.name=`seaside-${name}`;mesh.userData.dynamic=true;mesh.frustumCulled=false;mesh.visible=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);meshes.push(mesh);
  const kind={mesh,beat,fish:[]};kinds.push(kind);return kind;
 };
 // Round ones, a few to a rock, each to its own small circle; the silver
 // ones in shoals that go round the shelf.
 const homes=rocks.filter(o=>o.top<SEA-.8&&o.z<-20),little=[],shoals=[];
 homes.forEach((o,i)=>{const n=Math.round((2+r()*4)*share)+1,colour=COLOURS[i%COLOURS.length];for(let k=0;k<n;k++)little.push({x:o.x,z:o.z,y:o.top+.1+.9*r(),wide:o.wide+.6+1.6*r(),pace:(.16+.16*r())*(r()<.5?-1:1),phase:r()*6.28,size:.13+.08*r(),colour:r()<.75?colour:COLOURS[Math.floor(r()*6)]});});
 for(const [x,z,rx,rz,y,n,pace] of [[-16,-40,11,7,-3.2,26,.1],[-32,-44,9,10,-4.4,22,-.085],[4,-46,10,8,-4.8,22,.09],[-14,-62,20,9,-5.2,26,-.06]])shoals.push({x,z,rx,rz,y,n:Math.round(n*share),pace,phase:r()*6.28});
 const small=school('fish',reefFish(),0,little.length),silver=school('shoal',silverFish(),0,shoals.reduce((n,s)=>n+s.n,0));
 small.fish=little.map(f=>({...f,dx:0,dy:0,dz:0,beat:r()*9}));small.fish.forEach((f,i)=>small.mesh.setColorAt(i,new T.Color().setRGB(...f.colour)));
 silver.fish=shoals.flatMap(s=>Array.from({length:s.n},()=>({...s,shoal:s,off:[(r()-.5)*3.6,(r()-.5)*1.5,(r()-.5)*3],lag:r()*.3,size:.17+.05*r(),dx:0,dy:0,dz:0,beat:r()*9})));
 const big=[];if(share>.4){const rays=school('rays',ray(),1,2),old=school('turtle',turtle(),2,1),bells=school('jellies',jelly(),3,7);
  rays.fish=[{x:-20,z:-66,rx:30,rz:14,y:SEA-4.2,pace:.045,phase:0,size:1.05},{x:-4,z:-76,rx:34,rz:12,y:SEA-5.6,pace:-.04,phase:2,size:.85}];old.fish=[{x:-12,z:-43,rx:15,rz:9,y:SEA-2.3,pace:.05,phase:3.4,size:.62}];
  for(const k of [rays,old])k.fish.forEach(f=>{Object.assign(f,{dx:0,dy:0,dz:0,beat:0});big.push(f);});
  bells.fish=Array.from({length:7},(_,i)=>({x:-52+i*15+r()*8,z:-64-r()*20,rx:1.5,rz:1.5,y:SEA-2-3.5*r(),pace:.06,phase:r()*6,size:.45+.4*r(),beat:r()*6,dx:0,dy:0,dz:0,still:true}));}
 const robot={x:0,y:99,z:0,stir:0};let leap=null,rest=7,shown=false;
 // Away from what comes near: quickly at first, and back at leisure.
 function shy(f,x,y,z,dt,reach){const ax=x+f.dx-robot.x,ay=y+f.dy-robot.y-.5,az=z+f.dz-robot.z,d=hypot(ax,ay,az),k=1-d/reach;let flee=0;if(k>0){flee=k*(1+robot.stir);const v=dt*7*flee/(d||1);f.dx+=ax*v;f.dy+=ay*v*.35;f.dz+=az*v;}const back=exp(-.5*dt);f.dx*=back;f.dy*=back;f.dz*=back;return flee;}
 function lay(kind,i,f,x,y,z,yaw,pitch,roll,s){at.set(x,y,z);turn.setFromEuler(euler.set(pitch,yaw,roll));kind.mesh.setMatrixAt(i,matrix.compose(at,turn,size.setScalar(s)));kind.beat.array[i]=f.beat;}
 const last=f=>{const o=f.was||(f.was=[0,0,0,0]);return o;};
 // Where it was a moment ago says which way it points.
 function swim(kind,i,f,x,y,z,dt,tilt=1){const o=last(f),vx=x-o[0],vz=z-o[2],v=hypot(vx,vz)/max(dt,.001);let yaw=o[3];if(v>.02){const want=atan2(vx,vz);yaw+=(((want-yaw+PI)%(2*PI)+2*PI)%(2*PI)-PI)*min(1,7*dt);}const pitch=v>.05?-max(-.6,min(.6,(y-o[1])/max(dt,.001)/max(v,.3)))*tilt:0;f.was=[x,y,z,yaw];lay(kind,i,f,x,y,z,yaw,pitch,0,f.size);return v;}
 let laid=false;
 return {meshes,rocks,show(on){if(on===shown)return;shown=on;for(const mesh of meshes)mesh.visible=on;},
  // Where the robot is and how hard it stirs the water (foam.swimmer).
  mind({x,y,z,speed,under,plunge}){robot.x=x;robot.y=y;robot.z=z;robot.stir=plunge?1.4:under?min(1,speed*.2):min(.6,speed*.1);},
  tick(t,dt){
   // With less motion asked for they are laid once, or all would sit in the middle of the house.
   if(!shown)return;if(dt<=0){if(laid)return;dt=1/30;}laid=true;
   small.fish.forEach((f,i)=>{const a=f.phase+t*f.pace+.5*sin(t*.31+f.phase*5),w=f.wide*(1+.18*sin(t*.4+f.phase*3)),x=f.x+sin(a)*w,z=f.z+cos(a)*w,y=min(SEA-.5,max(groundHeight(x,z)+.25,f.y+.25*sin(t*.5+f.phase)));const flee=shy(f,x,y,z,dt,1.8);f.beat+=dt*(7+30*flee);swim(small,i,f,x+f.dx,y+f.dy,z+f.dz,dt,.4);});
   silver.fish.forEach((f,i)=>{const s=f.shoal,a=s.phase+t*s.pace-f.lag*Math.sign(s.pace),tight=.75+.3*sin(t*.23+s.phase),x=s.x+sin(a)*s.rx+f.off[0]*tight+.15*sin(t*1.1+f.beat*.01+f.lag*40),z=s.z+cos(a)*s.rz+f.off[2]*tight,y=min(SEA-.45,max(groundHeight(x,z)+.5,SEA+s.y+f.off[1]*tight+.7*sin(t*.17+s.phase)));const flee=shy(f,x,y,z,dt,3);f.beat+=dt*(10+26*flee);swim(silver,i,f,x+f.dx,y+f.dy,z+f.dz,dt,.5);});
   for(const kind of kinds.slice(2))kind.fish.forEach((f,i)=>{const a=f.phase+t*f.pace,x=f.x+sin(a)*f.rx,z=f.z+cos(a)*f.rz,y=max(groundHeight(x,z)+1,f.y+.35*sin(t*.2+f.phase));f.beat+=dt*(f.still?1.5:1.7);if(f.still)lay(kind,i,f,x,y+.12*sin(f.beat),z,0,.1*sin(t*.3+f.phase),0,f.size);else{shy(f,x,y,z,dt,2.6);swim(kind,i,f,x+f.dx,y+f.dy,z+f.dz,dt,.5);}});
   // One of the silver ones leaps clear of the water near whoever swims.
   rest-=dt;if(!leap&&rest<0&&silver.fish.length){rest=9+random()*12;const a=random()*6.28,d=5+random()*6,x=robot.x+sin(a)*d,z=robot.z+cos(a)*d;if(waterDepth(x,z)>1.4){leap={x,z,yaw:random()*6.28,age:0};splash({kind:'hop',strength:.25,x,y:SEA,z});}}
   if(leap){leap.age+=dt;const k=leap.age/.95,f=silver.fish[0];if(k>=1){splash({kind:'step',strength:.8,x:leap.x+sin(leap.yaw)*1.5,y:SEA,z:leap.z+cos(leap.yaw)*1.5});leap=null;}else{f.beat+=dt*20;lay(silver,0,f,leap.x+sin(leap.yaw)*1.5*k,SEA-.1+3.3*k*(1-k),leap.z+cos(leap.yaw)*1.5*k,leap.yaw,-Math.atan(3.3*(1-2*k)/1.5),0,.26);}}
   for(const k of kinds){k.mesh.instanceMatrix.needsUpdate=true;k.beat.needsUpdate=true;}
  },
  dispose(){for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();}}};
}
