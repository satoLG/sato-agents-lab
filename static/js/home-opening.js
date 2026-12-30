// Abertura: o robô de capuz desenhado a giz, um traço de cada vez (ADR 0051).
// Canvas próprio, sem biblioteca: o giz é um punhado de grãos ao longo de cada
// traço, e o que já foi riscado fica no quadro. Interface: set(0-100), done() e
// dispose().

import {SKETCH,SIZE,chalk} from './chalk-robot.js';

// O desenho leva pelo menos este tempo, e nenhum quadro avança mais que STEP_MS:
// se a página travar carregando, o giz continua de onde parou, sem pular.
const DRAW_MS=3800,STEP_MS=34,HOLD=.9;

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
