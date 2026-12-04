import {localService} from '../server/local-services.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHttpSecurity, SlidingWindowCounter } from '../server/http-security.mjs';
import { createAssistantProxy } from '../server/compliance-observability.mjs';

test('sliding counter carries partial history through a bucket boundary and separates keys', () => {
  let now = 59_500;
  const counter = new SlidingWindowCounter({now:()=>now});
  for (let i=0;i<3;i++) assert.equal(counter.sample('one',{limit:3}).allowed,true);
  assert.equal(counter.sample('one',{limit:3}).allowed,false);
  assert.equal(counter.sample('two',{limit:3}).allowed,true);
  now=61_000;
  assert.equal(counter.sample('one',{limit:3}).allowed,true);
  assert.equal(counter.sample('one',{limit:3}).allowed,false);
  now+=60_000;
  assert.equal(counter.sample('one',{limit:3}).allowed,true);
});

test('gate observes missed paths and ignores spoofed forwarding headers without a trusted proxy', () => {
  const events = [];
  const gate = createHttpSecurity({emit:row=>events.push(row)});
  const request = {socket:{remoteAddress:'127.0.0.1'},headers:{'x-forwarded-for':'192.0.2.2'}};
  const unknown = new URL('http://localhost/absent');
  assert.equal(gate.inspect(request,unknown).ip,'127.0.0.1');
  for (let i=0;i<15;i++) gate.record(gate.inspect(request,unknown),404);
  const blocked = gate.inspect(request,unknown);
  assert.ok(blocked.retryAfter>0);
  assert.equal(events[0].category,'scan');
  assert.doesNotMatch(JSON.stringify(events),/127\.0\.0\.1|absent/);
  assert.equal(gate.inspect(request,new URL('http://localhost/api/health')).retryAfter,0);
});

test('chat route uses the assistant rate limit', () => {
  const gate = createHttpSecurity();
  const request = {socket:{remoteAddress:'192.0.2.33'},headers:{}};
  const url = new URL('http://localhost/api/chat');
  for (let i=0;i<24;i++) assert.equal(gate.inspect(request,url).retryAfter,0);
  assert.ok(gate.inspect(request,url).retryAfter>0);
});

test('assistant proxy preserves upstream Retry-After and audits policy fallback', async t => {
  const events = [];
  const proxy = () => createAssistantProxy({ip:'127.0.0.1',client:'a'.repeat(16),proxyKey:'test-proxy-key',emit:row=>events.push(row)});
  const upstream = t.mock.method(globalThis,'fetch', async (_url,options) => {
    assert.equal(options.headers['x-damlu-client-ip'],'127.0.0.1');
    return new Response('',{status:429,headers:{'Retry-After':'17'}});
  });
  const dispatch = (_res,status,data,headers) => ({status,data,headers});
  const limited = proxy();
  await limited.fetch('http://127.0.0.1:8174/v1/assistant/turn',{body:'{}'});
  assert.equal(limited.wrap(dispatch)(null,429,{}).headers['Retry-After'],'17');
  upstream.mock.mockImplementation(async () => { throw new TypeError('offline'); });
  const offline = proxy();
  const input = {screen:'compliance',question:'Checklist KYC',kycChecklist:{form:true,address:false,funds:true}};
  const path = '/v1/assistant/turn';
  await assert.rejects(offline.fetch('http://127.0.0.1:8174'+path,{body:JSON.stringify(input)}));
  const result = offline.wrap(dispatch)(null,200,localService(path,input));
  assert.equal(result.status,200);
  assert.deepEqual(result.data.missing,['address']);
  assert.deepEqual(events[1].sources[0],{documentId:'politica-kyc',version:'1.0',item:'3.1'});
  assert.equal(events[1].mode,'local');
});
