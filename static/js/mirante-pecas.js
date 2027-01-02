import * as T from '../vendor/three.module.min.js';
import {createShapes} from './house-shapes.js';
import {randomFrom} from './forest-layout.js';
import {ARCH,BARRIER,CAR,LANTERN,WALL,groundHeight,roadX} from './mirante-layout.js';

// What people once put on the far side of the passage (ADR 0060), in the
// house's own paint (house-shapes.js): the old red wall and its arch, the
// pavement before it, a stone lamp, the red car that has been there for
// decades, and what closes the road. All in the layout's metres.
const {sin,cos,PI,abs,min,max,hypot,sqrt,floor}=Math;
const lerp=(a,b,k)=>a+(b-a)*k,smooth=(a,b,v)=>{const k=min(1,max(0,(v-a)/(b-a)));return k*k*(3-2*k);};
const WHITE='#ffffff';
// Warmth of the lamp beside the arch, as far as it reaches (by night).
const warmth=(x,y,z,nx,ny,nz)=>{const dx=LANTERN.x-x,dy=.78-y,dz=LANTERN.z-z,d=hypot(dx,dy,dz)+.05;return .55*max(0,.25+.75*(dx*nx+dy*ny+dz*nz)/d)/(.35+d*d*.55);};
const lamp=(k=1)=>(...at)=>{const out=[k,k,k];out.outer=warmth(...at);return out;};
// A sheet through rows of points.
function sheet(kit,rows,colour,surface='smooth',{flip=false,...more}={}){
 const g=new T.BufferGeometry(),p=rows.flat().flat(),index=[],w=rows[0].length;
 for(let j=0;j<rows.length-1;j++)for(let i=0;i<w-1;i++){const a=j*w+i,b=a+1,c=a+w,d=c+1,quad=[a,b,d,a,d,c];index.push(...flip?quad.reverse():quad);}
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(p.length/3*2),2));g.setIndex(index);g.computeVertexNormals();return kit.add(g,colour,surface,more);
}

