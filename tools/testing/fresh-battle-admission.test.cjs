'use strict';
// Real home/UI admission, resource recovery, wave initialization, purchase journal and saves.
// Scene layout, asset delivery and host storage are isolated. No engine or audio starts.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { harness, config } = require('./persistence-harness.cjs');
const RelicRuntime = require('../../assets/_script/RelicRuntime');
const AuthoredSpawnPlan = require('../../assets/_script/AuthoredSpawnPlan');
const EndlessWaves = require('../../assets/_script/EndlessWaves');
const GAD_Configs = require('../../assets/_script/GAD_Configs');
const survivalConfig = require('../../assets/gad_configs/GameJsonCfg.json');
const scripts = path.resolve(__dirname, '../../assets/_script');
const cost = Number(config.ParameterCfg[60010].Value), stage = 2;
const battleConfig = { exports: {}, require: () => ({ OrderLayer: { main: 3 } }) };
vm.runInNewContext(fs.readFileSync(path.join(scripts, 'KinghtFallConfig.js'), 'utf8'), battleConfig);
const battleScreen = battleConfig.exports.KinghtFallUICF[battleConfig.exports.KinghtFallUIID.UIGame];
function fixture(saved, { native = false } = {}) {
  const disk = harness(saved), player = disk.player, user = player.udata;
  if (!saved) { user.data.powerNum = 100; user.data.powerUpdateTime = 10000; user.data.maxStage = 2; user.saveData(); }
  const requests = [], errors = [], scheduled = [], transitions = [], input = [], events = [], modules = {}, mapSetups = [];
  const timers = new Map();
  let time = 0, timerId = 0;
  let mounted, game, manager, partialMapFailure = false;
  const singleton = value => ({ getInstance: () => value });
  function node() { return { active: true, activeInHierarchy: true, getChildByName() { return node(); }, getComponent() { return null; },
    addChild(child) { child.parent = this; }, setParent(parent) { this.parent = parent; }, destroy() { this.invalid = true; } }; }
  const homeView = { node: node() };
  const cc = { Component: function Component() {}, Node: function Node() {}, Prefab: function Prefab() {}, Widget: function Widget() {},
    _decorator: { ccclass: x => x, property: () => () => {} }, js: { getClassName: c => 'cc.' + c.name }, Enum: x => x,
    sys: { isNative: native },
    isValid: x => !!x && !x.invalid, v2: () => ({}),
    assetManager: { getBundle: () => ({ load(name, type, progress, done) { requests.push({ name, done }); } }) },
    instantiate(prefab) { if (prefab.map) return node(); const viewNode = node(); mounted = openBattleView(viewNode); viewNode.getComponent = () => mounted; return viewNode; } };
  const enums = disk.load('KinghtFallEnum'), ids = { UIGame: 'UIGame', UIHome: 'UIHome', UINewGame: 'UINewGame', UIAddStrength: 'UIAddStrength' };
  const data = disk.load('KinghtFallDataMgr').KinghtFallDataMgr.getInstance();
  Object.assign(data, { getLevelCfgById: id => id <= config.GameTools.campaignStageLimit ? config.LevelCfg[id - 1] : undefined, getGameTask: id => config.InGameTaskCfg[id - 1],
    getParamsCfgById: id => config.ParameterCfg[id].Value, getTreasureCfg: () => config.TreasureCfg });
  const gameConfig = { KinghtFallUIID: ids, KinghtFallBundelName: { IconMap: 'maps' }, KinghtFallParameter: { FollowMode: 0, InitGold: 0 }, KinghtFallAudioId: {}, KinghtFallEventName: {} };
  Object.assign(modules, { BattleTaskObjectives: require("../../assets/_script/BattleTaskObjectives"), RelicEligibility: require("../../assets/_script/RelicEligibility"), RelicRuntime, AuthoredSpawnPlan, EndlessWaves, GAD_Configs, KinghtFallPlayerMgr: { KinghtFallPlayerMgr: singleton(player) }, KinghtFallDataMgr: { KinghtFallDataMgr: singleton(data) },
    KinghtFallEnum: enums, KinghtFallConfig: gameConfig, Config: { UIID: { UINONE: 'none', UITouch: 'touch', UITips: 'tips' } }, Appcfg: { BaseEventName: { ShowTransition: 'transition', blocktouch: 'input', OpenUI: 'open' } },
    EventMgr: { EventMgr: singleton({ emit: (...args) => events.push(args) }) }, KinghtFallModle: { default: singleton({ randomArray: (list, count) => list.slice(0, count) }), KinghtFallGameStage: {} },
    TestMode: { TestMode: singleton({ setGameplayTarget() {}, removeGameplayTarget() {}, readGameplayInput: () => ({ pause: true, x: 1 }) }) },
    BattleHud: { layoutFooter() {} },
    AudioMgr: { AudioMgr: singleton({ playMusic() {}, playEffectFree() {}, setChannelGain() {}, stopOwnedEffects() {} }) }, GameToolsOverrides: { clear() {} },
    PlayerMgr: { PlayerMgr: singleton({ getTrackData: () => ({ youmengTrack() {} }) }) }, GameTrackDataEvent: { TrackId: {} },
    LogMgr: { LogMgr: singleton({ error() {} }) }, TimeUtils: { TimeUtils: { GetTimeBySecond: () => 0 } },
    ResCacheMgr: { ResCacheMgr: singleton({ getAssets: () => null, addAssets() {} }) } });
  const real = new Set(['BattleMusic','EnemyStageProfiles','ArgsParseUtils','ResourceMgr','UIMgr','BaseUI','KinghtFallHomeBattleCtrl','KinghtFallUIGame','KinghtFallGameCtrlData','KinghtFallGameCtrl','GameplayAdOwner']);
  // Resource/renderer readiness is tested by stage-asset-warmup.test.cjs.
  // This boundary retains real ResourceMgr delivery/retry and journal admission.
  modules.StageAssetWarmup={create(view,_config,level){return{assets:{'gad_configs/GameJsonCfg:json':{json:survivalConfig}},dispose(){},reveal(){},run(){return{then(done){view.loadPrefab('maps',level.prefab,done);return{catch(){}};}};}};}};
  function load(name) {
    if (modules[name]) return modules[name]; if (!real.has(name)) return { default: function Component() {} };
    const exports = modules[name] = {};
    vm.runInNewContext(fs.readFileSync(path.join(scripts, name + '.js'), 'utf8'), { exports, require: load, cc, sp: { Skeleton: function Skeleton() {} },
      console: { error() {} },
      setTimeout(fn, delay = 0) { const id = ++timerId; timers.set(id, { fn, at: time + delay }); return id; },
      clearTimeout(id) { timers.delete(id); },
      __extends(child, parent) { child.prototype = Object.create(parent.prototype); child.prototype.constructor = child; },
      __decorate: (list, target, key) => key === undefined ? target : undefined, __spreadArrays: (...a) => [].concat(...a) }, { filename: name + '.js' });
    return exports;
  }
  const resource = load('ResourceMgr').ResourceMgr.getInstance(); resource.showRuntimeRecovery = (error, retry, cancel) => { errors.push({ retry, cancel }); };
  manager = load('UIMgr').UIMgr.getInstance(); manager.uiRoot = node();
  manager.getUICnf = id => id === ids.UIGame ? battleScreen : { name: id, bundleName: 'ui', prefab: id, zIndex: 3 };
  manager.updateMainUI = () => {}; manager.popCanShow = () => true;
  manager.uistatck.set(ids.UIHome, homeView);
  const transition = { generation: 1 }; manager.captureOpenTransition = () => transition;
  manager.cancelOpenTransition = token => { if (!token || token === transition) transitions.push('cancel'); };
  const Home = load('KinghtFallHomeBattleCtrl').default, UI = load('KinghtFallUIGame').default;
  const home = Object.assign(Object.create(Home.prototype), { node: homeView.node, cfgList: config.LevelCfg, selectStage: stage, costEnergy: cost, T: key => key,
    sendEvent(name, on, callback) { scheduled.push(callback); } });
  function openBattleView(viewNode) {
    game = Object.assign(Object.create(load('KinghtFallGameCtrl').default.prototype), { _combatEpoch: 0, ctrPlay: { initData() {}, ndAgg: {} },
      buildBullet: { node: {} }, ndAggFlag: {}, ndPath: node(), ndUI: node(),
      initMap() { mapSetups.push(JSON.parse(JSON.stringify(this.gameData.treasureAddTime))); this.gameData.bulidPointMap[1] = { getSave: () => ({ point: 1, level: 0 }) }; this.gameData.upMap = () => {};
        this.gameData.initCom = () => { if (partialMapFailure) throw Error('map setup interrupted'); }; }, onLateUpdate() {},
      loadGame() { if (!player.gameData.hasSave(stage)) return false; this.gameData.setRound(); return true; } });
    const ui = Object.assign(Object.create(UI.prototype), { node: viewNode, isPauset: true, ctrGame: null, btnAgg: node(), btnBuildInfo: null,
      ndCtrGame: { getComponent: Type => Type === cc.Widget ? null : game }, ctrEffect: { initData() {} }, ctrUI: { ndGuide: node() },
      initBtnEvent() { input.push('bound'); }, initEvent() { input.push('events'); }, initView() {}, initBtnView() {}, onRestart() {},
      _retireBattleDialogs() {}, release() {}, offEvents() {}, setUid() {}, onOpened() {}, openAni(done) { done(); }, addRes() {},
      closeUI() { this.isclose = true; this.onClose(); manager.uistatck.delete(ids.UIGame); viewNode.destroy(); },
      sendEvent(name, on, callback) { transitions.push(on); if (callback) callback(); }, startGuide() {} });
    return ui;
  }
  function success(request, map) { requests[request].done(null, { map, addRef() {} }); }
  function begin() { home.onStartGame(); assert.equal(scheduled.length, 1); scheduled.shift()(); }
  function prefabReady() { success(requests.length - 1, false); assert(mounted); mounted.start(); }
  function mapReady() { success(requests.length - 1, true); }
  function earnedSilver(p = player) { const info = p.missionData.getAchInfoByType(enums.KinghtFallEnumAchiEnum.GetSliver); return info ? info.num : 0; }
  function advance(ms) {
    time += ms;
    for (const [id, timer] of timers) {
      if (timer.at > time) continue;
      timers.delete(id);
      timer.fn();
    }
  }
  return { disk, player, user, home, homeView, requests, errors, scheduled, transitions, input, manager, cc, begin, prefabReady, mapReady, earnedSilver,
    view: () => mounted, mapSetups, breakMap: () => { partialMapFailure = true; }, success, advance };
}

