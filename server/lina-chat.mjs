import {isPolicyQuestion} from '../dist/policy-engine.js';
import {localComplianceTurn} from './compliance-policy.mjs';
import { buildLinaAppPrompt, GROQ_MODEL, localLinaAnswer, resolveLinaReply } from '../dist/groq-chat.js';

export function resolveGroqApiKey(processEnv = {}, fileEnv = {}) {
  const value = processEnv.GROQ_API_KEY || processEnv.GROQ_API || fileEnv.GROQ_API_KEY || fileEnv.GROQ_API || '';
  return String(value).trim().replace(/^(["'])(.*)\1$/, '$2');
}

export function validateChatInput(input) {
  if (!input || typeof input !== 'object' || typeof input.question !== 'string' || !input.question.trim() || input.question.length > 500) {
    throw Object.assign(new Error('Pergunta inválida.'), { status: 400 });
  }
  const screen = typeof input.screen === 'string' ? input.screen.slice(0, 40) : 'home';
  const locale = input.locale === 'en' ? 'en' : 'pt';
  const history = Array.isArray(input.history) ? input.history.slice(-8).filter(item =>
    item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string'
  ).map(item => ({ role: item.role, content: item.content.slice(0, 500) })) : [];
  return { screen, locale, question: input.question.trim(), history };
}

export async function answerLinaChat(input, { apiKey = '', fetcher = fetch } = {}) {
  const turn = validateChatInput(input);
  if (turn.screen === 'compliance' || isPolicyQuestion(turn.question)) {
    const policy = localComplianceTurn({...turn, asOf:input.asOf});
    return {reply:[...policy.claims, policy.abstention].filter(Boolean).join(' '), source:'local', policy};
  }

  if (!apiKey) return { reply: localLinaAnswer(turn.question, turn.screen, turn.locale, turn.history), source: 'local' };
  try {
    const messages = [
      { role: 'system', content: buildLinaAppPrompt(turn.locale, turn.screen, '', [], { screen: turn.screen, data: {} }) },
      ...turn.history.filter(item => item.content !== turn.question || item.role !== 'user'),
      { role: 'user', content: turn.question }
    ];
    const response = await fetcher('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: GROQ_MODEL, messages, max_completion_tokens: 400 }), signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) throw Error('Groq unavailable');
    const result = await response.json();
    const remote = result.choices?.[0]?.message?.content;
    if (typeof remote !== 'string' || !remote.trim()) throw Error('Empty answer');
    const reply = resolveLinaReply(turn.question, turn.screen, turn.locale, turn.history, remote);
    return { reply, source: reply === remote.trim() ? 'groq' : 'local' };
  } catch {
    return { reply: localLinaAnswer(turn.question, turn.screen, turn.locale, turn.history), source: 'local' };
  }
}
