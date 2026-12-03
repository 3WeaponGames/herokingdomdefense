'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { fixture } = require('./backend-ui-harness.cjs');
const { method } = require('./global-ad-fixture.cjs');
const singleton = value => ({ getInstance: () => value });
const noop = () => {};

function battle() {
  const h = fixture(), stages = { Prepare: 0, Fight: 2, Transition: 3, End: 4 };
  const ids = { UIBuff: 'perk', UISuspend: 'pause', UIGameEnd: 'result', UIGameBack: 'retry', UIHome: 'home', UIEndlessResult: 'endless-result' };
  const outcome = { perks: [], rounds: 0, checkpoints: 0, settlements: 0, restarts: 0 };
  const player = { getMissionData: () => ({ addAchNum: noop }), getGameData: () => ({
    readyForNewBattle: () => true, beginSettlement() { outcome.settlements++; return { id: 'one' }; }
  }) };
  Object.assign(h.modules, {
    TestMode: { TestMode: singleton({ clearGameplayInput: noop, removeGameplayTarget: noop }) },
    KinghtFallConfig: { KinghtFallEventName: {}, KinghtFallParameter: { BattleNightStrength: .8 }, KinghtFallAudioId: {}, KinghtFallUIID: ids },
    KinghtFallModle: { KinghtFallGameStage: stages }, KinghtFallGameCtrl: {}, KinghtFallGameCtrlData: { KinghtFallTimeType: {} },
    KinghtFallGameEffect: {}, KinghtFallGameUICtrl: {}, KinghtFallEnum: { KinghtFallEnumBuffCfg: {} },
    KinghtFallPlayerMgr: { KinghtFallPlayerMgr: singleton(player) }, KinghtFallDataMgr: {}, KinghtFallTextConfig: {},
    PlayerMgr: { PlayerMgr: singleton({ getTrackData: () => ({ youmengTrack: noop }) }) }, GameTrackDataEvent: { TrackId: {} },
    PlatformSetting: {}, SdkMgr: {}, AudioMgr: { AudioMgr: singleton({ playMusic: noop, stopMusic: noop, playEffectFree: noop }) },
    Utils: {}, KinghtFallUtilLayout: {}, KinghtFallItemGood: {}
  });
  h.ui.setConf(Object.fromEntries(Object.values(ids).map(id => [id, { bundleName: 'ui', prefab: id, name: id, zIndex: 10 }])));
  const Battle = h.load('KinghtFallUIGame').default, u = new Battle();
  Battle.instance = u; u.node = new h.cc.Node('Battle'); u.uid = 'game'; u.canBreak = true;
  u.btnBuildInfo = {}; u._stopTestMovement = u.initView = u.initBtnView = u.startGuide = noop;
  u.ctrUI = { setRevive: noop, ndLight: {} };
  u.ctrGame = { _combatEpoch: 2, gameStatus: stages.Fight, ndBg: { children: [] },
    gameData: { round: 6, levelCfg: { Level: 1 }, _roundCompleted: true, obstacles: [], addTime: {},
      setLight: noop, upMap: noop, getGameBuff: () => null, addGameBuff: id => outcome.perks.push(id) },
    ctrPlay: { ndRange: {}, endRoundGame: noop, ctrPlayAni: { setLevelUp: noop } }, moveFun: noop,
    onPauseGame() { this.paused = true; }, onResumeGame() { this.paused = false; },
    endRoundGame() { this.gameData.round++; outcome.rounds++; }, saveGame() { outcome.checkpoints++; } };
  const home = { node: new h.cc.Node('Home') }; h.ui.uistatck.set('home', home);
  h.cc.tween = () => { const chain = { set: () => chain, to: () => chain, call: () => chain, start: noop }; return chain; };
  const types = { perk: 'KinghtFallUIBuff', pause: 'KinghtFallUISuspend', retry: 'KinghtFallUIGameBack', result: 'KinghtFallUIGameEnd' };
  h.cc.instantiate = asset => {
    const node = new h.cc.Node(asset.id), C = h.load(types[asset.id]).default, panel = new C();
    node.ui = panel; panel.node = node;
    if (asset.id === 'result') {
      // Exercise actual settlement start after the prefab exists. Reward ledger
      // durability is covered separately by reward-persistence-regressions.
      panel.initData = panel.initBtnView = panel.initBtnEvent = noop;
      panel.ndReward = { init: noop }; panel.spAni = { setAnimation: () => ({}), addAnimation: noop, setTrackCompleteListener: noop };
    }
    return node;
  };
  return { ...h, u, outcome, assetFor: id => ({ id, addRef: noop }) };
}

