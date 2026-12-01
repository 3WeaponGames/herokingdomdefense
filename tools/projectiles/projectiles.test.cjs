'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),{ProjectilesService}=require('../../packages/hkd-projectiles/service');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/projectiles/catalog.json'),'utf8'));
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hkd-projectile-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));for(const file of ['assets/resources/projectiles/catalog.json','assets/resources/localization/catalog.json','assets/KinghtFallConfig/GameJsonCfg.json']){const target=path.join(dir,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(root,file),target);}return {dir,service:new ProjectilesService(dir),file:path.join(dir,'assets/resources/projectiles/catalog.json')};}
test('library includes all imported arrows, wall variants and 45 complete Toon clips',()=>{
  assert.equal(new Set(catalog.assets.map(a=>a.id)).size,catalog.assets.length);
  assert.equal(catalog.assets.filter(a=>a.sourcePart).length,25);
  assert.equal(catalog.assets.filter(a=>a.id.startsWith('wall:')).length,18);
  for(const role of ['flight','launch','impact'])assert.equal(catalog.assets.filter(a=>a.category==='Toon / '+role).length,15);
  const Assets=require('../../packages/game-data-editor/lib/asset-validation');
  for(const asset of catalog.assets){const file=path.join(root,'assets',asset.bundle||'resources',asset.resource+(asset.kind==='spine'?'.json':'.png'));assert(fs.existsSync(file),asset.id);assert(fs.existsSync(file+'.meta'),asset.id);if(asset.kind==='sprite')Assets.imported(root,asset.bundle||'resources',asset.resource,'sprite');if(asset.kind==='flipbook'){const png=fs.readFileSync(file);assert.equal(png.readUInt32BE(16),asset.cell*asset.columns);assert.equal(png.readUInt32BE(20),asset.cell*Math.ceil(asset.frames/asset.columns));}}
});

