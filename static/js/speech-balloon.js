import {animateValue} from '../vendor/motion.module.js';
// A paper speech balloon whose body and leg are one outline (ADR 0053): a single
// closed path, so there is no seam to hide. The leg may leave from any point of
// the edge, corners included, and always ends at whoever is speaking.
const CORNERS=[26,20,28,18],LEG=26,GAP=30,ROUND=2.4,STEP=2.5;
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value)),mix=(a,b,k)=>a+(b-a)*k;
const unit=(x,y)=>{const n=Math.hypot(x,y)||1;return {x:x/n,y:y/n};};

// The edge of the body, clockwise from the top left, as evenly spaced points.
function edge({x,y,w,h}){
 const most=Math.min(w,h)/2,[a,b,c,d]=CORNERS.map(r=>Math.min(r,most)),L=x-w/2,T=y-h/2,R=x+w/2,B=y+h/2,points=[];
 const line=(x0,y0,x1,y1)=>{const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/STEP));for(let i=0;i<n;i++)points.push({x:mix(x0,x1,i/n),y:mix(y0,y1,i/n)});};
 const arc=(cx,cy,r,from)=>{const n=Math.max(2,Math.ceil(r*Math.PI/2/STEP));for(let i=0;i<n;i++){const t=from+Math.PI/2*i/n;points.push({x:cx+r*Math.cos(t),y:cy+r*Math.sin(t)});}};
 line(L+a,T,R-b,T);arc(R-b,T+b,b,-Math.PI/2);line(R,T+b,R,B-c);arc(R-c,B-c,c,0);line(R-c,B,L+d,B);arc(L+d,B-d,d,Math.PI/2);line(L,B-d,L,T+a);arc(L+a,T+a,a,Math.PI);
 return points;
}
const inside=(points,p)=>{let odd=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)odd=!odd;}return odd;};
const f=value=>+value.toFixed(2);

// body: {x,y,w,h} around its centre. tip: where the leg ends, or null for none.
export function balloonPath(body,tip){
 const points=edge(body),n=points.length,whole=()=>`M${points.map(p=>`${f(p.x)} ${f(p.y)}`).join('L')}Z`;
 if(!tip||inside(points,tip))return whole();
 // The leg leaves where the line to the speaker crosses the edge. In a wide body
 // that line starts part of the way towards them: a leg too slanted would fold.
 const spare=Math.abs(body.w-body.h)*.4,wide=body.w>body.h,ox=body.x+(wide?clamp(tip.x-body.x,-spare,spare):0),oy=body.y+(wide?0:clamp(tip.y-body.y,-spare,spare));
 const to=unit(tip.x-ox,tip.y-oy);let root=0,best=-Infinity;
 points.forEach((p,i)=>{const d=unit(p.x-ox,p.y-oy),near=d.x*to.x+d.y*to.y;if(near>best){best=near;root=i;}});
 const length=Math.hypot(tip.x-points[root].x,tip.y-points[root].y);if(length<1)return whole();
 // Narrow while short or while the body is still a drop.
 const half=Math.max(1,Math.round(Math.min(LEG,n*STEP*.26,length*1.6)/STEP/2)),at=i=>points[(i%n+n)%n];
 const a=at(root-half),b=at(root+half),ta=unit(a.x-at(root-half-1).x,a.y-at(root-half-1).y),tb=unit(at(root+half+1).x-b.x,at(root+half+1).y-b.y);
 const way=unit(tip.x-(a.x+b.x)/2,tip.y-(a.y+b.y)/2),side={x:-way.y,y:way.x},r=Math.min(ROUND,length/4),k=Math.min(half*STEP*.62,length*.4);
 // Its two sides start along the edge itself, so the outline never breaks.
 const back=length*.42,near=s=>({x:tip.x-way.x*r+side.x*r*s,y:tip.y-way.y*r+side.y*r*s}),pull=(p,s)=>({x:p.x-way.x*back+side.x*s,y:p.y-way.y*back+side.y*s});
 // Clockwise, the leg is reached from the side its own normal points away from.
 const p1=near(-1),p2=near(1),c1=pull(p1,-1.5),c2=pull(p2,1.5),out=[];
 for(let i=root+half;i<=root-half+n;i++)out.push(`${f(at(i).x)} ${f(at(i).y)}`);
 const xy=p=>`${f(p.x)} ${f(p.y)}`;
 return `M${out.join('L')}C${xy({x:a.x+ta.x*k,y:a.y+ta.y*k})} ${xy(c1)} ${xy(p1)}Q${xy(tip)} ${xy(p2)}C${xy(c2)} ${xy({x:b.x-tb.x*k,y:b.y-tb.y*k})} ${xy(b)}Z`;
}

