// Composer helpers for the home chat: a Telegram-style command list that opens
// on "/" (pick with the mouse, arrows + Enter/Tab, or just type the command),
// and the row of suggestion chips shown above an empty conversation.
import {t,getLang} from './i18n.js';
// Each command has a name per language; typing either one works in both.
export const COMMANDS=[
 {id:'mimic',names:{pt:'/mimic',en:'/mimic'},args:'algo',hint:'O robô imita algo com o visor e os braços'},
 {id:'stop',names:{pt:'/mimic parar',en:'/mimic stop'},hint:'Para a imitação em andamento',run:true},
 {id:'new',names:{pt:'/nova',en:'/new'},hint:'Começa uma conversa nova',run:true},
 {id:'history',names:{pt:'/historico',en:'/history'},hint:'Abre suas conversas anteriores',run:true},
];
const nameOf=command=>command.names[getLang()]||command.names.pt;
const allNames=command=>[...new Set(Object.values(command.names))];
const plain=text=>text.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();

// The command typed at the start of a message, if any ("/mimic gato" → /mimic).
export function matchCommand(text){
 const value=plain(text.trimStart());if(!value.startsWith('/'))return null;
 const pairs=COMMANDS.flatMap(command=>allNames(command).map(name=>[name,command])).sort((a,b)=>b[0].length-a[0].length);
 return pairs.find(([name,command])=>value===name||value.startsWith(name+' ')&&!command.run)?.[1]||null;
}
// A whole message that is exactly one of the commands that run on their own.
export function runnableCommand(text){const value=plain(text.trim()).replace(/\s+/g,' ');return COMMANDS.find(command=>command.run&&allNames(command).includes(value))||null;}
// What the list offers after "/": only the imitation. The other commands still
// run when typed in full.
export function filterCommands(text){
 const value=plain(text.trimStart());if(!value.startsWith('/')||/\n/.test(value))return [];
 return COMMANDS.filter(command=>command.id==='mimic'&&allNames(command).some(name=>name.startsWith(value)));
}

export function createCommandMenu({input,menu,composer,onRun,onPick}){
 let items=[],active=0,dismissed=null;
 function render(){
  menu.replaceChildren();
  items.forEach((command,index)=>{
   const option=document.createElement('button');option.type='button';option.id=`home-command-${index}`;option.className='command-option';option.setAttribute('role','option');option.setAttribute('aria-selected',String(index===active));option.tabIndex=-1;
   const name=document.createElement('strong');name.textContent=nameOf(command);if(command.args){const args=document.createElement('em');args.textContent=` ${t(command.args)}`;name.append(args);}
   const hint=document.createElement('span');hint.textContent=t(command.hint);option.append(name,hint);
   option.addEventListener('pointerdown',event=>event.preventDefault());option.addEventListener('click',()=>choose(command));
   menu.append(option);
  });
  input.setAttribute('aria-activedescendant',items.length?`home-command-${active}`:'');
 }
 function update(){
  const value=input.value,recognized=matchCommand(value);
  composer.dataset.command=recognized?'true':'false';
  const next=value===dismissed?[]:filterCommands(value);
  const changed=next.length!==items.length||next.some((command,index)=>command!==items[index]);
  items=next;if(changed)active=0;
  input.setAttribute('aria-expanded',String(!!items.length));
  if(changed||items.length)render();
  menu.hidden=!items.length;
 }
 function close(){dismissed=input.value;items=[];menu.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');}
 function choose(command){
  if(command.run){input.value='';close();dismissed=null;update();onRun(command);}
  else{input.value=nameOf(command)+' ';dismissed=null;update();onPick?.(command);}
  input.focus({preventScroll:true});
  input.setSelectionRange(input.value.length,input.value.length);
 }
 input.addEventListener('input',()=>{if(input.value!==dismissed)dismissed=null;update();});
 input.addEventListener('blur',()=>{menu.hidden=true;});
 input.addEventListener('focus',update);
 // Runs before the composer's own Enter handler, which skips prevented events.
 input.addEventListener('keydown',event=>{
  if(menu.hidden||!items.length||event.isComposing)return;
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();active=(active+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;render();menu.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'});}
  else if(event.key==='Enter'&&!event.shiftKey||event.key==='Tab'){event.preventDefault();event.stopImmediatePropagation();choose(items[active]);}
  else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
 });
 update();
 return {update,close,get open(){return !menu.hidden;}};
}

// Chips above the composer. `show` pops them in one by one; scrolling sideways
// stays possible on narrow screens without a visible scrollbar.
export function createSuggestions(root,{juice,onPick}){
 let shown=false,revision=0;
 root.addEventListener('click',event=>{const chip=event.target.closest('[data-suggestion]');if(chip)onPick(chip.dataset.suggestion);});
 function set(value){
  value=!!value;if(value===shown)return;shown=value;const current=++revision;
  const chips=[...root.querySelectorAll('.suggestion-chip')].filter(chip=>getComputedStyle(chip).display!=='none');
  if(!value){
   // A quick shrink, no particles; a newer show() cancels it.
   if(root.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches){root.hidden=true;return;}
   const exits=chips.map(chip=>chip.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.8)'}],{duration:160,easing:'ease-in',fill:'forwards'}));
   Promise.all(exits.map(exit=>exit.finished)).then(()=>{if(current===revision)root.hidden=true;exits.forEach(exit=>exit.cancel());},()=>{});
   return;
  }
  chips.forEach(chip=>chip.getAnimations().forEach(animation=>animation.cancel()));
  root.scrollLeft=0;chips.forEach(chip=>chip.classList.add('juice-waiting'));root.hidden=false;
  juice.cascade(chips,{gap:120,sound:'pop',isCurrent:()=>current===revision&&shown});
 }
 return {set,get shown(){return shown;}};
}
