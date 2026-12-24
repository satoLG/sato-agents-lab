import {DEFAULTS,LEVELS} from './sound-levels.js';

// The sound rows of the settings: a button that silences and a slider each.
const NAMES={all:['Silenciar som','Ativar som'],effects:['Silenciar efeitos','Ativar efeitos'],ambient:['Silenciar ambiente','Ativar ambiente']};
export function createSoundSettings(root,audio,t){
 const rows=LEVELS.map(kind=>{const row=root.querySelector(`[data-level="${kind}"]`);return {kind,row,button:row.querySelector('button'),slider:row.querySelector('input')};});
 // The first one also waits for the browser to let the page make sound.
 const audible=kind=>{const {v,on}=audio.levels[kind];return on&&v>0&&(kind!=='all'||audio.active);};
 function sync(){
  for(const {kind,row,button,slider} of rows){
   const on=audible(kind),value=Math.round(audio.levels[kind].v*100);button.setAttribute('aria-pressed',String(on));button.setAttribute('aria-label',t(NAMES[kind][on?0:1]));
   if(+slider.value!==value)slider.value=value;slider.style.setProperty('--level',`${value}%`);row.dataset.off=String(!on);
  }
 }
 for(const {kind,button,slider} of rows){
  button.addEventListener('click',()=>{const on=!audible(kind);audio.setLevel(kind,{on,v:audio.levels[kind].v||DEFAULTS[kind]});sync();});
  slider.addEventListener('input',()=>{const v=slider.value/100;audio.setLevel(kind,{v,on:true});sync();});
  // Let go of the slider: a taste of the new volume.
  if(kind!=='ambient')slider.addEventListener('change',()=>audio.ui('pop'));
 }
 sync();return {sync};
}
