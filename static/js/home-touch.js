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
 // Things that can be carried: while in its hands, the button throws them.
 'grab:cushion':[['Pegar a almofada','Pegar a almofada'],['Pick up the cushion','Pick up the cushion']],
 'grab:book':[['Pegar o livro','Pegar o livro'],['Pick up the book','Pick up the book']],
 'throw:cushion':[['Arremessar a almofada','Arremessar a almofada'],['Throw the cushion','Throw the cushion']],
 'throw:book':[['Arremessar o livro','Arremessar o livro'],['Throw the book','Throw the book']],
 'talk:kid':[['Conversar','Conversar'],['Talk','Talk']],
 volley:[['Rebater a bola','Rebater a bola'],['Hit the ball back','Hit the ball back']],
 'tunnel-door':[['Abrir a porta do túnel','Fechar a porta do túnel'],['Open the tunnel door','Close the tunnel door']],
 passage:[['Entrar na passagem','Entrar na passagem'],['Enter the passage','Enter the passage']],
 mailbox:[['Abrir a caixa de correio','Fechar a caixa de correio'],['Open the mailbox','Close the mailbox']],
};
export const touchable=id=>!!WORDS[id];
export const touchWords=(id,open,lang)=>WORDS[id]?.[lang==='en'?1:0][open?1:0]||'';

// Drawn like the rest of the icons: one uneven stroke. Four fingers and a thumb.
const HAND='<path d="M8.4 12.9 6.6 10.6c-.7-.9-1.9-1-2.6-.4-.7.5-.7 1.5-.2 2.3l3.6 5.5c1.3 2 3 3.1 5.6 3.1 3.9 0 6.3-2.4 6.4-6.3l.1-5.4c0-1-.6-1.7-1.4-1.7-.8 0-1.4.6-1.4 1.6"/><path d="M8.5 13.1 8.2 5.6c0-1 .6-1.7 1.4-1.7.8 0 1.4.6 1.5 1.6l.3 5.2"/><path d="M11.3 10.5 11.2 4.2c0-1 .6-1.7 1.4-1.7.8 0 1.4.7 1.4 1.7l.1 6.4"/><path d="M14.1 10.4l.2-4.9c0-1 .7-1.6 1.4-1.6.9 0 1.4.7 1.4 1.7l-.2 5.6"/>';

// The surface of the sea, an arrow going down through it and its bubbles.
const DIVE='<path d="M2.6 9.3c1.5-1.5 3-1.6 4.6-.2M16.8 9.2c1.6 1.5 3.1 1.4 4.6-.1"/><path d="M12 3.1c.2 5.3.1 10.4 0 16.8"/><path d="M7.2 15.3c1.7 1.3 3.4 3 4.8 5.2 1.3-2.2 2.9-3.9 4.8-5.3"/><path d="M18.9 13.4a1 1 0 1 0 .1 0M5 12.8a.8.8 0 1 0 .1 0"/>';

