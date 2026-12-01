import { localLinaAnswer } from '../dist/groq-chat.js';
import { answerPolicy } from '../dist/prototype.js';

const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const result = (source, fields) => ({ ...fields, sourceId: 'node-' + source, fictional: true });
const tail = values => mean(values.sort((a, b) => b - a).slice(0, 50));
const percentile = (values, p) => {
  const index = (values.length - 1) * p;
  const low = Math.floor(index);
  return values[low] + (values[Math.ceil(index)] - values[low]) * (index - low);
};

function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed + 1) / 4294967297;
  };
}
const normal = rng => Math.sqrt(-2 * Math.log(rng())) * Math.cos(2 * Math.PI * rng());

function scaling(samples, power) {
  const prices = [0];
  for (const value of samples) prices.push(prices.at(-1) + value);
  const moments = [1, 2, 4, 8].map(lag =>
    mean(prices.slice(lag).map((price, index) => Math.abs(price - prices[index]) ** power)));
  if (moments.some(value => !Number.isFinite(value) || value === 0)) return null;
  return moments.reduce((sum, value, index) => sum + (index - 1.5) * Math.log(value), 0) / (5 * Math.log(2) * power);
}

function diversification({ initialBRL, years, model }) {
  if (!between(initialBRL, Number.MIN_VALUE, 1e8) || !Number.isInteger(years) || !between(years, 1, 10) ||
      !['gbm', 'heston_jump'].includes(model)) return null;
  const rng = random(2026);
  const real = initialBRL / 1.06 ** years;
  let hurstExponent;
  const values = Array.from({ length: 1000 }, (_, index) => {
    let variance = .04;
    const path = Array.from({ length: years * 52 }, () => {
      const volatility = Math.sqrt(Math.max(variance, 0) / 52);
      let step = (.03 - Math.max(variance, 0) / 2) / 52 + volatility * normal(rng);
      if (model === 'heston_jump') {
        variance += 1.8 * (.04 - variance) / 52 + .25 * volatility * normal(rng);
        if (rng() < .15 / 52) step += -.12 + .08 * normal(rng);
      }
      return step;
    });
    if (index === 0) hurstExponent = scaling(path, 2);
    return real * Math.exp(mean(path) * path.length);
  }).sort((a, b) => a - b);
  const gains = values.map(value => (value + real) / 2 - initialBRL);
  const dollar = percentile(values, .5);
  return result('mc-v1-' + model, {
    real, dollar, mixed: (real + dollar) / 2, paths: values.length, currency: 'BRL', hurstExponent,
    percentiles: { p10: percentile(gains, .1), p50: percentile(gains, .5), p90: percentile(gains, .9) },
    cvar95: -mean(gains.slice(0, 50))
  });
}

function optimize({ initialBRL }) {
  if (!between(initialBRL, Number.MIN_VALUE, 1e8)) return null;
  const rng = random(73);
  const scenarios = Array.from({ length: 1000 }, () => [1.02 + .12 * normal(rng), 1.04 + .16 * normal(rng)]);
  const conversion = .99 / 1.02;
  const fee = 50 / initialBRL;
  let usdWeight = 0;
  let risk = tail(scenarios.map(([brl]) => 1 - brl));
  for (let pct = Math.max(1, Math.ceil(100 * fee / conversion)); pct <= 100; pct++) {
    const weight = pct / 100;
    const candidate = tail(scenarios.map(([brl, usd]) => 1 - ((1 - weight) * brl + (weight * conversion - fee) * usd)));
    if (candidate < risk) {
      risk = candidate;
      usdWeight = weight;
    }
  }
  return result('cvar-grid-v1', { usdWeight, brlWeight: 1 - usdWeight, cvar95: risk * initialBRL, currency: 'BRL' });
}

