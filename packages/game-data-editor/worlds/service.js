'use strict';
const StageNames=require('./stage-names');
const StageBiome=require('./stage-biome');
const SpawnGroups=require('./spawn-groups');
const StageLayoutEdit=require('./stage-layout-edit');
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),url=require('url');
const UnitCatalog=require('./unit-catalog');
const CardData=require('../units/card-data');
const WaveCounts=require('./wave-counts');
const {activeStages}=require('../lib/campaign-stages');
const UnitLibrary=require('../../hkd-characters/lib/unit-library');
const M=require('./model'),L=require('./legacy'),P=require('./prefab'),B=require('./baker'),JSONDoc=require('../lib/json-document'),History=require('./history'),Library=require('./library'),Groups=require('./groups'),StageReplace=require('./stage-replace');
const campaignFile=L.configFile('A');
const clone=M.clone,equal=JSONDoc.equal,bytes=v=>Buffer.from(JSON.stringify(v,null,2)+'\n'),fingerprint=file=>fs.existsSync(file)?L.hash(fs.readFileSync(file)):null;
function safe(root,file){const absolute=path.resolve(root,file),relative=path.relative(root,absolute);if(!relative||relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))throw Error('Path leaves project');return absolute;}
function tree(directory){const result={};function visit(dir){if(!fs.existsSync(dir))return;for(const name of fs.readdirSync(dir)){const file=path.join(dir,name);if(fs.statSync(file).isDirectory())visit(file);else result[file]=fingerprint(file);}}visit(directory);return result;}
function retireMapTextureVariants(root, writes, originals, capture) {
 const directory = 'assets/resources/environment-textures';
 const changed = new Set();
 for (const write of writes) {
  if (!/\/(?:ground|objects)-[^/]+\.png\.meta$/.test(write.file)) continue;
  const png = writes.find(item => item.file === write.file.slice(0, -5));
  if (png && originals[png.file] === L.hash(png.bytes)) continue;
  changed.add(JSON.parse(write.bytes).uuid);
 }
 if (!changed.size) return [];
 const retired = [];
 for (const preset of ['medium', 'low']) {
  const folder = directory + '/' + preset;
  const absolute = safe(root, folder);
  if (!fs.existsSync(absolute)) continue;
  for (const name of fs.readdirSync(absolute)) {
   const match = /^([0-9a-f-]{36})_\d+x\d+\.webp(?:\.meta)?$/.exec(name);
   if (!match || !changed.has(match[1])) continue;
   const file = folder + '/' + name;
   capture(file);
   if (originals[file] !== null) retired.push({file, bytes: null});
  }
 }
 return retired;
}
function id(prefix){return prefix+'-'+crypto.randomBytes(6).toString('hex');}
function validJournal(journal){
 if(!journal||!['prepared','recovery-required','committed','rolled-back'].includes(journal.status)||!Array.isArray(journal.files))return false;
 const files=new Set(),hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
 return journal.files.every(entry=>entry&&typeof entry.file==='string'&&entry.file&&!files.has(entry.file)&&files.add(entry.file)&&(entry.before===null||hash(entry.before))&&(entry.after===null||hash(entry.after))&&(entry.before!==null||entry.after!==null));
}
// Keep the previous complete copy intact when a write fails or the editor stops.
function atomicWrite(file,content,beforeReplace,purpose='write'){
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const temp=file+'.hkd-'+purpose+'-'+process.pid+'-'+id('temp');
 try{fs.writeFileSync(temp,content,{flag:'wx'});if(beforeReplace)beforeReplace();fs.renameSync(temp,file);}
 finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
}
function stageFields(stage,map){
 const fields=P.unlocks(stage);
 const groups=SpawnGroups.runtimeGroups(stage);
 if(groups.length||Object.prototype.hasOwnProperty.call(stage.config,'SpawnGroups'))fields.SpawnGroups=groups;
 if(map.id.startsWith('map-'))fields.Map='Generated/Maps/'+map.id+'/thumbnail';
 return Object.assign(fields,{EnvironmentMapId:map.id,EnvironmentBiome:StageBiome.value(stage.config,map),StageLayoutId:stage.id,prefab:'Generated/Stages/'+stage.id});
}
function stageForSave(doc,latest,map){
 if(!latest)throw Error('Stage was removed. Your draft is retained.');
 const base=doc.original.config,stage=clone(doc.data),sourceRevision=L.hash(JSON.stringify(latest));
 if(sourceRevision===doc.original.sourceRevision){stage.sourceRevision=sourceRevision;return stage;}
 const conflict=fields=>Error('Stage '+stage.id+' changed on disk at '+fields.join(' / ')+'. Review the saved value and your draft. Your draft is retained.');
 stage.config=JSONDoc.merge(base,stage.config,latest,conflict);
 for(const [key,value] of Object.entries(stageFields(stage,map))){
  if(!equal(base[key],latest[key])&&!equal(value,latest[key]))throw conflict([key]);
 }
 stage.sourceRevision=sourceRevision;
 return stage;
}
function freeze(value){if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.keys(value).forEach(key=>freeze(value[key]));Object.freeze(value);}return value;}
function localizedStageName(root,name){const key=/^\[\[loc:(.+)\]\]$/.exec(name||'');if(!key)return name;const entry=(L.read(root,'assets/resources/localization/catalog.json').entries||{})[key[1]];return entry&&entry.en||name;}
class Service{
 // Preview saved artwork without replacing an open stage or its gameplay draft.
 // The authoring index can outlive an external visual configuration edit.
 previewConfig(_variant,{readOnly=false}={}){
  if(this.options.previewConfig){const draft=this.options.previewConfig(readOnly);if(draft&&draft.BuildEnum)return draft;}
  const stat=fs.statSync(path.join(this.root,campaignFile)),revision=stat.mtimeMs+':'+stat.ctimeMs+':'+stat.size,previous=this._previewConfig;
  if(previous&&previous.revision===revision)return previous.value;
  const value=L.read(this.root,campaignFile);this._previewConfig={revision,value};return value;
 }
 constructor(root,options){this.root=path.resolve(root);L.invalidateScripts(this.root);this.options=options||{};this.artifacts=this.options.artifacts||path.join(os.homedir(),'Documents','Codex Artifacts','HeroKingdomDefense','world-builder',L.hash(this.root.toLowerCase()).slice(0,16));if(path.relative(this.root,this.artifacts).split(path.sep)[0]!=='..'&&!path.isAbsolute(path.relative(this.root,this.artifacts)))throw Error('Backups must be outside project');this.version=1;this.docs={};this.stagedAssets=new Map();this.undo=[];this.redo=[];this.busy=false;this.indexData=null;this.images={};this.sources={};this.recovery=path.join(this.artifacts,'drafts.json');this.hadRecovery=fs.existsSync(this.recovery);this.recoveryRevision=fingerprint(this.recovery);this.recoveryBackup=null;this.stageValidation=null;this.stageClipboard=null;}
 index(){if(!this.indexData){this.stageValidation=null;this.indexData=L.index(this.root);this.images=this.indexData.images||{};const folder=path.join(this.root,'authoring/worlds/maps');if(fs.existsSync(folder))for(const file of fs.readdirSync(folder).filter(f=>f.endsWith('.json'))){const value=L.read(this.root,path.relative(this.root,path.join(folder,file)));const old=this.indexData.maps.find(m=>m.id===value.id),metadata={name:value.name,biome:value.biome,archived:value.archived===true};if(old)Object.assign(old,metadata);else this.indexData.maps.push({id:value.id,...metadata,path:null,images:{}});}for(const doc of Object.values(this.docs))if(doc.key.startsWith('map:')&&doc.original===null&&!this.indexData.maps.some(m=>m.id===doc.data.id))this.indexData.maps.push({id:doc.data.id,name:doc.data.name,biome:doc.data.biome,path:null,images:{}});this.indexData.library=L.loadLibrary(this.root).concat(require('./animated-objects').catalog(this.root,this.images));for(const a of this.stagedAssets.values())if(!this.indexData.library.some(existing=>existing.id===a.id))this.indexData.library.push(a);}return this.indexData;}
 stageCatalog(){const index=this.index();return index.stages.slice(0,activeStages(index.documents.A).length).map(row=>{
  const doc=this.docs['stage:'+row.id],file='authoring/worlds/stages/'+row.id+'.json',layout=doc?doc.data:/^A-\d+$/.test(row.id)&&fs.existsSync(path.join(this.root,file))?L.read(this.root,file):null;
  // Match loadStage's current layout without loading every stage, creating a
  // draft, or persisting anything while the map editor browses its usage.
  return Object.assign(clone(row),layout?{mapId:layout.mapId}:null,doc&&doc.data.config&&typeof doc.data.config.Name==='string'?{name:doc.data.config.Name}:null,doc&&doc.data.config&&Array.isArray(doc.data.config.WaveCfg)?{waves:doc.data.config.WaveCfg.length}:null,{dirty:!!(doc&&!equal(doc.data,doc.original))});
 });}
 catalog(){const index=this.index(),catalog=L.read(this.root,'assets/resources/localization/catalog.json');const text=value=>{const key=/^\[\[loc:(.+)\]\]$/.exec(value||'');const entry=key&&(catalog.entries||{})[key[1]];return entry&&entry.en||value;};const validation=require('../lib/asset-validation'),unitAssets=require('../lib/unit-assets');const buildingLooks={};for(let kind=1;kind<=6;kind++)buildingLooks[kind]=unitAssets.describe(this.root,{type:'building',id:String(kind)});const unitIcon=key=>{try{return url.pathToFileURL(validation.imported(this.root,'resources',key,'sprite').file).href;}catch(_){return null;}};
  const charactersFile='assets/resources/characters/catalog.json',characters=fs.existsSync(path.join(this.root,charactersFile))?L.read(this.root,charactersFile):null;
  const config=index.documents.A,unitPower=CardData.stagePowerSource(config,unitAssets.combatMetadata(this.root,characters,config.GameTools));
  const units=UnitCatalog.rows(config,catalog,unitIcon,characters,UnitLibrary.customSources(this.root),unit=>unitPower.descriptors[unit.ID]);
  const battleTasks=require('../lib/stage-tasks').catalog(index.documents.A,text);
  const interval=Number(index.documents.A.ParameterCfg['60018'].Value)||.5;
  const waveCountTargets=WaveCounts.referenceTotals(index.documents.A.LevelCfg,interval);
  return {version:this.version,buildingLooks,maps:this.mapCatalog(),stages:this.stageCatalog().map(s=>Object.assign({},s,{name:text(s.name)})),library:index.library,units,unitPower,battleTasks,interval,waveCountTargets,recovery:this.hadRecovery||this.recoveries().length>0,recoveries:this.recoveries(),images:this.images,collections:Library.summary(this)};}
 availableMaps(){return this.index().maps.filter(map=>map.archived!==true);}
 mapCatalog(){
  const index=this.index(),stages=index.stages||[],count=activeStages(index.documents?.A).length;
  const mapId=row=>this.docs['stage:'+row.id]?.data.mapId||row.mapId;
  const active=new Set(stages.slice(0,count).map(mapId)),disabled=new Set(stages.slice(count).map(mapId));
  return this.availableMaps().filter(map=>!disabled.has(map.id)||active.has(map.id)).map(map=>{
   const value=this.docs['map:'+map.id]?.data||map;
   return {id:map.id,name:value.name,biome:value.biome,thumbnail:this.thumbnail(map.id)};
  });
 }
 unitPreview(request){const id=Number(request&&request.id),config=this.index().documents.A,unit=(config.SoldierCfg||{})[id];if(!Number.isSafeInteger(id)||!unit||!unit.prefab||[90011,90012].includes(id))throw Error('Choose a spawnable unit.');const data=require('../lib/unit-assets').describe(this.root,{type:'enemy',id,documents:{A:{data:config}},noShared:true});data.visual=clone((config.GameTools&&config.GameTools.visuals||{})[data.key]||{});return data;}
 thumbnail(mapId){const file='assets/KinghtFallIconMap/Generated/Maps/'+mapId+'/thumbnail.png';return fs.existsSync(path.join(this.root,file))?url.pathToFileURL(path.join(this.root,file)).href:null;}
 shadowSettings(){const c=this.previewConfig('A',{readOnly:true});return require('../../../assets/_script/BuildingDropShadow').settings(c.GameTools&&c.GameTools.buildingShadows&&c.GameTools.buildingShadows.global);}
 loadMap(mapId){this.index();const key='map:'+mapId;if(!this.docs[key]){if(!/^[A-Za-z0-9_-]+$/.test(mapId))throw Error('Invalid map identifier');const file='authoring/worlds/maps/'+mapId+'.json';const saved=fs.existsSync(path.join(this.root,file)),entry=this.indexData.maps.find(m=>m.id===mapId);if(!saved&&!entry)throw Error('This map was deleted or is no longer available. Refresh the map list.');const data=saved?L.read(this.root,file):L.adaptMap(this.root,mapId,entry);data.images=this.images;this.docs[key]={key,file,original:clone(data),data,revision:fingerprint(path.join(this.root,file)),dependencies:data.legacy?{["assets/KinghtFallIconMap/"+data.legacy.prefab+".prefab"]:fingerprint(path.join(this.root,'assets/KinghtFallIconMap/'+data.legacy.prefab+'.prefab'))}:{}};}return this.docs[key];}
 loadStage(stageId){this.index();const key='stage:'+stageId;if(!this.docs[key]){const parts=/^A-(\d+)$/.exec(stageId);if(!parts)throw Error('Invalid stage');const level=Number(parts[1]);if(!Number.isSafeInteger(level)||level<1||stageId!=='A-'+level)throw Error('Choose a canonical stage identifier.');const config=L.read(this.root,campaignFile).LevelCfg.find(s=>s.Level===level);if(!config)throw Error('Stage was removed');const file='authoring/worlds/stages/'+stageId+'.json';const data=fs.existsSync(path.join(this.root,file))?L.read(this.root,file):L.adaptStage(this.root,'A',level,config);data.config=clone(config);data.sourceRevision=L.hash(JSON.stringify(config));StageNames.refreshTowers(StageNames.refreshPaths(data));this.docs[key]={key,file,original:clone(data),data,revision:fingerprint(path.join(this.root,file))};this.loadMap(data.mapId);}return this.docs[key];}
 loadGroups(){return Library.load(this);}
 doc(key){if(key===Library.KEY)return this.loadGroups();return key.startsWith('map:')?this.loadMap(key.slice(4)):this.loadStage(key.slice(6));}
 snapshot(key,detachedValue,{placementPreview=false,waveIndex,layoutOnly=false,previewRevision,reuseValidation=layoutOnly}={}){
  const doc=this.doc(key),value=detachedValue===undefined?doc.data:detachedValue,stage=key.startsWith('stage:');
  const issues=key===Library.KEY?Groups.validate(value,this.assetTable()):key.startsWith('map:')?M.validateMap(value,this.assetTable()):this.stageIssues(value,this.loadMap(value.mapId).data,undefined,reuseValidation);
  let artwork={};
  if(stage&&!layoutOnly&&waveIndex===undefined){
   const preview=require('./building-preview'),previous=previewRevision&&preview.cached(this,previewRevision);
   const current=preview.describe(this,value,{buildingLevels:true,barracksTypes:!placementPreview});
   artwork=previous?{buildingPreviewPatch:preview.patch(previous,current)}:{buildingPreview:current};
  }
  const content=layoutOnly?{}:waveIndex===undefined?{
   value:clone(value),stageName:stage?localizedStageName(this.root,value.config&&value.config.Name):undefined,
   globalShadowSettings:key===Library.KEY?undefined:this.shadowSettings(),
   ...artwork
  }:{waveIndex,wave:clone(value.config.WaveCfg[waveIndex])};
  return {version:this.version,key,...content,unitCatalogRevision:this.unitCatalogRevision||0,
   stageClipboard:this.stageClipboard?clone(this.stageClipboard.metadata):null,dirty:!equal(value,doc.original),
   canUndo:this.undo.some(x=>x.key===key),canRedo:this.redo.some(x=>x.key===key),issues,
   sharedMapDraft:stage?this.stageSaveContext(value,issues,reuseValidation):null,busy:this.busy,affected:key.startsWith('map:')?this.affected(value.id):[],
   drafts:Object.values(this.docs).filter(d=>!equal(d.data,d.original)).map(d=>d.key),collections:Library.summary(this),recoveryBackup:this.recoveryBackup};
 }
 stageSaveContext(stage,issues,reuseValidation){
  const map=this.loadMap(stage.mapId);if(equal(map.data,map.original))return null;
  const affected=Array.from(new Set(this.affected(stage.mapId).concat(stage.id))),otherDrafts=affected.filter(id=>id!==stage.id&&this.docs['stage:'+id]&&!equal(this.docs['stage:'+id].data,this.docs['stage:'+id].original));
  return {key:map.key,name:map.data.name||map.data.id,savedMapAvailable:map.original!==null,affected,stageOnlyIssues:map.original===null?['Save the new shared map with this stage.']:this.stageIssues(stage,map.original,undefined,reuseValidation),combinedIssues:Array.from(new Set(issues.concat(M.validateMap(map.data,this.assetTable()),otherDrafts.length?['Other linked stages have unsaved drafts: '+otherDrafts.join(', ')+'. Save those stages first.']:[])))};
 }
 stageIssues(stage,map,context,reuseValidation=false){
  const index=context?context.index:this.index(),issues=M.validateStage(stage,map,index.documents.A.SoldierCfg),schema=require('../lib/schema'),
   content=context?context.catalogContent:fs.readFileSync(path.join(this.root,'assets/resources/localization/catalog.json')),catalogRevision=L.hash(content),
   signature=i=>JSON.stringify([i.doc,i.path,i.message]);
  let baseline=context?null:this.stageValidation;
  if(!baseline||baseline.index!==index||baseline.catalogRevision!==catalogRevision){
   const documents={catalog:{data:JSON.parse(content.toString('utf8').replace(/^\uFEFF/,''))},overrides:{data:index.documents.A.GameTools||{}}};
   documents.A={data:index.documents.A};
   // Signatures exclude severity; schema changes only severity for a touched path.
   baseline={index,catalogRevision,documents,stageConfigs:new Map(),signatures:new Set(schema.validate(documents,[]).map(signature))};
   if(!context)this.stageValidation=baseline;
  }
  // Placement edits can share the same configuration and unlocks across IPC.
  // Keep checking map bounds above and reuse the campaign schema result.
  const unlocks=P.unlocks(stage),configRevision=JSON.stringify(stage.config);
  let checked=reuseValidation&&!context&&baseline.stageConfigs.get(stage.id);
  if(!checked||checked.id!==stage.id||checked.configRevision!==configRevision||!equal(checked.unlocks,unlocks)){
   const base=index.documents[stage.variant],rows=base.LevelCfg.slice(),at=rows.findIndex(s=>s.Level===stage.level);
   if(at<0)throw Error('Stage was removed. Refresh before editing.');
   const original=rows[at],changes=[{doc:stage.variant,path:['LevelCfg',at]}];
   rows[at]=Object.assign(clone(stage.config),unlocks,{prefab:'Generated/Stages/'+stage.id});
   const documents=Object.assign({},baseline.documents);
   documents[stage.variant]={data:Object.assign(Object.create(null),base,{LevelCfg:rows})};
   const actual=JSONDoc.diff(original,rows[at]).map(c=>['LevelCfg',at].concat(c.path)),
    overlap=(a,b)=>a.slice(0,Math.min(a.length,b.length)).every((v,i)=>String(v)===String(b[i]));
   const errors=schema.validate(documents,changes)
    .filter(i=>i.severity==='error'&&(!baseline.signatures.has(signature(i))||i.doc===stage.variant&&actual.some(p=>overlap(p,i.path))))
    .map(issue=>{
     const [table,index,section,waveIndex,schedule,groupIndex,field]=issue.path;
     if(issue.doc!==stage.variant||table!=='LevelCfg'||index!==at||section!=='WaveCfg')return issue.message;
     if(!Number.isInteger(waveIndex))return M.stageIssue(stage,'Waves · '+issue.message);
     let location='Waves · Wave '+(waveIndex+1);
     if(Number.isInteger(groupIndex)&&(schedule==='SpawnTimeline'||schedule==='RefreshSoldierKind')){
      location+=' · Group '+(groupIndex+1);
      const entry=stage.config.WaveCfg[waveIndex]?.[schedule]?.[groupIndex];
      const spawnId=entry?.spawnId;
      if(Number.isSafeInteger(spawnId))location+=' · Spawn ID '+spawnId;
      if(field)location+=' · '+field;
     }
     return M.stageIssue(stage,location+' — '+issue.message);
    });
   checked={id:stage.id,configRevision,unlocks,errors};
   if(!context)baseline.stageConfigs.set(stage.id,checked);
  }
  issues.push(...checked.errors);
  issues.push(...require('./stage-thumbnails').issues(this,stage.config,index.documents.A.SoldierCfg));
  return Array.from(new Set(issues));
 }
 assetTable(){return this.index().library.reduce((r,a)=>(r[a.id]=a,r),{});}
 unitRadius(id){const cfg=this.index().documents.A.SoldierCfg[id];if(!cfg||!cfg.prefab)throw Error('Choose a unit.');const info=require('../lib/map-assets').model(L.read(this.root,'assets/KinghtFallEnemy/'+cfg.prefab+'.prefab')),center=info.byId[info.root].position;let radius=8;for(const shape of info.colliders.filter(c=>c.active&&!c.sensor))for(const p of shape.points)radius=Math.max(radius,Math.hypot(p.x-center.x,p.y-center.y));return {radius:Math.ceil((radius+2)/4)*4};}
 expect(version){if(this.busy)throw Error('A save is in progress. Your draft is retained.');if(version!==this.version)throw Error('Another panel changed the shared draft. Refresh and try again.');}
 copyStage(request){
  this.expect(request.version);if(!/^stage:A-\d+$/.test(request.key))throw Error('Choose a stage to copy.');
  const value=clone(this.doc(request.key).data),metadata={key:request.key,id:value.id,variant:value.variant,level:value.level,name:value.name};
  // Copy is an in-memory snapshot, not a draft edit or a project save. Later
  // source edits and caller mutations must never change what will be pasted.
  this.stageClipboard=freeze({metadata,value});return this.snapshot(request.key);
 }
 pasteStage(request){
  this.expect(request.version);if(!/^stage:A-\d+$/.test(request.key))throw Error('Choose a destination stage.');
  if(!this.stageClipboard)throw Error('Copy a stage before pasting.');
  const destination=this.doc(request.key).data,value=StageReplace.replace(destination,this.stageClipboard.value,'stage');
  return this.change({key:request.key,version:request.version,value});
 }
 replaceStage(request){
  this.expect(request.version);
  if(!StageReplace.canonicalStageKey(request.key))throw Error('Choose the current destination stage.');
  if(!StageReplace.canonicalStageKey(request.sourceKey))throw Error('Choose a source stage to copy from.');
  if(request.key===request.sourceKey)throw Error('Choose a different source stage.');
  const selected=StageReplace.sections(request.sections);
  const rows=this.index().stages;
  if(!rows.some(row=>'stage:'+row.id===request.key)||!rows.some(row=>'stage:'+row.id===request.sourceKey))throw Error('The selected stage was removed. Refresh and choose it again.');
  const destination=this.doc(request.key).data,source=this.doc(request.sourceKey).data,planned=StageReplace.plan(destination,source,selected);
  // Exercise the same read-only validation and preview readers before publishing
  // the draft: malformed source data must not fail after history or recovery writes.
  this.snapshot(request.key,planned.value);
  const snapshot=this.change({key:request.key,version:request.version,value:planned.value});
  snapshot.result=Object.assign({},snapshot.result,{replacementInfo:planned.info});return snapshot;
 }
 change(request){
  this.expect(request.version);const doc=this.doc(request.key),value=clone(request.value);if(request.key.startsWith('stage:'))StageNames.refreshTowers(StageNames.refreshPaths(value));
  if(value.id!==doc.data.id||request.key.startsWith('stage:')&&(['variant','level'].some(key=>value[key]!==doc.data[key])||!value.config||value.config.Level!==doc.data.config.Level))throw Error('Identifiers cannot be changed');
  const options={previewRevision:request.previewRevision,reuseValidation:true};
  if(equal(value,doc.data))return this.snapshot(request.key,undefined,options);
  // Renames and rendering settings leave legacy collision representation alone.
  const nameOnly=value.name!==doc.data.name&&equal(Object.assign({},doc.data,{name:value.name}),value);
  if(request.key.startsWith('map:')&&!nameOnly&&!M.hasGlobalBlockers(value)&&!M.sameMapOutsideRendering(doc.data,value))value.blockerMask=clone(M.mapBlockerRegions(doc.data));
  this.recordChange(doc,value);
  return this.snapshot(doc.key,undefined,options);
 }
 changeWave({key,version,waveIndex,wave,intermediateWaves=[]}){
  this.expect(version);
  if(typeof key!=='string'||!key.startsWith('stage:'))throw Error('Select a stage before editing a wave.');
  const doc=this.doc(key),waves=doc.data.config.WaveCfg;
  const previous=Array.isArray(waves)&&Number.isInteger(waveIndex)&&waves[waveIndex];
  if(!previous||!Array.isArray(intermediateWaves)){
   throw Error('The wave changed. Select it again before editing.');
  }
  let current=previous;
  const values=[];
  for(const proposed of intermediateWaves.concat([wave])){
   if(!proposed||typeof proposed!=='object'||Array.isArray(proposed)||proposed.Wave!==previous.Wave||proposed.id!==previous.id){
    throw Error('The wave changed. Select it again before editing.');
   }
   if(equal(current,proposed))continue;
   const WaveCfg=waves.slice();
   current=WaveCfg[waveIndex]=clone(proposed);
   values.push({...doc.data,config:{...doc.data.config,WaveCfg}});
  }
  if(values.length)this.recordChanges(doc,values);
  return this.snapshot(key,undefined,{waveIndex});
 }
 editStageLayout({key,version,mapId,edit}){
  this.expect(version);
  if(typeof key!=='string'||!key.startsWith('stage:'))throw Error('Select a stage before moving placements.');
  const doc=this.doc(key);
  if(doc.data.mapId!==mapId)throw Error('The stage map changed while you were dragging.');
  const map=this.loadMap(mapId).data,interval=Number(this.index().documents.A.ParameterCfg?.['60018']?.Value)||.5;
  const next=StageLayoutEdit.apply(doc.data,edit,true,{map,interval});
  if(next!==doc.data)this.recordChange(doc,next);
  return this.snapshot(key,undefined,{layoutOnly:true});
 }
 recordChange(doc,value){
  this.recordChanges(doc,[value]);
 }
 recordChanges(doc,values){
  let previous=doc.data;
  const history=values.map(value=>{
   const edits=History.diff(previous,value);previous=value;
   return {key:doc.key,edits};
  });
  for(const entry of history)this.undo.push(entry);
  this.redo=this.redo.filter(item=>item.key!==doc.key);
  doc.data=previous;this.version+=history.length;this.persist();
 }
 history(request,redo){
  this.expect(request.version);
  const from=redo?this.redo:this.undo,to=redo?this.undo:this.redo;
  const options={previewRevision:request.previewRevision,reuseValidation:true};
  let at=from.length-1;
  while(at>=0&&from[at].key!==request.key)at--;
  if(at>=0){
   const change=from.splice(at,1)[0],doc=this.doc(request.key),value=clone(doc.data);
   History.apply(value,change.edits,redo);
   doc.data=value;to.push(change);this.version++;this.persist();
  }
  return this.snapshot(request.key,undefined,options);
 }
 refresh(request){this.expect(request.version);L.invalidateScripts(this.root);require('../lib/unit-assets').invalidate();this._previewConfig=null;const removed=new Set();for(const key of Object.keys(this.docs))if(equal(this.docs[key].data,this.docs[key].original)){delete this.docs[key];removed.add(key);}this.undo=this.undo.filter(e=>!removed.has(e.key));this.redo=this.redo.filter(e=>!removed.has(e.key));this.indexData=null;this.palette=null;this.sources={};this.version++;const maps=this.availableMaps(),key=request.key.startsWith('map:')&&!this.docs[request.key]&&!maps.some(m=>'map:'+m.id===request.key)?'map:'+maps[0].id:request.key;return this.snapshot(key);}
 discard(request){this.expect(request.version);const doc=this.doc(request.key);if(doc.original===null){const references=Object.values(this.docs).filter(d=>d.key.startsWith('stage:')&&d.data.mapId===doc.data.id).map(d=>d.key.slice(6));if(references.length)throw Error('This new map is used by stage drafts '+references.join(', ')+'. Choose another map for those stages before discarding it.');delete this.docs[doc.key];this.index().maps=this.index().maps.filter(m=>m.id!==doc.data.id);this.undo=this.undo.filter(x=>x.key!==doc.key);this.redo=this.redo.filter(x=>x.key!==doc.key);this.version++;this.persist();return this.snapshot('map:'+this.availableMaps()[0].id);}doc.data=clone(doc.original);this.undo=this.undo.filter(x=>x.key!==doc.key);this.redo=this.redo.filter(x=>x.key!==doc.key);this.version++;this.persist();return this.snapshot(doc.key);}
 create(request){this.expect(request.version);const mapId=id('map'),data=request.copy?clone(this.loadMap(request.copy).data):M.createMap(mapId,request.name,request.biome);data.id=mapId;data.blockerMask=clone(M.mapBlockerRegions(data));if(request.copy){delete data.legacy;delete data.archived;if(request.biome)data.biome=request.biome;}data.name=request.name||'New map';data.images=this.images;this.docs['map:'+mapId]={key:'map:'+mapId,file:'authoring/worlds/maps/'+mapId+'.json',original:null,data,revision:null};if(!this.index().maps.some(m=>m.id===mapId))this.index().maps.push({id:mapId,name:data.name,biome:data.biome,images:{}});this.version++;this.persist();return this.snapshot('map:'+mapId);}
 affected(mapId){return L.read(this.root,campaignFile).LevelCfg.filter(stage=>(stage.EnvironmentMapId||stage.prefab)===mapId).map(stage=>'A-'+stage.Level);}
 recoveries(){const folder=path.join(this.artifacts,'saves'),result=[];if(!fs.existsSync(folder))return result;for(const id of fs.readdirSync(folder)){const file=path.join(folder,id,'journal.json');if(!fs.existsSync(file))continue;let journal;try{journal=JSON.parse(fs.readFileSync(file,'utf8'));}catch(_){result.push({id,status:'invalid',files:0});continue;}if(!validJournal(journal)){result.push({id,status:'invalid',files:0});continue;}if(['committed','rolled-back'].includes(journal.status))continue;result.push({id,status:journal.status,files:journal.files.length});}return result.sort((a,b)=>a.id.localeCompare(b.id));}
 recoverTransaction(request){
  const item=this.recoveries()[0];
  if(!item)return this.snapshot(request.key);
  const folder=path.join(this.artifacts,'saves',item.id),file=path.join(folder,'journal.json');
  const invalid=()=>Error('Invalid recovery journal. Project files were not changed; inspect the preserved backup at '+file);
  let journal;
  try{journal=JSON.parse(fs.readFileSync(file,'utf8'));}
  catch(_){throw invalid();}
  if(!validJournal(journal))throw invalid();
  for(const entry of journal.files){
   const current=fingerprint(safe(this.root,entry.file));
   if(current!==entry.before&&current!==entry.after)throw Error('Concurrent change prevents automatic recovery: '+entry.file+'. Backups are preserved in '+folder);
   if(entry.before!==null&&fingerprint(path.join(folder,entry.file))!==entry.before)throw Error('Recovery backup is missing or changed: '+entry.file);
  }
  for(const entry of journal.files){
   const target=safe(this.root,entry.file),current=fingerprint(target);
   if(current===entry.before)continue;
   const conflict=()=>Error('Concurrent change during recovery: '+entry.file);
   if(current!==entry.after)throw conflict();
   if(entry.before===null)fs.unlinkSync(target);
   else{
    const restored=fs.readFileSync(path.join(folder,entry.file));
    if(L.hash(restored)!==entry.before)throw Error('Recovery backup is missing or changed: '+entry.file);
    atomicWrite(target,restored,()=>{
     if(fingerprint(target)!==entry.after)throw conflict();
    },'recover');
   }
  }
  journal.status='rolled-back';atomicWrite(file,bytes(journal));
  const removed=new Set();
  for(const key of Object.keys(this.docs))if(equal(this.docs[key].data,this.docs[key].original)){delete this.docs[key];removed.add(key);}
  this.undo=this.undo.filter(e=>!removed.has(e.key));this.redo=this.redo.filter(e=>!removed.has(e.key));
  this.indexData=null;this.palette=null;this.sources={};this.version++;
  return Object.assign(this.snapshot(request.key),{result:{recovered:true,files:journal.files.map(e=>e.file),backup:folder}});
 }
 persist(){
  const drafts=Object.values(this.docs).filter(d=>!equal(d.data,d.original)),before=fingerprint(this.recovery);
  if(this.recoveryRevision!==undefined&&before!==this.recoveryRevision)throw Error('The external recovery copy changed in another editor. Your in-memory draft is retained. Review '+this.recovery+' before continuing.');
  if(this.hadRecovery&&before!==null){
   const content=fs.readFileSync(this.recovery),backup=safe(this.artifacts,'draft-history/'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+id('unrestored')+'.json');
   atomicWrite(backup,content);
   if(fingerprint(backup)!==before||fingerprint(this.recovery)!==before)throw Error('Recovery changed while preserving its backup. Your in-memory draft is retained.');
   this.recoveryBackup=backup;
  }
  if(drafts.length){
   const content=bytes({version:1,project:this.root,docs:drafts,stagedAssets:this.index().library.filter(a=>a.stagedFile)});
   atomicWrite(this.recovery,content,()=>{
    if(fingerprint(this.recovery)!==before)throw Error('The external recovery copy changed while saving the draft. Your in-memory draft is retained.');
   });
  }else if(before!==null)fs.unlinkSync(this.recovery);
  this.recoveryRevision=fingerprint(this.recovery);this.hadRecovery=false;
 }
 recover(request){
  this.expect(request.version);
  if(this.recoveries().length)return this.recoverTransaction(request);
  const content=fs.readFileSync(this.recovery),revision=L.hash(content),recovery=JSON.parse(content.toString('utf8').replace(/^\uFEFF/,''));
  if(!recovery||recovery.project!==this.root)throw Error('Recovery belongs to another project');
  if(!Array.isArray(recovery.docs)||recovery.stagedAssets!==undefined&&!Array.isArray(recovery.stagedAssets)||(recovery.stagedAssets||[]).some(a=>!a||typeof a.id!=='string'||!a.id||typeof a.file!=='string'||!a.file||typeof a.stagedFile!=='string'||!a.stagedFile))throw Error('Invalid draft recovery. Keep the external recovery file for inspection.');
  const additions=[],keys=new Set();
  for(const saved of recovery.docs){
   if(!saved||typeof saved.key!=='string'||keys.has(saved.key)||!saved.data)throw Error('Invalid draft recovery. Keep the external recovery file for inspection.');
   keys.add(saved.key);let current;
   const match=/^map:([A-Za-z0-9_-]+)$/.exec(saved.key),stage=/^stage:(A-\d+)$/.exec(saved.key),
    file=match?'authoring/worlds/maps/'+match[1]+'.json':stage?'authoring/worlds/stages/'+stage[1]+'.json':saved.key===Library.KEY?Library.FILE:null,
    identifier=match?match[1]:stage?stage[1]:'groups';
   if(!file||saved.file!==file||saved.data.id!==identifier)throw Error('Invalid document identifier in draft recovery.');
   if(match&&saved.revision===null&&!this.index().maps.some(m=>m.id===saved.data.id)){
    current={original:null,revision:null};additions.push({id:saved.data.id,name:saved.data.name,biome:saved.data.biome,path:null,images:{}});
   }else current=this.doc(saved.key);
   if(current.revision!==saved.revision||!equal(current.original,saved.original))throw Error('Source changed since recovery. Keep the recovery file and resolve the source changes first.');
   if(current.data&&!equal(current.data,current.original)&&!equal(current.data,saved.data))throw Error('A current draft differs from recovery for '+saved.key+'. Save or discard that draft before recovering; both copies are retained.');
  }
  if(fingerprint(this.recovery)!==revision)throw Error('The external recovery copy changed during recovery. Refresh and try again.');
  for(const map of additions)this.index().maps.push(map);
  for(const asset of recovery.stagedAssets||[]){
   this.stagedAssets.set(asset.id,asset);if(!this.index().library.some(a=>a.id===asset.id))this.index().library.push(asset);
  }
  for(const saved of recovery.docs)this.docs[saved.key]=clone(saved);
  this.undo=this.undo.filter(e=>!keys.has(e.key));this.redo=this.redo.filter(e=>!keys.has(e.key));
  this.hadRecovery=false;this.recoveryRevision=revision;this.version++;return this.snapshot(request.key);
 }
 buildingCatalog(){
  this.index();if(this.palette)return this.palette;
  // Legacy map slots are placement examples, not separate upgrade levels.
  // Keep one complete authored family per type so placement retains all of its
  // gameplay references; the first-level model is a read-only preview concern.
  const names={1:'Main Hall',2:'Tower',3:'Barracks',4:'House',5:'Mill',6:'Wall / Gate'},items=new Map();
  for(const map of this.indexData.maps.filter(m=>m.path)){
   const stage=L.adaptStage(this.root,'A',1,Object.assign({},this.indexData.documents.A.LevelCfg[0],{prefab:map.id}));
   for(const building of stage.buildings)if(names[building.kind]&&!items.has(building.kind))items.set(building.kind,Object.assign(clone(building),{catalogId:map.id+'-'+building.id,name:names[building.kind]}));
   if(items.size===Object.keys(names).length)break;
  }
  this.palette=Array.from(items.values()).sort((a,b)=>a.kind-b.kind);return this.palette;
 }
 buildingPlacements(){return require('./building-palette').describe(this);}
 importImage(request){this.expect(request.version);const file=path.resolve(request.file);if(!/\.(png|jpe?g)$/i.test(file))throw Error('Choose PNG or JPEG');const buffer=fs.readFileSync(file);if(buffer.length>40*1024*1024)throw Error('Choose an image smaller than 40 MB');const hash=L.hash(buffer),assetId='custom-'+hash.slice(0,24),ext=/\.png$/i.test(file)?'.png':'.jpg';const asset={id:assetId,name:path.basename(file,path.extname(file)),category:'custom',biomes:M.BIOMES.slice(),file:'authoring/worlds/library/images/'+assetId+ext,width:request.width,height:request.height,anchor:{x:.5,y:0},depth:'world',sha256:hash,url:url.pathToFileURL(file).href,stagedFile:file};if(!Number.isInteger(asset.width)||!Number.isInteger(asset.height)||asset.width<1||asset.height<1||asset.width>16384||asset.height>16384)throw Error('Invalid image dimensions');if(asset.width*asset.height>16*1024*1024)throw Error('Resize this image to 16 megapixels or less (for example 4096 x 4096) before importing it.');const existing=this.index().library.find(a=>a.id===assetId);if(!existing){this.stagedAssets.set(assetId,asset);this.index().library.push(asset);}this.version++;return {version:this.version,asset:existing||asset};}
 source(prefab){if(!this.sources[prefab])this.sources[prefab]=L.inspect(this.root,prefab).data;return this.sources[prefab];}
 autoBlockers(request){return require('./auto-blockers').apply(this,request);}
 autoBlockerPreview(request){return require('./auto-blockers').preview(this,request);}
 favorite(request){return Library.favorite(this,request);}
 libraryAction(request){return Library.action(this,request);}
 group(request){return Library.get(this,request);}
 placeGroup(request){return Library.place(this,request);}
 saveLibrary(request){return Library.save(this,request);}
 async save(request){if(request.key===Library.KEY)return Library.save(this,request);this.expect(request.version);if(this.recoveries().length)throw Error('Recover the interrupted save before saving another draft.');const doc=this.doc(request.key),isMap=request.key.startsWith('map:'),mapDoc=isMap?doc:this.loadMap(doc.data.mapId),mapDirty=!equal(mapDoc.data,mapDoc.original),publishMap=isMap||request.includeMap===true,keepMapDraft=!publishMap&&mapDirty;
 if(equal(doc.data,doc.original)&&!(publishMap&&mapDirty))return Object.assign(this.snapshot(doc.key),{result:{saved:false,files:[]}});
 if(keepMapDraft&&mapDoc.original===null)throw Error('This stage uses a new unsaved map. Choose Save shared map changes in the stage save review.');
 // A stage can use its saved environment without publishing another panel's
 // draft. Including shared changes is an explicit, single transaction instead.
 const map=keepMapDraft?clone(mapDoc.original):mapDoc.data,library=keepMapDraft?L.loadLibrary(this.root):this.index().library,validationRevisions={};let validation=null,stageToSave;
 if(!isMap){
  const content=fs.readFileSync(safe(this.root,campaignFile));
  const documents={A:JSON.parse(content.toString('utf8').replace(/^\uFEFF/,''))};
  stageToSave=stageForSave(doc,documents.A.LevelCfg.find(stage=>stage.Level===doc.data.level),map);
  validationRevisions[campaignFile]=L.hash(content);
  const file='assets/resources/localization/catalog.json',catalogContent=fs.readFileSync(safe(this.root,file));
  validationRevisions[file]=L.hash(catalogContent);validation={index:Object.assign({},this.index(),{documents}),catalogContent};
 }
 const issues=isMap?M.validateMap(map,this.assetTable()):this.stageIssues(stageToSave,map,validation).concat(publishMap?M.validateMap(map,this.assetTable()):[]);if(issues.length)throw Error(issues.join('\n'));
 if(!publishMap)M.blockerFixtures(map);
 const affected=publishMap?Array.from(new Set(this.affected(map.id).concat(isMap?[]:[doc.data.id]))):[doc.data.id];for(const stageId of affected){const staged=this.docs['stage:'+stageId];if(publishMap&&staged&&staged!==doc&&!equal(staged.data,staged.original))throw Error('Stage '+stageId+' has an unsaved draft. Save or discard it before updating its shared map.');}
 const originals=Object.assign({},validationRevisions),capture=file=>{if(!Object.prototype.hasOwnProperty.call(originals,file))originals[file]=fingerprint(safe(this.root,file));};capture(doc.file);capture(mapDoc.file);for(const d of [doc,mapDoc]){if(fingerprint(safe(this.root,d.file))!==d.revision)throw Error('Authoring source changed on disk. Draft retained.');}for(const d of [doc,mapDoc])for(const file of Object.keys(d.dependencies||{})){if(fingerprint(safe(this.root,file))!==d.dependencies[file])throw Error('Source prefab changed since this draft was opened. Draft retained.');capture(file);}capture(campaignFile);capture('authoring/worlds/library/manifest.json');const generated=tree(path.join(this.root,'assets/KinghtFallIconMap/Generated'));for(const file of Object.keys(generated))originals[path.relative(this.root,file).split(path.sep).join('/')]=generated[file];if(map.legacy)capture('assets/KinghtFallIconMap/'+map.legacy.prefab+'.prefab');
 const stagePlans=Object.create(null),sourcePlans=Object.create(null);
 // Snapshot every linked layout and unembedded source before asynchronous baking.
 for(const stageId of affected){
  const stageFile='authoring/worlds/stages/'+stageId+'.json';capture(stageFile);
  const stage=!isMap&&stageId===doc.data.id?stageToSave:fs.existsSync(safe(this.root,stageFile))?L.read(this.root,stageFile):null;
  if(!stage)continue;
  const sources=stage.templates||{},embedded=new Set(Object.keys(sources));
  for(const b of stage.buildings.concat(stage.specials))if(!embedded.has(b.template.prefab)){
   const prefab=b.template.prefab,file='assets/KinghtFallIconMap/'+prefab+'.prefab';
   if(!sourcePlans[prefab]){
    capture(file);sourcePlans[prefab]=L.inspect(this.root,prefab);
    if(sourcePlans[prefab].revision!==originals[file])throw Error('Building source changed while preparing this save. Draft retained.');
   }
   if(b.template.revision&&sourcePlans[prefab].revision!==b.template.revision)throw Error('Building source changed since this layout was opened. Draft retained.');
   if(!sources[prefab])sources[prefab]=clone(sourcePlans[prefab].data);
  }
  stage.templates=sources;stagePlans[stageId]=stage;
 }
 const previousSize=mapDoc.original&&mapDoc.original.size;
 if(publishMap&&previousSize&&(map.size.width<previousSize.width||map.size.height<previousSize.height)){
  let legacyLevels;
  for(const stageId of affected){
   let stage=stagePlans[stageId];
   if(!stage){
    const level=Number(stageId.slice(2));
    if(!legacyLevels)legacyLevels=L.read(this.root,campaignFile).LevelCfg;
    const config=legacyLevels.find(s=>s.Level===level);
    if(!config)throw Error('Stage '+stageId+' was removed. Refresh before saving.');
    stage=L.adaptStage(this.root,'A',level,config);
   }
   const {outsideMap}=M.stagePlacementIssues(stage,map);
   if(outsideMap.length)throw Error([
    'Stage '+stageId+' has enabled placements outside the resized map.',
    ...outsideMap,
    'Keep a larger map or move the listed placements before shrinking it. Your draft is retained.',
   ].join('\n'));
  }
 }
 if(fingerprint(safe(this.root,doc.file))!==doc.revision)throw Error('Authoring source changed on disk. Draft retained.');
 this.busy=true;try{const baked=await B.bake(this.root,map,library,{artifacts:this.artifacts,render:this.options.render,shadowSettings:this.shadowSettings()});const writes=baked.writes.slice();
 // Atlas pixels can move even when a rebake keeps the UUID and dimensions.
 // Remove the old reduced pages in the same save so runtime uses the original.
 writes.push(...retireMapTextureVariants(this.root, baked.writes, originals, capture));
 if(publishMap||!keepMapDraft&&mapDoc.revision===null){
  const serialized=clone(map);delete serialized.images;writes.push({file:mapDoc.file,bytes:bytes(serialized)});
 }
 const manifest=L.read(this.root,'authoring/worlds/library/manifest.json'),used=new Set();for(const l of map.layers)for(const o of l.objects)if(o.assetId)used.add(o.assetId);for(const layer of M.groundLayers(map)){if(layer.baseAsset)used.add(layer.baseAsset);for(const s of layer.strokes||[])for(const id of require('./terrain').strokeAssets(s))used.add(id);for(const o of layer.images||[])used.add(o.assetId);}for(const tile of map.ground.foundation.tiles||[])used.add(tile.assetId);for(const a of library.filter(a=>a.stagedFile&&used.has(a.id))){const imported=fs.readFileSync(a.stagedFile);if(L.hash(imported)!==a.sha256)throw Error('Imported source changed. Import it again.');capture(a.file);writes.push({file:a.file,bytes:imported});const record=clone(a);delete record.url;delete record.stagedFile;const existing=manifest.assets.find(x=>x.id===a.id);if(existing)Object.assign(existing,record);else manifest.assets.push(record);}const manifestText=fs.readFileSync(safe(this.root,'authoring/worlds/library/manifest.json'),'utf8');writes.push({file:'authoring/worlds/library/manifest.json',bytes:Buffer.from(JSONDoc.patch(manifestText,JSON.parse(manifestText.replace(/^\uFEFF/,'')),manifest))});
 if(publishMap&&map.legacy){const file='assets/KinghtFallIconMap/'+map.legacy.prefab+'.prefab',original=L.read(this.root,file);writes.push({file,bytes:bytes(P.replaceEnvironment(this.root,original,map,baked))});}
 const configText=fs.readFileSync(safe(this.root,campaignFile),'utf8'),before=JSON.parse(configText.replace(/^\uFEFF/,'')),after=clone(before);
 for(const stageId of affected){const stage=stagePlans[stageId],stageFile='authoring/worlds/stages/'+stageId+'.json';if(!stage){const legacy=after.LevelCfg.find(s=>s.Level===Number(stageId.slice(2)));if(legacy){legacy.EnvironmentMapId=map.id;legacy.EnvironmentBiome=StageBiome.value(legacy,map);}continue;}const at=after.LevelCfg.findIndex(s=>s.Level===stage.level);if(at<0)throw Error('Stage was removed');if(!isMap&&stageId===doc.data.id&&L.hash(JSON.stringify(before.LevelCfg[at]))!==stage.sourceRevision)throw Error('Stage changed on disk. Refresh before saving.');const sources=stage.templates;const file='assets/KinghtFallIconMap/Generated/Stages/'+stage.id+'.prefab',runtime=clone(!isMap&&stageId===doc.data.id?stage.config:before.LevelCfg[at]);Object.assign(runtime,stageFields(Object.assign({},stage,{config:runtime}),map));after.LevelCfg[at]=runtime;stage.config=runtime;stage.sourceRevision=L.hash(JSON.stringify(runtime));writes.push({file,bytes:bytes(P.compact(P.compose(this.root,map,stage,baked,sources)))},{file:stageFile,bytes:bytes(stage)});const metaFile=file+'.meta';capture(metaFile);if(!fs.existsSync(safe(this.root,metaFile)))writes.push({file:metaFile,bytes:bytes({ver:'1.2.9',uuid:B.uuid('stage:'+stage.id),importer:'prefab',optimizationPolicy:'AUTO',asyncLoadAssets:false,readonly:false,subMetas:{}})});}
 if(stageToSave&&stageToSave.config.StageThumbnail){
  const thumbnails=require('./stage-thumbnails'),resource=stageToSave.config.StageThumbnail,file=thumbnails.filename(resource);
  capture(file);capture(file+'.meta');capture(thumbnails.FOLDER+'.meta');
  writes.push(...thumbnails.plan(this,resource));
 }
 if(!equal(before,after))writes.push({file:campaignFile,bytes:Buffer.from(JSONDoc.patch(configText,before,after))});
 // Sources observed before asynchronous baking must still match, including new files.
 const currentTree=tree(path.join(this.root,'assets/KinghtFallIconMap/Generated'));if(!equal(currentTree,generated))throw Error('Generated assets changed during baking. Draft retained; retry after reviewing the change.');const unique=new Map();for(const w of writes.slice())if(w.file.startsWith('assets/KinghtFallIconMap/Generated/')){let folder=path.posix.dirname(w.file);while(folder.startsWith('assets/KinghtFallIconMap/Generated')){const metaFile=folder+'.meta';if(!fs.existsSync(safe(this.root,metaFile)))writes.push({file:metaFile,bytes:bytes({ver:'1.1.3',uuid:B.uuid('folder:'+folder),importer:'folder',isBundle:false,bundleName:'',priority:1,compressionType:{},optimizeHotUpdate:{},inlineSpriteFrames:{},isRemoteBundle:{},subMetas:{}})});folder=path.posix.dirname(folder);}}writes.forEach(w=>unique.set(w.file,w));for(const w of unique.values()){if(!Object.prototype.hasOwnProperty.call(originals,w.file))originals[w.file]=null;}
 if(this.options.prepareOnly)return {writes:Array.from(unique.values()),originals,affected};
 const result=this.commit(Array.from(unique.values()),originals),reloaded=new Set(publishMap?[doc.key,mapDoc.key]:[doc.key]);for(const key of Object.keys(this.docs)){const d=this.docs[key];if(d===doc||!keepMapDraft&&d===mapDoc||publishMap&&key.startsWith('stage:')&&affected.includes(key.slice(6))){if(key.startsWith('stage:')){reloaded.add(key);if(fs.existsSync(safe(this.root,d.file)))d.data=L.read(this.root,d.file);else if(publishMap){const current=L.read(this.root,campaignFile).LevelCfg.find(s=>s.Level===d.data.level);d.data.config=clone(current);d.data.sourceRevision=L.hash(JSON.stringify(current));for(const b of d.data.buildings.concat(d.data.specials))b.template.revision=fingerprint(safe(this.root,'assets/KinghtFallIconMap/'+b.template.prefab+'.prefab'));}}d.original=clone(d.data);d.revision=fingerprint(safe(this.root,d.file));}}for(const d of Object.values(this.docs))if(equal(d.data,d.original))for(const file of Object.keys(d.dependencies||{}))d.dependencies[file]=fingerprint(safe(this.root,file));this.sources={};this.undo=this.undo.filter(c=>!reloaded.has(c.key));this.redo=this.redo.filter(c=>!reloaded.has(c.key));this.version++;this.indexData=null;this.palette=null;let warning;try{this.persist();}catch(error){warning='Saved on disk, but the external draft recovery copy could not be updated: '+error.message;}return Object.assign(this.snapshot(doc.key),{busy:false,result:Object.assign(result,{affected,sharedMapDraftRetained:keepMapDraft?mapDoc.key:null},warning?{warning}:null)});
 }finally{this.busy=false;}}
 commit(writes,originals){
  const check=(file,revision)=>{
   if(fingerprint(safe(this.root,file))!==revision)throw Error('Concurrent change in '+file+'. Draft retained.');
  };
  for(const file of Object.keys(originals))check(file,originals[file]);
  const targets=new Set();
  for(const write of writes){
   const target=safe(this.root,write.file),key=process.platform==='win32'?target.toLowerCase():target;
   if(targets.has(key))throw Error('Duplicate transaction target: '+write.file);
   targets.add(key);
   if(!Object.prototype.hasOwnProperty.call(originals,write.file))throw Error('Missing revision guard for '+write.file);
  }
  const changed=writes.filter(write=>originals[write.file]!==(write.bytes===null?null:L.hash(write.bytes)));
  if(!changed.length)return {saved:false,files:[]};

  const folder=path.join(this.artifacts,'saves',new Date().toISOString().replace(/[:.]/g,'-')+'-'+id('save'));
  fs.mkdirSync(folder,{recursive:true});
  const journal={status:'prepared',files:[]};
  for(const write of changed){
   const target=safe(this.root,write.file),before=fs.existsSync(target)?fs.readFileSync(target):null;
   const revision=before===null?null:L.hash(before);
   if(revision!==originals[write.file])throw Error('Concurrent change in '+write.file+'. Draft retained.');
   if(before!==null){
    const backup=path.join(folder,write.file);
    fs.mkdirSync(path.dirname(backup),{recursive:true});
    fs.writeFileSync(backup,before,{flag:'wx'});
   }
   journal.files.push({file:write.file,before:revision,after:write.bytes===null?null:L.hash(write.bytes),created:before===null});
  }
  const journalFile=path.join(folder,'journal.json'),applied=[];
  atomicWrite(journalFile,bytes(journal));
  try{
   const revisions=new Map(Object.entries(originals));
   for(const [index,write] of changed.entries()){
    const target=safe(this.root,write.file),entry=journal.files[index],verify=()=>check(entry.file,entry.before);
    if(write.bytes===null){verify();fs.unlinkSync(target);}
    else atomicWrite(target,write.bytes,verify,'save');
    applied.push(entry);
    revisions.set(entry.file,entry.after);
   }
   for(const [file,revision] of revisions)check(file,revision);
   journal.status='committed';
   atomicWrite(journalFile,bytes(journal));
   return {saved:true,files:changed.map(write=>write.file),backup:folder};
  }catch(error){
   const rollbackErrors=[];
   for(const entry of applied.reverse()){
    const target=safe(this.root,entry.file),verify=()=>check(entry.file,entry.after);
    try{
     verify();
     if(entry.before===null)fs.unlinkSync(target);
     else atomicWrite(target,fs.readFileSync(path.join(folder,entry.file)),verify);
    }catch(failure){rollbackErrors.push(failure.message);}
   }
   journal.status=rollbackErrors.length?'recovery-required':'rolled-back';
   atomicWrite(journalFile,bytes(journal));
   throw Error(error.message+(rollbackErrors.length?' Rollback needs recovery: '+rollbackErrors.join('; '):'')+' Backup journal: '+journalFile);
  }
 }
}
module.exports={Service,safe,tree,fingerprint};
