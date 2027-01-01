import {t} from './i18n.js';

// Menus, HUD and ranking of the home mini games (ADR 0024). The scene runs
// the game itself; this module owns the player's name and token, asks the
// server for a run before each round and posts the score after it.
const STORE='sato-games-player';
// Each scenario's game: its title, the button that opens it and the hints.
export const GAMES={
 archery:{title:'Tiro ao alvo',play:'Jogar tiro ao alvo',hint:'Segure onde quer acertar · solte para atirar',touch:'Toque e segure onde quer acertar · solte para atirar'},
 combat:{title:'Teste de combate',play:'Entrar no teste de combate',hint:'WASD para andar · J ou clique para atacar, segure para girar · Shift ou K para esquivar',touch:'Arraste à esquerda para andar · arraste a espada para mirar, segure para girar'},
 story:{title:'Código-Fonte',play:'Ligar o computador',hint:'Botão vermelho ou azul para escolher · ou setas e Enter',touch:'Toque no botão vermelho ou azul para escolher'},
};
const NAME=/^[\p{L}\p{N}_][\p{L}\p{N}_ .-]*[\p{L}\p{N}_.]$/u;

function storedPlayer(){try{const value=JSON.parse(localStorage.getItem(STORE)||'null');return value&&typeof value.name==='string'&&typeof value.token==='string'?value:null;}catch{return null;}}
function savePlayer(player){try{localStorage.setItem(STORE,JSON.stringify(player));}catch{}}
async function api(path,body){
 const response=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Object.assign(new Error(data.error||t('Ranking indisponível agora.')),{status:response.status});
 return data;
}

