"use strict";

// Compare base stats using other eligible units in range as recipients.
// Optional timing metadata replaces the nominal cooldown rate with measured cadence.
var CombatPower = require("./CombatPower");
var AttackRules = require("./UnitAttackRules");
var EnemySkills = require("./EnemySkills");
var DEFAULTS = CombatPower.DEFAULTS;

function finite(value) { return typeof value === "number" && Number.isFinite(value); }
function nonnegative(value) { return finite(value) && value >= 0; }
function count(value) { return Number.isSafeInteger(value) && value >= 0; }
function own(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
function raw(data, index) { return Array.isArray(data) && finite(data[index]) ? data[index] : null; }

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

// Repeated DamageCut buffs stack up to the damage cap. Average the capped
// values on either side of a fractional stack count.
function averageReduction(reduction, duration, interval) {
  if (reduction === 0 || duration === 0) return 0;
  var stacks = duration / interval;
  if (!finite(stacks)) return null;
  var whole = Math.floor(stacks), fraction = stacks - whole;
  return (1 - fraction) * Math.min(1, whole * reduction) +
    fraction * Math.min(1, (whole + 1) * reduction);
}

function product(factors) {
  // Keep zero contributions finite even when other factors are very large.
  if (factors.indexOf(0) >= 0) return 0;
  return factors.reduce(function (value, factor) { return value * factor; }, 1);
}

function calculate(unit, assumptions, context) {
  var metadata = describe(unit);
  function unavailable(reason) {
    return Object.assign({
      directDps: null, healingHps: null, buffDps: null, splashDps: null,
      preventedDps: null, effectiveOutput: null, cp: null
    }, metadata, { reason: reason });
  }
  var scenario = validateAssumptions(assumptions === undefined ? DEFAULTS : assumptions);
  if (scenario.reason) return unavailable(scenario.reason);
  if (!unit || typeof unit !== "object" || Array.isArray(unit)) return unavailable("Unit must be an object.");
  if (!finite(unit.Health) || unit.Health <= 0) return unavailable("Base HP must be a finite number greater than zero.");
  if (!finite(unit.AttackInterval) || unit.AttackInterval <= 0) return unavailable("Base attack rate must be a finite number greater than zero.");
  unit = AttackRules.runtimeCfg(unit);
  var kind = metadata.kind, p = metadata.parameters;
  var supportController = kind === "buffer" || kind === "healer";
  var supportOnly = supportController && !AttackRules.active(unit);
  var builtInSupport = supportOnly && EnemySkills.originalEnabled(unit);
  var problem = !supportController || builtInSupport ? parameterProblem(kind, p) : null;
  if (problem) return unavailable(problem);
  if (!supportOnly && !nonnegative(unit.AttackDamage)) return unavailable("Missing or invalid direct attack damage.");
  if (unit.side !== "ally" && Number(unit.AttackType) === 3 && !supportOnly) return unavailable("Unsupported support behavior.");
  var attackTiming = null, rate = unit.AttackInterval;
  if (context !== undefined) {
    if (!context || typeof context !== "object" || Array.isArray(context) || !context.descriptor || typeof context.descriptor !== "object") return unavailable("Attack timing context must include a descriptor.");
    attackTiming = require("./CombatCadence").resolve(context.settings, Object.assign({}, context.descriptor, {
      record: unit, cooldownRate: unit.AttackInterval
    }));
    if (!attackTiming || attackTiming.reason || !nonnegative(attackTiming.rate)) return unavailable(attackTiming && attackTiming.reason || "Missing or invalid attack timing metadata.");
    rate = attackTiming.rate;
  }
  var a = scenario.values;
  var output = Object.assign({
    directDps: supportOnly ? 0 : unit.AttackDamage * rate,
    healingHps: 0, buffDps: 0, splashDps: 0, preventedDps: 0,
    effectiveOutput: null, cp: null
  }, metadata, { reason: null, nominalAttackRate: unit.AttackInterval, effectiveAttackRate: rate });
  if (attackTiming) output.attackTiming = attackTiming;
  if (builtInSupport) {
    var targets = p.radius === 0 ? 0 : Math.min(p.cap, a.nearbyAllies);
    if (kind === "buffer") output.buffDps = product([a.referenceDps, p.bonus, p.duration, rate, targets]);
    else output.healingHps = product([a.referenceHp, Math.min(1, p.healFraction), rate, targets, a.healingUtilization]);
  } else if (kind === "splash") {
    output.splashDps = product([p.splashDamage, rate, Math.min(p.cap, a.splashTargets)]);
  } else if (kind === "debuff") {
    var reduction = averageReduction(p.reduction, p.duration, p.spellInterval);
    if (reduction === null) return unavailable("Ability duration divided by interval exceeds the finite number range.");
    output.preventedDps = product([a.referenceDps, reduction, Math.min(p.cap, a.nearbyOpponents)]);
  }
  if (unit.side !== "ally" && unit.EnemySkills) {
    EnemySkills.begin(unit.EnemySkills).forEach(function (skill) {
      var setting = skill.setting, recipients = Math.min(setting.maxTargets, a.nearbyAllies), castRate = 1 / setting.interval;
      if (skill.id === "haste") output.buffDps += product([a.referenceDps, setting.percent / 100, setting.duration, castRate, recipients]);
      if (skill.id === "heal") output.healingHps += product([a.referenceHp, setting.percent / 100, castRate, recipients, a.healingUtilization]);
    });
  }
  var shared = CombatPower.calculate(Object.assign({ health: unit.Health }, output));
  if (shared.reason) return unavailable(shared.reason);
  output.effectiveOutput = shared.effectiveOutput;
  output.cp = shared.cp;
  return output;
}

exports.DEFAULTS = DEFAULTS;
exports.describe = describe;
exports.calculate = calculate;
