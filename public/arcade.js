const W=960,H=540;
const colors=['#bfb1ff','#ffb28e','#d8fa76','#80e2ff'];
const keys={ArrowUp:1,ArrowRight:2,ArrowDown:4,ArrowLeft:8,Space:16,
  KeyW:1,KeyD:2,KeyS:4,KeyA:8};
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const actionLabel = {storm:'Lướt',neon:'Khiên',rebound:'Xung'};

function storm(ctx,players,time,dt,world){
  const hazards=Array.from({length:4},(_,i)=>({
    x:480+Math.cos(time*(.55+i*.06)+i*1.7)*(110+i*35),
    y:270+Math.sin(time*(.8+i*.07)+i*2)*(68+i*24),r:34+i*5,
  }));
  if(!world.cores)world.cores=Array.from({length:9},(_,i)=>makeCore(i,0));
  function makeCore(i,seed){
    return {x:225+((i*137+seed*71)%510),y:80+((i*113+seed*47)%380)};
  }
  const field=ctx.createRadialGradient(480,270,0,480,270,570);
  field.addColorStop(0,'#20254c');field.addColorStop(1,'#0a1024');
  ctx.fillStyle=field;ctx.fillRect(0,0,W,H);
  for(let i=0;i<65;i++){
    ctx.fillStyle=i%7?'#a8b4f448':'#d2dbff90';
    ctx.fillRect((i*191+Math.sin(i)*13)%W,(i*121)%H,1+i%2,1+i%2);
  }
  ctx.strokeStyle='#273557';ctx.lineWidth=1;
  for(let x=0;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
  for(let y=0;y<H;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
  const disk=(x,y,r,fill,stroke)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}
  };
  for(const h of hazards){
    const pulse=1+Math.sin(time*5+h.r)*.08;
    disk(h.x,h.y,h.r*1.24,'#ec4c8040');
    disk(h.x,h.y,h.r*pulse,'#692552','#f585ab');
    disk(h.x,h.y,h.r*.57,'#ab3f79');
    ctx.strokeStyle='#ff9fc87d';ctx.lineWidth=1.5;
    for(let arm=0;arm<3;arm++){
      ctx.beginPath();
      for(let n=0;n<=14;n++){
        const a=time*1.7+arm*2.094+n*.17;
        const radius=h.r*(.18+n*.042);
        ctx[n?'lineTo':'moveTo'](h.x+Math.cos(a)*radius,h.y+Math.sin(a)*radius);
      }
      ctx.stroke();
    }
    disk(h.x,h.y,6,'#ffd0df');
  }
  for(const c of world.cores)if(c){
    disk(c.x,c.y,12,'#ffd46b33');
    ctx.save();ctx.translate(c.x,c.y);ctx.rotate(Math.PI/4);
    ctx.fillStyle='#ffdd81';ctx.fillRect(-5,-5,10,10);
    ctx.fillStyle='#fff5ca';ctx.fillRect(-4,-4,4,4);ctx.restore();
  }
  for(const [i,p] of players.entries()){
    const base=world.bases[i];
    p.cool=Math.max(0,p.cool-dt);p.dash=Math.max(0,p.dash-dt);p.hit=Math.max(0,p.hit-dt);
    const x=Number(!!(p.mask&2))-Number(!!(p.mask&8));
    const y=Number(!!(p.mask&4))-Number(!!(p.mask&1));
    if(x||y)p.heading=Math.atan2(y,x);
    if((p.mask&16)&&!p.cool&&(x||y)){p.dash=.26;p.cool=1.6;}
    const speed=p.dash?450:p.hit?85:p.carry!==null?170:225;
    const norm=Math.hypot(x,y)||1;
    p.x=clamp(p.x+x/norm*speed*dt,16,W-16);
    p.y=clamp(p.y+y/norm*speed*dt,16,H-16);
    if(!p.dash&&!p.hit&&hazards.some(h=>distance(p,h)<h.r+10)){
      p.hit=.8;p.chain=0;
      if(p.carry!==null){world.cores[p.carry]=makeCore(p.carry,Math.floor(time)+1);p.carry=null;}
    }
    if(p.carry===null&&!p.hit){
      const core=world.cores.findIndex(c=>c&&distance(p,c)<22);
      if(core!==-1){p.carry=core;world.cores[core]=null;}
    }
    if(p.carry!==null&&distance(p,base)<38){
      p.chain++;
      p.score+=p.chain>=3?2:1;
      p.flash=.65;
      world.cores[p.carry]=makeCore(p.carry,p.score+Math.floor(time));
      p.carry=null;
    }
    p.flash=Math.max(0,p.flash-dt);
    disk(base.x,base.y,36+p.flash*34,'#1e2a4a',colors[i]);
    disk(base.x,base.y,27,'#141d36',colors[i]+'55');
    if(p.dash)disk(p.x,p.y,23,'#e8ddff55');
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.heading??0);
    ctx.beginPath();ctx.moveTo(17,0);ctx.lineTo(-11,-12);ctx.lineTo(-6,0);ctx.lineTo(-11,12);ctx.closePath();
    ctx.fillStyle=p.hit?'#ff7994':colors[i];ctx.fill();ctx.strokeStyle='#fff';ctx.stroke();ctx.restore();
    if(p.carry!==null)disk(p.x,p.y-18,6,'#fff1a3');
    ctx.fillStyle='#fff8ed';ctx.font='bold 13px system-ui';ctx.textAlign='center';
    ctx.fillText(String(i+1),p.x,p.y+27);
    ctx.textAlign='start';
  }
}