test('fresh entry waits through transition, prefab and map loads, then journals one debit, checkpoint and initial silver credit', () => {
  const f = fixture(); f.begin(); assert.equal(f.user.getPowerNum(), 100); assert.equal(f.user.getStage(), 1);
  f.prefabReady(); const view = f.view(); assert.equal(f.homeView.node.active, false); assert.equal(f.earnedSilver(), 0); assert.equal(view.ctrGame, null);
  view.update(.016); view.lateUpdate(.016); assert.deepEqual(f.input, []);
  const pending = f.requests.at(-1); f.mapReady(); pending.done(null, { map: true, addRef() {} });
  assert.equal(f.user.getPowerNum(), 100 - cost); assert.equal(f.user.getStage(), stage); assert.equal(view.isPauset, false);
  assert.equal(view.ctrUI.ndGuide.parent, view.ctrGame.ndUI, 'The tutorial arrow draws in the map UI above purchase cards');
  assert.equal(view.ctrGame._audioPaused, false, 'the completed entry transition releases presentation pause');
  assert.equal(f.player.gameData.hasSave(stage), true); assert.equal(f.player.gameData.getRoundNum(), 1);
  assert.equal(f.earnedSilver(), config.LevelCfg[stage - 1].WaveCfg[0].StartSliver);
  assert.equal(f.player.gameData.getCoin(), f.earnedSilver()); assert.deepEqual(f.input, ['bound','events']);
  const reload = harness(f.disk.persist()); assert.equal(reload.player.udata.getPowerNum(), 100 - cost); assert.equal(reload.player.gameData.hasSave(stage), true);
});

