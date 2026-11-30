import {games} from './public/catalog.js';

const questions = [
  ['Giấy được phát minh sớm ở đâu?', ['Ai Cập','Trung Quốc','Ý','Peru'],1],
  ['Một con bạch tuộc có mấy tim?', ['1','2','3','4'],2],
  ['Hành tinh nào có ngày dài hơn năm?', ['Kim Tinh','Hỏa Tinh','Hải Vương Tinh','Trái Đất'],0],
  ['Đơn vị nào đo tần số?', ['Watt','Kelvin','Pascal','Hertz'],3],
  ['Đàn nào thường có 88 phím?', ['Piano','Organ ống','Đàn bầu','Sáo'],0],
  ['Loài nào là động vật có vú?', ['Cá ngừ','Cá voi','Cá mập','Cá đuối'],1],
  ['Khí nào chiếm phần lớn khí quyển Trái Đất?', ['Oxy','Heli','Nitơ','Hydro'],2],
  ['Một hình lục giác có mấy cạnh?', ['4','5','7','6'],3],
];
const places = [['Hà Nội',21.03,105.85],['Tokyo',35.68,139.69],['Paris',48.86,2.35],['Sydney',-33.87,151.21],['Lima',-12.05,-77.04],['Nairobi',-1.29,36.82]];
const prompts = ['Nếu được nghỉ một ngày, bạn chọn làm gì?','Món nào bạn chọn cho chuyến đi xa?','Bạn sẽ nuôi con vật nào?'];
const options = [['Đi biển','Đọc sách','Ngủ nướng','Đi leo núi'],['Bánh mì','Xôi','Trái cây','Mì trộn'],['Mèo','Chó','Thỏ','Cá']];
const conversation = ['Kể về một món ăn khiến bạn nhớ nhà.','Có kỹ năng nào bạn muốn học trong một tuần?','Chọn một nơi để cả nhóm đi chơi và nói lý do.','Kể về một lần bạn cười ngoài dự kiến.','Bạn muốn thử hoạt động gì với cả nhóm?'];
const drawings = ['Hải đăng','Robot','Quả dứa','Bánh sinh nhật','Cây xương rồng','Tàu ngầm','Đàn guitar','Máy bay giấy'];
const directions = ['↑','→','↓','←'];
const dx = [0,1,0,-1], dy = [-1,0,1,0];
const sequential = ['territory','carry','football','talk','rescue'];
const pick = list => list[crypto.getRandomValues(new Uint32Array(1))[0] % list.length];
const normalize = value => String(value).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/đ/g,'d').trim().replace(/\s+/g,' ');
const valid = (condition, message = 'Lựa chọn không hợp lệ.') => { if (!condition) throw new Error(message); };
const cell = (index, dir, size) => {
  const x = index % size + dx[dir], y = Math.floor(index / size) + dy[dir];
  return x < 0 || y < 0 || x >= size || y >= size ? -1 : y * size + x;
};

