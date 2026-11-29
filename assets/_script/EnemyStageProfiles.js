"use strict";
// A stage owns these records. Never add them to the shared SoldierCfg table.
var active = null, cachedData = null, cached = null;
var fields = ['Health','AttackDamage','AttackInterval','Speed','AttackRange','SearchRange'];
function clone(value) { return JSON.parse(JSON.stringify(value)); }
// Presentation remains attached to the parent unit; a fighting type changes
// combat stats, not its saved character or projectile artwork.
function referenceIds(unit,settings){var ids=[],seen={},table=settings&&settings.unitProfiles||{};function add(id){if(!id||seen[id])return;seen[id]=true;ids.push(Number(id));var entry=table.entries&&table.entries[id],form=table.bossForms&&table.bossForms[id];if(entry)add(entry.sourceProfileId||entry.baseId);else if(form)add(form.source);}add(unit&&unit.ID);if(unit&&unit.ProfileBaseID){ids=[];seen={};add(unit.ProfileBaseID);}return ids;}

var enemyClasses = ["normal", "elite", "boss"];
function configuredClass(id, config, level, actorCfg) {
  var settings = config && config.GameTools || {};
  var classes = settings.enemyClasses || {}, profiles = settings.unitProfiles || {}, seen = {};
  id = Number(id);
  while (id > 0 && !seen[id]) {
    seen[id] = true;
    var form = id >= 90010 && id <= 90012 ? id - 90009 : "default";
    var entry = profiles.entries && profiles.entries[id];
    var rank = classes["enemy:" + id + ":" + form];
    if (enemyClasses.indexOf(rank) < 0) rank = entry && entry.enemyClass;
    if (enemyClasses.indexOf(rank) >= 0) return rank;

    var local = level && level.EnemyProfiles && level.EnemyProfiles[id];
    var unit = actorCfg || config && config.SoldierCfg && config.SoldierCfg[id];
    var bossForm = profiles.bossForms && profiles.bossForms[id];
    id = Number(local && local.baseId || unit && unit.ProfileBaseID || entry && entry.baseId ||
      bossForm && bossForm.source || !unit && profiles.aliases && profiles.aliases[id]);
    actorCfg = null;
  }
}

function flag(value) { return value === true || value === 1 || value === "true" || value === "1"; }
function isLegacyBoss(id, config, level, seen, actorCfg) {
  id = Number(id);
  if (!(id > 0)) return false;
  if (id === 90010 || id === 90011 || id === 90012) return true;
  seen = seen || {};
  if (seen[id]) return false;
  seen[id] = true;
  var local = level && level.EnemyProfiles && level.EnemyProfiles[id];
  if (local && isLegacyBoss(local.baseId, config, level, seen)) return true;
  var unit = actorCfg || config && config.SoldierCfg && config.SoldierCfg[id];
  if (unit && (flag(unit.IsBoss) || flag(unit.Boss))) return true;
  var profiles = config && config.GameTools && config.GameTools.unitProfiles || {};
  var entry = profiles.entries && profiles.entries[id], form = profiles.bossForms && profiles.bossForms[id];
  return !!(unit && [unit.BehaviorTemplate, unit.CampaignBaseUnit, unit.ProfileBaseID].some(function (base) {
    return isLegacyBoss(base, config, level, seen);
  }) || entry && isLegacyBoss(entry.baseId, config, level, seen) || form && isLegacyBoss(form.source, config, level, seen) ||
    !unit && profiles.aliases && isLegacyBoss(profiles.aliases[id], config, level, seen));
}

function enemyClass(id, config, level, actorCfg) {
  return configuredClass(id, config, level, actorCfg) ||
    (isLegacyBoss(id, config, level, null, actorCfg) ? "boss" : "normal");
}

