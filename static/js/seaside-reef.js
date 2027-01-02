import * as T from '../vendor/three.module.min.js';
import {randomFrom} from './forest-layout.js';
import {SEA,groundHeight,shoreDistance} from './seaside-layout.js';
import {coastDistance} from './coast-map.js';
import {SUNK} from './sea-air.js';

// Life on the shelf round the island: layered rocks, an arch, corals in plates,
// branches, tubes and domes, kelp and sea grass, starfish. It thins out as the
// bed falls away, and past that there is only sand and open water.
//
// Everything is modelled here from a few rounded shapes, painted by vertex, and
// baked into one mesh for each stretch of the shore, so that the whole reef is
// a handful of draws. Nothing is loaded for it.
const {PI,sin,cos,min,max,hypot,abs,pow}=Math;
export const ARCH={x:-25,z:-43.5,turn:.5};
const rgb=hex=>{const c=new T.Color(hex);return [c.r,c.g,c.b];},mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),smooth=(v,a,b)=>{const t=min(1,max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
const PLATES=[['#1f6f9c','#57b6d6'],['#2b5fa8','#8fc3ee'],['#23807f','#8fe0cb'],['#7a4f9e','#d3a7e6'],['#b8643f','#f5bd83']].map(pair=>pair.map(rgb));
const BRANCHES=[['#c2455f','#ffc0b5'],['#d8783a','#ffe0a3'],['#8d4fa8','#f0c4f4'],['#c9a23c','#fff0b8'],['#2f8f93','#c5f5e2']].map(pair=>pair.map(rgb));
const TUBES=[['#d99a2f','#ffe08a'],['#a84d83','#f6b3d0'],['#4a7fc0','#bfe3fa']].map(pair=>pair.map(rgb));
const DOMES=[['#8d9a3a','#d9dd84'],['#b9724d','#f2c495'],['#3e8a78','#a5e0bd']].map(pair=>pair.map(rgb));
const KELP=[['#2c6a33','#9fae3a'],['#3a7a3c','#c9b244'],['#4d7431','#d99b3e']].map(pair=>pair.map(rgb));
const ROCK=['#7d5f45','#a98258','#c9a26d','#8c6a50','#dcbd88'].map(rgb);

// A pile of triangles that grows: position, normal, colour and how freely each
// vertex sways. `place` puts what follows somewhere.
function heap(){
 const position=[],normal=[],tint=[],sway=[],index=[];let base=new T.Matrix4(),turn=new T.Matrix3();const v=new T.Vector3(),n=new T.Vector3();
 return {position,normal,tint,sway,index,
  place(x,y,z,yaw=0,size=1,tilt=0,tip=0){base=new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(tilt,yaw,tip,'YXZ')),new T.Vector3(size,size,size));turn=new T.Matrix3().getNormalMatrix(base);},
  // A sheet of `rows` by `cols` points; `at(u,v)` gives a point, `dye(u,v,p)` its colour.
  sheet(rows,cols,at,dye,{wave=()=>0,closed=false}={}){
   const start=position.length/3,pts=[];
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++)pts.push(at(i/cols,j/rows));
   const get=(i,j)=>{if(closed)i=(i+cols)%cols;return pts[min(rows,max(0,j))*(cols+1)+min(cols,max(0,i))];};
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const p=pts[j*(cols+1)+i],a=get(i+1,j),b=get(i-1,j),c=get(i,j+1),d=get(i,j-1);
    n.set((a[1]-b[1])*(c[2]-d[2])-(a[2]-b[2])*(c[1]-d[1]),(a[2]-b[2])*(c[0]-d[0])-(a[0]-b[0])*(c[2]-d[2]),(a[0]-b[0])*(c[1]-d[1])-(a[1]-b[1])*(c[0]-d[0]));
    if(n.lengthSq()<1e-12)n.set(0,j?1:-1,0);n.normalize().applyMatrix3(turn).normalize();v.set(...p).applyMatrix4(base);
    position.push(v.x,v.y,v.z);normal.push(n.x,n.y,n.z);tint.push(...dye(i/cols,j/rows,p));sway.push(wave(i/cols,j/rows));
   }
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const a=start+j*(cols+1)+i,b=a+cols+1;index.push(a,a+1,b,a+1,b+1,b);}
  },
  geometry(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('tint',new T.Uint8BufferAttribute(tint.map(c=>Math.round(255*pow(min(1,max(0,c)),.5))),3,true));g.setAttribute('sway',new T.Float32BufferAttribute(sway,1));g.setIndex(index);g.computeBoundingSphere();return g;}};
}
// A turned shape: `profile` is [radius, height] from bottom to top, bent by `bend(a,v)`.
function turned(h,cols,profile,dye,bend=()=>1,wave){
 const rows=profile.length-1;h.sheet(rows,cols,(u,v)=>{const a=-u*PI*2,[r,y]=profile[Math.round(v*rows)],k=bend(a,v);return [sin(a)*r*k,y,cos(a)*r*k];},dye,{closed:true,wave});
}
// A limb from one point to another, thinner at its end and round there.
function limb(h,a,b,ra,rb,dye,cols=6){
 const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=hypot(dx,dy,dz),d=[dx/l,dy/l,dz/l],s=abs(d[1])>.95?[1,0,0]:[d[2]/hypot(d[0],d[2]),0,-d[0]/hypot(d[0],d[2])],t=[d[1]*s[2]-d[2]*s[1],d[2]*s[0]-d[0]*s[2],d[0]*s[1]-d[1]*s[0]];
 const steps=[[0,ra],[.9,rb*1.06],[1,rb*.72],[1+rb*.5/l,0]];
 h.sheet(3,cols,(u,v)=>{const [k,r]=steps[Math.round(v*3)],q=u*PI*2,c=cos(q)*r,e=sin(q)*r;return [0,1,2].map(i=>a[i]+d[i]*l*k+s[i]*c+t[i]*e);},(u,v)=>dye(v),{closed:true});
}

