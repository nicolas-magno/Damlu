import { once } from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPatchedLab } from './patched-app.mjs';

async function lab(t, options = {}) {
  const ownerToken = randomBytes(32).toString('base64url');
  const reviewerToken = randomBytes(32).toString('base64url');
  const server = createPatchedLab({ownerToken, reviewerToken, ...options});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const get = (path, token) => fetch('http://127.0.0.1:'+server.address().port+path,{
    headers:token ? {authorization:'Bearer '+token} : {}
  });
  return {get,ownerToken,reviewerToken};
}

test('consultas parametrizadas preservam apóstrofos de nomes legítimos', async t => {
  const {get,ownerToken} = await lab(t);
  const result = await get('/search?'+new URLSearchParams({label:"O'Brien"}),ownerToken);
  assert.equal(result.status,200);
  assert.equal((await result.json()).label,"O'Brien");
});

test('echo serve dados como texto com nosniff e política de conteúdo', async t => {
  const {get} = await lab(t);
  const sample = 'A < B & C > D';
  const result = await get('/echo?'+new URLSearchParams({text:sample}));
  assert.match(result.headers.get('content-type'),/^text\/plain/);
  assert.equal(result.headers.get('x-content-type-options'),'nosniff');
  assert.match(result.headers.get('content-security-policy'),/default-src 'none'/);
  assert.equal(await result.text(),sample);
});

test('cada credencial só vê seus objetos e o laboratório exige segredos injetados', async t => {
  const {get,ownerToken,reviewerToken} = await lab(t);
  assert.equal((await get('/records?id=record-a',ownerToken)).status,200);
  assert.equal((await get('/records?id=record-a',reviewerToken)).status,404);
  assert.equal((await get('/records?id=record-a')).status,401);
  assert.throws(() => createPatchedLab({}),/credenciais/);
});

test('credencial expira e o serviço mantém a saúde ao aplicar a cota', async t => {
  let now = 0;
  const {get,ownerToken} = await lab(t,{now:()=>now,limit:2});
  assert.equal((await get('/records?id=record-a',ownerToken)).status,200);
  assert.equal((await get('/records?id=record-a',ownerToken)).status,200);
  const limited = await get('/records?id=record-a',ownerToken);
  assert.equal(limited.status,429);
  assert.ok(Number(limited.headers.get('retry-after'))>0);
  assert.equal((await get('/health')).status,200);
  now = 31*60_000;
  assert.equal((await get('/records?id=record-a',ownerToken)).status,401);
});
