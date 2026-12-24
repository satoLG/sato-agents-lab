// Long work that must not hold the page: written as a generator that yields
// wherever it may be put down. `whole` runs it in one go (tests, tools);
// `inSlices` hands the page back every few milliseconds.
export function whole(work){for(;;){const step=work.next();if(step.done)return step.value;}}
export const pause=()=>new Promise(done=>setTimeout(done));
export async function inSlices(work,budget=6){
 for(let start=performance.now();;){
  const step=work.next();if(step.done)return step.value;
  if(performance.now()-start>budget){await pause();start=performance.now();}
 }
}
