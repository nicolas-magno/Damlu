import { GROQ_MODEL } from '../dist/groq-chat.js';

export async function requestLinaModel(messages, { apiKey = '', groqKey = '', fetcher = fetch, onProviderFailure = () => {}, thinking = true, json = false } = {}) {
  const providers = [
    apiKey && { source:'deepseek', key:apiKey, url:'https://api.deepseek.com/chat/completions',
      body:{ model:'deepseek-v4-pro', max_tokens:2048, thinking:{type:thinking ? 'enabled' : 'disabled'},
        ...(thinking ? {reasoning_effort:'low'} : {}), ...(json ? {response_format:{type:'json_object'}} : {}) } },
    groqKey && { source:'groq', key:groqKey, url:'https://api.groq.com/openai/v1/chat/completions',
      body:{ model:GROQ_MODEL, max_completion_tokens:1600, reasoning_effort:'low', include_reasoning:false } }
  ].filter(Boolean);
  for (const provider of providers) {
    try {
      const response = await fetcher(provider.url, { method:'POST',
        headers:{Authorization:`Bearer ${provider.key}`,'Content-Type':'application/json'},
        body:JSON.stringify({...provider.body,messages}), redirect:'error', signal:AbortSignal.timeout(provider.source === 'deepseek' ? 15000 : 8000) });
      if (!response.ok) { onProviderFailure({provider:provider.source,reason:'http',status:response.status}); continue; }
      const result = await response.json();
      const reply = result.choices?.[0]?.message?.content;
      if (typeof reply === 'string' && reply.trim()) return {reply:reply.trim(),source:provider.source};
      onProviderFailure({provider:provider.source,reason:'empty',finishReason:result.choices?.[0]?.finish_reason});
    } catch(error) { onProviderFailure({provider:provider.source,reason:error.name === 'TimeoutError' ? 'timeout' : 'network'}); }
  }
  return null;
}