function failAndKeep(h, index, id) {
  h.requests[index].done(Error('controlled ' + id + ' prefab failure'));
  assert(h.paused()); h.resources.resolveRuntimeRecovery(false); h.resources.resolveRuntimeRecovery(false);
  assert(h.paused(), 'a required continuation still has an actionable recovery');
  assert(!h.ui.uistatck.has(id)); h.requests[index].done(null, h.assetFor(id));
  assert(!h.ui.uistatck.has(id), 'obsolete success cannot skip Retry');
}

function startDusk(h) {
  const { u, cc } = h, game = u.ctrGame;
  const tint = { color: 'daylight' };
  game.setMapBrightness = brightness => { tint.color = brightness; };
  game.gameData.getBulidList = () => [];
  game.gameData.startRoundGame = noop;
  u.playBattleMusic = noop;
  u.btnStartFight = {};
  u.btnAddCoin = {};
  const tween = {
    set: () => tween,
    to: (_seconds, _properties, options) => { tween.update = options.onUpdate; return tween; },
    call: callback => { tween.complete = callback; return tween; },
    start: noop
  };
  cc.tween = () => tween;
  u.startRoundGame();
  return { game, tint, tween };
}

test('ending Endless from Pause while dusk is playing retires the wave start', () => {
  const h = battle(), reasons = [];
  const { game, tint, tween } = startDusk(h);
  h.u._endless = true;
  h.u._endlessRun = {};
  h.u.finishEndless = reason => reasons.push(reason);
  h.u.openPause();
  h.requests[0].done(null, h.assetFor('pause'));
  assert(h.ui.uistatck.get('pause').breakCall());
  assert.deepEqual(reasons, ['quit']);
  tween.update(null, .8);
  tween.complete();
  assert.equal(game.gameStatus, 4);
  assert.equal(tint.color, 'daylight');
  assert.equal(h.u.isPauset, true);
});

test('dusk completes in the same paused battle and ignores a destroyed or restarted one', () => {
  for (const change of ['pause', 'destroy', 'restart', 'new game']) {
    const h = battle(), { game, tint, tween } = startDusk(h);
    const pause = {};
    if (change === 'pause') h.u.onPauseGame(true, pause);
    if (change === 'destroy') h.u.onDestroy();
    if (change === 'restart') game._combatEpoch++;
    if (change === 'new game') h.u.ctrGame = { ...game };
    tween.update(null, .8);
    tween.complete();
    assert.equal(game.gameStatus, change === 'pause' ? 2 : 3, change);
    assert.equal(tint.color === 'daylight', change !== 'pause', change);
    if (change === 'pause') {
      assert(h.u.isPauset);
      h.u.onPauseGame(false, pause);
      assert.equal(h.u.isPauset, false);
    }
  }
});

test('cancelling an Endless result load returns to the lobby after settling the run', () => {
  const h = battle(), actions = [];
  h.u._endless = true;
  h.u._endlessRun = {};
  h.u.finishEndless = reason => actions.push(reason);
  h.u.closeUI = () => actions.push('close');
  h.u.onGameOver(false);
  h.flush();
  assert.deepEqual(actions, ['defeat']);
  assert.equal(h.requests.length, 1);
  h.requests[0].done(Error('controlled Endless result prefab failure'));
  assert(h.paused());
  h.resources.resolveRuntimeRecovery(false);
  assert.deepEqual(actions, ['defeat', 'close']);
  assert.equal(h.paused(), false);
  assert.equal(h.blocked(), false);
});

test('a mandatory perk survives repeated failure and Cancel, then grants and advances exactly once', () => {
  const h = battle(); h.u.endRoundGame(); h.u.endRoundGame(); h.flush();
  assert.equal(h.requests.length, 1); failAndKeep(h, 0, 'perk');
  h.resources.resolveRuntimeRecovery(true); failAndKeep(h, 1, 'perk');
  assert.deepEqual(h.outcome.perks, []); assert.equal(h.u.ctrGame.gameData.round, 6); assert.equal(h.outcome.checkpoints, 0);
  h.resources.resolveRuntimeRecovery(true); h.requests[2].done(null, h.assetFor('perk')); h.requests[2].done(null, h.assetFor('perk'));
  const panel = h.ui.uistatck.get('perk'), choice = panel.callBack;
  panel.finishDecision(choice, [123]); choice([999]); h.flush();
  assert.deepEqual(h.outcome.perks, [123]); assert.equal(h.outcome.rounds, 1); assert.equal(h.outcome.checkpoints, 1);
  assert.equal(h.u.isPauset, false); assert.equal(h.u.canBreak, true); assert.equal(h.blocked(), false);
});

