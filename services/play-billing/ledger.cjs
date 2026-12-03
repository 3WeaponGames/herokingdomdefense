'use strict';

const { createHash, randomBytes } = require('node:crypto');
const { playProducts } = require('../../assets/_script/ShopCatalog.js');

const RESERVED_MS = 5 * 60 * 1000;
const CHECKOUT_RECOVERY_MS = 10 * 60 * 1000;
const UNCONSUMED = 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED';
const CONSUMED = 'CONSUMPTION_STATE_CONSUMED';
const productIds = Object.keys(playProducts);
const appSku = new Map(productIds.map(id => [playProducts[id].playProductId, id]));
const hexId = value => typeof value === 'string' && /^[a-f0-9]{48}$/.test(value);
const tokenText = value => typeof value === 'string' && value.length > 0 && value.length <= 4096;
const digest = value => createHash('sha256').update(value).digest('hex');
const doc = snapshot => snapshot.exists ? snapshot.data() : null;

function allowsOffer(line) {
  const offer = line?.productOfferDetails;
  return offer && offer.quantity === 1 && offer.refundableQuantity === 1 &&
    !offer.offerId && !offer.rentOfferDetails && !offer.preorderOfferDetails &&
    (!offer.purchaseOptionId || offer.purchaseOptionId === 'buy');
}

