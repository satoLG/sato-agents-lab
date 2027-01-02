// A rally of beach volleyball between the robot and a child: nobody wins, the
// ball just may not touch the sand. Pure. Metres of the scenario's layout from
// the middle of the court on the ground, y up; the net stands at x=0, the robot
// plays at x>0 and the child at x<0 (ADR 0059).
const {abs,min,max,sqrt,hypot,exp,sign}=Math,clamp=(v,a,b)=>min(b,max(a,v));
export const COURT_SIZE={long:4,wide:2.2,net:1.22};
export const BALL={r:.15,gravity:5.2};
export const RULES={reach:.95,low:.05,high:1.95,buffer:.32,touch:{bump:.6,spike:1},kid:3.6,serve:1.1,wind:.56,down:1.9,out:2.4,leave:1.6,join:9};
// From `from` up to `apex` and down to height `end` on (x,z): speed and time.
export function toss(from,{x,z},apex,end=BALL.r){
 const g=BALL.gravity,top=max(apex,from.y+.25,end+.05),vy=sqrt(2*g*(top-from.y)),time=vy/g+sqrt(2*(top-end)/g);
 return {vx:(x-from.x)/time,vy,vz:(z-from.z)/time,time};
}
// Harder as it goes: lower, so sooner, and farther from where the robot stands.
export const pressure=count=>1-exp(-count/16);
export const passes=(from,v)=>{const t=-from.x/v.vx;return t<=0||from.y+v.vy*t-BALL.gravity*t*t/2>COURT_SIZE.net+BALL.r+.04;};

// How long until the ball comes down to where the child meets it.
export const untilTouch=({to,ball,stroke})=>{const d=ball.vy**2+2*BALL.gravity*(ball.y-RULES.touch[stroke]);return to!=='kid'||d<0?Infinity:(ball.vy+sqrt(d))/BALL.gravity;};

export function createRally({random=Math.random}={}){
 const s={phase:'idle',count:0,ball:{x:-2.4,y:1.1,z:0,vx:0,vy:0,vz:0,spin:0},kid:{x:-2.4,z:0,vx:0,vz:0},spot:{x:2,z:0},eta:0,flight:1,to:null,away:0,pressed:9,stroke:'bump',wound:-1};
 let clock=0,aim={x:-2.4,z:0},told=[];const tell=(kind,more={})=>told.push({kind,x:s.ball.x,y:s.ball.y,z:s.ball.z,count:s.count,...more});
 const send=(to,spot,apex)=>{
  let shot=toss(s.ball,spot,apex);for(let k=0;k<6&&!passes(s.ball,shot);k++)shot=toss(s.ball,spot,apex+=.25);
  Object.assign(s.ball,{vx:shot.vx,vy:shot.vy,vz:shot.vz});s.ball.spin=(random()-.5)*8;s.to=to;s.spot=spot;s.eta=s.flight=shot.time;
 };
 const wide=COURT_SIZE.wide-.45,back=COURT_SIZE.long-.5;
 function toRobot(robot){
  const hard=pressure(s.count),far=.5+2.3*hard;let x=robot.x,z=robot.z;
  for(let k=0;k<12;k++){const a=random()*Math.PI*2,d=far*(.45+.55*random()),nx=clamp(robot.x,.9,back)+Math.cos(a)*d,nz=clamp(robot.z,-wide,wide)+Math.sin(a)*d;x=clamp(nx,.9,back);z=clamp(nz,-wide,wide);if(nx===x&&nz===z)break;}
  send('robot',{x,z},2.75-.75*hard);
 }
 const begin=()=>{s.phase='serve';s.count=0;clock=0;aim={x:-2.4,z:0};s.to=null;s.pressed=9;s.wound=-1;tell('ready');};
 return {
  state:s,get playing(){return s.phase!=='idle';},
  start(){if(s.phase==='idle'){s.away=-RULES.join;begin();}},
  stop(){s.phase='idle';s.to=null;},
  press(){s.pressed=0;},
  // `robot` is {x,y,z}: its feet. Answers what happened.
  step(dt,robot){
   told=[];if(s.phase==='idle')return told;let left=min(dt,.1);
   while(left>1e-6){const h=min(left,1/120);left-=h;advance(h,robot);if(s.phase==='idle')break;}
   return told;
  },
 };
 function advance(dt,robot){
  const {ball,kid}=s;clock+=dt;s.pressed+=dt;
  // Walking away from the game ends it; coming to it at first may take longer.
  const out=max(abs(robot.z)-COURT_SIZE.wide,robot.x-COURT_SIZE.long,-robot.x);s.away=out>RULES.out?s.away+dt:0;if(s.away>RULES.leave){s.phase='idle';s.to=null;tell('left');return;}
  {const dx=aim.x-kid.x,dz=aim.z-kid.z,d=hypot(dx,dz),pace=min(RULES.kid,d*7);kid.vx=d>.02?dx/d*pace:0;kid.vz=d>.02?dz/d*pace:0;kid.x+=kid.vx*dt;kid.z+=kid.vz*dt;}
  if(s.phase==='serve'){
   ball.x=kid.x+.34;ball.y=1;ball.z=kid.z;ball.vx=ball.vy=ball.vz=0;
   // It winds up once the robot is in its place; the hand is there `wind` later.
   if(s.wound<0){if(clock>RULES.serve-RULES.wind&&hypot(aim.x-kid.x,aim.z-kid.z)<.1&&robot.x>.2&&out<1){s.wound=0;tell('wind');}}
   else if((s.wound+=dt)>=RULES.wind){s.wound=-1;s.phase='rally';ball.y=1.15;toRobot(robot);tell('serve');}
   return;
  }
  ball.vy-=BALL.gravity*dt;ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;ball.z+=ball.vz*dt;s.eta=max(0,s.eta-dt);
  if(s.phase==='down'){
   if(ball.y<BALL.r&&ball.vy<0){ball.y=BALL.r;ball.vy*=-.42;ball.vx*=.6;ball.vz*=.6;if(ball.vy>.5)tell('thud');}
   if(clock>RULES.down)begin();return;
  }
  if(s.to==='robot'){
   const near=hypot(ball.x-robot.x,ball.z-robot.z)<RULES.reach&&ball.y>robot.y+RULES.low&&ball.y<robot.y+RULES.high&&ball.x>.05;
   if(near&&s.pressed<RULES.buffer&&s.flight-s.eta>.25){
    s.pressed=9;s.count++;ball.y=max(ball.y,.5);
    const spot={x:-clamp(1+random()*2.3,1,back),z:(random()*2-1)*wide};s.stroke=s.count%3?'bump':'spike';send('kid',spot,2.7-.5*pressure(s.count));aim={x:spot.x-.22,z:spot.z};tell('hit',{by:'robot'});
   }
  }else if(s.to==='kid'&&ball.vy<0&&ball.y<RULES.touch[s.stroke]){
   // The child always gets there: the one who can miss is the visitor.
   kid.x+=(aim.x-kid.x)*.5;kid.z+=(aim.z-kid.z)*.5;tell('hit',{by:'kid'});toRobot(robot);aim={x:-2.3,z:0};
  }
  if(ball.y<BALL.r&&ball.vy<0){ball.y=BALL.r;ball.vy*=-.45;ball.vx*=.55;ball.vz*=.55;s.phase='down';s.to=null;clock=0;tell('down');}
 }
}
