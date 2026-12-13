import Typewriter from '../vendor/typewriter.module.js';
import {hasInlineMedia,inlineUnits,inlineImage,renderInline,plainText} from './chat-media.js';

// The official library owns timing. Its text-node callback keeps model output
// literal, including HTML, backticks, emoji and Typed-style pause sequences.
// [[img:name]] tokens type as one step each and pop the image in.
export function createChatTypewriter(audio,onLayout=()=>{}){
 const active=new Map(),shown=new WeakMap(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function finish(body){const entry=active.get(body);if(!entry)return;entry.writer.stop();renderInline(body,entry.text);delete body.dataset.typing;active.delete(body);if(!active.size)audio.stopTyping();entry.onFinish?.();onLayout();}
 function set(body,text,{animate=false,onFinish}={}){
  if(active.get(body)?.text===text)return;
  if(!active.has(body)&&body.textContent===plainText(text)&&(!hasInlineMedia(text)||shown.get(body)===text)){onFinish?.();return;}
  finish(body);shown.set(body,text);if(!animate||reduced.matches||document.hidden||!text){renderInline(body,text);onFinish?.();return;}
  const chars=inlineUnits(text);let index=0;
  body.replaceChildren();body.dataset.typing='true';
  const writer=new Typewriter(body,{delay:10,loop:false,cursor:'',skipAddStyles:true,
   onCreateTextNode:()=>{onLayout();const unit=chars[index++]??'';return typeof unit==='string'?document.createTextNode(unit):inlineImage(unit.image,{pop:true,big:unit.big});}});
  active.set(body,{writer,text,onFinish});audio.startTyping();
  writer.typeString('x'.repeat(chars.length)).callFunction(()=>finish(body)).start();
 }
 const visibility=()=>{if(document.hidden)for(const body of [...active.keys()])finish(body);};
 const motion=()=>{if(reduced.matches)for(const body of [...active.keys()])finish(body);};
 document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',motion);
 return {set,finish,finishAll(){for(const body of [...active.keys()])finish(body);},dispose(){this.finishAll();document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',motion);}};
}
