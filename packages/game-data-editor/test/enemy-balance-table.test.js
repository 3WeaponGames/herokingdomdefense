'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{Store,files}=require('../lib/store'),FP=require('../lib/fighting-profiles'),temporary=require('./owned-temp');
const root=path.resolve(__dirname,'../../..'),clone=structuredClone;
function fixture(){const dir=temporary('hkd-enemy-balance-');for(const file of Object.values(files).concat('assets/configs/GameJsonCfg.json')){const to=path.join(dir,file);fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(path.join(root,file),to);}const store=new Store(dir,{backupRoot:path.join(dir,'backups')});return{dir,store};}
function change(store,role,index,value){const table=clone(store.documents.overrides.data.unitProfiles);table.balance=table.balance||{};table.balance[role]=FP.factors(store.documents.overrides.data,role).slice();table.balance[role][index]=value;return store.change({version:store.version,edits:[{doc:'overrides',path:['unitProfiles'],value:table}]});}
test('fighting profiles keep independently saved clocks and unrelated edits never reseed missing timing tables',()=>{
 const {store}=fixture(),settings=store.documents.overrides.data,family=settings.unitProfiles.families[91037],id=family.profiles.guardian,key='enemy:'+id+':default';
 const saved=clone(settings.timingDefaults[key]);store.change({version:store.version,edits:[{doc:'overrides',path:['timingDefaults','enemy:91037:default'],value:{attack:.123}}]});assert.deepEqual(store.documents.overrides.data.timingDefaults[key],saved);
 for(const version of ['original','data']){delete store.documents.overrides[version].timings;delete store.documents.overrides[version].animationSpeeds;}
 store.change({version:store.version,edits:[{doc:'overrides',path:['animationSpeeds'],value:{'ally:90001:default':1.2}}]});assert.deepEqual(store.documents.overrides.data.animationSpeeds,{'ally:90001:default':1.2});assert.equal(store.documents.overrides.data.timings,undefined);
});
test('the enemy balance table updates inherited health and keeps authored overrides, allies, equipment and waves',()=>{
 const {store}=fixture(),before=store.draftState();change(store,'guardian',0,1.3);const after=store.draftState();
 const previousFactor=FP.factors(before.overrides,'guardian')[0];
 for(const family of Object.values(before.overrides.unitProfiles.families)){
  const id=family.profiles.guardian,actual=before.A.SoldierCfg[id].Health;
  const inherited=Number((family.baseline.Health*previousFactor).toFixed(8));
  const expected=Math.abs(actual-inherited)<=1e-7?Number((family.baseline.Health*1.3).toFixed(8)):actual;
  assert.equal(after.A.SoldierCfg[id].Health,expected,family.name);
  for(const role of FP.ROLES.filter(r=>r!=='guardian'))assert.equal(after.A.SoldierCfg[family.profiles[role]].Health,before.A.SoldierCfg[family.profiles[role]].Health);
 }
 for(const key of ['AllyCfg','EquipCfg','HeroEquipment','TalentCfg','BuffCfg','LevelCfg'])assert.deepEqual(after.A[key],before.A[key],key+' must not change');assert.deepEqual(after.B,before.B);assert.deepEqual(after.D,before.D);for(const key of Object.keys(before.overrides).filter(key=>key!=='unitProfiles'))assert.deepEqual(after.overrides[key],before.overrides[key]);
 const changedHealth=new Set(Object.values(before.overrides.unitProfiles.families).map(family=>family.profiles.guardian));let form=before.A.SoldierCfg[before.overrides.unitProfiles.families[90010].profiles.guardian];for(let index=0;index<2;index++){changedHealth.add(form.Data[2]);form=before.A.SoldierCfg[form.Data[2]];}
 for(const [id,row]of Object.entries(before.A.SoldierCfg))for(const field of FP.FIELDS)if(field!=='Health'||!changedHealth.has(Number(id)))assert.equal(after.A.SoldierCfg[id][field],row[field],'unselected '+id+' '+field+' retains its exact authored value');
 store.undo({version:store.version});assert.deepEqual(store.draftState(),before);store.redo({version:store.version});assert.deepEqual(store.draftState(),after);
});
test('explicit per-enemy overrides survive global balance edits, while attack rate multiplies attacks per second',()=>{
 const {store}=fixture(),family=store.documents.overrides.data.unitProfiles.families[91037],id=family.profiles.guardian;
 const fighterRate=store.documents.A.data.SoldierCfg[family.profiles.fighter].AttackInterval;
 store.change({version:store.version,edits:[{doc:'A',path:['SoldierCfg',String(id),'Health'],value:777}]});
 change(store,'guardian',0,1.4);
 assert.equal(store.documents.A.data.SoldierCfg[id].Health,777);
 change(store,'skirmisher',2,1.2);
 assert.equal(store.documents.A.data.SoldierCfg[family.profiles.skirmisher].AttackInterval,Number((family.baseline.AttackInterval*1.2).toFixed(8)));
 assert.equal(store.documents.A.data.SoldierCfg[family.profiles.fighter].AttackInterval,fighterRate);
});
test('Reset restores the selected fighting type balance and keeps a boss profile in its own transformation chain',()=>{
 const {store}=fixture(),Profiles=require('../lib/unit-profiles');let state=store.draftState();const family=state.overrides.unitProfiles.families[91037],id=family.profiles.guardian;
 state=Profiles.operation(root,state,{id,action:'set',field:'Health',value:777}).state;state=Profiles.operation(root,state,{id,action:'reset',field:'Health'}).state;assert.equal(state.A.SoldierCfg[id].Health,Number((family.baseline.Health*1.2).toFixed(8)));
 const boss=state.overrides.unitProfiles.families[90010].profiles.guardian,nextId=state.A.SoldierCfg[boss].Data[2];state=Profiles.operation(root,state,{id:boss,action:'reset',field:'Data'}).state;assert.equal(state.A.SoldierCfg[boss].Data[2],nextId);assert.notEqual(nextId,90011);
});
test('opening/defaults and no-change Save write nothing; an explicit Save persists enemy multipliers and rejects invalid edits atomically',()=>{
 const {dir,store}=fixture(),file=path.join(dir,files.A),bytes=fs.readFileSync(file);for(const role of FP.ROLES)assert.deepEqual(FP.factors(store.documents.overrides.data,role),FP.FACTORS[role]);assert.equal(store.save({version:store.version}).result.saved,false);assert.deepEqual(fs.readFileSync(file),bytes);const before=store.draftState();assert.throws(()=>change(store,'mystic',0,-1),/10% and 400%/);assert.deepEqual(store.draftState(),before);change(store,'mystic',1,1.3);assert.deepEqual(fs.readFileSync(file),bytes);assert(store.save({version:store.version}).result.saved);const saved=fs.readFileSync(file);store.load();assert.equal(store.documents.overrides.data.unitProfiles.balance.mystic[1],1.3);assert.equal(store.save({version:store.version}).result.saved,false);assert.deepEqual(fs.readFileSync(file),saved);
});
