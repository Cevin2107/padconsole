import assert from 'node:assert/strict';
import {test} from 'node:test';
import {roomLink} from '../public/link.js';

test('HTTP fallback then WebSocket recovery stops repeated HTTP reads', async () => {
  globalThis.location = {href:'http://localhost/'};
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  const sockets = [];
  globalThis.WebSocket = class extends EventTarget {
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;
    readyState = 0;
    constructor(){super();sockets.push(this);}
    close(){
      this.readyState=3;
      this.dispatchEvent(new Event('close'));
    }
    send(){}
  };
  let reads = 0;
  const updates = [];
  const modes = [];
  let fallback;
  const firstRead = new Promise(resolve=>{fallback=resolve;});
  const stop=roomLink({
    path:'/api/ABCDE/live',token:'sample',
    read:async()=>({revision:++reads}),
    onState:state=>updates.push(state.revision),
    onHealth:()=>{},
    onStatus:mode=>{modes.push(mode);if(mode==='backup')fallback();},
    onExpired:()=>assert.fail('Unexpected expiry'),
  });
  try {
    sockets[0].close();
    await firstRead;
    assert.equal(reads,1);
    window.dispatchEvent(new Event('online'));
    const current=sockets.at(-1);
    current.readyState=1;
    current.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({type:'state',state:{revision:2,host:true}})}));
    current.dispatchEvent(new MessageEvent('message',{data:'pong'}));
    assert.deepEqual(updates,[1,2]);
    assert.equal(modes.at(-1),'live');
    await new Promise(resolve=>setTimeout(resolve,1100));
    assert.equal(reads,1);
  } finally {stop();}
});
