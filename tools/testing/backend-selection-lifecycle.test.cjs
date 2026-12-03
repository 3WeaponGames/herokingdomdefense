'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {setup:gameplaySetup,Node,Vec2,authored}=require('./backend-gameplay-harness.cjs');
const AuthoredSpawnPlan=require('../../assets/_script/AuthoredSpawnPlan');
const setup=(overrides={})=>gameplaySetup({AuthoredSpawnPlan,...overrides});
const source=path.resolve(__dirname,'../../assets/_script');
function load(name,cc,modules){const exports={};function Base(){};
 vm.runInNewContext(fs.readFileSync(path.join(source,name+'.js'),'utf8'),{exports,require:n=>modules[n]||{default:Base},cc,sp:{Skeleton:function(){}},console:{log(){}},
 __extends:(C,B)=>{Object.setPrototypeOf(C,B);C.prototype=Object.create(B.prototype);C.prototype.constructor=C;},__decorate:(_ds,t,k)=>k===undefined?t:undefined,__spreadArrays:(...xs)=>[].concat(...xs)});return exports;
}
function node(){return {active:true,handlers:{},on(type,cb){this.handlers[type]=cb;},setPosition(){},getChildByName(){return node();}};}
function tweens(cc){const pending=[];cc.tween=()=>{let done;const chain={to(){return chain;},set(){return chain;},delay(){return chain;},call(fn){done=fn;return chain;},start(){if(done)pending.push(done);return chain;}};return chain;};return ()=>{while(pending.length)pending.shift()();};}
function perkDialog(immediate=false, businessAdd={}) {
 const placements = require('../../assets/_script/AdPlacements');
 const limits = load('RewardedAdLimits', {}, {AdPlacements: placements});
 const h = setup({RewardedAdLimits: limits, AdPlacements: placements}), cc = h.e.cc, requests = [], chosen = [], scheduled = [];
 Object.assign(h.d, {endless: true, businessAdd});
 cc.Enum=x=>x;cc.Node.EventType={TOUCH_END:'touchend'};cc.instantiate=node;const flush=tweens(cc);
 const mods={...h.e.stubs,SdkMgr:{SdkMgr:{getInstance:()=>({playVideo(_type,yes,no){requests.push({yes,no});if(immediate)yes();}})},AdType:{AdFreeTime:1}},PlayerMgr:{PlayerMgr:{getInstance:()=>({getTrackData:()=>({youmengTrack(){}})})}},KinghtFallPlayerMgr:{KinghtFallPlayerMgr:{getInstance:()=>({getUserData:()=>({getMaxStage:()=>1}),getGuideData:()=>({getGroupId:()=>0})})}},UIMgr:{UIMgr:{getInstance:()=>({closeUI(){}})}},GameTrackDataEvent:{TrackId:{}}};
 mods.BaseUI=load('BaseUI',cc,mods);const B=load('KinghtFallUIBuff',cc,mods).default,b=new B();let refreshed=0;
 Object.assign(b,{node:node(),ndItem:node(),ndParent:node(),btnRefresh:node(),btnGetAll:node(),selInfo:[50001,50002,50003],canOutBuff:[{id:50001},{id:50002},{id:50003}],initData(){},initBtnView(){},onRefreshBuff(){refreshed++;},showItem(){},showAni(){},startGuide(){},callBack:result=>chosen.push(Array.from(result)),scheduleOnce:fn=>scheduled.push(fn),release(){},offEvents(){}});
 b.onOpened();b.start();return {b,requests,chosen,flush,scheduled,game:h.g,data:h.d,refreshed:()=>refreshed};
}
test('Perk take-all and actual round completion each commit once',()=>{
 const p=perkDialog(true);p.b.btnGetAll.handlers.touchend();p.b.btnGetAll.handlers.touchend();p.b.clickItem(0);p.b.btnRefresh.handlers.touchend();p.flush();
 assert.equal(p.requests.length,1);assert.deepEqual(p.chosen,[[50001,50002,50003]]);assert(p.b.isclose);
 const h=setup(),cc=h.e.cc;h.e.stubs.KinghtFallConfig.KinghtFallUIID={UIBuff:1};h.e.stubs.KinghtFallModle.KinghtFallGameStage.End=4;tweens(cc);
 const U=load('KinghtFallUIGame',cc,{...h.e.stubs,BaseUI:{default:function(){}},BattleMusic:require('../../assets/_script/BattleMusic'),AudioMgr:{AudioMgr:{getInstance:()=>({playMusic(){}})}}}).default,u=new U();let callback,buffs=0;
 Object.assign(h.d,{levelCfg:authored.LevelCfg[0],round:1,coin:0,addTime:{},getGameBuff:()=>null,upMap(){},addGameBuff(){buffs++;}});
 Object.assign(h.g,{endRoundGame:()=>h.d.loadMonster(),saveGame(){},ctrPlay:{endRoundGame(){},ctrPlayAni:{setLevelUp(){}}}});
 Object.assign(u,{btnBuildInfo:{},ctrGame:h.g,ctrUI:{},scheduleOnce:fn=>fn(),onPauseGame(){},openBattleDialog(_dialog,_id,_ready,done){callback=done;},initView(){},initBtnView(){}});
 u.endRoundGame();callback([50001]);callback([50001]);assert.equal(h.d.round,2);assert.equal(buffs,1);assert.equal(h.d.coin,authored.LevelCfg[0].WaveCfg[1].StartSliver);
 assert(h.d.authoredTimeline instanceof AuthoredSpawnPlan.Timeline);
});
test('Pending perk ads block competing choice; failure releases choice and duplicates are ignored',()=>{
 const p=perkDialog();p.b.btnGetAll.handlers.touchend();p.b.clickItem(0);p.b.btnRefresh.handlers.touchend();assert.equal(p.requests.length,1);
 p.requests[0].no();p.requests[0].yes();p.b.clickItem(1);p.b.btnGetAll.handlers.touchend();p.b.selInfo[1]=99999;p.flush();
 assert.deepEqual(p.chosen,[[50002]]);assert.equal(p.requests.length,1);
});
test('Refresh callbacks and selection tweens cannot act after close or reopen',()=>{
 for(const reopen of [false,true]){
  const p=perkDialog();p.b.btnRefresh.handlers.touchend();const before=p.refreshed();p.b.closeUI();if(reopen)p.b.onOpened();p.requests[0].yes();assert.equal(p.refreshed(),before);assert.equal(p.chosen.length,0);
  if(reopen){p.b.clickItem(0);p.b.closeUI();p.b.onOpened();p.flush();assert.equal(p.chosen.length,0);}
 }
 const p=perkDialog();p.b.btnRefresh.handlers.touchend();p.requests[0].yes();p.requests[0].yes();assert.equal(p.refreshed(),2);p.b.clickItem(2);p.flush();assert.deepEqual(p.chosen,[[50003]]);
});
test('two successful rerolls exhaust just the current wave', () => {
 const p = perkDialog(), press = p.b.btnRefresh.handlers.touchend;
 p.data.coin = 9;
 press();
 p.requests[0].no();
 for (let index = 1; index <= 2; index++) {
  press();
  p.requests[index].yes();
  p.requests[index].yes();
 }
 press();
 assert.equal(p.requests.length, 3, 'A third reroll cannot open an ad');
 assert.equal(p.refreshed(), 3, 'The initial draw and both earned rerolls update the offers');
 assert.equal(p.data.businessAdd['battle.buff.refresh'], 2);
 p.data.round++;
 press();
 p.requests[3].yes();
 assert.equal(p.refreshed(), 4);
 assert.equal(p.data.businessAdd['battle.buff.refresh'], 1);
 assert.equal(p.data.businessAdd['battle.buff.refresh.wave'], 2);
 p.b.clickItem(0);
 p.flush();
 assert.deepEqual(p.chosen, [[50001]]);
});

