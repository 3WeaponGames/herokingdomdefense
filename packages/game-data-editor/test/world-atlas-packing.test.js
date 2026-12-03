'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),Paint=require('../worlds/paint');

// The previous shelf layout is the compatibility and memory ceiling.
function shelf(items){const pages=[],assets={};let page;for(const item of items){const frames=[],anchor=item.anchor||{x:.5,y:0},scaleX=(item.worldWidth===undefined?item.width:item.worldWidth)/item.width,scaleY=(item.worldHeight===undefined?item.height:item.worldHeight)/item.height;for(let sy=0;sy<item.height;sy+=2044)for(let sx=0;sx<item.width;sx+=2044){const w=Math.min(2044,item.width-sx),h=Math.min(2044,item.height-sy);if(!page){page={name:'objects-'+pages.length,x:2,y:2,row:0,width:1,height:1};pages.push(page);}if(page.x+w+2>2048){page.x=2;page.y+=page.row;page.row=0;}if(page.y+h+2>2048){page={name:'objects-'+pages.length,x:2,y:2,row:0,width:1,height:1};pages.push(page);}page.width=Math.max(page.width,page.x+w+2);page.height=Math.max(page.height,page.y+h+2);frames.push({name:item.id+'-'+sx+'-'+sy,atlas:page.name,trimX:page.x,trimY:page.y,width:w,height:h,sx,sy,x:(sx-anchor.x*item.width)*scaleX,y:((1-anchor.y)*item.height-sy-h)*scaleY,...(scaleX!==1||scaleY!==1?{worldWidth:w*scaleX,worldHeight:h*scaleY}:{})});page.x+=w+4;page.row=Math.max(page.row,h+4);}assets[item.id]={frames};}return {pages:pages.map(p=>({name:p.name,width:Math.min(2048,p.width),height:Math.min(2048,p.height)})),assets};}
const pixels=plan=>plan.pages.reduce((n,p)=>n+p.width*p.height,0);
function validate(plan){const all=Object.values(plan.assets).flatMap(a=>a.frames);for(const [index,page] of plan.pages.entries()){assert.equal(page.name,'objects-'+index);assert.ok(page.width<=2048&&page.height<=2048);const frames=all.filter(f=>f.atlas===page.name);for(const f of frames){assert.ok(f.trimX>=2&&f.trimY>=2);assert.ok(f.trimX+f.width+2<=page.width);assert.ok(f.trimY+f.height+2<=page.height);}for(let i=0;i<frames.length;i++)for(let j=i+1;j<frames.length;j++){const a=frames[i],b=frames[j];assert.ok(a.trimX+a.width+4<=b.trimX||b.trimX+b.width+4<=a.trimX||a.trimY+a.height+4<=b.trimY||b.trimY+b.height+4<=a.trimY,'frames retain four clear pixels between them');}}}
function sourceFrames(plan){return Object.fromEntries(Object.entries(plan.assets).map(([id,a])=>[id,a.frames.map(({atlas,trimX,trimY,...source})=>source)]));}

test('world atlas packing: mixed upright shapes share one page without changing source frames',()=>{
 const items=[{id:'tall',width:900,height:1600},{id:'short',width:900,height:400},{id:'medium',width:900,height:1200}],old=shelf(items),packed=Paint.atlasPlan(items);
 assert.equal(old.pages.length,2);assert.equal(packed.pages.length,1);assert.deepEqual(sourceFrames(packed),sourceFrames(old));validate(packed);
});

test('world atlas packing: equal page counts can reduce texture memory and preserve simple layouts',()=>{
 const items=[{id:'wide',width:900,height:500},{id:'thin',width:200,height:1400},{id:'tall',width:700,height:1300}],old=shelf(items),packed=Paint.atlasPlan(items);
 assert.equal(packed.pages.length,old.pages.length);assert.ok(pixels(packed)<pixels(old));validate(packed);
 for(const simple of [[],[{id:'tree',width:80,height:120}],[{id:'a',width:40,height:60},{id:'b',width:40,height:60}]])assert.deepEqual(Paint.atlasPlan(simple),shelf(simple));
});

test('world atlas packing: oversized native and legacy terrain retain exact tiling, UVs and world offsets',()=>{
 const items=[{id:'legacy-cliff',width:2172,height:724,anchor:{x:.31,y:.17}},{id:'native-hill',width:4100,height:2300,worldWidth:1845,worldHeight:1035,anchor:{x:.5,y:0}},{id:'masked-edge',width:837,height:1880,anchor:{x:0,y:1}}],old=shelf(items),packed=Paint.atlasPlan(items);
 assert.deepEqual(sourceFrames(packed),sourceFrames(old));assert.equal(packed.assets['native-hill'].frames.length,6);assert.equal(packed.assets['legacy-cliff'].frames[1].sx,2044);assert.equal(packed.assets['legacy-cliff'].frames[1].width,128);validate(packed);
 assert.ok(packed.pages.length<old.pages.length||packed.pages.length===old.pages.length&&pixels(packed)<=pixels(old));
});