// The plaster of the wall, painted here: red that the sun and the rain have
// worked on for a hundred years. One picture for its whole face.
export function wallPicture(wide=1536){
 const canvas=document.createElement('canvas'),m=wide/(WALL.half*2),high=Math.round(WALL.high*m),random=randomFrom(4411),between=(a,b)=>a+(b-a)*random();canvas.width=wide;canvas.height=high;
 const c=canvas.getContext('2d'),X=x=>(x+WALL.half)*m,Y=y=>high-y*m,ink=(hex,a)=>{const v=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));return `rgba(${v.join(',')},${a})`;};
 const base=c.createLinearGradient(0,0,0,high);base.addColorStop(0,'#8f2f22');base.addColorStop(.3,'#b03e2b');base.addColorStop(.72,'#b9482f');base.addColorStop(1,'#8d4632');c.fillStyle=base;c.fillRect(0,0,wide,high);
 // Strokes of a wide brush, each a little off in tone.
 const tones=['#c6553a','#a33424','#8c2c20','#cf6a48','#b14630','#7d2a22'];
 const stroke=(x,y,l,w,a,colour,alpha)=>{c.save();c.translate(x,y);c.rotate(a);c.fillStyle=ink(colour,alpha);c.beginPath();c.ellipse(0,0,l,w,0,0,PI*2);c.fill();c.restore();};
 for(let i=0;i<1500;i++)stroke(random()*wide,random()*high,m*between(.12,.6),m*between(.03,.13),between(-.5,.5)+(random()<.3?PI/2:0),tones[floor(random()*6)],between(.06,.2));
 // Whole stretches that the sun has bleached, others that never dry.
 for(let i=0;i<46;i++){const x=random()*wide,y=random()*high,r=m*between(.5,1.7),g=c.createRadialGradient(x,y,0,x,y,r),tone=i%5<3?'#d99a7c':'#5a1f1a',a=i%5<3?between(.16,.4):between(.14,.3);g.addColorStop(0,ink(tone,a));g.addColorStop(.6,ink(tone,a*.55));g.addColorStop(1,ink(tone,0));c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
 for(let i=0;i<420;i++)stroke(random()*wide,random()*high,m*between(.06,.3),m*between(.015,.05),between(-.3,.3),['#dca183','#c9765a','#6d241b'][i%3],between(.12,.34));
 // Where the colour has come off: torn patches, the lime and the brick under it.
 const patch=(x,y,rx,ry,colours)=>{
  const n=64,wave=[2,3,5,8,13].map((k,i)=>[k,between(0,PI*2),[.17,.14,.09,.06,.035][i]]),edge=Array.from({length:n},(_,i)=>wave.reduce((r,[k,from,far])=>r+far*sin(k*i/n*PI*2+from),.8));
  const torn=grow=>{c.beginPath();for(let i=0;i<=n;i++){const a=i/n*PI*2,r=edge[i%n]*grow;c.lineTo(X(x)+cos(a)*rx*m*r,Y(y)+sin(a)*ry*m*r);}};
  for(const [colour,alpha,grow] of colours){c.fillStyle=ink(colour,alpha);torn(grow);c.fill();}
  c.save();torn(.95);c.clip();
  for(let i=0;i<26;i++)stroke(X(x)+between(-rx,rx)*m,Y(y)+between(-ry,ry)*m,m*between(.05,.25),m*between(.015,.05),between(-.4,.4),['#e4bd92','#b98a66','#cfa27a'][i%3],.35);c.restore();
 };
 const bare=[['#6d241b',.5,1.08],['#cb9a74',.92,1],['#d8ae86',.55,.72]];
 for(const [x,y,rx,ry] of [[-2.1,.55,1.1,.5],[1.75,.9,.55,.85],[2.9,.35,1.3,.38],[-5.1,.5,1.5,.55],[5.9,.75,1.1,.7],[-7.6,1.3,.8,1],[4.6,3.5,.75,.42],[-3.5,3.9,.6,.3],[7.9,2.6,.55,.8],[-1.45,2.65,.32,.5],[-6.4,3.1,.45,.3]])patch(x,y,rx,ry,bare);
 for(let i=0;i<26;i++)patch(between(-9,9),between(.2,4.4)**1,between(.08,.26),between(.05,.2),bare);
 // Old bricks show in two of them.
 for(const [x,y,w,h] of [[2.75,.22,1.1,.3],[-5.3,.32,1.2,.4],[6,.6,.7,.5]])for(let j=0;j*.11<h;j++)for(let i=0;i*.27<w;i++)if(random()<.72){c.fillStyle=ink(['#a3543b','#8c4531','#b76a4a'][floor(random()*3)],.8);c.fillRect(X(x-w/2+i*.27+(j%2)*.13),Y(y-h/2+j*.11)-.09*m,.235*m,.085*m);}
 // Two arches that were walled up long ago, and the worn rim of the open one.
 const archway=(x,half,spring,top)=>{c.beginPath();c.moveTo(X(x-half),Y(0));c.lineTo(X(x-half),Y(spring));c.ellipse(X(x),Y(spring),half*m,(top-spring)*m,0,PI,PI*2);c.lineTo(X(x+half),Y(0));};
 for(const x of [-4.35,4.35]){archway(x,1.05,2.15,3.1);c.fillStyle=ink('#6f251c',.2);c.fill();c.lineWidth=.075*m;c.strokeStyle=ink('#5f2019',.62);c.stroke();c.lineWidth=.025*m;c.strokeStyle=ink('#dd8a63',.5);c.save();c.translate(.05*m,.03*m);c.stroke();c.restore();}
 archway(0,ARCH.half+.17,ARCH.spring,ARCH.top+.17);c.lineWidth=.3*m;c.strokeStyle=ink('#7b2a1f',.75);c.stroke();c.lineWidth=.035*m;c.strokeStyle=ink('#e09a70',.55);archway(0,ARCH.half+.33,ARCH.spring,ARCH.top+.33);c.stroke();
 for(let i=0;i<22;i++){const a=PI*i/21;stroke(X(-cos(a)*(ARCH.half+.17)),Y(ARCH.spring+sin(a)*(ARCH.top-ARCH.spring+.17)),.1*m,.05*m,-a+PI/2,['#cf9a74','#5f2019','#a84631'][i%3],.5);}
 // Water has run down it from the eaves, year after year.
 for(let i=0;i<70;i++){const x=random()*wide,l=m*between(.5,3.2),w=m*between(.03,.16),g=c.createLinearGradient(0,0,0,l);g.addColorStop(0,ink(i%5?'#45201c':'#3e4a2a',between(.25,.55)));g.addColorStop(1,ink('#45201c',0));c.fillStyle=g;c.beginPath();c.moveTo(x-w,0);c.lineTo(x+w,0);c.lineTo(x+w*.25,l);c.lineTo(x-w*.25,l);c.fill();}
 const under=c.createLinearGradient(0,0,0,.55*m);under.addColorStop(0,ink('#2b1512',.75));under.addColorStop(1,ink('#2b1512',0));c.fillStyle=under;c.fillRect(0,0,wide,.55*m);
 // Cracks.
 c.lineCap='round';for(const [x,y,a] of [[-2.6,4.9,1.3],[1.3,3.1,-.7],[3.2,1.6,-2.2],[-6.8,2,.5],[6.9,4.6,1.8],[-.9,2.9,2.3]]){let px=X(x),py=Y(y),turn=a;for(let i=0;i<14;i++){c.lineWidth=max(1,(.022-.0012*i)*m);c.strokeStyle=ink('#3c1611',.8);c.beginPath();c.moveTo(px,py);turn+=between(-.55,.55);px+=cos(turn)*.13*m;py+=sin(turn)*.13*m;c.lineTo(px,py);c.stroke();}}
 // Moss and mud at its foot, a little of it far up.
 for(let i=0;i<620;i++){const y=random()**2.6*1.25;stroke(random()*wide,Y(y),m*between(.04,.16),m*between(.025,.08),between(-.4,.4),['#5d6b32','#46572b','#76813d','#54412c'][floor(random()*4)],between(.25,.6)*(1-y*.5));}
 return canvas;
}

