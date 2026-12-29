// Abertura: o robô de capuz desenhado a giz, um traço de cada vez (ADR 0051).
// Canvas próprio, sem biblioteca: o giz é um punhado de grãos ao longo de cada
// traço, e o que já foi riscado fica no quadro. Interface: set(0-100), done() e
// dispose().

// [cor, espessura, pontos]. Os pontos são unidos por uma curva suave; um ponto
// repetido faz um canto. A ordem é a ordem do desenho.
const CHALK='#fbf7e8',HOOD='#e3ab7c',EYE='#a8e6ff',GRASS='#c4e59c',SUN='#ffe39a';
const SKETCH=[
 // Nuvens
 [CHALK,3,'38,92 46,74 66,72 74,56 96,54 106,70 124,70 132,88'],
 [CHALK,2,'50,98 80,96 116,99'],
 [CHALK,3,'300,120 306,106 322,106 330,92 350,94 356,108 372,110 376,122'],
 // Capuz
 [CHALK,6,'128,212 116,184 116,146 130,110 158,82 190,62 226,46 236,44'],
 [CHALK,6,'236,44 236,44 232,64 242,82 266,104 282,136 286,176 274,214'],
 [CHALK,4,'232,64 214,72 198,86'],
 [CHALK,4.5,'136,208 130,170 138,138 162,118 200,110 240,118 262,140 268,172 264,208'],
 // Hachura do capuz
 [HOOD,3.5,'128,150 146,116'],[HOOD,3.5,'125,170 138,140'],[HOOD,3.5,'158,110 188,76'],[HOOD,3.5,'186,104 214,66'],
 [HOOD,3.5,'218,106 232,88'],[HOOD,3.5,'250,126 260,108'],[HOOD,3.5,'270,170 280,148'],[HOOD,3.5,'268,198 280,174'],
 // Visor e olhos
 [CHALK,4,'162,130 146,138 142,160 144,188 158,200 200,204 242,200 256,188 258,160 254,138 238,130 200,127 162,130'],
 [EYE,11,'170,152 170,153'],[EYE,11,'183,152 183,153'],[EYE,11,'170,166 170,167'],[EYE,11,'183,166 183,167'],[EYE,11,'170,180 170,181'],[EYE,11,'183,180 183,181'],
 [EYE,11,'217,152 217,153'],[EYE,11,'230,152 230,153'],[EYE,11,'217,166 217,167'],[EYE,11,'230,166 230,167'],[EYE,11,'217,180 217,181'],[EYE,11,'230,180 230,181'],
 // Capa
 [CHALK,5.5,'132,212 164,224 200,228 238,224 270,212'],
 [CHALK,5.5,'130,214 112,246 100,276 90,298'],
 [CHALK,5.5,'272,214 290,246 300,274 312,298'],
 [CHALK,4.5,'90,298 108,294 112,312 112,312 126,298 126,298 142,318 142,318 156,302 156,302 174,322 174,322 188,306 188,306 204,326 204,326 220,306 220,306 238,320 238,320 252,302 252,302 266,314 266,314 278,298 278,298 290,310 290,310 296,294 296,294 312,298'],
 [HOOD,3.5,'112,282 128,248'],[HOOD,3.5,'126,292 144,252'],[HOOD,3.5,'256,290 244,252'],[HOOD,3.5,'278,282 262,246'],
 // Gola, fivela e cordão
 [CHALK,4,'126,238 162,252 200,256 242,252 276,236'],
 [SUN,4,'188,244 200,237 212,244 212,244 200,253 188,244'],
 [CHALK,3,'196,254 192,276 196,296'],[CHALK,3,'205,254 210,278 204,298'],
 // Mãos e pés
 [CHALK,5,'146,260 138,268 136,290 142,300 150,294 154,272 146,260'],
 [CHALK,5,'256,260 248,272 252,294 260,300 266,290 264,268 256,260'],
 [CHALK,5,'166,322 152,330 150,344 164,350 184,346 186,332 174,322'],
 [CHALK,5,'226,322 214,332 216,346 236,350 250,344 248,330 234,322'],
 // Chão, capim e flores
 [CHALK,4,'38,364 100,354 160,356 214,352 286,357 364,350'],
 [GRASS,3.5,'58,360 62,342 66,358 74,336 76,358 86,346 86,356'],
 [GRASS,3.5,'118,354 120,340 126,354 134,334 136,354'],
 [GRASS,3.5,'278,355 280,338 286,354 296,332 296,354 306,344 306,354'],
 [GRASS,3.5,'332,352 338,338 340,351 350,340 350,350'],
 [SUN,6,'98,340 99,341'],[SUN,6,'318,336 319,337'],[SUN,6,'264,372 265,373'],
 [GRASS,3,'150,374 172,370'],[GRASS,3,'214,376 240,373'],
 // Brilhos
 [SUN,3,'330,44 330,66'],[SUN,3,'319,55 341,55'],[SUN,2.5,'74,154 74,170'],[SUN,2.5,'66,162 82,162'],[SUN,2.5,'322,188 322,200'],[SUN,2.5,'316,194 328,194'],
];
// O desenho leva pelo menos este tempo, e nenhum quadro avança mais que STEP_MS:
// se a página travar carregando, o giz continua de onde parou, sem pular.
const DRAW_MS=3800,STEP_MS=34,HOLD=.9,SIZE=400;

