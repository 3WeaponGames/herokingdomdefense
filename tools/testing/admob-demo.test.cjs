const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../../assets/_script');
const energy = 'home.energy.refill';
const placements = require(path.join(root, 'AdPlacements.js'));

function platform({ native = true, os = 'Android', mode = 'live', start = true } = {}) {
  const window = {};
  const calls = [];
  const result = { window, calls, earned: 0, failed: 0, legacy: [] };
  const adMob = {
    exports: {},
    window,
    require: name => {
      assert.equal(name, 'AdPlacements');
      return placements;
    },
    cc: { sys: { isNative: native, os, OS_ANDROID: 'Android' } },
    jsb: { reflection: { callStaticMethod(...args) {
      calls.push(args);
      if (args[1] === 'getRewardedAdMode') return mode;
      if (start instanceof Error) throw start;
      return start;
    } } }
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'AdMob.js'), 'utf8'), adMob);

  const engine = {
    exports: {},
    require(name) {
      if (name === 'AdMob') return adMob.exports;
      if (name === 'PlatformSetting') return { PlatformSetting: { currentPlatform: 'android_4399' } };
      return {};
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'PlatformManager.js'), 'utf8'), engine);
  const manager = engine.exports.PlatformManager.getInstance();
  manager.currentPaltform = { initSdk() {}, showVideoAd(...args) { result.legacy.push(args); } };
  result.preload = () => manager.initSdk();
  result.show = (placement = energy, ready) => manager.showVideoAd('', 3, () => result.earned++, () => result.failed++, placement, ready);
  result.adMob = adMob.exports;
  return result;
}

test('platform startup preloads a rewarded ad on configured Android builds', () => {
  for (const context of [{ native: false }, { os: 'iOS' }, { mode: '' }]) {
    const h = platform(context);
    h.preload();
    assert.equal(h.calls.some(call => call[1] === 'preloadRewardedAd'), false);
  }
  const h = platform();
  h.preload();
  assert.deepEqual(h.calls[1], ['org/cocos2dx/javascript/HkdAdMobRewarded', 'preloadRewardedAd', '()V']);
  assert.equal(h.window.hkdOnAdMobRewardedResult, undefined);
});

test('other platforms and unconfigured Android builds still use their current adapter', () => {
  for (const context of [{ native: false }, { os: 'iOS' }, { mode: '' }]) {
    const h = platform(context);
    assert.equal(h.show(), undefined);
    assert.equal(h.legacy.length, 1);
    assert.equal(h.calls.some(call => call[1] === 'showRewardedAd'), false);
  }
});

for (const mode of ['demo', 'live']) test(`the ${mode} build routes every registered placement through AdMob once`, () => {
  const h = platform({ mode });
  assert.equal(h.adMob.usesLiveAdUnit(), mode === 'live');
  const ids = Object.keys(placements.RewardedAdPlacements);
  for (const [index, id] of ids.entries()) {
    const requestId = index + 1;
    assert.equal(typeof h.show(id), 'function', id);
    assert.deepEqual(h.calls.at(-1), [
      'org/cocos2dx/javascript/HkdAdMobRewarded', 'showRewardedAd', '(ILjava/lang/String;)Z', requestId, id
    ]);
    const reply = h.window.hkdOnAdMobRewardedResult;
    reply(requestId, 'ready');
    assert.equal(h.calls.at(-1)[1], 'presentRewardedAd');
    reply(requestId, true);
    reply(requestId, true);
  }
  assert.equal(h.legacy.length, 0);
  assert.equal(h.earned, ids.length);
  assert.equal(h.failed, 0);
  h.show('unknown.reward');
  h.show('toString');
  assert.equal(h.legacy.length, 2);
  assert.equal(h.calls.filter(call => call[1] === 'showRewardedAd').length, ids.length);
});

