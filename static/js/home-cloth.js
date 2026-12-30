// Cloth: a net of points that remember where they were (Verlet), tied to their
// neighbours. The curtains and the washing of the house by the sea are made of
// it. No three.js here, the tests run it as is. Metres of the layout, y up.
const {hypot,max,min,sin,sqrt}=Math;
const TICK=1/60,GRAVITY=9.8;

// A sheet of `cols` by `rows` points. `place(c,r)` says where each starts,
// `held(c,r)` which hang from something (they go where `hang` puts them),
// `cell(c,r)` which squares have cloth in them (a shirt is a sheet with holes).
export function createSheet({cols,rows,place,held=(c,r)=>r===0,cell=()=>true,passes=5,drag=.985}){
 const count=cols*rows,at=new Float32Array(count*3),was=new Float32Array(count*3),force=new Float32Array(count*3),fixed=new Uint8Array(count),used=new Uint8Array(count),ties=[];
 const id=(c,r)=>r*cols+c;
 for(let r=0;r<rows-1;r++)for(let c=0;c<cols-1;c++)if(cell(c,r))for(const i of [id(c,r),id(c+1,r),id(c,r+1),id(c+1,r+1)])used[i]=1;
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const i=id(c,r),p=place(c,r);at.set(p,i*3);fixed[i]=held(c,r)?1:0;}
 was.set(at);
 const tie=(i,j,firm)=>{if(used[i]&&used[j])ties.push([i,j,hypot(at[i*3]-at[j*3],at[i*3+1]-at[j*3+1],at[i*3+2]-at[j*3+2]),firm]);};
 // Along and across it hardly gives; slantwise, and over two squares, a little.
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  if(c+1<cols&&(cell(c,r)||r&&cell(c,r-1)))tie(id(c,r),id(c+1,r),1);if(r+1<rows&&(cell(c,r)||c&&cell(c-1,r)))tie(id(c,r),id(c,r+1),1);
  if(c+1<cols&&r+1<rows&&cell(c,r)){tie(id(c,r),id(c+1,r+1),.3);tie(id(c+1,r),id(c,r+1),.3);}
  if(r+2<rows)tie(id(c,r),id(c,r+2),.12);
 }
 let owed=0,moved=0;
 // One small step. `wind(i,x,y,z)` returns a push along each axis, in metres a
 // second squared; `keep(at,i)` puts a point back where it may be.
 function tick({wind,keep}){
  for(let i=0;i<count;i++){
   if(fixed[i]||!used[i])continue;const k=i*3,[fx,fy,fz]=wind?wind(i,at[k],at[k+1],at[k+2]):[0,0,0];force[k]=fx;force[k+1]=fy-GRAVITY;force[k+2]=fz;
  }
  for(let i=0;i<count;i++){
   if(fixed[i]||!used[i])continue;
   for(let a=i*3;a<i*3+3;a++){const step=(at[a]-was[a])*drag+force[a]*TICK*TICK;was[a]=at[a];at[a]+=max(-.12,min(.12,step));}
  }
  for(let pass=0;pass<passes;pass++){
   for(const [i,j,rest,firm] of ties){
    const a=i*3,b=j*3,dx=at[b]-at[a],dy=at[b+1]-at[a+1],dz=at[b+2]-at[a+2],d=sqrt(dx*dx+dy*dy+dz*dz)||1e-6,wi=fixed[i]?0:1,wj=fixed[j]?0:1;if(!(wi+wj))continue;
    const k=(d-rest)/d*firm/(wi+wj);at[a]+=dx*k*wi;at[a+1]+=dy*k*wi;at[a+2]+=dz*k*wi;at[b]-=dx*k*wj;at[b+1]-=dy*k*wj;at[b+2]-=dz*k*wj;
   }
   if(keep)for(let i=0;i<count;i++)if(!fixed[i]&&used[i])keep(at,i*3,was);
  }
 }
 return {cols,rows,count,at,was,used,cell,id,
  // Where a point that is held goes now.
  hang(i,x,y,z){const k=i*3;was[k]=at[k]=x;was[k+1]=at[k+1]=y;was[k+2]=at[k+2]=z;},
  step(dt,world={}){owed=min(owed+dt,TICK*3);let n=0;while(owed>=TICK){owed-=TICK;tick(world);n++;}if(n){moved=0;for(let a=0;a<at.length;a++)moved=max(moved,Math.abs(at[a]-was[a]));}return n;},
  // The most any point went in the last small step.
  get moved(){return moved;}};
}

// A body that walks through cloth: upright, round, `r` wide, from its feet up
// to `tall`. It pushes the cloth aside and drags it along a little.
export function pushAside(at,k,was,body){
 if(!body||at[k+1]<body.y-.05||at[k+1]>body.y+body.tall)return;
 const dx=at[k]-body.x,dz=at[k+2]-body.z,top=(at[k+1]-body.y)/body.tall,r=body.r*(top>.7?1-(top-.7)*1.6:1),d2=dx*dx+dz*dz;if(d2>=r*r)return;
 const d=sqrt(d2)||1e-4,out=(r-d)/d,ox=dx*out,oz=dz*out;at[k]+=ox;at[k+2]+=oz;was[k]+=ox*.82;was[k+2]+=oz*.82;
}

// ---- curtains -------------------------------------------------------------------
// Half a pair: `folds` folds of cloth on rings along a rod. The cloth is as wide
// shut as open, so its folds are shallow when it is drawn and deep when it is
// gathered: `half` is how far from the middle its outer edge hangs, `meet` how
// near the middle the inner edge comes, `stack` how wide it is gathered.
export function curtainRod({half,meet,stack,folds=6}){
 const cols=folds*4+1,wide=(half-meet)/(cols-1),length=hypot(wide,.036);
 return {cols,wide,length,
  // Where ring line `c` is with the curtain `open` this much, 0 to 1: how far
  // from the middle and how far out of the rod's line.
  spot(c,open){const step=(half-meet+(stack-half+meet)*open)/(cols-1);return [half-step*c,[0,1,0,-1][c%4]*sqrt(max(0,length*length-step*step))];}};
}

// ---- washing --------------------------------------------------------------------
// How the wind comes over the hill at a place: slow gusts with a flutter in them.
export const breeze=(t,x)=>{const gust=.5+.5*sin(t*.62+x*.35+1.4*sin(t*.23));return .35+1.5*gust*gust+.35*sin(t*3.1+x*2.3)*gust;};
// What hangs on the line, from one end of it to the other: [from, to] along it,
// how far it drops, its colour and surface, and its cut. A cell is [0..1 across,
// 0..1 down] of its middle.
const shirt=(u,v)=>v<.36||u>.2&&u<.8,shorts=(u,v)=>v<.42||u<.44||u>.56;
export const WASHING=[
 {from:.06,to:.37,drop:.92,tint:'#fbf6ea',edge:'#8fb7d6',surface:'cloth',cut:()=>true},
 {from:.42,to:.63,drop:.62,tint:'#e8877a',edge:'#fbf1de',surface:'cloth',cut:shirt},
 {from:.67,to:.79,drop:.46,tint:'#5f8fb4',edge:'#466f93',surface:'cloth',cut:shorts},
 {from:.83,to:.95,drop:.66,tint:'#ffffff',edge:'#f3c04e',surface:'plaid',cut:()=>true},
];
