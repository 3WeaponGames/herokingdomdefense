'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { fixture } = require('./backend-ui-harness.cjs');
const { harness, config } = require('./persistence-harness.cjs');
const Stars = require('../../assets/_script/StageStarsCore');

const singleton = value => ({ getInstance: () => value });
const noop = () => {};
const phases = { Prepare: 0, Transition: 1, Fight: 2, End: 4 };

function stageClear(phase, preview = true, finalWave = false, { stage = 1, progress = harness() } = {}) {
  const scene = fixture(), { cc, modules, ui } = scene, player = progress.player;
  const level = config.LevelCfg[stage - 1], record = player.getGameData();
  const round = finalWave ? level.WaveCfg.length : 1;
  record.setLevelInfo(stage, round, 0);
  player.rewardRecords().forEach(item => item.saveData());
  const saved = progress.persist();
  const shown = [], mode = { isAvailable: () => preview, clearGameplayInput: noop, removeGameplayTarget: noop };
  Object.assign(modules, {
    TestMode: { TestMode: singleton(mode) },
    RewardTestProgress: progress.load('RewardTestProgress'),
    KinghtFallConfig: {
      KinghtFallEventName: { RoundEnd: 'round-end', GameOver: 'game-over' },
      KinghtFallParameter: {}, KinghtFallAudioId: {},
      KinghtFallUIID: { UIGameEnd: 'victory', UIHome: 'home', UIBuff: 'perk' }
    },
    KinghtFallModle: {
      ...progress.modules.KinghtFallModle,
      KinghtFallGameStage: phases,
      KinghtFallRewardItem: class {}
    },
    KinghtFallPlayerMgr: { KinghtFallPlayerMgr: singleton(player) },
    KinghtFallDataMgr: progress.modules.KinghtFallDataMgr,
    KinghtFallEnum: progress.load('KinghtFallEnum'),
    KinghtFallGameCtrl: {}, KinghtFallBuildBase: {}, KinghtFallBuildObstacle: {}, KinghtFallCommerce: {}, KinghtFallInterface: {},
    KinghtFallGameEffect: {}, KinghtFallGameUICtrl: {}, KinghtFallTextConfig: {},
    KinghtFallUtilLayout: {}, KinghtFallItemGood: {}, PlatformSetting: {}, SdkMgr: {}, Utils: {},
    PlayerMgr: { PlayerMgr: singleton({ getTrackData: () => ({ youmengTrack: noop }) }) },
    BattleSounds: { dispose: noop }, GameplayAdOwner: { cancel: noop },
    AudioMgr: { AudioMgr: singleton({ stopMusic: noop, stopOwnedEffects: noop, setChannelGain: noop, playEffectFree: noop }) },
    StageStarPresentation: { showResult: (_owner, cfg, mask) => shown.push(Stars.count(cfg, mask, true)) },
    UnitTestEncounter: { spawnPoints: () => [] }
  });
  modules.KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getSoldierCfgById = id => config.SoldierCfg[id];
  cc.view = { getVisibleOrigin: () => cc.v2(0, 0), getVisibleSize: () => ({ width: 750, height: 1100 }) };
  cc.color = value => value;
  cc.EditBox = class {};
  cc.EditBox.InputMode = { DECIMAL: 0, NUMERIC: 1 };
  cc.Node.prototype.setAnchorPoint = noop;
  cc.Graphics.prototype.clear = cc.Graphics.prototype.stroke = noop;

  const Battle = scene.load('KinghtFallUIGame').default, battle = new Battle();
  Battle.instance = battle;
  const home = { node: new cc.Node('Home') };
  home.node.active = false;
  ui.uistatck.set('home', home);
  ui.setConf({
    victory: { bundleName: 'ui', prefab: 'victory', name: 'Victory', zIndex: 10 },
    perk: { bundleName: 'ui', prefab: 'perk', name: 'Perk', zIndex: 10 }
  });
  battle.node = new cc.Node('Battle');
  battle.node.ui = battle;
  battle.uid = 'battle';
  battle.canBreak = true;
  battle.isPauset = false;
  battle._stopTestMovement = noop;
  battle.playPlanningMusic = noop;
  battle.btnBuildInfo = {};
  battle.ctrUI = { node: battle.node, setRevive: noop };
  battle.ctrGame = {
    gameStatus: phase, gameTag: [0, 0, 1, 1], _combatEpoch: 1, ndMain: {}, ndPath: {},
    moveFun: noop,
    onPauseGame() { this.paused = true; },
    onResumeGame() { this.paused = false; }
  };
  const Data = scene.load('KinghtFallGameCtrlData').default;
  const game = battle.ctrGame;
  game.gameData = Object.assign(Object.create(Data.prototype), {
    ctrPar: game, round, levelCfg: level, bulidPointMap: {}, enemyList: [], pendingEnemySpawns: 0,
    addTime: {}, buffList: [], businessPoints: []
  });
  game.gameData.resetEnemyWave(level.WaveCfg[round - 1]);
  const eventManager = modules.EventMgr.EventMgr.getInstance();
  const emit = eventManager.emit;
  eventManager.emit = (name, ...args) => {
    emit(name, ...args);
    if (name === 'round-end') battle.endRoundGame();
    if (name === 'game-over') battle.onGameOver(...args);
  };
  modules.EventMgr.EventMgr = singleton(eventManager);
  ui.uistatck.set('battle', battle);

  cc.instantiate = () => {
    const node = new cc.Node('Victory'), Result = scene.load('KinghtFallUIGameEnd').default, panel = new Result();
    panel.node = node;
    node.ui = panel;
    panel.btnBreak = new cc.Node('Return');
    panel.btnVideo = new cc.Node('Double');
    panel.btnNewGame = new cc.Node('Restart');
    panel.ndReward = { init: noop };
    panel.spAni = { setAnimation: () => ({}), addAnimation: noop, setTrackCompleteListener: noop };
    return node;
  };
  return { ...scene, battle, home, level, player, progress, record, saved, shown };
}