function regime({ returns }) {
  if (!Array.isArray(returns) || !between(returns.length, 32, 4096) || !returns.every(value => Number.isFinite(value))) return null;
  const scale = returns.reduce((max, value) => Math.max(max, Math.abs(value)), 0) || 1;
  const samples = returns.map(value => value / scale);
  const width = Math.min(samples.length, 64);
  const ends = [];
  for (let end = width; end < samples.length; end += 8) ends.push(end);
  ends.push(samples.length);
  const rng = random(2026);
  let mass = [1];
  while (mass.length < samples.length) {
    mass = mass.flatMap(parent => (rng() < .5 ? [.32, .68] : [.68, .32]).map(weight => parent * weight));
  }
  const reference = mass.map(value => Math.sqrt(value) * normal(rng));
  const windows = ends.map(last => {
    const values = samples.slice(last - width, last);
    const h = scaling(values, 2);
    const h1 = scaling(values, 1), h4 = scaling(values, 4);
    const center = mean(values);
    const sigma = Math.sqrt(mean(values.map(value => (value - center) ** 2)));
    return { last, hurstExponent: h, mmarReferenceH: scaling(reference.slice(last - width, last), 2),
      regime: h === null ? 'indeterminate' : h > .5 ? 'persistent' : h < .5 ? 'reverting' : 'neutral',
      excessKurtosis: sigma ? mean(values.map(value => ((value - center) / sigma) ** 4)) - 3 : null,
      multifractalSpread: h1 === null || h4 === null ? null : h1 - h4 };
  });
  return result('scaling-demo-v1', { windows });
}

function escapeDay(spread, penalty, shock, seed) {
  const rng = random(seed * 2026);
  const clusters = Array(8).fill(0);
  for (let holder = 0; holder < 80; holder++) clusters[Math.floor(rng() * 8)] += 10;
  let supply = 800, custody = 820;
  for (let day = 1; day <= 30; day++) {
    let units = 0;
    for (let i = 0; i < clusters.length; i++) {
      if (rng() < shock / (1 + penalty / 200)) {
        units += clusters[i];
        clusters[i] = 0;
      }
    }
    custody -= units * (1 - penalty / 10000) + (units / 800) ** 2 * units * (1 + spread / 100);
    supply -= units;
    if (custody < supply) return day;
  }
  return null;
}

function stability({ spreadBps, earlyExitBps, shock }) {
  if (![spreadBps, earlyExitBps].every(value => Number.isInteger(value) && between(value, 0, 4990)) || !between(shock, 0, 1)) return null;
  const around = value => [...new Set([Math.max(0, value - 10), value, value + 10])];
  const grid = around(earlyExitBps).flatMap(penalty => around(spreadBps).map(spread => {
    const hits = Array.from({ length: 32 }, (_, i) => escapeDay(spread, penalty, shock, i + 1)).filter(Boolean);
    return { spreadBps: spread, earlyExitBps: penalty, mintPausedRisk: hits.length / 32,
      firstEscape: hits.length ? Math.min(...hits) : null, stable: !hits.length };
  }));
  return result('cluster-stress-v1', { grid });
}

const calculations = new Map([
  ['/quant/diversification-mc', [diversification, 'initialBRL years model']],
  ['/quant/portfolio-optimize', [optimize, 'initialBRL']],
  ['/quant/regime-hurst', [regime, 'returns']],
  ['/quant/market-stability', [stability, 'spreadBps earlyExitBps shock']]
]);

export function localService(path, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (calculations.has(path)) {
    const [calculate, keys] = calculations.get(path);
    return Object.keys(input).sort().join(' ') === keys.split(' ').sort().join(' ') ? calculate(input) : null;
  }
  const { question, screen, locale = 'pt' } = input;
  if (typeof question !== 'string' || !question.trim() || question.length > 500 ||
      typeof screen !== 'string' || screen.length > 40 || !['pt', 'en'].includes(locale)) return null;
  if (screen === 'compliance') {
    const answer = answerPolicy(question, locale);
    const historical = input.asOf !== undefined || /\b\d{4}-\d{2}-\d{2}\b/.test(question);
    const accepted = answer.kind === 'answer' && !historical;
    return { status: accepted ? 'ok' : answer.kind === 'injection_attempt' && !historical ? 'injection_blocked' : 'insufficient_evidence',
      claims: historical ? [] : answer.claims ?? (accepted ? [answer.text] : []),
      sources: historical ? [] : answer.sources ?? (accepted && answer.source ? [{sourceId:answer.source}] : []),
      abstention: accepted ? null : historical ? (locale === 'en' ? 'Historical evidence is unavailable.' : 'A evidência com a vigência solicitada está indisponível.') : answer.abstention ?? answer.text,
      mode: 'local' };
  }
  if (input.exercise) {
    return { status: 'insufficient_evidence', claims: [], sources: [], mode: 'local',
      abstention: locale === 'en' ? 'Review the lesson and try again.' : 'Revise a lição e tente novamente.' };
  }
  return { status: 'ok', claims: [localLinaAnswer(question, screen, locale)],
    sources: [{ sourceId: 'damlu-demo-guide' }], abstention: null, mode: 'local' };
}
