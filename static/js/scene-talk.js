import {createSpeechBalloon} from './speech-balloon.js';
import {t} from './i18n.js';

// Talking inside the scene (ADR 0061): whoever speaks there gets the balloon of
// ADR 0053, and what the visitor may answer is written in it as paper buttons.
// One instance serves everybody: only one of them speaks at a time.
const GUARD=250;
// How long a line stays: enough to read it twice, never forever.
export const readingTime=text=>Math.max(1700,Math.min(6000,1100+text.length*58));

// The head of whoever speaks as a circle in the layer's pixels, or null behind
// the camera. point: a world Vector3; radius: in world metres.
export function headOnScreen(camera,point,radius,width,height){
 const v=point.clone().applyMatrix4(camera.matrixWorldInverse),far=-v.z;if(far<=camera.near)return null;
 const r=radius*camera.projectionMatrix.elements[5]/far*height/2;v.applyMatrix4(camera.projectionMatrix);
 return {x:(v.x+1)*width/2,y:(1-v.y)*height/2,r:Math.max(8,Math.min(90,r))};
}

export function createSceneTalk(home,{onLine,onChoice}={}){
 const voices=new Map(),stop=new AbortController();
 let live=null,asked=null,timer=0,turn=0,spot=null;
 // Cream paper for people; the dark tone for what has no body (the passage).
 function voice(tone){
  if(voices.has(tone))return voices.get(tone);
  const box=document.createElement('div'),words=document.createElement('div'),line=document.createElement('p'),row=document.createElement('div');
  box.className=`scene-talk ${tone&&'scene-talk-dark'}`.trim();box.hidden=true;words.className='scene-talk-words';row.className='scene-talk-choices';
  words.append(line,row);box.append(words);home.append(box);
  const made={box,words,line,row,balloon:createSpeechBalloon(box,words,{tone})};voices.set(tone,made);
  words.addEventListener('click',()=>{if(asked&&!asked.ready)next();});return made;
 }
 function write(tone,text,choices,who){
  clearTimeout(timer);turn++;const v=voice(tone),fresh=live!==v||!v.balloon.opened;if(live&&live!==v)live.balloon.close();live=v;
  v.line.textContent=text;v.row.replaceChildren(...choices.map(({id,label},i)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.choice=id;b.addEventListener('click',event=>{event.stopPropagation();pick(i);});return b;}));
  v.row.hidden=!choices.length;v.words.inert=false;home.dataset.talk=asked?'ask':'say';
  v.words.setAttribute('role',choices.length?'dialog':'status');if(choices.length)v.words.setAttribute('aria-label',text);else v.words.removeAttribute('aria-label');
  v.balloon.point(spot);if(fresh)v.balloon.open();else v.balloon.bump();onLine?.(who,text);return v;
 }
 function hush(){clearTimeout(timer);turn++;delete home.dataset.talk;if(!live)return;live.words.inert=true;if(live.words.contains(document.activeElement))document.activeElement.blur();live.balloon.close();live=null;}
 function settle(id){
  const {done}=asked,now=turn;asked=null;if(live?.words.contains(document.activeElement))document.activeElement.blur();
  // Whoever waited may have something to say next: then the balloon stays.
  if(home.dataset.talk)home.dataset.talk='say';if(live)live.words.inert=true;done(id);setTimeout(()=>{if(turn===now)hush();},0);
 }
 function next(){
  const a=asked,text=a.lines[a.at++];a.ready=a.at===a.lines.length;
  const v=write(a.tone,text,a.ready?a.choices:[],a.who);
  if(!a.ready){timer=setTimeout(next,readingTime(text));return;}
  a.since=performance.now();a.focus=a.start;v.row.children[a.focus].focus({preventScroll:true});
 }
 // The tap or key that opened the balloon must not answer it too.
 function pick(i){if(!asked?.ready||performance.now()-asked.since<GUARD||!asked.choices[i])return;const {id}=asked.choices[i];onChoice?.(id);settle(id);}
 addEventListener('keydown',event=>{
  if(!asked||event.ctrlKey||event.metaKey||event.altKey||event.target.closest?.('input,textarea,[contenteditable=true],dialog'))return;
  const key=event.key.toLowerCase(),digit=/^[1-9]$/.test(key),side={arrowleft:-1,arrowup:-1,arrowright:1,arrowdown:1}[key];
  if(!digit&&!side&&!['e','enter',' ','escape'].includes(key))return;
  event.preventDefault();event.stopImmediatePropagation();if(event.repeat)return;
  if(key==='escape')settle(null);
  else if(!asked.ready){if(!digit&&!side)next();}
  else if(digit)pick(Number(key)-1);
  else{
   const buttons=[...live.row.children],on=buttons.indexOf(document.activeElement);if(on>=0)asked.focus=on;
   if(side){asked.focus=(asked.focus+side+buttons.length)%buttons.length;buttons[asked.focus].focus({preventScroll:true});}else pick(asked.focus);
  }
 },{capture:true,signal:stop.signal});
 return {
  // Every frame while `opened`: {x,y,r} in the pixels of #home, or null.
  point(next){spot=next;for(const v of voices.values())if(!v.box.hidden)v.balloon.point(next);},
  get opened(){return [...voices.values()].some(v=>!v.box.hidden);},
  get asking(){return !!asked;},
  // lines: said one after the other, the last one with the choices. `start` is
  // the choice that has the focus. Resolves to the chosen id, or null.
  ask({lines,choices,who='',tone='',start=0}){if(asked)settle(null);return new Promise(done=>{asked={lines,choices,who,tone,start,done,at:0,ready:false,focus:start,since:0};next();});},
  // A loose line, which goes away by itself. A pending question comes first.
  say(text,{ms=readingTime(text),who='',tone=''}={}){if(asked)return false;write(tone,text,[],who);timer=setTimeout(hush,ms);return true;},
  close(){if(asked)settle(null);hush();},
  dispose(){if(asked)settle(null);clearTimeout(timer);stop.abort();delete home.dataset.talk;for(const v of voices.values()){v.balloon.dispose();v.box.remove();}voices.clear();live=null;},
 };
}