test('Endless rejects a two-star stage and admits a three-star stage alongside its campaign checkpoint', () => {
  const f = fixture(), p = f.player;
  f.user.data.stageInfo[stage - 1] = 3;
  const open = f.manager.openUI, notices = [];
  f.manager.openUI = (...args) => notices.push(args);
  f.home.onStartEndless();
  assert.deepEqual(notices, [['tips', 'none', 'lobby.endlessUnlock']]);
  assert.equal(f.scheduled.length, 0);
  assert.equal(f.user.getPowerNum(), 100);
  f.manager.openUI = open;
  f.user.data.stageInfo[stage - 1] = 7;
  const checkpoint = { levelNum: stage, roundNum: 3, coin: 77, buildingLevel: [], buffList: [], businessList: {} };
  assert(p.gameData.setCheckpoint(checkpoint));

  f.home.onStartEndless();
  f.home.onStartEndless();
  assert.equal(f.scheduled.length, 1);
  f.scheduled.shift()();
  f.prefabReady();
  assert.equal(f.user.getPowerNum(), 100);
  assert.equal(f.view().ctrGame, null);
  f.mapReady();
  const view = f.view();
  assert.equal(view.isPauset, false);
  assert.equal(view.ctrGame.gameData.round, 1);
  assert.equal(view._endlessRun.endlessStage, stage);
  assert.equal(f.user.getPowerNum(), 85);
  assert.equal(f.user.getStage(), 1);
  assert.equal(p.gameData.getRoundNum(stage), 3);
  view.ctrGame.saveGame();
  assert.equal(p.gameData.getCoin(stage), 77);
  view._endlessRun.clear(1);
  view.closeUI();
  assert.equal(f.homeView.node.active, true);
  assert.equal(f.home._returningEndlessStage, stage);
  assert.equal(EndlessWaves.bestWave(f.user.data, stage), 1);
  assert.equal(p.gameData.getRoundNum(stage), 3);
});