const MAKE={
 // Stacked tables, each with a wavy rim, pale at its edge.
 plates(h,r,[low,high]){
  const count=3+Math.floor(r()*3);let y=.1,x=0,z=0;
  for(let i=0;i<count;i++){const wide=(.95-.13*i)*(.7+.5*r()),phase=r()*9,lift=.1+.1*r();
   h.sheet(4,14,(u,v)=>{const a=u*PI*2,edge=1+.11*sin(a*3+phase)+.06*sin(a*7+phase*2),under=v<.5,k=under?v*2:2-v*2;return [x-sin(a)*wide*edge*pow(k,.8),y+lift*k*k+(under?-.055*(1-k):.0)+(v===.5?.015:0)+.03*sin(a*5+phase)*k,z+cos(a)*wide*edge*pow(k,.8)];},
    (u,v)=>{const k=v<.5?v*2:2-v*2;return v<.5?mix(low,[.02,.06,.12],.35):mix(low,high,.25+.75*smooth(k,.35,1)+.1*sin(u*40)*k);},{closed:true});
   limb(h,[x,y-.35,z],[x,y+.02,z],.14,.1,()=>low,5);x+=(r()-.5)*.55;z+=(r()-.5)*.55;y+=.2+.15*r();}
 },
 branches(h,r,[low,high]){
  const grow=(at,dir,len,thick,deep)=>{const to=at.map((v,i)=>v+dir[i]*len);limb(h,at,to,thick,thick*.72,v=>mix(low,high,deep>1?smooth(v,.3,1):.12*v+.14*deep),deep>1?4:5);if(deep>1)return;
   const n=2+(r()<.6?1:0),spin=r()*6;for(let i=0;i<n;i++){const a=spin+i*6.283/n,s=.62+.25*r(),d=[dir[0]*.55+sin(a)*s,dir[1]*.75+.28,dir[2]*.55+cos(a)*s],l=hypot(...d);grow(to,d.map(v=>v/l),len*(.72+.2*r()),thick*.74,deep+1);}};
  const n=3+Math.floor(r()*2);for(let i=0;i<n;i++){const a=i*6.283/n+r(),s=.35+.3*r();grow([sin(a)*.1,-.08,cos(a)*.1],[sin(a)*s,.85,cos(a)*s],.3+.12*r(),.085,0);}
 },
 tubes(h,r,[low,high]){
  const n=5+Math.floor(r()*4);for(let i=0;i<n;i++){const a=i*2.4,d=.12+.085*i*.7,tall=(.5+.75*r())*(1-.05*i),wide=.1+.05*r(),lean=.14*d,x=sin(a)*d,z=cos(a)*d;
   h.sheet(6,8,(u,v)=>{const q=-u*PI*2,steps=[[.8,0],[.82,.35],[.95,.75],[1.28,1],[1.02,1.01],[.78,.93],[.5,.5]],[w,y]=steps[Math.round(v*6)];return [x+sin(a)*lean*y*4+sin(q)*wide*w,y*tall-.05,z+cos(a)*lean*y*4+cos(q)*wide*w];},(u,v)=>v>.7?mix(low,[.03,.02,.06],smooth(v,.7,1)):mix(low,high,smooth(v,.1,.6)),{closed:true});}
 },
 // Domes with winding furrows.
 domes(h,r,[low,high]){
  for(let i=0;i<1+Math.floor(r()*3);i++){const a=r()*6.28,d=i?.55+.2*r():0,w=(i?.34:.58)*(.8+.4*r()),p=r()*9;
   h.sheet(6,14,(u,v)=>{const q=-u*PI*2,e=v*PI/2,k=1+.045*sin(q*7+4*sin(v*7+p));return [sin(a)*d+sin(q)*cos(e)*w*k,sin(e)*w*.78*k-.06,cos(a)*d+cos(q)*cos(e)*w*k];},(u,v)=>mix(low,high,.25+.35*v+.4*smooth(sin(u*PI*14+4*sin(v*7+p)),-.2,.8)),{closed:true});}
 },
 // Broad leaves that stand up in the water and wave with it.
 kelp(h,r,[low,high],tall=2.6){
  const n=6+Math.floor(r()*4);for(let i=0;i<n;i++){const a=i*2.4+r()*.6,d=.08+.2*r(),high1=tall*(.55+.5*r()),wide=.13+.07*r(),lean=.16+.3*r(),p=r()*9,face=a+1.57+(r()-.5);
   h.sheet(9,2,(u,v)=>{const s=(u-.5)*2,w=wide*pow(sin(PI*min(1,.1+v*.9)),.65)*(1+.16*sin(v*17+p)),out=d+lean*v*v*high1*.55,ruff=.05*sin(v*15+p)*abs(s);return [sin(a)*out+sin(face)*s*w+cos(face)*ruff,v*high1-.06,cos(a)*out+cos(face)*s*w-sin(face)*ruff];},
    (u,v)=>mix(mix(low,high,smooth(v,.15,1)),[.95,.9,.5],abs(u-.5)<.1?.16:0),{wave:(u,v)=>v*v*.9+v*.1});}
 },
 weed(h,r,[low,high]){
  const n=9+Math.floor(r()*6);for(let i=0;i<n;i++){const a=r()*6.28,d=.32*pow(r(),.5),t=.35+.45*r(),lean=.2*r(),f=r()*3;
   h.sheet(3,1,(u,v)=>{const w=.035*(1-v*.92)*(u-.5)*2;return [sin(a)*(d+lean*v*v)+sin(f)*w,v*t-.03,cos(a)*(d+lean*v*v)+cos(f)*w];},(u,v)=>mix(low,high,v),{wave:(u,v)=>v*v*.5});}
 },
 star(h,r,[low,high]){
  h.sheet(2,20,(u,v)=>{const a=-u*PI*2,k=pow(.5+.5*cos(a*5),1.6),w=(.07+.17*k)*(v===0?1:v===.5?.72:0);return [sin(a)*w,(v===0?0:v===.5?.05*(.6+.4*k):.085)+.01,cos(a)*w];},(u,v)=>mix(low,high,v*.8),{closed:true});
 },
 // Boulders of leaning beds, each with its own worn edge.
 rock(h,r,_,{wide=1.6,tall=1.5}={}){
  const beds=4+Math.floor(r()*2),p=r()*9,rows=beds*3;let first=Math.floor(r()*5);
  const at=j=>{const bed=Math.floor(j/3),part=j%3;return [bed,part];};
  h.sheet(rows+1,18,(u,v)=>{
   const j=Math.round(v*(rows+1)),[bed,part]=at(min(j,rows-1)),a=-u*PI*2;if(j===rows+1)return [.1*sin(p),tall*.985,.1*cos(p)];
   const y=(bed+[.04,.62,.99][part])/beds,body=pow(max(0,1-pow(y*.93,2.6)),.5),notch=[.9,1.04,.96][part],shape=1+.17*sin(a*2+p)+.09*sin(a*3-p+bed*.8)+.05*sin(a*7+bed*2.1+p),shift=.1*sin(bed*2.3+p);
   return [(sin(a)*shape*body*notch+shift)*wide,y*tall+.06*wide*sin(a+p)*y-.18,(cos(a)*shape*body*notch+shift*.6)*wide*.84];
  },(u,v,q)=>{const j=Math.round(v*(rows+1)),[bed,part]=at(min(j,rows-1)),c=ROCK[(bed+first)%5];return mix(mix(c,ROCK[4],part===1?.35:0),[.11,.17,.18],part===0?.5:.12+.1*sin(u*25+bed));},{closed:true});
 },
 // A gate of the same stone one can swim through.
 arch(h,r){
  const rows=22,p=2.3;
  h.sheet(rows,12,(u,v)=>{const a=v*PI,q=u*PI*2,worn=1+.14*sin(v*31+p)+.1*sin(q*3+v*9)+.07*sin(q*5-v*21),thick=(.95+.55*pow(abs(cos(a)),2))*worn,ry=3.1,rx=3.5,cx=-cos(a)*rx,cy=sin(a)*ry-.5;return [cx-cos(a)*cos(q)*thick,cy+sin(a)*cos(q)*thick*.86,sin(q)*thick*1.15];},
   (u,v,q)=>{const k=q[1]*1.7+.3*q[0],i=Math.floor(k),f=k-i,c=ROCK[((i%5)+5)%5];return mix(mix(c,ROCK[((i+1)%5+5)%5],smooth(f,.7,1)),[.11,.17,.18],.16);},{closed:false});
 },
};

