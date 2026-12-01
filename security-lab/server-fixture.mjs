import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';

export async function startLocalServer(t, settings = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'damlu-security-'));
  const file = join(directory, 'payments.json');
  const webhookSecret = randomBytes(32).toString('hex');
  const server = spawn(process.execPath, ['server/server.mjs'], {
    cwd:new URL('../', import.meta.url),
    env:{...process.env, ...settings, PORT:'0', DAMLU_ASSISTANT_PORT:'1',
      DAMLU_DATA_FILE:file, PIX_WEBHOOK_SECRET:webhookSecret},
    stdio:['ignore','pipe','pipe']
  });
  const closed = once(server, 'close');
  t.after(async () => {
    server.kill();
    await closed.catch(() => {});
    await rm(directory, {recursive:true, force:true});
  });
  let stderr = '';
  const stdout = [];
  server.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
  const lines = createInterface({input:server.stdout});
  lines.on('line', line => stdout.push(line));
  const [line] = await once(lines, 'line', {signal:AbortSignal.timeout(5000)});
  assert.match(line, /^Damlu local: http:\/\/127\.0\.0\.1:[1-9]\d*\/$/);
  return {
    base: new URL(line.split(' ').at(-1)),
    file,
    webhookSecret,
    logs: () => stdout.filter(line => line.startsWith('{')).map(line => JSON.parse(line)),
    containsLogText: value => stdout.some(line => line.includes(value)) || stderr.includes(value)
  };
}