// The red face of the wall, with the hole of the arch in it.
export function wallFace(){
 const s=new T.Shape(),h=WALL.half;s.moveTo(-h,0);s.lineTo(h,0);s.lineTo(h,WALL.high);s.lineTo(-h,WALL.high);s.closePath();
 const hole=new T.Path();hole.moveTo(-ARCH.half,0);hole.lineTo(-ARCH.half,ARCH.spring);hole.absellipse(0,ARCH.spring,ARCH.half,ARCH.top-ARCH.spring,PI,0,true);hole.lineTo(ARCH.half,0);hole.closePath();s.holes.push(hole);
 const shape=new T.ShapeGeometry(s,18),p=shape.attributes.position,uv=shape.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+h)/(h*2),1-p.getY(i)/WALL.high);
 // Cut finer, or the lamp's light would have no shape.
 const fine=refine(shape,.9);return createShapes().add(fine,WHITE,'smooth',{own:true,shade:lamp()}).done();
}
// Splits every triangle until its longest side is under `long`.
function refine(geometry,long){
 const p=geometry.attributes.position,t=geometry.attributes.uv,out=[],stack=[];for(let k=0;k<geometry.index.count;k+=3)stack.push([0,1,2].map(i=>{const v=geometry.index.getX(k+i);return [p.getX(v),p.getY(v),t.getX(v),t.getY(v)];}));
 while(stack.length){const q=stack.pop(),d=[0,1,2].map(i=>hypot(q[i][0]-q[(i+1)%3][0],q[i][1]-q[(i+1)%3][1])),i=d.indexOf(max(...d));if(d[i]<long){out.push(...q);continue;}const a=q[i],b=q[(i+1)%3],c=q[(i+2)%3],mid=a.map((v,j)=>(v+b[j])/2);stack.push([a,mid,c],[mid,b,c]);}
 geometry.dispose();const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out.flatMap(v=>[v[0],v[1],0]),3));g.setAttribute('normal',new T.Float32BufferAttribute(out.flatMap(()=>[0,0,1]),3));g.setAttribute('uv',new T.Float32BufferAttribute(out.flatMap(v=>[v[2],v[3]]),2));return g;
}

