'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{createRequire}=require('node:module'),{test}=require('node:test');
const {Store,files}=require('../lib/store'),API=require('../lib/unit-profile-service'),Schema=require('../lib/schema');
const temporary=require('./owned-temp');
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attributes={};this._text='';this.disabled=false;this.isConnected=true;}
 appendChild(node){this.children.push(node);node.parentNode=node.parentElement=this;return node;}
 remove(){this.isConnected=false;if(this.parentNode)this.parentNode.children.splice(this.parentNode.children.indexOf(this),1);}
 set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(child=>child.textContent).join('');}
 setAttribute(key,value){this.attributes[key]=String(value);}getAttribute(key){return this.attributes[key];}
 querySelectorAll(selector){const found=[];const visit=node=>{for(const child of node.children){if(child.tagName===selector)found.push(child);visit(child);}};visit(this);return found;}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}addEventListener(){}focus(){}select(){}contains(node){return node===this||this.children.some(child=>child.contains(node));}checkValidity(){return true;}
}
const all=node=>[node,...node.children.flatMap(all)];
function mountProfile(host,api,preview){
 const file=path.join(__dirname,'../units/profile-client.js'),local=createRequire(file);
 const context={module:{exports:{}},require:id=>id==='../preview/client'?preview:local(id),
  document:{activeElement:null,createElement:tag=>new Element(tag)}};
 vm.runInNewContext(fs.readFileSync(file,'utf8'),context,{filename:file});
 return context.module.exports.open(host,api);
}
function fixture(inherited=false){
 const host=new Element('main'),calls=[];let metrics;
 const record={Health:40,AttackDamage:10,AttackInterval:1,AttackRange:60,SearchRange:150,Speed:20,MonsterPack:'fantasy-bosses'};
 const base={id:91001,default:true,name:'Default',record,visual:{},role:'',timing:{},uses:[],speed:1.5};
 const view={model:'Boss',baseId:91001,version:1,dirty:false,changes:[],types:{},documents:{},profiles:[base,{...base,id:100001,default:false,name:'Custom',overrides:inherited?{}:{speed:1.5}}]};
 const panel=mountProfile(host,{id:100001,ipc:async(name,request)=>{calls.push({name,request});return view;}},
  {mount(_host,api){metrics=api.onAttackMetrics;return{setUnit(){},destroy(){}};}});
 return{host,panel,calls,metrics:value=>metrics(value),field:()=>all(host).find(node=>node.getAttribute('aria-label')==='Attack animation speed')};
}
for(const inherited of [false,true])test('Units profile attack speed restores '+(inherited?'inherited':'custom')+' controls after a Characters speed reset',async()=>{
 const f=fixture(inherited);try{
  await f.panel.ready;const field=f.field(),reset=field.parentNode.querySelector('button'),note=field.parentNode.parentNode.querySelector('small');assert(field);assert.equal(field.disabled,false);assert.equal(reset.disabled,inherited);
  f.metrics({type:'enemy',id:'100001',unitAnimationSpeed:0,animationSpeed:0,modelAnimationSpeed:.25});assert.equal(field.disabled,true);assert.equal(field.value,0);assert.equal(reset.disabled,true);assert(note.textContent.includes('Characters: 0%'));
  field.value=2;field.onchange();await f.panel.pending();assert.equal(f.calls.filter(call=>call.name==='unit-profile-change').length,0,'disabled legacy controls cannot stage ineffective overrides');
  f.metrics({type:'enemy',id:'100001',animationSpeed:1.5,modelAnimationSpeed:.25});assert.equal(field.disabled,false);assert.equal(field.value,1.5);assert.equal(Number(field.min),.1);assert.equal(reset.disabled,inherited);assert.equal(note.textContent,inherited?'Inherited from Default':'Profile override');
 }finally{f.panel.close();}
});

function profileStore(withoutGullWrecker=false){
 const project=path.resolve(__dirname,'../../..'),root=temporary('hkd-unit-profiles-');
 for(const file of Object.values(files)){
  const target=path.join(root,file);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.copyFileSync(path.join(project,file),target);
 }
 if(withoutGullWrecker){
  const file=path.join(root,files.A),config=JSON.parse(fs.readFileSync(file,'utf8'));
  const profiles=config.GameTools.unitProfiles,gull=profiles.families[91011],wrecker=gull.profiles.wrecker;
  delete gull.profiles.wrecker;
  delete gull.defaultProfileId;
  delete profiles.entries[wrecker];
  delete config.SoldierCfg[wrecker];
  delete config.GameTools.unitTypeAssignments['enemy:'+wrecker+':default'];
  for(const stage of config.LevelCfg)for(const wave of stage.WaveCfg){
   for(const group of wave.SpawnTimeline||[])if(group.unitId===wrecker)group.unitId=91011;
   wave.RefreshSoldierKind=wave.RefreshSoldierKind.map(line=>line.replace(new RegExp('([#;])'+wrecker+'(?=,)','g'),(_match,separator)=>separator+91011));
  }
  fs.writeFileSync(file,JSON.stringify(config));
 }
 return new Store(root,{validators:[Schema.validate],backupRoot:path.join(root,'backups')});
}

