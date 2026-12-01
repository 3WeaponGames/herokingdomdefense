'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const source = fs.readFileSync(path.join(root, 'assets/_script/KinghtFallItemHp.js'), 'utf8');
const army = { None: 0, Friend: 1, Enemy: 2 };

function fixture(width = 48, runtime) {
  const context = {
    exports: {},
    require: name => name === 'KinghtFallModle' ? { KinghtFallGameArmy: army } : runtime && runtime.modules[name] || {},
    cc: {
      Component: function () {}, Label: function () {}, Sprite: function () {}, director: runtime && runtime.director,
      Vec2: { ZERO: { x: 0, y: 0 } },
      v2: (x, y) => ({ x, y }),
      isValid: node => !!node,
      _decorator: { ccclass: value => value, property: () => () => {} }
    },
    sp: { Skeleton: function () {} },
    __extends(C, B) { C.prototype = Object.create(B.prototype); C.prototype.constructor = C; },
    __decorate: (_decorators, value, key) => key === undefined ? value : undefined
  };
  vm.runInNewContext(source, context, { filename: 'KinghtFallItemHp.js' });
  const hp = new context.exports.default();
  hp.node = { width, height: 10, x: 17, y: 31, scaleX: 2.25, scaleY: .75, active: false };
  const fill = range => ({ fillRange: range, node: { width: width - 4, height: 6, anchorX: .5, x: 0, active: false } });
  hp.sprPro1 = fill(.8);
  hp.sprPro2 = fill(.5);
  hp.labPro = { node: { active: true }, string: '' };
  hp.spAni = { node: { active: true }, setCompleteListener(callback) { this.complete = callback; } };
  return hp;
}

test('legacy health bars keep their filled-sprite geometry when GUI Pro styling is not opted in', () => {
  const hp = fixture(170), fill = hp.sprPro1;
  assert.equal(hp.guiProStyle, false);
  hp.setFillProgress(fill, .25);
  assert.equal(fill.fillRange, .25);
  assert.equal(fill.node.width, 166);
  assert.equal(fill.node.height, 6);
  assert.equal(fill.node.anchorX, .5);
  assert.equal(fill.node.x, 0);
  assert.equal(hp.node.active, false);
});

test('GUI Pro fill grows from its left inset without changing the bar dimensions, scale or position', () => {
  for (const width of [48, 64]) {
    const hp = fixture(width), fill = hp.sprPro1;
    hp.guiProStyle = true;
    const before = JSON.stringify(hp.node);
    for (const progress of [0, .25, .5, .9, 1]) {
      hp.setFillProgress(fill, progress);
      assert.equal(fill.fillRange, progress);
      assert.equal(fill.node.anchorX, 0);
      assert.equal(fill.node.x, -width / 2 + 2);
      assert.equal(fill.node.width, (width - 4) * progress);
      assert.equal(fill.node.height, 6);
      assert.equal(JSON.stringify(hp.node), before);
    }
  }
});

test('HP and normalized progress updates both use the shared fill updater', () => {
  const hp = fixture(), calls = [];
  hp.setType(army.Friend);
  hp.setFillProgress = (sprite, progress) => calls.push({ sprite, progress });
  hp.setHp(25, 100);
  hp.setProgress(.7);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].sprite, hp.sprPro1);
  assert.equal(calls[0].progress, .25);
  assert.equal(calls[1].sprite, hp.sprPro1);
  assert.equal(calls[1].progress, .7);
  assert.equal(hp.labPro.string, '25.00/100.00');
});

test('team selection and load-time fill initialization never reveal a hidden whole health bar', () => {
  const hp = fixture();
  hp.guiProStyle = true;
  hp.onLoad();
  assert.equal(hp.node.active, false);
  assert.equal(hp.labPro.node.active, false);
  assert.equal(hp.spAni.node.active, false);
  assert.equal(hp.sprPro1.node.width, 44 * .8);
  assert.equal(hp.sprPro2.node.width, 44 * .5);
  for (const type of [army.Friend, army.Enemy, army.None, army.Friend]) {
    hp.setType(type, { node: {} });
    assert.equal(hp.node.active, false);
  }
  assert.equal(hp.sprPro, hp.sprPro1);
  assert.equal(hp.sprPro1.node.active, true);
  assert.equal(hp.sprPro2.node.active, false);
});