function projection(x,y,z){
  const scale=310/Math.max(1,z);
  return [480+x*scale,278-y*scale];
}
function polygon(ctx,vertices,fill,edge){
  ctx.beginPath();
  vertices.forEach(([x,y,z],i)=>ctx[i?'lineTo':'moveTo'](...projection(x,y,z)));
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if(edge){ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.stroke();}
}
function block(ctx,x,y,z){
  const a=[x-.55,y-.55,z],b=[x+.55,y-.55,z],c=[x+.55,y+.55,z],d=[x-.55,y+.55,z];
  const back=[a,b,c,d].map(([px,py,pz])=>[px,py,pz+1.1]);
  polygon(ctx,[d,c,back[2],back[3]],'#fd8db7');
  polygon(ctx,x<0?[b,c,back[2],back[1]]:[a,d,back[3],back[0]],'#732e70');
  polygon(ctx,[a,b,c,d],'#b24e8f','#ffd0e2');
}
function gate(ctx,o){
  const points=Array.from({length:16},(_,i)=>projection(o.x+Math.cos(i*Math.PI/8)*.8,o.y+Math.sin(i*Math.PI/8)*.8,o.z));
  ctx.beginPath();points.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo'](x,y));ctx.closePath();
  ctx.strokeStyle='#f9eb83';ctx.lineWidth=clamp(34/o.z,2,12);ctx.stroke();
}
function neon(ctx,players,time,dt,world){
  const pace=7+Math.min(10,time*.24);
  world.travel=(world.travel??0)+dt*pace;
  world.objects??=[];
  world.spawn=(world.spawn??0)-dt;
  if(world.spawn<=0){
    const i=world.wave=(world.wave??0)+1;
    const x=[-2.3,0,2.3][i%3];
    const alternate=[-2.3,0,2.3][(i+1+Math.floor(i/3)%2)%3];
    world.objects.push({x,y:i%2?.75:-.75,z:34,kind:'gate',seen:new Set()});
    world.objects.push({x:alternate,y:i%2?.65:-.65,z:34,kind:'block',seen:new Set()});
    if(i%3===0)world.objects.push({x,y:i%2?-.75:.75,z:37,kind:'block',seen:new Set()});
    if(time>18&&i%4===0)world.objects.push({x:-alternate,y:0,z:42,kind:'block',seen:new Set()});
    world.spawn=Math.max(.53,1.1-time*.012);
  }
  const sky=ctx.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,time>18?'#291139':'#141632');sky.addColorStop(.52,'#070a24');sky.addColorStop(1,'#171236');
  ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
  for(let i=0;i<58;i++){
    ctx.fillStyle=i%3?'#6761a2':'#c9c0ff';
    ctx.fillRect((i*193)%W,(i*137)%H,1+i%2,1+i%2);
  }
  ctx.strokeStyle=time>18?'#9b397b':'#5847a8';ctx.lineWidth=1.5;
  function line(a,b){ctx.beginPath();ctx.moveTo(...projection(...a));ctx.lineTo(...projection(...b));ctx.stroke();}
  for(const y of [-2.4,2.4]){
    for(let x=-4;x<=4;x++)line([x,y,2],[x,y,50]);
    for(let i=1;i<=18;i++){
      const z=2+i*2.7-world.travel%2.7;
      if(z>2)line([-4,y,z],[4,y,z]);
    }
  }
  for(const o of world.objects)o.z-=pace*dt;
  world.objects=world.objects.filter(o=>o.z>2.2);
  for(const o of [...world.objects].sort((a,b)=>b.z-a.z)){
    if(o.kind==='gate')gate(ctx,o);else block(ctx,o.x,o.y,o.z);
  }
  for(const [i,p] of players.entries()){
    p.hit=Math.max(0,p.hit-dt);p.cool=Math.max(0,p.cool-dt);p.dash=Math.max(0,p.dash-dt);
    if((p.mask&16)&&!p.cool){p.dash=.52;p.cool=2.7;}
    const dx=Number(!!(p.mask&2))-Number(!!(p.mask&8));
    const dy=Number(!!(p.mask&1))-Number(!!(p.mask&4));
    p.x=clamp(p.x+dx*dt*4.2,-3.05,3.05);
    p.y=clamp(p.y+dy*dt*3.6,-1.55,1.55);
    for(const o of world.objects){
      if(o.z>4.7||o.seen.has(i))continue;
      o.seen.add(i);
      if(distance(o,p)>.84){if(o.kind==='gate')p.chain=0;continue;}
      if(o.kind==='gate'){p.chain++;p.score+=3+Math.min(4,p.chain-1);p.flash=.65;}
      else if(!p.dash){p.score=Math.max(0,p.score-2);p.hit=.5;p.chain=0;}
    }
    const x=p.x,y=p.y,z=4+i*.015;
    const hull=p.hit?'#ff7994':colors[i];
    polygon(ctx,[[x,y+.27,z-.3],[x-.37,y-.18,z+.15],[x,y-.09,z+.28],[x+.37,y-.18,z+.15]],hull,'#ffffff');
    if(p.dash)gate(ctx,{x,y,z});
    ctx.fillStyle='#fff8ed';ctx.font='bold 15px system-ui';
    ctx.fillText(String(i+1),...projection(x+.36,y-.19,z));
  }
}

