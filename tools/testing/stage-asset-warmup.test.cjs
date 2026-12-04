'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),Warm=require('../../assets/_script/StageAssetWarmup');
const root=path.resolve(__dirname,'../..'),read=file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8').replace(/^\uFEFF/,''));
const config=read('assets/KinghtFallConfig/GameJsonCfg.json'),catalogs={characters:read('assets/resources/characters/catalog.json'),parts:read('assets/resources/character-parts/catalog.json'),projectiles:read('assets/resources/projectiles/catalog.json')};
const output={};vm.runInNewContext(fs.readFileSync(path.join(root,'assets/_script/KinghtFallConfig.js'),'utf8'),{exports:output,require:()=>({OrderLayer:{}})});const names=output.KinghtFallBundelName;
const sharedEnemy=(level,id)=>config.SoldierCfg[level.EnemyProfiles?.[id]?.baseId??id];

test('stage-only Custom units preload their shared model without registering global records',()=>{
 const data=structuredClone(config),level=structuredClone(data.LevelCfg[0]);
 const unit=Object.values(data.SoldierCfg).find(row=>row.MonsterSource);
 level.EnemyProfiles={...level.EnemyProfiles,1000000000:{name:'Custom',baseId:unit.ID,stats:{Health:999}}};
 level.WaveCfg[0].SpawnTimeline=[{unitId:1000000000,count:1,spawnId:1,startSeconds:0,intervalSeconds:1}];
 const before=JSON.stringify(data),plan=Warm.plan(data,level,names);
 assert(plan.items.some(item=>item.bundle===names.Enemy&&item.path===unit.prefab));
 assert.equal(data.SoldierCfg[1000000000],undefined);
 assert.equal(JSON.stringify(data),before);
});
test('legacy IDs resolve their runtime enemy, portrait and saved appearance during both warmup passes',()=>{
 const id=91050,legacy=92000,direct=90001;
 const level={prefab:'map',WaveCfg:[{RefreshSoldierKind:[`1#${legacy},2;${direct},1`]}]};
 const unit={ID:id,prefab:'Wolf',loadIcon:'@icon/icons/enemy-heads/wolf'};
 const original={ID:direct,prefab:'ItemEnemy01',loadIcon:'stockWolf'};
 const data={BuildEnum:{},SoldierCfg:{[id]:unit,[direct]:original},GameTools:{unitProfiles:{aliases:{[legacy]:id,[direct]:id}}}};
 const before=JSON.stringify({data,level}),plan=Warm.plan(data,level,names);
 assert(plan.items.some(item=>item.path===unit.prefab&&item.bundle===names.Enemy));
 assert(plan.items.some(item=>item.path===original.prefab&&item.bundle===names.Enemy));
 assert(plan.items.some(item=>item.path==='icons/enemy-heads/wolf'&&item.type==='frame'));
 const testCatalogs={characters:{assignments:{[`enemy:${id}:default`]:'wolf'},profiles:{wolf:{baked:{resource:'custom/wolf'}}}},parts:{},projectiles:{}};
 const appearance=Warm.presentationPlan(data,level,plan,testCatalogs,{names,style:'fighter'});
 assert.equal(appearance.filter(item=>item.path==='custom/wolf'&&item.type==='spine').length,1);
 assert.equal(JSON.stringify({data,level}),before);
});
test('on-hit slows on stage enemies preload the saved slow effect',()=>{
 const UnitAttack={delivery:'melee',pattern:'single',onHit:{slow:{percent:.3,duration:2}}};
 const level={prefab:'map',HomeLevel1Unlock:[[3]],WaveCfg:[{SpawnTimeline:[{unitId:91155}]}]};
 const data={
  BuildEnum:{3:{levelList:[{Data:[0,90001]}]}},
  SoldierCfg:{91155:{ID:91155,prefab:'Slime'}},
  AllyCfg:{90001:{ID:90001,prefab:'Soldier'}},
  EnemySkillVisuals:{moveSlow:{resource:'11111111-1111-1111-1111-111111111111',resourceBundle:'resources',resourcePath:'vfx/slow'}}
 };
 const loads=()=>Warm.plan(data,level,names).items.filter(item=>item.key==='resources/vfx/slow:spine').length;
 assert.equal(loads(),0);
 data.SoldierCfg[91155].UnitAttack=UnitAttack;
 assert.equal(loads(),1);
 data.AllyCfg[90001].UnitAttack=UnitAttack;
 assert.equal(loads(),1);
 delete data.SoldierCfg[91155].UnitAttack;
  assert.equal(loads(),0);
});
test('stage admission preloads the actual dim sprite and deduplicates mixed light types without changing layouts',()=>{
 const data=JSON.parse(JSON.stringify(config));for(const category of Object.values(data.BuildEnum))for(const row of category.levelList||[])delete row.Nightlight;const row=data.BuildEnum[1].levelList[0];row.Nightlight={version:1,lights:{},emitters:[{id:'light:1',type:'dim'},{id:'light:2',type:'dim'}]};
 let p=Warm.plan(data,data.LevelCfg[0],names);assert.equal(p.items.filter(i=>i.path==='buildings/lighting/native-archer-dim-ray').length,1);assert(!p.items.some(i=>i.path==='buildings/lighting/native-window-ray'));row.Nightlight.emitters.push({id:'light:3'});const before=JSON.stringify(data);p=Warm.plan(data,data.LevelCfg[0],names);assert.equal(p.items.filter(i=>i.path==='buildings/lighting/native-window-ray').length,1);assert.equal(JSON.stringify(data),before);
});
test('only explicitly added manual lights require the shared square sprite and obsolete masks are not loaded',()=>{
 const data=JSON.parse(JSON.stringify(config)),level=data.LevelCfg[0],row=data.BuildEnum[1].levelList[0];row.Nightlight={version:1,lights:{},emitters:[{id:'light:1'},{id:'light:2'}]};const before=JSON.stringify(data),plan=Warm.plan(data,level,names),manual=plan.items.filter(i=>i.path==='buildings/lighting/native-window-ray');assert.equal(manual.length,1);assert.equal(manual[0].type,'frame');assert(!plan.items.some(i=>/-window-light$/.test(i.path)));assert.equal(JSON.stringify(data),before);
});
test('all later-wave enemies, legacy waves, all upgrade choices and allied rigs enter the stage manifest without writes',()=>{
 const before=JSON.stringify(config);
 for(const level of config.LevelCfg){
  const plan=Warm.plan(config,level,names),keys=new Set(plan.items.map(i=>i.key));
  assert.equal(keys.size,plan.items.length);
  for(const wave of level.WaveCfg)for(const spawn of wave.SpawnTimeline||[]){
   const unit=sharedEnemy(level,spawn.unitId);
   assert(unit?.prefab,'Shared model for stage '+level.Level+' enemy '+spawn.unitId);
   assert(keys.has(names.Enemy+'/'+unit.prefab+':prefab'));
  }
  for(const id of plan.kinds)for(const row of config.BuildEnum[id].levelList||[])if(row.Appearance)assert(keys.has('resources/'+row.Appearance.sprite+':frame'));
 }
 const legacy=Warm.unitIds({WaveCfg:[{RefreshSoldierKind:['1#123,4;456,2']},{SpawnTimeline:[{unitId:789}],RefreshSoldierKind:['1#999,1']}]});assert.deepEqual(legacy,['123','456','789']);assert.equal(JSON.stringify(config),before);
});