test('hero recovery starts after wave cleanup retires the old combat epoch', () => {
  const h = battle(), game = h.u.ctrGame, observed = [];
  const end = game.endRoundGame;
  game.endRoundGame = function () {
    end.call(this);
    this._combatEpoch++;
  };
  game.ctrPlay.endRoundGame = () => observed.push([game._combatEpoch, game.gameData.round]);
  h.u.endRoundGame(); h.flush();
  assert.deepEqual(observed, []);
  h.requests[0].done(null, h.assetFor('perk'));
  const panel = h.ui.uistatck.get('perk');
  panel.finishDecision(panel.callBack, [123]); h.flush();
  assert.deepEqual(observed, [[3, 7]]);
});

test('Retry Wave allows three completed ads with four Silver each and leaves Give Up available', () => {
  const h = battle(), game = h.u.ctrGame, ads = [];
  game.gameData.coin = 20;
  game.gameData.businessAdd = {};
  game.grantAdSilver = method('KinghtFallGameCtrl', 'grantAdSilver', { require: h.load });
  h.modules.KinghtFallEnum.KinghtFallEnumAchiEnum = { GetSliver: 'silver' };
  h.modules.KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getUserData = () => ({ getMaxStage: () => 1 });
  h.modules.SdkMgr.AdType = { AdFreeTime: 1 };
  h.modules.SdkMgr.SdkMgr = singleton({ playVideo(_type, success, cancel, placement) { ads.push({ success, cancel, placement }); } });
  h.u.onRestart = () => { h.outcome.restarts++; h.u.cancelBattleDialog(); game._combatEpoch++; };
  function retryPanel(index, remaining) {
    h.u.onGameOver(false); h.flush();
    h.requests[index].done(null, h.assetFor('retry'));
    const panel = h.ui.uistatck.get('retry');
    assert.equal(panel.remainingAds(), remaining);
    function button() { return { on(_event, callback) { this.press = callback; } }; }
    panel.btnNewGame = button();
    panel.btnBreak = button();
    panel.initBtnEvent();
    return panel;
  }
  for (let i = 0; i < 3; i++) {
    const panel = retryPanel(i, 3 - i);
    panel.btnNewGame.press();
    if (!i) {
      ads.at(-1).cancel();
      assert.equal(panel.remainingAds(), 3);
      panel.btnNewGame.press();
    }
    const ad = ads.at(-1);
    assert.equal(ad.placement, 'battle.retry');
    ad.success();
    ad.success();
    h.flush();
  }
  const exhausted = retryPanel(3, 0);
  exhausted.btnNewGame.press();
  assert.equal(ads.length, 4);
  assert.equal(game.gameData.coin, 32);
  assert.equal(h.outcome.restarts, 3);
  assert.equal(h.outcome.checkpoints, 3);
  exhausted.btnBreak.press();
  h.flush();
  assert.equal(h.requests.length, 5);
});

for (const win of [false, true]) test((win ? 'victory' : 'defeat') + ' recovery reaches one settlement only after a successful required open', () => {
  const h = battle(); h.u.onGameOver(win); h.u.onGameOver(win); h.flush();
  let index = 0;
  if (!win) {
    failAndKeep(h, index++, 'retry'); h.resources.resolveRuntimeRecovery(true);
    h.requests[index++].done(null, h.assetFor('retry'));
    const panel = h.ui.uistatck.get('retry'), decide = panel.breakCall;
    panel.finishDecision(decide, 0); decide(0); h.flush();
  }
  failAndKeep(h, index++, 'result'); assert.equal(h.outcome.settlements, 0);
  h.resources.resolveRuntimeRecovery(true); h.requests[index].done(null, h.assetFor('result')); h.requests[index].done(null, h.assetFor('result'));
  const result = h.ui.uistatck.get('result'); result.start(); result.start();
  assert.equal(h.outcome.settlements, 1); assert.equal(h.u.ctrGame.gameStatus, 4); assert.equal(h.blocked(), false);
});

