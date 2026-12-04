'use strict';

const BuildingCost = require('../../../assets/_script/BuildingCost');
const TowerCombat = require('../../../assets/_script/TowerCombat');
const Schema = require('../lib/schema');
const Settings = require('./settings');
const Model = require('./model');

const ATTACK_DAMAGE = 'Attack damage';
const ATTACK_RATE = 'Attacks per second';
const priorityNames = {air:'Air units', melee:'Melee units', ranged:'Ranged units'};
const millDefenseNames = {none:'None', scarecrow:'Scarecrow arrows', bomb:'Bomb on destruction'};

function append(parent, tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return parent.appendChild(element);
}

function tierStats(family, branch, soldiers) {
    const id = family.typeID, level = branch.record, building = family.record;
    const stats = new Map();
    const add = (label, value, path, options = {}) => stats.set(label, {value, path, ...options});
    const context = {table:'BuildEnum', id, building, levelIndex:branch.position};
    const price = BuildingCost.preview(building, level);
    add('HP', level.Hp, ['Hp'], Schema.descriptor('Hp', context));
    add('Build / upgrade cost (silver)', price.value, ['BuildCost'], {
        min:0, integer:true, placeholder:price.varied ? 'Varies' : '',
        help:price.varied ? 'Enter one price for all paths into this tier.' : 'Silver paid to build or upgrade into this tier.'
    });

    const attacks = id === '1' || id === '2';
    const hasIncome = id === '4' || (id === '5' && !level.MillDefense);
    const dataCount = attacks || id === '3' ? 3 : hasIncome ? 1 : 0;
    if (Array.isArray(level.Data)) {
        level.Data.slice(0, dataCount).forEach((value, index) => {
            const field = Schema.dataDescriptor(context, index);
            if (id === '3' && index === 1) field.options = soldiers;
            add(field.label, value, ['Data', index], {...field, stepBy:attacks ? Settings.ATTACK_STEPS[index] : undefined});
        });
    }
    if (attacks) {
        stats.set('Full-hit DPS', {fullHitDps:true});
        const behavior = TowerCombat.settings(level);
        if (behavior) {
            const mode = behavior.attackType;
            const fields = Settings.towerFields(level.Tower);
            const modeKeys = mode === 'cannon' ? ['splashRadius','splashFalloff'] : [mode === 'sniper' ? 'pierceTargets' : 'shotsPerVolley'];
            for (const field of fields.filter(field => ['targeting','projectileSpeed',...modeKeys].includes(field.key))) {
                add(field.label, field.value, ['Tower', field.key], field);
            }
            if (behavior.targetPriority) {
                add('Priority targets', priorityNames[behavior.targetPriority]);
                add('Damage to priority targets', Number((behavior.priorityDamageMultiplier * 100).toFixed(2)) + '%');
            }
        }
    }
    if (id === '5' && level.MillDefense && typeof level.MillDefense === 'object') {
        const defense = level.MillDefense;
        add('Field defense', millDefenseNames[defense.kind]);
        add('Crops / silver per wave intact', defense.fields);
        add('HP per crop', defense.fieldHp, ['MillDefense', 'fieldHp'], {min:0.000001});
        if (defense.kind === 'scarecrow' || defense.kind === 'bomb') {
            add('Damage per crop hit', defense.damage, ['MillDefense', 'damage'], {min:0, stepBy:Settings.ATTACK_STEPS[0]});
        }
        if (defense.kind === 'scarecrow') {
            add(ATTACK_RATE, defense.interval > 0 ? 1 / defense.interval : undefined, ['MillDefense', 'interval'], {min:0.000001, stepBy:Settings.ATTACK_STEPS[1], encode:value => 1 / value});
            add('Attack range', defense.range, ['MillDefense', 'range'], {min:0, stepBy:Settings.ATTACK_STEPS[2]});
            add('Projectile speed', defense.projectileSpeed ?? 450, ['MillDefense', 'projectileSpeed'], {min:0.000001});
        }
        if (defense.kind === 'bomb') {
            add('Splash radius', defense.splashRadius, ['MillDefense', 'splashRadius'], {min:0});
            add('Splash edge damage multiplier', defense.splashFalloff ?? 1, ['MillDefense', 'splashFalloff'], {min:0, max:1});
        }
    }
    return stats;
}

