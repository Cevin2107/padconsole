import QRCode from 'qrcode/lib/core/qrcode.js';
import {games} from './public/catalog.js';
import {begin, play, gameView} from './gameplay.js';

const words = ['Bánh mì', 'Đèn lồng', 'Sân bay', 'Cơn mưa', 'Ống hút', 'Rạp phim', 'Bể bơi', 'Xe đạp', 'Cà phê', 'La bàn', 'Cánh diều', 'Bắp rang', 'Áo mưa', 'Thang máy', 'Kem dừa', 'Đồng hồ'];
const json = (value, status = 200) => Response.json(value, {status, headers:{'Cache-Control':'no-store'}});
const pick = items => items[crypto.getRandomValues(new Uint32Array(1))[0] % items.length];
function fail(message) { throw new Error(message); }

function snapshot(r,token) {
  if(r.phase==='lobby'&&!games[r.game]?.available)r.game='storm';
  const me=r.players.find(player=>player.token===token);
  const host=token===r.host;
  if(!host&&!me)return null;
  const state={
    revision:r.revision??0,game:r.game,menuOpen:!!r.menuOpen,inviteOpen:!!r.inviteOpen,
    view:gameView(r,me),phase:r.phase,round:r.round,
    players:r.players.map(({id,name})=>({id,name})),host,
    leader:host||me?.id===r.players[0]?.id,me:me?.id,
    voted:!!r.votes[me?.id],count:Object.keys(r.votes).length,
  };
  if(me&&r.phase==='talk')state.clue=me.id===r.spy?'Bạn là người nằm vùng':r.word;
  if(r.phase==='result'&&r.game==='spy'){
    const tally=r.players.map(p=>Object.values(r.votes).filter(id=>id===p.id).length);
    const high=Math.max(...tally);
    state.caught=tally.filter(n=>n===high).length===1&&r.players[tally.indexOf(high)].id===r.spy;
    state.spy=r.players.find(p=>p.id===r.spy).name;
    state.word=r.word;
  }
  return state;
}

function playerName(value,players) {
  const name=typeof value==='string'?value.trim().replace(/\s+/gu,' ').normalize('NFC'):'';
  if(!name||name.length>24)fail('Nhập tên từ 1 đến 24 ký tự.');
  if(players.some(p=>p.name.toLocaleLowerCase('vi')===name.toLocaleLowerCase('vi')))fail('Tên này đã có trong phòng.');
  return name;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if ((req.method==='POST'||req.headers.get('Upgrade'))&&req.headers.get('Origin')&&req.headers.get('Origin')!==url.origin) return json('Sai nguồn yêu cầu.',403);
    if (url.pathname === '/api/create' && req.method === 'POST') {
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = Array.from({length:5}, () => pick('ABCDEFGHJKLMNPQRSTUVWXYZ23456789')).join('');
        const res = await env.ROOMS.getByName(code).fetch('https://room/init',{method:'POST'});
        if (res.ok) return json({code, token:await res.text()});
      }
      return json('Hãy thử tạo phòng lại.',503);
    }
    const match = url.pathname.match(/^\/api\/([A-Z2-9]{5})\/(state|join|act|qr|live)$/);
    if (!match) return json('Không tìm thấy.',404);
    const [,code,action] = match;
    if (action === 'qr') {
      const m = QRCode.create(url.origin+'/?join='+code).modules;
      let path = '';
      for(let y=0;y<m.size;y++) for(let x=0;x<m.size;x++) if(m.get(y,x)) path+='M'+(x+4)+' '+(y+4)+'h1v1h-1z';
      return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(m.size+8)+' '+(m.size+8)+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+path+'"/></svg>',{headers:{'Content-Type':'image/svg+xml'}});
    }
    if(req.method !== (['state','live'].includes(action)?'GET':'POST')) return json('Sai phương thức.',405);
    return env.ROOMS.getByName(code).fetch(new Request('https://room/'+action,req));
  }
};

