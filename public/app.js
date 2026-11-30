import {catalog,games} from './catalog.js';
import {roomLink} from './link.js';
import {runArcade,mountPad,actionLabel} from './arcade.js';

const app=document.querySelector('#app'), notice=document.querySelector('#notice');
const params=new URLSearchParams(location.search);
const roomCode=/^[A-Z2-9]{5}$/;
let code=(params.get('join')||params.get('room')||'').toUpperCase();
if(!roomCode.test(code))code='';
let token=sessionStorage.getItem('seat:'+code), state, revealed=false, busy=false, drawing=null, stopLink;
let status='reconnecting', rtt=null, seats=null, pending=null, editing=false;
let stopArcade, arena;
const connection=document.querySelector('header span');
const colors=['#c4aeff','#ffbc95','#d9f477','#8bd9ff','#ff9db6','#7fe0bb','#ffe285','#a8b5ff','#ffa9ec'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(label,move,value,extra='')=>'<button type="button" data-move="'+move+'"'+(value===undefined?'':' data-value="'+esc(JSON.stringify(value))+'"')+' '+extra+'>'+esc(label)+'</button>';
const player=(s,i)=>s.players[i]?.name??'';
const panel=(title,body)=>'<section class="panel"><h2>'+esc(title)+'</h2>'+body+'</section>';

function gallery(s){
  return '<section class="library" id="library"><div class="section-head"><h2>'+(s?'Thư viện trò chơi':'Chơi một mình')+'</h2><span>'+catalog.length+' game</span></div><div class="catalog">'+catalog.map(g=>
    '<article class="tile '+g.color+(s?.game===g.id?' selected':'')+'"><img class="cover screenshot" src="/covers/'+g.id+'-cover.webp" alt="" width="960" height="540"><div class="tile-content"><small>'+g.genre+' · '+(g.min===g.max?g.min:g.min+'–'+g.max)+' người</small><h3>'+g.title+'</h3><p>'+g.description+'</p>'+
    (!s?button('Chơi '+g.title,'solo',g.id):s.leader?button(s.game===g.id?'Đang chọn':'Chọn game','select',g.id,s.game===g.id?'disabled':'class="alt"'):'')+'</div></article>').join('')+'</div></section>';
}

function home(){
  clearArcade();
  state=null;
  connection.className='';
  connection.textContent='Party console';
  if(code&&new URLSearchParams(location.search).has('join')){
    app.innerHTML='<section class="hero controller"><span class="eyebrow">TAY CẦM · PHÒNG '+esc(code)+'</span><h1>Tham gia phòng</h1><p>Tên này sẽ xuất hiện trên màn hình chung.</p></section><form class="panel join"><label>Mã phòng<input name="code" required minlength="5" maxlength="5" pattern="[A-Za-z2-9]{5}" value="'+esc(code)+'"></label><label>Tên của bạn<input name="name" required maxlength="24" autocomplete="nickname"></label><div class="actions"><button>Vào phòng</button><a href="/">Trang chủ</a></div></form>';
    app.querySelector('[name=name]').focus();
    return;
  }
  app.innerHTML='<section class="hero landing"><div><span class="eyebrow">TV + ĐIỆN THOẠI</span><h1>Tụ tập.<br>Chơi chung.</h1><p>Một màn hình cho cả nhóm. Mỗi người dùng điện thoại của mình để chơi.</p><div class="actions">'+button('Tạo phòng trên màn hình này','create')+'<a href="#join">Nhập mã phòng</a></div></div><div class="party-art" aria-hidden="true"><span>✦</span><span>✣</span><span>◉</span></div></section>'+
    '<form class="panel join" id="join"><h2>Tay cầm điện thoại</h2><div class="form-grid"><label>Mã phòng<input name="code" required minlength="5" maxlength="5" pattern="[A-Za-z2-9]{5}" autocapitalize="characters" value="'+esc(code)+'"></label><label>Tên của bạn<input name="name" required maxlength="24" autocomplete="nickname"></label><button>Vào phòng</button></div></form>'+
    gallery();
  if(params.has('join')&&code) document.querySelector('[name=name]').focus();
}

async function api(path,body){
  const response=await fetch(path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000)});
  const data=await response.json();
  if(!response.ok){const err=new Error(data);err.status=response.status;throw err;}
  return data;
}
function enter(c,t,role){
  code=c;token=t;sessionStorage.setItem('seat:'+code,t);
  history.replaceState(null,'','/?'+role+'='+code);
  connectRoom();
}
function exitRoom(){
  stopLink?.();
  sessionStorage.removeItem('seat:'+code);token=null;code='';
  pending=null;editing=false;
  history.replaceState(null,'','/');home();
}
function quality(ms){
  if(ms===null)return 'Đang đo';
  return ms+' ms · '+(ms<60?'Tốt':ms<150?'Ổn định':'Chậm');
}
function showNetwork(){
  if(!token)return;
  const label=status==='live'?'WebSocket':status==='backup'?'Dự phòng HTTP':'Đang kết nối lại';
  connection.className='connection';
  connection.dataset.quality=status==='reconnecting'?'offline':rtt!==null&&rtt>=150?'slow':status;
  connection.textContent=label+(status!=='reconnecting'?' · '+quality(rtt):'');
  connection.title='Thời gian khứ hồi từ thiết bị này đến máy chủ phòng (RTT)';
  const warning=app.querySelector('[data-arcade-link]');
  if(warning)warning.hidden=status==='live';
  for(const row of app.querySelectorAll('[data-seat-link]')){
    const id=row.dataset.seatLink;
    row.textContent=seats===null?'Chưa có dữ liệu':Object.hasOwn(seats,id)?quality(seats[id]):'Không thấy WebSocket';
  }
}
function connectRoom(){
  stopLink?.();
  seats=null;status='reconnecting';rtt=null;showNetwork();
  stopLink=roomLink({
    path:route('live'),token,read:()=>api(route('state')),onState:receive,
    onHealth:sample=>{seats=sample;showNetwork();},
    onStatus:(mode,ms)=>{status=mode;rtt=ms;showNetwork();},
    onInput:({seat,round,mask})=>{if(state?.round===round)arena?.input(seat,mask);},
    onExpired:()=>{exitRoom();notice.textContent='Phòng đã hết hạn hoặc chỗ của bạn đã bị bỏ.';},
  });
}
function lobby(s,g){
  const allowed=g.available&&s.players.length>=g.min&&s.players.length<=g.max;
  const action=s.leader?button('Bắt đầu ván','start',undefined,allowed?'':'disabled'):'<p>Đang chờ trưởng phòng bắt đầu.</p>';
  const gameInfo='<p>'+g.description+'</p><p>'+g.min+'–'+g.max+' người · '+(allowed?'Đủ người để bắt đầu':'Chưa đủ số người phù hợp')+'</p>';
  if(!s.host){
    const seat=s.players.findIndex(p=>p.id===s.me);
    const name=player(s,seat);
    const rename=editing?'<form data-play="rename"><label>Tên mới<input name="name" required maxlength="24" value="'+esc(name)+'"></label><div class="actions"><button>Lưu tên</button>'+button('Hủy','edit',undefined,'class="alt"')+'</div></form>':button('Đổi tên','edit',undefined,'class="alt"');
    const controls=s.leader
      ? s.menuOpen
        ? '<div class="picker" aria-label="Chọn trò chơi">'+button('‹','cycle',-1,'aria-label="Game trước"')+'<span>'+g.genre+'</span>'+button('›','cycle',1,'aria-label="Game tiếp theo"')+'</div><div class="actions">'+action+button(s.inviteOpen?'Đóng QR trên TV':'Hiện QR trên TV','invite',!s.inviteOpen,'class="alt"')+button('Về sảnh','menu',false,'class="alt"')+'</div>'
        : '<p>Bạn điều khiển menu trên màn hình chung.</p>'+button('Vào chọn game','menu',true)
      : '<p>'+esc(player(s,0))+' đang điều khiển menu trên màn hình chung.</p>';
    return '<section class="hero room-hero controller"><div class="seat-mark" style="--seat:'+colors[seat]+'" aria-hidden="true">'+esc(name.slice(0,1).toLocaleUpperCase('vi'))+'</div><span class="eyebrow">GHẾ '+(seat+1)+' · PHÒNG <strong>'+esc(code)+'</strong></span><h1>Chào '+esc(name)+'!</h1>'+rename+'</section>'+
      panel(s.menuOpen?g.title:'Đã vào phòng', (s.menuOpen?gameInfo:'')+controls+'<div class="actions">'+button('Rời phòng','leave',undefined,'class="alt"')+'</div>');
  }
  const qr='<img class="qr" width="216" height="216" src="/api/'+code+'/qr" alt="Mã QR vào phòng">';
  const invite='<div class="invite">'+qr+'<div><p>Quét QR bằng điện thoại hoặc nhập mã phòng trên '+esc(location.host)+'.</p><div class="room-digits" aria-label="Mã phòng '+esc(code)+'">'+[...code].map(c=>'<kbd>'+c+'</kbd>').join('')+'</div><div class="actions">'+button('Sao chép liên kết','copy',undefined,'class="alt"')+'</div></div></div>';
  const hero=s.menuOpen
    ? '<section class="hero room-hero menu-hero '+g.color+'"><span class="eyebrow">PHÒNG <strong>'+esc(code)+'</strong> · '+g.genre+'</span><div class="menu-icon" aria-hidden="true">'+g.icon+'</div><h1>'+g.title+'</h1><p>'+g.description+'</p><div class="actions">'+action+button(s.inviteOpen?'Đóng QR':'Kết nối điện thoại','invite',!s.inviteOpen,'class="alt"')+button('Về sảnh','menu',false,'class="alt"')+button('Toàn màn hình','full',undefined,'class="alt"')+'</div></section>'
    : '<section class="hero room-hero"><span class="eyebrow">MÀN HÌNH PARTY · '+s.players.length+'/9 NGƯỜI</span><h1>Phòng <strong>'+esc(code)+'</strong></h1>'+invite+'<div class="actions">'+button('Vào chọn game','menu',true,s.players.length?'':'disabled')+button('Toàn màn hình','full',undefined,'class="alt"')+'</div></section>';
  return hero+(s.menuOpen&&s.inviteOpen?panel('Kết nối điện thoại',invite+button('Đóng mã QR','invite',false,'class="alt"')):'')+'<div class="cards">'+
    (s.menuOpen?panel('Số người chơi',gameInfo):panel('Chuẩn bị chơi','<p>Điện thoại vào đầu tiên điều khiển menu. Nhóm có thể mời thêm người trước khi bắt đầu ván.</p>'))+
    panel('Tay cầm trong phòng',s.players.length?'<ol class="roster">'+s.players.map((p,i)=>'<li><span class="dot" style="--seat:'+colors[i]+'"></span><div>'+esc(p.name)+(i===0?' <small>Trưởng phòng</small>':'')+'<small class="seat-link" data-seat-link="'+p.id+'"></small></div>'+button('Bỏ','remove',p.id,'class="quiet" aria-label="Bỏ '+esc(p.name)+' khỏi phòng"')+'</li>').join('')+'</ol>':'<p>Chưa có ai vào phòng.</p>')+'</div>'+(s.menuOpen?gallery(s):'');
}