function rebound(ctx,players,time,dt,world){
  const p=players[0];
  if(!world.ball){
    world.ball={x:W/2,y:462,vx:68,vy:-420};
    world.lives=3;
    world.paddle=W/2;
    world.bricks=Array.from({length:30},(_,i)=>({
      x:148+i%10*67,y:89+Math.floor(i/10)*35,
      hp:i<10?2:1,metal:i<10,
    }));
  }
  const b=world.ball;
  const direction=Number(!!(p.mask&2))-Number(!!(p.mask&8));
  world.paddle=clamp(world.paddle+direction*dt*530,66,W-66);
  p.cool=Math.max(0,p.cool-dt);
  if(p.mask&16&&!p.cool&&Math.abs(b.x-world.paddle)<155&&b.y>310){
    b.vy=-Math.max(450,Math.abs(b.vy));
    b.vx=(b.x-world.paddle)*3+direction*100;
    p.cool=2;
  }
  const steps=Math.max(1,Math.ceil(dt*180));
  for(let i=0;i<steps;i++){
    const oldY=b.y;
    b.x+=b.vx*dt/steps;
    b.y+=b.vy*dt/steps;
    if(b.x<36||b.x>W-36){b.x=clamp(b.x,36,W-36);b.vx*=-1;}
    if(b.y<42){b.y=42;b.vy=Math.abs(b.vy);}
    if(b.vy>0&&oldY<=480&&b.y>=480&&Math.abs(b.x-world.paddle)<70){
      b.vx=clamp((b.x-world.paddle)*6+direction*70,-425,425);
      b.vy=-Math.min(620,Math.abs(b.vy)+11);
    }
    const hit=world.bricks.find(tile=>tile.hp>0&&b.x>=tile.x-8&&b.x<=tile.x+64&&b.y>=tile.y-8&&b.y<=tile.y+28);
    if(hit){
      hit.hp--;b.y=oldY;b.vy*=-1;
      p.score+=hit.hp?2:10;
      if(!hit.hp)p.chain++;
    }
    if(b.y>H+12){
      world.lives--;p.chain=0;
      Object.assign(b,{x:world.paddle,y:460,vx:60,vy:-400});
      break;
    }
  }
  const clear=world.bricks.every(tile=>!tile.hp);
  if(clear&&!world.ended)p.score+=100;
  world.ended=!world.lives||clear;
  const background=ctx.createLinearGradient(0,0,W,H);
  background.addColorStop(0,'#21133b');background.addColorStop(1,'#101a31');
  ctx.fillStyle=background;ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='#7f5b94';ctx.lineWidth=2;ctx.strokeRect(28,34,W-56,490);
  for(const tile of world.bricks){
    if(!tile.hp)continue;
    ctx.fillStyle=tile.hp===2?'#a997e8':tile.metal?'#e586b8':'#ffb48f';
    ctx.fillRect(tile.x,tile.y,56,20);
    ctx.fillStyle='#ffffff70';ctx.fillRect(tile.x+4,tile.y+3,48,3);
  }
  ctx.fillStyle=p.cool?'#9b8bb4':'#e7fa8d';
  ctx.fillRect(world.paddle-64,487,128,13);
  ctx.shadowColor='#ffc2a4';ctx.shadowBlur=18;
  ctx.fillStyle='#fff5e5';ctx.beginPath();ctx.arc(b.x,b.y,8,0,Math.PI*2);ctx.fill();
  ctx.shadowBlur=0;
}