function createLedger({ db, publisher, mode, now = Date.now, newId = () => randomBytes(24).toString('hex') }) {
  if (!['test', 'live'].includes(mode)) throw new Error('Billing mode must be test or live');
  const prefix = `billing/${mode}`;
  const productRef = (account, product) => db.doc(`${prefix}/accounts/${account}/products/${product}`);
  const intentRef = id => db.doc(`${prefix}/intents/${id}`);
  const receiptRef = id => db.doc(`${prefix}/receipts/${id}`);
  const owns = (row, profile) => row && row.accountId === profile.accountId && row.installationId === profile.installationId;
  const proof = (receiptId, row) => ({
    status: 'verified', receiptId, productId: row.productId, accountId: row.accountId, purchaseNumber: row.purchaseNumber
  });
  const emptyProduct = { purchaseCount: 0, activeIntent: null };
  const readProducts = accountId => db.getAll(...productIds.map(productId => productRef(accountId, productId)));

  async function session(profile) {
    const products = await readProducts(profile.accountId);
    const eligibility = Object.fromEntries(productIds.map((id, index) => [id, doc(products[index])?.purchaseCount ?? 0]));
    return { accountId: profile.accountId, expiresAt: profile.expiresAt, eligibility };
  }

  async function authorize(profile, { productId }) {
    const product = playProducts[productId];
    if (!product) return { allowed: false, code: 'paymentUnavailable' };
    const intentId = newId();
    const productDoc = productRef(profile.accountId, productId);
    return db.runTransaction(async tx => {
      const stock = doc(await tx.get(productDoc)) || emptyProduct;
      const denied = {
        allowed: false, accountId: profile.accountId, productId,
        purchaseCount: stock.purchaseCount, firstPurchaseAvailable: stock.purchaseCount === 0
      };
      if (product.purchaseLimit && stock.purchaseCount >= product.purchaseLimit) return { ...denied, code: 'purchaseLimit' };
      if (stock.activeIntent) {
        const priorRef = intentRef(stock.activeIntent);
        const prior = doc(await tx.get(priorRef));
        if (!prior || prior.phase !== 'reserved' || now() - prior.changedAt < RESERVED_MS) return { ...denied, code: 'paymentPending' };
        tx.update(priorRef, { phase: 'cancelled', changedAt: now() });
      }
      const purchaseNumber = stock.purchaseCount + 1;
      tx.create(intentRef(intentId), {
        accountId: profile.accountId, installationId: profile.installationId, productId, purchaseNumber,
        phase: 'reserved', changedAt: now()
      });
      tx.set(productDoc, { ...stock, activeIntent: intentId });
      return { allowed: true, intentId, accountId: profile.accountId, productId, purchaseNumber };
    });
  }

  async function changeIntent(profile, { intentId }, start, cutoff, cancelledOnPlay = false) {
    if (!hexId(intentId)) return { ok: false };
    return db.runTransaction(async tx => {
      const ref = intentRef(intentId);
      const order = doc(await tx.get(ref));
      if (!owns(order, profile) || !(['reserved', 'started'].includes(order.phase) ||
          cancelledOnPlay && order.phase === 'pending')) return { ok: false };
      const productDoc = productRef(order.accountId, order.productId);
      const product = doc(await tx.get(productDoc));
      if (!product || product.activeIntent !== intentId) return { ok: false };
      if (start && (order.phase !== 'reserved' || now() - order.changedAt >= RESERVED_MS)) return { ok: false };
      if (cutoff !== undefined && order.changedAt > cutoff) return { ok: false };
      tx.update(ref, { phase: start ? 'started' : 'cancelled', purchaseToken: null, changedAt: now() });
      if (!start) tx.update(productDoc, { activeIntent: null });
      return { ok: true };
    });
  }

  async function observe(profile, { purchaseToken }) {
    if (!tokenText(purchaseToken)) return { ok: false };
    const purchase = await publisher.read(purchaseToken);
    const intentId = purchase?.obfuscatedExternalProfileId;
    const productId = appSku.get(purchase?.productLineItem?.[0]?.productId);
    if (purchase?.purchaseStateContext?.purchaseState !== 'PENDING' ||
        purchase.obfuscatedExternalAccountId !== profile.accountId || !hexId(intentId) ||
        purchase.productLineItem?.length !== 1 || !productId) return { ok: false };
    return db.runTransaction(async tx => {
      const ref = intentRef(intentId);
      const order = doc(await tx.get(ref));
      if (!owns(order, profile) || order.productId !== productId ||
          !(order.phase === 'started' || order.phase === 'pending' && order.purchaseToken === purchaseToken)) return { ok: false };
      if (order.phase === 'started') tx.update(ref, { phase: 'pending', purchaseToken, changedAt: now() });
      return { ok: true };
    });
  }

  async function verify(profile, { purchaseToken }) {
    const unverified = { status: 'unverified' };
    if (!tokenText(purchaseToken)) return unverified;
    const claimed = await publisher.read(purchaseToken);
    const intentId = claimed?.obfuscatedExternalProfileId;
    const line = claimed?.productLineItem?.[0];
    const productId = appSku.get(line?.productId);
    if (claimed?.purchaseStateContext?.purchaseState !== 'PURCHASED' || claimed.obfuscatedExternalAccountId !== profile.accountId ||
        !hexId(intentId) || claimed.productLineItem?.length !== 1 || !playProducts[productId] || !allowsOffer(line) ||
        Boolean(claimed.testPurchaseContext) !== (mode === 'test') ||
        line.productOfferDetails.consumptionState !== UNCONSUMED) return unverified;
    const receiptId = digest(purchaseToken);
    return db.runTransaction(async tx => {
      const receiptDoc = receiptRef(receiptId);
      const previous = doc(await tx.get(receiptDoc));
      if (previous) return owns(previous, profile) && previous.intentId === intentId &&
        previous.productId === productId && previous.phase === 'delivering' ? proof(receiptId, previous) : unverified;
      const orderDoc = intentRef(intentId);
      const order = doc(await tx.get(orderDoc));
      if (!owns(order, profile) || order.productId !== productId ||
          !(order.phase === 'started' || order.phase === 'pending' && order.purchaseToken === purchaseToken)) return unverified;
      const productDoc = productRef(profile.accountId, productId);
      const stock = doc(await tx.get(productDoc));
      if (!stock || stock.activeIntent !== intentId || order.purchaseNumber !== stock.purchaseCount + 1) return unverified;
      const receipt = {
        accountId: profile.accountId, installationId: profile.installationId, intentId, productId,
        purchaseNumber: order.purchaseNumber, purchaseToken, phase: 'delivering', changedAt: now()
      };
      tx.create(receiptDoc, receipt);
      tx.update(orderDoc, { phase: 'delivering', purchaseToken: null, receiptId, changedAt: now() });
      tx.update(productDoc, { purchaseCount: order.purchaseNumber });
      return proof(receiptId, receipt);
    });
  }

  async function closeReceipt(profile, receiptId, phase) {
    return db.runTransaction(async tx => {
      const receiptDoc = receiptRef(receiptId);
      const receipt = doc(await tx.get(receiptDoc));
      if (!owns(receipt, profile)) return { ok: false };
      if (receipt.phase === phase) return { ok: true };
      if (receipt.phase !== 'delivering') return { ok: false };
      const productDoc = productRef(profile.accountId, receipt.productId);
      const stock = doc(await tx.get(productDoc));
      tx.update(receiptDoc, { phase, purchaseToken: null, changedAt: now() });
      tx.update(intentRef(receipt.intentId), { phase, changedAt: now() });
      if (stock?.activeIntent === receipt.intentId) tx.update(productDoc, { activeIntent: null });
      return { ok: true };
    });
  }

  function terminalPhase(row, purchase) {
    if (purchase?.obfuscatedExternalAccountId !== row.accountId || purchase?.obfuscatedExternalProfileId !== row.intentId ||
        purchase.productLineItem?.[0]?.productId !== playProducts[row.productId].playProductId) return null;
    if (purchase.purchaseStateContext?.purchaseState === 'CANCELLED') return 'refunded';
    return purchase.productLineItem[0].productOfferDetails?.consumptionState === CONSUMED ? 'completed' : null;
  }

  async function finish(profile, { purchaseToken }) {
    if (!tokenText(purchaseToken)) return { ok: false };
    const receiptId = digest(purchaseToken);
    const row = doc(await receiptRef(receiptId).get());
    if (!owns(row, profile)) return { ok: false };
    if (row.phase === 'completed') return { ok: true };
    if (row.phase !== 'delivering') return { ok: false };
    // The game calls finish after its reward journal and receipt are durable.
    try {
      await publisher.consume(playProducts[row.productId].playProductId, purchaseToken);
    } catch (error) {
      const phase = terminalPhase(row, await publisher.read(purchaseToken));
      if (!phase) throw error;
      const result = await closeReceipt(profile, receiptId, phase);
      return { ok: phase === 'completed' && result.ok };
    }
    return closeReceipt(profile, receiptId, 'completed');
  }

  async function reconcile(profile, { ownedIntents }) {
    if (!Array.isArray(ownedIntents) || ownedIntents.length > 100 || !ownedIntents.every(hexId)) return { ok: false };
    const owned = new Set(ownedIntents);
    const products = await readProducts(profile.accountId);
    await Promise.all(products.map(async snapshot => {
      const id = doc(snapshot)?.activeIntent;
      if (!id || owned.has(id)) return;
      const row = doc(await intentRef(id).get());
      if (!row || row.accountId !== profile.accountId) return;
      if (['reserved', 'started'].includes(row.phase) && now() - row.changedAt >= CHECKOUT_RECOVERY_MS) {
        // Only the original installation can report the absence of an unobserved checkout.
        await changeIntent(profile, { intentId: id }, false, now() - CHECKOUT_RECOVERY_MS);
      } else if (row.phase === 'pending' && row.purchaseToken) {
        const purchase = await publisher.read(row.purchaseToken);
        if (terminalPhase({ ...row, intentId: id }, purchase) === 'refunded') {
          await changeIntent(row, { intentId: id }, false, undefined, true);
        }
      } else if (row.phase === 'delivering' && row.receiptId) {
        const receipt = doc(await receiptRef(row.receiptId).get());
        if (owns(receipt, row) && receipt.purchaseToken) {
          const phase = terminalPhase(receipt, await publisher.read(receipt.purchaseToken));
          if (phase) await closeReceipt(receipt, row.receiptId, phase);
        }
      }
    }));
    return { ok: true };
  }

  return {
    session, authorize, observe, verify, finish, reconcile,
    start: (profile, body) => changeIntent(profile, body, true),
    cancel: (profile, body) => changeIntent(profile, body, false)
  };
}

module.exports = { createLedger, digest };