// What grows where: in clumps about the rocks, thick on the shelf, and none in
// the way down from the cove or in the open.
export function reefPlan(share=1){
 const r=randomFrom(5113),list=[],rocks=[],shelf=(x,z)=>{const s=-shoreDistance(x,z),y=groundHeight(x,z);return y<SEA-1.5&&coastDistance(x,z)<-4?smooth(s,8,14)*smooth(s,40,27):0;};
 const add=(kind,x,z,size,extra={})=>{const y=groundHeight(x,z);if(y>SEA-1.35)return;list.push({kind,x,y,z,size,yaw:r()*6.283,pick:r(),seed:1+Math.floor(r()*2e9),...extra});};
 const stone=(x,z,wide,tall)=>{const y=groundHeight(x,z);tall=min(tall,SEA-.9-y);if(tall<.5)return;rocks.push({x,z,wide,top:y+tall-.18});list.push({kind:'rock',x,y,z,size:1,yaw:r()*6.283,pick:r(),seed:1+Math.floor(r()*2e9),wide,tall});};
 // By hand, in front of the cove: an arch and the big rocks about it.
 const {x:ax,z:az,turn}=ARCH;list.push({kind:'arch',x:ax,y:groundHeight(ax,az),z:az,size:1,yaw:turn,pick:0,seed:7});
 for(const s of [-1,1])rocks.push({x:ax+s*3.9*cos(turn),z:az-s*3.9*sin(turn),wide:1.5,top:groundHeight(ax,az)+2.6});
 for(const [x,z,w,t] of [[-5.5,-37,2.3,2.6],[-2.2,-39.5,1.5,1.7],[-34,-38,2.1,2.4],[-16,-52,2.7,3.6],[-12.6,-50.4,1.5,1.9],[6,-44,2.2,3.2],[-30,-52,1.9,2.2],[-38,-28,2.2,2.3],[17,-36,2,2.1]])stone(x,z,w,t);
 for(let i=0;i<400&&rocks.length<34;i++){const x=-66+r()*116,z=-64+r()*66,s=shelf(x,z);if(r()>s||rocks.some(o=>hypot(o.x-x,o.z-z)<7))continue;const w=.7+1.5*r()*r();stone(x,z,w,w*(.8+.6*r()));}
 const clear=(x,z,gap)=>!rocks.some(o=>hypot(o.x-x,o.z-z)<o.wide*.8+gap*.4);
 const wild=()=>{const k=r();return k<.24?'plates':k<.5?'branches':k<.66?'tubes':k<.8?'domes':k<.9?'weed':'kelp';};
 for(const o of rocks)for(let k=0;k<(5+o.wide*4)*share;k++){const a=r()*6.283,d=o.wide*(.95+.25*r())+r()*1.5,x=o.x+sin(a)*d,z=o.z+cos(a)*d;if(clear(x,z,.2))add(wild(),x,z,.55+.6*r());}
 for(let c=0;c<78*share;c++){
  const x=-64+r()*112,z=-62+r()*64;if(r()>shelf(x,z))continue;const main=wild(),n=4+r()*7,wide=1+r()*2;
  for(let k=0;k<n;k++){const a=r()*6.283,d=wide*pow(r(),.6),px=x+sin(a)*d,pz=z+cos(a)*d;if(clear(px,pz,.4))add(r()<.6?main:wild(),px,pz,.45+.75*r()*r()+.15);}
 }
 // Kelp in stands on the seaward side, and blades of sea grass on the sand.
 for(let c=0;c<26*share;c++){const x=-60+r()*104,z=-60+r()*56,y=groundHeight(x,z);if(y>SEA-3||y<SEA-8.2||coastDistance(x,z)>-4)continue;for(let k=0;k<4+r()*6;k++){const px=x+(r()-.5)*4,pz=z+(r()-.5)*4;if(clear(px,pz,.3))add('kelp',px,pz,.7+.55*r());}}
 for(let c=0;c<170*share;c++){const x=-62+r()*108,z=-58+r()*60;if(r()<shelf(x,z)*.8+.1)add('weed',x,z,.8+.6*r());}
 for(let c=0;c<70*share;c++){const x=-50+r()*84,z=-50+r()*46;if(r()<shelf(x,z))add('star',x,z,.7+.6*r());}
 return {list,rocks};
}
// What of it is in the way of who swims (ADR 0059): the rocks, the corals and
// both legs of the arch, with its span overhead. Kelp and grass give way.
const BULK={plates:[.46,.7],branches:[.32,.85],tubes:[.24,1],domes:[.36,.42]};
export function reefObstacles({list,rocks}){
 const all=rocks.map(({x,z,wide,top})=>({x,z,radius:wide*.85,top}));
 for(const {kind,x,y,z,size} of list){const [wide,tall]=BULK[kind]||[];if(wide)all.push({x,z,radius:wide*size,top:y+tall*size});}
 const {x,z,turn}=ARCH,y=groundHeight(x,z),c=2.2*cos(turn),n=2.2*sin(turn);all.push({ax:x-c,az:z+n,bx:x+c,bz:z-n,half:.95,base:y+1.75,top:y+3.4});
 return all;
}
// Short stretches: what is behind the eye or lost in the water is not drawn.
const STRETCH=16;
export function* reefSteps(share=1){
 const plan=reefPlan(share),{list,rocks}=plan,chunks=new Map();let n=0;
 const SETS={plates:PLATES,branches:BRANCHES,tubes:TUBES,domes:DOMES,kelp:KELP,weed:KELP,star:[['#d8642f','#ffb066'],['#c23f4d','#ff9d8f']].map(p=>p.map(rgb)),rock:[0],arch:[0]};
 for(const p of list){
  const key=Math.round(p.x/STRETCH)+':'+Math.round(p.z/STRETCH);if(!chunks.has(key))chunks.set(key,heap());const h=chunks.get(key),r=randomFrom(p.seed);
  const e=.5,tilt=p.kind==='star'?[-Math.atan((groundHeight(p.x,p.z-e)-p.y)/e),0]:[0,0];
  h.place(p.x,p.y,p.z,p.yaw,p.size,tilt[0]);const set=SETS[p.kind];MAKE[p.kind](h,r,set[Math.floor(p.pick*set.length)],p.kind==='kelp'?min(3.4,(SEA-p.y-.5)/p.size):p);if(++n%24===0)yield;
 }
 const pieces=[];for(const h of chunks.values()){pieces.push(h.geometry());yield;}
 return {pieces,rocks,obstacles:reefObstacles(plan)};
}