for (const [stars, phase] of [[1, phases.Prepare], [2, phases.Fight], [3, phases.Transition]]) {
  const rating = stars + (stars === 1 ? ' star' : ' stars');
  test(`F6 saves a ${rating} stage clear through the normal victory and lobby flow`, () => {
    const f = stageClear(phase), { battle, level, player, record } = f;
    const user = player.getUserData(), mission = player.getMissionData();
    const { Coin, PassPoints } = f.modules.KinghtFallEnum.KinghtFallEnumGoodsCfg;
    const challenges = f.modules.KinghtFallEnum.KinghtFallEnumAchiEnum.LevelChallenges;
    const gold = user.getGoldNum(), pass = mission.data.achievementPoint;
    const challengesBefore = mission.getAchInfoByType(challenges)?.num || 0;
    const rewards = level.WaveCfg.flatMap(wave => wave.WaveReward);
    const total = id => rewards.filter(([reward]) => reward === id).reduce((sum, [, count]) => sum + count, 0);
    assert(f.load('WaveTestPanel').toggle(battle));
    assert.equal(f.modules.RewardTestProgress.active(), false);
    const overlay = battle.node.getChildByName('WaveTestOverlay'), panel = overlay.getChildByName('WaveTestPanel');
    const choice = panel.getChildByName('Clear stage with ' + rating);
    const press = () => choice.handlers.end({ stopPropagation: noop });
    press(); press();
    f.flush();
    assert.equal(overlay.destroyed, true);
    assert.equal(battle.ctrGame.gameStatus, phases.End);
    assert.equal(battle.ctrGame.paused, true);
    assert.equal(battle.ctrGame.gameData.round, 1);
    assert.equal(f.requests.length, 1);
    assert.equal(f.requests[0].name, 'victory');
    f.requests[0].done(null, f.asset);
    const victory = f.ui.getUIById('victory');
    victory.start();
    const receipt = victory.settlement;
    victory.start();
    assert.equal(victory.settlement, receipt);
    assert.equal(f.shown[0], stars);
    assert.equal(victory.settlement.challengeMask, [1, 3, 7][stars - 1]);
    assert.equal(user.getGoldNum(), gold + total(Coin));
    assert.equal(mission.data.achievementPoint, pass + total(PassPoints));
    assert.equal(mission.getAchInfoByType(challenges).num, challengesBefore + 1);
    assert.equal(user.getStageInfo(level.Level), victory.settlement.challengeMask);
    assert.equal(user.getMaxStage(), level.Level + 1);
    assert.equal(user.getStage(), level.Level + 1);
    assert.equal(record.hasSave(level.Level), false);
    assert.equal(user.getStageReward(level.Level, 1), false);
    victory.btnBreak.handlers.end();
    assert.equal(f.home.node.active, true);
    assert.equal(f.modules.RewardTestProgress.active(), false);
    const reopened = harness(f.progress.persist()).player;
    assert.equal(reopened.getUserData().getStageInfo(level.Level), victory.settlement.challengeMask);
    assert.equal(reopened.getUserData().getGoldNum(), gold + total(Coin));
    assert.equal(reopened.getUserData().getMaxStage(), level.Level + 1);
    assert.equal(reopened.getMissionData().data.achievementPoint, pass + total(PassPoints));
    assert.equal(reopened.getGameData().hasSave(level.Level), false);
  });
}

