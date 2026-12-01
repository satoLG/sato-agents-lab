// Loading screen: the Vendedor robot assembles square by square as the page
// loads. Each square falls down its column as a bright "matrix" glyph and
// lands as a tile of the static robot picture. `set(value)` takes 0-100;
// `done()` resolves once the last square has landed.
export function createLoadingBot(host,{src,cells=24,size=132}={}){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const canvas=document.createElement('canvas'),dpr=Math.min(2,devicePixelRatio||1),px=Math.round(size*dpr);
 canvas.className='loading-bot';canvas.width=canvas.height=px;canvas.style.width=canvas.style.height=`${size}px`;canvas.setAttribute('aria-hidden','true');
 host.prepend(canvas);
 const ctx=canvas.getContext('2d'),cell=px/cells,accent=getComputedStyle(host).getPropertyValue('--accent').trim()||'#b1e9fb';
 let image=null,tiles=[],target=0,shown=0,frame=0,last=0,finished=null,disposed=false;
 const ready=new Promise(resolve=>{const img=new Image();img.decoding='async';img.onload=()=>{image=img;prepare();resolve();};img.onerror=()=>resolve();img.src=src;});
 function prepare(){
  // Only squares that hold part of the robot become tiles.
  const probe=document.createElement('canvas');probe.width=probe.height=cells;const g=probe.getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0,cells,cells);
  const alpha=g.getImageData(0,0,cells,cells).data;
  for(let y=0;y<cells;y++)for(let x=0;x<cells;x++)if(alpha[(y*cells+x)*4+3]>24)tiles.push({x,y,start:null});
  // Rows fill from the bottom up, each row in a shuffled order, so the ball
  // rises out of the rain instead of wiping in like a bar.
  const jitter=new Map(tiles.map(tile=>[tile,Math.random()]));
  tiles.sort((a,b)=>(b.y+jitter.get(b)*3)-(a.y+jitter.get(a)*3));
 }
 const FALL=260;
 function draw(now){
  ctx.clearRect(0,0,px,px);
  const count=Math.floor(shown/100*tiles.length);
  for(let i=0;i<tiles.length;i++){
   const tile=tiles[i];
   if(i<count&&tile.start===null)tile.start=now;
   if(tile.start===null)continue;
   const t=Math.min(1,(now-tile.start)/FALL),x=tile.x*cell,y=tile.y*cell;
   if(t<1){
    // The falling glyph and its fading trail.
    const head=y-(1-t)*cell*5;ctx.fillStyle=accent;
    for(let k=0;k<4;k++){ctx.globalAlpha=(1-k/4)*.85*(1-t*.4);ctx.fillRect(x+cell*.18,head-k*cell*.9,cell*.64,cell*.64);}
    ctx.globalAlpha=1;
   }else{
    ctx.drawImage(image,tile.x*image.width/cells,tile.y*image.height/cells,image.width/cells,image.height/cells,x,y,cell+.5,cell+.5);
    // A landed square glows for a moment before it settles.
    const glow=1-Math.min(1,(now-tile.start-FALL)/320);
    if(glow>0){ctx.globalAlpha=glow*.55;ctx.fillStyle=accent;ctx.fillRect(x,y,cell,cell);ctx.globalAlpha=1;}
   }
  }
 }
 function tick(now){
  frame=0;if(disposed)return;
  const dt=Math.min(64,now-(last||now));last=now;
  // Displayed progress eases toward the real one and never stalls at 100.
  shown=target>=100?Math.min(100,shown+dt*.09):shown+(target-shown)*Math.min(1,dt/420);
  if(image)draw(now);
  const settled=image&&shown>=100&&tiles.every(tile=>tile.start!==null&&now-tile.start>FALL+320);
  if(settled||(!image&&shown>=100&&target>=100)){finished?.resolve();return;}
  frame=requestAnimationFrame(tick);
 }
 function set(value){target=Math.max(target,Math.min(100,value||0));if(!frame&&!disposed)frame=requestAnimationFrame(tick);}
 function done(){
  if(!finished){let resolve;const promise=new Promise(r=>{resolve=r;});finished={promise,resolve};}
  set(100);
  if(reduced){shown=100;if(image){for(const tile of tiles)tile.start=-1e9;draw(performance.now());}finished.resolve();}
  // A broken image or a background tab never holds the page hostage.
  return Promise.race([ready.then(()=>finished.promise),new Promise(r=>setTimeout(r,2600))]);
 }
 return {set,done,dispose(){disposed=true;cancelAnimationFrame(frame);}};
}
