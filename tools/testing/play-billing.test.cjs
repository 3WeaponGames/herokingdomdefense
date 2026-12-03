'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { createLedger, digest } = require('../../services/play-billing/ledger.cjs');
const { playProducts } = require('../../assets/_script/ShopCatalog.js');
const { create: createPayments } = require('../../assets/_script/ShopPayments.js');

const bundle = 'hkd.bundle.archer-starter';
const gemPack = 'hkd.gems.100';
const storeSku = playProducts[bundle].playProductId;
const profile = {
  accountId: digest('player'),
  installationId: '11111111-1111-4111-8111-111111111111',
  expiresAt: Date.now() + 600000
};
const unconsumed = 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED';
const consumed = 'CONSUMPTION_STATE_CONSUMED';

function memoryFirestore() {
  let documents = new Map();
  let tail = Promise.resolve();
  function lookup(key) {
    return { exists: documents.has(key), data: () => structuredClone(documents.get(key)) };
  }
  return {
    doc: key => ({ key, get: async () => lookup(key) }),
    getAll: async (...refs) => refs.map(ref => lookup(ref.key)),
    runTransaction(callback) {
      const transaction = tail.then(async () => {
        const writes = new Map();
        const result = await callback({
          get: async ref => {
            assert.equal(writes.size, 0, 'Firestore reads precede writes');
            return lookup(ref.key);
          },
          create(ref, data) {
            assert.equal(documents.has(ref.key), false);
            writes.set(ref.key, data);
          },
          set: (ref, data) => writes.set(ref.key, data),
          update(ref, fields) {
            assert.equal(documents.has(ref.key), true);
            writes.set(ref.key, { ...documents.get(ref.key), ...fields });
          }
        });
        for (const [key, data] of writes) documents.set(key, structuredClone(data));
        return result;
      });
      tail = transaction.catch(() => {});
      return transaction;
    }
  };
}

function fixture(mode = 'test') {
  const purchases = new Map(), consumedTokens = [];
  let stamp = Date.now(), sequence = 0;
  let lostReply = false;
  const ledger = createLedger({
    db: memoryFirestore(), mode, now: () => stamp, newId: () => (++sequence).toString(16).padStart(48, '0'),
    publisher: {
      read: async token => structuredClone(purchases.get(token)),
      consume: async (sku, token) => {
        const row = purchases.get(token);
        assert.equal(row.productLineItem[0].productId, sku);
        assert.equal(row.purchaseStateContext.purchaseState, 'PURCHASED');
        row.productLineItem[0].productOfferDetails.consumptionState = consumed;
        consumedTokens.push(token);
        if (lostReply) throw new Error('Connection closed after Play consumed the purchase');
      }
    }
  });
  function record(token, intent, state = 'PURCHASED', testReceipt = true) {
    const row = {
      obfuscatedExternalAccountId: intent.accountId,
      obfuscatedExternalProfileId: intent.intentId,
      purchaseStateContext: { purchaseState: state },
      productLineItem: [{
        productId: playProducts[intent.productId].playProductId,
        productOfferDetails: { purchaseOptionId: 'buy', quantity: 1, refundableQuantity: 1, consumptionState: unconsumed }
      }]
    };
    if (testReceipt) row.testPurchaseContext = { fopType: 'TEST' };
    purchases.set(token, row);
    return row;
  }
  return { ledger, record, consumedTokens, advance: () => { stamp += 660000; }, loseConsumeReply: () => { lostReply = true; } };
}

test('the eleven Play IDs are valid and map to the existing game SKUs', () => {
  const ids = Object.values(playProducts).map(product => product.playProductId);
  assert.equal(ids.length, 11);
  assert.equal(new Set(ids).size, 11);
  assert.ok(ids.every(id => /^[a-z0-9][a-z0-9._]*$/.test(id)));
  assert.equal(storeSku, 'hkd.bundle.archer_starter');
  assert.equal(playProducts[gemPack].playProductId, gemPack);
});

