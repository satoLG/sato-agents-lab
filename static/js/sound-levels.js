// The visitor's three volumes: everything, effects (the page's own sounds and
// what happens in the scenes) and ambience (what a place sounds like by
// itself). Kept in this browser only.
const STORE='sato-sound-levels';
export const LEVELS=['all','effects','ambient'];
export const DEFAULTS={all:1,effects:.7,ambient:.7};
export function readLevels(){
 let saved={};try{saved=JSON.parse(localStorage.getItem(STORE))||{};}catch{}
 return Object.fromEntries(LEVELS.map(kind=>{const {v,on}=saved[kind]||{};return [kind,{v:Number.isFinite(v)?Math.min(1,Math.max(0,v)):DEFAULTS[kind],on:on!==false}];}));
}
export function writeLevels(levels){try{localStorage.setItem(STORE,JSON.stringify(levels));}catch{/* private window: holds for this visit */}}
// A slider moves in steps the ear takes as even. At the default place the
// gain is 1; effects and ambience still have room above it.
export const gainOf=(kind,{v,on})=>on?(v/DEFAULTS[kind])**2:0;
