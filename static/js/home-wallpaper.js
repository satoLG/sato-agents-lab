// Original Popsy drawings, each attached to a damped spring. Adjacent springs
// share collision forces so a growing drawing pushes and releases its neighbors.
// The drawings sit on a grid of cells; here and there one drawing takes a
// whole 2x2 block of cells and is drawn twice as big.
//
// A desktop screen holds around two thousand drawings. They are painted on
// one canvas from small bitmaps of the 32 originals, and only the drawings
// that move are simulated (the one under the pointer and whatever it pushes,
// until each settles back to sleep). As SVG elements, every hover cost the
// browser a style, layout and paint of all of them each frame, more than the
// whole 3D scene.
const cellHash=(x,y)=>{const v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v);};
const mod2=n=>((n%2)+2)%2;
// A block of 2x2 cells whose top-left cell is (x, y) holds one big drawing.
const bigBlock=(x,y)=>mod2(x)===0&&mod2(y)===0&&cellHash(x,y)<.09;
const SCALE=.9,GLYPH=SCALE*.92,PITCH=27;
const hoverScale=(size,reduced)=>reduced?1.3:size>1?1.4:1.9;
const ns='http://www.w3.org/2000/svg';
export async function createHomeWallpaper(home,layer){
 const response=await fetch(new URL('../images/robot-doodles.svg',import.meta.url));if(!response.ok)return {dispose(){},async paint(){}};
 const source=new DOMParser().parseFromString(await response.text(),'image/svg+xml');
 const symbols=new Map([...source.querySelectorAll('symbol')].map(symbol=>[symbol.id,symbol]));
 const originals=[...source.documentElement.children].filter(el=>el.tagName==='use').map(use=>{
  const w=+use.getAttribute('width'),h=+use.getAttribute('height');
  return {id:(use.getAttribute('href')||use.getAttribute('xlink:href')).slice(1),w,h,cx:+use.getAttribute('x')+w/2,cy:+use.getAttribute('y')+h/2,angle:+use.getAttribute('transform').match(/rotate\(([^ )]+)/)[1]*Math.PI/180};
 });
 const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');layer.append(canvas);const ctx=canvas.getContext('2d');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let drawings=[],grid=new Map(),frame=0,last=0,hover=null,disposed=false,origin={x:0,y:0},width=1,height=1,dpr=1,sprites=null,spriteKey='',refreshing=null;
 const awake=new Set();
 const cell=(column,row)=>grid.get(column*4096+row);

 // Bitmaps of the originals in the page's inks (light and dark differ), at
 // two sizes: a small drawing at rest, and the largest a drawing gets.
 function inks(){
  const probe=document.createElement('div');probe.style.cssText='position:absolute;visibility:hidden;color:var(--doodle-line);background-color:var(--doodle-cut)';
  home.append(probe);const style=getComputedStyle(probe),colors={line:style.color,cut:style.backgroundColor};probe.remove();return colors;
 }
 async function bitmaps(colors,ratio){
  const levels=[GLYPH*ratio,GLYPH*2*hoverScale(2,false)*ratio],result=new Map();
  await Promise.all([...new Set(originals.map(o=>o.id))].map(async id=>{
   const symbol=symbols.get(id),sample=originals.find(o=>o.id===id);if(!symbol)return;
   const markup=`<svg xmlns="${ns}" width="${sample.w}" height="${sample.h}" viewBox="${symbol.getAttribute('viewBox')}">${symbol.innerHTML}</svg>`.replaceAll('#6ea093',colors.line).replaceAll('#111b21',colors.cut);
   const image=new Image(),url=URL.createObjectURL(new Blob([markup],{type:'image/svg+xml'}));image.src=url;
   try{await image.decode();}finally{URL.revokeObjectURL(url);}
   result.set(id,levels.map(level=>{const bitmap=document.createElement('canvas');bitmap.width=Math.max(1,Math.ceil(sample.w*level));bitmap.height=Math.max(1,Math.ceil(sample.h*level));bitmap.getContext('2d').drawImage(image,0,0,bitmap.width,bitmap.height);return {bitmap,level};}));
  }));
  return result;
 }
 function drawAll(target,set,ratio,{rest=false,clear=true}={}){
  target.save();target.setTransform(1,0,0,1,0,0);if(clear)target.clearRect(0,0,target.canvas.width,target.canvas.height);
  for(const d of drawings){
   const levels=set.get(d.id);if(!levels)continue;const scale=GLYPH*d.size*(rest?1:d.s),sprite=scale*ratio<=levels[0].level*1.05?levels[0]:levels[1];
   const cos=Math.cos(d.angle)*scale*ratio,sin=Math.sin(d.angle)*scale*ratio;
   target.setTransform(cos,sin,-sin,cos,(d.x+(rest?0:d.dx))*ratio,(d.y+(rest?0:d.dy))*ratio);target.drawImage(sprite.bitmap,-d.w/2,-d.h/2,d.w,d.h);
  }
  target.restore();
 }
 function draw(){if(sprites)drawAll(ctx,sprites,dpr);}
 async function refreshSprites(){
  const colors=inks(),key=`${colors.line}|${colors.cut}|${dpr}`;if(key===spriteKey)return;spriteKey=key;
  const job=refreshing=bitmaps(colors,dpr);const result=await job;if(disposed||refreshing!==job)return;
  sprites=result;draw();layer.classList.add('interactive-wallpaper');
 }

 function layout(){
  hover=null;awake.clear();drawings=[];grid=new Map();
  const box=home.getBoundingClientRect();width=Math.max(1,box.width);height=Math.max(1,box.height);
  const ox=(width-540)/2,oy=(height-540)/2;origin={x:ox,y:oy};
  dpr=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  for(let ty=Math.floor(-oy/540)-1;ty<=Math.ceil((height-oy)/540);ty++)for(let tx=Math.floor(-ox/540)-1;tx<=Math.ceil((width-ox)/540);tx++)for(const original of originals){
   const {cx,cy}=original;
   // Cells of the tile on the page-wide grid; a cell inside a big block only
   // draws when it is the block's first one, centred on the whole block.
   const gx=tx*20+Math.floor(cx/30),gy=ty*20+Math.floor(cy/30),bx=gx-mod2(gx),by=gy-mod2(gy),big=bigBlock(bx,by);
   if(big&&(gx!==bx||gy!==by))continue;
   const size=big?2:1,x=ox+tx*540+(cx+(big?15:0))*SCALE,y=oy+ty*540+(cy+(big?15:0))*SCALE;if(x< -80||y< -80||x>width+80||y>height+80)continue;
   const column=Math.round((x-ox-PITCH/2-(big?PITCH/2:0))/PITCH),row=Math.round((y-oy-PITCH/2-(big?PITCH/2:0))/PITCH);
   const d={id:original.id,w:original.w,h:original.h,angle:original.angle,x,y,dx:0,dy:0,vx:0,vy:0,s:1,vs:0,r:12.5*size,size,column,row,ahead:[],behind:[]};
   drawings.push(d);for(let i=0;i<size;i++)for(let j=0;j<size;j++)grid.set((column+i)*4096+row+j,d);
  }
  // Neighbour pairs, found once: each drawing pushes the ones ahead of it on
  // the grid and is pushed by the ones behind it. Some neighbours already
  // overlap a little at rest (the tile's drawings are not on an exact grid);
  // that overlap is their slack, so they only push when they grow or move
  // closer, and settle where they started.
  for(const d of drawings)for(const [dc,dr] of [[1,0],[0,1],[1,1],[-1,1]]){
   const other=cell(d.column+dc,d.row+dr);if(!other||other===d||d.ahead.some(pair=>pair.other===other))continue;
   const pair={d,other,slack:Math.max(0,d.r+other.r+1.4-Math.hypot(other.x-d.x,other.y-d.y))};d.ahead.push(pair);other.behind.push(pair);
  }
  // Bitmaps follow the device pixel ratio (a window moved to another screen).
  if(spriteKey&&!spriteKey.endsWith(`|${dpr}`))refreshSprites();else draw();
 }
 const visible=()=>home.dataset.scenario==='black'&&home.dataset.history!=='true'&&!document.querySelector('dialog[open]')&&!document.hidden;
 function touch(event){
  if(!visible()||event.target.closest('button,a,input,textarea,dialog,#home-chat,#home-speech,#home-history')){hover=null;wake();return;}
  const rect=home.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;let distance=19,nearest=null;
  // Only the cells around the pointer can hold the drawing under it.
  const column=Math.round((x-origin.x-PITCH/2)/PITCH),row=Math.round((y-origin.y-PITCH/2)/PITCH);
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
  const scaleTarget=d=>d===hover?hoverScale(d.size,reduced.matches):1;
  for(let step=0;step<steps;step++){
  for(const d of awake){d.vs+=((scaleTarget(d)-d.s)*240-d.vs*(reduced.matches?34:13))*dt;d.s+=d.vs*dt;d.vx+=(-d.dx*85-d.vx*12)*dt;d.vy+=(-d.dy*85-d.vy*12)*dt;}
  // A pair of two sleeping drawings never touches; every other pair is
  // pushed once, by its awake end (the one behind when both are awake).
  for(const d of [...awake]){for(const pair of d.ahead)push(pair,dt);for(const pair of d.behind)if(!awake.has(pair.d))push(pair,dt);}
  for(const d of awake){d.dx+=d.vx*dt;d.dy+=d.vy*dt;}
  }
  for(const d of awake){
   const energetic=Math.abs(d.vx)+Math.abs(d.vy)+Math.abs(d.vs)+Math.abs(d.s-scaleTarget(d))>.008;
   if(energetic)moving=true;
   else if(d!==hover){d.dx=d.dy=d.vx=d.vy=d.vs=0;d.s=1;awake.delete(d);}
  }
  draw();
  if(moving)frame=requestAnimationFrame(update);
 }
 const observer=new ResizeObserver(()=>{layout();wake();});observer.observe(home);layout();
 // Inks follow the page's light or dark scheme.
 const scheme=matchMedia('(prefers-color-scheme: dark)'),recolor=()=>{refreshSprites();};scheme.addEventListener('change',recolor);
 const meta=new MutationObserver(recolor);document.querySelectorAll('meta[name="color-scheme"]').forEach(el=>meta.observe(el,{attributes:true}));
 await refreshSprites();
 const events=[['pointermove',touch],['pointerdown',touch],['pointerleave',leave],['pointerup',release],['pointercancel',leave]];events.forEach(([event,fn])=>home.addEventListener(event,fn));
 return {
  // The drawings at rest in a scheme's inks, over what the target already
  // holds (the picture shown while the scheme switches).
  async paint(target,colors){const ratio=target.canvas.width/width,set=await bitmaps({line:colors.line,cut:colors.page},ratio);drawAll(target,set,ratio,{rest:true,clear:false});},
  dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();meta.disconnect();scheme.removeEventListener('change',recolor);events.forEach(([event,fn])=>home.removeEventListener(event,fn));canvas.remove();layer.classList.remove('interactive-wallpaper');}
 };
}
