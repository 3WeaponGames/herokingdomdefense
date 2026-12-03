"use strict";

var stars = require("./StageStarsCore");
var rewards = require("./GAD_RewardRules");
var FlightTargeting = require("./FlightTargeting");
var stageSevenGroundSpawns = { 10: 1, 11: 2, 12: 3 };

exports.unlocked = function (stage, user) {
  if (!stage || !stage.WaveCfg || !stage.WaveCfg.length) return false;
  var mask = user.getStageInfo(stage.Level);
  return stars.count(stage, mask, stars.cleared(stage, mask, user.getMaxStage())) === 3;
};

exports.bestWave = function (profile, stage) {
  var wave = profile.endlessBestWaves && profile.endlessBestWaves["stage" + stage];
  return Number.isSafeInteger(wave) && wave > 0 ? wave : 0;
};

exports.recordBestWave = function (profile, stage, wave) {
  if (wave <= exports.bestWave(profile, stage)) return;
  // The profile codec reserves bare numeric keys for field aliases.
  if (!profile.endlessBestWaves) profile.endlessBestWaves = {};
  profile.endlessBestWaves["stage" + stage] = wave;
};

function roundMultiplier(value) {
  // Round in twentieths and divide back to avoid decimal step multiplication.
  return Math.round(value * 20) / 20;
}

exports.waveAt = function (stage, round) {
  var waves = stage.WaveCfg;
  if (!Number.isSafeInteger(round) || round < 1 || !waves.length) return undefined;
  if (round <= waves.length) return waves[round - 1];

  // Keep the finale's actor count and spawn cadence for every extra wave.
  var extra = round - waves.length;
  var finale = waves[waves.length - 1];
  return Object.assign({}, finale, {
    Wave: round,
    HealthCoefficient: roundMultiplier(finale.HealthCoefficient * (1 + .15 * extra)),
    AttackCoefficient: roundMultiplier(finale.AttackCoefficient * (1 + .08 * extra))
  });
};

exports.stageSevenTimeline = function (entries, legacyQueue, interval, unitConfig) {
  function destination(spawn, unit) {
    var ground = stageSevenGroundSpawns[Number(spawn)];
    return ground && Number(unit) !== -1 && !FlightTargeting.isFlying({ cfg: unitConfig(unit) }) ? ground : spawn;
  }
  if (entries) {
    return entries.map(function (entry) {
      if (!entry) return entry;
      var spawn = destination(entry.spawnId, entry.unitId);
      return spawn === entry.spawnId ? entry : Object.assign({}, entry, { spawnId: spawn, routeGraphId: null });
    });
  }

  // Legacy lanes run in parallel. Keep their original delay slots and timing
  // when redirecting a group to a lane that already has a queue of its own.
  var timeline = [], redirected = false;
  Object.keys(legacyQueue).forEach(function (key) {
    var source = Number(key), tick = 1;
    legacyQueue[key].forEach(function (group) {
      var spawn = destination(source, group.id);
      if (spawn !== source) redirected = true;
      timeline.push({ spawnId: spawn, unitId: group.id, count: group.num, startSeconds: tick * interval, intervalSeconds: interval });
      tick += group.num;
    });
  });
  return redirected ? timeline : null;
};

function Run(stage, admissionId, previousSequence, config) {
  this.endlessStage = stage;
  this.admissionId = admissionId;
  this.sequence = previousSequence + 1;
  // A persisted admission ID can be longer than the receipt ID allows.
  this.id = "endless-" + Date.now().toString(36) + "-" + this.sequence + "-" + Math.random().toString(36).slice(2);
  this.config = config;
  this.activeMilliseconds = 0;
  this._clockRemainder = 0;
  this.clearedWaves = 0;
}
Run.prototype.tick = function (seconds) {
  // The engine's real frame delta arrives before the gameplay speed multiplier.
  // Ignore suspended-frame gaps, as in the original survival mode.
  if (this.result || !(seconds > 0 && seconds <= 1)) return;
  // Carry rounding error across frames so frame rate cannot change a payout.
  var elapsed = seconds * 1000 - this._clockRemainder;
  var total = this.activeMilliseconds + elapsed;
  this._clockRemainder = (total - this.activeMilliseconds) - elapsed;
  this.activeMilliseconds = total;
};
Run.prototype.clear = function (wave) {
  if (!this.result && wave === this.clearedWaves + 1) this.clearedWaves = wave;
};
Run.prototype.finish = function (reason, player, treasures) {
  if (this.result) return;
  this.endReason = reason;
  var nearest = Math.round(this.activeMilliseconds);
  if (Math.abs(this.activeMilliseconds - nearest) <= nearest * Number.EPSILON) this.activeMilliseconds = nearest;
  this.result = rewards.createResult(this, this.config, treasures, player.getUserData().data.treasureInfo);
  player.settleEndlessRun(this.result);
};
Run.prototype.getResult = function (player) {
  if (!this.result) return null;
  var receipt = player.getUserData().data.wallDefenseReceipt;
  var paid = receipt && receipt.id === this.result.id;
  return Object.assign({}, this.result, {
    saved: !!paid && !player.pendingRewardJournal && !player.rewardStorageCheckPending,
    awarded: paid ? receipt.awarded : this.result.rewards,
    unlockedGoods: paid ? receipt.unlockedGoods : []
  });
};
exports.Run = Run;
