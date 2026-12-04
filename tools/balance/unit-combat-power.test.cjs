'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULTS, describe, calculate } = require('./unit-combat-power.cjs');

const direct = (overrides = {}) => ({ ID: 90001, AttackType: 1, Health: 40, AttackDamage: 10, AttackInterval: 1, ...overrides });
const buffer = (overrides = {}) => ({ ID: 90006, AttackType: 3, Health: 100, AttackInterval: .2, Data: [1.2, 3, 200, 15], ...overrides });
const healer = (overrides = {}) => ({ ID: 90009, AttackType: 3, Health: 300, AttackInterval: .3, Data: [.5, 300, 10], ...overrides });
const splash = (overrides = {}) => direct({ ID: 90007, Health: 500, AttackDamage: 20, Data: [20, 200, 5], ...overrides });
const debuff = (overrides = {}) => direct({ ID: 90012, Health: 500, AttackDamage: 75, AttackInterval: 1.2, Data: [2, 5, .5, 300, 10, 5], ...overrides });
const close = (actual, expected) => assert(Math.abs(actual - expected) <= Math.max(1, Math.abs(expected)) * 1e-10, `${actual} != ${expected}`);

test('direct CP retains the original geometric score and allied units use their own base records', () => {
  const result = calculate(direct());
  assert.equal(result.kind, 'direct'); assert.equal(result.directDps, 10); assert.equal(result.cp, 20);
  assert.equal(result.effectiveOutput, 10); assert.equal(result.reason, null);
  assert.equal(calculate(direct({ side: 'ally', Health: 60, AttackDamage: 15, AttackInterval: .67 })).directDps, 10.05);
  assert.equal(calculate(direct({ ID: 90005, AttackDamage: 50, AttackInterval: .2, Name: 'Poison model' })).effectiveOutput, 10, 'visual names do not invent poison');
});

test('Transform opponents scores basic attack denial in solo and group encounters', () => {
  const setting = { unitId: 91014, interval: 8, duration: 3, radius: 200, maxTargets: 3 };
  const score = options => calculate(direct({ EnemySkills: { polymorph: { ...setting, ...options } } }));
  const defaultScore = score({});
  const alliedAttack = score({ attackMode: 'allies', healthMode: 'custom', temporaryHp: 50, heroMovement: 'wander' });
  const normalAttack = score({ attackMode: 'enemies' });
  const baseline = calculate(direct());
  const ready = score({ interval: 10, startDelay: 0 });
  const delayed = score({ interval: 10 });
  const closingCast = score({ interval: 10, startDelay: 29 });
  const outsideWindow = score({ interval: 10, startDelay: 30 });

  for (const [index, encounter] of defaultScore.cases.entries()) {
    assert(encounter.preventedDps > 0);
    assert(encounter.cp > baseline.cases[index].cp);
    assert.equal(alliedAttack.cases[index].cp, encounter.cp);
    assert.equal(normalAttack.cases[index].cp, baseline.cases[index].cp);
    close(ready.cases[index].preventedDps, delayed.cases[index].preventedDps * 1.5);
    close(closingCast.cases[index].preventedDps, ready.cases[index].preventedDps / 9);
    assert.equal(outsideWindow.cases[index].cp, baseline.cases[index].cp);
  }
});

test('buff scoring uses other recipients, additive attack-speed stacks and authored duration/cast rate', () => {
  const source = buffer(), snapshot = JSON.stringify(source), result = calculate(source);
  const boosted = (1 + .4) / (1 / 2.2 + .4) - 1, recipients = .35 * 1.5 + .15 * 3;
  assert.equal(result.kind, 'buffer'); assert.equal(result.directDps, 0);
  close(result.buffDps, recipients * 10 * boosted * .6);
  close(result.cp, Math.sqrt(100 * result.buffDps));
  assert.equal(result.cases[0].cp, 0);
  assert(calculate(buffer({ Data: [1.2, 10, 200, 15] })).buffDps > result.buffDps, 'repeat casts can overlap');
  close(calculate(source, { nearbyAllies: 100 }).buffDps, result.buffDps, 'coverage still limits available allies');
  assert.equal(calculate(source, { nearbyAllies: 0 }).cp, 0, 'caster cannot buff itself');
  assert.equal(calculate(buffer({ AttackDamage: 999 })).directDps, 0, 'support controller does not perform a direct attack');
  assert.equal(calculate(buffer({ Data: [1.2, 3, 0, 15] })).buffDps, 0, 'strict radius zero reaches no other recipient');
  assert.equal(JSON.stringify(source), snapshot);
});

