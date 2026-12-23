// Original Popsy drawings, each attached to a damped spring. Adjacent springs
// share collision forces so a growing drawing pushes and releases its neighbors.
// The drawings sit on a grid of cells; here and there one drawing takes a
// whole 2x2 block of cells and is drawn twice as big.
const cellHash=(x,y)=>{const v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v);};
const mod2=n=>((n%2)+2)%2;
// A block of 2x2 cells whose top-left cell is (x, y) holds one big drawing.
const bigBlock=(x,y)=>mod2(x)===0&&mod2(y)===0&&cellHash(x,y)<.09;
export async function createHomeWallpaper(home,layer){
 const response=await fetch(new URL('../images/robot-doodles.svg',import.meta.url));if(!response.ok)return {dispose(){}};
 const source=new DOMParser().parseFromString(await response.text(),'image/svg+xml'),ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg');svg.setAttribute('aria-hidden','true');svg.append(document.importNode(source.querySelector('defs'),true));
 // Doodle inks follow the page palette, so light and dark both keep the drawings.
 for(const [ink,variable] of [['#6ea093','--doodle-line'],['#111b21','--doodle-cut']])svg.querySelectorAll(`[fill="${ink}"]`).forEach(el=>el.style.fill=`var(${variable})`);
 const originals=[...source.documentElement.children].filter(el=>el.tagName==='use');layer.append(svg);layer.classList.add('interactive-wallpaper');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let drawings=[],grid=new Map(),frame=0,last=0,hover=null,disposed=false,origin={x:0,y:0,pitch:27};
 // Only the drawings that move are simulated: the one under the pointer and
 // whatever it pushes, until each settles back to sleep. A screen holds
 // around two thousand drawings, so touching all of them every frame (and
 // every pointer move) cost a desktop more than the whole 3D scene.
 const awake=new Set();
 const cell=(column,row)=>grid.get(column*4096+row);
 function layout(){
  hover=null;awake.clear();svg.querySelectorAll(':scope > g').forEach(el=>el.remove());drawings=[];grid=new Map();
  const {width,height}=home.getBoundingClientRect(),scale=.9,pitch=27,ox=(width-540)/2,oy=(height-540)/2;svg.setAttribute('viewBox',`0 0 ${width} ${height}`);origin={x:ox,y:oy,pitch};
  for(let ty=Math.floor(-oy/540)-1;ty<=Math.ceil((height-oy)/540);ty++)for(let tx=Math.floor(-ox/540)-1;tx<=Math.ceil((width-ox)/540);tx++)for(const original of originals){
   const w=+original.getAttribute('width'),h=+original.getAttribute('height'),cx=+original.getAttribute('x')+w/2,cy=+original.getAttribute('y')+h/2;
   // Cells of the tile on the page-wide grid; a cell inside a big block only
   // draws when it is the block's first one, centred on the whole block.
   const gx=tx*20+Math.floor(cx/30),gy=ty*20+Math.floor(cy/30),bx=gx-mod2(gx),by=gy-mod2(gy),big=bigBlock(bx,by);
   if(big&&(gx!==bx||gy!==by))continue;
   const size=big?2:1,x=ox+tx*540+(cx+(big?15:0))*scale,y=oy+ty*540+(cy+(big?15:0))*scale;if(x< -80||y< -80||x>width+80||y>height+80)continue;
   const el=document.createElementNS(ns,'g'),glyph=document.createElementNS(ns,'g'),use=document.importNode(original,true);
   use.setAttribute('x',-w/2);use.setAttribute('y',-h/2);use.setAttribute('transform',`rotate(${original.getAttribute('transform').match(/rotate\(([^ ]+)/)[1]})`);
   glyph.setAttribute('transform',`scale(${scale*size*.92})`);glyph.append(use);el.append(glyph);svg.append(el);
   const column=Math.round((x-ox-pitch/2-(big?pitch/2:0))/pitch),row=Math.round((y-oy-pitch/2-(big?pitch/2:0))/pitch),d={el,x,y,dx:0,dy:0,vx:0,vy:0,s:1,vs:0,r:12.5*size,size,column,row,ahead:[],behind:[]};
   el.setAttribute('transform',`translate(${x} ${y})`);drawings.push(d);for(let i=0;i<size;i++)for(let j=0;j<size;j++)grid.set((column+i)*4096+row+j,d);
  }
  // Neighbour pairs, found once: each drawing pushes the ones ahead of it on
  // the grid and is pushed by the ones behind it.
  // Some neighbours already overlap a little at rest (the tile's drawings
  // are not on an exact grid); that overlap is their slack, so they only push
  // when they grow or move closer, and settle where they started.
  for(const d of drawings)for(const [dc,dr] of [[1,0],[0,1],[1,1],[-1,1]]){
   const other=cell(d.column+dc,d.row+dr);if(!other||other===d||d.ahead.some(pair=>pair.other===other))continue;
   const pair={d,other,slack:Math.max(0,d.r+other.r+1.4-Math.hypot(other.x-d.x,other.y-d.y))};d.ahead.push(pair);other.behind.push(pair);
  }
 }
 const visible=()=>home.dataset.scenario==='black'&&home.dataset.history!=='true'&&!document.querySelector('dialog[open]')&&!document.hidden;
 function touch(event){
  if(!visible()||event.target.closest('button,a,input,textarea,dialog,#home-chat,#home-speech,#home-history')){hover=null;wake();return;}
  const rect=home.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;let distance=19,nearest=null;
  // Only the cells around the pointer can hold the drawing under it.
  const column=Math.round((x-origin.x-origin.pitch/2)/origin.pitch),row=Math.round((y-origin.y-origin.pitch/2)/origin.pitch);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){const d=cell(column+i,row+j);if(!d)continue;const length=Math.hypot(x-d.x-d.dx,y-d.y-d.dy)/d.size;if(length<distance){distance=length;nearest=d;}}
  if(nearest===hover)return;hover=nearest;if(hover)awake.add(hover);wake();
 }
 const leave=()=>{hover=null;wake();},release=event=>{if(event.pointerType!=='mouse')leave();};
 function wake(){if(!frame&&!disposed){last=performance.now();frame=requestAnimationFrame(update);}}
 function push({d,other,slack},dt){
  const x=other.x+other.dx-d.x-d.dx,y=other.y+other.dy-d.y-d.dy,length=Math.max(.1,Math.hypot(x,y)),overlap=d.r*d.s+other.r*other.s+1.4-length-slack;
  if(overlap<=0)return;const force=overlap*170*dt;d.vx-=x/length*force;d.vy-=y/length*force;other.vx+=x/length*force;other.vy+=y/length*force;awake.add(d);awake.add(other);
 }
 function update(stamp){
  frame=0;if(disposed)return;const elapsed=Math.min(.1,(stamp-last)/1000||.016),steps=Math.ceil(elapsed/.016),dt=elapsed/steps;last=stamp;if(!visible())hover=null;let moving=false;
  const scaleTarget=d=>d===hover?(reduced.matches?1.3:d.size>1?1.4:1.9):1;
  for(let step=0;step<steps;step++){
  for(const d of awake){d.vs+=((scaleTarget(d)-d.s)*240-d.vs*(reduced.matches?34:13))*dt;d.s+=d.vs*dt;d.vx+=(-d.dx*85-d.vx*12)*dt;d.vy+=(-d.dy*85-d.vy*12)*dt;}
  // A pair of two sleeping drawings never touches; every other pair is
  // pushed once, by its awake end (the one behind when both are awake).
  for(const d of [...awake]){for(const pair of d.ahead)push(pair,dt);for(const pair of d.behind)if(!awake.has(pair.d))push(pair,dt);}
  for(const d of awake){d.dx+=d.vx*dt;d.dy+=d.vy*dt;}
  }
  for(const d of awake){
   const energetic=Math.abs(d.vx)+Math.abs(d.vy)+Math.abs(d.vs)+Math.abs(d.s-scaleTarget(d))>.008;
   if(energetic){moving=true;d.el.setAttribute('transform',`translate(${(d.x+d.dx).toFixed(2)} ${(d.y+d.dy).toFixed(2)}) scale(${d.s.toFixed(4)})`);}
   else if(d!==hover){d.dx=d.dy=d.vx=d.vy=d.vs=0;d.s=1;d.el.setAttribute('transform',`translate(${d.x} ${d.y})`);awake.delete(d);}
  }
  if(moving)frame=requestAnimationFrame(update);
 }
 const observer=new ResizeObserver(()=>{layout();wake();});observer.observe(home);layout();
 const events=[['pointermove',touch],['pointerdown',touch],['pointerleave',leave],['pointerup',release],['pointercancel',leave]];events.forEach(([event,fn])=>home.addEventListener(event,fn));
 return {dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();events.forEach(([event,fn])=>home.removeEventListener(event,fn));svg.remove();}};
}