export function begin(room) {
  const offset = crypto.getRandomValues(new Uint32Array(1))[0] % 240;
  const g = {index:0, offset, turn:0, answers:{}, scores:room.players.map(()=>0)};
  switch(room.game) {
    case 'draw': g.secret=pick(drawings); g.strokes=[]; break;
    case 'beat': g.pattern=Array.from({length:5},()=>pick(['A','B','C'])).join(''); break;
    case 'territory':
      g.board=Array(49).fill(-1);
      [0,6,42,48,3,21,27,45,24].slice(0,room.players.length).forEach((position,i)=>g.board[position]=i);
      break;
    case 'carry': g.position=30; g.goal=10; g.walls=[8,9,15,22,29,36,37]; break;
    case 'football': g.position=24; g.pawns=[23,25,29,33].slice(0,room.players.length); g.teams=[0,0]; break;
    case 'rally': g.lanes=room.players.map((_,i)=>i%3); break;
    case 'rescue': g.pattern=Array.from({length:6},()=>pick(directions)); g.lives=3; break;
    case 'defense': g.lives=3; break;
  }
  room.data=g;
  if(room.game==='storm')g.startedAt=Date.now()+3500;
  room.phase='play';
}
function prompt(room) {
  const g=room.data;
  switch(room.game) {
    case 'quiz': return questions[(g.offset+g.index)%questions.length];
    case 'geo': return places[(g.offset+g.index)%places.length];
    case 'friends': return [prompts[g.index],options[g.index]];
    case 'talk': return [conversation[(g.offset+g.index)%conversation.length]];
    default: return [];
  }
}
function next(room) {
  const g=room.data;
  g.index++; g.answers={};
  if(g.index===(room.game==='draw'?room.players.length:3)) { room.phase='result'; return; }
  if(room.game==='draw'){g.secret=pick(drawings.filter(word=>word!==g.secret));g.strokes=[];}
  if(room.game==='beat') g.pattern=Array.from({length:5},()=>pick(['A','B','C'])).join('');
  if(room.game==='hide') delete g.secret;
}
function completeTurn(room) {
  const g=room.data, game=room.game, p=prompt(room);
  const values=room.players.map(player=>g.answers[player.id]);
  if(game==='quiz') values.forEach((v,i)=>g.scores[i]+=Number(v===p[2]));
  if(game==='friends') values.forEach((v,i)=>g.scores[i]+=Number(i!==g.index%values.length && v===values[g.index%values.length]));
  if(game==='beat') values.forEach((v,i)=>g.scores[i]+=[...v].filter((note,j)=>note===g.pattern[j]).length);
  if(game==='geo') values.forEach(([lat,lon],i)=>{
    const rad=Math.PI/180;
    const a=Math.sin((lat-p[1])*rad/2)**2+Math.cos(lat*rad)*Math.cos(p[1]*rad)*Math.sin((lon-p[2])*rad/2)**2;
    const km=12742*Math.asin(Math.min(1,Math.sqrt(a)));
    g.scores[i]+=Math.max(0,1000-Math.round(km/10));
  });
  if(game==='hide') values.forEach((v,i)=>g.scores[i]+=Number(i===g.index%values.length ? !values.some((other,j)=>i!==j && other===v) : v===g.secret));
  if(game==='duel') values.forEach((v,i)=>g.scores[i]+=values.filter(other=>(v+2)%3===other).length);
  if(game==='rally'){
    values.forEach(([lane,speed],i)=>{
      const changedLane=g.lanes[i]!==lane;
      g.lanes[i]=lane;
      g.scores[i]+=lane===(g.offset+g.index)%3 ? 0 : changedLane&&speed===2 ? 1 : speed+1;
    });
    if(g.index<5 && Math.max(...g.scores)<10){g.index++;g.answers={};return;}
    room.phase='result';return;
  }
  if(game==='defense'){
    const covered=new Set(values);
    const danger=[(g.offset+g.index)%4,(g.offset+g.index+2)%4];
    g.lives-=danger.filter(lane=>!covered.has(lane)).length;
    if(g.lives<=0){g.won=false;room.phase='result';return;}
    if(g.index===2)g.won=true;
  }
  next(room);
}

