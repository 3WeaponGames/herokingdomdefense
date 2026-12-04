'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const {environment}=require('../navigation/runtime-harness.cjs');
const root=path.resolve(__dirname,'../..'),Bake=require('../../packages/hkd-characters/lib/native-bake');
const Units=require('../../packages/game-data-editor/lib/unit-assets'),spine=require(Units.enginePath());
function rig(file){const json=JSON.parse(fs.readFileSync(file)),atlasText=fs.readFileSync(file.replace(/\.json$/,'.atlas'),'utf8');const atlas=new spine.TextureAtlas(atlasText,name=>{const bytes=fs.readFileSync(path.join(path.dirname(file),name));return new spine.FakeTexture({width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)});});const data=new spine.SkeletonJson(new spine.AtlasAttachmentLoader(atlas)).readSkeletonData(json),skeleton=new spine.Skeleton(data);skeleton.setSkinByName('default');return{json,data,skeleton,state:new spine.AnimationState(new spine.AnimationStateData(data))};}
test('all deployed units retain authored hit art or equipped-part white flashes without changing attack contracts',()=>{
 const contracts=require('../../assets/resources/unit-library/runtime/contracts.json'),catalog=require('../../assets/resources/characters/catalog.json');
 for(const [key,contract]of Object.entries(contracts.units)){
  const id=catalog.assignments[key],profile=catalog.profiles[id],r=rig(path.join(root,'assets/resources',profile.baked.resource+'.json'));
  for(const [name,original]of Object.entries(contract.animations)){if(name!=='move')assert(Math.abs(Bake.duration(r.json.animations[name])-original.duration)<1e-6);assert.deepEqual(r.json.animations[name].events||[],original.events);}
  assert(r.data.findAnimation('hit'),key);assert(!r.json.animations.hit.events);
  const attack=r.state.setAnimation(0,'attack',true),hit=r.state.setAnimation(1,'hit',false);hit.mixDuration=0;hit.trackEnd=hit.animationEnd;
  r.state.update(.02);r.state.apply(r.skeleton);r.skeleton.updateWorldTransform();assert.equal(r.state.getCurrent(0),attack);
  if(key.startsWith('enemy')){r.state.update(.06);r.state.apply(r.skeleton);assert(r.skeleton.slots.some(slot=>/Hit/.test(slot.data.name)&&slot.color.a>.1),key+' uses authored hit sprites');}
  else assert(r.skeleton.slots.some(slot=>slot.darkColor&&slot.darkColor.r>.5),key+' flashes its equipped parts');
  r.state.update(1);r.state.apply(r.skeleton);r.state.update(.01);r.state.apply(r.skeleton);assert.equal(r.state.getCurrent(0),attack);assert.equal(r.state.getCurrent(1),null,key+' releases reaction track');
  assert(r.skeleton.slots.every(slot=>!slot.darkColor||slot.darkColor.r===0),key+' has no stuck white flash');
 }
});
function feedbackFixture(native,overrides){
 const tracks=[],plays=[],entries=new WeakMap(),actor={node:{_combatGeneration:1},rigidBody:{linearVelocity:{x:20,y:0}},isDead:()=>false};
 const baseColor={r:220,g:225,b:240,a:231};
 let useTint=false,tintWrites=0;
 const baseTrack=tracks[0]={animation:{name:'attack'},trackTime:.31};
 function wrap(entry){
  if(!entry||!native)return entry;
  function live(){assert.equal(entry.disposed,false,'a disposed native TrackEntry was dereferenced');}
  const value={getAnimation(){live();return{getName:()=>entry.animation.name};},getTrackTime(){live();return entry.trackTime;},getAnimationEnd(){live();return entry.animationEnd;},
   setMixDuration(value){live();entry.mixDuration=value;},setTrackEnd(value){live();entry.trackEnd=value;},setTimeScale(value){live();entry.timeScale=value;}};
  entries.set(value,entry);return value;
 }
 function original(value){return native?entries.get(value):value;}
 const renderer=actor.spAni={node:{color:baseColor},skeletonData:{},findAnimation:name=>name==='hit',
  setAnimation(index,name,loop){assert.equal(index,1);assert.equal(name,'hit');assert.equal(loop,false);const entry={animation:{name},trackTime:0,animationEnd:.24,disposed:false};tracks[1]=entry;plays.push(entry);return wrap(entry);},
  getCurrent:index=>wrap(tracks[index]),setTrackCompleteListener(entry,done){original(entry).complete=done;},setTrackDisposeListener(entry,done){original(entry).dispose=done;},
  clearTrack(index){const old=tracks[index];tracks[index]=null;if(old){old.disposed=true;if(old.dispose)old.dispose();}},setSlotsToSetupPose(){}};
 Object.defineProperty(renderer,'useTint',{get(){return useTint;},set(value){useTint=value;tintWrites++;}});
 const context={exports:{},cc:{Vec2:{ZERO:{x:0,y:0}},Component:class{},color:(r,g,b,a)=>({r,g,b,a}),isValid:value=>!!value&&!value.destroyed,Class:d=>{function C(){}Object.assign(C.prototype,d);return C;}}};
 context.require=name=>{assert.equal(name,'GameToolsOverrides');return overrides;};
 vm.runInNewContext(fs.readFileSync(path.join(root,'assets/_script/UnitHitFeedback.js'),'utf8'),context);
 let feedback;actor.node.getComponent=()=>feedback;actor.node.addComponent=C=>(feedback=new C());
 return{actor,renderer,tracks,plays,baseTrack,baseColor,cc:context.cc,api:context.exports,tintWrites:()=>tintWrites,hit:()=>context.exports.play(actor),reset:()=>context.exports.reset(actor),feedback:()=>feedback,
  complete(){const entry=tracks[1];entry.trackTime=entry.animationEnd;entry.complete();},dispose(){renderer.clearTrack(1);}};
}