test('Collect All is limited to five applied grants across wave dialogs', () => {
 const businessAdd = {};
 const retired = perkDialog(true, businessAdd);
 retired.b.btnGetAll.handlers.touchend();
 retired.game._combatEpoch++;
 retired.flush();
 assert.equal(businessAdd['battle.buff.takeAll'], undefined);
 assert.deepEqual(retired.chosen, []);

 for (let round = 1; round <= 6; round++) {
  const p = perkDialog(true, businessAdd);
  p.data.round = round;
  p.b.btnGetAll.handlers.touchend();
  if (round <= 5) {
   assert.equal(p.requests.length, 1);
   assert.equal(businessAdd['battle.buff.takeAll'] || 0, round - 1, 'A watched ad counts when the perks apply');
   p.flush();
   assert.deepEqual(p.chosen, [[50001, 50002, 50003]]);
   assert.equal(businessAdd['battle.buff.takeAll'], round);
  } else {
   assert.equal(p.requests.length, 0);
   p.b.clickItem(1);
   p.flush();
   assert.deepEqual(p.chosen, [[50002]], 'Single-perk selection is still available');
  }
 }
});

test('an exhausted reroll offers one extra draw for 10 Silver in that wave', () => {
 const p = perkDialog(true);
 p.data.coin = 25;
 const press = p.b.btnRefresh.handlers.touchend;
 press();
 press();
 assert.equal(p.requests.length, 2);
 assert.equal(p.data.coin, 25);
 assert.equal(p.game.perkSilverCost('battle.buff.refresh'), 10);
 press();
 press();
 assert.equal(p.requests.length, 2);
 assert.equal(p.refreshed(), 4);
 assert.equal(p.data.coin, 15);
 assert.equal(p.game.perkSilverCost('battle.buff.refresh'), 0);

 p.data.round++;
 press();
 assert.equal(p.requests.length, 3);
 assert.equal(p.data.coin, 15);
});