test('abandoning a battle cancels its required retry or delayed open and preserves unrelated input', () => {
  for (const phase of ['scheduled', 'failed', 'retried', 'opened']) {
    const h = battle(); h.touch.onBlockTouch(false, 'ad'); h.u.endRoundGame();
    if (phase !== 'scheduled') { h.flush(); failAndKeep(h, 0, 'perk'); }
    if (phase === 'retried' || phase === 'opened') h.resources.resolveRuntimeRecovery(true);
    if (phase === 'opened') h.requests[1].done(null, h.assetFor('perk'));
    h.u.onDestroy(); h.flush(); h.resources.resolveRuntimeRecovery(true);
    h.requests.forEach(req => req.done(null, h.assetFor('perk')));
    assert(!h.ui.uistatck.has('perk')); assert.equal(h.paused(), false); assert.equal(h.outcome.rounds, 0);
    assert.deepEqual([...h.touch._inputOwners], ['ad']);
  }
});

test('optional Pause cancellation and successful duplicate resume release only their own gameplay pause', () => {
  const h = battle(), other = {}; h.u.onPauseGame(true, other); h.u.openPause(); h.u.openPause(); h.flush();
  assert.equal(h.requests.length, 1); h.requests[0].done(Error('controlled Pause failure'));
  h.resources.resolveRuntimeRecovery(false); h.flush(); assert(h.u.isPauset); assert.deepEqual([...h.u._pauseOwners], [other]);
  h.u.openPause(); h.requests[1].done(null, h.assetFor('pause'));
  const p = h.ui.uistatck.get('pause'); p.resumeGame(); p.resumeGame(); h.flush();
  assert(h.u.isPauset); assert.deepEqual([...h.u._pauseOwners], [other]);
  h.u.onPauseGame(false, other); h.flush(); assert.equal(h.u.isPauset, false);
});

for (const id of ['lottery', 'result']) test('legacy ' + id + ' keeps its required continuation through Cancel and drops it on parent teardown', () => {
  for (const abandon of [false, true]) {
    const h = fixture(); let state = 1;
    const config = { GAD_UIID: { UILottery: 'lottery', UIResult: 'result' }, GAD_AudioId: {},
      emGADEventName: { GAD_Bubble_Buf: 'bubble' }, emGADGameState: { Game: 1, Pause: 2, Over: 3 } };
    Object.assign(h.modules, { GAD_Configs: config, GAD_PlayerMgr: { default: singleton({ setState: value => state = value, getState: () => state, finishRun: noop }) },
      GAD_DataMgr: {}, GAD_Bullet: {}, GAD_Cards: {}, GAD_Door: {}, GAD_Enermy: {}, GADGameEnumData: {}, PlatformSetting: {},
      AudioMgr: { AudioMgr: singleton({ playEffect: noop, stopOwnedEffects: noop }) }, SdkMgr: {}, Utils: {} });
    const Game = h.load('GAD_UIGame').default, ui = new Game(); ui.node = new h.cc.Node('Legacy'); ui.uid = 'legacy';
    h.ui.setConf({ [id]: { bundleName: 'ui', prefab: id, name: id, zIndex: 10 } });
    h.cc.instantiate = () => { const Base = h.load('BaseUI').default, panel = new Base(), node = new h.cc.Node(id); node.ui = panel; panel.node = node; return node; };
    if (id === 'lottery') { const handlers = {}; ui.addEvent = (key, fn) => handlers[key] = fn; ui.initEvents(); handlers.bubble({ typeBubble: 4 }); }
    else ui.openResultView(0, true);
    h.flush(); h.requests[0].done(Error('offline')); h.resources.resolveRuntimeRecovery(false);
    assert(h.paused()); assert.equal(state, id === 'lottery' ? 2 : 3); assert(!h.ui.uistatck.has(id));
    if (abandon) ui.onDestroy();
    h.resources.resolveRuntimeRecovery(true); h.requests[0].done(null, h.asset);
    if (abandon) { assert.equal(h.requests.length, 1); assert(!h.ui.uistatck.has(id)); }
    else {
      assert.equal(h.requests.length, 2); h.requests[1].done(null, h.asset); h.requests[1].done(null, h.asset);
      assert(h.ui.uistatck.has(id)); ui.onDestroy(); assert(!h.ui.uistatck.has(id));
    }
    assert.equal(h.paused(), false); assert.equal(h.blocked(), false);
  }
});