export function createHomeGames({home,scene,audio,defend=null,onLeave=()=>{}}){
 const $=id=>document.getElementById(id);
 const layer=$('game-layer'),dialog=$('game-dialog'),form=$('game-form'),name=$('game-name'),status=$('game-status');
 let game=null,run=null,kind='archery',hintTimer=0;
 function setKind(next){
  if(!GAMES[next])return;kind=next;dialog.dataset.kind=layer.dataset.kind=kind;
  $('game-title').textContent=t(GAMES[kind].title);$('game-layer-title').textContent=t(GAMES[kind].title);
 }
 function setStatus(text,error=false){status.textContent=text;status.dataset.error=String(error);}
 async function loadBoard(highlight){
  const list=$('game-board');
  try{
   const {entries}=await api(`/api/games/${kind}/leaderboard?limit=10`);
   list.replaceChildren(...entries.map(entry=>{
    const item=document.createElement('li');item.dataset.me=String(!!highlight&&entry.name.toLowerCase()===highlight.toLowerCase());
    const rank=document.createElement('span'),who=document.createElement('span'),points=document.createElement('span');
    rank.className='rank';rank.textContent=`${entry.rank}.`;who.textContent=entry.name;points.className='points';points.textContent=kind==='story'?`${entry.score}/8`:entry.score.toLocaleString();
    item.append(rank,who,points);return item;
   }));
   $('game-board-empty').hidden=entries.length>0;
  }catch{list.replaceChildren();$('game-board-empty').hidden=false;$('game-board-empty').textContent=t('Ranking indisponível agora.');}
 }
 // For now a game starts straight away: no name, no ranking. The ranking
 // dialog below stays for when it comes back (RANKING=true).
 const RANKING=false;
 function open({result=null,kind:next=kind}={}){
  if(!RANKING){if(game)return;setKind(next);play({name:'',offline:true});return;}
  if(dialog.open)return;if(!game)setKind(next);
  const player=storedPlayer();if(!name.value)name.value=player?.name||'';
  $('game-result').hidden=!result;dialog.dataset.result=String(!!result);
  $('game-start').querySelector('span').textContent=result?t('Jogar de novo'):t('Jogar');
  if(!result)setStatus('');
  dialog.showModal();
  if(!result||!name.value)name.focus();else $('game-start').focus();
  loadBoard(player?.name);
 }
 // A taken name, a bad one or an unreachable server keep the dialog open.
 async function claim(){
  const value=name.value.trim().replace(/\s+/g,' ');
  if(value.length<3||value.length>16||!NAME.test(value)){name.setCustomValidity(t('Use de 3 a 16 letras ou números.'));setStatus(t('Use de 3 a 16 letras ou números.'),true);name.focus();return null;}
  name.setCustomValidity('');
  const player=storedPlayer(),token=player&&player.name.toLowerCase()===value.toLowerCase()?player.token:undefined;
  if(token)return player;
  try{const claimed=await api('/api/games/player',{name:value,token});savePlayer(claimed);return claimed;}
  catch(error){setStatus(error.message,true);if(error.status===409)name.select();return error.status>=500||!error.status?{name:value,offline:true}:null;}
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();$('game-start').disabled=true;setStatus(t('Preparando…'));
  try{const player=await claim();if(player)await play(player);}finally{$('game-start').disabled=false;}
 });
 name.addEventListener('input',()=>{name.setCustomValidity('');if(status.dataset.error==='true')setStatus('');});
 $('game-close').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{if(!game?.running)end();});

 async function play(player){
   if(!game){
   home.dataset.game=kind;layer.hidden=false;
   const controller=await scene.startGame(kind,{layer,sound:(name,options)=>audio.ui?.(name,options),onHud:hud,onHit:pop,onBanner:banner,onEnd:result=>finish(player,result),onEnding:result=>record(result),onDefend:defend&&(()=>{end();defend();})});
   if(!controller){end();if(RANKING)setStatus(t('Não deu para começar agora.'),true);else banner(t('Não deu para começar agora.'));return;}
   game={controller,running:false};
  }
  run=player.offline?null:await api(`/api/games/${kind}/runs`,{}).then(data=>data.run).catch(()=>null);
  game.player=player;game.running=true;dialog.close();layer.focus({preventScroll:true});
  $('game-hint').textContent=t(matchMedia('(pointer:coarse)').matches?GAMES[kind].touch:GAMES[kind].hint);$('game-hint').hidden=false;clearTimeout(hintTimer);hintTimer=setTimeout(()=>{$('game-hint').hidden=true;},6000+(game.controller.intro||0)*1000);
  game.controller.start();
 }
 function hud({phase,score,streak,time,countdown,hp,maxHp,wave,combo}){
  if(hp===undefined){
   $('game-score').textContent=score.toLocaleString();$('game-time').textContent=String(time);$('game-streak').textContent=String(streak);
   layer.querySelector('[data-for=archery] .game-streak').dataset.hot=String(streak>=3);
  }else{
   const bar=$('game-hp'),value=Math.max(0,Math.round(hp/maxHp*100));bar.style.setProperty('--hp',value/100);bar.setAttribute('aria-valuenow',String(value));bar.dataset.low=String(value<=30);
   $('game-wave').textContent=String(wave);$('game-points').textContent=score.toLocaleString();$('game-combo').textContent=String(combo);
   layer.querySelector('[data-for=combat] .game-streak').dataset.hot=String(combo>=5);
  }
  $('game-countdown').textContent=phase==='countdown'&&countdown>0?String(countdown):'';
 }
 // A short line in the middle: a new wave, a cleared one.
 let bannerTimer=0;
 function banner(text,seconds=1.6){const el=$('game-banner');el.textContent=text;el.dataset.show='true';clearTimeout(bannerTimer);bannerTimer=setTimeout(()=>{el.dataset.show='false';},seconds*1000);}
 function pop({points,bullseye=false,x,y,text}){
  const label=document.createElement('span');label.className='game-pop';label.dataset.bull=String(bullseye);label.textContent=text||`+${points}`;
  label.style.left=`${x}px`;label.style.top=`${y}px`;layer.append(label);setTimeout(()=>label.remove(),950);
 }
 async function finish(player,result){
  if(!game)return;game.running=false;
  // Without the ranking the score shows in the middle and the game hands the
  // scene back to the playable mode.
  if(!RANKING){const done=game;banner(t('Pontuação: {score}').replace('{score}',kind==='story'?`${result.score}/8`:result.score.toLocaleString()),2.4);setTimeout(()=>{if(game===done)end();},2400);return;}
  $('game-final').textContent=result.score.toLocaleString();
  let message=t('Sua pontuação não entrou no ranking (servidor indisponível).');
  if(run&&!player.offline){
   try{const saved=await api(`/api/games/${kind}/scores`,{run,name:player.name,token:player.token,score:result.score,detail:result.detail});
    message=saved.best>result.score?t('Seu recorde continua {best}. Posição no ranking: {rank}º.').replace('{best}',saved.best.toLocaleString()).replace('{rank}',saved.rank):t('Novo recorde! Posição no ranking: {rank}º.').replace('{rank}',saved.rank);}
   catch(error){message=error.message;}
  }
  run=null;$('game-rank').textContent=message;setStatus('');open({result});
 }
 // The story posts each ending as it is reached (the ranking counts distinct
 // endings) and asks for a fresh run for the next one. An ending reached a
 // few seconds after the last one waits for the server's minimum round time.
 const posted=new Set();
 async function record({ending,found}){
  const player=game?.player;if(!player)return;
  const local=()=>banner(t('Finais descobertos: {found}/8').replace('{found}',found),2.4);
  if(player.offline||posted.has(`${player.name.toLowerCase()}:${ending}`)){local();return;}
  const submit=()=>api(`/api/games/story/scores`,{run,name:player.name,token:player.token,score:ending,detail:{ending}});
  try{
   if(!run)run=await api('/api/games/story/runs',{}).then(data=>data.run);
   let saved;try{saved=await submit();}catch(error){if(error.status!==422)throw error;await new Promise(done=>setTimeout(done,3200));saved=await submit();}
   posted.add(`${player.name.toLowerCase()}:${ending}`);
   banner(t('Ranking: {found}/8 finais · {rank}º lugar').replace('{found}',saved.score).replace('{rank}',saved.rank),2.6);
  }catch{local();}
  run=null;if(game)run=await api('/api/games/story/runs',{}).then(data=>data.run).catch(()=>null);
 }
 // Leaving: the robot puts the bow down and the page comes back.
 function end(){
  clearTimeout(hintTimer);clearTimeout(bannerTimer);$('game-banner').textContent='';if(dialog.open)dialog.close();
  if(game||home.dataset.game){game=null;run=null;scene.stopGame({keepPlace:home.dataset.gameSession==='true'});layer.hidden=true;delete home.dataset.game;layer.querySelectorAll('.game-pop').forEach(el=>el.remove());$('game-countdown').textContent='';}
  onLeave();
 }
 $('game-quit').addEventListener('click',()=>{if(game)game.running=false;end();});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&game?.running&&!dialog.open){event.preventDefault();game.running=false;end();}});
 setKind(kind);
 return {open,end,get playing(){return !!game?.running;},get kind(){return kind;}};
}
