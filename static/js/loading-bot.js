// Loading screen: the robot's ball, big eyes on the viewer, assembles square
// by square as the page loads. Each square falls down its column as a bright "matrix" glyph and
// lands as a tile of the static robot picture. `set(value)` takes 0-100;
// `done()` resolves once the last square has landed.
// The ball is drawn here rather than loaded: a white sphere, a dark visor and
// two large LED eyes looking straight out.
function drawBall(px){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=px;const g=canvas.getContext('2d'),c=px/2,r=px*.47;
 const shell=g.createRadialGradient(c-r*.35,c-r*.4,r*.1,c,c,r);shell.addColorStop(0,'#ffffff');shell.addColorStop(.55,'#eef2f4');shell.addColorStop(1,'#b8c3ca');
 g.fillStyle=shell;g.beginPath();g.arc(c,c,r,0,Math.PI*2);g.fill();
 const vw=r*1.56,vh=r*1.02,vx=c-vw/2,vy=c-vh/2+r*.06,visor=g.createLinearGradient(0,vy,0,vy+vh);visor.addColorStop(0,'#1a222b');visor.addColorStop(1,'#06090d');
 g.fillStyle=visor;g.beginPath();g.roundRect(vx,vy,vw,vh,vh*.42);g.fill();
 g.fillStyle='rgba(255,255,255,.05)';g.beginPath();g.roundRect(vx+vw*.08,vy+vh*.07,vw*.84,vh*.18,vh*.09);g.fill();
 const step=r*.078,dot=step*.74;g.fillStyle='#5cb8ff';g.shadowColor='#3d9bff';g.shadowBlur=step*1.4;
 for(const side of [-1,1]){
  const ex=c+side*vw*.22,ey=vy+vh*.52,cols=5,rows=8;
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
   const corner=(i===0||i===cols-1)&&(j===0||j===rows-1);if(corner)continue;
   g.fillRect(ex+(i-(cols-1)/2)*step-dot/2,ey+(j-(rows-1)/2)*step-dot/2,dot,dot);
  }
 }
 return canvas;
}
export function createLoadingBot(host,{cells=26,size=156}={}){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const canvas=document.createElement('canvas'),dpr=Math.min(2,devicePixelRatio||1),px=Math.round(size*dpr);
 canvas.className='loading-bot';canvas.width=canvas.height=px;canvas.style.width=canvas.style.height=`${size}px`;canvas.setAttribute('aria-hidden','true');
 host.prepend(canvas);
 const ctx=canvas.getContext('2d'),cell=px/cells,accent=getComputedStyle(host).getPropertyValue('--accent').trim()||'#b1e9fb';
 let image=null,tiles=[],target=0,shown=0,frame=0,last=0,finished=null,disposed=false;
 image=drawBall(px);prepare();const ready=Promise.resolve();
 function prepare(){
  // Every square that touches the ball becomes a tile, edge squares included,
  // so the finished ball keeps a round outline.
  const c=cells/2,r=cells*.47;
  for(let y=0;y<cells;y++)for(let x=0;x<cells;x++)if(Math.hypot(Math.max(x-c,0,c-x-1),Math.max(y-c,0,c-y-1))<r)tiles.push({x,y,start:null});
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
