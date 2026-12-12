import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { isGoogleProxyAddress, trustProxy } from '../config/trustProxy.js';

/** Reproduce how Express derives req.ip: walk from the socket outwards. */
const ipFor = (socketPeer, xff) => {
  const chain = [socketPeer, ...xff.slice().reverse()];
  for (let hop = 0; hop < chain.length; hop += 1) {
    if (!trustProxy(chain[hop], hop)) return chain[hop];
  }
  return chain[chain.length - 1];
};

test('trust proxy: behind Firebase Hosting, req.ip is the real client, not the Google proxy', () => {
  assert.equal(ipFor('169.254.1.1', ['203.0.113.7', '66.249.82.10']), '203.0.113.7');
  assert.equal(ipFor('169.254.1.1', ['203.0.113.7', '192.178.4.2']), '203.0.113.7');
  assert.equal(ipFor('169.254.1.1', ['203.0.113.7', '74.125.209.3']), '203.0.113.7');
});

test('trust proxy: on the direct Cloud Run path, req.ip is the client', () => {
  assert.equal(ipFor('169.254.1.1', ['203.0.113.7']), '203.0.113.7');
});

test('trust proxy: a prepended X-Forwarded-For entry is never believed', () => {
  assert.equal(ipFor('169.254.1.1', ['1.2.3.4', '203.0.113.7']), '203.0.113.7');
  assert.equal(ipFor('169.254.1.1', ['1.2.3.4', '203.0.113.7', '66.249.82.10']), '203.0.113.7');
});

test('trust proxy: Google proxy address ranges', () => {
  assert.equal(isGoogleProxyAddress('66.249.93.200'), true);
  assert.equal(isGoogleProxyAddress('::ffff:66.249.82.10'), true);
  assert.equal(isGoogleProxyAddress('2001:4860:4860::8888'), true);
  assert.equal(isGoogleProxyAddress('203.0.113.7'), false);
  assert.equal(isGoogleProxyAddress('10.0.0.1'), false);
  assert.equal(isGoogleProxyAddress('2001:db8::1'), false);
  assert.equal(isGoogleProxyAddress('not-an-ip'), false);
  assert.equal(isGoogleProxyAddress(''), false);
  assert.equal(isGoogleProxyAddress(undefined), false);
});

test('trust proxy: Express itself derives req.ip with the function (two users, two buckets)', async () => {
  const app = express();
  app.set('trust proxy', trustProxy);
  app.get('/ip', (req, res) => res.json({ ip: req.ip }));
  const server = app.listen(0);
  const { port } = server.address();
  try {
    const get = (xff) => fetch(`http://127.0.0.1:${port}/ip`, { headers: { 'x-forwarded-for': xff } }).then((r) => r.json());
    assert.equal((await get('203.0.113.7, 66.249.82.10')).ip, '203.0.113.7');
    assert.equal((await get('198.51.100.9, 66.249.82.10')).ip, '198.51.100.9');
  } finally {
    server.close();
  }
});