// What goes with the wall, the pavement and the lamp. `flames` gets its fires.
export function wallPieces(flames,share=1){
 const kit=createShapes(),random=randomFrom(918),{half,deep,high}=WALL,shade=lamp();
 // Its ends, and the way in: red at the mouth, and soon nothing.
 for(const s of [-1,1])kit.add(new T.BoxGeometry(.06,high,deep),'#9c3b2a','paint',{at:[s*(half-.03),high/2,-deep/2-.002],shade});
 const outline=[];for(let j=0;j<=8;j++)outline.push([-ARCH.half,ARCH.spring*j/8]);for(let i=1;i<18;i++){const a=PI*i/18;outline.push([-cos(a)*ARCH.half,ARCH.spring+sin(a)*(ARCH.top-ARCH.spring)]);}for(let j=8;j>=0;j--)outline.push([ARCH.half,ARCH.spring*j/8]);
 const fade=z=>{const k=1-smooth(-.05,-1.02,z);return k*k;},into=[0,-.2,-.4,-.6,-.8,-1.06];
 sheet(kit,into.map(z=>outline.map(([x,y])=>[x,y,z])),'#a5442f','paint',{shade:(x,y,z,...n)=>{const k=fade(z),out=[k,k,k];out.outer=warmth(x,y,z,...n)*k;return out;},flip:true});
 sheet(kit,[[.1,-.1],...into.map(z=>[z,.02]),[-1.07,-.1]].map(([z,y])=>[-1,-.5,0,.5,1].map(x=>[x*(ARCH.half+.05),y,z])),'#8d8674','slab',{flip:true,shade:(x,y,z)=>{const k=fade(z);return [k,k,k];}});
 // The eaves: beams that come out under two slopes of old tiles.
 const top=high+.02,out=.52;kit.add(new T.BoxGeometry(half*2+.3,.16,.16),'#5a3524','wood',{at:[0,high-.16,.12],shade});
 for(let x=-half+.1,i=0;x<half;x+=.47,i++)kit.add(new T.BoxGeometry(.085,.1,.62),i%7===3?'#6e4a33':'#54301f','wood',{at:[x,high-.02,.24],turn:[0,.2,0],shade});
 const ridge=high+.72,sag=x=>-.05*sin(x*.9+1)-.035*sin(x*2.3);
 for(const s of [-1,1])sheet(kit,[0,1].map(k=>Array.from({length:25},(_,i)=>{const x=lerp(-half-.25,half+.25,i/24);return [x,lerp(ridge,top-.1,k)+sag(x),-deep/2+s*k*(deep/2+out)];})),'#5d4a44','roof',{flip:s<0,shade});
 for(let x=-half-.1,i=0;x<half+.2;x+=.33/max(.6,share),i++)for(const s of [1,...share<1?[]:[-1]]){
  if(s>0&&[7,8,23,41].includes(i))continue;const from=[x,ridge+sag(x)+.01,-deep/2],to=[x,top-.07+sag(x)+(random()-.5)*.03,-deep/2+s*(deep/2+out+.05+(i%9===4?.06:0))],old=random();
  kit.rod(from,to,.088,old<.2?'#6c7040':old<.55?'#6b5852':old<.8?'#7a655b':'#58483f','smooth',{sides:7,shade});
 }
 {const at=Array.from({length:30},(_,i)=>{const x=lerp(-half-.25,half+.25,i/29);return [x,ridge+.07+sag(x),-deep/2];});kit.tube(at,.15,'#665550','slab',{rings:58,sides:7,shade});}
 // The pavement: stones of no two shapes, sunk here and there.
 const laid=[];for(let k=0;k<(share<1?900:1500);k++){
  const x=(random()*2-1)*4.9,z=.3+random()*6,r=.13+.2*random()**1.6,d=hypot(x/4.7,(z-.3)/5.6);if(random()<smooth(.5,1,d)*1.15||z<r+.03||laid.some(([a,b,c])=>hypot(a-x,b-z)<(c+r)*1.02+.02))continue;laid.push([x,z,r]);
  const n=6+floor(random()*3),turn=random()*PI,long=.85+.3*random(),pts=Array.from({length:n},(_,i)=>{const a=i/n*PI*2+turn,q=r*(.9+.22*random());return [cos(a)*q*long,sin(a)*q/long];}),y=groundHeight(x,z)+.02+.03*random();
  const ring=(k,h)=>[...pts,pts[0]].map(([a,b])=>[x+a*k,y+h,z+b*k]),shadeOf=.86+.28*random();
  sheet(kit,[ring(1.02,-.08),ring(1,.012),ring(.86,.035),ring(.02,.042)],['#8f8b79','#a09a86','#7f7d6e','#999077','#858a72'][floor(random()*5)],'slab',{flip:true,shade:lamp(shadeOf)});
 }
 // The old lamp: a foot, a neck, a house for its flame, and a hat of stone.
 {const {x,z}=LANTERN,y=groundHeight(x,z),stone='#9a9683';
  kit.turned([[.34,-.1],[.36,.06],[.3,.12],[.2,.16],[.13,.24],[.115,.5],[.15,.56],[.27,.62],[.28,.68],[0,.68]],stone,'slab',{sides:9,at:[x,y,z],turn:[0,0,.05],shade:lamp(.95)});
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])kit.add(new T.BoxGeometry(.075,.24,.075),stone,'slab',{at:[x-.03+a*.145,y+.8,z+b*.145],shade:lamp(.9)});
  kit.turned([[0,.9],[.4,.9],[.43,.94],[.3,1.02],[.16,1.13],[.09,1.16],[.11,1.22],[.06,1.3],[0,1.31]],'#8b8b73','slab',{sides:8,at:[x-.04,y,z],turn:[.3,0,.05],shade:lamp()});
  kit.turned([[.05,0],[.045,.012],[.032,.02],[.03,.075],[0,.07]],'#f2d9a0','smooth',{at:[x-.03,y+.69,z],sides:8,glow:.35});flames.push([x-.03,y+.775,z,1]);}
 // Two stones one on the other: whoever comes by adds none, and takes none.
 for(const [x,z,r,h,k] of [[1.95,1.05,.3,.14,'#8d8b7a'],[1.93,1.07,.2,.38,'#9d9884'],[1.97,1.03,.12,.56,'#86877a']])kit.add(new T.SphereGeometry(r,9,7),k,'slab',{at:[x,groundHeight(x,z)+h,z],scale:[1.1,.52,.95],turn:[x*9,.06,.08],shade:lamp()});
 return kit.done();
}

