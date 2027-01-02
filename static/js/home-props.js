import * as T from '../vendor/three.module.min.js';
import {CURTAIN,DECK_DOOR,FRONT_DOOR,HOUSE,LINE,MAILBOX,groundHeight} from './seaside-layout.js';
import {SURFACES} from './seaside-house.js';
import {WASHING,breeze,createSheet,curtainRod,pushAside} from './home-cloth.js';

// What one can touch in the house by the sea: the front door, which opens by
// hand or gives way to whoever walks into it, the glass doors to the deck, the
// curtains, the mailbox, and the washing, which the wind and the robot stir.
// The doors and the mailbox are parts of the model (tools/blender); the cloth
// and the glass are made here. Everything is in the layout's metres.
const {PI,sin,cos,atan2,asin,acos,hypot,min,max,abs,sign,sqrt,exp}=Math;
const clamp=(x,a,b)=>min(b,max(a,x)),soft=k=>{k=clamp(k,0,1);return k*k*(3-2*k);},ease=(rate,dt)=>1-exp(-rate*dt);

// ---- the front door ---------------------------------------------------------------
// It turns about its right edge as seen from outside, in the middle of the wall.
// Its angle is 0 shut, positive out into the garden, negative into the house.
export const LEAF={x:FRONT_DOOR.x+(FRONT_DOOR.width-.05)/2,z:HOUSE.z1+HOUSE.wall/2,long:FRONT_DOOR.width-.05,wide:1.75};
// How close the robot's middle comes to the leaf before it pushes: a little
// more than it needs to stand (its radius in robot-motor.js, .45 here).
const TOUCH=.47;
// How far a body at `d` from the hinge keeps the leaf turned away from itself.
export function clearance(d,r=TOUCH,long=LEAF.long){
 if(d>=long+r)return 0;if(d<=r)return PI/2;const flat=asin(r/d);
 return d*cos(flat)<=long?flat:acos(clamp((d*d+long*long-r*r)/(2*d*long),-1,1));
}
// The leaf alone, as a thing that swings (no three.js, the tests run it).
export function createLeaf(){
 const s={angle:0,speed:0,goal:null,pushed:false,alone:0,side:0};
 return {state:s,
  // By hand: shut if it stands open, else open, away from whoever does it.
  use(robot){if(abs(s.angle)>.35&&s.goal!==0){s.goal=0;return 'shut';}s.goal=robot.z>LEAF.z?-LEAF.wide:LEAF.wide;return 'open';},
  step(dt,robot){
   const before=s.angle,dx=robot.x-LEAF.x,dz=robot.z-LEAF.z,d=hypot(dx,dz),at=atan2(dz,-dx),gap=robot.y<FRONT_DOOR.height?clearance(d):0;
   // Left ajar by a push, it swings shut once whoever pushed it has gone.
   s.alone=hypot(robot.x-FRONT_DOOR.x,robot.z-LEAF.z)>1.5?s.alone+dt:0;
   if(s.goal===null&&s.angle&&s.alone>.9)s.goal=0;
   if(s.goal!==null){const firm=s.goal?30:s.alone||gap===0?13:9;s.speed+=((s.goal-s.angle)*firm-s.speed*(s.goal?8:5.4))*dt;}
   else s.speed*=exp(-3.2*dt);
   s.angle+=s.speed*dt;
   // The robot in its way.
   s.pushed=false;
   if(!gap||!s.side)s.side=sign(s.angle-at)||1;
   if(gap){
    const least=at+s.side*gap;
    if((s.angle-least)*s.side<0){const to=clamp(least,-LEAF.wide,LEAF.wide),step=clamp(to-before,-11*dt,11*dt);s.angle=before+step;s.speed=clamp(step/dt,-5,5);s.pushed=true;if(s.goal===0||s.goal!==null&&sign(s.goal)!==s.side)s.goal=null;}
   }
   if(abs(s.angle)>LEAF.wide){s.angle=clamp(s.angle,-LEAF.wide,LEAF.wide);s.speed*=-.25;}
   // Shut: it falls into its frame.
   if(s.goal===0&&(before&&sign(before)!==sign(s.angle)||abs(s.angle)<.012&&abs(s.speed)<.5)){s.angle=s.speed=0;s.goal=null;}
   if(!before&&s.angle)return s.pushed?'pushed':'opened';if(before&&!s.angle)return 'latched';return '';
  }};
}

