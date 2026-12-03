'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { setup, Node, authored } = require('./backend-gameplay-harness.cjs');
const { installIntersection, PhysicsPolygonCollider } = require('../navigation/runtime-harness.cjs');
const FlightTargeting = require('../../assets/_script/FlightTargeting');
const Plan = require('../../assets/_script/AuthoredSpawnPlan');
const Endless = require('../../assets/_script/EndlessWaves');
const Legacy = require('../../packages/game-data-editor/worlds/legacy');
const Model = require('../../packages/game-data-editor/worlds/model');
const PreviewNavigation = require('../../packages/game-data-editor/worlds/navigation');
const layout = require('../../authoring/worlds/stages/A-10.json');
const map = require('../../authoring/worlds/maps/map-concept-07-crescent-ridge.json');
const root = path.resolve(__dirname, '../..');
const stage = authored.LevelCfg.find(row => row.Level === 10);
const rearSpawn = layout.spawns.find(spawn => spawn.id === 16);
const groundUnitId = 90001;

test('Stage 10 publishes a flying-only Spawn 16 for campaign and Endless waves', () => {
  assert.equal(rearSpawn.flyToCastle, true);
  const uses = stage.WaveCfg.concat(Endless.waveAt(stage, stage.WaveCfg.length + 1))
    .flatMap(wave => wave.SpawnTimeline.filter(group => group.spawnId === rearSpawn.id));
  assert(uses.length > 0);
  assert(uses.every(group => FlightTargeting.isFlying({ cfg: authored.SoldierCfg[group.unitId] })));
  assert.deepEqual(layout.config.WaveCfg, stage.WaveCfg);
  assert.deepEqual(Model.validateStage(layout, map, authored.SoldierCfg), []);

  const draft = structuredClone(layout);
  const wave = draft.config.WaveCfg.find(row => row.SpawnTimeline.some(group => group.spawnId === rearSpawn.id));
  wave.SpawnTimeline.find(group => group.spawnId === rearSpawn.id).unitId = groundUnitId;
  const rejected = () => Model.validateStage(draft, map, authored.SoldierCfg)
    .some(issue => /Spawn 16.*Choose a flying unit/.test(issue));
  assert(rejected());
  delete wave.SpawnTimeline;
  wave.RefreshSoldierKind = [`16#-1,2;${groundUnitId},1`];
  assert(rejected());
});

test('Spawn 16 flies directly to the castle from behind, even over blocking terrain', () => {
  const { e, g, d, pending } = setup();
  installIntersection(e.cc);
  g.gameStatus = 1;
  g.mapSize = map.size;
  d.levelCfg = stage;
  d.getHpAdd = d.getAttAdd = () => 1;
  e.stubs.KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getSoldierCfgById = id => authored.SoldierCfg[id];

  const prefab = Legacy.read(root, 'assets/KinghtFallIconMap/' + stage.prefab + '.prefab');
  const metadata = prefab.find(record => record.__type__ === Legacy.script(root, 'AuthoredStagePaths'));
  assert.deepEqual(JSON.parse(metadata.spawns), layout.spawns);
  const addMarker = (source, parent) => new Node(source._name, parent, ...source._trs.array.slice(0, 2));
  const marker = addMarker(prefab.find(record => record._name === 'ndEnemy16'), g.ndPath);
  const holder = addMarker(prefab[metadata.node.__id__], g.ndPath);
  for (const ref of prefab[metadata.node.__id__]._children) addMarker(prefab[ref.__id__], holder);
  let definition;
  const script = require.resolve('../../assets/_script/AuthoredStagePaths');
  vm.runInNewContext(fs.readFileSync(script, 'utf8'), {
    cc: { ...e.cc, Class(value) { definition = value; } },
    require: () => Plan
  }, { filename: script });
  const paths = Object.assign({}, metadata, definition, { node: holder });
  holder.getComponent = () => paths;

  const blocker = prefab.find(record => record._name === 'Blocker map-blockers');
  const terrain = addMarker(blocker, g.ndMain);
  for (const ref of blocker._components) {
    const fixture = prefab[ref.__id__];
    if (fixture.__type__ === 'cc.PhysicsPolygonCollider') terrain.addComponent(PhysicsPolygonCollider).points = fixture.points;
  }
  d.obstacles = [{ node: terrain }];
  const hall = layout.buildings.find(building => building.kind === 1);
  const node = new Node(hall.name, g.ndMain, hall.x, hall.y);
  const parts = PreviewNavigation.buildingPolygons({ root }, layout, hall, 1, 'closed', authored, new Map())
    .map(points => ({ tagNode: node, points }));
  const castle = d.baseBuild = d.bulidPointMap[hall.id] = {
    ID: hall.id, node, getIsWork: () => true, getIsLock: () => true, getAttackTargetParts: () => parts
  };

  const warnings = [];
  e.cc.warn = message => warnings.push(message);
  g.addEnemy(groundUnitId, rearSpawn.id);
  assert.match(warnings[0], /accepts only flying enemies/);
  assert.equal(pending.length, 0);

  const unitId = stage.WaveCfg.flatMap(wave => wave.SpawnTimeline).find(group => group.spawnId === rearSpawn.id).unitId;
  g.addEnemy(unitId, rearSpawn.id);
  pending.shift()(() => {
    const enemy = e.actor('KinghtFallEnemyBase', 0, 0, null);
    enemy.node.components.push(enemy);
    return enemy.node;
  });
  const enemy = d.getEnemyList()[0];
  assert.equal(enemy.bornInfo.bornIndex, 16);
  assert.equal(enemy.bornInfo.pathList.length, 2);
  assert(Math.hypot(enemy.node.x - marker.x, enemy.node.y - marker.y) <= rearSpawn.radius);
  assert.equal(enemy.rigidBody.active, false);
  assert.equal(authored.SoldierCfg[unitId].EnemyTargeting.mode, 'nearest');

  enemy.node.setPosition(marker.getPosition());
  g.ctrPlay.node.setPosition(marker.x + 15, marker.y);
  const target = enemy.getUpdateTarget();
  assert.equal(target.building, castle);
  assert.equal(target.canAtt, false);
  const destination = e.nav.attackPositionOf(target, enemy, g);
  const navigation = e.nav.get(g), radius = navigation.radius(enemy, true);
  assert(navigation.gridFor(enemy).segmentClear(marker, destination, radius));

  // Keep testing the terrain exception when a map edit opens the direct approach.
  const cliff = e.box((marker.x + destination.x) / 2, (marker.y + destination.y) / 2, 60, 160, false, g.ndMain);
  d.obstacles.push({ node: cliff.node });
  e.nav.invalidate(g);
  const ordinaryFlight = { cfg: authored.SoldierCfg[unitId] };
  assert(!navigation.gridFor(ordinaryFlight).segmentClear(marker, destination, radius));
  assert(navigation.gridFor(enemy).segmentClear(marker, destination, radius));

  for (let i = 0; i < 100 && !enemy.pickAttackTarget(g); i++) {
    e.nav.beginFrame(g);
    e.nav.moveTo(enemy, g, destination, .1);
    assert(enemy.node.x >= marker.x);
  }
  assert.equal(enemy.pickAttackTarget(g)?.building, castle);
  assert(enemy.node.x < hall.x, 'Wyverns attack from behind the castle');
});