test('all cannon and sniper tiers select the original Tiny Kingdom projectile sprites',()=>{
 const config=JSON.parse(fs.readFileSync(path.join(root,'assets/KinghtFallConfig/GameJsonCfg.json'),'utf8')),rebuilt=require('./build-library.cjs').library(root),ids=['tiny-kingdom:cannonball','tiny-kingdom:ballista-bolt'];
 for(const id of ids){assert.equal(catalog.assets.filter(a=>a.id===id).length,1);assert.equal(rebuilt.assets.filter(a=>a.id===id).length,1,'library rebuild retains imported pack entries');}
 let count=0;for(const [position,row]of config.BuildEnum[2].levelList.entries())if(['cannon','sniper'].includes(row.Tower?.attackType)){
  const key='tower:2:'+(position+1),choice=catalog.assignments[key];assert.equal(choice.flight,ids[row.Tower.attackType==='cannon'?0:1]);assert(choice.size>0);const asset=catalog.assets.find(a=>a.id===choice.flight),bytes=fs.readFileSync(path.join(root,asset.image));assert.equal(bytes[25],6,'projectiles retain transparent backgrounds');count++;
 }assert.equal(count,8);
});
test('opening and previewing are read-only; no-change Save has no writes',t=>{const f=fixture(t),before=fs.readFileSync(f.file),stamp=fs.statSync(f.file).mtimeMs;f.service.load();f.service.units();f.service.describe({id:catalog.assets.find(a=>a.sourcePart).id});assert.equal(f.service.save({version:f.service.version}).result.saved,false);assert.deepEqual(fs.readFileSync(f.file),before);assert.equal(fs.statSync(f.file).mtimeMs,stamp);assert(!fs.existsSync(path.join(f.dir,'local')));});
test('explicit assignment save preserves unknown fields and all balance/timing data',t=>{
  const f=fixture(t),data=JSON.parse(fs.readFileSync(f.file,'utf8'));data.future={retain:true};fs.writeFileSync(f.file,JSON.stringify(data,null,2));f.service.reload();
  const config=fs.readFileSync(path.join(f.dir,'assets/KinghtFallConfig/GameJsonCfg.json')),before=fs.readFileSync(f.file),draft=f.service.snapshot().data;
  draft.assignments['ally:90003']={flight:catalog.assets.find(a=>a.sourcePart).id,launch:'toon:flash-5',impact:'toon:hit-14',size:66};f.service.change({version:f.service.version,data:draft});assert.deepEqual(fs.readFileSync(f.file),before);
  const saved=f.service.save({version:f.service.version});assert.equal(saved.result.saved,true);assert.equal(f.service.data.future.retain,true);assert.deepEqual(fs.readFileSync(path.join(f.dir,'assets/KinghtFallConfig/GameJsonCfg.json')),config);assert(saved.result.transaction&&!saved.result.transaction.startsWith(f.dir));
});
test('overlapping revisions and invalid assignments retain the draft and the published assignment',t=>{
 const f=fixture(t),draft=f.service.snapshot().data;
 draft.assignments.hero={flight:'missing'};
 assert.throws(()=>f.service.change({version:f.service.version,data:draft}),/Missing projectile/);
 draft.assignments.hero={flight:catalog.assets[0].id};
 f.service.change({version:f.service.version,data:draft});
 const published=JSON.parse(fs.readFileSync(f.file));
 published.assignments.hero={...published.assignments.hero,size:77};
 const external=JSON.stringify(published);
 fs.writeFileSync(f.file,external);
 assert.throws(()=>f.service.save({version:f.service.version}),/outside this draft/);
 assert.equal(fs.readFileSync(f.file,'utf8'),external);
 assert.equal(f.service.snapshot().dirty,true);
 assert.throws(()=>f.service.change({version:f.service.version-1,data:draft}),/Another panel/);
});
test('Reload adopts external clean changes, retains shared drafts and previews every authored Arrow tier',t=>{const f=fixture(t),data=JSON.parse(fs.readFileSync(f.file,'utf8'));data.future='external';fs.writeFileSync(f.file,JSON.stringify(data));assert.equal(f.service.load().data.future,'external');const draft=f.service.snapshot().data;draft.assignments.hero={flight:catalog.assets[0].id};f.service.change({version:f.service.version,data:draft});assert.equal(f.service.load().dirty,true);const expected=f.service.config().EquipCfg.find(e=>e.id===3).levelInfo.length;assert.equal(f.service.units().find(u=>u.key==='hero').previewTiers.length,expected);});
test('Cannon/Sniper level speeds are shared with Buildings, stay drafts until Save, and preserve every unrelated setting',t=>{
 const f=fixture(t),snapshot=f.service.snapshot(),typed=snapshot.units.filter(u=>u.speedEditable);assert.equal(typed.length,8);assert.deepEqual(typed.map(u=>u.key),[4,5,6,7,8,9,11,12].map(i=>'tower:2:'+i));
 const configFile=path.join(f.dir,'assets/KinghtFallConfig/GameJsonCfg.json'),before=JSON.parse(fs.readFileSync(configFile)),catalogBefore=fs.readFileSync(f.file),speeds=structuredClone(snapshot.speeds);speeds['tower:2:4']=450;speeds['tower:2:7']=3200;
 f.service.change({version:f.service.version,data:snapshot.data,speeds});assert.deepEqual(JSON.parse(fs.readFileSync(configFile)),before);assert.equal(f.service.load().units.find(u=>u.key==='tower:2:4').speed,450);
 const result=f.service.save({version:f.service.version});assert.deepEqual(result.result.files,['assets/KinghtFallConfig/GameJsonCfg.json']);const expected=structuredClone(before);expected.BuildEnum[2].levelList[3].Tower.projectileSpeed=450;expected.BuildEnum[2].levelList[6].Tower.projectileSpeed=3200;
 assert.deepEqual(JSON.parse(fs.readFileSync(configFile)),expected);assert.deepEqual(fs.readFileSync(f.file),catalogBefore);assert.equal(f.service.save({version:f.service.version}).result.saved,false);
 const ally=f.service.units().find(u=>u.key==='ally:90003');assert(ally&&!/Plant|Wolf/i.test(ally.name),'allied projectile uses a monster name');
});
test('cross-tool config conflicts retain speed and artwork drafts without partially publishing either file',t=>{
 const f=fixture(t),snapshot=f.service.snapshot(),speeds=structuredClone(snapshot.speeds);speeds['tower:2:4']=600;snapshot.data.assignments['tower:2:4']={flight:catalog.assets[0].id};
 f.service.change({version:f.service.version,data:snapshot.data,speeds});const original=fs.readFileSync(f.file),configFile=path.join(f.dir,'assets/KinghtFallConfig/GameJsonCfg.json');
 const config=JSON.parse(fs.readFileSync(configFile));
 config.BuildEnum[2].levelList[3].Tower.projectileSpeed=725;
 const external=Buffer.from(JSON.stringify(config));
 fs.writeFileSync(configFile,external);
 assert.throws(()=>f.service.save({version:f.service.version}),/outside this draft/);assert.deepEqual(fs.readFileSync(f.file),original);assert.deepEqual(fs.readFileSync(configFile),external);assert(f.service.snapshot().dirty);
});
test('missing saved speeds retain scripted defaults without normalization and malformed speed edits are rejected',t=>{
 const f=fixture(t),configFile=path.join(f.dir,'assets/KinghtFallConfig/GameJsonCfg.json'),config=JSON.parse(fs.readFileSync(configFile));delete config.BuildEnum[2].levelList[3].Tower.projectileSpeed;fs.writeFileSync(configFile,JSON.stringify(config));const original=fs.readFileSync(configFile),s=f.service.load();assert.equal(s.speeds['tower:2:4'],300);assert.equal(s.dirty,false);assert.equal(f.service.save({version:f.service.version}).result.saved,false);assert.deepEqual(fs.readFileSync(configFile),original);
 for(const bad of [0,-1,Infinity,NaN,'300',20001]){const speeds=structuredClone(s.speeds);speeds['tower:2:4']=bad;assert.throws(()=>f.service.change({version:f.service.version,data:s.data,speeds}),/speed/);}
});
function visualFixture(data,item,defaultIcon){
  class Renderer{constructor(){this.enabled=true;}destroy(){this.destroyed=true;}}
  class Sprite extends Renderer{}Sprite.SizeMode={CUSTOM:1};
  class Skeleton extends Renderer{setAnimation(){}setSkin(){}}
  class Node{constructor(name){this.name=name;this.children=[];this.components=[];this.x=13;this.y=17;this.width=7;this.height=9;this.angle=0;this.active=true;}setParent(p){this.parent=p;p.children.push(this);}getPosition(){return{x:this.x,y:this.y};}setPosition(x,y){this.x=typeof x==='object'?x.x:x;this.y=typeof x==='object'?x.y:y;}setScale(x){this.scaleX=this.scaleY=x;}setContentSize(w,h){this.width=w;this.height=h;}getComponent(C){return this.components.find(c=>c instanceof C);}addComponent(C){const c=new C();c.node=this;this.components.push(c);return c;}getComponentsInChildren(C){return this.components.filter(c=>c instanceof C).concat(...this.children.filter(n=>!n.destroyed).map(n=>n.getComponentsInChildren(C)));}destroy(){this.destroyed=true;}}
  class Frame{constructor(asset,rect){this.width=rect?rect.width:80;this.height=rect?rect.height:30;}getOriginalSize(){return{width:this.width,height:this.height};}destroy(){this.destroyed=true;}addRef(){}decRef(){}}
  const pending=[],cc={Node,Sprite,RenderComponent:Renderer,SpriteFrame:Frame,Texture2D:function(){},JsonAsset:function(){},color:c=>c,rect:(x,y,width,height)=>({x,y,width,height}),isValid:o=>!!o&&!o.destroyed,resources:{load(resource,type,cb){pending.push(()=>cb(null,resource==='projectiles/catalog'?{json:data}:type===Frame?new Frame():{addRef(){},decRef(){}}));}}};
  const ex={};vm.runInNewContext(fs.readFileSync(path.join(root,'assets/_script/ProjectileLooks.js'),'utf8')+'\nexports.catalogWaiters=function(){return waiting.length;};',{exports:ex,cc,sp:{Skeleton},console,require(name){if(name==='FantasyEffects')return require('../../assets/_script/FantasyEffects');if(name==='HeroItemLooks')return {item:()=>item,image:()=>defaultIcon,whenReady(){}};if(name==='KinghtFallPlayerMgr')return{KinghtFallPlayerMgr:{getInstance:()=>({getUserData:()=>({getPersonLevel:()=>3})})}};throw Error(name);}});
  const owner={_combatEpoch:1},node=new Node('shot'),parent=new Node('world');node.setParent(parent);const bullet=new Node('original');bullet.setParent(node);const original=bullet.addComponent(Sprite);
  const shot={node,bullet,_shot:{},speed:500,angle:30,state:0};
  return {api:ex,shot,owner,original,cc,Skeleton,pending,flush(){while(pending.length)pending.shift()();}};
}
const visualData=()=>({assets:[{id:'arrow',kind:'sprite',resource:'arrow',sourcePart:'item-arrow',size:44},{id:'fx',kind:'flipbook',resource:'fx',frames:4,columns:2,cell:16,fps:24}],assignments:{'ally:90003':{flight:'arrow',launch:'fx',impact:'fx',size:64}}});

