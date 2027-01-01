import * as T from '../vendor/three.module.min.js';

// What the robot stirs up as it moves: puffs of dust, sand or spray under its
// feet, rings as it leaps, lands and hits, a streak behind a dash, the blur of
// its feet when they spin and a soft shadow under it, which tells how high it
// is. Everything is made once and reused; nothing here costs a frame at rest.
const FOLDS=8,PUFFS=72,RINGS=6,TRAIL=16,DARK='#0b1a22';
const {random,sin,cos,min,max,PI}=Math;
const ringVertex=`varying vec2 vAt;void main(){vAt=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
// One drawn stroke that opens and thins out; `uGap` breaks it into lines.
const ringFragment=`varying vec2 vAt;uniform vec3 uColor;uniform float uAge,uGap;
void main(){float d=length(vAt),a=atan(vAt.y,vAt.x),edge=.94-.05*sin(a*3.+uAge*4.)*uAge,wide=mix(.4,.03,uAge);
 float line=smoothstep(edge-wide,edge-wide*.55,d)*(1.-smoothstep(edge-.02,edge,d));
 line*=mix(1.,step(.35+.5*uAge,abs(sin(a*uGap*.5+1.3*sin(a*3.)))),step(.5,uGap));
 float alpha=line*(1.-smoothstep(.55,1.,uAge));if(alpha<.01)discard;gl_FragColor=vec4(uColor,alpha);
 #include <colorspace_fragment>
}`;
export function createRobotFx(world){
 const group=new T.Group();group.name='robot-fx';world.add(group);
 const basic=(color,more)=>new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,...more}),up=new T.Vector3(0,0,1),onBack=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-PI/2),v=new T.Vector3(),q=new T.Quaternion(),m=new T.Matrix4(),size=new T.Vector3(),color=new T.Color();
 // Puffs: small round clouds that swell, drift and shrink away.
 const puffs=new T.InstancedMesh(new T.IcosahedronGeometry(1,2),new T.MeshLambertMaterial({color:'#ffffff',emissive:'#ffffff',emissiveIntensity:.12,transparent:true,opacity:.72,depthWrite:false}),PUFFS);puffs.name='robot-puffs';puffs.frustumCulled=false;puffs.instanceMatrix.setUsage(T.DynamicDrawUsage);
 for(let i=0;i<PUFFS;i++){puffs.setColorAt(i,color.set('#ffffff'));puffs.setMatrixAt(i,m.makeScale(0,0,0));}
 const bits=Array.from({length:PUFFS},()=>({age:1,life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,size:0,fall:0,floor:-1e9}));let next=0,alive=0;
 group.add(puffs);
 const rings=Array.from({length:RINGS},()=>{const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({vertexShader:ringVertex,fragmentShader:ringFragment,transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{uColor:{value:new T.Color()},uAge:{value:1},uGap:{value:0}}}));mesh.name='robot-ring';mesh.visible=false;mesh.renderOrder=6;group.add(mesh);return {mesh,age:1,life:1,from:0,to:1};});let ringAt=0;
 // The streak: a ribbon through where the robot has just been.
 const ribbon=new T.BufferGeometry(),path=new Float32Array(TRAIL*2*3),fade=new Float32Array(TRAIL*2),faces=[];for(let i=0;i<TRAIL-1;i++)faces.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
 ribbon.setAttribute('position',new T.BufferAttribute(path,3).setUsage(T.DynamicDrawUsage));ribbon.setAttribute('fade',new T.BufferAttribute(fade,1).setUsage(T.DynamicDrawUsage));ribbon.setIndex(faces);
 const streak=new T.Mesh(ribbon,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{uColor:{value:new T.Color('#7fd4ff')}},
  vertexShader:'attribute float fade;varying float vFade;varying float vSide;void main(){vFade=fade;vSide=float(gl_VertexID%2)*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying float vFade;varying float vSide;uniform vec3 uColor;void main(){float a=vFade*(.35+.65*smoothstep(.25,.9,abs(vSide)))*.6;gl_FragColor=vec4(uColor*a,a);}'}));streak.name='robot-streak';streak.frustumCulled=false;streak.visible=false;streak.renderOrder=5;group.add(streak);
 const trail=[];
 // The blur of the feet as they spin, and the shadow.
 const blade=new T.PlaneGeometry(2,2),blur=(()=>{const mesh=new T.Mesh(blade,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{uAmount:{value:0},uTurn:{value:0}},vertexShader:ringVertex,fragmentShader:`varying vec2 vAt;uniform float uAmount,uTurn;
