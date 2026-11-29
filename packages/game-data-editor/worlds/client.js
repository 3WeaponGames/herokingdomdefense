'use strict';
const Chokepoint=require('./path-chokepoint');
const fs=require('fs'),path=require('path'),M=require('./model'),Paint=require('./paint'),Renderer=require('./renderer'),BuildingRenderer=require('./building-renderer'),Dock=require('./dock'),Selection=require('./selection'),Gizmos=require('./gizmos'),Budget=require('./budget'),Blockers=require('./blockers'),Terrain=require('./terrain'),ImageRegistry=require('./image-registry'),Picking=require('./picking'),StagePanels=require('./stage-panels'),PathEditor=require('./path-editor'),WaveEditor=require('./wave-editor');
const WallRotationPreview=require('./wall-rotation-preview'),Purchase=require('./purchase-field'),PurchasePreview=require('./purchase-field-preview'),BuildingLayers=require('./building-layers');
const UnitPicker=require('./unit-picker'),UnitModels=require('./unit-model-gallery');
const {style:unitCardStyle}=require('../units/card');
const ShadowPaint=require('./shadow-paint'),WallLayoutEditor=require('./wall-layout-editor'),AssetMenu=require('./asset-menu');
const WallRun=require('./wall-run'),WallKit=require('../../../assets/_script/WallKit');
const LayerOrder=require('./layer-order'),LayerDrag=require('./layer-drag');
const StageLayoutEdit=require('./stage-layout-edit'),StageRasterCache=require('./stage-raster-cache');
const ObjectShadowData=require('./object-shadow-data'),ObjectMenu=require('./object-menu');
const GateFacing=require('../../../assets/_script/GateFacing');
const BarracksSpawn=require('./barracks-spawn');
const StageNames=require('./stage-names'),SilverOfferSchedule=require('../../../assets/_script/SilverOfferSchedule');
const ViewSelection=require('./view-selection');
const SpawnBounds=require('./spawn-bounds');
const TaskPosition=require('../../../assets/_script/StageTaskPosition');
const clone=M.clone,el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const option=(value,text)=>{const o=el('option',text);o.value=String(value);return o;};
function mount(container,options){
 const stageMode=options.kind==='stages',stageRasters=stageMode?StageRasterCache.create():null;
 let artworkRevision=0,buildingArtworkRevision=0;
 const state={closed:false,active:true,catalog:null,snap:null,map:null,tab:stageMode?'Stage':'Ground',tool:'select',selection:[],layerSelection:false,layer:'grass-detail',asset:null,biome:'all',category:'all',query:'',min:.7,max:1.1,randomFlipX:true,size:120,shape:'round',soft:false,hardness:.7,opacity:1,eraseTarget:'layer',ground:'roads',zoom:1,pan:{x:0,y:0},images:{},pending:Promise.resolve(),drag:null,wave:0,spawn:null,graph:null,buildingAsset:null,buildingVariant:null,buildingPlacements:[],showBlockers:true,snapGrid:0,level:1,previewHall:4,previewBuildingLevel:1,gate:'closed',openGatePreviews:new Set(),barracksPreviews:new Map(),radius:18,nav:null,layerSearch:'',expanded:{},layerLimits:{},solo:null,textureScale:1,paintMode:'texture',edgeScale:1,edgeSmoothing:.6,edgeStyle:'textured',roadFamily:null,roadPreferences:{},brushCursor:null,autoBlockerMode:null,autoBlockerLayers:null,autoBlockerBusy:false,autoBlockerPrecision:0,autoBlockerPreview:null,autoBlockerPreviewSignature:null,lassoPoints:[],lassoHover:null,lassoOp:'paint',brushEdgeTolerance:1};
 const root=el('div',undefined,'world-tool'),style=el('style');style.textContent=require('../panel/control-theme')(fs.readFileSync(path.join(__dirname,'style.css'),'utf8')+(stageMode?unitCardStyle:''));root.appendChild(style);const top=el('div',undefined,'world-top'),tabs=el('div',undefined,'world-tabs'),main=el('div',undefined,'world-main'),left=el('aside',undefined,'world-side'),rail=el('nav',undefined,'world-toolrail'),view=el('div',undefined,'world-view'),right=el('aside',undefined,'world-inspector'),dock=el('aside',undefined,'world-dock'),layersPane=el('section',undefined,'world-layers'),bottom=el('div',undefined,'world-timeline'),status=el('div','Loading…','world-status'),canvas=el('canvas'),hint=el('div','Wheel: zoom · Middle/right drag: pan · Shift: multiple selection · Delete: remove','world-hint');canvas.tabIndex=0;view.appendChild(canvas);view.appendChild(hint);main.appendChild(left);main.appendChild(rail);main.appendChild(view);if(stageMode)main.appendChild(right);else{dock.appendChild(right);dock.appendChild(layersPane);main.appendChild(dock);}[top,tabs,main,bottom,status].forEach(n=>root.appendChild(n));container.appendChild(root);bottom.hidden=true;root.classList.toggle('world-stages',stageMode);const ctx=canvas.getContext('2d'),renderer=Renderer.create();let frame=null,animationTimer=null,resizeTimer=null,loadSerial=0,paletteUI=null,orderCache=null,activeDialog=null,dialogSerial=0,pendingShared=false,sharedScheduled=false,frozenBlockers=null,mapRequestSerial=0,changeTimer=null,deferredRender=false,pendingFit=false;const previewOwner='world-panel-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),picking=Picking.create(),pictures=ImageRegistry.create({lookup:id=>state.catalog&&(assetTable()[id]||state.catalog.images[id]||state.extraImages&&state.extraImages[id]),onLoad:()=>{artworkRevision++;state.groupPreview=null;draw();},onError:(id,error)=>message(error.message,true)});state.images=pictures.records;canvas.setAttribute('aria-label','Map canvas');
 const draftEditOrigin=stageMode?require('crypto').randomBytes(12).toString('hex'):null;
 const depthVisibility={ground:true,world:true};
 const pendingLayoutEdits=[],pendingWallRuns=new Map();
 let waveStepBatch=null,pendingWaveStepBatches=0;
 let layoutView=null,inspectorContext=null;
 const assetMenu=AssetMenu.create(root,{busy:()=>state.closed||state.loading||state.snap&&state.snap.busy,rename:asset=>assetDialog(asset,'rename'),remove:asset=>assetDialog(asset,'delete'),error:error=>message(error.message,true)});
 const objectMenu=ObjectMenu.create(root,{
  busy:()=>state.closed||state.loading||state.snap?.busy||state.drag||activeDialog||layerTreeDrag?.active(),
  beforeOpen:()=>assetMenu.close(false),error:error=>message(error.message,true),
  assignLayerShadow:request=>edit(map=>Object.assign(map,ObjectShadowData.assign(map,request)),true),
  renameLayer,setLayerDepth,setSolo,isSoloLayer:(id,ground)=>state.solo?.id===id&&state.solo.ground===ground,
  setLayerLocked:(id,ground,locked)=>setLayerFlag(id,ground,'locked',locked),
  editObjects:editObjectSettings,setDepth:setObjectDepth
 });
 const placementBar=stageMode?null:el('div',undefined,'world-stage-preview');let placementRequestSerial=0;
 state.placementStage=null;state.placementSnap=null;state.placementLoading=false;state.placementFootprints=true;
 if(placementBar){placementBar.setAttribute('role','group');placementBar.setAttribute('aria-label','Stage placement previews');}
const layerHeading=el('h3'),layerSearch=el('input'),layerList=el('div',undefined,'world-layer-list'),layerActions=el('div',undefined,'world-actions'),soloExit=el('button','Exit Solo');
 let splitters=null,stageMapRequest=null,layerTreeDrag=null;const stageMapNotice=stageMode?el('div',undefined,'world-stage-map-notice'):null;if(stageMapNotice){stageMapNotice.hidden=true;stageMapNotice.setAttribute('role','status');stageMapNotice.setAttribute('aria-live','polite');view.appendChild(stageMapNotice);}
 if(stageMode)splitters=Dock.attachWaveInspector({main,left,mapView:view,inspector:right,onResize:draw,isActive:()=>state.active,key:options.preferenceKey&&options.preferenceKey+':waves'});
 if(!stageMode){root.classList.add('world-map');layerSearch.type='search';layerSearch.placeholder='Find layer or object…';layerSearch.setAttribute('aria-label','Find layer or object');layerSearch.oninput=()=>{state.layerSearch=layerSearch.value;renderLayerPane();};soloExit.onclick=()=>setSolo(null);soloExit.hidden=true;layersPane.appendChild(layerHeading);layersPane.appendChild(layerActions);layersPane.appendChild(layerSearch);layersPane.appendChild(soloExit);layersPane.appendChild(layerList);splitters=Dock.attach({main,left,dock,inspector:right,layers:layersPane,onResize:draw,key:options.preferenceKey||'hkd-world-dock-v3',isActive:()=>state.active});}
 function message(text,error){if(state.closed)return;status.textContent=text;status.className='world-status'+(error?' error':'');status.setAttribute('aria-live',error?'assertive':'polite');}
 function button(parent,text,action,active){const b=el('button',text,active?'active':'');b.onclick=()=>Promise.resolve().then(action).catch(e=>message(e.message,true));parent.appendChild(b);return b;}

 function selectionParts(id){const at=id.indexOf(':');return at<0?[id,'']:[id.slice(0,at),id.slice(at+1)];}
 function numericDisplay(value){return value===undefined||value===null||value===''?NaN:Number(value);}
 function uniqueId(list,prefix){const used=new Set(list.map(value=>value.id));let n=1;while(used.has(prefix+n))n++;return prefix+n;}
 const toolIcons={select:'M5 3L5 20L10 15L14 22L17 20L13 13L20 12Z',pan:'M8 12V5C8 3 11 3 11 5V10V3C11 1 14 1 14 3V10V5C14 3 17 3 17 5V11V8C17 6 20 6 20 8V15C20 20 17 22 13 22H12C9 22 8 20 6 17L3 12C2 10 4 8 6 10L8 12',paint:'M14 3L21 10L11 20L4 20L4 13ZM4 20L3 22',erase:'M14 3L22 11L12 21H6L2 17ZM7 12L15 20',delete:'M4 6H20M9 3H15M6 6L7 22H17L18 6M10 10V18M14 10V18','ground-image':'M3 3H21V21H3ZM3 17L9 11L14 16L17 13L21 17M7 7H9',place:'M12 2V22M2 12H22M6 6L18 18M18 6L6 18',block:'M3 3H21V21H3ZM3 3L21 21M3 21L21 3',unblock:'M3 3H21V21H3M3 3L21 21', 'image-erase':'M14 3L22 11L12 21H6L2 17ZM7 12L15 20','image-restore':'M4 10C4 4 12 1 18 5L21 8M21 2V8H15M4 14C4 20 12 23 18 19',polygon:'M3 4L20 2L17 16L7 22L3 4M1 2H5V6H1ZM18 0H22V4H18ZM15 14H19V18H15ZM5 20H9V24H5Z',layer:'M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17'};
 function toolButton(tool,title,action){const b=button(rail,'',action,state.tool===tool||state.tool==='group'&&(tool==='place'||tool==='ground-image'));b.className+=' world-icon';b.title=title;b.setAttribute('aria-label',title);b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(toolIcons[tool]||toolIcons.place)+'"/></svg>';return b;}
 function select(parent,value,choices,onchange){const input=el('select');choices.forEach(c=>input.appendChild(option(typeof c==='object'?c.value:c,typeof c==='object'?c.label:c)));input.value=String(value);input.onchange=()=>onchange(input.value);parent.appendChild(input);return input;}
 function field(parent,name,value,change,choices){const label=el('label');label.dataset.focusContext=focusContext();label.appendChild(el('span',name));let input;if(choices)input=select(label,value,choices,v=>change(typeof value==='number'?Number(v):v));else{input=el('input');input.type=typeof value==='boolean'?'checkbox':typeof value==='number'?'number':'text';if(input.type==='checkbox')input.checked=value;else{input.value=input.type==='number'?(Number.isFinite(value)?String(value):''):value==null?'':value;if(input.type==='number')input.step='any';}input.dataset.modelValue=String(input.type==='checkbox'?input.checked:input.value);input.onchange=()=>{const v=input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value;if(input.type==='number'&&(String(input.value).trim()===''||input.validity&&input.validity.badInput||!Number.isFinite(v)||/scale/i.test(name)&&v<=0)){if(input.closest('.world-modal'))input.dataset.invalidNumeric='true';else input.value=Number.isFinite(value)?String(value):'';message(/scale/i.test(name)?'Scale must be greater than zero.':'Enter a finite number.',true);return false;}delete input.dataset.invalidNumeric;return change(v);};if(input.type==='number')input.oninput=()=>{const v=Number(input.value);if(String(input.value).trim()!==''&&!(input.validity&&input.validity.badInput)&&Number.isFinite(v)&&(!/scale/i.test(name)||v>0))delete input.dataset.invalidNumeric;};label.appendChild(input);}parent.appendChild(label);return input;}

 function slider(parent,name,value,change,commit){const row=el('label');row.appendChild(el('span',name));const range=el('input');range.type='range';range.min=0;range.max=100;range.step=1;range.value=Math.round(value*100);const output=el('small',range.value+'%');range.oninput=()=>{output.textContent=range.value+'%';if(!commit)change(Number(range.value)/100);};range.onchange=()=>change(Number(range.value)/100);row.appendChild(range);row.appendChild(output);parent.appendChild(row);return range;}
 function shadowBrush(){return !stageMode&&state.tab==='Ground'&&!!state.catalog&&(state.catalog.library.find(a=>a.id===state.asset)||{}).brush==='shadow';}
 function editableImage(map,id){const ground=M.groundImage(map,id);if(ground)return {object:ground.object,layer:ground.layer,ground:true};for(const layer of map.layers){const object=layer.objects.find(o=>o.id===id);if(object&&!object.legacy)return {object,layer};}return null;}
 function editablePlacement(map,id){const ground=M.groundImage(map,id);if(ground)return ground;for(const layer of map.layers){const object=layer.objects.find(o=>o.id===id);if(object)return {object,layer};}return null;}
 function cancelDrag(){state.roadStart=null;if(layerTreeDrag)layerTreeDrag.cancel();const d=state.drag;state.drag=null;if(d&&d.cleanup)d.cleanup();if(d&&d.positions)layoutView=null;if(d&&d.wallRotation)state.wallRotationPreview=null;if(d&&d.purchaseField)state.purchaseFieldPreview=null;if(d&&d.barracksSpawn)state.barracksSpawnPreview=null;if(d&&d.pan)state.pan=clone(d.before);else if(d&&d.before&&(d.version===undefined||d.version===state.snap.version)){if(stageMode&&d.latestSnapshot)state.snap=d.latestSnapshot;else state.snap.value=d.before;if(!stageMode)state.map=d.before;}if(!state.closed&&d){if(stageMode&&(d.latestSnapshot||d.barracksSpawn&&d.initializing))render();else{refreshTransformFields();refreshSaveButtonState();}}draw();flushShared();}
 function barracksSpawnLayout(building,live){
  if(!building||building.kind!==3)return null;
  const record=building&&stageRecord(building),gesture=state.drag&&state.drag.barracksSpawn?state.drag:state.barracksSpawnPreview;
  const composition=!live&&gesture&&isCurrent(gesture.context)&&gesture.barracksSpawn===building.id&&gesture.record||record&&record.squadSpawn;
  const displayed=!live&&gesture===state.barracksSpawnPreview&&gesture&&gesture.working&&gesture.working.buildings.find(b=>b.id===building.id)||building;
  return composition?BarracksSpawn.project(displayed,composition):null;
 }
 function barracksSpawnMarkers(){return values().buildings.filter(b=>b.kind===3).map(building=>({building,layout:barracksSpawnLayout(building)})).filter(marker=>marker.layout);}
 function selectBarracksSpawn(building){cancelDrag();state.tool='select';state.selection=['barracks-spawn:'+building.id];renderRight();renderLeft();draw();}
 function resetBarracksSpawn(id){cancelDrag();return edit(stage=>{const building=stage.buildings.find(b=>b.id===id&&b.kind===3);if(!building)throw Error('This barracks was removed.');delete building.spawnPosition;});}
 function barracksSpawnFields(building,selected){
  const layout=barracksSpawnLayout(building);if(!layout){note(right,'Wait for the squad destination to load.');return;}
  if(!selected)section(right,'Initial squad destination');
  for(const axis of ['x','y'])field(right,(selected?'':'Destination ')+axis.toUpperCase(),Math.round(layout.position[axis]*1000)/1000,value=>edit(stage=>{
   const target=stage.buildings.find(b=>b.id===building.id&&b.kind===3);if(!target)throw Error('This barracks was removed.');
   const current=barracksSpawnLayout(target,true);if(!current)throw Error('Wait for the squad destination to load.');if(Math.round(current.position[axis]*1000)/1000===value)return;
   target.spawnPosition=Object.assign({},target.spawnPosition,BarracksSpawn.toLocal(current,Object.assign({},current.position,{[axis]:value})));
  }));
  if(selected)button(right,'Select building',()=>{state.selection=['building:'+building.id];renderRight();renderLeft();draw();});
  else button(right,'Select squad destination',()=>selectBarracksSpawn(building));
  button(right,'Reset squad destination',()=>resetBarracksSpawn(building.id)).disabled=layout.inherited;
  note(right,layout.inherited?'Drag the spawn marker to set a first destination for new troops.':'D is the first destination. When S is inside the barracks, troops appear on the side facing their destination.');
 }
 function updateBarracksSpawnDrag(d,point){
  d.current=point;if(d.initializing)return;
  const before=d.before.buildings.find(b=>b.id===d.barracksSpawn),target=d.working.buildings.find(b=>b.id===d.barracksSpawn),dx=point.x-d.start.x,dy=point.y-d.start.y;
  try{
   if(Math.abs(dx)+Math.abs(dy)<1e-8){if(before.spawnPosition===undefined)delete target.spawnPosition;else target.spawnPosition=clone(before.spawnPosition);}
   else target.spawnPosition=Object.assign({},before.spawnPosition,BarracksSpawn.toLocal(d.layout,{x:d.layout.position.x+dx,y:d.layout.position.y+dy}));
  }catch(error){d.invalid=error.message;message(error.message,true);return;}
  if(d.invalid){delete d.invalid;message('Moving the squad destination. Release to keep this stage draft.');}
  state.snap.value=d.working;refreshTransformFields();draw();
 }
 function commitBarracksSpawnDrag(d){
  if(state.drag!==d)return;d.released=true;if(d.initializing)return;if(d.invalid){const error=d.invalid;cancelDrag();message(error,true);return;}
  state.drag=null;const before=d.before.buildings.find(b=>b.id===d.barracksSpawn),after=d.working.buildings.find(b=>b.id===d.barracksSpawn);
  if(d.latestSnapshot)state.snap=d.latestSnapshot;else state.snap.value=d.before;
  if(JSON.stringify(before.spawnPosition)===JSON.stringify(after.spawnPosition)){state.barracksSpawnPreview=null;render();flushShared();return;}
  state.barracksSpawnPreview=d;
  enqueue(async()=>{
   if(!isCurrent(d.context))throw Error('The stage changed before moving this squad destination.');
   // Refresh composition as well as its revision: Buildings defaults can
   // change while this stage gesture is using its frozen marker preview.
   pendingShared=false;const latest=await options.ipc('world-load',{key:d.context.key});
   if(!isCurrent(d.context))return;if(latest.version<state.snap.version)throw Error('The stage changed while refreshing this squad destination.');
   state.snap=latest;state.nav=null;const stage=clone(latest.value);
   const target=stage.buildings.find(b=>b.id===d.barracksSpawn&&b.kind===3),record=target&&stageRecord(target);
   const signature=b=>JSON.stringify([b.x,b.y,b.scale,b.angle,b.flipX,b.template,b.previewBranch,b.spawnPosition]);
   const points=r=>r&&[r.local,r.spawnLocal,r.matrix];
   if(stage.mapId!==d.before.mapId||!target||signature(target)!==signature(before)||!record||JSON.stringify(points(record.squadSpawn))!==JSON.stringify(points(d.record)))throw Error('This squad destination or barracks changed while you were dragging. Review it and try again.');
   target.spawnPosition=clone(after.spawnPosition);
   const reply=await options.ipc('world-change',{key:d.context.key,version:latest.version,value:stage,
    origin:draftEditOrigin,previewRevision:latest.buildingPreview?.revision});
   apply(withBuildingPreview(reply,latest.buildingPreview));
  }).finally(()=>{if(state.barracksSpawnPreview===d)state.barracksSpawnPreview=null;if(!state.closed){renderRight();draw();}flushShared();});
 }
 function startBarracksSpawnDrag(id,point,pointerId){
  const d=state.drag={barracksSpawn:id,ids:['barracks-spawn:'+id],start:point,current:point,pointerId,context:currentContext(),initializing:true};
  Promise.resolve(state.pending).then(()=>{
   if(state.drag!==d)return;if(!isCurrent(d.context)||!state.active||state.loading||activeDialog){cancelDrag();return;}
   const building=values().buildings.find(b=>b.id===id&&b.kind===3),record=building&&stageRecord(building);
   if(!building||!record||!record.squadSpawn){cancelDrag();return;}
   d.record=clone(record.squadSpawn);d.before=clone(values());d.working=clone(d.before);d.layout=BarracksSpawn.project(building,d.record);d.initializing=false;
   updateBarracksSpawnDrag(d,d.current);if(d.released)commitBarracksSpawnDrag(d);
  }).catch(error=>{if(state.drag===d)cancelDrag();message(error.message,true);});
 }
 function wallAngle(building){if(building.wallRotation!==undefined)return building.wallRotation;const record=previewRecords(building)[0];return record&&record.rotationPreview?record.rotationPreview.angle:0;}
 function wallRotationScrubber(input){
  const handle=input.parentNode.querySelector('span');handle.classList.add('world-number-scrub');handle.title='Drag left/right to rotate. Hold Shift for fine adjustment. Escape cancels.';
  handle.onpointerdown=event=>{
   if(event.button!==0||event.isPrimary===false||!state.active||state.closed||state.loading||state.drag||activeDialog)return;
   event.preventDefault();const focused=document.activeElement;if(focused&&root.contains(focused)&&typeof focused.blur==='function')focused.blur();canvas.focus({preventScroll:true});
   const d={wallRotation:true,ids:state.selection.filter(id=>id.startsWith('building:')),context:currentContext(),pointerId:event.pointerId,lastX:event.clientX,delta:0,angles:new Map(),initializing:true};state.drag=d;
   const same=event=>event.pointerId===undefined||d.pointerId===undefined||event.pointerId===d.pointerId;
   const update=()=>{
    if(state.drag!==d||d.initializing)return;
    for(const id of d.ids){const before=stageEntity(d.before,id),building=stageEntity(d.working,id),angle=Math.round((d.originalAngles.get(before.id)+d.delta)*100)/100;d.angles.set(before.id,angle);if(angle===d.originalAngles.get(before.id)&&before.wallRotation===undefined)delete building.wallRotation;else building.wallRotation=angle;}
    state.snap.value=d.working;state.wallRotationPreview=d;refreshTransformFields();draw();
   };
   const move=event=>{if(state.drag!==d||!same(event)||!Number.isFinite(event.clientX))return;d.delta+=(event.clientX-d.lastX)*(event.shiftKey?.05:.5);d.lastX=event.clientX;update();};
   const cancel=event=>{if(!event||same(event))cancelDrag();};
   const escape=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancelDrag();}};
   const lost=event=>{if(!d.released)cancel(event);};
   const finish=event=>{
    if(state.drag!==d||!same(event))return;move(event);d.released=true;if(d.initializing)return;
    state.drag=null;d.cleanup();const changes=d.ids.map(id=>({id,before:stageEntity(d.before,id),after:stageEntity(d.working,id)})).filter(change=>change.before.wallRotation!==change.after.wallRotation);
    if(d.latestSnapshot)state.snap=d.latestSnapshot;else state.snap.value=d.before;
    if(!changes.length){state.wallRotationPreview=null;render();flushShared();return;}
    edit(stage=>{for(const change of changes){const building=stageEntity(stage,change.id);if(!building||building.kind!==6||building.wallRotation!==change.before.wallRotation)throw Error('This wall rotation changed while you were dragging. Review it and try again.');building.wallRotation=change.after.wallRotation;}}).finally(()=>{if(state.wallRotationPreview===d)state.wallRotationPreview=null;draw();flushShared();});
   };
   d.cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);window.removeEventListener('blur',cancel);window.removeEventListener('keydown',escape,true);handle.removeEventListener('lostpointercapture',lost);handle.classList.remove('scrubbing');try{handle.releasePointerCapture(d.pointerId);}catch(_){}};
   window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',cancel);window.addEventListener('blur',cancel);window.addEventListener('keydown',escape,true);handle.addEventListener('lostpointercapture',lost);handle.classList.add('scrubbing');try{handle.setPointerCapture(d.pointerId);}catch(_){}
   const pending=state.pending;Promise.resolve(pending).then(()=>{
    if(state.drag!==d)return;if(!isCurrent(d.context)||!state.active||state.loading||activeDialog){cancelDrag();return;}
    d.before=clone(values());d.ids=d.ids.filter(id=>{const b=stageEntity(d.before,id);return b&&b.kind===6;});d.originalAngles=new Map();
    for(const id of d.ids){const b=stageEntity(d.before,id),angle=wallAngle(b);if(!Number.isFinite(angle)){cancelDrag();message('Fix the selected wall rotation before dragging.',true);return;}d.originalAngles.set(b.id,angle);}
    if(!d.ids.length){cancelDrag();return;}d.working=clone(d.before);d.initializing=false;update();if(d.released)finish({pointerId:d.pointerId});
   }).catch(error=>{if(state.drag===d)cancelDrag();message(error.message,true);});
  };
 }
 function commitSpawnRadiusDrag(d,value){
  const changes=d.ids.map(id=>({id,before:stageEntity(d.before,id),after:stageEntity(value,id)})).filter(change=>change.before&&change.after&&change.before.radius!==change.after.radius);
  if(d.latestSnapshot)state.snap=d.latestSnapshot;else state.snap.value=d.before;
  if(!changes.length){render();return Promise.resolve();}
  return edit(stage=>{for(const change of changes){const target=stageEntity(stage,change.id);if(!target||target.radius!==change.before.radius||target.x!==change.before.x||target.y!==change.before.y)throw Error('This spawn changed while resizing. Review it and try again.');target.radius=change.after.radius;}});
 }
 function spawnRadiusWheel(event){
  if(!stageMode||state.tab!=='Spawns'||!event.ctrlKey)return false;
  event.preventDefault();event.stopPropagation();
  if(!state.active||state.closed||state.drag||activeDialog||state.loading||!stageCanvasReady()||!Number.isFinite(event.deltaY)||event.deltaY===0)return true;
  const ids=state.selection.filter(id=>id.startsWith('spawn:')),delta=event.deltaY<0?10:-10;if(!ids.length)return true;
  edit(stage=>{for(const id of ids){const spawn=stageEntity(stage,id);if(spawn){const radius=spawn.radius===undefined?0:spawn.radius;if(!Number.isFinite(radius))throw Error('Fix the selected spawn radius before resizing.');spawn.radius=Math.round(Math.max(0,Math.min(1500,radius+delta))*10)/10;}}});return true;
 }
 if(stageMode)root.addEventListener('wheel',spawnRadiusWheel,{capture:true,passive:false});
 function spawnRadiusScrubber(input){
  const handle=input.parentNode.querySelector('span');handle.classList.add('world-number-scrub');handle.title='Drag left/right to resize. Ctrl+wheel: ±10. Hold Shift for fine adjustment. Escape cancels.';
  handle.onpointerdown=event=>{
   if(event.button!==0||event.isPrimary===false||!state.active||state.closed||state.loading||state.drag||activeDialog)return;
   event.preventDefault();const focused=document.activeElement;if(focused&&root.contains(focused)&&typeof focused.blur==='function')focused.blur();canvas.focus({preventScroll:true});
   const d={spawnRadiusScrub:true,ids:state.selection.filter(id=>id.startsWith('spawn:')),context:currentContext(),pointerId:event.pointerId,lastX:event.clientX,delta:0,initializing:true};state.drag=d;
   const same=event=>event.pointerId===undefined||d.pointerId===undefined||event.pointerId===d.pointerId;
   const update=()=>{if(state.drag!==d||d.initializing)return;for(const id of d.ids){const before=stageEntity(d.before,id),spawn=stageEntity(d.working,id),radius=Math.round(Math.max(0,Math.min(1500,(before.radius||0)+d.delta))*10)/10;if(radius===(before.radius||0)&&before.radius===undefined)delete spawn.radius;else spawn.radius=radius;SpawnBounds.constrain(spawn,state.map,true);}state.snap.value=d.working;refreshTransformFields();draw();};
   const move=event=>{if(state.drag!==d||!same(event)||!Number.isFinite(event.clientX))return;d.delta+=(event.clientX-d.lastX)*(event.shiftKey?.1:1);d.lastX=event.clientX;update();};
   const cancel=event=>{if(!event||same(event))cancelDrag();};
   const escape=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancelDrag();}};
   const lost=event=>{if(!d.released)cancel(event);};
   const finish=event=>{if(state.drag!==d||!same(event))return;move(event);d.released=true;if(d.initializing)return;state.drag=null;d.cleanup();commitSpawnRadiusDrag(d,d.working).finally(flushShared);};
   d.cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);window.removeEventListener('blur',cancel);window.removeEventListener('keydown',escape,true);handle.removeEventListener('lostpointercapture',lost);handle.classList.remove('scrubbing');try{handle.releasePointerCapture(d.pointerId);}catch(_){}};
   window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',cancel);window.addEventListener('blur',cancel);window.addEventListener('keydown',escape,true);handle.addEventListener('lostpointercapture',lost);handle.classList.add('scrubbing');try{handle.setPointerCapture(d.pointerId);}catch(_){}
   Promise.resolve(state.pending).then(()=>{if(state.drag!==d)return;if(!isCurrent(d.context)||!state.active||state.loading||activeDialog){cancelDrag();return;}d.before=clone(values());d.ids=d.ids.filter(id=>stageEntity(d.before,id));if(!d.ids.length||d.ids.some(id=>{const radius=stageEntity(d.before,id).radius;return radius!==undefined&&(!Number.isFinite(radius)||radius<0||radius>1500);})){cancelDrag();return;}d.working=clone(d.before);d.initializing=false;update();if(d.released)finish({pointerId:d.pointerId});}).catch(error=>{if(state.drag===d)cancelDrag();message(error.message,true);});
  };
 }
 function buildingPosition(building,point){return M.point(M.buildingMatrix(building),point);}
 function purchaseOffsetDelta(building,x,y){const scale=building.scale||1;return Purchase.reflect({x:x/scale,y:y/scale},building.flipX?building.angle||0:null);}
 function purchaseCenter(building,record){record=record||stageRecord(building);const center=record&&record.purchaseField&&record.purchaseField.center||record&&record.step&&record.step.length&&record.step.reduce((p,q)=>({x:p.x+q.x/record.step.length,y:p.y+q.y/record.step.length}),{x:0,y:0});return center?buildingPosition(building,center):{x:building.x,y:building.y};}
 function purchaseLayout(building){const record=stageRecord(building),p=record&&record.purchaseField;return {side:p&&p.angle===-135?'flip':p?'default':Purchase.side(building.purchaseSide),offset:p&&p.offset||Purchase.offset(building)};}
 function purchaseSideControl(building,ids){field(right,'Purchase field side',purchaseLayout(building).side,value=>edit(stage=>{for(const id of ids){const b=stage.buildings.find(b=>b.id===id);if(b){b.purchaseOffset=clone(purchaseLayout(b).offset);b.purchaseSide=value;b.purchaseOverride=true;}}}),[{value:'default',label:'Default'},{value:'flip',label:'Flip'}]);note(right,'Default: southeast (−45°). Flip: southwest (−135°). Drag the field to adjust its position independently.');}
 function commitPurchaseDrag(d,value){const before=d.before.buildings.find(b=>b.id===d.purchaseField),after=value.buildings.find(b=>b.id===d.purchaseField),old=Purchase.offset(before),start=d.purchaseLayout&&d.purchaseLayout.offset||old,next=Purchase.offset(after);if(d.latestSnapshot)state.snap=d.latestSnapshot;else state.snap.value=d.before;if(start.x===next.x&&start.y===next.y){render();return Promise.resolve();}state.purchaseFieldPreview=d;return edit(stage=>{const b=stage.buildings.find(b=>b.id===d.purchaseField);if(!b||JSON.stringify(Purchase.offset(b))!==JSON.stringify(old)||b.purchaseSide!==before.purchaseSide||b.scale!==before.scale||b.angle!==before.angle||b.flipX!==before.flipX)throw Error('This purchase field changed while you were dragging. Review it and try again.');b.purchaseOffset={x:next.x,y:next.y};b.purchaseSide=after.purchaseSide;b.purchaseOverride=true;}).finally(()=>{if(state.purchaseFieldPreview===d)state.purchaseFieldPreview=null;draw();});}
 function stageTaskPosition(stage){return TaskPosition.resolve(stage.tasksPosition,stage.hero,state.map&&state.map.size);}
 function setStageTaskPosition(stage,point){stage.tasksPosition=Object.assign({},stage.tasksPosition,{x:point.x,y:point.y});}
 function stageEntity(stage,id,graphId){const [kind,key]=selectionParts(id);if(kind==='hero')return stage.hero;if(kind==='tasks-position')return stageTaskPosition(stage);if(kind==='building')return stage.buildings.find(b=>b.id===Number(key));if(kind==='purchase'){const b=stage.buildings.find(b=>b.id===Number(key));return b&&purchaseCenter(b);}if(kind==='barracks-spawn'){const b=stage.buildings.find(b=>b.id===Number(key)&&b.kind===3),layout=b&&barracksSpawnLayout(b);return layout&&layout.position;}if(kind==='special')return stage.specials.find(b=>b.id===key);if(kind==='spawn')return stage.spawns.find(p=>p.id===Number(key));const graph=stage.graphs.find(g=>g.id===graphId);return kind==='node'&&graph?graph.nodes.find(n=>n.id===key):null;}
 function startLayoutDrag(point,pointerId,resizeSpawn){
  const stage=placementStage(),graphId=state.tab==='Paths'?state.graph:null;
  const ids=resizeSpawn?['spawn:'+resizeSpawn.id]:state.selection;
  const positions=ids.flatMap(id=>{
   const placement=stageEntity(stage,id,graphId);
   return placement?[{id,beforeX:placement.x,beforeY:placement.y,x:placement.x,y:placement.y}]:[];
  });
  const drag=state.drag={positions,start:point,dx:0,dy:0,pointerId,key:currentKey(),mapId:stage.mapId,graphId,resizeSpawn};
  layoutView=null;
  canvas.style.cursor='grabbing';
  // Pointer capture can be lost across a docked panel. Track the release in
  // this window as well, while keeping canvas events on their normal path.
  const move=event=>{if(event.target!==canvas)canvas.onpointermove(event);};
  const end=event=>{if(event.target!==canvas)canvas.onpointerup(event);};
  const cancel=event=>{if(event.type==='blur'||event.pointerId===pointerId)cancelDrag();};
  window.addEventListener('pointermove',move,true);
  window.addEventListener('pointerup',end,true);
  window.addEventListener('pointercancel',cancel,true);
  window.addEventListener('blur',cancel);
  drag.cleanup=()=>{
   window.removeEventListener('pointermove',move,true);
   window.removeEventListener('pointerup',end,true);
   window.removeEventListener('pointercancel',cancel,true);
   window.removeEventListener('blur',cancel);
   canvas.style.cursor='default';
   try{if(canvas.hasPointerCapture?.(pointerId))canvas.releasePointerCapture(pointerId);}catch(_){}
  };
 }
 function moveLayoutDrag(drag,point){
  const dx=point.x-drag.start.x,dy=point.y-drag.start.y;
  if(!Number.isFinite(dx)||!Number.isFinite(dy)||dx===drag.dx&&dy===drag.dy)return;
  drag.dx=dx;drag.dy=dy;
  if(drag.resizeSpawn){
   const position=drag.positions[0],{x,y,radius}=drag.resizeSpawn;
   if(dx||dy){
    position.beforeRadius=radius;
    position.radius=Math.round(Math.min(1500,Math.hypot(point.x-x,point.y-y))*10)/10;
   }else delete position.radius;
  }else{
   for(const position of drag.positions){position.x=position.beforeX+dx;position.y=position.beforeY+dy;}
  }
  layoutView=null;state.nav=null;
  draw();
 }
 function commitLayoutDrag(drag){
  const moves=drag.positions.filter(position=>position.x!==position.beforeX||position.y!==position.beforeY||
   position.radius!==undefined&&position.radius!==position.beforeRadius);
  state.drag=null;drag.cleanup();layoutView=null;
  if(!moves.length){draw();flushShared();return;}
  return submitLayoutEdit(drag.key,drag.mapId,{type:'move',moves,graphId:drag.graphId});
 }
 function editStageCards({stageId,...edit}){
  const stage=placementStage();
  if(stage.id!==stageId){message('Choose the current stage before moving cards.',true);return;}
  return submitLayoutEdit(currentKey(),stage.mapId,edit);
 }
 function layoutEditOn(stage,edit,strict=false){
  return StageLayoutEdit.apply(stage,edit,strict,{map:state.map,interval:state.catalog.interval});
 }
 function refreshLayoutCards(edit,rollback=false){
  if(edit.type==='wave-order')stagePanels.refreshWave(edit.waveIndex,true);
  if(edit.type==='order'||edit.type==='spawn-group'&&state.tab==='Spawns')refreshStageCards();
  if(edit.type==='spawn-group'&&state.tab==='Spawns'){
   const scroll=right.scrollTop;renderRight();right.scrollTop=scroll;
  }
  if(edit.type==='path-condition'&&state.tab==='Paths'){
   if(edit.edgeId==null)refreshStageCards();
   if(rollback&&state.graph===edit.graphId){
    const scroll=right.scrollTop;renderRight();right.scrollTop=scroll;
   }
  }
 }
 function submitLayoutEdit(key,mapId,edit){
  const stage=placementStage();
  try{
   if(stage.mapId!==mapId||currentKey()!==key)throw Error('The stage map changed while you were dragging.');
   if(layoutEditOn(stage,edit,true)===stage){draw();flushShared();return;}
  }catch(error){if(edit.type==='path-condition')refreshLayoutCards(edit,true);message(error.message,true);draw();flushShared();return;}
  const request={key,mapId,edit,origin:draftEditOrigin};
  pendingLayoutEdits.push(request);layoutView=null;
  if(edit.type==='path-condition')state.nav=null;
  refreshLayoutCards(edit);
  refreshSaveButtonState();draw();
  return enqueue(async()=>{
   let applied=false;
   try{
    const active=state.drag;
    const previous=active&&active.ids&&active.before?active.latestSnapshot||{...state.snap,value:active.before}:state.snap;
    if(previous.value.mapId!==mapId)throw Error('The stage map changed while you were dragging.');
    const value=layoutEditOn(previous.value,edit,true);
    if(value===previous.value){applied=true;return;}
    const result=await options.ipc('world-stage-layout-edit',{...request,version:previous.version});
    if(result.key!==request.key||result.version!==previous.version+1)throw Error('The editor returned a different stage draft.');
    apply({...previous,...result,value},false,edit);
    applied=true;
   }finally{
    pendingLayoutEdits.splice(pendingLayoutEdits.indexOf(request),1);layoutView=null;
    if(!state.closed){
     if(!applied||edit.type==='wave-order')refreshLayoutCards(edit,!applied);
     refreshSaveButtonState();draw();
    }
   }
  }).finally(flushShared);
 }
 function refreshStageCards(){
  const scroll=left.scrollTop,focus=document.activeElement?.dataset;
  const key=['graphId','buildingId','specialId','spawnId'].find(key=>focus?.[key]);
  renderLeft();left.scrollTop=scroll;
  if(key){
   const card=Array.from(left.querySelectorAll('button')).find(card=>card.dataset[key]===focus[key]);
   if(card)card.focus({preventScroll:true});
  }
 }
 function refreshPathSelection(){renderTabs();refreshStageCards();renderRight();draw();}
 function commitStageDrag(d,value){
  const changes=d.ids.map(id=>({id,before:stageEntity(d.before,id,d.graphId),after:stageEntity(value,id,d.graphId)}))
   .filter(change=>change.before&&change.after&&(change.before.x!==change.after.x||change.before.y!==change.after.y));
  if(d.latestSnapshot)state.snap=d.latestSnapshot;else state.snap.value=d.before;
  if(!changes.length){render();return Promise.resolve();}
  return edit(stage=>{
   const targets=changes.map(change=>{
    const target=stageEntity(stage,change.id,d.graphId);
    if(!target||target.x!==change.before.x||target.y!==change.before.y)throw Error('This placement changed while you were dragging. Review its latest position and try again.');
    return target;
   });
   for(const [index,change] of changes.entries()){
    if(change.id==='tasks-position')setStageTaskPosition(stage,change.after);
    else Object.assign(targets[index],{x:change.after.x,y:change.after.y});
   }
  });
 }
 function previewMap(map,d){if(d.shadow)map=ShadowPaint.prepare(map,d.target).map;if(d.maskId){const found=editablePlacement(map,d.maskId);if(!found)return map;const object=Object.assign({},found.object,{mask:(found.object.mask||[]).slice()}),layer=Object.assign({},found.layer);let next;if(M.groundImage(map,d.maskId)){layer.images=layer.images.map(o=>o.id===object.id?object:o);next=Object.assign({},map,{ground:Object.assign({},map.ground)});if(M.fixedGround.includes(layer.id))next.ground[layer.id]=layer;else next.ground.custom=next.ground.custom.map(l=>l.id===layer.id?layer:l);}else{layer.objects=layer.objects.map(o=>o.id===object.id?object:o);next=Object.assign({},map,{layers:map.layers.map(l=>l.id===layer.id?layer:l)});}maskStroke(next,d.maskId,d.stroke);return next;}if(!['block','unblock'].includes(d.tool)){const layer=M.groundLayer(map,d.target),stroke=clone(d.stroke);if(stroke.mode==='road'||stroke.op==='erase')stroke.preview=true;stroke.points=stroke.points.map(p=>M.toLocal(layer.transform,p));stroke.size/=(layer.transform&&layer.transform.scale||1);const next=Object.assign({},map,{ground:Object.assign({},map.ground)}),copy=Object.assign({},layer,{strokes:(layer.strokes||[]).concat(stroke)});if(M.fixedGround.includes(d.target))next.ground[d.target]=copy;else next.ground.custom=next.ground.custom.map(l=>l.id===d.target?copy:l);return next;}const count=d.stroke.points.length,last=d.stroke.points[count-1],key=count+':'+last.x+':'+last.y;if(d.blockerPreviewKey===key)return d.blockerPreview;const incremental=!d.line&&d.blockerPreviewRaw,stroke=Object.assign({},d.stroke,{edgeTolerance:0,points:incremental?d.stroke.points.slice(Math.max(0,d.blockerPreviewCount-1)):d.stroke.points});d.blockerPreviewRaw=M.previewBlockerStroke(incremental?d.blockerPreviewRaw:map,d.target,stroke);d.blockerPreview=d.stroke.edgeTolerance&&Array.isArray(d.blockerPreviewRaw.blockerMask)?Object.assign({},d.blockerPreviewRaw,{blockerMask:Blockers.simplifyMask(d.blockerPreviewRaw.blockerMask,d.stroke.edgeTolerance)}):d.blockerPreviewRaw;d.blockerPreviewCount=count;d.blockerPreviewKey=key;return d.blockerPreview;}
 function maskStroke(map,id,stroke){const found=editableImage(map,id);if(!found)throw Error('Select a placed image first.');const o=found.object,l=found.layer,local=clone(stroke);local.points=local.points.map(p=>M.flipPoint(o,M.toLocal(o,M.toLocal(l.transform,p))));local.size/=(l.transform&&l.transform.scale||1)*(o.scale||1);if(!o.mask)o.mask=[];o.mask.push(local);}

 function renameLayer(id,ground){const layer=ground?M.groundLayers(values()).find(l=>l.id===id):M.layerOf(values(),id);let input;modal('Rename layer',d=>{input=field(d,'Name',layer.name||id,()=>{});},()=>edit(m=>{const name=input.value.trim();if(!name)throw Error('Enter a layer name.');(ground?M.groundLayer(m,id):M.layerOf(m,id)).name=name;},true));}
 function layerDrag(row,layer,ground){row.draggable=!layer.locked&&!layer.hidden;row.dataset.ground=String(ground);row.title='Drag to reorder. Ctrl+click the name to select its contents and expand. Right-click for layer actions.';row.querySelector('.world-layer-name').draggable=row.draggable;}
 function treeContext(){return Object.assign(currentContext(),{tab:state.tab,version:state.snap&&state.snap.version});}
 function treeEnabled(){return !stageMode&&!state.closed&&state.active&&!!state.snap&&!state.loading&&!state.snap.busy&&!state.drag&&!activeDialog&&state.tab!=='Blockers';}
 function treeLayer(id,ground,map){return (ground?M.groundLayers(map||values()):(map||values()).layers).find(l=>l.id===id);}
 function beginTreeDrag(entry){
  const source=treeLayer(entry.kind==='layer'?entry.id:entry.layerId,entry.ground);if(!source||source.id==='foundation')throw Error('Choose an editable layer.');M.assertEditable(source);
  const ids=entry.kind==='layer'?(entry.ground?source.images||[]:source.objects).map(o=>o.id):!state.layerSelection&&state.selection.includes(entry.id)?state.selection.slice():[entry.id];
  if(entry.kind==='object')for(const id of ids){const found=Selection.entry(values(),id);if(!found||found.ground!==entry.ground||found.layer.id==='foundation')throw Error('Select objects from the current tab.');M.assertEditable(found.layer);}
  state.layerSelection=entry.kind==='layer';state.selection=ids;state.tool='select';if(entry.ground)state.ground=source.id;else state.layer=source.id;
  const selected=new Set(ids);
  for(const name of layerList.querySelectorAll('.world-object-name')){
   const active=selected.has(name.parentNode.dataset.object);
   name.classList.toggle('active',active);name.setAttribute('aria-pressed',String(active));
  }
  for(const name of layerList.querySelectorAll('.world-layer-name'))name.classList.toggle('active',name.parentNode.dataset.layer===source.id);
  renderRight();draw();return Object.assign({},entry,{ids});
 }
 function acceptTreeDrop(payload,target){const layer=treeLayer(target.kind==='layer'?target.targetId:target.targetLayerId,target.ground);if(!layer||layer.id==='foundation'||payload.ground!==target.ground||payload.kind!==target.kind)return false;if(payload.kind==='layer'&&payload.id===target.targetId)return false;return !layer.locked&&!layer.hidden;}
 function commitTreeDrop(payload,target,stamp){return edit(map=>{
  if(!treeEnabled()||JSON.stringify(treeContext())!==stamp)throw Error('The map changed while dragging. Review the layers and try again.');
  const next=payload.kind==='layer'?LayerOrder.moveLayer(map,{id:payload.id,ground:payload.ground,targetId:target.targetId,position:target.position}):LayerOrder.moveObjects(map,{ids:payload.ids,ground:payload.ground,targetLayerId:target.targetLayerId,targetObjectId:target.targetObjectId,position:target.position});
  Object.assign(map,next);const id=payload.kind==='layer'?payload.id:target.targetLayerId;if(payload.ground)state.ground=id;else state.layer=id;state.selection=payload.ids.slice();state.layerSelection=payload.kind==='layer';if(payload.kind==='object')state.expanded[(payload.ground?'g:':'o:')+id]=true;if(state.solo)state.solo={id,ground:payload.ground};
 },true);}
 function expandTreeDrop(id,ground){const row=Array.from(layerList.querySelectorAll('[data-layer]')).find(row=>row.dataset.layer===id),layer=treeLayer(id,ground);if(!row||!layer)return;const key=(ground?'g:':'o:')+id;state.expanded[key]=true;const expander=row.querySelector('.world-expander');expander.textContent='▾';expander.setAttribute('aria-expanded','true');const group=row.parentNode;if(!group.querySelector('.world-object-list')){const scroll=layerList.scrollTop;group.appendChild(layerChildren(layer,ground));layerList.scrollTop=scroll;}}
 if(!stageMode)layerTreeDrag=LayerDrag.create(layerList,{context:treeContext,enabled:treeEnabled,begin:beginTreeDrag,accept:acceptTreeDrop,commit:commitTreeDrop,expanded:(id,ground)=>!!state.expanded[(ground?'g:':'o:')+id]||!!state.layerSearch,expand:expandTreeDrop,error:error=>message(error.message,true),end:flushShared});
 function setLayerFlag(id,ground,key,value){return edit(map=>{const layer=ground?M.groundLayer(map,id):M.layerOf(map,id);layer[key]=value;});}
 function layerVisibility(row,layer,ground){
  const hidden=!!layer.hidden,label=hidden?'Show layer':'Hide layer',control=button(row,'',()=>setLayerFlag(layer.id,ground,'hidden',!hidden));
  control.className='world-layer-action';control.title=label;control.setAttribute('aria-label',label);
  control.innerHTML='<svg viewBox="0 0 24 24"><path d="M2 12Q12 0 22 12Q12 24 2 12Z"/><circle cx="12" cy="12" r="3"/>'+(hidden?'<path d="M3 3L21 21"/>':'')+'</svg>';
 }
 function roadContext(){return state.biome==='all'?state.map&&state.map.biome:state.biome;}
 function pairedRoad(asset){const library=state.catalog&&state.catalog.library||[];return Terrain.roadPair(asset||library.find(a=>a.id===state.asset),library,roadContext());}
 function rememberRoadSettings(){if(stageMode||state.tab!=='Ground'||state.tool!=='paint'||state.paintMode!=='road'||!state.roadFamily)return;state.roadPreferences[state.roadFamily]={width:state.size,edgeScale:state.edgeScale,edgeSmoothing:state.edgeSmoothing,edgeStyle:state.edgeStyle};}
 function configureRoad(asset){if(stageMode||state.paintMode!=='road')return;const library=state.catalog&&state.catalog.library||[],source=asset||library.find(a=>a.id===state.asset),pair=pairedRoad(source);if(!pair)return;const family=pair.surface.id;if(state.roadFamily===family)return;const defaults=Terrain.roadDefaults(source,library,roadContext()),settings=Object.assign({},defaults,state.roadPreferences[family]||{});state.roadFamily=family;state.size=Math.max(5,Math.min(1500,settings.width));state.edgeScale=settings.edgeScale;state.edgeSmoothing=settings.edgeSmoothing;state.edgeStyle=settings.edgeStyle;state.edgeExterior=defaults.edgeExterior;}
 function assetTable(){return state.assetTable||(state.assetTable=Object.fromEntries(state.catalog.library.map(a=>[a.id,a])));}
 function focusBounds(bounds){if(!bounds){fit();return;}const width=Math.max(70,bounds.maxX-bounds.minX+70),height=Math.max(70,bounds.maxY-bounds.minY+70);state.zoom=Math.max(.04,Math.min(4,view.clientWidth/width,view.clientHeight/height));state.pan={x:-(bounds.minX+bounds.maxX)/2*state.zoom,y:(bounds.minY+bounds.maxY)/2*state.zoom};draw();}
 function focusObjects(ids){focusBounds(Selection.bounds(values(),ids,assetTable()));}
 function objectMenuTarget(id){
  const ids=new Set(state.selection.includes(id)?state.selection:[id]);
  const objects=Selection.entries(values(),false).filter(({object})=>ids.has(object.id));
  return objects.length?{objects}:null;
 }
 function editObjectSettings(objects,update){
  return edit(map=>{
   const entries=Selection.index(map);
   const selected=objects.map(({object,layer})=>{
    const found=entries.get(object.id);
    if(!found||found.ground||found.layer.id!==layer.id)throw Error('A selected object moved or was removed. Select it again.');
    M.assertEditable(found.layer);
    if(found.object.locked||found.object.hidden)throw Error('Show and unlock every selected object to edit it.');
    return found;
   });
   selected.forEach(update);
  },true);
 }
 function setObjectDepth(objects,mode){
  return editObjectSettings(objects,({object})=>{
   if(mode==='layer')delete object.renderDepth;
   else object.renderDepth=mode;
  });
 }
 function revealSelectedLayers(){
  if(!state.selection.length)return;
  const ground=state.tab==='Ground',selected=new Set(state.selection);
  for(const layer of ground?groundLayers(values()):values().layers){
   const items=(ground?layer.images:layer.objects)||[];
   if(items.some(object=>selected.has(object.id)))state.expanded[(ground?'g:':'o:')+layer.id]=true;
  }
 }
 function revealSelectedRow(id){
  if(!state.selection.includes(id))return;
  const row=layerList.querySelector('[data-object="'+CSS.escape(id)+'"]');
  if(!row)return;
  const rect=row.getBoundingClientRect(),viewport=layerList.getBoundingClientRect();
  const offset=rect.top-viewport.top-layerList.clientTop,height=layerList.clientHeight;
  if(offset<0||offset+rect.height>height)layerList.scrollTop+=offset-(height-rect.height)/2;
 }
 function selectLayerObject(found,event,reveal=false){
 state.layerSelection=false;
 if(event&&(event.shiftKey||event.ctrlKey||event.metaKey))state.selection=state.selection.includes(found.object.id)?state.selection.filter(id=>id!==found.object.id):state.selection.concat(found.object.id);
 else state.selection=[found.object.id];
 if(found.ground)state.ground=found.layer.id;else state.layer=found.layer.id;if(state.solo)state.solo={id:found.layer.id,ground:!!found.ground};
  state.tool='select';revealSelectedLayers();renderRight();renderLayerPane(reveal?found.object.id:undefined);draw();canvas.focus({preventScroll:true});
}
 function setSolo(solo){state.solo=solo;if(solo){if(solo.ground)state.ground=solo.id;else state.layer=solo.id;const map=Selection.soloMap(values(),solo);state.selection=state.selection.filter(id=>{const found=Selection.entry(map,id);return found&&!found.layer.hidden&&(!found.ground||found.layer.opacity!==0);});}state.layerSelection=false;render();}
 function layerChildren(layer,ground,selected=new Set(state.selection)){
  const children=el('div',undefined,'world-object-list'),id=(ground?'g:':'o:')+layer.id,objects=ground?layer.images||[]:layer.objects||[],query=(state.layerSearch||'').trim().toLowerCase(),layerMatch=(layer.name||layer.id).toLowerCase().includes(query),limit=state.layerLimits[id]||100;
  const selectedObject=o=>!state.layerSelection&&selected.has(o.id);
  const matches=objects.filter(o=>layerMatch||(o.name||'').toLowerCase().includes(query)||selectedObject(o)).reverse();
  const shown=matches.filter((o,index)=>index<limit||selectedObject(o));
  for(const o of shown){const item=el('div',undefined,'world-object-row');item.dataset.object=o.id;item.dataset.ownerLayer=layer.id;item.dataset.ground=String(ground);item.draggable=!layer.locked&&!layer.hidden&&!o.locked&&!o.hidden;item.title='Drag to move the selection into another layer or reorder it. Shift-click to select several objects.';
   const a=assetTable()[o.assetId];if(a){const image=el('img');if(a.colorShift)image.onload=()=>{const prepared=Paint.prepareImage(image,a);image.onload=null;image.src=prepared.toDataURL();};image.src=pictures.url(a.url,a.sha256);image.loading='lazy';image.draggable=false;item.appendChild(image);}
   const name=button(item,o.name||o.id,()=>{},selected.has(o.id));name.className+=' world-object-name';name.draggable=item.draggable;name.onclick=e=>selectLayerObject({object:o,layer,ground},e);name.setAttribute('aria-pressed',String(selected.has(o.id)));name.title=(o.name||o.id)+(ground?'':' · Right-click for depth and shadows');
   if(!ground){
    objectMenu.bind(item,()=>objectMenuTarget(o.id));
    const badge=ObjectMenu.badge(root.ownerDocument,layer,o);if(badge)item.appendChild(badge);
   }
   const grounded=ground||M.isGroundObject(layer,o),depth=el('span',grounded?'G':'D','world-object-depth');
   depth.dataset.depth=grounded?'ground':'world';
   depth.title=(grounded?'Grounded':'Depth')+(ground?'':o.renderDepth?' · Object override':' · Layer or object preset');
   item.appendChild(depth);
   const focus=button(item,'⊙',()=>focusObjects([o.id]));focus.className='world-small-action';focus.setAttribute('aria-label','Focus object '+(o.name||o.id));children.appendChild(item);
  }
  if(shown.length<matches.length)button(children,'Show more ('+(matches.length-shown.length)+')',()=>{state.layerLimits[id]=limit+100;renderLayerPane();});const strokes=ground?(layer.strokes||[]).length:0;if(strokes)note(children,paintSummary(layer)+' · Select the layer to move its painted content.');if(!objects.length&&!strokes)note(children,'This layer is empty. Drop objects on its group name.');return children;
 }
 function renderLayerPane(revealId){if(stageMode||!state.snap||state.tab==='Blockers')return;if(layerTreeDrag)layerTreeDrag.cancel();objectMenu.close(false);const scroll=layerList.scrollTop,keepLayerFocus=state.layerSelection&&document.activeElement&&document.activeElement.tagName==='BUTTON'&&layersPane.contains(document.activeElement);layerHeading.textContent=state.tab==='Ground'?'Ground layers':'Object layers';layerHeading.title='Drag groups to reorder. Drag objects between groups or above/below siblings. Higher layers draw in front. Within each layer, lower ground pivots draw in front.';layerActions.textContent='';const ground=state.tab==='Ground',list=ground?groundLayers(values()):values().layers,query=(state.layerSearch||'').trim().toLowerCase(),selected=new Set(state.selection);soloExit.hidden=!state.solo;layerSearch.value=state.layerSearch||'';
 button(layerActions,ground?'+ Ground layer':'+ Layer',()=>edit(m=>{if(ground){const next=M.createGroundLayer(m,null,state.ground);Object.assign(m,next);state.ground=m.ground.custom[m.ground.custom.length-1].id;state.expanded['g:'+state.ground]=true;}else{const next=M.createLayer(m);Object.assign(m,next);state.layer=m.layers[m.layers.length-1].id;state.expanded['o:'+state.layer]=true;}state.layerSearch='';state.selection=[];state.layerSelection=true;}));
 const selectedLayer=list.find(l=>l.id===(ground?state.ground:state.layer)),deleteLayer=button(layerActions,'Delete layer',deleteSelectedLayer);deleteLayer.disabled=!selectedLayer||!!selectedLayer.locked;deleteLayer.title=selectedLayer&&selectedLayer.locked?'Unlock this layer before deleting it.':'Delete the selected layer and its contents (Del / Ctrl+D). Undo restores them together.';
 layerList.textContent='';let visible=0;for(const layer of list.slice().reverse()){const objects=ground?layer.images||[]:layer.objects||[],layerMatch=(layer.name||layer.id).toLowerCase().includes(query);if(query&&!layerMatch&&!objects.some(o=>(o.name||'').toLowerCase().includes(query)||!state.layerSelection&&selected.has(o.id)))continue;visible++;const group=el('div',undefined,'world-layer-group'),row=el('div',undefined,'world-row world-layer'),id=(ground?'g:':'o:')+layer.id;row.dataset.layer=layer.id;
 const name=layer.name||layer.id;
 const label=button(row,name,()=>{},(ground?state.ground:state.layer)===layer.id);
 label.classList.add('world-layer-name');label.onclick=event=>selectParent(layer,ground,event);
 label.title=name+(layer.locked?' · Locked':'')+' · Ctrl+click to expand · Right-click for layer actions';
 const expand=button(row,state.expanded[id]||query?'▾':'▸',()=>{state.expanded[id]=!state.expanded[id];renderLayerPane();});
 expand.className='world-expander';expand.setAttribute('aria-label','Expand '+name);expand.setAttribute('aria-expanded',String(!!(state.expanded[id]||query)));row.insertBefore(expand,label);
 const count=el('span',String(objects.length+(ground?(layer.strokes||[]).length:0)),'world-count');
 count.title=ground?objects.length+' images · '+paintSummary(layer):objects.length+' objects';
 row.appendChild(count);layerDrag(row,layer,ground);layerVisibility(row,layer,ground);objectMenu.bind(row,{layer,ground});
 if(ground){
  const depth=el('span','G','world-layer-depth');depth.dataset.depth='ground';depth.title='Grounded';row.appendChild(depth);
 }else{
  const badge=ObjectMenu.badge(root.ownerDocument,layer);if(badge)row.insertBefore(badge,count);
  const mode=ObjectMenu.layerDepthMode(layer),depth=button(row,mode.indicator,()=>objectMenu.open(null,{layer,depthOnly:true},depth));
  depth.className='world-layer-depth';depth.dataset.depth=mode.value;depth.disabled=!!(layer.locked||layer.hidden);
  depth.title=mode.label+' · '+(depth.disabled?'Show and unlock this layer to change its depth.':'Choose layer depth.');
  depth.setAttribute('aria-label','Layer depth for '+name+' · '+mode.label);depth.setAttribute('aria-haspopup','menu');
 }
 const focus=button(row,'⊙',()=>focusObjects(objects.map(o=>o.id)));
 focus.className='world-small-action';focus.title='Focus layer';focus.setAttribute('aria-label','Focus layer '+name);group.appendChild(row);
 if(state.expanded[id]||query)group.appendChild(layerChildren(layer,ground,selected));layerList.appendChild(group);}
 if(!visible)note(layerList,'No matching layers or objects.');if(keepLayerFocus){const row=Array.from(layerList.querySelectorAll('[data-layer]')).find(n=>n.dataset.layer===(ground?state.ground:state.layer));if(row)row.querySelector('.world-layer-name').focus({preventScroll:true});}layerList.scrollTop=scroll;if(revealId)revealSelectedRow(revealId);}


 const note=(parent,text,warning)=>parent.appendChild(el('p',text,warning?'world-note world-warn':'world-note'));
 function section(parent,title){parent.appendChild(el('h3',title));return parent;}
 function modal(title,body,action,label){
 const context=currentContext(),previous=document.activeElement,overlay=el('div',undefined,'world-modal'),dialog=el('div'),heading=el('h3',title),errorBox=el('p',undefined,'world-note world-warn');
 const parent=activeDialog;let busy=false,dispose;
 dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.tabIndex=-1;heading.id='world-dialog-'+(++dialogSerial);dialog.setAttribute('aria-labelledby',heading.id);
 dialog.appendChild(heading);overlay.appendChild(dialog);
 const close=()=>{if(busy)return;if(typeof dispose==='function'){dispose();dispose=null;}overlay.remove();if(activeDialog&&activeDialog.overlay===overlay)activeDialog=parent&&parent.overlay.isConnected?parent:null;if(previous&&previous.isConnected)previous.focus({preventScroll:true});};
 dispose=body(dialog);root.appendChild(overlay);activeDialog={overlay,close,dispose:()=>{if(typeof dispose==='function'){dispose();dispose=null;}}};errorBox.hidden=true;errorBox.setAttribute('role','alert');dialog.appendChild(errorBox);
 const actions=el('div',undefined,'world-actions');dialog.appendChild(actions);
 const cancel=button(actions,action?'Cancel':'Close',close);
 const applyButton=action?button(actions,label||'Apply to draft',async()=>{
  if(busy)return;
  if(!isCurrent(context)){errorBox.hidden=false;errorBox.textContent='The document changed. Close this dialog and review the current document.';return;}
  busy=true;const buttons=Array.from(actions.querySelectorAll('button'));buttons.forEach(b=>b.disabled=true);errorBox.hidden=true;
  try{for(const input of dialog.querySelectorAll('input[data-model-value]')){if(input.disabled)continue;if(input.type==='number'&&(input.dataset.invalidNumeric||String(input.value).trim()===''||input.validity&&input.validity.badInput||!Number.isFinite(Number(input.value))))throw Error('Enter a valid number for '+(input.closest('label')&&input.closest('label').querySelector('span')||{textContent:'this field'}).textContent+'.');const pending=input.type==='checkbox'?String(input.checked)!==input.dataset.modelValue:input.value!==input.dataset.modelValue;if(pending&&typeof input.onchange==='function'&&await input.onchange()===false)throw Error('Correct the highlighted value before applying this change.');}await action(dialog);busy=false;close();}
  catch(error){if(!state.closed){errorBox.hidden=false;errorBox.textContent=error.message||String(error);message(errorBox.textContent,true);}}
  finally{busy=false;buttons.forEach(b=>b.disabled=false);}
 },true):null;
 overlay.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
  if(event.key!=='Tab')return;
  const list=Array.from(dialog.querySelectorAll('button,input,select,textarea,[tabindex]')).filter(n=>!n.disabled&&n.tabIndex>=0&&n.getClientRects().length);
  if(!list.length){event.preventDefault();dialog.focus();return;}
  const at=list.indexOf(document.activeElement),next=event.shiftKey?(at<=0?list.length-1:at-1):(at<0||at===list.length-1?0:at+1);
  event.preventDefault();list[next].focus();
 });
 const focus=dialog.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled])');(focus||dialog).focus({preventScroll:true});
 return {dialog,close,applyButton};
}

 function currentContext(){return {key:currentKey(),serial:loadSerial};}
 function isCurrent(context){return !state.closed&&context.key===currentKey()&&context.serial===loadSerial;}
 function flushShared(){if(pendingShared&&state.active&&!state.closed&&!state.drag&&!(layerTreeDrag&&layerTreeDrag.active())&&!state.loading){pendingShared=false;changed();}}
 function stageCanvasReady(){return !stageMode||!!(state.snap&&state.map&&!state.loading&&state.map.id===values().mapId);}
 function updateDocumentBusy(){if(!stageMode)return;root.setAttribute('aria-busy',String(!!state.loading));for(const control of root.querySelectorAll('.world-main button,.world-main input,.world-main select,.world-main textarea,.world-stage-header-actions button,.world-wave-overview input')){if(state.loading){if(control.dataset.loadingDisabled===undefined)control.dataset.loadingDisabled=String(control.disabled);control.disabled=true;}else if(control.dataset.loadingDisabled!==undefined){control.disabled=control.dataset.loadingDisabled==='true';delete control.dataset.loadingDisabled;}}}
 function updateStageMapNotice(){if(!stageMapNotice)return;const blocked=!stageCanvasReady();stageMapNotice.hidden=!blocked;if(!blocked)return;stageMapNotice.textContent='';const error=state.mapLoadError&&state.mapLoadError.id===values().mapId;stageMapNotice.appendChild(el('p',state.loading?'Loading stage…':error?'The map could not be loaded. '+state.mapLoadError.message:'Loading map…'));if(error&&!state.loading)button(stageMapNotice,'Retry map load',()=>{state.mapLoadError=null;ensureStageMap();});}
 function ensureStageMap(){if(!stageMode||!state.snap||state.loading)return;const id=values().mapId;if(state.map&&state.map.id===id){if(stageMapRequest){mapRequestSerial++;stageMapRequest=null;}state.mapLoadError=null;return;}if(state.mapLoadError&&state.mapLoadError.id===id)return;if(stageMapRequest&&stageMapRequest.id===id&&isCurrent(stageMapRequest.context))return;const context=currentContext(),serial=++mapRequestSerial;stageMapRequest={id,context,serial};updateStageMapNotice();stageMapRequest.promise=options.ipc('world-load',{key:'map:'+id}).then(snapshot=>{if(!isCurrent(context)||serial!==mapRequestSerial||values().mapId!==id)return;if(!snapshot.value||snapshot.value.id!==id)throw Error('The returned map does not match this stage.');stageMapRequest=null;state.mapLoadError=null;setMap(snapshot.value);renderer.clear();pictures.clear();render();fit();}).catch(error=>{if(!isCurrent(context)||serial!==mapRequestSerial)return;stageMapRequest=null;state.mapLoadError={id,message:error.message};updateStageMapNotice();message(error.message,true);});}

 function viewSelection(){
  if(!state.snap||!state.map||stageMode&&values().mapId!==state.map.id)return null;
  return stageMode?{mapId:state.map.id,stageId:values().id}:{mapId:state.map.id};
 }
 function notifyView(){if(state.active&&options.onView)options.onView(viewSelection());}
 function setMap(map){state.map=map;const entry=map&&state.catalog&&state.catalog.maps.find(item=>item.id===map.id);if(entry){entry.name=map.name;entry.biome=map.biome;}frozenBlockers=map?(M.hasGlobalBlockers(map)?map.blockerMask:M.mapBlockerRegions(map)):null;notifyView();}
 function mapView(map){return !M.hasGlobalBlockers(map)&&frozenBlockers?Object.assign({},map,{blockerMask:frozenBlockers}):map;}
 function syncCatalog(catalog,force){
  if(state.closed||!catalog)return;
  const before=state.catalog&&JSON.stringify((state.catalog.library||[]).map(a=>[a.id,a.name,a.url,a.sha256,a.width,a.height,a.nativeScale]));
  state.catalog=catalog;state.catalog.images=state.catalog.images||{};state.assetTable=null;state.groupPreview=null;
  const after=JSON.stringify((catalog.library||[]).map(a=>[a.id,a.name,a.url,a.sha256,a.width,a.height,a.nativeScale]));
  if(paletteUI&&(force||before!==after))paletteUI.key=null;
  if(force){pictures.clear();renderer.clear();buildingRenderer.clear();Paint.clearMasks();picking.clear();state.groupPreview=null;}
 }
 async function refreshWorld(){
  const key=currentKey();return enqueue(async()=>{
   if(state.closed||currentKey()!==key)return;
   const snap=await options.ipc('world-refresh',{key,version:state.snap.version}),catalog=await options.ipc('world-catalog');
   const placement=await readPlacementUpdate(catalog,snap.value.id);
   if(state.closed||currentKey()!==key)return;
   syncCatalog(catalog,true);if(stageMode)state.buildingPlacements=await options.ipc('world-building-placements');if(stageMode)setMap((await options.ipc('world-load',{key:'map:'+snap.value.mapId})).value);
   applyPlacementUpdate(placement);apply(snap,snap.key!==key);if(snap.key!==key)fit();
  },true);
 }
 async function startPreview(){
  const context=currentContext();state.previewBusy=true;renderTop();message('Baking a muted isolated draft preview…');
  try{
   await state.pending;if(!isCurrent(context))return;
   const result=await options.ipc('world-preview',{key:context.key,version:state.snap.version,owner:previewOwner});
   if(!isCurrent(context)){await options.ipc('world-preview-close',{owner:previewOwner});return;}
   state.previewOpen=true;message(result.message);
  }finally{state.previewBusy=false;if(!state.closed)renderTop();}
 }
 async function closePreview(){await options.ipc('world-preview-close',{owner:previewOwner});state.previewOpen=false;if(!state.closed)renderTop();}


 function pathHit(p,insertOnLine){
  const graph=placementStage().graphs.find(g=>g.id===state.graph);
  if(!graph)return null;
  let nearest=null,distance=15/state.zoom;
  for(const node of graph.nodes){
   const gap=Math.hypot(node.x-p.x,node.y-p.y);
   if(gap<distance){nearest=node;distance=gap;}
  }
  const nodeHit=nearest?{target:'node:'+nearest.id}:null;
  if(nodeHit&&(!insertOnLine||distance<=8/state.zoom))return nodeHit;
  const nodes=new Map(graph.nodes.map(node=>[node.id,node]));
  let hit=null;distance=8/state.zoom;
  for(const edge of graph.edges){
   const from=nodes.get(edge.from),to=nodes.get(edge.to);
   if(!from||!to)continue;
   const dx=to.x-from.x,dy=to.y-from.y,length=dx*dx+dy*dy;
   if(!length)continue;
   const fraction=Math.max(0,Math.min(1,((p.x-from.x)*dx+(p.y-from.y)*dy)/length));
   const gap=Math.hypot(from.x+fraction*dx-p.x,from.y+fraction*dy-p.y);
   if(gap<distance){hit={target:'edge:'+edge.id,graphId:graph.id,edge,fraction};distance=gap;}
  }
  return hit||nodeHit;
 }
 function stageHit(p){const radius=15/state.zoom,stage=placementStage();
  if(state.tab==='Spawns'){
   const markers=stageSelectionPoints().filter(marker=>Math.hypot(marker.point.x-p.x,marker.point.y-p.y)<radius);
   return (markers.find(marker=>state.selection.includes(marker.id))||markers[0]||{}).id||null;
  }
  if(state.tab!=='Buildings')return null;
  for(const marker of barracksSpawnMarkers().reverse())if(Math.hypot(marker.layout.position.x-p.x,marker.layout.position.y-p.y)<=13/state.zoom)return 'barracks-spawn:'+marker.building.id;
  const placements=previewBuildings().map(building=>({building,y:building.y})).concat(stage.specials.filter(offer=>offer.enabled!==false||state.selection.includes('special:'+offer.id)).map(offer=>({offer,y:offer.y}))).sort((a,b)=>BuildingLayers.rank(state.map,b.building&&b.building.renderAfter)-BuildingLayers.rank(state.map,a.building&&a.building.renderAfter)||a.y-b.y);
  for(const {building,offer} of placements){
   if(building){
    const records=artworkRecords(building),record=records[0];
    if(record&&record.step&&M.pointInPolygon(M.toBuildingLocal(building,p),record.step))return 'purchase:'+building.id;
    if(records.some(model=>buildingRenderer.hit(building,model,p,state.images,buildingRuntime()))||!record&&Math.hypot(building.x-p.x,building.y-p.y)<Math.max(radius,85*(building.scale||1)))return 'building:'+building.id;
   }else if(Math.hypot(offer.x-p.x,offer.y-p.y)<Math.max(radius,85*(offer.scale||1)))return 'special:'+offer.id;
  }
  return null;
 }
 function stageSelectionPoints(){const stage=placementStage();if(state.tab==='Buildings')return previewBuildings().map(b=>({id:'building:'+b.id,point:b})).concat(stage.specials.filter(o=>o.enabled!==false||state.selection.includes('special:'+o.id)).map(o=>({id:'special:'+o.id,point:o})));if(state.tab==='Spawns')return [{id:'hero',point:stage.hero}].concat(stage.spawns.map(p=>({id:'spawn:'+p.id,point:p})),{id:'tasks-position',point:stageTaskPosition(stage)});if(state.tab==='Paths'){const graph=stage.graphs.find(g=>g.id===state.graph);return graph?graph.nodes.map(n=>({id:'node:'+n.id,point:n})):[];}return [];}
 function editableSelection(ids){
  const map=Selection.soloMap(values(),state.solo);
  for(const id of ids){const found=editablePlacement(map,id);if(!found)continue;M.assertEditable(found.layer);if(found.object.locked||found.object.hidden)throw Error('Show and unlock every selected object before editing it.');}
 }
 function sweepDelete(d,p){
  const map=Selection.soloMap(d.working,state.solo),removed=new Set(),assets=assetTable();
  for(const item of visibleSceneryOrder(map).slice().reverse())if(picking.segment(item.o,item.layer,d.last,p,assets,state.images))removed.add(item.o.id);
  if(removed.size){
   for(const layer of d.working.layers)layer.objects=layer.objects.filter(o=>!removed.has(o.id));
   state.snap.value=d.working;state.map=d.working;state.selection=state.selection.filter(id=>!removed.has(id));draw();
  }
  d.last=p;
 }
 function editorKey(event){
  if(state.closed||!state.active||!state.snap||event.defaultPrevented)return;
  if(layerTreeDrag&&layerTreeDrag.active()){if(event.key==='Escape'){event.preventDefault();layerTreeDrag.cancel();}return;}
  const editing=event.target&&(event.target.closest('input,textarea,select')||event.target.isContentEditable);
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='d'){event.preventDefault();event.stopPropagation();if(!activeDialog&&!editing&&!state.loading&&!state.drag)remove();return;}
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){
   event.preventDefault();event.stopPropagation();if(!activeDialog&&!state.drag)save().catch(error=>message(error.message,true));return;
  }
  if(activeDialog||editing)return;
  if((event.ctrlKey||event.metaKey)&&['z','y'].includes(event.key.toLowerCase())){event.preventDefault();event.stopPropagation();if(!state.loading&&!state.drag)action(event.key.toLowerCase()==='y'||event.shiftKey?'redo':'undo').catch(error=>message(error.message,true));return;}
  if(event.target!==canvas)canvas.onkeydown(event);
 }
 function captureFocus(){
  const input=document.activeElement;if(!input||!root.contains(input)||input.closest('.world-modal'))return null;
  const region=input.closest('.world-inspector,.world-side,.world-top,.world-tabs'),label=input.closest('label');
  if(!region||!label)return null;
  const name=label.querySelector('span');if(!name)return null;
  const controls=Array.from(region.querySelectorAll('label')).filter(l=>l.querySelector('span')&&l.querySelector('span').textContent===name.textContent);
  let selection=null;try{selection=[input.selectionStart,input.selectionEnd];}catch(_){}
  return {context:label.dataset.focusContext||focusContext(),entry:label.closest('[data-entry-id]')&&label.closest('[data-entry-id]').dataset.entryId,region:region.className,name:name.textContent,index:controls.indexOf(label),tag:input.tagName,type:input.type,value:input.value,pending:input.tagName==='INPUT'&&input.type!=='checkbox'&&input.dataset.modelValue!==undefined&&input.value!==input.dataset.modelValue,selection};
 }
 function focusContext(){return JSON.stringify([currentKey(),state.tab,state.tool,state.selection,state.ground,state.layer,stageMode?state.graph:null,stageMode?state.wave:null]);}
 function restoreFocus(saved){
  if(!saved||saved.context!==focusContext()||activeDialog||state.closed)return;
  const region=Array.from(root.querySelectorAll('.world-inspector,.world-side,.world-top,.world-tabs')).find(n=>n.className===saved.region);if(!region)return;
  const labels=Array.from(region.querySelectorAll('label')).filter(l=>l.querySelector('span')&&l.querySelector('span').textContent===saved.name&&(!saved.entry||l.closest('[data-entry-id]')&&l.closest('[data-entry-id]').dataset.entryId===saved.entry)),label=labels[saved.entry?0:saved.index],input=label&&label.querySelector(saved.tag.toLowerCase());
  if(!input||input.disabled)return;
  if(saved.pending)input.value=saved.value;
  input.focus({preventScroll:true});if(saved.selection&&saved.selection[0]!==null&&input.setSelectionRange)try{input.setSelectionRange(saved.selection[0],saved.selection[1]);}catch(_){}
 }


 function groundLayers(map){return M.groundLayers(map).filter(l=>l.id!=='foundation');}
 function activeLayer(map,ground){return (ground?groundLayers(map):map.layers).find(l=>l.id===(ground?state.ground:state.layer));}
 function selectParent(layer,ground,event){cancelDrag();if(ground)state.ground=layer.id;else state.layer=layer.id;if(state.solo)state.solo={id:layer.id,ground};state.selection=(ground?layer.images||[]:layer.objects||[]).map(o=>o.id);state.layerSelection=true;state.tool='select';state.groupRequest=(state.groupRequest||0)+1;state.groupId=null;state.groupData=null;state.groupPreview=null;if(event&&(event.ctrlKey||event.metaKey))state.expanded[(ground?'g:':'o:')+layer.id]=true;render();}
 function dragLayer(point,pointerId,clickObject){
  const ground=state.tab==='Ground',layer=activeLayer(values(),ground);
  if(!layer){message('Add a '+(ground?'ground':'object')+' layer first.',true);return;}
  try{M.assertEditable(layer);}catch(error){message(error.message,true);return;}
  state.drag={layer:layer.id,groundLayer:ground,start:point,before:values(),version:state.snap.version,pointerId,clickObject};
 }
 function transformLayer(d){const original=d.groundLayer?M.groundLayer(d.before,d.layer):M.layerOf(d.before,d.layer),layer=d.groundLayer?M.groundLayer(d.working,d.layer):M.layerOf(d.working,d.layer),t=Object.assign({x:0,y:0,scale:1,angle:0},original.transform),g=d.gizmo,r=g.rotation*Math.PI/180,x=(t.x-g.pivot.x)*g.scale,y=(t.y-g.pivot.y)*g.scale;layer.transform=Object.assign({},original.transform,{x:g.pivot.x+x*Math.cos(r)-y*Math.sin(r),y:g.pivot.y+x*Math.sin(r)+y*Math.cos(r),scale:t.scale*g.scale,angle:t.angle+g.rotation});}

 function currentKey(){return state.snap&&state.snap.key;}
 function placementSnapshot(){return stageMode?state.snap:state.placementSnap&&state.placementSnap.value.id===state.placementStage&&state.placementSnap.value.mapId===state.map.id?state.placementSnap:null;}
 function placementStage(){
  const snapshot=placementSnapshot(),value=snapshot&&snapshot.value;
  const drag=state.drag;
  if(!stageMode||!value||!drag?.positions&&!pendingLayoutEdits.length)return value;
  if(!layoutView||layoutView.base!==value){
   let draft=value;
   for(const request of pendingLayoutEdits)if(request.key===snapshot.key)draft=layoutEditOn(draft,request.edit);
   if(drag?.positions)draft=layoutEditOn(draft,{type:'move',moves:drag.positions,graphId:drag.graphId});
   layoutView={base:value,value:draft};
  }
  return layoutView.value;
 }
 function mapStages(){return (state.catalog&&state.catalog.stages||[]).filter(stage=>state.map&&stage.mapId===state.map.id);}
 function clearPlacementPreview(){placementRequestSerial++;state.placementStage=null;state.placementSnap=null;state.placementLoading=false;state.extraImages={};buildingRenderer.clear();}
 async function readPlacementUpdate(catalog,mapId){
  if(stageMode||!state.placementStage)return null;
  const id=state.placementStage,serial=placementRequestSerial,used=(catalog.stages||[]).some(stage=>stage.id===id&&stage.mapId===mapId);
  return {id,serial,snapshot:used?await options.ipc('world-load',{key:'stage:'+id,placementPreview:true}):null};
 }
 function applyPlacementUpdate(update){
  if(!update||update.serial!==placementRequestSerial||update.id!==state.placementStage)return;
  if(!update.snapshot||update.snapshot.value.mapId!==state.map.id){clearPlacementPreview();return;}
  state.placementSnap=update.snapshot;state.placementLoading=false;
 }
 async function showPlacements(id){
  if(stageMode||state.closed||state.loading)return;
  if(id&&!mapStages().some(stage=>stage.id===id))return;
  const context=currentContext(),serial=++placementRequestSerial;
  if(!id){clearPlacementPreview();renderPlacementStages();prepareImages();draw();return;}
  if(state.placementStage!==id)state.placementSnap=null;
  state.placementStage=id;state.placementLoading=true;renderPlacementStages();prepareImages();draw();
  try{
   await state.pending;
   if(!isCurrent(context)||serial!==placementRequestSerial)return;
   const snapshot=await options.ipc('world-load',{key:'stage:'+id,placementPreview:true});
   if(!isCurrent(context)||serial!==placementRequestSerial)return;
   if(snapshot.value.mapId!==state.map.id){const catalog=await options.ipc('world-catalog');if(!isCurrent(context)||serial!==placementRequestSerial)return;clearPlacementPreview();syncCatalog(catalog);renderPlacementStages();prepareImages();draw();message('That stage now uses another map. The map draft is unchanged.');}
   else state.placementSnap=snapshot;
  }catch(error){if(isCurrent(context)&&serial===placementRequestSerial){clearPlacementPreview();renderPlacementStages();prepareImages();draw();message(error.message,true);}}
  finally{if(isCurrent(context)&&serial===placementRequestSerial){state.placementLoading=false;renderPlacementStages();prepareImages();draw();}}
 }
 function renderPlacementStages(){
  if(!placementBar||!state.snap||state.closed)return;
  const stages=mapStages();if(state.placementStage&&!stages.some(stage=>stage.id===state.placementStage))clearPlacementPreview();
  placementBar.textContent='';placementBar.setAttribute('aria-busy',String(!!state.placementLoading));
  const label=el('label',undefined,'world-stage-preview-picker');label.appendChild(el('span','Stage'));placementBar.appendChild(label);
  const choices=[{value:'',label:'Environment only'}].concat(stages.map(stage=>{const name=/^\s*\d+[.)]\s*/.test(stage.name)?stage.name:stage.level+'. '+stage.name;return{value:stage.id,label:name+(stage.dirty?' *':'')};}));
  const picker=select(label,state.placementStage||'',choices,value=>{if(state.loading){picker.value=state.placementStage||'';return;}return showPlacements(value||null);});picker.className='world-stage-preview-select';picker.setAttribute('aria-label','Stages using this map');picker.disabled=!stages.length;
  picker.title=state.placementLoading?'Loading read-only stage placements…':!stages.length?'No stages currently use this map.':state.placementStage?'Read-only stage placements. * marks unsaved stage edits.':'Preview buildings from a stage using this map. Map edits remain in their own draft.';
  for(const option of picker.options){const stage=stages.find(stage=>stage.id===option.value);if(stage){option.dataset.stageId=stage.id;option.title=stage.dirty?'Includes unsaved stage edits. Previewing does not save them.':'Show this stage’s buildings without editing the stage.';}}
  if(state.placementStage){const controls=el('div',undefined,'world-stage-preview-controls');const hall=field(controls,'Hall',state.previewHall,value=>{state.previewHall=value;prepareImages();draw();},[1,2,3,4]);hall.setAttribute('aria-label','Preview hall level');const level=field(controls,'Buildings',state.previewBuildingLevel,value=>{state.previewBuildingLevel=value;prepareImages();draw();},[1,2,3,4]);level.setAttribute('aria-label','Preview building level');level.title='Buildings use their highest available level at or below this selection.';const footprints=field(controls,'Footprints',state.placementFootprints,value=>{state.placementFootprints=value;draw();});footprints.setAttribute('aria-label','Construction footprints');footprints.title='Show construction footprints in the read-only stage preview.';placementBar.appendChild(controls);}
  const status=el('span',state.placementLoading?'Loading…':'','world-stage-preview-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');placementBar.appendChild(status);
 }

 function values(){return state.snap.value;}
 function syncStageName(snap){if(!stageMode||!snap||typeof snap.stageName!=='string')return;const row=(state.catalog.stages||[]).find(row=>row.id===snap.value.id);if(row)row.name=snap.stageName;}
 let documentLoad=Promise.resolve();
 function load(key){documentLoad=loadDocument(key);return documentLoad;}
 async function loadDocument(key){
 if(state.closed)return;assetMenu.close(false);stageMapRequest=null;state.mapLoadError=null;mapRequestSerial++;
 const serial=++loadSerial;state.loading=true;updateDocumentBusy();updateStageMapNotice();rememberRoadSettings();state.roadFamily=null;state.groupRequest=(state.groupRequest||0)+1;cancelDrag();
 if(!stageMode)clearPlacementPreview();
 try{
  await state.pending;
  if(state.closed||serial!==loadSerial)return;
  const snap=await options.ipc('world-load',{key}),map=key.startsWith('map:')?snap.value:(await options.ipc('world-load',{key:'map:'+snap.value.mapId})).value;
  if(state.closed||serial!==loadSerial)return;
  renderer.clear();Paint.clearMasks();pictures.clear();picking.clear();state.assetTable=null;state.solo=null;state.autoBlockerMode=null;state.autoBlockerLayers=null;state.autoBlockerPreview=null;state.autoBlockerPreviewSignature=null;state.lassoPoints=[];state.lassoHover=null;state.layerSearch='';
  state.snap=snap;syncStageName(snap);setMap(map);state.openGatePreviews.clear();state.barracksPreviews.clear();state.selection=[];state.layerSelection=false;state.nav=null;state.groupId=null;state.groupData=null;state.groupPreview=null;
  if(!stageMode){state.biome=state.map.biome;configureRoad();}
  else{state.spawn=snap.value.spawns[0]&&snap.value.spawns[0].id;state.graph=null;}
  state.loading=false;render();fit();
 }catch(error){if(!state.closed&&serial===loadSerial){state.loading=false;render();message(error.message,true);}}
 finally{if(serial===loadSerial){state.loading=false;updateDocumentBusy();updateStageMapNotice();flushShared();}}
}
 function enqueue(action,strict,followCurrent){
 const context=currentContext(),operation=state.pending.catch(()=>{}).then(()=>{if(state.closed)return;if(!followCurrent&&context.key&&currentKey()!==context.key)throw Error('The document changed before this action. Try again in the current document.');return action();});
 state.pending=operation.catch(async error=>{
  if(state.closed)return;
  state.editFailures=(state.editFailures||0)+1;message(error.message,true);
  if(!context.key||currentKey()!==context.key)return;
  try{
   const snap=await options.ipc('world-load',{key:context.key});if(state.closed||currentKey()!==context.key)return;
   if(stageMode){const map=await options.ipc('world-load',{key:'map:'+snap.value.mapId});if(state.closed||currentKey()!==context.key)return;setMap(map.value);}
   apply(snap);message(error.message,true);
  }catch(_){}
 });
 return strict?operation:state.pending;
}
 function edit(fn,strict){
 if(stageMode&&state.loading){const error=Error('Wait for this stage to finish loading before editing.');message(error.message,true);return strict?Promise.reject(error):Promise.resolve();}
 const key=currentKey();
 return enqueue(async()=>{
  if(state.closed||currentKey()!==key)throw Error('The document changed before this edit. Select the object again.');
  const previous=state.snap,before=previous.value,value=clone(before);fn(value);if(stageMode){SpawnBounds.edited(value,before,state.map);StageNames.refreshPaths(value);}
  if(JSON.stringify(value)===JSON.stringify(before)){render();return state.snap;}
  // Renames and rendering settings leave legacy collision representation alone.
  const nameOnly=value.name!==before.name&&JSON.stringify(Object.assign({},before,{name:value.name}))===JSON.stringify(value);
  if(!stageMode&&!nameOnly&&!M.hasGlobalBlockers(before)&&!M.hasGlobalBlockers(value)&&!M.sameMapOutsideRendering(before,value))value.blockerMask=clone(M.mapBlockerRegions(before));
  const request={key,version:previous.version,value};
  if(stageMode){
   request.origin=draftEditOrigin;
   request.previewRevision=previous.buildingPreview?.revision;
  }
  const showDraft=stageMode&&!state.drag;
  try{
   if(showDraft){
    state.snap={...previous,value,dirty:true};state.nav=null;
    refreshSaveButtonState();
    if(state.tab==='Buildings')prepareImages();
    draw();
    if(state.active&&frame!==null)await paintBeforeDraftRequest();
   }
   const result=await options.ipc('world-change',request);
   const snap=withBuildingPreview(result,previous.buildingPreview);
   apply(snap);return snap;
  }catch(error){
   if(showDraft&&!state.closed&&state.snap.value===value){state.snap=previous;render();}
   throw error;
  }
 },strict);
}
 function paintBeforeDraftRequest(){
  // Give the visual edit a frame before the main process starts composing the
  // revisioned reply. A hidden panel can complete the draft without a frame.
  return new Promise(resolve=>{
   let animation=requestAnimationFrame(()=>{animation=requestAnimationFrame(done);});
   const timeout=setTimeout(done,60);
   function done(){cancelAnimationFrame(animation);clearTimeout(timeout);resolve();}
  });
 }
 function withBuildingPreview(snapshot,previous){
  if(!snapshot?.buildingPreviewPatch)return snapshot;
  const {buildingPreviewPatch:patch,...result}=snapshot;
  if(previous?.revision!==patch.baseRevision)throw Error('The stage preview changed. Refresh and try again.');
  const buildings={...previous.buildings,...patch.changed};
  for(const id of patch.removed)delete buildings[id];
  return {...result,buildingPreview:{...patch.metadata,buildings}};
 }
 function refreshWaveEdit(index,changed=true,multipliers=false){
  if(state.closed||state.loading)return;
  if(changed&&state.tab==='Waves'){
   if(multipliers){
    stagePanels.refreshWaveMultipliers(index);
    stagePanels.refreshDraftActions();
    stagePanels.renderValidation();
   }else{
    const active=document.activeElement,focused=top.contains(active)||left.contains(active)?captureFocus():null;
    renderTop();renderLeft();stagePanels.refreshWave(index);restoreFocus(focused);
   }
  }else{
   stagePanels.refreshDraftActions();stagePanels.renderValidation();
  }
  message((state.snap.dirty?'Unsaved draft':'Saved data')+' · Stage layout · '+state.snap.issues.length+' validation issue(s)');
 }
 function editWave(index,fn,strict,{step=false,multipliers=false}={}){
  if(state.loading)return edit(fn,strict);
  const key=currentKey();
  // Join only consecutive step presses on the same wave. Other actions stay
  // in order, and the short window lets the timing row paint before IPC.
  if(step&&waveStepBatch?.tail===state.pending&&waveStepBatch.key===key&&waveStepBatch.index===index&&waveStepBatch.multipliers===multipliers){
   waveStepBatch.edits.push(fn);return waveStepBatch.result;
  }
  const edits=[fn],ready=step&&new Promise(resolve=>setTimeout(resolve,60));
  const result=enqueue(async()=>{
   if(ready)await ready;
   if(waveStepBatch?.edits===edits)waveStepBatch=null;
   if(state.closed||currentKey()!==key)return;
   const previous=state.snap,config=previous.value.config;
   const WaveCfg=config.WaveCfg.slice();
   const draft={...previous.value,config:{...config,WaveCfg}};
   const intermediateWaves=[];
   for(const change of edits){
    const before=WaveCfg[index];
    WaveCfg[index]={...before};
    change(draft);
    if(JSON.stringify(WaveCfg[index])!==JSON.stringify(before))intermediateWaves.push(WaveCfg[index]);
   }
   if(!intermediateWaves.length)return previous;
   const updated=WaveCfg[index]=intermediateWaves.pop();
   state.snap={...previous,value:draft,dirty:true};
   try{
    refreshWaveEdit(index,true,multipliers);
    const request={key,version:previous.version,waveIndex:index,wave:updated,origin:draftEditOrigin};
    if(intermediateWaves.length)request.intermediateWaves=intermediateWaves;
    const result=await options.ipc('world-wave-change',request);
    if(result.key!==key||result.waveIndex!==index||!result.wave)throw Error('The editor returned a different wave.');
    if(state.closed||state.snap.value!==draft)return;
    const {wave,waveIndex,...metadata}=result;
    const changed=JSON.stringify(wave)!==JSON.stringify(updated);
    if(changed)WaveCfg[waveIndex]=wave;
    state.snap={...previous,...metadata,value:draft};
    refreshWaveEdit(index,changed,multipliers);
    return state.snap;
   }catch(error){
    if(!state.closed&&state.snap.value===draft){state.snap=previous;render();}
    throw error;
   }
  },strict);
  if(!step)return result;
  const batch={key,index,multipliers,edits,tail:state.pending};
  waveStepBatch=batch;pendingWaveStepBatches++;refreshSaveButtonState();
  batch.result=result.finally(()=>{
   if(waveStepBatch===batch)waveStepBatch=null;
   pendingWaveStepBatches--;
   if(!state.closed)refreshSaveButtonState();
  });
  return batch.result;
 }
 function apply(s,allowSwitch,layoutEdit){
 if(state.closed||!s)return;
 if(state.snap&&!allowSwitch&&s.key!==currentKey())return;
 if(state.snap&&s.version<state.snap.version)return;
 if(!stageMode&&state.snap&&s.key!==currentKey()){clearPlacementPreview();state.selection=[];state.layerSelection=false;state.solo=null;state.groupId=null;state.groupData=null;state.groupPreview=null;}
 if(stageMode&&state.drag&&(state.drag.wallRotation||state.drag.spawnRadiusScrub||state.drag.barracksSpawn)&&state.drag.initializing){state.snap=s;state.nav=null;return;}
 if(stageMode&&state.drag&&state.drag.ids&&state.drag.before){
  const drag=state.drag,value=layoutEdit?layoutEditOn(state.snap.value,layoutEdit):state.snap.value;
  drag.latestSnapshot=s;if(layoutEdit&&drag.working)drag.working=value;
  state.snap={...s,value};state.nav=null;draw();return;
 }
 state.snap=s;syncStageName(s);
 if(s.value&&s.value.images)Object.assign(state.catalog.images,s.value.images);
 if(s.result&&s.result.placedGroup){state.selection=s.result.selection;state.layer=s.result.layerId;state.expanded['o:'+state.layer]=true;state.solo=null;state.brushCursor=null;state.tool='group';}
 state.nav=null;
 if(layoutEdit){
  if(!state.loading){
   stagePanels.refreshDraftActions();stagePanels.renderValidation();
   if(layoutEdit.type==='move')refreshTransformFields(true);
   message((s.dirty?'Unsaved draft':'Saved data')+' · Stage layout · '+s.issues.length+' validation issue(s)');
  }
  return;
 }
 if(stageMode)notifyView();else setMap(s.value);
 render();
 if(s.result)message(s.result.autoBlockers?(s.result.autoBlockers.changed?'Auto '+(s.result.autoBlockers.op==='erase'?'erased':'painted')+' artwork outline from '+s.result.autoBlockers.layers+' layers in the draft · '+s.result.autoBlockers.verticesAfter+' vertices. Save to apply.':'The selected artwork makes no change to the blocker mask.'):s.result.placedGroup?'Placed group in a new layer. Save applies it to the game.':s.result.warning||(s.result.recovered?'Interrupted save recovered. Review restored sources and remaining drafts.':s.result.saved?'Saved. '+s.result.files.length+' files updated. Backup: '+s.result.backup:'No changes; no files written.'),!!s.result.warning);
 showReplacementNotice();
}
 async function action(name){
 const key=currentKey();return enqueue(async()=>{
  if(state.closed||currentKey()!==key)return;
  const previous=state.snap,request={key,version:previous.version};
  if(stageMode&&(name==='undo'||name==='redo')){
   request.origin=draftEditOrigin;
   request.previewRevision=previous.buildingPreview?.revision;
  }
  const snap=withBuildingPreview(await options.ipc('world-'+name,request),previous.buildingPreview);
  if(name==='discard'||name==='recover')syncCatalog(await options.ipc('world-catalog'),true);
  apply(snap,name==='discard');return snap;
 },true);
}
 function changed(change){
 if(state.closed||!currentKey()||change?.origin&&change.origin===draftEditOrigin)return;
 if(!state.active){pendingShared=true;return;}
 if(state.drag||state.loading||layerTreeDrag&&layerTreeDrag.active()){pendingShared=true;return;}
 if(sharedScheduled)return;
 sharedScheduled=true;
 enqueue(async()=>{
  sharedScheduled=false;if(state.closed)return;
  const context=currentContext();let catalog=stageMode?null:await options.ipc('world-catalog');if(!isCurrent(context))return;
  const removed=!stageMode&&!catalog.maps.some(m=>'map:'+m.id===context.key);
  const snap=await options.ipc('world-load',{key:removed?ViewSelection.documentKey(catalog,'maps'):context.key});if(!isCurrent(context))return;
  if(!removed&&JSON.stringify(snap.globalShadowSettings)===JSON.stringify(state.snap.globalShadowSettings)&&snap.version===state.snap.version&&(snap.unitCatalogRevision||0)===(state.snap.unitCatalogRevision||0)&&(!stageMode||(snap.buildingPreview&&snap.buildingPreview.revision)===(state.snap.buildingPreview&&state.snap.buildingPreview.revision)))return;
  if(!catalog)catalog=await options.ipc('world-catalog');if(!isCurrent(context))return;
  let map;if(stageMode)map=(await options.ipc('world-load',{key:'map:'+snap.value.mapId})).value;
  const placement=await readPlacementUpdate(catalog,snap.value.id);
  if(!isCurrent(context))return;syncCatalog(catalog);if(map)setMap(map);applyPlacementUpdate(placement);apply(snap,removed);if(removed){state.selection=[];state.layerSelection=false;state.solo=null;fit();message('The selected map was deleted. Showing '+snap.value.name+'.');}
 },false,true);
}
 async function save(){
 if(state.closed||!state.active||state.loading||state.drag||activeDialog||state.saveReviewBusy)return;
 const context=currentContext(),failure=state.editFailures||0;state.saveReviewBusy=true;
 try{
  const control=document.activeElement,label=control&&control.closest('label');
  if(control&&root.contains(control)&&control.tagName==='INPUT'&&control.type!=='checkbox'&&control.dataset.modelValue!==undefined&&control.value!==control.dataset.modelValue){
   if(label&&label.dataset.focusContext!==focusContext())return;
   if(typeof control.onchange==='function'&&control.onchange()===false)return;
  }
  await state.pending;if(!isCurrent(context)||!state.active||state.loading||state.drag||activeDialog||failure!==(state.editFailures||0))return;
  if(!state.snap.dirty){message('No changes; no files written.');return;}
  const key=currentKey(),reviewVersion=state.snap.version,shared=stageMode&&state.snap.sharedMapDraft;let includeMap=!!(shared&&!shared.savedMapAvailable);
  const saveIssues=()=>shared?(includeMap?shared.combinedIssues:shared.stageOnlyIssues):state.snap.issues;
  modal('Save '+(stageMode?'stage layout':'shared map'),dialog=>{
   note(dialog,'Changes remain in the draft until you press Save.');if(state.snap.affected.length)note(dialog,'Updates the environment for linked stages: '+state.snap.affected.join(', '));if(!stageMode)budgetDetails(dialog);
   if(shared){
    note(dialog,'Shared map “'+shared.name+'” also has unsaved changes.');
    const scope=field(dialog,'Save shared map changes',includeMap,value=>{includeMap=value;update();});scope.disabled=!shared.savedMapAvailable;scope.style.flex='0 0 auto';scope.style.width='16px';scope.parentNode.querySelector('span').style.flex='1';
    const explanation=el('p',undefined,'world-note'),validation=el('p',undefined,'world-note');dialog.appendChild(explanation);dialog.appendChild(validation);
    function update(){explanation.textContent=includeMap?'Saves this stage and its shared map together in one backed-up transaction. Updates linked stages: '+shared.affected.join(', ')+'.':'Saves this stage using the last saved map. Shared map changes stay in the Maps draft.';const issues=saveIssues();validation.textContent=issues.length?issues.join('\n'):'Validation passed. A revision-checked save will run now.';validation.className='world-note'+(issues.length?' world-warn':'');}update();
   }else if(state.snap.issues.length)note(dialog,state.snap.issues.join('\n'),true);else note(dialog,'Validation passed. Baking and a revision-checked save will run now.');
  },async()=>{
   if(!isCurrent(context))throw Error('The document changed. Review it before saving.');if(saveIssues().length)throw Error('Resolve the validation issues for the selected save scope first.');const saveMap=includeMap;
   return enqueue(async()=>{if(!isCurrent(context))throw Error('The document changed before Save.');if(state.snap.version!==reviewVersion)throw Error('The shared draft changed after this review opened. Close this dialog and review Save again.');message('Baking and saving…');const snap=await options.ipc('world-save',Object.assign({key,version:reviewVersion},saveMap?{includeMap:true}:{}));if(!isCurrent(context))return;syncCatalog(await options.ipc('world-catalog'),true);apply(snap);if(snap.result&&snap.result.saved&&snap.result.sharedMapDraftRetained&&!snap.result.warning)message('Stage saved. Shared map changes remain in Maps as an unsaved draft. Backup: '+snap.result.backup);return snap;},true);
  },'Save');
 }catch(error){message(error.message,true);}finally{state.saveReviewBusy=false;refreshSaveButtonState();}
}
 function renderTop(){
  if(stageMode){stagePanels.top();return;}
  top.textContent='';
  const maps=state.catalog.maps.map(m=>({value:m.id,label:m.name}));
  maps.sort((a,b)=>String(a.label??'').localeCompare(String(b.label??''),'en',{numeric:true,sensitivity:'base'}));
  select(top,values().id,maps,id=>load('map:'+id));
  button(top,'Rename',renameMap);button(top,'New',()=>newMap());button(top,'Duplicate',()=>newMap(values().id));const remove=button(top,'Delete map',deleteMap);remove.className+=' world-map-delete';remove.disabled=!!state.mapDeleteReviewBusy;button(top,'Fit',fit);button(top,state.previewBusy?'Preparing preview…':'Preview draft',startPreview).disabled=!!state.previewBusy;if(state.previewOpen)button(top,'Close preview',closePreview);field(top,'Snap',state.snapGrid,v=>state.snapGrid=Math.max(0,v)).classList.add('world-map-snap');top.appendChild(placementBar);renderPlacementStages();top.appendChild(el('span',undefined,'world-spacer'));button(top,'Undo',()=>action('undo')).disabled=!state.snap.canUndo;button(top,'Redo',()=>action('redo')).disabled=!state.snap.canRedo;button(top,'Refresh',refreshWorld);button(top,'Discard',discard).disabled=!state.snap.dirty;if(state.catalog.recovery)button(top,'Recovery…',()=>modal('Recover authoring data',d=>note(d,'Recover interrupted saves before restoring unsaved drafts. Conflicting external changes are preserved.'),()=>action('recover'),'Recover'));button(top,'Save',save,state.snap.dirty).disabled=!state.snap.dirty;
 }
 function discard(){modal('Discard this draft?',d=>note(d,'This discards only '+currentKey()+'. Other panel drafts are retained.'),()=>action('discard'),'Discard');}
 function showReplacementNotice(){
  const notice=state.replacementNotice;if(!notice||notice.key!==currentKey()||notice.version!==state.snap.version)return;
  message(notice.text,notice.warning||notice.error);if(notice.warning&&!notice.error)status.className='world-status world-warn';
 }
 async function replaceStage(){
  if(!stageMode||state.closed||!state.active||state.loading||state.drag||activeDialog||state.replaceReviewBusy)return;
  const context=currentContext();state.replaceReviewBusy=true;
  try{
  await state.pending;if(!isCurrent(context)||!state.active||state.loading||state.drag||activeDialog)return;
  const destination=state.catalog.stages.find(row=>row.id===values().id)||values(),version=state.snap.version,
   sources=state.catalog.stages.filter(row=>row.id!==destination.id).slice().sort((a,b)=>a.level-b.level),
   previous=sources.filter(row=>row.level<destination.level).pop(),preferred=previous||sources[0];
  if(!preferred)throw Error('Add another stage before replacing stage content.');
  const stageTitle=row=>'Stage '+row.level+' — '+String(row.name||'').replace(/^\s*\d+[.)]\s*/,''),
   sourceTitle=row=>stageTitle(row)+(row.dirty?' · Draft':'');
  let sourceKey='stage:'+preferred.id;const selected=new Set(StagePanels.STAGE_SECTIONS.map(section=>section.value)),formControls=[];
  modal('Replace stage',dialog=>{
   note(dialog,'Copy FROM the selected source stage INTO '+sourceTitle(destination)+'.');
   const picker=field(dialog,'Copy from stage',sourceKey,value=>sourceKey=value,sources.map(row=>({value:'stage:'+row.id,label:sourceTitle(row)})));picker.setAttribute('aria-label','Copy from stage');picker.style.width='100%';picker.parentNode.style.flexWrap='wrap';picker.parentNode.querySelector('span').style.flexBasis='100%';formControls.push(picker);
   section(dialog,'Sections to replace');const controls=[];
   for(const item of StagePanels.STAGE_SECTIONS){const input=field(dialog,item.label,true,value=>{if(value)selected.add(item.value);else selected.delete(item.value);});input.title=item.description;input.setAttribute('aria-label',item.label);input.style.flex='0 0 auto';input.style.width='auto';input.style.margin='0';const caption=input.parentNode.querySelector('span');caption.style.flex='1';input.parentNode.insertBefore(input,caption);controls.push({item,input});formControls.push(input);}
   const actions=el('div',undefined,'world-actions'),chooseAll=value=>{for(const {item,input}of controls){input.checked=value;if(value)selected.add(item.value);else selected.delete(item.value);}};dialog.appendChild(actions);formControls.push(button(actions,'Select all',()=>chooseAll(true)),button(actions,'Clear all',()=>chooseAll(false)));
   note(dialog,'Only checked sections are replaced. Buildings include special offers. Spawn points include the hero start and Tasks position. The current stage keeps its number and name.');
   note(dialog,'The source stage and unchecked sections stay unchanged. Undo (Ctrl+Z) restores this edit; Save applies it to the game.');
   note(dialog,'Unchecked waves stay unchanged. To copy waves from another stage, run Replace stage again with only Waves checked.');
   note(dialog,'Unchecked waves keep their required existing extra spawn points and routes. Their original positions stay unchanged; review placements manually if you change the map.');
  },()=>{
   const source=sourceKey,sections=Object.freeze(StagePanels.STAGE_SECTIONS.filter(section=>selected.has(section.value)).map(section=>section.value));
   if(!sections.length)throw Error('Select at least one section to replace.');
   formControls.forEach(control=>control.disabled=true);
   return enqueue(async()=>{
    if(!isCurrent(context))throw Error('The destination stage changed. Close this dialog and choose the source again.');
    if(state.snap.version!==version)throw Error('The shared draft changed while this dialog was open. Close it and review the replacement again.');
    if(!sources.some(row=>'stage:'+row.id===source))throw Error('Choose a source stage from the list.');
    const snapshot=await options.ipc('world-replace-stage',{key:context.key,sourceKey:source,sections,version});
    if(!isCurrent(context))return;
    const info=snapshot.result&&snapshot.result.replacementInfo||{},details=[],warnings=Array.isArray(info.placementWarnings)?info.placementWarnings.filter(value=>typeof value==='string'&&value):[];
    if(Array.isArray(info.retainedSpawnIds)&&info.retainedSpawnIds.length)details.push('Kept required spawn points: '+info.retainedSpawnIds.join(', ')+'.');
    if(Array.isArray(info.retainedGraphIds)&&info.retainedGraphIds.length)details.push('Kept required routes: '+info.retainedGraphIds.join(', ')+'.');
    if(warnings.length)details.push('Placement review: '+warnings.join(' '));
    const summary=snapshot.version===version?'Selected sections already match. No changes were made.':'Replaced selected sections in this draft. Undo restores them; Save applies them.',notice={key:context.key,version:snapshot.version,text:summary+(details.length?' '+details.join(' '):''),warning:!!warnings.length,error:false};state.replacementNotice=notice;
    state.selection=[];state.connect=null;state.tool='select';state.waveSpawnFilter='all';apply(snapshot);
    try{const catalog=await options.ipc('world-catalog');if(isCurrent(context)){syncCatalog(catalog,true);render();}}catch(error){notice.text+=' Stage list refresh failed: '+error.message;notice.error=true;}
    if(isCurrent(context))showReplacementNotice();
    return snapshot;
   },true).finally(()=>formControls.forEach(control=>{if(control.isConnected)control.disabled=false;}));
  },'Replace stage');
  }finally{state.replaceReviewBusy=false;}
 }
 function newPath(){const spawnId=state.spawn;return edit(stage=>{const spawn=stage.spawns.find(p=>p.id===spawnId)||stage.spawns.find(p=>p.enabled!==false);if(!spawn)throw Error('Add a spawn in the Spawns tab first.');const base=M.newSpawn(Object.assign({},stage,{nextSpawn:stage.nextSpawn}),spawn),graph=base.graphs[base.graphs.length-1];graph.id=uniqueId(stage.graphs,'path-');graph.spawnIds=[spawn.id];graph.nameFromSpawns=true;stage.graphs.push(graph);state.graph=graph.id;state.spawn=spawn.id;state.selection=[];});}
 function insertPathNode(id){const graph=state.graph;return edit(stage=>{const selected=PathEditor.insertNode(stage,graph,id);if(state.graph===graph&&state.tab==='Paths')state.selection=['node:'+selected];});}
 function insertPathPointOnEdge({graphId,edge,fraction}){
  return edit(stage=>{
   const selected=PathEditor.insertOnEdge(stage,graphId,edge,fraction);
   if(state.graph===graphId&&state.tab==='Paths')state.selection=['node:'+selected];
  });
 }
 function removePathNode(id){const graph=state.graph;return edit(stage=>{const next=PathEditor.removeNode(stage,graph,id);if(state.graph===graph&&state.tab==='Paths')state.selection=next?['node:'+next]:[];});}
 function renameMap(){
  const previous=values().name;let input;
  modal('Rename map',dialog=>{input=field(dialog,'Name',previous,()=>{});note(dialog,'Save the map to keep its new name.');input.select();},()=>{
   const name=input.value.trim();if(!name)throw Error('Enter a map name.');
   return edit(map=>{if(map.name!==previous)throw Error('The map name changed. Reopen Rename to use its current name.');map.name=name;},true);
  },'Apply to draft');
 }
 async function deleteMap(){
  if(stageMode||state.closed||!state.active||state.loading||state.drag||activeDialog||state.mapDeleteReviewBusy)return;
  const context=currentContext();state.mapDeleteReviewBusy=true;
  try{
   await state.pending;if(!isCurrent(context)||state.loading||activeDialog)return;
   const version=state.snap.version,plan=await options.ipc('world-map-inspect',{key:context.key,version});
   if(!isCurrent(context)||activeDialog)return;
   modal('Delete map',dialog=>{
    note(dialog,'Delete “'+plan.map.name+'”? This removes the map and its generated artwork. Shared Environment assets remain available.');
    if(plan.map.dirty)note(dialog,'Unsaved changes in this map will also be discarded.',true);
    for(const reason of plan.blocked)note(dialog,reason,true);
    if(!plan.blocked.length&&plan.map.saved)note(dialog,'A backup will be saved before deletion.');
   },plan.blocked.length?null:()=>enqueue(async()=>{
    if(!isCurrent(context)||state.snap.version!==version)throw Error('The shared draft changed. Close this dialog and review Delete map again.');
    if(state.previewOpen||state.previewBusy)await closePreview();
    const snap=await options.ipc('world-map-delete',{key:context.key,version,token:plan.token});
    if(!isCurrent(context))return;syncCatalog(await options.ipc('world-catalog'),true);state.selection=[];state.layerSelection=false;state.solo=null;state.groupId=null;state.groupData=null;state.groupPreview=null;apply(snap,true);fit();
    message(snap.result.warning||'Deleted “'+plan.map.name+'”.'+(snap.result.backup?' Backup: '+snap.result.backup:''),!!snap.result.warning);
   },true),'Delete map');
  }finally{state.mapDeleteReviewBusy=false;if(!state.closed&&state.snap)renderTop();}
 }
 function newMap(copy){
 let name,biome;modal(copy?'Duplicate map':'New map',d=>{name=field(d,'Name',copy?values().name+' copy':'New map',()=>{});biome=select(d,state.biome==='all'?'forest':state.biome,M.BIOMES,()=>{});},()=>enqueue(async()=>{
  const snap=await options.ipc('world-create',{version:state.snap.version,name:name.value,biome:biome.value,copy});
  if(state.closed)return;syncCatalog(await options.ipc('world-catalog'),true);state.solo=null;state.selection=[];state.groupRequest=(state.groupRequest||0)+1;apply(snap,true);fit();
 },true));
}
 function renderTabs(){
  tabs.textContent='';rail.textContent='';rail.hidden=stageMode;
  if(stageMode){splitters.show(state.tab==='Waves');stagePanels.tabs();return;}
  for(const name of ['Ground','Decoration','Blockers'])button(tabs,name==='Decoration'?'Objects':name,()=>{
   rememberRoadSettings();state.roadFamily=null;cancelDrag();
   state.groupRequest=(state.groupRequest||0)+1;state.tab=name;state.layerSelection=false;
   if(name==='Decoration'){
    if(['field','roads'].includes(state.category))state.category='all';
    if(!Terrain.objectAsset(state.catalog.library.find(a=>a.id===state.asset)))state.asset=null;
   }
   if(name==='Ground'){
    if(!['all','field','roads','shadows'].includes(state.category))state.category='all';
    if(!Terrain.groundAsset(state.catalog.library.find(a=>a.id===state.asset)))state.asset=null;
   }
   state.tool=name==='Blockers'?'pan':'select';
   if(name==='Ground')configureRoad();
   if(name==='Blockers')state.showBlockers=true;
   state.selection=[];state.layerSearch='';state.solo=null;state.groupId=null;state.groupData=null;state.groupPreview=null;render();
  },state.tab===name);
  const tools=state.tab==='Blockers'?['pan','block','unblock','polygon']:['select','pan','layer',...(state.tab==='Ground'?['paint','erase',...(shadowBrush()?[]:['ground-image']),'delete']:['place','image-erase','image-restore','delete'])];
  for(const tool of tools)toolButton(tool,{select:'Select / move (V)',pan:'Hand / pan (H)',layer:'Move whole layer',paint:'Paint (B)',erase:'Soft Eraser (E)','ground-image':'Place image','image-erase':'Soft Eraser','image-restore':'Restore mask',delete:'Delete Object (Del / Ctrl+D)',place:'Place one (T)',block:'Paint blocker (R)',unblock:'Erase blocker (E)',polygon:'Polygon Lasso (L)'}[tool],()=>{
   rememberRoadSettings();if(tool!=='paint')state.roadFamily=null;
   cancelDrag();state.groupRequest=(state.groupRequest||0)+1;state.tool=tool;
   if(tool==='paint'&&state.tab==='Ground')configureRoad();
   state.autoBlockerMode=null;state.lassoPoints=[];state.lassoHover=null;
   if(['block','unblock'].includes(tool))state.showBlockers=true;
   if(tool==='erase'&&shadowBrush())state.eraseTarget='layer';
   else if(tool==='erase'&&M.groundImage(values(),state.selection[0]))state.eraseTarget='image';
   render();
  });
  if(state.tab==='Blockers')return;
  field(tabs,'Blockers',state.showBlockers,v=>{state.showBlockers=v;renderTabs();draw();});
  if(state.tab==='Decoration'){
   const group=el('div',undefined,'world-depth-visibility');
   group.setAttribute('role','group');group.setAttribute('aria-label','Scenery visibility');
   tabs.appendChild(group);
   for(const [depth,label] of [['ground','Show Grounded'],['world','Show Depth']]){
    const input=field(group,label,depthVisibility[depth],value=>{depthVisibility[depth]=value;draw();});
    input.parentNode.title='Filter scenery in the map preview.';
   }
  }
 }

 function assetDialog(asset,operation){
  return enqueue(async()=>{
   const context=currentContext(),plan=await options.ipc('world-asset-inspect',{key:context.key,version:state.snap.version,assetId:asset.id});
   if(!isCurrent(context))return;
   const problems=operation==='delete'?(plan.blocked||[]).concat((plan.draftKeys||[]).length?['Save or discard these drafts first: '+plan.draftKeys.join(', ')]:[]):[];
   let input;const title=operation==='rename'?'Rename asset':problems.length?'Cannot delete asset':'Delete asset from project';
   modal(title,d=>{
    if(operation==='rename'){input=field(d,'Name',plan.asset.name,()=>{});note(d,'Updates the asset name in Ground and Objects. Existing placements keep their own names.');}
    else{
     note(d,'Delete “'+plan.asset.name+'” and its source image from this project?');
     note(d,(plan.totalPlacements||0)+' placements and '+(plan.totalStrokes||0)+' brush strokes will be removed. Affected saved maps will be rebuilt.');
     for(const map of plan.maps||[])note(d,'Map: '+(map.name||map.id)+(map.foundation?' · foundation fill':''));
     for(const group of plan.groups||[])note(d,'Saved group: '+(group.name||group.id));
     for(const problem of problems)note(d,typeof problem==='string'?problem:problem.message||String(problem),true);
    }
   },problems.length?null:()=>enqueue(async()=>{
    const request={key:context.key,version:state.snap.version,assetId:asset.id,token:plan.token};if(operation==='rename')request.name=input.value.trim();
    const snap=await options.ipc(operation==='rename'?'world-asset-rename':'world-asset-delete',request);
    if(!isCurrent(context))return;
    syncCatalog(await options.ipc('world-catalog'),true);pictures.clear();state.groupRequest=(state.groupRequest||0)+1;state.groupData=null;state.groupPreview=null;if(state.tool==='group'){state.tool='select';state.groupId=null;}
    if(!state.catalog.library.some(a=>a.id===state.asset)){state.asset=null;state.tool='select';state.roadFamily=null;}
    apply(snap);const warning=snap.result&&snap.result.warning;message(warning||(operation==='rename'?'Asset name saved.':'Asset deleted from the project.'),!!warning);
   },true),operation==='rename'?'Save name':'Delete from project');
  },true);
 }

 function palette(){if(state.tab==='Ground'&&state.catalog.library.some(asset=>asset.id===state.asset&&asset.animatedObject)){state.asset=null;state.tool='select';}if(!paletteUI){const query=el('input');query.type='search';query.placeholder='Find asset…';query.oninput=()=>{state.query=query.value;renderPalette();};const holder=el('div'),biome=select(holder,state.biome,['all'].concat(M.BIOMES),v=>{rememberRoadSettings();state.biome=v;configureRoad();renderPalette();renderRight();prepareImages();draw();}),category=select(holder,state.category,['all','field','roads','grass','trees','bushes','rocks','cliffs','water','details','shadows','custom'],v=>{state.category=v;renderPalette();}),filters=el('div',undefined,'world-actions'),all=button(filters,'All assets',()=>{state.favoriteOnly=false;renderPalette();}),favorites=button(filters,'★ Favorites',()=>{state.favoriteOnly=true;renderPalette();}),grid=el('div',undefined,'world-grid');grid.id='world-palette';paletteUI={query,biome,category,filters,all,favorites,grid,key:null,scroll:{},tab:null};}if(paletteUI.tab)paletteUI.scroll[paletteUI.tab]=paletteUI.grid.scrollTop;const scroll=paletteUI.scroll[state.tab]||0;paletteUI.tab=state.tab;paletteUI.query.value=state.query;paletteUI.biome.value=state.biome;const categories=state.tab==='Ground'?['all','field','roads','shadows']:['all','grass','trees','bushes','rocks','cliffs','water','animations','details','shadows','custom'];if(!categories.includes(state.category))state.category='all';paletteUI.category.textContent='';for(const value of categories)paletteUI.category.appendChild(option(value,value));paletteUI.category.value=state.category;[paletteUI.query,paletteUI.biome,paletteUI.category,paletteUI.filters].forEach(n=>{if(n.parentNode!==left)left.appendChild(n);});if(state.tab!=='Ground')renderLibraryShelf();else if(state.libraryShelf)state.libraryShelf.details.remove();if(paletteUI.grid.parentNode!==left)left.appendChild(paletteUI.grid);renderPalette();paletteUI.grid.scrollTop=scroll;}
 function renderPalette(){if(!paletteUI)return;const grid=paletteUI.grid,favorites=new Set(collections().favorites),signature=JSON.stringify([state.biome,state.category,state.query,state.tab,!!state.favoriteOnly,state.favoriteOnly?Array.from(favorites):null,state.catalog.library.map(a=>[a.id,a.name,a.url,a.category,a.biomes,a.paletteLast,a.paletteHidden,a.paletteHiddenBiomes,a.brush,a.colorShift])]);paletteUI.all.classList.toggle('active',!state.favoriteOnly);paletteUI.favorites.classList.toggle('active',!!state.favoriteOnly);const stars=()=>{for(const b of grid.querySelectorAll('[data-asset]'))b.classList.toggle('active',b.dataset.asset===state.asset&&!state.groupId);for(const b of grid.querySelectorAll('[data-favorite]')){const on=favorites.has(b.dataset.favorite);b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));b.title=on?'Remove from Favorites':'Add to Favorites';}};if(signature===paletteUI.key){stars();return;}paletteUI.key=signature;assetMenu.close(false);grid.textContent='';const assets=Terrain.sortPalette(state.catalog.library.filter(a=>Terrain.inPalette(a,state.tab,state.biome)&&(!state.favoriteOnly||favorites.has(a.id))&&(state.biome==='all'||a.biomes.includes(state.biome))&&(state.category==='all'||state.category===a.category)&&a.name.toLowerCase().includes(state.query.toLowerCase())));for(const a of assets){const card=el('div',undefined,'world-asset-card'),b=button(card,'',()=>{state.groupRequest=(state.groupRequest||0)+1;state.groupId=null;state.groupData=null;state.groupPreview=null;rememberRoadSettings();state.asset=a.id;if(shadowBrush())state.eraseTarget='layer';if(state.tab==='Ground')state.paintMode=Terrain.isRoad(a)&&pairedRoad(a)?'road':'texture';state.tool=state.tab==='Ground'?(a.brush?'paint':state.tool==='ground-image'?'ground-image':'paint'):'place';if(state.tab==='Ground'&&state.paintMode==='road')configureRoad(a);else state.roadFamily=null;render();},state.asset===a.id);b.className+=' world-asset';b.dataset.asset=a.id;assetMenu.bind(b,a);const img=el('img');if(a.category==='shadows')img.className='world-shadow-thumbnail';if(a.colorShift)img.onload=()=>{const colored=Paint.prepareImage(img,a);img.onload=null;img.src=colored.toDataURL();};img.src=pictures.url(a.url,a.sha256);img.loading='lazy';b.appendChild(img);b.appendChild(el('span',a.name));b.title=a.name+' · '+a.width+' × '+a.height+' · '+a.category+(a.builtin?' · Built-in animated object':' · Right-click to rename or delete');const star=button(card,'☆',()=>enqueue(async()=>apply(await options.ipc('world-favorite',{key:currentKey(),version:state.snap.version,assetId:a.id}))));star.className='world-favorite';star.dataset.favorite=a.id;star.setAttribute('aria-label','Favorite '+a.name);grid.appendChild(card);}stars();if(!assets.length)note(grid,state.favoriteOnly?'Mark assets with ☆ to add them to Favorites.':'No matching assets.');}
 function drawThumbnail(target,sprites,origin){const c=el('canvas');c.width=140;c.height=130;const g=c.getContext('2d');target.appendChild(c);const paint=()=>{const list=sprites||[];if(!list.length)return;const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};for(const s of list){const x=s.matrix[4],y=s.matrix[5],w=s.width*Math.hypot(s.matrix[0],s.matrix[1]),h=s.height*Math.hypot(s.matrix[2],s.matrix[3]);bounds.minX=Math.min(bounds.minX,x-w/2);bounds.maxX=Math.max(bounds.maxX,x+w/2);bounds.minY=Math.min(bounds.minY,y-h/2);bounds.maxY=Math.max(bounds.maxY,y+h/2);}const scale=Math.min(130/(bounds.maxX-bounds.minX),120/(bounds.maxY-bounds.minY));g.clearRect(0,0,c.width,c.height);g.setTransform(scale,0,0,-scale,70-(bounds.minX+bounds.maxX)/2*scale,65+(bounds.minY+bounds.maxY)/2*scale);Paint.sprites(g,list,state.images);};sprites.forEach(s=>ensureImage(s.frame,paint));paint();}
 function renderLeft(){if(stageMode){stagePanels.left();return;}if(state.tab!=='Blockers')palette();else{if(paletteUI&&paletteUI.tab){paletteUI.scroll[paletteUI.tab]=paletteUI.grid.scrollTop;paletteUI.tab=null;}left.textContent='';}}
 function buildingPalette(parent){const grid=el('div',undefined,'world-grid');parent.appendChild(grid);for(const b of (state.buildings||[]).filter(b=>!b.special)){const item=button(grid,'',()=>{state.buildingAsset=b.catalogId;state.buildingVariant=null;state.tool='building';state.selection=[];render();},state.tool==='building'&&state.buildingAsset===b.catalogId);item.oncontextmenu=event=>{event.preventDefault();if(state.tool==='building')cancelBuildingPlacement();};item.className+=' world-asset';if(!b.special&&state.catalog.buildingLooks[b.kind]&&state.catalog.buildingLooks[b.kind].image){const img=el('img');img.src=state.catalog.buildingLooks[b.kind].image;img.loading='lazy';item.appendChild(img);}else drawThumbnail(item,b.sprites);item.title=b.name;item.appendChild(el('span',b.name));}}
 function decorationOrder(map){if(orderCache&&orderCache.layers===map.layers&&!(state.drag&&state.drag.working))return orderCache.list;const list=Paint.objectOrder(map);orderCache={layers:map.layers,list};return list;}
 function filterDepth(){return state.tab==='Decoration'&&(!depthVisibility.ground||!depthVisibility.world);}
 function visibleSceneryOrder(map){
  const order=decorationOrder(map);
  return filterDepth()?order.filter(item=>depthVisibility[item.flat?'ground':'world']):order;
 }
 function visibleScenery(map){
  if(!filterDepth())return map;
  const layers=map.layers.map(layer=>{
   const objects=layer.objects.filter(object=>depthVisibility[M.isGroundObject(layer,object)?'ground':'world']);
   return objects.length===layer.objects.length?layer:Object.assign({},layer,{objects});
  });
  return Object.assign({},map,{layers});
 }
 function selectedObject(){if(!stageMode&&state.layerSelection)return null;const id=state.selection[0];if(!id)return null;if(!stageMode){const ground=M.groundImage(values(),id);if(ground)return {object:ground.object,groundLayer:ground.layer,layer:ground.layer};for(const layer of values().layers){const object=layer.objects.find(o=>o.id===id);if(object)return {object,layer};}return null;}const [kind,key]=selectionParts(id),stage=placementStage();if(kind==='hero'||kind==='tasks-position')return {object:stageEntity(stage,id),kind};if(kind==='spawn')return {object:stage.spawns.find(x=>x.id===Number(key)),kind};if(kind==='purchase'){const building=stage.buildings.find(x=>x.id===Number(key));return building?{object:Object.assign({name:'Purchase field — '+building.name},purchaseCenter(building)),building,kind}:null;}if(kind==='barracks-spawn'){const building=stage.buildings.find(b=>b.id===Number(key)&&b.kind===3),layout=building&&barracksSpawnLayout(building);return layout?{object:Object.assign({name:'Squad destination — '+building.name},layout.position),building,kind}:null;}if(kind==='building'||kind==='special')return {object:stageEntity(stage,id),kind};if(kind==='node'){const g=stage.graphs.find(g=>g.id===state.graph);return {object:g&&g.nodes.find(n=>n.id===key),kind,graph:g};}if(kind==='edge'){const g=stage.graphs.find(g=>g.id===state.graph);return {object:g&&g.edges.find(e=>e.id===key),kind,graph:g};}return null;}
 function patchSelected(name,value){const ids=state.selection.slice(),graphId=state.graph;return edit(v=>{if(!stageMode){for(const id of ids){const found=editablePlacement(v,id);if(found)M.assertEditable(found.layer);}for(const l of v.layers)for(const o of l.objects)if(ids.includes(o.id))o[name]=value;for(const l of M.groundLayers(v))for(const o of l.images||[])if(ids.includes(o.id))o[name]=value;}else for(const id of ids){const [kind,key]=selectionParts(id);
  if(kind==='tasks-position'){
   if(name==='x'||name==='y'){const point=stageTaskPosition(v);if(point[name]!==value)setStageTaskPosition(v,Object.assign({},point,{[name]:value}));}
   continue;
  }
  const o=kind==='edge'?(v.graphs.find(g=>g.id===graphId)||{edges:[]}).edges.find(n=>n.id===key):stageEntity(v,id,graphId);if(o)o[name]=value;
 }});}

 function collections(){return state.snap&&state.snap.collections||state.catalog&&state.catalog.collections||{groups:[],favorites:[],dirty:false};}
 function libraryCommand(action,data){const key=currentKey();return enqueue(async()=>{if(currentKey()!==key)throw Error('Select the source map again.');const snap=await options.ipc('world-library-action',Object.assign({key,version:state.snap.version,action},data));apply(snap);if(action==='capture'){state.libraryOpen=true;renderLeft();message('Group added to the library draft. Use Save library to keep it with this project.');}},true);}
 function captureGroup(whole){let name,source;const ids=state.selection.slice(),layerId=state.layer;modal('Create reusable scenery group',d=>{name=field(d,'Name',(M.layerOf(values(),layerId).name||'Scenery')+' group',()=>{});source=field(d,'Source',whole?'layer':'selection',()=>{},[{value:'selection',label:'Selected objects'},{value:'layer',label:'Whole current layer'}]);note(d,'Saves scenery independently of the map-wide collision mask. Placed copies can be edited independently.');},()=>libraryCommand('capture',{name:name.value,ids,layerId:source.value==='layer'?layerId:null,includeBlockers:false}),'Create group draft');}
 function saveLibrary(){modal('Save reusable group library',d=>{note(d,'Saves groups and their required source images with this project. Map placements and player progress are unchanged.');},()=>enqueue(async()=>{const snap=await options.ipc('world-library-save',{key:currentKey(),version:state.snap.version});syncCatalog(await options.ipc('world-catalog'));apply(snap);},true),'Save library');}
 function manageGroup(group){modal('Saved group',d=>{let name=field(d,'Name',group.name,()=>{});button(d,'Rename in library draft',async()=>{await libraryCommand('rename',{id:group.id,name:name.value});});button(d,'Delete from library draft',()=>modal('Delete saved group?',x=>note(x,'Placed copies stay on their maps. Library Undo can restore this entry.'),()=>libraryCommand('delete',{id:group.id}),'Delete group'));});}
 async function chooseGroup(id){
 const request=state.groupRequest=(state.groupRequest||0)+1,context=currentContext(),tab=state.tab,tool=state.tool;
 const result=await options.ipc('world-group-get',{id});
 if(!isCurrent(context)||request!==state.groupRequest||tab!==state.tab||tool!==state.tool)return;
 state.groupId=id;state.groupData=result.group;state.groupPreview=null;state.groupScale=1;state.groupAngle=0;Object.assign(state.catalog.images,result.images);state.selection=[];state.tool='group';render();
}
 function groupPreview(){if(!state.groupData)return null;const group=state.groupData,ids=new Set();for(const o of group.objects)if(o.legacy)for(const s of o.legacy.sprites)ids.add(s.frame);else ids.add(o.assetId);const ready=Array.from(ids).map(id=>{const i=state.images[id]&&state.images[id].image;return id+':'+(i&&i.complete&&i.naturalWidth||0);}).join('|'),angle=state.groupAngle||0,key=JSON.stringify([group.id,ready,angle]);if(state.groupPreview&&state.groupPreview.key===key)return state.groupPreview;const b=group.bounds,w=Math.max(1,b.maxX-b.minX),h=Math.max(1,b.maxY-b.minY),scale=Math.min(1,384/w,384/h),c=Paint.canvas(Math.max(1,Math.ceil(w*scale)),Math.max(1,Math.ceil(h*scale))),g=c.getContext('2d');g.setTransform(scale,0,0,-scale,-b.minX*scale,b.maxY*scale);const layer={objects:group.objects,transform:{angle}};for(const {o} of Paint.objectOrder({layers:[layer]}))Paint.object(g,o,{transform:{}},state.images);state.groupPreview={key,canvas:c,bounds:b};return state.groupPreview;}
 function drawGroupGhost(){if(stageMode||state.tool!=='group'||!state.groupData||!state.brushCursor)return;const preview=groupPreview(),p=snapped(state.brushCursor);ctx.save();ctx.translate(p.x,p.y);ctx.rotate((state.groupAngle||0)*Math.PI/180);ctx.scale(state.groupScale||1,state.groupScale||1);ctx.globalAlpha=.55;if(preview){const b=preview.bounds;ctx.translate(b.minX,b.maxY);ctx.scale((b.maxX-b.minX)/preview.canvas.width,-(b.maxY-b.minY)/preview.canvas.height);ctx.drawImage(preview.canvas,0,0);}ctx.restore();}
 function renderLibraryShelf(){if(!state.libraryShelf){const details=el('details',undefined,'world-library-shelf'),heading=el('summary'),body=el('div');details.appendChild(heading);details.appendChild(body);details.ontoggle=()=>state.libraryOpen=details.open;state.libraryShelf={details,heading,body};}const ui=state.libraryShelf,info=collections();ui.details.open=!!state.libraryOpen;ui.heading.textContent='Saved groups · '+info.groups.length+(info.dirty?' · draft':'');ui.body.textContent='';if(info.dirty||info.canUndo||info.canRedo){const actions=el('div',undefined,'world-actions');if(info.dirty){button(actions,'Save library',saveLibrary);button(actions,'Discard library',()=>modal('Discard library draft?',d=>note(d,'Map drafts are preserved.'),()=>libraryCommand('discard'),'Discard'));}if(info.canUndo)button(actions,'Undo library',()=>libraryCommand('undo'));if(info.canRedo)button(actions,'Redo library',()=>libraryCommand('redo'));ui.body.appendChild(actions);}if(state.tab==='Decoration'){if(state.selection.length&&!state.layerSelection)button(ui.body,'Save selection as group…',()=>captureGroup(false));else{const layer=activeLayer(values(),false);if(layer&&layer.objects.length)button(ui.body,'Save layer as group…',()=>captureGroup(true));}for(const group of info.groups){const row=el('div',undefined,'world-group-row'),main=button(row,'',()=>chooseGroup(group.id),state.groupId===group.id);main.className+=' world-group-card';main.dataset.group=group.id;const asset=state.catalog.library.find(a=>a.id===group.assetId)||state.catalog.images[group.frame];if(asset){const img=el('img');img.src=pictures.url(asset.url,asset.sha256);img.loading='lazy';main.appendChild(img);}main.appendChild(el('span',group.name));main.appendChild(el('small',group.objects+' objects'+(group.blockers?' · blockers':'')));const settings=button(row,'⋯',()=>manageGroup(group));settings.setAttribute('aria-label','Manage group '+group.name);ui.body.appendChild(row);}if(!info.groups.length)note(ui.body,'Save selected scenery or a whole layer here, then place it on another map.');}else note(ui.body,'Open Objects to save or place scenery groups.');if(ui.details.parentNode!==left||ui.details.nextSibling!==paletteUI.grid)left.insertBefore(ui.details,paletteUI.grid.parentNode===left?paletteUI.grid:null);}
 function mapBudget(){return Budget.estimate(values(),assetTable(),Object.assign({},state.catalog.images,values().images||{}));}
 function budgetDetails(parent){const value=mapBudget();note(parent,Budget.describe(value));note(parent,value.groundTextures+' baked ground textures · '+value.atlasPages+' object atlas pages · '+value.legacyTextures+' existing scenery textures.');for(const warning of value.warnings)note(parent,warning,true);note(parent,'Uncompressed map texture estimate. Units, buildings, UI, driver overhead and platform compression are separate.');return value;}
 function showBudget(){modal('Map cost estimate',budgetDetails);}
 function paintSummary(layer){const records=layer.strokes||[],groups=records.filter(s=>s.mode==='merged').length,strokes=records.length-groups;return [groups?groups+' paint group'+(groups===1?'':'s'):'',strokes?strokes+' brush stroke'+(strokes===1?'':'s'):''].filter(Boolean).join(' · ')||'0 brush strokes';}
 function mergePaintButton(parent,id){const layer=M.groundLayer(values(),id),merge=button(parent,'Merge brush strokes',()=>edit(m=>Object.assign(m,M.mergeGroundStrokes(m,id))));merge.disabled=(layer.strokes||[]).length<2||!!layer.locked||!!layer.hidden;merge.title='Combine this layer’s brush strokes into one paint group. Appearance and draw order stay the same. Undo restores the individual strokes. Save applies the draft.';}
 function setLayerDepth(id,mode){
  return edit(map=>{
   const layer=M.layerOf(map,id);
   M.assertEditable(layer);
   if(mode===M.layerRenderDepth(layer))return;
   if(mode===(layer.depth||'auto')&&(mode!=='ground'||!layer.objects.some(o=>o.legacy&&!o.animationPreset)))delete layer.renderDepth;
   else layer.renderDepth=mode;
  });
 }
 function mapLayerDepth(layer){
  const mode=ObjectMenu.layerDepthMode(layer);
  const control=field(right,'Layer depth',mode.value,value=>setLayerDepth(layer.id,value),ObjectMenu.layerDepthModes);
  control.disabled=!!(layer.locked||layer.hidden);
  note(right,mode.help+(mode.value==='ground'&&layer.objects.some(o=>o.buildingOverlap==='front'&&!o.renderDepth)?' Objects in front of buildings keep their depth when they use the layer setting.':''));
 }
 function mapLayerControls(ground){const id=ground?state.ground:state.layer,layer=(ground?groundLayers(values()):values().layers).find(l=>l.id===id);if(!layer){section(right,'No '+(ground?'ground':'object')+' layer');note(right,'Use '+(ground?'+ Ground layer':'+ Layer')+' in the Layers panel to add a layer.');return;}const change=fn=>edit(m=>{const next=ground?M.groundLayer(m,id):M.layerOf(m,id);M.assertEditable(next);fn(next,m);});section(right,layer.name||id);const t=layer.transform||{x:0,y:0,scale:1,angle:0};for(const key of ['x','y','scale','angle'])field(right,'Layer '+key,t[key],v=>change(l=>{if(!l.transform)l.transform={x:0,y:0,scale:1,angle:0};l.transform[key]=v;}));if(ground){slider(right,'Layer opacity',layer.opacity===undefined?1:layer.opacity,v=>change(l=>l.opacity=v),true);field(right,'Blend',layer.blend||'source-over',v=>change(l=>l.blend=v),['source-over','multiply','overlay','screen']);}else mapLayerDepth(layer);if(state.layerSelection)note(right,ground?'Whole ground layer selected. Drag to move its images and brush strokes.':(layer.objects||[]).length+' objects selected. Drag to move the whole layer.');const actions=el('div',undefined,'world-actions');right.appendChild(actions);if(ground)mergePaintButton(actions,id);for(const delta of [-1,1])button(actions,delta<0?'Layer down':'Layer up',()=>{if(ground)return edit(m=>{const order=m.ground.order||(m.ground.order=M.fixedGround.slice()),at=order.indexOf(id),to=Math.max(1,Math.min(order.length-1,at+delta));order.splice(at,1);order.splice(to,0,id);});return reorderLayer(delta);});button(actions,'Duplicate layer',()=>edit(m=>{if(ground){const next=M.createGroundLayer(m,(layer.name||id)+' copy',id),copy=next.ground.custom[next.ground.custom.length-1],newId=copy.id;Object.assign(copy,clone(layer),{id:newId,name:(layer.name||id)+' copy'});for(const o of copy.images||[])o.id='ground-image-'+next.nextObject++;Object.assign(m,next);state.ground=newId;}else{const copy=clone(M.layerOf(m,id));copy.id='layer-'+m.nextLayer++;copy.pinned=false;copy.name+=' copy';copy.transform=Object.assign({x:0,y:0,scale:1,angle:0},copy.transform);copy.transform.x+=30;for(const o of copy.objects)o.id='object-'+m.nextObject++;m.layers.push(copy);state.layer=copy.id;}state.selection=[];state.layerSelection=true;}));const remove=button(actions,'Delete layer',deleteSelectedLayer);remove.disabled=!!layer.locked;remove.title='Delete this layer and its contents (Del / Ctrl+D).';}

 function mapSettings(){modal('Map settings',d=>{field(d,'Name',values().name,v=>edit(m=>m.name=v));field(d,'Biome',values().biome,v=>edit(m=>m.biome=v),M.BIOMES);for(const key of ['width','height'])field(d,'Artwork '+key,values().size[key],v=>edit(m=>m.size[key]=Math.round(v)));for(const key of ['width','height'])field(d,'Playable '+key,values().playable[key],v=>edit(m=>m.playable[key]=Math.round(v)));note(d,'These settings remain a draft until Save.');});}
 function mapImageControls(selected){
  if(!selected||!selected.object)return;
  if(selected.layer&&(selected.layer.hidden||selected.layer.locked)){note(right,'Show and unlock this layer to edit its objects.');return;}
  const o=selected.object;
  section(right,o.name||'Selected image');
  field(right,'Name',o.name,v=>patchSelected('name',v));
  for(const key of ['x','y','scale','angle'])if(o[key]!==undefined)field(right,key==='scale'?'Image scale':key,o[key],v=>patchSelected(key,v));
  field(right,'Flip X',!!o.flipX,v=>patchSelected('flipX',v));
  field(right,'Flip Y',!!o.flipY,v=>patchSelected('flipY',v));
  if(o.assetId){slider(right,'Image opacity',o.opacity===undefined?1:o.opacity,v=>patchSelected('opacity',v),true);if((o.mask||[]).length)button(right,'Clear mask',()=>patchSelected('mask',[]));}
  if(!selected.groundLayer){
   const {objects}=objectMenuTarget(o.id),depth=o.renderDepth||'layer';
   const mixed=!objects.every(({object})=>(object.renderDepth||'layer')===depth);
   const modes=mixed?[{value:'mixed',label:'Mixed selection'},...ObjectMenu.depthModes]:ObjectMenu.depthModes;
   const input=field(right,'Object depth',mixed?'mixed':depth,v=>{if(v!=='mixed')return setObjectDepth(objects,v);},modes);
   input.disabled=objects.some(({layer,object})=>layer.locked||layer.hidden||object.locked||object.hidden);
   if(objects.length===1&&depth==='layer')note(right,M.isGroundObject(selected.layer,o)?'Uses Grounded from the layer or object preset.':'Uses Depth from the layer or object preset.');
   field(right,'Layer',selected.layer.id,v=>edit(m=>Object.assign(m,M.moveObjectToLayer(m,o.id,v))),values().layers.map(l=>({value:l.id,label:l.name})));
   if(!o.legacy)for(const key of ['x','y'])field(right,'Ground '+key,(o.ground||{})[key]||0,v=>patchSelected('ground',Object.assign({},o.ground,{[key]:v})));
  }
  button(right,'Duplicate object',duplicate);
  button(right,'Delete entire object',remove);
 }
 function cancelPolygon(){state.lassoPoints=[];state.lassoHover=null;renderRight();draw();}
 function finishPolygon(){if(state.lassoCommitting)return Promise.resolve();const points=(state.lassoPoints||[]).map(p=>({x:p.x,y:p.y})),op=state.lassoOp||'paint';if(points.length<3){message('Place at least three polygon points first.',true);return Promise.resolve();}state.lassoCommitting=true;renderRight();return enqueue(async()=>{const value=M.polygonBlockers(values(),points,op),snap=await options.ipc('world-change',{key:currentKey(),version:state.snap.version,value});state.lassoPoints=[];state.lassoHover=null;apply(snap);},true).catch(e=>message(e.message,true)).finally(()=>{state.lassoCommitting=false;if(!state.closed)renderRight();});}
 function drawPolygon(){if(stageMode||state.tool!=='polygon'||!(state.lassoPoints||[]).length)return;const points=state.lassoPoints.slice();if(state.lassoHover)points.push(state.lassoHover);ctx.save();ctx.lineWidth=1.5/state.zoom;ctx.strokeStyle='#ffd166';ctx.fillStyle='#ffd16625';ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));if(points.length>2){ctx.closePath();ctx.fill();}ctx.stroke();for(const p of state.lassoPoints){ctx.fillStyle='#ffe9ad';ctx.beginPath();ctx.arc(p.x,p.y,3.5/state.zoom,0,Math.PI*2);ctx.fill();ctx.stroke();}ctx.restore();}
 function clearMapBlockers(){
  if(state.loading||state.autoBlockerBusy||state.lassoCommitting)return;
  cancelDrag();
  state.autoBlockerMode=null;
  state.autoBlockerPreview=null;
  state.autoBlockerPreviewSignature=null;
  state.lassoPoints=[];
  state.lassoHover=null;
  return edit(map=>{map.blockerMask=[];});
 }
 function renderAutoBlockers(){if(!state.autoBlockerMode)section(right,'Automatic blockers');const actions=el('div',undefined,'world-actions');right.appendChild(actions);for(const op of ['paint','erase']){const b=button(actions,op==='paint'?'Auto Paint Blocker':'Auto Erase Blocker',()=>{state.autoBlockerMode=op;state.tool='pan';state.lassoPoints=[];state.lassoHover=null;if(!state.autoBlockerLayers)state.autoBlockerLayers=values().layers.filter(l=>!l.hidden&&(l.objects||[]).length).map(l=>l.id);render();},state.autoBlockerMode===op);b.disabled=!!state.autoBlockerBusy;}if(!state.autoBlockerMode)return;const layers=values().layers,chosen=new Set(state.autoBlockerLayers||[]),eligible=layers.filter(l=>(l.objects||[]).length);note(right,'Choose object layers. Transparency and image masks are respected; low precision approximates the edge.');const controls=el('div',undefined,'world-actions');right.appendChild(controls);button(controls,'Select all',()=>{state.autoBlockerLayers=eligible.map(l=>l.id);state.autoBlockerPreview=null;renderRight();draw();}).disabled=!!state.autoBlockerBusy;button(controls,'Clear selection',()=>{state.autoBlockerLayers=[];state.autoBlockerPreview=null;renderRight();draw();}).disabled=!!state.autoBlockerBusy;const list=el('div',undefined,'world-auto-blocker-list');list.setAttribute('aria-label','Object layers for automatic blockers');right.appendChild(list);for(const layer of layers){const row=el('label'),text=el('span',(layer.name||layer.id)+' · '+(layer.objects||[]).length+' objects'+(layer.hidden?' (hidden)':'')),box=el('input');box.type='checkbox';box.checked=chosen.has(layer.id);box.disabled=!!state.autoBlockerBusy||!(layer.objects||[]).length;box.dataset.autoBlockerLayer=layer.id;box.onchange=()=>{const ids=new Set(state.autoBlockerLayers||[]);if(box.checked)ids.add(layer.id);else ids.delete(layer.id);state.autoBlockerLayers=Array.from(ids);state.autoBlockerPreview=null;renderRight();draw();};row.appendChild(box);row.appendChild(text);list.appendChild(row);}slider(right,'Outline precision',(state.autoBlockerPrecision===undefined?0:state.autoBlockerPrecision)/100,v=>{state.autoBlockerPrecision=Math.round(v*100);state.autoBlockerPreview=null;draw();}).disabled=!!state.autoBlockerBusy;note(right,'0 = simplest. 100 = exact pixel edges. Higher precision costs more CPU. Selected hidden layers are included.');const count=eligible.filter(l=>chosen.has(l.id)).length;note(right,count+' layer'+(count===1?'':'s')+' selected');const autoActions=el('div',undefined,'world-auto-apply');right.appendChild(autoActions);const preview=button(autoActions,state.autoBlockerBusy?'Generating preview…':'Preview outline',()=>applyAutoBlockers(true));preview.disabled=!!state.autoBlockerBusy||!count;if(state.autoBlockerPreview&&state.autoBlockerPreviewSignature===autoBlockerSignature())note(right,'Preview only · '+(state.autoBlockerPreviewStats&&state.autoBlockerPreviewStats.verticesAfter||0)+' outline vertices. Apply to keep it in the draft.');const go=button(autoActions,state.autoBlockerBusy?'Generating outlines…':state.autoBlockerMode==='paint'?'Apply Auto Paint to draft':'Apply Auto Erase to draft',()=>applyAutoBlockers(false),true);go.disabled=!!state.autoBlockerBusy||!count;note(right,'Apply is undoable; Save updates the game. Auto Paint adds blockers. Undo before changing an applied outline’s precision.');}
 function autoBlockerSignature(){return JSON.stringify([currentKey(),state.snap&&state.snap.version,state.autoBlockerMode,(state.autoBlockerLayers||[]).slice().sort(),state.autoBlockerPrecision===undefined?0:state.autoBlockerPrecision]);}
 function applyAutoBlockers(previewOnly){const key=currentKey(),op=state.autoBlockerMode,layerIds=(state.autoBlockerLayers||[]).slice(),precision=state.autoBlockerPrecision===undefined?0:state.autoBlockerPrecision;if(state.autoBlockerBusy||!layerIds.length)return;state.autoBlockerBusy=true;renderRight();message('Tracing selected artwork…');return enqueue(async()=>{if(currentKey()!==key)throw Error('Select the source map again before generating blockers.');const version=state.snap.version,signature=autoBlockerSignature(),result=await options.ipc(previewOnly?'world-auto-blockers-preview':'world-auto-blockers',{key,version,op,layerIds,precision});if(previewOnly){if(currentKey()!==key||state.snap.version!==version)throw Error('The map changed while tracing. Generate a new preview.');state.autoBlockerPreview=result.mask;state.autoBlockerPreviewSignature=signature;state.autoBlockerPreviewStats=result.stats;draw();message('Outline preview only. Apply to draft when you are satisfied.');}else{state.autoBlockerPreview=null;apply(result);}},true).finally(()=>{state.autoBlockerBusy=false;if(!state.closed)renderRight();});}

 function renderMapInspector(){const tool=state.tool,ground=state.tab==='Ground',selected=selectedObject();section(right,!stageMode&&state.tab==='Blockers'&&state.autoBlockerMode?(state.autoBlockerMode==='paint'?'Auto Paint Blocker':'Auto Erase Blocker'):{select:'Selection',pan:'Hand / Pan',paint:'Paint',erase:'Soft Eraser','image-erase':'Soft Eraser','image-restore':'Restore mask','ground-image':'Place whole image',place:'Place decoration',block:'Path blocker brush',unblock:'Blocker eraser',delete:'Delete Object',layer:'Move Layer',polygon:'Polygon Lasso'}[tool]||'Tool');
 if(!stageMode&&state.tab==='Blockers'){note(right,'One fixed map-wide blocker layer, independent of Ground and Objects.');const clear=button(right,'Clear All Map Blockers',clearMapBlockers);clear.disabled=state.loading||!!state.autoBlockerBusy||!!state.lassoCommitting||Array.isArray(values().blockerMask)&&values().blockerMask.length===0;clear.title='Clear map collision in the draft. Undo restores it. Save applies the draft.';if(state.autoBlockerMode){renderAutoBlockers();return;}if(tool==='polygon'){field(right,'Operation',state.lassoOp||'paint',v=>{state.lassoOp=v;draw();},[{value:'paint',label:'Add blockers'},{value:'erase',label:'Remove blockers'}]);note(right,(state.lassoPoints||[]).length+' points placed');button(right,'Finish polygon',finishPolygon).disabled=!!state.lassoCommitting||(state.lassoPoints||[]).length<3;button(right,'Remove last point',()=>{state.lassoPoints.pop();renderRight();draw();}).disabled=!(state.lassoPoints||[]).length;button(right,'Cancel polygon',cancelPolygon).disabled=!(state.lassoPoints||[]).length;note(right,'Click to place corners. Enter, double-click or click the first point to finish. Backspace removes a point; Escape cancels.');}else if(tool==='pan'){note(right,'Drag to pan. Wheel to zoom. R paints blockers; E erases.');field(right,'Zoom',state.zoom,v=>{state.zoom=Math.max(.04,Math.min(4,v));draw();});button(right,'Fit entire map',fit);}else{field(right,'Brush size',state.size,v=>state.size=Math.max(.25,Math.min(1500,v)));field(right,'Shape',state.shape,v=>state.shape=v,['round','square']);field(right,'Edge detail',state.brushEdgeTolerance===undefined?1:state.brushEdgeTolerance,v=>state.brushEdgeTolerance=v,[{value:0,label:'Precise'},{value:1,label:'Balanced'},{value:3,label:'Light'}]);note(right,'Light straightens small bends and uses fewer corners. Precise follows the brush more closely.');note(right,'Paint or erase one map-wide collision mask. This mask stays in place when scenery moves.');note(right,'Existing collision areas are included. Edits remain a draft until Save.');}renderAutoBlockers();return;}
 if(['select','layer','paint','erase','ground-image','place','image-erase','image-restore','delete'].includes(tool)&&!activeLayer(values(),ground)&&!(shadowBrush()&&['paint','erase'].includes(tool))){mapLayerControls(ground);button(right,'Upload image…',importImage);return;}if(tool==='group'){const group=state.groupData;if(group){note(right,group.name+' · '+group.objects.length+' objects');field(right,'Group scale',state.groupScale||1,v=>{state.groupScale=v;draw();});field(right,'Group rotation',state.groupAngle||0,v=>{state.groupAngle=v;draw();});note(right,'Click to place the group in a new movable layer.');button(right,'Back to selection',()=>{state.tool='select';state.groupId=null;state.groupData=null;state.groupPreview=null;render();});}return;}if(tool==='pan'){note(right,'Drag to pan. Wheel to zoom. Middle or right drag also pans from any tool.');field(right,'Zoom',state.zoom,v=>{state.zoom=Math.max(.04,Math.min(4,v));draw();});button(right,'Fit entire map',fit);return;}
 if(ground&&['paint','erase'].includes(tool)&&(state.catalog.library.find(a=>a.id===state.asset)||{}).brush==='shadow'){
  section(right,'Painted shadows');field(right,'Brush size',state.size,v=>state.size=Math.max(5,Math.min(1500,v)));field(right,'Shape',state.shape,v=>state.shape=v,['round','square']);slider(right,'Hardness',state.hardness,v=>state.hardness=v);slider(right,'Opacity',state.opacity,v=>state.opacity=v);
  const actions=el('div',undefined,'world-actions');right.appendChild(actions);button(actions,'Paint shadow',()=>{state.tool='paint';render();},tool==='paint');button(actions,'Erase shadow',()=>{state.tool='erase';state.eraseTarget='layer';const layer=ShadowPaint.existing(values(),state.ground);if(layer)state.ground=layer.id;render();},tool==='erase').disabled=!ShadowPaint.existing(values(),state.ground);
  note(right,'Paint freely across the full map on a transparent shadow layer. Size, hardness and opacity control the brush. Overlapping strokes deepen the shade. E erases shadows; B paints.');note(right,'The shadow layer is created with your first stroke. Changes stay in the draft until Save.');
  button(right,'Clear painted shadows',()=>edit(map=>{const layer=ShadowPaint.existing(map,state.ground);if(layer){M.assertEditable(layer);M.groundLayer(map,layer.id).strokes=[];}})).disabled=!ShadowPaint.existing(values(),state.ground);return;
 }
 if(tool==='paint'||tool==='erase'||tool==='image-erase'||tool==='image-restore'||tool==='block'||tool==='unblock'){const asset=state.catalog.library.find(a=>a.id===state.asset),pair=ground&&tool==='paint'&&pairedRoad(asset),road=!!pair&&state.paintMode==='road';if(pair)field(right,'Paint mode',state.paintMode,v=>{rememberRoadSettings();state.paintMode=v;if(v==='road')configureRoad(asset);else state.roadFamily=null;renderRight();prepareImages();draw();},[{value:'texture',label:'Texture brush'},{value:'road',label:'Curved road'}]);field(right,road?'Road width':'Brush size',state.size,v=>state.size=Math.max(['block','unblock'].includes(tool)?.25:5,Math.min(1500,v)));if(!road)field(right,'Shape',state.shape,v=>state.shape=v,['round','square']);if(road){field(right,'Edge style',state.edgeStyle,v=>{state.edgeStyle=v;renderRight();},[{value:'textured',label:'Road up texture'},{value:'clean',label:'Clean edge'}]);field(right,'Edge scale',state.edgeScale,v=>state.edgeScale=Math.max(.05,Math.min(8,v)));slider(right,state.edgeStyle==='textured'?'Bend smoothing':'Edge smoothing',state.edgeSmoothing,v=>state.edgeSmoothing=v);note(right,state.edgeStyle==='textured'?'Keeps the original Road up texture. Bend smoothing adjusts curves and joins.':'Smooths the texture into a clean edge.');note(right,'Road width and Edge scale are independent. Settings apply to new strokes.');note(right,'Surface: '+pair.surface.name+' · Edge: '+pair.edge.name);note(right,'Draw a road; edges follow bends and overlapping strokes join. Shift-click to mark the start of a straight road, then click the endpoint. Escape clears the marker.');}if(tool==='paint')field(right,'Texture tiling',state.textureScale,v=>state.textureScale=Math.max(.05,Math.min(64,v)));if(!['block','unblock'].includes(tool)){if(!road)slider(right,'Hardness',state.hardness,v=>state.hardness=v);slider(right,'Opacity',state.opacity,v=>state.opacity=v);}if(ground&&['paint','erase'].includes(tool)){field(right,'Ground layer',state.ground,v=>{state.ground=v;render();},groundLayers(values()).map(l=>({value:l.id,label:l.name||l.id})));if(tool==='erase')field(right,'Erase target',state.eraseTarget,v=>{state.eraseTarget=v;renderRight();}, [{value:'layer',label:'Selected layer'},{value:'image',label:'Selected image mask'}]);if(tool==='paint'){const asset=state.catalog.library.find(a=>a.id===state.asset);note(right,asset?'Texture: '+asset.name:'Choose a texture in the library.');if(!road)button(right,'Fill selected layer',()=>edit(m=>{if(!state.asset)throw Error('Choose a texture.');Object.assign(m,M.stroke(m,state.ground,{size:Math.max(m.size.width,m.size.height)*2,shape:'square',op:'paint',assetId:state.asset,roadCutout:Terrain.terrainRole(asset)==='field'||undefined,textureScale:state.textureScale,opacity:state.opacity,hardness:1,points:[{x:0,y:0}]}));}));mergePaintButton(right,state.ground);button(right,'Clear selected paint',()=>edit(m=>{const layer=M.groundLayer(m,state.ground);M.assertEditable(layer);layer.strokes=[];}));}}if(['image-erase','image-restore'].includes(tool)||tool==='erase'&&state.eraseTarget==='image')note(right,selected?'Image mask: '+selected.object.name:'Select a placed image with the selection tool first.');return;}
 if(tool==='delete'){note(right,'Click a placed object to remove the entire placement. Soft Eraser edits masks separately. Undo restores deleted objects.');if(selected)button(right,'Delete selected object',remove);return;}
 if(tool==='ground-image'||tool==='place'){
  const asset=state.catalog.library.find(a=>a.id===state.asset);
  note(right,asset?'Selected: '+asset.name:'Choose an image or asset in the library.');
  button(right,'Upload image…',importImage);
  if(tool==='place'){
   field(right,'Minimum scale',state.min,v=>state.min=v);
   field(right,'Maximum scale',state.max,v=>state.max=v);
   field(right,'Random Flip X',state.randomFlipX,v=>state.randomFlipX=v);
   note(right,'A new random scale is stored with each click.');
  }else{
   field(right,'Placement scale',state.imageScale||1,v=>state.imageScale=v);
   field(right,'Ground layer',state.ground,v=>{state.ground=v;render();},groundLayers(values()).map(l=>({value:l.id,label:l.name||l.id})));
  }
  mapImageControls(selected);return;
 }
 if(tool==='layer'){mapLayerControls(ground);note(right,'Drag in the map to move this whole layer. Its artwork and image masks stay together. Map blockers stay fixed.');return;}
 if(selected)mapImageControls(selected);else mapLayerControls(ground);button(right,'Upload image…',importImage);button(right,'Map settings…',mapSettings);button(right,'Map cost…',showBudget);if(values().id==='Map07'&&!values().sourcePiecesRecovered)button(right,'Recover 95 original Stage 7 props',()=>modal('Recover Stage 7 source pieces',d=>note(d,'Restores separate source props and clean cliff chunks in this draft. Save or discard other map changes first.'),async()=>{const snap=await options.ipc('world-recover-stage07',{key:currentKey(),version:state.snap.version});state.catalog=await options.ipc('world-catalog');apply(snap);},'Recover to draft'));if(state.snap.issues.length){section(right,'Validation');state.snap.issues.slice(0,8).forEach(i=>note(right,i,true));}}
 function renderRight(){
  if(state.drag&&(state.drag.wallRotation||state.drag.spawnRadiusScrub)){refreshTransformFields();return;}
  if(changeTimer!==null){deferredRender=true;return;}
  const savedFocus=captureFocus(),context=focusContext(),scroll=right.scrollTop;
  try{right.textContent='';if(stageMode)stagePanels.right();else renderMapInspector();}
  finally{
   restoreFocus(savedFocus);
   if(stageMode&&context===inspectorContext)right.scrollTop=scroll;
   inspectorContext=context;
  }
 }
 function wallSectionCount(name,count,min,disabled,change){
  const row=el('div',undefined,'world-wall-stepper');right.appendChild(row);
  const input=field(row,name,count,change),max=256;
  input.min=String(min);input.max=String(max);input.step='1';input.disabled=disabled;
  if(disabled)row.title='Edit the turns and final stretch in Edit wall layout.';
  const read=()=>input.value.trim()===''||input.validity?.badInput?NaN:Number(input.value);
  const valid=value=>Number.isInteger(value)&&value>=min&&value<=max;
  const decrease=step('−','Decrease',-1),increase=step('+','Increase',1);
  function step(text,action,delta){
   const control=button(row,text,()=>{
    const value=read(),next=value+delta;
    if(input.disabled||!valid(value)||!valid(next))return;
    input.value=String(next);
    return input.onchange();
   });
   control.type='button';control.title=action+' '+name.toLowerCase();control.setAttribute('aria-label',control.title);
   control.onmousedown=event=>{if(event.button===0)event.preventDefault();};
   return control;
  }
  function syncButtons(){
   const value=read(),canStep=!input.disabled&&valid(value);
   decrease.disabled=!canStep||value===min;
   increase.disabled=!canStep||value===max;
  }
  input.oninput=syncButtons;
  input.onchange=()=>{
   const value=read();
   try{
    if(!valid(value))throw Error('Choose a whole number from '+min+' to '+max+'.');
    if(String(value)===input.dataset.modelValue)return;
    const edit=change(value);
    input.dataset.modelValue=String(value);syncButtons();
    return edit;
   }catch(error){
    input.value=input.dataset.modelValue;syncButtons();message(error.message,true);return false;
   }
  };
  input.onfocus=()=>input.select();
  input.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();input.onchange();input.select();}};
  syncButtons();
 }
 function pendingWallRun(building){
  const pending=pendingWallRuns.get(building.id);
  return pending?.key===currentKey()?pending:null;
 }
 function wallRunControls(building,ids){
  section(right,'Wall run');
  const gatePreview=previewRecords(building)[0];
  if((!building.wallRun||building.wallRun.gate)&&WallLayoutEditor.supportsOpening(gatePreview)){const opening=building.wallOpening||gatePreview.wallOpening||'outward';field(right,'Gate opens',opening,value=>edit(stage=>{for(const id of ids){const b=stage.buildings.find(b=>'building:'+b.id===id&&b.kind===6),record=b&&previewRecords(b)[0];if(b&&WallLayoutEditor.supportsOpening(record)){const current=b.wallOpening||record.wallOpening||'outward';if(current!==value)b.wallOpening=value;}}}),[{value:'outward',label:'Outward'},{value:'inward',label:'Inward'}]);}
  button(right,'Edit wall layout…',()=>{
   const original=JSON.stringify(building.wallRun),entry=previewEntry(building),record=previewRecords(building)[0];let editor;
   if(!record)throw Error('Wait for the wall preview to load.');
   modal('Edit wall layout',dialog=>{editor=WallLayoutEditor.mount(dialog,{record,run:building.wallRun,face:building.wallFacing||entry.wallFacing||'NE',opening:building.wallOpening||record.wallOpening||'outward',runtime:buildingRuntime()});return ()=>editor.destroy();},()=>{const run=editor.value();if(!run)return;return edit(stage=>{const b=stage.buildings.find(b=>b.id===building.id&&b.kind===6);if(!b||JSON.stringify(b.wallRun)!==original)throw Error('This wall changed while the layout editor was open. Close it and review the latest layout.');b.wallRun=run;},true);});
  });

  const nativeRun=b=>{if(b.wallRun)return WallLayoutEditor.resetPositions(b.wallRun);const record=previewRecords(b)[0],main=record&&record.skeletons.find(s=>s.json.wallKit),layout=main&&main.json.wallKit.layout;if(!layout)throw Error('Wait for the wall preview to load.');const run={nativeVersion:2,left:layout.leftCount,right:layout.rightCount,gate:layout.gate!==false,start:layout.start||'post',end:layout.end||'post',spacing:1};for(const key of ['nativeOrigin','nativeGateSpan','routes'])if(layout[key]!==undefined)run[key]=clone(layout[key]);return run;};
  function update(patch){
   const key=currentKey(),updates=new Map();
   const walls=stage=>stage.buildings.filter(b=>b.kind===6&&ids.includes('building:'+b.id));
   function changedRun(b,saved){
    let run=saved||nativeRun(b);
    if((saved||b.wallRun)&&Object.keys(patch).every(key=>run[key]===patch[key]))return null;
    for(const side of ['left','right'])if(Object.prototype.hasOwnProperty.call(patch,side))run=WallLayoutEditor.count(run,side,patch[side]);
    const updated=WallLayoutEditor.resetPositions({...run,...patch});
    if(!WallKit.validRun(updated))throw Error('A solid wall needs at least one section, and its routes must stay connected.');
    return updated;
   }
   for(const b of walls(placementStage())){
    const run=changedRun(b,pendingWallRun(b)?.run);
    if(run)updates.set(b.id,{key,run});
   }
   if(!updates.size)return;
   for(const [id,run] of updates)pendingWallRuns.set(id,run);
   prepareImages();draw();
   let accepted=false;
   return edit(stage=>{
    for(const b of walls(stage)){
     const run=changedRun(b);
     if(run)b.wallRun=run;
    }
   }).then(snapshot=>{accepted=!!snapshot;return snapshot;}).finally(()=>{
    let refresh=false;
    for(const [id,run] of updates)if(pendingWallRuns.get(id)===run){pendingWallRuns.delete(id);refresh=true;}
    if(refresh&&!state.closed&&currentKey()===key){prepareImages();if(!accepted)renderRight();draw();}
   });
  }
  if(!building.wallRun){button(right,'Customize wall length',()=>update({}));note(right,'Keeps the current layout until you choose Customize wall length. Each wall run is purchased and upgraded separately.');return;}
  const run=pendingWallRun(building)?.run||nativeRun(building);
  for(const [label,key,other] of [['Left wall sections','left','right'],['Right wall sections','right','left']]){
   wallSectionCount(label,run[key],!run.gate&&!run[other]?1:0,WallLayoutEditor.bent(run,key),value=>update({[key]:value}));
  }
  field(right,'Include gate',run.gate,value=>{if(!value&&run.left+run.right===0)throw Error('A solid wall needs at least one section.');return update({gate:value});});
  const starts=[{value:'post',label:'End post'},{value:'shared',label:'Join an existing post'}],ends=[{value:'post',label:'End post'},{value:'corner',label:'Corner connection'}];
  field(right,'Left end join',run.start,value=>update({start:value}),starts);field(right,'Right end join',run.end,value=>update({end:value}),ends);
  note(right,(run.left+run.right)+' complete wall pieces. Changing lengths adds or removes whole pieces; the artwork keeps its proportions and fixed joins.');
  note(right,'Use Edit wall layout to add turns, extend either end, or remove its last stretch. Edits remain a draft until Save.');
 }
 function silverOfferSettings(offer){
  section(right,'Silver offer schedule');
  const schedule=SilverOfferSchedule.settings(offer.silverSchedule);
  for(const setting of SilverOfferSchedule.fields){
   const input=field(right,setting.label,schedule[setting.key],value=>{
    if(!Number.isSafeInteger(value)||value<setting.minimum){
     input.value=String(schedule[setting.key]);
     message(setting.label+' must be a whole number of at least '+setting.minimum+'.',true);
     return;
    }
    return edit(stage=>{
     const target=stage.specials.find(item=>item.id===offer.id&&item.kind===0);
     if(!target)throw Error('Select the current Silver offer.');
     const authored=target.silverSchedule||{},previous=authored[setting.key];
     if((previous===undefined?setting.initial:previous)===value)return;
     target.silverSchedule=Object.assign({},authored,{[setting.key]:value});
    });
   });
   input.min=setting.minimum;input.step='1';
   if(setting.key==='interval')input.title='Number of waves between offers. Use 1 for consecutive waves.';
  }
  const waves=values().config.WaveCfg;
  if(offer.enabled!==false&&Array.isArray(waves)){
   const scheduled=waves.map((_,index)=>index+1).filter(wave=>SilverOfferSchedule.appears(schedule,wave));
   note(right,scheduled.length?'Appears before '+(scheduled.length===1?'wave ':'waves ')+scheduled.join(', ')+'.':'Silver offer is inactive for this stage.');
  }
 }
 function renderBuildingInspector(){ const selectedIds=state.selection.slice(),selected=stageMode&&state.tool==='building'?null:selectedObject();if(selected&&selected.kind==='barracks-spawn'){section(right,selected.object.name);barracksSpawnFields(selected.building,true);return;}if(selected&&selected.kind==='purchase'){const b=selected.building;section(right,selected.object.name);for(const axis of ['x','y'])field(right,axis.toUpperCase(),numericDisplay(selected.object[axis]),value=>{return edit(stage=>{const target=stage.buildings.find(item=>item.id===b.id);if(!target)throw Error('This building was removed.');const center=purchaseCenter(target),delta=value-center[axis],shift=purchaseOffsetDelta(target,axis==='x'?delta:0,axis==='y'?delta:0),layout=purchaseLayout(target);target.purchaseOffset=Object.assign({},layout.offset,{x:layout.offset.x+shift.x,y:layout.offset.y+shift.y});target.purchaseSide=layout.side;target.purchaseOverride=true;});});purchaseSideControl(b,[b.id]);button(right,'Select building',()=>{state.selection=['building:'+b.id];renderRight();draw();});button(right,'Reset field position',()=>edit(stage=>{const target=stage.buildings.find(item=>item.id===b.id);if(target){target.purchaseOffset={x:0,y:0};target.purchaseSide=purchaseLayout(target).side;target.purchaseOverride=true;}}));note(right,'Only the purchase field is selected. Moving the building also carries this field.');return;}if(selected&&selected.object){const o=selected.object,name=selected.kind==='special'?StageNames.offerName(o):o.name;section(right,state.selection.length>1?state.selection.length+' selected':name||'Selected '+(selected.kind||'object'));if(o.name!==undefined)field(right,'Name',o.name,v=>patchSelected('name',v));if(selected.kind!=='edge'){for(const key of ['x','y'])field(right,key.toUpperCase(),numericDisplay(o[key]),v=>patchSelected(key,Number(v)));if(selected.kind!=='building'&&o.flipX!==undefined)field(right,'flipX',o.flipX,v=>patchSelected('flipX',v));}
 if(!stageMode&&!selected.groundLayer){field(right,'Depth',o.depth,v=>patchSelected('depth',v),['world','ground']);field(right,'Layer',selected.layer.id,v=>edit(m=>Object.assign(m,M.moveObjectToLayer(m,o.id,v))),values().layers.map(l=>({value:l.id,label:l.name})));for(const key of ['x','y'])field(right,'Ground point '+key,(o.ground||{})[key]||0,v=>patchSelected('ground',Object.assign({},o.ground,{[key]:v})));if(o.legacy)note(right,'Original baked chunk. Its artwork and exact collision shapes move together.');}
 if(!stageMode&&o.assetId){slider(right,'Image opacity',o.opacity===undefined?1:o.opacity,v=>patchSelected('opacity',v),true);button(right,'Clear image mask',()=>patchSelected('mask',[]));note(right,'Scale, rotation and masks stay with this image. Delete Object removes the entire placement.');}if(selected.kind==='building'){field(right,'Flip building X',o.flipX===true,flip=>edit(stage=>{for(const b of stage.buildings)if(selectedIds.includes('building:'+b.id)){if(flip)b.flipX=true;else delete b.flipX;}}));purchaseSideControl(o,state.selection.filter(id=>id.startsWith('building:')).map(id=>Number(id.slice(9))));field(right,'Assign between layers',o.renderAfter||'top',value=>edit(stage=>{for(const id of selectedIds){const b=stage.buildings.find(b=>'building:'+b.id===id);if(b){if(value==='top')delete b.renderAfter;else b.renderAfter=value;}}}),BuildingLayers.choices(state.map,o.renderAfter));note(right,'The whole building stays together. Default draws in front of every object layer.');if(o.kind===6){wallRunControls(o,selectedIds);if(!o.wallRun||o.wallRun.gate)field(right,'Preview open gate',state.openGatePreviews.has(o.id),value=>{if(value)state.openGatePreviews.add(o.id);else state.openGatePreviews.delete(o.id);prepareImages();draw();});note(right,'Preview only. Gameplay gates open automatically for nearby allies.');const angleRecord=previewRecords(o)[0],nativeAngles=angleRecord&&(angleRecord.skeletons||[]).some(part=>(part._wallSourceJson||part.json).wallKit);if(nativeAngles){note(right,'Native wall pieces keep their authored angles. Use Edit wall layout to add turns.');if(wallAngle(o)!==0)button(right,'Reset to native angles',()=>edit(stage=>{for(const id of selectedIds){const b=stage.buildings.find(b=>'building:'+b.id===id&&b.kind===6);if(b)b.wallRotation=0;}}));}else{const wallRotation=field(right,'Wall rotation',numericDisplay(wallAngle(o)),v=>edit(stage=>{for(const id of selectedIds){const b=stage.buildings.find(b=>'building:'+b.id===id&&b.kind===6);if(b)b.wallRotation=v;}}));wallRotationScrubber(wallRotation);wallRotation.step='0.1';wallRotation.title='Rotate the wall and gate without rotating the purchase field.';note(right,'Wall rotation adjusts the wall and its built collision shapes. The purchase field stays in place.');}const faces=[{value:'NE',label:'Northeast ↗'},{value:'NW',label:'Northwest ↖'},{value:'SE',label:'Southeast ↘'},{value:'SW',label:'Southwest ↙'}];const preview=state.snap.buildingPreview&&state.snap.buildingPreview.buildings&&state.snap.buildingPreview.buildings[o.id];field(right,'Wall facing',o.wallFacing||preview&&preview.wallFacing||'NE',v=>edit(stage=>{for(const id of selectedIds){const b=stage.buildings.find(b=>'building:'+b.id===id&&b.kind===6);if(b)b.wallFacing=v;}}),faces);note(right,WallLayoutEditor.supportsOpening(angleRecord)?'Facing points outside. Gate opens selects the swing direction; the construction step stays inside.':'Facing points outside. The construction step stays inside.');}if(o.kind===3){barracksPreviewControl(o);barracksSpawnFields(o,false);}if(o.kind!==1)field(right,'Available at hall level',numericDisplay(o.unlock===undefined?1:o.unlock),v=>edit(stage=>{for(const id of selectedIds){const b=stage.buildings.find(b=>'building:'+b.id===id&&b.kind!==1);if(b)b.unlock=v;}}),[1,2,3,4]);field(right,'Enabled',o.enabled!==false,v=>patchSelected('enabled',v));note(right,'Disabled buildings remain editable here but are excluded from gameplay when saved. Hall level controls when enabled buildings can be purchased.');}
 if(selected.kind==='special'){
  field(right,'Enabled',o.enabled!==false,v=>patchSelected('enabled',v));
  if(o.kind===0)silverOfferSettings(o);
 }
 if(selected.kind==='spawn'){field(right,'Enabled',o.enabled,v=>patchSelected('enabled',v));state.spawn=o.id;}
 if(selected.kind==='node'){field(right,'Goal node',!!o.goal,v=>patchSelected('goal',v));button(right,'Use as route start',()=>edit(s=>s.graphs.find(g=>g.id===state.graph).entry=o.id));}
 if(selected.kind==='edge'){button(right,'Insert midpoint node',()=>edit(s=>{const g=s.graphs.find(g=>g.id===state.graph),e=g.edges.find(e=>e.id===o.id),a=g.nodes.find(n=>n.id===e.from),b=g.nodes.find(n=>n.id===e.to),id='node-'+Date.now();g.nodes.push({id,x:(a.x+b.x)/2,y:(a.y+b.y)/2,goal:false});const destination=e.to;e.to=id;g.edges.push({id:'edge-'+Date.now(),from:id,to:destination,weight:1});state.selection=['node:'+id];}));field(right,'Branch weight',o.weight,v=>patchSelected('weight',v));field(right,'Requires any building IDs',(o.requiresAnyBuilding||[]).join(','),v=>patchSelected('requiresAnyBuilding',v.split(',').filter(Boolean).map(Number)));note(right,'Weights are relative at this junction. Keep an unconditional branch available.');}
 if(selected.kind!=='hero'){const buttons=el('div',undefined,'world-actions');right.appendChild(buttons);button(buttons,'Duplicate',duplicate).disabled=['node','edge'].includes(selected.kind)||selected.kind==='special'&&o.kind===0;button(buttons,'Delete',remove).disabled=selected.kind==='building'&&o.kind===1;}}
 if(state.tab==='Buildings'){const choice=state.tool==='building'&&buildingChoice();if(choice){section(right,'Place '+choice.placement.name);const card=state.buildingPlacements.find(c=>c.catalogId===state.buildingAsset);if(card.variants.length>1)field(right,'Wall facing',choice.id,value=>{state.buildingVariant=value;prepareImages();renderRight();draw();},card.variants.map(v=>({value:v.id,label:v.label})));if(choice.placement.kind===6)note(right,'R: choose gate facing. After placing, use Edit wall layout to extend native wall pieces, add turns and choose an optional gate. Each run is a separate purchase.');button(right,'Cancel placement',cancelBuildingPlacement);note(right,'Right-click or Escape cancels placement.');for(const issue of choice.preview.errors||[])note(right,issue,true);}note(right,'Models and construction steps preview the placement. Red: map blockers. Orange: building blockers. Gates open automatically for nearby allies in gameplay.');for(const issue of state.snap.buildingPreview&&state.snap.buildingPreview.errors||[])note(right,issue,true);}}
 function reorderLayer(delta){return edit(m=>{const at=m.layers.findIndex(l=>l.id===state.layer);if(at<0)return;const to=Math.max(0,Math.min(m.layers.length-1,at+delta)),layer=m.layers.splice(at,1)[0];m.layers.splice(to,0,layer);});}
 function importImage(){
 const context=currentContext(),tab=state.tab,tool=state.tool,assetId=state.asset,input=el('input');input.type='file';input.accept='.png,.jpg,.jpeg';
 input.onchange=async()=>{
  const file=input.files[0];if(!file||!isCurrent(context))return;
  try{
   if(file.size>40*1024*1024)throw Error('Choose an image smaller than 40 MB.');
   const image=new Image();
   await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('This image could not be opened. Choose a valid PNG or JPEG.'));image.src=require('url').pathToFileURL(file.path).href;});
   if(!isCurrent(context)||tab!==state.tab)return;
   await enqueue(async()=>{
    if(!isCurrent(context)||tab!==state.tab)return;
    const result=await options.ipc('world-import',{version:state.snap.version,file:file.path,width:image.naturalWidth,height:image.naturalHeight});
    if(state.closed)return;
    state.snap.version=Math.max(state.snap.version,result.version);const at=state.catalog.library.findIndex(a=>a.id===result.asset.id);if(at<0)state.catalog.library.push(result.asset);else state.catalog.library[at]=result.asset;
    state.assetTable=null;if(isCurrent(context)&&tab===state.tab&&tool===state.tool&&assetId===state.asset){state.asset=result.asset.id;state.category='custom';state.tool=tab==='Ground'?'ground-image':'place';state.groupRequest=(state.groupRequest||0)+1;}render();
   },true);
  }catch(error){if(isCurrent(context))message(error.message,true);}
 };input.click();
}

 function jsonField(key,wave){let input;const target=()=>wave===undefined?values().config[key]:(values().config.WaveCfg[wave]||{})[key],original=JSON.stringify(target());modal('Edit '+key,dialog=>{input=el('textarea');input.value=original===undefined?'null':JSON.stringify(target(),null,2);dialog.appendChild(input);},()=>{const value=JSON.parse(input.value);if(['WaveCfg','SpawnTimeline','RefreshSoldierKind','WaveReward','ChallengeReward'].includes(key)&&!Array.isArray(value))throw Error(key+' must be a JSON array.');if(['WaveCfg','SpawnTimeline'].includes(key)&&value.some(row=>!row||typeof row!=='object'||Array.isArray(row)))throw Error(key+' must contain objects.');if(key==='WaveCfg'&&!value.length)throw Error('Keep at least one wave.');if(key==='RefreshSoldierKind'&&value.some(row=>typeof row!=='string'))throw Error('Legacy spawn groups must be strings.');const rewardList=list=>Array.isArray(list)&&list.every(pair=>Array.isArray(pair)&&pair.length===2&&(Number.isSafeInteger(pair[0])&&pair[0]>0||typeof pair[0]==='string'&&pair[0].trim()!=='')&&Number.isSafeInteger(pair[1])&&pair[1]>=0);if(key==='WaveReward'&&!rewardList(value)||key==='ChallengeReward'&&!value.every(rewardList))throw Error('Rewards must contain lists of goods ID and amount pairs.');return edit(stage=>{const owner=wave===undefined?stage.config:stage.config.WaveCfg[wave];if(!owner||JSON.stringify(owner[key])!==original)throw Error('This content changed while the dialog was open. Close it and review the latest value.');if(key==='SpawnTimeline')WaveEditor.preserveTimingOverrides(owner[key],value);if(key==='RefreshSoldierKind')WaveEditor.reconcileLegacyTimingLocks(owner,value);owner[key]=value;},true);});}
 function renderTimeline(){bottom.textContent='';bottom.hidden=true;}
 function duplicate(){
 const selected=selectedObject(),ids=state.selection.slice();if(!selected||!selected.object)return;
 return edit(value=>{
  if(!stageMode){const result=M.duplicateObjects(value,ids);Object.assign(value,result.map);state.selection=result.ids;}
  else if(selected.kind==='spawn'){Object.assign(value,M.newSpawn(value,{x:selected.object.x+40,y:selected.object.y-40},state.map));state.spawn=value.spawns[value.spawns.length-1].id;state.selection=['spawn:'+state.spawn];}
  else{if(selected.kind==='special'&&selected.object.kind===0)throw Error('Each stage can have one Silver offer.');const copy=StageNames.prepareBuilding(value,clone(selected.object));if(selected.kind==='building'){if(copy.kind===1)throw Error('A stage has one main hall.');copy.id=value.nextBuilding++;value.buildings.push(copy);}else{copy.id='offer-'+value.nextSpecial++;value.specials.push(copy);}copy.x+=30;copy.y-=30;state.selection=[selected.kind+':'+copy.id];}
 });
}
 function deleteSelectedLayer(){if(stageMode||state.tab==='Blockers')return;const ground=state.tab==='Ground',id=ground?state.ground:state.layer,layer=(ground?groundLayers(values()):values().layers).find(l=>l.id===id);if(!layer)return;if(layer.locked){message('Unlock this layer before deleting it.',true);return;}return edit(m=>{const list=ground?groundLayers(m):m.layers,at=list.findIndex(l=>l.id===id);Object.assign(m,ground?M.removeGroundLayer(m,id):M.removeLayer(m,id));const next=ground?groundLayers(m):m.layers,selected=next[Math.max(0,Math.min(next.length-1,at-1))];if(ground)state.ground=selected&&selected.id||null;else state.layer=selected&&selected.id||null;if(state.solo&&state.solo.id===id&&!!state.solo.ground===ground)state.solo=null;state.selection=[];state.layerSelection=false;});}
 function remove(){
 if(!stageMode&&state.layerSelection)return deleteSelectedLayer();const selected=selectedObject();if(!selected)return;
 if(stageMode&&selected.kind==='barracks-spawn')return resetBarracksSpawn(selected.building.id);
 const ids=state.selection.slice(),graphId=state.graph;
 return edit(value=>{
  if(!stageMode){
   for(const id of ids){const found=editablePlacement(value,id);if(found)M.assertEditable(found.layer);}
   Object.assign(value,M.removeObjects(value,ids));for(const layer of M.groundLayers(value))M.groundLayer(value,layer.id).images=(layer.images||[]).filter(o=>!ids.includes(o.id));
  }else for(const id of ids){
   const [kind,key]=selectionParts(id);
   if(kind==='building'){const b=value.buildings.find(x=>x.id===Number(key));if(b&&b.kind===1)throw Error('The main hall cannot be removed.');const route=value.graphs.find(g=>(g.requiresAnyBuilding||[]).includes(Number(key))||g.edges.some(e=>(e.requiresAnyBuilding||[]).includes(Number(key))));if(route)throw Error('This building is used by path '+route.name+'. Clear its building condition in Paths before deleting it.');value.buildings=value.buildings.filter(x=>x.id!==Number(key));}
   else if(kind==='special')value.specials=value.specials.filter(x=>x.id!==key);
   else if(kind==='spawn')Object.assign(value,M.removeSpawn(value,Number(key)));
   else if(kind==='node')PathEditor.removeNode(value,graphId,key);
   else if(kind==='edge'){const graph=value.graphs.find(x=>x.id===graphId);graph.edges=graph.edges.filter(e=>e.id!==key);Chokepoint.removeEdge(graph,key);}
  }
  state.selection=[];
 });
}
 const buildingRenderer=BuildingRenderer.create({onLoad:()=>{buildingArtworkRevision++;draw();},onError:error=>message(error.message,true)});
 let profilePopup=null;
 function manageUnitProfiles(id,onSaved,onSelect){if(profilePopup)profilePopup.close();const context=currentContext();profilePopup=require('../units/profile-client').open(root,{id,ipc:options.ipc,onSelect,onSaved:async()=>{if(!isCurrent(context))return;const catalog=await options.ipc('world-catalog');if(!isCurrent(context))return;syncCatalog(catalog);if(onSaved)onSaved(catalog.units);render();},onClose:()=>profilePopup=null});return profilePopup;}
 const stagePanels=stageMode?StagePanels.create({ipc:options.ipc,state,el,button,field,select,note,section,edit,editWave,render,draw,top,tabs,left,right,load,fit,startPreview,closePreview,replaceStage,action,refresh:refreshWorld,discard,save,cancelDrag,prepareImages,buildingPalette,stageLayout:placementStage,editStageCards,refreshPathSelection,editMap:()=>options.ipc('world-focus-map',{id:values().mapId}),jsonField,patchSelected,spawnRadiusScrubber,remove,newPath,insertPathNode,removePathNode,navigation,modal,unitPicker:(dialog,config)=>UnitPicker.mount(dialog,Object.assign({},config,{el,button,field,ipc:options.ipc,manageProfiles:config.manageProfiles===false?null:manageUnitProfiles})),unitField:(parent,units,id,change,switchUnit,profileAction)=>UnitPicker.unitField({el,button,field,manageProfiles:manageUnitProfiles,openUnitEditor:id=>options.ipc('open-unit-editor',{id})},parent,units,id,change,switchUnit,profileAction),buildingInspector:renderBuildingInspector,
  createWaveModelGallery:()=>UnitModels.create(right,id=>options.ipc('world-unit-preview',{id}))}):null;
 function gateRecord(record,kind,id,opening=record?.wallOpening){
  const open=stageMode?state.openGatePreviews.has(id):state.gate==='open';
  if(!record||kind!==6||!open)return record;
  const skeletons=record.skeletons||[];
  if(skeletons.some(d=>d.json.wallKit?.layout?.gate===false))return record;
  const shadowSource=record.shadowSource&&gateRecord(record.shadowSource,kind,id,opening);
  return {...record,shadowSource,blockers:record.openBlockers||record.blockers,
   skeletons:skeletons.map(d=>({...d,animation:GateFacing.animation(d.json,'open',opening),poseTime:'end'}))};
 }
 function buildingLevel(building){return building.kind===1?state.previewHall:state.previewBuildingLevel;}
 function previewEntry(building){
  const snapshot=placementSnapshot(),preview=snapshot&&snapshot.buildingPreview;
  return preview&&preview.buildings[building.id];
 }
 function previewWallRun(building,record){
  const draft=pendingWallRun(building);
  if(!record||!draft)return record;
  if(draft.record===record)return draft.preview;
  const preview={...record,skeletons:record.skeletons.slice(),shadowSource:record};
  WallRun.fitRecord(preview,{wallRun:JSON.stringify(draft.run)},record.wallFacing,{adjustmentRevision:record.wallAdjustmentRevision});
  draft.record=record;draft.preview=preview;
  return preview;
 }
 function previewRecords(building){
  const entry=previewEntry(building);
  if(!entry)return [];
  const level=buildingLevel(building),types=stageMode&&entry.barracksTypes;
  if(!types||!types.length){
   const record=entry.levels[level];
   return record?[building.kind===6?previewWallRun(building,record):record]:[];
  }
  const selected=types.find(type=>type.id===state.barracksPreviews.get(building.id));
  return (selected?[selected]:types).map(type=>(type.levels||entry.levels)[level]).filter(Boolean);
 }
 function barracksPreviewControl(building){
  const entry=previewEntry(building),types=entry&&entry.barracksTypes;
  if(!types||types.length<2)return;
  const choices=[{value:'all',label:'All types'}].concat(types.map(type=>({value:type.id,label:type.label})));
  const stored=state.barracksPreviews.get(building.id);
  const current=types.some(type=>type.id===stored)?stored:'all';
  const select=field(right,'Barracks preview',current,value=>{
   if(value==='all')state.barracksPreviews.delete(building.id);else state.barracksPreviews.set(building.id,value);
   render();
  },choices);
  select.title='Layer the barracks types at this placement or show one type.';
 }
 function artworkRecords(building){return previewRecords(building).map((record,index)=>index?record:stageRecord(building,record));}
 function stageRecord(b,record=previewRecords(b)[0]){const d=state.drag&&state.drag.purchaseField?state.drag:state.purchaseFieldPreview;if(d&&isCurrent(d.context)&&d.purchaseField===b.id&&d.working&&record&&record.purchaseField){const from=record.purchaseField.offset||{x:0,y:0},to=Purchase.offset(d.working.buildings.find(item=>item.id===b.id)),delta=M.toLocal({x:0,y:0,angle:b.angle||0,scale:1},{x:to.x-from.x,y:to.y-from.y});record=PurchasePreview.translate(record,delta);}const gesture=state.wallRotationPreview,target=gesture&&isCurrent(gesture.context)&&gesture.angles.get(b.id);if(Number.isFinite(target)&&record&&record.rotationPreview)record=WallRotationPreview.project(record,target-record.rotationPreview.angle);return gateRecord(record,b.kind,b.id,b.wallOpening);}
 function cancelBuildingPlacement(){cancelDrag();state.tool='select';state.buildingAsset=null;state.buildingVariant=null;state.brushCursor=null;state.selection=[];render();}
 function rotateBuildingPlacement(){const card=state.buildingPlacements.find(card=>card.catalogId===state.buildingAsset),choice=buildingChoice();if(!card||!choice||choice.placement.kind!==6)return;const order=['NE','SE','SW','NW'],variants=order.map(id=>card.variants.find(variant=>variant.id===id)).filter(Boolean);if(variants.length<2)return;const at=variants.findIndex(variant=>variant.id===choice.id);state.buildingVariant=variants[(at+1)%variants.length].id;prepareImages();renderRight();draw();}
 function buildingChoice(){const card=(state.buildingPlacements||[]).find(c=>c.catalogId===state.buildingAsset);return card&&(card.variants.find(v=>v.id===state.buildingVariant)||card.variants[0]);}
 function buildingRuntime(){const snapshot=placementSnapshot(),choice=stageMode&&buildingChoice();return snapshot&&snapshot.buildingPreview&&snapshot.buildingPreview.runtimePath||choice&&choice.preview.runtimePath;}
 function ghostBuilding(){const choice=buildingChoice();if(!stageMode||state.tool!=='building'||!choice||!state.brushCursor)return null;const p=snapped(state.brushCursor);return {building:Object.assign({},choice.placement,p,{scale:1,angle:0}),record:gateRecord(choice.preview.levels[buildingLevel(choice.placement)],choice.placement.kind)};}
 function buildingAvailable(b){return b.enabled!==false&&(b.unlock||1)<=state.previewHall;}
 function previewBuildings(){const stage=placementStage();return (stage&&stage.buildings||[]).filter(b=>buildingAvailable(b)||stageMode&&state.tab==='Buildings'&&(state.selection.includes('building:'+b.id)||state.selection.includes('purchase:'+b.id)||state.selection.includes('barracks-spawn:'+b.id)));}
 function visibleBuildings(){const stage=placementStage();return (stage&&stage.buildings||[]).filter(buildingAvailable);}
 function firstUpgradeCardsVisible(){return stageMode&&state.tab==='Buildings'&&state.showFirstUpgradeCards;}
 function ensureImage(id,onload){return pictures.ensure(id,onload);}
 function prepareImages(){
 if(!state.map||!state.catalog||state.closed)return;
 const map=Selection.soloMap(state.map,stageMode?null:state.solo),wanted=new Set(),add=id=>{if(id)wanted.add(id);},sprite=s=>{if(s.active!==false&&(!s.color||s.color.a===undefined||s.color.a>0))add(s.frame);},object=o=>{if(o.opacity===0)return;if(o.legacy)(o.legacy.sprites||[]).forEach(sprite);else add(o.assetId);};
 if(state.asset){add(state.asset);const selected=assetTable()[state.asset];if(selected&&selected.animatedObject)for(const sprite of selected.animatedObject.sprites)add(sprite.frame);}
 if(state.tab==='Ground'&&state.tool==='paint'&&state.paintMode==='road'){const pair=pairedRoad();if(pair){add(pair.surface.id);add(pair.edge.id);}}
 if(state.tool==='group'&&state.groupData)state.groupData.objects.forEach(object);
 for(const layer of map.layers)if(!layer.hidden)for(const o of layer.objects)object(o);
 for(const layer of M.groundLayers(map))if(!layer.hidden&&layer.opacity!==0){
  if(layer.id==='foundation'&&map.legacyGround)(map.legacyGround.sprites||[]).forEach(sprite);
  add(layer.baseAsset);for(const tile of layer.tiles||[])object(tile);for(const stroke of layer.strokes||[])for(const id of Terrain.strokeAssets(stroke))add(id);for(const o of layer.images||[])object(o);
 }
 const placement=placementSnapshot();
 if(placement){
  const preview=placement.buildingPreview,records=[],showCards=firstUpgradeCardsVisible();
  const choice=stageMode&&state.tool==='building'&&buildingChoice();state.extraImages=Object.assign({},preview&&preview.images||{},choice&&choice.preview.images||{});
  const addRecord=(record,available)=>{
   if(!record)return;
   records.push(record);
   (record.sprites||[]).forEach(sprite);
   if(showCards&&available&&record.firstUpgradeCard)record.firstUpgradeCard.sprites.forEach(sprite);
  };
  for(const building of previewBuildings())artworkRecords(building).forEach((record,index)=>addRecord(record,index===0&&buildingAvailable(building)));
  if(choice)addRecord(gateRecord(choice.preview.levels[buildingLevel(choice.placement)],choice.placement.kind),true);
  for(const offer of (placement.value.specials||[]).filter(b=>b.enabled!==false||stageMode&&state.tab==='Buildings'&&state.selection.includes('special:'+b.id)))(offer.sprites||[]).forEach(sprite);
  buildingRenderer.prepare(records,buildingRuntime());
 }else{state.extraImages={};buildingRenderer.prepare([],null);}
 pictures.retain(wanted);for(const id of wanted)ensureImage(id);
}
 function render(){if(state.closed||!state.snap)return;roadAnchor();if(state.drag&&(state.drag.wallRotation||state.drag.spawnRadiusScrub)){refreshTransformFields();draw();return;}if(changeTimer!==null){deferredRender=true;return;}root.classList.toggle('world-blocker-mode',!stageMode&&state.tab==='Blockers');hint.textContent=(!stageMode&&state.tab==='Blockers'?(state.tool==='polygon'?'Click: add point · Enter/double-click: finish · Backspace: remove point · Esc: cancel · Wheel: zoom':'Wheel: zoom · Drag: pan · R: paint blocker · E: erase blocker · L: polygon lasso · Shift + Scroll: resize brush'):'Wheel: zoom · Middle/right drag: pan · Shift: multiple selection · Del / Ctrl+D: delete'+(!stageMode&&state.tool==='paint'?' · Shift-drag: straight stroke':'')+(!stageMode&&brushTool()?' · Shift + Scroll: resize brush':''));if(stageMode)hint.textContent=['Stage','Waves'].includes(state.tab)?'Drag: pan · Wheel: zoom · Use the inspector to edit this stage':state.tab==='Paths'?'Click line to insert · Drag point to move · Right-click point to remove · Ctrl-click line for settings':'Drag: move · Drag empty area: select · Shift: select more · Wheel: zoom · Middle/right drag: pan';if(stageMode&&state.tab==='Spawns')hint.textContent+=' · Ctrl+wheel: spawn radius';if(stageMode&&state.tab==='Buildings'&&state.tool==='building')hint.textContent='Click: place building · R: rotate gate · Right-click / Escape: cancel · Wheel: zoom';if(!stageMode&&state.tab==='Decoration'&&state.tool==='place')hint.textContent='Left: place · Right drag: delete objects · Middle/Alt drag: pan · T: Place one';if(!stageMode){if(state.groupId&&!collections().groups.some(g=>g.id===state.groupId)){state.groupId=null;state.groupData=null;state.groupPreview=null;if(state.tool==='group')state.tool='select';}if(!groundLayers(values()).some(l=>l.id===state.ground))state.ground=(groundLayers(values())[0]||{}).id||null;if(!values().layers.some(l=>l.id===state.layer))state.layer=values().layers[0]&&values().layers[0].id||null;if(state.layerSelection){const layer=activeLayer(values(),state.tab==='Ground');state.selection=layer?(state.tab==='Ground'?layer.images||[]:layer.objects||[]).map(o=>o.id):[];}state.selection=state.selection.filter(id=>M.groundImage(values(),id)||values().layers.some(l=>l.objects.some(o=>o.id===id)));if(state.solo&&!(state.tab==='Ground'?state.ground:state.layer))state.solo=null;if(state.solo){const ground=state.tab==='Ground';state.solo={id:ground?state.ground:state.layer,ground};const map=Selection.soloMap(values(),state.solo);state.selection=state.selection.filter(id=>{const found=Selection.entry(map,id);return found&&!found.layer.hidden&&(!found.ground||found.layer.opacity!==0);});}}else{if(!values().spawns.some(p=>p.id===state.spawn))state.spawn=values().spawns[0]&&values().spawns[0].id;if(!values().graphs.some(g=>g.id===state.graph))state.graph=(values().graphs.find(g=>g.spawnIds.includes(state.spawn))||values().graphs[0]||{}).id;state.wave=Array.isArray(values().config.WaveCfg)?Math.max(0,Math.min(state.wave,values().config.WaveCfg.length-1)):0;state.selection=state.selection.filter(id=>{const old=state.selection;state.selection=[id];const hit=selectedObject();state.selection=old;return !!(hit&&hit.object);});}if(stageMode)ensureStageMap();const focused=captureFocus();renderTop();renderTabs();renderLeft();renderRight();renderLayerPane();renderTimeline();prepareImages();draw();restoreFocus(focused);updateDocumentBusy();updateStageMapNotice();message((state.snap.dirty?'Unsaved draft':'Saved data')+' · '+(stageMode?'Stage layout':'Shared environment')+' · '+state.snap.issues.length+' validation issue(s)'+(collections().dirty?' · Library draft unsaved':''));showReplacementNotice();}
 function fit(){if(!state.map)return;if(!state.active){pendingFit=true;return;}const width=view.clientWidth,height=view.clientHeight;if(width<=0||height<=0){pendingFit=true;return;}pendingFit=false;state.zoom=Math.min(width/state.map.size.width,height/state.map.size.height)*.94;state.pan={x:0,y:0};draw();}
 function screen(event){const r=canvas.getBoundingClientRect();return {x:(event.clientX-r.left)*(r.width?view.clientWidth/r.width:1),y:(event.clientY-r.top)*(r.height?view.clientHeight/r.height:1)};}
 function world(p){return {x:(p.x-view.clientWidth/2-state.pan.x)/state.zoom,y:-(p.y-view.clientHeight/2-state.pan.y)/state.zoom};}
 function snapped(p){const grid=state.snapGrid;return grid?{x:Math.round(p.x/grid)*grid,y:Math.round(p.y/grid)*grid}:p;}
 function roadAnchor(){
  const start=state.roadStart;
  if(!start)return null;
  if(state.tab==='Ground'&&state.tool==='paint'&&state.paintMode==='road'&&state.ground===start.layer&&state.asset===start.asset&&
    isCurrent(start.context)&&state.snap.version===start.version)return start.point;
  state.roadStart=null;
  return null;
 }
 function drawRoadGuide(){
  const start=roadAnchor();if(!start)return;
  ctx.save();
  if(state.brushCursor){
   const end=snapped(state.brushCursor);
   ctx.lineWidth=2/state.zoom;ctx.strokeStyle='#ffdc83';ctx.setLineDash([6/state.zoom,4/state.zoom]);
   ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);ctx.stroke();ctx.setLineDash([]);
  }
  circle(start,'#ffdc83',null,5/state.zoom);
  ctx.restore();
 }
 function circle(p,color,label,radius){ctx.fillStyle=color;ctx.strokeStyle='#101010';ctx.lineWidth=1/state.zoom;ctx.beginPath();ctx.arc(p.x,p.y,radius||6/state.zoom,0,Math.PI*2);ctx.fill();ctx.stroke();if(label){ctx.save();ctx.translate(p.x+8/state.zoom,p.y);ctx.scale(1/state.zoom,-1/state.zoom);ctx.font='11px Arial';ctx.fillStyle='#fff';ctx.strokeStyle='#111';ctx.lineWidth=3;ctx.strokeText(label,0,0);ctx.fillText(label,0,0);ctx.restore();}}
 function draw(){
  if(frame!==null||state.closed||!state.active)return;
  frame=requestAnimationFrame(()=>{
   frame=null;clearTimeout(animationTimer);animationTimer=null;
   const width=view.clientWidth,height=view.clientHeight;
   if(!state.map||!state.active||!width||!height)return;
   const ratio=Math.max(1,Math.min(2,window.devicePixelRatio||1)),w=Math.round(width*ratio),h=Math.round(height*ratio);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
   if(!stageCanvasReady()){updateStageMapNotice();return;}
   // Zoom, panning and input use CSS pixels. Convert to backing pixels once.
   const scaleX=w/width,scaleY=h/height;
   ctx.setTransform(state.zoom*scaleX,0,0,-state.zoom*scaleY,w/2+state.pan.x*scaleX,h/2+state.pan.y*scaleY);
   if(state.drag?.positions||pendingLayoutEdits.length)refreshTransformFields();
   let map=mapView(state.map);
   if(!stageMode&&state.autoBlockerMode&&state.autoBlockerPreview&&state.autoBlockerPreviewSignature===autoBlockerSignature())map=Object.assign({},map,{blockerMask:state.autoBlockerPreview});
   if(!stageMode&&state.drag&&state.drag.stroke)map=previewMap(map,state.drag);
   if(!stageMode)map=Selection.soloMap(map,state.solo&&state.drag&&state.drag.shadow?{id:state.drag.target,ground:true}:state.solo);
   ctx.save();ctx.beginPath();ctx.rect(-map.size.width/2,-map.size.height/2,map.size.width,map.size.height);ctx.clip();
   const preview=visibleScenery(map),order=visibleSceneryOrder(map),objects=order.filter(v=>!v.ground);
   const animated=preview.layers.some(layer=>!layer.hidden&&layer.objects.some(o=>o.spriteAnimation&&o.opacity!==0));
   const cacheScenery=stageMode;
   const cacheTerrain=cacheScenery&&(!animated||!order.some(item=>item.ground&&item.o.spriteAnimation&&item.o.opacity!==0));
   if(cacheScenery)stageRasters.prepare(ctx,[state.map,artworkRevision,JSON.stringify(state.snap.globalShadowSettings)]);
   const paintTerrain=out=>{
    out.fillStyle='#4d5549';out.fillRect(-map.size.width/2,-map.size.height/2,map.size.width,map.size.height);
    renderer.draw(out,map,state.images,state.drag&&state.drag.stroke&&!state.drag.maskId?{target:state.drag.target}:null,order);
    renderer.drawShadows(out,preview,state.images,state.snap.globalShadowSettings);
   };
   const paintStage=out=>{
    if(cacheTerrain)stageRasters.draw(out,'terrain',[],paintTerrain);else paintTerrain(out);
    if(placementSnapshot())drawStageArtwork(map,objects,out,cacheScenery);else renderer.drawObjects(out,map,state.images,objects);
   };
   if(cacheScenery&&!animated&&['Paths','Spawns','Waves'].includes(state.tab)){
    const stage=placementStage(),pose=JSON.stringify([state.previewHall,state.previewBuildingLevel,Array.from(state.openGatePreviews),Array.from(state.barracksPreviews)]);
    stageRasters.draw(ctx,'static-stage-artwork',[stage.buildings,stage.specials,state.snap.buildingPreview,buildingArtworkRevision,pose],paintStage);
   }else paintStage(ctx);
   if(!stageMode)for(const id of state.selection.slice(0,30))drawSelection(preview,id);
   if(state.showBlockers){
    ctx.fillStyle='#db575750';ctx.strokeStyle='#f07b7b';ctx.lineWidth=1/state.zoom;
    for(const shape of renderer.blockers(map)){
     ctx.beginPath();for(const ring of shape.rings){ring.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();}
     ctx.fill('evenodd');ctx.stroke();
    }
   }
   if(stageMode){drawStage();drawBuildingGhost();}else if(placementSnapshot())drawMapPlacementFootprints();
   ctx.restore();ctx.strokeStyle='#a5a5a5';ctx.lineWidth=1/state.zoom;
   ctx.strokeRect(-map.size.width/2,-map.size.height/2,map.size.width,map.size.height);
   ctx.setLineDash([5/state.zoom,5/state.zoom]);ctx.strokeStyle='#68b083';
   ctx.strokeRect(-map.playable.width/2,-map.playable.height/2,map.playable.width,map.playable.height);ctx.setLineDash([]);
   if(state.drag?.box){
    const a=state.drag.start,b=state.drag.current;ctx.fillStyle='#8bbde52a';ctx.strokeStyle='#8bbde5';ctx.lineWidth=1/state.zoom;
    ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
   }
   if(!stageMode){const g=state.drag&&state.drag.gizmo;Gizmos.draw(ctx,g?g.geometry:gizmoGeometry(preview),state.zoom,g);drawBrush();drawGroupGhost();drawPolygon();drawRoadGuide();}
   if(!document.hidden&&animated)animationTimer=setTimeout(()=>{animationTimer=null;draw();},80);
  });
 }
 function drawSelection(map,id){const found=editablePlacement(map,id);if(!found)return;const o=found.object,l=found.layer,asset=state.catalog.library.find(a=>a.id===o.assetId),world=p=>M.toWorld(l.transform,M.toWorld(o,M.flipPoint(o,p)));if(asset){const a=asset.anchor||{x:.5,y:0},size=M.assetSize(asset,o),points=[[-a.x*size.width,-a.y*size.height],[(1-a.x)*size.width,-a.y*size.height],[(1-a.x)*size.width,(1-a.y)*size.height],[-a.x*size.width,(1-a.y)*size.height]].map(([x,y])=>world({x,y}));ctx.strokeStyle='#8dccff';ctx.lineWidth=1/state.zoom;ctx.setLineDash([4/state.zoom,3/state.zoom]);polygon(points);ctx.stroke();ctx.setLineDash([]);}circle(world(o.ground||{x:0,y:0}),'#ffc85e',o.name);}
 function brushTool(){return ['paint','erase','image-erase','image-restore','block','unblock'].includes(state.tool);}
 function drawBrush(){if(stageMode||!state.brushCursor||!brushTool()||state.tab!=='Blockers'&&!activeLayer(values(),state.tab==='Ground')&&!shadowBrush())return;const road=state.tab==='Ground'&&state.tool==='paint'&&state.paintMode==='road'&&!!pairedRoad(),p=state.brushCursor,r=state.size/2;ctx.save();ctx.translate(p.x,p.y);let angle=0;if(shadowBrush())angle=((ShadowPaint.existing(values(),state.ground)||{}).transform||{}).angle||0;else if(state.tool==='paint'||state.tool==='erase'&&state.eraseTarget==='layer')angle=(M.groundLayer(values(),state.ground).transform||{}).angle||0;else if(['image-erase','image-restore'].includes(state.tool)||state.eraseTarget==='image'){const f=editableImage(values(),state.selection[0]);if(f)angle=(f.layer.transform&&f.layer.transform.angle||0)+(f.object.angle||0);}ctx.rotate(angle*Math.PI/180);ctx.lineWidth=1/state.zoom;ctx.strokeStyle='#ffffff';ctx.shadowColor='#000';ctx.shadowBlur=2;const shape=radius=>{ctx.beginPath();if(!road&&state.shape==='square')ctx.rect(-radius,-radius,radius*2,radius*2);else ctx.arc(0,0,radius,0,Math.PI*2);ctx.stroke();};shape(r);if(!road&&!['block','unblock'].includes(state.tool)&&state.hardness>0&&state.hardness<1){ctx.setLineDash([3/state.zoom,3/state.zoom]);ctx.globalAlpha=.7;shape(r*state.hardness);}ctx.restore();}
 function gizmoGeometry(map){return !stageMode&&state.tool==='select'?Gizmos.geometry(map||visibleScenery(Selection.soloMap(values(),state.solo)),state.selection,assetTable(),state.zoom):null;}
 function refreshTransformFields(committed=false){
  const chosen=selectedObject(),layer=state.layerSelection&&activeLayer(values(),state.tab==='Ground'),object=layer?layer.transform||{x:0,y:0,scale:1,angle:0}:chosen&&chosen.object;
  if(!object)return;
  const fields=layer?{'Layer scale':'scale','Layer angle':'angle','Layer x':'x','Layer y':'y'}:{'Image scale':'scale',angle:'angle',x:'x',y:'y',X:'x',Y:'y','Wall rotation':'wallRotation','Spawn radius':'radius'};
  for(const label of right.querySelectorAll('label')){
   const text=label.querySelector('span')?.textContent,input=label.querySelector('input');
   if(!text||!input||document.activeElement===input)continue;
   const key=fields[text];let value;
   if(chosen?.kind==='building'&&object.kind===3&&['Destination X','Destination Y'].includes(text)){
    const layout=barracksSpawnLayout(object);
    if(!layout)continue;
    value=Math.round(layout.position[text==='Destination X'?'x':'y']*1000)/1000;
   }else if(key==='radius')value=object.radius??0;
   else if(key)value=key==='wallRotation'?wallAngle(object):chosen?.kind==='barracks-spawn'&&['x','y'].includes(key)?Math.round(object[key]*1000)/1000:object[key];
   else continue;
   if(input.value!==String(value))input.value=value;
   if(committed)input.dataset.modelValue=input.value;
  }
 }
 function polygon(points){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();}
 function drawStageArtwork(map,objects,out,cacheScenery){
  const parts=previewBuildings().flatMap(building=>{
   const opacity=buildingAvailable(building)?1:.4;
   return artworkRecords(building).flatMap((record,index)=>{
    const parts=buildingRenderer.parts(building,record),previewOpacity=index?opacity*.5:opacity;
    // Use one shared footprint and shadow while comparing the stacked models.
    return (index?parts.filter(part=>!part.ground):parts).map(part=>{
     const preview=Object.assign({},part,{previewOpacity});
     if(index&&part.sprite){
      const color=part.sprite.color||{},alpha=(color.a===undefined?255:color.a)*previewOpacity;
      preview.sprite=Object.assign({},part.sprite,{color:Object.assign({},color,{a:alpha})});
     }
     return preview;
    });
   });
  });
  const runtime=buildingRuntime();
  const drawPart=part=>{out.save();out.globalAlpha*=part.previewOpacity;buildingRenderer.draw(out,part,state.images,runtime);out.restore();};
  const byBuilding=new Map();for(const part of parts){if(!byBuilding.has(part.building))byBuilding.set(part.building,[]);byBuilding.get(part.building).push(part);}const groups=Array.from(byBuilding,([building,parts])=>({building,y:building.y,rank:BuildingLayers.rank(map,building.renderAfter),parts}));
  for(const offer of placementStage().specials||[])if(offer.enabled!==false||stageMode&&state.tab==='Buildings'&&state.selection.includes('special:'+offer.id))groups.push({offer,y:offer.y,rank:BuildingLayers.rank(map)});
  for(const object of objects)groups.push({object,y:object.y,rank:object.floor?-1:object.index*2+1});
  groups.sort((a,b)=>a.rank-b.rank||(a.object&&b.object?a.object.index-b.object.index:0)||b.y-a.y);
  const time=Date.now()/1000,animates=group=>group.object?.o.spriteAnimation&&group.object.o.opacity!==0;
  for(let i=0;i<groups.length;){
   const group=groups[i];
   if(group.object){
    if(cacheScenery&&animates(group)){
     const item=group.object;Paint.object(out,item.o,item.layer,state.images,time);i++;continue;
    }
    const start=i;
    do{i++;}while(i<groups.length&&groups[i].object&&(!cacheScenery||!animates(groups[i])));
    const end=i;
    const paint=target=>{for(let j=start;j<end;j++){const item=groups[j].object;Paint.object(target,item.o,item.layer,state.images,time);}};
    if(cacheScenery){
     const key='objects:'+group.object.o.id+':'+groups[end-1].object.o.id;
     stageRasters.draw(out,key,[],paint);
    }else paint(out);
   }else{
    if(group.offer){
     const b=group.offer;out.save();if(b.enabled===false)out.globalAlpha*=.4;
     Paint.apply(out,Paint.matrix(b));Paint.sprites(out,b.sprites||[],state.images,b.origin||b);out.restore();
    }else for(const part of group.parts.filter(p=>p.ground).concat(group.parts.filter(p=>!p.ground)))drawPart(part);
    i++;
   }
  }
 }
 function drawMapPlacementFootprints(){
  if(!state.placementFootprints)return;
  ctx.strokeStyle='#ffe18acc';ctx.fillStyle='#ffe18a16';ctx.lineWidth=1.5/state.zoom;ctx.setLineDash([5/state.zoom,3/state.zoom]);
  for(const building of visibleBuildings()){const record=stageRecord(building);if(record&&record.step&&record.step.length){polygon(record.step.map(point=>buildingPosition(building,point)));ctx.fill();ctx.stroke();}}
  ctx.setLineDash([]);
 }
 function drawGateFacing(building){
  const faces={NE:{x:1,y:Math.tan(Math.PI/6)},NW:{x:-1,y:Math.tan(Math.PI/6)},SE:{x:1,y:-Math.tan(Math.PI/6)},SW:{x:-1,y:-Math.tan(Math.PI/6)}},n=building.kind===6&&faces[building.wallFacing];if(!n)return;
  const start=buildingPosition(building,{x:0,y:0}),end=buildingPosition(building,{x:n.x*100,y:n.y*100}),dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy),size=8/state.zoom,ux=dx/length,uy=dy/length;
  ctx.save();ctx.strokeStyle='#66e1eb';ctx.lineWidth=2/state.zoom;ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);ctx.moveTo(end.x-ux*size-uy*size*.6,end.y-uy*size+ux*size*.6);ctx.lineTo(end.x,end.y);ctx.lineTo(end.x-ux*size+uy*size*.6,end.y-uy*size-ux*size*.6);ctx.stroke();ctx.restore();
 }
 function drawFirstUpgradeCard(building,record){
  const card=record&&record.firstUpgradeCard;
  if(!card)return;
  ctx.save();
  Paint.apply(ctx,M.buildingMatrix(building));
  Paint.sprites(ctx,card.sprites,state.images,card.origin);
  ctx.restore();
 }
 function drawBuildingGhost(){
  const ghost=ghostBuilding();if(!ghost||!ghost.record)return;const b=ghost.building,r=ghost.record,parts=buildingRenderer.parts(b,r);
  ctx.save();ctx.globalAlpha=.65;for(const part of parts.filter(p=>p.ground).concat(parts.filter(p=>!p.ground).sort((a,b)=>b.y-a.y)))buildingRenderer.draw(ctx,part,state.images,buildingRuntime());ctx.restore();
  if(state.showBlockers){ctx.fillStyle='#ff991f55';ctx.strokeStyle='#ffac3d';ctx.lineWidth=1.5/state.zoom;for(const shape of r.blockers||[]){polygon(shape.map(p=>buildingPosition(b,p)));ctx.fill();ctx.stroke();}}
  if(r.step&&r.step.length){ctx.strokeStyle='#ffe18a';ctx.lineWidth=2/state.zoom;ctx.setLineDash([4/state.zoom,3/state.zoom]);polygon(r.step.map(p=>buildingPosition(b,p)));ctx.stroke();ctx.setLineDash([]);}drawGateFacing(b);
  if(firstUpgradeCardsVisible())drawFirstUpgradeCard(b,r);
 }
 function spawnRadiusHandle(){if(!stageMode||state.tab!=='Spawns')return null;const id=state.selection.find(id=>id.startsWith('spawn:')),spawn=id&&placementStage().spawns.find(s=>'spawn:'+s.id===id);return spawn?{spawn,point:{x:spawn.x+Math.max(spawn.radius||0,26/state.zoom),y:spawn.y}}:null;}
 function drawSpawnCircle(spawn,color){const selected=state.selection.includes('spawn:'+spawn.id),radius=spawn.radius||0;if(radius>0){ctx.save();ctx.fillStyle=color+'12';ctx.strokeStyle=color;ctx.lineWidth=(selected?2:1)/state.zoom;ctx.setLineDash([5/state.zoom,4/state.zoom]);ctx.beginPath();ctx.arc(spawn.x,spawn.y,radius,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();}if(selected&&state.tab==='Spawns'){const h=spawnRadiusHandle();if(h){ctx.save();ctx.strokeStyle=color;ctx.lineWidth=1/state.zoom;ctx.beginPath();ctx.moveTo(spawn.x,spawn.y);ctx.lineTo(h.point.x,h.point.y);ctx.stroke();circle(h.point,'#ffe08a','',6/state.zoom);ctx.restore();}}}
 function drawBarracksSpawnMarkers(pointLabels){
  for(const {building,layout}of barracksSpawnMarkers()){
   const selected=state.selection.includes('barracks-spawn:'+building.id),p=layout.position,spawn=layout.spawn,z=state.zoom;
   const color=layout.inherited?'#93e7eb':'#ffd36d',separate=Math.hypot(spawn.x-p.x,spawn.y-p.y)>1;
   const mark=(point,fill,letter,label)=>{
    const labelOffset=17;
    if(pointLabels)pointLabels.push({point,label,radius:selected?15:11,labelOffset});
    circle(point,fill,'',11/z);
    ctx.save();ctx.translate(point.x,point.y);ctx.scale(1/z,-1/z);ctx.font='bold 12px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#172b34';ctx.fillText(letter,0,0);
    ctx.font='11px Arial';ctx.textAlign='left';ctx.fillStyle='#f1f5f8';ctx.strokeStyle='#17212d';ctx.lineWidth=3;ctx.strokeText(label,labelOffset,-2);ctx.fillText(label,labelOffset,-2);ctx.restore();
   };
   ctx.save();if(building.enabled===false)ctx.globalAlpha=.55;
   if(separate){
    ctx.strokeStyle=color;ctx.lineWidth=1/z;ctx.setLineDash([4/z,3/z]);ctx.beginPath();ctx.moveTo(spawn.x,spawn.y);ctx.lineTo(p.x,p.y);ctx.stroke();ctx.setLineDash([]);
    mark(spawn,'#93e7eb','S','Spawn');
   }
   mark(p,color,separate?'D':'S',building.name+(separate?' destination':' spawn'));
   if(selected){ctx.strokeStyle='#fff3af';ctx.lineWidth=2/z;ctx.beginPath();ctx.arc(p.x,p.y,15/z,0,Math.PI*2);ctx.stroke();}
   ctx.restore();
  }
 }
 function drawStage(){const stage=placementStage(),buildings=previewBuildings();
  if(state.showBlockers){ctx.fillStyle='#ff991f55';ctx.strokeStyle='#ffac3d';ctx.lineWidth=1.5/state.zoom;for(const building of visibleBuildings()){const record=stageRecord(building);for(const shape of record&&record.blockers||[]){polygon(shape.map(p=>buildingPosition(building,p)));ctx.fill();ctx.stroke();}}}
  for(const building of buildings)if(state.selection.includes('building:'+building.id)||state.selection.includes('purchase:'+building.id)||state.selection.includes('barracks-spawn:'+building.id)){const record=stageRecord(building);ctx.strokeStyle='#ffe18a';ctx.lineWidth=2/state.zoom;ctx.setLineDash([4/state.zoom,3/state.zoom]);if(record&&record.step&&record.step.length){polygon(record.step.map(p=>buildingPosition(building,p)));ctx.stroke();}else{ctx.beginPath();ctx.arc(building.x,building.y,12/state.zoom,0,Math.PI*2);ctx.stroke();}ctx.setLineDash([]);if(!state.selection.includes('purchase:'+building.id))drawGateFacing(building);}
  if(state.tab==='Buildings')for(const offer of stage.specials)if(state.selection.includes('special:'+offer.id)){ctx.strokeStyle='#ffda45';ctx.lineWidth=2/state.zoom;ctx.beginPath();ctx.arc(offer.x,offer.y,12/state.zoom,0,Math.PI*2);ctx.stroke();}
  if(firstUpgradeCardsVisible())for(const building of visibleBuildings().sort((a,b)=>b.y-a.y))drawFirstUpgradeCard(building,stageRecord(building));
  const markers=[];
  const path=state.tab==='Paths'?stage.graphs.find(graph=>graph.id===state.graph):null;
  const pointLabels=path?path.nodes.map(point=>({point,label:point.id===path.chokepoint?'Chokepoint':point.id===path.entry?'Start':point.goal?'Goal':''})):[];
  if(['Spawns','Paths','Waves'].includes(state.tab)){
   const wave=state.tab==='Waves'&&Array.isArray(stage.config.WaveCfg)&&stage.config.WaveCfg[state.wave];let entries=[];if(wave)try{entries=WaveEditor.entries(wave,state.catalog.interval);}catch(_){/* The wave inspector exposes the invalid schedule and its explicit repair action. */}
   for(const spawn of stage.spawns){
    if(path&&!path.spawnIds.includes(spawn.id))continue;
    const total=entries.filter(e=>e.spawnId===spawn.id).reduce((n,e)=>n+e.count,0);
    if(state.tab==='Waves'&&!total)continue;
    const selected=state.selection.includes('spawn:'+spawn.id);
    const color=selected?'#ff8d42':'#ffd66d';
    drawSpawnCircle(spawn,color);circle(spawn,color,'');
    markers.push({point:spawn,color,label:spawn.name+(state.tab==='Waves'?' · '+total+' units':'')});
   }
   if(path){
    const pathColor='#71d6df',nodes=new Map(path.nodes.map(node=>[node.id,node]));ctx.strokeStyle=pathColor;ctx.lineWidth=2.5/state.zoom;
    const spread=path.spread===undefined?Math.max(0,...stage.spawns.filter(s=>path.spawnIds.includes(s.id)).map(s=>s.radius||0)):path.spread;if(spread>0){ctx.save();ctx.strokeStyle=pathColor+'18';ctx.lineWidth=spread*2;ctx.lineCap='round';ctx.lineJoin='round';for(const edge of path.edges){const a=nodes.get(edge.from),b=nodes.get(edge.to);if(a&&b){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}}ctx.restore();}
    for(const edge of path.edges){const a=nodes.get(edge.from),b=nodes.get(edge.to);if(!a||!b)continue;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);if(length*state.zoom>30){const x=a.x+dx*.58,y=a.y+dy*.58,ux=dx/length,uy=dy/length,size=9/state.zoom;ctx.beginPath();ctx.moveTo(x-ux*size-uy*size*.55,y-uy*size+ux*size*.55);ctx.lineTo(x,y);ctx.lineTo(x-ux*size+uy*size*.55,y-uy*size-ux*size*.55);ctx.stroke();}}
    for(const {point,label} of pointLabels){circle(point,point.id===path.chokepoint?'#ff615b':point.goal?'#9bd47c':'#6ed5dc',label);if(state.selection.includes('node:'+point.id)){ctx.strokeStyle='#ffda45';ctx.lineWidth=3/state.zoom;ctx.beginPath();ctx.arc(point.x,point.y,12/state.zoom,0,Math.PI*2);ctx.stroke();}}
    if(path.chokepoint?.edgeId){const point=Chokepoint.point(path);if(point)circle(point,'#ff615b','Chokepoint');}
   }
   if(state.nav&&state.navSignature!==navigationSignature())state.nav=null;
   if(state.tab==='Paths'&&state.nav){ctx.strokeStyle='#f0cf55';ctx.lineWidth=3/state.zoom;ctx.beginPath();state.nav.points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();ctx.strokeStyle='#f0cf5580';ctx.lineWidth=1.5/state.zoom;for(const trace of state.nav.traces||[]){ctx.beginPath();trace.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();}}
  }
  if(state.tab==='Paths'||(state.tab==='Buildings'&&state.showBuildingNames)){
   for(const building of buildings)markers.push({point:building,color:'#ffac3d',label:building.name});
  }
  if(state.tab==='Buildings')drawBarracksSpawnMarkers(markers.length?pointLabels:null);
  if(markers.length)drawStageLabels(markers,pointLabels);
  if(state.tab==='Spawns'){
   circle(stage.hero,'#d6a2ed','Hero start');
   const position=stageTaskPosition(stage);
   circle(position,state.selection.includes('tasks-position')?'#ffd66d':'#f6ad74','Tasks position');
  }
 }
 function drawStageLabels(markers,pointLabels){
  const width=view.clientWidth,height=view.clientHeight,tx=width/2+state.pan.x,ty=height/2+state.pan.y,toScreen=p=>({x:tx+p.x*state.zoom,y:ty-p.y*state.zoom});
  const screenMarkers=markers.map(marker=>({...marker,screen:toScreen(marker.point)}));
  const occupied=screenMarkers.map(({screen:p})=>({x:p.x-6,y:p.y-6,w:12,h:12}));
  const x0=Math.max(2,tx-state.map.size.width/2*state.zoom+2),x1=Math.min(width-2,tx+state.map.size.width/2*state.zoom-2),y0=Math.max(2,ty-state.map.size.height/2*state.zoom+2),y1=Math.min(height-2,ty+state.map.size.height/2*state.zoom-2);
  ctx.save();ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);ctx.font='11px Arial';ctx.lineWidth=1;
  for(const {point,label,radius=12,labelOffset=8} of pointLabels){
   const p=toScreen(point),labelWidth=label?ctx.measureText(label).width+labelOffset+2:0;
   occupied.push({x:p.x-radius,y:p.y-radius,w:radius+Math.max(radius,labelWidth),h:radius*2});
  }
  const overlap=(a,b)=>a.x<b.x+b.w+3&&a.x+a.w+3>b.x&&a.y<b.y+b.h+3&&a.y+a.h+3>b.y;
  for(const marker of screenMarkers){const p=marker.screen;if(p.x<x0-8||p.x>x1+8||p.y<y0-8||p.y>y1+8)continue;const width=ctx.measureText(marker.label).width+10,height=18,candidates=[];
   for(const dy of [-9,13,-31,35,-53,57,-75,79])for(const side of [1,-1])candidates.push({x:Math.max(x0,Math.min(x1-width,p.x+(side===1?11:-width-11))),y:Math.max(y0,Math.min(y1-height,p.y+dy)),w:width,h:height});
   const collisions=box=>occupied.filter(other=>overlap(box,other)).length;
   const box=candidates.find(box=>!occupied.some(other=>overlap(box,other)))||candidates.reduce((best,box)=>collisions(box)<collisions(best)?box:best);
   occupied.push(box);
   ctx.strokeStyle=marker.color;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(Math.max(box.x,Math.min(box.x+width,p.x)),Math.max(box.y,Math.min(box.y+height,p.y)));ctx.stroke();ctx.fillStyle='#202930e8';ctx.fillRect(box.x,box.y,width,height);ctx.fillStyle='#f1f5f8';ctx.fillText(marker.label,box.x+5,box.y+12);
  }
  ctx.restore();
 }

 function hit(p){
 if(stageMode)return stageHit(p);
 const map=Selection.soloMap(state.map,state.solo),assets=assetTable();
 if(state.tab==='Ground'){
  for(const layer of groundLayers(map).slice().reverse())if(layer.opacity!==0)for(const object of (layer.images||[]).slice().reverse())if(picking.hit(object,layer,p,assets,state.images))return object.id;
 }else for(const item of visibleSceneryOrder(map).slice().reverse())if(picking.hit(item.o,item.layer,p,assets,state.images))return item.o.id;
 return null;
}
 function refreshSaveButtonState(){
  if(!stageMode||!state.snap)return;
  const saveButton=top.querySelector('[data-action="save"]');
  if(!saveButton)return;
  if(state.snap.dirty||pendingLayoutEdits.length||pendingWaveStepBatches){saveButton.disabled=false;return;}
  const context=focusContext();
  saveButton.disabled=!Array.from(root.querySelectorAll('input[data-model-value]')).some(input=>
   input.type!=='checkbox'&&input.value!==input.dataset.modelValue&&input.closest('label')?.dataset.focusContext===context);
 }
 root.addEventListener('input',()=>{if(!activeDialog)refreshSaveButtonState();});
 // Let Chromium finish its native focus transition before replacing form controls.
 root.addEventListener('change',()=>{if(changeTimer!==null)clearTimeout(changeTimer);changeTimer=setTimeout(()=>{changeTimer=null;if(deferredRender){deferredRender=false;render();}},0);},true);
 root.addEventListener('keydown',editorKey);root.addEventListener('keydown',e=>{if(activeDialog||state.closed||stageMode||e.defaultPrevented||e.key!=='Delete'||e.ctrlKey||e.metaKey||state.drag||state.tab==='Blockers')return;const target=e.target;if(target&&(target.closest('input,textarea,select')||target.isContentEditable))return;if(state.selection.length||state.layerSelection){e.preventDefault();remove();}});
 canvas.ondblclick=e=>{if(!stageMode&&state.tool==='polygon'&&(state.lassoPoints||[]).length>=3){e.preventDefault();finishPolygon();}};canvas.oncontextmenu=e=>e.preventDefault();canvas.onwheel=e=>{if(spawnRadiusWheel(e))return;e.preventDefault();if(state.drag||activeDialog||state.loading||!stageCanvasReady())return;if(!stageMode&&e.shiftKey&&brushTool()){if(state.drag)return;const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:1),minimum=['block','unblock'].includes(state.tool)?.25:5;state.size=Math.max(minimum,Math.min(1500,Number((state.size*Math.exp(Math.max(-.5,Math.min(.5,-delta*.002)))).toFixed(2))));state.brushCursor=world(screen(e));renderRight();draw();return;}const p=screen(e),before=world(p);state.zoom=Math.max(.04,Math.min(4,state.zoom*Math.exp(-e.deltaY*.001)));state.pan.x=p.x-view.clientWidth/2-before.x*state.zoom;state.pan.y=p.y-view.clientHeight/2+before.y*state.zoom;draw();};
 canvas.onpointerdown=event=>{
 if(state.closed||!stageCanvasReady()||state.loading||activeDialog||event.isPrimary===false||state.drag)return;
 if(stageMode&&state.tab==='Buildings'&&state.tool==='building'&&event.button===2){event.preventDefault();cancelBuildingPlacement();return;}
 if(stageMode&&state.tab==='Spawns'&&state.tool==='tasks-position'&&event.button===2){event.preventDefault();state.tool='select';render();return;}
 canvas.focus({preventScroll:true});const screenPoint=screen(event),raw=world(screenPoint),point=['block','unblock','polygon'].includes(state.tool)?raw:snapped(raw);
 const inPaths=stageMode&&state.tab==='Paths',modifier=event.ctrlKey||event.metaKey;
 const insertOnLine=inPaths&&event.button===0&&!modifier&&!event.shiftKey&&(state.tool==='select'||state.tool==='node');
 const pathTarget=inPaths&&!event.altKey&&(event.button===0||event.button===2)?pathHit(raw,insertOnLine):null;
 if(pathTarget?.target.startsWith('node:')&&(event.button===2||modifier)){
  event.preventDefault();const id=pathTarget.target.slice(5);
  if(event.button===2)removePathNode(id);else insertPathNode(id);
  return;
 }
 try{canvas.setPointerCapture(event.pointerId);}catch(_){}
 if(stageMode&&['Stage','Waves'].includes(state.tab)&&event.button===0||event.altKey||event.button===1||state.tool==='pan'||event.button!==0&&!(event.button===2&&!stageMode&&state.tab==='Decoration'&&state.tool==='place')){
  const sceneryMenu=!stageMode&&state.tab==='Decoration'&&state.tool==='select'&&event.button===2&&!event.altKey;
  state.drag={pan:true,start:screenPoint,before:clone(state.pan),pointerId:event.pointerId,sceneryMenu};return;
 }
 if(insertOnLine&&pathTarget?.edge){
  state.drag={pathInsert:pathTarget,start:screenPoint,pointerId:event.pointerId,context:currentContext()};return;
 }
 if(stageMode&&state.tab==='Spawns'&&state.tool==='tasks-position'){
  const size=state.map.size;
  if(Math.abs(point.x)>size.width/2||Math.abs(point.y)>size.height/2){message('Choose a Tasks position inside the map.',true);return;}
  state.tool='select';
  edit(stage=>setStageTaskPosition(stage,point));return;
 }
 const radiusHandle=event.button===0&&spawnRadiusHandle();
 if(radiusHandle&&Math.hypot(raw.x-radiusHandle.point.x,raw.y-radiusHandle.point.y)<=10/state.zoom){startLayoutDrag(raw,event.pointerId,radiusHandle.spawn);return;}
 if(event.button===2){
  const before=clone(values()),working=clone(before);state.drag={deleteObjects:true,before,working,last:raw,pointerId:event.pointerId};sweepDelete(state.drag,raw);return;
 }
 if(!stageMode&&state.tool==='polygon'){
  if(state.lassoCommitting)return;const points=state.lassoPoints||(state.lassoPoints=[]);
  if(points.length>=3&&(event.detail>=2||Math.hypot(point.x-points[0].x,point.y-points[0].y)<=10/state.zoom)){finishPolygon();return;}
  const last=points[points.length-1];if(!last||Math.hypot(point.x-last.x,point.y-last.y)>.001)points.push(point);state.lassoHover=null;renderRight();draw();return;
 }
 if(!stageMode&&state.tool==='group'){
  if(!state.groupData)return;const key=currentKey(),id=state.groupId,scale=state.groupScale||1,angle=state.groupAngle||0;
  enqueue(async()=>{if(state.closed||currentKey()!==key)return;apply(await options.ipc('world-group-place',{key,version:state.snap.version,id,position:point,scale,angle}));});return;
 }
 const selectingObjects=!stageMode&&state.tool==='select',mapTarget=selectingObjects?hit(raw):null;
 if(selectingObjects&&!(event.shiftKey&&mapTarget)){
  const geometry=gizmoGeometry(),handle=Gizmos.hit(geometry,raw,state.zoom);if(handle){state.drag={before:clone(values()),ids:state.selection.slice(),gizmo:Gizmos.begin(geometry,handle,raw),pointerId:event.pointerId};if(state.layerSelection){const layer=activeLayer(values(),state.tab==='Ground');if(layer){state.drag.layer=layer.id;state.drag.groundLayer=state.tab==='Ground';}}draw();return;}
 }
 if(!stageMode&&state.tool==='ground-image'){
   if(shadowBrush()){state.tool='paint';render();return;}
  if(!activeLayer(values(),true)){message('Add a ground layer first.',true);return;}const layer=state.ground,asset=state.catalog.library.find(a=>a.id===state.asset),scale=state.imageScale||1;
  edit(map=>{const placed=M.placeGroundImage(map,layer,asset,point);placed.object.scale=scale;Object.assign(map,placed.map);state.layerSelection=false;state.selection=[placed.object.id];});return;
 }
 if(!stageMode&&(['image-erase','image-restore'].includes(state.tool)||state.tool==='erase'&&state.eraseTarget==='image'&&!shadowBrush())){
  const found=editableImage(values(),state.selection[0]);if(!found){message('Select a placed image before editing its mask.',true);return;}
  try{editableSelection([found.object.id]);}catch(error){message(error.message,true);return;}
  state.drag={maskId:found.object.id,line:!!event.shiftKey,startPoint:point,pointerId:event.pointerId,stroke:{points:[point],size:state.size,shape:state.shape,hardness:state.hardness,opacity:state.opacity,op:state.tool==='image-restore'?'paint':'erase'}};draw();return;
 }
 if(!stageMode&&['paint','erase','block','unblock'].includes(state.tool)){
  const blocker=['block','unblock'].includes(state.tool);if(state.tool==='paint'&&!state.asset){message('Select an asset first.',true);return;}
  const shadow=!blocker&&shadowBrush();if(shadow&&state.tool==='erase'&&!ShadowPaint.existing(values(),state.ground))return;
  const prepared=shadow?ShadowPaint.prepare(values(),state.ground):null,target=blocker?M.MAP_BLOCKERS:prepared?prepared.id:state.ground;
  if(!blocker)try{M.assertEditable(M.groundLayer(prepared?prepared.map:values(),target));}catch(error){message(error.message,true);return;}
  state.drag={target,shadow,tool:state.tool,line:!!event.shiftKey,startPoint:point,pointerId:event.pointerId,stroke:{nativeSize:true,points:[point],size:state.size,shape:state.shape,hardness:state.hardness,opacity:state.opacity,assetId:state.asset,textureScale:state.textureScale,edgeTolerance:blocker?(state.brushEdgeTolerance===undefined?1:state.brushEdgeTolerance):undefined,op:['erase','unblock'].includes(state.tool)?'erase':'paint'}};
  if(!blocker&&state.tool==='paint'){
   const asset=state.catalog.library.find(a=>a.id===state.asset);if(!Terrain.groundAsset(asset)){state.drag=null;message('Choose a Field, Road or Road up texture.',true);return;}
   if(Terrain.terrainRole(asset)==='field')state.drag.stroke.roadCutout=true;
   const pair=pairedRoad(asset);if(state.paintMode==='road'&&pair)Object.assign(state.drag.stroke,{mode:'road',assetId:pair.surface.id,edgeAssetId:pair.edge.id,edgeScale:state.edgeScale,edgeSmoothing:state.edgeSmoothing,edgeStyle:state.edgeStyle,edgeWidthMode:'fixed',edgeExterior:state.edgeExterior,shape:'round',hardness:1});
    if(state.drag.stroke.mode==='road'){
     const start=roadAnchor();
     if(start){
      state.roadStart=null;state.drag.line=true;state.drag.startPoint=start;state.drag.stroke.points=[start,point];
     }else if(event.shiftKey){
      state.roadStart={point,layer:target,asset:state.asset,context:currentContext(),version:state.snap.version};
      state.brushCursor=raw;state.drag=null;
     }
    }
  }draw();return;
 }
 if(!stageMode&&state.tool==='place'){
  if(!activeLayer(values(),false)){message('Add an object layer first.',true);return;}
  const {layer,min,max,randomFlipX}=state,asset=state.catalog.library.find(a=>a.id===state.asset);
  edit(map=>{
   const placed=M.place(map,layer,asset,point,min,max);
   if(randomFlipX)placed.object.flipX=Math.random()<.5;
   Object.assign(map,placed.map);
   state.layerSelection=false;
   state.selection=[placed.object.id];
  });
  return;
 }
 const e=event,p=point;
if(stageMode&&state.tool==='building'){const choice=buildingChoice(),asset=choice&&choice.placement;if(!asset){message('Choose a building.',true);return;}edit(s=>{if(asset.kind===1&&!asset.special&&s.buildings.some(b=>b.kind===1))throw Error('Select and move the existing main hall.');const copy=StageNames.prepareBuilding(s,clone(asset));copy.origin={x:copy.x,y:copy.y};copy.x=p.x;copy.y=p.y;copy.enabled=true;copy.unlock=1;if(copy.special){copy.id='offer-'+s.nextSpecial++;s.specials.push(copy);state.selection=['special:'+copy.id];}else{copy.id=s.nextBuilding++;s.buildings.push(copy);state.selection=['building:'+copy.id];}});return;}
if(stageMode&&state.tool==='spawn'){edit(s=>{Object.assign(s,M.newSpawn(s,p,state.map));state.spawn=s.spawns[s.spawns.length-1].id;state.graph=s.graphs[s.graphs.length-1].id;state.selection=['spawn:'+state.spawn];});return;}
if(stageMode&&state.tool==='node'&&!(pathTarget?.edge&&modifier)){const graphId=state.graph;edit(s=>{const g=s.graphs.find(g=>g.id===graphId);if(!g)throw Error('Select a path first.');const id=uniqueId(g.nodes,'node-');g.nodes.push({id,x:p.x,y:p.y,goal:false});state.selection=['node:'+id];});return;}
 const target=inPaths?pathTarget?.target:selectingObjects?mapTarget:hit(stageMode&&['Buildings','Spawns'].includes(state.tab)?raw:point);
 if(!stageMode&&state.tool==='delete'){if(target){state.layerSelection=false;state.selection=[target];remove();}return;}
 if(stageMode&&state.tool==='connect'){if(!target||!target.startsWith('node:'))return;const node=target.slice(5);if(!state.connect){state.connect=node;message('Select the destination node.');}else{const from=state.connect,graphId=state.graph;state.connect=null;edit(s=>{if(from===node)throw Error('A node cannot connect to itself.');const g=s.graphs.find(g=>g.id===graphId);if(!g||!g.nodes.some(n=>n.id===from)||!g.nodes.some(n=>n.id===node))throw Error('Select two existing points on the same path.');if(g.edges.some(e=>e.from===from&&e.to===node))throw Error('These points are already connected.');g.edges.push({id:uniqueId(g.edges,'edge-'),from,to:node,weight:1});g.nodes.find(n=>n.id===from).goal=false;});}return;}
 const wholeLayer=selectingObjects&&!event.shiftKey&&state.layerSelection&&(state.selection.includes(target)||!state.selection.length);
 if(!stageMode&&(state.tool==='layer'||wholeLayer)){
  const clickObject=wholeLayer?target:null;
  dragLayer(point,event.pointerId,clickObject);
  if(state.drag||!clickObject)return;
 }
 if(target){
  state.layerSelection=false;
  const previousSelection=state.selection;
  if(!stageMode){const found=Selection.entry(values(),target);if(found){if(found.ground)state.ground=found.layer.id;else state.layer=found.layer.id;}}
  if(event.shiftKey)state.selection=state.selection.includes(target)?state.selection.filter(id=>id!==target):state.selection.concat(target);else if(!state.selection.includes(target))state.selection=[target];
  if(!stageMode){
   revealSelectedLayers();
   try{editableSelection(state.selection);}catch(error){message(error.message,true);renderRight();renderLayerPane(target);draw();return;}
   if(!state.selection.includes(target)){renderRight();renderLayerPane();draw();return;}
  }
  if(target.startsWith('spawn:')){state.spawn=Number(target.slice(6));state.graph=(values().graphs.find(g=>g.spawnIds.includes(state.spawn))||{}).id;}
  if(stageMode&&target.startsWith('purchase:'))state.selection=[target];
  if(stageMode&&target.startsWith('edge:')){renderRight();draw();return;}
  if(stageMode&&target.startsWith('barracks-spawn:')){state.selection=[target];startBarracksSpawnDrag(Number(target.slice(15)),point,event.pointerId);renderRight();renderLayerPane();draw();return;}
  if(stageMode&&state.selection.some(id=>{const object=stageEntity(values(),id,state.graph);return object&&(!Number.isFinite(object.x)||!Number.isFinite(object.y));})){renderRight();draw();message('Fix the selected coordinates in the inspector before dragging.',true);return;}
  const moveBuilding=state.tab==='Buildings'&&/^(building|special):/.test(target)&&state.selection.every(id=>/^(building|special):/.test(id));
  const movePoint=state.tab==='Paths'&&target.startsWith('node:')&&state.selection.every(id=>id.startsWith('node:'));
  const moveSpawn=state.tab==='Spawns'&&target.startsWith('spawn:')&&state.selection.every(id=>id.startsWith('spawn:'));
  if(stageMode&&(moveBuilding||movePoint||moveSpawn)){
   startLayoutDrag(point,event.pointerId);
   if(state.selection!==previousSelection){renderRight();if(moveBuilding||moveSpawn)refreshStageCards();}
   draw();return;
  }
  state.drag={start:point,before:stageMode?clone(values()):values(),version:stageMode?undefined:state.snap.version,ids:state.selection.slice(),graphId:state.graph,pointerId:event.pointerId,context:currentContext(),purchaseField:target.startsWith('purchase:')?Number(target.slice(9)):null};if(state.drag.purchaseField)state.drag.purchaseLayout=purchaseLayout(values().buildings.find(b=>b.id===state.drag.purchaseField));renderRight();renderLayerPane(target);draw();
 }else{state.layerSelection=false;if(!event.shiftKey)state.selection=[];state.drag={box:true,start:point,current:point,pointerId:event.pointerId};renderRight();draw();}
};
 canvas.onpointermove=event=>{
 if(state.closed||!stageCanvasReady()||state.loading||activeDialog)return;
 const d=state.drag;if(d&&(d.wallRotation||d.spawnRadiusScrub))return;
 if(d&&event.pointerId!==undefined&&d.pointerId!==undefined&&event.pointerId!==d.pointerId)return;
 if(d?.version!==undefined&&d.version!==state.snap.version)return;
 if(d?.pathInsert){
  const p=screen(event);
  if(Math.hypot(p.x-d.start.x,p.y-d.start.y)>5)d.moved=true;
  return;
 }
 const raw=world(screen(event)),point=d&&['block','unblock'].includes(d.tool)?raw:snapped(raw);
 if(!d){
  if(!stageMode&&state.tool==='polygon'){state.lassoHover=raw;canvas.style.cursor='crosshair';draw();return;}
  if(stageMode&&state.tool==='building'||!stageMode&&(brushTool()||state.tool==='group')){state.brushCursor=raw;canvas.style.cursor='crosshair';draw();}
  else{state.brushCursor=null;const handle=Gizmos.hit(gizmoGeometry(),raw,state.zoom);canvas.style.cursor=handle?(handle.kind==='rotate'?'crosshair':handle.corner%2?'nesw-resize':'nwse-resize'):state.tool==='tasks-position'?'crosshair':state.tool==='pan'?'grab':'default';}
  return;
 }
 if(d.barracksSpawn){updateBarracksSpawnDrag(d,point);return;}
 if(d.positions){moveLayoutDrag(d,d.resizeSpawn?raw:point);return;}
 if(d.deleteObjects){sweepDelete(d,raw);return;}
 if(d.gizmo){if(!d.working)d.working=clone(d.before);Gizmos.update(d.gizmo,raw,!!event.shiftKey);if(d.layer)transformLayer(d);else Selection.transformInto(d.working,d.before,d.ids,d.gizmo.pivot,d.gizmo.scale,d.gizmo.rotation);state.snap.value=d.working;if(!stageMode)state.map=d.working;refreshTransformFields();draw();return;}
 if(d.pan){
  const p=screen(event),dx=p.x-d.start.x,dy=p.y-d.start.y;
  if(d.sceneryMenu&&!d.moved){if(Math.hypot(dx,dy)<4)return;d.moved=true;}
  state.pan={x:d.before.x+dx,y:d.before.y+dy};draw();return;
 }
 if(d.stroke){
  state.brushCursor=raw;if(d.line){d.stroke.points=[d.startPoint,point];draw();return;}
  const last=d.stroke.points[d.stroke.points.length-1];if(Math.hypot(point.x-last.x,point.y-last.y)>=(['block','unblock'].includes(d.tool)?Math.max(.02,Math.min(.5,d.stroke.size/64)):Math.max(1,d.stroke.size/32))){d.stroke.points.push(point);draw();}return;
 }
 if(d.box){d.current=point;draw();return;}
 const dx=point.x-d.start.x,dy=point.y-d.start.y;
 if(d.clickObject&&!d.working&&Math.hypot(dx,dy)*state.zoom<4)return;
 if(d.version!==undefined&&!d.working&&!dx&&!dy)return;
 if(!d.working)d.working=clone(d.before);state.snap.value=d.working;if(!stageMode)state.map=d.working;
 if(d.layer){const layer=d.groundLayer?M.groundLayer(values(),d.layer):M.layerOf(values(),d.layer),original=d.groundLayer?M.groundLayer(d.before,d.layer):M.layerOf(d.before,d.layer);if(!layer.transform)layer.transform={x:0,y:0,scale:1,angle:0};layer.transform.x=(original.transform&&original.transform.x||0)+dx;layer.transform.y=(original.transform&&original.transform.y||0)+dy;}
 else if(!stageMode){
  if(!d.objectMoves){
   const source=Selection.index(d.before),draft=Selection.index(d.working);
   d.objectMoves=[];
   for(const id of d.ids){
    const original=source.get(id),target=draft.get(id);
    if(original&&target)d.objectMoves.push({original:original.object,target,world:M.toWorld(original.layer.transform,original.object)});
   }
  }
  for(const {original,target,world} of d.objectMoves){
   const next=dx||dy?M.toLocal(target.layer.transform,{x:world.x+dx,y:world.y+dy}):original;
   target.object.x=next.x;target.object.y=next.y;
  }
 }
 else if(d.purchaseField){const b=d.working.buildings.find(b=>b.id===d.purchaseField),before=d.before.buildings.find(b=>b.id===d.purchaseField),offset=d.purchaseLayout&&d.purchaseLayout.offset||Purchase.offset(before),shift=purchaseOffsetDelta(before,dx,dy);b.purchaseSide=d.purchaseLayout?d.purchaseLayout.side:Purchase.side(before.purchaseSide);b.purchaseOffset={x:offset.x+shift.x,y:offset.y+shift.y};b.purchaseOverride=true;}
 else for(const id of d.ids){
  const start=stageEntity(d.before,id,d.graphId);if(!start)continue;
  const point={x:start.x+dx,y:start.y+dy};
  if(id==='tasks-position')setStageTaskPosition(d.working,point);
  else{const target=stageEntity(d.working,id,d.graphId);if(target){Object.assign(target,point);if(id.startsWith('spawn:'))SpawnBounds.constrain(target,state.map,false);}}
 }
 refreshTransformFields();draw();
};
 canvas.onpointerup=event=>{
 const d=state.drag;if(!d||d.wallRotation||d.spawnRadiusScrub)return;if(event&&event.pointerId!==undefined&&d.pointerId!==undefined&&event.pointerId!==d.pointerId)return;if(event&&Number.isFinite(event.clientX)&&Number.isFinite(event.clientY))canvas.onpointermove(event);
 if(d.barracksSpawn){commitBarracksSpawnDrag(d);return;}
 if(d.positions){commitLayoutDrag(d);return;}
 state.drag=null;
 if(d.pathInsert){
  if(!d.moved&&isCurrent(d.context)&&state.tab==='Paths'&&state.graph===d.pathInsert.graphId)insertPathPointOnEdge(d.pathInsert);
  flushShared();return;
 }
 if(d.pan){
  if(d.sceneryMenu&&!d.moved&&event){
   const id=hit(world(d.start)),target=id&&objectMenuTarget(id);
   if(target)objectMenu.open(event,target,canvas);
  }
  flushShared();return;
 }
 if(d.stroke&&d.maskId){edit(map=>maskStroke(map,d.maskId,d.stroke));flushShared();return;}
 if(d.stroke){edit(map=>{if(d.shadow){const result=ShadowPaint.stroke(map,d.stroke,d.target);Object.assign(map,result.map);state.ground=result.id;}else Object.assign(map,M.stroke(map,d.target,d.stroke));});flushShared();return;}
 if(d.box){
  let revealId;
  if(!stageMode){const a=d.start,b=d.current,map=visibleScenery(Selection.soloMap(values(),state.solo)),ids=new Set(state.selection);
   for(const layer of state.tab==='Ground'?groundLayers(map).map(l=>Object.assign({},l,{objects:l.images||[]})):map.layers)if(!layer.locked&&!layer.hidden&&(state.tab!=='Ground'||layer.opacity!==0))for(const object of layer.objects){if(object.opacity===0)continue;const p=M.toWorld(layer.transform,object);if(p.x>=Math.min(a.x,b.x)&&p.x<=Math.max(a.x,b.x)&&p.y>=Math.min(a.y,b.y)&&p.y<=Math.max(a.y,b.y))ids.add(object.id);}
   revealId=Array.from(ids).find(id=>!state.selection.includes(id));
   state.selection=Array.from(ids);revealSelectedLayers();
  }else{
   const a=d.start,b=d.current,ids=new Set(state.selection);
   for(const item of stageSelectionPoints()){const p=item.point;if(p.x>=Math.min(a.x,b.x)&&p.x<=Math.max(a.x,b.x)&&p.y>=Math.min(a.y,b.y)&&p.y<=Math.max(a.y,b.y))ids.add(item.id);}
   state.selection=Array.from(ids);
   if(state.tab==='Spawns')refreshStageCards();
  }
  renderRight();renderLayerPane(revealId);draw();flushShared();return;
 }
 if(d.clickObject&&!d.working&&state.snap.version===d.version){
  const found=Selection.entry(values(),d.clickObject);
  if(found)selectLayerObject(found,null,true);
  flushShared();return;
 }
 if(d.version!==undefined&&(!d.working||state.snap.version!==d.version)){flushShared();return;}
 const value=clone(values());if(stageMode&&d.ids){if(d.purchaseField)commitPurchaseDrag(d,value);else commitStageDrag(d,value);flushShared();return;}state.snap.value=d.before;if(!stageMode)state.map=d.before;
 if(JSON.stringify(value)!==JSON.stringify(d.before))edit(map=>{
  if(d.version!==undefined&&state.snap.version!==d.version)throw Error('The map changed while dragging. Select the objects again.');
  Object.assign(map,value);
 });else render();flushShared();
};const cancelPointer=event=>{const d=state.drag;if(d&&event&&event.pointerId!==undefined&&d.pointerId!==undefined&&event.pointerId!==d.pointerId)return;if(d)cancelDrag();};canvas.onpointercancel=cancelPointer;canvas.onlostpointercapture=event=>{const d=state.drag;if(d&&(d.positions||d.barracksSpawn&&d.released))return;cancelPointer(event);};canvas.onkeydown=event=>{
 if(state.closed||activeDialog||state.loading)return;
 if(state.drag){if(event.key==='Escape'){event.preventDefault();cancelDrag();}return;}
 if(!stageMode&&state.tab==='Decoration'&&(event.key==='ContextMenu'||event.key==='F10'&&event.shiftKey)&&state.selection.length){
  const target=objectMenuTarget(state.selection[0]);if(target)objectMenu.open(event,target,canvas);return;
 }
 if(stageMode&&state.tool==='tasks-position'&&event.key==='Escape'){event.preventDefault();state.tool='select';render();return;}
  if(state.roadStart&&event.key==='Escape'){event.preventDefault();state.roadStart=null;draw();return;}
 if(stageMode&&state.tab==='Buildings'&&state.tool==='building'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){if(event.key==='Escape'){event.preventDefault();cancelBuildingPlacement();return;}if(event.key.toLowerCase()==='r'&&buildingChoice()&&buildingChoice().placement.kind===6){event.preventDefault();if(!event.repeat)rotateBuildingPlacement();return;}}
 if(!stageMode&&state.tool==='polygon'&&!event.ctrlKey&&!event.metaKey){
  if(event.key==='Escape'){event.preventDefault();cancelPolygon();return;}
  if(event.key==='Backspace'||event.key==='Delete'){event.preventDefault();state.lassoPoints.pop();renderRight();draw();return;}
  if(event.key==='Enter'){event.preventDefault();finishPolygon();return;}
 }
 if(!stageMode&&!event.ctrlKey&&!event.metaKey){
  const shortcuts=state.tab==='Blockers'?{h:'pan',r:'block',e:'unblock',l:'polygon'}:{v:'select',h:'pan',b:state.tab==='Ground'?'paint':'place',e:state.tab==='Ground'?'erase':'image-erase',d:'delete',p:state.tab==='Ground'?(shadowBrush()?'paint':'ground-image'):'place'};
  if(state.tab==='Decoration')shortcuts.t='place';const shortcut=shortcuts[event.key.toLowerCase()];
  if(shortcut){event.preventDefault();rememberRoadSettings();state.groupRequest=(state.groupRequest||0)+1;if(shortcut!=='paint')state.roadFamily=null;state.tool=shortcut;if(shortcut==='paint'&&state.tab==='Ground')configureRoad();state.autoBlockerMode=null;state.lassoPoints=[];state.lassoHover=null;if(shortcut==='erase'&&shadowBrush())state.eraseTarget='layer';else if(shortcut==='erase'&&M.groundImage(values(),state.selection[0]))state.eraseTarget='image';render();return;}
 }
 if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();remove();}
 // Undo/redo is handled by the panel listener, including non-canvas focus.
 if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='d'){event.preventDefault();if(event.stopPropagation)event.stopPropagation();remove();}
};
 function navigationSignature(){return JSON.stringify([currentKey(),state.snap&&state.snap.version,state.tab,state.graph,state.spawn,state.radius,state.previewHall,state.previewBuildingLevel,Array.from(state.barracksPreviews),state.gate]);}
 async function navigation(){const spawn=values().spawns.find(s=>s.id===state.spawn&&s.enabled!==false);if(!spawn)throw Error('Select an enabled spawn');const context=currentContext(),signature=navigationSignature(),serial=state.navigationRequest=(state.navigationRequest||0)+1;state.nav=null;draw();let result;try{result=await options.ipc('world-navigation',{key:context.key,spawnId:spawn.id,graphId:state.graph,radius:state.radius,hall:state.previewHall,buildingLevel:state.previewBuildingLevel,barracksTypes:Object.fromEntries(state.barracksPreviews),gate:state.gate});}catch(error){if(!isCurrent(context)||serial!==state.navigationRequest||signature!==navigationSignature())return;throw error;}if(!isCurrent(context)||serial!==state.navigationRequest||signature!==navigationSignature())return;state.nav=result;state.navSignature=signature;draw();message(result.message);}
 canvas.onpointerleave=()=>{state.brushCursor=null;state.lassoHover=null;draw();};
 function resize(){if(!state.active)return;if(stageMode)root.style.setProperty('--world-editor-height',root.clientHeight+'px');clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(pendingFit)fit();else draw();},50);}window.addEventListener('resize',resize);const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;if(observer)observer.observe(view);
 let initializationSerial=0;
 async function initialize(){const serial=++initializationSerial;try{const catalog=await options.ipc('world-catalog');if(state.closed||serial!==initializationSerial)return;state.catalog=catalog;if(stageMode){const buildings=await options.ipc('world-buildings');if(state.closed||serial!==initializationSerial)return;state.buildings=buildings;const placements=await options.ipc('world-building-placements');if(state.closed||serial!==initializationSerial)return;state.buildingPlacements=placements;}await load(ViewSelection.documentKey(catalog,options.kind,options.initialSelection,options.mapId));if(state.closed||serial!==initializationSerial)return;if(!state.snap)throw Error(status.textContent||'The editor could not load this stage.');if(state.catalog.recovery)modal('Recover unsaved world drafts?',dialog=>note(dialog,'An external recovery copy exists. Recover restores interrupted saves first, then unsaved drafts. Concurrent changes stop recovery before they can be overwritten.'),()=>action('recover'),'Recover drafts');}catch(error){if(state.closed||serial!==initializationSerial)return;top.textContent='';const retry=button(top,'Retry loading editor',initialize);retry.title='Retry reading the editor data. No project files are written.';message(error.message,true);}}
 const ready=initialize();
 async function followSelection(selection){
  if(state.closed||!state.catalog)return;
  const key=ViewSelection.documentKey(state.catalog,options.kind,selection);
  if(key!==currentKey())return load(key);
 }
 return {ready,changed,viewSelection,followSelection,handleKey:editorKey,focus(){if(state.closed||!state.active)return;const dialog=activeDialog&&activeDialog.overlay,target=dialog?dialog.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),[role=dialog]'):!state.snap?top.querySelector('button'):canvas;if(target)target.focus({preventScroll:true});},setActive(active){if(state.closed)return Promise.resolve();if(!active){assetMenu.close(false);objectMenu.close(false);state.active=false;clearTimeout(animationTimer);animationTimer=null;if(splitters)splitters.suspend();cancelDrag();clearTimeout(resizeTimer);if(frame!==null){cancelAnimationFrame(frame);frame=null;}}else if(!state.active){state.active=true;if(splitters)splitters.apply();pendingShared=false;changed();resize();draw();}return active?state.pending:Promise.all([state.pending,documentLoad]).then(()=>stageMapRequest?.promise);},async focusMap(mapId){if(stageMode)return;await ready;if(state.closed)return;if(!state.catalog)throw Error('Retry loading the map editor before selecting a map.');if(currentKey()==='map:'+mapId)return state.pending;return load('map:'+mapId);},destroy(){if(state.closed)return;const preview=state.previewOpen||state.previewBusy;state.closed=true;if(stagePanels)stagePanels.destroy();if(profilePopup)profilePopup.close();if(layerTreeDrag)layerTreeDrag.destroy();assetMenu.destroy();objectMenu.destroy();loadSerial++;placementRequestSerial++;state.groupRequest=(state.groupRequest||0)+1;cancelDrag();renderer.clear();stageRasters?.clear();buildingRenderer.destroy();Paint.clearMasks();picking.clear();pictures.destroy();if(preview)try{Promise.resolve(options.ipc('world-preview-close',{owner:previewOwner})).catch(()=>{});}catch(_){}if(splitters)splitters.destroy();state.groupData=null;state.groupPreview=null;state.libraryShelf=null;while(activeDialog){activeDialog.dispose();activeDialog.overlay.remove();activeDialog=null;}orderCache=null;paletteUI=null;if(observer)observer.disconnect();window.removeEventListener('resize',resize);clearTimeout(resizeTimer);clearTimeout(changeTimer);clearTimeout(animationTimer);if(frame!==null)cancelAnimationFrame(frame);root.remove();},_state:state,_renderer:renderer,_buildingRenderer:buildingRenderer};
}
module.exports={mount};
// Tool controls are intentionally contextual; navigation never exposes paint settings.