test('per-unit scale sizes flight and its recolored trail while pooling restores native trail styles and geometry',()=>{
 const data=visualData();Object.assign(data.assignments['ally:90003'],{scale:2,trail:'tail',trailColor:'#1234ef'});data.trails=[{id:'tail',resource:'tail',color:'#ffffff',width:3,lifetime:.2,offsetX:-20}];
 const original=JSON.stringify(data.trails),f=visualFixture(data);class Trail extends f.cc.RenderComponent{reset(){}}f.cc.MotionStreak=Trail;
 const native=f.shot.node.addComponent(Trail);native.color='#ff0000';native.stroke=5;f.shot.node.color='#fafafa';
 const launch=()=>{f.api.prepare(f.shot,f.owner,'ally:90003');f.shot._launchProjectileLook();f.flush();};launch();
 const view=f.shot._projectileVisual;assert.equal(view.node.width,128);assert.equal(view.node.height,48);assert.equal(view.trailNode.x,-40);assert.equal(view.trailNode.getComponent(Trail).stroke,6);assert.equal(view.trailNode.getComponent(Trail).color,'#1234ef');
 assert.equal(f.shot.node.x,13);assert.equal(f.shot.node.y,17);assert.equal(f.shot.node.width,7);assert.equal(f.shot.node.height,9);assert.equal(f.shot.speed,500);assert.equal(JSON.stringify(data.trails),original);
 view.reset();assert.equal(native.color,'#ff0000');assert.equal(native.stroke,5);assert.equal(f.shot.node.color,'#fafafa');
 data.assignments['ally:90003'].scale=.5;delete data.assignments['ally:90003'].trailColor;launch();assert.equal(view.node.width,32);assert.equal(view.trailNode.getComponent(Trail).color,'#ffffff');assert.equal(view.trailNode.getComponent(Trail).stroke,1.5);f.owner._projectileLooks.dispose();
});

