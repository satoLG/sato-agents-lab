import {hasInlineMedia,hasBigMedia,inlineUnits,joinUnits,renderInline} from './chat-media.js';
// Measure the real wrapping before animating: clipped letters must never type.
export function fitChatPreview(body,text){
 // A big image lifts the line clamp (CSS), so its short text is shown whole.
 if(hasBigMedia(text))return text;
 const width=body.clientWidth,style=getComputedStyle(body);
 const lines=parseInt(style.webkitLineClamp),lineHeight=parseFloat(style.lineHeight);
 if(!width||!lines||!lineHeight)return text;
 const height=Math.min(lines*lineHeight,parseFloat(style.maxHeight)||Infinity);
 const probe=body.cloneNode(false);probe.removeAttribute('id');probe.removeAttribute('tabindex');probe.removeAttribute('data-typing');probe.setAttribute('aria-hidden','true');
 Object.assign(probe.style,{position:'fixed',left:'-10000px',top:'0',visibility:'hidden',pointerEvents:'none',display:'block',width:`${width}px`,height:'auto',minHeight:'0',maxHeight:'none',webkitLineClamp:'unset',margin:'0',transform:'none'});
 body.parentElement.append(probe);
 // Layout height ignores the bubble's pop-in scale, which a client rect would include.
 // Inline images carry width/height, so they take their room before loading.
 const fits=value=>{renderInline(probe,value);return probe.offsetHeight<=height+.5;};
 try{
  if(fits(text))return text;
  const chars=hasInlineMedia(text)?inlineUnits(text):Array.from(text);let low=0,high=chars.length;
  while(low<high){const middle=Math.ceil((low+high)/2);if(fits(joinUnits(chars.slice(0,middle)).trimEnd()+'…'))low=middle;else high=middle-1;}
  return joinUnits(chars.slice(0,low)).trimEnd()+'…';
 }finally{probe.remove();}
}
