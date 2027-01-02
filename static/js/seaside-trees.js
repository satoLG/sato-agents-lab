import * as T from '../vendor/three.module.min.js';
import {randomFrom} from './forest-layout.js';
import {LAYERS} from './forest-materials.js';

// The trees and bushes of the house by the sea, as a brush would put them down:
// a clean trunk that forks, and a few round masses of green, each one smooth
// light and shade inside and ragged with leaves at its edge. They stand in for
// the forest's own models of the same names (forest-models.js), which carry
// thousands of single leaves: here fewer and simpler plants read better.
//
// A mass is an opaque ball and, over it, cards that turn to whoever looks
// (`tuft`: where the card's corner lies, its size and how round the ball is).
// Cards take the light of the ball where they stand, so only the edge shows
// them. What it all looks like is the `tufts` material of forest-materials.js.
const {PI,sin,cos,min,max,hypot,sqrt,floor}=Math;
const GOLDEN=PI*(3-sqrt(5));
const TONE={leaf:[1,1,1],spring:[1.16,1.1,.9],pine:[.5,.72,.74],bush:[.8,.92,.86]};

// Sizes in metres, for a plant of size 1. A mass: x, y, z, how wide, how high,
// its tone, how lit it is by what stands over it and, for small plants, how big
// its cards are next to a tree's. A limb: from, to (any
// number of points), and how thick at both ends.
export const TREES={
 // Two trunks from one foot under a broad crown, with small masses lower down.
 fig:{bark:'bark',dye:[.98,.9,.84],limbs:[
   [[[0,-.5,0],[.05,.7,0],[-.02,1.7,.02]],.5,.3,1],[[[-.02,1.6,.02],[-.42,3,.1],[-.62,4.9,.05]],.26,.15],[[[0,1.55,0],[.5,2.7,-.12],[.62,3.7,-.1],[.95,5,-.05]],.25,.14],
   [[[-.3,2.5,.08],[-.95,3.2,.45],[-1.35,3.7,.6]],.1,.05],[[[.52,2.8,-.12],[1.25,3.05,-.5],[1.8,3.35,-.75]],.12,.05],[[[.3,2.2,-.05],[.35,2.9,.75],[.5,3.4,1.2]],.09,.04]],
  masses:[[.1,6.1,0,2.75,1.75,'leaf',1],[-1.35,5.75,.55,1.75,1.3,'leaf',.96],[1.5,5.65,-.45,1.75,1.25,'leaf',.92],[.35,6.9,-.2,1.75,1.25,'spring',1.04],[-1.55,3.85,.65,.8,.72,'leaf',.86],[2,3.5,-.8,1.05,.92,'leaf',.8],[.55,3.5,1.35,.62,.56,'leaf',.86]]},
 // A tall pine with its green in separate clouds, and the stubs of old boughs.
 jequitiba:{bark:'bark',dye:[.86,.68,.56],limbs:[
   [[[0,-.5,0],[.03,1.6,.02],[.1,4.4,.04],[.02,7.2,0],[.05,8.7,0]],.5,.13,.7],
   [[[.08,6.6,.02],[.8,6.95,.25],[1.35,7.2,.4]],.12,.05],[[[.03,7.4,0],[-.55,7.65,-.1],[-.95,7.8,-.2]],.09,.04],[[[.08,5.5,.03],[-.55,5.8,-.35],[-1.1,6.1,-.6]],.11,.05],[[[.1,4.3,.04],[.75,4.5,-.4],[1.5,4.75,-.75]],.12,.05],
   [[[.05,5,.05],[.1,5.25,.7],[0,5.5,1.25]],.1,.05],[[[.08,3.4,.03],[-.7,3.75,.2],[-1.2,3.85,.5],[-1.75,4.15,.6]],.09,.025],[[[.04,2.5,0],[.42,2.6,.2],[.6,2.45,.32]],.07,.03],[[[.1,3.9,0],[-.1,4,-.55]],.05,.03],[[[.07,6.1,0],[.3,6.15,-.4]],.05,.03]],
  masses:[[.08,9.1,0,1.1,.95,'pine',1.05],[1.5,7.45,.45,1.45,1.15,'pine',1],[-1.1,8,-.22,.78,.66,'pine',1],[-1.3,6.3,-.7,1.05,.85,'pine',.9],[1.75,4.95,-.85,1.3,.95,'pine',.82],[-.02,5.75,1.45,.95,.76,'pine',.86]]},
 // A young, slender tree in a lighter green.
 cecropia:{bark:'bark',dye:[1.2,1.15,1.05],limbs:[
   [[[0,-.4,0],[.1,1.2,.03],[-.05,2.6,0],[.12,4.3,0]],.2,.08,.8],[[[-.02,2.2,0],[-.55,3,.2],[-.8,3.6,.3]],.08,.04],[[[0,3,0],[.5,3.5,-.25],[.95,3.9,-.4]],.07,.035]],
  masses:[[.15,5.1,0,1.45,1.25,'spring',1.04],[-.95,4.05,.35,.9,.78,'spring',.94],[1.1,4.3,-.45,.95,.8,'spring',.92]]},
 shrub:{masses:[[0,.34,0,.64,.5,'bush',1],[.5,.24,.22,.42,.34,'bush',.94],[-.42,.22,.3,.36,.3,'spring',.94]]},
 'shrub-tall':{masses:[[0,.85,0,.86,.8,'bush',1],[.66,.48,.3,.62,.54,'bush',.9],[-.6,.42,.38,.56,.48,'spring',.9],[-.1,.4,-.6,.6,.5,'bush',.86]]},
 // The garden's own: a bush that flowers (seaside-blossoms.js), what grows in a
 // pot or a window box, what climbs over the carport and the crown of a small
 // tree kept indoors.
 bloom:{masses:[[0,.24,0,.4,.3,'bush',1,.62],[.28,.16,.12,.27,.21,'bush',.94,.62],[-.25,.17,.13,.26,.21,'spring',.96,.62]]},
 posy:{masses:[[0,.08,0,.17,.14,'bush',1,.42]]},
 climber:{masses:[[0,0,0,.52,.2,'bush',1,.62],[.34,-.03,.16,.3,.15,'spring',.94,.62]]},
 potted:{masses:[[0,.3,0,.24,.21,'leaf',1,.5],[.17,.12,.09,.15,.12,'bush',.92,.5],[-.15,.15,-.08,.15,.12,'spring',.94,.5]]},
};

