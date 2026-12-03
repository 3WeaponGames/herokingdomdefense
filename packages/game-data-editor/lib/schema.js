'use strict';
const UnitRecords=require('./unit-records');
const EnemyClasses=require('./enemy-classes');
const Kingdoms=require('./unit-kingdoms');
const MapCatalog=require('./map-catalog');
const HeroWeapons=require('../../../assets/_script/HeroWeapons');
const FightingTypeDamage=require('../../../assets/_script/FightingTypeDamage');
const UnitAttack=require('../../../assets/_script/UnitAttackRules');
const EnemyTargeting=require('../../../assets/_script/EnemyTargeting');
const EnemyTransform=require('../../../assets/_script/EnemyTransform');
const EnemySkills=require('../../../assets/_script/EnemySkills');
const TowerCombat=require('../../../assets/_script/TowerCombat');
const UnitPacks=require('../../hkd-characters/lib/unit-packs');
const StageTasks=require('./stage-tasks');
const {MIN_SPAWN_INTERVAL}=require('./wave-timing');

// Editing metadata. Storage keys and runtime identifiers intentionally stay unchanged.
const own = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);
const unwrap = value => value && own(value, 'data') ? value.data : value;
const clone = value => JSON.parse(JSON.stringify(value));
const LABELS = {
  Name:'Name', name:'Name', Describe:'Description', LevelUpDescribe:'Upgrade description',
  Level:'Stage / progression level', Wave:'Wave number', Map:'Home map image', EnemyAni:'Home enemy animation', prefab:'Model / prefab',
  InGameCoefficient:'Battle coefficient',GoldSupplyCoefficient:'Gold supply coefficient',ConversionCoefficient:'Silver conversion coefficient',
  EquipLevelCap:'Equipment level cap', HealthCoefficient:'Enemy HP multiplier',AttackCoefficient:'Enemy attack multiplier',
  StartSliver:'Starting silver',CommerceSliver:'Silver from reward ad',WaveReward:'Wave rewards',Challenge:'Challenges',ChallengeReward:'Challenge rewards',
  HomeLevel1Unlock:'Castle level 1 — building unlocks',HomeLevel2Unlock:'Castle level 2 — building unlocks',HomeLevel3Unlock:'Castle level 3 — building unlocks',HomeLevel4Unlock:'Castle level 4 — building unlocks',
  Quality:'Rarity',Weight:'Selection weight',Image:'Icon',Icon:'Icon',icon:'Icon',sprBg:'Icon background',goodID:'Goods reference',Talent:'Effect implementation',param:'Effect values',PieceCost:'Fragments required',Conversion:'Conversion reward',Unlock:'Unlock requirement',Pamer:'Effect values',isPerecentage:'Display as percentage',
  lockCose:'Unlock cost (silver)',index:'Branch index',level:'Building level',BuildSliverCost:'Upgrade cost (silver)',VedioCount:'Reward ads required',vedioCount:'Reward ads required',
  Zoom:'Preview scale',Skin:'Model skin',Hp:'HP',BranchBuild:'Next upgrade branches',Excursion:'Icon offset',Data:'Special properties',
  EffectType:'Effect type',EquipName:'Equipment name',Parameters:'Stat value',GoldCost:'Gold cost',EquipBottom:'Icon background',EquipSkin:'Hero skin',
  AttackType:'Attack behavior',Health:'HP',AttackDamage:'Attack damage',AttackInterval:'Attacks per second',AttackRange:'Attack range',
  SearchRange:'Additional search range',SightRange:'Sight range',Speed:'Movement speed',BuildingCross:'Building collision rule',Suppressed:'Countered unit',DeathAni:'Death duration (seconds)',AttackPriority:'Target priority',loadIcon:'Battle icon',
  kindID:'Talent effect',EffectNumber:'Effect values',vaulePercentage:'Display as percentage',Value:'Value',EffectKey:'Relic mechanic',RequiredHeroStyles:'Required fighting styles',
  MissionNumber:'Missions per battle',MissionType:'Mission selection mode',MissionID:'Mission pool / sequence',Award:'Mission rewards',BattleTasks:'Battle tasks',
  enumValue:'Runtime ID',enumKey:'Behavior identifier',ID:'Record ID',id:'Category ID',
  StaminaLimit:'Maximum stamina',StaminaRecover:'Stamina recovery interval (seconds)',GoldSupply:'Gold reward amount',DiamondSupply:'Diamond reward amount',
  StaminaSupply:'Stamina reward amounts',StaminaBuy:'Stamina purchase cost',SidebarGoldSupply:'Sidebar gold reward',ButtonUnlock:'Menu unlock stage / wave',
  AddDesktop:'Desktop shortcut reward',StaminaCost:'Campaign stamina cost',ReviveTime:'Revival delay (seconds)',CriticalDamage:'Critical damage multiplier',
  InvincibleTime:'Revival invulnerability (seconds)',RestrainedArms:'Counter damage multiplier',RefreshInterval:'Spawn interval (seconds)',
  BackToReady:'Return delay (seconds)',unlockDefense:'Defense mode unlock stage',cdTimeDefense:'Defense mode cooldown (seconds)'
};
const EQUIPMENT = ['Chest • HP','Helmet • HP regeneration','Secondary item • Special bonuses','Main weapon • Attack damage','Cloak • Attack speed','Mount • Movement speed'];
const RARITIES = ['Common','Rare','Epic','Legendary'];
const BUILDINGS = {1:'Castle Keep',2:'Arrow Tower',3:'Barracks',4:'House',5:'Mill',6:'Wall'};
// Progression can reuse an explicit native collider tag at later visual tiers.
const BUILDING_LEVEL_CAP = {1:4,2:4,3:4,4:4,5:4,6:3};
// Collider tags identify map geometry independently of building branch IDs.
const BUILDING_COLLIDER_CAP = {1:3,2:3,3:10,4:3,5:3,6:3};
function buildingLevelCap(id,level){return BUILDING_LEVEL_CAP[id];}
const PERK_LABELS = {
  50001:['Targets per attack'],50002:['Soldier HP bonus','Soldier attack bonus'],50003:['Kills required','Silver reward'],50004:['Silver each day'],
  50005:['Invincibility duration (seconds)'],50006:['Enemy attack reduction'],50007:['House silver bonus'],50008:['Hero HP recovered'],50009:['Silver cost reduction'],
  50010:['Silver reward'],50011:['Buildings to upgrade'],50012:['Towers to construct'],50013:['Attack bonus','Attack speed bonus'],50014:['Critical chance bonus'],
  50015:['Movement speed reduction'],50016:['Hero HP recovered'],50017:['Soldier attack bonus'],50018:['Attack speed bonus'],50019:['Hero attack bonus'],
  50020:['Soldier attack bonus'],50021:['Movement speed bonus'],50022:['HP regeneration bonus'],50023:['Soldier capacity bonus'],
  50024:['Effect parameter (reserved)'],50025:['Melee enemy HP reduction'],50026:['Silver production bonus'],50027:['Hero attack bonus'],
  50028:['Attack speed bonus'],50029:['Silver reward'],50030:['Attack range bonus'],50031:['Soldier movement bonus'],50032:['Soldier HP bonus'],
  50033:['Ranged enemy attack reduction'],50034:['Castle attack bonus'],50035:['Movement speed bonus'],50036:['HP regeneration bonus'],50037:['Critical chance bonus'],
  50038:['Melee enemy HP reduction'],50039:['Tower HP bonus'],50040:['Hero HP bonus'],50041:['Hero attack bonus','Attack range reduction'],
  50042:['Attack speed bonus','Attack reduction'],50043:['Soldier attack bonus'],50044:['Attack speed bonus','Movement reduction'],50045:['Range bonus','HP reduction'],
  50046:['Tower damage bonus','Building HP reduction'],50047:['House silver cost reduction','Barracks silver cost increase'],50048:['Wall HP bonus','Castle HP reduction'],
  50049:['Hero attack bonus'],50050:['Attack speed bonus'],50051:['Attack range bonus'],50052:['Soldier movement bonus'],50053:['Soldier HP bonus'],
  50054:['Castle attack bonus'],50055:['Tower HP bonus'],50056:['Ranged enemy attack reduction'],50057:['Soldier HP bonus','Soldier attack bonus'],
  50058:['Sniper Tower damage bonus'],50059:['Arrow Tower damage bonus'],50060:['Cannon Tower damage bonus'],
  50061:['Hero skill cooldown reduction'],50062:['Mill defense damage bonus'],
  50063:['Sniper Tower damage bonus'],50064:['Arrow Tower damage bonus'],50065:['Cannon Tower damage bonus'],
  50066:['Hero skill cooldown reduction'],50067:['Wall HP bonus'],50068:['Barracks troop respawn time reduction'],
  50069:['Tower HP bonus','Tower attack bonus'],50070:['Soldier HP bonus','Soldier attack bonus'],50071:['Hero HP bonus','Hero attack bonus']
};
const UNIT_DATA = {
  90006:['Attack speed bonus','Effect duration (seconds)','Effect radius','Maximum targets'],
  90007:['Splash damage','Splash radius','Maximum splash targets'],
  90009:['HP restored (%)','Healing radius','Maximum healing targets'],
  90010:['Spell behavior','Spell interval (seconds)','Next form unit'],
  90011:['Spell behavior','Spell interval (seconds)','Next form unit'],
  90012:['Spell behavior','Spell interval (seconds)','Damage reduction','Effect radius','Maximum targets','Effect duration (seconds)']
};
function human(key) { return LABELS[key] || String(key).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' '); }
function token(text) { const m = /^\[\[loc:([^\]]+)\]\]$/.exec(String(text || '')); return m ? m[1] : null; }
function resolve(text, catalog, language) {
  return String(text === undefined ? '' : text).replace(/\[\[loc:([^\]]+)\]\]/g, (_,key) => {
    const entry = catalog && catalog.entries && catalog.entries[key];
    return entry && (entry[language || 'en'] || entry.en || entry.zh) || key;
  });
}
function parseSpawn(text) {
  if (typeof text !== 'string' || !/^\d+#(?:-1|\d+),\d+(;(?:-1|\d+),\d+)*$/.test(text)) throw new Error('Use a lane and ordered unit/count groups.');
  const split=text.split('#');
  return {lane:Number(split[0]),groups:split[1].split(';').map(group => {const parts=group.split(',');return {unit:Number(parts[0]),count:Number(parts[1])};})};
}
function encodeSpawn(row) { return String(row.lane)+'#'+row.groups.map(g=>g.unit+','+g.count).join(';'); }
function formatEffect(row, catalog, language, valuesKey, flagsKey) {
  const values=row[valuesKey || 'Pamer'] || [],flags=row[flagsKey || 'isPerecentage'] || [];
  return resolve(row.Describe || row.LevelUpDescribe || '',catalog,language).replace(/\{(\d+)\}/g,(_,n)=>{
    const value=values[Number(n)];
    return value === undefined ? '{'+n+'}' : flags[n] ? String(Number((value * 100).toFixed(2)))+'%' : String(value);
  });
}
function descriptor(key, context) {
  context=context || {};
  const result={label:human(key)};
  if (['ID','id','enumValue','enumKey','index','EffectType','AttackType','BehaviorTemplate','MonsterSource','MonsterPack','CampaignBaseUnit','AppearanceSourceUnit'].indexOf(key)>=0) result.readOnly=true;
  if (['isPerecentage','vaulePercentage'].indexOf(key)>=0) result.readOnly=true;
  if (key==='AttackPriority') {result.readOnly=true;result.help='Legacy authored metadata. Current runtime selects the nearest eligible target and does not read this array.';}
  if (key==='Quality') result.options=RARITIES.map((label,i)=>({value:i+1,label}));
  if (key==='BuildingCross') result.options=[{value:0,label:'Flight (cross walls and gates)'},{value:1,label:'Ground'}];
  if (key==='Suppressed') {result.label='Damage bonus against';result.help='Deals the configured counter-damage multiplier to this opposing unit. Does not change target priority.';}
  if (key==='CounterType') {result.label='Countered fighting type';result.help='Applies the configured damage multiplier to every opposing unit assigned to this type. Does not change target priority.';}
  if(key==='SightRange'){result.min=0;result.help='Absolute allied awareness radius in world units, independent of hero weapon range. Missing values use 240. A longer attack range is preserved for direct attacks.';}
  if(key==='SearchRange'&&context.side==='ally'){result.label='Additional search range (legacy)';result.help='Preserved legacy metadata. Allies now use Sight range for awareness; enemy search settings keep their existing behavior.';}
  if (key==='AttackInterval') {result.min=0.000001;result.help='Runtime attack rate: higher values attack more frequently. Animation playback speed is separate.';}
  if (key==='HealthRegenPercent') {
    result.label='HP regeneration per second (%)';result.percent=true;result.min=0;
    result.help='Percentage of maximum HP restored each second during battle.';
  }
  if (['Health','Hp','Zoom'].indexOf(key)>=0) result.min=0.000001;
  if (['Weight','AttackDamage','AttackRange','SearchRange','Speed','DeathAni','GoldCost','lockCose','BuildSliverCost','VedioCount','vedioCount','StartSliver','CommerceSliver','EquipLevelCap','MissionNumber','MissionType'].indexOf(key)>=0) result.min=0;
  if(context.table==='BuildEnum'){
    if(key==='level'){result.min=1;result.integer=true;const level=context.building&&context.building.levelList&&context.building.levelList[context.levelIndex];if(own(BUILDING_LEVEL_CAP,context.id))result.max=buildingLevelCap(context.id,level);result.help='Progression level used by castle unlocks. Branch indices and authored collision footprints stay independent of this level.';}
    if(['lockCose','BuildSliverCost','VedioCount'].indexOf(key)>=0)result.integer=true;
    if(key==='BuildSliverCost'){result.label='Next purchase cost (silver)';result.help='Charged while upgrading from this branch. The destination also uses this value to choose silver or reward-ad presentation.';}
    if(key==='VedioCount'){result.label='Legacy reward-ad count';result.readOnly=true;result.help='Preserved authored metadata. The current upgrade dialog does not read this count.';}
    if(key==='Zoom'){result.label='Upgrade card icon scale';result.help='Scale of the icon in the upgrade choice dialog. The building’s map model uses its authored skin.';}
    if(key==='Excursion')result.label='Upgrade card icon offset';
  }
  if (/Coefficient$/.test(key)) result.min=0;
  if (key==='Parameters' && context.equipment) result.label=EQUIPMENT[context.equipment-1].split(' • ')[1];
  if(key==='Parameters'&&!context.weaponStats&&context.equipment===3)result.label='Damage';
  if(key==='Parameters'&&!context.weaponStats&&context.equipment===4)result.label='Attack range';
  if(key==='Parameters'&&context.baseDamage)result.label='Base damage (Archer curve)';
  if (key==='Level' && context.table==='LevelCfg' || key==='Wave' || key==='Level' && context.table==='EquipCfg') result.readOnly=true;
  if (['Image','Icon','icon','sprBg','Map','loadIcon','EquipBottom'].indexOf(key)>=0) {
    result.asset='images';
    result.bundle=key==='Map'?'KinghtFallIconMap':key==='loadIcon'?'KinghtFallEnemy':key==='EquipBottom'||key==='icon'||key==='sprBg'?'KinghtFallIconGood':context.table==='BuffCfg'?'KinghtFallIconBuff':context.table==='BuildEnum'?'KinghtFallIconBuild':context.table==='EquipCfg'?'KinghtFallIconCharacter':context.table==='TalentCfg'?'KinghtFallIconTalent':null;
  }
  if(['goodID','Talent','EffectKey','itemID','type'].indexOf(key)>=0&&context.table==='TreasureCfg')result.readOnly=true;
  if(key==='EffectKey'&&context.table==='TreasureCfg')result.help='Stable implementation identity; changing this text does not create a new combat mechanic.';
  if(key==='RequiredHeroStyles'&&context.table==='TreasureCfg'){
    result.options=HeroWeapons.styles.map(style=>({value:style.id,label:style.name}));
    result.help='Only these equipped fighting styles activate this relic. Select all six style IDs to allow every class. Omitting the field restores this relic\'s original style requirements.';
  }
  if(key==='Level'&&context.table==='TreasureCfg')result.readOnly=true;
  if (key==='prefab') result.asset='prefabs';
  if (key==='EnemyAni') result.asset='animations';
  return result;
}
function dataDescriptor(context, index) {
  let label='Parameter '+(index+1), percent=false, readOnly=false, min=0, integer=false, help;
  if(context.table==='BuildEnum') {
    const id=Number(context.id);
    const list=(id===1||id===2)?['Attack damage','Attacks per second','Attack range']:id===3?['Soldier capacity','Soldier type','Respawn time (seconds)']:(id===4||id===5)?['Silver per wave','Reserved property']:[];
    label=list[index] || label;
    if ((id===4||id===5)&&index>0 || id===6){readOnly=true;help='Preserved authored metadata; this building does not use this property.';}
    if((id===1||id===2)&&index===1){min=0.000001;help='Runtime attack rate: higher values attack more frequently.';}
    if(id===3&&index===0){integer=true;help='Base roster size before perks and bonus soldiers.';}
    if(id===3&&index===1){integer=true;help='Choose an implemented allied unit. Its independent stats are edited under Allies in the Units panel.';}
    if(id===3&&index===2){min=0.000001;help='Delay before one dead soldier returns.';}
  } else if(context.table==='SoldierCfg') {
    const behavior=UnitRecords.behavior(context.unit,context.id);
    label=(UNIT_DATA[behavior] || [])[index] || label;
    percent=behavior===90006&&index===0 || behavior===90009&&index===0 || behavior===90012&&index===2;
    if ([90010,90011,90012].indexOf(Number(context.id))>=0 && index===0) readOnly=true;
  }
  return {label,percent,readOnly,min,integer,help};
}
function validate(documents, changes) {
  const docs={};Object.keys(documents || {}).forEach(k=>docs[k]=unwrap(documents[k]));
  const issues=[],base=docs.A || {},catalog=docs.catalog || {entries:{}},units=base.SoldierCfg || {},talents=base.TalentCfg || {};
  const stageDocs=['A','B','D'].filter(doc=>docs[doc]);
  function touched(doc,path) {
    if(!changes) return true;
    return changes.some(change=>{
      if(change.doc===doc) {
        const p=change.path || [];
        if(p.slice(0,Math.min(p.length,path.length)).every((key,i)=>String(key)===String(path[i]))) return true;
      }
      if(doc==='A'&&path[0]==='BuildEnum')return change.doc==='catalog'||change.doc==='A'&&['SoldierCfg','AllyCfg'].includes((change.path||[])[0])&&path[path.length-2]==='Data'&&path[path.length-1]===1;
      return doc!=='catalog'&&((change.doc==='A'&&['SoldierCfg','AllyCfg','BuildEnum','TalentCfg','EquipCfg','GoodsCfg'].indexOf((change.path||[])[0])>=0)||stageDocs.includes(change.doc)&&(change.path||[])[0]==='LevelCfg'||change.doc==='catalog');
    });
  }
  function issue(doc,path,message,severity) {issues.push({severity:severity || (touched(doc,path)?'error':'warning'),doc,path,message});}
  function number(doc,path,value,min,integer) {if(typeof value!=='number'||!Number.isFinite(value)||value<min||(integer&&!Number.isInteger(value)))issue(doc,path,(integer?'Whole number':'Number')+' must be '+(min===0?'zero or greater':min+' or greater')+'.');}
  function checkTokens(value,doc,path) {
    if(typeof value==='string') {const key=token(value);if(key&&!own(catalog.entries,key))issue(doc,path,'Missing translation: '+key);}
    else if(value&&typeof value==='object')Object.keys(value).forEach(k=>checkTokens(value[k],doc,path.concat(Array.isArray(value)?Number(k):k)));
  }
  function rewards(value,doc,path) {if(value===undefined)return;if(!Array.isArray(value))return issue(doc,path,'Rewards must be an array of goods ID and amount pairs.');value.forEach((reward,i)=>{if(!Array.isArray(reward)||reward.length!==2) return issue(doc,path.concat(i),'Reward must contain a goods ID and amount.');number(doc,path.concat(i,1),reward[1],0,true);if(!base.GoodsCfg || !base.GoodsCfg[reward[0]])issue(doc,path.concat(i,0),'Unknown reward item '+reward[0]+'.');});}
  stageDocs.forEach(doc=>{
    const data=docs[doc]; if(!data)return;
    checkTokens(data,doc,[]);
    (data.LevelCfg || []).forEach((stage,index)=>{
      const p=['LevelCfg',index];
      if(!stage||typeof stage!=='object'||Array.isArray(stage))return issue(doc,p,'Each stage must be an object.');
      const StageProfiles=require('../../../assets/_script/EnemyStageProfiles'),stageUnits=StageProfiles.records(stage,units,docs.overrides||base.GameTools);
      for(const message of StageProfiles.validate(stage,units))issue(doc,p.concat('EnemyProfiles'),message);
      for(const problem of StageTasks.issues(stage.BattleTasks,base))issue(doc,p.concat('BattleTasks',problem.path),problem.message);
      if(stage.Level!==index+1)issue(doc,p.concat('Level'),'Stage IDs must remain contiguous and match their array position.');
      if(!MapCatalog.has(stage.prefab))issue(doc,p.concat('prefab'),'Choose an authored playable map ('+MapCatalog.IDS.join(', ')+').');
      ['InGameCoefficient','GoldSupplyCoefficient','ConversionCoefficient','EquipLevelCap'].forEach(k=>number(doc,p.concat(k),stage[k],0,k==='EquipLevelCap'));
      if(!Array.isArray(stage.WaveCfg)||!stage.WaveCfg.length)return issue(doc,p.concat('WaveCfg'),'A stage requires at least one wave.');
      stage.WaveCfg.forEach((wave,wi)=>{
        const w=p.concat('WaveCfg',wi);
        if(!wave||typeof wave!=='object'||Array.isArray(wave))return issue(doc,w,'Each wave must be an object.');
        if(wave.Wave!==wi+1||wave.id!==stage.Level)issue(doc,w,'Wave number and stage ID must match their position.');
        ['HealthCoefficient','AttackCoefficient','StartSliver','CommerceSliver'].forEach(k=>number(doc,w.concat(k),wave[k],0,/Sliver/.test(k)));
        const lanes=new Set();let total=0;
        if(own(wave,'SpawnTimeline')&&!Array.isArray(wave.SpawnTimeline))issue(doc,w.concat('SpawnTimeline'),'Timed spawns must be an array.');
        if(Array.isArray(wave.SpawnTimeline))wave.SpawnTimeline.forEach((entry,si)=>{
          const s=w.concat('SpawnTimeline',si);
          if(!entry||typeof entry!=='object'||Array.isArray(entry))return issue(doc,s,'Each timed spawn group must be an object.');
          number(doc,s.concat('spawnId'),entry.spawnId,1,true);number(doc,s.concat('count'),entry.count,1,true);
          for(const key of ['spawnId','unitId','count'])if(!Number.isSafeInteger(entry[key])||entry[key]<1)issue(doc,s.concat(key),'Spawn IDs and quantities must be positive safe whole numbers.');
          number(doc,s.concat('startSeconds'),entry.startSeconds,0,false);number(doc,s.concat('intervalSeconds'),entry.intervalSeconds,entry.count>1?MIN_SPAWN_INTERVAL:0,false);
          if(!Number.isFinite(entry.startSeconds+(entry.count-1)*entry.intervalSeconds))issue(doc,s.concat('intervalSeconds'),'The final spawn time must be finite.');
          if(!stageUnits[entry.unitId]||!stageUnits[entry.unitId].prefab)issue(doc,s.concat('unitId'),'Choose a spawnable unit.');
          total+=entry.count;
        });else if(!Array.isArray(wave.RefreshSoldierKind))issue(doc,w.concat('RefreshSoldierKind'),'Legacy spawns must be an array.');else wave.RefreshSoldierKind.forEach((encoded,si)=>{
          const s=w.concat('RefreshSoldierKind',si);let parsed;
          try {parsed=parseSpawn(encoded);} catch(e){issue(doc,s,e.message);return;}
          const maxLane=MapCatalog.lanes(stage.prefab);
          if(parsed.lane<1||parsed.lane>maxLane)issue(doc,s,'Spawn lane must identify an authored lane (1–'+maxLane+').');
          if(lanes.has(parsed.lane))issue(doc,s,'Duplicate spawn lane '+parsed.lane+' would overwrite an earlier group.');lanes.add(parsed.lane);
          parsed.groups.forEach(g=>{if(g.unit!==-1&&(!stageUnits[g.unit]||!stageUnits[g.unit].prefab))issue(doc,s,'Unit '+g.unit+' cannot spawn directly (missing unit or prefab).');if(!Number.isInteger(g.count)||g.count<=0)issue(doc,s,'Unit quantity must be a positive whole number.');if(g.unit!==-1)total+=g.count;});
        });
        if(total<=0)issue(doc,w.concat(Array.isArray(wave.SpawnTimeline)?'SpawnTimeline':'RefreshSoldierKind'),'A wave requires at least one spawning unit.');
        if(!Array.isArray(wave.WaveReward))issue(doc,w.concat('WaveReward'),'Wave rewards must be an array.');else rewards(wave.WaveReward,doc,w.concat('WaveReward'));
      });
      ['HomeLevel1Unlock','HomeLevel2Unlock','HomeLevel3Unlock','HomeLevel4Unlock'].forEach(key=>{
        if(stage[key]!==undefined&&!Array.isArray(stage[key])){issue(doc,p.concat(key),'Building unlocks must be an array.');return;}
        (stage[key]||[]).forEach((row,i)=>{if(!Array.isArray(row)||row.length!==2||!BUILDINGS[row[0]]||!Number.isInteger(row[1])||row[1]<1)issue(doc,p.concat(key,i),'Choose a valid building type and positive map slot ID.');});
      });
      if((stage.Challenge||[]).length!==(stage.ChallengeReward||[]).length)issue(doc,p.concat('ChallengeReward'),'Each challenge needs its matching reward list.');
      (stage.Challenge||[]).forEach((v,i)=>{if([1,2,3].indexOf(v)<0)issue(doc,p.concat('Challenge',i),'Choose an existing challenge (1: clear, 2: hero survives, 3: castle unharmed).');});
      if(stage.ChallengeReward!==undefined&&!Array.isArray(stage.ChallengeReward))issue(doc,p.concat('ChallengeReward'),'Challenge rewards must be an array of reward lists.');else (stage.ChallengeReward||[]).forEach((r,i)=>rewards(r,doc,p.concat('ChallengeReward',i)));
    });
  });
  (base.BuffCfg||[]).forEach((perk,i)=>{
    const p=['BuffCfg',i];number('A',p.concat('Quality'),perk.Quality,1,true);if(perk.Quality>4)issue('A',p.concat('Quality'),'Rarity must be Common, Rare, Epic or Legendary.');
    number('A',p.concat('Weight'),perk.Weight,0,false);
    if(perk.Unlock&&!talents[perk.Unlock])issue('A',p.concat('Unlock'),'Unknown talent prerequisite.');
    if(!Array.isArray(perk.Pamer)||perk.Pamer.length!==(perk.isPerecentage||[]).length)issue('A',p.concat('Pamer'),'Effect values must match the existing parameter display flags.');
    (perk.Pamer||[]).forEach((v,j)=>number('A',p.concat('Pamer',j),v,0,false));
  });
  for(let rarity=1;rarity<=4;rarity++){
    const available=(base.BuffCfg||[]).filter(p=>p.Quality===rarity&&!p.Unlock&&p.Weight>0&&p.Repeatable!==true);
    if(!available.length)issue('A',['BuffCfg'],'Rarity '+RARITIES[rarity-1]+' needs a positive-weight perk available without a talent prerequisite.');
  }
  for(const table of ['SoldierCfg','AllyCfg'])Object.keys(base[table]||{}).forEach(id=>{
    const unit=base[table][id],p=[table,id],opponents=table==='AllyCfg'?units:base.AllyCfg||units;
    if(unit.ID!==Number(id))issue('A',p.concat('ID'),'Unit ID must match its table key.');
    if(own(unit,'MonsterSource')&&!UnitPacks.isMonsterSource(unit.MonsterSource))issue('A',p.concat('MonsterSource'),'Choose a source from an imported monster pack.');
    if(own(unit,'MonsterPack')&&!UnitPacks.packs.some(pack=>pack.id===unit.MonsterPack&&pack.id!=='character-maker'))issue('A',p.concat('MonsterPack'),'Choose an imported monster pack.');
    if(own(unit,'BehaviorTemplate')){
      const template=units[unit.BehaviorTemplate],profiles=(docs.overrides||base.GameTools||{}).unitProfiles||{};
      const bossProfile=unit.BehaviorTemplate===90010&&profiles.entries?.[id]?.baseId===90010;
      const bossForm=profiles.bossForms?.[id]?.source===unit.BehaviorTemplate;
      const supported=UnitRecords.BEHAVIOR_TEMPLATES.includes(unit.BehaviorTemplate)||bossProfile||bossForm;
      const custom=UnitAttack.active(unit),customType=custom&&(custom.delivery==='melee'?1:2);
      if(!supported||!template||unit.AttackType!==template.AttackType&&(!custom||unit.AttackType!==customType)){
        issue('A',p.concat('BehaviorTemplate'),'Imported monster behavior must match an existing implemented controller template.');
      }
    }
    if(own(unit,'CampaignBaseUnit')&&(!Number.isInteger(unit.CampaignBaseUnit)||unit.CampaignBaseUnit<90001||unit.CampaignBaseUnit>90009||!units[unit.CampaignBaseUnit]||unit.BehaviorTemplate!==unit.CampaignBaseUnit))issue('A',p.concat('CampaignBaseUnit'),'Campaign profile must reference its implemented legacy enemy controller.');
    if(own(unit,'AppearanceSourceUnit')&&(!Number.isInteger(unit.AppearanceSourceUnit)||!units[unit.AppearanceSourceUnit]||!units[unit.AppearanceSourceUnit].MonsterSource))issue('A',p.concat('AppearanceSourceUnit'),'Campaign appearance must reference an imported source-roster monster.');
    if(own(unit,'CampaignBaseUnit')!==own(unit,'AppearanceSourceUnit'))issue('A',p.concat('CampaignBaseUnit'),'Campaign profiles require both controller and appearance source references.');
    if(own(unit,'Guide')){
      if(!unit.Guide||typeof unit.Guide!=='object'||Array.isArray(unit.Guide))issue('A',p.concat('Guide'),'Unit guide must retain its object format.');
      else for(const field of ['description','lore'])if(own(unit.Guide,field)&&typeof unit.Guide[field]!=='string')issue('A',p.concat('Guide',field),'Guide text must be a literal string or a localization token.');
    }
    if(own(unit,'UnitAttack'))for(const problem of UnitAttack.issues(unit.UnitAttack)){
      issue('A',problem.field?p.concat('UnitAttack',problem.field):p.concat('UnitAttack'),problem.message);
    }
    if(table==='SoldierCfg'&&own(unit,'EnemyTargeting')){
      const problem=EnemyTargeting.issue(unit.EnemyTargeting);
      if(problem)issue('A',p.concat('EnemyTargeting'),problem);
    }
    if(own(unit,'TransformSkill')){
      const problem=table==='SoldierCfg'?EnemyTransform.issue(unit,unit.TransformSkill,units,docs.overrides||base.GameTools):'Transform is available on enemy profiles.';
      if(problem)issue('A',p.concat('TransformSkill'),problem);
    }
    if(own(unit,'EnemySkills')){
      const settings=docs.overrides||base.GameTools;
      const problem=table==='SoldierCfg'&&EnemyTransform.supported(unit,settings)?EnemySkills.issue(unit.EnemySkills,units,settings):'Choose a spawnable enemy profile for skills.';
      if(problem)issue('A',p.concat('EnemySkills'),problem);
    }
    ['Health','AttackInterval'].forEach(k=>number('A',p.concat(k),unit[k],Number.MIN_VALUE,false));
    if(own(unit,'HealthRegenPercent'))number('A',p.concat('HealthRegenPercent'),unit.HealthRegenPercent,0,false);
    ['AttackDamage','AttackRange','SearchRange','Speed','DeathAni'].forEach(k=>{if(own(unit,k))number('A',p.concat(k),unit[k],0,false);});
    if(table==='AllyCfg'&&own(unit,'SightRange'))number('A',p.concat('SightRange'),unit.SightRange,0,false);
    if(unit.CounterType===undefined&&unit.Suppressed&&!opponents[unit.Suppressed])issue('A',p.concat('Suppressed'),'Opposing unit does not exist.');
    if(unit.CounterType!==undefined&&(typeof unit.CounterType!=='string'||unit.CounterType&&!((docs.overrides||base.GameTools||{}).unitTypes||{})[unit.CounterType]))issue('A',p.concat('CounterType'),'Choose an existing fighting type, or None.');
    if(own(unit,'OverrideCounterType')&&(table!=='AllyCfg'||typeof unit.OverrideCounterType!=='boolean'||unit.OverrideCounterType&&typeof unit.CounterType!=='string'))issue('A',p.concat('OverrideCounterType'),'An ally counter override requires a saved countered fighting type or None.');
    (unit.AttackPriority||[]).forEach((v,i)=>{if([1,2,3,4].indexOf(v)<0)issue('A',p.concat('AttackPriority',i),'Unknown target priority.');});
    (unit.Data||[]).forEach((v,i)=>number('A',p.concat('Data',i),v,0,false));
    if(table==='SoldierCfg'&&(id==='90010'||id==='90011')&&(!unit.Data||!units[unit.Data[2]]))issue('A',p.concat('Data',2),'Next boss form must exist.');
  });
  Object.keys(base.BuildEnum||{}).filter(id=>id!=='0').forEach(id=>{
    const building=base.BuildEnum[id],p=['BuildEnum',id],levels=building.levelList;
    if(own(building,'UnbuiltPad')&&!require('../../../assets/_script/BuildingPurchaseField').valid(building.UnbuiltPad))issue('A',p.concat('UnbuiltPad'),'Unbuilt name card needs finite X/Y offsets.');
    if(own(building,'PlacementVariants')&&!require('../../../assets/_script/BuildingPurchaseField').validVariants(building.PlacementVariants))issue('A',p.concat('PlacementVariants'),'Placement variants need unique IDs and display names.');
    number('A',p.concat('lockCose'),building.lockCose,0,true);
    if(!Array.isArray(levels)||!levels.length){issue('A',p.concat('levelList'),'A building requires at least one authored branch.');return;}
    const byIndex=new Map(levels.map(level=>[level.index,level])),indices=new Set();
    if(own(building,'InitialChoices')){
      const choices=building.InitialChoices,at=p.concat('InitialChoices');
      if(!Array.isArray(choices)||!choices.length||choices.length>4)issue('A',at,'Choose one to four level-one construction branches.');
      else choices.forEach((choice,j)=>{if(!Number.isInteger(choice)||choice<1||!byIndex.has(choice))issue('A',at.concat(j),'Construction choice must reference an existing branch.');else if(byIndex.get(choice).level!==1)issue('A',at.concat(j),'Construction choices must start at level one.');else if(choices.indexOf(choice)!==j)issue('A',at.concat(j),'A construction branch cannot be offered twice.');});
    }
    const graph={};levels.forEach((level,i)=>{
      const q=p.concat('levelList',i);if(!Number.isInteger(level.index)||level.index<1||indices.has(level.index)||level.ID!==Number(id))issue('A',q,'Building branches need unique positive indices and their category owner ID.');
      indices.add(level.index);
      number('A',q.concat('level'),level.level,1,true);
      if(own(level,'PurchaseField')&&!require('../../../assets/_script/BuildingPurchaseField').valid(level.PurchaseField))issue('A',q.concat('PurchaseField'),'Ground pad settings need finite X/Y offsets and a Southwest checkbox.');
      const cap=buildingLevelCap(id,level);
      if(own(BUILDING_LEVEL_CAP,id)&&level.level>cap)issue('A',q.concat('level'),'This building has authored map interaction nodes only through level '+cap+'.');
      if(own(BUILDING_COLLIDER_CAP,id)&&level.index>BUILDING_COLLIDER_CAP[id]&&!own(level,'ColliderIndex'))issue('A',q.concat('ColliderIndex'),'New branch indices must reuse an explicit authored map collider tag.');
      if(own(level,'ColliderIndex')){
        number('A',q.concat('ColliderIndex'),level.ColliderIndex,1,true);
        if(own(BUILDING_COLLIDER_CAP,id)&&level.ColliderIndex>BUILDING_COLLIDER_CAP[id])issue('A',q.concat('ColliderIndex'),'Collision footprint must reference an authored map collider tag (1–'+BUILDING_COLLIDER_CAP[id]+').');
      }
      if(own(level,'Tower')){
        const tower=level.Tower,at=q.concat('Tower');
        if(id!=='1'&&id!=='2')issue('A',at,'Attack settings apply only to keeps and tower branches.');
        if(!tower||typeof tower!=='object'||Array.isArray(tower))issue('A',at,'Tower settings must retain their object format.');
        else {
          if(own(tower,'attackType')){
            if(id==='1'&&tower.attackType!=='arrow')issue('A',at.concat('attackType'),'Keep volleys use arrows.');
            else if(!['arrow','cannon','sniper'].includes(tower.attackType))issue('A',at.concat('attackType'),'Choose Arrow, Cannon or Sniper.');
          }
          if(own(tower,'targeting')&&!['nearest','highestHp','lowestHp','farthest'].includes(tower.targeting))issue('A',at.concat('targeting'),'Choose an implemented tower target priority.');
          if(own(tower,'projectileSpeed'))number('A',at.concat('projectileSpeed'),tower.projectileSpeed,Number.MIN_VALUE,false);
          for(const key of ['shotsPerVolley','pierceTargets'])if(own(tower,key)&&!TowerCombat.validCount(tower[key]))issue('A',at.concat(key),'Enter a whole number of at least 1.');
          if(own(tower,'splashRadius'))number('A',at.concat('splashRadius'),tower.splashRadius,0,false);
          if(own(tower,'splashFalloff')){number('A',at.concat('splashFalloff'),tower.splashFalloff,0,false);if(tower.splashFalloff>1)issue('A',at.concat('splashFalloff'),'Splash edge damage multiplier must not exceed 1.');}
          if(own(tower,'projectileLook')&&typeof tower.projectileLook!=='string')issue('A',at.concat('projectileLook'),'Projectile appearance key must be a string; empty restores the attack type’s default.');
        }
      }
      const defense=level.MillDefense;
      if(id==='5'&&own(defense,'projectileSpeed'))number('A',q.concat('MillDefense','projectileSpeed'),defense.projectileSpeed,Number.MIN_VALUE,false);
      if(id==='5'&&own(defense,'splashFalloff')){
        const at=q.concat('MillDefense','splashFalloff');
        number('A',at,defense.splashFalloff,0,false);
        if(defense.splashFalloff>1)issue('A',at,'Splash edge damage multiplier must not exceed 1.');
      }
      if(own(level,'Appearance')){
        const appearance=level.Appearance,at=q.concat('Appearance');
        if(!appearance||typeof appearance!=='object'||Array.isArray(appearance))issue('A',at,'Map artwork must retain its object format.');
        else {
          if(typeof appearance.sprite!=='string'||!appearance.sprite.trim()||!require('./asset-validation').resourcePath(appearance.sprite)||/\.(png|jpe?g|webp)$/i.test(appearance.sprite))issue('A',at.concat('sprite'),'Choose an extension-free sprite resource path inside assets/resources.');
          ['width','height'].forEach(key=>{if(own(appearance,key))number('A',at.concat(key),appearance[key],Number.MIN_VALUE,false);});
          ['offsetX','offsetY','muzzleX','muzzleY'].forEach(key=>{if(own(appearance,key)&&(typeof appearance[key]!=='number'||!Number.isFinite(appearance[key])))issue('A',at.concat(key),'Artwork offsets must be finite numbers.');});
          if(own(appearance,'nightTint')&&(typeof appearance.nightTint!=='string'||!/^#?[0-9a-f]{6}$/i.test(appearance.nightTint)))issue('A',at.concat('nightTint'),'Night tint must be a six-digit hexadecimal color.');
          if(own(appearance,'lighting')){
            const lights=appearance.lighting,where=at.concat('lighting'),validRecord=value=>value&&typeof value==='object'&&!Array.isArray(value);
            const finite=(value,path)=>{if(typeof value!=='number'||!Number.isFinite(value))issue('A',path,'Light offsets must be finite numbers.');};
            const color=(value,path)=>{if(typeof value!=='string'||!/^#?[0-9a-f]{6}$/i.test(value))issue('A',path,'Light color must be a six-digit hexadecimal color.');};
            const sprite=(value,path)=>{if(typeof value!=='string'||!require('./asset-validation').resourcePath(value)||/\.(png|jpe?g|webp)$/i.test(value))issue('A',path,'Choose an extension-free lighting sprite path inside assets/resources.');};
            const glow=(value,path)=>{
              if(!validRecord(value)){issue('A',path,'A glow must retain its object format.');return;}
              ['x','y'].forEach(key=>{if(own(value,key))finite(value[key],path.concat(key));});
              ['width','height'].forEach(key=>{if(own(value,key))number('A',path.concat(key),value[key],Number.MIN_VALUE,false);});
              if(own(value,'color'))color(value.color,path.concat('color'));
              if(own(value,'sprite'))sprite(value.sprite,path.concat('sprite'));
              if(own(value,'opacity')){number('A',path.concat('opacity'),value.opacity,0,false);if(value.opacity>255)issue('A',path.concat('opacity'),'Light opacity must not exceed 255.');}
              if(own(value,'pulse')){number('A',path.concat('pulse'),value.pulse,0,false);if(value.pulse>1)issue('A',path.concat('pulse'),'Glow pulse must be between 0 and 1.');}
            };
            if(!Array.isArray(lights))issue('A',where,'Building lights must be an array.');
            else lights.forEach((light,index)=>{
              const lightAt=where.concat(index);
              if(!validRecord(light)){issue('A',lightAt,'A building light must retain its object format.');return;}
              if(own(light,'sprite'))sprite(light.sprite,lightAt.concat('sprite'));
              if(!own(light,'sprite')||own(light,'points')){
                if(!Array.isArray(light.points)||light.points.length<3)issue('A',lightAt.concat('points'),'A polygon light needs at least three points.');
                else light.points.forEach((point,pi)=>{if(!validRecord(point))issue('A',lightAt.concat('points',pi),'A light point needs finite X and Y.');else {finite(point.x,lightAt.concat('points',pi,'x'));finite(point.y,lightAt.concat('points',pi,'y'));}});
              }
              ['width','height'].forEach(key=>{if(own(light,key))number('A',lightAt.concat(key),light[key],Number.MIN_VALUE,false);});
              ['offsetX','offsetY'].forEach(key=>{if(own(light,key))finite(light[key],lightAt.concat(key));});
              if(own(light,'color'))color(light.color,lightAt.concat('color'));
              if(own(light,'opacity')){number('A',lightAt.concat('opacity'),light.opacity,0,false);if(light.opacity>255)issue('A',lightAt.concat('opacity'),'Light opacity must not exceed 255.');}
              if(own(light,'glow')&&light.glow!==true&&light.glow!==false)glow(light.glow,lightAt.concat('glow'));
              if(own(light,'glows')){if(!Array.isArray(light.glows))issue('A',lightAt.concat('glows'),'Per-aperture glows must be an array.');else light.glows.forEach((item,gi)=>glow(item,lightAt.concat('glows',gi)));}
            });
          }
          if(own(appearance,'destroyed')){
            const destroyed=appearance.destroyed,where=at.concat('destroyed');
            if(!destroyed||typeof destroyed!=='object'||Array.isArray(destroyed))issue('A',where,'Destroyed artwork must retain its object format, or remove it for the legacy destruction effect.');
            else {
              if(typeof destroyed.sprite!=='string'||!destroyed.sprite.trim()||!require('./asset-validation').resourcePath(destroyed.sprite)||/\.(png|jpe?g|webp)$/i.test(destroyed.sprite))issue('A',where.concat('sprite'),'Choose an extension-free destroyed sprite path inside assets/resources.');
              ['width','height'].forEach(key=>{if(own(destroyed,key))number('A',where.concat(key),destroyed[key],Number.MIN_VALUE,false);});
              ['offsetX','offsetY'].forEach(key=>{if(own(destroyed,key)&&(typeof destroyed[key]!=='number'||!Number.isFinite(destroyed[key])))issue('A',where.concat(key),'Destroyed artwork offsets must be finite numbers.');});
            }
          }
          if(own(appearance,'weapon')){
            const weapon=appearance.weapon,where=at.concat('weapon');
            if(!weapon||typeof weapon!=='object'||Array.isArray(weapon))issue('A',where,'Aiming weapon must retain its object format, or remove it for static artwork.');
            else {
              if(typeof weapon.sprite!=='string'||!weapon.sprite.trim()||!require('./asset-validation').resourcePath(weapon.sprite)||/\.(png|jpe?g|webp)$/i.test(weapon.sprite))issue('A',where.concat('sprite'),'Choose an extension-free weapon sprite path inside assets/resources.');
              ['width','height'].forEach(key=>{if(own(weapon,key))number('A',where.concat(key),weapon[key],Number.MIN_VALUE,false);});
              if(own(weapon,'emptySprite')&&(typeof weapon.emptySprite!=='string'||!require('./asset-validation').resourcePath(weapon.emptySprite)||/\.(png|jpe?g|webp)$/i.test(weapon.emptySprite)))issue('A',where.concat('emptySprite'),'Choose an extension-free unloaded weapon sprite path.');
              ['pivotX','pivotY'].forEach(key=>{if(own(weapon,key)){number('A',where.concat(key),weapon[key],0,false);if(weapon[key]>1)issue('A',where.concat(key),'Weapon pivot must be between 0 and 1.');}});
              ['offsetX','offsetY','muzzleX','muzzleY'].forEach(key=>{if(own(weapon,key)&&(typeof weapon[key]!=='number'||!Number.isFinite(weapon[key])))issue('A',where.concat(key),'Weapon offsets must be finite numbers.');});
              if(own(weapon,'referenceAngle')){number('A',where.concat('referenceAngle'),weapon.referenceAngle,-180,false);if(weapon.referenceAngle>180)issue('A',where.concat('referenceAngle'),'Weapon reference heading must be between -180 and 180 degrees.');}
              if(own(weapon,'motion')){
                const motion=weapon.motion,motionAt=where.concat('motion');
                if(!motion||typeof motion!=='object'||Array.isArray(motion)||motion.type!=='spring')issue('A',motionAt,'Choose the supported spring weapon motion.');
                else {['distance','speed','reloadTime'].forEach(key=>{if(own(motion,key))number('A',motionAt.concat(key),motion[key],0,false);});if(own(motion,'damping'))number('A',motionAt.concat('damping'),motion.damping,Number.MIN_VALUE,false);}
              }
              if(own(weapon,'views')){
                const views=weapon.views,viewsAt=where.concat('views');
                if(!views||typeof views!=='object'||Array.isArray(views))issue('A',viewsAt,'Directional artwork must retain its object format.');
                else ['north','northeast','southeast','south'].forEach(name=>{
                  if(!own(views,name))return;
                  const view=views[name],viewAt=viewsAt.concat(name);
                  if(!view||typeof view!=='object'||Array.isArray(view)){issue('A',viewAt,'A weapon view must retain its object format.');return;}
                  if(typeof view.sprite!=='string'||!view.sprite.trim()||!require('./asset-validation').resourcePath(view.sprite)||/\.(png|jpe?g|webp)$/i.test(view.sprite))issue('A',viewAt.concat('sprite'),'Choose an extension-free directional sprite path inside assets/resources.');
                  ['width','height'].forEach(key=>{if(own(view,key))number('A',viewAt.concat(key),view[key],Number.MIN_VALUE,false);});
                  if(own(view,'emptySprite')&&(typeof view.emptySprite!=='string'||!require('./asset-validation').resourcePath(view.emptySprite)||/\.(png|jpe?g|webp)$/i.test(view.emptySprite)))issue('A',viewAt.concat('emptySprite'),'Choose an extension-free unloaded directional sprite path.');
                  if(own(view,'referenceAngle')){number('A',viewAt.concat('referenceAngle'),view.referenceAngle,-180,false);if(view.referenceAngle>180)issue('A',viewAt.concat('referenceAngle'),'Weapon reference heading must be between -180 and 180 degrees.');}
                  ['pivotX','pivotY'].forEach(key=>{if(own(view,key)){number('A',viewAt.concat(key),view[key],0,false);if(view[key]>1)issue('A',viewAt.concat(key),'Weapon pivot must be between 0 and 1.');}});
                  ['muzzleX','muzzleY'].forEach(key=>{if(own(view,key)&&(typeof view[key]!=='number'||!Number.isFinite(view[key])))issue('A',viewAt.concat(key),'Directional muzzle offsets must be finite numbers.');});
                });
              }
            }
          }
        }
      }
      ['Hp','Zoom'].forEach(k=>number('A',q.concat(k),level[k],Number.MIN_VALUE,false));
      ['BuildSliverCost','BuildCost','VedioCount'].forEach(k=>{if(own(level,k))number('A',q.concat(k),level[k],0,true);});
      if(own(level,'Blocker'))require('../buildings/blocker-data').issues(level.Blocker,id==='6').forEach(message=>issue('A',q.concat('Blocker'),message));
      if(own(level,'Nightlight'))require('../../../assets/_script/BuildingNightlight').issues(level.Nightlight).forEach(message=>issue('A',q.concat('Nightlight'),message));
      if(own(level,'WorldScale')&&!require('../../../assets/_script/BuildingWorldScale').valid(level.WorldScale))issue('A',q.concat('WorldScale'),'World size must be between 5% and 1,000%.');
      if(own(level,'AdUnitPosition')&&!require('../../../assets/_script/BuildingSpawnPositions').point(level.AdUnitPosition))issue('A',q.concat('AdUnitPosition'),'Ad unit position needs finite X/Y offsets between -10,000 and 10,000.');
      if(own(level,'SpawnPosition')&&!require('../../../assets/_script/BuildingSpawnPositions').point(level.SpawnPosition))issue('A',q.concat('SpawnPosition'),'Squad spawn point needs finite X/Y offsets between -10,000 and 10,000.');
      if(own(level,'SpawnPositions')&&!require('../../../assets/_script/BuildingSpawnPositions').valid(level.SpawnPositions))issue('A',q.concat('SpawnPositions'),'Unit spawn positions must be finite X/Y offsets between -10,000 and 10,000.');
      if(own(level,'ModelOffset')&&!require('../../../assets/_script/BuildingModelOffset').valid(level.ModelOffset))issue('A',q.concat('ModelOffset'),'Building position needs X/Y offsets between -10,000 and 10,000.');
      if(own(level,'PartScale')){const Parts=require('../../../assets/_script/BuildingPartScale');if(!level.PartScale||typeof level.PartScale!=='object'||Array.isArray(level.PartScale))issue('A',q.concat('PartScale'),'Invalid building part sizes.');else Parts.keys.forEach(key=>{if(own(level.PartScale,key)&&!Parts.valid(level.PartScale[key]))issue('A',q.concat('PartScale',key),'Part size must be between 5% and 1,000%.');});}
      if(own(level,'DropShadow'))require('../buildings/drop-shadow-data').rowIssues(level.DropShadow).forEach(message=>issue('A',q.concat('DropShadow'),message));
      if(own(level,'Shadow'))require('../buildings/blocker-data').shadowIssues(level.Shadow,id==='6').forEach(message=>issue('A',q.concat('Shadow'),message));
      graph[level.index]=Array.isArray(level.BranchBuild)?level.BranchBuild:[];
      if(own(level,'BranchBuild')&&(!Array.isArray(level.BranchBuild)||!level.BranchBuild.length))issue('A',q.concat('BranchBuild'),'Choose a nonempty upgrade branch list, or remove the connection for a final branch.');
      if(graph[level.index].length&&!own(level,'BuildSliverCost')&&!graph[level.index].every(index=>{const target=building.levelList.find(row=>row.index===index);return target&&typeof target.BuildCost==='number'&&Number.isFinite(target.BuildCost)&&target.BuildCost>=0;}))issue('A',q.concat('BranchBuild'),'Set a cost for each destination building level.');
      graph[level.index].forEach((next,j)=>{
        const at=q.concat('BranchBuild',j),target=byIndex.get(next);
        if(!Number.isInteger(next)||next<1||!target)issue('A',at,'Upgrade branch does not exist.');
        else if(graph[level.index].indexOf(next)!==j)issue('A',at,'An upgrade branch cannot be connected twice.');
        else if(id==='6'&&target.level!==level.level+1)issue('A',at,'Walls must upgrade to the next level.');
      });
      const expected=id==='1'||id==='2'||id==='3'?3:id==='4'||id==='5'?1:0;
      if(expected&&(!Array.isArray(level.Data)||level.Data.length<expected))issue('A',q.concat('Data'),'Building properties are missing required runtime values.');
      if(Array.isArray(level.Data))level.Data.forEach((v,j)=>{const d=dataDescriptor({table:'BuildEnum',id},j);number('A',q.concat('Data',j),v,d.min,d.integer);});
      const allies=base.AllyCfg||units;
      if(id==='3'&&Array.isArray(level.Data)&&(!allies[level.Data[1]]||!allies[level.Data[1]].prefab||level.Data[1]<90001||level.Data[1]>90004))issue('A',q.concat('Data',1),'Barracks unit must have an authored allied prefab (90001–90004).');
    });
    const visiting=new Set(),done=new Set();function visit(n){if(visiting.has(n))return true;if(done.has(n))return false;visiting.add(n);if((graph[n]||[]).some(visit))return true;visiting.delete(n);done.add(n);return false;}
    if(Object.keys(graph).some(k=>visit(Number(k))))issue('A',p.concat('levelList'),'Upgrade branches contain a cycle.');
  });
  (base.TreasureCfg||[]).forEach((relic,i)=>{
    const p=['TreasureCfg',i],good=base.GoodsCfg&&base.GoodsCfg[relic.goodID];
    if(relic.ID!==120001+i)issue('A',p.concat('ID'),'Relic IDs must retain their existing order.');
    if(!good||good.itemID!==relic.ID)issue('A',p.concat('goodID'),'Relic must retain its matching goods reference.');
    if(!['1','2','3','4','5','7','8','9','10','11'].includes(relic.Talent))issue('A',p.concat('Talent'),'Choose an implemented relic effect.');
    if(!Number.isInteger(relic.Quality)||relic.Quality<1||relic.Quality>4)issue('A',p.concat('Quality'),'Choose an authored rarity.');
    if(own(relic,'RequiredHeroStyles')){
      if(!Array.isArray(relic.RequiredHeroStyles)||!relic.RequiredHeroStyles.length)issue('A',p.concat('RequiredHeroStyles'),'Required fighting styles must be a nonempty array of implemented style IDs.');
      else{
        const seen=new Set();relic.RequiredHeroStyles.forEach((style,index)=>{if(!HeroWeapons.find(style))issue('A',p.concat('RequiredHeroStyles',index),'Choose an implemented hero weapon style.');if(seen.has(style))issue('A',p.concat('RequiredHeroStyles',index),'Required fighting styles must not repeat.');seen.add(style);});
      }
    }
    if(!Array.isArray(relic.Conversion)||relic.Conversion.length!==2||!base.GoodsCfg[relic.Conversion[0]])issue('A',p.concat('Conversion'),'Conversion needs an existing goods ID and amount.');else number('A',p.concat('Conversion',1),relic.Conversion[1],0,true);
    (relic.levelInfo||[]).forEach((level,li)=>{const q=p.concat('levelInfo',li);if(level.id!==relic.ID||level.Level!==li+1)issue('A',q,'Relic level and owner ID must match their position.');for(const field of ['GoldCost','PieceCost'])if(own(level,field))number('A',q.concat(field),level[field],0,true);if(!Array.isArray(level.param))issue('A',q.concat('param'),'Relic effect values must retain their array format.');(level.param||[]).forEach((v,j)=>number('A',q.concat('param',j),v,0,false));});
  });
  (base.EquipCfg||[]).forEach((equipment,i)=>{
    const p=['EquipCfg',i];if(equipment.id!==i+1)issue('A',p.concat('id'),'Equipment IDs must retain their existing order.');
    (equipment.levelInfo||[]).forEach((level,li)=>{const q=p.concat('levelInfo',li);if(level.Level!==li+1||level.ID!==equipment.id)issue('A',q,'Equipment level and owner ID must match their position.');number('A',q.concat('Parameters'),level.Parameters,0,false);number('A',q.concat('GoldCost'),level.GoldCost,0,true);});
    if(equipment.Unlock){stageDocs.forEach(variant=>{const stage=docs[variant]&&docs[variant].LevelCfg&&docs[variant].LevelCfg[equipment.Unlock[0]-1];if(!stage||equipment.Unlock[1]<1||equipment.Unlock[1]>stage.WaveCfg.length)issue('A',p.concat('Unlock'),'Equipment unlock must reference an existing stage/wave in variant '+variant+'.');});}
  });
  if(base.HeroEquipment){
    const settings=base.HeroEquipment,Stats=require('../../../assets/_script/HeroEquipmentStats');
    if(settings.version!==1)issue('A',['HeroEquipment','version'],'Unknown hero equipment stat version.');
    for(const key of ['baseRange','splashRadius'])number('A',['HeroEquipment',key],settings[key],Number.MIN_VALUE,false);
    if(settings.damageMultipliers)for(const style of require('../../../assets/_script/HeroWeapons').styles)number('A',['HeroEquipment','damageMultipliers',style.id],settings.damageMultipliers[style.id],Number.MIN_VALUE,false);
    if(own(settings,'damageProgressions')){
      const table=settings.damageProgressions,p=['HeroEquipment','damageProgressions'],main=(base.EquipCfg||[]).find(gear=>gear.id===4),count=main&&main.levelInfo&&main.levelInfo.length;
      if(!table||typeof table!=='object'||Array.isArray(table))issue('A',p,'Hero damage progressions must retain their object format.');
      else for(const style of HeroWeapons.styles){
        if(!own(table,style.id))continue;
        const profile=table[style.id],at=p.concat(style.id);
        if(!profile||typeof profile!=='object'||Array.isArray(profile)){issue('A',at,'A damage progression needs starting damage and upgrade increases.');continue;}
        if(!Number.isSafeInteger(profile.baseDamage)||profile.baseDamage<0)issue('A',at.concat('baseDamage'),'Starting damage must be a safe whole number of zero or greater.');
        if(!Array.isArray(profile.gains)||!count||profile.gains.length!==count-1){issue('A',at.concat('gains'),'Provide one damage increase for every upgrade after level 1.');continue;}
        let total=profile.baseDamage;
        profile.gains.forEach((gain,index)=>{if(!Stats.validDamageAmount(gain))issue('A',at.concat('gains',index),'Damage increases must be finite, nonnegative numbers within the safe range.');total+=gain;});
        if(!Stats.validDamageAmount(total))issue('A',at,'Total damage must remain within the safe range across every upgrade.');
      }
    }
    if(own(settings,'upgradeCurveRules')){
      const table=settings.upgradeCurveRules,p=['HeroEquipment','upgradeCurveRules'];
      if(!table||typeof table!=='object'||Array.isArray(table))issue('A',p,'Upgrade curve rules must retain their object format.');
      else for(const [key,entry]of Object.entries(table)){
        const [slot,style]=key.split(':'),gear=(base.EquipCfg||[]).find(item=>item.id===Number(slot));
        if(!gear||Number(slot)===3&&!HeroWeapons.find(style)||Number(slot)===4&&!HeroWeapons.find(style))continue;
        const fields=Number(slot)===4?['damage']:Number(slot)===3?(Stats.definitions[style]||[]).map(field=>field.key):['Parameters'],at=p.concat(key);
        if(!entry||typeof entry!=='object'||Array.isArray(entry)){issue('A',at,'Curve rules for an equipment item must be an object.');continue;}
        for(const field of fields){
          if(!own(entry,field))continue;
          const rule=entry[field],q=at.concat(field),first=Number(slot)===3?1:2;
          if(!rule||typeof rule!=='object'||Array.isArray(rule)){issue('A',q,'An upgrade curve rule must be an object.');continue;}
          if(!Number.isInteger(rule.from)||!Number.isInteger(rule.to)||rule.from<first||rule.to<rule.from||rule.to>gear.levelInfo.length)issue('A',q,'Curve range must use existing upgrade levels in order.');
          number('A',q.concat('gain'),rule.gain,0,false);number('A',q.concat('multiplier'),rule.multiplier,Number.MIN_VALUE,false);
          if(typeof rule.power!=='number'||!Number.isFinite(rule.power))issue('A',q.concat('power'),'Curve exponent must be finite.');
          if(!['nearest','up','down'].includes(rule.rounding))issue('A',q.concat('rounding'),'Choose nearest, up or down rounding.');
          if(!Number.isInteger(rule.precision)||rule.precision<0||rule.precision>9)issue('A',q.concat('precision'),'Use 0–9 decimal places.');
        }
      }
    }
    if(own(settings,'baseAttackRates')){
      const rates=settings.baseAttackRates,p=['HeroEquipment','baseAttackRates'];
      if(!rates||typeof rates!=='object'||Array.isArray(rates))issue('A',p,'Hero base attack speeds must retain their object format.');
      else{
        const present=HeroWeapons.styles.filter(style=>own(rates,style.id));
        for(const style of present){const value=rates[style.id];if(typeof value!=='number'||!Number.isFinite(value)||value<=0)issue('A',p.concat(style.id),'Base attack speed must be a finite number greater than zero.');}
        if(present.length){
          const cloak=(base.EquipCfg||[]).find(gear=>gear.id===5),baseline=cloak&&cloak.levelInfo&&cloak.levelInfo[0]&&cloak.levelInfo[0].Parameters;
          if(typeof baseline!=='number'||!Number.isFinite(baseline)||baseline<=0)issue('A',p,'Hero fighting-style attack speeds require a finite, positive level 1 Cloak attack speed in Equipment.');
          else for(const style of present){const value=rates[style.id];if(typeof value==='number'&&Number.isFinite(value)&&value>0&&(cloak.levelInfo||[]).some(level=>typeof level.Parameters==='number'&&Number.isFinite(level.Parameters)&&level.Parameters>0&&!Number.isFinite(value*(level.Parameters/baseline))))issue('A',p.concat(style.id),'Base attack speed must remain finite across the existing Cloak upgrade curve.');}
        }
      }
    }
    const index=(base.EquipCfg||[]).findIndex(gear=>gear.id===3),gear=base.EquipCfg[index];
    if(gear)gear.levelInfo.forEach((level,li)=>{for(const [style,fields]of Object.entries(Stats.definitions))for(const field of fields){const value=level.SecondaryStats&&level.SecondaryStats[style]&&level.SecondaryStats[style][field.key],at=['EquipCfg',index,'levelInfo',li,'SecondaryStats',style,field.key];number('A',at,value,0,false);if(field.percent&&field.key!=='criticalDamage'&&value>1)issue('A',at,'Percentage bonuses must not exceed 100%.');}});
  }
  const talentRows=base.TalentLevelCfg||[],styleBranch=level=>level.OptionalBranch===true||own(level,'HeroStyle')||own(level,'HeroStat'),legacyLevels=new Set(talentRows.filter(level=>!styleBranch(level)).map(level=>level.Level)),talentIds=new Set();
  let lastLevel=0,legacyTalentIndex=0;
  talentRows.forEach((level,i)=>{
    const p=['TalentLevelCfg',i];
    if(talentIds.has(level.ID))issue('A',p.concat('ID'),'Talent record IDs must be unique.');talentIds.add(level.ID);
    if(styleBranch(level)){
      if(level.OptionalBranch!==true)issue('A',p.concat('OptionalBranch'),'Hero style talents must remain optional branches.');
      if(!Number.isInteger(level.ID)||level.ID<10001)issue('A',p.concat('ID'),'Hero style talent IDs must use their independent range starting at 10001.');
      if(!HeroWeapons.find(level.HeroStyle))issue('A',p.concat('HeroStyle'),'Choose an implemented hero weapon style.');
      if(!['damage','speed','health'].includes(level.HeroStat))issue('A',p.concat('HeroStat'),'Choose an implemented hero style bonus.');
      if(!Number.isInteger(level.Level)||level.Level<1||!legacyLevels.has(level.Level))issue('A',p.concat('Level'),'Hero style talents must join an existing progression level.');
      if(![-1,1].includes(level.BranchColumn))issue('A',p.concat('BranchColumn'),'Hero style talents use the left or right optional branch.');
      if(!Array.isArray(level.EffectNumber)||level.EffectNumber.length!==1)issue('A',p.concat('EffectNumber'),'Hero style talents need one bonus value.');
    }else{
      legacyTalentIndex++;
      if(level.ID!==legacyTalentIndex)issue('A',p.concat('ID'),'Talent record IDs must retain their existing order.');
      if(!Number.isInteger(level.Level)||level.Level<lastLevel||level.Level>lastLevel+1)issue('A',p.concat('Level'),'Talent rows must stay ordered with no skipped progression levels.');lastLevel=level.Level;
    }
    if(!talents[level.kindID])issue('A',p.concat('kindID'),'Talent effect does not exist.');number('A',p.concat('GoldCost'),level.GoldCost,0,true);
    if(level.vedioCount!==undefined)number('A',p.concat('vedioCount'),level.vedioCount,0,true);
    if(level.EffectNumber&&(level.EffectNumber.length!==(level.vaulePercentage||[]).length))issue('A',p.concat('EffectNumber'),'Talent values must match percentage display flags.');
    (level.EffectNumber||[]).forEach((v,j)=>number('A',p.concat('EffectNumber',j),v,0,false));
  });
  Object.keys(base.ParameterCfg||{}).forEach(id=>{
    const row=base.ParameterCfg[id],p=['ParameterCfg',id,'Value'];
    if(typeof row.Value!=='string'){issue('A',p,'Shared settings retain their string storage type.');return;}
    const scalar=value=>value.trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0;
    const pair=text=>text.split(',').length===2&&text.split(',').every(scalar);
    if(row.enumKey==='StaminaSupply'){
      if(!pair(row.Value))issue('A',p,'Stamina supply needs two non-negative amounts separated by a comma.');
    }else if(row.enumKey==='AddDesktop'){
      const values=row.Value.split(',');
      if(!pair(row.Value)||!values.every(v=>Number.isInteger(Number(v)))||!base.GoodsCfg||!base.GoodsCfg[Number(values[0])])issue('A',p,'Desktop reward needs an existing goods ID and a non-negative whole amount.');
    }else if(row.enumKey==='ButtonUnlock'){
      // -1 is the authored always-hidden stage sentinel; future stage numbers
      // are intentional locks, so do not normalize them to existing campaigns.
      if(!row.Value.split(';').every(text=>{const v=text.split(',');return v.length===2&&v.every(x=>x.trim()!==''&&Number.isInteger(Number(x)))&&(Number(v[0])===-1||Number(v[0])>=1)&&Number(v[1])>=0;}))issue('A',p,'Unlock entries need a positive stage (or -1) and non-negative whole wave.');
    }else if(!scalar(row.Value))issue('A',p,'Enter a non-negative number.');
    if(row.enumKey==='RefreshInterval'&&Number(row.Value)<=0)issue('A',p,'Spawn interval must be greater than zero.');
  });
  (base.InGameTaskCfg||[]).forEach((row,i)=>{const p=['InGameTaskCfg',i];number('A',p.concat('MissionNumber'),row.MissionNumber,1,true);if(!row.MissionID||row.MissionID.length<row.MissionNumber)issue('A',p.concat('MissionID'),'Mission pool must contain at least the mission count.');if(!row.Award||row.Award.length<row.MissionNumber)issue('A',p.concat('Award'),'Every selected mission needs a reward slot.');(row.MissionID||[]).forEach((v,j)=>{if(!base.InGameTaskEnum[v])issue('A',p.concat('MissionID',j),'Mission type does not exist.');});rewards(row.Award,'A',p.concat('Award'));});
  if(docs.catalog&&docs.catalog.entries){
    Object.keys(docs.catalog.entries).forEach(key=>{
      const entry=docs.catalog.entries[key],texts=Object.keys(entry).filter(k=>k!=='context'&&typeof entry[k]==='string');
      const reference=(entry.zh||entry.en||'').match(/\{\d+\}/g)||[];
      texts.forEach(lang=>{const matches=(entry[lang].match(/\{\d+\}/g)||[]).sort();if(matches.join('|')!==reference.slice().sort().join('|'))issue('catalog',['entries',key,lang],'Keep the same numbered placeholders in every language.');});
    });
    // Reuse the project's translation checks so edits here follow the same rules
    // as the existing Translation Tables editor (tokens, rich tags and bindings).
    try {
      const catalogTools=require('../../localization-editor/lib/catalog');
      catalogTools.validate(docs.catalog).forEach(finding=>issue('catalog',['entries',finding.key,finding.language||'en'],finding.message));
    } catch(error) { issue('catalog',[],'Translation catalog validation failed: '+error.message); }
  }
  const overrides=docs.overrides||base.GameTools;
  if(overrides){
    if(overrides.buildingShadows!==undefined)require('../buildings/drop-shadow-data').issues(overrides.buildingShadows).forEach(p=>issue('overrides',['buildingShadows'].concat(p.path),p.message));
    EnemyClasses.validate(overrides,base).forEach(problem=>issue('overrides',problem.path,problem.message));
    Kingdoms.validate(overrides,base.SoldierCfg).forEach(problem=>issue('overrides',problem.path,problem.message));
    if(overrides.version!==1)issue('overrides',['version'],'Unsupported override format.');
    if(overrides.unitLevels!==undefined){
      const table=overrides.unitLevels,fields=['Health','AttackDamage','AttackInterval','AttackRange','SearchRange','SightRange','Speed'];
      if(!table||typeof table!=='object'||Array.isArray(table))issue('overrides',['unitLevels'],'Unit level stats must be a table of allied unit levels.');
      else for(const [key,item]of Object.entries(table)){
        const at=['unitLevels',key],match=/^ally:([1-9]\d*):level:([1-9]\d*)$/.exec(key);
        if(!match||!UnitRecords.levels(base,'ally',match[1]).includes(Number(match[2])))issue('overrides',at,'Choose an existing allied unit and barracks level.');
        if(!item||typeof item!=='object'||Array.isArray(item)){issue('overrides',at,'Unit level stats must retain their object format.');continue;}
        for(const [field,value]of Object.entries(item)){
          if(!fields.includes(field)){issue('overrides',at.concat(field),'Unsupported unit level stat. Choose HP, attack damage, attack rate, attack range, search range, sight range or movement speed.');continue;}
          number('overrides',at.concat(field),value,['Health','AttackInterval'].includes(field)?Number.MIN_VALUE:0,false);
        }
      }
    }
    if(overrides.visuals!==undefined&&(!overrides.visuals||typeof overrides.visuals!=='object'||Array.isArray(overrides.visuals)))issue('overrides',['visuals'],'Model facing must be a unit table.');
    Object.keys(overrides.visuals||{}).forEach(key=>{const item=overrides.visuals[key],parts=key.split(':'),type=parts[0];if(parts.length!==3||!['enemy','ally'].includes(type)||!UnitRecords.reachable(base,type,parts[1],parts[2]))issue('overrides',['visuals',key],'Model facing must identify an allied troop or enemy form.');if(!item||item.mirrorX!==undefined&&typeof item.mirrorX!=='boolean')issue('overrides',['visuals',key],'Mirror model must be enabled or disabled.');});
    for(const [key,item]of Object.entries(overrides.visuals||{}))if(item&&typeof item==='object'){
      for(const [field,min,max]of [['x',-4096,4096],['y',-4096,4096],['scaleX',.01,20],['scaleY',.01,20],['rotation',-3600,3600]])if(item[field]!==undefined&&(typeof item[field]!=='number'||!Number.isFinite(item[field])||item[field]<min||item[field]>max))issue('overrides',['visuals',key,field],'Choose a valid model transform.');
      if(item.tint!==undefined&&!/^#[0-9a-f]{6}$/i.test(item.tint))issue('overrides',['visuals',key,'tint'],'Choose a valid model tint.');
    }
    const unitTypes=overrides.unitTypes||{};
    if(overrides.unitTypes!==undefined&&(!overrides.unitTypes||typeof overrides.unitTypes!=='object'||Array.isArray(overrides.unitTypes)))issue('overrides',['unitTypes'],'Fighting types must be a type table.');
    Object.keys(unitTypes).forEach(id=>{const type=unitTypes[id],p=['unitTypes',id];if(!/^[a-z][a-z0-9_-]{0,63}$/.test(id)||!type||typeof type!=='object'){issue('overrides',p,'Use a stable lowercase type identifier.');return;}if(typeof type.name!=='string'||!type.name.trim()||type.name.length>100)issue('overrides',p.concat('name'),'Give this type a name.');if(typeof type.icon!=='string'||!type.icon.trim())issue('overrides',p.concat('icon'),'Choose a pictogram for this type.');if(type.tint!==undefined&&!/^#[0-9a-f]{6}$/i.test(type.tint))issue('overrides',p.concat('tint'),'Choose a valid pictogram tint.');});
    for(const [id,type]of Object.entries(unitTypes))if(type&&type.damageTaken!==undefined&&!FightingTypeDamage.valid(type.damageTaken))issue('overrides',['unitTypes',id,'damageTaken'],'Choose More with a finite percentage of at least 0, or Less with a finite percentage of at least 100.');
    for(const [id,type]of Object.entries(unitTypes))if(type&&type.counterType!==undefined&&FightingTypeDamage.counterType(unitTypes,id)===undefined)issue('overrides',['unitTypes',id,'counterType'],'Choose an existing fighting type.');
    if(overrides.unitTypeAssignments!==undefined&&(!overrides.unitTypeAssignments||typeof overrides.unitTypeAssignments!=='object'||Array.isArray(overrides.unitTypeAssignments)))issue('overrides',['unitTypeAssignments'],'Fighting type assignments must be a unit table.');
    Object.keys(overrides.unitTypeAssignments||{}).forEach(key=>{const parts=key.split(':'),side=parts[0];if(parts.length!==3||!['enemy','ally'].includes(side)||!UnitRecords.reachable(base,side,parts[1],parts[2]))issue('overrides',['unitTypeAssignments',key],'Choose a reachable troop or enemy form.');if(!own(unitTypes,overrides.unitTypeAssignments[key]))issue('overrides',['unitTypeAssignments',key],'Choose an existing fighting type.');});
    Object.keys(overrides.parameters||{}).forEach(key=>{if(key==='buildStandTime')number('overrides',['parameters',key],overrides.parameters[key],0.001,false);else issue('overrides',['parameters',key],'Unknown runtime parameter override.');});
    ['timings','timingDefaults'].forEach(group=>{
      if(overrides[group]!==undefined&&(!overrides[group]||typeof overrides[group]!=='object'||Array.isArray(overrides[group]))){issue('overrides',[group],'Attack timings must be a unit timing table.');return;}
      Object.keys(overrides[group]||{}).forEach(key=>{const item=overrides[group][key],parts=key.split(':');if(parts.length!==3||['hero','enemy','ally'].indexOf(parts[0])<0)issue('overrides',[group,key],'Timing must identify a unit, attack side and form.');if(!UnitRecords.reachable(base,parts[0],parts[1],parts[2]))issue('overrides',[group,key],'Timing unit or form does not exist.');if(!item||typeof item!=='object'||Array.isArray(item)||!(group==='timings'&&item.inherit===true&&!Object.prototype.hasOwnProperty.call(item,'attack'))&&(typeof item.attack!=='number'||!Number.isFinite(item.attack)||item.attack<0||item.attack>10))issue('overrides',[group,key],'Attack time must be between 0 and 10 seconds.');});
    });
    if(overrides.projectileSpeeds!==undefined&&(!overrides.projectileSpeeds||typeof overrides.projectileSpeeds!=='object'||Array.isArray(overrides.projectileSpeeds)))issue('overrides',['projectileSpeeds'],'Projectile flight speeds must be a unit table.');
    else for(const [key,speed]of Object.entries(overrides.projectileSpeeds||{})){
      const [type,id,form,...extra]=key.split(':'),record=UnitRecords.record(base,type,id),reachable=!extra.length&&UnitRecords.reachable(base,type,id,form)&&(type==='hero'||record&&(record.AttackType===2||record.UnitAttack));
      if(!reachable)issue('overrides',['projectileSpeeds',key],'Choose a reachable ranged unit or the hero.');
      if(typeof speed!=='number'||!Number.isFinite(speed)||speed<1||speed>20000)issue('overrides',['projectileSpeeds',key],'Projectile flight speed must be between 1 and 20000.');
    }
    if(overrides.animationSpeeds!==undefined&&(!overrides.animationSpeeds||typeof overrides.animationSpeeds!=='object'||Array.isArray(overrides.animationSpeeds)))issue('overrides',['animationSpeeds'],'Attack animation speeds must be a unit table.');
    for(const [key,speed]of Object.entries(overrides.animationSpeeds||{})){
      const [side,id,form,...extra]=key.split(':');
      const level=/^ally:([1-9]\d*):level:([1-9]\d*)$/.exec(key);
      const levelKey=!!level&&UnitRecords.levels(base,'ally',level[1]).includes(Number(level[2]));
      const unitKey=!extra.length&&(side==='hero'?key==='hero:hero:default':['enemy','ally'].includes(side)&&UnitRecords.reachable(base,side,id,form));
      if(!levelKey&&!unitKey)issue('overrides',['animationSpeeds',key],'Choose a reachable unit and form, or an existing allied unit level.');
      if(typeof speed!=='number'||!Number.isFinite(speed)||speed<.1||speed>4)issue('overrides',['animationSpeeds',key],'Attack animation speed must be between 0.1 and 4.');
    }
    const perks=overrides.perks||{};
    Object.keys(perks).forEach(id=>{if(!(base.BuffCfg||[]).some(p=>String(p.ID)===id))issue('overrides',['perks',id],'Perk does not exist.');if(!perks[id]||typeof perks[id].enabled!=='boolean')issue('overrides',['perks',id],'Perk override requires an enabled switch.');});
    if(Object.keys(perks).length){
      const available=(base.BuffCfg||[]).filter(p=>p.Weight>0&&!p.Unlock&&p.Repeatable!==true&&(!perks[p.ID]||perks[p.ID].enabled!==false));
      if(available.length<3)issue('overrides',['perks'],'Keep at least three positive-weight perks available without a talent requirement.');
      [2,3].forEach(quality=>{if(!available.some(p=>p.Quality>=quality))issue('overrides',['perks'],'Keep an ungated positive-weight perk for guaranteed '+SchemaRarity(quality)+' or higher rerolls.');});
      issue('overrides',['perks'],'Availability changes alter perk pools. Acquired perks and Claim All can exhaust a rarity later in a battle.','warning');
    }
  }
  for(const problem of require('./unit-profiles').validate({A:base,overrides:docs.overrides||base.GameTools||{}}))issue('overrides',problem.path,problem.message);
  return issues;
}
function SchemaRarity(quality){return RARITIES[quality-1];}
module.exports={LABELS,EQUIPMENT,RARITIES,BUILDINGS,PERK_LABELS,UNIT_DATA,human,token,resolve,parseSpawn,encodeSpawn,formatEffect,descriptor,dataDescriptor,validate,clone,unwrap};