test('legacy wave pauses warm only real actors and retain timeline precedence without changing authored packets',()=>{
 const level=JSON.parse(JSON.stringify(config.LevelCfg[6])),wave=level.WaveCfg[5];
 const delayedGroup=wave.RefreshSoldierKind.map(group=>/#-1,10;(\d+),3(?:;|$)/.exec(group)).find(Boolean);
 assert(delayedGroup,'Stage 7 retains its delayed spawn group');
 const delayedId=delayedGroup[1];
 level.WaveCfg=[{RefreshSoldierKind:wave.RefreshSoldierKind.slice()}];const before=JSON.stringify(level),plan=Warm.plan(config,level,names);
 assert(!plan.enemies.includes('-1'));assert(plan.enemies.includes(delayedId));
 assert(plan.items.some(item=>item.bundle===names.Enemy&&item.path===sharedEnemy(level,delayedId).prefab));assert.equal(JSON.stringify(level),before);
 assert.deepEqual(Warm.unitIds({WaveCfg:[{RefreshSoldierKind:['1#-1,10;123,2;-1,4;456,1']},{SpawnTimeline:[{unitId:789}],RefreshSoldierKind:['1#999,1;-1,1']}]}),['123','456','789']);
 assert.throws(()=>Warm.plan(config,{...level,WaveCfg:[{RefreshSoldierKind:['1#-2,1']}]},names),/Missing stage enemy -2/);
});
test('selected character parts, baked layers, tower projectiles and every skill phase are prepared',()=>{
 const level=config.LevelCfg[0],base=Warm.plan(config,level,names),clips=require('../../assets/_script/HeroSkillVFXCatalog').clips,items=Warm.presentationPlan(config,level,base,catalogs,{names,style:'fighter',skillClips:clips}),keys=new Set(items.map(i=>i.key));
 for(const clip of clips.filter(c=>c.style==='fighter'))assert(keys.has((clip.bundle||'resources')+'/'+clip.resource+':'+(clip.kind==='spine'?'spine':'frame')));
 const profile=catalogs.characters.profiles[catalogs.characters.assignments['ally:90001:default']];assert(keys.has('resources/'+profile.baked.resource+':spine'));
});
test('custom skill UUIDs, paths and phase groups are mandatory stage resources',()=>{
 const level=config.LevelCfg[0],base=Warm.plan(config,level,names),options={names,style:'fighter',skills:{visual:{resource:'custom-spine',resourceKind:'spine',impactResource:'custom-sprite',impactResourceBundle:'effects',impactResourcePath:'impact'},audio:{cast:{clip:'custom-audio'}}}},items=Warm.presentationPlan(config,level,base,catalogs,options);
 assert(items.some(i=>i.uuid&&i.path==='custom-spine'&&i.type==='spine'));assert(items.some(i=>!i.uuid&&i.bundle==='effects'&&i.path==='impact'&&i.type==='frame'));assert(items.some(i=>i.uuid&&i.path==='custom-audio'&&i.type==='audio'));
});
test('stage preparation loads only the current planning theme and keeps all battle cues',()=>{
 const options={names,style:'fighter',audio:output.KinghtFallAudioCF,audioIds:output.KinghtFallAudioId};
 const Music=require('../../assets/_script/BattleMusic');
 const cases=[...config.LevelCfg,{prefab:'Map03'}];
 const planning=Object.entries(options.audioIds).filter(([key])=>/(?:^|_)ready_bgm$/.test(key));
 for(const level of cases){
  const items=Warm.presentationPlan(config,level,{enemies:[],allies:[]},catalogs,options);
  const warmed=id=>items.some(item=>item.type==='audio'&&item.path===options.audio[id].path);
  for(const [key,id]of planning)assert.equal(warmed(id),key===Music.planning(level),key);
  for(const key of ['fight_bgm','fight_bgm_2','fight_bgm_3','boss_fight_bgm','final_wave_bgm'])assert(warmed(options.audioIds[key]),key);
 }
});
test('a stage cannot become ready until resources, priming and prepared shadows have completed',async()=>{
 const level=config.LevelCfg[0],pending=[],steps=[],session=new Warm.Session({config,level,names,style:'fighter',load(item,done){pending.push({item,done});},prime(){steps.push('prime');},shadows(){steps.push('shadows');return new Promise(resolve=>{session.finishShadows=resolve;});}});
 const promise=session.run();for(let round=0;round<1000&&!session.finishShadows;round++){for(const p of pending.splice(0)){const kind=p.item.path,asset=kind==='characters/catalog'?{json:catalogs.characters}:kind==='character-parts/catalog'?{json:catalogs.parts}:kind==='projectiles/catalog'?{json:catalogs.projectiles}:{};p.done(null,asset);}await new Promise(resolve=>setImmediate(resolve));}
 assert.deepEqual(steps,['prime','shadows']);assert.equal(session.ready,false);let released=0;session.finishShadows({dispose(){released++;}});await promise;assert(session.ready);assert.equal(session.total,session.completed);session.dispose();session.dispose();assert.equal(released,1);
});
test('cancelling an in-flight stage rejects readiness and releases its resource ownership once',async()=>{
 let releases=0;const session=new Warm.Session({config,level:config.LevelCfg[0],names,load(){},release(){releases++;}}),promise=session.run();session.dispose();await assert.rejects(promise,/cancelled/);assert(!session.ready);assert.equal(releases,1);
});

test('a stage cache release failure still releases idle audio and closes the loading view',()=>{
 const calls=[],issue=Error('native asset release'),output={};
 const services={
  KinghtFallConfig:{KinghtFallBundelName:names},
  ResourceMgr:{ResourceMgr:{getInstance:()=>({})}},
  HeroLoadout:{selected:()=>({id:'fighter'})},
  KinghtFallPlayerMgr:{KinghtFallPlayerMgr:{getInstance:()=>({getUserData(){}})}},
  UnitHitFeedback:{prepareFlash(){calls.push('hit-flash');}},
  UIMgr:{UIMgr:{getInstance:()=>({})}},
  StageLoading:{create:()=>({progress(){},destroy(){calls.push('loading');}})},
  HeroSkillSettings:{effective:()=>({})},
  HeroSkillVFXCatalog:{},BattleSoundCatalog:{},
  ResCacheMgr:{ResCacheMgr:{getInstance:()=>({releaseAssetsFromMap(){calls.push('cache');throw issue;}})}},
  AudioMgr:{AudioMgr:{getInstance:()=>({releaseIdleClips(){calls.push('audio');}})}}
 };
 const source=fs.readFileSync(path.join(root,'assets/_script/StageAssetWarmup.js'),'utf8');
 const logged=[],console={error(...args){logged.push(args);}};
 vm.runInNewContext(source,{exports:output,require:name=>services[name],cc:{isValid:()=>true},sp:{},console});
 const session=output.create({node:{}},{},{Level:3});
 session.dispose();
 session.dispose();
 assert.deepEqual(calls,['hit-flash','cache','audio','loading']);
 assert.equal(logged.length,1);
 assert.equal(logged[0][1],3);
 assert.equal(logged[0][2],issue);
});

test('stage disposal releases other owned resources even when a renderer throws',()=>{
 const calls=[],issue=Error('released native renderer'),session=new Warm.Session({release(){calls.push('cache');}});
 session.shadows={dispose(){calls.push('shadows');throw issue;}};
 session.lightMasks={dispose(){calls.push('lights');}};
 session.held=[{decRef(){calls.push('first');throw Error('already dropped');}},{decRef(){calls.push('second');}}];
 session.assets={one:{}};
 assert.throws(()=>session.dispose(),error=>error===issue);
 assert.deepEqual(calls,['shadows','lights','first','second','cache']);
 assert.deepEqual(session.assets,{});
 assert.deepEqual(session.held,[]);
 session.dispose();
 assert.equal(calls.length,5);
});

test('cancelled warmup releases a late shadow batch once, or skips it when priming is still pending',async()=>{
 for(const during of ['prime','shadows']){
  let finish;
  const prepared=new Promise(resolve=>{finish=resolve;});
  let begin;
  const waiting=new Promise(resolve=>{begin=resolve;});
  let allocated=0,disposed=0;
  const level={prefab:'map',WaveCfg:[]},data={BuildEnum:{},SoldierCfg:{}};
  const byPath={'characters/catalog':catalogs.characters,'character-parts/catalog':catalogs.parts,'projectiles/catalog':catalogs.projectiles};
  const session=new Warm.Session({config:data,level,names,style:'fighter',
   load(item,done){done(null,{json:byPath[item.path]});},
   prime(){if(during==='prime'){begin();return prepared;}},
   shadows(){allocated++;begin();return prepared;}
  });
  const run=session.run(),cancelled=assert.rejects(run,/Stage preparation cancelled/);
  await waiting;
  session.cancel();
  finish({dispose(){disposed++;}});
  await cancelled;
  session.dispose();
  assert.equal(allocated,during==='shadows'?1:0);
  assert.equal(disposed,during==='shadows'?1:0);
 }
});

test('cancellation after the last resource batch prevents preparation from priming another stage',async()=>{
 const level={prefab:'map',WaveCfg:[]},data={BuildEnum:{},SoldierCfg:{}};
 const byPath={'characters/catalog':catalogs.characters,'character-parts/catalog':catalogs.parts,'projectiles/catalog':catalogs.projectiles};
 let primed=0,shadows=0;
 const session=new Warm.Session({config:data,level,names,style:'fighter',
  load(item,done){done(null,{json:byPath[item.path]});},
  progress(value){if(value>=.8)session.cancel();},
  prime(){primed++;},shadows(){shadows++;}
 });
 await assert.rejects(session.run(),/Stage preparation cancelled/);
 session.dispose();
 assert.equal(primed,0);
 assert.equal(shadows,0);
});

test('stage disposal cancels only pending loads and ignores late duplicate completions',async()=>{
 const callbacks=[],session=new Warm.Session({load(item,done){callbacks.push(done);}});
 const item=key=>({key,path:key}),asset={},resolved=session.load(item('resolved'));
 callbacks[0](null,asset);await resolved;callbacks[0](null,{});
 assert.equal(session.completed,1);assert.equal(session.assets.resolved,asset);assert.equal(session.rejectors.length,0);
 const first=session.load(item('first')),second=session.load(item('second'));
 const cancelled=Promise.all([assert.rejects(first,/cancelled/),assert.rejects(second,/cancelled/)]);
 assert.equal(session.rejectors.length,2);session.dispose();await cancelled;
 callbacks[1](null,{});callbacks[2](null,{});
 assert.equal(session.completed,1);assert.deepEqual(session.assets,{});assert.equal(session.rejectors.length,0);
});

test('a synchronous load failure leaves no cancellation callback behind',async()=>{
 const issue=Error('decode failed'),session=new Warm.Session({load(){throw issue;}});
 await assert.rejects(session.load({key:'broken',path:'broken'}),error=>error===issue);
 assert.equal(session.rejectors.length,0);session.dispose();
});
test('stage admission and checkpoint creation remain behind the readiness gate',()=>{
 const source=fs.readFileSync(path.join(root,'assets/_script/KinghtFallUIGame.js'),'utf8'),start=source.slice(source.indexOf('_ctor.prototype.start ='),source.indexOf('_ctor.prototype.playPlanningMusic'));
 assert(start.indexOf('stageAssets.run().then')<start.indexOf('game.initData(levelId)'));assert(start.indexOf('stageAssets.run().then')<start.indexOf('player.purchase'));assert(start.indexOf('game._stageAssets=stageAssets')<start.indexOf('game.initMap(map)'));assert(start.indexOf('prepareMap();')<start.indexOf('stageAssets.reveal()'));
});

test('Endless prepares its survival reward config with the map assets',()=>{
 const level=config.LevelCfg[0],key='gad_configs/GameJsonCfg:json';
 assert(!Warm.plan(config,level,names).items.some(item=>item.key===key));
 assert.equal(Warm.plan(config,level,names,true).items.filter(item=>item.key===key).length,1);
});