test('the native bridge grants once after the matching earned callback', () => {
  const h = platform();
  let ready = 0;
  const release = h.show(energy, () => ready++);
  assert.equal(typeof release, 'function');
  assert.equal(h.legacy.length, 0);
  assert.deepEqual(h.calls[1], ['org/cocos2dx/javascript/HkdAdMobRewarded', 'showRewardedAd', '(ILjava/lang/String;)Z', 1, energy]);
  const reply = h.window.hkdOnAdMobRewardedResult;
  reply(0, 'ready');
  assert.equal(ready, 0);
  reply(1, 'ready');
  reply(1, 'ready');
  assert.equal(ready, 1);
  assert.deepEqual(h.calls[2], ['org/cocos2dx/javascript/HkdAdMobRewarded', 'presentRewardedAd', '(I)Z', 1]);
  assert.equal(h.earned, 0);
  reply(1, true);
  reply(1, true);
  assert.equal(h.earned, 1);
  assert.equal(h.failed, 0);
  assert.equal(h.window.hkdOnAdMobRewardedResult, undefined);
});

test('dismissal, failed bridge startup, and replies after release never grant Energy', () => {
  const h = platform();
  const release = h.show();
  const stale = h.window.hkdOnAdMobRewardedResult;
  release();
  assert.deepEqual(h.calls.at(-1), ['org/cocos2dx/javascript/HkdAdMobRewarded', 'cancelRewardedAd', '(I)V', 1]);
  h.show();
  stale(1, 'ready');
  stale(1, true);
  assert.equal(h.calls.some(call => call[1] === 'presentRewardedAd'), false);
  h.window.hkdOnAdMobRewardedResult(2, false);
  assert.equal(h.earned, 0);
  assert.equal(h.failed, 1);

  const refused = platform({ start: false });
  refused.show();
  assert.equal(refused.failed, 1);
  assert.equal(refused.earned, 0);
  assert.equal(refused.legacy.length, 0);
  assert.equal(refused.window.hkdOnAdMobRewardedResult, undefined);

  const broken = platform({ start: Error('missing demo bridge') });
  assert.throws(() => broken.show(), /missing demo bridge/);
  assert.equal(broken.window.hkdOnAdMobRewardedResult, undefined);
});

test('the player can leave the Energy popup before the ready ad is presented', () => {
  const h = platform();
  h.show(energy, () => false);
  h.window.hkdOnAdMobRewardedResult(1, 'ready');
  assert.equal(h.calls.some(call => call[1] === 'presentRewardedAd'), false);
  assert.equal(h.calls.at(-1)[1], 'cancelRewardedAd');
  assert.equal(h.earned, 0);
  assert.equal(h.failed, 1);
});

test('the Settings action requests the native Privacy options form only when required', () => {
  const h = platform();
  h.preload();
  h.adMob.showPrivacyOptions();
  assert.equal(h.adMob.privacyOptionsRequired(), false);
  assert.equal(h.calls.length, 2);
  h.window.hkdOnAdMobPrivacyOptionsChanged(true);
  assert.equal(h.adMob.privacyOptionsRequired(), true);
  h.adMob.showPrivacyOptions();
  assert.deepEqual(h.calls.at(-1), ['org/cocos2dx/javascript/HkdAdMobRewarded', 'showPrivacyOptions', '()V']);
  h.window.hkdOnAdMobPrivacyOptionsChanged(false);
  assert.equal(h.adMob.privacyOptionsRequired(), false);
});

