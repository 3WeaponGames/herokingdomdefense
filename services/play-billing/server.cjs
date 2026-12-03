'use strict';

const http = require('node:http');
const { Firestore } = require('@google-cloud/firestore');
const { GoogleAuth, OAuth2Client } = require('google-auth-library');
const { createLedger, digest } = require('./ledger.cjs');

const bodyLimit = 32768;
const operations = new Set(['session', 'authorize', 'start', 'cancel', 'reconcile', 'observe', 'verify', 'finish']);

function playPublisher(packageName) {
  const root = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/purchases`;
  const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
  const request = async (method, url) => {
    const client = await auth.getClient();
    const { data } = await client.request({ method, url, timeout: 10000 });
    return data;
  };
  return {
    read: token => request('GET', `${root}/productsv2/tokens/${encodeURIComponent(token)}`),
    consume: (product, token) => request('POST', `${root}/products/${encodeURIComponent(product)}/tokens/${encodeURIComponent(token)}:consume`)
  };
}

function playIdentity(audience, mode) {
  const google = new OAuth2Client(audience);
  return async token => {
    const ticket = await google.verifyIdToken({ idToken: token, audience });
    const { sub, exp } = ticket.getPayload();
    if (!sub || !Number.isFinite(exp)) throw new Error('Invalid Google identity');
    // Store a stable account reference. Email and display name stay out of the ledger.
    return { accountId: digest(`hero-kingdom-defense:${mode}:${sub}`), expiresAt: exp * 1000 };
  };
}

async function readBody(request) {
  const buffers = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > bodyLimit) throw new Error('Body too large');
    buffers.push(chunk);
  }
  const value = JSON.parse(Buffer.concat(buffers).toString('utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid JSON');
  return value;
}

function createServer({ ledger, authenticate }) {
  const json = (response, status, body) => {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify(body));
  };
  return http.createServer({ requestTimeout: 25000, headersTimeout: 10000 }, async (request, response) => {
    const operation = request.url?.split('/')[2];
    if (request.method !== 'POST' || !operations.has(operation) || request.url !== `/v1/${operation}`) {
      json(response, 404, { error: 'notFound' });
      return;
    }
    const authorization = request.headers.authorization;
    const token = typeof authorization === 'string' && /^Bearer ([A-Za-z0-9._-]{1,4096})$/.exec(authorization)?.[1];
    let identity;
    try {
      if (!token) throw new Error('Missing token');
      identity = await authenticate(token);
    } catch (error) {
      json(response, 401, { error: 'signInRequired' });
      return;
    }
    let body;
    try {
      body = await readBody(request);
      if (typeof body.installationId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.installationId)) {
        throw new Error('Invalid purchase profile');
      }
    } catch (error) {
      if (!response.destroyed) json(response, 400, { error: 'invalidRequest' });
      return;
    }
    try {
      const result = await ledger[operation]({ ...identity, installationId: body.installationId }, body);
      json(response, 200, result);
    } catch (error) {
      // Library errors can carry tokens and URLs. Log the failed operation only.
      console.error(`Play Billing ${operation} failed`);
      json(response, 503, { error: 'paymentUnavailable' });
    }
  });
}

if (require.main === module) {
  const packageName = process.env.HKD_PLAY_APPLICATION_ID || 'com.herokingdomdefense.game';
  const clientId = process.env.HKD_PLAY_BILLING_CLIENT_ID || '';
  const mode = process.env.HKD_PLAY_BILLING_MODE || 'test';
  if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(packageName) ||
      !/^[A-Za-z0-9-]+\.apps\.googleusercontent\.com$/.test(clientId)) throw new Error('Set the Android application ID and Google OAuth web client ID');
  const ledger = createLedger({ db: new Firestore(), publisher: playPublisher(packageName), mode });
  createServer({ ledger, authenticate: playIdentity(clientId, mode) }).listen(Number(process.env.PORT || 8080), '0.0.0.0');
}

module.exports = { createServer };
