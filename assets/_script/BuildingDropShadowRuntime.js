"use strict";
var FX=require("BuildingDropShadow"),Transition=require("BuildingShadowTransition"),entries=[],bytes=0,LIMIT=24*1024*1024;
var presetKeys=Object.keys(FX.defaults||{}).filter(function(key){return key!=="projection";}),presets=new WeakMap();
function runtimeSettings(category,row,overrides){
 if(!FX.texturePreset){
  var current=FX.resolve(category,row,overrides);
  return current&&current.active?{settings:current.settings,key:JSON.stringify(current.settings)}:null;
 }
 var preset=FX.texturePreset(category,row,overrides);
 if(!preset)return null;
 var object=typeof preset==="object",saved=object&&presets.get(preset),same=!!saved;
 for(var i=0;same&&i<presetKeys.length;i++)same=saved.values[i]===preset[presetKeys[i]];
 if(same)return saved;
 var settings=FX.settings(preset),result={settings:settings,key:JSON.stringify(settings)};
 if(object){
  result.values=presetKeys.map(function(key){return preset[key];});
  presets.set(preset,result);
 }
 return result;
}
function valid(n){return !!n&&(!cc.isValid||cc.isValid(n,true));}
function releaseEntry(entry){if(entry&&entry.refs>0)entry.refs--;trim();}
function dispose(owner,handoff){if(!handoff)Transition.cancel(owner);var state=owner._buildingDropShadowRuntime;if(!state)return;delete owner._buildingDropShadowRuntime;cc.director.off(cc.Director.EVENT_BEFORE_DRAW,state.sync);if(valid(state.sprite))state.sprite.spriteFrame=null;if(valid(state.node))state.node.destroy();releaseEntry(state.entry);}
function trim(){for(var i=0;bytes>LIMIT&&i<entries.length;){var e=entries[i];if(e.refs){i++;continue;}entries.splice(i,1);bytes-=e.bytes;e.frame.destroy();e.texture.destroy();}}
function hide(owner){Transition.cancel(owner);var s=owner._buildingDropShadowRuntime;if(s){s.hidden=true;s.node.active=false;s._shadowAlpha=0;}}
function parentFor(owner,game,row){return require("BuildingShadow").aboveGround(row,owner.buildCfg&&owner.buildCfg.enumValue)&&owner.ndAniDown&&valid(owner.ndAniDown.node)?owner.ndAniDown.node:game&&(game.ndDown||game.ndMain);}
function excluded(owner,node){for(var n=node;n;n=n.parent)if(n===owner.ndVideoSoldier||n._structureShadowExcluded)return true;return false;}
function isWall(owner){return !!(owner.buildCfg&&owner.buildCfg.enumValue===6||owner.buildInfo&&owner.buildInfo.cfg&&owner.buildInfo.cfg.ID===6||[owner.ndAniMain].concat(owner.ndAniOther||[]).some(function(r){var j=r&&r.skeletonData&&r.skeletonData.skeletonJson;return j&&(j.wallKit||j.wallGate);}));}
function sources(owner){
 var list=[owner.ndAniMain].concat(isWall(owner)?[owner.ndAniDown]:[],owner.ndAniOther||[]),a=owner._buildingAppearance;if(a)list.push(a.sprite);
 // Cannon/Sniper mounts aim and recoil independently. Their fixed tower base
 // alone casts the shared sun shadow, including during stage preparation.
 return list.filter(function(r,i){return r&&(!a||r!==a.weaponSprite)&&list.indexOf(r)===i&&valid(r)&&valid(r.node)&&!excluded(owner,r.node)&&r.enabled!==false&&r.node.activeInHierarchy!==false&&(r.spriteFrame||r.skeletonData);});
}
function ready(owner,list){
 if(owner._buildingAppearance&&(owner._buildingAppearance.loading||owner._buildingAppearance.placement))return false;
 return list.length&&list.every(function(r){if(!r.getCurrent)return true;var track=r.getCurrent(0),a=track&&(track.animation||track.getAnimation&&track.getAnimation()),name=a&&(a.name||a.getName&&a.getName());if(!name||!/create|upgrade|^open|^shut|^Fade_in/.test(name))return true;var duration=a.duration||a.getDuration&&a.getDuration()||0,time=track.trackTime;if(time===undefined&&track.getTrackTime)time=track.getTrackTime();return typeof time==="number"&&time>=duration;});
}
function captureLayers(view,object,list,source,read){
 var Ground=require("WallShadowGround"),pairs=view.nativeCapture?list.map(function(r){return{source:r,visual:r,node:r.node};}):object.visuals||[],leaves=[],ranges=[],active=pairs.map(function(pair){return pair.node.active;});
 pairs.forEach(function(pair){
  var target=pair.visual,json=pair.source.skeletonData&&pair.source.skeletonData.skeletonJson;
  if(!target.setSlotsRange||!target.findSlot||target.isAnimationCached&&target.isAnimationCached())return;
  Ground.casterSlots(json).forEach(function(entry){var slot=target.findSlot(entry.name),attachment=slot&&slot.getAttachment(),deform=slot&&(slot.getDeform?slot.getDeform():slot.deform);if(!attachment||deform&&deform.length)return;leaves.push({pair:pair,slot:slot,index:entry.index,contacts:entry.post?source.contacts.filter(function(c){return c.slot===entry.name;}):[],attachment:attachment,time:slot.getAttachmentTime?slot.getAttachmentTime():slot.attachmentTime});});
 });
 if(!leaves.length)return;
 pairs.forEach(function(pair){ranges.push({target:pair.visual,start:pair.visual._startSlotIndex===undefined?-1:pair.visual._startSlotIndex,end:pair.visual._endSlotIndex===undefined?-1:pair.visual._endSlotIndex});});
 function mark(target){if(target.markForRender)target.markForRender(true);}
 function render(selected){
  if(view.nativeCapture)view.renderNative(selected.map(function(pair){return pair.source;}),object.center,object.size.height,object.texture);
  else{pairs.forEach(function(pair,i){pair.node.active=active[i]&&selected.indexOf(pair)>=0;});view.capture.active=true;try{view.camera.render(object.capture);}finally{view.capture.active=false;}}
  return read();
 }
 try{
  // Web captures edit only detached pose copies. Native captures temporarily
  // detach generated regions, restoring their exact attachments/time
  // before this call returns. No gameplay rig, asset or saved data is replaced.
  leaves.forEach(function(leaf){leaf.slot.setAttachment(null);mark(leaf.pair.visual);});
  var layers=[Object.assign({},source,{alpha:render(pairs)})];
  leaves.forEach(function(leaf){
   var target=leaf.pair.visual,range=ranges.find(function(r){return r.target===target;});
   leaf.slot.setAttachment(leaf.attachment);target.setSlotsRange(leaf.index,leaf.index);mark(target);
   layers.push(Object.assign({},source,{alpha:render([leaf.pair]),contacts:leaf.contacts,groundedColumns:true}));
   leaf.slot.setAttachment(null);target.setSlotsRange(range.start,range.end);mark(target);
  });
  return layers;
 }finally{
  leaves.forEach(function(leaf){leaf.slot.setAttachment(leaf.attachment);if(leaf.slot.setAttachmentTime)leaf.slot.setAttachmentTime(leaf.time);else leaf.slot.attachmentTime=leaf.time;mark(leaf.pair.visual);});
  ranges.forEach(function(range){if(range.target.setSlotsRange)range.target.setSlotsRange(range.start,range.end);});
  if(!view.nativeCapture)pairs.forEach(function(pair,i){pair.node.active=active[i];});
 }
}
function capture(owner,game,list,quality){
 if(!cc.Camera||!cc.RenderTexture||!game||!valid(game.ndMain))return null;
 var Depth=require("KinghtFallDepthView"),view=Object.create(Depth.DepthView.prototype),box=list.reduce(function(b,r){return Depth.union(b,Depth.bounds(r,game.ndMain));},null);if(!box)return null;
 view.main=game.ndMain;view.captureMaxEdge=quality&&quality.edge;view.captureDensity=quality&&quality.density;view.nativeCapture=!!(cc.sys&&cc.sys.isNative);view.capture=new cc.Node("ShadowCapture");view.capture.parent=cc.director.getScene();view.capture.active=false;view.cameraNode=new cc.Node("ShadowCamera");view.cameraNode.parent=cc.director.getScene();view.camera=view.cameraNode.addComponent(cc.Camera);
 view._singleUseCapture=true;
 var camera=view.camera;camera.enabled=false;camera.alignWithScreen=false;camera.ortho=true;camera.nearClip=-1000;camera.farClip=1000;camera.backgroundColor=cc.color(0,0,0,0);camera.clearFlags=cc.Camera.ClearFlags.COLOR|cc.Camera.ClearFlags.DEPTH|cc.Camera.ClearFlags.STENCIL;
 var object={sources:list},hidden=[];
 // Native camera.render(node) includes its descendants. Offer units and pads
 // can be children of the very node carrying the building's Spine component.
 [owner.ndVideoSoldier,owner._buildingDropShadowRuntime&&owner._buildingDropShadowRuntime.node,owner._buildingManualLights&&owner._buildingManualLights._buildingLighting&&owner._buildingManualLights._buildingLighting.node].concat(owner.ndLockList||[],Transition.nodes(owner)).forEach(function(node){if(valid(node)&&node.active){hidden.push(node);node.active=false;}});
 try{
  view.snapshot(object,box);if(!object.texture)return null;var rgba=object.texture.readPixels(),w=object.texture.width,h=object.texture.height;if(!rgba)return null;
  function read(pixels){var data=pixels||object.texture.readPixels();if(!data)throw Error("Could not read a building shadow layer");var alpha=new Uint8Array(w*h);for(var y=0;y<h;y++)for(var x=0;x<w;x++)alpha[y*w+x]=data[((h-1-y)*w+x)*4+3];return alpha;}
  var alpha=read(rgba);
  var origin=game.ndMain.convertToNodeSpaceAR(owner.node.convertToWorldSpaceAR(cc.v2(0,0)));
  var contacts=[];if(isWall(owner)){var Ground=require("WallShadowGround");list.forEach(function(r){var json=r.skeletonData&&r.skeletonData.skeletonJson;if(!json||!json.wallKit)return;function p(x,y){var v=game.ndMain.convertToNodeSpaceAR(r.node.convertToWorldSpaceAR(cc.v2(x,y)));return{x:v.x-origin.x,y:v.y-origin.y};}var a=p(0,0),b=p(1,0),c=p(0,1),track=r.getCurrent&&r.getCurrent(0),clip=track&&(track.animation||track.getAnimation&&track.getAnimation()),name=clip&&(clip.name||clip.getName&&clip.getName())||"idle";contacts=contacts.concat(Ground.contacts(json,owner.buildInfo&&owner.buildInfo.cfg&&owner.buildInfo.cfg.Skin,[b.x-a.x,b.y-a.y,c.x-a.x,c.y-a.y,a.x,a.y],name));});}
  var source={alpha:alpha,pixelWidth:w,pixelHeight:h,x:object.center.x-object.size.width/2-origin.x,y:object.center.y-object.size.height/2-origin.y,width:object.size.width,height:object.size.height,groundedColumns:isWall(owner),contacts:contacts};
  if(source.groundedColumns)source.layers=captureLayers(view,object,list,source,read);
  return source;
 }finally{hidden.forEach(function(node){if(valid(node))node.active=true;});camera.targetTexture=null;(object.visuals||[]).forEach(function(pair){if(valid(pair.visual)){if(pair.visual.skeletonData)pair.visual.skeletonData=null;if(pair.visual.spriteFrame)pair.visual.spriteFrame=null;}});if(object.frame)object.frame.destroy();if(object.texture)object.texture.destroy();if(valid(view.capture))view.capture.destroy();if(valid(view.cameraNode))view.cameraNode.destroy();}
}
function geometry(owner){var r=owner.buildInfo.cfg,main=owner.ndAniMain,json=main&&main.skeletonData&&main.skeletonData.skeletonJson;return JSON.stringify([owner.ID,r.index,r.Skin,r.Appearance,r.PartScale,owner.node.scaleX,owner.node.scaleY,owner.wallFacing,owner.wallRotation,owner.wallOpening,!!owner.isOpen,json&&json.wallKit&&json.wallKit.layout]);}
function obtain(key,source,settings,quality){
 var entry=entries.find(function(e){return e.key===key;});if(entry){entry.refs++;entries.splice(entries.indexOf(entry),1);entries.push(entry);return entry;}
 var image=FX.raster(source,settings,quality),texture=new cc.Texture2D();texture.initWithData(image.pixels,cc.Texture2D.PixelFormat.RGBA8888,image.pixelWidth,image.pixelHeight);texture.packable=false;texture.setFilters(cc.Texture2D.Filter.LINEAR,cc.Texture2D.Filter.LINEAR);
 entry={key:key,texture:texture,frame:new cc.SpriteFrame(texture),image:image,bytes:image.pixels.length,refs:1};delete image.pixels;entries.push(entry);bytes+=entry.bytes;trim();return entry;
}
function apply(owner,game,data){
 var row=owner.buildInfo&&owner.buildInfo.cfg,category=data&&data.BuildEnum&&data.BuildEnum[row&&row.ID||owner.buildCfg&&owner.buildCfg.enumValue],effective=row&&category&&FX.resolve(category,row,data&&data.GameTools),old=owner._buildingDropShadowRuntime;
 if(!effective||!effective.active){dispose(owner,true);if(effective&&effective.mode==='none'){Transition.cancel(owner);require("BuildingShadowRuntime").dispose(owner);}else require("BuildingShadowRuntime").apply(owner,game);return;}
 require("BuildingShadowRuntime").dispose(owner,true);
 if(old){old.hidden=false;old.data=data;return;}
 var parent=parentFor(owner,game,row);if(!valid(parent))return;
 var node=new cc.Node("BuildingTextureShadow");node.parent=parent;node.group=owner.node.group;node._depthGroundVisual=true;node.active=false;
 var child=new cc.Node("DropShadowTexture");child.parent=node;child.group=node.group;child.setAnchorPoint(0,0);var sprite=child.addComponent(cc.Sprite);sprite.sizeMode=cc.Sprite.SizeMode.CUSTOM;sprite.srcBlendFactor=cc.macro.BlendFactor.ONE;
 var state=owner._buildingDropShadowRuntime={node:node,child:child,sprite:sprite,data:data,hidden:false,wait:2,releaseEntry:releaseEntry};
 state.sync=function(){
  if(!valid(owner.node)||!valid(node)){dispose(owner);return;}
  var row=owner.buildInfo&&owner.buildInfo.cfg,category=state.data&&state.data.BuildEnum&&state.data.BuildEnum[row&&row.ID||owner.buildCfg&&owner.buildCfg.enumValue],current=row&&category&&runtimeSettings(category,row,state.data.GameTools);
  if(!current){apply(owner,game,state.data);return;}
  var nextParent=parentFor(owner,game,row);if(!valid(nextParent)){node.active=false;return;}if(node.parent!==nextParent)node.parent=nextParent;parent=nextParent;
  if(state.hidden||owner.enabled===false||owner.node.activeInHierarchy===false||!owner.index||owner.isDestroyed){Transition.cancel(owner);node.active=false;state._shadowAlpha=0;return;}
  if(owner._unitTestBreach){node.active=false;return;}
  var phase=Transition.phase(owner);if(!phase.ready){Transition.hold(owner,state);return;}
  var prepared=game._stageAssets&&game._stageAssets.shadows&&game._stageAssets.shadows.get(owner,row,current.settings);
  var next=prepared?null:geometry(owner)+':ground',key=prepared?prepared.key:next+current.key,list;
  if(state.key!==key){
   var entry=prepared||entries.find(function(e){return e.key===key;});
   if(entry){entry.refs++;}
   else{if(state.wait>0){state.wait--;Transition.hold(owner,state);return;}list=sources(owner);if(!ready(owner,list)){Transition.hold(owner,state);return;}if(state.failedKey===key)return;try{if(state.geometry!==next||!state.source){state.source=capture(owner,game,list);if(!state.source)return;state.geometry=next;}entry=obtain(key,state.source,current.settings);}catch(error){state.failedKey=key;Transition.hold(owner,state);if(cc.warn)cc.warn("Building shadow unavailable",error.message||error);return;}}
   // Detach the old frame while it is still live: cache eviction destroys its
   // texture, and Creator's Sprite setter first removes the old load listener.
   var prior=state.entry;sprite.spriteFrame=entry.frame;state.entry=entry;state.key=key;
   child.setPosition(entry.image.x,entry.image.y);child.setContentSize(entry.image.width,entry.image.height);
   if(prior){prior.refs--;trim();}
  }
  if(!state.entry){Transition.hold(owner,state);return;}
  Transition.placeGround(state,owner.node,parent,game.ndMain);
  Transition.render(owner,state,phase,true);
 };
 cc.director.on(cc.Director.EVENT_BEFORE_DRAW,state.sync);
 state.sync();
}
exports.apply=apply;exports.dispose=dispose;exports.hide=hide;exports.capture=capture;exports.sources=sources;exports.prepareEntry=obtain;exports.releaseEntry=releaseEntry;exports.stats=function(){return{entries:entries.length,bytes:bytes,active:entries.filter(function(e){return e.refs>0;}).length};};
