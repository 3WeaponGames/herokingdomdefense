'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {method,read,node,sdkAvailable,fixture:rewardFixture}=require('./global-ad-fixture.cjs');
const noop=()=>{},one=x=>({getInstance:()=>x});
function fixture(kind,options={}){
 const pending=[],operations=[],holder={default:{}},cc={isValid:v=>!!v&&!v.destroyed,Node:{EventType:{TOUCH_END:'touch'}},Label:'label',Button:'button',v2:(x=0,y=0)=>({x,y}),v3:(x,y,z)=>({x,y,z}),Vec2:{random:noop},instantiate(){operations.push('coin');return{setParent:noop,destroy:noop};},tween(){const t={set:()=>t,by:()=>t,to:()=>t,call:()=>t,start:noop};return t;}};
 const game={node:node('game'),_combatEpoch:1,gameStatus:0,saves:0,gameData:{coin:10,businessAdd:{},endless:!!options.endless},ctrPlay:{node:node('hero'),onReborn(){operations.push('revive');this.node._combatGeneration++;}},setAudioPaused:noop,onPauseGame:noop,onResumeGame:noop,saveGame(){this.saves++;}};
 const ui={node:node('ui'),_resourceGeneration:1,ctrGame:game,ctrUI:{node:node('controls'),setMoveFunc:noop},moveFun:noop,rallyCommand:noop,followCommand:noop,openPause:noop,scheduleOnce:noop,_stopTestMovement:noop,sendEvent:noop,refreshSilverAd:noop,initView(){operations.push('view');if(options.onView)options.onView(f);},onReviveShow(){operations.push('revive-ui');},_pauseOwners:new Set()};ui.ctrUI.node.convertToNodeSpaceAR=p=>p;
 for(const name of ['btnStartFight','btnAddCoin','btnAgg','btnSuspend','btnReviveBreak','btnBuildInfo','ndTask','btnRevive','btnTest','ndCoin'])ui[name]=node(name);
 ui.btnTest.getComponentInChildren=ui.btnTest.getComponent;ui.ndCoin.children=[node('template')];holder.default.instance=ui;
 const presentation={LanguageMgr:{LanguageMgr:one({t:()=>''})},RewardedAdCaption:{show(button,key,args){button.adCaption={key,args};}}};
 const scope={cc,$z1KinghtFallConfig:{KinghtFallEventName:{}},$z1SdkMgr:{AdType:{AdFreeTime:1},SdkMgr:one({playVideo(type,success,cancel,placement){pending.push({success,cancel,placement});if(options.sync)success();}})},$z1KinghtFallPlayerMgr:{KinghtFallPlayerMgr:one({getUserData:()=>({getMaxStage:()=>1})})},$z1PlayerMgr:{PlayerMgr:one({getTrackData:()=>({youmengTrack(){operations.push('track');if(options.onTrack)options.onTrack(f);}})})},$z1GameTrackDataEvent:{TrackId:{}},TestMode:one({clearGameplayInput:noop}),require:name=>presentation[name]||assert.fail(name)};
 const helper={exports:{}};vm.runInNewContext(read('GameplayAdOwner'),{exports:helper.exports,cc,require:name=>name==='KinghtFallUIGame'?holder:assert.fail(name)});scope.GameplayAdOwner=helper.exports;
 const modules={AdPlacements:require('../../assets/_script/AdPlacements'),RewardedAdLimits:{}};
 vm.runInNewContext(read('RewardedAdLimits'),{exports:modules.RewardedAdLimits,require:name=>modules[name],cc});
 scope.AdLimits=modules.RewardedAdLimits;scope.AdPlacements=modules.AdPlacements.RewardedAdPlacements;scope.$z1KinghtFallModle={KinghtFallGameStage:{Prepare:0}};
 ui.btnAddCoin.getChildByName('AdUsesRemaining').setPosition=noop;
 ui.refreshSilverAd=method('KinghtFallUIGame','refreshSilverAd',scope);
 game.grantAdSilver=method('KinghtFallGameCtrl','grantAdSilver',{require:name=>modules[name]});
 ui.onPauseGame=method('KinghtFallUIGame','onPauseGame',scope);method('KinghtFallUIGame','initBtnEvent',scope).call(ui);
 const f={ui,game,scope,pending,operations,helper:helper.exports,trigger:()=>ui[kind==='supply'?'btnAddCoin':'btnRevive'].events.touch()};return f;
}
for(const kind of ['supply','revive'])test(kind+' grants once and releases only its owned pause in normal and synchronous SDK completion',()=>{
 for(const sync of [false,true]){const f=fixture(kind,{sync}),other={};f.ui.onPauseGame(true,other);f.trigger();assert.equal(f.pending.length,1);f.pending[0].success();f.pending[0].success();f.pending[0].cancel();assert.deepEqual([...f.ui._pauseOwners],[other]);assert.equal(f.ui.isPauset,true);assert.equal(f.game._gameplayAds.size,0);assert.equal(f.game.gameData.coin,kind==='supply'?14:10);assert.equal(f.operations.filter(x=>x==='coin').length,kind==='supply'?10:0);assert.equal(f.operations.filter(x=>x==='revive').length,kind==='revive'?1:0);assert.equal(f.operations.filter(x=>x==='track').length,2);}
});
for(const kind of ['supply','revive'])test(kind+' rejects retired success/cancel and releases only the captured pause token',()=>{
 for(const change of ['epoch','data','hero','resource','closed'])for(const outcome of ['success','cancel']){const f=fixture(kind),other={};f.ui.onPauseGame(true,other);f.trigger();const old=f.game.gameData;
 if(change==='epoch')f.game._combatEpoch++;if(change==='data')f.game.gameData={coin:100,videoCoin:31};if(change==='hero')f.game.ctrPlay={node:node('replacement'),onReborn:()=>assert.fail('replacement revived')};if(change==='resource')f.ui._resourceGeneration++;if(change==='closed')f.ui.isclose=true;
 f.pending[0][outcome]();assert.equal(old.coin,10);assert.equal(f.game.gameData.coin,change==='data'?100:10);assert.deepEqual(f.operations,[]);assert.deepEqual([...f.ui._pauseOwners],[other]);assert.equal(f.game._gameplayAds.size,0);}
});
test('supply gives four Silver and stops cosmetics if its refresh retires the battle',()=>{
 const f=fixture('supply',{onView:f=>f.game._combatEpoch++});f.trigger();f.pending[0].success();assert.equal(f.game.gameData.coin,14);assert.equal(f.operations.filter(x=>x==='coin').length,0);assert.equal(f.ui._pauseOwners.size,0);
 const g=fixture('revive',{onTrack:f=>f.game._combatEpoch++});g.trigger();g.pending[0].success();assert.deepEqual(g.operations,['track']);assert.equal(g.ui._pauseOwners.size,0);
});
for (const [endless, limit] of [[false, 2], [true, 5]]) {
 test(`Start Battle offers ${limit} four-Silver ads per ${endless ? 'Endless run' : 'campaign stage'}`, () => {
  const f = fixture('supply', {endless}), data = f.game.gameData;
  const count = f.ui.btnAddCoin.getChildByName('AdUsesRemaining').getComponent('label');
  f.ui.refreshSilverAd();
  assert.equal(f.pending.length, 0);
  assert.equal(f.ui.btnAddCoin.adCaption.key, 'ui.ad.reward.silver');
  assert.equal(f.ui.btnAddCoin.adCaption.args[0], 4);
  assert.equal(count.string, `${limit}/${limit}`);
  f.trigger();
  f.pending[0].cancel();
  assert.equal(data.coin, 10);
  assert.equal(f.game.saves, 0);
  assert.equal(count.string, `${limit}/${limit}`);

  for (let index = 1; index <= limit; index++) {
   f.trigger();
   f.pending[index].success();
   f.pending[index].success();
   assert.equal(count.string, `${limit - index}/${limit}`);
   f.game._combatEpoch++;
  }
  f.trigger();
  assert.equal(f.pending.length, limit + 1);
  assert.equal(data.coin, 10 + 4 * limit);
  assert.equal(data.businessAdd['battle.silver.supply'], limit);
  assert.equal(f.game.saves, limit);
 });
}
