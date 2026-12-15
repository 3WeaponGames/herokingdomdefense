const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const { harness: persistence, config } = require('./persistence-harness.cjs');

function harness() {
  const state = { ready: false, spent: 0, opened: 0, resumed: 0, closed: 0, reset: 0 };
  const game = { readyForNewBattle: () => state.ready, hasSave: () => false, getResumeIssue: () => null, setNewGame: () => { state.reset++; return state.ready; } };
  const user = { getPowerNum: () => 0, subPowerNum: () => { state.spent++; return false; } };
  const context = {
    cc: { Node: { EventType: { TOUCH_END: 'touch' } } },
    require: name => name === 'RewardedAdCaption' ? { show(button, key) { button.adOffer = key; } } : require(name),
    EarnedAds: require('../../assets/_script/GlobalAdReward'),
    $z1KinghtFallPlayerMgr: { KinghtFallPlayerMgr: { getInstance: () => ({ getGameData: () => game, getUserData: () => user }) } },
    $z1KinghtFallConfig: { KinghtFallUIID: {}, KinghtFallEventName: {} }, $z1Config: { UIID: {} },
    $z1KinghtFallDataMgr: { KinghtFallDataMgr: { getInstance: () => ({ getParamsCfgById: () => 5, getLevelCfgById: id => config.LevelCfg[id - 1] }) } },
    $z1KinghtFallEnum: { KinghtFallEnumParameterCfg: {} },
    $z1UIMgr: { UIMgr: { getInstance: () => ({ getUIById: () => null, openUI: () => state.opened++ }) } }
  };
  function method(file, name) {
    const source = fs.readFileSync(path.resolve(__dirname, '../../assets/_script', file + '.js'), 'utf8').replace(/\r\n/g, '\n');
    const start = source.indexOf('  _ctor.prototype.' + name + ' = function ');
    assert.ok(start >= 0);
    const end = source.indexOf('\n  };', start);
    return vm.runInNewContext('(' + source.slice(source.indexOf('function ', start), end + 4) + ')', context);
  }
  const button = () => ({ on(event, callback) { this.click = callback; } });
  const screen = () => ({ btnBreak: button(), btnContinue: button(), btnVideo: button(), btnNewGame: button(), btnClose: button(),
    closeUI: () => state.closed++, call: () => state.resumed++, settingsOpen: () => false, sendEvent() {} });
  return { state, method, screen, context };
}

test('home battle entry waits for settlement durability before spending stamina', () => {
  const h = harness(), start = h.method('KinghtFallHomeBattleCtrl', 'onStartGame');
  start.call({ selectStage: 1, costEnergy: 5 });
  assert.equal(h.state.spent, 0); assert.equal(h.state.opened, 0);
  h.state.ready = true; start.call({ selectStage: 1, costEnergy: 5 });
  assert.equal(h.state.spent, 0); assert.equal(h.state.opened, 1, 'insufficient stamina opens the supply dialog without a debit');
});

test('discard and resume dialog stays open when settlement or reset cannot save', () => {
  const h = harness(), ui = h.screen();
  ui.refreshContinue = h.method('KinghtFallUINewGame', 'refreshContinue');
  h.method('KinghtFallUINewGame', 'start').call(ui);
  ui.btnBreak.click(); ui.btnContinue.click();
  assert.equal(h.state.reset, 1); assert.equal(h.state.resumed, 0); assert.equal(h.state.closed, 0);
  h.state.ready = true; ui.btnBreak.click();
  assert.equal(h.state.resumed, 1); assert.equal(h.state.closed, 1);
});

test('defeat shows its action row and victory shows Continue and the reward ad', () => {
  const h = harness(), ui = h.screen();
  const initBtnView = h.method('KinghtFallUIGameEnd', 'initBtnView');
  ui.isWin = false;
  ui._showDefeatActions = () => { ui._defeatActions = { panel: {} }; };
  ui._layoutDefeatActions = () => {};
  initBtnView.call(ui, true);
  assert.equal(ui._defeatActions.panel.active, true);
  assert.equal(ui.btnBreak.active, false);
  assert.equal(ui.btnVideo.active, false);
  assert.equal(ui.btnNewGame.active, false);
  ui.isWin = true;
  ui.btnVideo.x = 150;
  initBtnView.call(ui, true);
  assert.equal(ui._defeatActions.panel.active, false);
  assert.equal(ui.btnBreak.active, true);
  assert.equal(ui.btnBreak.x, -150);
  assert.equal(ui.btnVideo.active, true);
  assert.equal(ui.btnVideo.adOffer, 'ui.ad.reward.victory');
});