test('Play receipts require the authoritative item, intent, state, offer, test mode and account', async () => {
  const { ledger, record, consumedTokens, loseConsumeReply } = fixture();
  const otherInstall = { ...profile, installationId: 'another-installation' };
  const otherPlayer = { ...profile, accountId: digest('different-player') };
  const [intent, duplicate] = await Promise.all([
    ledger.authorize(profile, { productId: bundle }),
    ledger.authorize(otherInstall, { productId: bundle })
  ]);
  assert.equal(intent.purchaseNumber, 1);
  assert.equal(duplicate.code, 'paymentPending');
  const receipt = { purchaseToken: 'test-order-1' };
  const row = record(receipt.purchaseToken, intent, 'PURCHASED', false);
  assert.deepEqual(await ledger.verify(profile, receipt), { status: 'unverified' });
  row.testPurchaseContext = {};
  assert.deepEqual(await ledger.verify(profile, receipt), { status: 'unverified' }, 'a reservation alone cannot grant');
  assert.equal((await ledger.start(otherInstall, intent)).ok, false);
  assert.equal((await ledger.start(profile, intent)).ok, true);
  assert.deepEqual(await ledger.verify(otherPlayer, receipt), { status: 'unverified' });
  assert.deepEqual(await ledger.verify(otherInstall, receipt), { status: 'unverified' });
  const item = row.productLineItem[0];
  item.productOfferDetails.refundableQuantity = 0;
  assert.deepEqual(await ledger.verify(profile, receipt), { status: 'unverified' });
  item.productOfferDetails.refundableQuantity = 1;
  item.productId = gemPack;
  assert.deepEqual(await ledger.verify(profile, receipt), { status: 'unverified' });
  item.productId = storeSku;
  row.purchaseStateContext.purchaseState = 'PENDING';
  assert.deepEqual(await ledger.verify(profile, receipt), { status: 'unverified' });
  row.purchaseStateContext.purchaseState = 'PURCHASED';
  assert.deepEqual(await ledger.finish(profile, receipt), { ok: false });

  const proof = await ledger.verify(profile, receipt);
  assert.deepEqual(proof, { status: 'verified', receiptId: digest(receipt.purchaseToken), accountId: profile.accountId, productId: bundle, purchaseNumber: 1 });
  assert.deepEqual(await ledger.verify(profile, receipt), proof, 'delivery retries get the same entitlement');
  assert.deepEqual(consumedTokens, []);
  loseConsumeReply();
  assert.deepEqual(await ledger.finish(profile, receipt), { ok: true }, 'a lost response is recovered by reading the Play record');
  assert.deepEqual(await ledger.finish(profile, receipt), { ok: true });
  assert.deepEqual(consumedTokens, [receipt.purchaseToken]);
  assert.deepEqual(await ledger.verify(profile, receipt), { status: 'unverified' });
  assert.equal((await ledger.session(otherInstall)).eligibility[bundle], 1);
  assert.equal((await ledger.session(otherInstall)).eligibility[gemPack], 0);

  const second = await ledger.authorize(profile, { productId: bundle });
  assert.equal(second.purchaseNumber, 2);
  assert.equal((await ledger.start(profile, second)).ok, true);
  const next = { purchaseToken: 'test-order-2' };
  record(next.purchaseToken, second);
  assert.equal((await ledger.verify(profile, next)).purchaseNumber, 2);
  assert.deepEqual(await ledger.finish(profile, next), { ok: true });
  assert.equal((await ledger.authorize(otherInstall, { productId: bundle })).code, 'purchaseLimit');
});

test('Play-recorded approval survives absence from the device list until Google confirms cancellation', async () => {
  const { ledger, record, advance } = fixture('live');
  const intent = await ledger.authorize(profile, { productId: gemPack });
  await ledger.start(profile, intent);
  const receipt = { purchaseToken: 'awaiting-approval' };
  const row = record(receipt.purchaseToken, intent, 'PENDING', false);
  assert.deepEqual(await ledger.observe(profile, receipt), { ok: true });
  advance();
  await ledger.reconcile(profile, { ownedIntents: [] });
  assert.equal((await ledger.authorize(profile, { productId: gemPack })).code, 'paymentPending');
  row.purchaseStateContext.purchaseState = 'CANCELLED';
  await ledger.reconcile({ ...profile, installationId: 'replacement-installation' }, { ownedIntents: [] });
  const retry = await ledger.authorize(profile, { productId: gemPack });
  assert.equal(retry.purchaseNumber, 1);
  assert.equal((await ledger.start(profile, retry)).ok, true);
  const next = { purchaseToken: 'approved' };
  const approved = record(next.purchaseToken, retry);
  assert.equal((await ledger.verify(profile, next)).status, 'unverified', 'the live verifier rejects a license-test order');
  delete approved.testPurchaseContext;
  assert.equal((await ledger.verify(profile, next)).purchaseNumber, 1);
  approved.purchaseStateContext.purchaseState = 'CANCELLED';
  await ledger.reconcile(profile, { ownedIntents: [] });
  assert.equal((await ledger.authorize(profile, { productId: gemPack })).purchaseNumber, 2, 'a verified ordinal cannot be reused after a refund');
});

