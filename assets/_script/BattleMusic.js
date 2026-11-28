"use strict";
// Music selection is deterministic and never changes combat RNG or saved progress.
var EnemyStageProfiles = require("./EnemyStageProfiles");
var BIOMES = ["forest", "deep-forest", "autumn", "desert", "snow", "ice", "fire", "lava"];
var LEGACY = { Map01: "forest", Map02: "deep-forest", Map03: "desert", Map07: "fire" };
var PLANNING = { forest: "ready_bgm", "deep-forest": "deep_forest_ready_bgm", autumn: "autumn_ready_bgm",
  desert: "desert_ready_bgm", snow: "snow_ready_bgm", ice: "ice_ready_bgm", fire: "fire_ready_bgm", lava: "lava_ready_bgm" };
function biome(level) {
  level = level || {};
  if (BIOMES.indexOf(level.EnvironmentBiome) >= 0) return level.EnvironmentBiome;
  var map = level.EnvironmentMapId || level.prefab;
  return BIOMES.indexOf(map) >= 0 ? map : LEGACY[map] || LEGACY[level.prefab] || "forest";
}
function bossOrEliteUnit(id, config, level) {
  if (EnemyStageProfiles.isLegacyBoss(id, config, level)) return true;
  var rank = EnemyStageProfiles.configuredClass(id, config, level);
  return rank === "boss" || rank === "elite";
}
function waveHasBossOrElite(wave, config, level) {
  if (!wave) return false;
  if (Array.isArray(wave.SpawnTimeline)) return wave.SpawnTimeline.some(function (row) {
    return row && row.count > 0 && bossOrEliteUnit(row.unitId, config, level);
  });
  // Repeated legacy lane definitions replace the previous lane, as in gameplay.
  var lanes = {};
  (wave.RefreshSoldierKind || []).forEach(function (line) {
    var parts = String(line).split("#");
    if (parts.length > 1) lanes[parts[0]] = parts[1].split(";");
  });
  return Object.keys(lanes).some(function (lane) {
    return lanes[lane].some(function (entry) {
      var pair = entry.split(",");
      return Number(pair[1]) > 0 && bossOrEliteUnit(pair[0], config, level);
    });
  });
}
function positive(value) { var n = Number(value); return isFinite(n) && n >= 1 ? Math.floor(n) : 1; }
function battle(data, config, forceBoss) {
  data = data || {};
  var level = data.levelCfg || {}, waves = level.WaveCfg || [], round = positive(data.round);
  var stages = config && config.LevelCfg || [], finalStage = stages[stages.length - 1];
  if (round === waves.length && finalStage && Number(level.Level) === Number(finalStage.Level)) return "final_wave_bgm";
  var wave = data.getEnemyWave ? data.getEnemyWave() : waves[round - 1];
  if (forceBoss || waveHasBossOrElite(wave, config, level)) return "boss_fight_bgm";
  var index = (positive(level.Level) + round - 2) % 3;
  return index ? "fight_bgm_" + (index + 1) : "fight_bgm";
}
exports.biome = biome;
exports.planning = function (level) { return PLANNING[biome(level)]; };
exports.bossUnit = EnemyStageProfiles.isLegacyBoss;
exports.bossOrEliteUnit = bossOrEliteUnit;
exports.waveHasBossOrElite = waveHasBossOrElite;
exports.battle = battle;
