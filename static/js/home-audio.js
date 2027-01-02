import {press as buttonPress, release as buttonRelease, preload as preloadButtons, setVolume as buttonVolume} from './button-sounds.js';
import {gainOf,readLevels,writeLevels} from './sound-levels.js';

// Cliques de botão usam as gravações de button-sounds (press/release); o resto segue sintetizado.
const BUTTON_SOUNDS={tap:'hi75-soft',click:'hi75-soft',thunk:'hi75-medium',toggle:'hi75-knob'};

// Short synthesized robot syllables keep the entry scene self-contained.
const MUFFLED=620;
// Autoplay is attempted once, then retried on a gesture if the browser blocks it.
export function createCompanionAudio(onState){
 const levels=readLevels();let context,enabled=levels.all.on,pending=null,sequence=0,scenario='black',revision=0,disposed=false;
 const buffers=new Map(),loops=new Map(),requests=new AbortController();
 // Everything goes through one of two buses, effects or ambience, and both
 // through the master (sound-levels.js, the settings' sliders).
 let buses=null,lid=null,sunk=false;
 function mix(){
  if(!buses){const [all,effects,ambient]=[0,0,0].map(()=>context.createGain());effects.connect(all);ambient.connect(all);lid=context.createBiquadFilter();lid.type='lowpass';lid.Q.value=.3;lid.frequency.value=sunk?MUFFLED:20000;all.connect(lid).connect(context.destination);buses={all,effects,ambient};for(const kind in buses)buses[kind].gain.value=gainOf(kind,levels[kind]);}
  return buses;
 }
 // The sounds of under the sea reach a camera that is down there unmuffled, by
 // two buses of their own, as loud as the settings say.
 let deep=null;const deepGain=kind=>gainOf('all',levels.all)*gainOf(kind,levels[kind]);
 function waterMix(){
  if(!deep){const [deepFx,deepAmb]=[0,0].map(()=>context.createGain());deepFx.gain.value=deepGain('effects');deepAmb.gain.value=deepGain('ambient');deepFx.connect(context.destination);deepAmb.connect(context.destination);deep={deepFx,deepAmb};}
  return {effects:mix().effects,...deep};
 }
 // With the camera under the sea everything reaches it through the water.
 function muffle(under){if(under===sunk)return;sunk=under;lid?.frequency.setTargetAtTime(under?MUFFLED:20000,context.currentTime,under?.05:.09);}
 function tune(){buttonVolume(gainOf('all',levels.all)*gainOf('effects',levels.effects));if(buses)for(const kind in buses)buses[kind].gain.setTargetAtTime(gainOf(kind,levels[kind]),context.currentTime,.04);if(deep){deep.deepFx.gain.setTargetAtTime(deepGain('effects'),context.currentTime,.04);deep.deepAmb.gain.setTargetAtTime(deepGain('ambient'),context.currentTime,.04);}}
 const quiet=()=>!gainOf('ambient',levels.ambient);
 let typingVoice;
 function stopTyping(){if(!typingVoice)return;try{typingVoice.source.stop();}catch{}typingVoice=null;}
 function startTyping(){
  if(typingVoice||!enabled||!context||context.state!=='running'||document.hidden||disposed)return;
  // A short texture of keyboard clicks loops for the visible preview only.
  const buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate),data=buffer.getChannelData(0);
  let seed=17;for(let click=0;click<18;click++){const at=Math.floor((click*.109+.008*(click%3))*context.sampleRate);for(let n=0;n<context.sampleRate*.026&&at+n<data.length;n++){seed=(seed*16807)%2147483647;data[at+n]=(seed/2147483647*2-1)*Math.exp(-n/(context.sampleRate*.004));}}
  const source=context.createBufferSource(),gain=context.createGain(),filter=context.createBiquadFilter();source.buffer=buffer;source.loop=true;filter.type='lowpass';filter.frequency.value=3200;gain.gain.value=.055;source.connect(filter).connect(gain).connect(mix().effects);typingVoice={source,gain,filter};source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};source.start();
 }
 function stopAmbient(){for(const voice of loops.values())try{voice.source.stop();}catch{}loops.clear();stopPlace();}
 // One decoded sound, fetched once.
 function sound(key,path){
  if(!buffers.has(key))buffers.set(key,(async()=>{const response=await fetch(new URL(path,import.meta.url),{signal:requests.signal});if(!response.ok)throw new Error('Ambient audio unavailable');return context.decodeAudioData(await response.arrayBuffer());})().catch(()=>{buffers.delete(key);return null;}));
  return buffers.get(key);
 }
 // The forest and the house by the sea have a mixer of their own
 // (scenic-sound.js), loaded with the scenario; `hear` tells it, some twenty
 // times a second, where the robot is.
 const SCENIC={
  forest:async()=>{const {createForestSound}=await import('./forest-sound.js');return {create:createForestSound,file:name=>`forest/${name}`};},
  room:async()=>{const {createSeasideSound,seasideFile}=await import('./seaside-sound.js');return {create:createSeasideSound,file:seasideFile};},
 };
 // The robot in the water and in the plants (water-sound.js) comes with them.
 // So do the things it throws, the child, the tunnel and what is beyond it
 // (thing-sound.js).
 let water=null,things=null,place=null,placeKind=null,placeTurn=0,heardFor=0;const cues=[];
 function stopPlace(){placeTurn++;place?.stop();water?.stop();things?.stop();things=water=place=placeKind=null;}
 async function startPlace(kind){
  if(placeKind===kind)return;stopPlace();placeKind=kind;const turn=placeTurn;
  try{
   const [{create,file},{createWaterSound},{createThingSound,thingFile}]=await Promise.all([SCENIC[kind](),import('./water-sound.js'),import('./thing-sound.js')]);
   if(turn!==placeTurn)return;if(scenario!==kind||!enabled||disposed||document.hidden||context.state!=='running'){placeKind=null;return;}
   place=create(context,mix(),name=>sound(`scenic-${file(name)}`,`../audio/${file(name)}.mp3`));
   water=createWaterSound(context,waterMix(),name=>sound(`scenic-water/${name}`,`../audio/water/${name}.mp3`));
   things=createThingSound(context,mix(),name=>sound(`scenic-${thingFile(name)}`,`../audio/${thingFile(name)}.mp3`));
  }catch(error){if(turn===placeTurn)placeKind=null;throw error;}
 }
 function hear(pose,dt){
  muffle(!!pose.under);
  water?.hear({...pose,quiet:quiet()},dt);things?.hear({...pose,quiet:quiet()},dt);
  // Beyond the tunnel's doors the house and its sea are out of earshot.
  const away=!!pose.area;
  heardFor+=dt;if(!place){cues.length=0;return;}if(pose.cues?.length)cues.push(...pose.cues);
  if(heardFor<.05)return;place.hear({...pose,waded:!!water?.ready,leaves:water?.brushed?0:pose.leaves,cues:cues.splice(0),close:pose.close&&!away,quiet:quiet()||away},heardFor);heardFor=0;
 }
 async function ambient(){
  const current=++revision,kind=scenario==='lab'&&!quiet()?'hum':null;
  for(const [key,voice]of loops)if(key!==kind){voice.gain.gain.setTargetAtTime(0,context.currentTime,.18);voice.source.stop(context.currentTime+.8);loops.delete(key);}
  if(placeKind&&placeKind!==scenario)stopPlace();if(!SCENIC[scenario])for(const key of buffers.keys())if(key.startsWith('scenic-'))buffers.delete(key);
  if(!enabled||!context||context.state!=='running'||document.hidden||disposed)return;
  if(SCENIC[scenario]){startPlace(scenario).catch(()=>{});return;}
  if(!kind)return;
  const buffer=await sound(kind,'../audio/amb_machinery_factory_lp_01.ogg');if(!buffer||current!==revision||!enabled||disposed||document.hidden||context.state!=='running')return;
  if(!loops.has(kind)){
   const source=context.createBufferSource(),gain=context.createGain(),filter=context.createBiquadFilter();source.buffer=buffer;source.loop=true;gain.gain.value=0;filter.type='lowpass';filter.frequency.value=20000;filter.Q.value=.4;source.connect(filter).connect(gain).connect(mix().ambient);
   const voice={source,gain,filter};loops.set(kind,voice);source.onended=()=>{source.disconnect();gain.disconnect();filter.disconnect();if(loops.get(kind)===voice)loops.delete(kind);};source.start();
  }
  loops.get(kind).gain.gain.setTargetAtTime(.028,context.currentTime,.35);
 }
 // Crunchy UI foley: short pitched blips for body, and noise transients pushed
 // through a stepped waveshaper for the bit-crushed "crunch" on top.
 let uiOut,crunchIn,noise,pendingUi=null;const uiRecent=new Map();
 function uiGraph(){
  if(uiOut)return;
  const length=Math.floor(context.sampleRate*.4);noise=context.createBuffer(1,length,context.sampleRate);const data=noise.getChannelData(0);let seed=91;for(let i=0;i<length;i++){seed=(seed*16807)%2147483647;data[i]=seed/1073741823.5-1;}
  const shaper=context.createWaveShaper(),curve=new Float32Array(2048);for(let i=0;i<curve.length;i++){const x=i/(curve.length-1)*2-1;curve[i]=Math.round(Math.tanh(x*2.4)*6)/6;}shaper.curve=curve;shaper.oversample='none';
  const crunchGain=context.createGain(),soft=context.createBiquadFilter();crunchGain.gain.value=.45;soft.type='lowpass';soft.frequency.value=7600;
  uiOut=context.createGain();uiOut.gain.value=.1;crunchIn=context.createGain();crunchIn.gain.value=1;
  crunchIn.connect(shaper).connect(soft).connect(crunchGain).connect(uiOut);uiOut.connect(mix().effects);
 }
 function blip(at,from,to,length,level,type='sine',crunchy=false){
  const tone=context.createOscillator(),volume=context.createGain();tone.type=type;tone.frequency.setValueAtTime(from,at);tone.frequency.exponentialRampToValueAtTime(to,at+length*.85);
  volume.gain.setValueAtTime(0,at);volume.gain.linearRampToValueAtTime(level,at+.004);volume.gain.exponentialRampToValueAtTime(.0001,at+length);
  tone.connect(volume).connect(crunchy?crunchIn:uiOut);tone.onended=()=>{tone.disconnect();volume.disconnect();};tone.start(at);tone.stop(at+length+.01);
 }
 function grit(at,length,type,frequency,q,level){
  const source=context.createBufferSource(),filter=context.createBiquadFilter(),volume=context.createGain();source.buffer=noise;filter.type=type;filter.frequency.value=frequency;filter.Q.value=q;
  volume.gain.setValueAtTime(level,at);volume.gain.exponentialRampToValueAtTime(.0001,at+length);
  source.connect(filter).connect(volume).connect(crunchIn);source.onended=()=>{source.disconnect();filter.disconnect();volume.disconnect();};source.start(at,Math.random()*.3);source.stop(at+length+.01);
 }
 // One onset per sound so a tick always reads as one item. Clicks are graded:
 // tap (copy, back, close) < click (toggles) < thunk (send, open, new chat).
 const recipes={
  pop(at,p){blip(at,380*p,920*p,.09,.9);grit(at,.028,'bandpass',3300*p,1.3,2.4);},
  message(at,p){blip(at,300*p,760*p,.11,.95);blip(at,600*p,1240*p,.07,.35);grit(at,.034,'bandpass',2900*p,1.2,2.8);},
  send(at,p){blip(at,280*p,1100*p,.14,.8);grit(at,.06,'highpass',3600,.7,1.6);grit(at,.03,'bandpass',3600*p,1.4,2.2);},
  out(at,p){blip(at,760*p,240*p,.11,.55,'triangle');grit(at+.02,.06,'lowpass',2200*p,.8,2.6);},
  tap(at,p){grit(at,.009,'bandpass',4600*p,2.2,1.6);blip(at,1500*p,1150*p,.028,.18);},
  click(at,p){grit(at,.02,'bandpass',2300*p,.9,3.2);blip(at,210*p,110*p,.035,.6,'square',true);},
  thunk(at,p){grit(at,.034,'bandpass',1700*p,.8,4.2);blip(at,170*p,70*p,.07,.85,'square',true);blip(at,480*p,820*p,.08,.55);},
  toggle(at,p){grit(at,.018,'bandpass',2800*p,1,2.8);blip(at+.01,700*p,1050*p,.06,.55);},
  // Scenario rift: a stutter of crushed tones under a rising sweep, a falling
  // zap with a noise whoosh on the way in, and a soft thud with a chime after.
  portalOpen(at,p){[220,880,330,1320,440,1760].forEach((f,i)=>blip(at+i*.045,f*p,f*p*(i%2?1.6:.55),.04,.5,'square',true));blip(at+.08,110*p,640*p,.5,.5,'sawtooth',true);grit(at,.3,'bandpass',2600,.8,1.4);},
  portalEnter(at,p){grit(at,.5,'bandpass',900,.6,2.4);grit(at+.1,.35,'highpass',3200,.7,1.2);blip(at,1400*p,90*p,.42,.55,'sawtooth',true);},
  portalArrive(at,p){blip(at,170*p,48*p,.24,.95);[1568,1175,1976].forEach((f,i)=>blip(at+.03+i*.04,f*p,f*p*.8,.035,.35,'square',true));blip(at+.1,660*p,1320*p,.2,.5);},
  // Forest archery: creak of the draw, twang and whoosh, wooden thwack and a
  // chime on the gold, a soft thud in the grass, a pop as a target rises.
  draw(at,p){grit(at,.22,'bandpass',420*p,4,1.2);blip(at,140*p,180*p,.2,.25,'triangle');},
  release(at,p){blip(at,330*p,120*p,.12,.7,'triangle');grit(at,.16,'highpass',2400,.6,1.4);},
  hit(at,p){grit(at,.05,'bandpass',900*p,1.2,4);blip(at,260*p,140*p,.08,.8,'square',true);},
  bullseye(at,p){grit(at,.05,'bandpass',900*p,1.2,4);blip(at,260*p,140*p,.08,.8,'square',true);[1047,1319,1568].forEach((f,i)=>blip(at+.05+i*.06,f*p,f*p,.12,.45));},
  miss(at,p){grit(at,.08,'lowpass',500*p,.7,2.2);},
  targetUp(at,p){blip(at,300*p,620*p,.07,.35);},
  start(at,p){blip(at,520*p,1040*p,.16,.6,'square',true);},
  // Lab combat: blade whoosh, a bright slash on contact, the enemy's heavy
  // punch, the dash zip, a crunch and fizz when a robot drops, a charging
  // whine before a punch, the thud of one landing, and the wave alarm.
  swing(at,p){grit(at,.13,'bandpass',1800*p,1.4,2.2);blip(at,900*p,500*p,.08,.18,'triangle');},
  slash(at,p){grit(at,.06,'highpass',3000,.8,3);blip(at,1200*p,600*p,.07,.55,'square',true);blip(at,180*p,90*p,.08,.6);},
  punch(at,p){blip(at,140*p,50*p,.16,1,'square',true);grit(at,.1,'lowpass',900,.8,4);},
  dash(at,p){grit(at,.16,'bandpass',2600*p,.9,1.8);blip(at,400*p,1600*p,.12,.35,'sawtooth',true);},
  enemyDown(at,p){grit(at,.25,'bandpass',600*p,.7,3);[880,660,440,220].forEach((f,i)=>blip(at+i*.05,f*p,f*p*.6,.06,.4,'square',true));},
  charge(at,p){blip(at,300*p,900*p,.3,.25,'sawtooth',true);},
  land(at,p){blip(at,120*p,45*p,.14,.7);grit(at,.06,'lowpass',700,.8,2);},
  wave(at,p){[0,.16].forEach(d=>blip(at+d,660*p,990*p,.12,.5,'square',true));},
  // Book story: an 8-bit terminal. A square beep per typed letter, a two
  // note cursor move, a confirm chirp, the loading screech, a falling buzz
  // under static for a bad ending and a rising arpeggio for a good one.
  beep(at,p){blip(at,880*p,880*p,.025,.22,'square',true);},
  cursor(at,p){blip(at,520*p,520*p,.03,.35,'square',true);blip(at+.035,780*p,780*p,.03,.3,'square',true);},
  choose(at,p){[523,784,1047].forEach((f,i)=>blip(at+i*.05,f*p,f*p,.05,.4,'square',true));},
  loading(at,p){for(let i=0;i<8;i++)blip(at+i*.06,(i%2?1800:600)*p,(i%2?1800:600)*p,.05,.25,'square',true);grit(at,.5,'bandpass',2400,.6,1.2);},
  bad(at,p){grit(at,.9,'highpass',1800,.5,2.2);blip(at,330*p,55*p,.9,.7,'sawtooth',true);},
  good(at,p){[523,659,784,1047,1319].forEach((f,i)=>blip(at+i*.09,f*p,f*p,.14,.45,'square',true));},
  // The companion's entrance: the whistle of its parts coming down from the
  // sky, the ball's THUMP into the grass and its poc, the arms' toc as they
  // bounce, the cloak's fwoosh and soft plop, cloth rustling over a low
  // charging hum, then ZAP-BEEP and a short open-fifth chord.
  skyFall(at,p){blip(at,1750*p,430*p,1.35,.13,'triangle');grit(at+.35,1,'bandpass',760*p,.7,.8);},
  thump(at,p){blip(at,128*p,40*p,.3,1);grit(at,.12,'lowpass',620*p,.8,4);grit(at+.03,.24,'bandpass',2600*p,.7,1.3);},
  poc(at,p){blip(at,430*p,250*p,.07,.85,'triangle');grit(at,.024,'bandpass',1900*p,1.4,2.6);},
  toc(at,p){blip(at,980*p,760*p,.035,.5,'square',true);grit(at,.014,'bandpass',3300*p,2,2.4);},
  cloakFwoosh(at,p){grit(at,.75,'bandpass',520*p,.5,1.6);grit(at+.1,.5,'highpass',2100,.5,.6);},
  cloakPlop(at,p){grit(at,.16,'lowpass',360*p,.7,3.2);blip(at,140*p,72*p,.12,.45);},
  rustle(at,p){for(let i=0;i<9;i++)grit(at+i*.23+Math.random()*.08,.28+Math.random()*.12,'bandpass',(800+Math.random()*700)*p,.6,1.3);},
  hum(at,p){const tone=context.createOscillator(),filter=context.createBiquadFilter(),volume=context.createGain();tone.type='sawtooth';tone.frequency.setValueAtTime(52*p,at);tone.frequency.linearRampToValueAtTime(74*p,at+2.3);filter.type='lowpass';filter.frequency.setValueAtTime(220,at);filter.frequency.linearRampToValueAtTime(520,at+2.3);
   volume.gain.setValueAtTime(0,at);volume.gain.linearRampToValueAtTime(.55,at+2.1);volume.gain.exponentialRampToValueAtTime(.0001,at+2.45);tone.connect(filter).connect(volume).connect(uiOut);tone.onended=()=>{tone.disconnect();filter.disconnect();volume.disconnect();};tone.start(at);tone.stop(at+2.5);},
  zap(at,p){grit(at,.08,'highpass',3200,.7,3.4);blip(at,2600*p,520*p,.07,.55,'square',true);blip(at+.07,1568*p,1568*p,.13,.5,'square',true);},
  chord(at,p){[146.8,220,293.7,440].forEach((f,i)=>{blip(at+i*.012,f*p,f*p*.995,1.3,.32,'triangle');blip(at+i*.012,f*2*p,f*2*p,.9,.08,'square',true);});blip(at+.18,587.3*p,587.3*p,.9,.16);},
  // The robot's own movement: a springy leap, the second one with its feet
  // whirring, the short skid of its soles, a splash into deep water and the
  // whirr as they start to carry it.
  leap(at,p){blip(at,210*p,520*p,.13,.6,'triangle');grit(at,.05,'bandpass',900*p,1,1.6);},
  leapAgain(at,p){blip(at,340*p,860*p,.14,.55,'triangle');for(let i=0;i<5;i++)grit(at+.03+i*.045,.035,'bandpass',(1500+i*160)*p,1.6,1.5-i*.18);},
  skid(at,p){grit(at,.2,'bandpass',1500*p,1.1,1.9);},
  plunge(at,p){grit(at,.42,'lowpass',1300*p,.6,3);grit(at+.05,.34,'highpass',2600,.5,.9);blip(at,240*p,80*p,.2,.45);},
  whirr(at,p){for(let i=0;i<7;i++)grit(at+i*.05,.04,'bandpass',(520+i*45)*p,2,1.5);blip(at,90*p,170*p,.36,.22,'triangle');},
  // In the sea: the gulp as it goes under, a stroke, the blow that drops out of
  // the air, the thud of it on land and on the bottom, the surface broken again.
  gulp(at,p){grit(at,.3,'lowpass',900*p,.7,3);blip(at,300*p,70*p,.3,.6);for(let i=0;i<6;i++)blip(at+.12+i*.06+Math.random()*.02,(260+i*55)*p,(430+i*80)*p,.05,.3);},
  stroke(at,p){grit(at,.24,'lowpass',760*p,.8,2);for(let i=0;i<3;i++)blip(at+.05+i*.05,(320+i*90)*p,(520+i*120)*p,.045,.22);},
  slam(at,p){grit(at,.1,'bandpass',1300*p,1.2,1.6);blip(at+.14,1300*p,230*p,.3,.4,'triangle');},
  pound(at,p){blip(at,120*p,36*p,.34,1);grit(at,.2,'lowpass',640*p,.8,4.4);grit(at+.04,.3,'bandpass',1500*p,.7,1.3);},
  surface(at,p){grit(at,.2,'highpass',1900*p,.6,1.3);grit(at,.26,'lowpass',1200*p,.6,1.7);},
  key(at,p){const pitch=p*(.9+Math.random()*.25);grit(at,.012+Math.random()*.01,'bandpass',(2500+Math.random()*1600)*pitch,1.5,3);blip(at,160*pitch,90*pitch,.022,.4,'sine',true);},
 };
 function playUi(kind,pitch,delay){
  const recipe=recipes[kind];if(!recipe)return;uiGraph();
  const at=context.currentTime+.005+delay/1000,recent=uiRecent.get(kind)||[];
  // Sounds scheduled at the same instant (duplicate pops) collapse into one.
  if(recent.some(time=>Math.abs(time-at)<(kind==='key'?.018:.025)))return;
  uiRecent.set(kind,[...recent.filter(time=>time>context.currentTime-.2),at]);recipe(at,pitch);
 }
 function ui(kind,{pitch=1,delay=0,phase='down'}={}){
  if(!enabled||disposed||document.hidden)return;
  if(BUTTON_SOUNDS[kind]){(phase==='up'?buttonRelease:buttonPress)(BUTTON_SOUNDS[kind]);return;}
  if(phase==='up')return;
  if(!context||context.state!=='running'){pendingUi={kind,pitch,delay,at:performance.now()};resume();return;}
  playUi(kind,pitch,delay);
 }
 // What the robot does while it is played (robot-motor.js tells it).
 function move(kind,detail={}){
  if(!enabled||disposed||document.hidden)return;
  // Things, the ball, the child, the doors (thing-sound.js has the names).
  if(things?.event(kind,detail))return;
  const {speed=0,depth=0,index=0,slam=false,under}=detail;
  if(kind==='plop'){water?.event(kind,{speed,...things?.from(detail.at)});return;}
  // In the water and the plants it is recordings; what follows is for the rest,
  // and for the water while they load.
  if(water?.event(kind,{speed,depth,slam,under}))return;
  const wet=depth>.04;
  if(kind==='dive')ui('gulp');else if(kind==='stroke')ui('stroke',{pitch:.95+Math.random()*.15});else if(kind==='slam')ui('slam');else if(kind==='pound')ui('pound');else if(kind==='bottom')ui('pound',{pitch:.8});
  else if(kind==='surface')ui('surface');else if(kind==='breach')ui('plunge',{pitch:1.35});
  if(kind==='splash'&&slam){ui('plunge',{pitch:.72});ui('gulp',{pitch:.8,delay:.12});return;}
  if(kind==='jump')ui(wet?'plunge':'leap',{pitch:wet?1.5:1});else if(kind==='again')ui('leapAgain');else if(kind==='dash')ui('dash',{pitch:.9});else if(kind==='skid')ui('skid');
  else if(kind==='land'){if(speed>7)ui(wet?'plunge':'land',{pitch:1.35-Math.min(.6,speed/30)});}else if(kind==='splash')ui('plunge',{pitch:1.15-Math.min(.4,speed/40)});else if(kind==='swim')ui('whirr');
  else if(kind==='swing')ui('swing',{pitch:[1.05,1.2,.85][index]});else if(kind==='hit'||kind==='bump')ui('punch',{pitch:kind==='bump'?.8:1.15});
 }
 function init(){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;try{context ||=new Audio();return true;}catch{return false;}}
 function play(kind){
  if(!context||context.state!=='running'||!enabled||document.hidden)return false;
  const now=context.currentTime,index=sequence++,notes=kind==='dance'?[660,880,740,990]:kind==='boop'?[960,540,820]:kind==='shy'?[490,610]:[540,810,680,1040];
  notes.forEach((frequency,i)=>{const at=now+i*.11,tone=context.createOscillator(),mod=context.createOscillator(),modGain=context.createGain(),volume=context.createGain();tone.type='triangle';tone.frequency.setValueAtTime(frequency+(index%3)*35,at);tone.frequency.exponentialRampToValueAtTime(frequency*.72,at+.095);mod.type='sine';mod.frequency.value=28;modGain.gain.value=42;mod.connect(modGain).connect(tone.frequency);volume.gain.setValueAtTime(0,at);volume.gain.linearRampToValueAtTime(.045,at+.008);volume.gain.exponentialRampToValueAtTime(.0001,at+.1);tone.connect(volume).connect(mix().effects);tone.onended=()=>{tone.disconnect();mod.disconnect();modGain.disconnect();volume.disconnect();};tone.start(at);mod.start(at);tone.stop(at+.11);mod.stop(at+.11);});return true;
 }
 function resume(){
  if(!enabled||disposed||!init())return;context.resume().then(()=>{if(disposed)return;onState?.(enabled&&context.state==='running');if(pending&&play(pending))pending=null;if(pendingUi&&performance.now()-pendingUi.at<300&&context.state==='running')playUi(pendingUi.kind,pendingUi.pitch,0);pendingUi=null;ambient();}).catch(()=>onState?.(false));
 }
 // `on` for everything stops the sound for good, not just its volume.
 function setLevel(kind,change){
  const heard=!quiet();levels[kind]={...levels[kind],...change};writeLevels(levels);tune();
  if(kind==='all'&&levels.all.on!==(enabled&&context?.state==='running')){
   enabled=levels.all.on;if(enabled){pending='hello';resume();}else{pending=null;revision++;stopAmbient();stopTyping();context?.suspend();onState?.(false);}
  }
  else if(context&&heard===quiet())ambient();
 }
 function gesture(){if(pending&&enabled)resume();}
 tune();preloadButtons(Object.values(BUTTON_SOUNDS));
 document.addEventListener('pointerdown',gesture);document.addEventListener('keydown',gesture);
 function visibility(){if(!context)return;if(document.hidden){revision++;stopAmbient();stopTyping();context.suspend();}else if(enabled)resume();}
 document.addEventListener('visibilitychange',visibility);
 return {startTyping,stopTyping,ui,move,hear,cue(kind='hello'){if(!enabled||disposed)return;if(!play(kind)){pending=kind;resume();}},setScenario(kind){scenario=kind;ambient();},setLevel,levels,get active(){return enabled&&context?.state==='running';},get enabled(){return enabled;},dispose(){disposed=true;revision++;requests.abort();stopAmbient();stopTyping();document.removeEventListener('pointerdown',gesture);document.removeEventListener('keydown',gesture);document.removeEventListener('visibilitychange',visibility);context?.close();}};
}
