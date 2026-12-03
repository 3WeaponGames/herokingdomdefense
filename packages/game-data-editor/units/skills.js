'use strict';

const Transform=require('./transform');
const Support=require('../../../assets/_script/EnemySkills');
const Catalog=require('../worlds/unit-catalog');

function supportSettings(definition,unit,native) {
  const values={...definition.defaults};
  if(!native||!Array.isArray(unit.Data))return values;
  if(unit.AttackInterval>0)values.interval=1/unit.AttackInterval;
  if(definition.id==='heal'){
    [values.percent,values.radius,values.maxTargets]=[unit.Data[0]*100,unit.Data[1],unit.Data[2]];
  }else{
    [values.percent,values.duration,values.radius,values.maxTargets]=[unit.Data[0]*100,unit.Data[1],unit.Data[2],unit.Data[3]];
  }
  return Support.issue({[definition.id]:values})?{...definition.defaults}:values;
}

function entries(unit) {
  const innate=Support.innate(unit);
  return [{id:'transform',label:'Transform self',help:Transform.help,property:'TransformSkill',equipped:!!unit.TransformSkill},
    ...Support.definitions.map(definition=>{
      const setting=unit.EnemySkills?.[definition.id], native=innate===definition.id;
      return {...definition,property:'EnemySkills',native,setting,equipped:!!setting||native&&setting!==false};
    })];
}

function selfForms(config,settings,catalog,unit) {
  return Transform.options(config,settings,catalog,unit).slice(1);
}

function opponentForms(config,settings,catalog,id) {
  const valid=Catalog.rows({...config,GameTools:settings},catalog).filter(row=>
    (!row.archived||row.id===id)&&Support.form(config.SoldierCfg,settings,row.id));
  return Catalog.groups(valid).map(group=>{
    const form=group.units.find(row=>row.id===id)||Catalog.firstProfile(group.units);
    return {value:form.id,label:Catalog.name(form)};
  }).sort((a,b)=>a.label.localeCompare(b.label));
}

function setSkill(entry,unit,current,value,config,settings) {
  if(entry.id==='transform')return Transform.withTarget(current,Number(value));
  const next={...current},id=entry.id;
  if(value===true&&next[id])return current;
  if(value==='custom'||value===true&&!entry.native){
    const values=supportSettings(entry,unit,entry.native);
    if(id==='polymorph'&&!Support.form(config.SoldierCfg,settings,values.unitId)){
      const first=Object.values(config.SoldierCfg).find(row=>Support.form(config.SoldierCfg,settings,row.ID));
      if(!first)throw Error('Add a unit model before equipping Transform opponents.');
      values.unitId=first.ID;
    }
    next[id]=values;
  }else if(value===false&&entry.native)next[id]=false;
  else delete next[id];
  return Object.keys(next).length?next:undefined;
}

function fields(config,settings,catalog,unit,entry) {
  const id=entry.id;
  if(id==='transform'){
    const transform=unit.TransformSkill;
    const mode=Transform.trigger(transform),field=Transform.triggerFields[mode];
    return [
      {label:'Next form',value:transform.unitId,options:selfForms(config,settings,catalog,unit),wide:true,
        update:(current,value)=>Transform.withTarget(current,Number(value))},
      {label:'Transform trigger',value:mode,options:Transform.triggerOptions,update:Transform.withTrigger},
      {...field,value:transform[field.key],numeric:true,update:(current,value)=>({...current,[field.key]:value})}
    ];
  }
  const setting=entry.setting,controls=[];
  if(entry.native)controls.push({
    label:'Settings',value:setting?'custom':'original',options:[{value:'original',label:'Built-in'},{value:'custom',label:'Custom'}],wide:true,
    update:(current,value,record,liveConfig,liveSettings)=>setSkill(entry,record,current,value,liveConfig,liveSettings)
  });
  if(setting){
    const updateField=(current,key,value)=>{
      const next={...current[id]};
      if(value===undefined)delete next[key];else next[key]=value;
      return {...current,[id]:next};
    };
    if(id==='polymorph'){
      const selectedForm=config.SoldierCfg[setting.unitId];
      controls.push({
        label:'Opponent form',value:setting.unitId,options:opponentForms(config,settings,catalog,setting.unitId),wide:true,
        update:(current,value)=>updateField(current,'unitId',Number(value))
      });
      for(const field of Support.polymorphOptions){
        if(field.key==='damageMode'&&Support.polymorphValue(setting,'attackMode')==='disabled')continue;
        const stat=field.key==='healthMode'?selectedForm?.Health:field.key==='damageMode'?selectedForm?.AttackDamage:undefined;
        const options=Number.isFinite(stat)?field.options.map(option=>option.value==='form'?
          {...option,label:option.label+' ('+Number(stat.toFixed(2))+')'}:option):field.options;
        controls.push({...field,options,value:Support.polymorphValue(setting,field.key),
          update:(current,value,record,liveConfig)=>{
            const next=updateField(current,field.key,value);
            if(field.key==='healthMode'&&value==='custom'&&!(Number.isFinite(next[id].temporaryHp)&&next[id].temporaryHp>0)){
              const hp=liveConfig.SoldierCfg[next[id].unitId]?.Health;
              next[id].temporaryHp=Number.isFinite(hp)&&hp>0?hp:100;
            }
            return next;
          }
        });
        if(field.key==='healthMode'&&Support.polymorphValue(setting,'healthMode')==='custom'){
          controls.push({key:'temporaryHp',label:'Temporary HP',value:setting.temporaryHp,numeric:true,min:0,
            update:(current,value)=>updateField(current,'temporaryHp',value)});
        }
      }
    }
    for(const field of Support.fields(entry))controls.push({
      ...field,value:setting[field.key],numeric:true,
      update:(current,value)=>updateField(current,field.key,value)
    });
  }
  return controls;
}

function profileFields(config,settings,catalog,unit) {
  const controls=[];
  for(const skill of entries(unit)){
    const {id,property,label,help}=skill;
    const details=skill.equipped?fields(config,settings,catalog,unit,skill):[];
    if(id==='transform'){
      const target=details.shift();
      controls.push({property,index:id,label,value:target?target.value:0,help,wide:true,
        options:target?[{value:0,label:'Unequipped'},...target.options]:Transform.options(config,settings,catalog,unit),
        update:(current,value)=>Transform.withTarget(current,Number(value))});
    }else{
      if(skill.native)details.shift();
      const options=skill.native?[{value:'original',label:'Built-in'},{value:'custom',label:'Custom'}]:
        [{value:'equipped',label:'Equipped'}];
      controls.push({property,index:id,label,value:!skill.equipped?'off':skill.native?(skill.setting?'custom':'original'):'equipped',
        help,wide:true,options:[{value:'off',label:'Unequipped'},...options],
        update:(current,value,record,liveConfig,liveSettings)=>
          setSkill(skill,record,current,value==='off'?false:value==='equipped'?true:value,liveConfig,liveSettings)});
    }
    for(const control of details)controls.push({...control,property,index:id+'.'+(control.key||control.label)});
  }
  return controls;
}

function issue(unit,property,value,units,settings) {
  if(property==='TransformSkill')return Transform.rules.issue(unit,value,units,settings);
  if(value!==undefined&&!Transform.rules.supported(unit,settings))return 'Choose a spawnable enemy profile for skills.';
  return Support.issue(value,units,settings);
}

module.exports={supported:Transform.rules.supported,entries,selfForms,fields,profileFields,setSkill,issue};