test('a rewarded defeat consumes its paid entry and Restart stage requests a new admission', () => {
  const h = harness(), ui = h.screen(), frames = [], entries = [], refills = [];
  const disk = persistence(), player = disk.player, record = player.getGameData(), user = player.getUserData();
  const cost = Number(config.ParameterCfg[60010].Value);
  h.context.$z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance = () => ({ getParamsCfgById: () => cost });
  const stamina = disk.load('KinghtFallEnum').KinghtFallEnumGoodsCfg.stamina;
  user.data.powerNum = cost;
  user.saveData();
  const gold = user.getGoldNum();
  const waveOne = { levelNum: 6, roundNum: 1, coin: 8, buffList: [], buildingLevel: [], businessList: {},
    restartSetup: { treasureAddTime: {} } };
  assert.equal(record.setCheckpoint({ ...waveOne, levelNum: 3, roundNum: 2 }), true);
  const attempt = { ...waveOne, roundNum: 4, coin: 23 };
  assert.equal(player.purchase([{ id: stamina, num: cost }], () => record.setCheckpoint(attempt)), true);
  assert.equal(user.getPowerNum(), 0);
  disk.state.failKeys.add(record.gameKey);
  const settlement = record.beginSettlement([{ id: 2001, num: 10 }], 6, 0, false);
  Object.assign(ui, { fromId: 'game', node: {} });
  const battle = { uid: 'game', node: {}, _stopTestMovement() {}, ctrGame: {
    _combatEpoch: 1, _battleSettlement: settlement, gameData: { levelCfg: { Level: 6 } },
    getRestartCheckpoint() { assert.fail('A settled run has no paid checkpoint to reopen'); }
  } };
  battle._battleDialog = { kind: 'end', node: ui.node, isCurrent: () => !battle.isclose };
  const ids = h.context.$z1KinghtFallConfig.KinghtFallUIID;
  Object.assign(ids, { UIGame: 'game', UIHome: 'home', UIAddStrength: 'energy' });
  const manager = {
    getUIById: id => id === 'game' ? battle : null,
    closeUI() { h.state.closed++; battle.isclose = battle.node.destroyed = true; },
    openUIWithOwner(...args) { (args[0] === 'energy' ? refills : entries).push(args); }
  };
  h.context.$z1UIMgr.UIMgr.getInstance = () => manager;
  h.context.$z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance = () => player;
  h.context.$z1KinghtFallModle = { KinghtFallGameStage: { End: 4 } };
  Object.assign(h.context.cc, { isValid: node => !node.destroyed, Director: { EVENT_AFTER_DRAW: 'after-draw' },
    director: { once(_event, callback) { frames.push(callback); } } });
  battle.restartPausedBattle = h.method('KinghtFallUIGame', 'restartPausedBattle');
  h.method('KinghtFallUIGameEnd', 'initBtnEvent').call(ui);
  const restart = ui._defeatHandlers.restart;
  restart();
  assert.ok(record.data.pendingSettlement);
  assert.equal(h.state.closed, 0);
  assert.equal(frames.length, 0);
  assert.equal(refills.length, 0);
  assert.equal(ui.finished, false);
  disk.state.failKeys.delete(record.gameKey);
  assert.equal(record.readyForNewBattle(), true);
  assert.equal(record.hasSave(6), false);
  restart();
  assert.equal(record.hasSave(6), false);
  assert.equal(h.state.closed, 0);
  assert.equal(refills.length, 1);
  assert.equal(ui.finished, false);
  assert.equal(user.getPowerNum(), 0);
  assert.equal(user.getGoldNum(), gold + 10);

  user.data.powerNum = cost;
  assert.equal(user.saveData(), true);
  restart(); restart();
  assert.equal(h.state.closed, 1);
  assert.equal(frames.length, 1);
  frames[0]();
  assert.equal(entries.length, 1);
  assert.equal(entries[0][3], 6);
  assert.equal(entries[0][4].cost, cost);
  assert.equal(entries[0][5], null, 'Fresh admission initializes a new stage');
  assert.equal(refills[0][2].isCurrent(), false, 'the refill dialog owner expires with the result');
  const reloaded = persistence(disk.persist()).player;
  assert.equal(reloaded.getGameData().hasSave(6), false, 'Admission is saved after the replacement map loads');
  assert.equal(reloaded.getGameData().getRoundNum(3), 2);
  assert.equal(reloaded.getUserData().getPowerNum(), cost);
  assert.equal(reloaded.getUserData().getGoldNum(), gold + 10);
});

