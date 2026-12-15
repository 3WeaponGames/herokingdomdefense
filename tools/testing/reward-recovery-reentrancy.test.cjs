const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const root = path.resolve(__dirname, '../..');
const {harness} = require('./persistence-harness.cjs');

function eventHarness() {
  const h = harness(), events = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/_script/EventMgr.js'), 'utf8'), {exports: events, console});
  h.modules.EventMgr.EventMgr = events.EventMgr;
  h.bus = events.EventMgr.getInstance();
  return h;
}

test('a recovery listener cannot erase a newer durable reward journal', () => {
  const h = eventHarness();
  h.state.failKeys.add(h.player.udata.gameKey);
  assert.equal(h.player.grantAdRewards([{id: 2001, num: 10}]), true);
  const first = h.player.pendingRewardJournal;
  h.state.failKeys.clear();
  let second, injected = false;
  h.bus.on('SaveRecovered', {}, info => {
    if (injected || info.key !== h.player.udata.gameKey) return;
    injected = true;
    assert.equal(h.player.restorePendingRewards(), true);
    h.state.failKeys.add(h.player.udata.gameKey);
    assert.equal(h.player.grantAdRewards([{id: 2002, num: 20}]), true);
    second = h.player.pendingRewardJournal;
    assert.notEqual(second, first);
  });
  assert.equal(h.player.restorePendingRewards(), false);
  assert.equal(injected, true);
  assert.equal(h.player.pendingRewardJournal, second);
  assert.equal(JSON.parse(h.storage.get(h.player.rewardJournalKey())).id, second.id);
  const restart = harness(h.persist());
  assert.equal(restart.player.restorePendingRewards(), true);
  assert.equal(restart.player.udata.getGoldNum(), 10);
  assert.equal(restart.player.udata.getDiamondNum(), 20);
  assert.equal(restart.player.restorePendingRewards(), true);
  assert.equal(restart.player.udata.getDiamondNum(), 20);
});

test('recursive completion of the same journal remains successful and grants once', () => {
  const h = eventHarness();
  h.state.failKeys.add(h.player.udata.gameKey);
  assert.equal(h.player.grantAdRewards([{id: 2001, num: 10}]), true);
  h.state.failKeys.clear();
  let injected = false;
  h.bus.on('SaveRecovered', {}, info => {
    if (injected || info.key !== h.player.udata.gameKey) return;
    injected = true;
    assert.equal(h.player.restorePendingRewards(), true);
  });
  assert.equal(h.player.restorePendingRewards(), true);
  assert.equal(injected, true);
  assert.equal(h.player.pendingRewardJournal, null);
  const restart = harness(h.persist());
  assert.equal(restart.player.restorePendingRewards(), true);
  assert.equal(restart.player.udata.getGoldNum(), 10);
});

test('a claim waiting for recovery leaves a new journal from the final notification intact', () => {
  const h = eventHarness(), player = h.player, key = player.rewardJournalKey();
  h.state.failKeys.add(player.dailyData.gameKey);
  assert.equal(h.claim('online'), null);
  h.state.failKeys.clear();

  let nested;
  h.bus.on('SaveRecovered', {}, info => {
    if (nested || info.key !== key) return;
    h.state.failKeys.add(player.guideData.gameKey);
    assert.equal(h.claim('gift'), null);
    nested = player.pendingRewardJournal;
    assert.ok(nested);
  });

  assert.equal(h.claim('chapter'), null);
  assert.equal(player.pendingRewardJournal, nested);
  assert.equal(JSON.parse(h.storage.get(key)).id, nested.id);
  const restart = harness(h.persist());
  assert.equal(restart.player.restorePendingRewards(), true);
  assert.equal(restart.player.guideData.getTimeByKey('test-gift'), 1);
  assert.equal(restart.player.udata.getGoldNum(), 246);
  assert.ok(restart.claim('chapter'));
  assert.equal(restart.player.udata.getGoldNum(), 369);
});

test('a midnight save callback cannot acknowledge a different earned ad payout', () => {
  const h = eventHarness(), player = h.player, daily = player.dailyData;
  daily.data.time = Date.now() - 2 * 86400000;
  h.state.failKeys.add(daily.gameKey);
  assert.equal(daily.saveData(), false);
  h.state.failKeys.clear();

  let nested;
  h.bus.on('SaveRecovered', {}, info => {
    if (nested || info.key !== daily.gameKey) return;
    h.state.failKeys.add(player.guideData.gameKey);
    assert.equal(h.claim('gift'), null);
    nested = player.pendingRewardJournal;
    assert.ok(nested);
  });

  const earned = [{ id: 2002, num: 20 }];
  assert.equal(player.grantAdRewards(earned), false);
  assert.equal(player.pendingRewardJournal, nested);
  const restart = harness(h.persist());
  assert.equal(restart.player.restorePendingRewards(), true);
  assert.equal(restart.player.guideData.getTimeByKey('test-gift'), 1);
  assert.equal(restart.player.udata.getDiamondNum(), 0);
  assert.equal(restart.player.grantAdRewards(earned), true);
  assert.equal(restart.player.udata.getDiamondNum(), 20);
});

test('a claim leaves the reward journal started in its eligibility callback intact', () => {
  const h = eventHarness(), player = h.player;
  let nested;
  const result = player.claimRewards([{ id: 2002, num: 20 }], 1, null, () => {
    assert.fail('A nested journal owns the next save');
  }, () => {
    h.state.failKeys.add(player.guideData.gameKey);
    assert.equal(h.claim('gift'), null);
    nested = player.pendingRewardJournal;
    return true;
  });
  assert.equal(result, null);
  assert.ok(nested);
  assert.equal(player.pendingRewardJournal, nested);
  assert.equal(JSON.parse(h.storage.get(player.rewardJournalKey())).id, nested.id);
});

test('storage recovery remains pending when its notification starts another durable journal', () => {
  const h = eventHarness(), player = h.player, key = player.rewardJournalKey();
  h.state.failKeys.add(key);
  assert.equal(h.claim('online'), null);
  h.state.failKeys.clear();

  let nested;
  h.bus.on('SaveRecovered', {}, info => {
    if (nested || info.key !== key) return;
    h.state.failKeys.add(player.guideData.gameKey);
    assert.equal(h.claim('gift'), null);
    nested = player.pendingRewardJournal;
  });
  assert.equal(player.retryRewardRecovery(), false);
  assert.ok(nested);
  assert.equal(JSON.parse(h.storage.get(key)).id, nested.id);
  h.state.failKeys.clear();
  assert.equal(player.retryRewardRecovery(), true);
  assert.equal(player.guideData.getTimeByKey('test-gift'), 1);
});