for (const premultiplied of [false, true]) test((premultiplied ? 'premultiplied' : 'straight-alpha')+' white flash leaves the live attack and movement running', () => {
 const f = feedbackFixture(premultiplied), ui = {isPauset:false, speed:1}, original = {}, velocity = f.actor.rigidBody.linearVelocity;
 const definitions = {}, effect = {addRef() { this.refs = (this.refs || 0) + 1; }};
 let material = original, writes = 0;
 f.cc.EffectAsset = class {};
 f.cc.resources = {load(name, type, callback) {
  assert.equal(name, 'UnitHitFlash'); assert.equal(type, f.cc.EffectAsset); callback(null, effect);
 }};
 f.cc.Material = {create(asset) {
  assert.equal(asset, effect); return {define(name, value) { definitions[name] = value; }};
 }};
 Object.assign(f.renderer, {premultipliedAlpha:premultiplied, getMaterial:() => material, setMaterial(_slot, next) { material = next; writes++; }});
 f.api.prepareFlash(); f.api.prepareFlash();
 assert.equal(effect.refs, 1);
 f.api.flash(f.actor, ui);
 assert.notEqual(material, original);
 assert.equal(definitions.FLASH_PREMULTIPLIED, premultiplied);
 assert.equal(f.plays.length, 0);
 assert(!f.actor._hitReactionPlaying);
 assert.equal(f.actor.rigidBody.linearVelocity, velocity);
 assert.equal(f.tracks[0], f.baseTrack);
 f.feedback().update(.1);
 f.api.flash(f.actor, ui);
 assert.equal(writes, 1, 'consecutive contacts share the current flash');
 ui.isPauset = true; f.feedback().update(1);
 assert.notEqual(material, original);
 ui.isPauset = false; f.feedback().update(.05);
 assert.equal(material, original);
 f.api.flash(f.actor, ui); f.hit();
 assert.equal(material, original, 'the hero reaction releases the troop flash');
 assert.equal(f.plays.length, 1);
 assert(f.actor._hitReactionPlaying);
 f.complete(); f.api.flash(f.actor, ui);
 f.actor.node._combatGeneration++;
 f.feedback().update(.01);
 assert.equal(material, original);
 assert(!f.actor._hitReactionPlaying);
 assert.equal(f.tracks[0], f.baseTrack);
});

test('enemies flash for troop, tower and detached projectile hits and react only to the hero', () => {
 const e = environment(), events = [], actor = e.actor('KinghtFallEnemyBase');
 e.cc.resources = {};
 e.stubs.UnitHitFeedback = {
  play(target) { assert.equal(target, actor); events.push('reaction'); },
  flash(target) { assert.equal(target, actor); events.push('flash'); }
 };
 actor.hp = actor.hpMax = 100;
 const troop = e.actor('KinghtFallSoldierBase');
 const tower = {buildInfo:{BuildID:2}}, mill = {_millFieldTarget:true};
 for (const source of [troop, tower, mill, null, e.game.ctrPlay, {_relicHero:true}]) {
  assert.equal(actor.onAttacked(5, source), 5);
 }
 assert.equal(actor.hp, 70);
 assert.deepEqual(events, ['flash', 'flash', 'flash', 'flash', 'reaction', 'reaction']);
 assert.equal(actor.onAttacked(0, troop), 0);
 assert.equal(events.length, 6);
});

