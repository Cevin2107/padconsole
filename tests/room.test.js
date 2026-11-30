import assert from 'node:assert/strict';
import {test} from 'node:test';
import {catalog} from '../public/catalog.js';

const origin=process.env.PARTY_TEST_URL||'http://127.0.0.1:8787';
async function request(path,body,token,expected=200){
  const res=await fetch(origin+path,{method:body?'POST':'GET',headers:{
    'Content-Type':'application/json',Authorization:'Bearer '+(token??''),
  },body:body&&JSON.stringify(body)});
  const data=await res.json();
  assert.equal(res.status,expected,JSON.stringify(data));
  return data;
}
async function room(size=4){
  const {code,token}=await request('/api/create',{});
  const base='/api/'+code+'/';
  const seats=[];
  for(let i=0;i<size;i++)seats.push((await request(base+'join',{name:'Người '+i})).token);
  const state=(who=token)=>request(base+'state',null,who);
  const act=(s,move,value,who=token,status=200)=>request(base+'act',{
    phase:s.phase,round:s.round,step:s.view?.step,move,value,target:value,
  },who,status);
  return {base,seats,state,act,token};
}

test('arcade sends current-round input only to the party screen', {timeout:6000}, async()=>{
  const {base,seats,state,act,token}=await room(2);
  const sockets=[];
  const connect=credential=>{
    const socket=new WebSocket(origin.replace(/^http/,'ws')+base+'live');
    const frames=[];
    sockets.push(socket);
    socket.addEventListener('message',e=>frames.push(JSON.parse(e.data)));
    socket.addEventListener('open',()=>socket.send('seat:'+credential),{once:true});
    return {socket,frames};
  };
  async function waitFor(frames,match){
    for(let i=0;i<50;i++){
      const frame=frames.find(match);
      if(frame)return frame;
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    assert.fail('Expected WebSocket frame did not arrive.');
  }
  try{
    const host=connect(token), first=connect(seats[0]), second=connect(seats[1]);
    await Promise.all([host,first,second].map(c=>waitFor(c.frames,m=>m.type==='state')));
    let s=await act(await state(),'select','storm');
    s=await act(s,'start');
    await waitFor(first.frames,m=>m.state?.round===s.round);
    first.socket.send('input:0:8');
    first.socket.send('input:'+s.round+':2');
    await waitFor(host.frames,m=>m.type==='input');
    assert.deepEqual(host.frames.filter(m=>m.type==='input'),[{type:'input',seat:s.players[0].id,round:s.round,mask:2}]);
    assert.equal(second.frames.some(m=>m.type==='input'),false);
  }finally{for(const socket of sockets)socket.close();}
});

test('QR, authentication, nine seats, duplicate name, and controller reconnect',async()=>{
  const {base,seats,state,act}=await room(9);
  const page=await fetch(origin);
  assert.match(await page.text(),/Tụ Tập/);
  assert.match(await (await fetch(origin+base+'qr')).text(),/<svg/);
  await request(base+'state',null,'incorrect',403);
  await request(base+'join',{name:'Overflow'},null,400);
  const lobby=await state();
  assert.equal(lobby.players.length,9);
  const old=(await state(seats[8])).me;
  assert.equal((await state(seats[8])).me,old);
  await act(lobby,'remove',old);
  await request(base+'join',{name:'Người 0'},null,400);
  await act(lobby,'select','spy',undefined,400);
  await act(lobby,'select','rebound');
  await act(lobby,'start',undefined,undefined,400);
});

for(const game of catalog)test(game.title,async()=>{
  const {state,act,seats}=await room(1);
  let s=await act(await state(),'select',game.id,seats[0]);
  s=await act(s,'start');
  await act(s,'finish',[3],seats[0],400);
  s=await act(s,'finish',[3]);
  assert.equal(s.phase,'result');
  assert.deepEqual(s.view.scores,[3]);
  assert.equal((await act(s,'reset')).phase,'lobby');
});