export function createReef({uniforms,shared,caustics},{pieces}){
 const material=new T.MeshBasicMaterial({color:'#ffffff',side:T.DoubleSide});material.userData.keepsLight=true;material.userData.staysWhole=true;
 material.onBeforeCompile=shader=>{Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`attribute vec3 tint;attribute float sway;varying vec3 vTint,vFace;\n${shared}\n${shader.vertexShader}`.replace('#include <begin_vertex>',`
   vec3 transformed=position;float phase=position.x*.55+position.z*.4,t=uForestTime;
   transformed.xz+=sway*vec2(.34*sin(t*.85+phase+position.y*.9)+.1*sin(t*1.9+position.y*2.+phase*2.),.26*cos(t*.7+phase*1.3+position.y*.8));
   vTint=tint*tint;vFace=normal;vForest=transformed;`);
  shader.fragmentShader=`uniform vec3 cameraLocal;varying vec3 vTint,vFace;\n${shared}${caustics}${SUNK}\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   float day=1.-uForestNight;vec3 n=normalize(vFace),eye=normalize(cameraLocal-vForest);if(dot(n,eye)<0.)n=-n;
   // Painted in two tones, light from above, with a soft rim against the water.
   float up=n.y*.5+.5,lit=smoothstep(.42,.74,up+.12*dot(n.xz,uSun.xz));
   vec3 colour=vTint*mix(vec3(.3,.5,.66),vec3(1.12,1.1,1.),lit)+vTint*vec3(.25,.6,.62)*pow(1.-max(0.,dot(n,eye)),3.)*.7;
   colour*=mix(vec3(.16,.24,.48),vec3(1.),day);
   diffuseColor.rgb=underwater(colour,waterLevel(vForest.xz)-vForest.y,smoothstep(.1,.8,n.y));`)
   .replace('#include <fog_fragment>','if(uSunk<-.01)gl_FragColor.rgb=drowned(gl_FragColor.rgb,vForest,cameraLocal,1.-uForestNight,exteriorBrightness);else gl_FragColor.rgb=steeped(gl_FragColor.rgb,vForest,cameraLocal,1.-uForestNight,exteriorBrightness);');
 };
 material.customProgramCacheKey=()=>'seaside-reef-v3';
 const meshes=pieces.map(geometry=>{const mesh=new T.Mesh(geometry,material);mesh.name='seaside-reef';mesh.userData.dynamic=true;mesh.visible=false;return mesh;});
 pieces.forEach(p=>p.computeBoundingSphere());
 return {meshes,
  // `far`: where the water has closed over everything, and those stretches rest.
  show(eye,far){for(const mesh of meshes){const s=mesh.geometry.boundingSphere;mesh.visible=far>0&&s.center.distanceTo(eye)-s.radius<far;}},dispose(){pieces.forEach(p=>p.dispose());material.dispose();}};
}