test('leaving the selected stage or closing before an Endless map is ready does not consume its entry', () => {
  for (const action of ['reselect', 'cancel-warmup', 'lose-unlock', 'map-throws']) {
    const f = fixture();
    f.user.data.stageInfo[stage - 1] = 7;
    f.home.onStartEndless();
    if (action === 'reselect') f.home.selectStage = 1;
    f.scheduled.shift()();
    if (action === 'reselect') assert.equal(f.requests.length, 0);
    else {
      f.prefabReady();
      if (action === 'cancel-warmup') f.view().closeUI();
      else if (action === 'lose-unlock') f.user.data.stageInfo[stage - 1] = 3;
      else f.breakMap();
      f.mapReady();
    }
    assert.equal(f.homeView.node.active, true);
    assert.equal(f.user.getPowerNum(), 100);
    assert.equal(f.user.data.wallDefenseAdmission, undefined);
    assert.equal(f.errors.length, 0, 'the partially mounted map cannot retry on the same view');
  }
});

test('cancel, retired home/stage and map reload or close leave the original admission state intact', () => {
  for (const action of ['cancel-before-fade','retired-home','prefab-cancel','retired-parent','map-reload','map-close','insufficient','locked-stage','map-throws']) {
    const f = fixture(), oldTime = f.user.getPowerUpdateTime();
    if (action === 'cancel-before-fade') { f.home.onStartGame(); f.scheduled.length = 0; }
    else if (action === 'retired-home') { f.home.onStartGame(); f.home.selectStage = 1; f.scheduled.shift()(); }
    else {
      f.begin();
      if (action === 'prefab-cancel') { f.requests[0].done(Error('missing UI')); f.errors[0].cancel(); }
      else if (action === 'retired-parent') { f.manager.uiRoot.invalid = true; f.success(0, false); }
      else {
        f.prefabReady();
        if (action === 'map-reload') f.requests[1].done(Error('missing map'));
        else { if (action === 'map-close') f.view().closeUI(); if (action === 'insufficient') { f.user.data.powerNum = 0; f.user.saveData(); }
          if (action === 'locked-stage') f.user.setMaxStage(1); if (action === 'map-throws') f.breakMap(); f.mapReady(); }
      }
    }
    const reload = harness(f.disk.persist()); assert.equal(reload.player.udata.getPowerNum(), action === 'insufficient' ? 0 : 100, action);
    assert.equal(reload.player.udata.getStage(), 1, action); assert.equal(reload.player.udata.getPowerUpdateTime(), oldTime, action);
    assert.equal(reload.player.gameData.hasSave(stage), false, action); assert.equal(f.earnedSilver(reload.player), 0, action);
    if (['insufficient','locked-stage','map-throws','map-close','prefab-cancel','retired-parent'].includes(action)) assert.equal(f.homeView.node.active, true, action);
  }
});