test('partial health uses the correct team fill while death and full health hide the complete frame', () => {
  const hp = fixture();
  hp.guiProStyle = true;
  hp.setType(army.Friend);
  hp.setHp(25, 100);
  assert.equal(hp.node.active, true);
  assert.equal(hp.sprPro1.node.width, 11);
  hp.setHp(0, 100);
  assert.equal(hp.node.active, false);
  hp.setType(army.Enemy);
  hp.onLoad();
  assert.equal(hp.node.active, false, 'pool/load setup revealed the old empty frame');
  hp.setHp(38, 100);
  assert.equal(hp.node.active, true);
  assert.equal(hp.sprPro, hp.sprPro2);
  assert.equal(hp.sprPro2.node.width, 44 * .38);
  hp.setHp(100, 100);
  assert.equal(hp.node.active, false);
  hp.setProgress(.5);
  assert.equal(hp.node.active, true);
  assert.equal(hp.sprPro2.node.width, 22);
  for (const progress of [0, 1]) {
    hp.setProgress(progress);
    assert.equal(hp.node.active, false);
  }
});

test('the hero opts into a full bar and ordinary units hide at full health', () => {
  const hp = fixture(64);
  hp.guiProStyle = true;
  hp.setType(army.Friend, { node: {} }, true);
  hp.setHp(100, 100);
  assert.equal(hp.node.active, true);
  assert.equal(hp.sprPro1.node.width, 60);
  hp.setHp(0, 100);
  assert.equal(hp.node.active, false);
  hp.setHp(50, 100);
  assert.equal(hp.sprPro1.node.width, 30);
  hp.setProgress(1);
  assert.equal(hp.node.active, true);
  assert.equal(hp.sprPro1.node.width, 60);
  hp.setType(army.Friend, { node: {} });
  hp.setHp(100, 100);
  assert.equal(hp.node.active, false);
});

test('health pose resolves its modules lazily and reads the current UI export and depth methods', () => {
  let uiLoads = 0, depthLoads = 0;
  const ui = {}, depth = {
    unitReferenceSize(_bar, _parent, width, height) { return { width, height }; },
    unitBounds() { return { minX: 0, maxX: 20, maxY: 40 }; },
    union(_first, box) { return box; }
  };
  const withHeroBar = width => ({ instance: { ctrGame: { ctrPlay: { ctrHp: { node: { width, height: 10 } } } } } });
  const hp = fixture(48, { modules: {
    get KinghtFallUIGame() { return ++uiLoads === 1 ? {} : ui; },
    get KinghtFallDepthView() { depthLoads++; return depth; }
  } });
  hp.actor = { node: {}, isDead: () => false, spAni: { skeletonData: {} } };
  hp.node.parent = {};
  hp.node.setPosition = function(x, y) { this.x = x; this.y = y; };
  assert.deepEqual([uiLoads, depthLoads], [0, 0]);
  hp.lateUpdate();
  assert.equal(hp.node.scaleX, 64 / 48);
  ui.default = withHeroBar(72);
  hp.lateUpdate();
  assert.equal(hp.node.scaleX, 72 / 48);
  ui.default = withHeroBar(96);
  depth.unitBounds = () => ({ minX: 0, maxX: 30, maxY: 60 });
  hp.lateUpdate();
  assert.equal(hp.node.scaleX, 2);
  assert.equal(hp.node.x, 15);
  assert.equal(hp.node.y, 69);
  assert.deepEqual([uiLoads, depthLoads], [2, 1]);
});

