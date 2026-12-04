'use strict';

const Classes = require('../lib/enemy-classes');
const Records = require('../lib/unit-records');
const UnitAssets = require('../lib/unit-assets');
const {recordTraits} = require('../worlds/wave-threat');
const Targeting = require('../../../assets/_script/EnemyTargeting');
const {definitions} = require('../../../assets/_script/EnemySkills');
const UnitPower = require('../../../assets/_script/UnitCombatPower');

const skillNames = new Map(definitions.map(({id, label}) => [id, label]));
const classOrder = new Map(Classes.CHOICES.map(({value}, index) => [value, index]));

function powerContext(records, settings, describeUnit) {
    return { settings, describeUnit, lookup: id => records?.[id] };
}

function fromRecord(record, id, side = 'enemy', context) {
    const traits = recordTraits(record, id, side);
    const enemy = side === 'enemy';
    const skillLabels = enemy ? traits.skills.map(skill => skillNames.get(skill)) : [];
    const legacyTransform = Records.boss(Records.behavior(record, id)) && Number(record.Data?.[0]) === 1;
    if (enemy && (record.TransformSkill || legacyTransform)) skillLabels.unshift('Transform Self');
    return {
        ...traits, skillLabels,
        cp: UnitPower.calculate({ID: Number(id), ...record, side}, undefined, context).cp,
        targeting: enemy ? Targeting.settings(record) : null
    };
}

function editorPowerContext(root, config, settings) {
    if (!root) return powerContext(config.SoldierCfg, settings);
    const fs = require('fs'), path = require('path');
    const catalog = path.join(root, 'assets/resources/characters/catalog.json');
    let characters;
    try { characters = JSON.parse(fs.readFileSync(catalog, 'utf8').replace(/^\uFEFF/, '')); }
    catch (_) { /* The unit's prefab still supplies attack timing for an unpublished appearance. */ }
    const metadata = UnitAssets.combatMetadata(root, characters, settings);
    return powerContext(config.SoldierCfg, settings, (record, type) => {
        const level = type === 'ally' ? Records.levels(config, type, record.ID)[0] : undefined;
        return metadata(record, type, level);
    });
}

// The stage editor can rescore a local draft against the same base records and
// attack metadata immediately, without an IPC round trip on each stat edit.
const POWER_FIELDS = ['ID', 'prefab', 'BehaviorTemplate', 'CampaignBaseUnit', 'MonsterPack', 'Data', 'UnitAttack',
    'EnemySkills', 'TransformSkill', 'Health', 'AttackDamage', 'AttackInterval', 'AttackType', 'Speed',
    'AttackRange', 'SearchRange', 'BuildingCross', 'HealthRegenPercent'];
function stagePowerSource(config, metadata) {
    const {timings, timingDefaults, animationSpeeds, projectileSpeeds, unitProfiles = {}} = config.GameTools || {};
    const {entries = {}, bossForms = {}, aliases} = unitProfiles;
    const profiles = {
        entries: Object.fromEntries(Object.entries(entries).map(([id, entry]) => [id, {baseId: entry.baseId, sourceProfileId: entry.sourceProfileId}])),
        bossForms: Object.fromEntries(Object.entries(bossForms).map(([id, form]) => [id, {source: form.source}])), aliases
    };
    const records = {}, descriptors = {};
    for (const [id, record] of Object.entries(config.SoldierCfg || {})) {
        records[id] = Object.fromEntries(POWER_FIELDS.filter(key => record[key] !== undefined).map(key => [key, record[key]]));
        descriptors[id] = metadata(record, 'enemy');
    }
    return {records, descriptors, settings: {timings, timingDefaults, animationSpeeds, projectileSpeeds, unitProfiles: profiles}};
}

function comparePower(left, right) {
    const tier = (classOrder.get(left.enemyClass) ?? 0) - (classOrder.get(right.enemyClass) ?? 0);
    return tier || (left.cp ?? Number.MAX_VALUE) - (right.cp ?? Number.MAX_VALUE);
}

module.exports = {fromRecord, comparePower, powerContext, editorPowerContext, stagePowerSource, invalidateAssets: UnitAssets.invalidate};
