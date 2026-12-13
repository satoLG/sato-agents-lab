// Balloon text may carry inline images as [[img:name]] tokens, or
// [[img:name big]] for a swaying image the size of the robot on its own line.
// Only names in this registry render, so text from the model or a visitor can
// never point a balloon at an arbitrary URL; unknown tokens are dropped.
export const INLINE_IMAGES={
 'sato-head':{src:'/static/images/sato-head.webp',alt:'Léo Sato',width:320,height:320},
};
const TOKEN=/\[\[img:([a-z0-9-]+)( big)?\]\]/g;
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

export const hasInlineMedia=text=>typeof text==='string'&&text.includes('[[img:');
// Visible characters and images, one unit each, so typing and fitting can cut
// between any two of them without splitting a token.
export function inlineUnits(text){
 const units=[];let last=0;
 for(const match of text.matchAll(TOKEN)){units.push(...Array.from(text.slice(last,match.index)));if(INLINE_IMAGES[match[1]])units.push({image:match[1],big:!!match[2]});last=match.index+match[0].length;}
 units.push(...Array.from(text.slice(last)));return units;
}
export const joinUnits=units=>units.map(unit=>typeof unit==='string'?unit:`[[img:${unit.image}${unit.big?' big':''}]]`).join('');
export const hasBigMedia=text=>hasInlineMedia(text)&&inlineUnits(text).some(unit=>typeof unit!=='string'&&unit.big);
// What the balloon reads as text: copy, comparisons, screen readers via alt.
export const plainText=text=>hasInlineMedia(text)?text.replace(TOKEN,''):text;

const POP=[{opacity:0,transform:'scale(.2) rotate(-14deg)'},{opacity:1,transform:'scale(1.18) rotate(5deg)',offset:.6},{opacity:1,transform:'scale(1) rotate(0)'}];
// Big images sway like a head bobbing to music. It runs on the individual
// rotate/translate properties, so it composes with the pop's transform.
const SWAY=[{rotate:'-9deg',translate:'0 0'},{rotate:'0deg',translate:'0 -4%'},{rotate:'9deg',translate:'0 0'}];
export function inlineImage(name,{pop=false,big=false}={}){
 const info=INLINE_IMAGES[name],img=document.createElement('img');
 img.className=big?'inline-media big':'inline-media';img.src=info.src;img.alt=info.alt;img.width=info.width;img.height=info.height;img.decoding='async';img.draggable=false;img.dataset.media=name;
 // Element.animate keeps running when the typewriter moves the node, unlike a CSS animation.
 if(pop&&!reduced())img.animate(POP,{duration:big?680:560,easing:'cubic-bezier(.22,.7,.3,1)'});
 if(big&&!reduced())img.animate(SWAY,{duration:1300,iterations:Infinity,direction:'alternate',easing:'ease-in-out'});
 return img;
}
// Renders text with its images. Images already in el are reused in order, so a
// re-render (end of typing) never restarts their pop or flashes a reload.
export function renderInline(el,text){
 if(!hasInlineMedia(text)){el.textContent=text;return;}
 const reuse=[...el.querySelectorAll('img.inline-media')],nodes=[];let run='';
 for(const unit of inlineUnits(text)){
  if(typeof unit==='string'){run+=unit;continue;}
  if(run){nodes.push(document.createTextNode(run));run='';}
  const index=reuse.findIndex(img=>img.dataset.media===unit.image&&img.classList.contains('big')===unit.big);
  nodes.push(index<0?inlineImage(unit.image,{big:unit.big}):reuse.splice(index,1)[0]);
 }
 if(run)nodes.push(document.createTextNode(run));
 el.replaceChildren(...nodes);
}
// Shrinks the balloon's images away, then removes them.
export async function dismissInline(el){
 const images=[...el.querySelectorAll('img.inline-media')];
 await Promise.all(images.map(img=>reduced()?null:img.animate([{opacity:1,transform:'scale(1)'},{opacity:1,transform:'scale(1.12)',offset:.25},{opacity:0,transform:'scale(0) rotate(12deg)'}],{duration:380,easing:'cubic-bezier(.5,0,.75,0)',fill:'forwards'}).finished.catch(()=>{})));
 for(const img of images)img.remove();
}