// ---- the doors to the deck -----------------------------------------------------------
export const SLIDE={x:HOUSE.x0-HOUSE.wall-.17,far:.9};
const doorway=(robot,room)=>abs(robot.x-SLIDE.x)<room&&abs(robot.z-DECK_DOOR.z)<DECK_DOOR.width/2+.1;

// What the page makes of glass: nearly clear when one looks straight through it,
// the sky and the light of the room on it when one looks along it.
function glassPane(night){
 const material=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,fog:false,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor});
 material.userData.keepsLight=material.userData.staysWhole=true;
 material.onBeforeCompile=shader=>{
  shader.uniforms.uNight=night;
  shader.vertexShader=`varying vec3 vPane,vPaneNormal;\n${shader.vertexShader}`.replace('#include <project_vertex>','#include <project_vertex>\nvPane=(modelMatrix*vec4(transformed,1.)).xyz;vPaneNormal=normalize(mat3(modelMatrix)*normal);');
  shader.fragmentShader=`uniform float uNight;varying vec3 vPane,vPaneNormal;\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   vec3 look=normalize(vPane-cameraPosition),n=normalize(vPaneNormal);if(dot(look,n)>0.)n=-n;
   float along=pow(1.-abs(dot(look,n)),3.);vec3 back=reflect(look,n);
   // What it mirrors: sky over a pale horizon, the deck below.
   vec3 day=mix(vec3(.62,.72,.66),mix(vec3(.93,.96,.9),vec3(.42,.68,.86),smoothstep(.02,.6,back.y)),smoothstep(-.12,.05,back.y)),dark=mix(vec3(.05,.06,.12),vec3(.12,.16,.32),smoothstep(-.1,.5,back.y));
   // Two bands of light across the pane, which slide as one walks past.
   float slant=vPane.y*.42+dot(vPane.xz,vec2(n.z,n.x))*.5+dot(look.xz,vec2(n.z,n.x))*1.6,band=fract(slant*.55),shine=smoothstep(.06,.1,band)*smoothstep(.3,.26,band)+.6*smoothstep(.36,.38,band)*smoothstep(.45,.43,band);
   diffuseColor.rgb=mix(day,dark,uNight)+shine*mix(.3,.08,uNight);
   diffuseColor.a=clamp(.07+.62*along+shine*mix(.17,.07,uNight),0.,.86);`);
 };
 material.customProgramCacheKey=()=>'seaside-glass-v1';return material;
}