test('healers score recipient max HP, nearest-target cap and useful healing rather than their own HP or missing damage', () => {
  const result = calculate(healer());
  assert.equal(result.kind, 'healer'); assert.equal(result.directDps, 0); close(result.healingHps, 4.14);
  assert.equal(result.cases[0].healingHps, 0);
  close(result.cp, Math.sqrt(300 * 4.14));
  close(calculate(healer(), { healingUtilization: .5 }).healingHps, 4.14 / 2);
  close(calculate(healer(), { nearbyAllies: 50 }).healingHps, 4.68);
  close(calculate(healer({ Health: 900 })).healingHps, 4.14, 'recipient HP is independent of caster HP');
  close(calculate(healer({ Data: [2, 300, 10] })).healingHps, 8.28, 'healing cannot exceed recipient max HP per pulse');
  assert.equal(calculate(healer(), { nearbyAllies: 0 }).cp, 0, 'healing excludes its caster');
  assert.equal(calculate(healer(), { healingUtilization: 0 }).cp, 0);
});

test('support units score their basic attack and equipped skills on separate cooldowns', () => {
  const wizard = buffer({
    AttackDamage: 8, AttackInterval: .5,
    UnitAttack: { delivery: 'ranged', pattern: 'single' },
    EnemySkills: { haste: { interval: 4, percent: 40, radius: 200, maxTargets: 3, duration: 3 } }
  });
  const ranged = calculate(wizard);
  const acquisition = 1 + .02 * 80 / 220;
  assert.equal(ranged.directDps, 4);
  close(ranged.buffDps, 5 / 3);
  close(ranged.cases[0].cp, Math.sqrt(100 * 4 * 1.8) * acquisition);
  close(ranged.cp, Math.sqrt(100 * (4 * 1.8 + 5 / 3)) * acquisition);
  const faster = calculate({ ...wizard, AttackInterval: 1 });
  assert.equal(faster.directDps, 8);
  assert.equal(faster.buffDps, ranged.buffDps);

  const melee = calculate(buffer({
    AttackDamage: 6, AttackInterval: .5,
    UnitAttack: { delivery: 'melee', pattern: 'single' },
    EnemySkills: { haste: false, heal: { interval: 6, percent: 20, radius: 230, maxTargets: 2 } }
  }));
  assert.equal(melee.directDps, 3);
  assert.equal(melee.buffDps, 0);
  const healing = 40 * .2 * .6 * 4 / 30 * (.35 * 1.5 * (230 / 200) ** 2 + .15 * 2);
  close(melee.healingHps, healing);
  close(melee.cp, Math.sqrt(100 * (3 + healing)) * acquisition);
});

test('splash counts secondary recipients separately from the primary hit and respects the target cap', () => {
  const result = calculate(splash());
  assert.equal(result.directDps, 20); assert.equal(result.splashDps, 26);
  assert.equal(result.cases[0].splashDps, 0);
  assert.equal(result.effectiveOutput, 46); close(result.cp, Math.sqrt(23000));
  assert.equal(calculate(splash(), { splashTargets: 0 }).effectiveOutput, 20);
  assert.equal(calculate(splash(), { splashTargets: 50 }).splashDps, 26);
  assert.equal(calculate(splash({ Data: [20, 200, 1] })).splashDps, 10);
  assert.equal(calculate(splash({ AttackDamage: 200 })).splashDps, 26, 'authored fixed splash does not scale with direct damage');
});

test('debuffs score prevented DPS with their spell interval and exact clamped overlapping-stack average', () => {
  const result = calculate(debuff());
  const recipients = .5 + .35 * 3 + .15 * 5;
  const cut = 10 * recipients * .5 * 25 / 30;
  assert.equal(result.directDps, 90); close(result.preventedDps, cut);
  close(result.effectiveOutput, 90 + cut); close(result.cp, Math.sqrt(500 * (90 + cut)));
  assert.equal(calculate(debuff(), { nearbyOpponents: 0 }).preventedDps, 0);
  close(calculate(debuff(), { nearbyOpponents: 99 }).preventedDps, cut);
  const fractional = calculate(debuff({ Data: [2, 5, .75, 300, 10, 7.5] }));
  close(fractional.preventedDps, 10 * recipients * (5 * .75 + 20 * .875) / 30);
  close(calculate(debuff({ Data: [2, 5, .75, 300, 10, 50] })).preventedDps, 10 * recipients * (5 * .75 + 20) / 30);
  assert.equal(calculate(debuff({ Data: [2, 5, .5, 300, 10, 0] })).preventedDps, 0);
});

