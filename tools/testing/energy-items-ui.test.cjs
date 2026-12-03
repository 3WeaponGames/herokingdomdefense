'use strict';
// Actual Energy+ controller with isolated nodes/services: no game startup or saves.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
class Graphics {clear(){this.clears=(this.clears||0)+1;}roundRect(){}fill(){}stroke(){}}
class Label {constructor(){this.string='';}} Label.Overflow={SHRINK:1};Label.HorizontalAlign={CENTER:1};Label.VerticalAlign={CENTER:1};
class Button {} Button.Transition={SCALE:1};class Sprite {} Sprite.SizeMode={CUSTOM:1};
class Node {
  constructor(name,parent){this.name=name;this.children=[];this.events={};this.components=[];this.active=true;this.x=this.y=0;this.anchorX=this.anchorY=.5;if(parent)this.parent=parent;}
  set parent(value){if(this._parent)this._parent.children=this._parent.children.filter(n=>n!==this);this._parent=value;if(value)value.children.push(this);}get parent(){return this._parent;}
  get activeInHierarchy(){return this.active&&!this.destroyed&&(!this.parent||this.parent.activeInHierarchy);}setPosition(x,y){this.x=x;this.y=y;}setContentSize(w,h){this.width=w;this.height=h;}
  addComponent(Type){const component=new Type();component.node=this;this.components.push(component);return component;}getComponent(Type){return this.components.find(c=>c instanceof Type)||null;}getChildByName(name){return this.children.find(n=>n.name===name)||null;}
  on(name,callback,target){(this.events[name]||(this.events[name]=[])).push({callback,target});}off(name,callback,target){this.events[name]=(this.events[name]||[]).filter(x=>x.callback!==callback||x.target!==target);}
  emit(name,event){for(const listener of (this.events[name]||[]).slice())listener.callback.call(listener.target,event);}
}
Node.EventType={TOUCH_END:'touch-end'};
function fixture(count){
  const effects=[],ads=[],purchases=[],uses=[],schedules=[],tracks=[],item={count:count===undefined?2:count,revision:0},power={value:40},player={getUserData:()=>user,purchase(cost,action){purchases.push(cost);action();return true;}},user={maxPower:30,powerRecoveryTime:300000,getMaxStage:()=>1,getPowerNum:()=>power.value,getPowerUpdateTime:()=>Date.now(),addPowerNum(n){power.value+=n;}},service={getView:()=>({count:item.count,energyPerItem:20,available:item.count>0,token:'items:'+item.revision}),useOne(token){uses.push(token);if(token!=='items:'+item.revision)return{ok:false,code:'stale'};if(!item.count)return{ok:false,code:'empty'};item.count--;item.revision++;power.value+=20;return{ok:true,energyAdded:20,count:item.count};}};
  const language={bindLabel(label,key,params){label.string=key+(params?' '+JSON.stringify(params):'');}};
  let adsRemaining=3;
  player.getDailyData=()=>({remainingRewardedAds:()=>adsRemaining});
  player.grantDailyAdRewards=(placement,rewards)=>{assert.equal(placement,'home.energy.refill');if(!adsRemaining)return false;for(const reward of rewards){assert.equal(reward.id,2005);user.addPowerNum(reward.num);}adsRemaining--;return true;};
  function Base(){this.isclose=false;}Base.prototype.T=x=>x;Base.prototype.loadSpriteFrame=(_b,_p,callback)=>callback({});Base.prototype.addEvent=function(){};Base.prototype.schedule=function(fn,interval){schedules.push({fn,interval});};Base.prototype.unschedule=function(fn){for(let i=schedules.length-1;i>=0;i--)if(schedules[i].fn===fn)schedules.splice(i,1);};Base.prototype.closeUI=function(){this.isclose=true;this.closed=(this.closed||0)+1;};
  const ids={stamina:2005,Diamond:2002},params={StaminaSupply:1,StaminaBuy:2};
  const dependencies={BaseUI:{default:Base},AudioMgr:{AudioMgr:{getInstance:()=>({playEffect:id=>effects.push(id)})}},SdkMgr:{AdType:{AdFreeTime:1},SdkMgr:{getInstance:()=>({playVideo:(type,success,failure,placement)=>ads.push({type,success,placement})})}},Utils:{Utils:{StringFormat:(s,...values)=>s.replace(/\{(\d+)\}/g,(_m,index)=>values[index])}},GameTrackDataEvent:{TrackId:{power:'power',pay_power_Y:'pay'}},PlayerMgr:{PlayerMgr:{getInstance:()=>({getTrackData:()=>({youmengTrack:(...args)=>tracks.push(args)})})}},KinghtFallConfig:{KinghtFallAudioId:{gold_reward:'reward'},KinghtFallEventName:{RefreshPower:'power'}},KinghtFallTextConfig:{KinghtFallTextConfig:{CommerName01:'Get {0}'}},KinghtFallEnum:{KinghtFallEnumGoodsCfg:ids,KinghtFallEnumParameterCfg:params},KinghtFallDataMgr:{KinghtFallDataMgr:{getInstance:()=>({getGoodsCfgById:()=>({name:'Energy'}),getParamsCfgById:id=>id===1?'20,15':'50'})}},KinghtFallPlayerMgr:{KinghtFallPlayerMgr:{getInstance:()=>player}},KinghtFallModle:{default:{getInstance:()=>({numberFomat:String})}},LanguageMgr:{LanguageMgr:{getInstance:()=>language}},EnergyItems:{create:()=>service}};
  dependencies.GlobalAdReward=require('../../assets/_script/GlobalAdReward');
  const context={exports:{},require:id=>{assert(id in dependencies,id);return dependencies[id];},cc:{Node,Graphics,Label,Button,Sprite,LabelOutline:class{},Color:{BLACK:'#000'},color:x=>x,isValid:n=>!!n&&!n.destroyed,_decorator:{ccclass:x=>x,property:()=>()=>{}}},__extends(C,B){Object.setPrototypeOf(C,B);C.prototype=Object.create(B.prototype);C.prototype.constructor=C;},__decorate:(_d,v)=>v};
  dependencies.AdPlacements=require('../../assets/_script/AdPlacements');
  const counter={...context,exports:{}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'assets/_script/RewardedAdLimits.js'),'utf8'),counter);
  dependencies.RewardedAdLimits=counter.exports;
  vm.runInNewContext(fs.readFileSync(path.join(root,'assets/_script/KinghtFallUIAddStrength.js'),'utf8'),context);const panel=new context.exports.default();panel.node=new Node('EnergyPopup');const panelRoot=new Node('root',panel.node);new Node('bg',panel.node);
  function label(name,parent){return new Node(name,parent).addComponent(Label);}panel.labTitle1=label('Title',panelRoot);panel.ndLeft=new Node('ndLeft',panelRoot);panel.ndRight=new Node('ndRight',panelRoot);
  for(const side of [panel.ndLeft,panel.ndRight]){label('LabNum',side);const button=new Node('ndBtn',side),layout=new Node('Layout',button);button.setContentSize(224,92);button.addComponent(Button);label('LabNum',layout);}
  const info=new Node('EnergyInfo',panelRoot);info.width=668;info.height=148;for(const name of ['RecoveryRule','RecoveryNext','RecoveryOverflow'])label(name,info);
  panel.call=()=>panel.callbacks=(panel.callbacks||0)+1;panel.start();const click=node=>node.emit('touch-end',{stopPropagation(){},getLocation:()=>({x:0,y:0}),getStartLocation:()=>({x:0,y:0})});
  return{panel,item,power,service,effects,ads,purchases,uses,schedules,tracks,click};
}
test('opening Energy+ displays owned items without consuming inventory, currency, or Energy; empty item button is disabled',()=>{const f=fixture(0);assert.equal(f.panel._energyItemOwned.string,'ui.energy.items.owned [0]');assert.equal(f.panel._energyItemButton.getComponent(Button).interactable,false);f.click(f.panel._energyItemButton);assert.equal(f.power.value,40);assert.deepEqual(f.uses,[]);assert.deepEqual(f.purchases,[]);assert.deepEqual(f.ads,[]);});
test('Use1 consumes exactly one item and adds full20 above natural cap, with one callback and no ad or Gem purchase',()=>{const f=fixture(),old=f.panel._energyItemHandler;f.click(f.panel._energyItemButton);old({stopPropagation(){}});assert.equal(f.item.count,1);assert.equal(f.power.value,60);assert.deepEqual(f.uses,['items:0']);assert.equal(f.panel.closed,1);assert.equal(f.panel.callbacks,1);assert.deepEqual(f.purchases,[]);assert.deepEqual(f.ads,[]);assert.equal(f.effects.length,1);});
test('stale button token grants nothing and refreshes owned count; next newly captured token can consume once',()=>{const f=fixture();f.item.count=3;f.item.revision++;f.click(f.panel._energyItemButton);assert.equal(f.power.value,40);assert.equal(f.item.count,3);assert.equal(f.panel.closed,undefined);assert.match(f.panel._energyItemOwned.string,/\[3\]/);assert.equal(f.panel._energyItemStatus.node.active,true);f.click(f.panel._energyItemButton);assert.equal(f.item.count,2);assert.equal(f.power.value,60);assert.deepEqual(f.uses,['items:0','items:1']);});
test('Gem refill follows approved20Energy for50Gems while the ad remains15Energy',()=>{const gems=fixture();gems.click(gems.panel.ndLeft.getChildByName('ndBtn'));assert.equal(gems.purchases.length,1);assert.equal(gems.purchases[0][0].id,2002);assert.equal(gems.purchases[0][0].num,50);assert.equal(gems.power.value,60);assert.equal(gems.panel.callbacks,1);assert.deepEqual(gems.uses,[]);const ads=fixture();ads.click(ads.panel.ndRight.getChildByName('ndBtn'));assert.equal(ads.ads.length,1);assert.equal(ads.ads[0].placement,'home.energy.refill');assert.equal(ads.power.value,40);ads.ads[0].success();assert.equal(ads.power.value,55);assert.equal(ads.panel.callbacks,1);assert.equal(ads.tracks.length,2);assert.deepEqual(ads.uses,[]);});
test('one existing recovery timer updates inventory without rebuilding static row or accumulating handlers',()=>{const f=fixture(),row=f.panel._energyItemRow,button=f.panel._energyItemButton,draws=button.getComponent(Graphics).clears;for(let i=0;i<60;i++)f.panel.updateEnergyInfo();assert.equal(f.panel._energyItemRow,row);assert.equal(button.getComponent(Graphics).clears,draws);assert.equal(button.events['touch-end'].length,1);assert.equal(f.schedules.length,1);f.item.count=0;f.item.revision++;f.panel.updateEnergyInfo();assert.equal(button.getComponent(Button).interactable,false);assert.match(f.panel._energyItemOwned.string,/\[0\]/);assert.equal(button.events['touch-end'].length,1);});
test('dragging over Use1 and callbacks retained after popup hide cannot consume an item',()=>{const f=fixture(),old=f.panel._energyItemHandler;old({stopPropagation(){},getLocation:()=>({x:50,y:50}),getStartLocation:()=>({x:0,y:0})});assert.equal(f.uses.length,0);f.panel.node.active=false;f.panel.onDisable();old({stopPropagation(){}});f.panel.node.active=true;old({stopPropagation(){}});assert.equal(f.uses.length,0);assert.equal(f.panel._energyItemHandler,null);assert.equal(f.schedules.length,0);assert.equal(f.panel._energyItemButton.events['touch-end'].length,0);});
test('new horizontal row occupies the existing gap below both authored refill cards and above close hint',()=>{const prefab=JSON.parse(fs.readFileSync(path.join(root,'assets/KinghtFallPrefabs/commer/KinghtFallUIAddStrength.prefab'))),f=fixture(),row=f.panel._energyItemRow;const sides=['ndLeft','ndRight'].map(name=>prefab.find(n=>n.__type__==='cc.Node'&&n._name===name));for(const side of sides){const center=side._trs.array[1];assert(row.y+row.height/2<center-side._contentSize.height/2);}const hint=prefab.find(n=>n.__type__==='cc.Node'&&n._name==='New Label'&&n._trs.array[1]<0);assert(row.y-row.height/2>hint._trs.array[1]+30);assert.equal(row.width,668);assert.equal(row.parent.name,'root');});
test('Energy ad icon and the unwrapped localized caption fit on one horizontal row', () => {
 const prefab=JSON.parse(fs.readFileSync(path.join(root,'assets/KinghtFallPrefabs/commer/KinghtFallUIAddStrength.prefab'),'utf8'));
 const catalog=require('../../assets/resources/localization/catalog.json');
 const child=(parent,name)=>parent._children.map(ref=>prefab[ref.__id__]).find(node=>node._name===name);
 const component=(node,type)=>node._components.map(ref=>prefab[ref.__id__]).find(entry=>entry.__type__===type);
 const right=prefab.find(node=>node._name==='ndRight'), button=child(right,'ndBtn'), row=child(button,'Layout');
 const icon=child(row,'mss_jb'), caption=child(row,'LabNum'), spacing=component(row,'cc.Layout');
 assert.equal(spacing['_N$layoutType'],1);
 assert.equal(spacing['_N$affectedByScale'],true);
 assert.equal(component(caption,'cc.Label')._enableWrapText,false);
 for(const style of Object.values(catalog.labelStyles['ui.layout.kinghtfalluiaddstrength.67'])){
  assert.equal(style.wrap,false);
  assert.equal(style.overflow,'CLAMP');
  const width=icon._contentSize.width+spacing['_N$spacingX']+style.width*caption._trs.array[7];
  assert.ok(width<=button._contentSize.width-20);
  assert.ok(style.height*caption._trs.array[8]<=button._contentSize.height);
 }
});