test('large battles spread troop health-bar pose reads and refresh bars immediately when shown or reparented', () => {
  let frame = 0, reads = 0, height = 40;
  const main = {}, layer = { activeInHierarchy: true };
  const actor = { node: { parent: main }, spAni: { skeletonData: {} }, isDead: () => false };
  const game = { gameData: { enemyList: Array(90), soldierList: Array(9) } };
  const hp = fixture(48, {
    director: { getTotalFrames: () => frame },
    modules: {
      KinghtFallUIGame: { default: { instance: { ctrGame: game } } },
      KinghtFallDepthView: {
        unitReferenceSize: () => ({ width: 64, height: 10 }),
        unitBounds: () => { reads++; return { minX: 0, maxX: 20, maxY: height }; },
        union: (_before, box) => box
      }
    }
  });
  hp.node.parent = {};
  hp.node.setPosition = function (x, y) { this.x = x; this.y = y; };
  hp.setType(army.Enemy, actor);
  actor.hpctrl = hp;
  actor._combatData = game.gameData;
  game._depthView = { main, _unitHealthLayer: layer };
  hp.lateUpdate();
  assert.equal(reads, 0, 'the foreground pass will adopt this bar before drawing');
  layer.activeInHierarchy = false;
  hp.lateUpdate();
  assert.equal(hp.node.y, 49);
  for (frame = 1; frame <= 8; frame++) hp.lateUpdate();
  assert.equal(reads, 3);
  height = 50;
  hp.onEnable();
  hp.lateUpdate();
  assert.equal(hp.node.y, 59);
  height = 60;
  hp.node.parent = {};
  hp.lateUpdate();
  assert.equal(hp.node.y, 69);
  game.ctrPlay = actor;
  height = 70;
  hp.lateUpdate();
  assert.equal(hp.node.y, 79);
});

test('foreground unit bars track movement between pose samples and return to their pooled owner', () => {
  let reads = 0;
  const actor = { hp: 100, hpMax: 100, spAni: { skeletonData: {} }, isDead: () => false,
    node: { x: 80, y: 110, _combatGeneration: 1,
      convertToWorldSpaceAR() { return { x: this.x, y: this.y }; } } };
  const hp = fixture(48, { modules: {
    KinghtFallDepthView: {
      unitBounds() { reads++; return { minX: actor.node.x - 10, maxX: actor.node.x + 10, maxY: actor.node.y + 40 }; },
      union: (_before, box) => box
    }
  } });
  const anchor = { activeInHierarchy: true,
    convertToWorldSpaceAR: point => ({ x: actor.node.x + point.x, y: actor.node.y + point.y }) };
  const layer = { convertToNodeSpaceAR: point => point };
  Object.assign(hp.node, { parent: anchor, angle: 7, zIndex: 2, anchorY: .5,
    setParent(parent) { this.parent = parent; }, setPosition(x, y) { this.x = x; this.y = y; } });
  hp.setType(army.Enemy, actor);
  hp.setHp(actor.hp, actor.hpMax);
  assert.equal(hp.node.active, false);
  actor.hp = 75;
  hp.moveToBattleLayer(layer);
  assert.equal(hp.node.active, true);
  assert.equal(hp.sprPro.fillRange, .75);
  const reference = { width: 64, height: 10 };
  const projection = { x: 0, y: 0, a: 1, b: 0, c: 0, d: 1 };
  hp.syncBattlePosition({}, reference, 1, 4, projection);
  assert.deepEqual([hp.node.x, hp.node.y, hp.node.active, reads], [97, 141, true, 0]);
  hp.syncBattlePosition({}, reference, 4, 4, projection);
  assert.deepEqual([hp.node.x, hp.node.y], [80, 159]);
  actor.node.x += 12;
  actor.node.y -= 8;
  hp.syncBattlePosition({}, reference, 5, 4, projection);
  assert.deepEqual([hp.node.x, hp.node.y, reads], [92, 151, 1]);
  actor.node._combatGeneration++;
  hp.syncBattlePosition({}, reference, 5, 4, projection);
  assert.equal(reads, 2, 'a reused actor does not keep the old pose sample');

  actor.hp = actor.hpMax;
  hp.setHp(actor.hp, actor.hpMax);
  hp.syncBattlePosition({}, reference, 8, 4, projection);
  assert.equal(hp.node.active, false);
  assert.equal(reads, 2, 'a healed bar never measures another pose');
  assert.deepEqual({ ...hp.measureBattleTop({}, layer) }, { x: 92, y: 156 });
  assert.equal(hp.node.active, false, 'status indicators can measure the anchor without showing the bar');
  actor._isPooled = true;
  hp.restoreBattleParent();
  assert.equal(hp.node.parent, anchor);
  assert.equal(hp.node.active, false);
  assert.deepEqual([hp.node.x, hp.node.y, hp.node.angle, hp.node.scaleX, hp.node.scaleY, hp.node.zIndex],
    [17, 31, 7, 2.25, .75, 2]);
});

