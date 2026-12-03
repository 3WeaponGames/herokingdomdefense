'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const Legacy=require('./legacy'),Terrain=require('./terrain');
const Paint=require('./paint');
const ShadowPolicy=require('../../../assets/_script/MapObjectShadowPolicy');
function hasObjectShadows(map){return (map.layers||[]).some(l=>!l.hidden&&(l.objects||[]).some(o=>ShadowPolicy.enabled(l,o)));}
function rendererSource(spec){
 if(spec.mode==='stage07-source')return fs.readFileSync(path.join(__dirname,'../../../tools/maps/bake-renderer.js'),'utf8').replace("picture('/input/' + key)",'picture(spec.images[key])');
 let source=['alpha-contours.js','roads.js','paint.js'].map(name=>fs.readFileSync(path.join(__dirname,name),'utf8')).join('\n;\n');
 if(!hasObjectShadows(spec.map))return source;
 // Only the portable polygon rasterizer is needed by edge straightening.
 // Loading its wall-layout dependency into this isolated browser is unnecessary.
 let prefix='var WorldShadowModules={BuildingShadow:{raster:(function(){var OPACITY=26/255;return '+require('../../../assets/_script/BuildingShadow').raster.toString()+';})()}};\n';
 for(const name of ['ShadowOutline','BuildingDropShadow','MapShadowQuality'])prefix+='(function(){var exports={};function require(name){var value=WorldShadowModules[name.replace(/^\\.\\//,\'\')];if(!value)throw Error(\'Unknown shadow dependency \'+name);return value;}\n'+fs.readFileSync(path.join(__dirname,'../../../assets/_script/'+name+'.js'),'utf8')+'\nWorldShadowModules['+JSON.stringify(name)+']=exports;})();\n';
 return prefix+'window.WorldDropShadow=WorldShadowModules.BuildingDropShadow;window.WorldMapShadowQuality=WorldShadowModules.MapShadowQuality;\n'+fs.readFileSync(path.join(__dirname,'../../../assets/_script/MapObjectShadowPolicy.js'),'utf8')+'\n'+source+'\n'+fs.readFileSync(path.join(__dirname,'object-shadows.js'),'utf8');
}
function plist(image,frames){const escape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');const keys=frames.map(f=>'<key>'+escape(f.name)+'</key><dict><key>frame</key><string>{{'+f.trimX+','+f.trimY+'},{'+f.width+','+f.height+'}}</string><key>offset</key><string>{0,0}</string><key>rotated</key><false/><key>trimmed</key><true/><key>sourceSize</key><string>{'+f.width+','+f.height+'}</string></dict>').join('');return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>frames</key><dict>'+keys+'</dict><key>metadata</key><dict><key>format</key><integer>2</integer><key>realTextureFileName</key><string>'+escape(image.name)+'.png</string><key>textureFileName</key><string>'+escape(image.name)+'.png</string><key>size</key><string>{'+image.width+','+image.height+'}</string></dict></dict></plist>\n';}
function uuid(key){const h=crypto.createHash('sha256').update('hkd-world-builder-v1:'+key).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32);}
function meta(name,w,h,frames,key){const textureUuid=uuid(key+':texture'),subMetas={};for(const frame of frames||[{name,width:w,height:h,trimX:0,trimY:0}])subMetas[frame.name]={ver:'1.0.6',uuid:uuid(key+':'+frame.name),importer:'sprite-frame',rawTextureUuid:textureUuid,trimType:'custom',trimThreshold:1,rotated:false,offsetX:0,offsetY:0,trimX:frame.trimX||0,trimY:frame.trimY||0,width:frame.width,height:frame.height,rawWidth:frame.width,rawHeight:frame.height,borderTop:0,borderBottom:0,borderLeft:0,borderRight:0,subMetas:{}};return {ver:'2.3.7',uuid:textureUuid,importer:'texture',type:'sprite',wrapMode:'clamp',filterMode:'bilinear',premultiplyAlpha:false,genMipmaps:false,packable:false,width:w,height:h,platformSettings:{},subMetas};}
function spec(root,map,library){const images={},wanted=new Set();for(const layer of map.layers)if(!layer.hidden)for(const o of layer.objects){if(o.legacy)o.legacy.sprites.forEach(s=>wanted.add(s.frame));else wanted.add(o.assetId);}if(map.legacyGround)map.legacyGround.sprites.forEach(s=>wanted.add(s.frame));for(const layer of require('./model').groundLayers(map)){if(layer.baseAsset)wanted.add(layer.baseAsset);for(const s of layer.strokes||[])for(const id of Terrain.strokeAssets(s))wanted.add(id);for(const o of layer.images||[])wanted.add(o.assetId);}for(const tile of map.ground.foundation.tiles||[])wanted.add(tile.assetId);for(const a of library)if(wanted.has(a.id))images[a.id]=a;for(const id of Object.keys(map.images||{}))if(wanted.has(id))images[id]=map.images[id];for(const id of wanted)if(!images[id])throw Error('Missing source image '+id+'. Refresh the map sources before saving.');return {map,images};}
async function renderElectron(spec,artifacts){
 const electron=require('electron'),BrowserWindow=electron.BrowserWindow||(electron.remote&&electron.remote.BrowserWindow);
 if(!BrowserWindow)throw Error('Baking requires Cocos Creator.');
 const win=new BrowserWindow({show:false,width:64,height:64,webPreferences:{nodeIntegration:false,contextIsolation:false,webSecurity:false,backgroundThrottling:false}});
 let timer,fail;
 const stopped=new Promise((resolve,reject)=>{fail=reject;}),crashed=()=>fail(Error('The map bake renderer stopped unexpectedly.')),closed=()=>fail(Error('The map bake renderer was closed.'));
 win.webContents.once('render-process-gone',crashed);win.once('closed',closed);
 try{
  win.webContents.setAudioMuted(true);
  const renderer=rendererSource(spec);
  const html='<!doctype html><meta charset="utf-8"><script>'+renderer+'</script>',file=path.join(artifacts,'baker-'+crypto.randomBytes(8).toString('hex')+'.html');
  fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(file,html);
  timer=setTimeout(()=>fail(Error('Bake renderer startup timed out')),15000);
  const rendering=(async()=>{
   await win.loadURL(require('url').pathToFileURL(file).href);
   clearTimeout(timer);timer=setTimeout(()=>fail(Error('Map baking timed out. Reduce the map or source image size and retry.')),180000);
   return win.webContents.executeJavaScript((spec.mode==='stage07-source'?'window.bakeMap(':'WorldPaint.bake(')+JSON.stringify(spec)+')');
  })();
  return await Promise.race([rendering,stopped]);
 }finally{
  clearTimeout(timer);win.webContents.removeListener('render-process-gone',crashed);win.removeListener('closed',closed);
  if(!win.isDestroyed())win.destroy();
 }
}
const edgeOffsets = [];
for (let y = -2; y <= 2; y++) {
 for (let x = -2; x <= 2; x++) if (x || y) edgeOffsets.push({ x, y });
}
edgeOffsets.sort((a, b) => (a.x * a.x + a.y * a.y) - (b.x * b.x + b.y * b.y));