test('Android checkout uses Play prices and completes only after the saved reward is durable', async () => {
  const { ledger, record, consumedTokens } = fixture();
  const payments = createPayments(), trace = [], window = {}, exported = {};
  const player = { udata: { data: {}, _cloudGeneration: 1 } };
  const payment = { productId: bundle, currency: 'USD', priceMinor: 199, purchaseLimit: 2 };
  let transaction;
  class VerifierRequest {
    open(method, url) {
      assert.equal(method, 'POST');
      this.operation = new URL(url).pathname.split('/').pop();
    }
    setRequestHeader(key, value) {
      if (key === 'Authorization') assert.equal(value, 'Bearer simulated-token');
    }
    send(body) {
      const input = JSON.parse(body);
      assert.equal(input.installationId, profile.installationId);
      trace.push(this.operation);
      ledger[this.operation](profile, input).then(result => {
        this.status = 200;
        this.responseText = JSON.stringify(result);
        this.onload();
      }, () => this.onerror());
    }
  }
  function native(_owner, method, _signature, id, operation, json) {
    if (method === 'getEndpoint') return 'https://billing.example.invalid';
    const input = JSON.parse(json);
    trace.push(operation);
    let response;
    switch (operation) {
      case 'signIn':
        response = { idToken: 'simulated-token', installationId: profile.installationId };
        break;
      case 'products':
        assert.deepEqual(input.productIds, [storeSku]);
        response = [{ productId: storeSku, currency: 'DKK', formattedPrice: '15,00 kr.' }];
        break;
      case 'checkout': {
        assert.equal(input.productId, storeSku);
        assert.equal(input.formattedPrice, '15,00 kr.');
        assert.equal(input.currency, 'DKK');
        const purchaseToken = 'new-play-order';
        record(purchaseToken, { ...input, productId: bundle });
        transaction = { ...input, purchaseToken, status: 'purchased', transactionId: digest(purchaseToken) };
        response = transaction;
        break;
      }
      case 'purchases':
        response = transaction ? [transaction] : [];
        break;
      default: throw new Error(operation);
    }
    queueMicrotask(() => window.hkdOnPlayBillingResult(id, JSON.stringify(response)));
    return true;
  }
  const source = fs.readFileSync(path.join(__dirname, '../../assets/_script/PlayShopPayments.js'), 'utf8');
  vm.runInNewContext(source, {
    cc: { sys: { isNative: true, os: 'Android', OS_ANDROID: 'Android' } },
    window, jsb: { reflection: { callStaticMethod: native } },
    XMLHttpRequest: VerifierRequest, exports: exported, setTimeout, clearTimeout,
    require: id => id === 'ShopCatalog' ? { playProducts } : payments
  });
  assert.equal(exported.needsSignIn(player), true);
  assert.equal((await payments.loadProducts([payment])).ok, false);
  assert.deepEqual(trace, []);
  assert.equal((await exported.connect(player)).ok, true);
  assert.equal(exported.needsSignIn(player), false);
  assert.equal((await payments.loadProducts([payment])).ok, true);
  assert.equal(payments.describe(payment).formattedPrice, '15,00 kr.');

  let durable = false;
  function fulfill(capability) {
    return payments.consumeVerifiedEntitlement(capability, proof => {
      assert.equal(proof.productId, bundle);
      assert.equal(proof.purchaseNumber, 1);
      trace.push(durable ? 'saved' : 'disk-error');
      return durable ? { ok: true } : { ok: false, code: 'save' };
    });
  }
  assert.deepEqual(await payments.purchase(payment, fulfill), { ok: false, code: 'save' });
  assert.deepEqual(trace.slice(-5), ['authorize', 'start', 'checkout', 'verify', 'disk-error']);
  assert.deepEqual(consumedTokens, []);
  durable = true;
  assert.equal((await payments.restorePending(fulfill)).ok, true);
  assert.deepEqual(trace.slice(-5), ['purchases', 'reconcile', 'verify', 'saved', 'finish']);
  assert.deepEqual(consumedTokens, [transaction.purchaseToken]);
});