test('the flash falls back to a brief opacity pulse while its shared material loads', () => {
 const f = feedbackFixture(false), node = f.renderer.node;
 node.opacity = 200;
 f.api.flash(f.actor);
 assert.equal(node.opacity, 130);
 assert.equal(f.plays.length, 0);
 f.feedback().onDisable();
 assert.equal(node.opacity, 200);
});

for(const native of [false,true])test((native?'native':'browser')+' hit bursts finish once before another hit can start, without changing attack timing',()=>{
 const f=feedbackFixture(native);f.hit();const first=f.tracks[1];
 assert.equal(first.timeScale,1.5);assert.equal(first.trackEnd,.24);assert.equal(f.renderer.useTint,true);assert.equal(f.actor._hitReactionPlaying,true);assert.equal(f.actor.rigidBody.linearVelocity.x,0);
 first.trackTime=.1;
 for(let i=0;i<100;i++)f.hit();
 assert.equal(f.plays.length,1);assert.equal(f.tracks[1],first);assert.equal(first.trackTime,.1,'damage restarted the hit clock');
 f.renderer.paused=true;for(let i=0;i<10;i++)f.hit();f.feedback().update();assert.equal(f.plays.length,1);assert.equal(f.actor._hitReactionPlaying,true);f.renderer.paused=false;
 f.complete();assert.equal(f.actor._hitReactionPlaying,false);
 for(let i=0;i<10;i++)f.feedback().update();assert.equal(f.plays.length,1,'intervening hits were queued for later replay');
 f.hit();const second=f.tracks[1];assert.notEqual(second,first);assert.equal(f.plays.length,2);assert.equal(f.actor._hitReactionPlaying,true);
 first.complete();first.dispose();assert.equal(f.actor._hitReactionPlaying,true,'an obsolete callback released the new hit');
 assert.equal(f.tracks[0],f.baseTrack);assert.equal(f.baseTrack.trackTime,.31);
 f.dispose();assert.equal(f.actor._hitReactionPlaying,false);f.feedback().update();assert.equal(f.plays.length,2);
 f.hit();assert.equal(f.plays.length,3);assert.equal(f.tracks[0],f.baseTrack);
});

for(const native of [false,true])test((native?'native':'browser')+' sequential hit reactions preserve warm tint materials through pooling and asset rebinds',()=>{
 const f=feedbackFixture(native);f.hit();assert.equal(f.tintWrites(),1);f.complete();f.hit();assert.equal(f.plays.length,2);assert.equal(f.tintWrites(),1,'an equal true assignment would invalidate Creator material caches');
 f.complete();f.reset();assert.equal(f.renderer.useTint,true);f.actor.node._combatGeneration++;f.hit();assert.equal(f.plays.length,3);assert.equal(f.tintWrites(),1,'pooling retains the already enabled shader');
 f.renderer.skeletonData={rebound:true};f.hit();assert.equal(f.plays.length,4);assert.equal(f.tintWrites(),1,'Creator reapplies the retained property when rebuilding the native skeleton');
 assert.equal(f.actor._hitReactionPlaying,true);assert.equal(f.tracks[0],f.baseTrack);assert.equal(f.baseTrack.trackTime,.31,'reaction optimization never advances or replaces the attack track');
 f.complete();f.renderer.useTint=false;assert.equal(f.tintWrites(),2);f.hit();assert.equal(f.renderer.useTint,true);assert.equal(f.tintWrites(),3,'a genuinely changed property is enabled again');f.reset();assert.equal(f.tracks[0],f.baseTrack);assert.equal(f.baseTrack.trackTime,.31);
});

