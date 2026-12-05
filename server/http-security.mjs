import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';

export class SlidingWindowCounter {
  constructor({ windowMs = 60_000, maxKeys = 5000, now = Date.now } = {}) {
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
    this.now = now;
    this.entries = new Map();
    this.lastSweep = -Infinity;
  }

  sample(key, { limit, count = true } = {}) {
    const now = this.now();
    const bucket = Math.floor(now / this.windowMs);
    const phase = now % this.windowMs;
    if (bucket !== this.lastSweep) {
      this.lastSweep = bucket;
      for (const [id, entry] of this.entries) if (bucket - entry.bucket > 1) this.entries.delete(id);
    }
    let entry = this.entries.get(key);
    if (!entry) {
      if (!count) return { allowed: true, retryAfter: 0 };
      if (this.entries.size >= this.maxKeys) return { allowed: false, retryAfter: Math.ceil(this.windowMs / 1000) };
      entry = { bucket, current: 0, previous: 0 };
      this.entries.set(key, entry);
    }
    if (entry.bucket !== bucket) {
      entry.previous = bucket - entry.bucket === 1 ? entry.current : 0;
      entry.current = 0;
      entry.bucket = bucket;
    }
    const estimate = entry.current + entry.previous * (1 - phase / this.windowMs);
    // A full current bucket must move into the previous bucket before it can decay.
    const wait = entry.current >= limit
      ? this.windowMs - phase + Math.max(0, (entry.current - limit + 1) / entry.current) * this.windowMs
      : (estimate - limit + 1) / Math.max(1, entry.previous) * this.windowMs;
    if (estimate >= limit) return { allowed: false, retryAfter: Math.max(1, Math.ceil(wait / 1000)) };
    if (count) entry.current++;
    return { allowed: true, retryAfter: 0 };
  }
}

const identityKey = randomBytes(32);
export const clientTag = ip => createHmac('sha256', identityKey).update(ip).digest('hex').slice(0, 16);

export function clientAddress(req, trustedProxy) {
  const address = req.socket.remoteAddress || 'unknown';
  if (!trustedProxy || address !== trustedProxy) return address;
  const header = req.headers['x-forwarded-for'];
  const forwarded = typeof header === 'string' && header.split(',').at(-1)?.trim();
  return isIP(forwarded) ? forwarded : address;
}

export function sqlSignal(raw) {
  const capped = raw.slice(0, 2048);
  let text;
  try { text = decodeURIComponent(capped.replaceAll('+', ' ')); } catch { text = capped; }
  // High-confidence signals for telemetry. Application queries must still bind parameters.
  return /\bunion\s+(?:all\s+)?select\b|;\s*(?:drop|alter|truncate)\s+table\b/i.test(text);
}

export function createHttpSecurity({ now = Date.now, trustedProxy, emit = () => {}, apiLimit = 90, windowMs = 60_000 } = {}) {
  if (!Number.isSafeInteger(apiLimit) || apiLimit < 1 || !Number.isSafeInteger(windowMs) || windowMs < 1000)
    throw new Error('Limite HTTP inválido.');
  if (trustedProxy && !isIP(trustedProxy)) throw new Error('DAMLU_TRUSTED_PROXY_IP deve ser um endereço IP.');
  const counters = new SlidingWindowCounter({ now, windowMs });
  const misses = new Map();
  const signalRow = (category,result,httpStatus)=>({event:'http_security',id:randomUUID(),
    requestId:result.requestId,at:now(),client:result.client,scope:result.scope,category,httpStatus});
  const scans = new SlidingWindowCounter({ now });
  function inspect(req, url, requestId=randomUUID()) {
    const ip = clientAddress(req, trustedProxy);
    const tag = clientTag(ip);
    const path = url.pathname;
    const scope = path === '/api/health' ? 'health' : path.startsWith('/api/auth/') ? 'auth' :
      path === '/api/chat' || path === '/api/learning/assess' || path.startsWith('/v1/assistant/') ? 'assistant' : path.startsWith('/api/') || path.startsWith('/quant/') ? 'api' : 'static';
    const verify = req.method === 'POST' && ['/api/auth/verify','/api/auth/incident-operator'].includes(path)
      || req.method === 'GET' && path === '/api/incidents' && Boolean(req.headers.authorization);
    const result = {client:tag,ip,scope,requestId,verify,method:req.method,missKey:clientTag(path),retryAfter:0};
    const signal = sqlSignal(path + url.search);
    const scan = scans.sample(ip, { limit: 15, count: false });
    const quota = counters.sample(ip + ':' + scope, { limit: { health: 120, auth: 10, assistant: 24, api: apiLimit, static: 240 }[scope] });
    if (signal || !quota.allowed || !scan.allowed && scope !== 'health') {
      const category = signal ? 'sql_pattern' : !scan.allowed && scope !== 'health' ? 'scan' : 'rate_limit';
      const retryAfter = signal ? 60 : category === 'scan' ? scan.retryAfter : quota.retryAfter;
      emit(signalRow(category,result,429));
      result.retryAfter = retryAfter;
    }
    return result;
  }
  function record(result, status) {
    if (result.verify && [400,401,403,422].includes(status)) {
      emit(signalRow('brute_force',{...result,scope:'auth.verify'},status));
    }
    if (status !== 404 || result.scope === 'health') return;
    const at = now();
    const recent = misses.get(result.client) ?? new Map();
    for (const [key,when] of recent) if (at-when>=60_000) recent.delete(key);
    misses.delete(result.client);
    misses.set(result.client,recent);
    if (misses.size>4096) misses.delete(misses.keys().next().value);
    if (recent.has(result.missKey) || recent.size>=30) return;
    recent.set(result.missKey,at);
    scans.sample(result.ip,{limit:15});
  }
  return { inspect, record };
}