test('F6 adjustments and a Stage 2 clear keep the same save for a normal Stage 3 win', () => {
  function boot(saved) {
    return harness(saved, ({ globals, modules, load }) => {
      globals.cc.sys = { isNative: true, localStorage: globals.localStorage };
      modules.TestMode = { TestMode: singleton({ isAvailable: () => true }) };
      const slots = load('PreviewSaveSlots').create(globals.localStorage, [modules.Config.GameConfig.AppCacheName]);
      const view = slots.read();
      if (view.revision === null) {
        slots.add(view.state);
        slots.commit(view, view.state);
      }
      load('RewardTestProgress').prepareStartup();
    });
  }
  function win(f) {
    f.flush();
    assert.deepEqual(f.requests.map(request => request.name), ['victory']);
    f.requests[0].done(null, f.asset);
    const result = f.ui.getUIById('victory');
    result.start();
    result.btnBreak.handlers.end();
    assert.equal(f.home.node.active, true);
    return result.settlement;
  }

  const progress = boot(), user = progress.player.getUserData();
  user.setMaxStage(2);
  user.setStage(2);
  const slot = progress.load('RewardTestProgress').listSaves().current;
  assert(progress.Cache.isPreviewProgress(user.gameKey), 'named preview saves still write to disk');
  const stage2 = stageClear(phases.Prepare, true, false, { stage: 2, progress });
  const { Coin } = stage2.modules.KinghtFallEnum.KinghtFallEnumGoodsCfg;
  const expectedGold = user.getGoldNum() + stage2.level.WaveCfg.flatMap(wave => wave.WaveReward)
    .reduce((total, [id, amount]) => total + (id === Coin ? amount : 0), 0);
  const toggle = () => stage2.load('WaveTestPanel').toggle(stage2.battle);
  const panel = () => stage2.battle.node.getChildByName('WaveTestOverlay').getChildByName('WaveTestPanel');
  const data = stage2.battle.ctrGame.gameData;
  const authored = JSON.stringify(stage2.level.WaveCfg[0]);
  const count = stage2.load('WaveTestSettings').describe(data).rows[0].count;
  assert(toggle());
  assert.deepEqual(progress.persist(), stage2.saved, 'opening F6 does not save');
  panel().getChildByName('Enemy group 1').getChildByName('Increase').handlers.end({ stopPropagation: noop });
  panel().getChildByName('Apply').handlers.end({ stopPropagation: noop });
  assert.equal(data._waveTest.counts[0], count + 1);
  assert.equal(JSON.stringify(stage2.level.WaveCfg[0]), authored);
  assert.equal(stage2.modules.RewardTestProgress.active(), false);
  assert.deepEqual(progress.persist(), stage2.saved, 'wave adjustments are only held in the run');
  assert(toggle());
  const clear = panel().getChildByName('Clear stage with 2 stars').handlers.end;
  clear({ stopPropagation: noop });
  clear({ stopPropagation: noop });
  assert.equal(win(stage2).challengeMask, 3);
  assert.equal(stage2.modules.RewardTestProgress.active(), false);

  const afterSkip = boot(progress.persist()), next = afterSkip.player.getUserData();
  assert.equal(afterSkip.load('RewardTestProgress').listSaves().current, slot);
  assert.equal(next.getStageInfo(2), 3);
  assert.equal(next.getStage(), 3);
  assert.equal(next.getMaxStage(), 3);
  assert.equal(next.getGoldNum(), expectedGold);
  assert.equal(afterSkip.player.getGameData().hasSave(2), false);

  const stage3 = stageClear(phases.Fight, true, true, { stage: 3, progress });
  const nextWave = stage3.battle.ctrGame.gameData;
  nextWave.authoredTimeline = null;
  nextWave.enemyQueue = {};
  // The last enemy has been defeated in the ordinary battle loop.
  nextWave.tryEndGame();
  assert.equal(win(stage3).stage, 3);
  assert.equal(stage3.modules.RewardTestProgress.active(), false);
  const reopened = boot(progress.persist()).player.getUserData();
  assert.equal(reopened.getStageInfo(2), 3);
  assert.equal(Stars.count(stage3.level, reopened.getStageInfo(3), true), 1);
  assert.equal(reopened.getMaxStage(), 4);
  assert.equal(reopened.getStage(), 4);
});

