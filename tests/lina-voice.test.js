import test from 'node:test';
import assert from 'node:assert/strict';
import {createLinaVoice} from '../dist/features/lina-voice.js';

test('voice state changes without subscribing transcripts to the text conversation',async()=>{
 const saved={window:globalThis.window,navigator:Object.getOwnPropertyDescriptor(globalThis,'navigator')};
 globalThis.window={isSecureContext:true,DAMLU_VAPI:{publicKey:'public-test',assistantId:'assistant-test'}};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia(){}}}});
 const handlers=new Map();let client,starts,stops=0;
 class FakeVapi{
  constructor(){client=this;}on(event,fn){handlers.set(event,fn);}
  async start(...args){starts=args;handlers.get('call-start')();return {id:'test-call'};}
  stop(){stops++;}
 }
 try{
  const voice=createLinaVoice({T:pt=>pt,onUpdate(){},loadClient:async()=>({default:FakeVapi})});
  await voice.start({locale:'pt',profile:'adult',concept:'cota',context:{page:'simulation',visibleText:'Cenário B: 179 cotas'}});
  assert.equal(voice.phase(),'listening');assert.equal(handlers.has('message'),false);
  assert.match(starts[1].model.messages[0].content,/Cenário B: 179 cotas/);
  assert.match(starts[1].model.messages[0].content,/Canal atual: chamada de voz/);
  handlers.get('speech-start')();assert.equal(voice.phase(),'speaking');
  handlers.get('speech-end')();assert.equal(voice.phase(),'listening');
  voice.stop();assert.equal(voice.phase(),'idle');assert.equal(stops,1);
  handlers.get('speech-start')();assert.equal(voice.phase(),'idle','Events from a stopped call cannot change the widget');
 }finally{
  globalThis.window=saved.window;
  if(saved.navigator)Object.defineProperty(globalThis,'navigator',saved.navigator);else delete globalThis.navigator;
 }
});

test('voice mission keeps user speech in memory only until the call ends', async () => {
 const saved={window:globalThis.window,navigator:Object.getOwnPropertyDescriptor(globalThis,'navigator')};
 globalThis.window={isSecureContext:true,DAMLU_VAPI:{publicKey:'public-test',assistantId:'assistant-test'}};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia(){}}}});
 const handlers=new Map(), evidence=[];let overrides;
 class FakeVapi {
  on(event,fn){handlers.set(event,fn);}
  async start(_id,options){overrides=options;handlers.get('call-start')();return {id:'mission'};}
  stop(){}
 }
 try {
  const voice=createLinaVoice({T:pt=>pt,onUpdate(){},onMissionEnd:text=>evidence.push(text),loadClient:async()=>({default:FakeVapi})});
  await voice.start({locale:'pt',profile:'adult',concept:'cota',context:{page:'education',visibleText:'Practice',mission:{question:'Explique a cota.',criteria:['Participação','Risco']}}});
  assert.equal(overrides.firstMessage,'Explique a cota.');
  const message=handlers.get('message');
  message({type:'transcript',transcriptType:'partial',role:'user',transcript:'Não salvar parcial'});
  message({type:'transcript',transcriptType:'final',role:'assistant',transcript:'Não salvar a resposta da Lina'});
  message({type:'transcript',transcriptType:'final',role:'user',transcript:'É uma parte do fundo e pode cair.'});
  assert.deepEqual(evidence,[]);
  voice.stop();assert.deepEqual(evidence,['É uma parte do fundo e pode cair.']);
  voice.stop();assert.equal(evidence.length,1);
  message({type:'transcript',transcriptType:'final',role:'user',transcript:'Late event'});assert.equal(evidence.length,1);
 } finally {
  globalThis.window=saved.window;
  if(saved.navigator)Object.defineProperty(globalThis,'navigator',saved.navigator);else delete globalThis.navigator;
 }
});
