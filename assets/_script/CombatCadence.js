"use strict";
// Read-only combat release metadata. Saved gold timings control gameplay;
// authored animation event markers must never create an unsaved windup.
var Cadence = require("./AttackCadence");
var AttackRules = require("./UnitAttackRules");
function finite(value) { return typeof value === "number" && isFinite(value); }
function validSpeed(value) { return finite(value) && value >= .1 && value <= 4; }
function validRelative(value) { return finite(value) && value >= 0 && value <= 2; }
function unitCooldownStart(type, id, record, authored) {
  var custom = AttackRules.active(record);
  if (custom) return custom.delivery === "ranged" ? "start" : "hit";
  if (authored === "start" || authored === "hit" || authored === "hit-unblocked") return authored;
  var prefab = /^(?:Play)?ItemEnemy(\d+)$/.exec(record && record.prefab || "");
  var behavior = prefab ? 90000 + Number(prefab[1]) :
    Number(record && record.BehaviorTemplate !== undefined ? record.BehaviorTemplate : id);
  if (type === "ally") return behavior === 90003 ? "start" : "hit";
  if (type === "hero" || behavior === 90006 || behavior === 90009) return "hit-unblocked";
  return [90003, 90005, 90008].indexOf(behavior) >= 0 ? "start" : "hit";
}
function unitKey(type, id) {
  return type + ":" + id + ":" + (type === "enemy" && id >= 90010 && id <= 90012 ? id - 90009 : "default");
}
function projectileSpeed(settings, key, fallback, inheritedIds) {
  var speeds = settings && settings.projectileSpeeds, value = speeds && speeds[key];
  if (speeds && value === undefined && inheritedIds) {
    for (var i = 0; i < inheritedIds.length; i++) {
      value = speeds[unitKey("enemy", inheritedIds[i])];
      if (value !== undefined) break;
    }
  }
  return finite(value) && value >= 1 && value <= 20000 ? value : fallback;
}
function resolve(settings, descriptor) {
  settings = settings || {}; descriptor = descriptor || {};
  var type = descriptor.type || "enemy", id = type === "hero" ? "hero" : String(descriptor.id === undefined ? "" : descriptor.id);
  var key = descriptor.key || type + ":" + id + ":" + (descriptor.form || "default");
  var level = descriptor.level, speedKey = type === "ally" && finite(level) && level > 0 && Math.floor(level) === level ? "ally:" + id + ":level:" + level : key;
  var record = descriptor.record || {}, pack = descriptor.pack || record.MonsterPack;
  var baseline = validSpeed(descriptor.modelAnimationSpeed) ? descriptor.modelAnimationSpeed : pack === "fantasy-bosses" ? .25 : pack === "fantasy-monsters" ? .35 : 1;
  var relative = descriptor.unitAnimationSpeed, wholeUnit = validRelative(relative), speeds = settings.animationSpeeds || {};
  var speed = wholeUnit ? baseline * relative : validSpeed(speeds[speedKey]) ? speeds[speedKey] : validSpeed(speeds[key]) ? speeds[key] : baseline;
  var timing = settings.timings && settings.timings[key];
  if (timing === undefined || timing && timing.inherit === true && !Object.prototype.hasOwnProperty.call(timing, "attack")) timing = settings.timingDefaults && settings.timingDefaults[key];
  var marker = timing && timing.attack, hit = finite(marker) && marker > 0 && marker <= 10 ? marker : 0;
  var duration = finite(descriptor.duration) && descriptor.duration >= 0 ? descriptor.duration : 0;
  var rate = descriptor.cooldownRate === undefined ? record.AttackInterval : descriptor.cooldownRate;
  var policy = descriptor.cooldownStart || (type === "hero" ? "hit-unblocked" : "hit");
  var result = { key: key, speedKey: speedKey, cooldownRate: rate, hitTime: hit, duration: duration,
    animationSpeed: speed, modelAnimationSpeed: baseline, cooldownStart: policy, frozen: speed === 0,
    rate: 0, cycle: null, cooldown: finite(rate) && rate > 0 ? 1 / rate : null, windup: speed > 0 ? hit / speed : null,
    animationDuration: speed > 0 ? duration / speed : null, reason: null };
  if (wholeUnit) result.unitAnimationSpeed = relative;
  if (!finite(rate) || rate < 0) { result.reason = "Missing or invalid attack cooldown rate."; return result; }
  if (speed === 0 || rate === 0) return result;
  var measured = Cadence.measure(rate, hit, duration, speed, policy);
  if (!measured) { result.reason = "Attack cadence exceeds the supported numeric range."; return result; }
  return Object.assign(result, measured);
}
exports.resolve = resolve;
exports.unitCooldownStart = unitCooldownStart;
exports.unitKey = unitKey;
exports.projectileSpeed = projectileSpeed;