test('Preview only keeps an F6 stage clear in the temporary profile', () => {
  const f = stageClear(phases.Prepare);
  assert(f.load('WaveTestPanel').toggle(f.battle));
  const panel = f.battle.node.getChildByName('WaveTestOverlay').getChildByName('WaveTestPanel');
  panel.getChildByName('Preview only').handlers.end({ stopPropagation: noop });
  assert.equal(f.modules.RewardTestProgress.active(), false);
  panel.getChildByName('Clear stage with 3 stars').handlers.end({ stopPropagation: noop });
  f.flush();
  f.requests[0].done(null, f.asset);
  f.ui.getUIById('victory').start();
  assert.equal(f.player.getUserData().getStageInfo(f.level.Level), 7);
  assert.equal(f.modules.RewardTestProgress.active(), true);
  assert.deepEqual(f.progress.persist(), f.saved);
});

test('an active temporary profile cannot be written as a saved clear', () => {
  const f = stageClear(phases.Prepare);
  f.modules.RewardTestProgress.start(f.player);
  assert(f.load('WaveTestPanel').toggle(f.battle));
  const dialog = f.battle._battleDialog;
  assert.throws(() => f.battle.clearPausedStageForTest(dialog, 3, true), /return to saved progress/);
  assert.equal(f.battle._battleDialog, dialog);
  assert.equal(f.battle.ctrGame.gameStatus, phases.Prepare);
  assert.deepEqual(f.progress.persist(), f.saved);
});

test('the stage-clear action rejects release builds and stale paused dialogs', () => {
  const release = stageClear(phases.Prepare, false);
  assert.equal(release.load('WaveTestPanel').toggle(release.battle), false);
  const fresh = stageClear(phases.Prepare);
  assert(fresh.load('WaveTestPanel').toggle(fresh.battle));
  const dialog = fresh.battle._battleDialog;
  fresh.battle._waveTestPanel.close();
  assert.equal(fresh.battle.clearPausedStageForTest(dialog, 3), false);
  assert.equal(fresh.modules.RewardTestProgress.active(), false);
  assert.deepEqual(fresh.progress.persist(), fresh.saved);
});

