import {MIMIC_PRESETS,MIMIC_LIBRARY} from './mimic-contract.js';
export {validMimicPlan} from './mimic-contract.js';
export const RABBIT_MIMIC=MIMIC_PRESETS.rabbit;
const normalize=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const aliases=new Map(Object.entries(MIMIC_LIBRARY).flatMap(([id,entry])=>entry.aliases.map(alias=>[normalize(alias),id])));
// Replies follow the page language; Portuguese stays the default.
const REPLIES={pt:{empty:'Me diga o que você quer que eu imite. Que tal um coelho?',preset:label=>`Vou representar ${label} com meu visor e meus braços.`},en:{empty:'Tell me what you want me to imitate. How about a rabbit?',preset:label=>`I'll act out ${label} with my visor and my arms.`}};
export function planMimic(text,{lang='pt'}={}){
 const reply=REPLIES[lang]||REPLIES.pt;
 const value=normalize(text),command=value.match(/^\/mimic(?:\s+(.*))?$/),natural=value.match(/^(?:sato(?: agent)?[,!]?\s+)?(?:(?:por favor|voce pode|voce consegue|pode|consegue)\s+)?(?:imite|imita|imitar|finja ser|finja que e|aja como|faca uma imitacao de)\s+(.+?)[?!.]*$/)||value.match(/^(?:sato(?: agent)?[,!]?\s+)?(?:(?:please|can you|could you)\s+)?(?:imitate|act like|pretend to be|do an impression of|impersonate)\s+(.+?)(?:\s+please)?[?!.]*$/);
 if(!command&&!natural)return null;
 const target=(command?command[1]:natural[1])?.replace(/^(?:um|uma|o|a|an|the)\s+/,'').replace(/[?!.]+$/,'').replace(/\s+(?:por favor|pra mim|para mim)$/,'').trim();
 if(['parar','pare','cancelar','stop'].includes(target))return {stop:true};
 if(!target)return {ok:false,answer:reply.empty};
 const id=aliases.get(target),preset=MIMIC_PRESETS[id];
 if(preset)return {ok:true,plan:structuredClone(preset),answer:reply.preset(lang==='en'&&MIMIC_LIBRARY[id]?.label_en||preset.label)};
 return {needsPlanning:true,target};
}
