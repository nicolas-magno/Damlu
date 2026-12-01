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
        output.textContent = summary + ' · ' + result.sourceId;
      } catch {
        output.textContent = en ? 'Quantitative service unavailable.' : 'Serviço quantitativo indisponível.';
      } finally { button.disabled = false; }
    };
  }
});