void main(){float d=length(vAt),a=atan(vAt.y,vAt.x)-uTurn;float arcs=pow(abs(cos(a+.5*(1.-d))),5.),rim=smoothstep(.8,.93,d)*(1.-smoothstep(.95,1.,d));
 float alpha=uAmount*(smoothstep(.12,.4,d)*(1.-smoothstep(.93,1.,d))*(.07+.5*arcs)+rim*(.18+.5*arcs));if(alpha<.01)discard;gl_FragColor=vec4(vec3(.95,.985,1.),alpha);
 #include <colorspace_fragment>
}`}));mesh.name='robot-propeller';mesh.visible=false;mesh.renderOrder=4;group.add(mesh);return mesh;})();
 const soft=new Uint8Array(64*64*4);for(let y=0;y<64;y++)for(let x=0;x<64;x++){const d=Math.hypot(x-31.5,y-31.5)/31.5,a=max(0,1-d),i=(y*64+x)*4;soft[i]=soft[i+1]=soft[i+2]=255;soft[i+3]=255*a*a*(3-2*a);}
 const round=new T.DataTexture(soft,64,64);round.needsUpdate=true;round.magFilter=T.LinearFilter;
 // The shadow is a small cloth laid over whatever is there, right under the
 // soles: on a cushion, over a step, down a slope. It thins out where the ground
 // drops away, as over the edge of a bed.
 const lattice=new T.PlaneGeometry(2,2,FOLDS,FOLDS).rotateX(-PI/2),lie=lattice.attributes.position,flat=lie.array.slice(),tones=new Float32Array(lie.count*4).fill(1);lattice.setAttribute('color',new T.BufferAttribute(tones,4));
 const shadow=new T.Mesh(lattice,basic(DARK,{map:round,vertexColors:true,opacity:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4}));shadow.frustumCulled=false;const laid={x:NaN,z:NaN,floor:0,wide:0};shadow.name='robot-shadow';shadow.visible=false;shadow.renderOrder=2;group.add(shadow);

 function puff(x,y,z,{size=.12,life=.5,vx=0,vy=.5,vz=0,color:tint='#ffffff',fall=0,floor=-1e9}={}){
  const i=next;next=(next+1)%PUFFS;Object.assign(bits[i],{age:0,life,x,y,z,vx,vy,vz,size,fall,floor});puffs.setColorAt(i,color.set(tint));puffs.instanceColor.needsUpdate=true;
 }
 // A burst of them outwards along the ground.
 function burst(x,y,z,count,{speed=1.6,rise=.6,size=.13,life=.5,color='#ffffff',fall=0,spread=.15,way=null,floor=-1e9}={}){
  for(let i=0;i<count;i++){const a=way===null?(i+random()*.7)/count*PI*2:way+(random()-.5)*1.5,k=.6+.7*random();puff(x+sin(a)*spread,y+.05,z+cos(a)*spread,{vx:sin(a)*speed*k,vz:cos(a)*speed*k,vy:rise*(.5+random()),size:size*(.65+.7*random()),life:life*(.7+.6*random()),color,fall,floor});}
 }
 // `facing`: the way the ring looks; none lays it flat.
 function ring(x,y,z,{from=.2,to=1,life=.35,color='#ffffff',gap=0,facing=null}={}){
  const one=rings[ringAt];ringAt=(ringAt+1)%RINGS;one.age=0;Object.assign(one,{life,from,to});one.mesh.position.set(x,y,z);one.mesh.quaternion.setFromUnitVectors(up,facing?v.copy(facing).normalize():v.set(0,1,0));
  const u=one.mesh.material.uniforms;u.uColor.value.set(color);u.uGap.value=gap;one.mesh.visible=true;
 }
 return {group,puff,burst,ring,
  // Each frame: the robot's rig, the floor under it and around it, how strongly its shadow
  // shows, whether a dash leaves its streak and how much of the blades' blur shows.
  step(dt,{rig,floor=0,footing=null,shade=0,dash=false,blur:seen=1}){
   alive=0;
   for(let i=0;i<PUFFS;i++){
    const b=bits[i];if(b.age>=b.life){if(b.size){b.size=0;m.makeScale(0,0,0);puffs.setMatrixAt(i,m);alive++;}continue;}
    b.age+=dt;alive++;const drag=Math.exp(-dt*(b.fall?.6:3.4));b.vx*=drag;b.vz*=drag;b.vy=b.fall?b.vy-b.fall*dt:b.vy*drag;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;if(b.y<b.floor)b.age=b.life;
    const k=min(1,b.age/b.life),s=b.size*(b.fall?1-k*k:min(1,k*5+.45)*(1-k*k));m.compose(v.set(b.x,b.y,b.z),q.identity(),size.setScalar(max(0,s)));puffs.setMatrixAt(i,m);
   }
   if(alive)puffs.instanceMatrix.needsUpdate=true;puffs.visible=alive>0;
   for(const one of rings){if(!one.mesh.visible)continue;one.age+=dt;const k=one.age/one.life;if(k>=1){one.mesh.visible=false;continue;}one.mesh.material.uniforms.uAge.value=k;one.mesh.scale.setScalar(one.from+(one.to-one.from)*(1-(1-k)**3));}
   const p=rig.root.position;
   if(dash)trail.unshift({x:p.x,y:p.y+1.1,z:p.z,age:0});
   for(const t of trail)t.age+=dt;while(trail.length&&(trail.length>TRAIL||trail.at(-1).age>.26))trail.pop();
   streak.visible=trail.length>1;
   if(streak.visible){
    for(let i=0;i<TRAIL;i++){const t=trail[min(i,trail.length-1)],k=i>=trail.length?0:1-t.age/.26,wide=.62*(.35+.65*k);path.set([t.x,t.y+wide,t.z,t.x,t.y-wide,t.z],i*6);fade[i*2]=fade[i*2+1]=max(0,k);}
    ribbon.attributes.position.needsUpdate=ribbon.attributes.fade.needsUpdate=true;
   }
   const gait=rig.gait,on=min(1,max(0,Math.abs(gait?.rate||0)-5)/10)*min(1,gait?.blade||0)*seen;blur.visible=on>.01&&rig.root.visible;
   // Its arcs trail behind the two blades: this disc lies on its back, so its
   // angles run from the robot's right toward what is behind it.
   if(blur.visible){v.addVectors(rig.feet[0].mesh.position,rig.feet[1].mesh.position).multiplyScalar(.5);v.y+=.06;blur.position.copy(rig.root.localToWorld(v));blur.quaternion.copy(rig.root.quaternion).multiply(onBack);blur.scale.setScalar(.6);blur.material.uniforms.uAmount.value=on;blur.material.uniforms.uTurn.value=gait.spin-.42;}
   const high=max(0,p.y-floor);shadow.visible=shade>.01&&rig.root.visible;
   if(shadow.visible){
    const wide=.82+.12*min(4,high);shadow.position.set(p.x,floor,p.z);shadow.material.opacity=shade*(.42/(1+high*.28));
    if(Math.abs(p.x-laid.x)+Math.abs(p.z-laid.z)+Math.abs(floor-laid.floor)+Math.abs(wide-laid.wide)>.01||laid.x!==laid.x){
     Object.assign(laid,{x:p.x,z:p.z,floor,wide});
     for(let i=0;i<lie.count;i++){const x=flat[i*3]*wide,z=flat[i*3+2]*wide,inside=flat[i*3]**2+flat[i*3+2]**2<1.2,y=inside&&footing?footing(p.x+x,p.z+z)-floor:0;lie.setXYZ(i,x,max(-.5,min(.5,y))+.012,z);tones[i*4+3]=1-min(1,max(0,Math.abs(y)-.22)/.18);}
     lie.needsUpdate=lattice.attributes.color.needsUpdate=true;
    }
   }
  },
  clear(){for(const b of bits)b.age=b.life;for(const one of rings)one.mesh.visible=false;trail.length=0;}};
}