test('describe exposes raw parameters and inherited behavior without inventing shields, transforms or special abilities', () => {
  const unit = healer({ ID: 100000, BehaviorTemplate: 90009 });
  assert.deepEqual(describe(unit), { behavior: 90009, kind: 'healer', parameters: { healFraction: .5, radius: 300, cap: 10 } });
  close(calculate(unit).healingHps, 4.14);
  assert.equal(describe(direct({ ID: 92001, CampaignBaseUnit: 90007, Data: [20, 200, 5] })).kind, 'splash');
  const phase = describe(direct({ ID: 90010, Data: [1, 10, 90011] }));
  assert.deepEqual(phase.parameters, { transformInterval: 10, nextFormId: 90011 }); assert.equal(phase.kind, 'direct');
  assert.equal(calculate(direct({ ID: 90010, Data: [1, 10, 90011] })).cp, 20, 'future phases do not become an invented HP bonus');
});

test('range, projectile travel, flight, movement and acquisition matter independently of targeting and class', () => {
  const melee = calculate(direct());
  const unit = direct({ AttackType: 2, AttackRange: 330 });
  const ranged = calculate(unit);
  close(ranged.cases[0].reachFactor, 2.12);
  assert(ranged.cp > melee.cp);
  const settings = { projectileSpeeds: { 'enemy:90001:default': 120 } };
  assert(calculate(unit, undefined, { settings }).cp < ranged.cp);
  close(calculate({ ...unit, BuildingCross: false }).cp, ranged.cp * 1.08);
  assert(calculate({ ...unit, Speed: 145, SearchRange: 200 }).cp > ranged.cp);
  assert.equal(calculate({ ...unit, FightingType: 'wrecker', OverrideCounterType: true, CounterType: 'guardian',
    EnemyTargeting: { mode: 'castle' }, IsBoss: true }).cp, ranged.cp);
});

test('area damage earns only probable additional hits, with its authored falloff and geometry', () => {
  const attack = pattern => direct({ UnitAttack: { delivery: 'ranged', pattern, attackRange: 50 } });
  const single = calculate(attack('single')), pierce = calculate(attack('piercing')), chain = calculate(attack('chain'));
  for (const value of [pierce, chain, calculate(attack('volley')), calculate(attack('splash'))]) {
    close(value.cases[0].cp, single.cp);
    assert(value.cp > single.cp);
    assert(value.cp < single.cp * 1.4);
  }
  close(pierce.cp, single.cp * Math.sqrt(1 + .35 * .35 + .15 * .6));
  close(chain.cases[2].splashDps, 10 * (.75 * .75 + (.75 * .75) ** 2));
  const splashUnit = attack('splash'), limited = { ...splashUnit.UnitAttack, splashRadius: 40 };
  assert(calculate(splashUnit).cp > calculate({ ...splashUnit, UnitAttack: limited }).cp);
  assert(calculate({ ...splashUnit, UnitAttack: { ...limited, splashFalloff: 1 } }).cp >
    calculate({ ...splashUnit, UnitAttack: { ...limited, splashFalloff: 0 } }).cp);
});

test('all on-hit effects and regeneration contribute without double-counting leech as damage', () => {
  const source = direct({ Health: 100, UnitAttack: { delivery: 'melee', pattern: 'single' } }), base = calculate(source);
  for (const effect of ['poison', 'burn', 'bleed']) {
    const value = calculate({ ...source, UnitAttack: { ...source.UnitAttack, onHit: { [effect]: { percent: .1, duration: 4 } } } });
    close(value.statusDps, .75);
    assert(value.controlDps > 0);
  }
  const slow = calculate({ ...source, UnitAttack: { ...source.UnitAttack, onHit: { slow: { percent: .25, duration: 3 } } } });
  close(slow.controlDps, .75);
  const leech = calculate({ ...source, UnitAttack: { ...source.UnitAttack, onHit: { lifeSteal: { percent: .1 } } } });
  close(leech.effectiveHp, 103.6);
  assert.equal(leech.effectiveOutput, base.effectiveOutput);
  close(calculate({ ...source, HealthRegenPercent: .03 }).effectiveHp, 110.8);
});