// Where the body goes: over the speaker when it fits, else beside, else below.
// speaker: {x,y,r}, a circle around its head, and `gap` for a leg longer than
// usual. area: {left,top,right,bottom}.
const SIDES={up:[.42,-1],upLeft:[-.42,-1],right:[1,-.35],left:[-1,-.35],down:[.42,1]};
export function placeBalloon({w,h},speaker,area,current=''){
 let chosen=null;
 Object.entries(SIDES).forEach(([side,[dx,dy]],order)=>{
  const beside=Math.abs(dx)===1,far=speaker.r+(speaker.gap??GAP);
  const want={x:speaker.x+(beside?dx*(far+w/2):dx*w*.8),y:speaker.y+(beside?dy*h:dy*(far+h/2))};
  const x=w>area.right-area.left?(area.left+area.right)/2:clamp(want.x,area.left+w/2,area.right-w/2),y=h>area.bottom-area.top?(area.top+area.bottom)/2:clamp(want.y,area.top+h/2,area.bottom-h/2);
  // How much of the head the body would cover, plus how far it was pushed.
  const gap=Math.hypot(Math.max(0,Math.abs(speaker.x-x)-w/2),Math.max(0,Math.abs(speaker.y-y)-h/2))-speaker.r;
  const cost=Math.max(0,GAP*.6-gap)*10+Math.hypot(x-want.x,y-want.y)*.4+order*4-(side===current?14:0);
  if(!chosen||cost<chosen.cost)chosen={side,x,y,cost};
 });
 return chosen;
}
// The leg stops at the edge of the head, on the side the balloon is.
export function legTip(body,speaker){const d=unit(body.x-speaker.x,body.y-speaker.y);return {x:speaker.x+d.x*(speaker.r+3),y:speaker.y+d.y*(speaker.r+3)};}
// A leg that only reaches towards a speaker who is far: past `reach` pixels from
// the body it stops, still pointing at them.
export function shortTip(body,tip,reach){
 const x=clamp(tip.x,body.x-Math.max(0,body.w/2-44),body.x+Math.max(0,body.w/2-44)),y=clamp(tip.y,body.y-body.h/2,body.y+body.h/2),far=Math.hypot(tip.x-x,tip.y-y);
 return far<=reach?tip:{x:mix(x,tip.x,reach/far),y:mix(y,tip.y,reach/far)};
}