// The car of the house, forty years later and another one: the same round
// body (car() in tools/blender/seaside_garden.py), rust, moss and broken glass.
const noise=(x,y,z)=>.5+.25*sin(x*5.1+2*sin(z*3.3+y*2))+.15*sin(z*9.7-y*7+x*3)+.1*sin((x+y)*17+z*13);
const mixed=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k),hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const RED=hex('#a63c2f'),PALE=hex('#c27a66'),RUST=hex('#8a4d27'),BROWN=hex('#4d2d1e'),MOSS=hex('#69763a');
const worn=(x,y,z,nx,ny)=>{
 const n=noise(x,y,z),low=smooth(.55,.2,y),eaten=smooth(.5,.62,n+.22*low+.06*ny);let c=mixed(RED,PALE,smooth(.3,.95,ny)*.75+.2*(n-.5));c=mixed(c,RUST,eaten);c=mixed(c,BROWN,smooth(.66,.78,n+.24*low));return mixed(c,MOSS,smooth(.5,.72,noise(z*.7+3,x,y)*.9+.14*ny-.06)*smooth(.35,.85,ny)*.85);
};
export function oldCar(){
 const kit=createShapes(),fine=(rings,n)=>{const out=[];for(let i=0;i<rings.length-1;i++)for(let k=0;k<n;k++)out.push(rings[i].map((v,j)=>lerp(v,rings[i+1][j],k/n)));out.push(rings.at(-1));return out;};
 const loft=(rings,narrow,sides=32)=>{
  const sg=Math.sign,rows=rings.map(([z,low,high,half])=>Array.from({length:sides+1},(_,i)=>{const a=i/sides*PI*2,px=sg(cos(a))*abs(cos(a))**.55,py=sg(sin(a))*abs(sin(a))**.62,lift=(py+1)/2;return [half*px*(1-(1-narrow)*lift-.06*lift),low+(high-low)*lift,z];}));
  // Closed at both ends, and dented: nobody has beaten it straight.
  const close=(row,z)=>{const y=row.reduce((s,p)=>s+p[1],0)/row.length;return row.map(()=>[0,y,z]);};rows.unshift(close(rows[0],rings[0][0]));rows.push(close(rows.at(-1),rings.at(-1)[0]));
  for(const row of rows)for(const p of row){const dent=.06*Math.exp(-(((p[0]-.62)/.3)**2+((p[1]-.62)/.2)**2+((p[2]-.3)/.34)**2))+.05*Math.exp(-(((p[0]+.1)/.4)**2+((p[1]-.9)/.2)**2+((p[2]-1.05)/.3)**2));p[0]-=dent*sg(p[0])*.9;p[1]-=dent*.8;}
  sheet(kit,rows,WHITE,'smooth',{shade:worn});
  // A spot on it, by ring and by how far around it, and which way is out.
  const spot=(r,i)=>{const at=(r,i)=>{const j=min(rows.length-2,max(0,floor(r))),k=min(sides-1,max(0,floor(i))),u=i-k,v=r-j;return [0,1,2].map(q=>lerp(lerp(rows[j][k][q],rows[j][k+1][q],u),lerp(rows[j+1][k][q],rows[j+1][k+1][q],u),v));},p=new T.Vector3(...at(r,i)),a=new T.Vector3(...at(r+.4,i)).sub(p),b=new T.Vector3(...at(r,i+.4)).sub(p),out=b.cross(a).normalize();if(out.x*p.x+out.y*(p.y-(rows[1][0][1]+rows[1][8][1])/2)<0)out.negate();return [p,out];};
  return spot;
 };
 const body=loft(fine([[-1.58,.36,.62,.44],[-1.5,.27,.78,.6],[-1.2,.22,.88,.7],[-.6,.2,.93,.74],[.2,.2,.93,.74],[.75,.21,.9,.72],[1.2,.24,.84,.69],[1.46,.3,.7,.6],[1.55,.38,.6,.46]],3),1);
 const cabin=loft(fine([[-1.42,.8,.9,.52],[-1.28,.8,1.22,.6],[-.95,.8,1.42,.63],[-.4,.8,1.49,.64],[.12,.8,1.45,.63],[.46,.8,1.26,.62],[.76,.8,.96,.6],[.86,.8,.85,.55]],3),.82);
 // Glass gone blind with dust; two panes are only holes now.
 const DUST='#8b9a8f',HOLE='#191a17',GREY='#8d8675',pane=(x,y,z)=>{const n=noise(x*.7,y*1.3,z*.7),k=.62+.55*smooth(.35,.7,n)+(abs(((y*1.1+z*.8+x*.5)%.62+.62)%.62-.2)<.05?.22:0);return [k,k,k*.96];},five=[-1,-.5,0,.5,1],four=[0,1,2,3];
 const wind=Array.from({length:13},(_,k)=>k/3).map(k=>five.map(a=>[a*(.5-.02*k),.95+.115*k,.865-.105*k-.045*a*a]));sheet(kit,wind,DUST,'smooth',{shade:pane});
 // What is left of the blow that cracked it.
 for(let i=0;i<7;i++){const a=i*.9+.3,l=.13+.1*(i%3);kit.rod([.17,1.15,.69],[.17+cos(a)*l,1.15+sin(a)*l*.72,.69-sin(a)*l*.66],.0035,'#d9ddd0','smooth',{sides:3});}
 sheet(kit,four.map(k=>five.map(a=>[-a*(.47-.015*k),.95+.1*k,-1.44+.055*k*(1+.25*k)+.05*a*a])),DUST,'smooth',{shade:pane});
 for(const s of [-1,1])[[-.28,.5,1.33,1.24],[-1.1,-.36,1.27,1.33]].forEach(([z0,z1,t0,t1],w)=>{
  const gone=s>0&&!w||s<0&&w;sheet(kit,four.map(k=>[0,1,2,3,4].map(i=>[s*(.667-.00875*k*k),.9+(t0+(t1-t0)*i/4-.9)*k/3,z0+(z1-z0)*i/4-(i===4&&z1>0?.07*k:0)+(i===0&&z0<-1?.05*k:0)])),gone?HOLE:DUST,'smooth',{flip:s>0,...gone?{}:{shade:pane}});
  kit.rod([s*.748,.38,w?-.32:.56],[s*.748,.74,w?-.32:.56],.006,'#3a2018','smooth',{sides:4});
 });
 kit.add(new T.BoxGeometry(.03,.025,.13),GREY,'smooth',{at:[.755,.72,-.18],turn:[0,.3,0]});
 const ring=[[.115,0],[.135,.01],[.145,-.02],[.14,-.08]].reverse();
 for(const s of [-1,1]){
  kit.turned(ring,'#9a7a5c','smooth',{at:[s*.45,.62,1.495],turn:[0,PI/2,0],shade:(x,y,z)=>{const n=noise(x,y,z);return [1-.3*n,1-.5*n,1-.6*n];}});
  // One of its eyes is blind, the other is gone.
  if(s>0)kit.turned([[.12,-.05],[.115,0],[.08,.04],[0,.05]],'#b9b596','smooth',{at:[.45,.62,1.49],turn:[0,PI/2,0]});else kit.add(new T.CircleGeometry(.118,16),'#14100d','smooth',{at:[-.45,.62,1.505]}).rod([-.45,.62,1.5],[-.41,.5,1.62],.006,'#3a2a22','smooth',{sides:4});
  kit.add(new T.BoxGeometry(.1,.12,.03),'#6d2c22','smooth',{at:[s*.5,.62,-1.57]});
  for(const z of [-.95,.93]){
   kit.tube(Array.from({length:11},(_,k)=>{const a=PI*k/10;return [s*.735,.24+.31*sin(a),z+.33*cos(a)];}),.035,'#7b3a26','smooth',{rings:20,sides:5});
   kit.add(new T.CircleGeometry(.29,18,0,PI),'#120d0a','smooth',{at:[s*.746,.24,z],turn:[0,s*PI/2,0]});
   // Three tyres are left, all flat; the fourth corner stands on a stone.
   if(s>0&&z>0){kit.turned([[.11,-.03],[.11,.03],[0,.035]],'#6d4630','smooth',{at:[.72,.24,z],turn:[0,0,-PI/2],sides:10}).add(new T.SphereGeometry(.2,8,6),'#85826f','slab',{at:[.62,.0,z],scale:[1.1,.75,1]});continue;}
   kit.add(new T.TorusGeometry(.175,.075,8,20),'#3b352e','smooth',{at:[s*.7,.2,z],turn:[PI/2,0,0],scale:[1,.92,1.15]}).turned([[.13,0],[.12,.03],[.05,.045],[0,.045]],'#7a5138','smooth',{at:[s*.72,.21,z],turn:[0,0,-s*PI/2],sides:12});
  }
 }
 const bumper=(z,s,drop)=>kit.tube([[-.62,.34,z-.18*s],[-.5,.34,z],[0,.34-drop*.4,z+.05*s],[.5,.34-drop,z],[.62,.34-drop*1.2,z-.18*s]],.038,'#8d6b50','smooth',{rings:24,sides:7,shade:(x,y,q)=>{const n=noise(x*2,y,q);return [1.1-.3*n,1.1-.5*n,1.1-.65*n];}});
 bumper(1.56,1,.09);bumper(-1.6,-1,0);
 kit.tube([[-.2,.57,1.545],[-.1,.535,1.565],[0,.525,1.57],[.1,.535,1.565],[.2,.57,1.545]],.018,'#8a7157').add(new T.BoxGeometry(.36,.145,.012),'#a89f88','smooth',{at:[0,.36,-1.668],turn:[0,0,.12]});
 // The rack and what is left of the board.
 for(const z of [-.78,0]){kit.rod([-.56,1.52,z],[.56,1.5,z],.018,'#5b3a28','smooth',{sides:6});for(const s of [-1,1])kit.rod([s*.52,1.36,z],[s*.52,1.53,z],.016,'#5b3a28','smooth',{sides:5});}
 const board=Array.from({length:9},(_,k)=>{const t=k/8*.56,h=.235*sin(PI*min(.995,.03+t*.95))**.55;return [-1,-.5,0,.5,1].map(a=>[.05+a*h,1.56+(k===8?.02*sin(a*9):0)-.012*a*a,-1.4+2.15*t+(k===8?.07*sin(a*7+1):0)]);});
 for(const flip of [true,false])sheet(kit,board.map(r=>r.map(([x,y,z])=>[x,y+(flip?.03:0),z])),'#b3a988','smooth',{flip});
 // Creepers that came over it from the wood: a stem, and a leaf at every hand.
 const random=randomFrom(77);
 for(const [on,...way] of [
  [cabin,[3,13],[6,9],[8,6],[11,3.5],[13,1.6]],[cabin,[2,7],[7,7.5],[12,9],[16,7],[19,5]],[cabin,[5,8],[6,5],[6,3],[6.5,.6]],[cabin,[9,10],[12,13],[13,15.6]],
  [body,[2,8],[3,5],[5,3],[8,1.6],[10,-.0]],[body,[4,7],[5,3.4],[4.5,.8]],[body,[25,6],[22,8],[20,11],[19,14]],[body,[19,9],[21,5.5],[22,3],[21,1]],[body,[6,9],[7,13],[9,15.5]],
 ]){
  const line=new T.CatmullRomCurve3(way.map(([r,i])=>new T.Vector3(r,i,0))),n=Math.round(line.getLength()*1.5),spots=Array.from({length:n+1},(_,k)=>{const v=line.getPoint(k/n);return on(v.x,max(0,v.y+.5*sin(k*1.7)));});
  kit.tube(spots.map(([p,out])=>p.clone().addScaledVector(out,.008).toArray()),.009,'#4a4a2a','smooth',{rings:n*2,sides:4});
  spots.forEach(([p,out],k)=>{for(const s of k%3?[-1,1]:[1]){const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),out).multiply(new T.Quaternion().setFromEuler(new T.Euler(.35*(random()-.5),.5*s,random()*6.3))),e=new T.Euler().setFromQuaternion(q,'YXZ'),size=.034+.03*random(),at=p.clone().addScaledVector(out,.022+.02*random());at.y-=.02;at.z+=s*.035;
   const leaf=new T.CircleGeometry(size,6).scale(.8,1.25,1).applyQuaternion(new T.Quaternion().setFromEuler(e));const back=leaf.clone(),green=['#5c8a33','#6f9a3a','#47752e','#83a544'][floor(random()*4)];back.index.array.reverse();back.attributes.normal.applyMatrix4(new T.Matrix4().makeScale(-1,-1,-1));kit.add(leaf,green,'leafy',{at:at.toArray()}).add(back,green,'leafy',{at:at.addScaledVector(out,-.003).toArray()});}});
 }
 // Leaves that fell on it and stayed.
 for(let i=0;i<46;i++){const z=-1.2+2.5*random(),x=(random()-.5)*.95,y=z>.85?.905-.1*max(0,z-1)**2-.04:z>-.95&&z<.3?1.465:.92;if(z>.3&&z<.85||z<-.95&&z>-1.45)continue;kit.add(new T.CircleGeometry(.032+.02*random(),5).rotateX(-PI/2),['#9a7a3a','#7c4f2c','#6d7038','#b08a45'][i%4],'leafy',{at:[x,y+.012,z],turn:[random()*6,.2*(random()-.5),.2*(random()-.5)],scale:[1,1,1.7]});}
 const g=kit.done();g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(CAR.x,groundHeight(CAR.x,CAR.z)-.13,CAR.z),new T.Quaternion().setFromEuler(new T.Euler(.07,CAR.yaw,.09,'YXZ')),new T.Vector3(1,1,1)));g.computeBoundingSphere();return g;
}

