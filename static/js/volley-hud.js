import {t} from './i18n.js';

// The count of the beach volleyball (ADR 0061): hits in a row, the best of this
// visit and a way out. It only counts; the rules are the game's.
const KEY='sato-volley-best',WORTH=3;
const BALL='<path d="M12.1 3.1c5-.1 8.8 3.7 8.9 8.8.1 5.1-3.7 9-8.9 9.1-5.1 0-9-3.8-9.1-8.9C2.9 7 6.9 3.2 12.1 3.1Z"/><path d="M12 12.1c-.3-3.3.5-6.3 2.5-8.7M12 12.1c3-1.3 6-1.3 8.8.1M12 12.1c-2.7 1.9-4.5 4.5-5.2 7.3M8.3 4.1c-1.5 2.9-1.9 6-1.2 9.2M20.1 8.5c-2.6-1.2-5.3-1.4-8-.6M15.9 19.9c.3-2.7-.3-5.2-1.9-7.5"/>';
const CROSS='<path d="M5.6 5.8C6.7 6.9 15.8 15.8 18.5 18.4M18.3 5.5C14.6 9.6 9.8 14.3 5.7 18.5"/>';
const drawn=(name,path)=>`<svg class="${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

// The sum alone, with no page. keep: {get(),set(value)}.
export function createTally(keep){
 let rallies=0,over=false,best=Math.max(0,Math.floor(Number(keep.get())||0));
 return {
  get rallies(){return rallies;},get best(){return Math.max(best,rallies);},get over(){return over;},
  // Beating one or two hits is no record worth a word.
  get record(){return rallies>best&&rallies>=WORTH;},
  start(){rallies=0;over=false;},
  hit(){if(over){rallies=0;over=false;}return ++rallies;},
  drop(){const result={rallies,best:Math.max(best,rallies),record:!over&&rallies>best&&rallies>=WORTH};over=true;if(result.best>best)keep.set(best=result.best);return result;},
 };
}
const session={get(){try{return sessionStorage.getItem(KEY);}catch{return 0;}},set(value){try{sessionStorage.setItem(KEY,String(value));}catch{}}};

export function createVolleyHud(home,{onQuit}={}){
 const tally=createTally(session),box=document.createElement('div'),stop=new AbortController(),{signal}=stop;box.className='volley-hud';box.hidden=true;
 box.innerHTML=`<div class="volley-sheet glass">${drawn('volley-ball',BALL)}<strong></strong><span class="volley-unit"></span><span class="volley-best"></span></div><p class="sr-only" role="status"></p><button class="volley-quit icon-button glass" type="button">${drawn('',CROSS)}</button>`;
 const [count,unit,best,said,quit]=['strong','.volley-unit','.volley-best','[role=status]','button'].map(s=>box.querySelector(s)),reduced=matchMedia('(prefers-reduced-motion: reduce)');home.append(box);
 function write(record=tally.record){
  const n=tally.rallies;count.textContent=n;unit.textContent=t(n===1?'rebatida':'rebatidas');
  best.textContent=record?t('novo recorde!'):t('recorde {n}',{n:tally.best});box.dataset.record=String(record);box.dataset.over=String(tally.over);
  quit.title=t('Sair do vôlei');quit.setAttribute('aria-label',t('Sair do vôlei'));
 }
 const leave=()=>{if(!box.hidden)onQuit?.();};
 quit.addEventListener('click',leave,{signal});addEventListener('sato-langchange',()=>write(),{signal});
 // Esc leaves the match first; a question on the screen has it before.
 addEventListener('keydown',event=>{if(event.key!=='Escape'||event.repeat||box.hidden||event.defaultPrevented||home.dataset.talk==='ask'||document.querySelector('dialog[open]'))return;event.preventDefault();event.stopImmediatePropagation();leave();},{capture:true,signal});
 return {
  show(){tally.start();said.textContent='';write();box.hidden=false;home.dataset.volley='true';},
  hit(){tally.hit();write();if(!reduced.matches)count.animate([{transform:'scale(1)'},{transform:'scale(1.38) rotate(-4deg)',offset:.3},{transform:'scale(1)'}],{duration:340,easing:'ease-out'});return tally.rallies;},
  drop(){const result=tally.drop();write(result.record);said.textContent=result.record?t('Novo recorde: {n}',{n:result.rallies}):t('A bola caiu. Seguidas: {n}. Recorde: {best}',{n:result.rallies,best:result.best});return result;},
  hide(){if(!tally.over)tally.drop();box.hidden=true;delete home.dataset.volley;},
  get rallies(){return tally.rallies;},get best(){return tally.best;},
  dispose(){stop.abort();delete home.dataset.volley;box.remove();},
 };
}