test('Spine flight scales on its artwork node and inherited native trails accept color without replacing the flight',()=>{
 const data=visualData();data.assets.push({id:'rig',kind:'spine',resource:'rig',width:64,size:48,animation:'fly'});data.assignments['ally:90003']={flight:'rig',scale:3,trailColor:'#b64dff'};
 const f=visualFixture(data);class Trail extends f.cc.RenderComponent{}f.cc.MotionStreak=Trail;const native=f.shot.node.addComponent(Trail);native.color='#ffffff';native.stroke=4;
 f.api.prepare(f.shot,f.owner,'ally:90003');f.shot._launchProjectileLook();f.flush();assert.equal(f.shot._projectileVisual.node.scaleX,2.25);assert.equal(native.color,'#b64dff');assert.equal(native.stroke,12);assert.equal(f.shot.node.scaleX,undefined);f.shot._projectileVisual.reset();assert.equal(native.color,'#ffffff');assert.equal(native.stroke,4);
 data.assignments['ally:90003']={trailColor:'#22aaff'};f.api.prepare(f.shot,f.owner,'ally:90003');f.shot._launchProjectileLook();f.flush();assert.equal(f.shot._projectileVisual.node,null);assert.equal(f.original.enabled,true);assert.equal(native.color,'#22aaff');f.owner._projectileLooks.dispose();assert.equal(native.color,'#ffffff');
});

