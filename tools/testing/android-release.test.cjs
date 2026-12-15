'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { prepareRelease, retargetAtlas } = require('../native/prepare-android-release.cjs');

test('Android staging follows dynamic paths, Cocos frames and Spine pages', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hkd-android-release-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const source = path.join(directory, 'source');
  const output = path.join(directory, 'android');
  const rig = 'resources/unit-library/fantasy-monsters/Units/quest';
  const map = 'KinghtFallIconMap/Generated/Maps/quest';
  const frame = 'e8ef74c7-7697-4ec7-93ac-b2fae22cac8a';
  const texture = '125d21f8-b2f3-4504-ad18-76a61d92fa9e';
  const pictogram = 'resources/icons/Pictograms/Pictoicon_Music.png';
  const unitIcon = 'resources/icons/2d-minimal/Items/Item_Chest_01_Wood.png';
  const trail = 'KinghtFallEnemyAni/wqyl_tsc/投石车拖尾.png';
  const trailUuid = '08d16b37-823a-4fef-ba8d-95eefb2d3b04';
  const kept = [rig + '.json', rig + '.atlas', 'resources/unit-library/fantasy-monsters/Units/rig.png',
    map + '/atlas.plist', map + '/atlas.png', 'resources/unit-library/mount-icons/hero-horse-blue.png', pictogram, unitIcon, trail];
  const excluded = ['resources/unit-library/fantasy-monsters/Atlases/rig.png',
    'KinghtFallIconMap/Generated/Maps/draft/atlas.png', 'resources/character-parts/Thumbnail/part.png',
    'resources/icons/Pictograms/Pictoicon_Unused.png', 'resources/icons/2d-minimal/Items/Item_Unused.png'];
  function write(file, content) {
    const absolute = path.join(source, file);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, typeof content === 'string' ? content : JSON.stringify(content));
  }
  write('project.json', { version: '2.4.13' });
  write('assets/_script/loader.js', 'cc.resources.load("unit-library/fantasy-monsters/Units/quest");');
  write('assets/_script/options.js', 'const name = "Pictoicon_Music"; cc.resources.load("icons/Pictograms/" + name);');
  write('assets/resources/items.json', { loadIcon: '@icon/icons/2d-minimal/Items/Item_Chest_01_Wood' });
  write('assets/KinghtFallIconMap/Generated/Stages/A-1.prefab', [{ __uuid__: frame }]);
  write('assets/' + rig + '.json', {});
  write('assets/' + rig + '.json.meta', { importer: 'spine' });
  write('assets/' + rig + '.atlas', 'rig.png\nsize: 20, 20\n');
  write('assets/' + map + '/atlas.plist.meta', { rawTextureUuid: texture, subMetas: { frame: { uuid: frame } } });
  write('assets/' + map + '/atlas.png.meta', { uuid: texture });
  write('assets/' + map + '.meta', { importer: 'folder' });
  write('assets/' + trail + '.meta', { uuid: trailUuid });
  write('assets/resources/projectiles/catalog.json', { trails: [{ bundle: 'KinghtFallEnemyAni', resource: 'wqyl_tsc/投石车拖尾', textureUuid: trailUuid }] });
  for (const file of kept.slice(2).concat(excluded)) write('assets/' + file, 'data');
  write('assets/resources/character-parts/catalog.json', { parts: [{ thumbnail: 'assets/' + excluded[2] }] });

  const result = prepareRelease(fs.realpathSync(source), output);
  for (const file of kept) assert.ok(fs.existsSync(path.join(output, 'assets', file)), file);
  assert.ok(fs.existsSync(path.join(output, 'assets', map + '.meta')));
  for (const file of excluded) {
    assert.ok(fs.existsSync(path.join(source, 'assets', file)), file);
    assert.ok(!fs.existsSync(path.join(output, 'assets', file)), file);
  }
  assert.equal(result.removedFiles, excluded.length);
  assert.throws(() => prepareRelease(fs.realpathSync(source), path.join(source, 'android')), /outside the source project/);

  const originalTrail = path.join(source, 'assets', trail);
  const renamedTrail = path.join(path.dirname(originalTrail), 'misencoded.png');
  fs.renameSync(originalTrail, renamedTrail);
  fs.renameSync(originalTrail + '.meta', renamedTrail + '.meta');
  assert.throws(() => prepareRelease(fs.realpathSync(source), path.join(directory, 'bad-release')),
    /Projectile trail texture path KinghtFallEnemyAni\/wqyl_tsc\/投石车拖尾.*Indexed file: .*misencoded.png/);
});

test('WebP conversion updates atlas page names while retaining frame names', () => {
  const conversions = new Map([['test/page.png', 'test/page.webp']]);
  const spine = 'page.png\nsize: 90, 40\nformat: RGBA8888\npage.png\n  rotate: false\n';
  const plist = '<key>page.png</key>\n<key>textureFileName</key> <string>page.png</string>';
  assert.equal(retargetAtlas(spine, 'test/skeleton.atlas', conversions), spine.replace('page.png', 'page.webp'));
  assert.equal(retargetAtlas(plist, 'test/atlas.plist', conversions), plist.replace('string>page.png', 'string>page.webp'));
});