test('Fighting Profiles edits and clears Orc Shaman’s first cast delay without changing its cooldown',async()=>{
 const id=101704,store=profileStore(),host=new Element('main');
 const popup=mountProfile(host,{id,noPreview:true,ipc:async(name,request)=>{
  if(name==='unit-profiles')return API.read(store,request);
  if(name==='unit-profile-change')return API.change(store,request);
  throw Error('Unexpected action '+name);
 }});
 const field=label=>all(host).find(node=>node.getAttribute('aria-label')===label);
 const first=()=>field('First cast delay (seconds)');
 const saved=()=>store.draftState().A.SoldierCfg[id].EnemySkills.polymorph;
 try{
  await popup.ready;
  assert.equal(first().value,'0');
  assert.equal(field('Cast interval (seconds)').value,'10');
  first().value='3';first().onchange();await popup.pending();
  assert.equal(saved().startDelay,3);
  first().value='';first().onchange();await popup.pending();
  assert.equal(saved().startDelay,undefined);
  assert.equal(saved().interval,10);
  assert.equal(store.documents.A.original.SoldierCfg[id].EnemySkills.polymorph.startDelay,0);
 }finally{popup.close();}
});

test('Gull Vanguard opens, adds a Wrecker draft, and reviews and saves it from Fighting Profiles',async()=>{
 const id=91011,store=profileStore(true),file=store.absolute(files.A),before=fs.readFileSync(file);
 const host=new Element('main');
 const popup=mountProfile(host,{id,noPreview:true,ipc:async(name,request)=>{
  if(name==='unit-profiles') return API.read(store,request);
  if(name==='unit-profile-change') return API.change(store,request);
  if(name==='save') return store.save(request);
  throw Error('Unexpected action '+name);
 }});
 const button=label=>all(host).find(node=>node.tagName==='button'&&node.textContent===label);
 const alert=()=>all(host).find(node=>node.getAttribute('role')==='alert').textContent;
 const input=label=>all(host).find(node=>node.getAttribute('aria-label')===label);
 try{
  await popup.ready;
  assert.equal(alert(),'');
  assert.match(host.textContent,/All profile changes saved/);
  assert.equal(store.changes().length,0);
  await button('Add Wrecker profile').onclick();
  const newId=popup.id;
  assert.notEqual(newId,id);
  assert.equal(popup.view.profiles.find(profile=>profile.id===newId).role,'wrecker');
  assert.equal(alert(),'');
  const heal=input('Heal nearby allies');
  heal.value='equipped';
  heal.onchange();
  await popup.pending();
  assert.equal(alert(),'');
  assert.equal(input('HP restored (%)').value,'50');
  assert(fs.readFileSync(file).equals(before));
  button('Review & save').onclick();
  await popup.pending();
  assert.equal(alert(),'');
  await button('Save all changes').onclick();
  assert.equal(alert(),'');
  assert.equal(store.changes().length,0);
  const saved=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(saved.GameTools.unitProfiles.families[id].profiles.wrecker,newId);
  assert.equal(saved.SoldierCfg[newId].BuildingCross,0);
  assert.deepEqual(saved.SoldierCfg[newId].EnemyTargeting,{mode:'castle'});
  assert.equal(saved.SoldierCfg[newId].EnemySkills.heal.percent,50);
  assert.equal(saved.SoldierCfg[id].EnemySkills,undefined);
 }finally{popup.close();}
});

test('choosing Wrecker from the normal Gull profile list creates and selects a single undoable draft',async()=>{
 const Profiles=require('../units/panel-profiles'),id=91011,store=profileStore(true),file=store.absolute(files.A),before=fs.readFileSync(file);
 const panel={$detail:new Element('main'),_selected:'enemy:'+id,
  _data(name){return store.documents[name].data;},
  _text(value){return Schema.resolve(value,this._data('catalog'),'en');},
  async _change(edits){return store.change({version:store.version,edits:edits()});},
  _selectRow(key){this._selected=key;}
 };
 function dropdown(unitId){
  panel.$detail.textContent='';
  Profiles.bar(panel,{unitType:'enemy',unitID:unitId,key:'enemy:'+unitId,record:panel._data('A').SoldierCfg[unitId]},tag=>new Element(tag));
  return panel.$detail.querySelector('select');
 }
 const select=dropdown(id);
 assert.equal(store.changes().length,0);
 const wrecker=select.children.find(option=>option.textContent==='Wrecker');
 assert(wrecker,'Wrecker appears before opening Manage profiles');
 select.value=wrecker.value;
 await select.onchange();
 const family=()=>store.documents.overrides.data.unitProfiles.families[id];
 const newId=family().profiles.wrecker;
 assert(Number.isSafeInteger(newId));
 assert.equal(family().defaultProfileId,newId);
 assert.equal(panel._selected,'enemy:'+newId);
 assert.equal(dropdown(newId).children.filter(option=>option.textContent==='Wrecker · Default').length,1);
 assert(fs.readFileSync(file).equals(before));
 store.undo({version:store.version});
 assert.equal(family().profiles.wrecker,undefined);
 assert.equal(store.changes().length,0);
 store.redo({version:store.version});
 assert(store.save({version:store.version}).result.saved);
 const saved=JSON.parse(fs.readFileSync(file,'utf8'));
 assert.equal(saved.GameTools.unitProfiles.families[id].defaultProfileId,newId);
 assert.equal(saved.GameTools.unitProfiles.entries[newId].sourceProfileId,id);
});
