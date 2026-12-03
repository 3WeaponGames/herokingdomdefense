'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const {Node,Vec2}=require('../navigation/runtime-harness.cjs');
function fixture(){
  class Sprite{setMaterial(){}}
  Sprite.SizeMode={CUSTOM:0};
  class Skeleton{}
  class Mask{}
  Mask.Type={IMAGE_STENCIL:2};
  class RenderNode extends Node{
    get parent(){return this._parent||null;}
    set parent(next){
      const before=this._parent;
      if(before===next)return;
      if(before)before.children.splice(before.children.indexOf(this),1);
      this._parent=next;
      if(next)next.children.push(this);
    }
    setParent(parent){this.parent=parent;}
    setContentSize(size){this.width=size.width;this.height=size.height;}
    setScale(x,y=x){this.scaleX=x;this.scaleY=y;}
    setAnchorPoint(point){this.anchorX=point.x;this.anchorY=point.y;}
    destroy(){this.destroyed=true;this.parent=null;}
  }
  const cc={Node:RenderNode,Mask,Sprite,color:(r,g,b)=>({r,g,b}),v2:(x,y)=>new Vec2(x,y),isValid:value=>!!value&&!value.destroyed};
  const context={exports:{},cc,sp:{Skeleton}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../assets/_script/KinghtFallDepthView.js'),'utf8'),context);
  const main=new Node('World'),node=new Node('Hero',main,0,10),horseNode=new Node('Horse',node),horse=horseNode.addComponent(Skeleton);
  horse.enabled=true;horse.skeletonData={skeletonJson:{skeleton:{x:-50,y:0,width:100,height:128}}};
  const hero={node,ctrPlayAni:{spAniMa:horse}},view={main,game:{ctrPlay:hero}};
  node._combatActor=hero;
  function prop(name,width,height,y=0,band=1){const root=new Node(name,main,0,y),art=new Node('Artwork',root);root._depthMapObject=true;root._depthLayerOrder=band;art.width=width;art.height=height;art.anchorY=0;const sprite=art.addComponent(Sprite);sprite.enabled=true;return{root,art,sprite};}
  function sort(){context.exports.DepthView.prototype.sort.call(view);}
  return{main,hero,horse,prop,sort,view,Sprite,Skeleton,DepthView:context.exports.DepthView};
}
test('25 map world units is the exact small-scenery cutoff, independent of layer or width',()=>{
  const h=fixture(),plant=h.prop('Wide low plant',500,25,0,99),rock=h.prop('Narrow tall rock',12,25.001,0,1);h.sort();
  assert(rock.root.zIndex<plant.root.zIndex,'the low plant draws in front of taller scenery in a lower layer');
  assert(h.hero.node.zIndex<rock.root.zIndex,'a rear depth contact takes precedence over overlapping ground artwork');
  plant.root.x=1000;h.sort();
  assert(h.hero.node.zIndex<rock.root.zIndex,'a distant plant does not lift the hero above a taller prop');
  h.hero.node.x=1000;h.sort();
  assert(plant.root.zIndex<h.hero.node.zIndex,'a low plant stays under the hero even in a high object layer');
});
test('objects in the same layer use ground Y regardless of size, row order, or a former foreground override',()=>{
  const h=fixture(),cliff=h.prop('Cliff',100,200,0,9),plant=h.prop('Flat prop',100,50,30,9);
  plant.root._depthMapFlat=true;
  plant.root._depthMapForeground=true;
  plant.root._depthGround=new Node('Ground',plant.root,0,5);
  h.sort();
  assert(plant.root.zIndex<cliff.root.zIndex,'the higher ground pivot draws behind');
  plant.root._depthGround.y=-40;
  h.main.children.reverse();
  h.sort();
  assert(cliff.root.zIndex<plant.root.zIndex,'the lower ground pivot draws in front');
});
test('large props switch immediately at the authored ground pivot, including ties and subpixel crossings',()=>{
  const h=fixture(),tree=h.prop('Tree',90,150,0,11);tree.root._depthGround=new Node('Ground',tree.root,0,25);
  for(const [y,behind]of [[25.01,true],[25,false],[24.99,false],[25.001,true]]){h.hero.node.y=y;h.sort();assert.equal(h.hero.node.zIndex<tree.root.zIndex,behind);}
});

test('draw order uses the authored hero ground or stable horse origin independently of body bounds',()=>{
  const h=fixture(),tree=h.prop('Tree',100,150);h.hero.node.y=-10;h.horse.node.y=20;h.sort();assert(h.hero.node.zIndex<tree.root.zIndex);
  h.hero.node._depthGround=new Node('Authored ground',h.hero.node,0,0);h.sort();assert(tree.root.zIndex<h.hero.node.zIndex);
  for(const [offset,behind]of [[10,false],[10.001,true],[9.999,false]]){h.hero.node._depthGround.y=offset;h.horse.skeletonData.skeletonJson.skeleton.height=5000;h.sort();assert.equal(h.hero.node.zIndex<tree.root.zIndex,behind);}
});
test('vertical scale and rotation affect the cutoff while horizontal stretching alone does not',()=>{
  for(const [name,width,height,property,transform,affectsHeight] of [
    ['Scaled rock',30,20,'scaleY',3,true],
    ['Stretched grass',20,10,'scaleX',20,false],
    ['Turned log',80,10,'angle',90,true],
  ]){
    const h=fixture(),prop=h.prop(name,width,height);h.hero.node.y=5;
    prop.root[property]=transform;h.sort();
    assert.equal(h.hero.node.zIndex<prop.root.zIndex,affectsHeight,name);
    prop.root[property]=property==='angle'?0:1;h.sort();
    assert(prop.root.zIndex<h.hero.node.zIndex,name);
  }
});
test('hero scale and animated horse bounds cannot change the 25-world-unit scenery cutoff',()=>{
  const h=fixture(),plant=h.prop('Plant',70,25),rock=h.prop('Rock',70,25.001);
  for(const scale of[.5,1,2]){h.hero.node.scaleY=scale;h.horse.skeletonData.skeletonJson.skeleton.height=64*scale;h.sort();assert(plant.root.zIndex<h.hero.node.zIndex);assert(h.hero.node.zIndex<rock.root.zIndex);}
});
test('unrelated foreground layers cannot lift a unit over a nearby large rock',()=>{
  const h=fixture(),rock=h.prop('Nearby rock',100,90),distant=h.prop('Distant tree',90,200,1000,99);distant.root.x=1000;h.sort();assert(h.hero.node.zIndex<rock.root.zIndex);
  h.hero.node.y=-.01;h.sort();assert(rock.root.zIndex<h.hero.node.zIndex);
});
test('conflicting saved layers retain scenery order and always keep front/equal-ground actors visible',()=>{
  const h=fixture(),lower=h.prop('Lower tree in a back layer',100,150,-20,1),upper=h.prop('Upper rock in a front layer',100,100,20,9);h.hero.node.y=0;h.sort();
  assert(lower.root.zIndex<upper.root.zIndex,'the saved scenery painter order is immutable');
  assert(upper.root.zIndex<h.hero.node.zIndex,'a front-ground contact wins a contradictory behind request');
  h.hero.node.y=-25;h.sort();assert(lower.root.zIndex<h.hero.node.zIndex&&upper.root.zIndex<h.hero.node.zIndex);
});

test('a hero walking across a segmented cliff never moves a hill above its authored trees',()=>{
  const h=fixture(),upper=h.prop('Upper cliff segment',500,700,300,1),lower=h.prop('Lower cliff segment',500,700,-400,1),tree=h.prop('Tree on the continuous cliff',120,300,500,7);
  const scenery=[upper.root,lower.root,tree.root],order=()=>scenery.slice().sort((a,b)=>a.zIndex-b.zIndex).map(n=>n.name);
  h.hero.node.setPosition(1000,250);h.sort();const authored=order();
  for(const [x,y]of [[0,250],[0,500],[0,300.01],[0,299.99],[0,-200],[1000,250],[0,250]]){
    h.hero.node.setPosition(x,y);h.sort();assert.deepEqual(order(),authored,'actor movement cannot reorder continuous terrain or its tree');
    assert.equal(new Set(scenery.concat(h.hero.node).map(n=>n.zIndex)).size,4,'every root receives one distinct depth');
  }
});

test('compatible contacts place an actor between props while preserving the authored scenery sequence',()=>{
  const h=fixture(),upper=h.prop('Upper rock',100,120,20,1),lower=h.prop('Lower tree',100,150,-20,1);h.hero.node.y=0;h.sort();
  assert(upper.root.zIndex<h.hero.node.zIndex);assert(h.hero.node.zIndex<lower.root.zIndex);assert(upper.root.zIndex<lower.root.zIndex);
});

test('an impossible insertion prioritizes front contacts without changing scenery or dropping roots',()=>{
  const h=fixture(),lower=h.prop('Near lower tree',100,150,-10,1),upper=h.prop('Far upper rock',100,150,100,9);
  for(const [y,inFront]of [[0,true],[95,true],[0,true],[100,true],[100.001,false]]){
    h.hero.node.y=y;h.sort();assert(lower.root.zIndex<upper.root.zIndex);assert.equal(h.hero.node.zIndex>upper.root.zIndex,inFront);
    assert.equal(new Set([lower.root.zIndex,upper.root.zIndex,h.hero.node.zIndex]).size,3);
  }
});

test('contradictory contacts across actors retain foot order, all static roots and underfoot plants',()=>{
  const h=fixture(),plant=h.prop('Low plant',500,20,0,99),lower=h.prop('Lower back-layer tree',100,200,-20,1),upper=h.prop('Upper front-layer rock',100,200,20,9);
  const node=new Node('Enemy',h.main,0,-10),sprite=node.addComponent(h.Sprite);node.width=30;node.height=80;node.anchorY=0;sprite.enabled=true;node._combatActor={node,spAni:sprite};h.hero.node.y=0;
  for(const x of[0,1000,0]){
    h.hero.node.x=x;h.sort();assert(lower.root.zIndex<upper.root.zIndex);assert(h.hero.node.zIndex<node.zIndex,'rear-to-front actor order remains stable');
    assert(upper.root.zIndex<plant.root.zIndex&&plant.root.zIndex<node.zIndex);
    if(x===0)assert(plant.root.zIndex<h.hero.node.zIndex);
    assert.equal(new Set([plant.root,lower.root,upper.root,h.hero.node,node].map(n=>n.zIndex)).size,5,'contradictory requests never omit a render root');
  }
});

test('a rear ally overlapping distant Ground artwork cannot expose the hero through a Depth tree', () => {
  const h = fixture();
  const tree = h.prop('Depth tree', 100, 150);
  const decoration = h.prop('Ground decoration', 80, 90, -25);
  decoration.root._depthMapFlat = true;
  decoration.root.x = 500;
  const ally = new Node('Ally', h.main, 500, 5);
  ally.width = 30;
  ally.height = 50;
  ally.anchorY = 0;
  const sprite = ally.addComponent(h.Sprite);
  sprite.enabled = true;
  ally._combatActor = { node: ally, spAni: sprite };

  h.hero.node.y = .01;
  h.sort();
  assert(ally.zIndex < h.hero.node.zIndex && h.hero.node.zIndex < tree.root.zIndex);
  assert(tree.root.zIndex < decoration.root.zIndex);

  h.hero.node.y = -.01;
  h.sort();
  assert(tree.root.zIndex < decoration.root.zIndex && decoration.root.zIndex < ally.zIndex);
  assert(ally.zIndex < h.hero.node.zIndex);
});

test('transparent padding is excluded and a changed sprite fit invalidates cached height',()=>{
  const h=fixture(),plant=h.prop('Padded plant',100,100);plant.sprite.trim=false;
  plant.sprite.spriteFrame={getOriginalSize:()=>({width:100,height:100}),getRect:()=>({width:30,height:20}),getOffset:()=>({x:0,y:0})};h.sort();assert(plant.root.zIndex<h.hero.node.zIndex);
  plant.sprite.spriteFrame={getOriginalSize:()=>({width:100,height:100}),getRect:()=>({width:30,height:80}),getOffset:()=>({x:0,y:0})};h.sort();assert(h.hero.node.zIndex<plant.root.zIndex);
});
test('Creator trimmed sprites fill the node and switching trim mode updates their classification',()=>{
  const h=fixture(),prop=h.prop('Trimmed rock',100,100);prop.sprite.trim=true;
  prop.sprite.spriteFrame={getOriginalSize:()=>({width:100,height:100}),getRect:()=>({width:30,height:20}),getOffset:()=>({x:0,y:0})};h.sort();assert(h.hero.node.zIndex<prop.root.zIndex);
  prop.sprite.trim=false;h.sort();assert(prop.root.zIndex<h.hero.node.zIndex);
});
test('shared sorting also keeps allied and enemy units above low plants and behind tall scenery',()=>{
  const h=fixture(),plant=h.prop('Grass',100,20),tree=h.prop('Tree',100,120);
  const node=new Node('Enemy',h.main,0,5),sprite=node.addComponent(h.Sprite);node.width=30;node.height=80;node.anchorY=0;sprite.enabled=true;node._combatActor={node,spAni:sprite};h.sort();
  assert(plant.root.zIndex<node.zIndex);assert(node.zIndex<tree.root.zIndex);assert(h.hero.node.zIndex<node.zIndex,'the rear hero remains behind the nearer enemy');
});
test('stable scenery reuses its bounds and sorting preserves scene transforms and authored flags',()=>{
  const h=fixture(),rock=h.prop('Rock',100,80),initial=[rock.root.x,rock.root.y,rock.root.scaleX,rock.root.scaleY,rock.root.angle,rock.root.parent,rock.root._depthLayerOrder];
  let reads=0;const convert=rock.root.convertToWorldSpaceAR;rock.root.convertToWorldSpaceAR=function(p){reads++;return convert.call(this,p);};h.sort();const first=reads;h.sort();h.sort();assert.equal(reads,first,'stationary props must not repeat scene transform queries');
  assert.deepEqual([rock.root.x,rock.root.y,rock.root.scaleX,rock.root.scaleY,rock.root.angle,rock.root.parent,rock.root._depthLayerOrder],initial);
});

function exportedTerrain(h,data){
  const type=require('../../packages/game-data-editor/worlds/legacy').script(path.resolve(__dirname,'../..'),'MapTerrainLayer'),objects=[];
  function clone(id,parent,nodes){
    const source=data[id],node=new Node(source._name,parent),trs=source._trs&&source._trs.array;
    node.setPosition(trs?trs[0]:0,trs?trs[1]:0);node.scaleX=trs?trs[7]:1;node.scaleY=trs?trs[8]:1;node.angle=source._eulerAngles&&source._eulerAngles.z||0;
    node.width=source._contentSize&&source._contentSize.width||0;node.height=source._contentSize&&source._contentSize.height||0;
    node.anchorX=source._anchorPoint?source._anchorPoint.x:.5;node.anchorY=source._anchorPoint?source._anchorPoint.y:.5;nodes.set(id,node);
    for(const ref of source._components||[])if(data[ref.__id__].__type__==='cc.Sprite')node.addComponent(h.Sprite).enabled=true;
    for(const child of source._children||[])clone(child.__id__,node,nodes);return node;
  }
  for(const component of data.filter(value=>value.__type__===type&&(!value.groundOnly||value.orderedGround))){
    const nodes=new Map(),node=clone(component.node.__id__,null,nodes);
    node._depthMapObject=true;
    node._depthMapFlat=!!component.orderedGround;
    if(component.groundCoverage)node._depthGroundCoverage=JSON.parse(component.groundCoverage);
    node._depthLayerOrder=component.objectLayerOrder*2+1;
    node._depthGround=component.ground&&nodes.get(component.ground.__id__);
    objects.push(node);
  }
  return objects;
}

test('the actual Stage 1 terrain uses its exported sprite sizes and ground pivots without rewriting the prefab', () => {
  const h = fixture();
  const file = path.join(__dirname, '../../assets/KinghtFallIconMap/Generated/Stages/A-1.prefab');
  const before = fs.readFileSync(file);
  const objects = exportedTerrain(h, JSON.parse(before));
  let grounded = 0, depthTrees = 0;
  for (const node of objects) {
    node.setParent(h.main);
    const ground = node._depthGround || node;
    const pivot = h.main.convertToNodeSpaceAR(ground.convertToWorldSpaceAR(new Vec2()));
    h.hero.node.setPosition(pivot.x, pivot.y + .01);
    h.sort();
    const bounds = h.view._sceneryShapes.get(node)?.world;
    if (!bounds) {
      node.setParent(null);
      continue;
    }

    const height = bounds.maxY - bounds.minY;
    if (node._depthMapFlat || height <= 25) {
      if (node._depthMapFlat) grounded++;
      assert(node.zIndex < h.hero.node.zIndex, node.name + ' stays underfoot');
    } else if (/^Tree /.test(node.name)) {
      depthTrees++;
      assert(h.hero.node.zIndex < node.zIndex, node.name + ' covers the rear hero');
      h.hero.node.y = pivot.y - .01;
      h.sort();
      assert(node.zIndex < h.hero.node.zIndex, node.name + ' reveals the front hero');
    }
    node.setParent(null);
  }
  assert(grounded > 0, 'the real map contains ordered-ground props');
  assert(depthTrees > 0, 'the real map contains depth-sorted trees');
  assert.deepEqual(fs.readFileSync(file), before);
});

test('Stage 4 palms and the stone statue near the Advisor follow the ground-pivot depth rule',()=>{
  const h=fixture(),root=path.resolve(__dirname,'../..');
  const map=require('../../authoring/worlds/maps/map-biome-desert-caravan-bend.json');
  const {objectOrder}=require('../../packages/game-data-editor/worlds/paint');
  const records=objectOrder(map),props=records.filter(({o})=>['object-589','object-597','object-600'].includes(o.id));
  assert.equal(props.length,3);
  const data=JSON.parse(fs.readFileSync(path.join(root,'assets/KinghtFallIconMap/Generated/Stages/A-4.prefab'),'utf8'));
  const objects=exportedTerrain(h,data);
  for(const node of objects)node.setParent(h.main);
  for(const {o,flat} of props){
    const node=objects.find(node=>node.name===o.name&&node.x===o.x&&node.y===o.y);
    const ground=node._depthGround.convertToWorldSpaceAR(new Vec2());
    h.hero.node.setPosition(ground.x,ground.y+25);
    h.sort();
    assert(h.hero.node.zIndex<node.zIndex,o.name+' covers the hero on the rear side');
    h.hero.node.y=ground.y-1;
    h.sort();
    assert(node.zIndex<h.hero.node.zIndex,o.name+' reveals the hero on the front side');
    assert.equal(flat,false,o.name+' stays depth-sorted on the next map export');
  }
  const cactus=records.find(({o})=>o.id==='object-598');
  assert.equal(cactus.flat,true);
  const low=objects.find(node=>node.name===cactus.o.name&&node.x===cactus.o.x&&node.y===cactus.o.y);
  h.hero.node.setPosition(low.x,low.y+1);
  h.sort();
  assert(low.zIndex<h.hero.node.zIndex,'the nearby cactus remains underfoot');
});

test('the Stage 10 switchback takes priority only where its painted cliff overlaps the hero', () => {
  const h = fixture();
  h.horse.skeletonData = { skeletonJson: require('../../assets/KinghtFallEnemyAni/wqyl_lead/wqyl_lead_ma/wqyl_lead_ma.json') };
  h.view._prioritizeCliffs = true;
  const file = path.join(__dirname, '../../assets/KinghtFallIconMap/Generated/Stages/A-10.prefab');
  const terrain = exportedTerrain(h, JSON.parse(fs.readFileSync(file)));
  terrain.forEach(node => node.setParent(h.main));
  const ridge = terrain.find(node => node.name === 'Switchback crescent');
  const lowerTree = terrain.find(node => node.name === 'Small Tree Orange 3' && Math.round(node.y) === -493);
  assert.equal(ridge._depthMapFlat, true);
  assert(ridge._depthGroundCoverage.length > 0);
  assert.equal(lowerTree._depthMapFlat, false);
  assert(lowerTree._depthLayerOrder < ridge._depthLayerOrder);
  h.hero.node.setPosition(200, -440);
  h.sort();
  assert(lowerTree.zIndex < ridge.zIndex && ridge.zIndex < h.hero.node.zIndex, 'hero stays above the painted cliff edge');

  const map = require('../../authoring/worlds/maps/map-concept-07-crescent-ridge.json');
  const placed = map.layers.flatMap(layer => layer.objects).find(object => object.id === 'object-758');
  const tree = terrain.find(node => node.name === placed.name && node.x === placed.x && node.y === placed.y);
  const ground = tree._depthGround.convertToWorldSpaceAR(new Vec2());
  for (const offset of [8, .125, -.125, 8]) {
    h.hero.node.setPosition(ground.x - 20, ground.y + offset);
    h.sort();
    assert(tree.zIndex < ridge.zIndex, 'keep the authored scenery layer order');
    assert.equal(h.hero.node.zIndex < tree.zIndex, offset > 0, 'the transparent switchback preserves tree depth');
  }
});

test('Stage 11 keeps the grounded snow splash behind the Royal Advisor and hero', () => {
  const h = fixture();
  const stage = require('../../authoring/worlds/stages/A-11.json');
  const map = require(`../../authoring/worlds/maps/${stage.mapId}.json`);
  const file = path.join(__dirname, '../../assets/KinghtFallIconMap/Generated/Stages/A-11.prefab');
  const snow = map.layers.flatMap(layer => layer.objects).find(object => object.id === 'object-744');
  const terrain = exportedTerrain(h, JSON.parse(fs.readFileSync(file)));
  terrain.forEach(node => node.setParent(h.main));
  const splash = terrain.find(node => node.name === snow.name && node.x === snow.x && node.y === snow.y);
  assert(splash._depthMapFlat);

  const { x, y } = stage.tasksPosition;
  const advisor = new Node('Royal Advisor', h.main, x, y);
  advisor.scaleX = advisor.scaleY = .5;
  const skeletonJson = require('../../assets/resources/characters/retired-king-portrait.json');
  advisor._depthActor = { node: advisor, spAni: { node: advisor, skeletonData: { skeletonJson }, enabled: true } };
  h.hero.node.setPosition(stage.hero.x, stage.hero.y);
  h.sort();
  assert(splash.zIndex < advisor.zIndex);

  h.hero.node.setPosition(x, y);
  h.sort();
  assert(splash.zIndex < h.hero.node.zIndex);
  assert(splash.zIndex < advisor.zIndex);
});

function prepareMill(h, data, id) {
  const mill = data.find(value => value.ID === id && value.ndAniDown);
  const down = new Node('ndDown');
  function rig(ref, parent, skeletonJson) {
    const source = data[data[ref.__id__].node.__id__];
    const [x, y] = source._trs.array;
    const node = new Node(source._name, parent, x, y);
    node.scaleX = source._trs.array[7];
    node.scaleY = source._trs.array[8];
    node.angle = source._eulerAngles.z;
    return Object.assign(node.addComponent(h.Skeleton), { enabled: true, skeletonData: { skeletonJson } });
  }
  const body = rig(mill.ndAniMain, h.main, require('../../assets/KinghtFallIconMap/com/Ani/mf/mf.json'));
  const plots = rig(mill.ndAniDown, down, require('../../assets/KinghtFallIconMap/com/Ani/td/td.json'));
  const buildCfg = { enumValue: 5 };
  const building = { node: body.node, buildCfg, ndAniMain: body, ndAniDown: plots, renderLayerOrder: mill.renderLayerOrder };
  Object.assign(h.view, { objects: [] });
  Object.assign(h.view.game, { ndDown: down, gameData: { bulidPointMap: { [mill.ID]: building } } });
  h.DepthView.prototype.prepareObjects.call(h.view);
  return { body, plots };
}

test('Stage 11 mill plots follow the mill layer and stay under passing units', () => {
  const h = fixture();
  const stage = require('../../authoring/worlds/stages/A-11.json');
  const map = require(`../../authoring/worlds/maps/${stage.mapId}.json`);
  const file = path.join(__dirname, '../../assets/KinghtFallIconMap/Generated/Stages/A-11.prefab');
  const data = JSON.parse(fs.readFileSync(file));
  const terrain = exportedTerrain(h, data);
  terrain.forEach(node => node.setParent(h.main));
  const objects = map.layers.flatMap(layer => layer.objects);
  function placedObject(id) {
    const object = objects.find(value => value.id === id);
    return terrain.find(node => node.name === object.name && node.x === object.x && node.y === object.y);
  }
  const snow = placedObject('object-732');
  const tree = placedObject('object-634');
  assert(snow._depthMapFlat);
  const { body, plots } = prepareMill(h, data, 42);

  h.hero.node.setPosition(body.node.x + 140, body.node.y + 60);
  h.sort();
  assert(snow.zIndex < plots.node.zIndex, 'the mill plots cover the grounded snow patch');
  assert(plots.node.zIndex < body.node.zIndex, 'the plots stay below the mill tower');
  assert(body.node.zIndex < tree.zIndex, 'the higher object layer still covers the building');
  assert(plots.node.zIndex < h.hero.node.zIndex && h.hero.node.zIndex < tree.zIndex);

  h.hero.node.setPosition(body.node.x, body.node.y + 20);
  h.sort();
  assert(plots.node.zIndex < h.hero.node.zIndex && h.hero.node.zIndex < body.node.zIndex);
});

test('Stage 12 shoreline trees keep their depth through the grounded lake bounds', () => {
  const h = fixture();
  const stage = require('../../authoring/worlds/stages/A-12.json');
  const map = require(`../../authoring/worlds/maps/${stage.mapId}.json`);
  const file = path.join(__dirname, '../../assets/KinghtFallIconMap/Generated/Stages/A-12.prefab');
  const terrain = exportedTerrain(h, JSON.parse(fs.readFileSync(file)));
  for (const node of terrain) node.setParent(h.main);
  const objects = map.layers.flatMap(layer => layer.objects);
  function placedNode(id) {
    const object = objects.find(value => value.id === id);
    return terrain.find(node => node.name === object.name && node.x === object.x && node.y === object.y);
  }
  const lake = placedNode('object-344');
  assert.equal(lake._depthMapFlat, true);

  for (const [id, xOffset] of [['object-731', 0], ['object-735', 18]]) {
    const tree = placedNode(id);
    assert.equal(tree._depthMapFlat, false);
    const ground = tree._depthGround.convertToWorldSpaceAR(new Vec2());
    for (const offset of [84, 24, .01, 0, -.01, 24]) {
      h.hero.node.setPosition(ground.x + xOffset, ground.y + offset);
      h.sort();
      assert.equal(h.hero.node.zIndex < tree.zIndex, offset > 0, `${tree.name} at ${offset} from its ground point`);
      assert(tree.zIndex < lake.zIndex, 'scenery keeps its authored layer order');
    }
  }
  h.hero.node.setPosition(350, -455);
  h.sort();
  assert(lake.zIndex < h.hero.node.zIndex, 'the grounded lake stays under the hero away from the trees');
});

for (const { name, depthId, groundId, xOffset } of [
  { name: 'green pine by the mill', depthId: 'object-567', groundId: 'object-565', xOffset: 0 },
  { name: 'teal pine below the mill', depthId: 'object-520', groundId: 'object-522', xOffset: -13 }
]) {
  test(`Stage 8 ${name} switches depth when the horse reaches its ground pivot`, () => {
    const h = fixture();
    const stage = require('../../authoring/worlds/stages/A-8.json');
    const map = require(`../../authoring/worlds/maps/${stage.mapId}.json`);
    const { objectOrder } = require('../../packages/game-data-editor/worlds/paint');
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../../assets/KinghtFallIconMap/Generated/Stages/A-8.prefab'), 'utf8'));
    const terrain = exportedTerrain(h, data);
    for (const node of terrain) node.setParent(h.main);
    if (depthId === 'object-567') prepareMill(h, data, 17);
    const records = objectOrder(map);
    function terrainNode(id) {
      const { o } = records.find(record => record.o.id === id);
      return terrain.find(node => node.name === o.name && node.x === o.x && node.y === o.y);
    }
    const tree = terrainNode(depthId), decoration = terrainNode(groundId);
    assert.equal(tree._depthMapFlat, false);
    assert.equal(decoration._depthMapFlat, true);
    const ground = tree._depthGround.convertToWorldSpaceAR(new Vec2());
    for (const offset of [122, 72, 25, .01, 0, -.01, 25]) {
      h.hero.node.setPosition(ground.x + xOffset, ground.y + offset);
      h.sort();
      assert.equal(h.hero.node.zIndex < tree.zIndex, offset > 0, `horse feet at offset ${offset} from the trunk`);
      assert(tree.zIndex < decoration.zIndex, 'the trees retain their authored painter order');
    }
  });
}
