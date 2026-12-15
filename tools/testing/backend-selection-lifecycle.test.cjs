'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {setup:gameplaySetup,Node,Vec2,authored}=require('./backend-gameplay-harness.cjs');
const AuthoredSpawnPlan=require('../../assets/_script/AuthoredSpawnPlan');
const setup=(overrides={})=>gameplaySetup({AuthoredSpawnPlan,...overrides});
const source=path.resolve(__dirname,'../../assets/_script');
function load(name,cc,modules,globals={}){const exports={};function Base(){};
 vm.runInNewContext(fs.readFileSync(path.join(source,name+'.js'),'utf8'),{exports,require:n=>modules[n]||{default:Base},cc,sp:{Skeleton:function(){}},console:{log(){}},...globals,
 __extends:(C,B)=>{Object.setPrototypeOf(C,B);C.prototype=Object.create(B.prototype);C.prototype.constructor=C;},__decorate:(_ds,t,k)=>k===undefined?t:undefined,__spreadArrays:(...xs)=>[].concat(...xs)});return exports;
}
function node(){return {active:true,handlers:{},on(type,cb){this.handlers[type]=cb;},setPosition(){},getChildByName(){return node();}};}
function tweens(cc){const pending=[];cc.tween=()=>{let done;const chain={to(){return chain;},set(){return chain;},delay(){return chain;},call(fn){done=fn;return chain;},start(){if(done)pending.push(done);return chain;}};return chain;};return ()=>{while(pending.length)pending.shift()();};}
const catalog = require('../../assets/resources/localization/catalog.json').entries;
function perkDialog({silver=20, round=1, language='en', businessAdd={}, pool=[50001, 50002, 50003, 50004], qualities={}} = {}) {
 const h = setup(), cc = h.e.cc, chosen = [], scheduled = [];
 Object.assign(h.d, {endless: true, businessAdd, coin: silver, round});
 cc.Enum = value => value;
 cc.Node = class extends Node {
  constructor(...args) { super(...args); this.handlers = {}; }
  on(type, callback) { this.handlers[type] = callback; }
  setContentSize(width, height) { Object.assign(this, {width, height}); }
  getComponent(type) { return type === 'PaddedTextBackground' ? this.fitter : super.getComponent(type); }
 };
 cc.Node.EventType = {TOUCH_END: 'touchend'};
 cc.Button = class { constructor() { this.interactable = true; } };
 cc.Label = class {};
 Object.assign(cc.Label, {Overflow: {SHRINK: 'shrink'}, HorizontalAlign: {CENTER: 1}, VerticalAlign: {CENTER: 1}});
 cc.LabelOutline = class {};
 cc.Color = class { fromHEX(color) { return color; } };
 cc.Color.BLACK = 'black';
 cc.instantiate = node;
 const flush = tweens(cc);
 const translate = (key, args = []) => catalog[key][language].replace(/\{(\d+)\}/g, (_match, index) => args[index]);
 const mods = {...h.e.stubs,
  Utils: {Utils: {weight_rand: entries => entries[0]}},
  KinghtFallTextConfig: {KinghtFallTextConfig: {GameBuff03: 'script.kinghtfalltextconfig.gamebuff03.37'}},
  SdkMgr: {SdkMgr: {getInstance: () => assert.fail('Perk choices must not start an ad')}},
  LanguageMgr: {LanguageMgr: {getInstance: () => ({t: translate, token: translate, bindLabel(label, key, args) {
   label.string = translate(key, args);
  }})}},
  UIMgr: {UIMgr: {getInstance: () => ({closeUI(){}})}}
 };
 mods.BaseUI = load('BaseUI', cc, mods);
 const math = Object.assign(Object.create(Math), {random: () => .5});
 const Buff = load('KinghtFallUIBuff', cc, mods, {Math: math}).default, dialog = new Buff();
 let refreshed = 0;
 function button(name, captionKey) {
  const control = new cc.Node(name);
  control.fitter = {enabled: true};
  control.addComponent(cc.Button);
  const caption = new cc.Node('labName', control);
  caption.scaleX = caption.scaleY = .5;
  caption.addComponent(cc.Label).string = translate(captionKey);
  new cc.Node('wg_zy_sp', control);
  new cc.Node('labQue', new cc.Node('layout1', control)).addComponent(cc.Label);
  return control;
 }
 Object.assign(dialog, {node: node(), ndItem: node(), ndParent: node(),
  btnRefresh: button('btnRefresh', 'ui.layout.kinghtfalluibuff.51'), btnGetAll: button('btnGetAll', 'ui.layout.kinghtfalluibuff.81'),
  canOutBuff: pool.map(id => ({id, qua: qualities[id] ?? 3, weight: 1})), _endless: true, initData(){},
  _layoutRerollGuarantee(){}, onRefreshBuff(){ Buff.prototype.onRefreshBuff.call(this); refreshed++; }, showItem(){}, showAni(){}, startGuide(){},
  callBack: result => chosen.push(Array.from(result)), scheduleOnce: fn => scheduled.push(fn), release(){}, offEvents(){}});
 dialog.onOpened();
 dialog.start();
 return {...h, b: dialog, chosen, flush, scheduled, refreshed: () => refreshed,
  text: (button, name) => button.getChildByName(name).getComponent(cc.Label).string,
  control: button => button.getComponent(cc.Button)};
}

