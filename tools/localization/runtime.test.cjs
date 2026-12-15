'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const storage = new Map();
class Label {
  constructor() { this.node = {name:'Test',_localizationGenerated:false}; this._string=''; }
  get string() { return this._string; }
  set string(value) { this._string=String(value); }
  onEnable() {}
}
class RichText extends Label {}
// Cocos defines the accessor directly on each component prototype.
Object.defineProperty(RichText.prototype,'string',Object.getOwnPropertyDescriptor(Label.prototype,'string'));
class Sprite {}
global.cc = {Label,RichText,Sprite,sys:{localStorage:{getItem:key=>storage.get(key),setItem:(k,v)=>storage.set(k,v)}},
  isValid:object=>!object.destroyed, director:{on(){},getScene(){return null;}},Director:{EVENT_AFTER_SCENE_LAUNCH:'scene'} };
const Manager = require('../../assets/_script/LanguageMgr.js').LanguageMgr;
const manager = new Manager();
const catalog = {defaultLanguage:'en',languages:[{code:'en'},{code:'zh'}],images:{},entries:{
  title:{en:'Wave {0}',zh:'第{0}波'},gem:{en:'Gems',zh:'钻石'},nested:{en:'Get [[loc:gem]]',zh:'获得[[loc:gem]]'},
  missing:{en:'English fallback',zh:''},upgradeA:{en:'Upgrade',zh:'强化'},upgradeB:{en:'Upgrade',zh:'升级'}
},numberFormats:{en:{base:1000,suffixes:['','K','M']},zh:{base:10000,suffixes:['','万','亿']}}};
manager.setCatalog(catalog);
assert.equal(manager.getCurrentLanguage(),'en');
assert.equal(manager.t('title',[5]),'Wave 5');
assert.equal(manager.t('nested'),'Get Gems');
const label=new Label();label.string='[[loc:gem]]';
const formatted=new Label();formatted.string=manager.format(manager.T('title'),[7]);
const wrapped=new RichText();wrapped.string=manager.format('<b>{0}</b>',[manager.T('gem')]);
const numeric=new Label();numeric.string=manager.formatNumber(12000);
manager.setCurrentLanguage('zh');
assert.equal(label.string,'钻石');assert.equal(formatted.string,'第7波');assert.equal(wrapped.string,'<b>钻石</b>');assert.equal(numeric.string,'1.2万');
assert.equal(storage.get('project-cocos.language'),'zh');
assert.equal(manager.T('missing'),'English fallback');
assert.deepEqual(manager.getAudit().missing,['missing:zh']);
assert.equal(manager.setCurrentLanguage('xx'),false);
manager.setCurrentLanguage('en');assert.equal(formatted.string,'Wave 7');assert.equal(numeric.string,'12K');
label.string='User-supplied player name';manager.setCurrentLanguage('zh');assert.equal(label.string,'User-supplied player name');
formatted.destroyed=true;manager.refresh();assert(!manager._labels.has(formatted));
manager.setCatalog(catalog);assert.equal(manager.getCurrentLanguage(),'zh');
assert.equal(manager.format('{0}', ['$&']), '$&');
assert.equal(manager.t('title'), '第{0}波');
manager.setCurrentLanguage('en');
const delayedA=manager.token('upgradeA'), delayedB=manager.token('upgradeB');
const safeFormat=manager.formatToken('[[loc:title]]',[9]);
const first=new Label(),second=new Label(),combined=new Label();
first.string=delayedA;second.string=delayedB;combined.string='<b>'+safeFormat+'</b>';
manager.setCurrentLanguage('zh');
assert.equal(first.string,'强化');assert.equal(second.string,'升级');assert.equal(combined.string,'<b>第9波</b>');
assert.equal(manager.T('[[fmt:%not-valid-json]]'),'[[fmt:%not-valid-json]]');
assert.equal(manager.formatToken('Count: {0}',[10]),'Count: 10');
first.onDestroy();assert(!manager._labels.has(first));
catalog.entries.aligned={en:'Centered English',zh:'中文原对齐'};
catalog.labelStyles={aligned:{en:{horizontalAlign:1,width:300,fontSize:24}}};
manager.setCurrentLanguage('en');
const aligned=new RichText();aligned.fontSize=30;aligned.lineHeight=34;aligned.maxWidth=200;aligned.horizontalAlign=0;aligned.string='[[loc:aligned]]';
assert.equal(aligned.horizontalAlign,1);assert.equal(aligned.maxWidth,300);
manager.setCurrentLanguage('zh');assert.equal(aligned.horizontalAlign,0);assert.equal(aligned.maxWidth,200);assert.equal(aligned.fontSize,30);
manager.setCurrentLanguage('en');assert.equal(aligned.horizontalAlign,1);
const plainAligned=new Label();plainAligned.horizontalAlign=2;plainAligned.node.width=180;plainAligned.node.height=60;plainAligned.node.setContentSize=function(w,h){this.width=w;this.height=h;};plainAligned.string='[[loc:aligned]]';
assert.equal(plainAligned.horizontalAlign,1);manager.setCurrentLanguage('zh');assert.equal(plainAligned.horizontalAlign,2);assert.equal(plainAligned.node.width,180);
console.log('PASS: English default, persistence, validation/fallback, templates, nested rich text, live labels/numbers, user text, destroyed label cleanup.');
console.log('PASS: Label and RichText English alignment overrides restore their original Chinese alignment and dimensions.');


