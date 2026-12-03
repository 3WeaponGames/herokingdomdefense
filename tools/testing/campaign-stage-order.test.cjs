'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),read=file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
const Art=require('../../assets/_script/StageLoadingArt'),Lobby=require('../../assets/_script/LobbyStageArt'),Music=require('../../assets/_script/BattleMusic');
const biomes=['forest','forest','desert','desert','deep-forest','deep-forest','snow','snow','autumn','autumn','ice','ice','fire','fire','lava','lava','forest','desert','deep-forest','snow','autumn','ice','fire','lava'];
const campaign=read('assets/KinghtFallConfig/GameJsonCfg.json');

test('campaign: the main campaign retains 24 named stages in the authored biome order',()=>{
 const catalog=read('assets/resources/localization/catalog.json'),names=new Set();
 assert.equal(campaign.LevelCfg.length,24);
 assert(!Object.hasOwn(read('assets/configs/GameJsonCfg.json'),'LevelCfg'));
 for(const folder of ['KinghtFallConfigB','KinghtFallConfigD'])assert(!fs.existsSync(path.join(root,'assets',folder,'GameJsonCfg.json')));
 campaign.LevelCfg.forEach((stage,i)=>{
   assert.equal(stage.Level,i+1);assert.equal(stage.EnvironmentBiome,biomes[i]);assert.equal(stage.EnvironmentBiomeOverride,true);
   assert.equal(stage.Name,'[[loc:data.levelcfg.'+(i+1)+'.name]]');
   const entry=catalog.entries['data.levelcfg.'+(i+1)+'.name'];assert(entry.en.startsWith((i+1)+'. '));assert(entry.zh);
   names.add(entry.en.replace(/^\d+\. /,''));
   assert.equal(Art.resource(stage),'stage-loading/'+biomes[i]);assert.equal(Music.biome(stage),biomes[i]);
   assert(fs.existsSync(path.join(root,'assets/KinghtFallIconMap',stage.prefab+'.prefab')),'Missing runtime stage '+stage.Level);
 });
 assert.equal(names.size,24);
});

test('campaign: all stages resolve to their current maps and distinct runtime layouts',()=>{
 const prefabs=new Set();
 for(const cfg of campaign.LevelCfg){
  const id='A-'+cfg.Level,stage=read('authoring/worlds/stages/'+id+'.json');
  assert.equal(stage.mapId,cfg.EnvironmentMapId);
  assert.equal(stage.level,cfg.Level);assert.equal(stage.id,id);
  assert.equal(cfg.StageLayoutId,id);assert.equal(cfg.prefab,'Generated/Stages/'+id);
  assert.equal(Lobby.resource(cfg),cfg.StageThumbnail||'Thumbnails/biome-'+cfg.EnvironmentBiome);
  const meta=read('assets/KinghtFallIconMap/'+cfg.prefab+'.prefab.meta');assert(!prefabs.has(meta.uuid));prefabs.add(meta.uuid);
  assert(fs.existsSync(path.join(root,'assets/KinghtFallIconMap',cfg.Map+'.png')),'Missing map thumbnail for stage '+cfg.Level);
 }
 assert.equal(prefabs.size,24);
});

test('Stage 8 uses flying Gull and default Skirmisher Grave Goby in both wave formats', () => {
 const authored = read('authoring/worlds/stages/A-8.json');
 const stage = campaign.LevelCfg.find(level => level.Level === 8);
 const profiles = campaign.GameTools.unitProfiles;
 const gull = profiles.families[91011];
 const goby = profiles.families[91028];
 const leech = profiles.families[91123];
 const gobyIds = new Set(Object.values(goby.profiles));
 const leechIds = new Set(Object.values(leech.profiles));
 const stageProfiles = require('../../assets/_script/EnemyStageProfiles');
 const flight = require('../../assets/_script/FlightTargeting');
 const { Timeline, legacyQueue } = require('../../assets/_script/AuthoredSpawnPlan');
 const { hash } = require('../../packages/game-data-editor/worlds/legacy');

 assert.deepEqual(stage, authored.config);
 assert.equal(authored.sourceRevision, hash(JSON.stringify(stage)));
 assert.equal(goby.defaultProfileId, goby.profiles.skirmisher);
 assert(flight.isFlying({ cfg: campaign.SoldierCfg[gull.defaultProfileId] }));

 const records = stageProfiles.records(stage, campaign.SoldierCfg, campaign.GameTools);
 function checkUnit(id) {
  if (id === -1) return;
  const canonical = Number(profiles.aliases[id] || id);
  const base = Number(stage.EnemyProfiles?.[canonical]?.baseId || canonical);
  assert(records[canonical], 'Unknown Stage 8 enemy ' + id);
  assert(!leechIds.has(base), 'Larva Leech remains in Stage 8');
  if (gobyIds.has(base)) assert.equal(id, goby.defaultProfileId);
 }

 const seen = new Set();
 for (const wave of stage.WaveCfg) {
  const timeline = new Timeline(wave.SpawnTimeline);
  let lastSpawn = 0;
  for (const group of wave.SpawnTimeline) {
   assert(Number.isInteger(group.intervalSeconds * 2), 'Stage 8 uses half-second intervals');
   lastSpawn = Math.max(lastSpawn, group.startSeconds + (group.count - 1) * group.intervalSeconds);
  }
  while (timeline.pending()) {
   timeline.advance(lastSpawn + 1, id => {
    checkUnit(id);
    seen.add(id);
   });
  }
  for (const groups of Object.values(legacyQueue(wave.RefreshSoldierKind))) {
   for (const group of groups) checkUnit(group.id);
  }
 }
 assert(seen.has(gull.defaultProfileId));
 assert(seen.has(goby.defaultProfileId));
});