function validNumber(value, field) {
    return Number.isFinite(value) && (!field.integer || Number.isSafeInteger(value)) &&
        !(value < field.min || value > field.max);
}

function readValue(input, field) {
    const text = String(input.value).trim();
    if (field.options) return field.options.find(option => String(option.value) === text)?.value;
    const value = Number(text);
    return text && !input.validity?.badInput && validNumber(value, field) ? value : undefined;
}

function upgradePaths(family, tiers) {
    const byIndex = new Map(), paths = [];
    tiers.forEach(tier => { if (!byIndex.has(tier.branch.index)) byIndex.set(tier.branch.index, tier); });
    function visit(tier, earlier) {
        const path = earlier.concat(tier);
        const next = tier.branch.next.map(index => byIndex.get(index)).filter(child => child && child.branch.level > tier.branch.level);
        if (next.length) next.forEach(child => visit(child, path));
        else if (path.length > 1) paths.push(path);
    }
    const root = tiers.find(tier => tier.branch.position === family.rootPosition);
    if (root) visit(root, []);
    return paths;
}

function statsAlong(path) {
    const stats = new Map();
    for (const tier of path) for (const [label, entry] of tier.inputs) {
        if (entry.field.options) continue;
        if (!stats.has(label)) stats.set(label, []);
        stats.get(label).push(entry);
    }
    for (const [label, entries] of stats) if (entries.length < 2) stats.delete(label);
    return stats;
}

function calculateTiers(entries, method, multiplier) {
    const first = entries[0], last = entries[entries.length - 1];
    const start = first.tier.branch.level, end = last.tier.branch.level;
    const between = method === 'between';
    const anchor = method === 'last' ? last : first;
    const from = readValue(anchor.input, anchor.field);
    const to = between ? readValue(last.input, last.field) : undefined;
    if (from === undefined || (between && to === undefined)) throw Error('Enter valid tier values for the selected calculation.');
    if (!between && !(Number.isFinite(multiplier) && multiplier > 0)) throw Error('Enter a positive multiplier per tier.');

    const targets = between ? entries.slice(1, -1) : entries.filter(entry => entry !== anchor);
    return targets.map(entry => {
        const tier = entry.tier.branch.level;
        const raw = between ? from + (to - from) * (tier - start) / (end - start) :
            from * Math.pow(multiplier, tier - anchor.tier.branch.level);
        const value = entry.field.integer ? Math.round(raw) : Number(raw.toFixed(2));
        if (!validNumber(value, entry.field)) throw Error('The calculated value for '+entry.name+' is out of range.');
        return {input:entry.input, value};
    });
}

