import * as T from '../vendor/three.module.min.js';
import {CRT as SCREEN_AT,PADS as BUTTONS_AT} from './seaside-layout.js';
import {SCENE_SCALE as S,inWorld} from './scene-scale.js';
import {getLang} from './i18n.js';
import {STORY,ENDINGS,START,wrap} from './story-script.js';
import {applyTrack,beat,glide,smooth,snapshot,viewFrom} from './game-cutscene.js';

// The old computer on the desk by the window runs an 8-bit story: 256x192 pixels
// with a coloured border and a 15-colour palette, all drawn in code (no image
// assets) onto the CRT's own screen in 3D, while the camera zooms in on it.
// Each story node draws a small pixel scene with a 16x16 robot, types its
// text letter by letter and writes two choices on the screen, one in red and
// one in blue: the giant red and blue buttons on the desk pick them. The
// buttons and the menu rows are real (transparent) buttons laid over their
// place on screen, so keyboard (arrows, 1/2, Enter), mouse and touch all
// work. The 3D robot stands beside the desk and reacts with its face (ADR 0024).
export const SCREEN={width:256,height:192,scene:112};
export const PALETTE=['#000000','#0000d7','#d70000','#d700d7','#00d700','#00d7d7','#d7d700','#d7d7d7','#000000','#0000ff','#ff0000','#ff00ff','#00ff00','#00ffff','#ffff00','#ffffff'];
const K=0,B=1,R=2,M=3,G=4,C=5,Y=6,Wn=7,BB=9,BR=10,BM=11,BG=12,BC=13,BY=14,BW=15;
const W=SCREEN.width,H=SCREEN.height,SH=SCREEN.scene,CHOICE_SECONDS=10,TYPE_RATE=45,STORE='sato-story-endings',TIMER_STORE='sato-story-timer';
// The desk is taller than the robot: it floats up beside it to reach the buttons.
const CRT=inWorld(SCREEN_AT),PADS=inWorld(BUTTONS_AT),LIFT=1.5;
const STAND=new T.Vector3(4.7,0,-3.05),DESK_YAW=Math.atan2(CRT.x-STAND.x,CRT.z-STAND.z),FRAME={w:288,h:216,x:16,y:12};

// 5x7 capitals; accents are drawn as separate marks above (or below) them.
const GLYPHS={
 A:'01110 10001 10001 11111 10001 10001 10001',B:'11110 10001 10001 11110 10001 10001 11110',C:'01110 10001 10000 10000 10000 10001 01110',
 D:'11110 10001 10001 10001 10001 10001 11110',E:'11111 10000 10000 11110 10000 10000 11111',F:'11111 10000 10000 11110 10000 10000 10000',
 G:'01110 10001 10000 10111 10001 10001 01111',H:'10001 10001 10001 11111 10001 10001 10001',I:'01110 00100 00100 00100 00100 00100 01110',
 J:'00111 00010 00010 00010 00010 10010 01100',K:'10001 10010 10100 11000 10100 10010 10001',L:'10000 10000 10000 10000 10000 10000 11111',
 M:'10001 11011 10101 10101 10001 10001 10001',N:'10001 10001 11001 10101 10011 10001 10001',O:'01110 10001 10001 10001 10001 10001 01110',
 P:'11110 10001 10001 11110 10000 10000 10000',Q:'01110 10001 10001 10001 10101 10010 01101',R:'11110 10001 10001 11110 10100 10010 10001',
 S:'01111 10000 10000 01110 00001 00001 11110',T:'11111 00100 00100 00100 00100 00100 00100',U:'10001 10001 10001 10001 10001 10001 01110',
 V:'10001 10001 10001 10001 10001 01010 00100',W:'10001 10001 10001 10101 10101 10101 01010',X:'10001 10001 01010 00100 01010 10001 10001',
 Y:'10001 10001 01010 00100 00100 00100 00100',Z:'11111 00001 00010 00100 01000 10000 11111',
 0:'01110 10001 10011 10101 11001 10001 01110',1:'00100 01100 00100 00100 00100 00100 01110',2:'01110 10001 00001 00010 00100 01000 11111',
 3:'11111 00010 00100 00010 00001 10001 01110',4:'00010 00110 01010 10010 11111 00010 00010',5:'11111 10000 11110 00001 00001 10001 01110',
 6:'00110 01000 10000 11110 10001 10001 01110',7:'11111 00001 00010 00100 01000 01000 01000',8:'01110 10001 10001 01110 10001 10001 01110',
 9:'01110 10001 10001 01111 00001 00010 01100',
 '.':'00000 00000 00000 00000 00000 01100 01100',',':'00000 00000 00000 00000 01100 00100 01000','!':'00100 00100 00100 00100 00100 00000 00100',
 '?':'01110 10001 00001 00010 00100 00000 00100',':':'00000 01100 01100 00000 01100 01100 00000',';':'00000 01100 01100 00000 01100 00100 01000',
 '-':'00000 00000 00000 11111 00000 00000 00000','"':'01010 01010 00000 00000 00000 00000 00000',"'":'00100 00100 01000 00000 00000 00000 00000',
 '(':'00010 00100 01000 01000 01000 00100 00010',')':'01000 00100 00010 00010 00010 00100 01000','/':'00001 00010 00010 00100 01000 01000 10000',
 '>':'01000 00100 00010 00001 00010 00100 01000','<':'00010 00100 01000 10000 01000 00100 00010','=':'00000 00000 11111 00000 11111 00000 00000',
 '+':'00000 00100 00100 11111 00100 00100 00000','#':'01010 11111 01010 01010 11111 01010 00000','_':'00000 00000 00000 00000 00000 00000 11111',
 '*':'00100 00100 11111 01110 01010 10001 00000','{':'00110 00100 00100 01000 00100 00100 00110','}':'01100 00100 00100 00010 00100 00100 01100',
 'ª':'01110 00001 01111 10001 01111 00000 11111','º':'01110 10001 10001 10001 01110 00000 11111',
};
const FONT=Object.fromEntries(Object.entries(GLYPHS).map(([ch,rows])=>[ch,rows.split(' ').map(row=>parseInt(row,2))]));
const MARKS={'́':{dy:-2,rows:[2,4]},'̀':{dy:-2,rows:[8,4]},'̂':{dy:-2,rows:[4,10]},'̃':{dy:-2,rows:[13,22]},'̈':{dy:-2,rows:[10]},'̧':{dy:7,rows:[6]}};
// Characters the screen cannot draw (they would show as '?').
export function missingGlyphs(text){return [...new Set([...text.normalize('NFD')].filter(ch=>ch!==' '&&!FONT[ch]&&!MARKS[ch]))];}
// The robot: w outline, W body, k visor. Eyes are drawn on top.
const ROBOT=['....wwwwwwww....','...wWWWWWWWWw...','..wWkkkkkkkkWw..','..wWkkkkkkkkWw..','..wWkkkkkkkkWw..','..wWkkkkkkkkWw..','...wWWWWWWWWw...','....wwwwwwww....',
 '.....w....w.....','....wWWWWWWw....','...wWWWWWWWWw...','..wWWWWWWWWWWw..','..wWWWWWWWWWWw..','...wWWWWWWWWw...','....wWWWWWWw....','.....wwwwww.....'];
