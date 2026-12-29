/**
 * #415: on Cloud Run the API runs on its own service account's Application
 * Default Credentials; a service-account key is used only when one is supplied.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { credentialSource } from '../config/firebaseCredential.js';

const KEY = '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n';

test('no key in the environment → Application Default Credentials', () => {
  assert.deepEqual(credentialSource({ FIREBASE_PROJECT_ID: 'p' }), { mode: 'adc' });
  assert.deepEqual(credentialSource({}), { mode: 'adc' });
});

test('half a key is ignored, not a start-up failure', () => {
  assert.equal(credentialSource({ FIREBASE_PRIVATE_KEY: KEY }).mode, 'adc');
  assert.equal(credentialSource({ FIREBASE_CLIENT_EMAIL: 'sa@p.iam.gserviceaccount.com' }).mode, 'adc');
  assert.equal(credentialSource({ FIREBASE_PRIVATE_KEY: '  ', FIREBASE_CLIENT_EMAIL: 'sa@p.iam.gserviceaccount.com' }).mode, 'adc');
});

test('a full key (local .env, or a rollback revision) is still used', () => {
  const s = credentialSource({
    FIREBASE_PROJECT_ID: 'p',
    FIREBASE_PRIVATE_KEY: KEY,
    FIREBASE_PRIVATE_KEY_ID: 'kid',
    FIREBASE_CLIENT_EMAIL: 'sa@p.iam.gserviceaccount.com',
  });
  assert.equal(s.mode, 'key');
  assert.equal(s.serviceAccount.client_email, 'sa@p.iam.gserviceaccount.com');
  assert.equal(s.serviceAccount.project_id, 'p');
  assert.equal(s.serviceAccount.private_key_id, 'kid');
  // Escaped newlines from an env file become real ones.
  assert.ok(s.serviceAccount.private_key.includes('\n'));
  assert.ok(!s.serviceAccount.private_key.includes('\\n'));
});