test('default arrow trails follow their artwork and reset on pool reuse without changing a shot',()=>{
 const data=visualData();data.assets[0].trail='trail:arrow';data.trails=[{id:'trail:arrow',resource:'trail',color:'#b64dff',width:6,lifetime:.18,opacity:205,additive:true,offsetX:-64}];
 const f=visualFixture(data);class Trail extends f.cc.RenderComponent{reset(){this.resets=(this.resets||0)+1;}}f.cc.MotionStreak=Trail;
 const fallback=f.shot.node.addComponent(Trail),launch=()=>{f.api.prepare(f.shot,f.owner,'ally:90003');f.shot._launchProjectileLook();f.flush();};
 launch();let view=f.shot._projectileVisual,streak=view.trailNode.getComponent(Trail);
 assert.equal(fallback.enabled,false);assert.equal(streak.color,'#b64dff');assert.equal(streak.stroke,6);assert.equal(streak.fadeTime,.18);assert.equal(streak.resets,1);assert.equal(view.trailNode.opacity,205);assert.equal(view.trailNode.x,-64);assert.equal(view.trailNode.y,0);assert.equal(f.shot.speed,500);assert.equal(f.shot.node.x,13);assert.equal(f.shot.node.y,17);
 view.reset();assert.equal(fallback.enabled,true);assert.equal(view.trailNode.active,false);
 launch();assert.equal(streak.resets,2);assert.equal(view.trailNode.active,true);
 data.assignments['ally:90003'].trail=false;launch();assert.equal(view.trailNode.active,false);assert.equal(fallback.enabled,false);
 f.owner._projectileLooks.dispose();assert(view.trailNode.destroyed);assert.equal(view.trailTexture,null);assert.equal(fallback.enabled,true);
});

test('an uncustomized starting bow fires the arrow shown by its default gear icon while explicit projectile choices retain precedence',()=>{
 const data=visualData(),f=visualFixture(data,null,{id:'item-arrow'});f.owner.ctrPlay={heroStyle:'skirmisher'};f.api.prepare(f.shot,f.owner,'hero');f.shot._launchProjectileLook();f.flush();assert.equal(f.shot._projectileVisual.clip.descriptor.id,'arrow');assert.equal(f.shot.speed,500);f.owner._projectileLooks.dispose();
 data.assignments.hero={flight:'fx'};const g=visualFixture(data,null,{id:'item-arrow'});g.owner.ctrPlay={heroStyle:'skirmisher'};g.api.prepare(g.shot,g.owner,'hero');g.shot._launchProjectileLook();g.flush();assert.equal(g.shot._projectileVisual.clip.descriptor.id,'fx');g.owner._projectileLooks.dispose();
});

