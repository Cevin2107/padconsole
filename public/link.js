// Connects one room session. The HTTP snapshot stays available on networks that block WebSockets.
export function roomLink({path,token,read,onState,onHealth,onStatus,onExpired,onInput}) {
  let socket, stopped=false, ready=false, host=false, attempt=0, sentAt=null, retry, beat, timeout, fallback, retryDelay=1000, polling=false;
  const url=new URL(path,location.href);
  url.protocol=url.protocol==='https:'?'wss:':'ws:';

  function ping(){
    if(!ready||socket.readyState!==WebSocket.OPEN||sentAt!==null)return;
    sentAt=performance.now();
    socket.send('ping');
    clearTimeout(timeout);
    timeout=setTimeout(()=>socket.close(),7000);
  }
  function connect(){
    if(stopped||typeof WebSocket==='undefined')return;
    socket=new WebSocket(url);
    const current=socket;
    current.addEventListener('open',()=>current.send('seat:'+token));
    timeout=setTimeout(()=>current.close(),7000);
    current.addEventListener('message',({data})=>{
      if(stopped||current!==socket)return;
      if(data==='pong'){
        if(sentAt===null)return;
        const ms=Math.round(performance.now()-sentAt);
        sentAt=null;
        clearTimeout(timeout);
        onStatus('live',ms);
        if(!host&&ms<10000&&current.readyState===WebSocket.OPEN)current.send('rtt:'+ms);
        return;
      }
      const message=JSON.parse(data);
      if(message.type==='state'){
        const first=!ready;
        ready=true;
        host=message.state.host;
        if(first){
          clearTimeout(timeout);
          clearTimeout(fallback);
          attempt=0;
          retryDelay=1000;
          onStatus('live',null);
          ping();
          beat=setInterval(ping,5000);
        }
        onState(message.state);
      }else if(message.type==='health')onHealth(message.seats);
      else if(message.type==='input')onInput?.(message);
    });
    current.addEventListener('close',event=>{
      if(stopped||current!==socket)return;
      ready=false;
      sentAt=null;
      onHealth(null);
      clearInterval(beat);
      clearTimeout(timeout);
      if(event.code===4403||event.code===4404){onExpired();return;}
      onStatus('reconnecting',null);
      schedulePoll(0);
      retry=setTimeout(connect,Math.min(15000,1000*2**attempt++)+Math.random()*300);
    });
  }

  function schedulePoll(wait){
    if(stopped||ready||polling)return;
    clearTimeout(fallback);
    fallback=setTimeout(poll,wait);
  }
  async function poll(){
    if(stopped||ready||polling)return;
    polling=true;
    const start=performance.now();
    try{
      const state=await read();
      if(!stopped&&!ready){onState(state);onStatus('backup',Math.round(performance.now()-start));}
      retryDelay=1000;
    }catch(error){
      if(!stopped&&!ready){
        if([403,404].includes(error.status)){onExpired();return;}
        onStatus('reconnecting',null);
        retryDelay=Math.min(retryDelay*2,5000);
      }
    }finally{polling=false;}
    schedulePoll(document.hidden?Math.max(2000,retryDelay):retryDelay);
  }
  function resume(){
    if(document.hidden||stopped)return;
    if(ready)ping();
    else {
      schedulePoll(0);
      if(!socket||socket.readyState===WebSocket.CLOSED){clearTimeout(retry);connect();}
    }
  }
  window.addEventListener('online',resume);
  document.addEventListener('visibilitychange',resume);
  connect();
  schedulePoll(700);
  const stop=()=>{
    stopped=true;
    clearTimeout(retry);clearTimeout(timeout);clearTimeout(fallback);clearInterval(beat);
    window.removeEventListener('online',resume);
    document.removeEventListener('visibilitychange',resume);
    if(socket&&socket.readyState<WebSocket.CLOSING)socket.close();
  };
  stop.sendInput=(round,mask)=>{
    if(ready&&socket.readyState===WebSocket.OPEN&&socket.bufferedAmount<4096)socket.send('input:'+round+':'+mask);
  };
  return stop;
}
