import test from 'node:test';
import assert from 'node:assert/strict';
import { createLearningSync } from '../dist/learning-sync.js';

const key = 'damlu-learning-v2:account';
const storage = () => { const data = new Map(); return { getItem: name => data.get(name), setItem: (name, value) => data.set(name, value) }; };
const snapshot = () => ({ version: 2, audience: 'adult', courses: { adult: { study: { notes: { cota: { text: 'first', tips: [] }, risk: { text: 'risk', tips: [] } } } } } });
function server() {
  let current = { revision: 1, state: snapshot() };
  let offline = false;
  return { get: () => structuredClone(current), offline: value => offline = value,
    async fetch(_url, options) {
      if (offline) throw Error('offline');
      if (options.method === 'GET') return { ok: true, status: 200, json: async () => structuredClone(current) };
      const input = JSON.parse(options.body), conflict = input.revision !== current.revision;
      if (!conflict) current = { revision: current.revision + 1, state: input.state };
      return { ok: !conflict, status: conflict ? 409 : 200, json: async () => structuredClone(current) };
    }
  };
}
const edit = (sync, topic, text) => {
  const value = JSON.parse(sync.storage.getItem(key));
  value.courses.adult.study.notes[topic].text = text;
  sync.storage.setItem(key, JSON.stringify(value));
};
const note = (state, topic) => state.courses.adult.study.notes[topic].text;

test('two devices merge different notes and explicitly resolve conflicting text', async () => {
  const remote = server(), a = createLearningSync({ account: 'account', storage: storage(), fetcher: remote.fetch, delay: 100000 });
  const b = createLearningSync({ account: 'account', storage: storage(), fetcher: remote.fetch, delay: 100000 });
  try {
    await a.refresh(); await b.refresh();
    edit(a, 'cota', 'device A'); edit(b, 'risk', 'device B');
    await a.flush(); await b.flush();
    assert.equal(note(remote.get().state, 'cota'), 'device A');
    assert.equal(note(remote.get().state, 'risk'), 'device B');
    await a.refresh();
    edit(a, 'cota', 'conflicting A'); edit(b, 'cota', 'conflicting B');
    await a.flush(); await b.flush();
    assert.equal(b.status().phase, 'conflict');
    assert.equal(b.status().conflicts.length, 1);
    assert.equal(note(remote.get().state, 'cota'), 'conflicting A');
    assert.equal(note(JSON.parse(b.storage.getItem(key)), 'cota'), 'conflicting B', 'The unsent draft is retained');
    await b.resolve('local');
    assert.equal(b.status().phase, 'saved');
    assert.equal(note(remote.get().state, 'cota'), 'conflicting B');
    assert.equal(note(remote.get().state, 'risk'), 'device B');
  } finally { a.dispose(); b.dispose(); }
});

test('offline drafts survive reload and are saved when connectivity returns', async () => {
  const remote = server(), local = storage();
  const first = createLearningSync({ account: 'account', storage: local, fetcher: remote.fetch, delay: 100000 });
  await first.refresh(); remote.offline(true); edit(first, 'cota', 'offline note'); await first.flush();
  assert.equal(first.status().phase, 'offline'); first.dispose();
  remote.offline(false);
  const resumed = createLearningSync({ account: 'account', storage: local, fetcher: remote.fetch, delay: 100000 });
  try { await resumed.refresh(); assert.equal(note(remote.get().state, 'cota'), 'offline note'); assert.equal(resumed.status().phase, 'saved'); }
  finally { resumed.dispose(); }
});

test('resolving a conflict does not silently overwrite a newer unseen edit', async () => {
  const remote = server(), sync = createLearningSync({ account: 'account', storage: storage(), fetcher: remote.fetch, delay: 100000 });
  const publish = async text => {
    const value = remote.get(); value.state.courses.adult.study.notes.cota.text = text;
    await remote.fetch('', { method: 'PUT', body: JSON.stringify(value) });
  };
  try {
    await sync.refresh(); edit(sync, 'cota', 'my draft'); await publish('first remote edit'); await sync.flush();
    assert.equal(sync.status().phase, 'conflict');
    await publish('new unseen remote edit'); await sync.resolve('local');
    assert.equal(sync.status().phase, 'conflict');
    assert.equal(note(remote.get().state, 'cota'), 'new unseen remote edit');
    assert.equal(note(JSON.parse(sync.storage.getItem(key)), 'cota'), 'my draft');
  } finally { sync.dispose(); }
});

test('edits during an in-flight save are not replaced by its older response', async () => {
  const remote = server(); let release, sending;
  const gate = new Promise(resolve => release = resolve), started = new Promise(resolve => sending = resolve);
  let delayed = true;
  const sync = createLearningSync({ account: 'account', storage: storage(), delay: 100000, fetcher: async (...args) => {
    if (args[1].method === 'PUT' && delayed) { delayed = false; sending(); await gate; }
    return remote.fetch(...args);
  } });
  try {
    await sync.refresh(); edit(sync, 'cota', 'earlier'); const saved = sync.flush(); await started;
    edit(sync, 'cota', 'latest'); release(); await saved;
    assert.equal(note(remote.get().state, 'cota'), 'latest');
    assert.equal(sync.status().phase, 'saved');
  } finally { sync.dispose(); }
});

test('storage failure preserves the latest draft in session memory', async () => {
  const remote = server(), sync = createLearningSync({ account: 'account', delay: 100000, fetcher: remote.fetch,
    storage: { getItem() { throw Error('blocked'); }, setItem() { throw Error('full'); } } });
  try {
    await sync.refresh(); edit(sync, 'cota', 'session note');
    assert.equal(note(JSON.parse(sync.storage.getItem(key)), 'cota'), 'session note');
    await sync.flush(); assert.equal(note(remote.get().state, 'cota'), 'session note');
  } finally { sync.dispose(); }
});

test('expired sessions request sign-in without deleting the local draft', async () => {
  const local = storage(); local.setItem(key, JSON.stringify(snapshot()));
  const sync = createLearningSync({ account: 'account', storage: local, fetcher: async () => ({ ok: false, status: 401 }) });
  try { await sync.refresh(); assert.equal(sync.status().phase, 'signed-out'); assert.equal(note(JSON.parse(sync.storage.getItem(key)), 'cota'), 'first'); }
  finally { sync.dispose(); }
});