test('Fantasy projectile defaults follow the launched model, snapshot its appearance, and retain explicit overrides',()=>{
 const data=visualData(),f=visualFixture(data),source={spAni:{skeletonData:{skeletonJson:{_fantasy:{effects:{projectile:{flight:'arrow',impact:'fx',size:80}}}}}}};
 f.api.prepare(f.shot,f.owner,'enemy:94009',source);f.shot._launchProjectileLook();source.spAni.skeletonData.skeletonJson._fantasy.effects.projectile.size=20;f.flush();assert.equal(f.shot._projectileVisual.options.size,80);assert.equal(f.original.enabled,false);assert.equal(f.shot.speed,500);f.owner._projectileLooks.dispose();
 data.assignments['enemy:94009']={flight:'fx',size:32};const g=visualFixture(data);g.api.prepare(g.shot,g.owner,'enemy:94009',source);g.shot._launchProjectileLook();g.flush();assert.equal(g.shot._projectileVisual.clip.descriptor.id,'fx');assert.equal(g.shot._projectileVisual.options.size,32);g.owner._projectileLooks.dispose();
});
test('tower overrides hide fallback artwork, preserve motion trails and blast renderers, then restore cleanly',()=>{
 const data=visualData();data.assignments['tower:2:4']={flight:'arrow'};const f=visualFixture(data),shot=f.shot;
 class Trail extends f.cc.RenderComponent{reset(){}}f.cc.MotionStreak=Trail;
 const fallback=new f.cc.Node('cannon fallback');fallback.setParent(shot.node);const graphic=fallback.addComponent(f.cc.Sprite),impact=new f.cc.Node('blast');impact.setParent(shot.node);const blast=impact.addComponent(f.cc.Sprite),trail=new f.cc.Node('trail');trail.setParent(shot.node);const streak=trail.addComponent(Trail);shot._towerBehavior={attackType:'cannon'};shot._towerFlightNode=fallback;shot._towerImpactNode=impact;
 f.api.prepare(shot,f.owner,'tower:2:4');shot._launchProjectileLook();f.flush();assert.equal(graphic.enabled,false);assert.equal(f.original.enabled,false);assert.equal(streak.enabled,true);assert.equal(blast.enabled,true);
 shot._projectileVisual.reset();assert.equal(graphic.enabled,true);assert.equal(f.original.enabled,true);f.owner._projectileLooks.dispose();
});
test('hero uses the actual Arrow part, ignores icon-only edits, and honors explicit overrides',()=>{const f=visualFixture(visualData()),api=f.api,data=visualData();assert.equal(api.select(data,'hero',3,{parts:[{sprite:'item-arrow'}]}).flight,'arrow');assert.equal(api.select(data,'hero',3,{parts:[],icon:{resource:'arrow'}}).flight,undefined);data.assignments.hero={flight:'fx'};assert.equal(api.select(data,'hero',3,{parts:[{sprite:'item-arrow'}]}).flight,'fx');});
test('visual overrides never modify flight, target, root size or damage data and reset original renderers',()=>{const f=visualFixture(visualData()),{shot}=f;const values={speed:shot.speed,angle:shot.angle,x:shot.node.x,y:shot.node.y,width:shot.node.width,height:shot.node.height};f.api.prepare(shot,f.owner,'ally:90003');shot._launchProjectileLook();f.flush();assert.equal(f.original.enabled,false);assert.equal(shot._projectileVisual.node.width,64);shot._projectileVisual.step(.25);assert.deepEqual({speed:shot.speed,angle:shot.angle,x:shot.node.x,y:shot.node.y,width:shot.node.width,height:shot.node.height},values);shot._projectileVisual.impact();assert.equal(shot._projectileVisual.node.active,false);shot._projectileVisual.reset();assert.equal(f.original.enabled,true);f.owner._projectileLooks.dispose();});
test('delayed texture loads cannot apply to a retired/reused shot',()=>{const f=visualFixture(visualData());f.api.prepare(f.shot,f.owner,'ally:90003');f.shot._launchProjectileLook();f.pending.shift()();f.shot._projectileVisual.reset();f.shot._shot=null;f.flush();assert.equal(f.original.enabled,true);assert.equal(f.shot._projectileVisual.node,null);f.owner._projectileLooks.dispose();});
test('missing overrides retain original rendering and scene disposal cancels pending artwork',()=>{const data=visualData();data.assignments={};const f=visualFixture(data);f.api.prepare(f.shot,f.owner,'enemy:90003');f.shot._launchProjectileLook();f.flush();assert.equal(f.original.enabled,true);assert.equal(f.shot._projectileVisual.node,null);f.owner._projectileLooks.dispose();});
test('bounded launch/impact effects expire in game time and cannot cross a battle epoch',()=>{const f=visualFixture(visualData());f.api.prepare(f.shot,f.owner,'ally:90003');f.shot._launchProjectileLook();f.flush();const bank=f.owner._projectileLooks;assert.equal(bank.effects.length,1);f.shot._projectileVisual.impact();assert.equal(bank.effects.length,2);bank.update(.01);assert.equal(bank.effects.length,2);f.owner._combatEpoch++;bank.update(.01);assert.equal(bank.effects.length,0);bank.dispose();});
test('pooled shots reuse their visual node and releasing a shot drops its owner reference',()=>{const f=visualFixture(visualData());f.api.prepare(f.shot,f.owner,'ally:90003');f.shot._launchProjectileLook();f.flush();const view=f.shot._projectileVisual,node=view.node;for(let i=0;i<100;i++){view.reset();f.shot._shot={};f.shot._launchProjectileLook();f.flush();assert.equal(view.node,node);}assert.equal(f.owner._projectileLooks.views.size,1);f.api.release(f.shot);assert.equal(f.owner._projectileLooks.views.size,0);assert(node.destroyed);f.owner._projectileLooks.dispose();});