function setupCalculator(panel, host, family, tiers) {
    const paths = upgradePaths(family, tiers);
    if (!paths.length) return;
    host.setAttribute('aria-label', 'Tier calculator');
    const pathOptions = paths.map((path, index) => ({value:index, label:path[path.length - 1].branch.label}));
    const pathInput = paths.length > 1 ? panel._field(host, 'Upgrade path', 0, selectPath, {options:pathOptions, commitUnchanged:true}) : null;
    const stat = panel._field(host, 'Stat', '', refresh, {options:[], commitUnchanged:true});
    const method = panel._field(host, 'Calculation', 'between', refresh, {commitUnchanged:true, options:[
        {value:'between',label:'Between first and last'},
        {value:'first',label:'Scale from first tier'},
        {value:'last',label:'Scale from last tier'}
    ]});
    const multiplier = panel._field(host, 'Multiplier per tier', 1.5, () => {}, {min:Number.MIN_VALUE});
    multiplier.title = '1.5 grows the stat by 50% with each tier.';
    const fillControls = append(host, 'div', undefined, 'bld-stats-fill-controls');
    const endpoints = ['First tier value', 'Last tier value'].map(label => {
        const input = panel._field(fillControls, label, undefined, () => {}, {numeric:true});
        const endpoint = {input, entry:null};
        input.oninput = input.onchange = () => {
            const entry = endpoint.entry;
            if (!entry || input.readOnly || entry.input.value === input.value) return;
            entry.input.value = input.value;
            entry.input.onchange();
        };
        return endpoint;
    });
    const fill = append(fillControls, 'button', 'Fill tiers');
    fill.type = 'button';
    const hint = append(host, 'div', '', 'bld-stats-calculator-hint');
    hint.setAttribute('aria-live', 'polite');
    let stats;
    fill.onclick = () => {
        if (fill.disabled) return;
        try {
            const changes = calculateTiers(stats.get(stat.value), method.value, readValue(multiplier, {min:Number.MIN_VALUE}));
            for (const {input, value} of changes) {
                input.value = String(value);
                input.onchange();
            }
            refresh();
        } catch (error) {
            hint.textContent = error.message;
        }
    };
    selectPath();

    function updateEndpoint(endpoint, entry, editable) {
        endpoint.entry = entry;
        const {input} = endpoint;
        input.value = entry?.input.value ?? '';
        input.min = entry?.field.min ?? '';
        input.max = entry?.field.max ?? '';
        input.step = entry?.field.integer ? '1' : 'any';
        input.placeholder = entry?.input.placeholder || '';
        input.title = entry?.name || '';
        input.readOnly = !entry || !editable;
    }
    function selectPath() {
        stats = statsAlong(paths[pathInput ? Number(pathInput.value) : 0]);
        const current = stat.value;
        while (stat.firstChild) stat.removeChild(stat.firstChild);
        for (const label of stats.keys()) append(stat, 'option', label).value = label;
        stat.value = stats.has(current) ? current : stats.has(ATTACK_DAMAGE) ? ATTACK_DAMAGE : stats.keys().next().value || '';
        refresh();
    }
    function refresh() {
        const between = method.value === 'between', entries = stats.get(stat.value) || [];
        const first = entries[0], last = entries[entries.length - 1];
        updateEndpoint(endpoints[0], first, method.value !== 'last');
        updateEndpoint(endpoints[1], last, method.value !== 'first');
        multiplier.parentNode.hidden = between;
        fill.disabled = entries.length < (between ? 3 : 2);
        if (!entries.length) { hint.textContent = ''; return; }
        if (between && entries.length === 2) { hint.textContent = 'There are no tiers between these endpoints.'; return; }
        const firstTier = first.tier.branch.level, lastTier = last.tier.branch.level;
        hint.textContent = between ? 'Fill evenly between Tier '+firstTier+' and Tier '+lastTier+'.' :
            'Scale from the value in Tier '+(method.value === 'last' ? lastTier : firstTier)+'.';
    }
    return entry => {
        const endpoint = endpoints.find(endpoint => endpoint.entry === entry);
        if (endpoint && endpoint.input.value !== entry.input.value) endpoint.input.value = entry.input.value;
    };
}

