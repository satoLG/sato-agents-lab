import {animateValue} from '../vendor/motion.module.js';

// Pitch black over the scene and its buttons (ADR 0061), for the crossing: the
// place is changed while it is at 1. It catches the taps while it is there.
export function createSceneDark(home){
 const sheet=document.createElement('div');sheet.className='scene-dark';sheet.setAttribute('aria-hidden','true');sheet.hidden=true;home.append(sheet);let value=0,running=null;
 const paint=next=>{value=Math.max(0,Math.min(1,next));sheet.hidden=value===0;sheet.style.opacity=String(value);};
 const halt=()=>{const old=running;running=null;old?.stop();};
 return {
  get value(){return value;},
  set(next){halt();paint(next);},
  // Resolves when it gets there, or when another order takes its place.
  to(next,seconds=.8){halt();if(seconds<=0||value===next){paint(next);return Promise.resolve();}return new Promise(done=>{running=animateValue({keyframes:[value,next],duration:seconds*1000,ease:'easeInOut',onUpdate:paint,onComplete(){running=null;paint(next);done();},onStop:done});});},
  dispose(){halt();sheet.remove();},
 };
}