// What the child of the beach says. Each call may also leave a loose line
// behind it, so the scene only has to go on with the answer.
const KID={who:'kid'},pickOne=list=>list[Math.floor(Math.random()*list.length)];
let met=false,taught=false;
export async function volleyInvite(talk){
 const lines=met?[t('Você voltou! Quer jogar vôlei?')]:[t('Oi! Nunca vi você por aqui.'),t('Quer jogar vôlei comigo?')];
 const answer=await talk.ask({...KID,lines,choices:[{id:'play',label:t('Bora!')},{id:'later',label:t('Agora não')}]});
 if(answer)met=true;
 if(answer==='play'){talk.say(taught?t('Eba! Lá vai!'):t('É só não deixar a bola cair. Rebate ela pra cá!'),KID);taught=true;}
 else if(answer)talk.say(t('Tá bom! Vou ficar treinando aqui.'),KID);
 return answer==='play';
}
export const downWords=({rallies,record})=>record?t('Uau, {n}! É o nosso recorde!',{n:rallies}):rallies>1?t('Caiu! Foram {n} seguidas.',{n:rallies}):t('Ih, caiu!');
// After the ball fell: one more? `result` is what hud.drop() gives back.
export async function volleyAgain(talk,result){
 const answer=await talk.ask({...KID,lines:[`${downWords(result)} ${t('Mais uma?')}`],choices:[{id:'again',label:t('Mais uma!')},{id:'stop',label:t('Agora chega')}]});
 if(answer==='stop')volleyBye(talk);return answer==='again';
}
// For a game that serves again by itself, without asking.
export const volleyDown=(talk,result)=>talk.say(result.record?downWords(result):pickOne([t('Opa! De novo, de novo!'),t('Quase! Mais uma!'),t('Ih, caiu! Lá vai outra!')]),{...KID,ms:1900});
// In the middle of a rally, every tenth hit.
export const volleyCheer=(talk,rallies)=>rallies>0&&rallies%10===0&&talk.say(t('{n} seguidas! Isso!',{n:rallies}),{...KID,ms:1600});
export const volleyBye=talk=>talk.say(t('Foi divertido! Volta depois, tá?'),KID);

// The black passage asks by itself. "No" has the focus: a hurried key stays here.
export const askToGoBack=async talk=>await talk.ask({who:'passage',tone:'balloon-dark',lines:[t('Tem certeza que deseja voltar?')],choices:[{id:'yes',label:t('Sim')},{id:'no',label:t('Não')}],start:1})==='yes';
