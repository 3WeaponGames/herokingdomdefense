'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const Profiles=require('../lib/unit-profiles'),API=require('../lib/unit-profile-service'),{Store}=require('../lib/store'),Catalog=require('../worlds/unit-catalog');
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hkd-unit-profiles-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const source={ID:1,Name:'Purple Slime',prefab:'shared',MonsterSource:'monster1/Slime_Purple',MonsterPack:'monster1',Health:100,AttackDamage:25,AttackInterval:1,AttackRange:60,SearchRange:50,Speed:100,CounterType:'',BuildingCross:1,DeathAni:.5,Future:{keep:[1,2]}};
 const config={SoldierCfg:{1:source,2:{...clone(source),ID:2,prefab:'legacy',MonsterSource:undefined,CampaignBaseUnit:90002,AppearanceSourceUnit:1,Health:60,AttackDamage:15}},LevelCfg:[{Level:1,WaveCfg:[{Wave:1,SpawnTimeline:[{unitId:2,count:3,future:true}]}]}],GameTools:{unitTypes:{fighter:{name:'Fighter'},guardian:{name:'Guardian'}},unitTypeAssignments:{'enemy:1:default':'fighter','enemy:2:default':'guardian'},visuals:{'enemy:1:default':{scaleX:.9,scaleY:.9,mirrorX:true},'enemy:2:default':{scaleX:1.2}},timingDefaults:{'enemy:1:default':{attack:.3},'enemy:2:default':{attack:.5}},timings:{},animationSpeeds:{}}};
 for(const [file,data]of [['assets/KinghtFallConfig/GameJsonCfg.json',config],['assets/KinghtFallConfigB/GameJsonCfg.json',{LevelCfg:[]}],['assets/KinghtFallConfigD/GameJsonCfg.json',{LevelCfg:[]}],['assets/resources/localization/catalog.json',{entries:{}}]]){const target=path.join(root,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,JSON.stringify(data));}
 const store=new Store(root,{backupRoot:path.join(root,'external-test-backups')});const act=(id,action,data)=>API.change(store,{version:store.version,id,action,...data});return {root,store,act,source};
}
test('opening profiles is read-only and existing profiles retain independent combat settings',t=>{
 const f=fixture(t),before=f.store.draftState(),view=API.read(f.store,{id:2});assert.equal(view.baseId,1);assert.equal(view.profiles.length,2);assert.equal(view.profiles[1].record.Health,60);assert.deepEqual(view.profiles[1].uses,['A-1 · Wave 1']);assert.deepEqual(f.store.draftState(),before);assert.equal(f.store.changes().length,0);
});
test('a profile view reads each authored stage once and reports every kind of reference',t=>{
 const f=fixture(t),state=f.store.draftState(),file=path.join(f.root,'authoring/worlds/stages/A-9.json');
 const stage={id:'A-9',config:{StageFaceUnit:2,EnemyProfiles:{1000000000:{baseId:1}},WaveCfg:[{RefreshSoldierKind:['1#1,2;2,3']}]}};
 fs.mkdirSync(path.dirname(file),{recursive:true});
 fs.writeFileSync(file,JSON.stringify(stage));
 const read=fs.readFileSync;
 let reads=0;
 t.mock.method(fs,'readFileSync',(candidate,...args)=>{
  if(candidate===file)reads++;
  return read(candidate,...args);
 });
 const view=Profiles.describe(f.root,state,2);
 assert.equal(reads,1);
 assert.deepEqual(view.profiles.find(row=>row.id===1).uses,['A-9 · Custom profile 1000000000','A-9 · Wave 1']);
 assert.deepEqual(view.profiles.find(row=>row.id===2).uses,['A-1 · Wave 1','A-9 · Stage face','A-9 · Wave 1']);
 assert.equal(f.store.changes().length,0);
});
test('new profiles inherit defaults, explicit overrides survive default edits, and reset resumes inheritance',t=>{
 const f=fixture(t),saved=fs.readFileSync(path.join(f.root,'assets/KinghtFallConfig/GameJsonCfg.json')),view=f.act(1,'add',{name:'Fast Fighter'}),id=view.id;assert.equal(id,100000);assert.equal(f.store.documents.A.data.SoldierCfg[id].prefab,'shared');assert(!f.store.documents.A.data.SoldierCfg[id].MonsterSource);
 assert.deepEqual(Profiles.validate(f.store.draftState()),[]);f.act(id,'set',{field:'Health',value:40});f.act(id,'set',{field:'scaleX',value:1.4});f.act(1,'set',{field:'Health',value:200});f.act(1,'set',{field:'AttackDamage',value:50});f.act(1,'set',{field:'scaleX',value:2});let state=f.store.draftState();assert.equal(state.A.SoldierCfg[id].Health,40);assert.equal(state.A.SoldierCfg[id].AttackDamage,50);assert.equal(state.overrides.visuals[Profiles.key(id)].scaleX,1.4);assert.equal(state.A.SoldierCfg[2].Health,60);
 f.act(id,'reset',{field:'Health'});f.act(id,'reset',{field:'scaleX'});state=f.store.draftState();assert.equal(state.A.SoldierCfg[id].Health,200);assert.equal(state.overrides.visuals[Profiles.key(id)].scaleX,2);assert.deepEqual(state.overrides.timingDefaults[Profiles.key(id)],{attack:.3});assert(fs.readFileSync(path.join(f.root,'assets/KinghtFallConfig/GameJsonCfg.json')).equals(saved));
});
test('ordinary Units fields update overrides while default role, tint and timing edits propagate only to inherited fields',t=>{
 const f=fixture(t),id=f.act(1,'add',{name:'Variant'}).id;f.store.change({version:f.store.version,edits:[{doc:'A',path:['SoldierCfg',String(id),'AttackDamage'],value:77}]});assert.equal(f.store.documents.overrides.data.unitProfiles.entries[id].stats.AttackDamage,77);
 f.act(1,'set',{field:'role',value:'guardian'});f.act(1,'set',{field:'tint',value:'#ff0000'});f.act(1,'set',{field:'hitTime',value:.7});let s=f.store.draftState();assert.equal(s.overrides.unitTypeAssignments[Profiles.key(id)],'guardian');assert.equal(s.overrides.visuals[Profiles.key(id)].tint,'#ff0000');assert.deepEqual(s.overrides.timings[Profiles.key(id)],{attack:.7});
 f.act(id,'set',{field:'role',value:'fighter'});f.act(1,'set',{field:'role',value:'guardian'});assert.equal(f.store.documents.overrides.data.unitTypeAssignments[Profiles.key(id)],'fighter');f.act(id,'reset',{field:'role'});assert.equal(f.store.documents.overrides.data.unitTypeAssignments[Profiles.key(id)],'guardian');
});
test('adopting an existing campaign profile preserves its own defaults, unknown fields and every wave ID',t=>{
 const f=fixture(t),before=f.store.draftState();f.act(2,'rename',{name:'Large Guardian'});const next=f.store.draftState();assert.deepEqual(next.A,before.A);for(const table of ['timings','timingDefaults','visuals','unitTypeAssignments','animationSpeeds'])assert.deepEqual(next.overrides[table],before.overrides[table]);assert.deepEqual(next.B,before.B);assert.deepEqual(next.D,before.D);
 const copy=f.act(2,'duplicate',{name:'Guardian copy'}).id;assert.equal(f.store.documents.A.data.SoldierCfg[copy].Health,60);assert.deepEqual(f.store.documents.A.data.SoldierCfg[copy].Future,{keep:[1,2]});assert.equal(f.store.documents.overrides.data.unitProfiles.entries[copy].name,'Guardian copy');assert.equal(Catalog.groups(Catalog.rows({...next.A,GameTools:f.store.documents.overrides.data},{entries:{}})).length,1);
});
test('profiles protect used records, include open stage drafts, archive without breaking IDs, and never reuse deleted IDs',t=>{
 const f=fixture(t);assert.throws(()=>f.act(1,'remove'),/Default/);assert.throws(()=>f.act(2,'remove'),/used/);f.act(2,'archive');assert(f.store.documents.A.data.SoldierCfg[2]);assert(f.store.documents.overrides.data.unitProfiles.entries[2].archived);f.act(2,'restore');
 const id=f.act(1,'add',{name:'Temporary'}).id,drafts={test:{key:'stage:A-9',data:{id:'A-9',config:{WaveCfg:[{SpawnTimeline:[{unitId:id}]}]}}}};assert.throws(()=>API.change(f.store,{version:f.store.version,id,action:'remove'},drafts),/used/);f.act(id,'remove');assert(!f.store.documents.A.data.SoldierCfg[id]);const next=f.act(1,'add',{name:'Next'}).id;assert(next>id);
});
test('profile operations have one-step undo, stale revisions fail atomically, and explicit save/no-op save preserve stage content',t=>{
 const f=fixture(t),before=f.store.draftState(),version=f.store.version,id=f.act(1,'add',{name:'Saved'}).id;assert.throws(()=>API.change(f.store,{version,id,action:'rename',name:'Stale'}),/Another panel/);f.store.undo({version:f.store.version});assert.deepEqual(f.store.draftState(),before);f.store.redo({version:f.store.version});assert(f.store.documents.A.data.SoldierCfg[id]);
 const saved=f.store.save({version:f.store.version});assert(saved.result.saved);const cfg=JSON.parse(fs.readFileSync(path.join(f.root,'assets/KinghtFallConfig/GameJsonCfg.json')));assert.equal(cfg.SoldierCfg[id].Health,100);assert.deepEqual(cfg.LevelCfg,before.A.LevelCfg);assert.deepEqual(cfg.GameTools.timingDefaults['enemy:2:default'],before.overrides.timingDefaults['enemy:2:default']);assert.equal(f.store.save({version:f.store.version}).result.noChanges,true);
});
test('duplicate names, invalid values and linked legacy boss cloning fail without changing any draft',t=>{
 const f=fixture(t),id=f.act(1,'add',{name:'Named'}).id,before=f.store.draftState();for(const action of [()=>f.act(1,'add',{name:'Named'}),()=>f.act(id,'rename',{name:'Default'}),()=>f.act(id,'set',{field:'scaleX',value:0}),()=>f.act(id,'set',{field:'Health',value:NaN})])assert.throws(action);assert.deepEqual(f.store.draftState(),before);
 const state=f.store.draftState();state.A.SoldierCfg[90010]={...clone(state.A.SoldierCfg[2]),ID:90010};assert.throws(()=>Profiles.operation(f.root,state,{id:90010,action:'duplicate',name:'Unsafe'}),/linked transformation/);
});
test('compatible support behavior parameters inherit and reset as a group without changing another controller',t=>{
 const f=fixture(t);for(const version of ['original','data']){f.store.documents.A[version].SoldierCfg[1].Data=[1.2,3,200,15];f.store.documents.A[version].SoldierCfg[1].BehaviorTemplate=90006;f.store.documents.A[version].SoldierCfg[2].Data=[.5,300,10];f.store.documents.A[version].SoldierCfg[2].BehaviorTemplate=90009;}
 const id=f.act(1,'add',{name:'Support'}).id;f.act(1,'set',{field:'Data',value:[1.5,4,250,20]});assert.deepEqual(f.store.documents.A.data.SoldierCfg[id].Data,[1.5,4,250,20]);f.act(id,'set',{field:'Data',value:[2,5,300,10]});f.act(1,'set',{field:'Data',value:[1.3,2,200,20]});assert.deepEqual(f.store.documents.A.data.SoldierCfg[id].Data,[2,5,300,10]);f.act(id,'reset',{field:'Data'});assert.deepEqual(f.store.documents.A.data.SoldierCfg[id].Data,[1.3,2,200,20]);assert.throws(()=>f.act(2,'reset',{field:'Data'}),/different controller/);assert.deepEqual(f.store.documents.A.data.SoldierCfg[2].Data,[.5,300,10]);
});
test('profile metadata cannot mutate prototypes and unrelated malformed waves remain browsable',t=>{
 const f=fixture(t),before=f.store.draftState(),malicious=JSON.parse('{"version":1,"nextId":100000,"entries":{"__proto__":{"baseId":1,"name":"Unsafe","stats":{},"visual":{}}}}');assert.throws(()=>f.store.change({version:f.store.version,edits:[{doc:'overrides',path:['unitProfiles'],value:malicious}]}),/Invalid profile/);assert.equal(Object.prototype.Health,undefined);assert.deepEqual(f.store.draftState(),before);
 const state=f.store.draftState();state.A.LevelCfg=[{Level:1,WaveCfg:[null,{RefreshSoldierKind:{}},{SpawnTimeline:[null]}]}];assert.deepEqual(Profiles.describe(f.root,state,1).profiles[0].uses,[]);
 const folder=path.join(f.root,'authoring/worlds/stages');fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(folder,'A-9.json'),'broken');assert(Profiles.usages(f.root,state,1).includes('Unverified stage file: A-9.json'));
});
test('external stage references introduced during a removal transaction cancel Save and retain both the saved record and the draft',t=>{
 const f=fixture(t),id=f.act(1,'add',{name:'Concurrent'}).id;f.store.save({version:f.store.version});const file=path.join(f.root,'assets/KinghtFallConfig/GameJsonCfg.json'),before=fs.readFileSync(file);f.act(id,'remove');let changed=false;f.store.options.beforeCommit=()=>{if(changed)return;changed=true;const folder=path.join(f.root,'authoring/worlds/stages');fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(folder,'A-9.json'),JSON.stringify({id:'A-9',config:{WaveCfg:[{SpawnTimeline:[{unitId:id}]}]}}));};assert.throws(()=>f.store.save({version:f.store.version}),/Stage references changed/);assert(changed);assert(fs.readFileSync(file).equals(before));assert(f.store.changes().length);
});
test('shared profiles used as the base of stage-local profiles are protected before removal',t=>{
 const f=fixture(t),id=f.act(1,'add',{name:'Shared base'}).id;
 const config={EnemyProfiles:{1000000000:{baseId:id,name:'Stage variant',stats:{Health:90}}},WaveCfg:[{SpawnTimeline:[{unitId:1000000000}]}]};
 const draft={key:'stage:A-9',data:{id:'A-9',config}};
 assert.throws(()=>API.change(f.store,{version:f.store.version,id,action:'remove'},{stage:draft}),/A-9 \(draft\).*1000000000/);
 const stagePath=path.join(f.root,'authoring/worlds/stages/A-9.json');
 fs.mkdirSync(path.dirname(stagePath),{recursive:true});
 fs.writeFileSync(stagePath,JSON.stringify(draft.data));
 assert.throws(()=>f.act(id,'remove'),/A-9.*1000000000/);
 assert(f.store.documents.A.data.SoldierCfg[id]);
});
test('a stage reference created during the final write rolls back a shared profile removal',t=>{
 const f=fixture(t),id=f.act(1,'add',{name:'Late reference'}).id;
 f.store.save({version:f.store.version});
 const campaign=path.join(f.root,'assets/KinghtFallConfig/GameJsonCfg.json'),before=fs.readFileSync(campaign);
 const stagePath=path.join(f.root,'authoring/worlds/stages/A-9.json');
 const stageBytes=JSON.stringify({id:'A-9',config:{EnemyProfiles:{1000000000:{baseId:id,name:'Stage variant',stats:{Health:90}}}}});
 fs.mkdirSync(path.dirname(stagePath),{recursive:true});
 f.act(id,'remove');
 const rename=fs.renameSync;
 t.mock.method(fs,'renameSync',(source,target)=>{
  rename(source,target);
  if(target===campaign&&!fs.existsSync(stagePath))fs.writeFileSync(stagePath,stageBytes);
 });
 assert.throws(()=>f.store.save({version:f.store.version}),/Stage references changed/);
 assert.deepEqual(fs.readFileSync(campaign),before);
 assert.equal(fs.readFileSync(stagePath,'utf8'),stageBytes);
 assert(f.store.changes().length);
});
test('every imported model exposes its standard profiles and any Wrecker without rewriting saved data on read',()=>{
 const root=path.resolve(__dirname,'../../..'),file=path.join(root,'assets/KinghtFallConfig/GameJsonCfg.json'),bytes=fs.readFileSync(file),A=JSON.parse(bytes),read=file=>JSON.parse(fs.readFileSync(path.join(root,file))),state={A,overrides:clone(A.GameTools),catalog:read('assets/resources/localization/catalog.json')},before=clone(state),FP=require('../lib/fighting-profiles');
 for(const unit of Object.values(A.SoldierCfg).filter(unit=>unit.MonsterSource)){
  const family=FP.familyFor(state.overrides,unit.ID);
  assert(family);
  assert.deepEqual(Object.keys(family.profiles),FP.rolesFor(family));
  for(const [role,id]of Object.entries(family.profiles)){
   const row=A.SoldierCfg[id];
   assert.equal(FP.roleOf(state.overrides,id),role);
   assert.equal(row.prefab,unit.prefab);
   assert([1,2,3].includes(row.AttackType));
   if(role==='wrecker'){
    const source=A.SoldierCfg[state.overrides.unitProfiles.entries[id].sourceProfileId];
    assert.equal(row.BehaviorTemplate,source.BehaviorTemplate||source.ID);
    assert.equal(row.AttackType,A.SoldierCfg[row.BehaviorTemplate].AttackType);
   }
  }
 }
 assert.deepEqual(Profiles.validate(state),[]);assert.deepEqual(state,before);assert(fs.readFileSync(file).equals(bytes));
});
