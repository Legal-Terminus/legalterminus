/**
 * #415: which credential the Firebase Admin SDK runs with.
 *
 * - On Cloud Run the API runs as its own service account (lt-api-run /
 *   lt-api-qa-run) and uses Application Default Credentials: no key in the
 *   environment. Signed upload URLs are then signed by the IAM Credentials API
 *   (signBlob), which is why each runtime account holds Service Account Token
 *   Creator on ITSELF only.
 * - A service-account key (FIREBASE_PRIVATE_KEY + FIREBASE_CLIENT_EMAIL) is
 *   still honoured when both are set: local development with backend/.env, and a
 *   rollback to a revision deployed with the key. Half a key (one of the two) is
 *   ignored, so a stray variable cannot break start-up.
 *
 * Returns a description, not a credential, so it can be tested without a real key.
 */
export function credentialSource(env = process.env) {
  const privateKey = (env.FIREBASE_PRIVATE_KEY || '').trim();
  const clientEmail = (env.FIREBASE_CLIENT_EMAIL || '').trim();
  if (!privateKey || !clientEmail) return { mode: 'adc' };
  return {
    mode: 'key',
    serviceAccount: {
      type: 'service_account',
      project_id: env.FIREBASE_PROJECT_ID,
      private_key_id: env.FIREBASE_PRIVATE_KEY_ID,
      private_key: privateKey.replace(/\\n/g, '\n'),
      client_email: clientEmail,
      client_id: env.FIREBASE_CLIENT_ID,
      auth_uri: 'https://accounts.google.com/o/oauth2/auth',
      token_uri: 'https://oauth2.googleapis.com/token',
      auth_provider_x509_cert_url: 'https://www.googleapis.com/oauth2/v1/certs',
      client_x509_cert_url: env.FIREBASE_CLIENT_CERT_URL,
    },
  };
}