test('Claim All spends 5 Silver and saves the three applied perks with one wave completion', () => {
 const p = perkDialog({silver: 5}), cc = p.e.cc, snapshots = [];
 p.e.stubs.KinghtFallConfig.KinghtFallUIID = {UIBuff: 1};
 p.e.stubs.KinghtFallModle.KinghtFallGameStage.End = 4;
 const UI = load('KinghtFallUIGame', cc, {...p.e.stubs, BaseUI: {default: function (){}},
  BattleMusic: require('../../assets/_script/BattleMusic'), AudioMgr: {AudioMgr: {getInstance: () => ({playMusic(){}})}}}).default;
 const ui = new UI();
 p.e.stubs.KinghtFallUIGame.default.instance = ui;
 Object.assign(p.d, {endless: false, levelCfg: authored.LevelCfg[0], getGameBuff: () => null, upMap(){},
  addGameBuff(id) { this.buffList.push({id}); }});
 Object.assign(p.g, {endRoundGame: () => p.d.loadMonster(),
  saveGame() { snapshots.push({round: p.d.round, silver: p.d.coin, perks: p.d.buffList.map(perk => perk.id)}); },
  ctrPlay: {endRoundGame(){}, ctrPlayAni: {setLevelUp(){}}}});
 Object.assign(ui, {btnBuildInfo: {}, ctrGame: p.g, ctrUI: {}, scheduleOnce: fn => fn(), onPauseGame(){},
  openBattleDialog(_dialog, _id, _ready, completed) {
   p.b.callBack = perks => { completed(perks); completed(perks); };
  }, initView(){}, initBtnView(){}});
 ui.endRoundGame();
 p.b.btnGetAll.handlers.touchend();
 p.b.btnGetAll.handlers.touchend();
 p.b.clickItem(0);
 p.b.btnRefresh.handlers.touchend();
 assert.equal(p.d.coin, 5, 'Apply the charge when the selection commits');
 p.flush();
 assert.equal(p.b.isclose, true);
 assert.equal(p.d.coin, authored.LevelCfg[0].WaveCfg[1].StartSliver);
 assert.deepEqual(snapshots, [{round: 2, silver: p.d.coin, perks: [50001, 50002, 50003]}]);
 assert(p.d.authoredTimeline instanceof AuthoredSpawnPlan.Timeline);
});

test('Refresh costs 2 Silver per use and stops after three refreshes of the current wave', () => {
 const p = perkDialog({silver: 12}), button = p.b.btnRefresh, claimAll = p.b.btnGetAll;
 for (const [action, caption, price] of [[button, 'Refresh', '2 Silver'], [claimAll, 'Claim All', '5 Silver']]) {
  assert.deepEqual([action.width, action.height], [224, 92]);
  assert.equal(action.fitter.enabled, false);
  assert.equal(p.text(action, 'labName'), caption);
  assert.equal(p.text(action, 'SilverPrice'), price);
  assert.equal(action.getChildByName('wg_zy_sp').active, false);
 }
 assert.equal(p.text(button, 'RefreshesLeft'), '3 attempts left');
 const counts = ['2 attempts left', '1 attempt left', '0 attempts left'];
 for (let used = 1; used <= 3; used++) {
  button.handlers.touchend();
  assert.equal(p.d.coin, 12 - used * 2);
  assert.equal(p.refreshed(), 1 + used);
  assert.equal(p.text(button, 'RefreshesLeft'), counts[used - 1]);
 }
 assert.equal(p.control(button).enableAutoGrayEffect, true);
 assert.equal(p.control(button).interactable, false);
 assert.equal(p.control(claimAll).interactable, true);
 button.handlers.touchend();
 assert.equal(p.d.coin, 6);
 assert.equal(p.refreshed(), 4);
 p.d.round++;
 p.b.initBtnView();
 assert.equal(p.control(button).interactable, true);
 assert.equal(p.text(button, 'RefreshesLeft'), '3 attempts left');
 button.handlers.touchend();
 assert.equal(p.d.coin, 4);
 assert.equal(p.refreshed(), 5);
});