// ---- cloth to draw --------------------------------------------------------------------
// Painted on both sides: two skins a hair apart, the second one inside out, so
// the ink runs round it as it does round everything else. `fine` cells across
// for each of the sheet's, on a curve through its points.
function skin(sheet,{fine=1,surface='cloth',colour,thick=.007,tile=.8}){
 const cols=(sheet.cols-1)*fine+1,{rows}=sheet,n=cols*rows,position=new Float32Array(n*6),normal=new Float32Array(n*6),color=new Float32Array(n*8),uv=new Float32Array(n*4),uv2=new Float32Array(n*4),index=[];
 const cell=(c,r)=>c>=0&&r>=0&&c<cols-1&&r<rows-1&&sheet.cell(Math.floor(c/fine),r);
 // Which way is out of the cloth at a point of its edge: there it is rounded.
 const rim=new Float32Array(n*2);let across=0,down=0;{const k=(sheet.cols*3);across=hypot(sheet.at[3]-sheet.at[0],sheet.at[4]-sheet.at[1],sheet.at[5]-sheet.at[2])/fine;down=hypot(sheet.at[k]-sheet.at[0],sheet.at[k+1]-sheet.at[1],sheet.at[k+2]-sheet.at[2]);}
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const i=r*cols+c,tint=colour(c/(cols-1),r/(rows-1)),a=cell(c-1,r-1),b=cell(c,r-1),d=cell(c-1,r),e=cell(c,r);
  rim[i*2]=(a||d)&&!(b||e)?1:(b||e)&&!(a||d)?-1:a+d>b+e?.6:a+d<b+e?-.6:0;rim[i*2+1]=(a||b)&&!(d||e)?1:(d||e)&&!(a||b)?-1:0;
  for(const j of [i,i+n]){color.set([tint.r,tint.g,tint.b,0],j*4);uv.set([c*across/tile,r*down/tile],j*2);uv2.set([(SURFACES.indexOf(surface))/32,0],j*2);}
  if(e){const p=i,q=i+1,s=i+cols,t=s+1;index.push(p,s,q,q,s,t,p+n,q+n,s+n,q+n,t+n,s+n);}
 }
 const geometry=new T.BufferGeometry();
 for(const [name,array,size] of [['position',position,3],['normal',normal,3],['color',color,4],['uv',uv,2],['uv2',uv2,2]]){const attribute=new T.BufferAttribute(array,size);if(size===3)attribute.setUsage(T.DynamicDrawUsage);geometry.setAttribute(name,attribute);}
 geometry.setIndex(index);
 const {at}=sheet,mid=new Float32Array(n*3);
 function draw(){
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
   const o=(r*cols+c)*3,c0=Math.floor(c/fine),f=(c-c0*fine)/fine,b=(r*sheet.cols+c0)*3;
   if(!f){mid[o]=at[b];mid[o+1]=at[b+1];mid[o+2]=at[b+2];continue;}
   const a=c0?b-3:b,d=b+3,e=c0+2<sheet.cols?b+6:d,f2=f*f,f3=f2*f,wa=(-f3+2*f2-f)/2,wb=(3*f3-5*f2+2)/2,wd=(-3*f3+4*f2+f)/2,we=(f3-f2)/2;
   for(let k=0;k<3;k++)mid[o+k]=at[a+k]*wa+at[b+k]*wb+at[d+k]*wd+at[e+k]*we;
  }
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
   const i=r*cols+c,o=i*3,l=c?o-3:o,g=c<cols-1?o+3:o,u=r?o-cols*3:o,w=r<rows-1?o+cols*3:o;
   let ax=mid[g]-mid[l],ay=mid[g+1]-mid[l+1],az=mid[g+2]-mid[l+2],bx=mid[w]-mid[u],by=mid[w+1]-mid[u+1],bz=mid[w+2]-mid[u+2];
   const la=1/(hypot(ax,ay,az)||1),lb=1/(hypot(bx,by,bz)||1);ax*=la;ay*=la;az*=la;bx*=lb;by*=lb;bz*=lb;
   let nx=by*az-bz*ay,ny=bz*ax-bx*az,nz=bx*ay-by*ax;const ln=1/(hypot(nx,ny,nz)||1);nx*=ln;ny*=ln;nz*=ln;
   const ex=rim[i*2],ey=rim[i*2+1],ox=(ax*ex+bx*ey)*.8,oy=(ay*ex+by*ey)*.8,oz=(az*ex+bz*ey)*.8,j=o+n*3;
   position[o]=mid[o]+nx*thick;position[o+1]=mid[o+1]+ny*thick;position[o+2]=mid[o+2]+nz*thick;position[j]=mid[o]-nx*thick;position[j+1]=mid[o+1]-ny*thick;position[j+2]=mid[o+2]-nz*thick;
   normal[o]=nx+ox;normal[o+1]=ny+oy;normal[o+2]=nz+oz;normal[j]=ox-nx;normal[j+1]=oy-ny;normal[j+2]=oz-nz;
  }
  geometry.attributes.position.needsUpdate=geometry.attributes.normal.needsUpdate=true;
 }
 draw();geometry.computeBoundingSphere();geometry.boundingSphere.radius+=.8;
 return {geometry,draw};
}
// Paint for a shape of three's own, so that it takes the house's materials.
export function painted(geometry,colour,surface='wood'){
 const n=geometry.attributes.position.count,{r,g,b}=new T.Color().setStyle(colour,T.LinearSRGBColorSpace),color=new Float32Array(n*4),uv2=new Float32Array(n*2);
 for(let i=0;i<n;i++){color.set([r,g,b,0],i*4);uv2[i*2]=SURFACES.indexOf(surface)/32;}
 geometry.setAttribute('color',new T.BufferAttribute(color,4));geometry.setAttribute('uv2',new T.BufferAttribute(uv2,2));return geometry;
}
const paint=colour=>new T.Color().setStyle(colour,T.LinearSRGBColorSpace);