test('Android staging excludes developer panels, shortcuts and test profiles', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hkd-android-dev-tools-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const source = path.join(directory, 'source');
  const scripts = path.join(source, 'assets', '_script');
  const output = path.join(directory, 'android');
  fs.mkdirSync(scripts, { recursive: true });
  fs.writeFileSync(path.join(source, 'project.json'), JSON.stringify({ version: '2.4.13' }));
  const panels = ['PreviewSaveSlots', 'RewardTestPanel', 'UnitTestEncounter', 'UnitTestPanel', 'WaveTestPanel', 'WaveTestSettings'];
  const developerRuntime = ['ProgressReset', 'RewardTestProgress', 'TestMode'];
  for (const name of [...panels, ...developerRuntime]) {
    fs.copyFileSync(path.join(__dirname, '../../assets/_script', name + '.js'), path.join(scripts, name + '.js'));
    fs.writeFileSync(path.join(scripts, name + '.js.meta'), '{}');
  }

  prepareRelease(fs.realpathSync(source), output);
  const releaseScripts = path.join(output, 'assets', '_script');
  for (const name of panels) {
    for (const suffix of ['.js', '.js.meta']) {
      assert.ok(fs.existsSync(path.join(scripts, name + suffix)));
      assert.ok(!fs.existsSync(path.join(releaseScripts, name + suffix)), name);
    }
  }
  for (const name of developerRuntime) assert.ok(fs.existsSync(path.join(releaseScripts, name + '.js.meta')));
  const mode = require(path.join(releaseScripts, 'TestMode.js')).TestMode.getInstance();
  for (const name of ['isAvailable', 'isEnabled', 'toggleRewardTesting', 'toggleStageSaves', 'toggleBattleTesting', 'toggle',
    'showLobbyRewardTesting', 'shouldBypassAdLimits']) assert.equal(mode[name](), false, name);
  assert.equal(mode.readGameplayInput(), null);
  assert.equal(require(path.join(releaseScripts, 'ProgressReset.js')).openIfRequested(), false);
  const profile = require(path.join(releaseScripts, 'RewardTestProgress.js'));
  assert.equal(profile.active(), false);
  assert.equal(profile.prepareStartup(), false);
  assert.throws(() => profile.start(), /unavailable/);

  fs.writeFileSync(path.join(scripts, 'InvalidRelease.js'), 'require("UnitTestPanel");');
  assert.throws(() => prepareRelease(fs.realpathSync(source), path.join(directory, 'bad-release')),
    /InvalidRelease\.js references a developer tool: UnitTestPanel/);
});

test('Android stages the active campaign plus the artwork and title for the next stage preview', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hkd-android-campaign-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const source = path.join(directory, 'source');
  const output = path.join(directory, 'android');
  const configFile = 'assets/KinghtFallConfig/GameJsonCfg.json';
  const mapBundle = 'assets/KinghtFallIconMap/';
  const active = { Level: 1, prefab: 'Generated/Stages/A-1', Map: 'Generated/Maps/active/thumbnail',
    WaveCfg: [{ HealthCoefficient: 2.6, AttackCoefficient: 2.4, SpawnTimeline: [{ unitId: 5, count: 2 }] }] };
  const parked = { Level: 2, Name: 'Stage 2', EnvironmentBiome: 'lava', prefab: 'Generated/Stages/A-2',
    StageThumbnail: 'Generated/Maps/parked/thumbnail', Map: 'Generated/Maps/parked/thumbnail', WaveCfg: [] };
  const stages = [active, parked, { ...active, Level: 3 }];
  const config = { LevelCfg: stages, GameTools: { campaignStageLimit: 1 }, futureSetting: { keep: true } };
  const writeJson = (name, data) => {
    const file = path.join(source, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
  };
  writeJson('project.json', { version: '2.4.13' });
  writeJson(configFile, config);
  const variants = stage => ['medium', 'low'].map(preset =>
    `assets/resources/environment-textures/${preset}/e8ef74c7-7697-4ec7-93ac-b2fae22cac8${stage.Level}_2048x1024.webp`);
  for (const stage of [active, parked]) {
    const uuid = `e8ef74c7-7697-4ec7-93ac-b2fae22cac8${stage.Level}`;
    const atlas = path.posix.dirname(stage.Map) + '/atlas.json';
    writeJson(mapBundle + stage.prefab + '.prefab', [{ __uuid__: uuid }]);
    writeJson(mapBundle + stage.prefab + '.prefab.meta', {});
    writeJson(mapBundle + stage.Map + '.png', {});
    writeJson(mapBundle + atlas, {});
    writeJson(mapBundle + atlas + '.meta', { uuid });
    for (const variant of variants(stage)) {
      writeJson(variant, {});
      writeJson(variant + '.meta', {});
    }
  }
  const result = prepareRelease(fs.realpathSync(source), output);
  assert.deepEqual(result.campaignStages, { included: [1], excluded: [2, 3] });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(output, configFile), 'utf8')), { ...config, LevelCfg: [active],
    ComingSoonStage: { Level: 2, Name: parked.Name, EnvironmentBiome: parked.EnvironmentBiome, StageThumbnail: parked.StageThumbnail } });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(source, configFile), 'utf8')), config);
  for (const [stage, included] of [[active, true], [parked, false]]) {
    for (const resource of [stage.prefab + '.prefab', stage.prefab + '.prefab.meta', stage.Map + '.png', path.posix.dirname(stage.Map) + '/atlas.json']) {
      assert.equal(fs.existsSync(path.join(output, mapBundle, resource)), included || resource === parked.StageThumbnail + '.png', resource);
      assert(fs.existsSync(path.join(source, mapBundle, resource)));
    }
    for (const variant of variants(stage)) {
      assert.equal(fs.existsSync(path.join(output, variant)), included, variant);
      assert.equal(fs.existsSync(path.join(output, variant + '.meta')), included, variant);
    }
  }
  writeJson('assets/resources/invalid-stage-reference.json', { prefab: parked.prefab });
  assert.throws(() => prepareRelease(fs.realpathSync(source), path.join(directory, 'invalid-release')),
    /An active release asset references a disabled stage prefab/);
});
