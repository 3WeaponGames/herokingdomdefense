"use strict";

var Power = require("./CombatPower"), Cadence = require("./CombatCadence");
var Upgrades = require("./HeroUpgradeEffects"), Skills = require("./HeroStyleSkills");
var Settings = require("./HeroSkillSettings"), Timeline = require("./HeroSkillTimeline");
var Projectile = require("./HeroSkillProjectile");
var B = Power.BENCHMARK;

function unitFraction(value) { return Power.clamp(value, 0, 1); }
function casts(first, period, seconds) { return Math.max(0, Math.ceil((seconds - first) / period)); }
function uptime(first, period, duration, seconds) {
  var count = casts(first, period, seconds), covered = Math.min(period, duration);
  return count ? ((count - 1) * covered + Math.min(covered, seconds - first - (count - 1) * period)) / seconds : 0;
}
function areaRadius(radius, visual, arc, rearWidth) {
  // Use the equivalent circular area for arcs and the Vanguard's widened rear edge.
  var reach = radius * visual.scale;
  var area = Math.PI * reach * reach, sector = arc ? unitFraction(visual.arcDegrees / 360) : 1;
  return Math.sqrt(Math.min(area, area * sector + Math.min(reach * 2, rearWidth) * reach / 2) / Math.PI);
}

