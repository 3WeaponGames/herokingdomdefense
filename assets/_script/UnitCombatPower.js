"use strict";

var CombatPower = require("./CombatPower");
var AttackRules = require("./UnitAttackRules");
var EnemySkills = require("./EnemySkills");
var Cadence = require("./CombatCadence");
var StageProfiles = require("./EnemyStageProfiles");
var Flight = require("./FlightTargeting");
var Transform = require("./EnemyTransform");
var DEFAULTS = CombatPower.DEFAULTS, BENCHMARK = CombatPower.BENCHMARK;

function finite(value) { return typeof value === "number" && Number.isFinite(value); }
function nonnegative(value) { return finite(value) && value >= 0; }
function count(value) { return Number.isSafeInteger(value) && value >= 0; }
function own(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
function raw(data, index) { return Array.isArray(data) && finite(data[index]) ? data[index] : null; }
function stat(value, fallback) { return nonnegative(value) ? value : fallback; }

function describe(unit) {
  var record = unit && typeof unit === "object" ? unit : {};
  var source = record.BehaviorTemplate !== undefined ? record.BehaviorTemplate :
    record.CampaignBaseUnit !== undefined ? record.CampaignBaseUnit : record.ID;
  var behavior = Number(source), data = record.Data;
  var kind = "direct", parameters = {};
  if (record.side !== "ally") {
    if (behavior === 90006) {
      kind = "buffer";
      parameters = { bonus: raw(data, 0), duration: raw(data, 1), radius: raw(data, 2), cap: raw(data, 3) };
    } else if (behavior === 90009) {
      kind = "healer";
      parameters = { healFraction: raw(data, 0), radius: raw(data, 1), cap: raw(data, 2) };
    } else if (behavior === 90007) {
      kind = "splash";
      parameters = { splashDamage: raw(data, 0), radius: raw(data, 1), cap: raw(data, 2) };
    } else if (behavior === 90012) {
      kind = "debuff";
      parameters = {
        spellType: raw(data, 0), spellInterval: raw(data, 1), reduction: raw(data, 2),
        radius: raw(data, 3), cap: raw(data, 4), duration: raw(data, 5)
      };
    } else if (behavior === 90010 || behavior === 90011) {
      parameters = { transformInterval: raw(data, 1), nextFormId: raw(data, 2) };
    }
  }
  return { behavior: finite(behavior) ? behavior : null, kind: kind, parameters: parameters };
}

function validateAssumptions(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { reason: "Assumptions must be an object." };
  var values = {};
  Object.keys(DEFAULTS).forEach(function (key) { values[key] = own(input, key) ? input[key] : DEFAULTS[key]; });
  var numberKeys = ["referenceHp", "referenceDps"];
  for (var i = 0; i < numberKeys.length; i++) {
    var key = numberKeys[i];
    if (!nonnegative(values[key])) return { reason: key + " must be a finite nonnegative number." };
  }
  var countKeys = ["nearbyAllies", "nearbyOpponents", "splashTargets"];
  for (var j = 0; j < countKeys.length; j++) {
    var key = countKeys[j];
    if (!count(values[key])) return { reason: key + " must be a nonnegative whole number." };
  }
  var fractionKeys = ["healingUtilization", "heroHealingUtilization"];
  for (var k = 0; k < fractionKeys.length; k++) {
    var key = fractionKeys[k];
    if (!nonnegative(values[key]) || values[key] > 1) return { reason: key + " must be between zero and one." };
  }
  return { values: values };
}

function parameterProblem(kind, parameters) {
  if (kind === "direct") return null;
  var names = Object.keys(parameters);
  for (var i = 0; i < names.length; i++) {
    var name = names[i];
    if (!nonnegative(parameters[name])) return "Missing or invalid ability parameter: " + name + ".";
  }
  if (!count(parameters.cap)) return "Ability target cap must be a nonnegative whole number.";
  if (kind === "debuff" && parameters.spellType !== 2) return "Unsupported boss spell behavior.";
  if (kind === "debuff" && parameters.spellInterval <= 0) return "Spell interval must be greater than zero.";
  return null;
}

function timingOf(unit, context, parentIds, supplied) {
  var type = unit.side === "ally" ? "ally" : "enemy", id = unit.ProfileBaseID || unit.ID;
  var details = context.describeUnit && context.describeUnit(unit, type);
  var descriptor = Object.assign({ type: type, id: id, key: Cadence.unitKey(type, id),
    cooldownStart: Cadence.unitCooldownStart(type, id, unit) }, details, supplied, {
    record: unit, cooldownRate: unit.AttackInterval
  });
  return { attack: Cadence.resolve(context.settings, descriptor),
    projectileSpeed: Cadence.projectileSpeed(context.settings, descriptor.key,
      descriptor.projectileSpeed > 0 ? descriptor.projectileSpeed : BENCHMARK.projectileSpeed, parentIds) };
}

function configuredSkills(unit, context) {
  if (unit.side === "ally" || !unit.EnemySkills) return [];
  return EnemySkills.begin(unit.EnemySkills).filter(function (skill) {
    if (skill.id !== "polymorph" || !context.lookup) return true;
    return Transform.supported(context.lookup(skill.setting.unitId), context.settings);
  });
}

function castCount(interval, seconds, delay) { return Math.max(0, Math.ceil((seconds - delay) / interval)); }
function activeShare(interval, duration, seconds, delay) {
  var casts = castCount(interval, seconds, delay);
  if (!casts) return 0;
  var up = Math.min(interval, duration);
  var lastCast = delay + (casts - 1) * interval;
  return ((casts - 1) * up + Math.min(up, seconds - lastCast)) / seconds;
}
function hasteRatio(bonus) {
  return bonus <= -1 ? 0 : (1 + BENCHMARK.referenceWindup) / (1 / (1 + bonus) + BENCHMARK.referenceWindup);
}
function stackAverage(stacks, value) {
  var whole = Math.floor(stacks), fraction = finite(stacks) ? stacks - whole : 0;
  return (1 - fraction) * value(whole) + fraction * value(whole + 1);
}
function cappedStacks(casts, cap, reduction) {
  var rise = Math.min(casts, cap, Math.floor(1 / reduction));
  return reduction * rise * (rise + 1) / 2 + Math.min(1, Math.min(cap, rise + 1) * reduction) * (casts - rise);
}
function legacyDamageCut(interval, duration, strength, seconds) {
  var casts = castCount(interval, seconds, interval);
  if (!casts || !duration) return 0;
  // Between casts, the older stack expires at the same offset of each cycle.
  // Sum the ramp and the capped portion, then clip the final partial cycle.
  var stacks = Math.floor(duration / interval), offset = duration % interval;
  var tail = seconds - casts * interval, early = Math.min(tail, offset);
  var total = offset * cappedStacks(casts - 1, stacks + 1, strength) +
    (interval - offset) * cappedStacks(casts - 1, stacks, strength) +
    early * Math.min(1, Math.min(casts, stacks + 1) * strength) +
    (tail - early) * Math.min(1, Math.min(casts, stacks) * strength);
  return total / seconds;
}
function opponentSlots(scenario, assumptions, radius, limit, range) {
  var primary = Math.min(1, Math.pow(radius / Math.max(BENCHMARK.closeRange, range), 2));
  var nearby = CombatPower.allies(scenario, radius, Infinity);
  var maximum = assumptions.nearbyOpponents === DEFAULTS.nearbyOpponents ? Infinity : assumptions.nearbyOpponents;
  return Math.min(limit, maximum, primary + nearby);
}

function support(setup, a, scenario, rate, slow, dots, hitTargets) {
  var p = setup.metadata.parameters, kind = setup.metadata.kind;
  var healing = 0, buff = 0, moveSlow = 0, weakened = 0, attackSlow = 0, polymorph = 0;
  var seconds = BENCHMARK.skillSeconds, recipientLimit = a.nearbyAllies;
  var healingUse = BENCHMARK.recoveryUse * a.healingUtilization;
  if (setup.legacySupport && rate > 0) {
    var recipients = CombatPower.allies(scenario, p.radius, Math.min(p.cap, recipientLimit));
    if (kind === "buffer" && p.bonus > 0) {
      var boost = stackAverage(p.duration * rate, function (stacks) { return hasteRatio(stacks * p.bonus) - 1; });
      buff += recipients * a.referenceDps * boost;
    } else if (kind === "healer") healing += recipients * a.referenceHp * Math.min(1, p.healFraction) * rate * healingUse;
  }
  if (kind === "debuff" && p.reduction > 0) {
    var cut = legacyDamageCut(p.spellInterval, p.duration, p.reduction, seconds);
    weakened = opponentSlots(scenario, a, p.radius, p.cap, setup.range) * cut;
  }
  setup.skills.forEach(function (skill) {
    var s = skill.setting, id = skill.id, percent = s.percent / 100;
    var delay = EnemySkills.firstCastDelay(s);
    if (id === "heal") {
      var healed = CombatPower.allies(scenario, s.radius, Math.min(s.maxTargets, recipientLimit));
      healing += healed * a.referenceHp * percent * castCount(s.interval, seconds, delay) / seconds * healingUse;
      return;
    }
    var uptake = activeShare(s.interval, s.duration, seconds, delay);
    if (id === "haste" || id === "damage" || id === "move") {
      var allies = CombatPower.allies(scenario, s.radius, Math.min(s.maxTargets, recipientLimit));
      var benefit = id === "haste" ? hasteRatio(percent) - 1 : id === "move" ? percent * BENCHMARK.movementShare : percent;
      buff += allies * a.referenceDps * uptake * benefit;
      return;
    }
    var affected = opponentSlots(scenario, a, s.radius, s.maxTargets, setup.range) * uptake;
    if (id === "moveSlow") moveSlow = affected * percent;
    if (id === "attackSlow") attackSlow = affected * (1 - hasteRatio(-percent));
    if (id === "polymorph" && EnemySkills.polymorphValue(s, "attackMode") !== "enemies") polymorph = affected;
    if (id === "weaken") weakened += affected * percent;
  });
  var population = 1 + scenario.nearby, damageCut = Math.min(1, weakened / population);
  var denied = 1 - (1 - damageCut) * (1 - attackSlow / population) * (1 - polymorph / population);
  var slowed = Math.max(hitTargets * slow, moveSlow);
  var paused = hitTargets * Math.min(1, BENCHMARK.statusHitPause * dots);
  // The on-hit pause acts on the same targets as the on-hit slow.
  return { healingHps: healing, buffDps: buff, preventedDps: population * a.referenceDps * denied,
    controlDps: (slowed + paused * (1 - slow)) * a.referenceDps * BENCHMARK.movementShare };
}

function scoreEncounter(unit, setup, a, encounter) {
  var scenario = a.splashTargets === DEFAULTS.splashTargets ? encounter :
    Object.assign({}, encounter, { splash: encounter.splash * a.splashTargets / DEFAULTS.splashTargets });
  var rate = setup.timing.attack.rate, hit = setup.supportOnly ? 0 : unit.AttackDamage;
  var area = CombatPower.coverage(scenario, setup.attack), effects = setup.attack && setup.attack.onHit || {};
  var direct = hit * rate, extras = direct * (area.damageWeight - 1), dot = 0, dotUptime = 0;
  var legacy = setup.metadata.parameters;
  if (!setup.attack && setup.metadata.kind === "splash") {
    extras = rate * legacy.splashDamage * CombatPower.areaTargets(scenario, legacy.radius, legacy.cap);
  }
  if (direct > 0) Object.keys(AttackRules.damageEffects).forEach(function (id) {
    var effect = effects[id];
    if (!effect || effect.percent === 0) return;
    var uptime = Math.min(1, rate * effect.duration) * BENCHMARK.statusUse;
    dot += hit * area.damageWeight * effect.percent * uptime;
    dotUptime = Math.max(dotUptime, uptime);
  });
  var slow = effects.slow && direct > 0 ? effects.slow.percent * Math.min(1, rate * effects.slow.duration) : 0;
  var steal = effects.lifeSteal ? effects.lifeSteal.percent * (direct + extras) : 0;
  var recovery = CombatPower.recovery(unit.Health, (unit.Health * stat(unit.HealthRegenPercent, 0) + steal) * a.healingUtilization);
  return CombatPower.encounter(Object.assign(support(setup, a, scenario, rate, slow, dotUptime, area.targets), {
    health: unit.Health + recovery, directDps: direct, splashDps: extras, statusDps: dot,
    reachFactor: CombatPower.reach(setup.range, unit.AttackType === 2 ? setup.timing.projectileSpeed : Infinity),
    accessFactor: CombatPower.access(stat(unit.Speed, BENCHMARK.move), stat(unit.SearchRange, 0), Flight.isFlying({ cfg: unit }))
  }));
}

function nextForm(unit, metadata, context) {
  if (unit.side === "ally" || !context.lookup) return null;
  var skill = unit.TransformSkill, p = metadata.parameters;
  if (skill && Number.isSafeInteger(skill.unitId)) {
    var form = context.lookup(skill.unitId);
    if (!Transform.supported(form, context.settings)) return null;
    if (skill.trigger === "health" && finite(skill.healthPercent) && skill.healthPercent > 0 && skill.healthPercent <= 100) {
      return { record: form, spent: 1 - skill.healthPercent / 100 };
    }
    if ((skill.trigger === undefined || skill.trigger === "delay") && finite(skill.delay) && skill.delay > 0) {
      return { record: form, delay: skill.delay };
    }
  } else if (unit.Data && unit.Data[0] === 1 && p.transformInterval > 0 && Number.isSafeInteger(p.nextFormId)) {
    var next = context.lookup(p.nextFormId);
    if (next && Array.isArray(next.Data)) return { record: next, delay: p.transformInterval };
  }
  return null;
}

function combinePhases(first, second, form, referenceDps) {
  if (first.reason || !second) return first;
  // Use effective HP spent to estimate time in a phase at equal incoming DPS.
  var spent = form.spent === undefined ? form.delay * referenceDps : form.spent * first.effectiveHp;
  if (spent >= first.effectiveHp) return first;
  var total = spent + second.effectiveHp, share = spent / total;
  var output = Object.assign({}, first, { effectiveHp: total });
  CombatPower.COMPONENTS.concat(["effectiveOutput", "pressure"]).forEach(function (key) {
    output[key] = first[key] * share + second[key] * (1 - share);
  });
  output.cp = Math.sqrt(total * output.pressure);
  return output;
}

function evaluate(record, a, context, seen, supplied) {
  var metadata = describe(record), unit = record;
  function fail(reason) { return Object.assign(CombatPower.unavailable(reason), metadata); }
  if (!unit || typeof unit !== "object" || Array.isArray(unit)) return fail("Unit must be an object.");
  if (!finite(unit.Health) || unit.Health <= 0) return fail("Base HP must be a finite number greater than zero.");
  if (!finite(unit.AttackInterval) || unit.AttackInterval <= 0) return fail("Base attack rate must be a finite number greater than zero.");
  unit = AttackRules.runtimeCfg(unit);
  var attack = AttackRules.settings(unit, unit.side), kind = metadata.kind;
  var supportOnly = !attack && (kind === "buffer" || kind === "healer");
  var legacySupport = supportOnly && EnemySkills.originalEnabled(unit);
  var problem = !supportOnly || legacySupport ? parameterProblem(attack && kind === "splash" ? "direct" : kind, metadata.parameters) : null;
  if (problem) return fail(problem);
  if (!supportOnly && !nonnegative(unit.AttackDamage)) return fail("Missing or invalid direct attack damage.");
  if (unit.side !== "ally" && unit.AttackType === 3 && !supportOnly) return fail("Unsupported support behavior.");
  var inherited = unit.side !== "ally" && (unit.ProfileBaseID || unit.ID >= 100000) ? StageProfiles.referenceIds(unit, context.settings) : null;
  var timing = timingOf(unit, context, inherited, supplied);
  if (timing.attack.reason) return fail(timing.attack.reason);
  var setup = { timing: timing, metadata: metadata, attack: attack, supportOnly: supportOnly, legacySupport: legacySupport,
    skills: configuredSkills(unit, context), range: stat(unit.AttackRange, BENCHMARK.closeRange) };
  var form = nextForm(unit, metadata, context), next;
  seen.add(unit.ID);
  if (form && !seen.has(form.record.ID)) next = evaluate(form.record, a, context, seen);
  var result = CombatPower.compare(function (scenario, index) {
    var phase = scoreEncounter(unit, setup, a, scenario);
    return next && next.cases ? combinePhases(phase, next.cases[index], form, a.referenceDps) : phase;
  });
  return Object.assign(result, metadata, { nominalAttackRate: unit.AttackInterval,
    effectiveAttackRate: timing.attack.rate, attackTiming: timing.attack, projectileSpeed: timing.projectileSpeed });
}

function calculate(unit, assumptions, context) {
  var scenario = validateAssumptions(assumptions === undefined ? DEFAULTS : assumptions);
  if (scenario.reason) return CombatPower.unavailable(scenario.reason);
  if (context !== undefined && (!context || typeof context !== "object" || Array.isArray(context) ||
      own(context, "descriptor") && (!context.descriptor || typeof context.descriptor !== "object"))) {
    return CombatPower.unavailable("Invalid attack timing context.");
  }
  context = context || {};
  return evaluate(unit, scenario.values, context, new Set(), context.descriptor);
}

exports.DEFAULTS = DEFAULTS;
exports.describe = describe;
exports.calculate = calculate;
