"use strict";
// Shared combat comparison for hero and units. Callers resolve active equipment,
// attack cadence, stage stats and ability output; this module never reads game state.
// Hero encounter fractions are comparison benchmarks, not live battle state.
// Passive regeneration and triggered healing have separate useful-healing rates.
var DEFAULTS = Object.freeze({ referenceHp: 40, referenceDps: 10, nearbyAllies: 3,
  nearbyOpponents: 3, splashTargets: 2, healingUtilization: 1, heroHealingUtilization: 0,
  heroCloseTargetFraction: .5, heroSlowedTargetFraction: .25, heroBossTargetFraction: .25,
  heroMovingFraction: .25, heroRangedDamageFraction: .5, heroIncomingDps: 10,
  heroIncomingHitsPerSecond: 1, heroKillsPerSecond: .2, heroWaveSeconds: 30,
  heroTriggeredHealingUtilization: 1 });
var COMPONENTS = Object.freeze(["directDps", "healingHps", "buffDps", "splashDps", "reflectionDps", "preventedDps",
  "statusDps", "controlDps", "skillDps"]);
var ENCOUNTERS = Object.freeze([
  Object.freeze({ id: "solo", weight: .50, nearby: 0, allies: 0, splash: 0, splashReference: 90, pierce: 0, hop: 0, volley: 0 }),
  Object.freeze({ id: "loose", weight: .35, nearby: 2, allies: 1.5, splash: 1, splashReference: 100, pierce: .35, hop: .50, volley: .55 }),
  Object.freeze({ id: "clustered", weight: .15, nearby: 4, allies: 3, splash: 2, splashReference: 90, pierce: .60, hop: .75, volley: .80 })
]);
var BENCHMARK = Object.freeze({ closeRange: 50, move: 100, projectileSpeed: 500, openingCap: 3, exchange: 2,
  movementShare: .30, recoverySeconds: 6, recoveryUse: .60, recoveryCap: .50, statusUse: .75,
  statusHitPause: .17, flight: 1.08, skillSeconds: 30, supportRadius: 200, referenceWindup: .4 });
