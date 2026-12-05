// Reproducible fictional daily log returns, shared by statements and regime analysis.
export function fixtureReturns(seed, count = 252) {
  let state = 2026 + seed;
  function uniform() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return (state + 1) / 4294967297;
  }
  return Array.from({length:count}, () =>
    Math.sqrt(-2*Math.log(uniform())) * Math.cos(2*Math.PI*uniform()) * .009 + .0001);
}

export async function quantRequest(name, payload) {
  const response = await fetch('/quant/' + name, {method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload), signal:AbortSignal.timeout(32000)});
  if (!response.ok) throw Error('Quant unavailable');
  const result = await response.json();
  if (result.fictional !== true || !result.sourceId) throw Error('Missing provenance');
  return result;
}

export function explainScenario(name, result, en = false) {
  const text = (pt, english) => en ? english : pt;
  const number = (value, digits = 2) => Number.isFinite(value)
    ? new Intl.NumberFormat(en ? 'en-US' : 'pt-BR', { maximumFractionDigits: digits }).format(value) : '—';
  if (name === 'portfolio-optimize') {
    if (!Number.isFinite(result.usdWeight) || !Number.isFinite(result.cvar95)) throw Error('Invalid risk result');
    return {
      metrics: [
        [text('Parcela em USD no exemplo calculado', 'USD share in the calculated example'), number(result.usdWeight * 100, 1) + '%'],
        [text('Perda média nos 5% piores cenários (CVaR 95%)', 'Average loss in the worst 5% of scenarios (95% CVaR)'),
          new Intl.NumberFormat(en ? 'en-US' : 'pt-BR', { style: 'currency', currency: 'BRL' }).format(result.cvar95)]
      ],
      explanation: text('O modelo compara combinações de BRL e USD e mostra a que teve a menor perda média nos piores cenários simulados, para o exemplo fixo de R$ 10.200.',
        'The model compares BRL and USD combinations and shows the one with the lowest average loss in the worst simulated scenarios, for the fixed BRL 10,200 example.'),
      limit: text('Esse resultado não é uma indicação de quanto converter e não altera sua conta ou cotação.',
        'This result does not indicate how much to exchange and does not change your account or quote.')
    };
  }
  if (name === 'regime-hurst') {
    const first = result.windows?.[0], last = result.windows?.at(-1);
    if (!first || !last) throw Error('Invalid series result');
    const regimes = en ? { persistent: 'Persistent', reverting: 'Mean-reverting', neutral: 'Neutral', indeterminate: 'Indeterminate' }
      : { persistent: 'Persistente', reverting: 'Reversão à média', neutral: 'Neutro', indeterminate: 'Indeterminado' };
    if (!regimes[last.regime]) throw Error('Invalid series classification');
    return {
      metrics: [
        [text('Padrão do último trecho simulado', 'Pattern in the last simulated window'), regimes[last.regime]],
        [text('Índice de Hurst · primeiro → último trecho', 'Hurst index · first → last window'), number(first.hurstExponent, 4) + ' → ' + number(last.hurstExponent, 4)]
      ],
      explanation: text('O índice resume o padrão estatístico da série fictícia: acima de 0,5 indica persistência; abaixo de 0,5, reversão à média. Valores próximos de 0,5 não mostram um padrão forte.',
        'The index summarises the fictional series: above 0.5 indicates persistence; below 0.5, mean reversion. Values near 0.5 do not show a strong pattern.'),
      limit: text('A classificação descreve apenas o exemplo simulado. Ela não prevê a próxima cotação e não muda o câmbio do conversor.',
        'The classification only describes the simulated example. It does not predict the next rate or change the converter rate.')
    };
  }
  throw Error('Unsupported scenario explanation');
}

function renderExplanation(output, explanation) {
  const list = document.createElement('dl');
  for (const [label, value] of explanation.metrics) {
    const item = document.createElement('div');
    const term = document.createElement('dt'), detail = document.createElement('dd');
    term.textContent = label; detail.textContent = value;
    item.append(term, detail); list.append(item);
  }
  const description = document.createElement('p'), limit = document.createElement('p');
  description.textContent = explanation.explanation; limit.textContent = explanation.limit;
  limit.className = 'muted'; output.replaceChildren(list, description, limit);
}

// Only requests a calculation when the reader opens the scenario.
if (globalThis.customElements) customElements.define('damlu-scenario', class extends HTMLElement {
  connectedCallback() {
    const button = this.querySelector('button');
    if (!button) return;
    button.onclick = async () => {
      const output = this.querySelector('output');
      const name = this.dataset.model;
      const data = this.dataset;
      const en = document.documentElement.lang.startsWith('en');
      button.disabled = true;
      output.hidden = false;
      output.setAttribute('aria-busy', 'true');
      output.textContent = en ? 'Calculating the fictional example…' : 'Calculando o exemplo fictício…';
      try {
        let summary, result;
        if (name === 'portfolio-optimize') {
          result = await quantRequest(name,{initialBRL:10200});
          summary = 'USD ' + (100*result.usdWeight).toFixed(1) + '% · CVaR 95% BRL ' + result.cvar95.toFixed(2);
        } else if (name === 'regime-hurst') {
          result = await quantRequest(name,{returns:fixtureReturns(Number(data.seed),Number(data.days))});
          const w = result.windows.at(-1);
          const regimes = en ? {
            persistent: 'persistent', reverting: 'mean-reverting', neutral: 'neutral', indeterminate: 'indeterminate'
          } : {
            persistent: 'persistente', reverting: 'reversão à média', neutral: 'neutro', indeterminate: 'indeterminado'
          };
          const start = result.windows[0];
          summary = `H: ${start.hurstExponent?.toFixed(4) ?? '—'} → ${w.hurstExponent?.toFixed(4) ?? '—'} · ${regimes[w.regime]}`;
          summary += ` · ${en ? 'Excess kurtosis' : 'Excesso de curtose'} ${w.excessKurtosis?.toFixed(2) ?? '—'}`;
          summary += ` · ΔH ${w.multifractalSpread?.toFixed(2) ?? '—'}`;
        } else {
          result = await quantRequest(name,{spreadBps:100, earlyExitBps:200, shock:.3});
          summary = result.grid.map(cell => {
            const escape = cell.stable ? (en ? 'no pause in 30 days' : 'sem pausa em 30 dias')
              : (en ? 'first pause on day ' : 'primeira pausa no dia ') + cell.firstEscape;
            return `${cell.spreadBps}/${cell.earlyExitBps} bps · ${(100*cell.mintPausedRisk).toFixed(1)}% · ${escape}`;
          }).join(' | ');
        }
        if (data.presentation === 'explained') renderExplanation(output, explainScenario(name, result, en));
        else output.textContent = summary + ' · ' + result.sourceId;
      } catch {
        output.textContent = en ? 'The example could not be calculated. Try again.' : 'Não foi possível calcular o exemplo. Tente novamente.';
      } finally { button.disabled = false; output.setAttribute('aria-busy', 'false'); }
    };
  }
});