// Ruído fixo: o mesmo desenho sai igual a cada visita e a cada redesenho.
function random(seed){return()=>{seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;};}

function curve(text){
 const p=text.split(' ').map(pair=>pair.split(',').map(Number)),out=[];
 for(let i=0;i<p.length-1;i++){
  const a=p[i-1]||p[i],b=p[i],c=p[i+1],d=p[i+2]||c;
  // A corner stays sharp: its repeated point stands in for the neighbour.
  if(b[0]===c[0]&&b[1]===c[1])continue;
  const steps=Math.max(1,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/1.3));
  for(let s=0;s<steps;s++){const t=s/steps,at=k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t);out.push([at(0),at(1)]);}
 }
 out.push(p.at(-1));return out;
}

function chalk([color,width,text],index){
 const next=random(index*7919+17),line=curve(text),phase=next()*6,grains=[];
 line.forEach(([x,y],i)=>{
  const [bx,by]=line[Math.min(line.length-1,i+1)],[ax,ay]=line[Math.max(0,i-1)],long=Math.hypot(bx-ax,by-ay)||1,nx=-(by-ay)/long,ny=(bx-ax)/long;
  // Uneven hand: the line wanders, and presses less where it starts and ends.
  const end=Math.min(1,.45+Math.min(i,line.length-1-i)/9),wander=Math.sin(i*.11+phase)*1.1+(next()-.5)*.9,w=width*end*(.8+next()*.4),dots=[];
  for(let k=0;k<Math.ceil(w*1.7);k++){const across=(next()-.5)*w+wander;dots.push([x+nx*across+(next()-.5),y+ny*across+(next()-.5),.7+next()*1.3,.35+next()*.65]);}
  // A second, thinner pass beside it, as in a sketch.
  if(width>=4&&next()>.3){const across=wander*-1.3+width*.75;dots.push([x+nx*across,y+ny*across,.8,.38]);}
  grains.push(dots);
 });
 return {color,grains,weight:Math.max(2.2,Math.sqrt(line.length))};
}

export function createOpening(host){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const canvas=document.createElement('canvas');canvas.className='opening-art';canvas.setAttribute('aria-hidden','true');canvas.dataset.progress='0';
 host.prepend(canvas);
 const context=canvas.getContext('2d');
 // Each stroke takes its own time, eased, with the hand lifting between two.
 const strokes=SKETCH.map(chalk),unit=DRAW_MS/strokes.reduce((sum,stroke)=>sum+stroke.weight+HOLD,0);
 let total=0;for(const stroke of strokes){stroke.start=total;stroke.time=stroke.weight*unit;total+=stroke.time+HOLD*unit;stroke.drawn=0;}
 let clock=0,target=0,complete=false,frame=0,last=0,width=0,finished=null,disposed=false;
 function paint(){
  const pixels=Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio||1));
  if(!pixels||!context)return;
  // A new size clears the canvas: what was already drawn is drawn again.
  if(pixels!==width){width=canvas.width=canvas.height=pixels;for(const stroke of strokes)stroke.drawn=0;}
  context.setTransform(width/SIZE,0,0,width/SIZE,0,0);
  for(const stroke of strokes){
   if(clock<stroke.start)break;
   const t=Math.min(1,(clock-stroke.start)/stroke.time),upto=Math.ceil(t*t*(3-2*t)*stroke.grains.length);
   context.fillStyle=stroke.color;
   for(;stroke.drawn<upto;stroke.drawn++)for(const [x,y,size,alpha] of stroke.grains[stroke.drawn]){context.globalAlpha=alpha;context.fillRect(x-size/2,y-size/2,size,size);}
  }
  canvas.dataset.progress=String(Math.floor(clock/total*100));
 }
 // Only the last strokes wait for the page; the rest does not stop for it.
 const limit=()=>complete?total:total*.86*Math.max(1,target/86);
 function step(now){
  frame=0;if(disposed)return;
  const ceiling=Math.min(total,limit());
  clock=Math.min(ceiling,clock+(last?Math.max(0,Math.min(STEP_MS,now-last)):0));last=now;paint();
  if(clock>=total){finished?.();return;}
  if(clock<ceiling)frame=requestAnimationFrame(step);else last=0;
 }
 function run(){
  if(disposed)return;
  // Reduced motion: the drawing is there at once, without the animation.
  if(reduced){clock=Math.min(total,limit());paint();if(clock>=total)finished?.();return;}
  if(!frame)frame=requestAnimationFrame(step);
 }
 addEventListener('resize',paint);
 run();
 return {
  set(value){target=Math.max(target,Math.min(100,value));run();},
  done(){complete=true;return new Promise(resolve=>{finished=resolve;if(clock>=total)resolve();else run();});},
  dispose(){disposed=true;cancelAnimationFrame(frame);removeEventListener('resize',paint);finished?.();},
 };
}

// The home loads this module by itself, ahead of the scene and its libraries, so
// the chalk starts while the rest is still coming.
const host=document.querySelector('#home-loading .loading-core');
export const opening=host&&createOpening(host);
