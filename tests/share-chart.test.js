import test from 'node:test';
import assert from 'node:assert/strict';
import { createShareSimulator } from '../dist/features/share-simulator.js';
import { simulate } from '../dist/domain.js';

const formatter = (value, currency) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(value);
function simulator() {
  return createShareSimulator({ app: { lang: 'pt' }, T: pt => pt, esc: String, fmtMoney: formatter,
    investor: { get: () => ({ prefs: {}, kyc: {} }) }, shell() {} });
}

test('share chart grows upward from zero and preserves the cash remainder', async () => {
  const saved = globalThis.location;
  globalThis.location = { href: 'http://localhost/#simulation' };
  try {
    const chart = simulator();
    for (const scenario of [0, 1, 2]) {
      await chart.onClick({ dataset: { shareScenario: String(scenario) } });
      const html = chart.render();
      const bars = [...html.matchAll(/class="share-bar(?: active)?"[^>]+y="([\d.]+)"[^>]+height="([\d.]+)"/g)];
      assert.equal(bars.length, 6);
      for (const [, y, height] of bars) {
        assert.ok(Number(height) >= 0);
        assert.ok(Math.abs(Number(y) + Number(height) - 192) < 1e-8, 'Every bar uses the same zero baseline');
      }
      assert.ok(Number(bars[0][2]) >= Number(bars[1][2]), 'IOF reduces value');
      assert.ok(Number(bars[1][2]) >= Number(bars[2][2]), 'Spread reduces value');
      assert.equal(bars[3][2], bars[4][2], 'Dividing by share price does not deduct money');
      await chart.onClick({ dataset: { shareStep: '5' } });
      const final = chart.render().split('id="share-step-value"')[1].split('</div>')[0];
      const q = simulate(10200, scenario === 1 ? 550 : 500, scenario === 2);
      assert.ok(final.includes(formatter(q.residualUSD, 'USD')));
      assert.match(final, /não são uma taxa/);
    }
  } finally { globalThis.location = saved; }
});

test('selecting a step explains its calculation and ignores invalid selections', async () => {
  const saved = globalThis.location;
  globalThis.location = { href: 'http://localhost/#simulation' };
  try {
    const chart = simulator();
    await chart.onClick({ dataset: { shareStep: '2' } });
    assert.match(chart.render().split('id="share-step-value"')[1], /spread de 2%.*5,00.*5,10/s);
    await chart.onClick({ dataset: { shareStep: '4' } });
    assert.match(chart.render().split('id="share-step-value"')[1], /não desconta dinheiro/);
    await chart.onClick({ dataset: { shareStep: '99' } });
    assert.match(chart.render().split('id="share-step-value"')[1], /não desconta dinheiro/);
  } finally { globalThis.location = saved; }
});