// A limb as a tube through its points; `foot` flares it into the ground.
function limb(out,[points,r0,r1,foot=0],dye,layer,random,sides){
 const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),length=curve.getLength(),rows=max(2,min(14,Math.round(length/.5))),frames=curve.computeFrenetFrames(rows),start=out.position.length/3,p=new T.Vector3(),n=new T.Vector3(),turn=random()*6;
 for(let j=0;j<=rows;j++){
  const t=j/rows,along=t*length;curve.getPointAt(t,p);const flare=foot*Math.exp(-max(0,along-.45)*3.2);
  for(let i=0;i<=sides;i++){
   const a=i/sides*PI*2,wobble=1+.07*sin(a*3+turn+along*1.3)+flare*(.75+.45*max(0,sin(a*(sides>7?4:3)+turn))),r=(r0+(r1-r0)*t**.8)*wobble;
   n.copy(frames.normals[j]).multiplyScalar(cos(a)).addScaledVector(frames.binormals[j],sin(a));
   out.position.push(p.x+n.x*r,p.y+n.y*r,p.z+n.z*r);out.normal.push(n.x,n.y,n.z);
   // Long soft strokes along the wood, darker at the foot and under the crown.
   out.uv.push(i/sides*max(.5,Math.round(r0*3.2)),along*.16);const k=(.8+.2*min(1,max(0,along-.3)*.8))*(.94+.1*sin(a*2+turn));out.color.push(...dye.map(v=>v*.5*k),0);out.surface.push(layer);
  }
 }
 for(let j=0;j<rows;j++)for(let i=0;i<sides;i++){const a=start+j*(sides+1)+i,b=a+sides+1;out.index.push(a,a+1,b,a+1,b+1,b);}
 // The end is closed by a point.
 const tip=out.position.length/3,last=start+rows*(sides+1);curve.getPointAt(1,p);const t=curve.getTangentAt(1);out.position.push(p.x+t.x*r1*.7,p.y+t.y*r1*.7,p.z+t.z*r1*.7);out.normal.push(t.x,t.y,t.z);out.uv.push(.5,length*.42);out.color.push(...dye.map(v=>v*.5),0);out.surface.push(layer);
 for(let i=0;i<sides;i++)out.index.push(last+i,last+i+1,tip);
}
// Half the side of a mass's cards, and how far out their leaves cover the view.
const card=(wide,high,fine=1)=>(.24+.27*min(1.5,(wide+high)/2))*fine;
export const covered=kind=>TREES[kind].masses.map(([x,y,z,wide,high,,,fine])=>[x,y,z,wide+card(wide,high,fine)*.65,high+card(wide,high,fine)*.65]);
// A mass: the ball, and the cards spread evenly over it.
function mass(out,[x,y,z,wide,high,tone,lit,fine=1],random,share){
 const dye=TONE[tone],rings=share<1?4:5,around=share<1?7:8,start=out.position.length/3;
 const add=(nx,ny,nz,k,corner,sway,u=.5,v=.5)=>{
  out.position.push(x+nx*wide*k,y+ny*high*k,z+nz*wide*k);out.root.push(x,y,z);
  const l=hypot(nx/wide,ny/high,nz/wide);out.normal.push(nx/wide/l,ny/high/l,nz/wide/l);out.tuft.push(...corner);out.uv.push(u,v);
  // Dark where masses meet and underneath, for what they keep from the sky.
  const shade=lit*(1-.2*max(0,-ny));out.color.push(...dye.map(v=>min(1,v*.5*shade)),sway);
 };
 for(let j=0;j<=rings;j++)for(let i=0;i<=around;i++){const a=i/around*PI*2,e=PI*j/rings,s=sin(e);add(s*cos(a),cos(e),s*sin(a),.9,[0,0,0,(wide+high)/2],.25);}
 for(let j=0;j<rings;j++)for(let i=0;i<around;i++){const a=start+j*(around+1)+i,b=a+around+1;if(j)out.index.push(a,a+1,b);if(j<rings-1)out.index.push(a+1,b+1,b);}
 const size=card(wide,high,fine),count=Math.round(max(14,7.5*(wide*wide+2*wide*high)/3/(size*size))*share),spin=random()*6;
 for(let i=0;i<count;i++){
  const ny=1-2*(i+.5)/count,s=sqrt(1-ny*ny),a=i*GOLDEN+spin,big=size*(.8+.45*random())*(share<1?1.4:1),turn=random()*PI*2,first=out.position.length/3;
  for(const q of [0,1,2,3]){const b=turn+(q+.5)*PI/2;add(s*cos(a),ny,s*sin(a),.9+.07*random(),[cos(b)*1.414,sin(b)*1.414,big,(wide+high)/2],.45,q===0||q===3?1:0,q<2?1:0);}
  out.index.push(first,first+1,first+2,first,first+2,first+3);
 }
 return out;
}
// The bare shapes of a kind for the baker of the ground's light: its wood, and
// the balls at the full size of the masses.
export function treeShade(){
 return [...treeModels()].flatMap(([kind,{solid,tufts}])=>{
  const {position:p,root:r,tuft:t}=tufts.attributes,balls=[],index=[];
  for(let i=0;i<p.count;i++)for(const [a,b] of [[p.getX(i),r.getX(i)],[p.getY(i),r.getY(i)],[p.getZ(i),r.getZ(i)]])balls.push(b+(a-b)/.9);
  for(let i=0;i<tufts.index.count;i+=3)if(!t.getZ(tufts.index.getX(i)))index.push(...[0,1,2].map(k=>tufts.index.getX(i+k)));
  return [{name:`${kind}|crown`,position:balls,index},...(solid?[{name:`${kind}|wood`,position:[...solid.attributes.position.array],index:[...solid.index.array]}]:[])];
 });
}
const bytes=(list,size)=>new T.BufferAttribute(Uint8Array.from(list,v=>max(0,min(255,Math.round(v*255)))),size,true);
// {solid?, tufts} for each kind, as createPlanting wants them. `share` thins
// out the cards for browsers that draw in software.
export function treeModels(share=1){
 return new Map(Object.entries(TREES).map(([kind,{bark,dye,limbs=[],masses}],k)=>{
  const random=randomFrom(811+k*97),wood={position:[],normal:[],uv:[],color:[],surface:[],index:[]},green={position:[],normal:[],root:[],tuft:[],uv:[],color:[],index:[]},made={};
  for(const one of limbs)limb(wood,one,dye,LAYERS.indexOf(bark),random,one[1]>.3?11:one[1]>.15?8:5);
  for(const one of masses)mass(green,one,random,share);
  if(limbs.length){const g=made.solid=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(wood.position,3));g.setAttribute('normal',new T.Float32BufferAttribute(wood.normal,3));g.setAttribute('uv',new T.Float32BufferAttribute(wood.uv,2));g.setAttribute('color',bytes(wood.color,4));g.setAttribute('surface',new T.Uint8BufferAttribute(wood.surface,1));g.setIndex(wood.index);}
  const g=made.tufts=new T.BufferGeometry();for(const [name,size] of [['position',3],['normal',3],['root',3],['tuft',4],['uv',2]])g.setAttribute(name,new T.Float32BufferAttribute(green[name],size));g.setAttribute('color',bytes(green.color,4));g.setIndex(green.index);
  for(const part of Object.values(made))part.computeBoundingSphere();
  return [kind,made];
 }));
}
// One clump of leaves, painted white on nothing: a full middle and a ragged edge
// of small leaves, each a little lighter or darker than the next.
export function tuftTexture(size=256){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const c=canvas.getContext('2d'),random=randomFrom(5077),half=size/2;
 const leaf=(x,y,long,wide,turn,tone)=>{c.save();c.translate(x,y);c.rotate(turn);c.fillStyle=`rgb(${tone},${tone},${tone})`;c.beginPath();c.moveTo(-long*.5,0);c.quadraticCurveTo(-long*.05,-wide,long*.5,0);c.quadraticCurveTo(-long*.05,wide,-long*.5,0);c.fill();c.restore();};
 c.fillStyle='rgb(214,214,214)';c.beginPath();c.arc(half,half,half*.5,0,7);c.fill();
 for(let i=0;i<150;i++){const a=i*GOLDEN,r=half*(.16+.6*sqrt(i/150)),out=a+(random()-.5)*1.5;leaf(half+cos(a)*r,half+sin(a)*r,half*(.3+.16*random()),half*(.085+.045*random()),out,floor(196+56*random()));}
 // What the edges fade to is leaf too, or a dark line would run round them.
 const picture=c.getImageData(0,0,size,size),d=picture.data;for(let i=0;i<d.length;i+=4)if(!d[i+3]){d[i]=d[i+1]=d[i+2]=220;d[i+3]=0;}
 const texture=new T.DataTexture(new Uint8Array(d.buffer.slice(0)),size,size);texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.userData.keepDetail=true;texture.needsUpdate=true;return texture;
}
