import {voiceAssistantOverrides} from './voice-learning.js';

export function startLinaSession(client,assistantId,locale,profile,concept,conversationHistory=[],appContext=null){
  return client.start(assistantId,voiceAssistantOverrides(locale,profile,concept,conversationHistory,appContext));
}

export function sendLinaVoicePage(client, page, locale) {
  const content = locale === 'en'
    ? `Current Damlu screen: ${page}. Earlier screen details are historical. Use this screen when the caller refers to what they see now. Preserve the conversation and wait for the caller to speak.`
    : `Tela atual da Damlu: ${page}. Os detalhes das telas anteriores são históricos. Use esta tela quando a pessoa se referir ao que vê agora. Mantenha a conversa e aguarde a pessoa falar.`;
  client.send({ type: 'add-message', message: { role: 'system', content }, triggerResponseEnabled: false });
}