test('asset retries deliver one admission and a continued checkpoint never purchases a second entry', () => {
  const f = fixture(); f.begin(); f.requests[0].done(Error('first UI attempt')); f.errors.shift().retry(); f.prefabReady();
  f.requests.at(-1).done(Error('first map attempt')); f.errors.shift().retry(); f.mapReady();
  const saved = f.disk.persist(), resumed = fixture(saved); resumed.manager.openUIOfCallback('UIGame','none',()=>{},stage); resumed.prefabReady(); resumed.mapReady();
  assert.equal(resumed.user.getPowerNum(), 100 - cost); assert.equal(resumed.earnedSilver(), f.earnedSilver());
});

test('an old unlock cannot start a disabled beta stage or charge stamina', () => {
  const f = fixture(), disabledStage = config.GameTools.campaignStageLimit + 1;
  f.user.setMaxStage(disabledStage);
  f.home.selectStage = disabledStage;
  f.home.onStartGame();
  f.home.onStartEndless();
  assert.equal(f.scheduled.length, 0, 'the Coming soon card cannot request a transition');
  assert.equal(f.requests.length, 0);
  // Exercise the admission boundary with a direct scene request as well.
  f.manager.openUIWithOwner('UIGame', 'none', { parent: f.homeView, isCurrent: () => true }, disabledStage, { cost });
  f.prefabReady();
  assert.equal(f.view().isclose, true);
  assert.equal(f.homeView.node.active, true);
  assert.equal(f.requests.length, 1, 'the disabled stage never loads its map');
  assert.equal(f.user.getPowerNum(), 100);
  assert.equal(f.user.getMaxStage(), disabledStage);
  assert.equal(f.user.getStage(), 1);
  assert.equal(f.player.gameData.hasSave(disabledStage), false);
  assert.equal(f.earnedSilver(), 0);
});

test('native Stage 2 entry waits for a slow battle screen and retries a stall without a prompt', () => {
  const f = fixture(undefined, { native: true });
  f.begin();
  assert.equal(f.requests[0].name, battleScreen.prefab);
  f.advance(31_000);
  assert.equal(f.requests.length, 1);
  assert.equal(f.errors.length, 0);
  f.advance(89_000);
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[1].name, battleScreen.prefab);
  assert.equal(f.errors.length, 0);
  f.success(0, false);
  assert.equal(f.view(), undefined, 'the timed-out callback cannot mount a second battle');
  assert.equal(f.user.getPowerNum(), 100);
  assert.equal(f.player.gameData.hasSave(stage), false);
  f.prefabReady();
  f.mapReady();
  assert.equal(f.player.gameData.getRoundNum(stage), 1);
  assert.equal(f.user.getPowerNum(), 100 - cost);
  assert.equal(f.errors.length, 0);
});

test('restart replacement applies the captured relic setup before creating buildings without charging admission', () => {
  const h = harness(); h.player.udata.data.powerNum = 100; h.player.udata.data.maxStage = stage; h.player.udata.saveData();
  h.player.gameData.setCheckpoint({ levelNum: stage, roundNum: 3, coin: 77, buildingLevel: [], buffList: [], businessList: {} });
  const f = fixture(h.persist()), setup = {treasureAddTime: {60001: 9}}, before = JSON.stringify(f.user.data);
  f.manager.openUIOfCallback('UIGame', 'none', () => {}, stage, null, setup);
  f.prefabReady();
  setup.treasureAddTime[60001] = 42;
  f.mapReady();
  assert.deepEqual(f.mapSetups, [{60001: 9}], 'Building initialization uses a private captured setup');
  assert.equal(f.view()._restartSetup, null, 'A later init cannot inherit the consumed setup');
  assert.equal(f.view().ctrGame.gameData.round, 3); assert.equal(f.view().ctrGame.gameData.coin, 77);
  assert.equal(JSON.stringify(f.user.data), before); assert.equal(f.earnedSilver(), 0);
});

