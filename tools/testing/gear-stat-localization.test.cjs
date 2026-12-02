'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), test = require('node:test'), vm = require('node:vm');
const root = path.resolve(__dirname, '../..');

test('offhands reuse bold Gear values and the green comparison arrow for single and dual stats',()=>{
 const Stats=require('../../assets/_script/HeroEquipmentStats'),Weapons=require('../../assets/_script/HeroWeapons'),config=require('../../assets/KinghtFallConfig/GameJsonCfg.json');
 class Label{}Label.Overflow={SHRINK:1};
 class Node{
  constructor(name){this.name=name;this.active=true;this.children=[];this.width=this.height=0;}
  setParent(parent){this.parent=parent;parent.children.push(this);}getChildByName(name){return this.children.find(c=>c.name===name);}
  getComponent(){return this.label;}
  setContentSize(w,h){this.width=w;this.height=h;}setPosition(x,y){this.x=x;this.y=y;}setScale(scale){this.scale=scale;}
 }
 const instantiate=source=>Object.assign(new Node(source.name),{color:source.color,frame:source.frame,label:Object.assign(new Label(),source.label)});
 const source=fs.readFileSync(path.join(root,'assets/_script/KinghtFallHomePersonCtrl.js'),'utf8'),begin=source.indexOf('  _ctor.prototype.renderWeaponUpgrade = function '),end=source.indexOf('\n  };',begin);
 let style='bruiser',level=1;
 const user={getHeroWeapon:()=>({id:style}),getPersonLevel:()=>level};
 const method=vm.runInNewContext('('+source.slice(source.indexOf('function ',begin),end+4)+')',{cc:{Node,Label,instantiate},require:()=>Stats,$z1KinghtFallDataMgr:{KinghtFallDataMgr:{getInstance:()=>({data:config})}},$z1KinghtFallPlayerMgr:{KinghtFallPlayerMgr:{getInstance:()=>({getUserData:()=>user})}}});
 const layout = new Node('ndLay');
 for (const name of ['labStat', 'labNum1', 'ndArr', 'labNum2']) {
   const node = new Node(name);
   node.setParent(layout);
   node.setContentSize(220, 64);
   node.label = new Label();
 }
 const arrow = layout.getChildByName('ndArr').frame = {id: 'standard-green-arrow'};
 const green = layout.getChildByName('labNum2').color = {r: 50, g: 191, b: 0};
 const row = {type: 3, cfg: config.EquipCfg.find(gear => gear.id === 3), ndInfo: {getChildByName: () => layout}};
 const cap = row.cfg.levelInfo.length;
 for (const item of Weapons.styles) {
   style = item.id;
   for (level of [1, 2, cap]) {
     method.call({}, row);
     const fields = Stats.fields(config, 3, level, style), holder = layout.getChildByName('Secondary bonuses');
     const compact = fields.length > 1;
     assert.equal(!!(holder && holder.active), compact);
     const groups = compact ? holder.children : [layout];
     assert.equal(groups.length, fields.length);
     fields.forEach((field, index) => {
       const group = groups[index], caption = group.getChildByName('labStat'), value = group.getChildByName('labNum1');
       const next = group.getChildByName('labNum2'), pointer = group.getChildByName('ndArr');
       assert(caption.width > 0 && value.width > 0 && next.width > 0);
       assert(caption.label.enableBold && value.label.enableBold);
       assert.equal(caption.label.string, field.label);
       assert.equal(value.label.string, Stats.formatted(field));
       assert.equal(pointer.frame, arrow);
       assert.equal(next.color, green);
       assert.equal(pointer.active, level < cap);
       assert.equal(next.active, level < cap);
       if (next.active) {
         assert(next.label.enableBold);
         assert.equal(next.label.string, Stats.formatted(Stats.fields(config, 3, level + 1, style)[index]));
       }
     });
   }
 }
});

test('main weapon damage caption replaces the old range binding and follows language changes without altering upgrade values', () => {
  const cc = {isValid: value => !!value, Label: class Label {}};
  const languageContext = {exports: {}, cc, CC_EDITOR: true};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/_script/LanguageMgr.js'), 'utf8'), languageContext);
  const LanguageMgr = languageContext.exports.LanguageMgr, language = LanguageMgr.getInstance();
  const catalog = require('../../assets/resources/localization/catalog.json');
  language.setCatalog({defaultLanguage: 'en', languages: catalog.languages, entries: catalog.entries});
  const labels = {};
  for (const name of ['labStat', 'labNum1', 'labNum2']) {
    const label = labels[name] = new cc.Label();
    label.node = {name, getComponent: () => null};
  }
  language.bindLabel(labels.labStat, 'gear.stat.range');
  const source = fs.readFileSync(path.join(root, 'assets/_script/KinghtFallHomePersonCtrl.js'), 'utf8');
  const begin = source.indexOf('  _ctor.prototype.renderWeaponUpgrade = function '), end = source.indexOf('\n  };', begin);
  const method = vm.runInNewContext('(' + source.slice(source.indexOf('function ', begin), end + 4) + ')', {
    cc, require: name => name === 'LanguageMgr' ? {LanguageMgr} : {enabled: () => true, fields: (_config, _type, level) => [level * 2], formatted: String},
    $z1KinghtFallDataMgr: {KinghtFallDataMgr: {getInstance: () => ({data: {}})}},
    $z1KinghtFallPlayerMgr: {KinghtFallPlayerMgr: {getInstance: () => ({getUserData: () => ({getHeroWeapon: () => ({id: 'fighter'}), getPersonLevel: () => 2})})}}
  });
  const row = {type: 4, cfg: {levelInfo: [1, 2, 3]}, ndInfo: {getChildByName: () => ({getChildByName: name => ({getComponent: () => labels[name]})})}};
  method.call({}, row);
  assert.equal(labels.labStat.string, 'Attack Damage');
  assert.equal(labels.labNum1.string, '4'); assert.equal(labels.labNum2.string, '6');
  assert.equal(language.setCurrentLanguage('zh'), true);
  assert.equal(labels.labStat.string, '攻击伤害', 'The original range binding cannot return on a language change');
  assert.equal(labels.labNum1.string, '4'); assert.equal(labels.labNum2.string, '6');
});
