export function createRateLimiter({limit, windowMs = 60_000, clock = () => performance.now(), maxClients = 4096}) {
  const clients = new Map();
  let lastSweep = -Infinity;
  return client => {
    const now = clock();
    const window = Math.floor(now / windowMs);
    if (now - lastSweep >= windowMs) {
      for (const [key, record] of clients) {
        if (record.window < window - 1) clients.delete(key);
      }
      lastSweep = now;
    }
    let record = clients.get(client);
    if (!record) {
      if (clients.size >= maxClients) return Math.ceil(windowMs / 1000);
      record = {window, current: 0, previous: 0};
      clients.set(client, record);
    }
    if (record.window !== window) {
      record.previous = record.window === window - 1 ? record.current : 0;
      record.current = 0;
      record.window = window;
    }
    const remaining = windowMs - now % windowMs;
    if (record.current + record.previous * remaining / windowMs + 1 > limit) {
      const capacity = limit - record.current - 1;
      const wait = capacity < 0 ? remaining + windowMs / limit
        : remaining - windowMs * capacity / record.previous;
      return Math.max(1, Math.ceil(wait / 1000));
    }
    record.current++;
    return 0;
  };
}

export function classifyRequest(path, query = '') {
  try { path = decodeURIComponent(path); } catch { return 'scan'; }
  if (/(?:^|\/)(?:\.env(?:\.[^/]*)?|\.git|wp-admin|phpmyadmin)(?:\/|$)/i.test(path)) return 'scan';
  if (/\bunion\s+(?:all\s+)?select\b|\b(?:drop|alter)\s+table\b/i.test(path + ' ' + query)) return 'sql_pattern';
  return null;
}

const incidentTypes = new Map([
  ['insufficient_evidence', ['abstention', 3, 'Abstenções repetidas do assistente.']],
  ['human_review', ['abstention', 3, 'Revisões humanas repetidas.']],
  ['injection_attempt', ['prompt_injection', 2, 'Tentativas repetidas de manipular as instruções.']],
  [429, ['rate_limit', 2, 'Limites de requisição atingidos repetidamente.']]
]);

export function createIncidentTriage({emit, clock = () => performance.now(), windowMs = 60_000}) {
  let window = -1;
  const counters = new Map();
  return ({status}) => {
    const entry = incidentTypes.get(status);
    if (!entry) return;
    const currentWindow = Math.floor(clock() / windowMs);
    if (currentWindow !== window) {
      counters.clear();
      window = currentWindow;
    }
    const [kind, threshold, message] = entry;
    const count = (counters.get(kind) ?? 0) + 1;
    counters.set(kind, count);
    if (count === threshold) emit({event:'incident_alert', kind, count, message});
  };
}
