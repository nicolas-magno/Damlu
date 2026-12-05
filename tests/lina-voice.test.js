import test from 'node:test';
import assert from 'node:assert/strict';
import {createLinaVoice} from '../dist/features/lina-voice.js';

test('voice state changes without subscribing transcripts to the text conversation',async()=>{
 const saved={window:globalThis.window,navigator:Object.getOwnPropertyDescriptor(globalThis,'navigator')};
 globalThis.window={isSecureContext:true,DAMLU_VAPI:{publicKey:'public-test',assistantId:'assistant-test'}};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia(){}}}});
 const handlers=new Map();const messages=[];let client,starts,stops=0;
 class FakeVapi{
  constructor(){client=this;}on(event,fn){handlers.set(event,fn);}
  async start(...args){starts=args;return {id:'test-call'};}
  send(message){messages.push(message);}
  stop(){stops++;}
 }
 try{
  const voice=createLinaVoice({T:pt=>pt,onUpdate(){},loadClient:async()=>({default:FakeVapi})});
  await voice.start({locale:'pt',profile:'adult',concept:'cota',context:{page:'simulation',visibleText:'Cenário B: 179 cotas'}});
  assert.equal(voice.phase(),'connecting');
  voice.setPage('education');
  assert.equal(messages.length,0);
  handlers.get('call-start')();
  assert.equal(voice.phase(),'listening');assert.equal(handlers.has('message'),false);
  voice.setPage('home');
  voice.setPage('home');
  assert.equal(messages.length,2);
  assert.match(messages[0].message.content,/education/);
  assert.match(messages[1].message.content,/home/);
  assert.ok(messages.every(item=>item.type==='add-message'&&item.message.role==='system'&&!item.triggerResponseEnabled));
  assert.equal(stops,0);
  assert.match(starts[1].model.messages[0].content,/Cenário B: 179 cotas/);
  assert.match(starts[1].model.messages[0].content,/Canal atual: chamada de voz/);
  handlers.get('speech-start')();assert.equal(voice.phase(),'speaking');
  handlers.get('speech-end')();assert.equal(voice.phase(),'listening');
  voice.stop();assert.equal(voice.phase(),'idle');assert.equal(stops,1);
  voice.setPage('simulation');assert.equal(messages.length,2);
  handlers.get('speech-start')();assert.equal(voice.phase(),'idle','Events from a stopped call cannot change the widget');
 }finally{
  globalThis.window=saved.window;
  if(saved.navigator)Object.defineProperty(globalThis,'navigator',saved.navigator);else delete globalThis.navigator;
 }
});
