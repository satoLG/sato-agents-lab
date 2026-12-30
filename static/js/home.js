import {createCompanionScene} from './home-scene.js';
import {createCompanionAudio} from './home-audio.js';
import {createSoundSettings} from './home-sound-settings.js';
import {createSpeechBubble} from './lab-dialogue.js';
import {chatIcon,copyMessageButton,thinkingPhrase,updateThinkingIndicator,forgetThinking} from './chat-ui.js';
import {formatChatAnswer} from './chat-markdown.js';
import {createChatTypewriter} from './chat-typewriter.js';
import {fitChatPreview} from './chat-preview.js';
import {hasInlineMedia,plainText} from './chat-media.js';
import {createHomeWallpaper} from './home-wallpaper.js';
import {createSpeechBalloon} from './speech-balloon.js';
import {createHomeJuice} from './home-juice.js';
import {planMimic} from './robot-mimic.js';
import {opening} from './home-opening.js';
import {t,locale,getLang,setLang,applyI18n} from './i18n.js';
import {createCommandMenu,createSuggestions,runnableCommand} from './home-composer.js';
import {createHomeGames,GAMES} from './home-games.js';

const $=id=>document.getElementById(id),API='/api/lab/hermes-chat',ROBOT='guide:hermes';
const bubble=createSpeechBubble();$('home-speech').append(bubble.el);
const speechMore=$('question-more').cloneNode(true);speechMore.id='speech-more';speechMore.hidden=true;bubble.actions.prepend(speechMore);
const speechTime=document.createElement('time'),speechMeta=document.createElement('span');speechMeta.className='bubble-meta';speechMeta.append(bubble.copy,speechTime);bubble.actions.append(speechMeta);
const preview=(text,limit)=>Array.from(text).length>limit?`${Array.from(text).slice(0,limit).join('').trimEnd()}…`:text;
const answerPreview=text=>{const lines=text.split('\n').slice(0,5).join('\n'),value=preview(lines,420);return lines!==text&&value===lines?value+'…':value;};
let wallpaper,scene,pose,csrf=null,authenticated=false,available=false,jobs=[],pollTimer,requesting=false,refreshing=null,disposed=false,lastSpoken='',reactionIndex=0;
let currentQuestion='',speechPending=false;
let conversations=[],conversationId=null,conversationTitle='',conversationRevision=0,historyView='sessions',hasEarlier=false,loadedEarlier=false,retryMessage=null;
const awaitingAnswers=new Set(),animatedAnswers=new Set(),playedMimics=new Set(),mimicReports=new Map();
const PLACEHOLDER='Pergunte algo…';
// Every visit starts with nothing but an "oi" balloon once the robot lands (ADR
// 0052). The robot answers with this line, and only then the page comes in.
const HELLO='Oi, sou o agente representante do Leonardo Sato, pode perguntar o que quiser.';
let greetingJob='';
applyI18n();
const questionCopy=copyMessageButton(()=>currentQuestion,t('Copiar pergunta'));questionCopy.id='question-copy';$('question-copy').replaceWith(questionCopy);
let soundRows;const audio=createCompanionAudio(()=>soundRows?.sync());
// Every hidden toggle on the home page pops in with a bounce or shrinks out,
// with no particles. A thread's own messages are
// revealed by revealThread, one by one, never by the containers' stagger; their
// wrapper never scales, or it would become the log's containing block mid-reveal.
// "oi" is the visitor's: its leg comes in from below the screen,
// beside the robot when there is no room under it. The robot's
// speech stands over its head, wherever that is (ADR 0055).
const hello=createSpeechBalloon($('home-hello'),$('home-hello-button'),{from:(w,h)=>({x:w*(h<500?.64:.5),y:h+16,r:0,gap:78})});
const robotSpeech=createSpeechBalloon($('home-speech'),bubble.el,{seated:true,tone:'balloon-dark'});
const juice=createHomeJuice($('home'),audio);
const juiceOptions={'home-loading':{shrink:'.loading-core'},'home-chat':{stagger:'.composer-row>button:not([hidden]),#home-send'},'home-history':{stagger:'.session-card'},'home-sessions':{stagger:'.session-card'},'last-question':{sound:'message'},'chat-peek':{fade:false},'home-commands':{fade:false}};
for(const el of document.querySelectorAll('#home [id]'))if(!['home-hello','home-hello-button','home-speech','robot-touch','home-suggestions','home-commands','history-thread','home-explore','home-interact'].includes(el.id)&&!el.closest('#home-suggestions,#home-commands'))juice.watch(el,juiceOptions[el.id]);
juice.watch(bubble.copy);
createHomeWallpaper($('home'),$('home-art')).then(value=>{if(disposed)value.dispose();else{wallpaper=value;prepareBackgrounds();}}).catch(error=>console.warn('Wallpaper animation unavailable',error));
const typing=createChatTypewriter(audio,()=>{measurePreviews();placeSpeech();historyScroll();});

function setPreviewCollapsed(collapsed){
 const wasCollapsed=$('home').dataset.previewCollapsed==='true',bubbles=['home-speech','last-question'].map($).filter(el=>!el.hidden&&el.checkVisibility?.()),rects=collapsed&&!wasCollapsed?bubbles.map(el=>el.getBoundingClientRect()):[];
 $('home').dataset.previewCollapsed=String(collapsed);if(!collapsed)delete $('home').dataset.previewDismissed;
 for(const id of ['home-speech','last-question']){$(id).inert=collapsed;$(id).setAttribute('aria-hidden',String(collapsed));}
 $('chat-peek').hidden=!jobs.length;$('chat-peek').setAttribute('aria-expanded',String(!collapsed));$('chat-peek').tabIndex=collapsed?0:-1;
 if(rects.length)juice.pop($('chat-peek'),{fade:false,delay:200});
 if(collapsed&&!wasCollapsed)robotSpeech.close({keep:true});
 if(!collapsed&&wasCollapsed)for(const el of bubbles){if(el.id==='home-speech')robotSpeech.open();else juice.pop(el,{fade:false});}
 if(collapsed){typing.finishAll();if($('last-question').contains(document.activeElement)||$('home-speech').contains(document.activeElement))$('chat-peek').focus({preventScroll:true});}
 updateSuggestions();
}
// A tap on the empty background folds the bubbles into the icon over the
// robot's head; a second one puts the icon away too. The icon brings them back.
function dismissPeek(){$('home').dataset.previewDismissed='true';$('chat-peek').tabIndex=-1;if(document.activeElement===$('chat-peek'))document.activeElement.blur();}
$('home').addEventListener('click',event=>{
 if(!jobs.length||$('home').dataset.greet||scene?.exploring||!$('home-history').hidden||document.querySelector('dialog[open]'))return;
 if(event.target.closest('button,a,input,textarea,label,dialog,#home-chat,#home-speech,#last-question,#home-history,#chat-peek,#game-layer,.home-header'))return;
 if($('home').dataset.previewCollapsed!=='true')setPreviewCollapsed(true);
 else if($('home').dataset.previewDismissed!=='true')dismissPeek();
});

$('chat-peek').addEventListener('click',()=>setPreviewCollapsed(false));