test('world atlas packing: deterministic placement and padding hold over varied reusable assets',()=>{
 let seed=1701;const next=()=>{seed=(seed*1664525+1013904223)>>>0;return seed;};
 for(let batch=0;batch<16;batch++){const items=Array.from({length:8+batch},(_,i)=>({id:'asset-'+i,width:8+next()%2100,height:8+next()%2100,anchor:{x:.5,y:0}})),input=JSON.stringify(items),old=shelf(items),packed=Paint.atlasPlan(items);validate(packed);assert.equal(JSON.stringify(items),input,'the authoring records are untouched');assert.deepEqual(Paint.atlasPlan(items),packed);assert.deepEqual(sourceFrames(packed),sourceFrames(old));assert.ok(packed.pages.length<old.pages.length||packed.pages.length===old.pages.length&&pixels(packed)<=pixels(old));}
});

test('world atlas packing: standalone browser bake uses the same planner without module dependencies',()=>{
 const context={WorldRoads:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../worlds/paint'),'utf8'),context);
 const items=[{id:'large',width:900,height:1600},{id:'small',width:900,height:400},{id:'medium',width:900,height:1200}];assert.equal(JSON.stringify(context.WorldPaint.atlasPlan(items)),JSON.stringify(Paint.atlasPlan(items)));
});

test('masked atlas pages preserve cutout coverage and pad texture edges for bilinear sampling', () => {
 const Baker = require('../worlds/baker');
 const PNG = require('../../hkd-characters/lib/png-atlas');
 const width = 12, height = 10, rgba = Buffer.alloc(width * height * 4);
 const offset = (x, y) => (y * width + x) * 4;
 const orange = [240, 152, 42, 255];
 rgba.set(orange, offset(2, 4));
 rgba.set([210, 100, 20, 64], offset(2, 5));
 const frame = { name: 'masked-rock-0-0', atlas: 'objects-0', trimX: 2, trimY: 2, width: 6, height: 6 };
 const result = Baker.packageResult({ id: 'mask-test' }, {
  assets: { 'masked-rock': { frames: [frame] } }, ground: [],
  files: [{ name: 'objects-0', width, height, png: 'data:image/png;base64,' + PNG.encode({ width, height, rgba }).toString('base64') }]
 });
 const fixed = PNG.decode(result.writes.find(write => write.file.endsWith('/objects-0.png')).bytes);
 const sample = (x, y) => [...fixed.rgba.subarray(offset(x, y), offset(x, y) + 4)];
 assert.deepEqual(sample(2, 4), orange);
 assert.deepEqual(sample(2, 5), [210, 100, 20, 64]);
 assert.deepEqual(sample(3, 4), [...orange.slice(0,3), 0]);
 assert.deepEqual(sample(4, 4), [...orange.slice(0,3), 0]);
 assert.deepEqual(sample(1, 4), orange);
 assert.deepEqual(sample(8, 9), [0, 0, 0, 0]);
});

test('the switchback bake saves visible spans in ground coordinates for its ordered cliff', () => {
 const Baker = require('../worlds/baker');
 const PNG = require('../../hkd-characters/lib/png-atlas');
 const width = 10, height = 9, rgba = Buffer.alloc(width * height * 4);
 const frame = { name: 'cliff-0-0', atlas: 'objects-0', trimX: 2, trimY: 2, width: 5, height: 4,
  x: -7, y: 4, worldWidth: 10, worldHeight: 2 };
 for (const [x, y, alpha] of [[3, 2, 255], [4, 2, 64], [2, 5, 255], [6, 5, 128], [1, 4, 255]]) {
  rgba[(y * width + x) * 4 + 3] = alpha;
 }
 const placement = { assetId: 'cliff', name: 'Cliff', renderDepth: 'ground', x: 0, y: 0, scale: 1, angle: 0 };
 const map = {
  id: 'map-concept-07-crescent-ridge',
  layers: [
   { id: 'trees', objects: [{ ...placement, id: 'tree', renderDepth: 'world' }] },
   { id: 'layer-4', objects: [{ ...placement, id: 'ridge' }] },
   { id: 'decorations', objects: [{ ...placement, id: 'covered-elsewhere' }] }
  ]
 };
 const result = Baker.packageResult(map, {
  assets: { cliff: { frames: [frame] } }, ground: [],
  files: [{ name: 'objects-0', width, height, png: PNG.encode({ width, height, rgba }).toString('base64') }]
 });
 assert.deepEqual(result.groundCoverage, {
  ridge: [{ x: -7, y: 4, scaleX: 2, scaleY: .5, rows: [[0, 1, 4, 5], [], [], [1, 3]] }]
 });
});