test('opening Wave Adjuster from Settings replaces the owning Pause without resuming the battle', () => {
  const f = stageClear(phases.Fight), { battle } = f;
  const pause = battle.beginBattleDialog('pause');
  pause.paused = true;
  battle.onPauseGame(true, pause);
  f.flush();
  let resumes = 0;
  battle.ctrGame.onResumeGame = () => { resumes++; };
  const wave = f.load('WaveTestPanel');
  assert.equal(wave.toggle(battle), false);
  assert.equal(wave.toggle(battle, true), true);
  f.flush();
  assert.equal(resumes, 0);
  assert.equal(battle.isPauset, true);
  assert.deepEqual([...battle._pauseOwners], [battle._battleDialog]);
  assert.equal(battle._battleDialog.kind, 'wave-test');
  assert(battle.node.getChildByName('WaveTestOverlay').getChildByName('WaveTestPanel').getChildByName('Complete Wave'));
  battle._waveTestPanel.close();
  f.flush();
  assert.equal(resumes, 1);
});

test('Reward Testing shares the existing battle pause and returns to it when closed', () => {
  const f = stageClear(phases.Fight), { battle, modules, cc } = f;
  const mode = modules.TestMode.TestMode.getInstance();
  mode._gameplayTarget = battle;
  modules.Main = { default: { instance: {} } };
  modules.KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getSignCfg = () => Array(7);
  const scene = {};
  cc.director.getScene = () => scene;
  cc.director.on = cc.director.off = noop;
  cc.Director = { EVENT_AFTER_UPDATE: 'update' };
  const pause = battle.beginBattleDialog('pause');
  pause.paused = true;
  battle.onPauseGame(true, pause);
  const reward = f.load('RewardTestPanel');
  assert.equal(reward.toggle(mode), false);
  assert.equal(reward.toggle(mode, null, true), true);
  assert(battle._pauseOwners.has(pause));
  assert.equal(battle._pauseOwners.size, 2);
  mode._rewardTestPanel.close();
  f.flush();
  assert.deepEqual([...battle._pauseOwners], [pause]);
  assert.equal(battle.isPauset, true);
  assert.equal(modules.RewardTestProgress.active(), false);
  assert.deepEqual(f.progress.persist(), f.saved);
});

test('Stage saves opens from Wave Adjuster and keeps the battle paused while browsing', () => {
  const f = stageClear(phases.Prepare), { battle, modules, cc } = f;
  const mode = modules.TestMode.TestMode.getInstance();
  f.progress.modules.TestMode = modules.TestMode;
  f.progress.globals.cc.sys = { localStorage: f.progress.globals.localStorage };
  modules.Main = { default: { instance: {} } };
  const scene = {};
  cc.director.getScene = () => scene;
  cc.director.on = cc.director.off = noop;
  cc.Director = { EVENT_AFTER_UPDATE: 'update' };
  mode._gameplayTarget = battle;
  mode.toggleStageSaves = () => f.load('RewardTestPanel').toggle(mode, null, false, true);
  assert(f.load('WaveTestPanel').toggle(battle));
  f.flush();
  let resumes = 0;
  battle.ctrGame.onResumeGame = () => { resumes++; };
  const wave = battle.node.getChildByName('WaveTestOverlay').getChildByName('WaveTestPanel');
  wave.getChildByName('Stage saves').handlers.end({ stopPropagation: noop });
  f.flush();
  assert.equal(battle._waveTestPanel, null);
  assert.equal(mode._rewardTestPanel?.stageSaves, true);
  assert.deepEqual([...battle._pauseOwners], [mode._rewardTestPanel]);
  assert.equal(resumes, 0);
  assert.deepEqual(f.progress.persist(), f.saved);
  mode._rewardTestPanel.close();
  f.flush();
  assert.equal(resumes, 1);
});