export function runArcade({canvas,hud,game,roster,finish}){
  const ctx=canvas.getContext('2d');
  const bases=[{x:78,y:90},{x:882,y:450},{x:882,y:90},{x:78,y:450}];
  const world={bases};
  const players=roster.map((p,i)=>({...p,...(game==='storm'?bases[i]:{x:(i-(roster.length-1)/2)*.7,y:0}),mask:0,score:0,hit:0,dash:0,cool:0,carry:null,last:0,chain:0,flash:0}));
  const duration={storm:45,neon:40,rebound:55}[game];
  const scene={storm,neon,rebound}[game];
  let frame,elapsed=0,previous=performance.now(),keyboard=0,lastHud='',done=false;
  function key(e){
    if(!keys[e.code]||e.target.matches?.('input,select,textarea')||(e.code==='Space'&&e.target.matches?.('button')))return;
    e.preventDefault();
    if(e.type==='keydown')keyboard|=keys[e.code];else keyboard&=~keys[e.code];
  }
  function blur(){keyboard=0;}
  window.addEventListener('keydown',key);window.addEventListener('keyup',key);window.addEventListener('blur',blur);
  function draw(now){
    const dt=clamp((now-previous)/1000,0,.05);previous=now;elapsed+=dt;
    for(const [i,p] of players.entries())p.mask=(now-p.last<650?p.remote??0:0)|(i===0?keyboard:0);
    scene(ctx,players,elapsed,dt,world);
    const message=Math.max(0,Math.ceil(duration-elapsed))+' giây · '+players.map((p,i)=>(i+1)+'. '+p.name+' '+p.score+(p.chain>=2?' · Chuỗi ×'+p.chain:'')).join('  ·  ')+(world.lives!==undefined?' · '+world.lives+' bóng':'');
    if(message!==lastHud){hud.textContent=message;lastHud=message;}
    if(elapsed>=duration||world.ended){done=true;finish(players.map(p=>p.score));}
    else frame=requestAnimationFrame(draw);
  }
  frame=requestAnimationFrame(draw);
  return {
    input(id,mask){
      const p=players.find(p=>p.id===id);if(p&&!done){p.remote=mask;p.last=performance.now();}
    },
    stop(){
      cancelAnimationFrame(frame);window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);window.removeEventListener('blur',blur);
    },
  };
}

export function mountPad(root,send){
  const fingers=new Map();
  function emit(){
    let mask=0;for(const value of fingers.values())mask|=value;send(mask);
  }
  function down(e){
    const button=e.target.closest('[data-key]');
    if(!button)return;
    e.preventDefault();button.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,Number(button.dataset.key));button.classList.add('held');emit();
  }
  function up(e){
    if(!fingers.has(e.pointerId))return;
    fingers.delete(e.pointerId);
    if(![...fingers.values()].includes(Number(e.target.dataset.key)))e.target.classList.remove('held');
    emit();
  }
  function clear(){fingers.clear();for(const b of root.querySelectorAll('.held'))b.classList.remove('held');emit();}
  root.addEventListener('pointerdown',down);
  for(const event of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(event,up);
  window.addEventListener('blur',clear);
  const timer=setInterval(()=>{if(fingers.size)emit();},120);
  return ()=>{clearInterval(timer);window.removeEventListener('blur',clear);clear();};
}
