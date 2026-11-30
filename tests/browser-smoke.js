import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {catalog} from '../public/catalog.js';

const origin=process.env.PARTY_TEST_URL||'http://127.0.0.1:8787';
const browser=process.env.PARTY_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const port=Number(process.env.PARTY_DEBUG_PORT??19224), debug='http://127.0.0.1:'+port;
const processHandle=spawn(browser,['--headless=new','--no-first-run','--disable-background-networking',
  '--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--remote-debugging-port='+port,'--user-data-dir='+resolve('.wrangler','browser-test-'+Date.now()),'about:blank'],
  {windowsHide:true,stdio:'ignore'});
processHandle.on('error',error=>console.error(error.message));

async function until(fn){
  for(let i=0;i<80;i++){
    try{const result=await fn();if(result)return result;}catch(error){if(i===79)throw error;}
    await delay(150);
  }
  throw Error('Timed out waiting for browser state.');
}
async function client(url,width,height,endpoint=debug){
  const page=await(await fetch(endpoint+'/json/new?about:blank',{method:'PUT'})).json();
  const ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
  let sequence=0;
  const calls=new Map();
  ws.addEventListener('message',e=>{
    const {id,result,error}=JSON.parse(e.data);
    if(!calls.has(id))return;
    const [ok,fail]=calls.get(id);calls.delete(id);
    if(error)fail(Error(error.message));else ok(result);
  });
  function command(method,params){
    const id=++sequence;
    return new Promise((ok,fail)=>{calls.set(id,[ok,fail]);ws.send(JSON.stringify({id,method,params}));});
  }
  async function run(expression){
    const result=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??expression);
    return result.result.value;
  }
  await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
  if(width<500)await command('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await command('Page.navigate',{url});
  return {run,command,ws};
}
const tabs=[];
let phoneProcess;
try {
  await until(async()=>{const response=await fetch(debug+'/json/version');return response.ok;});
  const tv=await client(origin,1440,900);tabs.push(tv);
  await until(()=>tv.run('document.querySelectorAll(".tile").length==='+catalog.length));

  async function press(code,ms){
    await tv.command('Input.dispatchKeyEvent',{type:'keyDown',code,key:code});
    await delay(ms);
    await tv.command('Input.dispatchKeyEvent',{type:'keyUp',code,key:code});
  }
  for(const g of process.env.PARTY_ONLY==='1'?[]:catalog){
    await tv.run('Array.from(document.querySelectorAll("[data-move=solo]")).find(button=>JSON.parse(button.dataset.value)==='+JSON.stringify(g.id)+').click()');
    await until(()=>tv.run('document.querySelector("#arcade-hud")?.textContent.includes("giây")'));
    if(g.id==='storm'){await press('ArrowRight',670);await press('ArrowLeft',830);}
    if(g.id==='neon')await press('ArrowUp',210);
    if(g.id==='rebound'){await delay(1000);await press('ArrowRight',155);}
    const score=await until(()=>tv.run('Number(document.querySelector("#arcade-hud")?.textContent.match(/Bạn (\\d+)/)?.[1])||0'));
    assert.ok(score>0);
    const capture=await tv.command('Page.captureScreenshot',{format:'png'});
    const fs=await import('node:fs/promises');
    await fs.writeFile('.wrangler/'+g.id+'-gameplay.png',Buffer.from(capture.data,'base64'));
    const stage=await tv.run('document.querySelector(".arena").toDataURL("image/webp",.86).split(",")[1]');
    await fs.writeFile('.wrangler/'+g.id+'-cover.webp',Buffer.from(stage,'base64'));
    let result;
    for(let i=0;i<135&&!result;i++){
      result=await tv.run('document.querySelector("[data-move=solo]")?.textContent==="Chơi lại" ? document.querySelector(".panel strong")?.textContent : null');
      if(!result)await delay(500);
    }
    assert.ok(Number(result)>0,'No positive score at the end of '+g.title);
    assert.equal(await tv.run('Number(localStorage.getItem('+JSON.stringify('best:'+g.id)+'))>=Number('+JSON.stringify(result)+')'),true);
    console.log(g.title+' finished in Chrome with score '+result);
    await tv.run('document.querySelector("[data-move=home]").click()');
  }

  await tv.run('document.querySelector("[data-move=create]").click()');
  const code=await until(()=>tv.run('document.querySelector(".room-hero strong")?.textContent'));
  await until(()=>tv.run('document.querySelector(".qr")?.naturalWidth>0'));
  const phonePort=port+100;
  const phoneDebug='http://127.0.0.1:'+phonePort;
  phoneProcess=spawn(browser,['--headless=new','--no-first-run','--disable-background-networking',
    '--remote-debugging-port='+phonePort,'--user-data-dir='+resolve('.wrangler','phone-test-'+Date.now()),'about:blank'],
    {windowsHide:true,stdio:'ignore'});
  await until(async()=> (await fetch(phoneDebug+'/json/version')).ok);
  const phone=await client(origin+'/?join='+code,390,844,phoneDebug);tabs.push(phone);
  await until(()=>phone.run('document.querySelector("[name=code]")?.value'));
  await phone.run('document.querySelector("[name=name]").value="Điện thoại"; document.querySelector("form").requestSubmit()');
  await until(()=>phone.run('!!document.querySelector("[data-move=menu]")'));
  await phone.run('document.querySelector("[data-move=menu]").click()');
  await until(()=>tv.run('document.querySelector(".menu-hero h1")?.textContent==="Bão Sao"'));
  await phone.run('document.querySelector("[data-move=invite]").click()');
  await until(()=>tv.run('document.querySelector(".qr")?.naturalWidth>0'));
  await phone.run('document.querySelector("[data-move=start]").click()');
  await until(()=>phone.run('!!document.querySelector(".arcade-pad")'));
  await until(()=>tv.run('!!document.querySelector(".arena")'));
  await phone.command('Page.bringToFront');
  const getPadPoint=(key)=>phone.run('(()=>{const r=document.querySelector('+JSON.stringify('[data-key="'+key+'"]')+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
  async function touch(key,ms){
    await phone.command('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[await getPadPoint(key)]});
    await delay(ms);
    await phone.command('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await touch(2,670);await touch(8,830);
  await tv.command('Page.bringToFront');
  await until(()=>tv.run('Number(document.querySelector("#arcade-hud")?.textContent.match(/Điện thoại (\\d+)/)?.[1])>0'));
  console.log('Phone touch input scored on the party screen.');
}finally{
  tabs.forEach(tab=>tab.ws.close());
  phoneProcess?.kill();
  processHandle.kill();
}
