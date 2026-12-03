'use strict';
const path=require('path'),M=require('./model'),L=require('./legacy'),Maps=require('../lib/map-assets'),GateSource=require('./gate-facing'),Blocker=require('../../../assets/_script/BuildingBlocker');

function buildingRow(building,hall,config){
 const definition=config&&config.BuildEnum&&config.BuildEnum[building.kind],rows=definition&&definition.levelList||[];
 if(Number.isInteger(building.previewBranch))return rows.find(row=>row.index===building.previewBranch);
 let row=rows[0];
 if(building.kind===1){
  row=rows.find(row=>row.level===hall)||rows.reduce((best,row)=>row.level<=hall&&(!best||row.level>best.level)?row:best,null);
 }else if(definition&&Array.isArray(definition.InitialChoices)){
  row=definition.InitialChoices.map(index=>rows.find(row=>row.index===index&&row.level===1)).find(Boolean);
 }
 return row;
}
function previewBuildingRow(building,level,config){
 const row=buildingRow(building,level,config);
 if(!row||building.kind===1)return row;
 const rows=config.BuildEnum[building.kind].levelList;
 // Follow upgrades from the chosen branch and keep the last available tier.
 function bestThrough(current){
  let best=current;
  for(const index of Array.isArray(current.BranchBuild)?current.BranchBuild:[]){
   const next=rows.find(row=>row.index===index&&row.level>current.level&&row.level<=level);
   if(!next)continue;
   const candidate=bestThrough(next);
   if(candidate.level>best.level)best=candidate;
   if(best.level===level)break;
  }
  return best;
 }
 return bestThrough(row);
}
function barracksChoices(config){
 const category=config&&config.BuildEnum&&config.BuildEnum[3],rows=category&&category.levelList||[];
 const choices=category&&category.InitialChoices;
 if(!Array.isArray(choices))return rows.slice(0,1);
 return Array.from(new Set(choices),index=>rows.find(row=>row.index===index&&row.level===1)).filter(Boolean);
}
function colliderIndex(building,hall,config){
 const row=buildingRow(building,hall,config),index=row?row.index:building.kind===1?hall:1,override=row&&row.ColliderIndex;
 // Navigation previews assume eligible buildings are built, using the first
 // offered branch. The serialized prefab may have every level disabled (or
 // enabled); runtime setLevel selects the matching collider tag explicitly.
 return building.kind!==6&&Number.isInteger(override)&&override>0?override:index;
}
function buildingColliderData(service,stage,building,hall,gate,config,sourceModels,projectedSource){
 const source=projectedSource||GateSource.project(stage.templates&&stage.templates[building.template.prefab]||service.source(building.template.prefab),building,service.root),ids=new Set();
 let info=sourceModels.get(source);if(!info){info=Maps.model(source);sourceModels.set(source,info);}
 building.template.roots.forEach(root=>L.descendants(source,root,ids));
 const owner=info.byId[building.template.node];if(!owner)throw Error('A building source was removed. Refresh its template.');
 const component=owner.components.find(c=>c.value.ndAniMain&&Number.isInteger(c.value.ID)),controlled=new Set([owner.id]);
 for(const reference of component&&component.value.ndAniOther||[]){
  const part=source[reference.__id__],node=part&&part.__type__==='cc.Node'?reference.__id__:part&&part.node&&part.node.__id__;
  if(node!==undefined)controlled.add(node);
 }
 const tag=colliderIndex(building,hall,config),origin=owner.position;
 const colliders=info.colliders.filter(c=>{
  if(!ids.has(c.node)||c.sensor)return false;
  // Opening the leaf does not remove the fixed wings beside its passage.
  if(building.kind===6&&gate==='open'&&(!component||component.value.wallHasGate!==false)&&c.node===owner.id&&c.type==='cc.PhysicsPolygonCollider')return false;
  // BuildBase changes polygon fixtures only; boxes/circles keep their static
  // enabled state even when attached directly to a level-controlled node.
  return controlled.has(c.node)&&c.type==='cc.PhysicsPolygonCollider'?Number(c.source.tag)===tag:c.active;
 });
 const row=buildingRow(building,hall,config),blocker=row&&row.Blocker;
 if(blocker){
  const extra=[],ref=component&&component.value.ndAniMain,main=ref&&info.byId[source[ref.__id__].node.__id__],wing=Array.from(controlled).find(id=>id!==owner.id);
  const add=(polygons,matrix,node)=>{for(const points of Blocker.transform(polygons,matrix))extra.push({node,type:'cc.PhysicsPolygonCollider',sensor:false,active:true,source:{tag},points});};
  if(blocker.body)add(blocker.body.polygons||[],owner.world,owner.id);
  else if(main){
   const raw=require('./wall-run').readRun(component.value,building),layout=require('../../../assets/_script/WallKit').layout(raw,require('./wall-run').anchors(service.root,source,building)),shapes=Blocker.wall(blocker,layout);
   if(gate!=='open')add(shapes.gate,main.world,owner.id);
   add(shapes.fixed,main.world,wing===undefined?owner.id:wing);
  }
  return scaled({colliders:colliders.filter(c=>!controlled.has(c.node)||c.type!=='cc.PhysicsPolygonCollider').concat(extra),origin,owner:owner.id},row,owner.world);
 }
 return scaled({colliders,origin,owner:owner.id},row,owner.world);
}
function scaled(data,row,matrix){if(row&&row.ModelOffset){const O=require('../../../assets/_script/BuildingModelOffset'),v=O.vector(matrix,O.value(row));data.colliders=data.colliders.map(c=>Object.assign({},c,{points:c.points.map(p=>({x:p.x+v.x,y:p.y+v.y}))}));}const Scale=require('../../../assets/_script/BuildingWorldScale'),factor=Scale.value(row);if(factor!==1)data.colliders=data.colliders.map(c=>Object.assign({},c,{points:Scale.polygons([c.points],data.origin,factor)[0]}));return data;}
function buildingPolygons(service,stage,building,hall,gate,config,sourceModels,projectedSource){const data=buildingColliderData(service,stage,building,hall,gate,config,sourceModels,projectedSource),matrix=M.buildingMatrix(building);return data.colliders.map(c=>c.points.map(p=>Maps.point(matrix,{x:p.x-data.origin.x,y:p.y-data.origin.y})));}
function preview(service,request){
 const stage=service.doc(request.key).data,map=service.loadMap(stage.mapId).data,spawn=Array.isArray(stage.spawns)&&stage.spawns.find(s=>s&&s.id===request.spawnId&&s.enabled!==false);
 if(!spawn)throw Error(M.stageIssue(stage,'Spawns · Select an enabled spawn.'));
 if(!Array.isArray(stage.graphs))throw Error(M.stageIssue(stage,'Paths · Use an array of path objects.'));
 const routeIds=new Set();
 for(const graph of stage.graphs.filter(graph=>graph&&Array.isArray(graph.spawnIds)&&graph.spawnIds.includes(spawn.id))){
  const issues=M.graphIssues(graph);
  if(routeIds.has(graph.id))issues.push('Duplicate path ID.');
  routeIds.add(graph.id);
  if(issues.length)throw Error(issues.map(issue=>M.stageIssue(stage,M.pathIssue(graph,issue))).join('\n'));
 }
 if(spawn.radius!==undefined&&(!Number.isFinite(spawn.radius)||spawn.radius<0||spawn.radius>1500))throw Error('Spawn radius must be between 0 and 1500.');
 if(request.graphId){const selected=stage.graphs.find(graph=>graph&&graph.id===request.graphId);if(!selected||!Array.isArray(selected.spawnIds)||!selected.spawnIds.includes(spawn.id))throw Error('Choose a path assigned to the selected spawn.');}
 const hall=request.hall===undefined?3:request.hall,buildingLevel=request.buildingLevel===undefined?1:request.buildingLevel,radius=request.radius===undefined?18:request.radius,gate=request.gate||'closed';
 if(!Number.isInteger(hall)||hall<1||hall>4)throw Error('Choose main hall level 1, 2, 3 or 4.');
 if(!Number.isInteger(buildingLevel)||buildingLevel<1||buildingLevel>4)throw Error('Choose building level 1, 2, 3 or 4.');
 if(!Number.isFinite(radius)||radius<0)throw Error('Unit radius must be finite and non-negative.');
 if(!['closed','open'].includes(gate))throw Error('Choose an open or closed gate.');
 const flyToCastle=spawn.flyToCastle===true;
 const Grid=require(path.join(service.root,'assets/_script/NavigationGrid')).NavigationGrid,polygons=flyToCastle?[]:M.blockerPolygons(map).map(p=>p.points);
 if(!flyToCastle&&!M.hasGlobalBlockers(map))for(const layer of map.layers)if(!layer.hidden)for(const object of layer.objects)for(const shape of object.polygons||[])polygons.push(shape.map(p=>M.toWorld(layer.transform,M.toWorld(object,M.flipPoint(object,p)))));
 const documents=typeof service.index==='function'?service.index().documents:null,config=service.previewConfig?service.previewConfig():documents&&documents.A,buildings=stage.buildings.filter(b=>b.enabled!==false&&(b.kind===1||(b.unlock||1)<=hall));
 const sourceModels=new Map();
 const choices=barracksChoices(config),types=request.barracksTypes;
 for(const building of buildings){
  if(flyToCastle&&building.kind===6)continue;
  const choice=building.kind===3&&types&&(choices.find(row=>String(row.index)===types[building.id])||choices[0]);
  const posed=choice?Object.assign({},building,{previewBranch:choice.index}):building;
  const row=building.kind!==1&&buildingLevel>1&&previewBuildingRow(posed,buildingLevel,config);
  polygons.push(...buildingPolygons(service,stage,row?Object.assign({},posed,{previewBranch:row.index}):posed,hall,gate,config,sourceModels));
 }
 const route=require(path.join(service.root,'assets/_script/AuthoredSpawnPlan')).route(stage.graphs,spawn.id,buildings.map(b=>b.id),request.graphId||null,()=>.25);
 if(!route.length)throw Error('No valid approach is available. Check its graph and conditions.');
 const bounds={minX:-map.size.width/2,minY:-map.size.height/2,maxX:map.size.width/2,maxY:map.size.height/2},grid=new Grid(polygons,bounds,20),points=[{x:spawn.x,y:spawn.y}];
 let start=spawn,frontier=false;
 for(const goal of route){
  const result=grid.findPath(start,goal,radius,true),segment=!result?[]:Array.isArray(result)?result:result.points||result.path||[];
  for(const point of segment){const previous=points[points.length-1];if(!previous||previous.x!==point.x||previous.y!==point.y)points.push(point);}
  if(!segment.length||result.partial){frontier=true;break;}
  // The runtime permits a safe projection when an authored node lies on a
  // collider. Continue from that reached point, never from inside the obstacle.
  start=segment[segment.length-1];
 }
 const fallback=!!(request.graphId&&route[0]&&route[0].graphId!==request.graphId),message=(fallback?'The selected conditional path is unavailable; showing its fallback. ':'')+(frontier?'Approach reaches an obstacle frontier. Closed gates may be attacked here.':'Approach reaches the authored goal.');
 const response={points,message,frontier,polygons:polygons.length,fallback},area=require(path.join(service.root,'assets/_script/SpawnArea')),width=route[0]&&route[0].spread===undefined?spawn.radius||0:route[0]&&route[0].spread||0;
 if((spawn.radius||0)>0||width>0){
  let seed=42871;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;},clear=(a,b)=>grid.segmentClear(a,b,radius),anchorWalkable=p=>grid.isWalkable(p,radius);response.traces=[];
  for(let i=0;i<8;i++){
   const start=area.sampleInBounds(spawn,spawn.radius||0,random,bounds,radius);if(!start)continue;
   const lane=area.spread(route,start,spawn,width,random,null,clear,anchorWalkable),trace=[start];let current=start;
   for(const goal of lane){const result=grid.findPath(current,goal,radius,true),segment=!result?[]:Array.isArray(result)?result:result.points||result.path||[];for(const p of segment){const last=trace[trace.length-1];if(last.x!==p.x||last.y!==p.y)trace.push(p);}if(!segment.length||result.partial)break;current=segment[segment.length-1];}
   response.traces.push(trace);
  }
  if((spawn.radius||0)>0&&!response.traces.length){response.spawnBlocked=true;response.frontier=true;response.message='The spawn circle has no walkable position for this unit radius. Move or enlarge it before using this entrance.';}
 }
 return response;
}
module.exports={preview,buildingPolygons,buildingColliderData,colliderIndex,buildingRow,previewBuildingRow,barracksChoices};
