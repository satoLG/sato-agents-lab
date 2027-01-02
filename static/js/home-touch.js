import {getLang} from './i18n.js';

// The hand on the round button: what stands within reach and can be touched
// (a door, the curtains, the mailbox) is offered on the same button as the
// games, with a hand instead of a gamepad. home.js shows and hides the button;
// here it gets its picture, its words and what it does.
const WORDS={
 'front-door':[['Abrir a porta','Fechar a porta'],['Open the door','Close the door']],
 'deck-door':[['Abrir a porta da varanda','Fechar a porta da varanda'],['Open the deck door','Close the deck door']],
 curtains:[['Abrir as cortinas','Fechar as cortinas'],['Open the curtains','Close the curtains']],
 // Held, it keeps going down (`hold`).
 dive:[['Mergulhar','Mergulhar'],['Dive','Dive']],
 kid:[['Conversar','Conversar'],['Talk','Talk']],
 volley:[['Rebater','Rebater'],['Hit back','Hit back']],
 grab:[['Pegar','Pegar'],['Pick up','Pick up']],
 throw:[['Arremessar','Arremessar'],['Throw','Throw']],
 mailbox:[['Abrir a caixa de correio','Fechar a caixa de correio'],['Open the mailbox','Close the mailbox']],
};
export const touchable=id=>!!WORDS[id];
export const touchWords=(id,open,lang)=>WORDS[id]?.[lang==='en'?1:0][open?1:0]||'';

// Drawn like the rest of the icons: one uneven stroke. Four fingers and a thumb.
const HAND='<path d="M8.4 12.9 6.6 10.6c-.7-.9-1.9-1-2.6-.4-.7.5-.7 1.5-.2 2.3l3.6 5.5c1.3 2 3 3.1 5.6 3.1 3.9 0 6.3-2.4 6.4-6.3l.1-5.4c0-1-.6-1.7-1.4-1.7-.8 0-1.4.6-1.4 1.6"/><path d="M8.5 13.1 8.2 5.6c0-1 .6-1.7 1.4-1.7.8 0 1.4.6 1.5 1.6l.3 5.2"/><path d="M11.3 10.5 11.2 4.2c0-1 .6-1.7 1.4-1.7.8 0 1.4.7 1.4 1.7l.1 6.4"/><path d="M14.1 10.4l.2-4.9c0-1 .7-1.6 1.4-1.6.9 0 1.4.7 1.4 1.7l-.2 5.6"/>';

// The surface of the sea, an arrow going down through it and its bubbles.
const DIVE='<path d="M2.6 9.3c1.5-1.5 3-1.6 4.6-.2M16.8 9.2c1.6 1.5 3.1 1.4 4.6-.1"/><path d="M12 3.1c.2 5.3.1 10.4 0 16.8"/><path d="M7.2 15.3c1.7 1.3 3.4 3 4.8 5.2 1.3-2.2 2.9-3.9 4.8-5.3"/><path d="M18.9 13.4a1 1 0 1 0 .1 0M5 12.8a.8.8 0 1 0 .1 0"/>';

export function createTouch({near,open,use,hold=()=>false,button=document.getElementById('home-interact')}){
 if(!button)return {show(){},dispose(){}};
 const pad=button.querySelector('.interact-pad'),label=button.querySelector('.interact-label'),stop=new AbortController(),{signal}=stop;
 const hand=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [name,value] of Object.entries({class:'interact-pad interact-hand',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))hand.setAttribute(name,value);
 hand.innerHTML=HAND;hand.style.display='none';pad?.after(hand);
 let shown='';
 // `again`: the same thing is still within reach, only its words may be old (a
 // door somebody pushed open).
 function show(id=near(),again=false){
  const mine=touchable(id),now=mine?`${id}${open(id)}`:'';if(again&&now===shown)return;shown=now;
  // On its way out the button keeps the picture it had.
  if(id){hand.style.display=mine?'':'none';if(pad)pad.style.display=mine?'none':'';}
  if(mine)hand.innerHTML=id==='dive'?DIVE:HAND;
  if(mine&&label)label.textContent=touchWords(id,open(id),getLang());
 }
 function touch(){const id=near();if(!touchable(id)||button.hidden)return false;if(holding||hold(id,true)){if(!holding)setTimeout(()=>{if(!holding)hold(id,false);},240);return true;}use(id);show(id);return true;}
 // What is held counts from the moment a finger or the key lands on it.
 let holding='';
 const press=()=>{const id=near();if(holding||button.hidden||!touchable(id)||!hold(id,true))return false;holding=id;button.dataset.pressed='true';return true;};
 const release=()=>{if(!holding)return;hold(holding,false);delete button.dataset.pressed;setTimeout(()=>{holding='';},0);};
 button.addEventListener('pointerdown',event=>{if(press())try{button.setPointerCapture(event.pointerId);}catch{}},{signal});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,release,{signal});
 document.addEventListener('keyup',event=>{if(event.key.toLowerCase()==='e')release();},{signal});addEventListener('blur',release,{signal});
 button.addEventListener('click',touch,{signal});
 document.addEventListener('keydown',event=>{if(event.key.toLowerCase()==='e'&&!event.repeat&&!event.target.closest?.('input,textarea,[contenteditable=true]')&&(press()||touch()))event.preventDefault();},{signal});
 addEventListener('sato-langchange',()=>show(),{signal});
 return {show,dispose(){stop.abort();hand.remove();if(pad)pad.style.display='';}};
}