test('unaffordable choices display their prices while a single perk stays free', () => {
 const p = perkDialog({silver: 1, language: 'zh'});
 assert.equal(p.text(p.b.btnRefresh, 'SilverPrice'), '2银币');
 assert.equal(p.text(p.b.btnRefresh, 'RefreshesLeft'), '剩余3次刷新');
 assert.equal(p.text(p.b.btnGetAll, 'SilverPrice'), '5银币');
 for (const button of [p.b.btnRefresh, p.b.btnGetAll]) {
  assert.equal(p.control(button).enableAutoGrayEffect, true);
  assert.equal(p.control(button).interactable, false);
 }
 p.b.btnRefresh.handlers.touchend();
 p.b.btnGetAll.handlers.touchend();
 p.flush();
 assert.equal(p.refreshed(), 1);
 assert.deepEqual(p.chosen, []);
 p.b.clickItem(1);
 p.flush();
 assert.deepEqual(p.chosen, [[50002]]);
 assert.equal(p.d.coin, 1);
});

test('the third paid refresh guarantees one Epic or Legendary offer', () => {
 for (const quality of [3, 4]) {
  const p = perkDialog({silver: 11, qualities: {50001: 1, 50002: 1, 50003: 2, 50004: quality}});
  const button = p.b.btnRefresh, normal = [50001, 50002, 50003];
  assert.equal(p.text(button, 'GuaranteeTiming'), 'after 3 attempts');
  assert.equal(button.getChildByName('GuaranteeTiming').active, true);
  assert.deepEqual(Array.from(p.b.selInfo), normal);
  const countdown = ['after 2 attempts', 'after 1 attempt'];
  for (let used = 1; used <= 2; used++) {
   button.handlers.touchend();
   assert.deepEqual(Array.from(p.b.selInfo), normal);
   assert.equal(p.g.perkRefreshesUntilGuarantee(), 3 - used);
   assert.equal(p.text(button, 'GuaranteeTiming'), countdown[used - 1]);
  }
  button.handlers.touchend();
  assert.deepEqual(Array.from(p.b.selInfo), [50004, 50001, 50002]);
  assert.equal(p.g.perkRefreshesUntilGuarantee(), 0);
  assert.equal(p.text(button, 'GuaranteeTiming'), 'guaranteed this roll');
  assert.equal(p.d.coin, 5);
  assert.equal(p.control(button).interactable, false);
  assert.equal(p.control(p.b.btnGetAll).interactable, true);

  p.d.round++;
  p.b.onRefreshBuff();
  p.b.initBtnView();
  assert.deepEqual(Array.from(p.b.selInfo), normal);
  assert.equal(p.g.perkRefreshesUntilGuarantee(), 3);
  assert.equal(p.text(button, 'GuaranteeTiming'), 'after 3 attempts');
 }
});

test('the guarantee counts committed Silver refreshes for the same wave after a resume', () => {
 const round = 2, key = 'battle.buff.refresh.silver';
 const qualities = {50001: 1, 50002: 1, 50003: 1, 50004: 3};
 const businessAdd = {[key]: 2, [key + '.wave']: round};
 const p = perkDialog({silver: 2, round, businessAdd, qualities});
 const normal = [50001, 50002, 50003];
 assert.deepEqual(Array.from(p.b.selInfo), normal);
 const saveGame = p.g.saveGame;
 p.g.saveGame = () => false;
 p.b.btnRefresh.handlers.touchend();
 assert.deepEqual(Array.from(p.b.selInfo), normal);
 assert.equal(p.g.perkRefreshesUntilGuarantee(), 1);
 assert.equal(p.text(p.b.btnRefresh, 'GuaranteeTiming'), 'after 1 attempt');
 assert.equal(p.d.coin, 2);
 p.g.saveGame = saveGame;
 p.b.btnRefresh.handlers.touchend();
 assert.ok(p.b.selInfo.includes(50004));
 assert.equal(p.d.coin, 0);
 const resumed = perkDialog({silver: 0, round, businessAdd: {...businessAdd}, qualities});
 assert.ok(resumed.b.selInfo.includes(50004));
 assert.equal(resumed.g.perkRefreshesUntilGuarantee(), 0);
 assert.equal(resumed.control(resumed.b.btnRefresh).interactable, false);
});