test('Complete Wave appears after Start Battle and enters the usual perk flow from the opening transition', () => {
  const f = stageClear(phases.Prepare), { battle } = f;
  const game = battle.ctrGame, data = game.gameData;
  const toggle = () => f.load('WaveTestPanel').toggle(battle);
  const overlay = () => battle.node.getChildByName('WaveTestOverlay');
  assert(toggle());
  assert.equal(overlay().getChildByName('WaveTestPanel').getChildByName('Complete Wave'), undefined);
  assert.equal(battle.completePausedWaveForTest(battle._battleDialog), false);
  assert.equal(f.modules.RewardTestProgress.active(), false);
  assert(toggle());

  let finishDusk;
  Object.assign(battle, { btnStartFight: {}, btnAddCoin: {}, enemyIconInfo: {}, playBattleMusic: noop });
  battle.ctrUI.ndLight = {};
  game.ctrPlay = { ndRange: {} };
  f.cc.tween = () => ({
    set() { return this; }, to() { return this; },
    call(callback) { finishDusk = callback; return this; }, start() {}
  });
  battle.startRoundGame();
  assert.equal(game.gameStatus, phases.Transition);
  assert(toggle());
  const dialog = battle._battleDialog;
  const button = overlay().getChildByName('WaveTestPanel').getChildByName('Complete Wave');
  button.handlers.end({ stopPropagation: noop });
  finishDusk();
  assert.equal(game.gameStatus, phases.Transition);
  assert.equal(overlay(), undefined);
  assert.equal(battle.completePausedWaveForTest(dialog), false);
  f.flush();
  assert.equal(data.round, 1);
  assert.equal(f.player.getUserData().getMaxOrder(), 1);
  assert.equal(game.gameStatus, phases.Prepare);
  assert.deepEqual(f.requests.map(request => request.name), ['perk']);
  assert.equal(f.events.filter(([name]) => name === 'round-end').length, 1);
  assert.equal(f.modules.RewardTestProgress.active(), false);
  assert.equal(harness(f.progress.persist()).player.getUserData().getMaxOrder(), 1);
});

test('Complete Wave on the final wave saves earned stars and the normal victory rewards', () => {
  const f = stageClear(phases.Fight, true, true), { battle, level, player } = f;
  const game = battle.ctrGame;
  const user = player.getUserData(), gold = user.getGoldNum();
  const { Coin } = f.modules.KinghtFallEnum.KinghtFallEnumGoodsCfg;
  const waveGold = level.WaveCfg.flatMap(wave => wave.WaveReward)
    .reduce((sum, [id, amount]) => sum + (id === Coin ? amount : 0), 0);
  game.gameTag = [0, 0, 0, 1];
  assert(f.load('WaveTestPanel').toggle(battle));
  const panel = battle.node.getChildByName('WaveTestOverlay').getChildByName('WaveTestPanel');
  const button = panel.getChildByName('Complete Wave');
  button.handlers.end({ stopPropagation: noop });
  button.handlers.end({ stopPropagation: noop });
  f.flush();
  assert.equal(game.gameStatus, phases.End);
  assert.equal(game.paused, true);
  assert.equal(battle.isPauset, true);
  assert.deepEqual(f.requests.map(request => request.name), ['victory']);
  f.requests[0].done(null, f.asset);
  const victory = f.ui.getUIById('victory');
  victory.start();
  assert.equal(victory._testChallengeMask, undefined);
  assert.equal(victory.settlement.challengeMask, 3);
  assert.equal(user.getGoldNum(), gold + waveGold);
  assert.equal(user.getMaxStage(), level.Level + 1);
  assert.equal(f.modules.RewardTestProgress.active(), false);
  const reopened = harness(f.progress.persist()).player;
  assert.equal(reopened.getUserData().getStageInfo(level.Level), 3);
  assert.equal(reopened.getUserData().getGoldNum(), gold + waveGold);
  assert.equal(reopened.getUserData().getMaxStage(), level.Level + 1);
});