// Exercise the public message path through the actual BaseUI and UITips modules.
const literalFs = require('node:fs'), literalPath = require('node:path'), literalVm = require('node:vm');
const literalSourceRoot = literalPath.resolve(__dirname, '../../assets/_script');
const literalCatalogPath = literalPath.resolve(__dirname, '../../assets/resources/localization/catalog.json');
const literalCatalogBytes = literalFs.readFileSync(literalCatalogPath, 'utf8');
manager._labels.clear();
manager._sprites.clear();
manager.setCatalog(JSON.parse(literalCatalogBytes));
Manager.instance = manager;
cc.Component = function () {};
cc.Enum = value => value;
cc._decorator = { ccclass: value => value, property: () => () => {} };
const literalModules = { LanguageMgr: { LanguageMgr: Manager } };
function loadLiteralUi(name) {
  const context = { exports: {}, cc, console, require: id => literalModules[id] || {},
    __extends: (Child, Parent) => Object.setPrototypeOf(Child.prototype, Parent.prototype),
    __decorate: (decorators, target, key) => key === undefined ? target : undefined };
  literalVm.runInNewContext(literalFs.readFileSync(literalPath.join(literalSourceRoot, name + '.js'), 'utf8'), context, { filename: name + '.js' });
  return literalModules[name] = context.exports;
}
loadLiteralUi('BaseUI');
const LiteralTips = loadLiteralUi('UITips').default;
const literalResults = [];
for (const language of ['en', 'zh']) {
  manager.setCurrentLanguage(language);
  manager._rendered.clear();
  for (const value of ['constructor', 'toString', 'valueOf', 'hasOwnProperty']) {
    assert.equal(Object.prototype.hasOwnProperty.call(manager.catalog.entries, value), false);
    const ui = new LiteralTips();
    ui.tips = new Label();
    Object.assign(ui.tips.node, { width: 200, height: 60, x: 0, y: 0,
      setContentSize(width, height) { this.width = width; this.height = height; },
      setPosition(x, y) { this.x = x; this.y = y; } });
    ui.tipsNode = { opacity: 0, scaleY: 1, setPosition() {} };
    ui.tweenAction = { stop() {}, start() {} };
    ui.init(value);
    ui.start();
    literalResults.push({ language, value, displayed: ui.tips.string });
  }
}
assert.deepEqual(literalResults.filter(row => row.displayed !== row.value), [],
  'Public BaseUI.T → UITips.init/start must preserve literal names absent from the catalog');
manager.setCatalog({ defaultLanguage: 'en', languages: [{ code: 'en' }, { code: 'zh' }], images: {},
  entries: { constructor: { en: 'Own constructor entry', zh: '自有构造词条' } } });
for (const [language, expected] of [['en', 'Own constructor entry'], ['zh', '自有构造词条']]) {
  manager.setCurrentLanguage(language);
  const ui = new LiteralTips();
  ui.init('constructor');
  assert.equal(manager.t(ui.str), expected, 'An explicit own catalog key still translates');
}
assert.equal(literalFs.readFileSync(literalCatalogPath, 'utf8'), literalCatalogBytes);
console.log('PASS: Public literal UI roundtrip in both languages and explicit own constructor catalog entries.');