test('legacy uses and pools without an eligible Epic+ offer suppress the guarantee hint', () => {
 const legacy = {'battle.buff.refresh': 2, 'battle.buff.refresh.wave': 1};
 const normal = [50001, 50002, 50003];
 for (const p of [
  perkDialog({silver: 2, businessAdd: legacy, qualities: {50001: 1, 50002: 1, 50003: 2, 50004: 4}}),
  perkDialog({silver: 6, qualities: {50001: 1, 50002: 1, 50003: 2, 50004: 2}})
 ]) {
  const button = p.b.btnRefresh;
  assert.equal(button.getChildByName('GuaranteeTiming').active, false);
  for (let count = p.g.perkRefreshesRemaining(); count > 0; count--) button.handlers.touchend();
  assert.deepEqual(Array.from(p.b.selInfo), normal);
  assert.equal(p.d.coin, 0);
  assert.equal(p.g.perkRefreshesRemaining(), 0);
 }
 assert.equal(legacy['battle.buff.refresh.silver'], 1);
});

test('Claim All is available each wave even after the former stage ad allowance was used', () => {
 const businessAdd = {'battle.buff.takeAll': 5};
 for (let round = 1; round <= 6; round++) {
  const p = perkDialog({silver: 5, round, businessAdd});
  assert.equal(p.control(p.b.btnGetAll).interactable, true);
  p.b.btnGetAll.handlers.touchend();
  p.flush();
  assert.deepEqual(p.chosen, [[50001, 50002, 50003]]);
  assert.equal(p.d.coin, 0);
 }
 assert.deepEqual(businessAdd, {'battle.buff.takeAll': 5});
});

test('a retired Claim All selection cannot spend Silver or apply perks', () => {
 for (const retire of [p => p.b.closeUI(), p => { p.b.closeUI(); p.b.onOpened(); }, p => { p.g._combatEpoch++; }, p => { p.d.round++; }]) {
  const p = perkDialog({silver: 5});
  p.b.btnGetAll.handlers.touchend();
  retire(p);
  p.flush();
  assert.deepEqual(p.chosen, []);
  assert.equal(p.d.coin, 5);
 }
});

test('a failed or stale refresh leaves the offer intact and a payment callback can commit once', () => {
 const p = perkDialog({silver: 6}), saveGame = p.g.saveGame;
 p.g.saveGame = () => false;
 p.b.btnRefresh.handlers.touchend();
 assert.equal(p.d.coin, 6);
 assert.equal(p.refreshed(), 1);
 assert.equal(p.g.perkRefreshesRemaining(), 3);
 p.g.saveGame = saveGame;
 let commit;
 p.b.requestPerkChoice('refresh', next => { commit = next; });
 assert.equal(commit(), true);
 assert.equal(commit(), false);
 assert.equal(p.d.coin, 4);
 p.b.requestPerkChoice('refresh', next => { commit = next; });
 p.b.closeUI();
 p.b.onOpened();
 assert.equal(commit(), false);
 assert.equal(p.d.coin, 4);
});

test('a balance change before Claim All commits releases the selection without awarding perks', () => {
 const p = perkDialog({silver: 5});
 p.b.btnGetAll.handlers.touchend();
 p.d.coin = 4;
 p.flush();
 assert.deepEqual(p.chosen, []);
 assert.equal(p.d.coin, 4);
 p.b.clickItem(0);
 p.flush();
 assert.deepEqual(p.chosen, [[50001]]);
 assert.equal(p.d.coin, 4);
});