test('Demon Kingdom waves field Carapace Guardians and Hellgate Wreckers', () => {
 const { GameTools: settings, SoldierCfg: units } = campaign;
 const Fighting = require('../../packages/game-data-editor/lib/fighting-profiles');
 const Kingdoms = require('../../packages/game-data-editor/lib/unit-kingdoms');
 const Classes = require('../../packages/game-data-editor/lib/enemy-classes');
 const { legacyQueue } = require('../../assets/_script/AuthoredSpawnPlan');
 const { hash } = require('../../packages/game-data-editor/worlds/legacy');
 const carapace = settings.unitProfiles.families[91104];
 const hellgate = settings.unitProfiles.families[91186];

 assert.equal(Fighting.defaultProfileId(settings, 91104), carapace.profiles.guardian);
 assert.equal(Fighting.defaultProfileId(settings, 91186), hellgate.profiles.wrecker);
 for (const stage of campaign.LevelCfg) {
  const authoredDemon = stage.Level === 13 || stage.Level === 14;
  if (authoredDemon || stage.Level === 23) {
   const source = read('authoring/worlds/stages/A-' + stage.Level + '.json');
   assert.deepEqual(source.config.WaveCfg, stage.WaveCfg);
   assert.equal(source.sourceRevision, hash(JSON.stringify(stage)));
  }
  for (const wave of stage.WaveCfg) {
   const timed = (wave.SpawnTimeline || []).map(row => row.unitId);
   const legacy = Object.values(legacyQueue(wave.RefreshSoldierKind || []))
    .flatMap(groups => groups.map(group => group.id));
   const baseId = id => Fighting.canonicalId(settings, stage.EnemyProfiles?.[id]?.baseId || id);
   const label = 'Stage ' + stage.Level + ', Wave ' + wave.Wave;
   if (authoredDemon) {
    assert(timed.map(baseId).includes(carapace.profiles.guardian), label + ' needs Carapace Guardian fodder');
   }
   for (const id of [...timed, ...legacy].map(baseId)) {
    if (id === -1) continue;
    const family = Fighting.familyFor(settings, id);
    if (family === hellgate) assert.equal(id, hellgate.profiles.wrecker, label);
    if (family === carapace) assert.equal(id, carapace.profiles.guardian, label);
    if (authoredDemon && Kingdoms.resolve(id, units, settings) === 'demon' && Classes.resolve(settings, id) === 'normal') {
     assert.notEqual(Fighting.roleOf(settings, id), 'fighter', label + ' uses Fighter fodder');
    }
   }
  }
 }
});

test('campaign: every experiment uses the same beta stage limit and preserves the full table',()=>{
 const source=fs.readFileSync(path.join(root,'assets/_script/KinghtFallDataMgr.js'),'utf8');
 for(const assignment of ['A','B','C','D']){
  let finished=0,released=0;
  const loads=[],exports={},cc={JsonAsset:function JsonAsset() {}};
  const dependencies={
   PlayerMgr:{PlayerMgr:{getInstance:()=>({getAbType:()=>assignment})}},
   ResourceMgr:{ResourceMgr:{getInstance:()=>({
    loadRes(bundle,name,type,loaded){
     loads.push([bundle,name,type]);assert.equal(bundle,'KinghtFallConfig');
     loaded({json:campaign,decRef(){released++;}});
    }
   })}},
  };
  vm.runInNewContext(source,{exports,cc,require:name=>dependencies[name]});
  const manager=exports.KinghtFallDataMgr.getInstance();
  manager.preload(()=>{assert.equal(manager.data.LevelCfg,campaign.LevelCfg);finished++;});
  assert.equal(campaign.GameTools.campaignStageLimit,14);
  assert.deepEqual(manager.getLevelCfgList(),campaign.LevelCfg.slice(0,14));
  assert.equal(manager.getLevelCfgById(14),campaign.LevelCfg[13]);
  for(let stage=15;stage<=26;stage++)assert.equal(manager.getLevelCfgById(stage),undefined);
  manager.data={...campaign,GameTools:{...campaign.GameTools}};
  delete manager.data.GameTools.campaignStageLimit;
  assert.equal(manager.getLevelCfgList(),campaign.LevelCfg);
  assert.equal(manager.getLevelCfgById(24),campaign.LevelCfg[23]);
  assert.deepEqual(loads,[['KinghtFallConfig','GameJsonCfg',cc.JsonAsset]]);
  assert.equal(finished,1);assert.equal(released,1);
 }
});
