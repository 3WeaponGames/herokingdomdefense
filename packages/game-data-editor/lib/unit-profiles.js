'use strict';
// Profile metadata is authoring data. Resolved records use the existing unit
// format and stable IDs, so spawning, pooling and legacy waves need no rewrite.
const fs=require('fs'),path=require('path'),Catalog=require('../worlds/unit-catalog'),Records=require('./unit-records'),EnemyClasses=require('./enemy-classes'),Fighting=require('./fighting-profiles');
const AttackRules=require('../../../assets/_script/UnitAttackRules');
const clone=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value||{},key);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const STATS={Health:'Health',HealthRegenPercent:'HP regeneration per second',AttackDamage:'Damage',AttackInterval:'Attack rate',AttackRange:'Attack range',SearchRange:'Search range',Speed:'Movement speed',CounterType:'Countered type',BuildingCross:'Ground or flight unit',DeathAni:'Death animation duration',Data:'Behavior parameters',EnemyTargeting:'Target priority'};
const VISUAL={x:0,y:0,scaleX:1,scaleY:1,rotation:0,tint:'#ffffff',mirrorX:false};
const SETTINGS={role:'unitTypeAssignments',speed:'animationSpeeds',enemyClass:'enemyClasses',hitTime:'timings'};
const RESOLVED_TABLES=new Set([...Object.values(SETTINGS),'timingDefaults','visuals']);
const key=id=>'enemy:'+id+':'+Records.form('enemy',id);
function affectsResolution(edit){
 const [table,id,field,...rest]=edit.path;
 if(edit.doc==='A')return table==='SoldierCfg'&&(field===undefined||own(STATS,field)||field==='prefab'||field==='loadIcon');
 if(edit.doc!=='overrides')return false;
 if(table==='unitProfiles')return !(id==='families'&&rest.length===1&&rest[0]==='defaultProfileId');
 return RESOLVED_TABLES.has(table)&&(id===undefined||String(id).startsWith('enemy:'));
}
function characters(root){const file=path.join(root,'assets/resources/characters/catalog.json');return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;}
function config(state){return Object.assign({},state.A,{GameTools:state.overrides});}
function metadata(state){return state.overrides.unitProfiles||{version:1,nextId:100000,entries:{}};}
function groups(state,looks){return Catalog.groups(Catalog.rows(config(state),state.catalog||{},null,looks));}
function family(state,id,looks){
 id=Fighting.canonicalId(state.overrides,id);
 const group=groups(state,looks).find(group=>group.units.some(unit=>unit.id===Number(id)));
 if(!group)throw Error('Choose a spawnable enemy model.');
 const entries=metadata(state).entries||{},base=group.units.find(unit=>state.A.SoldierCfg[unit.id].MonsterSource&&!entries[unit.id])||group.units.find(unit=>!entries[unit.id]&&unit.profileKind!=='Campaign')||group.units[0];
 return {group,baseId:base.id};
}
function timing(settings,id){return {saved:clone(settings.timingDefaults&&settings.timingDefaults[key(id)])||null,custom:clone(settings.timings&&settings.timings[key(id)])||null};}
function adopt(state,id,baseId){
 const tools=state.overrides;if(!tools.unitProfiles)tools.unitProfiles=clone(metadata(state));const table=tools.unitProfiles;table.entries=table.entries||{};
 if(table.entries[id])return table.entries[id];
 const row=state.A.SoldierCfg[id],base=state.A.SoldierCfg[baseId],stats={},omitted=[],visual={},omittedVisual=[],current=(tools.visuals||{})[key(id)]||{};
 for(const field of Object.keys(STATS))if(own(row,field))stats[field]=clone(row[field]);else if(own(base,field))omitted.push(field);
 for(const field of Object.keys(VISUAL))if(own(current,field))visual[field]=current[field];else omittedVisual.push(field);
 const role=(tools.unitTypeAssignments||{})[key(id)]||'',label=row.CampaignBaseUnit?'Campaign '+((tools.unitTypes||{})[role]&&tools.unitTypes[role].name||role||'profile'):'Original',name=Object.values(table.entries).some(entry=>entry.baseId===baseId&&entry.name===label)?label+' · '+id:label;
 const entry={baseId,name,stats,omitted,visual,omittedVisual,role,enemyClass:EnemyClasses.resolve(tools,id),timing:timing(tools,id),speed:own(tools.animationSpeeds,key(id))?tools.animationSpeeds[key(id)]:null};
 table.entries[id]=entry;return entry;
}
function assign(settings,table,id,value){
 const idKey=key(id);if(value===undefined||value===null){if(settings[table])delete settings[table][idKey];}
 else{if(!settings[table])settings[table]={};settings[table][idKey]=clone(value);}
}
function allocateProfile(table,units){
 let id=Math.max(100000,Number(table.nextId)||100000);
 while(Number.isSafeInteger(id)&&id<Number.MAX_SAFE_INTEGER&&(own(units,id)||own(table.entries,id)||own(table.aliases,id)))id++;
 if(!Number.isSafeInteger(id)||id>=Number.MAX_SAFE_INTEGER)throw Error('No more enemy profile IDs are available.');
 table.nextId=id+1;
 return id;
}
function canAddWrecker(state,id){
 const tools=state.overrides,fixed=Fighting.familyFor(tools,id),units=state.A.SoldierCfg,row=units[id];
 if(!own(tools.unitTypes,'wrecker')||!fixed||own(fixed.profiles,'wrecker')||!row)return false;
 const behavior=Records.behavior(row,id),template=units[behavior];
 if(!Records.BEHAVIOR_TEMPLATES.includes(behavior)||!template||row.AttackType!==template.AttackType&&!AttackRules.active(row))return false;
 const attackType=AttackRules.attackType(row);
 return row.AttackDamage>0&&(attackType===1||attackType===2);
}
function addWrecker(state,sourceId){
 const tools=state.overrides,units=state.A.SoldierCfg,table=metadata(state);
 sourceId=Fighting.canonicalId(tools,sourceId);
 if(!canAddWrecker(state,sourceId))throw Error('Select an attacking profile from a model without a Wrecker profile.');
 const source=units[sourceId],baseId=table.entries[sourceId]?.baseId||sourceId,base=units[baseId];
 const id=allocateProfile(table,units),row=units[id]=clone(source);
 for(const field of ['MonsterSource','AppearanceSourceUnit','CampaignBaseUnit','FightingType','OverrideCounterType','Suppressed'])delete row[field];
 row.ID=id;
 row.BehaviorTemplate=Records.behavior(source,sourceId);
 // Configured attacks set their delivery at runtime. Keep the underlying
 // controller type valid in the saved record, including on converted models.
 row.AttackType=units[row.BehaviorTemplate].AttackType;
 row.CounterType='';
 row.EnemyTargeting={mode:'castle'};
 for(const name of ['visuals','animationSpeeds','timings','timingDefaults','projectileSpeeds'])assign(tools,name,id,(tools[name]||{})[key(sourceId)]);
 assign(tools,'unitTypeAssignments',id,'wrecker');
 assign(tools,'enemyClasses',id,EnemyClasses.resolve(tools,sourceId));
 const entry=Object.assign(adopt(state,id,baseId),{name:'Wrecker',created:true,fightingProfile:true,sourceProfileId:sourceId});
 if(row.prefab!==base.prefab)entry.modelPrefab=row.prefab;
 if(own(row,'loadIcon')&&row.loadIcon!==base.loadIcon)entry.battleIcon=row.loadIcon;
 Fighting.familyFor(tools,baseId).profiles.wrecker=id;
 return id;
}
function profileValues(tools,base,id,profile){
 const record={},visual={},settings={},baseKey=key(profile.baseId);
 if(profile.created){record.prefab=profile.modelPrefab||base.prefab;record.loadIcon=own(profile,'battleIcon')?profile.battleIcon:base.loadIcon;}
 const family=profile.fightingProfile&&Fighting.familyFor(tools,id);
 for(const field of Object.keys(STATS)){
  const factorIndex=Fighting.FIELDS.indexOf(field);
  if((profile.omitted||[]).includes(field))record[field]=undefined;
  else if(own(profile.stats,field))record[field]=profile.stats[field];
  else if(family&&factorIndex>=0&&own(family.baseline,field))record[field]=Number((family.baseline[field]*Fighting.factors(tools,profile.role)[factorIndex]).toFixed(8));
  else record[field]=own(base,field)?base[field]:undefined;
 }
 const source=(tools.visuals||{})[baseKey]||{};
 for(const field of Object.keys(VISUAL)){
  if((profile.omittedVisual||[]).includes(field))visual[field]=undefined;
  else visual[field]=own(profile.visual,field)?profile.visual[field]:source[field];
 }
 settings.unitTypeAssignments=own(profile,'role')?profile.role||null:(tools.unitTypeAssignments||{})[baseKey];
 settings.enemyClasses=own(profile,'enemyClass')?profile.enemyClass:(tools.enemyClasses||{})[baseKey];
 // Fighting profiles receive their own clocks in the explicit migration.
 if(!profile.fightingProfile||own(profile,'speed'))settings.animationSpeeds=own(profile,'speed')?profile.speed:(tools.animationSpeeds||{})[baseKey];
 if(!profile.fightingProfile||own(profile,'timing')){
  const hit=own(profile,'timing')?profile.timing:timing(tools,profile.baseId);
  if(hit&&typeof hit==='object'&&!Array.isArray(hit)){
   settings.timingDefaults=hit.saved;settings.timings=hit.custom;
  }
 }
 return {record,visual,settings};
}
function materialize(state,before,explicit){
 const tools=state.overrides,entries=metadata(state).entries||{},units=state.A.SoldierCfg||{};
 const oldEntries=before&&metadata(before).entries||{},oldUnits=before&&before.A.SoldierCfg||{};
 if(typeof entries!=='object'||Array.isArray(entries))throw Error('Invalid profile table.');
 for(const [id,profile]of Object.entries(entries)){
  if(!/^[1-9]\d*$/.test(id)||!profile||typeof profile!=='object'||Array.isArray(profile)||!Number.isSafeInteger(profile.baseId)||!own(units,id)||!own(units,profile.baseId))throw Error('Invalid profile identifier or default unit.');
  const row=units[id],base=units[profile.baseId];if(!row||!base)throw Error('A profile references a missing default unit.');
  if(entries[profile.baseId]||Number(id)===Number(profile.baseId))throw Error('Profiles must inherit directly from a model default.');
  const values=profileValues(tools,base,id,profile),old=oldEntries[id],oldRow=oldUnits[id];
  const previous=old&&oldRow&&oldUnits[old.baseId]&&profileValues(before.overrides,oldUnits[old.baseId],id,old);
  const explicitField=explicit&&explicit.id===Number(id)?explicit.field:null;
  // Compare both projections. A live value can legitimately differ from old
  // metadata after an external balance edit. Only resolve changed fields.
  for(const [field,value]of Object.entries(values.record)){
   if(previous&&field!==explicitField&&equal(previous.record[field],value)&&equal(oldRow[field],row[field]))continue;
   if(value===undefined)delete row[field];else row[field]=clone(value);
  }
  const idKey=key(id),live=(tools.visuals||{})[idKey]||{},visual={...live};
  const oldVisual=before&&(before.overrides.visuals||{})[idKey]||{};
  for(const [field,value]of Object.entries(values.visual)){
   if(previous&&field!==explicitField&&equal(previous.visual[field],value)&&equal(oldVisual[field],live[field]))continue;
   if(value===undefined)delete visual[field];else visual[field]=value;
  }
  if(!equal(visual,live))assign(tools,'visuals',id,Object.keys(visual).length?visual:null);
  const explicitTable=SETTINGS[explicitField];
  for(const [table,value]of Object.entries(values.settings)){
   if(previous&&table!==explicitTable&&equal(previous.settings[table],value)&&equal((before.overrides[table]||{})[idKey],(tools[table]||{})[idKey]))continue;
   assign(tools,table,id,value);
  }
 }
 return state;
}
// Existing Units controls edit resolved records. Capture those explicit changes
// before updating inherited fields; an untouched field never becomes an override.
function reconcile(before,next){
 const entries=metadata(next).entries||{},oldEntries=metadata(before).entries||{};
 for(const [id,entry]of Object.entries(entries)){
  if(!oldEntries[id]||!equal(oldEntries[id],entry))continue;
  const old=before.A.SoldierCfg[id],row=next.A.SoldierCfg[id];if(!row||!old)continue;
  if(entry.created&&!equal(old.loadIcon,row.loadIcon)){
   if(own(row,'loadIcon'))entry.battleIcon=row.loadIcon;else delete entry.battleIcon;
  }
  for(const field of Object.keys(STATS))if(!equal(old[field],row[field])){entry.stats=entry.stats||{};entry.omitted=(entry.omitted||[]).filter(value=>value!==field);if(own(row,field))entry.stats[field]=clone(row[field]);else entry.omitted.push(field);}
  const previous=(before.overrides.visuals||{})[key(id)]||{},current=(next.overrides.visuals||{})[key(id)]||{};
  for(const field of Object.keys(VISUAL))if(!equal(previous[field],current[field])){entry.visual=entry.visual||{};entry.omittedVisual=(entry.omittedVisual||[]).filter(item=>item!==field);if(own(current,field))entry.visual[field]=current[field];else delete entry.visual[field];}
  for(const field of ['role','speed','enemyClass']){
   const table=SETTINGS[field],idKey=key(id);
   if(equal((before.overrides[table]||{})[idKey],(next.overrides[table]||{})[idKey]))continue;
   if(own(next.overrides[table],idKey))entry[field]=next.overrides[table][idKey];else delete entry[field];
  }
  if(!equal(timing(before.overrides,id),timing(next.overrides,id)))entry.timing={...entry.timing,...timing(next.overrides,id)};
 }
 Fighting.applyBalance(before,next);return materialize(next,before);
}
function profileUsages(root,state,ids,drafts){
 const references=new Map(ids.map(id=>[Number(id),new Set()]));
 const units=state.A.SoldierCfg||{},aliases=metadata(state).aliases||{};
 function recordUsage(value,text){
  const id=Number(value);
  const uses=references.get(id)||(!units[id]&&references.get(Number(aliases[id])));
  if(uses)uses.add(text);
 }
 function inspect(stage,label){
  if(!stage||typeof stage!=='object')return;
  recordUsage(stage.StageFaceUnit??stage.config?.StageFaceUnit,label+' · Stage face');
  const profiles=stage.EnemyProfiles||stage.config?.EnemyProfiles;
  for(const [profileId,profile]of Object.entries(profiles||{})){
   if(profile)recordUsage(profile.baseId,label+' · Custom profile '+profileId);
  }
  const waves=stage.WaveCfg||stage.config?.WaveCfg;
  if(!Array.isArray(waves))return;
  for(const [index,wave]of waves.entries()){
   if(!wave||typeof wave!=='object')continue;
   const usage=label+' · Wave '+(index+1);
   if(Array.isArray(wave.SpawnTimeline))for(const row of wave.SpawnTimeline){
    if(row)recordUsage(row.unitId,usage);
   }
   if(Array.isArray(wave.RefreshSoldierKind))for(const row of wave.RefreshSoldierKind){
    const line=String(row),split=line.indexOf('#');
    if(split<0)continue;
    for(const pair of line.slice(split+1).split(';'))recordUsage(pair.split(',')[0],usage);
   }
  }
 }
 for(const variant of ['A','B','D'])for(const stage of state[variant]?.LevelCfg||[])inspect(stage,variant+'-'+stage?.Level);
 const folder=path.join(root,'authoring/worlds/stages');
 if(fs.existsSync(folder))for(const file of fs.readdirSync(folder).filter(file=>file.endsWith('.json'))){
  try{
   const stage=JSON.parse(fs.readFileSync(path.join(folder,file),'utf8'));
   inspect(stage,stage.id||file);
  }catch(_){
   for(const uses of references.values())uses.add('Unverified stage file: '+file);
  }
 }
 for(const doc of Object.values(drafts||{}))if(doc.key?.startsWith('stage:')&&doc.data)inspect(doc.data,doc.data.id+' (draft)');
 const records=Object.values(units).filter(Boolean);
 for(const unit of records)if(Array.isArray(unit.Data)&&[90010,90011].includes(unit.ID)&&Number(unit.Data[2])!==unit.ID)recordUsage(unit.Data[2],'Boss transformation '+unit.ID);
 for(const unit of records)if(unit.TransformSkill)recordUsage(unit.TransformSkill.unitId,'Transform on '+unit.ID);
 for(const unit of records)if(unit.EnemySkills?.polymorph)recordUsage(unit.EnemySkills.polymorph.unitId,'Transform opponents on '+unit.ID);
 return references;
}
function usages(root,state,id,drafts){
 return [...profileUsages(root,state,[id],drafts).get(Number(id))];
}
function describe(root,state,id,drafts){
 const looks=characters(root),{group,baseId}=family(state,id,looks),entries=metadata(state).entries||{},tools=state.overrides;
 const fixed=Fighting.familyFor(tools,baseId),members=fixed?Fighting.rolesFor(fixed).map(role=>group.units.find(unit=>unit.id===fixed.profiles[role])):group.units;
 const selectedId=Fighting.canonicalId(tools,id);
 const references=profileUsages(root,state,members.map(unit=>unit.id),drafts);
 const profiles=members.map(unit=>({
  id:unit.id,name:fixed?Catalog.profileLabel(unit):unit.id===baseId?'Default':entries[unit.id]&&entries[unit.id].name||Catalog.profileLabel(unit),
  archived:!!entries[unit.id]?.archived,managed:!!entries[unit.id],default:unit.id===baseId,canAddWrecker:canAddWrecker(state,unit.id),
  record:clone(state.A.SoldierCfg[unit.id]),visual:clone((tools.visuals||{})[key(unit.id)]||{}),role:(tools.unitTypeAssignments||{})[key(unit.id)]||'',
  enemyClass:EnemyClasses.resolve(tools,unit.id),timing:timing(tools,unit.id),speed:(tools.animationSpeeds||{})[key(unit.id)],
  overrides:clone(entries[unit.id]||null),uses:[...references.get(unit.id)]
 }));
 return {model:group.units.find(unit=>unit.id===baseId).name,baseId,fightingProfiles:!!fixed,selectedId,profiles,types:clone(tools.unitTypes||{})};
}
function operation(root,state,request,drafts){
 const next=clone(state),id=Fighting.canonicalId(next.overrides,request.id),units=next.A.SoldierCfg,action=request.action;
 if(action==='add-wrecker'){
  const selectedId=addWrecker(next,id);
  if(request.makeDefault===true)Fighting.familyFor(next.overrides,selectedId).defaultProfileId=selectedId;
  return {state:next,selectedId};
 }
 const {baseId}=family(next,id,characters(root));
 if(action==='set'&&['TransformSkill','EnemySkills'].includes(request.field)){
  const skill=request.value===null?undefined:request.value;
  const problem=require('../units/skills').issue(units[id],request.field,skill,units,next.overrides);
  if(problem)throw Error(problem);
  if(skill===undefined)delete units[id][request.field];else units[id][request.field]=clone(skill);
  return {state:next,selectedId:id};
 }
 if(Fighting.familyFor(next.overrides,id)&&(['add','duplicate','rename','remove','archive','restore'].includes(action)||request.field==='role'))throw Error('Each unit keeps its six fighting profiles. Choose a profile to edit its values.');
 let selectedId=id,entry;
 if(['add','duplicate'].includes(action)){
  if(action==='duplicate'&&Records.boss(id))throw Error('This legacy boss uses linked transformation forms. Add a profile from this model’s Default instead.');
  next.overrides.unitProfiles=clone(metadata(next));const table=next.overrides.unitProfiles;table.entries=table.entries||{};
  const fresh=allocateProfile(table,units);selectedId=fresh;
  const source=action==='duplicate'?id:baseId;units[fresh]=clone(units[source]);units[fresh].ID=fresh;delete units[fresh].MonsterSource;delete units[fresh].AppearanceSourceUnit;delete units[fresh].CampaignBaseUnit;
  if(action==='add'){delete units[fresh].TransformSkill;delete units[fresh].EnemySkills;}
  const behavior=Records.behavior(units[source],source);if(Records.BEHAVIOR_TEMPLATES.includes(behavior))units[fresh].BehaviorTemplate=behavior;
  units[fresh].MonsterPack=Catalog.rows(config(next),next.catalog||{},null,characters(root)).find(unit=>unit.id===baseId).assetPack;
  if(units[fresh].MonsterPack==='knight-fall')delete units[fresh].MonsterPack;
  entry=action==='duplicate'&&id!==baseId?clone(adopt(next,id,baseId)):{baseId,stats:{},visual:{}};
  Object.assign(entry,{baseId,name:validName(request.name===undefined?(action==='duplicate'?'Copy of profile':'New profile'):request.name),created:true});delete entry.archived;table.entries[fresh]=entry;
  if(action==='duplicate'&&units[source].prefab!==units[baseId].prefab)entry.modelPrefab=units[source].prefab;
  if(action==='duplicate'&&own(units[source],'loadIcon')&&units[source].loadIcon!==units[baseId].loadIcon)entry.battleIcon=units[source].loadIcon;
  if(action==='duplicate'&&source!==baseId&&own(next.overrides.projectileSpeeds,key(source)))assign(next.overrides,'projectileSpeeds',fresh,next.overrides.projectileSpeeds[key(source)]);
 }else{
  if(id===baseId&&['rename','remove','archive','restore','reset'].includes(action))throw Error('Keep the Default profile for this model.');
  if(id!==baseId)entry=adopt(next,id,baseId);
  if(action==='rename')entry.name=validName(request.name);
  else if(action==='archive'||action==='remove'){
   if(action==='remove'){
    const used=usages(root,state,id,drafts);
    if(used.length)throw Error('This profile is used by '+used.join(', ')+'. Replace those references or archive the profile.');
   }
   if(action==='remove'&&entry.created){delete units[id];delete next.overrides.unitProfiles.entries[id];for(const table of ['visuals','unitTypeAssignments','enemyClasses','timings','timingDefaults','animationSpeeds','projectileSpeeds'])if(next.overrides[table])delete next.overrides[table][key(id)];}
   else entry.archived=true;selectedId=baseId;
  }else if(action==='restore')delete entry.archived;
  else if(action==='set'||action==='reset'){
   const field=request.field,value=request.value,reset=action==='reset';
   if(own(STATS,field)){
    if(field==='Data'&&reset&&Records.behavior(units[id],id)!==Records.behavior(units[baseId],baseId))throw Error('This profile uses a different controller and keeps its own behavior parameters.');
    if(entry){entry.stats=entry.stats||{};entry.omitted=(entry.omitted||[]).filter(item=>item!==field);if(reset){if(entry.fightingProfile&&field==='Data'&&Records.behavior(units[id],id)===90010){entry.stats.Data=clone(units[baseId].Data);entry.stats.Data[2]=units[id].Data[2];}else delete entry.stats[field];}else entry.stats[field]=validValue(field,value);}
    else units[id][field]=validValue(field,value);
   }else if(own(VISUAL,field)){
    if(entry){entry.visual=entry.visual||{};entry.omittedVisual=(entry.omittedVisual||[]).filter(item=>item!==field);if(reset)delete entry.visual[field];else entry.visual[field]=validValue(field,value);}
    else{next.overrides.visuals=next.overrides.visuals||{};next.overrides.visuals[key(id)]=Object.assign({},next.overrides.visuals[key(id)],{[field]:validValue(field,value)});}
   }else if(field==='role'){
    if(!reset&&value&&!own(next.overrides.unitTypes,value))throw Error('Choose an existing fighting type.');
    if(entry){if(reset)delete entry.role;else entry.role=value;}else assign(next.overrides,'unitTypeAssignments',id,value||null);
   }else if(field==='enemyClass'){
    if(!reset&&!EnemyClasses.valid(value))throw Error('Choose Normal, Elite or Boss.');
    if(entry){if(reset){delete entry.enemyClass;assign(next.overrides,'enemyClasses',id,null);}else entry.enemyClass=value;}
    else assign(next.overrides,'enemyClasses',id,value);
   }else if(field==='hitTime'){
    const selected=timing(next.overrides,id),custom=Records.withAttackTime(selected.custom,reset?undefined:validValue(field,value));
    if(entry){
     const extensions=Object.keys(entry.timing||{}).some(field=>field!=='saved'&&field!=='custom');
     if(reset&&!custom&&!extensions){
      delete entry.timing;
      if(entry.fightingProfile)assign(next.overrides,'timings',id,null);
     }else entry.timing={...entry.timing,...selected,custom:custom||null};
    }else assign(next.overrides,'timings',id,custom);
   }else if(field==='speed'){
    if(entry){if(reset){delete entry.speed;if(entry.fightingProfile)assign(next.overrides,'animationSpeeds',id,null);}else entry.speed=validValue(field,value);}else assign(next.overrides,'animationSpeeds',id,validValue(field,value));
   }else throw Error('Unsupported profile field.');
  }else throw Error('Unknown profile action.');
 }
 if(['add','duplicate','rename','restore'].includes(action)){const named=metadata(next).entries[selectedId];if(named.name.toLowerCase()==='default'||Object.entries(metadata(next).entries).some(([other,item])=>Number(other)!==selectedId&&item.baseId===baseId&&!item.archived&&item.name.toLowerCase()===named.name.toLowerCase()))throw Error('Choose a unique profile name for this model.');}
 materialize(next,state,action==='set'||action==='reset'?{id,field:request.field}:null);return {state:next,selectedId};
}
function validName(value){if(typeof value!=='string'||!value.trim()||value.trim().length>80)throw Error('Give the profile a name of 1–80 characters.');return value.trim();}
function validValue(field,value){
 if(field==='EnemyTargeting'){const problem=require('../../../assets/_script/EnemyTargeting').issue(value);if(problem)throw Error(problem);return clone(value);}
 if(field==='Data'){if(!Array.isArray(value)||value.some(number=>typeof number!=='number'||!Number.isFinite(number)||number<0))throw Error('Behavior parameters must be nonnegative numbers.');return clone(value);}
 if(field==='CounterType'){if(typeof value!=='string')throw Error('Choose a countered type.');return value;}
 if(field==='tint'){if(!/^#[0-9a-f]{6}$/i.test(value))throw Error('Choose a valid tint.');return value;}
 if(field==='mirrorX'){if(typeof value!=='boolean')throw Error('Choose a mirror setting.');return value;}
 const min=['Health','AttackInterval'].includes(field)?Number.MIN_VALUE:field==='scaleX'||field==='scaleY'?.01:field==='speed'?.1:field==='rotation'?-3600:field==='x'||field==='y'?-4096:0,max=field==='speed'?4:field==='hitTime'?10:field==='scaleX'||field==='scaleY'?20:field==='BuildingCross'?1:field==='rotation'?3600:field==='x'||field==='y'?4096:Number.MAX_VALUE;
 if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)throw Error('Choose a valid '+field+' value.');return value;
}
function validate(state){
 const table=state.overrides.unitProfiles,issues=[];if(table===undefined)return issues;
 const issue=(at,message)=>issues.push({path:['unitProfiles',...at],message});
 if(!table||table.version!==1||!Number.isSafeInteger(table.nextId)||table.nextId<100000||!table.entries||typeof table.entries!=='object'||Array.isArray(table.entries)){issue([],'Invalid profile table.');return issues;}
 for(const [id,entry]of Object.entries(table.entries)){
  const at=['entries',id];if(!/^[1-9]\d*$/.test(id)||!entry||typeof entry!=='object'||Array.isArray(entry)){issue(at,'Invalid profile identifier.');continue;}
  const row=state.A.SoldierCfg[id],base=state.A.SoldierCfg[entry.baseId];
  if(!Number.isSafeInteger(entry.baseId)||!row||!row.prefab||!base||!base.prefab||Number(id)===entry.baseId||own(table.entries,entry.baseId))issue(at,'Profiles must reference a spawnable model default directly.');
  if(own(entry,'sourceProfileId')){
   const source=entry.sourceProfileId,fixed=Fighting.familyFor(state.overrides,entry.baseId);
   if(entry.role!=='wrecker'||source===Number(id)||!fixed||!Fighting.ROLES.some(role=>fixed.profiles[role]===source))issue(at.concat('sourceProfileId'),'Choose a standard source profile from the same model.');
  }
  try{validName(entry.name);}catch(error){issue(at.concat('name'),error.message);}
  for(const [group,allowed]of [['stats',STATS],['visual',VISUAL]]){
   if(entry[group]!==undefined&&(!entry[group]||typeof entry[group]!=='object'||Array.isArray(entry[group]))){issue(at.concat(group),'Invalid profile overrides.');continue;}
   for(const [field,value]of Object.entries(entry[group]||{}))try{if(!own(allowed,field))throw Error('Unknown profile field.');validValue(field,value);}catch(error){issue(at.concat(group,field),error.message);}
  }
  if(entry.omitted!==undefined&&(!Array.isArray(entry.omitted)||entry.omitted.some(field=>!own(STATS,field))))issue(at.concat('omitted'),'Invalid inherited field list.');
  if(entry.omittedVisual!==undefined&&(!Array.isArray(entry.omittedVisual)||entry.omittedVisual.some(field=>!own(VISUAL,field))))issue(at.concat('omittedVisual'),'Invalid inherited visual field list.');
  if(entry.archived!==undefined&&typeof entry.archived!=='boolean')issue(at.concat('archived'),'Invalid archived setting.');
  if(entry.created!==undefined&&typeof entry.created!=='boolean')issue(at.concat('created'),'Invalid created setting.');
  if(entry.modelPrefab!==undefined&&(typeof entry.modelPrefab!=='string'||!/^[A-Za-z0-9_-]+$/.test(entry.modelPrefab)))issue(at.concat('modelPrefab'),'Invalid shared model reference.');
  if(entry.battleIcon!==undefined&&typeof entry.battleIcon!=='string')issue(at.concat('battleIcon'),'Choose a valid battle icon.');
  if(own(entry,'role')&&(typeof entry.role!=='string'||entry.role&&!own(state.overrides.unitTypes,entry.role)))issue(at.concat('role'),'Choose an existing fighting type.');
  if(own(entry,'enemyClass')&&!EnemyClasses.valid(entry.enemyClass))issue(at.concat('enemyClass'),'Choose Normal, Elite or Boss.');
  if(own(entry,'speed')&&entry.speed!==null)try{validValue('speed',entry.speed);}catch(error){issue(at.concat('speed'),error.message);}
  if(own(entry,'timing')){if(!entry.timing||typeof entry.timing!=='object'||Array.isArray(entry.timing))issue(at.concat('timing'),'Invalid profile timing.');else for(const field of ['saved','custom'])if(entry.timing[field]!==null)try{const value=entry.timing[field];if(!(field==='custom'&&value&&typeof value==='object'&&!Array.isArray(value)&&value.inherit===true&&!own(value,'attack')))validValue('hitTime',value.attack);}catch(error){issue(at.concat('timing',field),'Choose a valid profile hit time.');}}
 }
 for(const message of Fighting.validate(state.overrides,state.A.SoldierCfg))issue(['families'],message);
 return issues;
}
function checkRemovals(root,before,state,drafts){
 const removed=Object.keys(before.SoldierCfg||{}).filter(id=>!(state.A.SoldierCfg||{})[id]);if(!removed.length)return ()=>{};
 const folder=path.join(root,'authoring/worlds/stages'),names=()=>fs.existsSync(folder)?fs.readdirSync(folder).filter(file=>file.endsWith('.json')).sort():[],files=names(),original=new Map(files.map(file=>[file,fs.readFileSync(path.join(folder,file))]));
 const references=profileUsages(root,state,removed,drafts);
 for(const id of removed){const used=references.get(Number(id));if(used.size)throw Error('Unit profile '+id+' is now used by '+[...used].join(', ')+'. Restore or archive it before saving.');}
 return ()=>{if(!equal(files,names())||files.some(file=>!fs.readFileSync(path.join(folder,file)).equals(original.get(file))))throw Error('Stage references changed during profile removal. Drafts retained; review the profile usage again.');};
}
function edits(before,after){const result=[];for(const id of new Set(Object.keys(before.A.SoldierCfg).concat(Object.keys(after.A.SoldierCfg))))if(!equal(before.A.SoldierCfg[id],after.A.SoldierCfg[id]))result.push({doc:'A',path:['SoldierCfg',id],...(after.A.SoldierCfg[id]?{value:after.A.SoldierCfg[id]}:{remove:true})});for(const table of new Set(Object.keys(before.overrides).concat(Object.keys(after.overrides))))if(!equal(before.overrides[table],after.overrides[table]))result.push({doc:'overrides',path:[table],value:after.overrides[table]});return result;}
module.exports={STATS,VISUAL,key,groups,family,metadata,characters,describe,operation,canAddWrecker,addWrecker,affectsResolution,reconcile,materialize,edits,usages,validate,checkRemovals};
