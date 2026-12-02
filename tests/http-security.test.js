import test from 'node:test';
import assert from 'node:assert/strict';
import { createHttpSecurity, SlidingWindowCounter } from '../server/http-security.mjs';
import { assistantForwardHeaders } from '../server/compliance-observability.mjs';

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
  for (let i=0;i<20;i++) gate.record(gate.inspect(request,unknown),404);
  assert.equal(gate.inspect(request,unknown).retryAfter,0);
  for (let i=0;i<15;i++) gate.record(gate.inspect(request,new URL('http://localhost/fixture-'+i)),404);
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

test('adopts the rightmost forwarded address only for the configured proxy', () => {
  const gate = createHttpSecurity({trustedProxy:'127.0.0.1'});
  const route = new URL('http://localhost/v1/assistant/turn');
  const headers = {'x-forwarded-for':'192.0.2.11, 198.51.100.3'};
  assert.equal(gate.inspect({socket:{remoteAddress:'127.0.0.1'},headers},route).ip,'198.51.100.3');
  assert.equal(gate.inspect({socket:{remoteAddress:'127.0.0.2'},headers},route).ip,'127.0.0.2');
  assert.deepEqual(assistantForwardHeaders({ip:'198.51.100.3',requestId:'generated'}),{'content-type':'application/json'});
  assert.equal(assistantForwardHeaders({ip:'198.51.100.3',requestId:'generated',proxyKey:'fixture'})['x-request-id'],'generated');
});
