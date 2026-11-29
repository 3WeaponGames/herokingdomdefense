'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Runtime=require('../../../assets/_script/EnemyStageProfiles'),Editor=require('../worlds/stage-profile-editor'),Catalog=require('../worlds/unit-catalog');
const units={1:{ID:1,Name:'Slime',prefab:'Slime',Health:40,AttackDamage:10,AttackInterval:1,Speed:100,AttackRange:50,SearchRange:220,Data:[1]},90010:{ID:90010,prefab:'Boss',Health:100,AttackDamage:30,AttackInterval:1,Speed:70,Data:[1,10,90011]},90011:{ID:90011,Health:200,AttackDamage:40,AttackInterval:1,Speed:80,Data:[1,10,90012]},90012:{ID:90012,Health:300,AttackDamage:50,AttackInterval:1,Speed:90,Data:[2,5,.5,300,10,5]}},tools={unitTypeAssignments:{'enemy:1:default':'guardian','enemy:90010:1':'mystic'}};
function stage(health=999){return{EnemyProfiles:{1000000000:{name:'Custom',baseId:1,stats:{Health:health}}},WaveCfg:[{SpawnTimeline:[{unitId:1000000000,count:2}]}]};}
test('Custom profiles override only their stage and never mutate the shared enemy record or another active stage',()=>{
 const original=structuredClone(units),data={SoldierCfg:units,GameTools:tools},a=stage(),b=stage(123);assert.deepEqual(Runtime.validate(a,units),[]);Runtime.activate(a);const custom=Runtime.current(data,1000000000);assert.equal(custom.Health,999);assert.equal(custom.AttackDamage,10);assert.equal(custom.ProfileBaseID,1);assert.equal(custom.FightingType,'guardian');assert.equal(Runtime.current(data,1),null);Runtime.activate(b);Runtime.clear(a);assert.equal(Runtime.current(data,1000000000).Health,123);Runtime.clear(b);assert.equal(Runtime.current(data,1000000000),null);assert.deepEqual(units,original);assert.equal(Runtime.records({},units,tools),units);
});
test('Custom boss profiles keep their own transformation chain, role and inherited timing identities',()=>{
 const s=stage();s.EnemyProfiles[1000000000].baseId=90010;const records=Runtime.records(s,units,tools),first=records[1000000000],second=records[first.Data[2]],third=records[second.Data[2]];assert.equal(second.ID,1000000001);assert.equal(third.ID,1000000002);assert.deepEqual([first,second,third].map(row=>row.Health),[999,999,999]);assert.deepEqual([first,second,third].map(row=>row.ProfileBaseID),[90010,90011,90012]);assert([first,second,third].every(row=>row.FightingType==='mystic'));assert.equal(units[90010].Data[2],90011);
});
test('stage selectors show Custom only in the owning stage and preserve inherited model and fighting type',()=>{
 const shared=[{id:1,name:'Slime',health:40,damage:10,attackRate:1,speed:100,unitType:'guardian',unitTypeName:'Guardian',fightingProfile:true,modelKey:'slime'}],s=stage(),rows=Editor.rows(s,shared);assert.equal(rows.length,2);assert.equal(Catalog.profileLabel(rows[1]),'Custom');assert.equal(rows[1].health,999);assert.equal(rows[1].modelKey,shared[0].modelKey);assert.equal(Editor.rows({},shared).length,1);assert.equal(shared[0].health,40);assert.equal(s.EnemyProfiles[1000000000].stats.AttackDamage,undefined);
});
test('a custom profile rescores its draft stats in the Waves picker with the parent animation cadence',()=>{
 const Cards=require('../units/card-data'),config={SoldierCfg:units,GameTools:{...tools,timingDefaults:{'enemy:1:default':{attack:.5}}}};
 const base=Catalog.rows(config,{entries:{}}),source=Cards.stagePowerSource(config,()=>({duration:1}));
 const draft=stage(160),snapshot=structuredClone(draft);
 draft.WaveCfg[0].HpMul=100;
 const row=Editor.rows(draft,base,source).find(unit=>unit.id===1000000000);
 const shared=Cards.fromRecord(units[1],1,'enemy',Cards.powerContext(units,config.GameTools,()=>({duration:1})));
 assert(Math.abs(row.cp/shared.cp-2)<1e-10);
 assert.equal(Editor.rows(snapshot,base,source).find(unit=>unit.id===row.id).cp,row.cp);
 assert.equal(units[1].Health,40);
});
test('explicit wave transfer copies only used Custom profiles and avoids ID collisions without changing the source stage',()=>{
 const source=stage(),original=structuredClone(source),target=stage(123),waves=structuredClone(source.WaveCfg);Runtime.transfer(source,target,waves);assert.equal(waves[0].SpawnTimeline[0].unitId,1000000003);assert.equal(target.EnemyProfiles[1000000000].stats.Health,123);assert.equal(target.EnemyProfiles[1000000003].stats.Health,999);assert.deepEqual(source,original);assert(Runtime.validate({EnemyProfiles:{1:{name:'Bad',baseId:1,stats:{Health:1}}}},units).length);assert(Runtime.validate({EnemyProfiles:{1000000000:{name:'Bad',baseId:1,stats:{Health:-1}}}},units).length);
});
test('stage profile validation reports ambiguous IDs and incomplete linked forms without overwriting another unit',()=>{
 const broken=structuredClone(units),s=stage();
 broken[1000000001]={ID:1000000001,prefab:'SharedUnit'};
 assert(Runtime.validate(s,broken).some(issue=>/namespace/.test(issue)));
 assert.equal(Runtime.records(s,broken)[1000000001],broken[1000000001]);
 const aliases={EnemyProfiles:{'01000000000':s.EnemyProfiles[1000000000]}};
 assert(Runtime.validate(aliases,units).length);
 assert.equal(Runtime.records(aliases,units)[1000000000],undefined);
 const missing=stage();
 missing.EnemyProfiles[1000000000].baseId='constructor';
 assert(Runtime.validate(missing,units).length);
 assert.equal(Runtime.records(missing,units)[1000000000],undefined);
 delete broken[1000000001];
 delete broken[90011].Data;
 s.EnemyProfiles[1000000000].baseId=90010;
 assert(Runtime.validate(s,broken).some(issue=>/linked transformation/.test(issue)));
 assert.equal(Runtime.records(s,broken)[1000000000],undefined);
});
