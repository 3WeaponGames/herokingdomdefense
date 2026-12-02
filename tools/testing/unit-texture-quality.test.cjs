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
const mapNative = 'native/full-map.webp';
const unitNative = 'native/full-unit.png';

function url(quality, map) {
  if (quality === 'high') return map ? mapNative : unitNative;
  return map ? 'native/environment-textures/' + quality + '/map.version.webp'
    : 'native/unit-textures/' + quality + '/monster1-0.version.png';
}

function dimensions(quality, map) {
  if (map) return mapDimensions.map(edge => Math.round(edge * { high: 1, medium: .75, low: .5 }[quality]));
  const size = { high: 2048, medium: 1024, low: 512 }[quality];
  return [size, size];
}

function boot(values = {}, options = {}) {
  const exports = {}, stages = [], recordedSizes = [], writes = [], downloads = [], pending = [], warnings = [];
  const assets = new Map();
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
      this.uv = [this.rect.x / this._texture.width, this.rect.y / this._texture.height];
      return this.uv;
    }
  }
  const cc = {
    SpriteFrame,
    isValid: texture => !texture.destroyed,
    warn: (...args) => warnings.push(args),
    game: { renderType: options.canvas ? 0 : 1, RENDER_TYPE_CANVAS: 0 },
    sys: { isNative: !!options.native, capabilities: { webp: !options.noWebP }, localStorage: {
      getItem(name) { return values[name]; },
      setItem(name, value) { writes.push([name, value]); values[name] = value; }
    } },
    resources: {
      getInfoWithPath(name) { return !options.noUnits && name !== options.missing ? { uuid: name } : null; },
      getDirWithPath(folder) {
        return options.environment ? [{ path: `${folder}/${mapUuid}_${mapDimensions.join('x')}`, uuid: folder + '/map' }] : [];
      }
    },
    assetManager: {
      assets,
      parser: { parse(_id, file, _ext, _options, finish) { finish(null, file); } },
      loadAny(request, finish) {
        downloads.push(request);
        const load = () => {
          if (request.url === options.failUrl) return finish(Error('missing texture'));
          for (const map of [true, false]) {
            for (const quality of ['high', 'medium', 'low']) {
              if (request.url === url(quality, map)) {
                const [width, height] = map && quality === 'high' && options.resizedMap || dimensions(quality, map);
                return finish(null, { width, height, request });
              }
            }
          }
          assert.fail('Unexpected texture request: ' + request.url);
        };
        if (options.defer) pending.push(load);
        else load();
      },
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
  function route(map, extra) {
    const page = Object.assign({ uuid: map ? mapUuid : original, ext: map ? '.webp' : '.png',
      url: map ? mapNative : unitNative, isNative: true, options: {} }, extra);
    const task = { input: [page] };
    stages.forEach(stage => stage(task));
    return page;
  }
  function load(map, quality = exports.current()) {
    const page = route(map), [width, height] = dimensions(quality, map);
    const texture = { _uuid: page.uuid, width, height, packable: true, loaded: true, impl: { width, height },
      _flipY: map, _premultiplyAlpha: !map,
      set _nativeAsset(image) {
        this.impl.width = this.width = image.width;
        this.impl.height = this.height = image.height;
        if (this.failUpload) {
          this.failUpload = false;
          throw Error('upload failed');
        }
      }
    };
    assets.set(page.uuid, texture);
    return texture;
  }
  return { api: exports, cc, stages, writes, downloads, pending, warnings, route, load, SkeletonData, method, recordedSizes, SpriteFrame };
}

test('High is the default and an empty scene applies and saves a preset once', async () => {
  const values = { [key]: 'invalid' }, high = boot(values);
  assert.equal(high.api.available(), true);
  assert.equal(high.api.current(), 'high');
  assert.equal(high.route(false).url, unitNative);
  assert.deepEqual(high.writes, []);
  assert.equal(await high.api.set('medium'), true);
  assert.equal(await high.api.set('medium'), false);
  high.api.install();
  assert.equal(high.stages.length, 1);
  assert.equal(high.route(false).url, url('medium', false));
  assert.deepEqual(high.writes, [[key, 'medium']]);
  assert.equal(boot(values).route(false).url, url('medium', false));
});

for (const native of [true, false]) test(`reduced ${native ? 'native' : 'web'} atlases retain original Spine coordinates`, () => {
  const quality = native ? 'low' : 'medium';
  const h = boot({ [key]: quality }, { native });
  assert.equal(h.route(false).url, url(quality, false));
  assert.equal(h.route(false, { isNative: false }).url, unitNative);
  assert.equal(h.route(false, { uuid: 'map-texture' }).url, unitNative);
  const texture = h.load(false), prop = { _uuid: 'map-texture', width: 89, height: 96 };
  const rig = Object.assign(new h.SkeletonData(), { textures: [texture, prop, texture] });
  assert.equal(rig[h.method]('result'), 'result');
  assert.deepEqual(h.recordedSizes, [[[2048, 2048], [89, 96], [2048, 2048]]]);
  assert.deepEqual([texture.width, texture.height], dimensions(quality, false));
});

test('missing variants keep the affected unit page at its original resolution', () => {
  const saved = { [key]: 'low' };
  const incomplete = boot(saved, { missing: 'unit-textures/low/monster1-0' });
  assert.equal(incomplete.api.available(), true);
  assert.equal(incomplete.route(false).url, unitNative);
  const broken = boot(saved, { native: true, failParse: true });
  const texture = broken.load(false);
  const rig = Object.assign(new broken.SkeletonData(), { textures: [texture] });
  assert.throws(() => rig.init(), /atlas parser failed/);
  assert.equal(texture.width, 512);
  assert.equal(texture.height, 512);
});

test('Medium and Low redirect only native map images and preserve authored SpriteFrame geometry', () => {
  for (const quality of ['medium', 'low']) {
    const h = boot({ [key]: quality }, { environment: true });
    for (const ext of ['.png', '.jpg', '.webp']) {
      const request = h.route(true, { ext });
      assert.equal(request.ext, '.webp');
      assert.equal(request.url, url(quality, true));
    }
    for (const extra of [{ ext: '.astc' }, { isNative: false }, { uuid: 'ui' }]) assert.equal(h.route(true, extra).url, mapNative);
    const texture = h.load(true);
    const frame = new h.SpriteFrame(texture), rect = { ...frame.rect };
    frame._checkRect(texture);
    assert.deepEqual(frame._calculateUV(), [rect.x / mapDimensions[0], rect.y / mapDimensions[1]]);
    assert.deepEqual(frame.rect, rect);
    assert.deepEqual([texture.width, texture.height], dimensions(quality, true));
    assert.equal(texture.packable, false);

    const fullTexture = { _uuid: mapUuid, width: mapDimensions[0], height: mapDimensions[1], packable: true };
    assert.deepEqual(new h.SpriteFrame(fullTexture)._calculateUV(), frame._calculateUV());
    assert.equal(fullTexture.packable, false);
  }
});

test('the map preset is optional, and reduced textures restore their size after a frame error', () => {
  const saved = { [key]: 'low' };
  assert.equal(boot(saved, { environment: true, canvas: true }).api.available(), false);
  assert.equal(boot(saved, { environment: true, noWebP: true }).route(true).url, mapNative);
  const fallback = boot(saved, { environment: true, noUnits: true, failUV: true });
  assert.equal(fallback.api.available(), true);
  assert.equal(fallback.stages.length, 1);
  const texture = fallback.load(true);
  assert.throws(() => new fallback.SpriteFrame(texture)._calculateUV(), /UV calculation failed/);
  assert.deepEqual([texture.width, texture.height], [1024, 768]);
});

test('High, Medium and Low replace both loaded textures and retain their GPU object and authored geometry', async () => {
  const h = boot({}, { environment: true });
  const map = h.load(true), unit = h.load(false), mapImpl = map.impl, unitImpl = unit.impl;
  const frame = new h.SpriteFrame(map), uv = frame._calculateUV();
  const rig = Object.assign(new h.SkeletonData(), { textures: [unit] });
  rig[h.method]();
  for (const quality of ['medium', 'low', 'high']) {
    assert.equal(await h.api.set(quality), true);
    assert.equal(h.api.current(), quality);
    assert.equal(h.api.status(), 'ready');
    assert.equal(map.impl, mapImpl);
    assert.equal(unit.impl, unitImpl);
    assert.deepEqual([mapImpl.width, mapImpl.height], dimensions(quality, true));
    assert.deepEqual([unitImpl.width, unitImpl.height], dimensions(quality, false));
    assert.deepEqual(frame._calculateUV(), uv);
    assert.equal(h.route(false).url, url(quality, false));
    assert.equal(h.route(true).url, url(quality, true));
  }
  assert.deepEqual(h.writes, [[key, 'medium'], [key, 'low'], [key, 'high']]);
  assert.deepEqual(h.recordedSizes, [[[2048, 2048]]]);
  assert(h.downloads.filter(r => r.url.includes('/environment-textures/')).every(r => r.__flipY__ && !r.__premultiplyAlpha__));
});

test('a native request started before a switch delivers the current preset after decoding', async () => {
  const h = boot({}, { environment: true });
  const request = h.route(true);
  await h.api.set('low');
  const [width, height] = dimensions('high', true);
  const image = await new Promise((resolve, reject) => {
    h.cc.assetManager.parser.parse(request.uuid, { width, height }, request.ext, request.options,
      (err, result) => err ? reject(err) : resolve(result));
  });
  assert.equal(image.request.url, url('low', true));
  assert.deepEqual([image.width, image.height], dimensions('low', true));
});

test('a resized original map atlas still loads on High when its generated variants are stale', async () => {
  const resizedMap = [497, 1299];
  const h = boot({}, { environment: true, native: true, resizedMap });
  const request = h.route(true), [width, height] = resizedMap;
  const image = await new Promise((resolve, reject) => {
    h.cc.assetManager.parser.parse(request.uuid, { width, height }, request.ext, request.options,
      (err, result) => err ? reject(err) : resolve(result));
  });
  assert.deepEqual([image.width, image.height], resizedMap);
  assert.equal(h.downloads.length, 1, 'confirm the true original through its native URL');
  assert.equal(h.downloads[0].url, mapNative);

  const texture = h.load(true);
  texture._nativeAsset = image;
  const frame = new h.SpriteFrame(texture);
  frame.rect = { x: 310, y: 600, width: 180, height: 300 };
  frame._checkRect(texture);
  assert.deepEqual(frame._calculateUV(), [310 / width, 600 / height]);
  assert.equal(await h.api.set('low'), true);
  assert.equal(h.route(true).url, mapNative);
  assert.equal(h.route(false).url, url('low', false));
});

test('switching from a stale reduced atlas restores the original texture and its frame UVs live', async () => {
  const resizedMap = [497, 1299];
  const h = boot({ [key]: 'low' }, { environment: true, resizedMap });
  const texture = h.load(true), frame = new h.SpriteFrame(texture), gpu = texture.impl;
  frame.rect = { x: 310, y: 600, width: 180, height: 300 };
  const before = frame._calculateUV();
  h.cc.assetManager.assets.set('live-map-frame', frame);

  assert.equal(await h.api.set('high'), true);
  assert.equal(texture.impl, gpu);
  assert.deepEqual([texture.width, texture.height], resizedMap);
  assert.notDeepEqual(frame.uv, before);
  assert.deepEqual(frame.uv, [310 / 497, 600 / 1299]);
  assert.deepEqual(h.writes, [[key, 'high']]);
});

test('a failed preset switch leaves the loaded map dimensions and frame geometry together', async () => {
  const h = boot({ [key]: 'low' }, { environment: true, resizedMap: [497,1299], failUrl: unitNative });
  const texture = h.load(true), frame = new h.SpriteFrame(texture);
  h.load(false);
  const before = frame._calculateUV();

  assert.equal(await h.api.set('high'), false);
  assert.deepEqual([texture.width, texture.height], dimensions('low', true));
  assert.deepEqual(frame._calculateUV(), before);
  assert.equal(h.route(true).url, url('low', true));
  assert.deepEqual(h.writes, []);
});

test('textures loaded while a switch is pending join the same change and extra taps are ignored', async () => {
  const h = boot({}, { environment: true, defer: true });
  const unit = h.load(false);
  const switching = h.api.set('low');
  assert.equal(h.api.status(), 'applying');
  assert.equal(await h.api.set('medium'), false);
  const map = h.load(true);
  h.pending.shift()();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.api.current(), 'high');
  assert.equal(unit.width, 2048);
  assert.equal(map.width, 2047);
  h.pending.shift()();
  assert.equal(await switching, true);
  assert.equal(unit.width, 512);
  assert.equal(map.width, 1024);
});

test('a failed decode leaves both textures and the saved selection on the current preset', async () => {
  const options = { environment: true, failUrl: url('low', true) };
  const h = boot({}, options);
  const map = h.load(true), unit = h.load(false);
  assert.equal(await h.api.set('low'), false);
  assert.equal(h.api.status(), 'failed');
  assert.equal(h.api.current(), 'high');
  assert.equal(unit.width, 2048);
  assert.equal(map.width, 2047);
  assert.deepEqual(h.writes, []);
  options.failUrl = null;
  assert.equal(await h.api.set('low'), true);
  assert.equal(h.api.status(), 'ready');
});

test('an upload failure restores the current preset in already updated textures', async () => {
  const h = boot({}, { environment: true });
  const map = h.load(true), unit = h.load(false);
  unit.failUpload = true;
  assert.equal(await h.api.set('low'), false);
  assert.equal(h.api.current(), 'high');
  assert.equal(map.width, 2047);
  assert.equal(unit.width, 2048);
  assert.deepEqual(h.writes, []);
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
