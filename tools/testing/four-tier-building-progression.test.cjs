'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),config=require('../../assets/KinghtFallConfig/GameJsonCfg.json'),mirror=require('../../assets/configs/GameJsonCfg.json'),contract=require('./four-tier-building-progression.fixture.json');
const Cost=require('../../assets/_script/BuildingCost'),Assets=require('../../packages/game-data-editor/lib/asset-validation');
const statKeys=['Hp','Data','BuildCost','VedioCount','Tower','MillDefense'];
const row=(category,index)=>config.BuildEnum[category].levelList.find(value=>value.index===index);
test('ten building families retain stable IDs and follow one straight four-tier path',()=>{
 assert.equal(contract.families.length,10);assert.equal(contract.families.reduce((sum,f)=>sum+f.indices.length,0),40);
 for(const family of contract.families){const seen=new Set(),category=config.BuildEnum[family.category];let next=family.indices[0];
  for(let tier=1;tier<=4;tier++){assert.equal(next,family.indices[tier-1]);assert(!seen.has(next));seen.add(next);const value=row(family.category,next);assert(value,family.family+' tier'+tier);assert.equal(value.ID,family.category);assert.equal(value.level,tier);
   if(tier<4){assert.deepEqual(value.BranchBuild,family.category===5&&tier===1?[2,5]:[family.indices[tier]]);next=value.BranchBuild[0];}else assert(!value.BranchBuild,'fourth tier is final');
  }
  assert.equal(category.levelList.filter(value=>family.indices.includes(value.index)).length,4);
 }
 const contractValues=require('./painted-building-contract.cjs').withoutAuthoring;
 assert.deepEqual(contractValues(config).BuildEnum,contractValues(mirror).BuildEnum,'runtime resource mirror retains the same gameplay rows while layout remains authorable');
 for(const [category,choices]of Object.entries(contract.originalInitialChoices))assert.deepEqual(config.BuildEnum[category].InitialChoices,choices);
});
test('every construction and upgrade follows the workbook stats and destination silver price',()=>{
 const checked=new Set();
 for(const [id,category] of Object.entries(config.BuildEnum)){
  for(const current of category.levelList||[]){
   const key=id+':'+current.index,expected=contract.buildingStats[key];
   assert(expected,key);
   assert(!checked.has(key),key);
   checked.add(key);
   for(const stat of statKeys)assert.deepEqual(current[stat],expected[stat],key+' '+stat);
   const initial=current.level===1;
   const sources=initial?[null]:category.levelList.filter(source=>(source.BranchBuild||[]).includes(current.index));
   assert(sources.length,key+' reachable purchase');
   for(const source of sources)assert.equal(Cost.value(category,source,current),expected.BuildCost,key+' silver');
   assert.equal(Cost.video(current,initial),false,key+' ad');
  }
 }
 assert.equal(checked.size,46);
 assert.deepEqual([...checked].sort(),Object.keys(contract.buildingStats).sort());
});
test('fourth-tier upgrades keep their collider references and troop IDs',()=>{
 for(const family of contract.families){
  const third=row(family.category,family.indices[2]),fourth=row(family.category,family.indices[3]);
  assert.equal(fourth.ColliderIndex,family.colliderIndex);
  if(family.category===3)assert.deepEqual(fourth.Data.slice(1),third.Data.slice(1));
  if([4,5].includes(family.category))assert.equal(fourth.Data[1],0);
 }
});
test('all forty bodies, native skins, masks and distinct library icons resolve through actual runtime bundles',()=>{
 const icons=new Set();for(const family of contract.families)for(const index of family.indices){const value=row(family.category,index);icons.add(value.Icon);assert(Assets.imported(root,'KinghtFallIconBuild',value.Icon,'sprite'));
  if(value.Appearance){assert(Assets.imported(root,'resources',value.Appearance.sprite,'sprite'));for(const light of value.Appearance.lighting||[])if(light.sprite)assert(Assets.imported(root,'resources',light.sprite,'sprite'));}
 }
 assert.equal(icons.size,40);const docs={A:{data:config}},before=JSON.stringify(docs);assert.deepEqual(Assets.validate(root,docs,[{doc:'A',path:['BuildEnum']}]),[]);assert.equal(JSON.stringify(docs),before);
});
function buildInfo(baseLevel,stage,taskId,perks=[]){
 const module={exports:{}},game={levelCfg:{Level:stage},getBaseLevel:()=>baseLevel,getGameBuff:id=>perks.find(perk=>perk.ID===id),talentAdd:{},treasureAdd:{},
  taskInfo:{index:0,list:taskId===undefined?[]:[taskId]},hasActiveTask:()=>taskId!==undefined};
 const deps={KinghtFallEnum:require('../../assets/_script/KinghtFallEnum'),KinghtFallUIGame:{default:{instance:{ctrGame:{gameData:game}}}},RelicRuntime:{current:()=>null,value:()=>0},RelicBattle:{applyEconomicGrowth(){}}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'assets/_script/KinghtFallBuildInfo.js'),'utf8'),{module,exports:module.exports,require:name=>{assert(deps[name],name);return deps[name];}});return module.exports.KinghtFallBuildInfo;
}
test('actual upgrade eligibility requires castle4 for tier3 defenses and ends at tier4',()=>{
 const atThree=buildInfo(3),atFour=buildInfo(4);for(const family of contract.families){const third=row(family.category,family.indices[2]),fourth=row(family.category,family.indices[3]);
  assert.equal(new atThree(family.category,third).canUpgrade,family.category===1,family.family+' waits for castle4');assert.equal(new atFour(family.category,third).canUpgrade,true);const info=new atFour(family.category,fourth);assert.equal(info.canUpgrade,false);assert.equal(info.hpMax,fourth.Hp);
 }
});
test('Reinforced Walls adds 100% base HP to all wall and gate tiers', () => {
 const Info=buildInfo(4,10,undefined,[config.BuffCfg.find(perk=>perk.ID===50067)]);
 for(const {enumValue,levelList} of Object.values(config.BuildEnum)){
  for(const cfg of levelList||[]){
   const info=new Info(enumValue,cfg);
   assert.equal(info.hpMax,cfg.Hp*(enumValue===6?2:1));
  }
 }
});
test('early campaign halls cap both paid and perk upgrade choices by stage slot',()=>{
 const base=require('./backend-gameplay-harness.cjs').setup().load('KinghtFallBuildBase').default.prototype;
 const buildCfg=config.BuildEnum[1];
 for(const [stage,cap]of [[1,3],[2,3],[3,4],[12,4]]){
  const Info=buildInfo(1,stage);
  for(const level of [1,2,3,4]){
   const hall={buildCfg,buildInfo:new Info(1,row(1,level)),getBranchCfg:base.getBranchCfg,getUpgradeChoices:base.getUpgradeChoices};
   assert.equal(hall.buildInfo.canUpgrade,level<cap);
   assert.equal(hall.getUpgradeChoices().join(','),level<cap?String(level+1):'');
   if(level>=cap)assert.equal(base.onBuffUpgrade.call(hall),false);
  }
 }
});
test('Stage 1 opens the tier 2 house purchase at Hall tier 1 for the active house upgrade task',()=>{
 const stageOne=buildInfo(1,1,6),before=buildInfo(1,1,2),elsewhere=buildInfo(1,2,6);
 assert.equal(new stageOne(4,row(4,1)).canUpgrade,true);
 assert.equal(new before(4,row(4,1)).canUpgrade,false);
 assert.equal(new elsewhere(4,row(4,1)).canUpgrade,false);
 assert.equal(new stageOne(4,row(4,2)).canUpgrade,false);
 assert.equal(new stageOne(2,row(2,1)).canUpgrade,false);
});
const dataSource=fs.readFileSync(path.join(root,'assets/_script/KinghtFallGameCtrlData.js'),'utf8');
function unlockReader(){const match=/_ctor\.prototype\.initData\s*=\s*function\s*\([^)]*\)\s*\{/.exec(dataSource);assert(match);const body=match.index+match[0].length,end=dataSource.indexOf('    this.taskInfo = this.createTaskInfo',body);assert(end>body);return vm.runInNewContext('(function(){'+dataSource.slice(body,end)+'})');}
function canLock(){const match=/_ctor\.prototype\.canLock = (function \(t\) \{[\s\S]*?\n  \});/.exec(dataSource);assert(match);return vm.runInNewContext('('+match[1]+')');}
test('actual runtime unlock initialization keeps legacy stage data untouched and supports optional level4 purchases',()=>{
 const levelCfg={HomeLevel1Unlock:[[2,7]],HomeLevel2Unlock:[[3,9]],HomeLevel3Unlock:[[5,11]]},before=JSON.stringify(levelCfg),owner={levelCfg};unlockReader().call(owner);assert.equal(owner.buildings.length,4);assert.equal(JSON.stringify(owner.buildings.slice(0,3)),JSON.stringify([{level:1,bulidPoint:[7],bulidId:[2]},{level:2,bulidPoint:[9],bulidId:[3]},{level:3,bulidPoint:[11],bulidId:[5]}]));assert.equal(JSON.stringify(levelCfg),before);assert(!Object.hasOwn(levelCfg,'HomeLevel4Unlock'));assert.equal(owner.buildings[3].bulidPoint.length,0);
 levelCfg.HomeLevel4Unlock=[[2,99]];unlockReader().call(owner);owner.baseBuild={getLevel:()=>4};assert.equal(canLock().call(owner,99),true);owner.baseBuild.getLevel=()=>3;assert.equal(canLock().call(owner,99),false);assert.equal(canLock().call(owner,1),true);
});