test('pooled projectile effects keep a single renderer type on each node across reuse', () => {
  const f = visualFixture(visualData());
  const bank = new f.api.Bank(f.owner);
  const spine = { id: 'spine-fx', kind: 'spine', resource: 'spine-fx', animation: 'hit' };
  const sprite = { id: 'sprite-fx', kind: 'sprite', resource: 'arrow' };
  function effect(descriptor) {
    bank.effect(descriptor, f.shot.node.parent, { x: 0, y: 0 }, 0, { size: 64 }, () => true);
    f.flush();
    return bank.effects.at(-1).node;
  }

  const spineNode = effect(spine);
  bank.update(1);
  const spriteNode = effect(sprite);
  assert.notEqual(spriteNode, spineNode, 'Creator shares one native assembler on a node');
  assert.equal(spriteNode.getComponent(f.Skeleton), undefined);
  assert.equal(spineNode.getComponent(f.cc.Sprite), undefined);

  bank.update(1);
  assert.equal(effect(spine), spineNode);
  bank.update(1);
  assert.equal(effect(sprite), spriteNode);
  bank.update(1);
  spriteNode.destroy();
  const replacement = effect(sprite);
  assert.notEqual(replacement, spriteNode);
  assert(!replacement.destroyed);
  bank.dispose();
  assert(spineNode.destroyed);
  assert(replacement.destroyed);
});

test('additive clip blending resets when flight nodes and effect pools return to normal artwork',()=>{
 const data=visualData(),f=visualFixture(data),factors=f.cc.macro={SRC_ALPHA:770,ONE:1,ONE_MINUS_SRC_ALPHA:771};data.assets[1].additive=true;
 data.assignments['ally:90003']={flight:'fx'};f.api.prepare(f.shot,f.owner,'ally:90003');f.shot._launchProjectileLook();f.flush();
 const view=f.shot._projectileVisual,node=view.node;assert.equal(view.renderer.srcBlendFactor,factors.SRC_ALPHA);assert.equal(view.renderer.dstBlendFactor,factors.ONE);
 data.assignments['ally:90003']={flight:'arrow'};f.shot._launchProjectileLook();f.flush();assert.equal(view.node,node);assert.equal(view.renderer.dstBlendFactor,factors.ONE_MINUS_SRC_ALPHA);
 const bank=f.owner._projectileLooks,effect=descriptor=>{bank.effect(descriptor,f.shot.node.parent,{x:0,y:0},0,{size:64},()=>true);f.flush();return bank.effects.at(-1);};
 const additive=effect(data.assets[1]);assert.equal(additive.renderer.dstBlendFactor,factors.ONE);bank.update(1);
 const normal=effect(data.assets[0]);assert.equal(normal.node,additive.node);assert.equal(normal.renderer.srcBlendFactor,factors.SRC_ALPHA);assert.equal(normal.renderer.dstBlendFactor,factors.ONE_MINUS_SRC_ALPHA);bank.dispose();
});

