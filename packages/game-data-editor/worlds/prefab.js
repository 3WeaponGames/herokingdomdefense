'use strict';
const Model=require('./model'),Legacy=require('./legacy'),GateSource=require('./gate-facing'),Purchase=require('./purchase-field'),BuildingLayers=require('./building-layers');
const Paint=require('./paint'),ShadowPolicy=require('../../../assets/_script/MapObjectShadowPolicy');
const TaskPosition=require('../../../assets/_script/StageTaskPosition'),SilverOfferSchedule=require('../../../assets/_script/SilverOfferSchedule');
const clone=Model.clone,ref=id=>({__id__:id});
function node(name,parent,x,y,width,height){return {__type__:'cc.Node',_name:String(name).replace(/\//g,'-'),_parent:parent===null?null:ref(parent),_children:[],_components:[],_active:true,_color:{__type__:'cc.Color',r:255,g:255,b:255,a:255},_contentSize:{__type__:'cc.Size',width:width||0,height:height||0},_anchorPoint:{__type__:'cc.Vec2',x:.5,y:.5},_trs:{__type__:'TypedArray',ctor:'Float64Array',array:[x||0,y||0,0,0,0,0,1,1,1,1]},_eulerAngles:{__type__:'cc.Vec3',x:0,y:0,z:0},_groupIndex:1,groupIndex:1};}
function append(data,name,parent,x,y,w,h){const id=data.length;data.push(node(name,parent,x,y,w,h));if(parent!==null)data[parent]._children.push(ref(id));return id;}
function component(data,id,value){const index=data.length;data.push(Object.assign({},value,{node:ref(id)}));data[id]._components.push(ref(index));return index;}
function skeleton(name,map){const data=[{__type__:'cc.Prefab',_name:name,data:ref(1)}];append(data,name,null,0,0,map.playable.width,map.playable.height);for(const name of ['ndBg','ndDown','ndPath','ndTrack','ndMain','ndUI'])append(data,name,1,0,0,name==='ndBg'?map.size.width:0,name==='ndBg'?map.size.height:0);return data;}
function collect(source,roots){const ids=new Set();function visit(id){if(ids.has(id)||!source[id])return;ids.add(id);for(const r of source[id]._components||[])visit(r.__id__);if(source[id]._prefab)visit(source[id]._prefab.__id__);for(const r of source[id]._children||[])visit(r.__id__);}roots.forEach(visit);return Array.from(ids).sort((a,b)=>a-b);}
function copyFamily(target,source,roots,rootParents,delta,scale,angle,flipX,flipY){
 const ids=collect(source,roots), mapping={};
 ids.forEach((old,i)=>mapping[old]=target.length+i);
 function remap(value){
  if(!value||typeof value!=='object')return value;
  if(Object.prototype.hasOwnProperty.call(value,'__id__'))return mapping[value.__id__]===undefined?null:ref(mapping[value.__id__]);
  if(Array.isArray(value))return value.map(remap);
  const result={};
  Object.keys(value).forEach(k=>result[k]=remap(value[k]));
  return result;
 }
 for(const old of ids){
  const value=remap(source[old]);
  if(value&&value.__type__==='cc.Node')value._prefab=null;
  target.push(value);
 }
 const info=require('../lib/map-assets').model(source);
 const origin=delta.origin||{x:0,y:0},transform={x:delta.x,y:delta.y,scale:scale||1,angle:angle||0};
 const scaleX=flipX?-1:1,scaleY=flipY?-1:1,handedness=scaleX*scaleY;
 for(const old of roots){
  const id=mapping[old],n=target[id],parent=rootParents[old];
  n._parent=ref(parent);
  target[parent]._children.push(ref(id));
  n._prefab=null;
  const {position:p,world:oldMatrix}=info.byId[old];
  const pos=Model.toWorld(transform,{x:scaleX*(p.x-origin.x),y:scaleY*(p.y-origin.y)});
  const oldScale=Math.hypot(oldMatrix[0],oldMatrix[1]);
  const oldAngle=Math.atan2(oldMatrix[1],oldMatrix[0])*180/Math.PI;
  const determinant=oldMatrix[0]*oldMatrix[3]-oldMatrix[1]*oldMatrix[2];
  // Keep the decomposed X scale positive and put the reflection into the rotation and Y scale.
  const degrees=(flipX?180:0)+handedness*oldAngle+transform.angle;
  const half=degrees*Math.PI/360;
  n._trs=node('',null,pos.x,pos.y)._trs;
  n._trs.array[7]=oldScale*transform.scale;
  n._trs.array[8]=determinant/oldScale*transform.scale*handedness;
  n._trs.array[5]=Math.sin(half);
  n._trs.array[6]=Math.cos(half);
  n._eulerAngles={__type__:'cc.Vec3',x:0,y:0,z:degrees};
 }
 return mapping;
}
function textureNode(data,parent,name,frame,x,y,width,height,anchor,color){const id=append(data,name,parent,x,y,width,height);data[id]._anchorPoint=Object.assign({__type__:'cc.Vec2'},anchor||{x:.5,y:.5});if(color)data[id]._color=Object.assign({__type__:'cc.Color'},color);component(data,id,{__type__:'cc.Sprite',_materials:[{__uuid__:'eca5d2f2-8ef6-41c2-bbe6-f9c79d09c432'}],_spriteFrame:{__uuid__:frame},_sizeMode:0,_type:0});return id;}
function objectDepth(root,data,id,front,order,groundOnly,orderedGround){const type=Legacy.script(root,'MapTerrainLayer'),existing=(data[id]._components||[]).map(r=>data[r.__id__]).filter(c=>c&&c.__type__===type);if(existing.length)existing.forEach(c=>{c.frontOfBuildings=front;c.objectLayerOrder=order;if(groundOnly!==undefined)c.groundOnly=groundOnly;if(orderedGround!==undefined)c.orderedGround=orderedGround;});else component(data,id,{__type__:type,ground:null,artwork:null,frontOfBuildings:front,objectLayerOrder:order,...(groundOnly===undefined?{}:{groundOnly}),...(orderedGround?{orderedGround}:{})});}
function addEnvironment(root,data,map,bake){const info=require('../lib/map-assets').model(data),layers=info.roots,globalBlockers=Model.hasGlobalBlockers(map);
 // Editable foundation sprites are included in the baked ground.
 for(const tile of bake.ground||[])textureNode(data,layers.ndBg,tile.name,tile.frameUuid,tile.x,tile.y,tile.width,tile.height);
 for(const {layer,o:object,index,flat,floor,ground:inFloor,attachedBlockers} of Paint.objectOrder(map)){
   const orderedGround=flat&&!floor;
   const frontOfBuildings=!flat&&object.buildingOverlap==='front';
   const p=Model.toWorld(layer.transform,object),scale=layer.transform.scale*object.scale,angle=layer.transform.angle+object.angle;
   if(object.legacy){const parents={},setDepth=object.animationPreset||layer.renderDepth!==undefined||object.renderDepth!==undefined;object.legacy.roots.forEach(id=>parents[id]=object.animationPreset&&floor?layers.ndDown:layers.ndMain);const mapping=copyFamily(data,object.legacy.sourceId?(map.legacySources||{})[object.legacy.sourceId]:map.legacyData,object.legacy.roots,parents,{x:p.x,y:p.y,origin:object.legacy.origin},scale,angle,!!object.flipX,!!object.flipY);for(const sourceId of object.legacy.roots)objectDepth(root,data,mapping[sourceId],frontOfBuildings,index,setDepth?flat:undefined,setDepth?orderedGround:undefined);objectShadow(root,data,map,layer,object,object.legacy.roots.map(id=>mapping[id]),object.legacy.roots.map(id=>mapping[id]),layers,false);if(globalBlockers||object.ignoreLegacyColliders)for(const id of Object.values(mapping)){const n=data[id];if(n&&n.__type__==='cc.Node')n._components=(n._components||[]).filter(r=>!/^cc\.(Physics|RigidBody)/.test(data[r.__id__].__type__));}continue;}
   if(inFloor)continue;
   const coverage=orderedGround&&bake.groundCoverage&&bake.groundCoverage[object.id];
   const owner=append(data,object.name,floor?layers.ndDown:layers.ndMain,p.x,p.y);const trs=data[owner]._trs.array;trs[7]=scale*(object.flipX?-1:1);trs[8]=scale*(object.flipY?-1:1);trs[5]=Math.sin(angle*Math.PI/360);trs[6]=Math.cos(angle*Math.PI/360);data[owner]._eulerAngles.z=angle;if(!flat||attachedBlockers)component(data,owner,{__type__:Legacy.script(root,'KinghtFallBuildObstacle'),ndMove:[]});if(object.opacity!==undefined)data[owner]._opacity=Math.round(object.opacity*255);if(attachedBlockers){component(data,owner,{__type__:'cc.RigidBody',_type:0});for(const shape of object.polygons)component(data,owner,{__type__:'cc.PhysicsPolygonCollider',points:shape.map(p=>Object.assign({__type__:'cc.Vec2'},p))});}const ground=append(data,'Ground',owner,object.ground&&object.ground.x||0,object.ground&&object.ground.y||0),art=append(data,'Artwork',owner,0,0);component(data,owner,{__type__:Legacy.script(root,'MapTerrainLayer'),...(coverage?{groundCoverage:JSON.stringify(coverage)}:{}),ground:ref(ground),artwork:ref(art),frontOfBuildings,objectLayerOrder:index,...(flat?{groundOnly:true}:{}),...(orderedGround?{orderedGround:true}:{})});objectShadow(root,data,map,layer,object,[owner],[art],layers,floor);
   const asset=bake.assets[Paint.assetKey(object)];if(!asset)throw Error('Missing baked asset '+object.assetId);for(const frame of asset.frames)textureNode(data,art,frame.name,frame.frameUuid,frame.x,frame.y,frame.worldWidth===undefined?frame.width:frame.worldWidth,frame.worldHeight===undefined?frame.height:frame.worldHeight,{x:0,y:0});
 }
 const blockerOwners=new Map();for(const shape of Model.blockerFixtures(map)){let id=blockerOwners.get(shape.layerId);if(id===undefined){id=append(data,'Blocker '+shape.layerId,layers.ndMain,0,0);blockerOwners.set(shape.layerId,id);component(data,id,{__type__:Legacy.script(root,'KinghtFallBuildObstacle'),ndMove:[]});component(data,id,{__type__:'cc.RigidBody',_type:0});}component(data,id,{__type__:'cc.PhysicsPolygonCollider',points:shape.points.map(p=>Object.assign({__type__:'cc.Vec2'},p))});}
 return data;
}
function compose(root,map,stage,bake,sources){
 for(const graph of stage.graphs){
  const issues=Model.graphIdentifierIssues(graph);
  if(issues.length)throw Error(issues.map(issue=>Model.stageIssue(stage,Model.pathIssue(graph,issue))).join('\n'));
 }
 const data=skeleton('Stage '+stage.id,map),info=require('../lib/map-assets').model(data),layers=info.roots;addEnvironment(root,data,map,bake);const active=stage.buildings.filter(b=>b.enabled!==false).concat(stage.specials.filter(s=>s.enabled!==false));let purchaseConfig=null;try{purchaseConfig=Legacy.read(root,Legacy.configFile('A'));}catch(error){if(error.code!=='ENOENT')throw error;}for(const authoredBuilding of active){const rawSource=sources[authoredBuilding.template.prefab],b=Purchase.withDefaults(authoredBuilding,purchaseConfig,1,rawSource);if(!rawSource)throw Error('Missing building source '+b.template.prefab);const source=Purchase.project(GateSource.project(rawSource,b,root),b),oldInfo=require('../lib/map-assets').model(source),old=oldInfo.byId[b.template.node],parents={};b.template.roots.forEach(id=>{const sourceParent=oldInfo.byId[oldInfo.byId[id].parent];parents[id]=layers[sourceParent&&sourceParent.name]||layers.ndMain;});const mapping=copyFamily(data,source,b.template.roots,parents,{x:b.x,y:b.y,origin:old.position},b.scale,b.angle,!b.special&&b.flipX===true);GateSource.finishExport(source,b,data,mapping);Purchase.finishExport(source,b,data,mapping);const owner=data[mapping[b.template.node]];owner._name=String(b.name).replace(/\//g,'-');for(const r of owner._components||[]){const c=data[r.__id__];
 if(c&&b.kind===0&&b.silverSchedule!==undefined&&c.__type__===Legacy.script(root,'KinghtFallCommerce'))SilverOfferSchedule.apply(c,b.silverSchedule);
 if(c&&Number.isInteger(c.ID)){c.ID=b.id;if(!b.special&&stage.buildings.includes(authoredBuilding)){c.renderAfter=b.renderAfter||'top';c.renderLayerOrder=BuildingLayers.rank(map,b.renderAfter);}}}}
 const barracks=new Map(active.filter(b=>b.kind===3&&!b.special).map(b=>[b.id,b]));
 for(const c of data)if(c&&c.ndBotnNodeList&&barracks.has(c.ID)){const b=barracks.get(c.ID);if(Object.prototype.hasOwnProperty.call(b,'spawnPosition')){if(!require('../../../assets/_script/BuildingSpawnPositions').point(b.spawnPosition))throw Error('Choose a valid initial squad destination.');c.squadSpawnPosition=Object.assign({},clone(b.spawnPosition),{__type__:'cc.Vec2'});}else c.squadSpawnPosition=null;}
 append(data,'ndStar',layers.ndPath,stage.hero.x,stage.hero.y);for(const spawn of stage.spawns.filter(s=>s.enabled!==false))append(data,'ndEnemy'+spawn.id,layers.ndPath,spawn.x,spawn.y);
 if(TaskPosition.valid(stage.tasksPosition))append(data,TaskPosition.marker,layers.ndPath,stage.tasksPosition.x,stage.tasksPosition.y);
 // Chokepoints belong to the authoring document. The game walks the route geometry at spawn time.
 const routes=stage.graphs.map(({chokepoint,...route})=>route);
 const holder=append(data,'Authored routes',layers.ndPath,0,0),metadata={__type__:Legacy.script(root,'AuthoredStagePaths'),graphs:JSON.stringify(routes),spawns:JSON.stringify(stage.spawns)},disabled=stage.buildings.filter(b=>b.enabled===false);
 // Keep unavailable authoring records recoverable without materializing their
 // artwork, actors, colliders or hall unlocks in the runtime prefab.
 if(disabled.length)metadata.disabledBuildings=JSON.stringify(disabled);
 component(data,holder,metadata);for(const graph of stage.graphs)for(const n of graph.nodes)append(data,require('../../../assets/_script/AuthoredSpawnPlan').pointName(graph.id,n.id),holder,n.x,n.y);
 return data;
}
function replaceEnvironment(root,original,map,bake){const data=clone(original),info=require('../lib/map-assets').model(data),used=new Set();info.owners.filter(n=>n.kind==='building').forEach(n=>Legacy.family(data,info,n).forEach(r=>Legacy.descendants(data,r,used)));info.nodes.filter(n=>n.components.some(c=>c.value.__type__===Legacy.script(root,'KinghtFallCommerce'))).forEach(n=>Legacy.descendants(data,n.id,used));for(const layerName of ['ndBg','ndDown','ndMain']){const layer=data[info.roots[layerName]];layer._children=layer._children.filter(r=>used.has(r.__id__));}const pinned=new Set([0,info.root]);Object.values(info.roots).forEach(id=>pinned.add(id));for(const id of collect(data,[info.root]))pinned.add(id);data[info.root]._contentSize.width=map.playable.width;data[info.root]._contentSize.height=map.playable.height;data[info.roots.ndBg]._contentSize.width=map.size.width;data[info.roots.ndBg]._contentSize.height=map.size.height;addEnvironment(root,data,map,bake);return stableCompact(data,pinned);}
// Preserve gameplay node/component IDs while recycling removed environment slots.
// Reserved slots must be objects: Creator 2.4's scene verifier throws on null
// entries and leaves the asset import callback unfinished. Empty records keep
// external stage-template indices stable without adding nodes to the map.
function stableCompact(data,pinned){const ids=[0].concat(collect(data,[data[0].data.__id__])),mapping={},occupied=new Set(pinned);for(const id of ids)if(pinned.has(id))mapping[id]=id;let next=0;for(const id of ids)if(mapping[id]===undefined){while(occupied.has(next))next++;mapping[id]=next;occupied.add(next++);}const remap=v=>{if(!v||typeof v!=='object')return v;if(Object.prototype.hasOwnProperty.call(v,'__id__'))return mapping[v.__id__]===undefined?null:ref(mapping[v.__id__]);if(Array.isArray(v))return v.map(remap);const out={};Object.keys(v).forEach(k=>out[k]=remap(v[k]));return out;};const result=Array.from({length:Math.max.apply(null,Object.values(mapping))+1},()=>({}));for(const id of ids)result[mapping[id]]=remap(data[id]);return result;}
function compact(data){const ids=collect(data,[data[0].data.__id__]),mapping={0:0};ids.forEach((id,i)=>mapping[id]=i+1);const remap=v=>{if(!v||typeof v!=='object')return v;if(Object.prototype.hasOwnProperty.call(v,'__id__'))return mapping[v.__id__]===undefined?null:ref(mapping[v.__id__]);if(Array.isArray(v))return v.map(remap);const r={};Object.keys(v).forEach(k=>r[k]=remap(v[k]));return r;};return [remap(data[0])].concat(ids.map(id=>remap(data[id])));}
function unlocks(stage){const result={};for(let level=1;level<=4;level++){const key='HomeLevel'+level+'Unlock',eligible=stage.buildings.filter(b=>b.enabled!==false&&b.kind!==1&&b.unlock===level),used=new Set();if(level===4&&!eligible.length&&!Object.prototype.hasOwnProperty.call(stage.config,key))continue;result[key]=(stage.config[key]||[]).filter(pair=>eligible.some(b=>b.id===pair[1]&&b.kind===pair[0])).map(pair=>{used.add(pair[1]);return clone(pair);});for(const b of eligible)if(!used.has(b.id))result[key].push([b.kind,b.id]);}return result;}

module.exports={node,append,component,skeleton,copyFamily,textureNode,addEnvironment,compose,replaceEnvironment,stableCompact,compact,unlocks};
function objectShadow(root,data,map,layer,object,owners,artwork,roots,groundOnly){
 if(!ShadowPolicy.enabled(layer,object)||!owners.length)return;
 const type=Legacy.script(root,'MapObjectShadow'),inside=new Set();for(const id of owners)Legacy.descendants(data,id,inside);
 for(const id of inside){const n=data[id];if(n&&n.__type__==='cc.Node')n._components=(n._components||[]).filter(r=>data[r.__id__]?.__type__!==type);}
 component(data,owners[0],{__type__:type,sources:artwork.map(ref),mapMain:ref(roots.ndMain),shadowParent:ref(roots.ndDown),mapBackground:ref(roots.ndBg),shadowKey:map.id+':'+object.id,groundOnly:!!groundOnly});
}