function spy(s){
  if(s.phase==='result')return [s.caught?'Đã tìm ra nằm vùng!':'Nằm vùng thắng!','Người nằm vùng là '+s.spy+'. Từ bí mật là '+s.word+'.',''];
  if(s.phase==='talk')return ['Mỗi người nói một gợi ý','Liên hệ đến từ bí mật mà không đọc nguyên từ.',
    (!s.host?button(revealed?'Ẩn thẻ':'Xem thẻ riêng','reveal')+(revealed?'<h3 class="private">'+esc(s.clue)+'</h3>':''):'')+(s.leader?button('Mở bỏ phiếu','poll',undefined,'class="alt"'):'')];
  return ['Ai đáng nghi nhất?',s.count+'/'+s.players.length+' người đã bỏ phiếu. Nếu hòa, nằm vùng thắng.',
    s.host?'':s.voted?'Bạn đã bỏ phiếu.':s.players.filter(p=>p.id!==s.me).map(p=>button(p.name,'vote',p.id)).join('')];
}

function grid(s,i){
  const v=s.view, size=s.game==='hide'?5:7;
  return '<div class="board" style="--size:'+size+'">'+Array.from({length:size*size},(_,n)=>{
    const owner=v.board?.[n]??v.pawns?.indexOf(n)??-1;
    const text=n===v.position?(s.game==='carry'?'▣':'●'):n===v.goal?'◎':v.walls?.includes(n)?'×':owner>=0?String(owner+1):s.game==='football'&&[21,27].includes(n)?'▤':s.game==='hide'?String(n+1):'·';
    const legal=v.board?.[n]===-1&&[n>=7?n-7:-1,n<42?n+7:-1,n%7?n-1:-1,n%7<6?n+1:-1].some(index=>v.board[index]===i);
    const canTap=s.phase==='play'&&!s.host&&((s.game==='territory'&&i===v.active&&legal)||(s.game==='hide'&&!v.submitted&&(v.ready||i===v.active)));
    return canTap?button(text,'play',n,'aria-label="Ô '+(n+1)+'"'):'<span style="--cell:'+(colors[owner]??'#2c2a40')+';--cell-ink:'+(owner>=0?'#121023':'#f7f2ff')+'">'+text+'</span>';
  }).join('')+'</div>';
}
function mini(s){
  const v=s.view, i=s.players.findIndex(p=>p.id===s.me), active=i===v.active, g=games[s.game];
  const score='<ul class="scores">'+s.players.map((p,n)=>'<li><span class="dot" style="--seat:'+colors[n]+'"></span>'+esc(p.name)+' <b>'+v.scores[n]+'</b></li>').join('')+'</ul>';
  if(s.phase==='result'){
    if(s.game==='football')return ['Kết thúc trận','Đội Tím '+v.teams[0]+' – '+v.teams[1]+' Đội Cam',''];
    if(s.game==='talk')return ['Hết lượt chia sẻ','Cảm ơn cả nhóm đã tham gia.',''];
    if(typeof v.won==='boolean')return [v.won?'Cả đội thành công!':'Thử thách kết thúc',g.description,''];
    const top=Math.max(...v.scores);
    return ['Kết quả ván chơi','Dẫn đầu · '+s.players.filter((_,n)=>v.scores[n]===top).map(p=>p.name).join(', '),score];
  }
  const choices=values=>values.map((choice,n)=>button(choice,'play',n)).join('');
  const wait='<p>Đã có '+v.answered+'/'+s.players.length+' lượt gửi.</p>';
  const action=html=>s.host||v.submitted?wait:html;
  const turn=where=>where+' · Lượt của '+player(s,v.active);
  let title=g.title, detail=g.description, content='';
  switch(s.game){
    case 'quiz': case 'friends':
      title=v.question; detail=s.game==='friends'?'Dự đoán lựa chọn của '+player(s,v.active)+'.':'Chọn đáp án trên tay cầm.';
      content=action(choices(v.choices))+(s.host?'<ol class="question-options">'+v.choices.map(c=>'<li>'+esc(c)+'</li>').join('')+'</ol>':'')+score;break;
    case 'geo':
      title='Định vị '+v.question; detail='Nhập vĩ độ và kinh độ. Càng gần càng nhiều điểm.';
      content=action('<form data-play="geo"><label>Vĩ độ<input name="lat" type="number" min="-90" max="90" step="any" required></label><label>Kinh độ<input name="lon" type="number" min="-180" max="180" step="any" required></label><button>Gửi tọa độ</button></form>')+score;break;
    case 'draw':
      title=player(s,v.active)+' đang vẽ'; detail='Nhìn bảng và đoán từ.';
      content='<canvas width="800" height="420" aria-label="Bảng vẽ" data-ink="'+active+'"></canvas>'+
        (s.host?wait:active?'<p>Từ của bạn · <strong>'+esc(v.secret)+'</strong></p>':v.submitted?'<p>Bạn đã đoán đúng.</p>':'<form data-play="guess"><label>Đoán từ<input name="guess" maxlength="60" required></label><button>Gửi dự đoán</button></form>')+
        (s.leader?button('Sang lượt vẽ','advance',undefined,'class="alt"'):'')+score;break;
    case 'talk':
      title=v.question;detail=turn('Chia sẻ hoặc bỏ qua');
      content=active?button('Chuyển lượt','play',0):s.leader?button('Chuyển lượt','advance'):'';break;
    case 'beat':
      title='Nhớ nhịp trên TV';detail='Gõ lại năm phách theo đúng thứ tự.';
      content=(s.host?'<p class="pattern">'+esc(v.pattern.split('').join(' · '))+'</p>':'')+action('<form data-play="beat"><label>Chuỗi A, B, C<input name="beat" maxlength="5" pattern="[ABCabc]{5}" autocomplete="off" required></label><button>Gửi chuỗi</button></form>')+score;break;
    case 'territory': case 'carry': case 'football':
      detail=turn(s.game==='football'?'Tím '+v.teams[0]+' – '+v.teams[1]+' Cam':g.description);
      content=grid(s,i)+(s.game!=='territory'&&active?choices(['↑','→','↓','←']):'')+(s.game==='territory'?score:'');break;
    case 'hide':
      title=v.ready?'Tìm đèn hiệu':player(s,v.active)+' đang giấu đèn';
      detail=active?(v.ready?'Đèn hiệu đã được đặt.':'Chọn một ô để giấu đèn.'):'Chọn một ô để dò đèn khi người giấu đã sẵn sàng.';
      content=grid(s,i)+wait+score;break;
    case 'duel':
      detail='Đòn thắng Nạp lực. Đỡ thắng Đòn. Nạp lực thắng Đỡ.';
      content=action(choices(['Đòn','Đỡ','Nạp lực']))+score;break;
    case 'rally':
      detail='Tránh làn '+(v.hazard+1)+'. Đổi làn ở tốc độ cao chỉ tiến một ô. Về đích ở 10 điểm hoặc sau 6 chặng.';
      content=action('<form data-play="rally"><label>Làn<select name="lane"><option value="0">1</option><option value="1">2</option><option value="2">3</option></select></label><label>Tốc độ<select name="speed"><option value="0">Chậm · 1 ô</option><option value="1">Vừa · 2 ô</option><option value="2">Nhanh · 3 ô</option></select></label><button>Chốt chặng</button></form>')+score;break;
    case 'rescue':
      detail=turn('Còn '+v.lives+' lỗi cho phép');
      content=(s.host?'<p class="pattern">'+esc(v.pattern)+'</p>':'')+(active?choices(['↑','→','↓','←']):'');break;
    case 'defense':
      detail='Thiên thạch đến tuyến '+v.danger.map(n=>n+1).join(' và ')+'. Căn cứ còn '+v.lives+' máu.';
      content=action(choices(['Tuyến 1','Tuyến 2','Tuyến 3','Tuyến 4']));break;
  }
  return [title,detail,content];
}
function render(s){
  clearArcade();
  const g=games[s.game];
  if(s.phase==='lobby'){app.innerHTML=lobby(s,g);showNetwork();return;}
  if(g.arcade&&s.phase==='play'){arcadeView(g,s);showNetwork();return;}
  const [title,detail,content]=s.game==='spy'?spy(s):mini(s);
  const role=s.host?'Màn hình party':'Tay cầm · '+s.players.find(p=>p.id===s.me)?.name;
  app.innerHTML='<section class="hero round-hero"><span class="eyebrow">'+esc(g.title)+' · VÁN '+s.round+'</span><h1>'+esc(title)+'</h1><p>'+esc(detail)+'</p></section>'+
    panel(role,'<div class="game-content">'+content+'</div>'+(s.leader?'<div class="actions">'+button(s.phase==='result'?'Về sảnh chơi tiếp':'Dừng ván','reset',undefined,'class="alt"')+'</div>':''))+
    (s.host?'<section class="network-strip" aria-label="Đường truyền tay cầm">'+s.players.map(p=>'<div><strong>'+esc(p.name)+'</strong><small class="seat-link" data-seat-link="'+p.id+'"></small></div>').join('')+'</section>':'');
  showNetwork();
  paint();
}
function clearArcade(){
  stopArcade?.();stopArcade=null;
  arena?.stop();arena=null;
}
function padMarkup(g){
  const direction=g.id==='rebound'
    ? '<button data-key="8" aria-label="Trái">←</button><button data-key="2" aria-label="Phải">→</button>'
    : '<button data-key="1" aria-label="Lên">↑</button><button data-key="8" aria-label="Trái">←</button><button data-key="4" aria-label="Xuống">↓</button><button data-key="2" aria-label="Phải">→</button>';
  return '<div class="arcade-pad" aria-label="Tay cầm">'+direction+'<button data-key="16">'+actionLabel[g.id]+'</button></div>';
}
function arcadeView(g,s){
  const solo=!s;
  if(s&&!s.host){
    app.innerHTML=panel(g.title,'<p>Nhìn màn hình chung. Giữ phím để di chuyển.</p><p data-arcade-link>Tay cầm đang chờ kết nối WebSocket.</p>'+padMarkup(g)+(s.leader?button('Dừng ván','reset',undefined,'class="alt"'):''));
    stopArcade=mountPad(app.querySelector('.arcade-pad'),mask=>stopLink?.sendInput(s.round,mask));
    return;
  }
  app.innerHTML='<section class="panel arcade-stage"><div class="arcade-header"><div><h2>'+g.title+'</h2><p id="arcade-hud"></p></div>'+button(solo?'Về trang chủ':'Dừng ván',solo?'home':'reset',undefined,'class="alt"')+'</div>'+
    '<canvas class="arena" width="960" height="540" aria-label="'+g.title+'"></canvas><p>'+g.description+' Phím mũi tên hoặc WASD để di chuyển. Space · '+actionLabel[g.id]+'.</p>'+(solo?padMarkup(g):'')+'</section>';
  arena=runArcade({
    canvas:app.querySelector('.arena'),hud:app.querySelector('#arcade-hud'),game:g.id,
    roster:solo?[{id:'solo',name:'Bạn'}]:s.players,
    finish:scores=>{
      if(!solo){
        guarded(async()=>{
          try{await move('finish',scores);}
          catch(error){
            const retry=button('Gửi lại kết quả','finish',scores);
            app.querySelector('#arcade-hud')?.insertAdjacentHTML('afterend',retry);
            throw error;
          }
        });
        return;
      }
      clearArcade();
      let best=scores[0];
      try{
        best=Math.max(Number(localStorage.getItem('best:'+g.id))||0,best);
        localStorage.setItem('best:'+g.id,String(best));
      }catch{}
      app.innerHTML=panel(g.title,'<p>Điểm của bạn · <strong>'+scores[0]+'</strong></p><p>Kỷ lục trên thiết bị này · '+best+'</p><div class="actions">'+button('Chơi lại','solo',g.id)+button('Về trang chủ','home',undefined,'class="alt"')+'</div>');
    },
  });
  if(solo)stopArcade=mountPad(app.querySelector('.arcade-pad'),mask=>arena?.input('solo',mask));
}
function paint(extra){
  const canvas=app.querySelector('canvas');
  if(!canvas)return;
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,800,420);ctx.lineWidth=5;ctx.lineCap='round';ctx.strokeStyle='#262135';
  for(const points of [...state.view.strokes,...(extra?[extra]:[])]){
    ctx.beginPath();points.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo'](x*.8,y*.42));ctx.stroke();
  }
}
function receive(s){
  if((state?.revision??-1)>=s.revision)return;
  const sameTurn=state?.phase===s.phase&&state?.view?.step===s.view?.step;
  if(sameTurn&&(drawing||app.querySelector('form')?.contains(document.activeElement))){
    if(!pending||s.revision>pending.revision)pending=s;
    return;
  }
  if(!sameTurn||state?.round!==s.round){revealed=false;editing=false;drawing=null;pending=null;}
  state=s;render(s);
}
function flushState(){
  if(!pending)return;
  const saved=pending;pending=null;receive(saved);
}
const route=action=>'/api/'+code+'/'+action;
async function guarded(fn){
  if(busy)return;
  busy=true;notice.textContent='';
  try{await fn();}
  catch(e){
    notice.textContent=e.message;
    if([403,404].includes(e.status)&&token)exitRoom();
  }finally{busy=false;flushState();}
}
async function move(name,value){
  const body={move:name,value,target:value,phase:state.phase,round:state.round,step:state.view?.step};
  const s=await api(route('act'),body);
  if(name==='leave')exitRoom();
  else receive(s);
}
app.addEventListener('submit',e=>{
  e.preventDefault();
  const data=new FormData(e.target);
  const kind=e.target.dataset.play;
  guarded(async()=>{
    if(kind==='rename'){
      document.activeElement?.blur();
      await move('rename',data.get('name'));
      if(state?.phase==='lobby'){editing=false;render(state);}
    }else if(kind){
      const values={geo:[Number(data.get('lat')),Number(data.get('lon'))],rally:[Number(data.get('lane')),Number(data.get('speed'))],beat:data.get('beat')?.toUpperCase(),guess:data.get('guess')};
      document.activeElement?.blur();
      await move('play',values[kind]);
      if(kind==='guess'&&!state.view.submitted){notice.textContent='Chưa đúng. Hãy thử từ khác.';e.target.reset();}
    }else{
      const c=data.get('code').trim().toUpperCase();
      const result=await api('/api/'+c+'/join',{name:data.get('name')});
      enter(c,result.token,'join');
    }
  });
});
app.addEventListener('click',e=>{
  const b=e.target.closest('[data-move]');if(!b)return;
  guarded(async()=>{
    const m=b.dataset.move, value=b.dataset.value&&JSON.parse(b.dataset.value);
    if(m==='create'){const r=await api('/api/create',{});enter(r.code,r.token,'room');}
    else if(m==='solo'){clearArcade();arcadeView(games[value]);}
    else if(m==='home'){home();}
    else if(m==='cycle'){
      const available=catalog.filter(game=>game.available&&state.players.length>=game.min&&state.players.length<=game.max);
      const list=available.length?available:catalog.filter(game=>game.available);
      const index=list.findIndex(game=>game.id===state.game);
      await move('select',list[index<0?(value>0?0:list.length-1):(index+value+list.length)%list.length].id);
    }
    else if(m==='edit'){editing=!editing;render(state);if(editing)app.querySelector('[name=name]').focus();}
    else if(m==='reveal'){revealed=!revealed;render(state);}
    else if(m==='full'){if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    else if(m==='copy'){
      const link=location.origin+'/?join='+code;
      if(navigator.clipboard){await navigator.clipboard.writeText(link);notice.textContent='Đã sao chép liên kết.';}
      else window.prompt('Sao chép liên kết vào phòng',link);
    }
    else if(m!=='reset'||state.phase==='result'||confirm('Dừng ván hiện tại và về sảnh?'))await move(m,value);
  });
});
function point(e){
  const rect=e.target.getBoundingClientRect();
  return [e.clientX-rect.left,e.clientY-rect.top].map((v,i)=>Math.max(0,Math.min(1000,Math.round(v*1000/(i?rect.height:rect.width)))));
}
app.addEventListener('pointerdown',e=>{
  if(e.target.dataset.ink!=='true'||busy||drawing)return;
  e.target.setPointerCapture(e.pointerId);drawing={id:e.pointerId,points:[point(e)]};
});
app.addEventListener('pointermove',e=>{
  if(drawing?.id!==e.pointerId||drawing.points.length>=119)return;
  drawing.points.push(point(e));paint(drawing.points);
});
app.addEventListener('pointerup',e=>{
  if(drawing?.id!==e.pointerId)return;
  const points=[...drawing.points,point(e)];drawing=null;
  guarded(async()=>{try{await move('play',points);}finally{paint();}});
});
app.addEventListener('pointercancel',()=>{drawing=null;flushState();paint();});
app.addEventListener('focusout',()=>setTimeout(()=>{if(!busy)flushState();},0));
home();
if(token)connectRoom();