export function play(room, player, leader, body) {
  const g=room.data, game=room.game, count=room.players.length;
  const i=room.players.indexOf(player), id=player?.id, v=body.value;
  valid(body.step === (sequential.includes(game)?g.turn:g.index),'Lượt đã thay đổi.');
  if(body.move==='advance'){
    valid(leader && (game==='draw'||game==='talk'));
    if(game==='draw') next(room);
    else if(++g.turn>=Math.min(count,5)) room.phase='result';
    return;
  }
  valid(player && body.move==='play');
  if(sequential.includes(game)){
    valid(i===g.turn%count,'Chưa đến lượt bạn.');
    if(game==='talk'){play(room,player,true,{...body,move:'advance'});return;}
    if(game==='territory'){
      valid(Number.isInteger(v)&&g.board[v]===-1&&directions.some((_,d)=>g.board[cell(v,d,7)]===i));
      g.board[v]=i;g.scores[i]++;
    }else{
      valid(Number.isInteger(v)&&v>=0&&v<4);
      if(game==='rescue'){
        if(directions[v]===g.pattern[g.position??0])g.position=(g.position??0)+1;
        else g.lives--;
        if(g.position===6||!g.lives){g.won=!!g.lives;room.phase='result';}
      }else if(game==='carry'){
        const target=cell(g.position,v,7);
        valid(target>=0&&!g.walls.includes(target),'Kiện hàng không thể đi hướng này.');
        g.position=target;
        if(target===g.goal||g.turn>=19){g.won=target===g.goal;room.phase='result';}
      }else{
        const target=cell(g.pawns[i],v,7);
        valid(target>=0&&!g.pawns.includes(target),'Ô này bị chặn.');
        if(target===g.position){
          const ball=cell(target,v,7);
          valid(ball>=0&&!g.pawns.includes(ball),'Không thể đẩy bóng theo hướng này.');
          g.position=ball;
          if(ball===21||ball===27){g.teams[ball===27?0:1]++;g.position=24;}
        }
        g.pawns[i]=target;
        if(Math.max(...g.teams)>=2||g.turn+1>=count*8)room.phase='result';
      }
    }
    g.turn++;
    if(game==='territory'){
      while(g.turn<count*4 && !g.board.some((owner,pos)=>owner===-1&&directions.some((_,d)=>g.board[cell(pos,d,7)]===g.turn%count))) g.turn++;
      if(g.turn>=count*4) room.phase='result';
    }
    return;
  }
  if(game==='draw'){
    if(i===g.index%count){
      valid(Array.isArray(v)&&v.length>=2&&v.length<=120&&v.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isInteger(n)&&n>=0&&n<=1000)));
      valid(g.strokes.length<160,'Bảng đã đầy.');
      g.strokes.push(v);
    }else{
      valid(typeof v==='string'&&v.length<=60&&!g.answers[id]);
      if(normalize(v)===normalize(g.secret)){g.answers[id]=true;g.scores[i]+=2;g.scores[g.index%count]++;}
    }
    return;
  }
  valid(!(id in g.answers),'Bạn đã gửi lựa chọn.');
  if(game==='geo') valid(Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)&&Math.abs(v[0])<=90&&Math.abs(v[1])<=180);
  else if(game==='beat') valid(typeof v==='string'&&/^[ABC]{5}$/.test(v));
  else if(game==='rally') valid(Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=2));
  else if(game==='hide'){
    valid(Number.isInteger(v)&&v>=0&&v<25);
    const hiding=i===g.index%count;
    valid(hiding || g.secret!==undefined,'Đợi người giấu đặt đèn.');
    if(hiding) g.secret=v;
  }else valid(Number.isInteger(v)&&v>=0&&v<(game==='duel'?3:4));
  g.answers[id]=v;
  if(Object.keys(g.answers).length===count) completeTurn(room);
}

export function gameView(room, player) {
  const g=room.data;
  if(!g||!games[room.game]||room.phase==='lobby')return undefined;
  const game=room.game, count=room.players.length, i=room.players.indexOf(player);
  const active=(sequential.includes(game)?g.turn:g.index)%count;
  const p=prompt(room);
  return {
    startedAt:g.startedAt,
    step:sequential.includes(game)?g.turn:g.index, active, submitted:!!player&&player.id in g.answers, answered:Object.keys(g.answers).length,
    question:p[0], choices:game==='quiz'||game==='friends'?p[1]:undefined,
    secret:game==='draw'&&i===active?g.secret:undefined, strokes:g.strokes,
    pattern:!player?(game==='beat'?g.pattern:game==='rescue'?g.pattern[g.position??0]:undefined):undefined,
    scores:g.scores, board:g.board, position:g.position, walls:g.walls, goal:g.goal, pawns:g.pawns, teams:g.teams,
    lanes:g.lanes, hazard:game==='rally'?(g.offset+g.index)%3:undefined,
    lives:g.lives, ready:game==='hide'?g.secret!==undefined:undefined, won:g.won,
    danger:game==='defense'?[(g.offset+g.index)%4,(g.offset+g.index+2)%4]:undefined,
  };
}