function padMaskedAtlas(bytes, frames) {
 const masks = frames.filter(frame => frame.name.startsWith('masked-'));
 if (!masks.length) return bytes;
 const png = require('../../hkd-characters/lib/png-atlas');
 const image = png.decode(bytes);
 const { rgba, width, height } = image;
 const offset = (x, y) => (y * width + x) * 4;
 for (const frame of masks) {
  const left = frame.trimX, top = frame.trimY, right = left + frame.width, bottom = top + frame.height;
  // Bilinear sampling reads RGB on both sides of a cutout. Copy nearby color
  // into transparent texels while keeping the mask and visible pixels intact.
  for (let y = top; y < bottom; y++) {
   for (let x = left; x < right; x++) {
    const target = offset(x, y);
    if (rgba[target + 3]) continue;
    for (const step of edgeOffsets) {
     const sx = x + step.x, sy = y + step.y;
     if (sx < left || sx >= right || sy < top || sy >= bottom) continue;
     const source = offset(sx, sy);
     if (!rgba[source + 3]) continue;
     rgba.copy(rgba, target, source, source + 3);
     break;
    }
   }
  }
  // A large cutout can span several atlas frames. Duplicate each frame edge
  // into its padding so sampling its UV boundary cannot reveal a tile seam.
  for (let y = Math.max(0, top - 2); y < Math.min(height, bottom + 2); y++) {
   for (let x = Math.max(0, left - 2); x < Math.min(width, right + 2); x++) {
    if (x >= left && x < right && y >= top && y < bottom) continue;
    const source = offset(Math.max(left, Math.min(right - 1, x)), Math.max(top, Math.min(bottom - 1, y)));
    rgba.copy(rgba, offset(x, y), source, source + 4);
   }
  }
 }
 return png.encode(image);
}