// A hand closing on something, and the sheet it holds leaving it.
const GRAB='<path d="M4.2 17.1c2.5-.5 13-.6 15.7.1 1 .3 1 3.4 0 3.8-2.8.7-13 .6-15.7 0-1-.3-1-3.6 0-3.9Z"/><path d="M6.5 13.7C5.7 11.5 5.4 9.3 6 7.4c.4-1.3 2-1.2 2.2.1l.3 1.9.1-4.2c.1-1.5 2.2-1.5 2.3 0l.2 3.6.3-4.3c.1-1.5 2.2-1.4 2.3.1l0 4.4.6-3.3c.3-1.4 2.2-1.1 2.2.3-.1 2.9-.1 5.4-.8 7.7"/>';
const THROW='<path d="M3.4 20.8c.4-2.5 1.3-4.3 2.8-5.8M6.2 15c-1.1-1.5-1.6-2.7-1.8-4 -.2-1.4 1.6-1.9 2.2-.6l.9 1.8 2.2-2.3c1-1 2.5.3 1.7 1.5l1-.8c1.2-.8 2.4.8 1.4 1.8l.4-.1c1.2-.3 1.8 1.3.8 2-2 1.5-3.7 3.2-6 4-.9.4-1.3 1.4-1.5 2.5"/><path d="M14.2 8.9c1.8-2 3.7-3.8 6-5.6M15.4 3.1c1.7.1 3.3 0 5 .1.1 1.7 0 3.2.1 4.9"/>';
const TALK='<path d="M11.9 4.3c5-.1 8.7 2.6 8.8 6.5.1 4-3.6 6.7-8.5 6.8-.8 0-1.7-.1-2.4-.2-1.3 1.4-3 2.5-5.3 2.9 1-1.4 1.5-2.7 1.6-4.2-1.8-1.2-2.9-3-2.9-5.1 0-3.9 3.7-6.6 8.7-6.7Z"/><path d="M8.3 10.9v.1M12 10.9v.1M15.7 10.9v.1" stroke-width="2.3"/>';
const SPIKE='<path d="M12.1 3.1c5-.1 8.8 3.7 8.9 8.8.1 5.1-3.7 9-8.9 9.1-5.1 0-9-3.8-9.1-8.9C2.9 7 6.9 3.2 12.1 3.1Z"/><path d="M12 12.1c-.3-3.3.5-6.3 2.5-8.7M12 12.1c3-1.3 6-1.3 8.8.1M12 12.1c-2.7 1.9-4.5 4.5-5.2 7.3"/>';
const PASSAGE='<path d="M5 20.8c-.2-4-.2-7.6 0-10.7C5.4 5.7 8.3 3.2 12.1 3.2c3.9 0 6.7 2.6 7 6.9.2 3.3.1 7 0 10.7M2.7 20.9c6.3-.2 12.4-.2 18.7 0"/><path d="M8.6 20.7c-.1-3.7-.2-6.8 0-9.8.2-2.6 1.5-4.1 3.5-4.1s3.3 1.5 3.5 4.1c.2 3 .1 6.2 0 9.8Z" fill="currentColor"/>';
const PICTURES={dive:DIVE,grab:GRAB,throw:THROW,talk:TALK,volley:SPIKE,passage:PASSAGE},kind=id=>id.split(':')[0];
export const touchPicture=id=>PICTURES[kind(id)]||HAND;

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
  if(mine){
   const was=button.dataset.hand,now=kind(id);hand.innerHTML=touchPicture(id);button.dataset.hand=now;
   // Something was taken or let go: the button answers with a little jump.
   if(was!==now&&(now==='throw'||was==='throw')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)hand.animate([{transform:'scale(.6)'},{transform:'scale(1.18)',offset:.55},{transform:'scale(1)'}],{duration:300,easing:'ease-out'});
  }else if(id)delete button.dataset.hand;
  if(mine&&label)label.textContent=touchWords(id,open(id),getLang());
 }
 function touch(){const id=near();if(!touchable(id)||button.hidden)return false;if(holding||hold(id,true)){if(!holding)setTimeout(()=>{if(!holding)hold(id,false);},240);return true;}use(id);show(id);return true;}
 // What is held counts from the moment a finger or the key lands on it.
 let holding='';
 const press=()=>{const id=near();if(holding||button.hidden||!touchable(id)||!hold(id,true))return false;holding=id;button.dataset.pressed='true';return true;};
 const release=()=>{if(!holding)return;hold(holding,false);delete button.dataset.pressed;setTimeout(()=>{holding='';},0);};
 // A ball in the air does not wait for the finger to leave the button.
 let struck=false;
 button.addEventListener('pointerdown',event=>{struck=near()==='volley'&&!button.hidden;if(struck){use('volley');return;}if(press())try{button.setPointerCapture(event.pointerId);}catch{}},{signal});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,release,{signal});
 document.addEventListener('keyup',event=>{if(event.key.toLowerCase()==='e')release();},{signal});addEventListener('blur',release,{signal});
 button.addEventListener('click',()=>{if(struck)struck=false;else touch();},{signal});
 document.addEventListener('keydown',event=>{if(event.key.toLowerCase()==='e'&&!event.repeat&&!event.target.closest?.('input,textarea,[contenteditable=true]')&&(press()||touch()))event.preventDefault();},{signal});
 addEventListener('sato-langchange',()=>show(),{signal});
 return {show,dispose(){stop.abort();hand.remove();if(pad)pad.style.display='';}};
}