export function createProps(root,house,{night,small=false,software=false}={}){
 const cues=[],cue=(name,x,z,{loud=1,pitch=1}={})=>{if(cues.length<8)cues.push({name,x,z,loud,pitch});};
 const pivot=(name,x,y,z,turn=0)=>{const group=new T.Group();group.position.set(x,y,z);group.rotation.y=turn;root.add(group);group.updateMatrixWorld(true);const mesh=house.parts[name];if(mesh){mesh.updateMatrixWorld(true);group.attach(mesh);}group.name=`prop-${name}`;return group;};
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches,robot={x:0,y:-99,z:0,vx:0,vz:0,r:.36,tall:1.02};let clock=0,known=false;

 // The front door.
 const leaf=createLeaf(),door=pivot('front-door',LEAF.x,0,LEAF.z);let creaked=-9;
 function swing(dt){
  const told=leaf.step(dt,robot),{angle,speed}=leaf.state;door.rotation.y=angle;
  if(told==='pushed'||told==='opened'){cue('doorOpen',FRONT_DOOR.x,LEAF.z,{loud:told==='pushed'?.75:.9});creaked=clock;}
  else if(told==='latched')cue('doorShut',FRONT_DOOR.x,LEAF.z,{loud:.9});
  else if(abs(speed)>1.6&&clock-creaked>1.5){creaked=clock;cue('creak',FRONT_DOOR.x,LEAF.z,{loud:.35,pitch:.9+.3*Math.random()});}
 }

 // The doors to the deck.
 const slide={open:0,speed:0,goal:0,shut:true},leaves=[-1,1].map((side,k)=>{
  const group=pivot(`deck-door-${k}`,SLIDE.x,0,DECK_DOOR.z+side*.475);group.userData.side=side;
  const glass=new T.Mesh(new T.PlaneGeometry(.82,DECK_DOOR.height-.2).rotateY(PI/2),glassPane(night));glass.position.y=DECK_DOOR.height/2+.03;glass.name=`deck-glass-${k}`;glass.userData.dynamic=true;glass.renderOrder=3;group.add(glass);return group;
 });
 function roll(dt){
  // It waits for whoever stands in the way.
  if(!slide.goal&&!slide.shut&&doorway(robot,.62)){slide.goal=1;}
  const before=slide.open;if(slide.open!==slide.goal||slide.speed){
   slide.speed+=((slide.goal-slide.open)*26-slide.speed*8.6)*dt;slide.open+=slide.speed*dt;
   if(slide.goal&&slide.open>=1||!slide.goal&&slide.open<=0||abs(slide.goal-slide.open)<.002&&abs(slide.speed)<.02){slide.open=slide.goal;slide.speed=0;}
   if(before<.97&&slide.open>=.97&&slide.goal||before>.03&&slide.open<=.03&&!slide.goal)cue('slideStop',SLIDE.x,DECK_DOOR.z,{loud:.7});
   for(const group of leaves)group.position.z=DECK_DOOR.z+group.userData.side*(.475+SLIDE.far*slide.open);
  }
  slide.shut=slide.goal?slide.open<.72:true;
 }

 // The curtains: two halves of cloth on wooden rings.
 const rod=curtainRod({half:CURTAIN.half-.06,meet:CURTAIN.meet,stack:CURTAIN.stack}),top=CURTAIN.y-.055,drop=top-CURTAIN.hem,ROWS=small||software?8:11;
 const drape={open:1,goal:1,speed:0,awake:2};
 const hem=paint('#e0953a'),cotton=paint('#f0b454');
 const halves=[-1,1].map(side=>{
  const spot=c=>{const [away,out]=rod.spot(c,drape.open);return [side*away,out+(1-drape.open)*(side<0?.03:-.012)];};
  const sheet=createSheet({cols:rod.cols,rows:ROWS,passes:6,drag:.975,place:(c,r)=>{const [x,out]=spot(c);return [x,top-drop*r/(ROWS-1),CURTAIN.z+out];}});
  const look=skin(sheet,{fine:small||software?1:2,colour:(u,v)=>v>.9?hem:cotton}),mesh=house.cloth(look.geometry,`curtain-${side<0?'left':'right'}`,'vec3(.46,.31,.2)');
  root.add(mesh);return {side,sheet,look,mesh,spot};
 });
 const ringShape=painted(new T.TorusGeometry(.034,.008,6,12),'#a9713f'),rings=new T.InstancedMesh(ringShape,house.cloth(ringShape,'curtain-ring','vec3(.4,.27,.17)').material,rod.cols+1);
 {rings.name='curtain-rings';rings.userData.dynamic=true;rings.frustumCulled=false;root.add(rings);}
 const matrix=new T.Matrix4();
 function hangCurtains(){
  let n=0;
  for(const {sheet,spot,side} of halves)for(let c=0;c<sheet.cols;c++){
   const [x,out]=spot(c);sheet.hang(c,x,top,CURTAIN.z+out);
   if(c%2===0)rings.setMatrixAt(n++,matrix.makeRotationY(PI/2+side*.18).setPosition(x,CURTAIN.y-.022,CURTAIN.z));
  }
  rings.count=n;rings.instanceMatrix.needsUpdate=true;
 }
 // Never through the wall, and down in front of the sill, which stands out of it.
 const overSill=(at,k,was)=>{pushAside(at,k,was,robot);const wall=HOUSE.z0+.022+.148*clamp((1.15-at[k+1])/.25,0,1);if(at[k+2]<wall)at[k+2]=wall;};
 function drawCurtains(dt){
  const near=robot.z<-2.2&&abs(robot.x)<2.6&&hypot(robot.vx,robot.vz)>.05;if(near)drape.awake=max(drape.awake,.5);
  if(drape.open!==drape.goal){drape.awake=2;drape.speed+=((drape.goal-drape.open)*26-drape.speed*9.6)*dt;drape.open=clamp(drape.open+drape.speed*dt,0,1);if(abs(drape.goal-drape.open)<.0015&&abs(drape.speed)<.02){drape.open=drape.goal;drape.speed=0;}}
  if(drape.awake<=0)return;drape.awake-=dt;hangCurtains();
  for(const {sheet,look} of halves){let left=still?40:1;do{if(sheet.step(dt,{keep:overSill})&&sheet.moved>.0012)drape.awake=max(drape.awake,.35);}while(--left>0);look.draw();}
 }

 // The washing, on the line the model draws between its posts.
 const [a,b]=LINE,ya=groundHeight(...a),yb=groundHeight(...b),along=hypot(b[0]-a[0],b[1]-a[1]),dir=[(b[0]-a[0])/along,(b[1]-a[1])/along],face=[-dir[1],dir[0]];
 const line=t=>[a[0]+(b[0]-a[0])*t,ya+(yb-ya)*t+1.68-.16*sin(PI*t),a[1]+(b[1]-a[1])*t];
 const washing=WASHING.map(({from,to,drop,tint,edge,surface,cut},w)=>{
  const wide=(to-from)*along,cell=small||software?.12:.09,cols=max(5,Math.round(wide/cell)+1),rows=max(5,Math.round(drop/cell)+1);
  const sheet=createSheet({cols,rows,passes:4,drag:.988,held:(c,r)=>r===0,cell:(c,r)=>cut((c+.5)/(cols-1),(r+.5)/(rows-1)),place:(c,r)=>{const [x,y,z]=line(from+(to-from)*c/(cols-1));return [x,y-.012-drop*r/(rows-1),z];}});
  const base=paint(tint),trim=paint(edge),look=skin(sheet,{surface,colour:(u,v)=>v>.94||v<.06&&w===3?trim:base}),mesh=house.cloth(look.geometry,`washing-${w}`);root.add(mesh);
  return {sheet,look,mesh,middle:line((from+to)/2)};
 });
 const pegShape=painted(new T.BoxGeometry(.022,.085,.034),'#d8a868'),pegs=new T.InstancedMesh(pegShape,house.cloth(pegShape,'washing-peg').material,WASHING.length*2);pegs.name='washing-pegs';pegs.userData.dynamic=true;root.add(pegs);
 WASHING.forEach(({from,to},w)=>[from+.018,to-.018].forEach((t,k)=>{const [x,y,z]=line(t);pegs.setMatrixAt(w*2+k,matrix.makeRotationY(atan2(-dir[1],dir[0])).setPosition(x,y+.012,z));}));pegs.computeBoundingSphere();
 let brushed=-9,flapped=6;const camera=new T.Vector3();
 function dry(dt){
  const watch=hypot(camera.x-(a[0]+b[0])/2,camera.z-(a[1]+b[1])/2);if(watch>(small?17:26)||still&&clock>1&&!robot.vx&&!robot.vz)return;
  const pace=hypot(robot.vx,robot.vz);
  for(const [w,{sheet,look,middle}] of washing.entries()){
   const close=hypot(robot.x-middle[0],robot.z-middle[2])<1.5,gust=still?0:breeze(clock,middle[0]+w);
   const wind=(i,x,y,z)=>{
    // It pulls harder at the foot of the cloth, and what passes by draws it along.
    const low=clamp((middle[1]-y)*1.2,0,1),stir=(gust*(.75+.35*sin(clock*5.3+x*4.1+y*3.7)))*(.35+.65*low);let fx=face[0]*stir,fz=face[1]*stir;
    if(close&&pace>.3){const near=exp(-((x-robot.x)**2+(z-robot.z)**2)*2.6)*2.4;fx+=robot.vx*near;fz+=robot.vz*near;}
    return [fx,0,fz];
   };
   const n=sheet.step(dt,{wind,keep:close?(at,k,was)=>pushAside(at,k,was,robot):null});if(n)look.draw();
   if(close&&pace>.35&&clock-brushed>.45&&hypot(robot.x-middle[0],robot.z-middle[2])<.75){brushed=clock;cue('rustle',middle[0],middle[2],{loud:.75,pitch:.9+.25*Math.random()});}
  }
  flapped-=dt;if(flapped<0&&!still){flapped=4+5*Math.random();const [x,,z]=line(.5);cue('flap',x,z,{loud:.5,pitch:.85+.3*Math.random()});}
 }

 // The mailbox: the door drops, the letter comes out, the flag goes up.
 const foot=groundHeight(MAILBOX.x,MAILBOX.z)+MAILBOX.height+.02,{turn}=MAILBOX,out=(across,up,ahead)=>[MAILBOX.x+across*cos(turn)+ahead*sin(turn),foot+up,MAILBOX.z-across*sin(turn)+ahead*cos(turn)];
 const flap=pivot('mail-flap',...out(0,0,.282),turn),flag=pivot('mail-flag',...out(.192,.17,.1),turn),letter=pivot('mail-letter',...out(0,.05,.04),turn),letterAt=letter.position.clone();
 const mail={open:false,age:9,clanged:true};letter.visible=false;
 const tilt=(group,x)=>{group.quaternion.setFromAxisAngle(T.Object3D.DEFAULT_UP,turn).multiply(tipped.setFromAxisAngle(across,x));},tipped=new T.Quaternion(),across=new T.Vector3(1,0,0);
 // A thing that drops, and bounces twice before it lies still.
 const bounce=k=>k<=0?0:k>=1?1:k<.5?(k/.5)**2:k<.8?1-.16*(1-((k-.65)/.15)**2):1-.04*(1-((k-.9)/.1)**2),spring=k=>k<=0?0:k>=1?1:1-exp(-6*k)*cos(9*k)*(1-k);
 // The letter comes out leaning back, its face to whoever opened the box.
 const slideOut=k=>{letter.position.set(letterAt.x+sin(turn)*.24*k,letterAt.y+.045*k,letterAt.z+cos(turn)*.24*k);tilt(letter,.75*k);};
 function post(dt){
  if(mail.open&&hypot(robot.x-MAILBOX.x,robot.z-MAILBOX.z)>3.4)useMail();
  if(mail.age>1.6)return;mail.age+=dt;const t=mail.age;
  if(mail.open){tilt(flap,1.72*bounce(t/.55));tilt(flag,1.5*spring((t-.3)/.9));const k=soft((t-.4)/.6);letter.visible=t>.12;slideOut(k);if(!mail.clanged&&t>.27){mail.clanged=true;cue('mailClank',MAILBOX.x,MAILBOX.z,{loud:.8});}}
  else{const k=1-soft(t/.35);slideOut(k);letter.visible=t<.8;tilt(flap,1.72*(1-soft((t-.3)/.42)));tilt(flag,1.5*(1-bounce((t-.15)/.6)));if(!mail.clanged&&t>.7){mail.clanged=true;cue('mailShut',MAILBOX.x,MAILBOX.z,{loud:.8});}}
 }
 function useMail(){mail.open=!mail.open;mail.age=0;mail.clanged=false;cue('mailCreak',MAILBOX.x,MAILBOX.z,{loud:.6,pitch:mail.open?1:.9});}

 const at=(x,y,z)=>new T.Vector3(x,y,z),use={
  'front-door':()=>{const did=leaf.use(robot);if(did==='shut')cue('creak',FRONT_DOOR.x,LEAF.z,{loud:.5});},
  'deck-door':()=>{slide.goal=slide.goal?0:1;if(!slide.goal&&doorway(robot,.62)){slide.goal=1;return;}cue(slide.goal?'slideOpen':'slideShut',SLIDE.x,DECK_DOOR.z);},
  curtains:()=>{drape.goal=drape.goal?0:1;drape.awake=2;cue('curtain',0,CURTAIN.z,{pitch:drape.goal?1.05:.95});},
  mailbox:useMail,
 };
 hangCurtains();for(const {look} of halves)look.draw();
 return {cues,camera,leaf,slide,drape,mail,washing,halves,
  // What is offered to whoever comes near, and whether it stands open.
  interactions:[{id:'front-door',position:at(FRONT_DOOR.x,1,LEAF.z),radius:1.35},{id:'deck-door',position:at(SLIDE.x,1,DECK_DOOR.z),radius:1.4},{id:'curtains',position:at(0,1.4,HOUSE.z0+.35),radius:1.25},{id:'mailbox',position:at(MAILBOX.x,1,MAILBOX.z),radius:1.25}].map(item=>({...item,touch:true})),
  isOpen:id=>id==='front-door'?leaf.state.goal===null?abs(leaf.state.angle)>.35:!!leaf.state.goal:id==='deck-door'?!!slide.goal:id==='curtains'?!!drape.goal:id==='mailbox'?mail.open:false,
  interact(id){if(!use[id])return false;use[id]();return true;},
  // What stops the robot: the glass doors while they are shut, and the front
  // door's leaf where it stands wide open (posts along it, so that one slides by).
  obstacles:[{minX:SLIDE.x-.05,maxX:SLIDE.x+.05,minZ:DECK_DOOR.z-.95,maxZ:DECK_DOOR.z+.95,low:true,shut:()=>slide.shut},
   ...[-1,1].flatMap(way=>[.34,.56,.78,1].map(t=>({x:LEAF.x-(LEAF.long-.03)*t*cos(LEAF.wide),z:LEAF.z+way*(LEAF.long-.03)*t*sin(LEAF.wide),radius:.03,low:true,shut:()=>leaf.state.angle*way>LEAF.wide-.03})))],
  // Once a frame, with where the robot is (feet) and how long it has been.
  step(dt,{x,y,z}){
   if(dt<=0)return;clock+=dt;const jumped=!known||hypot(x-robot.x,z-robot.z)>1.2;known=true;
   robot.vx+=((jumped?0:(x-robot.x)/dt)-robot.vx)*ease(20,dt);robot.vz+=((jumped?0:(z-robot.z)/dt)-robot.vz)*ease(20,dt);robot.x=x;robot.y=y;robot.z=z;
   swing(dt);roll(dt);drawCurtains(dt);dry(dt);post(dt);
  },
  dispose(){for(const {look} of [...halves,...washing])look.geometry.dispose();ringShape.dispose();pegShape.dispose();}};
}