function open(panel, family, attackStatButtons) {
    const revision = panel._snapshot.version;
    const title = family.label + ' stats overview';
    const body = panel._modal(title);
    const calculator = append(body, 'fieldset', undefined, 'bld-stats-calculator');
    const table = append(body, 'table', undefined, 'gt-grid-table bld-family-stats');
    table.setAttribute('aria-label', title);
    const header = append(append(table, 'thead'), 'tr');
    append(header, 'th', 'Stat').scope = 'col';
    const soldiers = family.typeID === '3' ? Model.alliedUnits(panel._data('A'), panel._data('catalog'), panel._language) : [];
    const tiers = family.levels.flatMap(group => group.branches).map(branch => {
        const heading = append(header, 'th', 'Tier '+branch.level);
        heading.scope = 'col';
        append(heading, 'small', branch.label);
        return {branch, stats:tierStats(family, branch, soldiers), inputs:new Map()};
    });
    const labels = new Set(tiers.flatMap(tier => Array.from(tier.stats.keys())));
    const rows = append(table, 'tbody'), entries = [];
    let syncEndpoint;
    for (const label of labels) {
        const row = append(rows, 'tr');
        append(row, 'th', label).scope = 'row';
        for (const tier of tiers) {
            const cell = append(row, 'td'), field = tier.stats.get(label);
            if (field?.fullHitDps) { tier.dps = cell; continue; }
            if (!field?.path) { cell.textContent = field?.value ?? '—'; continue; }
            const host = field.stepBy ? append(cell, 'div', undefined, 'bld-attack-stepper') : cell;
            const input = panel._field(host, label, field.value, () => {}, {...field, help:undefined, numeric:!field.options});
            const name = 'Tier '+tier.branch.level+' '+tier.branch.label+' · '+label;
            input.setAttribute('aria-label', name);
            input.title = field.help || '';
            input.placeholder = field.placeholder || '';
            const entry = {input, field, name, initial:input.value, tier};
            const update = () => {
                input.setAttribute('aria-invalid', 'false');
                cell.classList.toggle('edited', input.value !== entry.initial);
                updateDamage(tier);
                syncEndpoint?.(entry);
            };
            input.oninput = input.onchange = update;
            if (field.stepBy) attackStatButtons(host, input, {label:name, min:field.min}, field.stepBy);
            tier.inputs.set(label, entry);
            entries.push(entry);
        }
    }
    function updateDamage(tier) {
        if (!tier.dps) return;
        const damage = tier.inputs.get(ATTACK_DAMAGE), rate = tier.inputs.get(ATTACK_RATE);
        const dps = damage && rate && readValue(damage.input, damage.field) * readValue(rate.input, rate.field);
        tier.dps.textContent = Number.isFinite(dps) ? Number(dps.toFixed(2)) : '—';
        tier.dps.title = 'Damage per hit × attacks per second at full damage';
    }
    tiers.forEach(updateDamage);
    syncEndpoint = setupCalculator(panel, calculator, family, tiers);

    const error = append(panel.$modalActions, 'span', '', 'bld-stats-error');
    error.setAttribute('role', 'alert');
    const close = () => {
        panel.$modal.hidden = true;
        panel.$detail.querySelector('.bld-stats-overview-button')?.focus?.();
    };
    const cancel = append(panel.$modalActions, 'button', 'Cancel');
    const apply = append(panel.$modalActions, 'button', 'Apply to draft', 'gt-primary');
    cancel.type = apply.type = 'button';
    cancel.onclick = close;
    apply.onclick = async () => {
        if (apply.disabled) return;
        error.textContent = '';
        const edits = [];
        for (const {input, initial, field, name, tier} of entries) {
            if (input.value === initial && !input.validity?.badInput) continue;
            const value = readValue(input, field);
            if (value === undefined) {
                error.textContent = 'Enter a valid value for '+name+'.';
                input.setAttribute('aria-invalid', 'true');
                input.focus?.();
                return;
            }
            if (value !== field.value) {
                edits.push({doc:'A', path:tier.branch.path.concat(field.path), value:field.encode ? field.encode(value) : value});
            }
        }
        if (!edits.length) { close(); return; }
        cancel.disabled = apply.disabled = true;
        calculator.disabled = true;
        entries.forEach(({input}) => { input.disabled = true; });
        try {
            await panel._change(() => {
                if (panel._closed || panel._snapshot.version !== revision) {
                    throw Error('The draft changed while this overview was open. Reopen it to see the latest stats.');
                }
                return edits;
            });
            if (!panel._closed) close();
        } catch (failure) {
            cancel.disabled = apply.disabled = false;
            calculator.disabled = false;
            entries.forEach(({input}) => { input.disabled = false; });
            error.textContent = failure.message;
        }
    };
    entries[0]?.input.focus?.();
}

module.exports = {open};