function nonnegative(value) { return typeof value === "number" && isFinite(value) && value >= 0; }
function unavailable(reason) {
  var result = { effectiveOutput: null, cp: null, reason: reason };
  COMPONENTS.forEach(function (key) { result[key] = null; });
  return result;
}
function calculate(stats) {
  if (!stats || typeof stats !== "object" || Array.isArray(stats)) return unavailable("Combat stats must be an object.");
  if (!nonnegative(stats.health) || stats.health === 0) return unavailable("HP must be a finite number greater than zero.");
  var result = { effectiveOutput: 0, cp: null, reason: null };
  for (var i = 0; i < COMPONENTS.length; i++) {
    var name = COMPONENTS[i], value = stats[name] === undefined ? 0 : stats[name];
    if (!nonnegative(value)) return unavailable("Combat output must be finite and nonnegative: " + name + ".");
    result[name] = value;
    result.effectiveOutput += value;
  }
  var product = stats.health * result.effectiveOutput;
  if (!nonnegative(result.effectiveOutput) || !nonnegative(product)) return unavailable("Combat power exceeds the finite number range.");
  result.cp = Math.sqrt(product);
  return result;
}
function clamp(value, low, high) { return Math.min(high, Math.max(low, value)); }
function areaTargets(scenario, radius, limit) {
  return Math.min(scenario.nearby, limit, scenario.splash * Math.pow(radius / scenario.splashReference, 2) || 0);
}
function coverage(scenario, attack) {
  var extra = 0, damage = 0, i, chance;
  if (attack && scenario.nearby) {
    if (attack.pattern === "splash") {
      extra = areaTargets(scenario, attack.splashRadius, Infinity);
      damage = extra * (1 + 2 * attack.splashFalloff) / 3;
    } else if (attack.pattern === "piercing") {
      for (i = 1; i <= Math.min(scenario.nearby, attack.pierceTargets - 1); i++) extra += Math.pow(scenario.pierce, i);
      damage = extra;
    } else if (attack.pattern === "chain" && attack.chainDamageLoss < 1) {
      chance = scenario.hop * Math.min(1, attack.chainRange / 160);
      for (i = 1; i <= Math.min(scenario.nearby, attack.chainHits - 1); i++) {
        extra += Math.pow(chance, i);
        damage += Math.pow(chance * (1 - attack.chainDamageLoss), i);
      }
    } else if (attack.pattern === "volley") {
      extra = damage = scenario.volley * Math.min(scenario.nearby, attack.shotsPerVolley - 1);
    }
  }
  return { targets: 1 + extra, damageWeight: 1 + damage };
}
function allies(scenario, radius, limit) {
  return Math.min(limit, scenario.nearby, scenario.allies * Math.pow(radius / BENCHMARK.supportRadius, 2) || 0);
}
function reach(range, projectileSpeed) {
  var distance = Math.max(0, range - BENCHMARK.closeRange);
  var opening = clamp(distance / BENCHMARK.move - distance / projectileSpeed, 0, BENCHMARK.openingCap);
  return 1 + opening / BENCHMARK.exchange;
}
function access(move, search, flying, baseline) {
  baseline = baseline || BENCHMARK.move;
  var movement = clamp(1 + (move - baseline) / (5 * baseline), .90, 1.20);
  var acquisition = 1 + Math.min(.05, .02 * search / 220);
  return movement * acquisition * (flying ? BENCHMARK.flight : 1);
}
function recovery(health, perSecond) {
  return Math.min(health * BENCHMARK.recoveryCap, perSecond * BENCHMARK.recoveryUse * BENCHMARK.recoverySeconds);
}
function rateAfterBonus(timing, bonus) {
  if (timing.frozen || !timing.cooldownRate || bonus <= -1) return 0;
  var cooldown = 1 / (timing.cooldownRate * (1 + bonus));
  if (timing.cooldownStart === "start") return 1 / Math.max(timing.animationDuration, timing.windup, cooldown);
  var release = timing.windup + cooldown;
  return 1 / (timing.cooldownStart === "hit-unblocked" ? release : Math.max(timing.animationDuration, release));
}
function encounter(stats) {
  var result = calculate(stats);
  if (result.reason) return result;
  var reached = stats.reachFactor === undefined ? 1 : stats.reachFactor;
  var accessible = stats.accessFactor === undefined ? 1 : stats.accessFactor;
  var output = result.effectiveOutput + (reached - 1) * (result.directDps + result.splashDps + result.statusDps);
  var pressure = output * accessible * accessible, total = stats.health * pressure;
  if (!nonnegative(total)) return unavailable("Combat power exceeds the finite number range.");
  return Object.assign(result, { cp: Math.sqrt(total), effectiveOutput: output, effectiveHp: stats.health,
    reachFactor: reached, accessFactor: accessible, pressure: pressure });
}
function compare(evaluate) {
  var cases = ENCOUNTERS.map(function (scenario, index) {
    return Object.assign({ id: scenario.id, weight: scenario.weight }, evaluate(scenario, index));
  });
  var invalid = cases.find(function (item) { return item.reason; });
  if (invalid) return unavailable(invalid.reason);
  var result = { reason: null, cases: cases };
  ["effectiveHp", "effectiveOutput"].concat(COMPONENTS).forEach(function (key) {
    result[key] = cases.reduce(function (sum, item) { return sum + item.weight * item[key]; }, 0);
  });
  var product = cases.reduce(function (sum, item) { return sum + item.weight * item.cp * item.cp; }, 0);
  if (!nonnegative(product)) return unavailable("Combat power exceeds the finite number range.");
  result.cp = Math.sqrt(product);
  return result;
}
exports.DEFAULTS = DEFAULTS;
exports.COMPONENTS = COMPONENTS;
exports.ENCOUNTERS = ENCOUNTERS;
exports.BENCHMARK = BENCHMARK;
exports.calculate = calculate;
exports.unavailable = unavailable;
exports.clamp = clamp;
exports.areaTargets = areaTargets;
exports.coverage = coverage;
exports.allies = allies;
exports.reach = reach;
exports.access = access;
exports.recovery = recovery;
exports.rateAfterBonus = rateAfterBonus;
exports.encounter = encounter;
exports.compare = compare;
