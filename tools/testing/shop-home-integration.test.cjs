'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const root = path.resolve(__dirname, '../..');
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const config = read('assets/KinghtFallConfig/GameJsonCfg.json');
const prefab = read('assets/KinghtFallPrefabs/home/KinghtFallUIHome.prefab');
const footer = prefab.find(row => row._name === 'ndBottom');
const tabs = footer._children.map(({ __id__ }) => prefab[__id__]);

function fixture() {
    let stage = 1, wave = 0, notices = 0, writes = 0, clicks = 0;
    const player = {
        getMaxStage: () => stage,
        getMaxOrder: () => wave,
        getFunctionUnlockInfo: () => false,
        setFunctionUnlockInfo() { writes++; }
    };
    const modules = {
        BaseUI: { default: function () {} },
        AudioMgr: { AudioMgr: { getInstance: () => ({ playAudioButtonClicked() { clicks++; } }) } },
        KinghtFallDataMgr: { KinghtFallDataMgr: { getInstance: () => ({ getParamsCfgById: () => config.ParameterCfg[60008].Value }) } },
        KinghtFallPlayerMgr: { KinghtFallPlayerMgr: { getInstance: () => ({ getUserData: () => player }) } },
        KinghtFallEnum: { KinghtFallEnumParameterCfg: { ButtonUnlock: 60008 } },
        UIMgr: { UIMgr: { getInstance: () => ({ openUIWithOwner() { notices++; } }) } }
    };
    const context = {
        exports: {}, require: name => modules[name] || {},
        cc: {
            _decorator: { ccclass: value => value, property: () => () => {} },
            instantiate: prefab => ({ prefab }),
            isValid: node => !!node
        },
        __extends(Type, Base) { Object.setPrototypeOf(Type.prototype, Base.prototype); },
        __decorate(_items, target, key) { if (key === undefined) return target; },
        __spreadArrays: (...items) => [].concat(...items)
    };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/_script/KinghtFallUIHome.js'), 'utf8'), context);
    const home = new context.exports.default();
    home.preShop = {};
    home.ndMain = {};
    home.openUI = () => { notices++; };
    home.setTabEvents = () => {};
    home.showTag = (tab, active) => { tab.isChecked = active; };
    const locks = tabs.map(() => ({ active: null }));
    home.togCon = { toggleItems: tabs.map((tab, index) => ({
        node: { name: tab._name, active: tab._active !== false, getChildByName: () => locks[index] },
        isChecked: false
    })) };
    home.lockList = config.ParameterCfg[60008].Value.split(';').map(row => row.split(',').map(Number));
    return { home, locks, progress(s, w) { stage = s; wave = w; }, notices: () => notices, writes: () => writes, clicks: () => clicks };
}

test('the fifth lobby tab opens the Shop at every progression level', () => {
    const f = fixture();
    for (const [stage, wave] of [[1, 0], [1, 5], [1, 10], [2, 5], [20, 10]]) {
        f.progress(stage, wave);
        assert.equal(f.home.isLock(4), false);
        f.home.lockList.slice(0, 4).forEach(([requiredStage, requiredWave], index) => {
            const expected = requiredStage !== -1 && (stage < requiredStage || stage === requiredStage && wave < requiredWave);
            assert.equal(f.home.isLock(index), expected, 'Preserve progression lock ' + index);
        });
    }
    f.progress(1, 0);
    f.home.initViewTogg();
    assert.equal(f.locks[4].active, false);
    const battle = f.home.tagNode = { active: true };
    f.home.tag1 = f.home.togCon.toggleItems[2];
    f.home.tag = f.home.tag1.node.name;
    const shop = f.home.togCon.toggleItems[4];
    shop.isChecked = true;
    f.home.showView(shop);
    assert.equal(f.home.tagNode.prefab, f.home.preShop);
    assert.equal(f.home.tagNode.parent, f.home.ndMain);
    assert.equal(f.home.tagNode.active, true);
    assert.equal(f.home.tag1, shop);
    assert.equal(battle.active, false);
    assert.equal(f.writes(), 0);
    f.home.preShop = null;
    assert.equal(f.home.isLock(4), true, 'Missing Shop prefab remains safely unavailable');
});

test('the hidden Shop tab leaves the current page selected without sound, notices or progress writes', () => {
    const f = fixture();
    const shop = f.home.togCon.toggleItems[4];
    shop.node.active = false;
    f.home.initViewTogg();
    assert.equal(f.locks[4].active, null);
    assert.equal(f.locks[0].active, true); assert.equal(f.locks[1].active, true);
    assert.equal(f.locks[2].active, false); assert.equal(f.locks[3].active, true);
    const battle = f.home.tagNode = { active: true };
    f.home.tag1 = f.home.togCon.toggleItems[2];
    f.home.tag = f.home.tag1.node.name;
    shop.isChecked = true;
    f.home.showView(shop);
    assert.equal(f.home.tagNode, battle);
    assert.equal(f.home.tag1.isChecked, true);
    assert.equal(f.notices(), 0); assert.equal(f.writes(), 0); assert.equal(f.clicks(), 0);
});

test('the five active lobby tabs span the full footer with equal-width touch targets', () => {
    const activeTabs = tabs.filter(tab => tab._active !== false);
    assert.deepEqual(activeTabs.map(tab => tab._name), ['Toggle1', 'Toggle2', 'Toggle3', 'Toggle4', 'Toggle5']);
    const layout = footer._components.map(({ __id__ }) => prefab[__id__]).find(row => row.__type__ === 'cc.Layout');
    assert.equal(layout._N$layoutType, 1);
    assert.equal(layout._resize, 2);
    const width = footer._contentSize.width / activeTabs.length;
    activeTabs.forEach((tab, index) => {
        assert.equal(tab._contentSize.width, width);
        assert.equal(tab._trs.array[0], (index + .5 - activeTabs.length / 2) * width);
    });
});

test('the shipped lobby references the Shop prefab and every Shop copy key has both supported languages', () => {
    const controller = prefab.find(row => row.preBattle && row.preTreasure);
    assert.equal(controller.preShop.__uuid__, read('assets/KinghtFallPrefabs/home/homectrl/KinghtFallHomeShopCtrl.prefab.meta').uuid);
    const entries = read('assets/resources/localization/catalog.json').entries;
    const source = fs.readFileSync(path.join(root, 'assets/_script/KinghtFallHomeShopCtrl.js'), 'utf8');
    const keys = new Set(Array.from(source.matchAll(/["'](shop\.[\w.-]+)["']/g), match => match[1]).filter(key => !key.endsWith('.')));
    for (const suffix of ['bundles', 'chests', 'relics', 'resources']) keys.add('shop.tab.' + suffix);
    const offers = require('../../assets/_script/ShopCatalog').create({ getTreasureCfg: () => config.TreasureCfg, getGoodsCfgById: id => config.GoodsCfg[id] });
    for (const offer of [offers.dailyDeal, ...offers.bundles, ...offers.chests, ...offers.resources]) keys.add(offer.nameKey);
    for (const key of keys) {
        assert(entries[key], key); assert(entries[key].en, key + ' English'); assert(entries[key].zh, key + ' Chinese');
        assert.deepEqual((entries[key].en.match(/\{\d+\}/g) || []).sort(), (entries[key].zh.match(/\{\d+\}/g) || []).sort(), key + ' parameters');
    }
});