test('the foreground pass enrolls the living hero and injured troops', () => {
  const cc = { director: { getTotalFrames: () => 1 }, v2: (x, y) => ({ x, y }), isValid: value => !!value };
  const depth = { exports: {}, cc, sp: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/_script/KinghtFallDepthView.js'), 'utf8'), depth);
  const main = { convertToWorldSpaceAR: point => point };
  const layer = { convertToNodeSpaceAR: point => point };
  let referenceReads = 0;
  function unit(hero = false) {
    const bar = {
      node: {}, moves: 0, updates: 0, restores: 0,
      moveToBattleLayer(value) { assert.equal(value, layer); this.moves++; },
      syncBattlePosition(_game, reference, _frame, cadence) {
        assert.deepEqual(reference, { width: 64, height: 10 });
        assert.equal(cadence, 1);
        this.updates++;
      },
      restoreBattleParent() { this.restores++; },
      battleReferenceSize() { referenceReads++; return { width: 64, height: 10 }; }
    };
    return { node: { activeInHierarchy: true, parent: main }, hp: 100, hpMax: 100, [hero ? 'ctrHp' : 'hpctrl']: bar };
  }
  const hero = unit(true), enemies = Array.from({ length: 90 }, () => unit()), allies = Array.from({ length: 9 }, () => unit());
  const view = {
    main, _unitHealthLayer: layer, _unitHealthBars: new Map(),
    game: { ctrPlay: hero, gameData: { getEnemyList: () => enemies, getSoldierList: () => allies } }
  };
  const update = () => depth.exports.DepthView.prototype.updateUnitHealthBars.call(view);
  update();
  assert.equal(view._unitHealthBars.size, 1);
  assert.equal(view._unitHealthBars.get(hero), hero.ctrHp);
  assert.deepEqual([hero.ctrHp.moves, hero.ctrHp.updates, referenceReads], [1, 1, 1]);
  for (const actor of [hero, enemies[0], allies[0]]) actor.hp = 80;
  update();
  assert.equal(view._unitHealthBars.size, 3);
  assert.deepEqual([hero.ctrHp.moves, hero.ctrHp.updates, referenceReads], [1, 2, 2]);
  for (const bar of [enemies[0].hpctrl, allies[0].hpctrl]) assert.deepEqual([bar.moves, bar.updates], [1, 1]);
  hero.hp = 100;
  enemies[0].hp = 0;
  allies[0].node.activeInHierarchy = false;
  update();
  assert.equal(view._unitHealthBars.size, 1);
  assert.deepEqual([hero.ctrHp.restores, hero.ctrHp.updates, referenceReads], [0, 3, 3]);
  for (const bar of [enemies[0].hpctrl, allies[0].hpctrl]) assert.deepEqual([bar.restores, bar.updates], [1, 1]);
  hero.hp = 0;
  update();
  assert.equal(view._unitHealthBars.size, 0);
  assert.equal(hero.ctrHp.restores, 1);
  hero.hp = hero.hpMax;
  update();
  assert.equal(view._unitHealthBars.get(hero), hero.ctrHp);
  assert.deepEqual([hero.ctrHp.moves, hero.ctrHp.updates, referenceReads], [2, 4, 4]);
});

function bar(file) {
  const data = read(file), component = data.find(row => row.__type__ && row.__type__.startsWith('02b8b'));
  assert(component, file + ' contains the health-bar component');
  const node = data[component.node.__id__];
  const frame = data[node._components.find(ref => data[ref.__id__].__type__ === 'cc.Sprite').__id__];
  return { data, component, node, frame };
}

function kitFrame(name) {
  const file = 'assets/resources/gui-pro/health/' + name + '.png';
  assert(fs.statSync(path.join(root, file)).size > 0, file + ' exists');
  const meta = read(file + '.meta'), entries = Object.values(meta.subMetas);
  assert.equal(entries.length, 1);
  const frame = entries[0];
  assert.equal(frame.rawTextureUuid, meta.uuid);
  assert.equal(frame.importer, 'sprite-frame');
  assert(frame.width > 0 && frame.height > 0);
  assert(frame.borderLeft > 0 && frame.borderRight > 0, 'rounded kit caps must be preserved');
  // Unity accepts zero-size slice centers; Creator needs a real UV strip to
  // stretch between the caps rather than rendering disconnected end pieces.
  assert(frame.borderLeft + frame.borderRight < frame.width);
  assert(frame.borderTop + frame.borderBottom < frame.height);
  assert(frame.borderTop >= 0 && frame.borderBottom >= 0);
  const atlas = read('assets/resources/gui-pro/health/health-atlas.plist.meta'), packed = atlas.subMetas[name];
  assert(packed, name + ' has a shared native atlas frame');
  for (const key of ['width', 'height', 'rawWidth', 'rawHeight', 'offsetX', 'offsetY', 'borderTop', 'borderBottom', 'borderLeft', 'borderRight']) assert.equal(packed[key], frame[key]);
  assert.equal(packed.rawTextureUuid, atlas.rawTextureUuid);
  return packed.uuid;
}

test('hero, ally and enemy prefabs reference blue, green and red GUI Pro fills at their original sizes', () => {
  const ids = { frame: kitFrame('frame'), blue: kitFrame('fill-blue'), green: kitFrame('fill-green'), red: kitFrame('fill-red') };
  assert.equal(new Set(Object.values(ids)).size, 4, 'each imported frame needs its own UUID');
  const unit = bar('assets/KinghtFallEnemy/ItemHp.prefab');
  const hero = bar('assets/KinghtFallPrefabs/game/KinghtFallUIGame.prefab');
  for (const [entry, width, colors] of [[unit, 48, ['green', 'red']], [hero, 64, ['blue']]]) {
    assert.equal(entry.component.guiProStyle, true);
    assert.equal(entry.node._contentSize.width, width);
    assert.equal(entry.node._contentSize.height, 10);
    assert.equal(entry.frame._spriteFrame.__uuid__, ids.frame);
    assert.equal(entry.frame._type, 1);
    colors.forEach((color, index) => {
      const sprite = entry.data[entry.component['sprPro' + (index + 1)].__id__], node = entry.data[sprite.node.__id__];
      assert.equal(sprite._spriteFrame.__uuid__, ids[color]);
      assert.equal(sprite._type, 1);
      assert.equal(sprite._sizeMode, 0);
      assert.equal(node._contentSize.width, width - 4);
      assert.equal(node._contentSize.height, 6);
      assert.equal(node._anchorPoint.x, 0);
      assert.equal(node._trs.array[0], -width / 2 + 2);
    });
  }
});

test('building health bars retain their legacy art, filled sprites and original dimensions', () => {
  const building = bar('assets/KinghtFallIconMap/ItemHp.prefab');
  assert.notEqual(building.component.guiProStyle, true);
  assert.equal(building.node._contentSize.width, 170);
  assert.equal(building.node._contentSize.height, 20);
  assert.equal(building.frame._spriteFrame.__uuid__, '300bfce7-f552-43ce-bbe4-9c8dda99bb84');
  for (const key of ['sprPro1', 'sprPro2']) {
    const sprite = building.data[building.component[key].__id__], node = building.data[sprite.node.__id__];
    assert.equal(sprite._type, 3);
    assert.equal(sprite._spriteFrame.__uuid__, '305b9953-7aa9-4ccb-ae94-8ef57c6fcb38');
    assert.equal(node._contentSize.width, 164);
    assert.equal(node._contentSize.height, 14);
  }
});
