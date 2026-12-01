import assert from 'node:assert/strict';
import test from 'node:test';
import {createRateLimiter, classifyRequest, createIncidentTriage} from '../server/security.mjs';
import {renderPolicyMarkdown} from '../dist/features/compliance.js';
const escapeHtml = value => value.replace(/</g, "&lt;").replace(/>/g, "&gt;");

test('janela deslizante por IP recupera capacidade e mantém outro cliente disponível', () => {
  let now = 0;
  const check = createRateLimiter({limit: 3, windowMs: 1000, clock: () => now});
  for (let i = 0; i < 3; i++) assert.equal(check('client-a'), 0);
  assert.equal(check('client-a'), 2);
  assert.equal(check('client-b'), 0);
  now = 1001;
  assert.equal(check('client-a'), 1);
  now = 1400;
  assert.equal(check('client-a'), 0);
});

test('classifica sonda e sintaxe suspeita sem trafegar entrada pela rede', () => {
  assert.equal(classifyRequest('/.env'), 'scan');
  assert.equal(classifyRequest('/api/items', 'prefix UNION SELECT suffix'), 'sql_pattern');
  assert.equal(classifyRequest('/api/orders', '{"kind":"demo"}'), null);
});

test('markdown de política exibe marcadores HTML como texto', () => {
  assert.match(renderPolicyMarkdown('**<em>marcador local</em>**', escapeHtml), /<strong>&lt;em&gt;marcador local&lt;\/em&gt;<\/strong>/);
});

test('triagem agrupa eventos e alerta uma vez por tipo na janela', () => {
  const alerts = [];
  const record = createIncidentTriage({emit: alert => alerts.push(alert)});
  for (let i = 0; i < 5; i++) {
    record({ip: 'client', status: 'insufficient_evidence'});
    record({ip: 'client', status: 'injection_attempt'});
    record({ip: 'client', status: 429});
  }
  assert.deepEqual(alerts.map(alert => alert.kind).sort(), ['abstention', 'prompt_injection', 'rate_limit']);
});

test('SQLite em memória preserva a entrada sintética como um único valor', async () => {
  const {DatabaseSync} = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE contacts (label TEXT NOT NULL)');
    const insert = db.prepare('INSERT INTO contacts (label) VALUES (?)');
    const search = db.prepare('SELECT label FROM contacts WHERE label = ?');
    const label = "D'Ávila (demo); ?";
    insert.run(label);
    insert.run('Outra conta fictícia');
    assert.deepEqual(search.all(label).map(row => row.label), [label]);
    assert.deepEqual(search.all("D'Ávila (demo)"), []);
    assert.equal(db.prepare('SELECT count(*) AS total FROM contacts').get().total, 2);
  } finally {
    db.close();
  }
});