test('retired projectile views cancel global catalog waiters while one shared catalog request remains in flight',()=>{
 const f=visualFixture(visualData());f.api.prepare(f.shot,f.owner,'ally:90003');
 for(let i=0;i<200;i++){f.shot._shot={};f.shot._launchProjectileLook();f.shot._projectileVisual.reset();}
 assert.equal(f.pending.length,1);assert.equal(f.api.catalogWaiters(),0);f.owner._projectileLooks.dispose();f.flush();assert.equal(f.original.enabled,true);
});

test('retired pooled views unsubscribe pending flight and launch asset callbacks without duplicating shared loads',()=>{
 const data=visualData(),f=visualFixture(data);f.api.prime(data);f.api.prepare(f.shot,f.owner,'ally:90003');
 for(let i=0;i<200;i++){f.shot._shot={};f.shot._launchProjectileLook();f.shot._projectileVisual.reset();}
 const bank=f.owner._projectileLooks;assert.equal(f.pending.length,2);assert.equal(bank.cache.arrow.callbacks.length,0);assert.equal(bank.cache.fx.callbacks.length,0);
 bank.dispose();f.flush();assert.equal(f.original.enabled,true);assert.equal(bank.effects.length,0);
});

test('impact effects retain their independent load after a pooled view cancels obsolete launch and flight artwork',()=>{
 const data=visualData(),f=visualFixture(data);f.api.prime(data);f.api.prepare(f.shot,f.owner,'ally:90003');f.shot._launchProjectileLook();
 const bank=f.owner._projectileLooks,view=f.shot._projectileVisual;view.impact();view.reset();f.shot._shot=null;
 assert.equal(f.pending.length,2);assert.equal(bank.cache.arrow.callbacks.length,0);assert.equal(bank.cache.fx.callbacks.length,1);
 f.flush();assert.equal(bank.effects.length,1);assert.equal(bank.effects[0].clip.descriptor.id,'fx');assert.equal(view.node,null);assert.equal(f.original.enabled,true);bank.dispose();
});

test('disposing a projectile bank drops direct pending subscribers and ignores their late asset completion',()=>{
 const data=visualData(),f=visualFixture(data),bank=new f.api.Bank(f.owner);let calls=0;bank.get(data.assets[0],()=>calls++);
 const cached=bank.cache.arrow;assert.equal(cached.callbacks.length,1);bank.dispose();assert.equal(cached.callbacks.length,0);f.flush();assert.equal(calls,0);
 bank.get(data.assets[0],clip=>{assert.equal(clip,null);calls++;});assert.equal(calls,1);assert.equal(f.pending.length,0);
});
test('a renderer binding failure retains source art and does not retry the same broken asset every shot',()=>{const data=visualData();data.assignments['ally:90003']={flight:'arrow'};const f=visualFixture(data),add=f.cc.Node.prototype.addComponent;let failures=0;f.cc.Node.prototype.addComponent=function(Type){if(this.name==='Projectile artwork'){failures++;throw Error('simulated renderer failure');}return add.call(this,Type);};f.api.prepare(f.shot,f.owner,'ally:90003');f.shot._launchProjectileLook();assert.doesNotThrow(()=>f.flush());assert.equal(f.original.enabled,true);f.shot._launchProjectileLook();f.flush();assert.equal(failures,1);assert.equal(f.shot.speed,500);f.owner._projectileLooks.dispose();});
