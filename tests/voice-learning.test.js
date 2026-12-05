import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceAssistantOverrides,createVoiceLearning,ingestVoiceTranscript} from '../dist/voice-learning.js';

test('Lina se apresenta com voz feminina e pergunta conforme perfil e idioma',()=>{
  const pt=voiceAssistantOverrides('pt','teen','cota');
  assert.equal(pt.voice.voiceId,'Clara');
  assert.equal(pt.voice.language,'pt-BR');
  assert.equal(pt.transcriber.language,'pt-BR');
  assert.ok(pt.transcriber.keyterm.includes('cota de investimento'));
  assert.equal(pt.model.maxTokens,2048,'Voice reserves output space for reasoning and the complete spoken answer');
  assert.match(pt.firstMessage,/sou a Lina/);
  assert.match(pt.model.messages[0].content,/adolescente de escola pública/);
  assert.match(pt.firstMessage,/\?/);
  const en=voiceAssistantOverrides('en','parent','risk');
  assert.match(en.firstMessage,/I'm Lina/);
  assert.equal(en.voice.language,'auto');
  assert.equal(en.transcriber.language,'multi');
  assert.match(en.firstMessage,/risk/);
});

test('apenas a resposta final do usuário atualiza a aprendizagem',()=>{
  let state=createVoiceLearning('cota');
  state=ingestVoiceTranscript(state,{type:'transcript',transcriptType:'final',role:'assistant',transcript:'Uma cota é parte de um fundo e não garante lucro.'},'pt');
  assert.deepEqual(state.metrics,{});
  const answer={type:'transcript',transcriptType:'final',role:'user',transcript:'Uma cota é parte de um fundo e não garante lucro.'};
  state=ingestVoiceTranscript(state,answer,'pt');
  assert.equal(state.metrics.cota.score,100);
  state=ingestVoiceTranscript(state,answer,'pt');
  assert.equal(state.turns.length,1);
  state=ingestVoiceTranscript(state,{type:'transcript',transcriptType:'partial',role:'user',transcript:'A carteira'},'pt');
  assert.equal(state.turns.length,1);
});

test('pergunta da Lina muda foco; conceito mal explicado fica para revisão',()=>{
  let state=createVoiceLearning('cota');
  state=ingestVoiceTranscript(state,{type:'transcript',transcriptType:'final',role:'assistant',transcript:'E agora, para que serve a carteira?'},'pt');
  assert.equal(state.focus,'wallet');
  state=ingestVoiceTranscript(state,{type:'transcript',transcriptType:'final',role:'user',transcript:'Não sei ainda para que serve.'},'pt');
  assert.equal(state.metrics.wallet.status,'insufficient');
});
