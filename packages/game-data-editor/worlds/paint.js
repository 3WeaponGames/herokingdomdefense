(function(root,factory){if(typeof module==='object')module.exports=factory(require('./roads'),require('./model').isGroundObject,require('./model').assetSize,require('../../../assets/_script/MapObjectShadowPolicy'),()=>require('./object-shadows'));else root.WorldPaint=factory(root.WorldRoads,null,null,root.MapObjectShadowPolicy,()=>root.WorldObjectShadows);}(this,function(Roads,isGroundObject,assetSize,ShadowPolicy,getShadows){
'use strict';
ShadowPolicy=ShadowPolicy||{enabled:(layer,o)=>layer.globalShadow===true||o.globalShadow===true};
// The raw browser baker has no CommonJS model. Match its pure depth predicate.
isGroundObject=isGroundObject||function(layer,object){
 if(object.renderDepth==='ground'||object.renderDepth==='world')return object.renderDepth==='ground';
 var depth=layer.renderDepth||layer.depth;
 if(object.buildingOverlap==='front'||depth==='world')return false;
 if(object.legacy&&!object.animationPreset)return layer.renderDepth==='ground';
 return depth==='ground'||object.depth==='ground';
};
assetSize=assetSize||function(asset,placement){var scale=placement.nativeSize===true&&Number.isFinite(asset.nativeScale)&&asset.nativeScale>0?asset.nativeScale:1;return {width:asset.width*scale,height:asset.height*scale};};
function smooth(ctx){ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';}
function textureScale(record,placement){return placement.nativeSize===true&&record&&record.nativeScale||1;}
function canvas(w,h){var c=document.createElement('canvas');c.width=w;c.height=h;return c;}
// Library RGB tints retain the original artwork. Optional generated-terrain
// palettes match Field caps and clean alpha in both panels and saved map bakes.
function prepareImage(img,record){
 if(!record.colorShift)return img;
 var c=canvas(img.naturalWidth||img.width,img.naturalHeight||img.height),g=c.getContext('2d');g.drawImage(img,0,0);
 var pixels=g.getImageData(0,0,c.width,c.height),p=pixels.data,shift=record.colorShift,offset=shift.rgb||[0,0,0],palette=shift.palette||[],nearest=shift.nearestPalette||[],nearestCache=nearest.length?new Map():null;
 for(var i=0;i<p.length;i+=4){
  if(!p[i+3])continue;
  if(shift.alphaCutoff!==undefined&&p[i+3]<shift.alphaCutoff){p[i+3]=0;continue;}
  if(shift.solidAlpha!==undefined&&p[i+3]>=shift.solidAlpha)p[i+3]=255;
  var matched=false;
  for(var entry of palette){
   if(entry.greenOnly&&!(p[i+1]>p[i]+4&&p[i+1]>p[i+2]+4))continue;
   if(p[i]>=entry.min[0]&&p[i]<=entry.max[0]&&p[i+1]>=entry.min[1]&&p[i+1]<=entry.max[1]&&p[i+2]>=entry.min[2]&&p[i+2]<=entry.max[2]){for(var k=0;k<3;k++)p[i+k]=entry.to[k];if(entry.opaque)p[i+3]=255;matched=true;break;}
  }
  // Flatten sampled generated materials to authored native fills once on load.
  // Retain alpha coverage and explicit Field palette matches, including soft edges.
  if(!matched&&nearest.length){
   var key=(p[i]<<16)|(p[i+1]<<8)|p[i+2],chosen=nearestCache.get(key);
   if(!chosen){var best=Infinity;for(var sample of nearest){var dr=p[i]-sample.from[0],dg=p[i+1]-sample.from[1],db=p[i+2]-sample.from[2],distance=dr*dr+dg*dg+db*db;if(distance<best){best=distance;chosen=sample.to;}}if(nearestCache.size<65536)nearestCache.set(key,chosen);}
   for(var k=0;k<3;k++)p[i+k]=chosen[k];matched=true;
  }
  if(!matched&&(!shift.greenOnly||p[i+1]>p[i]+4&&p[i+1]>p[i+2]+4))for(var k=0;k<3;k++)p[i+k]=Math.max(0,Math.min(255,p[i+k]+offset[k]));
 }
 g.putImageData(pixels,0,0);c.complete=true;c.naturalWidth=c.width;c.naturalHeight=c.height;return c;
}
function matrix(t){var a=(t.angle||0)*Math.PI/180,s=t.scale===undefined?1:t.scale;return [Math.cos(a)*s,Math.sin(a)*s,-Math.sin(a)*s,Math.cos(a)*s,t.x||0,t.y||0];}
function objectMatrix(o){var m=matrix(o);if(o.flipX){m[0]=-m[0];m[1]=-m[1];}if(o.flipY){m[2]=-m[2];m[3]=-m[3];}return m;}
function apply(ctx,m){ctx.transform.apply(ctx,m);}
function image(ctx,img,frame,width,height,anchor){if(!img||img.tagName==='IMG'&&(!img.complete||!img.naturalWidth))return;anchor=anchor||{x:.5,y:0};ctx.save();smooth(ctx);ctx.scale(1,-1);if(frame)ctx.drawImage(img,frame.x||0,frame.y||0,frame.width,frame.height,-anchor.x*width,-(1-anchor.y)*height,width,height);else ctx.drawImage(img,-anchor.x*width,-(1-anchor.y)*height,width,height);ctx.restore();}
function sprites(ctx,records,images,offset){for(var i=0;i<records.length;i++){var s=records[i];if(s.active===false)continue;var src=images[s.frame];if(!src)continue;ctx.save();if(offset)ctx.translate(-offset.x,-offset.y);apply(ctx,s.matrix);var tint=s.color||{};ctx.globalAlpha=(tint.a===undefined?255:tint.a)/255;image(ctx,src.image,src,s.width,s.height,s.anchor);ctx.restore();}}
function points(stroke){var result=[],p=stroke.points||[],spacing=Math.max(2,stroke.size/8);if(p.length)result.push(p[0]);for(var i=1;i<p.length;i++){var a=p[i-1],b=p[i],steps=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/spacing));for(var j=1;j<=steps;j++)result.push({x:a.x+(b.x-a.x)*j/steps,y:a.y+(b.y-a.y)*j/steps});}return result;}
function brush(ctx,stroke,images,options){
 // A terrain stroke needs decoded artwork. The white brush mask is only an
 // intermediate alpha surface; showing it while a texture loads looks painted.
 var erased=stroke.op==='erase',maskOnly=options&&options.maskOnly,texture=!maskOnly&&images&&images[stroke.assetId],image=texture&&texture.image,ready=image&&image.complete!==false&&(image.naturalWidth===undefined?image.width:image.naturalWidth)>0;
 if(!erased&&stroke.assetId&&!maskOnly&&!ready)return;
 var size=stroke.size,hardness=stroke.hardness===undefined?(stroke.soft?.55:1):Math.max(0,Math.min(1,stroke.hardness)),opacity=stroke.opacity===undefined?1:Math.max(0,Math.min(1,stroke.opacity));if(!size||!opacity||!(stroke.points||[]).length)return;
 var radius=size/2,t=ctx.getTransform(),minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(var p of stroke.points){minX=Math.min(minX,p.x-radius);maxX=Math.max(maxX,p.x+radius);minY=Math.min(minY,p.y-radius);maxY=Math.max(maxY,p.y+radius);}
 var corners=[[minX,minY],[minX,maxY],[maxX,minY],[maxX,maxY]].map(function(p){return {x:t.a*p[0]+t.c*p[1]+t.e,y:t.b*p[0]+t.d*p[1]+t.f};}),left=Math.max(0,Math.floor(Math.min.apply(null,corners.map(function(p){return p.x;})))-1),top=Math.max(0,Math.floor(Math.min.apply(null,corners.map(function(p){return p.y;})))-1),right=Math.min(ctx.canvas.width,Math.ceil(Math.max.apply(null,corners.map(function(p){return p.x;})))+1),bottom=Math.min(ctx.canvas.height,Math.ceil(Math.max.apply(null,corners.map(function(p){return p.y;})))+1);
 if(right<=left||bottom<=top)return;
 var pixels=Math.max(1,Math.min(2048,Math.ceil(size*Math.max(Math.hypot(t.a,t.b),Math.hypot(t.c,t.d))))),stamp=canvas(pixels,pixels),g=stamp.getContext('2d');g.scale(pixels/size,pixels/size);
 if(stroke.shape==='square'){g.fillStyle='#fff';g.fillRect(0,0,size,size);if(hardness<1){var edge=radius*(1-hardness);g.globalCompositeOperation='destination-in';for(var side=0;side<4;side++){g.save();g.translate(radius,radius);g.rotate(side*Math.PI/2);var gradient=g.createLinearGradient(-radius,0,-radius+edge,0);gradient.addColorStop(0,'transparent');gradient.addColorStop(1,'#fff');g.fillStyle=gradient;g.fillRect(-radius,-radius,size,size);g.restore();}}}
 else {var gradient=g.createRadialGradient(radius,radius,radius*Math.min(.999,hardness),radius,radius,radius);gradient.addColorStop(0,'#fff');gradient.addColorStop(1,hardness===1?'#fff':'transparent');g.fillStyle=hardness>=1?'#fff':gradient;g.beginPath();g.arc(radius,radius,radius,0,Math.PI*2);g.fill();}
 var mask=canvas(right-left,bottom-top),m=mask.getContext('2d');m.setTransform(t.a,t.b,t.c,t.d,t.e-left,t.f-top);for(var p of points(stroke)){m.save();m.translate(p.x-radius,p.y+radius);m.scale(1,-1);m.drawImage(stamp,0,0,size,size);m.restore();}
 var output=mask;if(!erased&&ready){output=canvas(mask.width,mask.height);var o=output.getContext('2d');o.setTransform(t.a,t.b,t.c,t.d,t.e-left,t.f-top);var tiling=(stroke.textureScale===undefined?1:stroke.textureScale)*textureScale(texture,stroke);if(textureScale(texture,stroke)!==1)smooth(o);o.scale(tiling,-tiling);o.fillStyle=o.createPattern(texture.image,'repeat');o.fillRect(minX/tiling,-maxY/tiling,(maxX-minX)/tiling,(maxY-minY)/tiling);o.setTransform(1,0,0,1,0,0);o.globalCompositeOperation='destination-in';o.drawImage(mask,0,0);}
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=opacity;ctx.globalCompositeOperation=erased?'destination-out':'source-over';ctx.drawImage(output,left,top);ctx.restore();
}
var maskedCache=new Map(),maskedBytes=0;
function clearMasks(){maskedCache.clear();maskedBytes=0;Roads.clear();}
function assetKey(o){return o.mask&&o.mask.length?'masked-'+o.id:o.nativeSize===true?'native-'+o.assetId:o.assetId;}
// Restore the mask, then apply the original artwork once. Compositing restored
// artwork repeatedly would make its translucent pixels increasingly opaque.
function objectImage(o,images){var source=images[o.assetId];if(source){var size=assetSize(source,o);if(size.width!==source.width||size.height!==source.height)source=Object.assign({},source,size);}if(!source||!source.image.complete||!source.image.naturalWidth||!o.mask||!o.mask.length)return source;var key=JSON.stringify([o.mask,source.maxMaskEdge||0,source.width,source.height]),cached=maskedCache.get(o.id);if(cached&&cached.key===key&&cached.source===source.image){maskedCache.delete(o.id);maskedCache.set(o.id,cached);return cached.value;}if(cached){maskedBytes-=cached.bytes;maskedCache.delete(o.id);}var iw=source.image.naturalWidth||source.image.width,ih=source.image.naturalHeight||source.image.height,factor=Math.min(1,(source.maxMaskEdge||Infinity)/Math.max(iw,ih)),c=canvas(Math.ceil(iw*factor),Math.ceil(ih*factor)),ctx=c.getContext('2d'),sx=c.width/source.width,sy=c.height/source.height;ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.setTransform(sx,0,0,-sy,source.anchor.x*c.width,(1-source.anchor.y)*c.height);for(var stroke of o.mask)brush(ctx,Object.assign({},stroke,{op:stroke.op==='erase'?'erase':'paint'}),{},{maskOnly:true});ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='source-in';smooth(ctx);ctx.drawImage(source.image,0,0,c.width,c.height);ctx.globalCompositeOperation='source-over';var value=Object.assign({},source,{image:c}),entry={key,source:source.image,value,bytes:c.width*c.height*4};while(maskedBytes+entry.bytes>32*1024*1024&&maskedCache.size){var first=maskedCache.keys().next().value;maskedBytes-=maskedCache.get(first).bytes;maskedCache.delete(first);}if(entry.bytes<=32*1024*1024){maskedCache.set(o.id,entry);maskedBytes+=entry.bytes;}return value;}
function animationFrame(o,time){var a=o.spriteAnimation;if(!a||!(a.period>0)||!Array.isArray(a.times)||!a.times.length)return -1;var t=((time||0)%a.period+a.period)%a.period,index=0;for(var i=1;i<a.times.length;i++)if(t>=a.times[i])index=i;return index;}
function object(ctx,o,layer,images,time){ctx.save();apply(ctx,matrix(layer.transform));apply(ctx,objectMatrix(o));if(o.opacity!==undefined)ctx.globalAlpha=o.opacity;if(o.legacy){var frame=animationFrame(o,time),list=frame<0?o.legacy.sprites:[o.legacy.sprites[frame]];sprites(ctx,list,images,o.legacy.origin);}else {var s=objectImage(o,images);if(s)image(ctx,s.image,null,s.width,s.height,s.anchor);}ctx.restore();}
// A merged group only organizes recipes. Render one chronological leaf list so
// road contour look-ahead still sees later Field paint, including nested groups.
function expandStrokes(records){var result=[],active=new Set(),stack=[{list:records||[],at:0}];while(stack.length){var frame=stack[stack.length-1];if(frame.at>=frame.list.length){if(frame.group)active.delete(frame.group);stack.pop();continue;}var stroke=frame.list[frame.at++];if(stroke&&stroke.mode==='merged'){if(!Array.isArray(stroke.strokes))throw Error('Merged paint groups need an array of brush strokes.');if(active.has(stroke))throw Error('Merged paint groups cannot contain cycles.');active.add(stroke);stack.push({list:stroke.strokes,at:0,group:stroke});}else result.push(stroke);}return result;}
function strokes(ctx,records,images,options){records=expandStrokes(records);if(records.some(function(s){return s.mode==='road';}))Roads.render(ctx,records,images,brush,options);else for(var s of records)brush(ctx,s,images);}
function groundLayer(ctx,map,layer,key,images,options){
 ctx.save();if(layer.transform)apply(ctx,matrix(layer.transform));
 if(key==='foundation'){
  if(map.legacyGround)sprites(ctx,map.legacyGround.sprites,images);
  var base=layer.baseAsset,texture=base&&images[base];if(texture&&texture.image.complete&&texture.image.naturalWidth){ctx.save();var tiling=textureScale(texture,layer);if(tiling!==1)smooth(ctx);ctx.scale(tiling,-tiling);ctx.fillStyle=ctx.createPattern(texture.image,'repeat');ctx.fillRect(-map.size.width/2/tiling,-map.size.height/2/tiling,map.size.width/tiling,map.size.height/tiling);ctx.restore();}
  for(var tile of layer.tiles||[])object(ctx,tile,{transform:{}},images);
 }
 for(var o of layer.images||[])object(ctx,o,{transform:{}},images);
 strokes(ctx,layer.strokes||[],images,options);ctx.restore();
}
// Sort each layer by the transformed ground pivot. Equal pivots use a stable
// object ID so rearranging rows cannot change the result.
function objectOrder(map){
 var records=[];
 map.layers.forEach(function(layer,index){
  if(layer.hidden)return;
  var m=matrix(layer.transform||{});
  var items=layer.objects.map(function(o){
   var t=objectMatrix(o),p=o.ground||{x:0,y:0};
   var y=m[1]*(t[0]*p.x+t[2]*p.y+t[4])+m[3]*(t[1]*p.x+t[3]*p.y+t[5])+m[5];
   var flat=isGroundObject(layer,o);
   // Legacy map fixtures still follow the original collision settings.
   var attachedBlockers=map.blockerMask===undefined&&!o.legacy&&o.polygons&&o.polygons.length>0&&
    (o.buildingOverlap==='front'||layer.depth!=='ground'&&o.depth!=='ground');
   return {o,layer,index,y,flat,attachedBlockers};
  });
  items.sort(function(a,b){return b.y-a.y||(a.o.id<b.o.id?-1:a.o.id>b.o.id?1:0);});
  for(var item of items)records.push(item);
 });
 // Both the baked floor and live floor sprites draw behind the world. Only
 // the leading flat placements can use these passes without breaking order.
 var floor=true,bakeFloor=true;
 for(var record of records){
  floor=floor&&record.flat&&!record.attachedBlockers&&(!record.o.legacy||!!record.o.animationPreset);
  bakeFloor=bakeFloor&&floor&&!record.o.legacy&&!ShadowPolicy.enabled(record.layer,record.o);
  record.floor=floor;
  record.ground=bakeFloor;
 }
 return records;
}
function ground(ctx,map,images,viewport,cache,options){
 var width=ctx.canvas.width,height=ctx.canvas.height,shadows=[];
 function composite(layer,key){
  if(!layer||layer.hidden||layer.opacity===0)return;
  if(!(layer.images||[]).length&&!(layer.strokes||[]).length&&!(layer.tiles||[]).length&&!layer.baseAsset&&!(key==='foundation'&&map.legacyGround))return;
  var c;if(cache)c=cache(layer,key);else{c=canvas(width,height);var g=c.getContext('2d');g.setTransform.apply(g,viewport);groundLayer(g,map,layer,key,images,options);}
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=layer.opacity===undefined?1:layer.opacity;ctx.globalCompositeOperation=layer.blend||'source-over';ctx.drawImage(c,0,0);ctx.restore();
 }
 for(var key of map.ground.order||['foundation','roads','grass']){var layer=map.ground[key]||(map.ground.custom||[]).find(function(l){return l.id===key;});if(layer&&layer.purpose==='shadow-paint')shadows.push({layer,key});else composite(layer,key);}
 for(var item of (options&&options.objectOrder||objectOrder(map)))if(item.ground)object(ctx,item.o,item.layer,images);
 // Ground artwork includes connected river/bridge images. Painted shadows sit
 // over those surfaces while upright scenery and gameplay objects stay above.
 for(var shadow of shadows)composite(shadow.layer,shadow.key);
}
async function loadImages(spec){var images={};for(var id of Object.keys(spec.images)){var record=spec.images[id],img=new Image();await new Promise(function(resolve,reject){img.onload=resolve;img.onerror=function(){reject(Error('Unable to load '+id));};img.src=record.url;});images[id]=Object.assign({},record,{image:prepareImage(img,record)});}return images;}
function atlasPlan(items){
 var tiles=[];items.forEach(function(item,itemIndex){for(var sy=0;sy<item.height;sy+=2044)for(var sx=0;sx<item.width;sx+=2044)tiles.push({item,itemIndex,index:tiles.length,sx,sy,width:Math.min(2044,item.width-sx),height:Math.min(2044,item.height-sy)});});
 function finish(pages,positions){
  var assets={},frames=items.map(function(){return [];});
  for(var tile of tiles){var item=tile.item,p=positions[tile.index],anchor=item.anchor||{x:.5,y:0},scaleX=(item.worldWidth===undefined?item.width:item.worldWidth)/item.width,scaleY=(item.worldHeight===undefined?item.height:item.worldHeight)/item.height;
   frames[tile.itemIndex].push({name:item.id+'-'+tile.sx+'-'+tile.sy,atlas:'objects-'+p.page,trimX:p.x,trimY:p.y,width:tile.width,height:tile.height,sx:tile.sx,sy:tile.sy,x:(tile.sx-anchor.x*item.width)*scaleX,y:((1-anchor.y)*item.height-tile.sy-tile.height)*scaleY,...(scaleX!==1||scaleY!==1?{worldWidth:tile.width*scaleX,worldHeight:tile.height*scaleY}:{})});
  }
  items.forEach(function(item,i){assets[item.id]={frames:frames[i]};});
  return {pages:pages.map(function(p,i){return {name:'objects-'+i,width:Math.min(2048,p.width),height:Math.min(2048,p.height)};}),assets};
 }
 // Keep the original shelf result unless another layout reduces page count or
 // texture pixels. Packing never rotates, trims or resamples the source art.
 function shelf(order){var pages=[],positions=[],page;
  for(var tile of order){var w=tile.width,h=tile.height;if(!page){page={x:2,y:2,row:0,width:1,height:1};pages.push(page);}if(page.x+w+2>2048){page.x=2;page.y+=page.row;page.row=0;}if(page.y+h+2>2048){page={x:2,y:2,row:0,width:1,height:1};pages.push(page);}positions[tile.index]={page:pages.length-1,x:page.x,y:page.y};page.width=Math.max(page.width,page.x+w+2);page.height=Math.max(page.height,page.y+h+2);page.x+=w+4;page.row=Math.max(page.row,h+4);}
  return finish(pages,positions);
 }
 function rectangles(order){var pages=[],positions=[];
  function contains(a,b){return b.x>=a.x&&b.y>=a.y&&b.x+b.width<=a.x+a.width&&b.y+b.height<=a.y+a.height;}
  for(var tile of order){var w=tile.width+4,h=tile.height+4,best=null;
   pages.forEach(function(page,pi){page.free.forEach(function(f){if(w>f.width||h>f.height)return;var short=Math.min(f.width-w,f.height-h),long=Math.max(f.width-w,f.height-h);if(!best||short<best.short||short===best.short&&(long<best.long||long===best.long&&(pi<best.page||pi===best.page&&(f.y<best.y||f.y===best.y&&f.x<best.x))))best={page:pi,x:f.x,y:f.y,short,long};});});
   if(!best){pages.push({width:1,height:1,free:[{x:0,y:0,width:2048,height:2048}]});best={page:pages.length-1,x:0,y:0};}
   var page=pages[best.page],used={x:best.x,y:best.y,width:w,height:h},free=[];
   for(var f of page.free){if(used.x>=f.x+f.width||used.x+w<=f.x||used.y>=f.y+f.height||used.y+h<=f.y){free.push(f);continue;}
    if(used.x>f.x)free.push({x:f.x,y:f.y,width:used.x-f.x,height:f.height});
    if(used.x+w<f.x+f.width)free.push({x:used.x+w,y:f.y,width:f.x+f.width-used.x-w,height:f.height});
    if(used.y>f.y)free.push({x:f.x,y:f.y,width:f.width,height:used.y-f.y});
    if(used.y+h<f.y+f.height)free.push({x:f.x,y:used.y+h,width:f.width,height:f.y+f.height-used.y-h});
   }
   page.free=free.filter(function(f,i){return !free.some(function(other,j){return i!==j&&contains(other,f)&&(!contains(f,other)||j<i);});});
   positions[tile.index]={page:best.page,x:used.x+2,y:used.y+2};page.width=Math.max(page.width,used.x+w);page.height=Math.max(page.height,used.y+h);
  }
  return finish(pages,positions);
 }
 function pixels(plan){return plan.pages.reduce(function(n,p){return n+p.width*p.height;},0);}
 var best=shelf(tiles);if(tiles.length<2)return best;
 function consider(candidate){if(candidate.pages.length<best.pages.length||candidate.pages.length===best.pages.length&&pixels(candidate)<pixels(best))best=candidate;}
 var byHeight=tiles.slice().sort(function(a,b){return b.height-a.height||b.width-a.width||a.index-b.index;}),byArea=tiles.slice().sort(function(a,b){return b.width*b.height-a.width*a.height||Math.max(b.width,b.height)-Math.max(a.width,a.height)||a.index-b.index;});
 consider(shelf(byHeight));consider(rectangles(byArea));consider(rectangles(byHeight));return best;
}
// Prefilter native-size artwork once for the runtime atlas. The editor keeps
// the original pixels for zooming; old placements retain their existing bake.
function bakeImage(source,placement){
 if(placement.nativeSize!==true||!source.nativeScale||source.nativeScale>=1)return source;
 var w=Math.max(1,Math.ceil(source.width)),h=Math.max(1,Math.ceil(source.height)),c=canvas(w,h),g=c.getContext('2d');smooth(g);g.drawImage(source.image,0,0,w,h);c.complete=true;c.naturalWidth=w;c.naturalHeight=h;return Object.assign({},source,{image:c});
}
async function bake(spec){var images=await loadImages(spec),map=spec.map,files=[],groundTiles=[],assetFrames={},W=map.size.width,H=map.size.height;
 var objects=objectOrder(map),options={canonicalCoverage:true,objectOrder:objects};
 for(var y=0;y<H;y+=2048)for(var x=0;x<W;x+=2048){var w=Math.min(2048,W-x),h=Math.min(2048,H-y),c=canvas(w,h),ctx=c.getContext('2d'),view=[1,0,0,-1,W/2-x,H/2-y];ctx.setTransform.apply(ctx,view);ground(ctx,map,images,view,null,options);var name='ground-'+x+'-'+y;files.push({name,width:w,height:h,png:c.toDataURL('image/png')});groundTiles.push({name,width:w,height:h,x:x+w/2-W/2,y:H/2-y-h/2});}
 var used={},rendered={};for(var {o,ground:inFloor} of objects)if(!o.legacy&&!inFloor)used[assetKey(o)]={source:o.assetId,object:o};
 var items=Object.keys(used).map(function(id){var source=objectImage(used[id].object,images);if(!source)throw Error('Missing image '+id);source=bakeImage(source,used[id].object);rendered[id]=source;return {id,width:source.image.naturalWidth||source.image.width,height:source.image.naturalHeight||source.image.height,worldWidth:source.width,worldHeight:source.height,anchor:source.anchor};}),packing=atlasPlan(items);assetFrames=packing.assets;
 for(var page of packing.pages){var c=canvas(page.width,page.height),pctx=c.getContext('2d');for(var id of Object.keys(assetFrames))for(var f of assetFrames[id].frames)if(f.atlas===page.name)pctx.drawImage(rendered[id].image,f.sx,f.sy,f.width,f.height,f.trimX,f.trimY,f.width,f.height);files.push({name:page.name,width:page.width,height:page.height,png:c.toDataURL('image/png')});}
 var thumb=canvas(192,312),ctx=thumb.getContext('2d'),scale=Math.min(192/W,312/H),view=[scale,0,0,-scale,96,156];ctx.setTransform.apply(ctx,view);ground(ctx,map,images,view,null,options);var shadowAPI=getShadows&&getShadows();if(shadowAPI){var shadowView=shadowAPI.create();try{shadowView.draw(ctx,map,images,spec.shadowSettings);}finally{shadowView.destroy();}}
 for(var item of objects)if(!item.ground)object(ctx,item.o,item.layer,images);
 files.push({name:'thumbnail',width:192,height:312,png:thumb.toDataURL('image/png')});return {files,ground:groundTiles,assets:assetFrames};
}
return {animationFrame,smooth,prepareImage,expandStrokes,strokes,atlasPlan,apply,groundLayer,clearMasks,assetKey,objectImage,canvas,matrix,objectMatrix,image,sprites,points,brush,object,objectOrder,ground,loadImages,bake};
}));
