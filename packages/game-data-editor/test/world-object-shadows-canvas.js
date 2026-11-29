'use strict';
// Real DOM and Canvas checks with an in-memory map backend. Save is refused.
const M=require('../worlds/model'),Client=require('../worlds/client'),Paint=require('../worlds/paint'),Shadows=require('../worlds/object-shadows'),Data=require('../worlds/object-shadow-data'),Renderer=require('../worlds/renderer'),Baker=require('../worlds/baker');
const chooseLayerAction=require('./fixtures/layer-menu');
async function verify(options={}){
 const checks=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);},clone=M.clone,pause=ms=>new Promise(r=>setTimeout(r,ms)),raf=()=>new Promise(r=>requestAnimationFrame(r));
 const picture=Paint.canvas(32,64),g=picture.getContext('2d');g.fillStyle='#623e24';g.fillRect(13,24,6,40);g.fillStyle='#437144';g.beginPath();g.moveTo(16,0);g.lineTo(31,47);g.lineTo(1,47);g.closePath();g.fill();
 const tree=options.asset||{id:'tree',name:'Pine tree',width:32,height:64,anchor:{x:.5,y:0},depth:'world',category:'trees',biomes:['forest'],url:picture.toDataURL()};
 const ground=Paint.canvas(16,16);ground.getContext('2d').fillStyle='#8fa45f';ground.getContext('2d').fillRect(0,0,16,16);const field={id:'field',name:'Field Forest',width:16,height:16,anchor:{x:.5,y:.5},depth:'ground',category:'field',biomes:['forest'],url:ground.toDataURL()},library=[tree,field];
 let map=M.createMap('map-shadow-ui','Map shadow UI','forest','field');map.size=map.playable={width:600,height:500};map.layers[0].depth='world';map.layers[0].name='Forest';map=M.place(map,map.layers[0].id,tree,{x:-100,y:-55},.75,.75,0).map;map=M.place(map,map.layers[0].id,tree,{x:110,y:25},1,1,0).map;map.layers[0].objects.forEach((o,i)=>o.name='Pine '+(i+1));map=M.createLayer(map,'Locked rocks');map.layers[1].locked=true;
 map=M.createLayer(map,'Second grove');
 const grove=map.layers[2];grove.renderDepth='ground';grove.transform={x:12,y:25,scale:1.25,angle:15};
 map=M.place(map,grove.id,tree,{x:115,y:-134},1,1,0).map;
 const layerId=map.layers[0].id,objectId=map.layers[0].objects[0].id,otherId=map.layers[2].objects[0].id,original=clone(map),undo=[],redo=[],collections={groups:[],favorites:[],dirty:false};let version=1,changes=0,saves=0;
 const settings={angle:-74,length:.89,flatten:.82,straighten:.57,opacity:.203},snapshot=()=>({key:'map:'+map.id,version,value:clone(map),globalShadowSettings:settings,collections,dirty:JSON.stringify(map)!==JSON.stringify(original),canUndo:!!undo.length,canRedo:!!redo.length,issues:[],affected:[]});
 async function ipc(name,q){if(name==='world-catalog')return{version,maps:[{id:map.id,name:map.name,biome:map.biome}],stages:[],library,images:{},collections,recovery:false,interval:.5};if(name==='world-load')return snapshot();if(name==='world-save'){saves++;throw Error('No saves in shadow UI checks.');}if(q.version!==version)throw Error('Stale test revision');if(name==='world-change'){undo.push(clone(map));redo.length=0;map=clone(q.value);changes++;}else if(name==='world-undo'){redo.push(clone(map));map=undo.pop();}else if(name==='world-redo'){undo.push(clone(map));map=redo.pop();}else throw Error('Unexpected test IPC '+name);version++;return snapshot();}
 const panel=document.createElement('section');document.body.appendChild(panel);const panelRoot=panel.attachShadow({mode:'open'}),host=document.createElement('main');host.style.cssText='position:fixed;inset:0;display:flex';panelRoot.appendChild(host);const client=Client.mount(host,{kind:'maps',mapId:map.id,ipc,preferenceKey:'map-object-shadow-qa'}),state=client._state;
 const settle=async()=>{await pause(0);await state.pending;await raf();await raf();};
 try{
  await client.ready;await settle();const tool=host.querySelector('.world-tool'),canvas=tool.querySelector('canvas'),pane=tool.querySelector('.world-layers');
  const button=(text,parent=tool)=>Array.from(parent.querySelectorAll('button')).find(n=>n.textContent===text),click=async(text,parent=tool)=>{const b=button(text,parent);check(!!b&&!b.disabled,'Available action '+text);b.click();await settle();};
  await click('Objects');await settle();for(let i=0;i<100&&(!state.images[tree.id]||!state.images[tree.id].image.complete);i++)await pause(10);await settle();
  const layer=()=>pane.querySelector('[data-layer="'+layerId+'"]'),object=()=>pane.querySelector('[data-object="'+objectId+'"]'),menu=()=>tool.querySelector('[role="menu"]');layer().querySelector('.world-expander').click();await settle();
  const open=async anchor=>{const r=anchor.getBoundingClientRect();anchor.dispatchEvent(new MouseEvent('contextmenu',{button:2,clientX:r.left+20,clientY:r.top+10,bubbles:true,composed:true,cancelable:true}));await settle();check(!!menu(),'Right-click opens the shadow menu');return menu().querySelector('button');};
  const before=JSON.stringify(map),selection=state.selection.join(','),view=JSON.stringify([state.zoom,state.pan]),plain=canvas.toDataURL();let item=await open(object());check(item.getAttribute('role')==='menuitemcheckbox'&&item.getAttribute('aria-checked')==='false','Individual shadows start disabled');check(JSON.stringify(map)===before&&changes===0&&saves===0&&state.selection.join(',')===selection&&JSON.stringify([state.zoom,state.pan])===view,'Opening a menu preserves draft, selection and camera');
  panelRoot.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,composed:true,cancelable:true}));await settle();check(!menu(),'Escape dismisses the menu inside a Cocos shadow root');
  await open(object());await click('Use global shadow',menu());check(Data.casters(map).length===1&&changes===1&&saves===0,'Object action changes only the selected object in its draft');check(object().querySelector('.world-shadow-badge')&&!object().querySelector('.inherited'),'An individual shadow gets a visible indicator');check(canvas.toDataURL()!==plain,'The actual map canvas immediately shows the new ground shadow');
  item=await open(layer());check(item.getAttribute('aria-checked')==='false','Layer is separate from an individual choice');await click('Use global shadow',menu());check(Data.casters(map).length===2&&map.layers[0].objects[0].globalShadow===true,'Layer shadows keep the saved individual choice dormant');check(pane.querySelectorAll('.world-object-row .world-shadow-badge.inherited').length===2,'Every child shows layer inheritance');
  item=await open(object());check(item.disabled&&item.getAttribute('aria-checked')==='true'&&item.textContent.includes('inherited from Forest'),'Inherited children cannot create a duplicate shadow');const count=changes;item.click();await settle();check(changes===count&&!!menu(),'Disabled inherited action cannot mutate the draft');if(options.capture)await options.capture(panel,'map-object-layer-shadows');
  host.dispatchEvent(new PointerEvent('pointerdown',{button:0,bubbles:true,composed:true}));await settle();check(!menu(),'Clicking elsewhere closes the menu');await open(layer());await click('✓ Use global shadow',menu());check(Data.casters(map).length===1&&Data.casters(map)[0].source==='object','Turning off the layer restores the individual choice');
  await click('Undo');check(Data.casters(map).length===2,'Undo restores inherited shadows');await click('Redo');check(Data.casters(map).length===1,'Redo restores object-only shadows');
  const locked=pane.querySelector('[data-layer="'+map.layers[1].id+'"]');item=await open(locked);check(item.disabled,'Locked layer prevents shadow edits');host.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}));await settle();
  const entry=id=>map.layers.map(layer=>({layer,object:layer.objects.find(o=>o.id===id)})).find(found=>found.object);
  const child=id=>pane.querySelector('[data-object="'+id+'"]');
  const position=(id,height=0)=>{const {layer,object}=entry(id);return M.toWorld(layer.transform,{x:object.x,y:object.y+height});};
  const pointer=(type,point,options={})=>{
   const rect=canvas.getBoundingClientRect(),view=canvas.parentNode;
   canvas.dispatchEvent(new PointerEvent(type,{clientX:rect.left+(view.clientWidth/2+state.pan.x+point.x*state.zoom)*rect.width/view.clientWidth,
    clientY:rect.top+(view.clientHeight/2+state.pan.y-point.y*state.zoom)*rect.height/view.clientHeight,
    pointerId:3,button:0,isPrimary:true,bubbles:true,cancelable:true,composed:true,...options}));
  };
  const selectOnMap=(id,opts)=>{const point=position(id,24);pointer('pointerdown',point,opts);pointer('pointerup',point,opts);};
  const unchanged=changes;
  selectOnMap(objectId);selectOnMap(otherId,{shiftKey:true});await settle();
  check(changes===unchanged&&state.selection.length===2,'Shift-selecting objects on transformed layers makes no draft edit');
  check([objectId,otherId].every(id=>child(id)?.querySelector('.world-object-name').getAttribute('aria-pressed')==='true'),'The map selection opens both owning layers and highlights both rows');

  selectOnMap(otherId,{button:2});await settle();
  check(menu()?.getAttribute('aria-label')==='Actions for 2 selected objects','Right-clicking a selected object on the map opens the shared actions');
  await click('Depth',menu());
  check(changes===unchanged+1&&[objectId,otherId].every(id=>entry(id).object.renderDepth==='world'&&!M.isGroundObject(entry(id).layer,entry(id).object)),'One Depth action overrides both objects, including the Grounded grove');
  await open(child(otherId));await click('Use global shadow',menu());
  check([objectId,otherId].every(id=>entry(id).object.globalShadow===true)&&!M.hasGlobalBlockers(map),'The shared shadow action updates both selected objects as a rendering-only draft');
  await open(child(otherId));await click('Grounded',menu());
  check([objectId,otherId].every(id=>M.isGroundObject(entry(id).layer,entry(id).object)),'Both objects can be grounded across layers');
  await open(child(otherId));await click('Use layer setting',menu());
  check([objectId,otherId].every(id=>entry(id).object.renderDepth===undefined)&&M.isGroundObject(entry(otherId).layer,entry(otherId).object),'Restoring inheritance removes both overrides and resolves against each layer');

  const secondPine=map.layers[0].objects[1].id,depthBadge=id=>child(id).querySelector('.world-object-depth').textContent;
  check(depthBadge(objectId)==='D'&&depthBadge(otherId)==='G','Object rows show a compact indicator for their effective inherited depth');
  await open(child(secondPine));await click('Grounded',menu());
  check(depthBadge(secondPine)==='G'&&depthBadge(objectId)==='D'&&state.selection.length===2,'A mixed layer shows each object’s effective depth and an unselected row acts on its own');
  const visibility=label=>Array.from(tool.querySelectorAll('.world-depth-visibility label')).find(row=>row.textContent===label).querySelector('input');
  const show=async(label,value)=>{const input=visibility(label);if(input.checked!==value)input.click();await settle();};
  const pixel=id=>{
   const p=position(id,24),view=canvas.parentNode;
   const x=Math.floor((view.clientWidth/2+state.pan.x+p.x*state.zoom)*canvas.width/view.clientWidth);
   const y=Math.floor((view.clientHeight/2+state.pan.y-p.y*state.zoom)*canvas.height/view.clientHeight);
   return Array.from(canvas.getContext('2d').getImageData(x,y,1,1).data).join(',');
  };
  const previewIds=[objectId,secondPine,otherId],baselinePixels=previewIds.map(pixel),beforeFilter=changes;
  check(visibility('Show Grounded').checked&&visibility('Show Depth').checked&&baselinePixels.every(v=>v==='67,113,68,255'),'Both types of scenery start visible');
  await show('Show Grounded',false);
  check(pixel(objectId)===baselinePixels[0]&&[secondPine,otherId].every((id,i)=>pixel(id)!==baselinePixels[i+1]),'Hiding Grounded hides both an override and an inherited object');
  selectOnMap(secondPine,{button:2});await settle();check(!menu(),'Hidden artwork cannot be picked by right-clicking the map');
  await show('Show Depth',false);check(pixel(objectId)!==baselinePixels[0],'Both scenery types can be hidden together');
  await show('Show Grounded',true);
  check(pixel(objectId)!==baselinePixels[0]&&[secondPine,otherId].every((id,i)=>pixel(id)===baselinePixels[i+1]),'Grounded objects can be isolated on the same layer as Depth objects');
  await show('Show Depth',true);
  check(changes===beforeFilter&&previewIds.every((id,i)=>pixel(id)===baselinePixels[i])&&state.selection.length===2,'Preview filters leave settings and selection intact');

  const origins=[objectId,otherId].map(id=>position(id)),start=position(otherId,24),end={x:start.x+25,y:start.y+15};
  const beforeMove=changes;pointer('pointerdown',start);pointer('pointermove',end);pointer('pointerup',end);await settle();
  check(changes===beforeMove+1&&[objectId,otherId].every((id,i)=>{const p=position(id);return Math.abs(p.x-origins[i].x-25)<.01&&Math.abs(p.y-origins[i].y-15)<.01;}),'Dragging either selected artwork moves both by the same world distance');
  check(state.selection.length===2,'Dragging keeps the group selected');
  const pan=JSON.stringify(state.pan);pointer('pointerdown',end,{button:2});pointer('pointermove',{x:end.x+35,y:end.y},{button:2});pointer('pointerup',{x:end.x+35,y:end.y},{button:2});await settle();
  check(!menu()&&JSON.stringify(state.pan)!==pan,'Right-drag pans without opening the object menu');
  const source=child(otherId),data=new DataTransfer(),positions=[objectId,otherId].map(id=>position(id)),beforeLayerMove=changes;
  const drag=(node,type)=>{const rect=node.getBoundingClientRect();node.dispatchEvent(new DragEvent(type,{dataTransfer:data,clientX:rect.left+20,clientY:rect.top+rect.height/2,bubbles:true,cancelable:true,composed:true}));};
  drag(source,'dragstart');drag(layer(),'dragover');drag(layer(),'drop');await settle();
  check(changes===beforeLayerMove+1&&[objectId,otherId].every((id,i)=>entry(id).layer.id===layerId&&Math.hypot(position(id).x-positions[i].x,position(id).y-positions[i].y)<.01),'Dragging a selected Layers row reparents the full map selection without moving it on the map');
  await click('Undo');

  const groveRow=()=>pane.querySelector('[data-layer="'+grove.id+'"]');
  const layerDepth=()=>groveRow().querySelector('button.world-layer-depth');
  check(layerDepth().textContent==='G'&&layer().querySelector('.world-layer-depth').textContent==='D','Layer headers show compact Grounded and Depth buttons');
  check(!groveRow().querySelector('[aria-label="Rename layer"],[aria-label="Lock layer"],.world-solo'),'Layer actions no longer crowd the header');
  check(child(otherId).querySelector('.world-object-depth').nextElementSibling.getAttribute('aria-label').startsWith('Focus object'),'The badge stays beside Focus even with a shadow badge');
  const setLayerDepth=async label=>{
   layerDepth().click();await settle();
   check(menu()?.getAttribute('aria-label')==='Layer depth for Second grove','Click opens the layer’s depth choices');
   await click(label,menu());
  };
  await setLayerDepth('Depth');
  check(layerDepth().textContent==='D'&&depthBadge(otherId)==='D'&&!entry(otherId).object.renderDepth&&depthBadge(secondPine)==='G','Layer depth updates its inheriting rows and preserves object overrides');
  await setLayerDepth('Per object');
  check(layerDepth().textContent==='G/D','Per-object mode has a distinct compact indicator');
  await setLayerDepth('Grounded');
  check(layerDepth().textContent==='G'&&depthBadge(otherId)==='G','Grounded is selectable and keeps its badge in sync');

  const beforeSolo=changes;
  await chooseLayerAction(groveRow(),'Solo this layer');await settle();
  check(state.solo?.id===grove.id&&changes===beforeSolo,'The layer menu can Solo the preview without changing the draft');
  await chooseLayerAction(groveRow(),'Solo this layer');await settle();check(!state.solo,'The checked menu action exits Solo');
  await chooseLayerAction(groveRow(),'Lock layer');await settle();
  check(M.layerOf(map,grove.id).locked&&layerDepth().disabled&&!groveRow().draggable,'Locking from the menu protects layer depth and drag');
  await chooseLayerAction(groveRow(),'Unlock layer');await settle();check(!layerDepth().disabled&&groveRow().draggable,'Unlocking from the menu restores editing');
  await chooseLayerAction(groveRow(),'Rename layer');
  const rename=tool.querySelector('.world-modal');rename.querySelector('input').value='Grove renamed';await click('Apply to draft',rename);
  check(M.layerOf(map,grove.id).name==='Grove renamed'&&groveRow().querySelector('.world-layer-name').textContent==='Grove renamed','Rename from the layer menu updates the draft and header');

  await open(object());client.setActive(false);check(!menu(),'Leaving the map editor releases the menu');client.setActive(true);await settle();check(saves===0,'The entire UI exercise never saves game data');
 }finally{client.destroy();panel.remove();}

 // Exercise real pixels separately from selection overlays and map grid lines.
 const images=await Paint.loadImages({images:Object.fromEntries(library.map(a=>[a.id,a]))}),painter=Shadows.create(),render=(value,api=painter)=>{const c=Paint.canvas(700,600),ctx=c.getContext('2d');ctx.setTransform(1,0,0,-1,350,250);api.draw(ctx,value,images,settings);return c;},pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data,equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]),alpha=c=>pixels(c).reduce((n,v,i)=>n+(i%4===3?v:0),0);
 let base=clone(original);base.layers=base.layers.slice(0,1);check(alpha(render(base))===0,'Unassigned maps produce no new shadow pixels');const assigned=Data.assign(base,{layerId,enabled:true}),a=render(assigned),b=render(Data.assign(Data.assign(base,{layerId,objectId,enabled:true}),{layerId,enabled:true}));check(alpha(a)>0,'Enabled layer produces ground-shadow pixels');check(equal(pixels(a),pixels(b)),'Layer plus individual flags are pixel-identical to layer alone, without double darkness');check(painter.stats().entries===1,'Repeated and differently sized objects share one prepared texture');
 const moved=clone(assigned);moved.layers[0].transform={x:20,y:-30,scale:1,angle:0};const oldBuilds=painter.stats().builds;check(alpha(render(moved))>0&&painter.stats().builds===oldBuilds,'Moving a layer reuses prepared geometry');const rotated=clone(assigned);rotated.layers[0].objects[0].angle=35;const oldEntries=painter.stats().entries;render(rotated);check(painter.stats().entries===oldEntries+1,'Rotation creates its own projection relative to the world sun');
 const mirrored=clone(assigned);mirrored.layers[0].objects[0].flipX=true;const beforeMirror=painter.stats().entries;render(mirrored);check(painter.stats().entries===beforeMirror+1,'Mirrored artwork has a separate projected geometry');const masked=clone(assigned);masked.layers[0].objects=masked.layers[0].objects.slice(0,1);masked.layers[0].objects[0].mask=[{op:'erase',size:1000,opacity:1,hardness:1,points:[{x:0,y:0}]}];check(alpha(render(masked))===0,'Erased source artwork does not keep a ghost shadow');const hidden=clone(assigned);hidden.layers[0].hidden=true;check(alpha(render(hidden))===0,'Hidden layers cast no shadow');
 const renderer=Renderer.create(),cached=Paint.canvas(700,600),cg=cached.getContext('2d');cg.setTransform(1,0,0,-1,350,250);renderer.drawShadows(cg,assigned,images,settings);const first=renderer.stats().shadowBuilds;renderer.drawShadows(cg,assigned,images,settings);check(renderer.stats().shadowBuilds===first,'Idle map redraws reuse the full shadow layer');renderer.drawShadows(cg,assigned,images,Object.assign({},settings,{angle:-25}));check(renderer.stats().shadowBuilds===first+1,'Changing the shared global sun invalidates the preview');renderer.clear();painter.destroy();
 const flat=clone(assigned);flat.layers[0].depth='ground';flat.layers[0].objects=flat.layers[0].objects.slice(0,1);const spec=Baker.spec('',flat,library);spec.shadowSettings=settings;const cjs=await Paint.bake(spec),frame=document.createElement('iframe');frame.hidden=true;document.body.appendChild(frame);
 try{
  frame.contentWindow.eval(Baker.rendererSource(spec));const browser=await frame.contentWindow.WorldPaint.bake(spec);check(JSON.stringify(cjs.assets)===JSON.stringify(browser.assets),'The isolated baker preserves atlas geometry and source anchors');
  for(let i=0;i<cjs.files.length;i++){
   const a=cjs.files[i],b=browser.files[i];check(a.name===b.name&&a.width===b.width&&a.height===b.height,'Baker texture dimensions agree for '+a.name);if(a.png===b.png)continue;
   const decode=async png=>{const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=png;});const c=Paint.canvas(a.width,a.height);c.getContext('2d').drawImage(image,0,0);return pixels(c);},ap=await decode(a.png),bp=await decode(b.png);let difference=0,max=0;
   // Chromium can choose CPU or GPU high-quality downsampling in a separate
   // frame. Compare visible premultiplied color rather than PNG encoding bytes.
   for(let p=0;p<ap.length;p++){const delta=Math.abs(ap[p]*(p%4===3?1:ap[p-p%4+3]/255)-bp[p]*(p%4===3?1:bp[p-p%4+3]/255));difference+=delta;max=Math.max(max,delta);}
   if((difference/ap.length>.5||max>32)&&options.debug)await options.debug({cjs,browser});check(difference/ap.length<=.5&&max<=32,'Baker visible pixels agree within Canvas resampling tolerance for '+a.name);
  }
  check(!!cjs.assets[Paint.assetKey(flat.layers[0].objects[0])],'Opted-in flat artwork gets an atlas frame above its shadow');const without=clone(flat);delete without.layers[0].globalShadow;const plain=await Paint.bake(Baker.spec('',without,library));check(!Object.keys(plain.assets).length,'Unassigned flat art retains the original ground-only bake');check(cjs.files.find(f=>f.name==='ground-0-0').png!==plain.files.find(f=>f.name==='ground-0-0').png,'Assigned flat artwork is removed from the base bake to avoid drawing it twice');
 }finally{frame.remove();Paint.clearMasks();}
 const menuHost=document.createElement('div'),anchor=document.createElement('button');menuHost.appendChild(anchor);document.body.appendChild(menuHost);let renamed=0,removed=0;const assetMenu=require('../worlds/asset-menu').create(menuHost,{rename:()=>{renamed++;},remove:()=>{removed++;},error:e=>{throw e;}});assetMenu.bind(anchor,{name:'Original palette asset'});
 try{anchor.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,composed:true,cancelable:true}));check(menuHost.querySelector('[role="menu"]').textContent==='RenameDelete','The original asset palette retains Rename and Delete');menuHost.querySelector('[role="menuitem"]').click();await pause(0);check(renamed===1&&removed===0,'Original palette Rename still dispatches its own action');anchor.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,composed:true,cancelable:true}));menuHost.querySelectorAll('[role="menuitem"]')[1].click();await pause(0);check(renamed===1&&removed===1,'Original palette Delete still dispatches its own action');}finally{assetMenu.destroy();menuHost.remove();}
 return{checks,projectWrites:0,saveCalls:saves};
}
module.exports={verify};