function validLocalId(id, units) {
  var number = Number(id);
  return Number.isSafeInteger(number) && String(number) === id && number >= 1000000000 &&
    number <= Number.MAX_SAFE_INTEGER - 2 && (number - 1000000000) % 3 === 0 &&
    !units[number] && !units[number + 1] && !units[number + 2];
}
function linkedForms(source, units) {
  var forms = [], base = source;
  while (forms.length < 2 && Array.isArray(base.Data) && base.Data[0] == 1) {
    var next = units[base.Data[2]];
    if (!next || next === source || forms.indexOf(next) >= 0) return null;
    forms.push(next);
    base = next;
  }
  return Array.isArray(base.Data) && base.Data[0] != 1 ? forms : null;
}
function validate(stage, units) {
  var table=stage&&stage.EnemyProfiles,issues=[];if(table===undefined)return issues;
  if(!table||typeof table!=='object'||Array.isArray(table))return ['Stage enemy profiles must be a table.'];
  Object.keys(table).forEach(function(id){var item=table[id];if(!validLocalId(id,units)){issues.push('Custom stage profile IDs must use their own stage namespace.');return;}
    if(!item||typeof item!=='object'||!units[item.baseId]||!units[item.baseId].prefab||!item.name||typeof item.name!=='string'||item.name.length>80||!item.stats||typeof item.stats!=='object'||Array.isArray(item.stats)){issues.push('Choose a shared enemy profile and a name for the Custom profile.');return;}
    var source=units[item.baseId];
    if((source.BehaviorTemplate||source.ID)===90010&&!linkedForms(source,units))issues.push('Custom boss profiles require valid linked transformation forms for unit '+item.baseId+'.');
    Object.keys(item.stats).forEach(function(field){var value=item.stats[field];if(fields.indexOf(field)<0||typeof value!=='number'||!isFinite(value)||value<(['Health','AttackInterval'].indexOf(field)>=0?Number.MIN_VALUE:0))issues.push('Custom enemy stats must be supported, finite, nonnegative values.');});
  });return issues;
}
function records(stage,units,settings){
  if(!stage||!stage.EnemyProfiles)return units;var result=Object.create(units);
  Object.keys(stage.EnemyProfiles).forEach(function(id){var spec=stage.EnemyProfiles[id],source=spec&&Object.prototype.hasOwnProperty.call(units,spec.baseId)&&units[spec.baseId];if(!source||!source.prefab||!validLocalId(id,units))return;
    var forms=(source.BehaviorTemplate||source.ID)===90010?linkedForms(source,units):[];
    if(!forms)return;
    var row=clone(source),number=Number(id),form=spec.baseId>=90010&&spec.baseId<=90012?spec.baseId-90009:'default',role=settings&&settings.unitTypeAssignments&&settings.unitTypeAssignments['enemy:'+spec.baseId+':'+form];
    function put(target,base,local){target.ID=local;target.ProfileBaseID=base.ID;target.FightingType=role;Object.keys(spec.stats||{}).forEach(function(field){if(fields.indexOf(field)>=0)target[field]=spec.stats[field];});result[local]=target;}
    put(row,source,number);
    var previous=row;
    forms.forEach(function(base,index){var local=number+index+1,next=clone(base);put(next,base,local);previous.Data[2]=local;previous=next;});
  });return result;
}
function activate(stage){active=stage;cachedData=null;cached=null;}
function transfer(source,target,waves){
  if(!source.EnemyProfiles)return;var map={};function use(id){if(!source.EnemyProfiles[id])return id;if(map[id])return map[id];target.EnemyProfiles=target.EnemyProfiles||{};var next=Number(id);if(target.EnemyProfiles[next]&&JSON.stringify(target.EnemyProfiles[next])!==JSON.stringify(source.EnemyProfiles[id])){next=1000000000;while(target.EnemyProfiles[next])next+=3;}target.EnemyProfiles[next]=clone(source.EnemyProfiles[id]);map[id]=next;return next;}
  waves.forEach(function(wave){if(Array.isArray(wave.SpawnTimeline))wave.SpawnTimeline.forEach(function(entry){entry.unitId=use(entry.unitId);});if(Array.isArray(wave.RefreshSoldierKind))wave.RefreshSoldierKind=wave.RefreshSoldierKind.map(function(line){var index=String(line).indexOf('#');if(index<0)return line;return line.slice(0,index+1)+line.slice(index+1).split(';').map(function(pair){var parts=pair.split(',');parts[0]=String(use(Number(parts[0])));return parts.join(',');}).join(';');});});
}
function clear(stage){if(!stage||active===stage){active=null;cachedData=null;cached=null;}}
function current(data,id){if(!active||!active.EnemyProfiles||Number(id)<1000000000)return null;if(cachedData!==data){cached=records(active,data.SoldierCfg,data.GameTools);cachedData=data;}return Object.prototype.hasOwnProperty.call(cached,id)?cached[id]:null;}
exports.fields=fields;exports.validate=validate;exports.records=records;exports.transfer=transfer;exports.activate=activate;exports.clear=clear;exports.current=current;exports.referenceIds=referenceIds;
exports.configuredClass = configuredClass;
exports.isLegacyBoss = isLegacyBoss;
exports.enemyClass = enemyClass;