test('Endless F6 retires spawns for the active wave and opens the usual perk choice once', () => {
  const Endless = require('../../assets/_script/EndlessWaves');
  for (const phase of [phases.Prepare, phases.Fight, phases.Transition]) {
    const f = stageClear(phases.Prepare), { battle, level } = f;
    const game = battle.ctrGame, data = game.gameData, round = level.WaveCfg.length + 1;
    const run = new Endless.Run(level.Level, 'paid', 0);
    for (let wave = 1; wave < round; wave++) run.clear(wave);
    Object.assign(battle, { _endless: true, _endlessRun: run });
    Object.assign(data, { endless: true, endlessRun: run, round, coin: 0, _enemySpawnEpoch: 4, pendingEnemySpawns: 2 });
    data.resetEnemyWave(data.getEnemyWave());
    const enemy = { uuid: 'live-enemy', freeNode(skipKill) {
      assert.equal(skipKill, true);
      assert(data.delEnemy(this, skipKill));
    } };
    data.addEnemy(enemy);

    assert.equal(battle.completeEndlessWaveForTest(), false);
    let finishDusk;
    if (phase === phases.Prepare) {
      Object.assign(battle, { btnStartFight: { activeInHierarchy: true }, btnAddCoin: {}, enemyIconInfo: {}, playBattleMusic: noop });
      battle.ctrUI.ndLight = {};
      game.ctrPlay = { ndRange: {} };
      f.cc.tween = () => ({
        set() { return this; }, to() { return this; },
        call(callback) { finishDusk = callback; return this; }, start() {}
      });
    }
    game.gameStatus = phase;
    battle.isPauset = true;
    assert.equal(battle.completeEndlessWaveForTest(), false);
    battle.isPauset = false;
    assert.equal(data.pendingEnemySpawns, 2);
    assert.equal(data.enemyList.length, 1);
    assert.equal(run.clearedWaves, round - 1);

    assert.equal(battle.completeEndlessWaveForTest(), true);
    assert.equal(battle.completeEndlessWaveForTest(), false);
    assert.equal(data._enemySpawnEpoch, 5);
    assert.equal(data.authoredTimeline, null);
    assert.deepEqual(Object.keys(data.enemyQueue), []);
    assert.equal(data.pendingEnemySpawns, 0);
    assert.equal(data.enemyList.length, 0);
    assert.equal(run.clearedWaves, round);
    if (phase === phases.Prepare) {
      assert.equal(battle.btnStartFight.active, false);
      finishDusk();
      assert.equal(game.gameStatus, phases.Transition);
    }
    f.flush();
    assert.equal(data.round, round);
    assert.deepEqual(f.requests.map(request => request.name), ['perk']);
    assert.equal(f.events.filter(([name]) => name === 'round-end').length, 1);
    assert.deepEqual(f.progress.persist(), f.saved);
  }
});

test('Endless F6 during dusk can finish after a relic save retry', () => {
  const f = stageClear(phases.Transition), { battle } = f;
  const data = battle.ctrGame.gameData;
  const run = new (require('../../assets/_script/EndlessWaves').Run)(1, 'paid', 0);
  Object.assign(battle, { _endless: true, _endlessRun: run });
  Object.assign(data, { endless: true, endlessRun: run, coin: 0 });
  let awarded = false;
  f.modules.RelicBattle = { waveCleared() {
    if (awarded) return false;
    awarded = true;
    return true;
  } };
  f.modules.RelicRuntime = { active: () => true, commit() { data._relicSavePending = true; return false; } };
  assert(battle.completeEndlessWaveForTest());
  assert(data._relicRoundCommitPending);
  assert.equal(run.clearedWaves, 0);
  data._relicSavePending = false;
  data.tryEndGame();
  data.tryEndGame();
  f.flush();
  assert.equal(run.clearedWaves, 1);
  assert.deepEqual(f.requests.map(request => request.name), ['perk']);
  assert.equal(f.events.filter(([name]) => name === 'round-end').length, 1);
});