// What closes the road: boards in stripes with lamps, blocks of concrete, a
// round sign everybody understands; and the poles that follow it down.
export function barrierPieces(){
 const kit=createShapes(),turn=.16,c=cos(turn),s=sin(turn),X=roadX(BARRIER),place=(x,z)=>[X+x*c+z*s,BARRIER-x*s+z*c],ORANGE='#e2702a',PALE='#efe7d6';
 const trestle=(x,z,yaw,tilt=0)=>{
  const [px,pz]=place(x,z),y=groundHeight(px,pz),a=turn+yaw,k=createMatrix(px,y,pz,a,tilt);
  for(const side of [-1,1])for(const leg of [-1,1])kit.rod(k(side*.72,-.06,leg*.3),k(side*.7,1.12,leg*.03),.032,'#8a8578','smooth',{sides:6});
  for(const [h,tall] of [[.92,.25],[.5,.2]])for(const face of [1,-1]){
   const n=9,w=1.9/n,z0=face*(.045+(1.1-h)*.25);for(let i=-1;i<n;i++){const from=max(-.95,-.95+i*w),cut=x=>min(.95,max(-.95,x)),a0=cut(-.95+i*w),a1=cut(-.95+(i+1)*w),b0=cut(a0===-.95&&i<0?-.95:-.95+(i+1)*w),b1=cut(-.95+(i+2)*w);sheet(kit,[[k(a0,h-tall/2,z0),k(a1,h-tall/2,z0)],[k(b0,h+tall/2,z0),k(b1,h+tall/2,z0)]],i%2?ORANGE:PALE,'smooth',{flip:face<0});}
   // Plain wood behind the paint.
   const z1=z0-face*.03;sheet(kit,[[k(-.95,h-tall/2,z1),k(.95,h-tall/2,z1)],[k(-.95,h+tall/2,z1),k(.95,h+tall/2,z1)]],'#b9a98c','smooth',{flip:face>0});
  }
  for(const e of [-.8,.8]){const at=k(e,1.13,0);kit.rod(at,k(e,1.18,0),.05,'#3b3a36','smooth',{sides:8});kit.add(new T.SphereGeometry(.075,10,8),'#ffae33','smooth',{at:k(e,1.24,0),glow:1});}
 };
 const block=(x,z,yaw)=>{const [px,pz]=place(x,z),y=groundHeight(px,pz)-.05,f=new T.Shape([[-.34,0],[.34,0],[.34,.1],[.15,.34],[.11,.82],[-.11,.82],[-.15,.34],[-.34,.1]].map(p=>new T.Vector2(...p))),g=new T.ExtrudeGeometry(f,{depth:1.9,bevelEnabled:false});g.translate(0,0,-.95);
  kit.add(g,'#b4afa2','slab',{at:[px,y,pz],turn:[turn+yaw+PI/2,0,0],shade:(x,y,z)=>{const n=.82+.3*noise(x*.5,y,z*.5);return [n,n,n*.96];}});};
 const cone=(x,z,tilt=0)=>{const [px,pz]=place(x,z),y=groundHeight(px,pz);kit.add(new T.BoxGeometry(.36,.035,.36),'#2f2f2c','smooth',{at:[px,y+.02,pz],turn:[.4,0,0]}).turned([[.13,.03],[.1,.2]],ORANGE,'smooth',{at:[px,y,pz],sides:12}).turned([[.1,.2],[.075,.33]],PALE,'smooth',{at:[px,y,pz],sides:12}).turned([[.075,.33],[.03,.55],[0,.56]],ORANGE,'smooth',{at:[px,y,pz],sides:12});};
 trestle(-1.15,.1,.12);trestle(1.05,-.05,-.1);block(-3.35,.5,.1);block(3.25,.45,-.14);block(-1.05,1.9,-.05);block(1.15,2,.07);cone(-2.3,-.7);cone(.05,-.55);cone(2.35,-.75);
 // The sign, on a post of its own.
 {const [x,z]=place(2.62,.15),y=groundHeight(x,z),a=turn+PI;kit.rod([x,y-.1,z],[x+.03,y+1.98,z],.035,'#9a968a','smooth',{sides:8});
  for(const [r,d,colour] of [[.33,.0,PALE],[.3,.012,'#c8322a']])kit.add(new T.CylinderGeometry(r,r,.03,28).rotateX(PI/2),colour,'smooth',{at:[x+.03,y+1.72,z-.05-d],turn:[a,0,0]});kit.add(new T.BoxGeometry(.4,.105,.02),PALE,'smooth',{at:[x+.03,y+1.72,z-.082],turn:[a,0,0]});}
 // The line that brings the town's power up here no more: poles and slack wires.
 const poles=[[-3.9,21.5,.05],[-3.7,35,-.03],[-4.2,49,.02],[-3.6,64,0]].map(([side,z,lean])=>{const x=roadX(z)+side,y=groundHeight(x,z);kit.rod([x,y-.3,z],[x+lean*6,y+6,z],.1,'#6b5443','wood',{top:.075,sides:8});const tip=[x+lean*5.7,y+5.6,z];kit.add(new T.BoxGeometry(1.5,.1,.1),'#5d4838','wood',{at:tip,turn:[0,0,lean]});for(const e of [-.62,.62])kit.turned([[.04,0],[.05,.05],[.03,.12],[0,.13]],'#d8d6c8','smooth',{at:[tip[0]+e,tip[1]+.05,tip[2]],sides:8});return tip;});
 for(let i=0;i<poles.length-1;i++)for(const e of [-.62,.62]){const a=poles[i],b=poles[i+1];kit.tube(Array.from({length:9},(_,k)=>{const t=k/8;return [lerp(a[0],b[0],t)+e,lerp(a[1],b[1],t)+.17-3.4*t*(1-t),lerp(a[2],b[2],t)];}),.014,'#2b2824','smooth',{rings:14,sides:4});}
 // One wire came down long ago.
 {const [x,y,z]=poles[0];kit.tube([[x+.62,y+.17,z],[x+.7,y-1.5,z-.5],[x+.5,y-3.6,z-.8],[x+.9,groundHeight(x+.9,z-1.6)+.03,z-1.6]],.014,'#2b2824','smooth',{rings:16,sides:4});}
 return kit.done();
}
function createMatrix(x,y,z,yaw,tilt){const m=new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(tilt,yaw,0,'YXZ')),new T.Vector3(1,1,1)),v=new T.Vector3();return (a,b,c)=>v.set(a,b,c).applyMatrix4(m).toArray();}