test('Empty authored perk pool completes once and honors close ownership', () => {
 const p = perkDialog({pool: []}), finish = p.scheduled[0];
 finish(); finish();
 assert.deepEqual(p.chosen, [[]]);
 const q = perkDialog({pool: []});
 q.b.closeUI(); q.scheduled[0]();
 assert.deepEqual(q.chosen, []);
});

test('fixed offers omit Refresh and Claim All applies every offered perk when useful', () => {
 for (const pool of [[50001], [50001,50002], [50069,50070,50071]]) {
  const p = perkDialog({silver: 5, pool});
  assert.equal(p.b.btnRefresh.active, false);
  assert.equal(p.b.btnGetAll.active, pool.length > 1);
  p.b.btnRefresh.handlers.touchend();
  assert.equal(p.d.coin, 5);
  p.b.btnGetAll.handlers.touchend();
  p.flush();
  assert.deepEqual(p.chosen, pool.length > 1 ? [pool] : []);
  assert.equal(p.d.coin, pool.length > 1 ? 0 : 5);
 }
});
test('Barracks first start hides the old offer and restores only the authored roster',()=>{
 const h=setup();function Base(){};Base.prototype.start=function(){};Base.prototype.setSave=function(save){this.index=save.level;};Base.prototype.reset=function(){};
 h.e.stubs.KinghtFallBuildBase={default:Base};h.e.stubs.Utils={Utils:{randomRang:()=>100}};const B=h.load('KinghtFallBuildBarracks').default,b=new B();
 Object.assign(b,{ID:7,node:new Node(),ndPro:{},ndVideoSoldier:{active:true},buildInfo:{cfg:{Data:[10,90001,8]}},getPos:()=>new Vec2()});
 const removed=[];h.d.delSoldier=unit=>removed.push(unit);h.g.addSoldier=(id,done)=>done({cfg:{ID:id},node:new Node(),setParent(){},setNew(){},initBuffData(){},isDead:()=>false});
 b.setSave({point:7,level:4,data:3});b.initSoldier();assert.equal(b.enemyList.filter(Boolean).length,10);b.start();b.initSoldier();assert.equal(b.getSave().data,0);assert.equal(b.enemyList.filter(Boolean).length,10);assert.equal(removed.length,0);assert.equal(b.ndVideoSoldier.active,false);
 b.initBuffData=()=>{};b.reset(true);assert.equal(b.enemyList.length,0);assert.equal(b.ndVideoSoldier.active,false);
});
test('Rapid Reinforcements halves the existing Barracks troop replacement interval', () => {
 const h = setup(), B = h.load('KinghtFallBuildBarracks').default, barracks = new B();
 const progress = {};
 barracks.buildInfo = {cfg: {Data: [1,90001,8]}, initBuffData() {}};
 barracks.time.Reborn = 0;
 barracks.ndPro = {getChildByName: () => ({getComponent: () => progress})};
 barracks.getIsWork = () => true;
 barracks._rosterRetryTime = 30;
 barracks.startRoundGame();
 assert.equal(barracks.time.RebornMax, 8);
 h.d.addGameBuff(50068);
 barracks.startRoundGame();
 assert.equal(barracks.time.RebornMax, 4);

 const casualty = {};
 let revived = 0;
 barracks.enemyList = [casualty];
 barracks._placeSoldier = unit => {
  assert.equal(unit, casualty);
  barracks.waitEnemy = [];
  revived++;
  return true;
 };
 barracks.addDie(casualty);
 barracks.doTime(3);
 assert.equal(revived, 0);
 barracks.doTime(1);
 assert.equal(revived, 1);
 barracks.buildInfo.cfg = null;
 assert.doesNotThrow(() => barracks.startRoundGame());
});

test('Wall Defense pause ignores lottery, results, and unrelated pause owners',()=>{
 const h=setup();let state='Pause',opens=0;const game={_cardCtrl:{},_resourceGeneration:1};
 const C=load('GAD_UIGameView',h.e.cc,{...h.e.stubs,GAD_UIGame:{default:{script:game}},GAD_Configs:{emGADGameState:{Game:'Game',Pause:'Pause'}},GAD_PlayerMgr:{default:{getInstance:()=>({getState:()=>state,setState:s=>state=s})}},UIMgr:{UIMgr:{getInstance:()=>({openUIWithOwner(){opens++;}})}}}).default,u=new C();
 for(const other of ['Pause','Lottery','Over']){state=other;u.webPause();assert.equal(state,other);}
 assert.equal(opens,0);
});
