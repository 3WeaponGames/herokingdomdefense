'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'assets/_script/UnitTextureQuality.js'), 'utf8');
const original = 'unit-library/monster1/Units/monster1-0';
const key = 'project-cocos.unitTextureQuality';

function boot(values = {}, options = {}) {
  const exports = {}, stages = [], recordedSizes = [], writes = [];
  const method = options.native ? 'init' : '_getAtlas';
  function SkeletonData() {}
  const parse = SkeletonData.prototype[method] = function (argument) {
    recordedSizes.push(this.textures.map(texture => [texture.width, texture.height]));
    if (options.failParse) throw new Error('atlas parser failed');
    return argument;
  };
  const cc = {
    sys: { isNative: !!options.native, localStorage: {
      getItem(name) { return values[name]; },
      setItem(name, value) { writes.push([name, value]); values[name] = value; }
    } },
    resources: { getInfoWithPath(name) { return name === options.missing ? null : { uuid: name }; } },
    assetManager: {
      utils: { getUrlWithUuid(uuid) { return 'native/' + uuid + '.version.png'; } },
      transformPipeline: { append(transform) { stages.push(transform); } }
    }
  };
  vm.runInNewContext(source, { exports, cc, sp: { SkeletonData } });
  exports.install();
  return { api: exports, stages, writes, SkeletonData, parse, method, recordedSizes };
}

test('High is the default and changing the preset only affects the next launch', () => {
  const values = { [key]: 'invalid' }, high = boot(values);
  assert.equal(high.api.available(), true);
  assert.equal(high.api.current(), 'high');
  assert.equal(high.SkeletonData.prototype[high.method], high.parse);
  assert.deepEqual(high.writes, []);
  high.api.set('medium');
  high.api.set('medium');
  high.api.install();
  assert.equal(high.stages.length, 0);
  assert.deepEqual(high.writes, [[key, 'medium']]);
  assert.equal(boot(values).stages.length, 1);
});

for (const native of [true, false]) test(`reduced ${native ? 'native' : 'web'} atlases retain original Spine coordinates`, () => {
  const quality = native ? 'low' : 'medium';
  const size = native ? 512 : 1024;
  const h = boot({ [key]: quality }, { native });
  const page = { uuid: original, ext: '.png', isNative: true, url: 'full' };
  const importAsset = { ...page, isNative: false };
  const scene = { ...page, uuid: 'map-texture' };
  const task = { input: [page, importAsset, scene] };
  h.stages[0](task);
  assert.equal(task.output, task.input);
  assert.equal(page.url, 'native/unit-textures/' + quality + '/monster1-0.version.png');
  assert.equal(importAsset.url, 'full');
  assert.equal(scene.url, 'full');
  const texture = { _uuid: original, width: size, height: size }, prop = { _uuid: 'map-texture', width: 89, height: 96 };
  const rig = Object.assign(new h.SkeletonData(), { textures: [texture, prop, texture] });
  assert.equal(rig[h.method]('result'), 'result');
  assert.deepEqual(h.recordedSizes, [[[2048, 2048], [89, 96], [2048, 2048]]]);
  assert.deepEqual([texture.width, texture.height], [size, size]);
});

test('missing variants skip replacement, and parser failures restore texture dimensions', () => {
  const saved = { [key]: 'low' };
  const incomplete = boot(saved, { missing: 'unit-textures/low/monster1-1' });
  assert.equal(incomplete.api.available(), false);
  assert.equal(incomplete.stages.length, 0);
  const broken = boot(saved, { native: true, failParse: true });
  const texture = { uuid: original, width: 512, height: 512 };
  const rig = Object.assign(new broken.SkeletonData(), { textures: [texture] });
  assert.throws(() => rig.init(), /atlas parser failed/);
  assert.equal(texture.width, 512);
  assert.equal(texture.height, 512);
});

test('every quality preset ships the seven shared monster atlas pages at its declared resolution', () => {
  for (const [quality, edge] of [['medium', 1024], ['low', 512]]) {
    const folder = path.join(root, 'assets/resources/unit-textures', quality);
    const pages = fs.readdirSync(folder).filter(filename => filename.endsWith('.png'));
    assert.equal(pages.length, 7);
    for (const filename of pages) {
      const png = fs.readFileSync(path.join(folder, filename));
      const meta = JSON.parse(fs.readFileSync(path.join(folder, filename + '.meta'), 'utf8'));
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [edge, edge], filename);
      assert.deepEqual([meta.width, meta.height], [edge, edge], filename);
      assert.equal(meta.genMipmaps, false);
      assert.equal(meta.packable, false);
    }
  }
});