export class Room {
  constructor(ctx) {
    this.ctx=ctx;
    this.store=ctx.storage;
    this.lastInput=new WeakMap();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));
  }
  async alarm(){
    await this.store.deleteAll();
    for(const socket of this.ctx.getWebSockets())socket.close(4404,'Room expired');
  }
  send(socket,message){
    if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify(message));
  }
  sendState(socket,session,state){
    const arcade=state.phase==='play'&&games[state.game]?.arcade?state.round:0;
    if(session.arcade!==arcade)socket.serializeAttachment({...session,arcade});
    this.send(socket,{type:'state',state});
  }
  publishHealth(){
    const connections=this.ctx.getWebSockets().filter(s=>s.readyState===WebSocket.OPEN);
    const seats=Object.fromEntries(connections.map(s=>s.deserializeAttachment()).filter(a=>a?.seat).map(a=>[a.seat,a.ms??null]));
    for(const socket of connections){
      if(socket.deserializeAttachment()?.host)this.send(socket,{type:'health',seats});
    }
  }
  async webSocketMessage(socket,message){
    if(typeof message!=='string'||message.length>100){socket.close(1008,'Invalid message');return;}
    const session=socket.deserializeAttachment();
    if(session){
      const input=/^input:(\d{1,10}):([0-9]|[12][0-9]|3[01])$/.exec(message);
      if(input&&session.seat&&session.arcade&&Number(input[1])===session.arcade){
        const now=Date.now();
        if(Number(input[2])!==0&&now-(this.lastInput.get(socket)??0)<22)return;
        this.lastInput.set(socket,now);
        for(const other of this.ctx.getWebSockets()){
          const host=other.deserializeAttachment();
          if(host?.host&&host.arcade===session.arcade){
            this.send(other,{type:'input',seat:session.seat,round:session.arcade,mask:Number(input[2])});
          }
        }
        return;
      }
      const match=/^rtt:(\d{1,4})$/.exec(message);
      if(match&&session.seat&&Date.now()-(session.measuredAt??0)>=3000){
        socket.serializeAttachment({...session,ms:Number(match[1]),measuredAt:Date.now()});
        this.publishHealth();
      }
      return;
    }
    if(!/^seat:[0-9a-f-]{36}$/.test(message)){socket.close(4403,'Invalid session');return;}
    const token=message.slice(5);
    const room=await this.store.get('room');
    if(socket.deserializeAttachment()||socket.readyState!==WebSocket.OPEN)return;
    if(!room){socket.close(4404,'Room expired');return;}
    room.game??='storm';
    const state=snapshot(room,token);
    if(!state){socket.close(4403,'Invalid session');return;}
    const duplicates=this.ctx.getWebSockets().filter(s=>s.deserializeAttachment()?.token===token);
    for(const previous of duplicates.slice(0,Math.max(0,duplicates.length-2)))previous.close(1008,'Too many connections');
    this.sendState(socket,{token,host:state.host,seat:state.me},state);
    this.publishHealth();
  }
  webSocketClose(socket,code,reason){
    socket.close(code,reason);
    this.publishHealth();
  }
  async publish(){
    const sockets=this.ctx.getWebSockets();
    if(!sockets.length)return;
    const room=await this.store.get('room');
    if(!room)return;
    let changed=false;
    for(const socket of sockets){
      const session=socket.deserializeAttachment();
      if(!session||socket.readyState!==WebSocket.OPEN)continue;
      const state=snapshot(room,session.token);
      if(state)this.sendState(socket,session,state);
      else {socket.close(4403,'Seat removed');changed=true;}
    }
    if(changed)this.publishHealth();
  }
  async fetch(req) {
    const action = new URL(req.url).pathname.slice(1);
    if(action==='live'){
      if(req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return json('Yêu cầu WebSocket.',426);
      const sockets=this.ctx.getWebSockets().filter(s=>s.readyState===WebSocket.OPEN);
      if(sockets.length>=40||sockets.filter(s=>!s.deserializeAttachment()).length>=10)return json('Phòng đang bận.',429);
      const {0:client,1:server}=new WebSocketPair();
      this.ctx.acceptWebSocket(server);
      return new Response(null,{status:101,webSocket:client});
    }
    let body = {};
    if(['act','join'].includes(action)) {
      try {
        const payload = await req.text();
        if(payload.length > 12000) return json('Dữ liệu quá lớn.',413);
        body = JSON.parse(payload);
        if(!body || typeof body!=='object' || Array.isArray(body)) throw Error();
      } catch { return json('Dữ liệu không hợp lệ.',400); }
    }
    if(action==='init') {
      const host = crypto.randomUUID();
      const created = await this.store.transaction(async tx=>{
        if(await tx.get('room')) return false;
        await tx.put('room',{host,players:[],phase:'lobby',round:0,votes:{}});
        await tx.setAlarm(Date.now()+12*3600000);
        return true;
      });
      return created ? new Response(host) : json('Trùng mã.',409);
    }
    const token = req.headers.get('Authorization')?.replace(/^Bearer /,'');
    try {
      const response=await this.store.transaction(async tx=>{
        const r = await tx.get('room');
        if(!r) return json('Phòng không tồn tại hoặc đã hết hạn.',404);
        if(r.phase==='lobby'&&!games[r.game]?.available)r.game='storm';
        if(action==='join') {
          if(r.phase!=='lobby'||r.players.length>=9)fail('Phòng đã đầy hoặc đang chơi.');
          const name=playerName(body.name,r.players);
          const p = {name,id:crypto.randomUUID(),token:crypto.randomUUID()};
          r.players.push(p);
          r.revision=(r.revision??0)+1;
          await tx.put('room',r);
          return json({token:p.token});
        }
        const me = r.players.find(p=>p.token===token);
        const host = token===r.host;
        if(!me && !host) return json('Vui lòng vào lại phòng.',403);
        const leader = host || me?.id===r.players[0]?.id;
        if(action==='act'){
          if(body.round!==r.round || body.phase!==r.phase) fail('Phòng vừa chuyển bước. Hãy thử lại.');
          if(body.move==='leave' && me && r.phase==='lobby') {
            r.players=r.players.filter(p=>p.id!==me.id);
          } else if(body.move==='rename'&&me&&r.phase==='lobby'){
            me.name=playerName(body.value,r.players.filter(p=>p!==me));
          } else if(r.phase==='play'&&games[r.game]?.arcade&&body.move==='finish'&&host){
            if(!Array.isArray(body.value)||body.value.length!==r.players.length||!body.value.every(score=>Number.isInteger(score)&&score>=0&&score<=100000))fail('Điểm không hợp lệ.');
            r.data.scores=body.value;
            r.phase='result';
          } else if(r.phase==='play' && !games[r.game]?.arcade && ['play','advance'].includes(body.move)){
            play(r,me,leader,body);
          } else if(body.move==='vote' && me && r.phase==='vote'){
            if(r.votes[me.id] || body.target===me.id || !r.players.some(p=>p.id===body.target)) fail('Phiếu không hợp lệ.');
            r.votes[me.id]=body.target;
            if(Object.keys(r.votes).length===r.players.length) r.phase='result';
          } else {
            if(!leader) fail('Chỉ trưởng phòng được thao tác.');
            if(body.move==='invite'&&r.phase==='lobby'&&r.menuOpen&&typeof body.value==='boolean'){
              r.inviteOpen=body.value;
            } else if(body.move==='menu'&&r.phase==='lobby'&&typeof body.value==='boolean'){
              if(body.value&&!r.players.length)fail('Cần ít nhất một điện thoại để mở menu.');
              r.menuOpen=body.value;
              r.inviteOpen=false;
              const fits=game=>game.available&&r.players.length>=game.min&&r.players.length<=game.max;
              if(body.value&&!fits(games[r.game])){
                r.game=Object.values(games).find(fits)?.id??r.game;
              }
            } else if(body.move==='select' && r.phase==='lobby' && Object.hasOwn(games,body.value)&&games[body.value].available){
              r.game=body.value;
            } else if(body.move==='start' && r.phase==='lobby' && games[r.game].available && r.players.length>=games[r.game].min && r.players.length<=games[r.game].max){
              r.round++; r.votes={};r.inviteOpen=false;
              if(r.game==='spy'){
                r.phase='talk'; r.spy=pick(r.players).id; r.word=pick(words.filter(w=>w!==r.word));
              } else begin(r);
            } else if(body.move==='poll' && r.phase==='talk') r.phase='vote';
            else if(body.move==='reset' && r.phase!=='lobby') {r.phase='lobby';r.votes={};delete r.data;}
            else if(body.move==='remove' && host && r.phase==='lobby') r.players=r.players.filter(p=>p.id!==body.target);
            else fail('Thao tác chưa khả dụng.');
          }
          r.revision=(r.revision??0)+1;
          await tx.put('room',r);
        }
        return json(snapshot(r,token));
      });
      if(response.ok&&action!=='state')await this.publish().catch(error=>console.error('Room publish',error));
      return response;
    } catch(e){return json(e.message,400);}
  }
}