function describe(loadout, config, a) {
  var style = loadout.style, t = Settings.effective(style, config), visual = t.visual;
  var seconds = a.heroWaveSeconds, base = loadout.attackTiming, castDelay = visual.castDelay + t.contactDelay;
  var projectileSpeed = Cadence.projectileSpeed(config.GameTools, base.key, B.projectileSpeed);
  var kit = { move: loadout.move, range: loadout.range, projectileSpeed: style === "skirmisher" ? projectileSpeed : Infinity,
    attackBonus: 0, damageFactor: 1, damageReduction: 0, basicUptime: 1, slowUptime: 0, slow: 0, knockback: 0,
    hitRate: 0, multiplier: 0, radius: 0, skillRange: 0, skillProjectileSpeed: Infinity,
    allyRadius: 0, allyReduction: 0, shield: 0, shieldDuration: 0, shieldRate: 0, tauntRadius: 0, tauntDuration: 0,
    healthCostPerSecond: 0, timing: base };
  if (style === "guardian") {
    kit.allyRadius = Skills.guardianRadius(t, "allyRadius");
    kit.allyReduction = t.allyReduction;
  }
  if (base.frozen) return kit;
  var stylePlayback = base.animationSpeed * Settings.animationPlaybackRate(style, visual);
  var sourceHit = base.hitTime || .1667;
  var contact = castDelay + sourceHit / stylePlayback, lock = contact, first = 0;
  var cadence = Math.max(t.cooldown, 1 / 60);
  if (style === "skirmisher") {
    var charge = unitFraction(t.chargeRate * (base.cycle || 0) * (1 - a.heroMovingFraction));
    kit.damageFactor += charge * t.chargedDamage;
    kit.range *= 1 + charge * t.chargedRange;
    kit.projectileSpeed *= 1 + charge;
    contact = Timeline.skirmisherReleaseTime(t, visual);
    lock = contact + Math.max(0, (base.duration || .8333) - sourceHit) / stylePlayback;
    kit.volley = Projectile.volleySpread({ x: 0, y: 0 }, { x: 1, y: 0 }, t, visual).directions.length;
    kit.skillRange = t.volleyRange;
    kit.skillProjectileSpeed = projectileSpeed;
    kit.multiplier = t.activeDamage;
  } else if (style === "fighter") {
    var stackUptime = base.rate > 0 ? unitFraction(1 - t.maxStacks / (base.rate * seconds)) * unitFraction(t.stackDuration * base.rate) : 0;
    var fury = uptime(0, Math.max(cadence, lock), t.buffDuration, seconds);
    kit.damageFactor += stackUptime * t.maxStacks * t.stackDamage + fury * t.buffDamage;
    kit.damageReduction = stackUptime * Math.min(.8, t.maxStacks * t.stackReduction);
    kit.move *= 1 + .1 * stackUptime * Math.min(.8, t.maxStacks * t.stackTenacity);
    kit.attackBonus = fury * t.buffAttackRate;
    kit.skillRange = Math.max(130, kit.range) * visual.scale;
    kit.radius = areaRadius(Math.max(130, kit.range), visual, true, 0);
    kit.multiplier = 1 + stackUptime * t.maxStacks * t.stackDamage + (t.buffDuration > contact ? t.buffDamage : 0);
    kit.knockback = t.knockback;
  } else if (style === "vanguard") {
    var strength = unitFraction(3 * a.heroMovingFraction * t.chargeRate - .5 * (1 - a.heroMovingFraction) * t.chargeDecay);
    var momentum = strength * t.buffDuration / (t.buffDuration + 3 + (base.cycle || 0));
    kit.move *= 1 + momentum * t.momentumMove;
    kit.attackBonus = momentum * t.momentumAttackRate;
    lock = Math.max(castDelay + t.duration, (base.duration || .8333) / stylePlayback);
    kit.skillRange = Math.max(155, kit.range) * visual.scale;
    kit.radius = areaRadius(Math.max(155, kit.range), visual, true, visual.arcStartWidth);
    kit.multiplier = Skills.vanguardMultiplier({ tuning: t }, { moveSpeed: kit.move, attackRate: loadout.attackRate * (1 + kit.attackBonus) });
  } else if (style === "mystic") {
    var warmup = (visual.holdTime >= 0 ? Math.min(base.duration || .8333, visual.holdTime) : sourceHit) / stylePlayback;
    // The animation warms up the beam once, then the attack stat controls ticks.
    kit.timing = Object.assign({}, base, { windup: 0 });
    first = warmup + (loadout.attackRate > 0 ? 1 / loadout.attackRate : Infinity);
    contact = Timeline.mysticImpactTime(t, visual);
    lock = Math.max(1, contact);
    var repeats = Math.max(cadence, lock, 1 + first - warmup), openings = casts(first + contact, repeats, seconds);
    var stacks = Math.min(t.maxCharges, Math.max(1, (repeats - 1) * loadout.attackRate * .75));
    var charges = openings > 0 ? (1 + (openings - 1) * stacks) / openings : 1;
    kit.radius = Timeline.mysticRadius(charges, t);
    kit.multiplier = (t.activeDamage + charges * t.chargeDamage) * (1 + (loadout.secondary.splashDamage || 0));
    kit.skillRange = kit.range;
    cadence = repeats;
    kit.basicUptime = Math.max(0, 1 - Math.min(1, warmup / seconds));
    kit.slow = t.slow;
    kit.slowDuration = t.slowDuration;
  } else if (style === "bruiser") {
    // Use a wounded hero at 65% HP, and price the active's real HP sacrifice.
    var remaining = .65, sacrifice = remaining * t.sacrifice;
    kit.damageFactor += (1 - remaining) * t.missingDamage;
    kit.attackBonus = (1 - remaining) * t.missingAttackRate;
    kit.multiplier = kit.damageFactor * (2 - remaining + sacrifice) * t.activeDamage;
    kit.healthCostPerSecond = loadout.health * sacrifice * casts(0, Math.max(cadence, lock), seconds) / seconds;
    kit.skillRange = Math.max(150, kit.range) * visual.scale;
    kit.radius = areaRadius(Math.max(150, kit.range), visual, false, 0);
  } else if (style === "guardian") {
    contact = lock = castDelay;
    kit.shield = loadout.health * t.shieldHealth;
    kit.shieldRate = casts(0, Math.max(cadence, lock), seconds) / seconds;
    kit.shieldDuration = Math.min(t.shieldDuration, Math.max(cadence, lock));
    kit.tauntRadius = Skills.guardianRadius(t, "tauntRadius") * visual.scale;
    kit.tauntDuration = Math.min(t.tauntDuration, Math.max(0, kit.shieldDuration - contact));
  }

  cadence = Math.max(cadence, lock);
  kit.hitRate = (style === "vanguard" ? Timeline.vanguardSchedule(t) : [contact]).reduce(function (sum, hitAt) {
    var start = first + hitAt + (style === "vanguard" ? visual.castDelay : 0);
    return sum + casts(start, cadence, seconds) / seconds;
  }, 0);
  kit.basicUptime = Math.max(0, kit.basicUptime - uptime(first, cadence, lock, seconds));
  kit.timing = Object.assign({}, kit.timing, { cooldownRate: kit.timing.cooldownRate * (1 + kit.attackBonus) });
  if (kit.slow > 0) kit.slowUptime = unitFraction(Power.rateAfterBonus(kit.timing, 0) * kit.basicUptime * kit.slowDuration);
  return kit;
}