test('the defeat equipment shortcut uses the lobby unlock check before leaving the result', () => {
  const h = harness(), ui = h.screen(), selected = [], tab = { isChecked: false };
  const battle = { node: {} };
  let locked = true;
  const home = {
    togCon: { toggleItems: [tab] },
    isLock: index => index === 0 && locked,
    showView(toggle) { selected.push({ toggle, closed: !!battle.isclose }); }
  };
  ui.fromId = 'game';
  h.context.$z1KinghtFallConfig.KinghtFallUIID.UIHome = 'home';
  h.context.$z1UIMgr.UIMgr.getInstance = () => ({
    getUIById: id => id === 'game' ? battle : home,
    closeUI(node) { assert.equal(node, battle.node); battle.isclose = true; }
  });
  h.method('KinghtFallUIGameEnd', 'initBtnEvent').call(ui);
  ui._defeatHandlers.equipment();
  assert.deepEqual(selected, [{ toggle: tab, closed: false }]);
  assert.equal(h.state.closed, 0);
  locked = false;
  ui._defeatHandlers.equipment();
  assert.deepEqual(selected[1], { toggle: tab, closed: true });
  assert.equal(tab.isChecked, true);
  assert.equal(h.state.closed, 1);
});

test('battle restart does not mutate the live battle while a settlement is pending', () => {
  const h = harness();
  // The absent UI/game fields would throw if restart passed the durability gate.
  assert.equal(h.method('KinghtFallUIGame', 'onRestart').call({}, true), false);
});

test('failed quit preserves the pause menu so the player can retry or resume', () => {
  const h = harness(), ui = h.screen(); ui.breakCall = () => h.state.ready;
  h.method('KinghtFallUISuspend', 'bindEvent').call(ui);
  ui.btnNewGame.click(); assert.equal(h.state.closed, 0);
  h.state.ready = true; ui.btnNewGame.click(); assert.equal(h.state.closed, 1);
});

test('saved building branch IDs must exist in the current building configuration', () => {
  const h = harness(), restore = h.method('KinghtFallBuildBase', 'setSave');
  const building = { buildCfg: { levelList: [{index:1}, {index:2}, {index:3}] }, getBranchCfg:h.method('KinghtFallBuildBase', 'getBranchCfg'), setLevel(level) { this.level = level; } };
  for (const [saved, expected] of [[999, 0], [2.9, 2], [-1, 0], [NaN, 0], [Infinity, 0], ['2', 0], [0, 0], [2, 2]]) {
    restore.call(building, { level: saved }); assert.equal(building.level, expected);
  }
});

test('barracks restore validates sparse branch IDs and ignores retired ad troop counts', () => {
  const h = harness();
  h.context.$z1KinghtFallBuildBase = { default: { prototype: { setSave: h.method('KinghtFallBuildBase', 'setSave') } } };
  const restore = h.method('KinghtFallBuildBarracks', 'setSave');
  const building = { buildCfg: { levelList: [{index:11}, {index:12}, {index:13}] }, getBranchCfg:h.method('KinghtFallBuildBase', 'getBranchCfg'), setLevel(level) { this.level = level; } };
  restore.call(building, { level: 999, data: 'bad' }); assert.equal(building.level, 0);
  restore.call(building, { level: 12, data: 4 }); assert.equal(building.level, 12);
  assert.equal(h.method('KinghtFallBuildBarracks', 'getSave').call(building).data, 0);
});