for(const native of [false,true])test((native?'native':'browser')+' hit polling and pool reuse release only the owned reaction',()=>{
 const f=feedbackFixture(native);f.hit();const first=f.tracks[1];
 first.trackTime=.24;f.feedback().update();assert.equal(f.actor._hitReactionPlaying,false);
 f.hit();const second=f.tracks[1];assert.equal(f.plays.length,2);
 f.actor.node._combatGeneration++;f.hit();const reused=f.tracks[1];assert.notEqual(reused,second);assert.equal(f.plays.length,3);
 first.complete();second.complete();second.dispose();assert.equal(f.actor._hitReactionPlaying,true);
 f.feedback().onDisable();assert.equal(f.tracks[1],null);assert.equal(f.actor._hitReactionPlaying,false);
 f.actor._isPooled=true;f.hit();assert.equal(f.plays.length,3);f.actor._isPooled=false;f.actor.node._combatGeneration++;f.hit();
 assert.equal(f.plays.length,4);reused.complete();reused.dispose();assert.equal(f.actor._hitReactionPlaying,true);
 f.reset();assert.equal(f.tracks[1],null);assert.equal(f.actor._hitReactionPlaying,false);assert.equal(f.tracks[0],f.baseTrack);assert.equal(f.baseTrack.trackTime,.31);
});

for(const native of [false,true])test((native?'native':'browser')+' status colors follow one hit track and restore the current buff tint',()=>{
 const f=feedbackFixture(native);
 f.hit();
 f.api.playStatus(f.actor,['poison','burn','bleed'],()=>true,{});
 const hit=f.tracks[1];
 assert.equal(f.plays.length,1);
 assert.equal(f.actor._statusHitReaction,true);
 assert(f.renderer.node.color.g>f.renderer.node.color.r);
 assert.equal(f.renderer.node.color.a,f.baseColor.a);
 assert.equal(f.api.baseColor(f.renderer.node),f.baseColor);
 hit.trackTime=.1;
 f.feedback().update();
 const orange=f.renderer.node.color;
 assert(orange.r>orange.g&&orange.g>orange.b);
 hit.trackTime=.18;
 f.feedback().update();
 assert(f.renderer.node.color.g<orange.g);
 const slowTint={r:124,g:169,b:255,a:231};
 f.renderer.node.color=slowTint;
 f.feedback().update();
 assert.equal(f.api.baseColor(f.renderer.node),slowTint);
 f.complete();
 assert.deepEqual(f.renderer.node.color,slowTint);
 assert.equal(f.actor._hitReactionPlaying,false);
 assert.equal(f.actor._statusHitReaction,false);
 assert.equal(f.tracks[0],f.baseTrack);
});

test('saved and legacy boss classes skip direct flinches and keep moving through status tints',()=>{
 const e=environment(),boss={ID:40},stageBoss={ID:1000000000,ProfileBaseID:40},legacyBoss={ID:90012},elite={ID:41,IsBoss:true};
 e.stubs.KinghtFallDataMgr.KinghtFallDataMgr.getInstance().data={
  SoldierCfg:{40:boss,41:elite},GameTools:{enemyClasses:{'enemy:40:default':'boss','enemy:41:default':'elite'}}
 };
 const overrides=e.load('GameToolsOverrides');
 for(const native of [false,true])for(const cfg of [boss,stageBoss,legacyBoss]){
  const f=feedbackFixture(native,overrides),velocity=f.actor.rigidBody.linearVelocity;
  Object.assign(f.actor,{cfg,navigationTeam:'enemy'});
  f.hit();
  assert.equal(f.feedback(),undefined);
  f.api.playStatus(f.actor,['poison','burn','bleed'],()=>true,{});
  assert.equal(f.plays.length,0);
  assert(!f.actor._hitReactionPlaying);
  assert.equal(f.actor.rigidBody.linearVelocity,velocity);
  assert.notDeepEqual(f.renderer.node.color,f.baseColor);
  f.hit();
  assert.equal(f.plays.length,0);
  f.feedback().update(.18);
  assert.equal(f.renderer.node.color,f.baseColor);
  assert.equal(f.tracks[0],f.baseTrack);
  assert.equal(f.baseTrack.trackTime,.31);

  // A new actor lifetime must use its own class when it reuses the node.
  f.reset();f.actor.cfg=elite;f.actor.node._combatGeneration++;
  f.hit();
  assert.equal(f.plays.length,1);
  assert.equal(f.actor._hitReactionPlaying,true);
  assert.equal(f.actor.rigidBody.linearVelocity.x,0);
 }
});

