import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runArcade} from '../public/arcade.js';

for(const game of ['storm','neon','rebound'])test(game+' movement, scoring and timed finish',()=>{
  globalThis.window=new EventTarget();
  const previousPerformance=globalThis.performance;
  let clock=0;
  globalThis.performance={now:()=>clock};
  let nextFrame;
  globalThis.requestAnimationFrame=callback=>{nextFrame=callback;return 1;};
  globalThis.cancelAnimationFrame=()=>{nextFrame=null;};
  const gradient={addColorStop(){}};
  const context=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get:(target,key)=>target[key]??(()=>{})});
  let result;
  const arena=runArcade({canvas:{getContext:()=>context},hud:{},game,
    roster:[{id:'pilot',name:'Pilot'}],finish:scores=>{result=scores;}});
  const start=performance.now();
  try{
    for(let i=1;i<=1120&&!result;i++){
      const mask=game==='storm'?(i<=13?2:i<=32?8:0):game==='neon'&&i<=4?1:0;
      clock=start+i*50;
      arena.input('pilot',mask);
      nextFrame(clock);
    }
    assert.ok(result?.[0]>0, JSON.stringify(result));
  } finally {arena.stop();globalThis.performance=previousPerformance;}
});
