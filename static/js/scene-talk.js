import * as T from '../vendor/three.module.min.js';
import {createSpeechBalloon} from './speech-balloon.js';
import {getLang} from './i18n.js';

// What the world writes over itself: the balloon of somebody who is not our
// robot, with its answers, and the small count of a game played on foot.
const SCORE={pt:{count:'Seguidas',best:'Recorde',leave:'Sair do vôlei'},en:{count:'In a row',best:'Best',leave:'Leave the game'}};
const el=(tag,className,text='')=>{const e=document.createElement(tag);e.className=className;e.textContent=text;return e;};

// `project(v)` turns a point of the world into the layer's pixels: {x,y,ahead,near}
// (near: pixels of one world metre there).
export function createSceneTalk(home,{project}){
 const live=new Set(),at=new T.Vector3(),score=el('div','scene-score glass');score.hidden=true;home.append(score);
 const count=el('strong',''),best=el('strong',''),a=el('span',''),b=el('span',''),leave=el('button','scene-score-leave');leave.type='button';
 leave.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M5.4 5.6c4.1 4.3 8.6 8.4 13.2 12.8M18.4 5.4C14.1 9.8 9.9 14.2 5.6 18.5"/></svg>';
 a.append(el('i',''),count);b.append(el('i',''),best);score.append(a,b,leave);let quit=null,shown=-1;
 leave.addEventListener('click',()=>quit?.());
 function say({text,options=null,at:where,onPick}){
  const box=el('div','scene-talk'),words=el('div','scene-talk-words'),line=el('p','',text);box.hidden=true;words.append(line);
  words.setAttribute('role',options?'dialog':'status');if(options)words.setAttribute('aria-label',text);
  const handle={where,balloon:null,pick,options,close};
  if(options){const row=el('div','scene-talk-answers');options.forEach(({id,label},i)=>{const button=el('button',i?'':'scene-talk-yes',label);button.type='button';button.addEventListener('click',()=>pick(id));row.append(button);});words.append(row);}
  box.append(words);home.append(box);handle.balloon=createSpeechBalloon(box,words);live.add(handle);place(handle);handle.balloon.open();
  function pick(id){if(!live.has(handle))return;close();onPick?.(id);}
  function close(){if(!live.delete(handle))return;words.inert=true;handle.balloon.close().then(()=>{handle.balloon.dispose();box.remove();});}
  return {close};
 }
 function place({where,balloon}){const p=project(at.copy(where()));balloon.point(p.ahead?{x:p.x,y:p.y,r:Math.max(10,Math.min(70,p.near*.3))}:null);}
 // E and Enter give the first answer, Escape the last; Escape also leaves a game.
 const keys=event=>{
  if(event.repeat||event.defaultPrevented||event.target.closest?.('input,textarea,[contenteditable=true],dialog'))return;
  const asked=[...live].find(h=>h.options),key=event.key.toLowerCase();
  if(asked&&(key==='e'||key==='enter'&&!event.target.closest?.('button'))){event.preventDefault();event.stopPropagation();asked.pick(asked.options[0].id);}
  else if(key==='escape'&&(asked||quit)){event.preventDefault();event.stopPropagation();if(asked)asked.pick(asked.options.at(-1).id);else quit();}
 };
 addEventListener('keydown',keys,true);
 return {
  say,
  // Called once a frame: balloons follow whoever speaks.
  update(){for(const handle of live)place(handle);},
  // {count,best,state,onLeave}, or null to take it away.
  score(value){
   score.hidden=!value;quit=value?.onLeave||null;if(!value){shown=-1;return;}
   const w=SCORE[getLang()==='en'?'en':'pt'];a.firstChild.textContent=w.count;b.firstChild.textContent=w.best;leave.setAttribute('aria-label',w.leave);leave.title=w.leave;
   count.textContent=value.count;best.textContent=value.best;score.dataset.state=value.state||'';
   if(value.count>shown&&shown>=0){count.classList.remove('scene-score-up');void count.offsetWidth;count.classList.add('scene-score-up');}shown=value.count;
  },
  clear(){for(const handle of [...live])handle.close();this.score(null);},
  dispose(){removeEventListener('keydown',keys,true);for(const handle of live)handle.balloon.dispose();live.clear();home.querySelectorAll('.scene-talk').forEach(e=>e.remove());score.remove();},
 };
}
