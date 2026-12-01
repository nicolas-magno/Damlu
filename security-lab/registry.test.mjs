import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {generateKeyPairSync, sign} from 'node:crypto';
import {copyFile, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import test from 'node:test';

test('gerador assina metadados de rede e finalidade e valida uma chave efêmera', async t => {
  const root = await mkdtemp(join(tmpdir(), 'damlu-registry-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  await mkdir(join(root,'scripts'));
  await mkdir(join(root,'dist','fixtures'), {recursive:true});
  await writeFile(join(root,'package.json'), '{"type":"module"}');
  await copyFile(new URL('../scripts/build-trust-registry.mjs',import.meta.url),join(root,'scripts','build-trust-registry.mjs'));
  await copyFile(new URL('../dist/trust.js',import.meta.url),join(root,'dist','trust.js'));
  await copyFile(new URL('../dist/trust-key.js',import.meta.url),join(root,'dist','trust-key.js'));

  const {privateKey} = generateKeyPairSync('ed25519');
  const key = privateKey.export({format:'der',type:'pkcs8'}).toString('base64');
  const address = '0x' + 'ab'.repeat(20);
  const manifest = {
    version:'fixture-v1', issuedAt:'2026-11-30T12:00:00Z', expiresAt:'2026-12-02T12:00:00Z',
    addresses:[{address, chainId:11155111, purpose:'Carteira operadora fictícia', source:'https://registry.example/damlu-fixture'}]
  };
  const path = join(root, 'enderecos.json');
  const build = () => spawnSync(process.execPath, ['scripts/build-trust-registry.mjs','--official-addresses',path], {
    cwd:root, env:{...process.env, TRUST_SIGNING_KEY_PKCS8_BASE64:key}, encoding:'utf8', timeout:2500
  });

  await writeFile(path, JSON.stringify(manifest));
  const output = build();
  assert.equal(output.status, 0);
  const generatedKey=await readFile(join(root,'dist','trust-key.js'),'utf8');
  assert.ok(generatedKey.includes('registryKey'));
  assert.ok(![output.stdout,output.stderr].some(log => log.includes(key)));
  const signedPath = join(root,'dist','fixtures','registro-assinado.json');
  const registry = JSON.parse(await readFile(signedPath,'utf8'));
  const {verifySignedRegistry, checkRegisteredIdentifier} = await import(pathToFileURL(join(root,'dist','trust.js')));
  const clock = t.mock.method(Date,'now',() => Date.parse(manifest.issuedAt));
  assert.deepEqual(registry.payload.officialAddresses, manifest.addresses);
  assert.equal(await verifySignedRegistry(registry), true);
  assert.equal(checkRegisteredIdentifier(registry,address,{chainId:11155111}).status,'known');
  assert.equal(checkRegisteredIdentifier(registry,address,{chainId:1}).status,'unknown');
  assert.equal(checkRegisteredIdentifier(registry,address).status,'unknown');

  const changed = structuredClone(registry);
  changed.payload.officialAddresses[0].chainId = 1;
  assert.equal(await verifySignedRegistry(changed),false);
  const other = generateKeyPairSync('ed25519');
  const replacement = {...registry, publicKey:other.publicKey.export({format:'jwk'}),
    signature:sign(null,Buffer.from(JSON.stringify(registry.payload)),other.privateKey).toString('base64url')};
  assert.equal(await verifySignedRegistry(replacement),false);
  clock.mock.mockImplementation(() => Date.parse(manifest.expiresAt));
  assert.equal(await verifySignedRegistry(registry),false);

  await writeFile(path, JSON.stringify({...manifest, addresses:[{address,chainId:11155111,purpose:'Carteira privada de teste'}]}));
  const rejected = build();
  assert.notEqual(rejected.status,0);
  assert.ok(![rejected.stdout,rejected.stderr].some(log => log.includes(key)));
  assert.deepEqual(JSON.parse(await readFile(signedPath,'utf8')),registry);
});