function evaluate(loadout, adjusted, kit, config, a, encounter) {
  var s = a.splashTargets === Power.DEFAULTS.splashTargets ? encounter :
    Object.assign({}, encounter, { nearby: a.splashTargets ? encounter.nearby : 0,
      splash: encounter.splash * a.splashTargets / Power.DEFAULTS.splashTargets });
  var effects = Upgrades.evaluate(adjusted, a, s, kit), incoming = a.heroIncomingDps;
  var skillTargets = kit.volley ? Power.coverage(s, { pattern: "volley", shotsPerVolley: kit.volley }).damageWeight :
    1 + Power.areaTargets(s, kit.radius, Infinity);
  var skillDps = loadout.expectedDamage * effects.conditionalDamageMultiplier * kit.hitRate * kit.multiplier * skillTargets;
  var afterDefense = Math.max(0, incoming - effects.preventedDps);
  var absorbed = Math.min(kit.shield, afterDefense * kit.shieldDuration);
  var tauntBudget = Power.allies(s, kit.tauntRadius, Infinity) * a.referenceDps * Math.min(kit.shieldDuration, kit.tauntDuration);
  var protectedAllies = Math.min(kit.shield - absorbed, tauntBudget) * kit.shieldRate;
  var allyProtection = Power.allies(s, kit.allyRadius, Infinity) * a.referenceDps * kit.allyReduction;
  var resistance = incoming > 0 ? Math.min(.9, effects.preventedDps / incoming) : 0;
  var skillLeech = skillDps * (loadout.secondary.lifeSteal || 0) * a.heroTriggeredHealingUtilization;
  var recovery = Power.recovery(loadout.health, effects.healingHps + skillLeech);
  var effectiveHp = Math.max(loadout.health * .25, loadout.health / (1 - resistance) + recovery +
    B.recoverySeconds * (absorbed * kit.shieldRate - kit.healthCostPerSecond * B.recoveryUse));
  var globalSlow = unitFraction(Upgrades.effect(loadout.upgrades, "enemySlow"));
  var controlled = globalSlow * (1 + s.nearby) + kit.slow * kit.slowUptime * (1 - globalSlow);
  controlled += kit.knockback > 0 ? skillTargets * Math.min(1, kit.hitRate * (Skills.knockbackDuration + kit.knockback / B.move)) : 0;
  var controlDps = Math.min(1 + s.nearby, controlled) * a.referenceDps * B.movementShare;
  var revive = config.ParameterCfg && config.ParameterCfg[60014], reviveSeconds = revive ? Math.max(0, Number(revive.Value) || 0) : 0;
  var lethalAt = effectiveHp / Math.max(0, incoming - effects.regenerationHps);
  var uptimeSaved = Math.min(reviveSeconds, Upgrades.effect(loadout.upgrades, "reviveSeconds"), Math.max(0, a.heroWaveSeconds - lethalAt));
  var savedDps = effects.directDps * uptimeSaved / a.heroWaveSeconds;
  var mount = (config.EquipCfg || []).find(function (row) { return Number(row.id) === 6; });
  var referenceMove = mount && mount.levelInfo[0] && Number(mount.levelInfo[0].Parameters) || B.move;
  var range = Power.reach(kit.range, kit.projectileSpeed);
  var result = Power.encounter({
    health: effectiveHp, directDps: effects.directDps, splashDps: effects.splashDps,
    reflectionDps: effects.reflectionDps, preventedDps: allyProtection + protectedAllies, controlDps: controlDps,
    skillDps: skillDps * Power.reach(kit.skillRange, kit.skillProjectileSpeed) + savedDps * range,
    reachFactor: range, accessFactor: Power.access(kit.move, 0, false, referenceMove)
  });
  return Object.assign(result, { effects: effects, lifeStealHps: effects.lifeStealHps + skillLeech,
    personalHealingHps: effects.healingHps + skillLeech, personalPreventedDps: effects.preventedDps + absorbed * kit.shieldRate });
}

function calculate(loadout, config, assumptions) {
  var context = Upgrades.scenario(assumptions), a = context.values;
  if (loadout.reason || context.reason) return Power.unavailable(loadout.reason || context.reason);
  var kit = describe(loadout, config, a);
  var adjusted = Object.assign({}, loadout, { attackTiming: kit.timing, damage: loadout.damage * kit.damageFactor,
    expectedDamage: loadout.expectedDamage * kit.damageFactor,
    effectiveAttackRate: Power.rateAfterBonus(kit.timing, 0) * kit.basicUptime });
  var result = Power.compare(function (encounter) { return evaluate(loadout, adjusted, kit, config, a, encounter); });
  if (result.reason) return result;
  var diagnostics = Object.assign({}, result.cases[0].effects);
  ["chainDps", "pierceDps", "cleaveDps"].forEach(function (key) {
    diagnostics[key] = result.cases.reduce(function (sum, row) { return sum + row.weight * row.effects[key]; }, 0);
  });
  return Object.assign(diagnostics, result, {
    lifeStealHps: result.cases.reduce(function (sum, row) { return sum + row.weight * row.lifeStealHps; }, 0),
    healingHps: result.cases.reduce(function (sum, row) { return sum + row.weight * row.personalHealingHps; }, 0),
    preventedDps: result.preventedDps + result.cases[0].personalPreventedDps
  });
}

exports.calculate = calculate;