test('restarting a settled defeat buys one new wave-one entry when its map is ready', () => {
  const f = fixture();
  f.begin(); f.prefabReady(); f.mapReady();
  const previous = f.view(), game = previous.ctrGame, record = f.player.getGameData();
  const gold = f.user.getGoldNum(), frames = [];
  game._battleSettlement = record.beginSettlement([{ id: 2001, num: 25 }], stage, 0, false);
  assert.equal(f.user.getPowerNum(), 100 - cost);
  assert.equal(f.user.getGoldNum(), gold + 25);
  assert.equal(record.hasSave(stage), false);

  f.cc.Director = { EVENT_AFTER_DRAW: 'after-draw' };
  f.cc.director = { once(_event, callback) { frames.push(callback); } };
  f.manager.closeUI = node => { assert.equal(node, previous.node); previous.closeUI(); };
  const dialog = { kind: 'end', isCurrent: () => !previous.isclose };
  assert.equal(previous.restartPausedBattle(dialog, 'stage'), true);
  assert.equal(previous.restartPausedBattle(dialog, 'stage'), false);
  frames.shift()();
  f.prefabReady();
  assert.equal(f.user.getPowerNum(), 100 - cost);
  assert.equal(record.hasSave(stage), false);
  f.mapReady();
  assert.equal(f.user.getPowerNum(), 100 - 2 * cost);
  assert.equal(f.user.getGoldNum(), gold + 25);
  assert.equal(f.view().ctrGame.gameData.round, 1);
  const saved = harness(f.disk.persist()).player;
  assert.equal(saved.getGameData().getRoundNum(stage), 1);
  assert.equal(saved.getUserData().getPowerNum(), 100 - 2 * cost);
});

test('starting an unsaved earlier stage opens directly and preserves a different stage checkpoint', () => {
  const h = harness(); h.player.udata.data.powerNum = 100; h.player.udata.data.maxStage = 5; h.player.udata.saveData();
  h.player.gameData.setCheckpoint({ levelNum: 5, roundNum: 6, coin: 77, buildingLevel: [], buffList: [], businessList: {} });
  const f = fixture(h.persist()); f.begin(); f.prefabReady(); f.mapReady();
  assert.equal(f.player.gameData.getRoundNum(5), 6); assert.equal(f.player.gameData.getCoin(5), 77);
  assert.equal(f.player.gameData.hasSave(stage), true); assert.equal(f.user.getPowerNum(), 100 - cost);
  const reloaded = harness(f.disk.persist()); assert.equal(reloaded.player.gameData.getRoundNum(5), 6);
});

test('failed journal admission keeps balances unchanged and target write failure recovers the charge with its checkpoint exactly once', () => {
  for (const boundary of ['journal','user','mission','checkpoint']) {
    const f = fixture(); f.begin(); f.prefabReady(); const p = f.player;
    f.disk.state.failKeys.add(boundary === 'journal' ? p.rewardJournalKey() : boundary === 'user' ? p.udata.gameKey : boundary === 'mission' ? p.missionData.gameKey : p.gameData.gameKey);
    f.mapReady(); assert.equal(f.homeView.node.active, true); assert.equal(f.view().isclose, true);
    const reload = harness(f.disk.persist()); assert.equal(reload.player.restorePendingRewards(), true); assert.equal(reload.player.restorePendingRewards(), true);
    assert.equal(reload.player.udata.getPowerNum(), boundary === 'journal' ? 100 : 100 - cost);
    assert.equal(reload.player.gameData.hasSave(stage), boundary !== 'journal'); assert.equal(f.earnedSilver(reload.player), boundary === 'journal' ? 0 : config.LevelCfg[stage-1].WaveCfg[0].StartSliver);
  }
});