test('troop on-hit scoring credits self healing and excludes target effects in each encounter', () => {
  const lifeSteal = { percent: .1 }, onHit = { lifeSteal, poison: { percent: .1, duration: 4 }, slow: { percent: .25, duration: 3 } };
  const unit = direct({side: 'ally', Health: 100, UnitAttack: {delivery: 'melee', pattern: 'splash', splashRadius: 90, splashFalloff: .5}});
  const withEffects = calculate({...unit, UnitAttack: {...unit.UnitAttack, onHit}});
  const healing = calculate({...unit, UnitAttack: {...unit.UnitAttack, onHit: {lifeSteal}}});
  const enemy = calculate({...unit, side: 'enemy', UnitAttack: {...unit.UnitAttack, onHit}});
  assert.deepEqual(withEffects.cases, healing.cases);
  for (const [index, view] of withEffects.cases.entries()) {
    assert.equal(view.statusDps, 0);
    assert.equal(view.controlDps, 0);
    assert(view.effectiveHp > unit.Health);
    assert(enemy.cases[index].cp > view.cp);
  }
});

test('authored ally and opposing skills observe cooldown, radius and scenario coverage', () => {
  const base = calculate(direct()), definitions = require('../../assets/_script/EnemySkills').definitions;
  for (const { id, defaults } of definitions) {
    const result = calculate(direct({ EnemySkills: { [id]: defaults } }));
    assert(result.cp > base.cp, id);
    if (['heal', 'haste', 'damage', 'move'].includes(id)) close(result.cases[0].cp, base.cp);
    assert.equal(calculate(direct({ EnemySkills: { [id]: { ...defaults, interval: 40 } } })).cp, base.cp, id);
  }
});

test('transform CP uses HP spent before the switch and the next form’s full health', () => {
  const first = direct({ ID: 21, prefab: 'Goat', Health: 100 });
  const second = direct({ ID: 22, prefab: 'Regent', Health: 200, AttackDamage: 20 });
  const lookup = id => ({ 21: first, 22: second })[id];
  const scored = skill => calculate({ ...first, TransformSkill: skill }, undefined, { lookup });
  const result = scored({ unitId: 22, trigger: 'health', healthPercent: 50, preventLethal: true });
  close(result.effectiveHp, 250);
  close(result.cp, Math.sqrt(50 * 10 + 200 * 20));
  close(scored({ unitId: 22, trigger: 'delay', delay: 6 }).effectiveHp, 260);
  close(scored({ unitId: 22, trigger: 'delay', delay: 11 }).cp, calculate(first).cp);
  close(scored({ unitId: 21, trigger: 'health', healthPercent: 50 }).cp, calculate(first).cp);
});

test('zero contributions remain valid while malformed source stats and missing required abilities stay unavailable', () => {
  assert.equal(calculate(direct({ AttackDamage: 0 })).cp, 0);
  for (const source of [direct({ AttackDamage: undefined }), direct({ Health: 0 }), direct({ AttackInterval: 0 }), direct({ AttackDamage: -1 }), buffer({ Data: undefined }), healer({ Data: [.5, 300, -1] }), debuff({ Data: [2, 0, .5, 300, 10, 5] }), direct({ ID: 100001, AttackType: 3 })]) {
    const result = calculate(source); assert.equal(result.cp, null); assert.equal(result.effectiveOutput, null); assert(result.reason);
  }
  assert.equal(calculate(direct({ AttackDamage: Number.MAX_VALUE, AttackInterval: 2 })).cp, null);
  assert.equal(calculate(buffer({ Data: [Number.MAX_VALUE, 3, 200, 15] }), { referenceDps: 0 }).cp, 0);
});

test('assumption validation preserves supported zeros, rejects unsafe counts and never mutates shared defaults or caller inputs', () => {
  const assumptions = { referenceHp: 0, referenceDps: 0, nearbyAllies: 0, nearbyOpponents: 0, splashTargets: 0, healingUtilization: 0 }, snapshot = JSON.stringify(assumptions), defaults = JSON.stringify(DEFAULTS);
  assert.equal(calculate(healer(), assumptions).cp, 0); assert.equal(calculate(buffer(), assumptions).cp, 0);
  for (const invalid of [{ nearbyAllies: .5 }, { nearbyOpponents: -1 }, { splashTargets: Number.MAX_SAFE_INTEGER + 1 }, { referenceHp: NaN }, { referenceDps: Infinity }, { healingUtilization: 1.01 }, { healingUtilization: -1 }, null]) {
    const result = calculate(direct(), invalid); assert.equal(result.cp, null); assert(result.reason);
  }
  assert.equal(JSON.stringify(assumptions), snapshot); assert.equal(JSON.stringify(DEFAULTS), defaults); assert(Object.isFrozen(DEFAULTS));
});