// box: a layer over the scene, its padding being what must stay clear.
// content: what is written, any size; the paper follows it.
// seated: the words stay where the page lays them out (ADR 0055) and only the
// outline is drawn around them, instead of the balloon choosing its place.
// from(w,h): the speaker, in the box's pixels, when it never leaves its spot.
// reach: the longest leg. tone: a class for another paper.
let count=0;
export function createSpeechBalloon(box,content,{seated=false,from:origin,reach=Infinity,tone=''}={}){
 const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg'),id=`balloon-paper-${++count}`,reduced=matchMedia('(prefers-reduced-motion: reduce)');
 svg.setAttribute('aria-hidden','true');svg.setAttribute('class',`balloon-shape ${tone}`.trim());
 svg.innerHTML=`<defs><pattern id="${id}" patternUnits="userSpaceOnUse"><rect class="balloon-cream"/><image/></pattern></defs><path fill="url(#${id})"/>`;
 // The same grain as every other sheet, taken from the stylesheet, in a piece
 // big enough for the whole balloon: repeated tiles would show their joints.
 const sheet=svg.querySelector('pattern'),grain=getComputedStyle(box).getPropertyValue('--grain').trim().replace(/^url\((['"]?)([\s\S]*)\1\)$/,'$2').replace(/\\(.)/g,'$1');let cut=0;
 function cutPaper(room){
  const need=Math.ceil(room/320)*320;if(need<=cut)return;cut=need;
  for(const part of [sheet,...sheet.children]){part.setAttribute('width',cut);part.setAttribute('height',cut);}
  if(grain)sheet.lastChild.setAttribute('href',grain.replaceAll("'160'",`'${cut}'`));
 }
 const path=svg.querySelector('path');box.classList.add(seated?'balloon-seat':'balloon');content.classList.add(seated?'balloon-words':'balloon-content');box.append(svg);
 // away: how far the body has come from the speaker; size: how full it is.
 let speaker=null,side='',shown=null,size=0,away=0,press=1,running=[],pressing=null,frame=0,last=0,area=null,open=false;
 function measure(){const s=getComputedStyle(box),w=box.clientWidth,h=box.clientHeight;area=w&&h?{left:parseFloat(s.paddingLeft),top:parseFloat(s.paddingTop),right:w-parseFloat(s.paddingRight),bottom:h-parseFloat(s.paddingBottom)}:null;}
 function draw(){
  if(!shown)return;
  const mouth=speaker&&legTip(shown,speaker),from=mouth||{x:shown.x,y:shown.y+shown.h/2},full=Math.max(.02,size*press);
  // Small, it is a round drop; it takes the shape of the words as it fills.
  const body={x:mix(from.x,shown.x,away),y:mix(from.y,shown.y,away),w:mix(Math.min(shown.w,shown.h),shown.w,clamp(size/.7,0,1))*full,h:shown.h*full};
  const tip=mouth&&shortTip(body,mouth,reach);
  const pad=40,left=Math.floor(Math.min(body.x-body.w/2,from.x)-pad),top=Math.floor(Math.min(body.y-body.h/2,from.y)-pad),w=Math.ceil(Math.max(body.x+body.w/2,from.x)+pad)-left,h=Math.ceil(Math.max(body.y+body.h/2,from.y)+pad)-top;
  if(!tone)cutPaper(Math.max(w,h));sheet.setAttribute('x',left);sheet.setAttribute('y',top);
  svg.setAttribute('viewBox',`${left} ${top} ${w} ${h}`);svg.style.cssText=`left:${left}px;top:${top}px;width:${w}px;height:${h}px`;
  path.setAttribute('d',balloonPath(body,tip));box.dataset.side=side;
  // Seated words never wait for the outline: only the way out moves them.
  if(seated)content.style.transform=size===1&&away===1&&press===1?'':`translate(${f((from.x-shown.x)*(1-away))}px,${f((from.y-shown.y)*(1-away))}px) scale(${f(full)})`;
  else content.style.transform=`translate(${f(body.x)}px,${f(body.y)}px) translate(-50%,-50%) scale(${f(full)})`;content.style.opacity=String(clamp(seated?(size-.7)/.22:(size-.5)/.35,0,1));
 }
 function follow(now,jump=false){
  if(!area)measure();if(!area)return true;
  const w=content.offsetWidth,h=content.offsetHeight;let goal;if(!w||!h)return true;
  if(origin)speaker=origin(box.clientWidth,box.clientHeight);
  if(seated)goal={x:content.offsetLeft+w/2,y:content.offsetTop+h/2,w,h};
  else if(speaker){const spot=placeBalloon({w,h},speaker,area,side);side=spot.side;goal={x:spot.x,y:spot.y,w,h};}
  else{side='';goal={x:(area.left+area.right)/2,y:area.bottom-h/2,w,h};}
  // The leg is always on the speaker; the body catches up, softly.
  const k=!shown||jump||reduced.matches?1:1-Math.exp(-Math.min(.05,(now-last)/1000)*(seated?30:16));last=now;shown||={...goal};let rest=true;
  for(const key of ['x','y','w','h']){shown[key]=mix(shown[key],goal[key],k);if(Math.abs(goal[key]-shown[key])>.1)rest=false;else shown[key]=goal[key];}
  return rest;
 }
 function wake(){if(frame||box.hidden)return;last=performance.now();const step=now=>{frame=0;if(box.hidden)return;const rest=follow(now);draw();if(!rest||running.length||pressing)frame=requestAnimationFrame(step);};frame=requestAnimationFrame(step);}
 function run(tracks){
  running.forEach(animation=>animation.stop());running=[];
  return Promise.all(tracks.map(({set,...options})=>new Promise(done=>{const animation=animateValue({...options,onUpdate:set,onComplete(){running=running.filter(other=>other!==animation);done();},onStop:done});running.push(animation);wake();})));
 }
 const setSize=value=>{size=value;},setAway=value=>{away=value;},setPress=value=>{press=value;};
 const resized=new ResizeObserver(()=>{if(box.hidden)return;measure();wake();});resized.observe(box);resized.observe(content);
 // The press has an animation of its own: it may come while the balloon opens.
 const squeeze=(to,damping)=>{pressing?.stop();const animation=pressing=animateValue({keyframes:[press,to],type:'spring',stiffness:600,damping,onUpdate:setPress,onComplete(){if(pressing===animation)pressing=null;}});wake();};
 const down=()=>{if(open&&!reduced.matches)squeeze(.93,32);},up=()=>{if(press!==1||pressing)squeeze(1,15);};
 content.addEventListener('pointerdown',down);addEventListener('pointerup',up);addEventListener('pointercancel',up);
 return {
  // speaker: {x,y,r} in the box's pixels, or null when there is nobody to point at.
  point(next){
   const still=seated&&speaker&&next&&Math.hypot(next.x-speaker.x,next.y-speaker.y)<.4;if(still)return;
   speaker=next;if(!box.hidden)wake();
  },
  get opened(){return open;},
  // A drop leaves the speaker, drawing the leg behind it, then fills with words.
  async open(){
   box.hidden=false;open=true;area=null;shown=null;side='';size=away=reduced.matches?1:0;press=1;follow(performance.now(),true);draw();
   if(!reduced.matches)await run([{set:setAway,keyframes:[0,1],type:'spring',stiffness:210,damping:17},{set:setSize,keyframes:[0,1],type:'spring',stiffness:170,damping:13,delay:90}]);
  },
  // Something new is said without leaving the speaker again.
  bump(){if(!open||reduced.matches)return;press=.95;squeeze(1,14);},
  // And goes back into them the same way. `keep` leaves its place in the page.
  async close({keep=false}={}){
   if(!open)return;open=false;
   if(!reduced.matches)await run([{set:setSize,keyframes:[size,0],duration:240,ease:'easeIn'},{set:setAway,keyframes:[away,0],duration:240,delay:50,ease:'easeIn'}]);
   // Opened again meanwhile: it stays.
   if(!open&&!keep)box.hidden=true;
  },
  dispose(){open=false;pressing?.stop();running.forEach(animation=>animation.stop());cancelAnimationFrame(frame);resized.disconnect();removeEventListener('pointerup',up);removeEventListener('pointercancel',up);},
 };
}