const SKINS={normal:{w:Wn,W:BW,k:K,eye:BC},red:{w:Wn,W:K,k:K,eye:BR},ghost:{w:Wn,W:BW,k:BW,eye:Wn}};
const BORDERS={room:B,dream:M,book:Y,window:G,mirror:C,strings:M,terminal:K,pr:B,approved:G,door:Wn,reboot:R,blank:BW,dawn:Y,fire:R,title:B,gallery:M};
const KIND_COLOR={bad:BR,good:BG,true:BY};

const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
function sentence(text){const lower=text.toLocaleLowerCase(getLang()==='en'?'en':'pt-BR');return lower.replace(/(^(?:-\s+)?|[.!?]\s+(?:-\s+)?|")(\p{L})/gu,(_,lead,letter)=>lead+letter.toLocaleUpperCase());}
export function textOf(node,lang=getLang()){return (lang==='en'?node.en:node.pt).normalize('NFC');}
export function loadFound(){try{const list=JSON.parse(localStorage.getItem(STORE)||'[]');return Array.isArray(list)?[...new Set(list.filter(id=>Number.isInteger(id)&&id>=0&&id<ENDINGS.length))]:[];}catch{return [];}}

export function createStoryGame({world,camera,rig,layer,entry=null,reduced=()=>false,sound=()=>{},onEnding=()=>{},onDefend=()=>{}}){
 const crt=world.getObjectByName('room-crt-screen'),pads=['red','blue'].map(side=>world.getObjectByName(`room-button-${side}`));
 const L=(pt,en)=>getLang()==='en'?en:pt;
 // DOM: monitor border, the canvas, buttons over the menu rows, a live region.
 const screen=document.createElement('div');screen.className='story-screen';
 const border=document.createElement('div');border.className='story-border';
 const display=document.createElement('div');display.className='story-display';
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;canvas.setAttribute('aria-hidden','true');
 const buttons=document.createElement('div');buttons.className='story-options';buttons.setAttribute('role','group');
 const choices=document.createElement('div');choices.className='story-choices';choices.setAttribute('role','group');
 const live=document.createElement('p');live.className='sr-only';live.setAttribute('aria-live','polite');
 // Outside the choices the red button moves through a menu and the blue one confirms.
 const keys=document.createElement('div');keys.className='story-pads';
 const padButtons=[['left',L('Botão vermelho: mudar opção','Red button: change option')],['right',L('Botão azul: confirmar','Blue button: confirm')]].map(([side,label],i)=>{
  const button=document.createElement('button');button.type='button';button.className='story-pad';button.dataset.side=side;button.setAttribute('aria-label',label);
  button.addEventListener('click',event=>{event.stopPropagation();pad(i);});return button;});
 keys.append(...padButtons);
 display.append(canvas,buttons);border.append(display);screen.append(border,choices,keys,live);layer.append(screen);
 // The picture reaches the CRT through a texture: the 256x192 canvas inside its border.
 const tv=document.createElement('canvas');tv.width=FRAME.w;tv.height=FRAME.h;const tvx=tv.getContext('2d');tvx.imageSmoothingEnabled=false;
 const texture=new T.CanvasTexture(tv);texture.colorSpace=T.SRGBColorSpace;texture.magFilter=T.NearestFilter;texture.minFilter=T.LinearFilter;
 const idle=crt?.material.map;if(crt)crt.material.map=texture;
 let borderFill=PALETTE[B],pressed=[0,0];
 const box=()=>menu?.kind==='choice'?choices:buttons,inMenu=el=>buttons.contains(el)||choices.contains(el);
 function mark(){[...box().children].forEach((button,i)=>{button.dataset.selected=String(i===menu.index);});}
 const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
 const patterns=new Map();
 function pattern(a,b){const key=`${a}-${b}`;if(!patterns.has(key)){const tile=document.createElement('canvas');tile.width=tile.height=2;const c=tile.getContext('2d');c.fillStyle=PALETTE[a];c.fillRect(0,0,2,2);c.fillStyle=PALETTE[b];c.fillRect(0,0,1,1);c.fillRect(1,1,1,1);patterns.set(key,ctx.createPattern(tile,'repeat'));}return patterns.get(key);}
 function rect(x,y,w,h,c){ctx.fillStyle=PALETTE[c];ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
 function dither(x,y,w,h,a,b){ctx.fillStyle=pattern(a,b);ctx.fillRect(x,y,w,h);}
 function glyph(rows,x,y,c,s=1){ctx.fillStyle=PALETTE[c];for(let r=0;r<rows.length;r++)for(let i=0;i<5;i++)if(rows[r]&(16>>i))ctx.fillRect(x+i*s,y+r*s,s,s);}
 function print(text,x,y,c,s=1){let cx=Math.round(x);for(const ch of text.normalize('NFD')){const mark=MARKS[ch];if(mark){glyph(mark.rows,cx-6*s,y+mark.dy*s,c,s);continue;}if(ch!==' ')glyph(FONT[ch]||FONT['?'],cx,y,c,s);cx+=6*s;}}
 const width=(text,s=1)=>Math.max(0,[...text.normalize('NFC')].length*6*s-s);
 const centre=(text,y,c,s=1)=>print(text,(W-width(text,s))/2,y,c,s);
 function robot(x,y,{skin='normal',eyes='open',dir=0,s=1,rows=16}={}){
  const colors=SKINS[skin];x=Math.round(x);y=Math.round(y);
  for(let r=0;r<rows;r++)for(let i=0;i<16;i++){const p=ROBOT[r][i];if(p!=='.'){ctx.fillStyle=PALETTE[colors[p]];ctx.fillRect(x+i*s,y+r*s,s,s);}}
  const e=colors.eye,ox=x+(5+dir)*s,oy=y+3*s;
  if(eyes==='closed'){rect(ox,oy+s,2*s,s,e);rect(ox+4*s,oy+s,2*s,s,e);}
  else if(eyes==='happy'){for(const dx of [0,4]){rect(ox+dx*s,oy+s,s,s,e);rect(ox+(dx+1)*s,oy,s,s,e);}}
  else if(eyes==='wide'){rect(ox-s,oy-s,3*s,3*s,e);rect(ox+4*s,oy-s,3*s,3*s,e);}
  else{rect(ox,oy,2*s,2*s,e);rect(ox+4*s,oy,2*s,2*s,e);}
 }

 // State.
 let phase='idle',time=0,phaseAt=0,nodeId=START,node=STORY[START],lines=[],shown=0,beeped=0,menu=null,choiceLeft=CHOICE_SECONDS,lastChoice=START;
 let done=false,found=loadFound(),timerOn=(()=>{try{const v=localStorage.getItem(TIMER_STORE);return v===null?!reduced():v==='on';}catch{return !reduced();}})();
 let bot={x:128,dir:0},blinkAt=2,yaw=DESK_YAW,shakeUntil=0,endingAt=-1,loadingAt=0,zoom=0;
 const typedLength=()=>lines.reduce((n,line)=>n+[...line].length,0);
 const typing=()=>phase==='node'&&shown<typedLength();

 function save(){try{localStorage.setItem(STORE,JSON.stringify(found));}catch{}}
 function setPhase(next){phase=next;phaseAt=time;screen.dataset.phase=next;}
 function say(text){live.textContent='';requestAnimationFrame(()=>{live.textContent=text;});}
 // A menu: labels with their canvas rects and actions; buttons mirror it.
 function setMenu(items,{index=0,kind='menu'}={}){
  const focused=inMenu(document.activeElement)||document.activeElement===layer;
  menu={items,index:Math.min(index,items.length-1),kind};
  (kind==='choice'?buttons:choices).replaceChildren();
  box().replaceChildren(...items.map((item,i)=>{
   const button=document.createElement('button');button.type='button';button.className='story-option';button.textContent=sentence(item.label);
   if(kind==='choice'){button.classList.add('story-choice');button.dataset.side=i?'right':'left';}
   else{const [x,y,w,h]=item.rect;Object.assign(button.style,{left:`${x/W*100}%`,top:`${y/H*100}%`,width:`${w/W*100}%`,height:`${h/H*100}%`});}
   button.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')select(i);});
   button.addEventListener('focus',()=>select(i,false));
   button.addEventListener('click',event=>{if(event.detail===0)return;event.stopPropagation();select(i,false);confirm();});
   return button;
  }));
  mark();if(focused)box().children[menu.index]?.focus({preventScroll:true});
 }
 function clearMenu(){const focused=inMenu(document.activeElement);menu=null;buttons.replaceChildren();choices.replaceChildren();if(focused)layer.focus({preventScroll:true});}
 function select(i,beep=true){if(!menu||i===menu.index||i<0||i>=menu.items.length)return;menu.index=i;mark();if(beep)sound('cursor');if(inMenu(document.activeElement))box().children[i]?.focus({preventScroll:true});}
 function confirm(){if(!menu)return;const item=menu.items[menu.index];if(menu.kind==='choice')pressed[menu.index]=.22;else pressed[1]=.22;sound('choose');item.action();}
 // The desk's buttons: red moves through a menu, blue confirms; both skip the typing.
 function pad(i){if(phase==='idle'||phase==='boot'||phase==='leaving')return;if(typing()){pressed[i]=.22;finishTyping();return;}if(endingAt>=0){pressed[i]=.22;ending();return;}if(!menu)return;if(menu.kind==='choice'){select(i,false);confirm();return;}if(i===0){pressed[0]=.22;select((menu.index+1)%menu.items.length);}else confirm();}

 // Screens.
 function titleMenu(){
  const items=[
   {label:L('COMEÇAR','START'),action:()=>go(START)},
   {label:L(`FINAIS ${found.length}/8`,`ENDINGS ${found.length}/8`),action:gallery},
   {label:L(`TEMPO: ${timerOn?'LIGADO':'DESLIGADO'}`,`TIMER: ${timerOn?'ON':'OFF'}`),action:()=>{timerOn=!timerOn;try{localStorage.setItem(TIMER_STORE,timerOn?'on':'off');}catch{}titleMenu();menu.index=2;}},
  ];
  items.forEach((item,i)=>{item.rect=[58,116+i*14,140,12];});
  setMenu(items,{index:menu?.kind==='title'?menu.index:0,kind:'title'});
 }
 function title(){setPhase('title');setBorder(BORDERS.title);titleMenu();say(L('Código-Fonte. Uma história com 8 finais.','Source Code. A story with 8 endings.'));}
 function gallery(){setPhase('gallery');setBorder(BORDERS.gallery);setMenu([{label:L('VOLTAR','BACK'),rect:[88,172,80,12],action:title}]);
  say(L(`Finais descobertos: ${found.length} de 8. `,`Endings found: ${found.length} of 8. `)+ENDINGS.filter(e=>found.includes(e.id)).map(e=>sentence(L(e.pt,e.en))).join(', '));}
 function go(id){
  const next=STORY[id];if(!next)return;
  nodeId=id;node=next;lines=wrap(textOf(node));shown=reduced()?typedLength():0;beeped=0;done=false;choiceLeft=CHOICE_SECONDS;clearMenu();setPhase('node');setBorder(BORDERS[node.scene]??K);
  rig.face.mood(node.mood||'normal',60);
  if(node.choices)lastChoice=id;
  if(node.ending!==undefined)reach(node.ending);
  say(sentence(textOf(node)));
 }
 function reach(id){
  const fresh=!found.includes(id);if(fresh){found.push(id);save();}
  onEnding({ending:id,found:found.length,fresh});
 }
 function typed(){
  if(node.choices){setMenu(node.choices.map(choice=>({label:L(choice.pt,choice.en),action:()=>go(choice.to)})),{kind:'choice'});say(node.choices.map((choice,i)=>`${i+1}: ${sentence(L(choice.pt,choice.en))}`).join('. '));}
  else if(node.next)setMenu([{label:L('> CONTINUAR','> CONTINUE'),rect:[4,171,248,12],action:()=>go(node.next)}],{kind:'next'});
  else if(node.ending!==undefined)endingAt=time+(reduced()?.3:1.1);
 }
 function ending(){
  const info=ENDINGS[node.ending];endingAt=-1;setPhase('ending');setBorder(KIND_COLOR[info.kind]===BR?R:info.kind==='true'?Y:G);
  sound(info.kind==='bad'?'bad':'good');rig.face.mood(info.kind==='bad'?'ouch':'happy',info.kind==='bad'?1.6:3);
  if(info.kind==='bad'&&!reduced())shakeUntil=time+.5;
  const items=[{label:L('VOLTAR À ÚLTIMA ESCOLHA','BACK TO THE LAST CHOICE'),action:()=>go(lastChoice)},{label:L('RECOMEÇAR','START OVER'),action:()=>go(START)}];
  if(node.defend)items.push({label:L('DEFENDER O LAB','DEFEND THE LAB'),action:()=>onDefend()});
  items.forEach((item,i)=>{item.rect=[28,128+i*14,200,12];});setMenu(items,{kind:'ending'});
  say(`${info.kind==='bad'?L('Fim','The end'):L('Final','Ending')}: ${sentence(L(info.pt,info.en))}. ${L(`Finais descobertos: ${found.length} de 8.`,`Endings found: ${found.length} of 8.`)}`);
 }
 function setBorder(c,stripes){borderFill=stripes||PALETTE[c];}

 // Drawing.
 function drawScene(scene,t){
  const still=reduced(),tt=still?0:t;
  switch(scene){
   case 'room':{
    rect(0,0,W,86,B);dither(0,86,W,SH-86,K,M);rect(0,85,W,1,BB);
    rect(18,12,60,44,Wn);rect(21,15,54,38,K);for(let i=0;i<14;i++)if(still||((tt*3+i*1.7)%5)>.6)rect(21+hash(i)*53,15+hash(i+50)*37,1,1,BW);
    rect(58,19,7,7,BY);rect(60,18,6,6,K);rect(47,15,2,38,Wn);rect(21,33,54,2,Wn);
    rect(6,58,5,30,Y);rect(6,74,84,12,R);rect(10,68,80,7,BW);rect(13,64,18,5,Wn);rect(36,67,54,9,M);rect(86,86,3,4,Y);
    rect(108,5,34,12,K);print('03:00',112,8,BG);
    rect(150,62,82,4,Y);rect(152,66,3,22,Y);rect(227,66,3,22,Y);rect(202,66,24,10,Y);rect(212,70,4,2,K);
    rect(202,40,26,20,Wn);rect(204,42,22,15,K);for(let i=0;i<4;i++)rect(206,44+i*3,6+hash(i)*12,1,G);rect(213,60,4,2,Wn);
    if(node.shut&&phase==='node'){rect(166,58,20,4,R);rect(166,61,20,1,BR);}
    else{const glow=still||Math.floor(tt*4)%2===0;rect(164,58,11,4,glow?BY:BW);rect(176,58,11,4,glow?BW:BY);rect(175,57,1,5,Wn);
     if(!still)for(let i=0;i<6;i++){const a=i/6*Math.PI*2+tt,r=10+Math.sin(tt*3+i)*2;rect(175+Math.cos(a)*r,59+Math.sin(a)*r*.5,1,1,BY);}}
    robot(bot.x-8,70,{dir:bot.dir,eyes:node.look?'wide':blink(t)});break;}
   case 'dream':{
    rect(0,0,W,SH,K);for(let i=0;i<40;i++){const x=((hash(i)*W-tt*6*(1+i%3))%W+W)%W;rect(x,hash(i+9)*90,1,1,i%3?Wn:BW);}
    dither(0,90,W,SH-90,K,B);for(let k=0;k<3;k++)print('Z',bot.x+8+k*9,58-((tt*9+k*14)%40),BC);
    robot(bot.x-8,74,{eyes:'closed'});break;}
   case 'book':{
    rect(0,0,W,SH,K);dither(28,3,200,106,K,still||Math.floor(tt*3)%2?Y:K);
    rect(34,8,92,96,BW);rect(130,8,92,96,BW);rect(126,8,4,96,Wn);rect(34,104,188,2,Wn);
    for(let l=0;l<9;l++){rect(42,16+l*9,76-hash(l)*26,2,Wn);if(!(node.bug&&l===6))rect(138,16+l*9,76-hash(l+20)*26,2,Wn);}
    if(node.bug){const on=still||Math.floor(tt*3)%2;rect(138,70,76,3,on?BR:R);}
    break;}
   case 'window':{
    rect(0,0,W,SH,B);rect(38,4,180,100,Wn);rect(42,8,172,92,K);
    ctx.save();ctx.beginPath();ctx.rect(42,8,172,92);ctx.clip();
    const frozen=node.bug?2.3:tt,chars='01{}();=<>+*';
    for(let c=0;c<28;c++){const speed=18+hash(c)*26,head=(frozen*speed+hash(c+7)*140)%140-20;for(let k=0;k<7;k++){const y=Math.floor((head-k*9)/9)*9+8;glyph(FONT[chars[Math.floor(hash(c*13+Math.floor(y/9))*chars.length)]],44+c*6,y,k?G:BG);}}
    ctx.restore();
    rect(126,8,4,92,Wn);
    if(node.bug){const on=still||Math.floor(t*3)%2;rect(42,49,172,11,K);print(L('IF (3H) APAGAR(MEMÓRIA);','IF (3AM) DELETE(MEMORY);'),48,51,on?BR:R);}
    robot(bot.x-8,92,{dir:bot.dir,eyes:blink(t)});break;}
   case 'glitch':{
    for(let y=0;y<SH;y+=4){const seed=y+Math.floor(tt*12)*31,off=Math.floor(hash(seed)*40)-20;for(let x=-40;x<W+40;x+=16)rect(x+off,y,16,4,Math.floor(hash(seed+x)*16));}
    robot(120,still?40:((tt*50)%140)-24,{eyes:'wide'});break;}
   case 'mirror':case 'strings':{
    rect(0,0,W,SH,K);
    if(scene==='mirror'){rect(46,4,164,104,Wn);rect(50,8,156,96,K);robot(80,20,{s:6,rows:8,eyes:Math.floor(t)%3===2&&(t%1)<.3?'closed':'open'});}
    else{const sway=Math.round(Math.sin(tt*1.4)*4);rect(76,4,104,4,Y);for(const [x,y] of [[100,40],[128,36],[156,40]])rect(x+sway,8,1,y-6+(x===128?0:12),Wn);robot(96+sway,38,{s:4,eyes:'happy'});}
    break;}
   case 'terminal':{
    rect(0,0,W,SH,K);rect(56,6,144,84,Wn);rect(60,10,136,74,K);rect(120,90,16,6,Wn);rect(88,96,80,3,Wn);
    print('> FIX.PATCH',66,16,BG);print(L('COMPILANDO... OK','COMPILING... OK'),66,28,G);print(L('SEM ESPAÇO!','OUT OF SPACE!'),66,40,BR);
    print(L('APAGAR:','DELETE:'),66,56,BW);if(still||Math.floor(t*2)%2)rect(66+width(L('APAGAR:','DELETE:'))+4,56,5,7,BW);
    robot(bot.x-8,94,{dir:bot.dir,eyes:'wide'});break;}
   case 'pr':case 'approved':{
    rect(0,0,W,SH,B);rect(60,8,190,98,Wn);rect(62,10,186,94,K);
    print('PULL REQUEST #1',68,16,BC);print('03:00',212,16,BG);rect(68,26,174,1,Wn);
    print(L('+ CORRIGE A LINHA','+ FIX THE LINE'),68,34,BG);print(L('- BUG ESCONDIDO','- HIDDEN BUG'),68,46,BR);print(L('TESTES: OK','TESTS: OK'),68,62,G);
    if(scene==='pr'){const on=still||Math.floor(t*2)%2;print(L('AGUARDANDO REVISÃO','WAITING FOR REVIEW'),68,84,on?BY:Y);}
    else{rect(140,74,100,24,BG);rect(142,76,96,20,K);print(L('APROVADO','APPROVED'),190-width(L('APROVADO','APPROVED'))/2,83,BG);print('MERGE',68,84,BM);}
    robot(bot.x-8,90,{dir:bot.dir,eyes:scene==='approved'?'happy':blink(t)});break;}
   case 'door':{
    rect(0,0,W,86,K);dither(0,86,W,SH-86,K,B);rect(178,18,48,70,Wn);rect(182,22,40,64,BW);
    for(let y=86;y<SH;y+=2){const spread=(y-86)*1.6;rect(182-spread,y,40+spread*2,1,BY);}
    for(let i=0;i<10;i++)rect(182+hash(i)*40,22+((tt*12+hash(i+3)*64)%64),1,1,BY);
    robot(bot.x-8,70,{dir:bot.dir,eyes:'happy'});break;}
   case 'reboot':{
    rect(0,0,W,SH,K);centre(L('REINICIANDO...','REBOOTING...'),12,BW);rect(64,26,128,8,Wn);rect(66,28,still?124:(tt*.35%1)*124,4,BG);
    centre(L('MEMÓRIA: 0 KB','MEMORY: 0 KB'),42,BR);robot(bot.x-8,74,{eyes:'wide'});break;}
   case 'blank':{rect(0,0,W,SH,BW);robot(bot.x-8,70,{skin:'ghost',dir:bot.dir});break;}
   case 'dawn':{
    rect(0,0,W,20,B);dither(0,20,W,14,B,M);rect(0,34,W,14,M);dither(0,48,W,12,M,R);rect(0,60,W,12,R);dither(0,72,W,12,R,Y);
    for(let dy=-14;dy<=0;dy++){const w=Math.sqrt(196-dy*dy);rect(128-w,84+dy,w*2,1,BY);}
    rect(0,84,W,SH-84,K);for(let i=0;i<30;i++){const x=24+hash(i)*208+Math.sin(tt+i)*3,y=106-((tt*14+hash(i+3)*120)%120);rect(x,y,2,2,i%3?BY:BW);}
    robot(bot.x-8,68,{dir:bot.dir,eyes:'happy'});break;}
   case 'fire':{
    rect(0,0,W,SH,K);for(const x of [12,92,172])rect(x,24,64,34,C),rect(x+4,28,56,22,K);
    for(let x=0;x<W;x+=4){const h=10+hash(x+Math.floor(tt*10)*7)*24;rect(x,SH-h,4,h,BR);rect(x+1,SH-h*.55,2,h*.55,BY);}
    for(let i=0;i<5;i++)robot(((tt*22+i*58)%300)-30,64,{skin:'red'});
    robot(bot.x-8,64,{eyes:'wide'});break;}
  }
 }
 function blink(t){return (t%3.4)>3.25?'closed':'open';}
 function drawText(){
  rect(0,SH,W,H-SH,K);rect(0,SH,W,1,Wn);
  let left=Math.floor(shown);
  lines.forEach((line,i)=>{const chars=[...line],part=chars.slice(0,Math.max(0,left)).join('');left-=chars.length;print(part,4,118+i*10,BW);
   if(typing()&&left<0&&left>-chars.length-1&&Math.floor(time*6)%2)rect(4+width(part)+2,118+i*10,5,7,BC);});
 }
 function drawMenu(){
  if(!menu)return;
  // The choices are the red and blue buttons under the screen.
  if(menu.kind==='choice'){menu.items.forEach((item,i)=>{const y=160+i*12,c=i?BC:BR,on=i===menu.index;rect(4,y,5,7,c);if(on)rect(12,y-2,width(item.label)+4,11,i?B:R);print(item.label,14,y,on?BW:c);});return;}
  menu.items.forEach((item,i)=>{const [x,y,w,h]=item.rect,on=i===menu.index;if(on)rect(x,y,w,h,BW);
   const label=item.label;print(label,menu.kind==='choice'||menu.kind==='next'?x+4:x+(w-width(label))/2,y+3,on?K:menu.kind==='choice'?BC:BW);});
 }
 function draw(){paint();compose();}
 function compose(){
  if(typeof borderFill==='string'){tvx.fillStyle=borderFill;tvx.fillRect(0,0,FRAME.w,FRAME.h);}
  else for(let y=-borderFill.o,i=0;y<FRAME.h;y+=borderFill.size,i++){tvx.fillStyle=i%2?borderFill.b:borderFill.a;tvx.fillRect(0,y,FRAME.w,borderFill.size);}
  tvx.drawImage(canvas,FRAME.x,FRAME.y);texture.needsUpdate=true;
 }
 function paint(){
  ctx.clearRect(0,0,W,H);
  if(phase==='boot'){
   rect(0,0,W,H,Wn);if(time-loadingAt>.5){print('PROGRAM: CODIGO-FONTE',8,8,K);}
   if(time-loadingAt>1){for(let y=24;y<H;y+=8)if(hash(y)<Math.min(1,(time-loadingAt-1)*1.2))for(let x=0;x<W;x+=8)rect(x,y,8,8,hash(x*3+y)>.5?K:Wn);}
   return;
  }
  if(phase==='title'){
   rect(0,0,W,H,K);for(let i=0;i<30;i++)rect(hash(i)*W,hash(i+40)*100,1,1,i%4?Wn:BW);
   const glow=reduced()||Math.floor(time*3)%2;print('CÓDIGO-FONTE',(W-width('CÓDIGO-FONTE',2))/2,22,glow?BY:Y,2);
   centre(L('UMA HISTÓRIA COM 8 FINAIS','A STORY WITH 8 ENDINGS'),46,BC);
   robot(120,70,{eyes:blink(time)});rect(118,88,20,2,B);
   drawMenu();const hint=[L(' MUDAR','CHANGE'),L('  OK','  OK')],x0=(W-width(hint[0])-width(hint[1])-30)/2;rect(x0,178,5,7,BR);print(hint[0],x0+8,178,Wn);rect(x0+width(hint[0])+22,178,5,7,BC);print(hint[1],x0+width(hint[0])+30,178,Wn);return;
  }
  if(phase==='gallery'){
   rect(0,0,W,H,K);centre(L(`FINAIS DESCOBERTOS ${found.length}/8`,`ENDINGS FOUND ${found.length}/8`),8,BW);
   ENDINGS.forEach((info,i)=>{const x=6+(i%4)*62,y=24+Math.floor(i/4)*72,has=found.includes(info.id),c=has?KIND_COLOR[info.kind]:Wn;
    rect(x,y,58,66,c);rect(x+2,y+2,54,62,K);print(`#${i+1}`,x+5,y+6,c);
    if(has)wrap(L(info.pt,info.en),9).forEach((line,j)=>print(line,x+5,y+20+j*11,BW));else print('???',x+5,y+20,Wn);
    if(has&&info.kind==='true')print('*',x+46,y+6,BY);});
   drawMenu();return;
  }
  if(phase==='ending'){
   const info=ENDINGS[node.ending],age=time-phaseAt,bad=info.kind==='bad';
   rect(0,0,W,H,K);
   if(bad){const amount=reduced()?60:age<.8?2400:220;for(let i=0;i<amount;i++)rect(Math.random()*W,Math.random()*H,1,1,Math.random()<.5?Wn:BW);
    print(L('FIM','END'),(W-width(L('FIM','END'),5))/2,26,BR,5);}
   else{print(L('FINAL','ENDING'),(W-width(L('FINAL','ENDING'),4))/2,24,info.kind==='true'?BY:BG,4);
    if(!reduced())for(let i=0;i<24;i++){const a=i/24*Math.PI*2+age;rect(128+Math.cos(a)*(90+Math.sin(age*2+i)*6),38+Math.sin(a)*22,2,2,i%2?BY:BG);}}
   centre(L(info.pt,info.en),72,BW);
   centre(info.kind==='true'?L('* FINAL VERDADEIRO *','* TRUE ENDING *'):L(`${info.id+1}/8`,`${info.id+1}/8`),86,info.kind==='true'?BY:Wn);
   centre(L(`FINAIS DESCOBERTOS: ${found.length}/8`,`ENDINGS FOUND: ${found.length}/8`),102,BC);
   drawMenu();return;
  }
  drawScene(node.scene,time);drawText();drawMenu();
  if(menu?.kind==='choice'&&timerOn){const w=Math.max(0,248*choiceLeft/CHOICE_SECONDS);rect(4,186,w,3,choiceLeft<3?BR:BY);}
 }

 // Input.
 const KEYS={ArrowUp:-1,ArrowLeft:-1,w:-1,a:-1,ArrowDown:1,ArrowRight:1,s:1,d:1};
 function key(event){
  if(phase==='idle'||phase==='boot'||phase==='leaving'||layer.hidden||event.ctrlKey||event.metaKey||event.altKey||document.querySelector('dialog[open]'))return;
  const k=event.key.length===1?event.key.toLowerCase():event.key;
  if(k==='Enter'||k===' '){event.preventDefault();if(typing())finishTyping();else if(endingAt>=0)ending();else confirm();return;}
  if(KEYS[k]&&menu){event.preventDefault();select((menu.index+KEYS[k]+menu.items.length)%menu.items.length);return;}
  if(/^[1-9]$/.test(k)&&menu&&Number(k)<=menu.items.length){event.preventDefault();select(Number(k)-1,false);confirm();}
 }
 function tap(event){if(event.target.closest('.story-option'))return;if(typing())finishTyping();else if(endingAt>=0)ending();}
 function finishTyping(){shown=typedLength();}
 document.addEventListener('keydown',key);display.addEventListener('pointerdown',tap);

 // The camera leaves the exploration view and zooms in on the computer: the
 // screen and the button box fill the frame, the robot stands beside the desk
 // and turns to the camera when it talks to whoever is on the other side.
 const cameraAt=new T.Vector3(),lookAt=new T.Vector3(CRT.x,1.27*S,CRT.z),fromAt=camera.position.clone(),fromLook=new T.Vector3(),view=new T.Vector3(),point=new T.Vector3();
 camera.getWorldDirection(fromLook);fromLook.multiplyScalar(4).add(fromAt);
 let size={w:1,h:1};
 function frame(w,h){
  size={w,h};const aspect=w/h,wide=aspect>1.2;camera.clearViewOffset();camera.fov=wide?40:56;camera.aspect=aspect;camera.updateProjectionMatrix();
  // Wide screens fit the whole computer; tall ones fit the screen across.
  const half=Math.tan(T.MathUtils.degToRad(camera.fov/2)),distance=Math.max(.6/half,(aspect>=1?.63:.44)/(half*aspect))*S;
  cameraAt.set(0,.2,1).normalize().multiplyScalar(distance).add(lookAt);
  cutSize.width=w;cutSize.height=h;gameView=viewFrom(cameraAt,lookAt,camera.fov);if(cut?.kind==='intro')cut.keys.at(-1)[1]=gameView;
  place();
 }
 function place(){
  if(cut){if(cut.keys.at(-1)[1])applyTrack(camera,cut.keys,cut.time,cutSize);return;}
  const t=reduced()?1:T.MathUtils.smoothstep(zoom,0,1);
  camera.position.lerpVectors(fromAt,cameraAt,t);view.lerpVectors(fromLook,lookAt,t);
  if(time<shakeUntil){camera.position.x+=(Math.random()-.5)*.03*S;camera.position.y+=(Math.random()-.5)*.03*S;}
  camera.lookAt(view);camera.updateMatrixWorld(true);
 }
 // The transparent buttons follow their 3D places on screen.
 function project(x,y,z){point.set(x,y,z).project(camera);return [(point.x+1)/2*size.w,(1-point.y)/2*size.h];}
 function overlay(){
  const [x0,y0]=project(CRT.x-CRT.width/2,CRT.y+CRT.height/2,CRT.z),[x1,y1]=project(CRT.x+CRT.width/2,CRT.y-CRT.height/2,CRT.z);
  // The canvas sits inside the border, as on the texture.
  const sx=(x1-x0)/FRAME.w,sy=(y1-y0)/FRAME.h;
  Object.assign(display.style,{left:`${x0+FRAME.x*sx}px`,top:`${y0+FRAME.y*sy}px`,width:`${W*sx}px`,height:`${H*sy}px`});
  const spots=[PADS.red,PADS.blue].map(x=>{const [cx,cy]=project(x,PADS.y,PADS.z),[ex]=project(x+PADS.radius,PADS.y,PADS.z),r=Math.max(22,(ex-cx)*1.25);return {left:`${cx-r}px`,top:`${cy-r}px`,width:`${r*2}px`,height:`${r*2}px`};});
  [...choices.children].forEach((button,i)=>Object.assign(button.style,spots[i]||{}));padButtons.forEach((button,i)=>Object.assign(button.style,spots[i]));
  keys.hidden=menu?.kind==='choice';
 }

 // ---- cutscenes: one shot from the visitor's view into the computer and out ----
 // In: the robot walks to the desk, presses the red button and the camera
 // dives over its shoulder into the screen as the program boots. Out: the
 // picture collapses into a line and a dot, as old tubes did, and the camera
 // pulls back while the robot turns round. The scene owns the way home.
 const drive={speed:0},cutSize={width:1,height:1},toScreen=new T.Vector3(CRT.x-STAND.x,0,CRT.z-STAND.z).normalize(),across=new T.Vector3(-toScreen.z,0,toScreen.x);
 let gameView=null,cut=null,startQueued=false;
 function shoulderShot(back,up,side){const position=STAND.clone().addScaledVector(toScreen,-back).addScaledVector(across,side);position.y=up;return viewFrom(position,new T.Vector3(CRT.x,1.15*S,CRT.z),50);}
 if(entry&&!reduced()){
  cut={kind:'intro',time:0,duration:3,from:new T.Vector3(entry.robot.x,0,entry.robot.z),yaw:entry.robot.yaw,pressed:false,
   keys:[[0,{...entry.view}],[1.2,shoulderShot(3.1,4,-2.1)],[1.65,shoulderShot(2.7,3.8,-1.8)],[3,null]]};
  layer.dataset.cutscene='true';
 }
 function playIntro(dt){
  const c=cut;if(!c.keys.at(-1)[1])return;const t=c.time+=dt;
  if(t<1.2){drive.speed=glide(rig,c.from,STAND,beat(t,0,1.2),{startYaw:c.yaw,endYaw:DESK_YAW,duration:1.2});yaw=rig.root.rotation.y;}
  else{drive.speed=0;rig.root.position.x=STAND.x;rig.root.position.z=STAND.z;}
  rig.root.position.y+=LIFT*smooth(beat(t,.55,1.25));
  if(t>=1.15&&t<1.75)rig.setArms('right',{spot:new T.Vector3(.2,-.2,1),shape:.2,aim:'out',reach:1.15+.95*smooth(beat(t,1.15,1.45))});
  if(!c.pressed&&t>=1.45){c.pressed=true;pressed[0]=.22;sound('click');if(startQueued){startQueued=false;boot();}}
  if(c.pressed&&t>=1.75&&t-dt<1.75)rig.gesture('sides');
  if(t>=c.duration){cut=null;zoom=1;drive.speed=0;delete layer.dataset.cutscene;if(startQueued){startQueued=false;boot();}}
 }
 function leave(){
  if(reduced()||phase==='idle')return 0;
  clearMenu();setPhase('leaving');live.textContent='';
  const end=shoulderShot(4.4,3.2,-1.2);cut={kind:'outro',time:0,duration:1.8,turnTo:Math.atan2(end.position.x-STAND.x,end.position.z-STAND.z),keys:[[0,snapshot(camera)],[.35,snapshot(camera)],[1.7,end]]};
  sound('out');return cut.duration;
 }
 function powerOff(t){
  const w=FRAME.w,h=FRAME.h,squash=smooth(beat(t,0,.28)),thin=smooth(beat(t,.28,.5)),fade=1-smooth(beat(t,.5,.85));
  tvx.fillStyle='#000';tvx.fillRect(0,0,w,h);
  if(fade>0){const bh=Math.max(1.5,h*(1-squash)),bw=Math.max(2,w*(1-thin*.985));tvx.globalAlpha=fade;tvx.fillStyle='#eaf7ff';tvx.fillRect((w-bw)/2,(h-bh)/2,bw,bh);tvx.globalAlpha=1;}
  texture.needsUpdate=true;
 }
 function playOutro(dt){
  const c=cut,t=c.time+=dt;
  rig.root.position.x=STAND.x;rig.root.position.z=STAND.z;rig.root.position.y+=LIFT*(1-smooth(beat(t,.7,1.7)));
  const turn=smooth(beat(t,.55,1.4));rig.root.rotation.y=yaw+Math.atan2(Math.sin(c.turnTo-yaw),Math.cos(c.turnTo-yaw))*turn;
  if(t>=1.1&&t-dt<1.1)rig.face.mood('happy',1.2);
  powerOff(t);place();
 }
 function update(dt){
  dt=Math.min(dt,.1);time+=dt;
  if(cut?.kind==='outro'){playOutro(dt);return;}
  rig.root.position.x=STAND.x;rig.root.position.z=STAND.z;if(!cut)rig.root.position.y+=LIFT;
  const faceCamera=phase==='node'&&node.look,target=faceCamera?Math.atan2(cameraAt.x-STAND.x,cameraAt.z-STAND.z):DESK_YAW;
  yaw+=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw))*Math.min(1,dt*4);rig.root.rotation.y=yaw;
  if(phase==='boot'){
   const age=time-loadingAt;
   if(age<1.6&&!reduced()){const a=PALETTE[Math.floor(age*8)%2?BC:BR],b=PALETTE[Math.floor(age*8)%2?BY:B],o=Math.floor(Math.random()*12);setBorder(0,{a,b,o,size:6});}
   if(age>(reduced()?.4:2.4))title();
  }else if(phase==='node'){
   const total=typedLength();
   if(shown<total){const before=Math.floor(shown);shown=Math.min(total,shown+dt*TYPE_RATE);const now=Math.floor(shown);if(now>before&&now-beeped>=2){beeped=now;sound('beep',{pitch:.9+Math.random()*.2});}}
   if(shown>=total&&!done){done=true;typed();}
   if(endingAt>=0&&time>=endingAt)ending();
   if(menu?.kind==='choice'&&timerOn){choiceLeft-=dt;if(choiceLeft<=0){choiceLeft=0;confirm();}}
   const goal=node.walk??128,step=40*dt;bot.dir=Math.abs(goal-bot.x)<1?0:Math.sign(goal-bot.x);bot.x+=T.MathUtils.clamp(goal-bot.x,-step,step);
   if(node.scene==='glitch'&&!reduced())setBorder(Math.floor(time*10)%7+1);
  }
  if(cut?.kind==='intro')playIntro(dt);
  zoom=Math.min(1,zoom+dt/1.3);place();overlay();
  pressed=pressed.map((left,i)=>{const pad=pads[i];if(pad){pad.position.y=pad.userData.rest-(left>0?.035:0);pad.material.emissiveIntensity=(menu?.kind==='choice'&&menu.index===i)||left>0?2.4:1.2;}return Math.max(0,left-dt);});
  draw();
 }
 function start(){if(phase!=='idle')return;if(cut?.kind==='intro'&&!cut.pressed){startQueued=true;return;}boot();}
 function boot(){if(phase!=='idle')return;loadingAt=time;setPhase('boot');sound('loading');setBorder(K);rig.face.mood('wide',2);draw();}
 function dispose(){
  document.removeEventListener('keydown',key);screen.remove();patterns.clear();rig.face.reset?.();
  if(crt)crt.material.map=idle;texture.dispose();pads.forEach(pad=>{if(pad)pad.position.y=pad.userData.rest;});
  camera.clearViewOffset();camera.updateProjectionMatrix();phase='idle';delete layer.dataset.cutscene;
 }
 return {start,update,frame,dispose,finish(){},leave,drive,get intro(){return cut?.kind==='intro'?cut.duration-cut.time:0;},get phase(){return phase;},get stats(){return {found:[...found],node:nodeId};},
  qa:{get phase(){return phase;},get node(){return nodeId;},get menu(){return menu?menu.items.map(item=>item.label):[];},get index(){return menu?.index??-1;},
   get found(){return [...found];},get typing(){return typing();},get timer(){return timerOn;},get timeLeft(){return choiceLeft;},
   skip(){if(phase==='boot')title();else if(typing())finishTyping();else if(endingAt>=0)ending();},go,choose(i){if(!menu)return false;select(i,false);confirm();return true;}}};
}
