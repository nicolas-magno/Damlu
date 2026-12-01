import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { SlidingWindowCounter } from '../server/http-security.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const lifetime = 30 * 60_000;

export function createPatchedLab({ ownerToken, reviewerToken, now = Date.now, limit = 12 }) {
  if (![ownerToken, reviewerToken].every(token => typeof token === 'string' && /^[A-Za-z0-9_-]{43,128}$/.test(token)) ||
      ownerToken === reviewerToken) throw new Error('Configure duas credenciais de laboratório distintas e aleatórias.');
  const sessions = new Map([[hash(ownerToken), 'owner'], [hash(reviewerToken), 'reviewer']]);
  const expires = now() + lifetime;
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE records (id TEXT PRIMARY KEY, owner TEXT NOT NULL, label TEXT NOT NULL);
    INSERT INTO records VALUES ('record-a','owner','O''Brien'), ('record-b','reviewer','Revisão');`);
  const byId = db.prepare('SELECT id, label FROM records WHERE owner = ? AND id = ?');
  const byLabel = db.prepare('SELECT id, label FROM records WHERE owner = ? AND label = ?');
  const limiter = new SlidingWindowCounter({ now });
  const server = createServer((req, res) => {
    function send(status, content, type = 'application/json; charset=utf-8', extra = {}) {
      res.writeHead(status, { 'Content-Type':type, 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; sandbox", ...extra });
      res.end(type.startsWith('text/plain') ? content : JSON.stringify(content));
    }
    let target;
    try { target = new URL(req.url,'http://localhost'); }
    catch { return send(400, { error:'invalid_request' }); }
    if (req.method !== 'GET') return send(405, {error:'method_not_allowed'});
    if (target.pathname === '/health') return send(200, {ok:true});
    const quota = limiter.sample(req.socket.remoteAddress || 'unknown', { limit });
    if (!quota.allowed) return send(429, {error:'try_later'}, undefined, {'Retry-After':String(quota.retryAfter)});
    if (target.pathname === '/echo') {
      return send(200, (target.searchParams.get('text') ?? '').slice(0, 500), 'text/plain; charset=utf-8');
    }
    if (!['/records','/search'].includes(target.pathname)) return send(404,{error:'not_found'});
    const token = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43,128})$/)?.[1];
    const owner = token && now() < expires && sessions.get(hash(token));
    if (!owner) return send(401,{error:'authentication_required'});
    const value = (target.searchParams.get(target.pathname === '/records' ? 'id' : 'label') ?? '').slice(0, 160);
    const record = (target.pathname === '/records' ? byId : byLabel).get(owner, value);
    return record ? send(200,record) : send(404,{error:'not_found'});
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createPatchedLab({ownerToken:process.env.LAB_OWNER_BEARER, reviewerToken:process.env.LAB_REVIEWER_BEARER});
  server.listen(Number(process.env.LAB_PORT || 4190),'127.0.0.1',() => {
    console.log('Lab defensivo em loopback. Use dados fictícios.');
  });
}
