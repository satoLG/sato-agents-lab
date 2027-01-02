import * as T from '../vendor/three.module.min.js';
import {PAINT} from './coast-paint.js';
import {randomFrom} from './forest-layout.js';
import {VALLEY,groundHeight} from './mirante-layout.js';

// The town far below the lookout (ADR 0060). Nobody goes there: it is a few
// thousand flat faces in one mesh, painted with the far land's own light and
// air (coast-paint.js), with windows drawn by the shader and lit by night.
const {sin,cos,PI,abs,min,max,hypot,floor,exp}=Math;
export const TOWN={x:5,z:128};
const linear=hex=>new T.Color(hex).toArray();
const WALLS=['#efe6d2','#e6d5b8','#f3eee2','#d9c6a6','#e9c9a8','#c9d3cf','#ecd9b0'].map(linear),ROOFS=['#b5573c','#a24a36','#7f5a4c','#5f7486','#8c6a52','#4f5f6c','#c06a45'].map(linear),LEAVES=['#3f7434','#4f8638','#5f9440','#376a3c','#739f48'].map(linear);
// The streets bend with the valley, and the river with them.
const bend=x=>.0016*(x-TOWN.x)**2,river=x=>157+9*sin(x*.022+.6)+bend(x)*.5;
export function townPlan(){
 const random=randomFrom(5150),houses=[];
 for(const [k,street] of [88,102,116,130,144,178,194].entries())for(let x=-78;x<92;x+=5+2.6*random())for(const side of [-1,1]){
  const far=hypot((x-TOWN.x)*.72,street-TOWN.z),z=street+bend(x)+side*(4.1+.8*random());if(abs(z-river(x))<7||abs(x-avenue(z))<4.6||random()>1.12-far*.0135)continue;
  const middle=exp(-((far/26)**2)),tall=random()<middle*.55,high=tall?6+7*random()*middle:2.3+1.7*random()+middle*1.6;
  houses.push({x:x+random(),z,wide:tall?4.2+random():3+1.5*random(),deep:tall?4.4:3.2+.9*random(),high,flat:tall,turn:-.0032*(x-TOWN.x)+(random()-.5)*.06+(random()<.3?PI/2:0),seed:200+k*100+x});
 }
 return houses;
}
// The way down from the barriers goes straight through it.
export const avenue=z=>-4.9+(TOWN.x+4.9)*min(1,max(0,(z-66)/60));
export function createTown({uniforms},share=1){
 const position=[],normal=[],tone=[],wall=[],index=[];
 const face=(points,n,colour,panes=null)=>{const first=position.length/3;points.forEach((p,i)=>{position.push(...p);normal.push(...n);tone.push(...colour);wall.push(...panes?panes[i]:[0,0,-1]);});for(let i=1;i<points.length-1;i++)index.push(first,first+i,first+i+1);};
 const random=randomFrom(88);
 for(const {x,z,wide,deep,high,flat,turn,seed} of townPlan()){
  const y=groundHeight(x,z)-.4,c=cos(turn),s=sin(turn),at=(a,h,b)=>[x+a*c+b*s,y+h,z-a*s+b*c],to=(a,b)=>[a*c+b*s,0,b*c-a*s],W=wide/2,D=deep/2,H=high+.4,colour=WALLS[floor(random()*WALLS.length)],roof=ROOFS[floor(random()*ROOFS.length)],up=flat?0:.34*wide+.3;
  for(const [a0,b0,a1,b1,na,nb] of [[-W,D,W,D,0,1],[W,D,W,-D,1,0],[W,-D,-W,-D,0,-1],[-W,-D,-W,D,-1,0]]){const long=hypot(a1-a0,b1-b0);face([at(a0,0,b0),at(a1,0,b1),at(a1,H,b1),at(a0,H,b0)],to(na,nb),colour,[[0,-.5,seed],[long,-.5,seed],[long,H-.5,seed],[0,H-.5,seed]]);}
  if(flat){face([at(-W,H,D),at(W,H,D),at(W,H,-D),at(-W,H,-D)],[0,1,0],linear('#b9b2a4'));const t=.8;for(const [a0,b0,a1,b1,na,nb] of [[-t,t,t,t,0,1],[t,t,t,-t,1,0],[-t,-t,-t,t,-1,0],[t,-t,-t,-t,0,-1]])face([at(a0,H,b0),at(a1,H,b1),at(a1,H+1.1,b1),at(a0,H+1.1,b0)],to(na,nb),colour);face([at(-t,H+1.1,t),at(t,H+1.1,t),at(t,H+1.1,-t),at(-t,H+1.1,-t)],[0,1,0],linear('#8f8b82'));continue;}
  // Two slopes over the walls, and the gables under them.
  const e=.35,n=hypot(up,W+e),ny=(W+e)/n,nx=up/n,lo=H-.2;
  for(const q of [-1,1]){const way=to(q*nx,0);face(q>0?[at(W+e,lo,D+e),at(W+e,lo,-D-e),at(0,H+up,-D-e),at(0,H+up,D+e)]:[at(-W-e,lo,-D-e),at(-W-e,lo,D+e),at(0,H+up,D+e),at(0,H+up,-D-e)],[way[0],ny,way[2]],roof);face(q>0?[at(-W,H,D),at(W,H,D),at(0,H+up-.1,D)]:[at(W,H,-D),at(-W,H,-D),at(0,H+up-.1,-D)],to(0,q),colour);}
 }
 // Streets, the avenue with its bridge, and the river: bands on the ground.
 const band=(line,half,colour,lift,flat)=>{for(let i=0;i<line.length-1;i++){const quad=[];for(const k of [i,i+1]){const [x,z]=line[k],[ax,az]=line[max(0,k-1)],[bx,bz]=line[min(line.length-1,k+1)],l=hypot(bx-ax,bz-az)||1,px=(bz-az)/l*half,pz=-(bx-ax)/l*half;quad.push([x+px,flat??groundHeight(x+px,z+pz)+lift,z+pz],[x-px,flat??groundHeight(x-px,z-pz)+lift,z-pz]);}const [a,b,c,d]=quad;face([a,c,d,b],[0,1,0],colour);}};
 const steps=(from,to,by)=>Array.from({length:Math.round((to-from)/by)+1},(_,i)=>from+i*by);
 for(const z of [88,102,116,130,144,178,194])band(steps(-80,94,6).map(x=>[x,z+bend(x)]),1.5,linear('#a39c90'),.3);
 band(steps(-150,162,8).map(x=>[x,river(x)]),4.6,linear('#7fb9cc'),0,VALLEY+1.35);band(steps(-150,162,8).map(x=>[x,river(x)]),5.8,linear('#c9bd97'),0,VALLEY+1.2);
 band(steps(74,212,6).map(z=>[avenue(z),z]),2,linear('#9b958b'),.36);{const z=river(TOWN.x),x=TOWN.x;band([[x,z-7],[x,z],[x,z+7]],2.1,linear('#cfc7b6'),0,VALLEY+2.3);for(const e of [-2,2])band([[x+e,z-7],[x+e,z],[x+e,z+7]],.18,linear('#e9e2d2'),0,VALLEY+2.8);}
 // Round trees in its gardens and, closer together, on the slopes below the road.
 const ball=new T.IcosahedronGeometry(1,share<1?0:1),bp=ball.attributes.position,tree=(x,z,r)=>{const y=groundHeight(x,z),colour=LEAVES[floor(random()*LEAVES.length)],first=position.length/3,k=.85+.3*random();for(let i=0;i<bp.count;i++){const a=bp.getX(i),b=bp.getY(i),c=bp.getZ(i);position.push(x+a*r,y+r*.95+b*r*1.1,z+c*r);normal.push(a,b*.9+.1,c);tone.push(...colour.map(v=>v*k*(.72+.28*(b*.5+.5))));wall.push(0,0,-1.5);index.push(first+i);}},bush=(x,z,r)=>{tree(x,z,r);for(let i=0;i<(share<1?2:3);i++){const a=random()*PI*2;tree(x+cos(a)*r*.85,z+sin(a)*r*.85,r*(.5+.3*random()));}};
 for(let k=0;k<430*share;k++){const x=-95+205*random(),z=76+150*random(),far=hypot(x-TOWN.x,z-TOWN.z);if(abs(z-river(x))<7.5||abs(x-avenue(z))<3.6||[88,102,116,130,144,178,194].some(s=>abs(z-s-bend(x))<(far<70?2.6:0)))continue;tree(x,z,1.1+1.1*random());}
 for(let k=0;k<210*share;k++){const x=-62+124*random(),z=45+34*random();if(abs(x+4.5)<5.5||x>-2&&x<30&&random()<.8)continue;bush(x,z,1.5+1.3*random());}
 ball.dispose();
 // A mast on the hill behind, with its red light.
 {const x=-46,z=205,y=groundHeight(x,z);for(const [a,b] of [[-.8,0],[.8,0]])face([[x+a-.1,y,z+b],[x+a+.1,y,z+b],[x+.08,y+22,z],[x-.08,y+22,z]],[0,0,-1],linear('#c95b48')),index.push(...index.slice(-6).reverse());face([[x+.35,y+21.6,z],[x-.35,y+21.6,z],[x-.35,y+22.3,z],[x+.35,y+22.3,z]],[0,0,-1],linear('#ff4a38'),[0,1,2,3].map(()=>[0,0,-3]));}

 const geometry=new T.BufferGeometry();for(const [name,list] of [['position',position],['normal',normal],['tone',tone],['wall',wall]])geometry.setAttribute(name,new T.Float32BufferAttribute(list,3));geometry.setIndex(index);geometry.computeBoundingSphere();
 const material=new T.MeshBasicMaterial({color:'#ffffff'});material.userData.keepsLight=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{uForestNight:uniforms.uForestNight,cameraLocal:uniforms.cameraLocal});
  shader.vertexShader=`attribute vec3 tone,wall;varying vec3 vTone,vWall,vSpot,vFace;\n${shader.vertexShader}`.replace('#include <begin_vertex>','#include <begin_vertex>\nvTone=tone;vWall=wall;vSpot=position;vFace=normal;');
  shader.fragmentShader=`uniform float uForestNight;uniform vec3 cameraLocal;varying vec3 vTone,vWall,vSpot,vFace;\n${PAINT}\n${shader.fragmentShader}`.replace('#include <color_fragment>',`
   float day=1.-uForestNight,away=length(cameraLocal-vSpot);vec3 face=normalize(vFace),t=vTone,glow=vec3(0.);
   if(vWall.z>-.5){
    // Windows, as long as a pixel is smaller than one.
    vec2 cell=vWall.xy/vec2(1.15,1.5),in01=fract(cell);float pixel=max(fwidth(cell.x),fwidth(cell.y)),clear=smoothstep(.75,.3,pixel),pane=step(.27,in01.x)*step(in01.x,.73)*step(.3,in01.y)*step(in01.y,.78)*step(0.,cell.y);
    float on=step(.48,fract(sin(dot(floor(cell),vec2(12.99,78.23))+floor(vWall.z*7.))*437.58));
    t=mix(t,vec3(.1,.16,.21),mix(.16,pane,clear)*.85);glow=vec3(1.,.5,.13)*on*mix(.2,pane,clear)*.85*uForestNight;
   }
   else if(vWall.z<-1.2&&vWall.z>-2.){
    // A crown: torn at its edge, and dabbed in three greens. A round face is
    // cut where it turns away, so that its flat sides never show.
    float leaf=.4*dab(vSpot*1.7)+.35*dab(vSpot*4.3+3.)+.25*dab(vSpot*9.1),turned=dot(face,normalize(cameraLocal-vSpot)),fine=exp(-away*.012);
    if(turned<mix(.12,.1+.34*dab(vSpot*3.7+1.)+.34*dab(vSpot*10.3),fine))discard;
    t*=mix(1.,.72+.56*smoothstep(.38,.6,leaf+.2*(face.y-.3)),fine);
   }
   t*=mix(vec3(.5,.6,.79),vec3(1.16,1.08,.93),smoothstep(-.12,.6,dot(face,sunwards)));
   diffuseColor=vec4(nightTone(t,face,day)+glow+(vWall.z<-2.5?vTone*(.4+uForestNight):vec3(0.)),1.);`)
   .replace('#include <fog_fragment>','gl_FragColor.rgb=hazed(gl_FragColor.rgb,away,vSpot.y,day,exteriorBrightness);');
 };
 material.customProgramCacheKey=()=>'overlook-town-v3';
 const mesh=new T.Mesh(geometry,material);mesh.name='overlook-town';mesh.userData.dynamic=true;
 return {mesh,dispose(){geometry.dispose();material.dispose();}};
}