test('Collect All charges 30 Silver after its ad allowance when the selection commits', () => {
 const businessAdd = {'battle.buff.takeAll': 5};
 const abandoned = perkDialog(true, businessAdd);
 abandoned.data.coin = 60;
 abandoned.b.btnGetAll.handlers.touchend();
 assert.equal(abandoned.data.coin, 60);
 abandoned.game._combatEpoch++;
 abandoned.flush();
 assert.equal(abandoned.data.coin, 60);
 assert.deepEqual(abandoned.chosen, []);

 let balance = 60;
 for (let index = 0; index < 3; index++) {
  const p = perkDialog(true, businessAdd);
  p.data.coin = balance;
  p.b.btnGetAll.handlers.touchend();
  p.b.btnGetAll.handlers.touchend();
  p.flush();
  assert.equal(p.requests.length, 0);
  if (balance >= 30) {
   assert.deepEqual(p.chosen, [[50001, 50002, 50003]]);
   balance -= 30;
  } else {
   assert.deepEqual(p.chosen, []);
   p.b.clickItem(0);
   p.flush();
   assert.deepEqual(p.chosen, [[50001]]);
  }
  assert.equal(p.data.coin, balance);
 }
 assert.equal(businessAdd['battle.buff.takeAll'], 5);
});

test('Empty authored perk pool completes once and honors close ownership',()=>{
 const p=perkDialog();p.b.canOutBuff=[];p.b.start();const finish=p.scheduled.at(-1);finish();finish();assert.deepEqual(p.chosen,[[]]);
 const q=perkDialog();q.b.canOutBuff=[];q.b.start();q.b.closeUI();q.scheduled[0]();assert.equal(q.chosen.length,0);
});
test('repeatable offers accept Collect All without spending a reroll on the same three perks', () => {
 const p=perkDialog(true,{'battle.buff.takeAll':5});
 p.b._repeatablePerkPool=true;
 p.b.selInfo=[50069,50070,50071];
 p.data.coin=30;
 p.b.btnRefresh.handlers.touchend();
 assert.equal(p.requests.length,0);
 assert.equal(p.data.coin,30);
 p.b.btnGetAll.handlers.touchend();
 p.flush();
 assert.deepEqual(p.chosen,[[50069,50070,50071]]);
 assert.equal(p.data.coin,0);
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