test('a target without a hit clip briefly stops and flashes, and pause and pool reuse clean up the right reaction',()=>{
 const f=feedbackFixture(true), ui={isPauset:true,speed:1};
 const mount={color:{r:255,g:255,b:255,a:255}}, mountColor=mount.color;
 f.renderer.findAnimation=()=>false;
 f.actor.spAni=null;
 f.actor.ctrPlayAni={spAniBody:f.renderer,spAniMa:{node:mount}};
 f.api.playStatus(f.actor,['burn'],()=>true,ui);
 assert.equal(f.plays.length,0);
 assert.equal(f.actor._hitReactionPlaying,true);
 assert.equal(f.actor.rigidBody.linearVelocity.x,0);
 assert(mount.color.r>mount.color.g);
 f.feedback().update(1);
 assert.equal(f.actor._hitReactionPlaying,true);
 ui.isPauset=false;
 f.feedback().update(.18);
 assert.equal(f.actor._hitReactionPlaying,false);
 assert.equal(mount.color,mountColor);
 f.api.playStatus(f.actor,['poison'],()=>true,ui);
 f.actor.node._combatGeneration++;
 f.feedback().update(.01);
 assert.equal(f.actor._statusHitReaction,false);
 assert.equal(f.renderer.node.color,f.baseColor);
});

test('native slot reset clears interrupted white flashes at the planning boundary and preserves setup tints',()=>{
 const catalog=require('../../assets/resources/characters/catalog.json'),key=Object.keys(catalog.assignments).find(k=>k.startsWith('ally:'));
 assert(key,'deployed allied character missing');
 for(const interrupt of [.01,.02,.03]){
  const r=rig(path.join(root,'assets/resources/unit-library/runtime/default_'+catalog.assignments[key]+'.json'));
  const tinted=r.skeleton.slots.find(s=>s.darkColor);assert(tinted);
  tinted.data.darkColor.r=.04;tinted.data.darkColor.g=.03;tinted.data.darkColor.b=.02;
  const attack=r.state.setAnimation(0,'attack',true),actor={node:{color:'#c08060'},isDead:()=>false};
  const renderer=actor.spAni={skeletonData:{skeletonJson:r.json},findAnimation:n=>r.data.findAnimation(n),setAnimation:(...args)=>r.state.setAnimation(...args),
   // Native getCurrent can return another wrapper around the same track.
   getCurrent:i=>{const e=r.state.getCurrent(i);return e&&{getTrackTime:()=>e.trackTime,getAnimationEnd:()=>e.animationEnd};},
   clearTrack:i=>r.state.clearTrack(i),findSlot:name=>{const slot=r.skeleton.findSlot(name);return slot&&{getDarkColor:()=>slot.darkColor,getData:()=>({getDarkColor:()=>slot.data.darkColor})};},
   setSlotsToSetupPose(){const colors=r.skeleton.slots.map(s=>s.darkColor&&{...s.darkColor});r.skeleton.setSlotsToSetupPose();r.skeleton.slots.forEach((s,i)=>{if(s.darkColor)Object.assign(s.darkColor,colors[i]);});}};
  const context={exports:{},cc:{Component:class{},isValid:()=>true,Class:d=>{function C(){}Object.assign(C.prototype,d);return C;}}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'assets/_script/UnitHitFeedback.js'),'utf8'),context);
  let feedback;actor.node.getComponent=()=>feedback;actor.node.addComponent=C=>(feedback=new C());
  context.exports.play(actor);r.state.update(interrupt);r.state.apply(r.skeleton);feedback.update();
  assert(actor._hitReactionPlaying,'native wrapper identity prematurely ended a hit');assert(r.skeleton.slots.some(s=>s.darkColor&&s.darkColor.r>.5));
  context.exports.reset(actor);
  for(const slot of r.skeleton.slots)if(slot.darkColor)for(const channel of ['r','g','b'])assert.equal(slot.darkColor[channel],slot.data.darkColor[channel]);
  assert.equal(r.state.getCurrent(0),attack);assert.equal(r.state.getCurrent(1),null);assert.equal(actor._hitReactionPlaying,false);assert.equal(actor.node.color,'#c08060');
  // Respawning/reusing the component must not retain a previous flash.
  context.exports.play(actor);r.state.update(.02);r.state.apply(r.skeleton);feedback.onDisable();assert(r.skeleton.slots.every(s=>!s.darkColor||s.darkColor.r===s.data.darkColor.r));
 }
});
