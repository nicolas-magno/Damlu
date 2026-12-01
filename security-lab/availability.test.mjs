import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import test from 'node:test';
import {TRANSACTION_EXAMPLES} from '../dist/trust.js';
import {startLocalServer} from './server-fixture.mjs';

const ceiling = {durationMs:6000, requests:10, concurrency:2, latencyMs:500};
const rate = {limit:2, windowMs:2000};

function percentile(sorted, fraction) {
  return Number(sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(2));
}

test('disponibilidade em loopback sob tráfego leve e limitado', {timeout:13000}, async t => {
  const {base} = await startLocalServer(t, {
    DAMLU_API_RATE_LIMIT:String(rate.limit), DAMLU_API_RATE_WINDOW_MS:String(rate.windowMs)
  });
  const signal = AbortSignal.timeout(ceiling.durationMs);
  const stop = new AbortController();
  const started = performance.now();
  const measurements = [];
  let requests = 0;
  let active = 0;
  let peak = 0;
  let errors = 0;

  async function request(path, expected, input) {
    signal.throwIfAborted();
    stop.signal.throwIfAborted();
    assert.ok(++requests <= ceiling.requests, 'teto de requisições');
    assert.ok(++active <= ceiling.concurrency, 'teto de concorrência');
    peak = Math.max(peak, active);
    const start = performance.now();
    try {
      const response = await fetch(new URL(path, base), {
        method:input ? 'POST' : 'GET',
        headers:input ? {'Content-Type':'application/json'} : undefined,
        body:input ? JSON.stringify(input) : undefined,
        redirect:'error',
        signal:AbortSignal.any([signal, stop.signal, AbortSignal.timeout(ceiling.latencyMs)])
      });
      const data = await response.json();
      const latency = performance.now() - start;
      measurements.push({path, status:response.status, latency});
      assert.equal(response.status, expected);
      assert.ok(latency <= ceiling.latencyMs, 'latência excedeu o limite');
      if (path === '/api/health') assert.equal(data.ok, true);
      if (expected === 200 && input) assert.equal(data.functionName,'transfer');
      if (expected === 429) {
        assert.equal(data.status,'rate_limited');
        const retryAfter = Number(response.headers.get('retry-after'));
        assert.ok(Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 3);
        return retryAfter;
      }
    } catch (error) {
      errors++;
      stop.abort();
      throw error;
    } finally {
      active--;
    }
  }

  const health = () => request('/api/health', 200);
  const fixture = status => request('/api/fixtures/decode', status, TRANSACTION_EXAMPLES.transfer);

  try {
    await health();
    await Promise.all([fixture(200), fixture(200)]);
    const [retryAfter] = await Promise.all([fixture(429), health()]);
    await sleep(retryAfter * 1000, undefined, {signal});
    await fixture(200);
    await health();
  } finally {
    const latencies = measurements.map(sample => sample.latency).sort((a, b) => a - b);
    console.log(JSON.stringify({
      measurement:'loopback_availability', ceiling, rate, requests, peak,
      durationMs:Math.round(performance.now() - started),
      p50Ms:latencies.length ? percentile(latencies, .5) : null,
      p95Ms:latencies.length ? percentile(latencies, .95) : null,
      unexpectedErrorPct:Number((100 * errors / requests).toFixed(1)),
      expected429:measurements.filter(({status}) => status === 429).length,
      health:measurements.filter(({path}) => path === '/api/health').map(({status}) => status)
    }));
  }
});