// The switchback artwork is painted over some lower decorations. Record its
// visible spans so runtime sorting can ignore the transparent cutouts.
function groundCoverage(image, frame) {
 const rows = [];
 for (let y = frame.height - 1; y >= 0; y--) {
  const spans = [];
  const start = ((frame.trimY + y) * image.width + frame.trimX) * 4 + 3;
  let painted = false;
  for (let x = 0; x < frame.width; x++) {
   const next = image.rgba[start + x * 4] !== 0;
   if (next !== painted) spans.push(x);
   painted = next;
  }
  if (painted) spans.push(frame.width);
  rows.push(spans);
 }
 return { x: frame.x, y: frame.y, scaleX: (frame.worldWidth ?? frame.width) / frame.width,
  scaleY: (frame.worldHeight ?? frame.height) / frame.height, rows };
}
function packageResult(map,result){
 const writes=[],directory='assets/KinghtFallIconMap/Generated/Maps/'+map.id,framesByAtlas={};
 const coveredObjects = new Map(), coveredFrames = new Map();
 if (map.id === 'map-concept-07-crescent-ridge') {
  for (const { layer, o, flat, floor } of Paint.objectOrder(map)) {
   if (layer.id !== 'layer-4' || !flat || floor || o.legacy) continue;
   const frames = result.assets[Paint.assetKey(o)]?.frames;
   if (!frames) continue;
   coveredObjects.set(o.id, frames);
   for (const frame of frames) coveredFrames.set(frame, null);
  }
 }
 for(const id of Object.keys(result.assets))for(const f of result.assets[id].frames){if(!framesByAtlas[f.atlas])framesByAtlas[f.atlas]=[];framesByAtlas[f.atlas].push(f);}
 for(const image of result.files){
  if(!/^[a-zA-Z0-9_-]+$/.test(image.name)||image.width>2048||image.height>2048)throw Error('Invalid baked texture');
  const file=directory+'/'+image.name+'.png',key=map.id+'/'+image.name,frames=framesByAtlas[image.name],m=meta(image.name,image.width,image.height,frames,key);
  let texture=m;
  const bytes=Buffer.from(image.png.slice(image.png.indexOf(',')+1),'base64');
  if(frames){
   texture=Object.assign({},m,{type:'raw',subMetas:{}});
   const atlas={ver:'1.2.6',uuid:uuid(key+':atlas'),importer:'sprite-atlas',rawTextureUuid:m.uuid,size:{width:image.width,height:image.height},type:'Texture Packer',subMetas:m.subMetas};
   writes.push({file:directory+'/'+image.name+'.plist',bytes:Buffer.from(plist(image,frames))},{file:directory+'/'+image.name+'.plist.meta',bytes:Buffer.from(JSON.stringify(atlas,null,2)+'\n')});
   const covered=frames.filter(frame=>coveredFrames.has(frame));
   if(covered.length){
    const pixels=require('../../hkd-characters/lib/png-atlas').decode(bytes);
    for(const frame of covered)coveredFrames.set(frame,groundCoverage(pixels,frame));
   }
   for(const frame of frames)frame.frameUuid=m.subMetas[frame.name].uuid;
  }
  writes.push({file,bytes:padMaskedAtlas(bytes,frames||[])},{file:file+'.meta',bytes:Buffer.from(JSON.stringify(texture,null,2)+'\n')});
  for(const g of result.ground)if(g.name===image.name)g.frameUuid=m.subMetas[image.name].uuid;
 }
 const coverage = Object.fromEntries(Array.from(coveredObjects, ([id, frames]) => [id, frames.map(frame => coveredFrames.get(frame))]));
 return {writes,ground:result.ground,assets:result.assets,groundCoverage:coverage,thumbnail:directory+'/thumbnail.png',thumbnailUuid:uuid(map.id+'/thumbnail:thumbnail')};}
async function bake(root,map,library,options){
 const prepared=spec(root,map,library),sources=new Map(),fileURLToPath=require('url').fileURLToPath;
 if(hasObjectShadows(map))prepared.shadowSettings=options.shadowSettings;
 const revision=file=>fs.existsSync(file)?Legacy.hash(fs.readFileSync(file)):null;
 for(const image of Object.values(prepared.images)){
  if(typeof image.url!=='string'||!/^file:/i.test(image.url))continue;
  const file=fileURLToPath(image.url);
  for(const source of [file,file+'.meta'])if(!sources.has(source))sources.set(source,revision(source));
 }
 const result=await(options.render||renderElectron)(prepared,options.artifacts);
 for(const [file,before]of sources)if(revision(file)!==before)throw Error('Source artwork changed during baking: '+file+'. Your draft is retained; review the source and retry.');
 return packageResult(map,result);
}
module.exports={plist,uuid,meta,spec,renderElectron,rendererSource,hasObjectShadows,padMaskedAtlas,packageResult,bake};