function status(text,error=false){text=t(text);$('home-chat-status').textContent=text;$('home-chat-status').dataset.error=String(error);$('home-chat-status').dataset.busy=String(/Enviando|preparando|Reconectando|Sending|Preparing|Reconnecting/i.test(text));}
function inputState(){const canSend=authenticated&&!requesting;$('home-input').disabled=!canSend;$('home-send').disabled=!canSend;$('history-new').disabled=requesting;document.querySelectorAll('.session-card').forEach(button=>button.disabled=requesting);}
function layoutViewport(){
 const viewport=window.visualViewport;document.documentElement.style.setProperty('--viewport-height',`${viewport?.height||innerHeight}px`);document.documentElement.style.setProperty('--viewport-top',`${viewport?.offsetTop||0}px`);layoutComposer();
}
function layoutComposer(){const chat=$('home-chat');if(chat.hidden)return;const height=`${document.querySelector('.home-composer').offsetHeight+parseFloat(getComputedStyle(chat).bottom)}px`;if(document.documentElement.style.getPropertyValue('--composer-height')!==height)document.documentElement.style.setProperty('--composer-height',height);placeSpeech();}
// The robot's hood as a circle, which is what a balloon's leg points at.
const speakerOf=({head,body})=>{const tall=body.bottom-body.top;return {x:head.x,y:head.y+tall*.21,r:tall*.31};};
// The answer has as many lines as fit between the question and the hood; the
// rest is one tap away, in the open conversation.
const wholeLines=room=>Math.max(1,Math.min(5,Math.floor(room+.05)));
const speechFloor=()=>{const question=$('last-question');return question.hidden?0:question.offsetTop+question.offsetHeight+6;};
function speechLines(){const {body}=bubble,speech=$('home-speech'),line=parseFloat(getComputedStyle(body).lineHeight);return seat&&line?(seat.y-speechFloor()-speech.offsetHeight+body.offsetHeight)/line:5;}
function refitSpeech(){
 if(gliding||speechPending||!lastSpoken||!robotSpeech.opened||bubble.body.dataset.typing==='true')return;
 // Read words change only for a real difference, not for a step of the robot.
 const room=speechLines();if(wholeLines(room)===fittedLines||room>fittedLines-.4&&room<fittedLines+2)return;
 typing.set(bubble.body,fitSpeech(answerPreview(lastSpoken)));measurePreviews();
}
// The answer stands right over the hood, its leg touching it. It ignores the
// robot's breathing, so the words stay still, and glides after a real move.
const calm=matchMedia('(prefers-reduced-motion: reduce)');let seat=null,gliding=false,fittedLines=5;
function seatSpeech({x,y,r}){
 const home=$('home'),talk=$('home-talk'),speech=$('home-speech'),card=bubble.el,leg=Math.max(18,Math.min(44,home.clientHeight*.05));
 const floor=speechFloor(),lowest=floor+speech.offsetHeight,room=Math.max(0,home.clientWidth/2-card.offsetWidth/2-16);
 const want={x:Math.max(-room,Math.min(room,x-home.clientWidth/2)),y:y-r-leg-talk.offsetTop},far=seat?Math.hypot(want.x-seat.x,want.y-seat.y):0;
 if(!seat||calm.matches||!robotSpeech.opened)seat=want;
 else{if(far>9)gliding=true;else if(far<.5)gliding=false;if(gliding)seat={x:seat.x+(want.x-seat.x)*.18,y:seat.y+(want.y-seat.y)*.18};}
 // Never over the question, even when the robot is tall and the screen short.
 speech.style.top=`${Math.round(Math.max(lowest,seat.y))}px`;card.style.left=`${Math.round(seat.x)}px`;
}
function placeSpeech(){
 if(!pose)return;
 const {head,body} = pose;
 const root=$('home').getBoundingClientRect(),touch=$('robot-touch');
 touch.style.left=`${body.left}px`;touch.style.top=`${body.top}px`;touch.style.width=`${body.right-body.left}px`;touch.style.height=`${body.bottom-body.top}px`;
 const speech=$('home-speech'),talk=$('home-talk').getBoundingClientRect(),navBottom=document.querySelector('.home-header').getBoundingClientRect().bottom-root.top+16;
 const peek=$('chat-peek'),peekY=Math.max(navBottom+24,head.y-36);peek.style.left=`${head.x}px`;peek.style.top=`${peekY}px`;
 if(!speech.hidden){const {x,y,r}=speakerOf(pose);seatSpeech({x,y,r});refitSpeech();const at=speech.getBoundingClientRect();robotSpeech.point({x:x+root.left-at.left,y:y+root.top-at.top,r});}
 // offsetTop ignores the folding transform itself, so the target stays put.
 const top=$('home-talk').offsetTop;
 const question=$('last-question');question.style.setProperty('--collapse-y',`${peekY-top-question.offsetTop-question.offsetHeight/2}px`);question.style.setProperty('--collapse-x',`${head.x-(talk.left-root.left)-question.offsetLeft-question.offsetWidth/2}px`);
}
// The words that fit, and the balloon already as big as they will be: written
// letter by letter, they never run ahead of its edge nor push each other up.
function fitSpeech(text,{animate=false}={}){
 const {body,el}=bubble;body.style.width=body.style.minHeight='';el.style.width='100%';fittedLines=wholeLines(speechLines());$('home-speech').style.setProperty('--speech-lines',fittedLines);const summary=fitChatPreview(body,text);el.style.width='';
 if(hasInlineMedia(summary))return summary;
 body.textContent=summary;const width=body.offsetWidth;if(width){body.style.width=`${width+1}px`;body.style.minHeight=`${body.offsetHeight}px`;}if(animate)body.textContent='';
 return summary;
}
function say(text,{reaction,sound=true,pending=false,animate=false,timestamp,formatted,onFinish}={}){
 if(disposed||!text)return;const answering=speechPending&&!pending&&robotSpeech.opened,indicator=pending&&speechPending?bubble.body.querySelector('.thinking-indicator'):null;lastSpoken=text;speechPending=pending;$('home-speech').hidden=false;if(!portalBusy())setPreviewCollapsed(false);
 bubble.copy.hidden=pending;setClock(speechTime,timestamp);
 if(indicator)updateThinkingIndicator(bubble.body,text);
 else{
  const summary=answerPreview(formatted?.preview||text);
  typing.finish(bubble.body);
  bubble.setText(animate?'':summary,'SATO AGENT',plainText(text).trim(),{animate:false});
  if(pending){bubble.body.style.width=bubble.body.style.minHeight='';updateThinkingIndicator(bubble.body,text);}
  else{if(pose&&!robotSpeech.opened)seatSpeech(speakerOf(pose));typing.set(bubble.body,fitSpeech(summary,{animate}),{animate,onFinish});}
 }
 $('home-speech').hidden=false;measurePreviews();placeSpeech();if(!pending)scene?.speak(Math.min(6,Math.max(2,text.length/35)));if(reaction)scene?.react(reaction);if(sound)audio.cue(reaction||'hello');
 // The answer fills the balloon where it was thinking; anything else is said anew.
 if(!indicator){if(answering)robotSpeech.bump();else robotSpeech.open();audio.ui?.(pending?'pop':'message');}
}
function measurePreviews(){speechMore.hidden=speechPending||!(plainText(lastSpoken)!==bubble.body.textContent);const q=$('last-question-text');$('question-more').hidden=!(currentQuestion!==q.textContent);}
async function api(path,options={}){
 try{
  const response=await fetch(`${API}/${path}`,{...options,credentials:'same-origin',signal:AbortSignal.timeout(12000),headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers}});
  const data=await response.json();if(!response.ok){const error=new Error(data.error||t('Não consegui conversar com Sato Agent agora.'));error.status=response.status;throw error;}return data;
 }catch(error){if(error.status)throw error;throw new Error(t('Não consegui conectar ao chat. Tente novamente.'));}
}
function setSession(data){
 available=!!data.available;authenticated=!!data.authenticated;csrf=data.csrf;
 $('home-login').hidden=!available||authenticated;$('home-form').hidden=available&&!authenticated;inputState();
 document.querySelector('.home-composer').dataset.login=String(available&&!authenticated);
 if(!available)status(t('Sato Agent ainda não está disponível para conversar.'),true);
 else if(!authenticated)status(t('Recarregue a página para conversar.'));
 else status(t('Chat conectado.'));
 updateSuggestions();layoutComposer();
}
function setClock(node,timestamp){const date=new Date(timestamp*1000);node.hidden=!timestamp||Number.isNaN(date.getTime());if(!node.hidden){node.dateTime=date.toISOString();node.textContent=date.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'});}}
function showQuestion(question,timestamp){const changed=!!question&&question!==currentQuestion,wasHidden=$('last-question').hidden;currentQuestion=question||'';$('last-question').hidden=!question;const text=preview(currentQuestion,180);if($('last-question-text').textContent!==text)$('last-question-text').textContent=text;setClock($('question-time'),timestamp);measurePreviews();layoutComposer();if(changed)juice.pop($('last-question'),{sound:requesting?'send':'message',fade:wasHidden});}
const historyEntries=new Map(),historyDays=new Map(),expandedMessages=new Set();
function historyEntry(job){
 const entry=document.createElement('article');entry.className='history-turn';entry.dataset.job=job.id;entry.views={};
 for(const role of ['question','answer']){
  const node=document.createElement('div'),name=document.createElement('h3'),text=document.createElement('p'),footer=document.createElement('footer'),time=document.createElement('time'),more=document.createElement('button');
  node.className=`history-${role}`;name.textContent=role==='question'?t('VOCÊ'):'SATO AGENT';more.type='button';more.className='history-more';more.hidden=true;
  const rich=role==='answer'?document.createElement('div'):null;
  if(rich){rich.className='chat-markdown';rich.hidden=true;}
  const view={node,text,rich,time,more,fullText:'',pending:false};view.copy=copyMessageButton(()=>view.fullText,role==='question'?t('Copiar pergunta'):t('Copiar resposta'));juice.watch(more);juice.watch(view.copy);
  more.addEventListener('click',()=>{const key=`${job.id}:${role}`;if(expandedMessages.has(key))expandedMessages.delete(key);else expandedMessages.add(key);updateHistoryText(view,job.id,role);historyScroll();});
  const meta=document.createElement('span');meta.className='bubble-meta';meta.append(view.copy,time);if(role==='question')meta.append(chatIcon('check-check'));footer.append(more,meta);node.append(name,text);if(rich)node.append(rich);node.append(footer);entry.append(node);entry.views[role]=view;
 }
 return entry;
}
function pendingStatus(job){
 const stages=(job.progress||[]).filter(event=>['context','model','search','retry'].includes(event.kind));
 const lines=stages.map(event=>t(event.text)).filter((text,index,all)=>text&&text!==all[index-1]);
 return lines.length?lines.slice(-5).join('\n'):t(thinkingPhrase(job.id));
}
function updateHistoryText(view,id,role){
 const expanded=expandedMessages.has(`${id}:${role}`),limit=role==='question'?180:420;
 const animate=role==='answer'&&!expanded&&animatedAnswers.has(id)&&!$('home-history').hidden&&historyView==='thread';
 const longFormat=!!view.formatted&&answerPreview(view.fullText)!==view.fullText;
 const showRich=!!view.formatted&&(expanded||!longFormat);
 if(!showRich){
  if(view.rich)view.rich.hidden=true;
  view.text.hidden=false;
 }
 if(showRich){
  const reveal=()=>{
   view.text.hidden=true;
   view.text.replaceChildren();
   view.rich.hidden=false;
  };
  if(view.renderedFormat!==view.formatted){
   view.rich.innerHTML=view.formatted.html;
   view.renderedFormat=view.formatted;
  }
  if(animate){
   view.text.hidden=false;
   view.rich.hidden=true;
   typing.set(view.text,view.formatted.preview,{animate,onFinish:reveal});
  }else if(!view.text.dataset.typing||expanded){
   typing.finish(view.text);
   reveal();
  }
 }else if(view.pending){
  if(!view.text.querySelector('.thinking-indicator'))typing.finish(view.text);
  updateThinkingIndicator(view.text,view.progressText);
 }else{
  const value=expanded?view.fullText:role==='answer'?answerPreview(view.formatted?.preview||view.fullText):preview(view.fullText.split('\n').slice(0,5).join('\n'),limit);
  view.text.dataset.collapsed=String(!expanded);
  // Measure only when the text or available width changes; polling must not
  // replace text nodes in a completed message or disturb a user's selection.
  let fitted=value;const layoutKey=`${$('home-messages').clientWidth}:${value}`;
  if(!expanded){
   if(view.previewKey!==layoutKey){
    const previous=view.text.textContent;if(!view.text.dataset.typing&&previous!==value)view.text.textContent=value;
    view.previewText=fitChatPreview(view.text,value);view.previewKey=layoutKey;
    if(!view.text.dataset.typing&&previous!==value)view.text.textContent=previous;
   }
   fitted=view.previewText;
  }
  typing.set(view.text,fitted,{animate});
  view.displayText=fitted;
 }
 view.text.classList.toggle('history-pending',view.pending);view.text.dataset.collapsed=String(!expanded&&!view.pending);view.copy.hidden=view.pending;
 const label=expanded?t('Ver menos'):t('Ver mais');if(view.more.textContent!==label)view.more.textContent=label;view.more.setAttribute('aria-expanded',String(expanded));
 view.more.hidden=view.pending||!(view.formatted?longFormat:expanded||view.fullText!==view.displayText);
}
function updateHistoryEntry(entry,job){
 for(const role of ['question','answer']){
  const view=entry.views[role],wasPending=view.pending;view.pending=role==='answer'&&['queued','running'].includes(job.status);view.fullText=role==='question'?job.question||'':job.answer||(job.error&&t(job.error))||(job.status==='failed'?t('Não consegui responder. Tente novamente.'):'');view.progressText=view.pending?pendingStatus(job):'';
  const answer=role==='answer'&&job.status==='done'?job.answer:null;
  if(view.formatSource!==answer){
   view.formatSource=answer;
   view.formatted=answer?formatChatAnswer(answer):null;
  }
  updateHistoryText(view,job.id,role);
  if(wasPending&&!view.pending&&view.fullText)juice.pop(view.node,{sound:'message',fade:false});
  // Pending updates must not change the clock or recreate footer icons.
  const timestamp=role==='question'||view.pending?job.created_at:job.updated_at||job.created_at;
  if(view.timestamp!==timestamp){view.timestamp=timestamp;const date=new Date(timestamp*1000);view.time.hidden=!timestamp||Number.isNaN(date.getTime());if(!view.time.hidden){view.time.dateTime=date.toISOString();view.time.textContent=date.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'});}}
 }
}
function renderHistory(){
 const log=$('home-messages');
 const atEnd=log.scrollHeight-log.scrollTop-log.clientHeight<40,scrollTop=log.scrollTop,anchor=[...log.querySelectorAll('.history-turn')].find(el=>el.offsetTop+el.offsetHeight>scrollTop),offset=anchor?scrollTop-anchor.offsetTop:0;
 const entries=[],keep=new Set();let previousDay='';for(const job of jobs){const date=new Date((job.created_at||0)*1000),day=job.created_at&&!Number.isNaN(date.getTime())?date.toLocaleDateString(locale(),{day:'numeric',month:'long'}):'';if(day&&day!==previousDay){if(!historyDays.has(day)){const label=document.createElement('p');label.className='history-day';label.textContent=day;historyDays.set(day,label);}entries.push(historyDays.get(day));previousDay=day;}if(!historyEntries.has(job.id))historyEntries.set(job.id,historyEntry(job));const entry=historyEntries.get(job.id);entries.push(entry);keep.add(job.id);}
 if(!jobs.length){const empty=log.querySelector('.history-empty')||document.createElement('p');empty.className='history-empty';empty.textContent=t('Sua conversa aparece aqui.');entries.push(empty);}
 let cursor=log.firstChild;for(const entry of entries){if(entry===cursor)cursor=cursor.nextSibling;else log.insertBefore(entry,cursor);}while(cursor){const next=cursor.nextSibling;cursor.remove();cursor=next;}
 for(const job of jobs)updateHistoryEntry(historyEntries.get(job.id),job);
 for(const id of historyEntries.keys())if(!keep.has(id)){typing.finish(historyEntries.get(id).views.answer.text);historyEntries.delete(id);}
 if(atEnd)log.scrollTop=log.scrollHeight;else{const retained=historyEntries.get(anchor?.dataset.job);log.scrollTop=retained?retained.offsetTop+offset:scrollTop;}historyScroll();
}
function showLatest(){
 const latest=jobs.at(-1);if(!latest){setPreviewCollapsed(false);showQuestion('');$('home-speech').hidden=true;renderHistory();return;}
 for(const job of jobs){if(['queued','running'].includes(job.status))awaitingAnswers.add(job.id);else if(awaitingAnswers.delete(job.id)&&job.status==='done')animatedAnswers.add(job.id);}
 const incoming=animatedAnswers.has(latest.id);
 if(incoming&&latest.mimic_plan&&!playedMimics.has(latest.id)&&(!latest.mimic_result||latest.mimic_result.status==='planned')){
  playedMimics.add(latest.id);
  const played=scene?.mimic(latest.mimic_plan,{onState:state=>reportMimic(latest.id,state)});
  if(!played?.ok){latest.answer=t(played?.answer||'Não consegui mostrar essa imitação agora.');reportMimic(latest.id,'unavailable');}
 }
 showQuestion(latest.question,latest.created_at);
 if(latest.status==='done'&&latest.answer){forgetThinking(latest.id);status(t('Chat conectado.'));if((speechPending||lastSpoken!==latest.answer))say(latest.answer,{sound:false,animate:incoming&&$('home-history').hidden,timestamp:latest.updated_at||latest.created_at,formatted:formatChatAnswer(latest.answer)});}
 else if(latest.status==='failed'){forgetThinking(latest.id);const error=t(latest.error||'Não consegui responder. Tente enviar novamente.');status(error,true);if((speechPending||lastSpoken!==error))say(error,{sound:false});}
 else{awaitingAnswers.add(latest.id);const phrase=pendingStatus(latest);status(phrase);if((lastSpoken!==phrase||!speechPending))say(phrase,{sound:false,pending:true});}
 renderHistory();animatedAnswers.clear();updateComposerHints();
}
// Once a conversation has messages, the model's own hint for how to keep going
// becomes a single chip, shown only while the bubbles are folded away and the
// robot is alone; the placeholder stays short.
let introDone=false,hintTimer=0;
const hintChip=document.createElement('button');hintChip.type='button';hintChip.className='suggestion-chip';hintChip.dataset.suggestion='hint';$('home-suggestions').append(hintChip);
function currentHint(){const latest=jobs.at(-1);return latest?.status==='done'&&typeof latest.hint==='string'?latest.hint.trim():'';}
function updateSuggestions(){
 const open=introDone&&!requesting&&$('home-history').hidden,hint=currentHint();
 const mode=hint&&$('home').dataset.previewCollapsed==='true'?'hint':'';
 if(hint&&hintChip.textContent!==hint)hintChip.textContent=hint;
 clearTimeout(hintTimer);
 if(!open||!mode){suggestions.set(false);layoutComposer();return;}
 const show=()=>{if($('home-suggestions').dataset.mode!==mode&&suggestions.shown)suggestions.set(false);$('home-suggestions').dataset.mode=mode;suggestions.set(true);layoutComposer();};
 // The folding bubbles leave first; the chip follows once they are gone.
 if(mode==='hint'&&!suggestions.shown)hintTimer=setTimeout(show,520);else show();
}
function updateComposerHints(){
 if($('home-input').placeholder!==t(PLACEHOLDER))$('home-input').placeholder=t(PLACEHOLDER);
 updateSuggestions();
}
function schedulePoll(){clearTimeout(pollTimer);if(!disposed&&authenticated)pollTimer=setTimeout(refresh,jobs.some(j=>['queued','running'].includes(j.status))?900:15000);}
function mergeJobs(entries){const merged=new Map(jobs.map(job=>[job.id,job]));for(const job of entries)merged.set(job.id,job);jobs=[...merged.values()].sort((a,b)=>a.created_at-b.created_at||a.id.localeCompare(b.id));}
async function refresh(){
 if(disposed||!authenticated||refreshing===conversationRevision||requesting)return;if(document.hidden){schedulePoll();return;}const revision=conversationRevision,id=conversationId;refreshing=revision;
 try{if(id){const data=await api(`history?robot_id=${encodeURIComponent(ROBOT)}&conversation_id=${id}`);if(revision!==conversationRevision||requesting)return;mergeJobs(data.jobs||[]);if(!loadedEarlier)hasEarlier=!!data.has_more;$('history-earlier').hidden=!hasEarlier;showLatest();}if(historyView==='sessions'&&!$('home-history').hidden)await loadConversations();}
 catch(error){if(error.status===401){setSession({available,authenticated:false});status(t('Entre novamente para continuar.'),true);}else status(t('Reconectando. Suas mensagens continuam salvas.'),true);}
 finally{if(refreshing===revision)refreshing=null;if(revision===conversationRevision)schedulePoll();}
}
async function initializeChat(){try{setSession(await api('session'));if(authenticated){await loadConversations();schedulePoll();}}catch{status(t('Não consegui conectar ao chat. Recarregue para tentar novamente.'),true);}}
function renderConversations(){
 const list=$('home-sessions');list.replaceChildren();
 for(const conversation of conversations){const button=document.createElement('button');button.type='button';button.className='session-card';button.dataset.conversation=conversation.id;button.disabled=requesting;const title=document.createElement('strong'),detail=document.createElement('small');title.textContent=conversation.title;detail.textContent=`${new Date(conversation.updated_at*1000).toLocaleDateString(locale())} · ${t(conversation.messages===1?'{n} mensagem':'{n} mensagens',{n:conversation.messages})}${conversation.pending?' · '+t('Respondendo…'):''}`;button.append(title,detail);button.addEventListener('click',()=>openConversation(conversation));list.append(button);}
 if(!conversations.length){const empty=document.createElement('p');empty.className='history-empty';empty.textContent=authenticated?t('Nenhuma conversa ainda. Comece uma nova.'):t('Entre para acessar suas conversas.');list.append(empty);}
}
async function loadConversations(){const data=await api('conversations');if(disposed)return;conversations=data.conversations||[];renderConversations();}
function selectConversation(id=null,title=''){
 delete $('home-messages').dataset.juiceHold;conversationRevision++;conversationId=id;conversationTitle=title;jobs=[];setPreviewCollapsed(false);retryMessage=null;loadedEarlier=false;hasEarlier=false;clearTimeout(pollTimer);typing.finishAll();awaitingAnswers.clear();historyEntries.clear();historyDays.clear();expandedMessages.clear();lastSpoken='';speechPending=false;showQuestion('');$('home-speech').hidden=true;$('home-input').value='';$('home-input').style.height='auto';$('history-earlier').hidden=true;cancelReveal();renderHistory();updateComposerHints();layoutComposer();
}
function setHistoryView(view){historyView=view;$('home-sessions').hidden=view!=='sessions';$('history-thread').hidden=view!=='thread';$('history-new').hidden=view!=='sessions';$('history-sessions').hidden=view!=='thread';juice.text($('history-title'),view==='sessions'?t('Conversas'):conversationTitle||t('Nova conversa'),value=>{$('history-title').title=value;});juice.text($('history-subtitle'),view==='sessions'?t('Seu histórico com Sato Agent'):'Sato Agent');$('history-bottom').hidden=view!=='thread';historyScroll();}
async function openConversation(conversation){
 if(requesting)return;const fresh=conversation.id!==conversationId;if(fresh)selectConversation(conversation.id,conversation.title);
 // A freshly opened thread stays invisible until its messages are loaded and
 // it is on screen; then it lands on the latest turn and pops them in.
 const log=$('home-messages'),hold=fresh?(log.dataset.juiceHold=String((Number(log.dataset.juiceHold)||0)+1)):null;
 setHistoryView('thread');renderHistory();status(t('Carregando conversa…'));
 try{await refresh();}finally{if(hold)await revealThread(hold);}
}
// While held, every bubble is invisible (CSS). The ones on screen are marked
// as waiting before the hold lifts, so none can flash in before its turn.
let revealToken=0;
function cancelReveal(){revealToken++;$('home-messages').querySelectorAll('.juice-waiting').forEach(el=>el.classList.remove('juice-waiting'));}
async function revealThread(hold){
 const log=$('home-messages');await juice.settled();await new Promise(requestAnimationFrame);
 if(disposed||log.dataset.juiceHold!==hold)return;
 log.scrollTop=log.scrollHeight;
 // Layout offsets, not client rects: the thread may still be scaling in.
 const token=++revealToken,top=log.scrollTop,bottom=top+log.clientHeight;
 const bubbles=[...log.querySelectorAll('.history-question,.history-answer')].filter(el=>el.offsetParent===log&&el.offsetTop+el.offsetHeight>top&&el.offsetTop<bottom).slice(-10);
 bubbles.forEach(el=>el.classList.add('juice-waiting'));
 delete log.dataset.juiceHold;historyScroll();
 await juice.cascade(bubbles,{gap:130,sound:null,isCurrent:()=>token===revealToken&&!disposed});
}
function newConversation(){if(requesting)return;selectConversation();historyOpen(false);status(t('Nova conversa.'));schedulePoll();$('home-input').focus({preventScroll:true});}
function historyScroll(){const log=$('home-messages');$('history-bottom').hidden=historyView!=='thread'||log.scrollHeight-log.scrollTop-log.clientHeight<120;}
// Opening the history, whatever floats over the scene fades out first; the
// overlay comes in only once it is gone, so the two never overlap.
let historyEntering=0;
function historyOpen(open,role){
 const home=$('home'),floating=['home-speech','last-question','chat-peek','home-suggestions'].map($).some(el=>!el.hidden&&el.checkVisibility?.({opacityProperty:true}));
 clearTimeout(historyEntering);historyEntering=0;
 if(open&&$('home-history').hidden&&floating&&!matchMedia('(prefers-reduced-motion: reduce)').matches){home.dataset.historyEntering='true';historyEntering=setTimeout(()=>{historyEntering=0;delete home.dataset.historyEntering;historyOpenNow(true,role);},170);return;}
 delete home.dataset.historyEntering;historyOpenNow(open,role);
}
function historyOpenNow(open,role){if(open){scene?.setExploring(false);delete $('home').dataset.historyLeaving;}else cancelReveal();$('home-history').hidden=!open;typing.finishAll();$('home').dataset.history=String(open);$('home-history-toggle').setAttribute('aria-expanded',String(open));$('home-history-toggle').setAttribute('aria-label',open?t('Fechar histórico da conversa'):t('Abrir histórico da conversa'));setHistoryView(role||conversationId&&!(onlyGreeted()&&conversations.length)?'thread':'sessions');updateSuggestions();if(open){if(role&&jobs.length)expandedMessages.add(`${jobs.at(-1).id}:${role}`);if(historyView==='sessions'&&authenticated)loadConversations().catch(error=>status(error.message,true));renderHistory();const land=()=>{const log=$('home-messages'),target=role?log.querySelector('.history-turn:last-child .history-'+role):null;if(target)log.scrollTop=target.offsetTop-8;else log.scrollTop=log.scrollHeight;historyScroll();};land();requestAnimationFrame(land);juice.settled().then(()=>new Promise(requestAnimationFrame)).then(()=>{if(!$('home-history').hidden)land();});$('history-close').focus({preventScroll:true});historyScroll();}else{$('home-history-toggle').focus({preventScroll:true});setPreviewCollapsed(false);revealAfterHistory();}}
// Leaving the history, the overlay shrinks away first; only then do the logo,
// the reply and the question pop back in, instead of appearing under it at once.
function revealAfterHistory(){
 const home=$('home'),revision=(revealAfterHistory.revision||0)+1;revealAfterHistory.revision=revision;home.dataset.historyLeaving='true';
 juice.settled().then(()=>new Promise(requestAnimationFrame)).then(()=>{
  if(disposed||revealAfterHistory.revision!==revision||home.dataset.historyLeaving!=='true')return;delete home.dataset.historyLeaving;placeSpeech();
  juice.pop(document.querySelector('.home-header .brand'),{fade:true});
  ['home-speech','last-question'].map($).filter(el=>!el.hidden&&home.dataset.previewCollapsed!=='true').forEach(el=>{if(el.id==='home-speech')robotSpeech.open();else juice.pop(el,{fade:true,delay:160});});
 });
}
speechMore.addEventListener('click',()=>historyOpen(true,'answer'));$('question-more').addEventListener('click',()=>historyOpen(true,'question'));
$('home-messages').addEventListener('scroll',historyScroll);$('history-bottom').addEventListener('click',()=>{$('home-messages').scrollTo({top:$('home-messages').scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});});
$('home-history-toggle').addEventListener('click',()=>historyOpen($('home-history').hidden));$('history-close').addEventListener('click',()=>historyOpen(false));$('history-sessions').addEventListener('click',()=>{typing.finishAll();setHistoryView('sessions');loadConversations().catch(error=>status(error.message,true));});$('history-new').addEventListener('click',newConversation);document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('home-history').hidden)historyOpen(false);});
$('history-earlier').addEventListener('click',async()=>{const revision=conversationRevision,id=conversationId,button=$('history-earlier');button.disabled=true;try{const data=await api(`history?robot_id=${encodeURIComponent(ROBOT)}&conversation_id=${id}&before=${jobs[0].id}`);if(revision!==conversationRevision)return;mergeJobs(data.jobs||[]);loadedEarlier=true;hasEarlier=!!data.has_more;button.hidden=!hasEarlier;renderHistory();}catch(error){status(error.message,true);}finally{button.disabled=false;}});
juice.list($('home-messages'),{selector:'.history-turn',key:node=>node.dataset.job,parts:'.history-question,.history-answer'});juice.list($('home-sessions'),{selector:'.session-card',key:node=>node.dataset.conversation});
$('home-input').addEventListener('input',event=>{if(event.inputType?.startsWith('insert')&&$('home-input').value.trim().length===1)juice.pop($('home-send'),{fade:false});$('home-input').style.height='auto';$('home-input').style.height=`${Math.min(144,$('home-input').scrollHeight)}px`;});
const commands=createCommandMenu({input:$('home-input'),menu:$('home-commands'),composer:document.querySelector('.home-composer'),onRun:command=>runCommand(command)});
function runCommand(command){
 if(command.id==='new')newConversation();
 else if(command.id==='history'){if($('home-history').hidden)historyOpen(true);}
 else performMimic('/mimic parar');
}
$('home-input').addEventListener('keydown',event=>{if(event.defaultPrevented)return;if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();$('home-form').requestSubmit();}});
$('home-form').addEventListener('submit',async event=>{
 event.preventDefault();const question=$('home-input').value.trim();if(!question||!authenticated||requesting)return;
 const local=runnableCommand(question);
 if(local||performMimic(question)){$('home-input').value='';$('home-input').style.height='auto';commands.update();if(local)runCommand(local);layoutComposer();return;}
 requesting=true;inputState();clearTimeout(pollTimer);commands.close();
 conversationId ||=crypto.randomUUID().replaceAll('-','');const title=question.replace(/\s+/g,' ');conversationTitle ||=title.length<=90?title:title.slice(0,87).trimEnd()+'…';
 const message=retryMessage?.question===question&&retryMessage.conversation_id===conversationId?retryMessage:{request_id:crypto.randomUUID().replaceAll('-',''),conversation_id:conversationId,robot_id:ROBOT,question,lang:getLang()};retryMessage=message;
 const optimistic={id:message.request_id,conversation_id:conversationId,robot_id:ROBOT,question,status:'queued',created_at:Date.now()/1000};mergeJobs([optimistic]);awaitingAnswers.add(optimistic.id);showLatest();
 // The input and its balloon change in the same task, before network latency.
 $('home-input').value='';$('home-input').style.height='auto';layoutComposer();status(t('Enviando sua mensagem…'));setHistoryView(historyView);
 try{
  const result=await api('jobs',{method:'POST',headers:{'X-Chat-CSRF':csrf},body:JSON.stringify(message)});
  jobs=jobs.filter(job=>job.id!==optimistic.id);mergeJobs([result.job||{...optimistic,id:result.id,status:result.status}]);retryMessage=null;showLatest();loadConversations().catch(()=>{});
 }catch(error){
  // A lost POST response can still have saved the message. Reconcile by its
  // client-generated ID before offering a retry with that same ID.
  let saved;try{saved=await api(`jobs/${message.request_id}`);}catch{}
  if(saved){mergeJobs([saved]);retryMessage=null;showLatest();}
  else{jobs=jobs.filter(job=>job.id!==optimistic.id);awaitingAnswers.delete(optimistic.id);typing.finishAll();lastSpoken='';speechPending=false;showLatest();$('home-input').value=question;$('home-input').dispatchEvent(new Event('input'));status(error.message,true);if(error.status===401||error.status===403){setSession({available,authenticated:false});status(t('Entre novamente para enviar sua mensagem.'),true);}}
 }
 finally{requesting=false;inputState();schedulePoll();if(authenticated)$('home-input').focus({preventScroll:true});}
});
$('home-login').addEventListener('submit',async event=>{
 event.preventDefault();const button=$('home-login').querySelector('button');button.disabled=true;
 try{setSession(await api('login',{method:'POST',body:JSON.stringify({password:$('home-password').value})}));$('home-password').value='';if(authenticated){await loadConversations();schedulePoll();await juice.settled();$('home-input').focus({preventScroll:true});}}
 catch(error){status(error.message,true);}finally{button.disabled=false;}
});
const reactions=[{kind:'wave',text:'Oi! Que bom te ver por aqui.'},{kind:'boop',text:'Bip-bip! Acho que você achou meu botão de cócegas.'},{kind:'dance',text:'Um passinho de robô pra alegrar o dia!'}, {kind:'shy',text:'Hehe… agora fiquei tímido.'}].map(item=>({...item,get text(){return t(item.text);}}));
// Until something is asked, the history opens on the saved conversations rather
// than on the "oi" of this visit.
const onlyGreeted=()=>jobs.length===1&&jobs[0].id===greetingJob;
function instantReply(question,answer){
 conversationId ||=crypto.randomUUID().replaceAll('-','');conversationTitle ||=question;
 const now=Math.max(Date.now()/1000,(jobs.at(-1)?.created_at||0)+.001),id=crypto.randomUUID().replaceAll('-','');
 mergeJobs([{id,conversation_id:conversationId,robot_id:ROBOT,question,answer,status:'done',created_at:now,updated_at:now,local:true}]);
 animatedAnswers.add(id);showLatest();status(t('Pronto!'));return id;
}
function performMimic(question){
 const result=planMimic(question,{lang:getLang()});if(!result||result.needsPlanning)return false;
 if(result.stop){const stopped=scene?.stopMimic();instantReply(question,stopped?t('Pronto, parei a imitação.'):t('Não há uma imitação em andamento.'));return true;}
 if(!result.ok){instantReply(question,result.answer);return true;}
 const played=scene?.mimic(result.plan);
 instantReply(question,played?.ok?result.answer:t(played?.answer||'Não consegui mostrar a imitação agora. Tente novamente quando o robô estiver visível.'));return true;
}
function reportMimic(id,state){
 if(!authenticated||!csrf)return;
 const previous=mimicReports.get(id)||Promise.resolve();
 const pending=previous.catch(()=>{}).then(()=>api(`jobs/${id}/mimic-result`,{method:'POST',keepalive:true,headers:{'X-Chat-CSRF':csrf},body:JSON.stringify({status:state})})).then(data=>{if(disposed)return;const existing=jobs.find(job=>job.id===id);if(existing){mergeJobs([data.job]);showLatest();}}).catch(()=>{});
 mimicReports.set(id,pending);
}
const suggestions=createSuggestions($('home-suggestions'),{balloon:createSpeechBalloon($('home-suggestions'),hintChip,{seated:true,from:(w,h)=>({x:w/2,y:h+10,r:0})}),onOpen:()=>audio.ui?.('pop',{pitch:1}),onPick(id){
 const hint=currentHint();if(id!=='hint'||!hint||requesting||!authenticated)return;$('home-input').value=hint;$('home-form').requestSubmit();
}});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.querySelector('dialog[open]')&&$('home-history').hidden)scene?.stopMimic();});
$('robot-touch').addEventListener('click',()=>{if(scene?.exploring)return;const reaction=reactions[reactionIndex++%reactions.length];say(reaction.text,{reaction:reaction.kind});});
soundRows=createSoundSettings($('home-settings'),audio,t);
// Play folds the bar into pause + settings: the bar keeps its right edge and
// pulls in from the left while the field fades out, with a spring. Pause
// unfolds it the same way back. A game opened from the playable mode keeps
// it: the camera leaves the robot, but the bar stays folded until pause.
const LINEAR_EASE=CSS.supports('animation-timing-function','linear(0,1)'),easeVar=(name,fallback)=>LINEAR_EASE?getComputedStyle($('home')).getPropertyValue(name).trim():fallback;
const SPRING_EASE=easeVar('--spring','cubic-bezier(.34,1.4,.64,1)'),SOFT_EASE=easeVar('--spring-soft','cubic-bezier(.3,1.1,.5,1)');
let chatMorph=null;
// The page's styles read the value as well as the attribute, so it always goes
// back as "true": the touch buttons of the playable mode hang on it.
function markExploring(on){const home=$('home');if(on)home.dataset.exploring='true';else home.removeAttribute('data-exploring');}
function morphChat(active){
 const home=$('home'),chat=$('home-chat');chatMorph?.cancel();chatMorph=null;delete home.dataset.chatMorph;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||!chat.checkVisibility()){markExploring(active);return;}
 // Both sizes are read with the bar right-anchored, so only its left edge moves.
 home.dataset.chatMorph='measure';markExploring(!active);const from=chat.getBoundingClientRect().width;
 markExploring(active);const to=chat.getBoundingClientRect().width;
 if(Math.abs(from-to)<2){delete home.dataset.chatMorph;return;}
 home.dataset.chatMorph=active?'enter':'leave';
 const parts=[$('home-history-toggle'),$('home-form')];
 if(active)parts.forEach(el=>el.animate([{opacity:1},{opacity:0}],{duration:140,fill:'forwards'}));
 else parts.forEach(el=>el.animate([{opacity:0},{opacity:0,offset:.45},{opacity:1}],{duration:560,easing:'ease-out'}));
 const animation=chat.animate([{width:`${from}px`},{width:`${to}px`}],{duration:active?620:720,easing:active?SPRING_EASE:SOFT_EASE});chatMorph=animation;
 animation.finished.then(()=>{if(chatMorph!==animation)return;chatMorph=null;delete home.dataset.chatMorph;parts.forEach(el=>el.getAnimations().forEach(a=>a.cancel()));},()=>{parts.forEach(el=>el.getAnimations().forEach(a=>a.cancel()));});
}
function explorationChanged(active){
 const home=$('home'),button=$('home-explore'),playing=active||home.dataset.gameSession==='true';
 button.setAttribute('aria-pressed',String(playing));button.setAttribute('aria-label',playing?t('Parar exploração'):t('Explorar cenário'));button.title=playing?t('Parar exploração'):t('Explorar cenário');$('home-explore-hint').hidden=!active;
 if(active&&document.activeElement?.closest?.('#home-chat'))document.activeElement.blur();
 // In a game session the robot stops roaming but the playable mode goes on.
 if(home.dataset.gameSession==='true'){home.toggleAttribute('data-exploring',true);return;}
 morphChat(active);
}
// Folded away (ADR 0051), only one small paper tab stays. On a touch screen the
// whole screen then plays the robot: left half walks, right half looks, a tap
// jumps (home-navigation.js reads data-collapsed).
let playingFolded=false;
function collapse(on){
 const home=$('home');if((home.dataset.collapsed==='true')===on)return;
 if(on){home.dataset.collapsed='true';document.activeElement?.blur();if(matchMedia('(pointer: coarse)').matches&&scene&&!scene.exploring)playingFolded=!!scene.setExploring(true);return;}
 delete home.dataset.collapsed;if(playingFolded)scene?.setExploring(false);playingFolded=false;
}
$('home-collapse').addEventListener('click',()=>{collapse(true);$('home-expand').focus({preventScroll:true});});
$('home-expand').addEventListener('click',()=>{collapse(false);$('home-collapse').focus({preventScroll:true});});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.querySelector('dialog[open]'))collapse(false);});
$('home-explore').addEventListener('click',()=>{if($('home').dataset.gameSession==='true'){leaveGame({playing:false});return;}scene?.setExploring(!scene.exploring);});
// Reaching the room's computer while exploring offers it: E or a tap turns it on.
let interactTimer=0;
let games=null;
const interactLabel=id=>GAMES[id]?t(GAMES[id].play):'';
function nearChanged(id){const button=$('home-interact');if($('home').dataset.gameSession==='true')return;clearTimeout(interactTimer);if(id)button.dataset.state='idle';button.hidden=!id;button.dataset.state='idle';button.dataset.target=id||'';button.querySelector('.interact-label').textContent=interactLabel(id);}
// The gamepad flies to the top-right corner and turns into the X that
// leaves the game; the game's own screen opens once it has landed.
function interact(){
 const button=$('home-interact'),home=$('home');if(button.hidden)return;
 if(button.dataset.state==='quit'){leaveGame({playing:true});return;}
 const kind=button.dataset.target;if(!GAMES[kind])return;
 home.dataset.gameSession='true';clearTimeout(interactTimer);
 const before=button.getBoundingClientRect();button.dataset.state='quit';button.setAttribute('aria-label',t('Sair do jogo'));const after=button.getBoundingClientRect();
 scene?.setExploring(false);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!reduced)button.animate([{translate:`${before.left-after.left}px ${before.top-after.top}px`,scale:before.width/after.width},{translate:'0 0',scale:1}],{duration:620,easing:SPRING_EASE});
 interactTimer=setTimeout(()=>{if(home.dataset.gameSession==='true')games?.open({kind});},reduced?0:520);
}
// Leaving a game returns to the playable mode where the robot stood, unless
// it was pause that ended it.
function leaveGame({playing}){
 const home=$('home');if(home.dataset.gameSession!=='true')return;
 delete home.dataset.gameSession;clearTimeout(interactTimer);
 if(games?.playing||document.getElementById('game-dialog').open||home.dataset.game)games?.end();
 // The X fades where it is; it only goes back to being a gamepad once gone.
 const button=$('home-interact');button.hidden=true;button.removeAttribute('aria-label');setTimeout(()=>{if(button.hidden)button.dataset.state='idle';},320);
 if(playing&&scene?.setExploring(true))return;
 explorationChanged(false);
}
$('home-interact').addEventListener('click',interact);
document.addEventListener('keydown',event=>{if(event.key.toLowerCase()==='e'&&!event.repeat&&scene?.exploring&&scene.near&&!event.target.closest('input,textarea,[contenteditable=true]')){event.preventDefault();interact();}});
const settings=$('home-settings');let settingsRevision=0;juice.dialog(settings);
document.querySelector(`[name="home-lang"][value="${getLang()}"]`).checked=true;
document.querySelectorAll('[name="home-lang"]').forEach(input=>input.addEventListener('change',()=>setLang(input.value)));
addEventListener('sato-langchange',()=>{
 document.querySelector(`[name="home-lang"][value="${getLang()}"]`).checked=true;
 updateComposerHints();setHistoryView(historyView);renderConversations();
 // History bubbles carry translated labels; rebuild them with the new ones.
 typing.finishAll();historyEntries.clear();historyDays.clear();renderHistory();
 const open=!$('home-history').hidden;$('home-history-toggle').setAttribute('aria-label',open?t('Fechar histórico da conversa'):t('Abrir histórico da conversa'));
 soundRows.sync();
 explorationChanged($('home-explore').getAttribute('aria-pressed')==='true');
 if(!$('home-loading').hidden)$('home-loading-stage').textContent=t($('home-loading-stage').dataset.source||'');
});
$('home-settings-toggle').addEventListener('click',()=>settings.showModal());$('settings-close').addEventListener('click',()=>settings.close());settings.addEventListener('click',event=>{if(event.target!==settings)return;const r=settings.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)settings.close();});settings.addEventListener('close',()=>{$('home-settings-toggle').focus({preventScroll:true});});
// While the robot gathers its power or crosses a rift, new speech stays
// folded into the icon.
function portalBusy(){return !!($('home-scene').dataset.power||$('home').dataset.portal);}
// Before the robot gathers its portal power, the chat bubbles fold into the
// icon over its head and finish folding, so the whole power is in view.
async function foldBubblesForPortal(kind){
 if(!scene||kind===($('home-scene').dataset.scenario||'black')||$('home').dataset.previewCollapsed==='true')return;
 const open=['home-speech','last-question'].some(id=>!$(id).hidden&&$(id).checkVisibility?.());setPreviewCollapsed(true);
 if(open&&!matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(done=>setTimeout(done,650));
}
async function changeScenario(kind,options){const revision=++settingsRevision;$('settings-status').textContent=t('Carregando cenário…');try{if(!scene)throw new Error(t('O cenário precisa de WebGL 2.'));if(!options?.immediate){await foldBubblesForPortal(kind);if(revision!==settingsRevision)return;}const applied=await scene.setScenario(kind,options);if(applied&&revision===settingsRevision)$('settings-status').textContent='';}catch(error){if(revision===settingsRevision){$('settings-status').textContent=error.message;const current=$('home-scene').dataset.scenario||'black';document.querySelector(`[name="home-scenario"][value="${current}"]`).checked=true;}}}
// Choosing another scenario closes the dialog at once, so the rift is visible.
document.querySelectorAll('[name="home-scenario"]').forEach(input=>input.addEventListener('change',()=>{if(input.value!==($('home-scene').dataset.scenario||'black'))settings.close();changeScenario(input.value);}));
// The rift plays behind the settings dialog, so it steps aside to show it.
function portalStage(stage){if(stage==='open'&&settings.open)settings.close();audio.ui({open:'portalOpen',enter:'portalEnter',arrive:'portalArrive'}[stage]);}
function changeTheme(theme){if(theme==='violet')theme='red';if(!['cyan','mint','red','amber'].includes(theme))return;$('home').dataset.theme=theme;document.querySelector(`[name="home-theme"][value="${theme}"]`).checked=true;try{localStorage.setItem('sato-home-theme',theme);}catch{}}
document.querySelectorAll('[name="home-theme"]').forEach(input=>input.addEventListener('change',()=>changeTheme(input.value)));
try{changeTheme(localStorage.getItem('sato-home-theme')||'cyan');}catch{}
// Appearance: the top-right button flips to the opposite of what is shown. When
// that matches the system preference the override is dropped, so the page
// follows the system again. The <meta name=color-scheme> drives CSS (an inline
// script in <head> restores it before paint); the new scheme grows as a circle.
const schemeMeta=document.querySelector('meta[name="color-scheme"]'),darkQuery=matchMedia('(prefers-color-scheme: dark)'),schemeButton=$('home-scheme');
const systemScheme=()=>darkQuery.matches?'dark':'light',renderedScheme=()=>schemeMeta.content==='light dark'?systemScheme():schemeMeta.content;
// The 3D scenarios turn to night with the dark theme (and back to day).
const showScheme=()=>{schemeButton.dataset.scheme=renderedScheme();scene?.setNight?.(renderedScheme()==='dark');};
// The page switches theme at once, live: the robot keeps moving and the glass
// keeps its blur. Over the background only, a copy of the old one (its colour
// and drawings, painted in the old scheme) opens a hole that grows from the
// button; each piece of the UI eases into its new colours as the circle
// reaches it. A second tap while it grows sends it back: the page returns
// and the new background shrinks into the button. Taps then wait until it
// settles, so it never ping-pongs without landing.
let schemeSwitch=null;
const storeScheme=target=>{try{if(target===systemScheme())localStorage.removeItem('sato-color-scheme');else localStorage.setItem('sato-color-scheme',target);}catch{}};
const schemeValue=scheme=>scheme===systemScheme()?'light dark':scheme;
const WAVE_PARTS=['.home-header .brand','#home-scheme','#home-history-toggle','#home-chat','#home-suggestions','#home-speech','#last-question','#chat-peek','#home-history','#home-explore-hint'];
const cubicOut=t=>1-(1-t)**3,smooth=t=>t*t*(3-2*t);
// Both backgrounds (colour and drawings) are drawn ahead, while the page is
// idle, one picture per scheme. During the wave a canvas in place of the background
// shows the old picture with the new one inside the circle. The live
// drawings (two thousand SVG nodes) are taken out of the page meanwhile, so
// the theme change neither restyles nor recomposites them mid-animation;
// they come back, already in the new colours, once the wave is over.
const ART_ALPHA={light:.32,dark:.16},backgrounds=new Map();
const backgroundKey=scheme=>{const home=$('home'),box=home.getBoundingClientRect(),wall=home.dataset.scenario==='black'||home.dataset.portal==='black';return `${scheme}:${Math.round(box.width)}x${Math.round(box.height)}:${wall}`;};
function schemeColors(scheme){
 const probe=document.createElement('div');probe.style.cssText=`position:absolute;visibility:hidden;color-scheme:${scheme};color:var(--doodle-line);background-color:var(--page)`;
 $('home').append(probe);const style=getComputedStyle(probe),colors={line:style.color,page:style.backgroundColor};probe.remove();return colors;
}
function plainBackground(scheme){
 const box=$('home').getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1),canvas=document.createElement('canvas');canvas.width=Math.round(box.width*dpr);canvas.height=Math.round(box.height*dpr);
 const ctx=canvas.getContext('2d');ctx.fillStyle=schemeColors(scheme).page;ctx.fillRect(0,0,canvas.width,canvas.height);return canvas;
}
async function drawBackground(scheme){
 const key=backgroundKey(scheme);if(backgrounds.get(key)?.canvas)return;backgrounds.set(key,{pending:true});
 const canvas=plainBackground(scheme),ctx=canvas.getContext('2d');
 if(wallpaper&&key.endsWith('true')){
  ctx.globalAlpha=ART_ALPHA[scheme];
  try{await wallpaper.paint(ctx,schemeColors(scheme));}catch{backgrounds.delete(key);return;}
 }
 backgrounds.set(key,{canvas});
}
const idle=window.requestIdleCallback?fn=>requestIdleCallback(fn,{timeout:4000}):fn=>setTimeout(fn,600);
function prepareBackgrounds(){idle(()=>drawBackground('dark').then(()=>idle(()=>drawBackground('light'))));}
let prepareTimer=0;const prepareSoon=()=>{clearTimeout(prepareTimer);prepareTimer=setTimeout(prepareBackgrounds,700);};addEventListener('resize',prepareSoon);
new MutationObserver(prepareSoon).observe($('home'),{attributes:true,attributeFilter:['data-scenario']});
const backgroundPicture=scheme=>backgrounds.get(backgroundKey(scheme))?.canvas||(drawBackground(scheme),plainBackground(scheme));
// When the moving edge passes each part, that part starts its own fade.
function scheduleParts(origin,arrival){
 for(const selector of WAVE_PARTS){const el=document.querySelector(selector);if(!el)continue;const box=el.getBoundingClientRect();if(!box.width&&!box.height){el.style.removeProperty('--wave-delay');continue;}
  const d=Math.hypot(Math.min(Math.max(origin.x,box.left),box.right)-origin.x,Math.min(Math.max(origin.y,box.top),box.bottom)-origin.y);
  el.style.setProperty('--wave-delay',`${Math.round(arrival(d))}ms`);el.classList.add('wave-fade');}
}
function endWave(current){
 if(schemeSwitch!==current)return;schemeSwitch=null;cancelAnimationFrame(current.frame);
 // The live drawings take their colours now, under the finished picture,
 // and the picture leaves once they are painted.
 const art=$('home-art');idle(()=>{if(schemeSwitch)return;art.style.removeProperty('display');requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!schemeSwitch)current.canvas.remove();}));});
 setTimeout(()=>{if(schemeSwitch)return;for(const selector of WAVE_PARTS){const el=document.querySelector(selector);el?.style.removeProperty('--wave-delay');el?.classList.remove('wave-fade');}},450);
}
// Every frame: the old picture outside the circle, the new one inside.
function runWave(current,{from,to,duration,ease}){
 const start=performance.now(),{ctx,dpr,x,y,before,after}=current,width=current.canvas.width,height=current.canvas.height,growing=to>from;
 const step=now=>{const t=Math.min(1,(now-start)/duration),r=Math.max(0,from+(to-from)*ease(t));current.radius=r;
  ctx.save();ctx.beginPath();
  if(growing){ctx.arc(x*dpr,y*dpr,r*dpr,0,Math.PI*2);ctx.clip();ctx.drawImage(after,0,0,width,height);}
  else{ctx.rect(0,0,width,height);ctx.arc(x*dpr,y*dpr,r*dpr,0,Math.PI*2);ctx.clip('evenodd');ctx.drawImage(before,0,0,width,height);}
  ctx.restore();
  if(t<1)current.frame=requestAnimationFrame(step);else endWave(current);};
 current.frame=requestAnimationFrame(step);
}
function setAppearance(pick,origin){
 const before=renderedScheme(),value=pick==='light'||pick==='dark'?pick:'light dark';
 const apply=()=>{schemeMeta.content=value;showScheme();};
 const after=value==='light dark'?systemScheme():value;
 if(!origin||before===after||matchMedia('(prefers-reduced-motion: reduce)').matches){apply();return;}
 const {x,y}=origin,max=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)),duration=1100;
 // Parts are measured first, while the page is still clean to read.
 scheduleParts(origin,d=>duration*(1-Math.cbrt(Math.max(0,1-d/max))));
 const old=backgroundPicture(before),next=backgroundPicture(after),canvas=document.createElement('canvas'),dpr=old.width/$('home').getBoundingClientRect().width;
 canvas.id='scheme-wave';canvas.setAttribute('aria-hidden','true');canvas.width=old.width;canvas.height=old.height;const ctx=canvas.getContext('2d');ctx.drawImage(old,0,0);
 // A wave still finishing leaves its picture in place; this one covers it.
 document.querySelectorAll('#scheme-wave').forEach(el=>el.remove());$('home-art').after(canvas);
 $('home-art').style.display='none';
 const current={from:before,to:after,x,y,max,radius:0,frame:0,reversed:false,canvas,ctx,dpr,before:old,after:next};schemeSwitch=current;
 apply();
 runWave(current,{from:0,to:max,duration,ease:cubicOut});
}
function reverseAppearance(active){
 cancelAnimationFrame(active.frame);
 const start=active.radius,duration=Math.max(380,800*start/active.max),back={...active,reversed:true,frame:0};schemeSwitch=back;
 // The shrinking edge reaches a part at distance d when the radius falls to d.
 const arrival=d=>{if(d>=start)return 0;let lo=0,hi=1;for(let i=0;i<20;i++){const mid=(lo+hi)/2;if(start*(1-smooth(mid))>d)lo=mid;else hi=mid;}return duration*hi;};
 storeScheme(active.from);scheduleParts(active,arrival);schemeMeta.content=schemeValue(active.from);showScheme();
 runWave(back,{from:start,to:0,duration,ease:smooth});
}
schemeButton.addEventListener('click',()=>{
 const active=schemeSwitch;
 if(active){if(!active.reversed)reverseAppearance(active);return;}
 const target=renderedScheme()==='dark'?'light':'dark',box=schemeButton.getBoundingClientRect();
 storeScheme(target);
 setAppearance(schemeValue(target)==='light dark'?'system':target,{x:box.left+box.width/2,y:box.top+box.height/2});
});
window.addEventListener('storage',event=>{if(event.key==='sato-color-scheme')setAppearance(event.newValue);});
darkQuery.addEventListener('change',showScheme);showScheme();
// Scrollbars stay invisible until the element they belong to is actually scrolling.
const scrolling=new Map();
document.addEventListener('scroll',event=>{const el=event.target===document?document.documentElement:event.target;if(!(el instanceof Element))return;el.dataset.scrolling='true';clearTimeout(scrolling.get(el));scrolling.set(el,setTimeout(()=>{delete el.dataset.scrolling;scrolling.delete(el);},900));},{capture:true,passive:true});
new ResizeObserver(layoutComposer).observe($('home-chat'));new ResizeObserver(()=>{measurePreviews();placeSpeech();}).observe($('home-speech'));window.visualViewport?.addEventListener('resize',layoutViewport);window.visualViewport?.addEventListener('scroll',layoutViewport);window.addEventListener('resize',()=>{layoutViewport();typing.finishAll();if(lastSpoken&&!speechPending)typing.set(bubble.body,fitSpeech(answerPreview(lastSpoken)));renderHistory();measurePreviews();});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&authenticated)refresh();});layoutViewport();
function progress(value,text){$('home-progress').value=value;$('home-loading-stage').dataset.source=text;$('home-loading-stage').textContent=t(text);opening.set(value);}
async function start(){
 $('home').dataset.greet='pending';juice.hold();
 const chatReady=initializeChat();
 try{await document.fonts.load("400 17px 'Klee One'");progress(20,t('Carregando robô…'));scene=await createCompanionScene($('home-scene'),{onProgress:progress,onFrame(value){pose=value;placeSpeech();},onScenario:(kind,explorable,game)=>{audio.setScenario(kind);
  // The settings mark whatever is on screen, the opening one included.
  const chosen=document.querySelector(`[name="home-scenario"][value="${kind}"]`);if(chosen)chosen.checked=true;$('home-explore').hidden=!explorable;},onExplore:explorationChanged,onPortal:portalStage,onNear:nearChanged,onSpawnCue:(kind,pitch)=>audio.ui(kind,{pitch}),onMove:audio.move,onHear:audio.hear});scene.setNight(renderedScheme()==='dark',{immediate:true});games=createHomeGames({home:$('home'),scene,audio,onLeave:()=>leaveGame({playing:true}),async defend(){const lab=document.querySelector('[name="home-scenario"][value="lab"]');if(lab)lab.checked=true;await changeScenario('lab');const until=performance.now()+20000;while($('home-scene').dataset.scenario!=='lab'&&performance.now()<until)await new Promise(done=>setTimeout(done,200));if($('home-scene').dataset.scenario==='lab')games.open({kind:'combat'});}});
  // The site always opens in the same scenario (the scene chooses it); nothing is remembered.
  try{localStorage.removeItem('sato-home-scenario');localStorage.removeItem('sato-home-ascii');localStorage.removeItem('sato-home-look');}catch{}
 }
 catch(error){console.warn('Companion scene unavailable',error);$('home-fallback').hidden=false;}
 if(disposed)return;progress(100,t('Pronto!'));
 // The line drawing is completed before the opening leaves.
 await opening.done();
 await new Promise(resolve=>setTimeout(resolve,matchMedia('(prefers-reduced-motion: reduce)').matches?0:220));
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));if(disposed)return;$('home-loading').hidden=true;$('home').dataset.sceneReady='true';
 // The robot lands on an empty page, then comes the "oi" balloon, with or
 // without saved conversations. The chat connects meanwhile, holding nothing up.
 if(scene){await scene.arrive();if(disposed)return;}
 audio.cue('hello');await greet(matchMedia('(prefers-reduced-motion: reduce)').matches);if(disposed)return;
 await chatReady;if(disposed)return;
 delete $('home').dataset.greet;if(scene)$('robot-touch').hidden=false;
 updateComposerHints();$('home-chat').hidden=false;layoutComposer();const intro=juice.reveal($('home-chat'));
 document.body.dataset.ready='true';juice.endIntro();
 await intro;
 if(!matchMedia('(pointer: coarse)').matches)$('home-input').focus({preventScroll:true});
 introDone=true;updateSuggestions();
}
// Nothing but the balloon until it is pressed; resolves once the robot has
// finished answering.
function greet(reduced){
 const button=$('home-hello-button');
 hello.open();audio.ui?.('pop',{pitch:1});document.body.dataset.ready='true';
 return new Promise(resolve=>button.addEventListener('click',async()=>{
  hello.close();audio.cue('hello');greetingJob=instantReply(t('oi'),t(HELLO));conversationTitle='';
  await new Promise(done=>{const check=()=>bubble.body.dataset.typing?requestAnimationFrame(check):done();requestAnimationFrame(check);});
  await new Promise(done=>setTimeout(done,reduced?0:700));resolve();
 },{once:true}));
}
window.addEventListener('pagehide',event=>{if(event.persisted){typing.finishAll();return;}disposed=true;clearTimeout(pollTimer);typing.dispose();opening.dispose();hello.dispose();robotSpeech.dispose();scene?.dispose();wallpaper?.dispose();audio.dispose();juice.dispose();});
window.addEventListener('pageshow',event=>{if(event.persisted){inputState();layoutViewport();refresh();}});
start();
