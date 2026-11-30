'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'assets/_script/UnitTextureQuality.js'), 'utf8');
const environmentSource = fs.readFileSync(path.join(root, 'assets/_script/EnvironmentTextureQuality.js'), 'utf8');
const original = 'unit-library/monster1/Units/monster1-0';
const key = 'project-cocos.unitTextureQuality';
const mapUuid = '0c56a42f-ce93-403e-98e0-91d0814a4a11';
const mapDimensions = [2047, 1535];

function boot(values = {}, options = {}) {
  const exports = {}, stages = [], recordedSizes = [], writes = [];
  const method = options.native ? 'init' : '_getAtlas';
  function SkeletonData() {}
  const parse = SkeletonData.prototype[method] = function (argument) {
    recordedSizes.push(this.textures.map(texture => [texture.width, texture.height]));
    if (options.failParse) throw new Error('atlas parser failed');
    return argument;
  };
  class SpriteFrame {
    constructor(texture) {
      this._texture = texture;
      this.rect = { x: 1200, y: 600, width: 600, height: 300 };
    }
    _checkRect(texture) {
      assert(this.rect.x + this.rect.width <= texture.width);
      assert(this.rect.y + this.rect.height <= texture.height);
    }
    _calculateUV() {
      if (options.failUV) throw new Error('UV calculation failed');
      return [this.rect.x / this._texture.width, this.rect.y / this._texture.height];
    }
  }
  const cc = {
    SpriteFrame,
    game: { renderType: options.canvas ? 0 : 1, RENDER_TYPE_CANVAS: 0 },
    sys: { isNative: !!options.native, capabilities: { webp: !options.noWebP }, localStorage: {
      getItem(name) { return values[name]; },
      setItem(name, value) { writes.push([name, value]); values[name] = value; }
    } },
    resources: {
      getInfoWithPath(name) { return name === options.missing ? null : { uuid: name }; },
      getDirWithPath(folder) {
        return options.environment ? [{ path: `${folder}/${mapUuid}_${mapDimensions.join('x')}`, uuid: folder + '/map' }] : [];
      }
    },
    assetManager: {
      utils: { getUrlWithUuid(uuid, opts) { return 'native/' + uuid + '.version' + opts.nativeExt; } },
      transformPipeline: { append(transform) { stages.push(transform); } }
    }
  };
  const environment = {};
  vm.runInNewContext(environmentSource, { exports: environment, cc });
  vm.runInNewContext(source, { exports, cc, sp: { SkeletonData }, require(name) {
    assert.equal(name, 'EnvironmentTextureQuality');
    return environment;
  } });
  exports.install();
  return { api: exports, stages, writes, SkeletonData, parse, method, recordedSizes, SpriteFrame };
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

test('Medium and Low redirect only native map images and preserve authored SpriteFrame geometry', () => {
  for (const [quality, dimensions] of [['medium', [1535, 1151]], ['low', [1024, 768]]]) {
    const h = boot({ [key]: quality }, { environment: true });
    const image = ext => ({ uuid: mapUuid, ext, isNative: true, url: 'original' });
    const map = [image('.png'), image('.jpg'), image('.webp')];
    const untouched = [image('.astc'), { ...image('.png'), isNative: false }, { ...image('.png'), uuid: 'ui' }];
    const task = { input: map.concat(untouched) };
    h.stages.forEach(stage => stage(task));
    assert.equal(task.output, task.input);
    for (const request of map) {
      assert.equal(request.ext, '.webp');
      assert.equal(request.url, 'native/environment-textures/' + quality + '/map.version.webp');
    }
    for (const request of untouched) assert.equal(request.url, 'original');
    const texture = { _uuid: mapUuid, width: dimensions[0], height: dimensions[1], packable: true };
    const frame = new h.SpriteFrame(texture), rect = { ...frame.rect };
    frame._checkRect(texture);
    assert.deepEqual(frame._calculateUV(), [rect.x / mapDimensions[0], rect.y / mapDimensions[1]]);
    assert.deepEqual(frame.rect, rect);
    assert.deepEqual([texture.width, texture.height], dimensions);
    assert.equal(texture.packable, false);

    const fullTexture = { _uuid: mapUuid, width: mapDimensions[0], height: mapDimensions[1], packable: true };
    assert.deepEqual(new h.SpriteFrame(fullTexture)._calculateUV(), frame._calculateUV());
    assert.equal(fullTexture.packable, true);
  }
});

test('the map preset is optional, and reduced textures restore their size after a frame error', () => {
  const saved = { [key]: 'low' };
  assert.equal(boot({ [key]: 'high' }, { environment: true }).stages.length, 0);
  assert.equal(boot(saved, { environment: true, canvas: true }).stages.length, 1);
  assert.equal(boot(saved, { environment: true, noWebP: true }).stages.length, 1);
  const fallback = boot(saved, { environment: true, missing: 'unit-textures/low/monster1-1', failUV: true });
  assert.equal(fallback.api.available(), true);
  assert.equal(fallback.stages.length, 1);
  const texture = { _uuid: mapUuid, width: 1024, height: 768 };
  assert.throws(() => new fallback.SpriteFrame(texture)._calculateUV(), /UV calculation failed/);
  assert.deepEqual([texture.width, texture.height], [1024, 768]);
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

function webpSize(bytes) {
  const chunk = bytes.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
  assert.equal(chunk, 'VP8 ');
  return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
}

test('the map artwork ships Medium and Low texture variants at the declared dimensions', () => {
  const assets = path.join(root, 'assets');
  const bundle = path.join(assets, 'KinghtFallIconMap');
  const metas = fs.readdirSync(bundle, { recursive: true }).map(file => file.replace(/\\/g, '/'))
    .filter(file => /^Generated\/Maps\/[^/]+\/(?:ground|objects)-[^/]+\.png\.meta$|^Map\d{2}\/map\/[^/]+\.(?:png|jpe?g)\.meta$/.test(file));
  const expected = { medium: new Set(), low: new Set() };
  for (const file of metas) {
    const meta = JSON.parse(fs.readFileSync(path.join(bundle, file), 'utf8'));
    if (file.startsWith('Map') && Math.max(meta.width, meta.height) < 512) continue;
    for (const [quality, ratio] of [['medium', 0.75], ['low', 0.5]]) {
      const name = `${meta.uuid}_${meta.width}x${meta.height}.webp`;
      const absolute = path.join(assets, 'resources/environment-textures', quality, name);
      const webp = fs.readFileSync(absolute);
      const variant = JSON.parse(fs.readFileSync(absolute + '.meta', 'utf8'));
      assert.equal(webp.toString('ascii', 8, 12), 'WEBP', name);
      const dimensions = [Math.round(meta.width * ratio), Math.round(meta.height * ratio)];
      assert.deepEqual(webpSize(webp), dimensions, name);
      assert.deepEqual([variant.width, variant.height], dimensions, name);
      assert.equal(variant.type, 'raw', name);
      assert.equal(variant.genMipmaps, false, name);
      assert.equal(variant.packable, false, name);
      expected[quality].add(name);
    }
  }
  for (const [quality, names] of Object.entries(expected)) {
    assert.deepEqual(new Set(fs.readdirSync(path.join(assets, 'resources/environment-textures', quality))
      .filter(file => file.endsWith('.webp'))), names);
  }
});
