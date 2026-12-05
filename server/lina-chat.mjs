import {isPolicyQuestion} from '../dist/policy-engine.js';
import {checkAssistantTurn, httpError, object} from './http-json.mjs';
import {localComplianceTurn} from './compliance-policy.mjs';
import {linaPageAnswer} from '../dist/features/lina-callout.js';
import { buildLinaAppPrompt, linaDefinition, linaNavigationAnswer, linaRealityAnswer, linaShareDefinition, linaShareProfitExample, localLinaAnswer, resolveLinaReply } from '../dist/groq-chat.js';

export function resolveDeepSeekApiKey(processEnv = {}, fileEnv = {}) {
  const configuredKey = fileEnv.DEEPSEEK_KEY || fileEnv.DEEPSEEK_API || '';
  const value = processEnv.DEEPSEEK_KEY ?? processEnv.DEEPSEEK_API ?? configuredKey;
  return String(value).trim().replace(/^(["'])(.*)\1$/, '$2');
}

export function validateChatInput(input) {
  if (!object(input) || typeof input.question !== 'string' || !input.question.trim() || input.question.length > 500)
    throw httpError(400,'Pergunta inválida.');
  if (input.screen !== undefined && (typeof input.screen !== 'string' || input.screen.length > 40) ||
      input.locale !== undefined && !['pt','en'].includes(input.locale) ||
      input.visibleText !== undefined && (typeof input.visibleText !== 'string' || input.visibleText.length > 1800) ||
      input.history !== undefined && (!Array.isArray(input.history) || input.history.length > 8 ||
        input.history.some(row=>!object(row) || !['user','assistant'].includes(row.role) ||
          typeof row.content !== 'string' || row.content.length > 500))) throw httpError(422,'Histórico de consulta inválido.');
  const screen = typeof input.screen === 'string' ? input.screen.slice(0, 40) : 'home';
  const locale = input.locale === 'en' ? 'en' : 'pt';
  const history = Array.isArray(input.history) ? input.history.slice(-8).filter(item =>
    item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string'
  ).map(item => ({ role: item.role, content: item.content.slice(0, 500) })) : [];
  const context = object(input.context) && input.context.screen === screen && object(input.context.data)
    ? { screen, data: Object.fromEntries(Object.entries(input.context.data).filter(([key, value]) =>
      /^[a-zA-Z][a-zA-Z0-9]{0,30}$/.test(key) && ['string','number','boolean'].includes(typeof value) && String(value).length <= 120).slice(0, 20)) }
    : { screen, data: {} };
  return { screen, locale, question: input.question.trim(), history, context,
    visibleText: typeof input.visibleText === 'string' ? input.visibleText : '' };
}

export async function answerLinaChat(input, { apiKey = '', fetcher = fetch } = {}) {
  const turn = validateChatInput(input);
  const pageAnswer = linaPageAnswer(turn.screen, turn.question, turn.locale);
  if (pageAnswer) return { reply: pageAnswer, source: 'local' };
  const reality = linaRealityAnswer(turn.question, turn.locale);
  if (reality) return { reply: reality, source: 'local' };
  const shareExample = turn.screen === 'compliance' ? null : linaShareProfitExample(turn.question, turn.history);
  if (shareExample) return { reply: shareExample, source: 'local' };
  const prior = turn.history.findLast(row=>row.role === 'user' && row.content.trim() !== turn.question);
  const followup = /^(?:e (?:se|isso)|por qu[eê]|como assim|explique melhor|why|how so|what about|continue)\b/i.test(turn.question);
  if (turn.screen === 'compliance' || isPolicyQuestion(turn.question) || followup && prior && isPolicyQuestion(prior.content)) {
    const policyTurn={screen:turn.screen,question:turn.question,locale:turn.locale,...(input.asOf===undefined ? {} : {asOf:input.asOf})};
    checkAssistantTurn(policyTurn);
    const policy = localComplianceTurn(policyTurn);
    return {reply:[...policy.claims, policy.abstention].filter(Boolean).join(' '), source:'local', policy};
  }

  if (!apiKey) return { reply: localLinaAnswer(turn.question, turn.screen, turn.locale, turn.history), source: 'local' };
  try {
    const messages = [
      { role: 'system', content: buildLinaAppPrompt(turn.locale, turn.screen, turn.visibleText, [], turn.context) },
      ...turn.history.filter(item => item.content !== turn.question || item.role !== 'user'),
      { role: 'user', content: turn.question }
    ];
    const response = await fetcher('https://api.deepseek.com/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'deepseek-v4-pro', messages, max_tokens: 650, thinking: { type: 'enabled' } }),
      redirect: 'error', signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) throw Error('DeepSeek unavailable');
    const result = await response.json();
    const remote = result.choices?.[0]?.message?.content;
    if (typeof remote !== 'string' || !remote.trim()) throw Error('Empty answer');
    const reply = resolveLinaReply(turn.question, turn.screen, turn.locale, turn.history, remote);
    return { reply, source: reply === remote.trim() ? 'deepseek' : 'local' };
  } catch {
    return { reply: localLinaAnswer(turn.question, turn.screen, turn.locale, turn.history), source: 'local' };
  }
}