test('rewarded ad labels keep the action and localized reward inside the existing controls', () => {
  class LayoutNode {
    constructor(name, width = 0, height = 0) {
      Object.assign(this, {name, width, height, anchorX: .5, anchorY: .5, children: [], components: new Map()});
    }
    set parent(node) { this._parent = node; node.children.push(this); }
    get parent() { return this._parent; }
    getChildByName(name) { return this.children.find(child => child.name === name); }
    addComponent(Type) {
      const component = new Type();
      component.node = this;
      this.components.set(Type, component);
      return component;
    }
    getComponent(Type) { return this.components.get(Type); }
    setPosition(x, y) { this.x = x; this.y = y; }
    setContentSize(width, height) { this.width = width; this.height = height; }
  }
  Object.assign(cc, {
    Node: LayoutNode, LabelOutline: class {}, Color: {BLACK: 'black'},
    resources: {load: (_path, _type, done) => done(null, {})}
  });
  Object.assign(Label, {Overflow: {SHRINK: 'shrink'}, HorizontalAlign: {CENTER: 1}, VerticalAlign: {CENTER: 1}});
  manager.setCatalog(JSON.parse(literalCatalogBytes));
  manager.setCurrentLanguage('en');
  const captions = loadLiteralUi('RewardedAdCaption');
  const game = JSON.parse(literalFs.readFileSync(literalPath.resolve(literalSourceRoot, '../KinghtFallPrefabs/game/KinghtFallUIGame.prefab'), 'utf8'));
  const authored = game.find(node => node.__type__ === 'cc.Node' && node._name === 'btnAddCoin');
  const silver = new LayoutNode(authored._name, authored._contentSize.width, authored._contentSize.height);
  silver.anchorX = authored._anchorPoint.x;
  silver.anchorY = authored._anchorPoint.y;
  const icon = new LayoutNode('Video');
  icon.parent = silver;
  const caption = captions.show(silver, 'ui.ad.reward.silver', [4], {hide: ['Video']});
  const label = caption.getComponent(Label);
  assert.equal(label.string, 'Watch ad\n+4 Silver');
  assert.equal(icon.active, false);
  assert.deepEqual([silver.width, silver.height], [authored._contentSize.width, authored._contentSize.height]);
  assert.equal(caption.x, silver.width * (.5 - silver.anchorX));
  assert.equal(caption.y, silver.height * (.5 - silver.anchorY));
  assert(caption.width < silver.width && caption.height < silver.height);
  assert(label.lineHeight * 2 <= caption.height);
  assert.equal(label.overflow, Label.Overflow.SHRINK);
  assert.equal(label.enableWrapText, false);
  const energy = new LayoutNode('Energy', 224, 92);
  const energyLabel = captions.show(energy, 'ui.ad.reward.amount', [15, '[[loc:data.goodscfg.2005.name]]']).getComponent(Label);
  assert.equal(energyLabel.string, 'Watch ad\n+15 Energy');

  const popup = loadLiteralUi('KinghtFallUIVideoTips').default.prototype;
  const button = new LayoutNode('btnGetAll', 224, 92);
  const videoIcon = new LayoutNode('wg_zy_sp', 50, 39);
  videoIcon.parent = button;
  const oldCaption = new LayoutNode('labName', 156, 102.72);
  oldCaption.parent = button;
  oldCaption._prefab = {fileId: '58BdjQPlBB26n5l1vChJl6'};
  const action = oldCaption.addComponent(Label);
  popup.setActionLabel(button, 'ui.ad.watch');
  assert.equal(action.string, 'Watch ad');
  assert.equal(action.overflow, Label.Overflow.SHRINK);
  assert.equal(action.enableWrapText, false);
  assert(oldCaption.width < button.width && oldCaption.height < button.height);
  assert(videoIcon.x + videoIcon.width / 2 < oldCaption.x - oldCaption.width / 2);

  manager.setCurrentLanguage('zh');
  assert.equal(label.string, '观看广告\n+4银币');
  assert.equal(energyLabel.string, '观看广告\n+15体力');
  assert.equal(action.string, '观看广告');
  assert.deepEqual([oldCaption.width, oldCaption.height, oldCaption.x, oldCaption.y], [144, 74, 25, 0]);
  assert.equal(captions.show(silver, 'ui.ad.reward.silver', [4]), caption);
  assert.equal(silver.children.length, 2);
});