test('both treasure ad entry points disclose the current reward pool before offering playback', () => {
  const config = require('../../assets/KinghtFallConfig/GameJsonCfg.json');
  const box = { ...config.ShopCfg[80001], VedioCount: 3 };
  const manager = {
    getBannerCfg: id => config.BannerCfg.filter(row => row.LibraryID === id),
    getTreasureCfgById: id => config.TreasureCfg.find(row => row.ID === id),
    getGoodsCfgById: id => config.GoodsCfg[id]
  };
  const dialogs = [];
  let earned = 0, cancelled = 0;
  const ui = { openUIWithOwner(...args) { dialogs.push(args); } };
  const deps = {
    KinghtFallDataMgr: { KinghtFallDataMgr: { getInstance: () => manager } },
    KinghtFallConfig: { KinghtFallUIID: { UIVideoTips: 'offer' } },
    Config: { UIID: { UINONE: 'none' } },
    UIMgr: { UIMgr: { getInstance: () => ui } }
  };
  const context = { exports: {}, require: name => deps[name] };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'TreasureAdOffer.js'), 'utf8'), context);
  const request = { isUI: () => true, earn: () => earned++, cancel: () => cancelled++ };
  const owner = { uid: 'relics' };
  const progress = { time: '1', video: 1 };
  const player = { getUserData: () => ({ getShopInfo: () => progress }) };
  const open = placement => context.exports.confirm(owner, player, box, request, placement);
  for (const [placement, time, banner] of [
    ['home.treasure.draw', '1', box.Banner],
    ['home.treasure.repeatDraw', '9', box.GuarantBanner]
  ]) {
    progress.time = time;
    const priorDialogs = dialogs.length;
    open(placement);
    assert.equal(dialogs.length, priorDialogs + 1);
    const [id, from, callbacks, type, settle, actualPlacement, details] = dialogs.at(-1);
    assert.equal(id, 'offer');
    assert.equal(from, owner.uid);
    assert.equal(callbacks.isCurrent, request.isUI);
    assert.equal(actualPlacement, placement);
    assert.equal(details.adsRemaining, 2);
    assert.equal(details.rewards.length, manager.getBannerCfg(banner).length);
    assert.ok(details.rewards.every(row => row.name && row.conversion?.amount > 0));
    assert.equal(earned, 0);
    settle(false);
  }
  assert.equal(cancelled, 2);
});

test('an offer waits for Watch ad and forwards its own placement and dialog lifetime', () => {
  const source = fs.readFileSync(path.join(root, 'KinghtFallUIVideoTips.js'), 'utf8').replace(/\r\n/g, '\n');
  const start = source.slice(source.indexOf('_ctor.prototype.start = ') + '_ctor.prototype.start = '.length,
    source.indexOf('\n  _ctor.prototype.onClose =')).trimEnd().slice(0, -1);
  const sdkCalls = [];
  const context = {
    cc: { isValid: () => true, color: value => value, Label: { Overflow: { SHRINK: 2 }, HorizontalAlign: { CENTER: 1 } }, Node: { EventType: { TOUCH_END: 'touch' } } },
    require: () => ({ LanguageMgr: { getInstance: () => ({
      bindLabel(label, key, args) {
        const entry = require('../../assets/resources/localization/catalog.json').entries[key];
        label.string = entry.en.replace('{0}', args[0]);
      }
    }) } }),
    $z1SdkMgr: { AdType: { AdFreeTime: 3 }, SdkMgr: { getInstance: () => ({ playVideo: (...args) => sdkCalls.push(args) }) } }
  };
  const button = () => ({ on(_event, tap) { this.tap = tap; }, getChildByName: () => ({}) });
  const decisions = [];
  const dialog = {
    btnVideo: button(), btnClose: button(), labInfo: { node: {} }, labTitle: { node: { setContentSize() {} } },
    typeInfo: [{ name: 'Silver', info: 'Gain 6–12 silver' }], type: 1, sprIcon: {}, sprfIconList: [],
    setActionLabel() {}, finishDecision(_callback, earned) { decisions.push(earned); },
    T: text => text,
    _resourceGeneration: 1, placement: 'battle.map.silver', amount: 11
  };
  vm.runInNewContext('(' + start + ')', context).call(dialog);
  assert.equal(dialog.labInfo.string, 'Gain 11 Silver for this battle.');
  assert.equal(sdkCalls.length, 0);
  dialog.btnVideo.tap();
  dialog.btnVideo.tap();
  assert.equal(sdkCalls.length, 1);
  const [type, , cancel, placement, presentation] = sdkCalls[0];
  assert.equal(type, 3);
  assert.equal(placement, 'battle.map.silver');
  assert.equal(presentation.isCurrent(), true);
  dialog.isclose = true;
  assert.equal(presentation.isCurrent(), false);
  cancel();
  assert.deepEqual(decisions, [false]);
});
