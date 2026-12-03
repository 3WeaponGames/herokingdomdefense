const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../../assets/_script');
const energy = 'home.energy.refill';

function platform({ native = true, os = 'Android', packageName = 'com.herokingdomdefense.sizecheck.admobtest', start = true } = {}) {
  const window = {};
  const calls = [];
  const result = { window, calls, earned: 0, failed: 0, legacy: [] };
  const adMob = {
    exports: {},
    window,
    cc: { sys: { isNative: native, os, OS_ANDROID: 'Android' } },
    jsb: { reflection: { callStaticMethod(...args) {
      calls.push(args);
      if (args[1] === 'getPackageName') return packageName;
      if (start instanceof Error) throw start;
      return start;
    } } }
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'AdMobDemo.js'), 'utf8'), adMob);

  const engine = {
    exports: {},
    require(name) {
      if (name === 'AdMobDemo') return adMob.exports;
      if (name === 'PlatformSetting') return { PlatformSetting: { currentPlatform: 'android_4399' } };
      return {};
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'PlatformManager.js'), 'utf8'), engine);
  const manager = engine.exports.PlatformManager.getInstance();
  manager.currentPaltform = { showVideoAd(...args) { result.legacy.push(args); } };
  result.show = (placement = energy) => manager.showVideoAd('', 3, () => result.earned++, () => result.failed++, placement);
  return result;
}

test('the demo only takes over Energy refill on the isolated native Android build', () => {
  for (const context of [{ native: false }, { os: 'iOS' }, { packageName: 'com.herokingdomdefense.sizecheck' }]) {
    const h = platform(context);
    assert.equal(h.show(), undefined);
    assert.equal(h.legacy.length, 1);
    assert.equal(h.calls.some(call => call[1] === 'showEnergyRefill'), false);
  }
  const h = platform();
  h.show('battle.victory.double');
  assert.equal(h.legacy.length, 1);
  assert.deepEqual(h.calls, []);
});

test('the native demo grants once after the matching earned callback', () => {
  const h = platform();
  const release = h.show();
  assert.equal(typeof release, 'function');
  assert.equal(h.legacy.length, 0);
  assert.deepEqual(h.calls[1], ['org/cocos2dx/javascript/HkdAdMobRewarded', 'showEnergyRefill', '(I)Z', 1]);
  const reply = h.window.hkdOnAdMobDemoResult;
  reply(0, true);
  assert.equal(h.earned, 0);
  reply(1, true);
  reply(1, true);
  assert.equal(h.earned, 1);
  assert.equal(h.failed, 0);
  assert.equal(h.window.hkdOnAdMobDemoResult, undefined);
});

test('dismissal, failed bridge startup, and replies after release never grant Energy', () => {
  const h = platform();
  const release = h.show();
  const stale = h.window.hkdOnAdMobDemoResult;
  release();
  h.show();
  stale(1, true);
  h.window.hkdOnAdMobDemoResult(2, false);
  assert.equal(h.earned, 0);
  assert.equal(h.failed, 1);

  const refused = platform({ start: false });
  refused.show();
  assert.equal(refused.failed, 1);
  assert.equal(refused.earned, 0);
  assert.equal(refused.legacy.length, 0);
  assert.equal(refused.window.hkdOnAdMobDemoResult, undefined);

  const broken = platform({ start: Error('missing demo bridge') });
  assert.throws(() => broken.show(), /missing demo bridge/);
  assert.equal(broken.window.hkdOnAdMobDemoResult, undefined);
});
