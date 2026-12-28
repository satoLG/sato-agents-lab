// Abertura: o robô de capuz desenhado só em traço. O traço fraco já está lá e o
// traço forte se completa conforme a página carrega (ADR 0048). Mesma interface
// da tela anterior: set(0-100), done() e dispose().
const PATHS=[
 'M68 236C58 196 58 150 72 120C90 80 140 50 200 34C225 27 246 23 256 25C276 31 284 52 291 78C300 105 316 138 323 166C328 190 327 220 316 240',
 'M250 26C246 50 242 68 252 88C264 112 292 134 307 156',
 'M85 232C76 196 80 160 94 140C112 114 152 108 192 88C222 108 258 108 282 128C304 148 312 190 302 234',
 'M92 230C90 198 92 172 100 158C116 130 152 115 192 114C236 115 270 130 283 160C290 182 290 205 286 230',
 'M141 141C132 141 130 146 130 156L130 181C130 192 134 196 143 196L156 196C165 196 168 191 168 182L168 155C168 145 164 141 156 141Z',
 'M236 141C227 141 225 146 225 156L225 181C225 192 229 196 238 196L251 196C260 196 263 191 263 182L263 155C263 145 259 141 251 141Z',
 'M66 240C90 230 130 229 196 235C250 232 300 226 328 241C344 251 343 268 328 277C300 290 240 290 196 282C150 288 90 292 66 280C48 270 47 249 66 240',
 'M74 259C96 250 122 250 146 259',
 'M316 258C296 265 268 268 240 264',
 'M142 262C148 260 154 263 157 266C160 260 170 259 173 266C177 264 184 261 191 264',
 'M157 266C156 274 160 279 166 279C172 278 175 273 173 266',
 'M161 279C158 308 156 338 154 364M154 364L148 377L159 377Z',
 'M170 279C171 302 171 326 170 349M170 349L165 361L176 361Z',
 'M66 282C54 296 46 314 34 334',
 'M327 279C340 297 346 318 362 341',
 'M34 334L52 331L58 345L72 335L84 352L96 338L112 344L120 358L130 340L146 349',
 'M180 350L194 338L210 356L220 343L238 347L250 360L260 340L278 348L292 336L304 354L314 337L332 343L340 332L362 341',
];
const NS='http://www.w3.org/2000/svg',DRAW_MS=2200;
export function createOpening(host){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const svg=document.createElementNS(NS,'svg');svg.setAttribute('class','opening-art');svg.setAttribute('viewBox','0 0 400 400');svg.setAttribute('aria-hidden','true');
 const layer=name=>{const g=document.createElementNS(NS,'g');g.setAttribute('class',name);for(const d of PATHS){const path=document.createElementNS(NS,'path');path.setAttribute('d',d);g.append(path);}svg.append(g);return g;};
 layer('opening-faint');const ink=[...layer('opening-ink').children];
 host.prepend(svg);
 let lengths=null,total=0,target=0,shown=0,frame=0,started=0,last=0,finished=null,disposed=false;
 function paint(){
  // Measured on the first paint: a hidden SVG has no lengths.
  if(!lengths){lengths=ink.map(path=>path.getTotalLength());total=lengths.reduce((sum,length)=>sum+length,0);if(!total){lengths=null;return;}}
  let left=total*shown/100;
  ink.forEach((path,index)=>{const length=lengths[index],drawn=Math.max(0,Math.min(length,left));left-=length;path.style.strokeDasharray=`${length} ${length+1}`;path.style.strokeDashoffset=String(length-drawn);path.style.opacity=drawn>0?'1':'0';});
  svg.dataset.progress=String(Math.round(shown));
 }
 // The line follows the real loading, but never jumps: the whole drawing takes
 // at least DRAW_MS.
 function step(now){
  frame=0;if(disposed)return;
  if(!started)started=last=now;
  shown=Math.min(target,shown+(now-last)/DRAW_MS*100);last=now;paint();
  if(shown>=100){finished?.();return;}
  if(shown<target)frame=requestAnimationFrame(step);else started=0;
 }
 function run(){if(!frame&&!disposed)frame=requestAnimationFrame(step);}
 return {
  set(value){target=Math.max(target,Math.min(100,value));if(reduced){shown=target;paint();return;}run();},
  done(){target=100;if(reduced){shown=100;paint();return Promise.resolve();}return new Promise(resolve=>{finished=resolve;if(shown>=100)resolve();else run();});},
  dispose(){disposed=true;cancelAnimationFrame(frame);finished?.();},
 };
}
