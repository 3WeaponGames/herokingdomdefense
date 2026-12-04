'use strict';

// Exercise the real Creator panel controls without starting a game or audio.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const { Store } = require('../lib/store');
const AttackRates = require('../panel/attack-rate');
const project = path.resolve(__dirname, '../../..');
const clone = value => JSON.parse(JSON.stringify(value));

class Element {
    constructor(tag) {
        this.tagName = tag; this.children = []; this.style = {}; this.attributes = {};
        this.value = ''; this._text = ''; this.hidden = false; this.disabled = false;
        this.scrollTop = 0; this.className = '';
        this.classList = {
            add: (...names) => { this.className = [...new Set(this.className.split(' ').concat(names))].join(' ').trim(); },
            remove: (...names) => { this.className = this.className.split(' ').filter(name => !names.includes(name)).join(' '); },
            toggle: (name, force) => {
                const has = this.className.split(' ').includes(name), next = force === undefined ? !has : force;
                if (next) this.classList.add(name); else this.classList.remove(name);
                return next;
            }
        };
    }
    get firstChild() { return this.children[0] || null; }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
    set textContent(value) { this._text = String(value); this.children = []; }
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; }
    removeChild(child) { this.children.splice(this.children.indexOf(child), 1); child.parentNode = null; return child; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name]; }
    addEventListener(name, action) { this['on' + name] = action; }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    querySelectorAll(selector) {
        return all(this, element => element !== this && (selector[0] === '.' ? element.className.split(' ').includes(selector.slice(1)) : element.tagName === selector));
    }
}
function all(root, match) {
    const found = [];
    const visit = element => { if (match(element)) found.push(element); element.children.forEach(visit); };
    visit(root); return found;
}
function fields(root, label) {
    return all(root, element => element.tagName === 'label' && element.children[0] && element.children[0].textContent === label)
        .map(element => all(element, child => ['input', 'select', 'textarea'].includes(child.tagName))[0]);
}
function branchPosition(f, typeID, index) {
    const position=f.store.documents.A.data.BuildEnum[typeID].levelList.findIndex(branch=>branch.index===index);
    assert(position>=0,'Building '+typeID+' branch '+index+' must exist.');
    return position;
}
function fixture() {
    const options = arguments[0] && typeof arguments[0] === 'object' ? arguments[0] : {};
    const store = new Store(project), messages = [], previews = [], modules = new Map();
    if (options.validators) store.options.validators = options.validators;
    let previewActions;
    const context = vm.createContext({ document: { createElement: tag => new Element(tag) }, setTimeout, clearTimeout, console });
    const preview = {
        mount(_parent, actions) {
            previewActions = actions;
            return {
                setBuilding(request) { previews.push({ kind: 'building', request }); },
                setUnit(request) { previews.push({ kind: 'unit', request }); },
                destroy() { previews.push({ kind: 'destroy' }); }
            };
        }
    };
    const Editor = {
        Panel: { extend: spec => spec },
        Ipc: {
            sendToMain(message, ...args) {
                const callback = args.pop(), request = args[0]; messages.push({ message, request });
                try {
                    if (message === 'game-data-editor:change') callback(null, store.change(request));
                    else if (message === 'game-data-editor:save' && options.onSave) { options.onSave(store,request); callback(null,store.snapshot()); }
                    else if (message === 'game-data-editor:undo') callback(null, store.undo(request));
                    else if (message === 'game-data-editor:redo') callback(null, store.redo(request));
                    else if (message === 'game-data-editor:load') callback(null, store.snapshot(request));
                    else if (message === 'game-data-editor:validate') { store.checkVersion(request); callback(null, store.snapshot()); }
                    else if (message === 'game-data-editor:asset-index') callback(null, { images: [], animations: [], prefabs: [] });
                    else throw Error('Unexpected panel action: ' + message);
                } catch (error) { callback(error.message); }
            }
        }
    };
    context.Editor = Editor;
    function load(filename) {
        filename = path.resolve(filename);
        if (modules.has(filename)) return modules.get(filename).exports;
        const module = { exports: {} }, local = createRequire(filename); modules.set(filename, module);
        function requireForPanel(name) {
            const resolved = local.resolve(name);
            if (resolved === path.join(project, 'packages/game-data-editor/preview/client.js')) return preview;
            if (options.blocker && resolved === path.join(project, 'packages/game-data-editor/buildings/blocker-client.js')) return options.blocker;
            if (resolved.startsWith(path.join(project, 'packages/game-data-editor/buildings') + path.sep)) return load(resolved);
            return local(name);
        }
        const wrapper = vm.runInContext('(function(require,module,exports,__dirname,__filename){\n' + fs.readFileSync(filename, 'utf8') + '\n})', context, { filename });
        wrapper(requireForPanel, module, module.exports, path.dirname(filename), filename);
        return module.exports;
    }
    const panel = Object.assign({}, load(path.join(project, 'packages/game-data-editor/panel/index.js')).create('buildings'));
    Object.keys(panel.$).forEach(name => { panel['$' + name] = new Element('div'); });
    Object.assign(panel, {
        _kind: 'buildings', _selected: '__all__', _level: 0, _wave: 0, _talentLevel: 0,
        _variant: 'A', _language: 'en', _queue: Promise.resolve(), _closed: false,
        _assets: { images: [], prefabs: [], animations: [] }, _snapshot: store.snapshot()
    });
    // The real preview supplies these read-only metrics asynchronously. Keep
    // this DOM fixture deterministic without launching the renderer or adding
    // metadata IPC calls to tests that inspect draft mutations.
    Object.keys(panel._data('A').SoldierCfg || {}).forEach(id => AttackRates.metrics(panel,{type:'enemy',id,level:0,duration:1}));
    for(const id of ['90001','90002','90003','90004'])for(const level of [1,2,3])AttackRates.metrics(panel,{type:'ally',id,level,duration:1});
    function render(key, level) { panel._selected = key; panel._level = level || 0; panel._render(); }
    return { panel, store, messages, previews, render, previewChange: edits => previewActions.onChange(edits) };
}

test('building catalog includes every configured building and browsing every branch creates no drafts', () => {
    const f = fixture(), before = clone(f.store.draftState());
    const rows = f.panel._rows(), ids = Object.keys(before.A.BuildEnum).filter(id => id !== '0');
    assert(rows.some(row => row.key === '__all__' && row.overview));
    assert.deepEqual([...new Set(rows.filter(row => !row.overview).map(row => row.typeID))].sort(), ids.sort());
    f.render('__all__');
    assert.equal(all(f.panel.$detail, element => element.className.split(' ').includes('bld-card')).length, 11);
    for (const id of ids) {
        const reachable = new Set();
        rows.filter(row => row.typeID === id && row.family).forEach(row => row.branches.forEach(branch => {
            f.render(row.key, branch.position); reachable.add(f.panel._level);
        }));
        assert.deepEqual([...reachable].sort((a,b) => a-b), before.A.BuildEnum[id].levelList.map((_branch, index) => index), 'Every stored branch remains reachable for building '+id);
    }
    assert.deepEqual(f.store.draftState(), before);
    assert.equal(f.store.changes().length, 0);
    assert.equal(f.messages.filter(item => /:(?:change|save)$/.test(item.message)).length, 0);
    assert(f.previews.some(item => item.kind === 'building'));
});

test('typing a tower stat updates the draft and summaries without reloading the editor', async () => {
    let validations = 0;
    const validator = docs => {
        validations++;
        const value = docs.A.data.BuildEnum[2].levelList[0].Data[0];
        return value === 47.5 ? [{doc:'A',path:['BuildEnum','2','levelList',0,'Data',0],severity:'error',message:'Test invalid damage'}] : [];
    };
    const f = fixture({ validators: [validator] });
    f.render('2:1', 0);
    const { panel, store } = f, validationCount = validations;
    const filename = path.join(project, store.documents.A.path);
    const saved = fs.readFileSync(filename);
    const damage = fields(panel.$detail, 'Attack damage')[0], original = Number(damage.value);
    const preview = panel._blockerClient, groundPad = panel._purchaseClient, previewCalls = f.previews.length;
    damage.value = '';
    damage.oninput();
    assert.equal(store.version, panel._snapshot.version);
    assert.equal(f.messages.filter(message => message.message === 'game-data-editor:change').length, 0);
    damage.value = '47';
    damage.oninput();
    await panel._queue;
    assert.equal(store.documents.A.data.BuildEnum[2].levelList[0].Data[0], 47);
    assert.match(panel.$detail.textContent, /47 damage/);
    damage.value = '47.5';
    damage.oninput();
    damage.onchange();
    await panel._queue;
    assert.equal(store.documents.A.data.BuildEnum[2].levelList[0].Data[0], 47.5);
    assert.equal(fields(panel.$detail, 'Attack damage')[0], damage);
    assert.equal(panel._blockerClient, preview);
    assert.equal(panel._purchaseClient, groundPad);
    assert.equal(f.previews.length, previewCalls);
    assert.equal(f.messages.filter(message => message.message === 'game-data-editor:change').length, 2);
    assert.equal(validations, validationCount);
    await panel._review(true);
    assert(validations > validationCount);
    assert.match(panel.$modalBody.textContent, /Test invalid damage/);
    assert(panel.$modalActions.children.find(button => button.textContent === 'Save 1 change(s)').disabled);
    await panel._action('undo');
    assert.equal(store.documents.A.data.BuildEnum[2].levelList[0].Data[0], original);
    await panel._action('redo');
    assert.equal(store.documents.A.data.BuildEnum[2].levelList[0].Data[0], 47.5);
    assert.deepEqual(fs.readFileSync(filename), saved);
});

test('building attack buttons apply each step to the selected draft, including rapid clicks', async () => {
    const f = fixture(), { panel, store } = f;
    const expected = clone(store.documents.A.data.BuildEnum);
    const stats = [['Attack damage', 1], ['Attacks per second', 0.1], ['Attack range', 25]];

    for (const [key, id, branch] of [['1', 1, 4], ['2:4', 2, 5]]) {
        const position = branchPosition(f, id, branch);
        f.render(key, position);
        const data = expected[id].levelList[position].Data;
        const editor = panel._blockerClient;
        stats.forEach(([label, step], index) => {
            const input = fields(panel.$detail, label)[0];
            const stepper = input.parentNode.parentNode;
            assert.equal(stepper.className, 'bld-attack-stepper');
            const [minus, plus] = stepper.children.filter(child => child.tagName === 'button');
            assert.equal(minus.getAttribute('aria-label'), 'Decrease '+label.toLowerCase()+' by '+step);
            assert.equal(plus.getAttribute('aria-label'), 'Increase '+label.toLowerCase()+' by '+step);
            data[index] = Number((data[index] + step).toPrecision(12));
            plus.onclick();
            assert.equal(input.value, String(data[index]));
            plus.onclick();
            minus.onclick();
            assert.equal(input.value, String(data[index]));
        });
        await panel._queue;
        assert.equal(panel._blockerClient, editor);
        assert.deepEqual(store.documents.A.data.BuildEnum, expected);
    }

    const rate = fields(panel.$detail, 'Attacks per second')[0];
    const [decrease, increase] = rate.parentNode.parentNode.children.filter(child => child.tagName === 'button');
    rate.value = '';
    rate.oninput();
    assert(decrease.disabled && increase.disabled);
    rate.value = '0.1';
    rate.oninput();
    rate.onchange();
    assert(decrease.disabled);
    assert.equal(increase.disabled, false);
    decrease.onclick();
    await panel._queue;
    assert.equal(store.documents.A.data.BuildEnum[2].levelList[branchPosition(f, 2, 5)].Data[1], 0.1);
    assert(f.messages.filter(item => item.message === 'game-data-editor:change').every(item => item.request.draftOnly));
    assert(!f.messages.some(item => item.message === 'game-data-editor:save'));
});

test('family stats overview edits several tiers in one draft and previews damage per second', async () => {
    const f = fixture(), {panel, store} = f;
    const baseline = clone(store.documents.A.data.BuildEnum);
    const version = store.version;
    f.render('2:4', branchPosition(f, 2, 4));
    await panel.$detail.querySelector('.bld-stats-overview-button').onclick();
    assert.match(panel.$modalTitle.textContent, /Cannon Tower stats overview/);
    const tiers = all(panel.$modalBody, element => element.scope === 'col').slice(1);
    assert.equal(tiers.length, 4);
    assert(tiers[3].textContent.startsWith('Tier 4'));
    const [firstDamage] = fields(panel.$modalBody, 'Attack damage');
    const [,secondRate] = fields(panel.$modalBody, 'Attacks per second');
    const fourthHp = fields(panel.$modalBody, 'HP')[3];
    const firstPosition = branchPosition(f, 2, 4);
    const secondPosition = branchPosition(f, 2, 5);
    const fourthPosition = branchPosition(f, 2, 11);
    const expected = clone(baseline);

    const damage = expected[2].levelList[firstPosition].Data[0] + 1;
    const increase = firstDamage.parentNode.parentNode.children.find(child => child.getAttribute('aria-label')?.startsWith('Increase'));
    increase.onclick();
    expected[2].levelList[firstPosition].Data[0] = damage;
    secondRate.value = '1.05';
    secondRate.oninput();
    expected[2].levelList[secondPosition].Data[1] = 1.05;
    fourthHp.value = '850';
    expected[2].levelList[fourthPosition].Hp = 850;
    const dps = all(panel.$modalBody, element => element.scope === 'row' && element.textContent === 'Full-hit DPS')[0].parentNode.children;
    assert.equal(dps[1].textContent, String(Number((damage * baseline[2].levelList[firstPosition].Data[1]).toFixed(2))));
    assert.equal(dps[2].textContent, String(Number((baseline[2].levelList[secondPosition].Data[0] * 1.05).toFixed(2))));
    assert.equal(store.version, version);
    assert.equal(f.messages.filter(item => item.message === 'game-data-editor:change').length, 0);

    await panel.$modalActions.children.find(child => child.textContent === 'Apply to draft').onclick();
    assert(panel.$modal.hidden);
    assert.deepEqual(store.documents.A.data.BuildEnum, expected);
    assert.equal(store.version, version + 1);
    const changes = f.messages.filter(item => item.message === 'game-data-editor:change');
    assert.equal(changes.length, 1);
    assert.equal(changes[0].request.edits.length, 3);
    assert(changes[0].request.draftOnly);
    await panel._action('undo');
    assert.deepEqual(store.documents.A.data.BuildEnum, baseline);
});

test('tier calculator edits endpoints above the grid and scales from either end before applying', async () => {
    const f = fixture(), {panel, store} = f;
    const version = store.version;
    f.render('2:4', branchPosition(f, 2, 4));
    await panel.$detail.querySelector('.bld-stats-overview-button').onclick();
    const [method] = fields(panel.$modalBody, 'Calculation');
    const [stat] = fields(panel.$modalBody, 'Stat');
    const [multiplier] = fields(panel.$modalBody, 'Multiplier per tier');
    const [firstValue] = fields(panel.$modalBody, 'First tier value');
    const [lastValue] = fields(panel.$modalBody, 'Last tier value');
    const fill = all(panel.$modalBody, element => element.tagName === 'button' && element.textContent === 'Fill tiers')[0];
    const damage = fields(panel.$modalBody, 'Attack damage');
    const numbers = inputs => inputs.map(input => Number(input.value));

    assert.equal(firstValue.value, damage[0].value);
    assert.equal(lastValue.value, damage[3].value);
    assert.equal(firstValue.readOnly, false);
    assert.equal(lastValue.readOnly, false);
    firstValue.value = '20';
    firstValue.oninput();
    lastValue.value = '80';
    lastValue.oninput();
    assert.equal(damage[0].value, '20');
    assert.equal(damage[3].value, '80');
    assert(multiplier.parentNode.hidden);
    fill.onclick();
    assert.deepEqual(numbers(damage), [20, 40, 60, 80]);

    method.value = 'first';
    method.onchange();
    assert.equal(multiplier.parentNode.hidden, false);
    assert(lastValue.readOnly);
    fill.onclick();
    assert.deepEqual(numbers(damage), [20, 30, 45, 67.5]);
    assert.equal(lastValue.value, '67.5');

    method.value = 'last';
    method.onchange();
    assert(firstValue.readOnly);
    assert.equal(lastValue.readOnly, false);
    lastValue.value = '64';
    lastValue.onchange();
    multiplier.value = '2';
    fill.onclick();
    assert.deepEqual(numbers(damage), [8, 16, 32, 64]);
    assert.equal(firstValue.value, '8');

    stat.value = 'Splash edge damage multiplier';
    stat.onchange();
    method.value = 'first';
    method.onchange();
    const falloff = fields(panel.$modalBody, 'Splash edge damage multiplier');
    falloff[0].value = '0.3';
    const before = numbers(falloff);
    fill.onclick();
    assert.deepEqual(numbers(falloff), before, 'Validation must reject the whole fill before changing any cells.');
    assert.match(panel.$modalBody.textContent, /out of range/);

    const costLabel = 'Build / upgrade cost (silver)';
    const costs = fields(panel.$modalBody, costLabel);
    stat.value = costLabel;
    stat.onchange();
    method.value = 'between';
    method.onchange();
    assert(multiplier.parentNode.hidden);
    assert.equal(firstValue.value, costs[0].value);
    assert.equal(lastValue.value, costs[3].value);
    assert.equal(firstValue.step, '1');
    assert.equal(lastValue.step, '1');
    costs[0].value = '3';
    costs[0].oninput();
    assert.equal(firstValue.value, '3');
    lastValue.value = '';
    lastValue.oninput();
    fill.onclick();
    assert.match(panel.$modalBody.textContent, /Enter valid tier values/);
    lastValue.value = '11';
    lastValue.oninput();
    fill.onclick();
    assert.deepEqual(numbers(costs), [3, 6, 8, 11]);
    assert.equal(store.version, version);
    assert.equal(f.messages.filter(item => item.message === 'game-data-editor:change').length, 0);
    await panel.$modalActions.children.find(child => child.textContent === 'Apply to draft').onclick();
    const cannon = [4, 5, 6, 11].map(branch => store.documents.A.data.BuildEnum[2].levelList[branchPosition(f, 2, branch)]);
    assert.deepEqual(cannon.map(level => level.Data[0]), [8, 16, 32, 64]);
    assert.deepEqual(cannon.map(level => level.BuildCost), [3, 6, 8, 11]);
    assert.equal(store.version, version + 1);
});

test('mill family overview distinguishes same-tier branches, validates edits, and discards on cancel', async () => {
    const f = fixture(), {panel, store} = f;
    const mill = () => store.documents.A.data.BuildEnum[5].levelList;
    const baseline = clone(mill()), version = store.version;
    f.render('5', 0);
    const open = () => panel.$detail.querySelector('.bld-stats-overview-button').onclick();
    const action = text => panel.$modalActions.children.find(child => child.textContent === text).onclick();
    await open();
    const tiers = all(panel.$modalBody, element => element.scope === 'col').slice(1);
    assert.equal(tiers.length, 7);
    assert.equal(tiers.filter(heading => heading.textContent.startsWith('Tier 2')).length, 2);
    const bomb = () => fields(panel.$modalBody, 'Damage per crop hit').find(input => /^Tier 2 Bomb Mill /.test(input.getAttribute('aria-label')));

    const [pathInput] = fields(panel.$modalBody, 'Upgrade path');
    pathInput.value = pathInput.children.find(option => option.textContent.includes('Bomb Mill')).value;
    pathInput.onchange();
    const [stat] = fields(panel.$modalBody, 'Stat');
    stat.value = 'Damage per crop hit';
    stat.onchange();
    const cropDamage = fields(panel.$modalBody, 'Damage per crop hit');
    const bombTier = level => cropDamage.find(input => input.getAttribute('aria-label').startsWith('Tier '+level+' ') && input.getAttribute('aria-label').includes('Bomb Mill'));
    const scarecrowDamage = cropDamage.filter(input => input.getAttribute('aria-label').includes('Scarecrow')).map(input => input.value);
    const [firstValue] = fields(panel.$modalBody, 'First tier value');
    const [lastValue] = fields(panel.$modalBody, 'Last tier value');
    assert.equal(firstValue.value, bombTier(2).value);
    assert.equal(lastValue.value, bombTier(4).value);
    firstValue.value = '80';
    firstValue.oninput();
    lastValue.value = '180';
    lastValue.oninput();
    all(panel.$modalBody, element => element.tagName === 'button' && element.textContent === 'Fill tiers')[0].onclick();
    assert.deepEqual([2, 3, 4].map(level => Number(bombTier(level).value)), [80, 130, 180]);
    assert.deepEqual(cropDamage.filter(input => input.getAttribute('aria-label').includes('Scarecrow')).map(input => input.value), scarecrowDamage);
    await action('Cancel');
    assert.equal(store.version, version);
    assert.deepEqual(mill(), baseline);

    await open();
    bomb().value = '-2';
    await action('Apply to draft');
    assert.equal(bomb().getAttribute('aria-invalid'), 'true');
    assert.equal(store.version, version);

    bomb().value = '83';
    await action('Apply to draft');
    baseline[branchPosition(f, 5, 5)].MillDefense.damage = 83;
    assert.deepEqual(mill(), baseline);
    assert.equal(store.version, version + 1);
    assert(!f.messages.some(item => item.message === 'game-data-editor:save'));
});

test('family stats overview rejects stale edits after another panel changes the draft', async () => {
    const f = fixture(), {panel, store} = f;
    f.render('1', 0);
    await panel.$detail.querySelector('.bld-stats-overview-button').onclick();
    const hp = ['BuildEnum','1','levelList',0,'Hp'];
    fields(panel.$modalBody, 'HP')[0].value = '602';
    store.change({version:store.version, edits:[{doc:'A', path:hp, value:601}]});
    await panel.$modalActions.children.find(child => child.textContent === 'Apply to draft').onclick();
    assert.equal(store.documents.A.data.BuildEnum[1].levelList[0].Hp, 601);
    assert.equal(panel.$modal.hidden, false);
    assert.match(panel.$modalActions.textContent, /Another panel changed/);
});

test('barracks roster controls edit the selected branch only and retain supported unit choices', async () => {
    const f = fixture(), position=branchPosition(f,'3',15); f.render('3:14', position);
    const original = clone(f.store.documents.A.data.BuildEnum['3'].levelList);
    const capacity = fields(f.panel.$detail, 'Soldier capacity')[0];
    const unit = fields(f.panel.$detail, 'Soldier type')[0];
    const respawn = fields(f.panel.$detail, 'Respawn time (seconds)')[0];
    assert(capacity && unit && respawn, 'Named barracks controls must be available.');
    assert.equal(capacity.value, String(original[position].Data[0]));
    assert.equal(unit.value, String(original[position].Data[1]));
    assert.equal(respawn.value, String(original[position].Data[2]));
    assert.deepEqual(unit.children.map(option => Number(option.value)).sort(), [90001, 90002, 90003, 90004]);
    const next = original[position].Data[0] + 3;
    capacity.value = String(next); capacity.onchange(); await f.panel._queue;
    assert.equal(f.store.documents.A.data.BuildEnum['3'].levelList[position].Data[0], next);
    assert.deepEqual(clone(f.messages[0].request.edits), [{ doc: 'A', path: ['BuildEnum', '3', 'levelList', position, 'Data', 0], value: next }]);
    assert.deepEqual(f.store.documents.A.data.BuildEnum['3'].levelList[0], original[0]);
    assert.equal(f.messages.some(item => item.message === 'game-data-editor:save'), false);
});

test('inline barracks unit statistics edit only the assigned allied level and preserve shared and enemy records', async () => {
    const f = fixture();
    for (const version of ['original','data']) {
        delete f.store.documents.overrides[version].unitLevels;
        if (f.store.documents.A[version].GameTools) delete f.store.documents.A[version].GameTools.unitLevels;
    }
    const position=branchPosition(f,'3',12);
    f.panel._snapshot=f.store.snapshot(); f.render('3:11', position);
    const branch = f.store.documents.A.data.BuildEnum['3'].levelList[position], id = String(branch.Data[1]), name='ally:'+id+':level:2';
    const originalBuildingHp = branch.Hp, enemy=clone(f.store.documents.A.data.SoldierCfg[id]), ally=clone(f.store.documents.A.data.AllyCfg[id]), next = ally.Health + 17;
    const summary = all(f.panel.$detail, element => element.tagName === 'summary' && element.textContent.startsWith('Assigned unit ·'))[0];
    assert(summary, 'Assigned unit section must be available.');
    const unitHp = fields(summary.parentNode, 'HP')[0];
    assert(unitHp, 'Assigned unit HP must be editable in the Buildings panel.');
    assert.match(f.panel.$detail.textContent, /shared/i);
    unitHp.value = String(next); unitHp.onchange(); await f.panel._queue;
    assert.equal(f.store.documents.overrides.data.unitLevels[name].Health, next);
    assert.deepEqual(f.store.documents.A.data.AllyCfg[id],ally);
    assert.deepEqual(f.store.documents.A.data.SoldierCfg[id],enemy);
    assert(f.store.changes().every(change=>change.doc==='overrides'&&change.path[0]==='unitLevels'));
    assert.equal(f.store.documents.A.data.BuildEnum['3'].levelList[position].Hp, originalBuildingHp);
    assert.equal(f.messages.some(item => item.message === 'game-data-editor:save'), false);
});

test('changing building level selection does not change game data', () => {
    const f = fixture(); f.render('3:11', branchPosition(f,'3',11));
    const before = clone(f.store.draftState());
    const levelButton = all(f.panel.$detail, element => element.tagName === 'button' && element.getAttribute('data-building-level')==='2')[0];
    assert(levelButton, 'Building levels must be navigable.');
    levelButton.onclick();
    assert.equal(f.panel._level,branchPosition(f,'3',12));
    assert.deepEqual(f.store.draftState(), before);
    assert.equal(f.messages.length, 0);
});

test('Save waits for an asynchronous position edit and uses its latest draft revision', async () => {
    let release,observed;
    const gate=new Promise(resolve=>{release=resolve;}),f=fixture({onSave(store,request){observed={value:store.documents.A.data.BuildEnum[3].levelList[0].SpawnPosition,version:request.version};}});
    f.render('3:11',branchPosition(f,'3',11));
    const before=f.store.version,value={x:80,y:-120};
    const edit=f.panel._change(async()=>{await gate;return[{doc:'A',path:['BuildEnum','3','levelList',0,'SpawnPosition'],value}];},{keepDetail:f.panel._selected+':'+f.panel._level,skipPreview:true});
    const save=f.panel._action('save');await Promise.resolve();assert.equal(observed,undefined,'Save cannot overtake a pending position calculation');release();await edit;await save;
    assert.deepEqual(observed,{value,version:before+1});assert.deepEqual(f.messages.filter(m=>['game-data-editor:change','game-data-editor:save'].includes(m.message)).map(m=>m.message),['game-data-editor:change','game-data-editor:save']);
});

test('Save does not publish an earlier draft after a queued field edit fails', async () => {
    let saves=0;
    const f=fixture({onSave(){saves++;}});
    f.render('3:11',branchPosition(f,'3',11));
    const edit=f.panel._change(()=>{throw Error('Position could not be calculated');});
    const save=f.panel._action('save');
    await assert.rejects(edit,/could not be calculated/);await save;
    assert.equal(saves,0);
    assert.equal(f.panel.$status.textContent,'Position could not be calculated');
    await f.panel._change([{doc:'A',path:['BuildEnum','3','levelList',0,'SpawnPosition'],value:{x:80,y:-120}}]);
    await f.panel._action('save');
    assert.equal(saves,1);
});

test('assigned unit preview forwards only ally timing edits and preserves saved defaults', async () => {
    const f = fixture(), position=branchPosition(f,'3',15); f.render('3:14', position);
    const id = String(f.store.documents.A.data.BuildEnum['3'].levelList[position].Data[1]), key = 'ally:' + id + ':default';
    const defaults = clone(f.store.documents.overrides.data.timingDefaults || {});
    const toggle = all(f.panel.$detail, element => element.tagName === 'button' && element.textContent === 'Assigned unit & attack timing')[0];
    assert(toggle); toggle.onclick();
    const preview = f.previews.at(-1);
    assert.equal(preview.kind, 'unit');
    assert.equal(preview.request.type, 'ally'); assert.equal(preview.request.id, id);
    assert.equal(f.messages.length, 0);
    await f.previewChange([{ doc: 'overrides', path: ['timings', key], value: { attack: .37 } }]);
    assert.equal(f.store.documents.overrides.data.timings[key].attack, .37);
    assert.deepEqual(f.store.documents.overrides.data.timingDefaults || {}, defaults);
    assert.equal(f.messages.some(item => item.message === 'game-data-editor:save'), false);
});

test('committing an unchanged building value emits no draft mutation', () => {
    const f = fixture(); f.render('3:11');
    const capacity = fields(f.panel.$detail, 'Soldier capacity')[0];
    capacity.onchange();
    assert.equal(f.messages.length, 0);
    assert.equal(f.store.changes().length, 0);
});

test('construction cards can be reordered and edited without changing upgrades or unit stats',async()=>{
    const f=fixture(),building=f.store.documents.A.data.BuildEnum['3'];
    building.InitialChoices=[11,14,17];f.panel._snapshot=f.store.snapshot();f.render('3');
    const original=clone(building.levelList),units=clone(f.store.documents.A.data.AllyCfg);
    const choice=fields(f.panel.$detail,'Construction choice 1')[0];assert(choice);
    choice.value='20';choice.onchange();await f.panel._queue;
    assert.deepEqual(clone(f.messages[0].request.edits),[{doc:'A',path:['BuildEnum','3','InitialChoices',0],value:20}]);
    assert.deepEqual(f.store.documents.A.data.BuildEnum['3'].levelList,original);
    assert.deepEqual(f.store.documents.A.data.AllyCfg,units);
    const earlier=all(f.panel.$detail,element=>element.tagName==='button'&&element.textContent==='Move earlier')[0];
    assert(earlier);earlier.onclick();await f.panel._queue;
    assert.deepEqual(f.store.documents.A.data.BuildEnum['3'].InitialChoices,[14,20,17]);
    assert.equal(f.messages.some(item=>item.message==='game-data-editor:save'),false);
});

test('tower targeting edits retain its attack type, unknown properties and every other branch',async()=>{
    const f=fixture(),position=branchPosition(f,'2',4),row=f.store.documents.A.data.BuildEnum['2'].levelList[position];
    row.Tower.customFuture={retain:[7]};row.customFuture={retain:[8]};
    const original=clone(f.store.documents.A.data.BuildEnum['2'].levelList);
    f.panel._snapshot=f.store.snapshot();f.render('2:4',position);
    assert.equal(f.messages.length,0,'Browsing authored tower controls does not create drafts');
    const targeting=fields(f.panel.$detail,'Tower targeting')[0];assert(targeting);
    assert.deepEqual(targeting.children.map(option=>option.value),['nearest','highestHp','lowestHp','farthest']);
    targeting.value='highestHp';targeting.onchange();await f.panel._queue;
    assert.deepEqual(f.store.documents.A.data.BuildEnum['2'].levelList[position].Tower,Object.assign({},original[position].Tower,{targeting:'highestHp'}));
    const next=fields(f.panel.$detail,'Tower targeting')[0];next.value='nearest';next.onchange();await f.panel._queue;
    assert.deepEqual(clone(f.messages.map(message=>message.request.edits)),[
        [{doc:'A',path:['BuildEnum','2','levelList',position,'Tower','targeting'],value:'highestHp'}],
        [{doc:'A',path:['BuildEnum','2','levelList',position,'Tower','targeting'],value:'nearest'}]
    ]);
    assert.deepEqual(f.store.documents.A.data.BuildEnum['2'].levelList,original);
    assert.equal(f.store.documents.A.data.BuildEnum['2'].levelList[position].Tower.attackType,'cannon');
    assert.equal(f.messages.some(item=>item.message==='game-data-editor:save'),false);
});

test('removed Buildings sections and notices stay hidden while every stored property is retained',()=>{
    const f=fixture(),before=f.store.draftState();
    for(const key of ['1','2:4','3:11','4','5','6']){
        f.render(key);
        for(const title of ['Map artwork & footprint','Aiming weapon layer','Identifiers & additional authored properties','Construction timing · shared by all buildings','Shared building category','Branch IDs stay fixed'])assert(!f.panel.$detail.textContent.includes(title),title);
        assert(f.panel.$detail.textContent.includes('Blocker'));
    }
    assert.deepEqual(f.store.draftState(),before);assert.equal(f.messages.length,0);
});

test('each building level displays its incoming price, including terminal levels, and edits only its destination cost',async()=>{
    const f=fixture(),before=f.store.draftState();
    for(const [key,index] of [['1',1],['1',3],['2:4',4],['2:4',5],['2:4',6],['3:11',13],['6',3]]){
        const id=key.split(':')[0],position=branchPosition(f,id,index);
        const expected=before.A.BuildEnum[id].levelList[position].BuildCost;
        f.render(key,position);
        const field=fields(f.panel.$detail,'Build / upgrade cost (silver)')[0];assert(field);assert.equal(Number(field.value),expected);
        assert(!f.panel.$detail.textContent.includes('Add next purchase cost'));
        field.onchange();await f.panel._queue;
    }
    assert.deepEqual(f.store.draftState(),before,'Unchanged prices must not create overrides');assert.equal(f.messages.length,0);
    const position=branchPosition(f,'2',6);f.render('2:4',position);const cost=fields(f.panel.$detail,'Build / upgrade cost (silver)')[0];cost.value='21';cost.onchange();await f.panel._queue;
    const expected=clone(before);expected.A.BuildEnum[2].levelList[position].BuildCost=21;
    assert.deepEqual(f.store.draftState(),expected);assert.equal(f.messages.length,1);assert.equal(f.messages[0].message,'game-data-editor:change');
});

test('wall artwork tiers have three tabs without rewriting legacy progression or branch references',()=>{
    const f=fixture(),before=f.store.draftState();f.render('6');
    const tabs=all(f.panel.$detail,e=>e.getAttribute('role')==='tab');assert.deepEqual(tabs.map(tab=>tab.textContent),['Lvl 1','Lvl 2','Lvl 3']);
    tabs[2].onclick();assert.equal(f.panel._level,branchPosition(f,'6',3));assert(f.panel.$detail.textContent.includes('Level 3 ·'));
    assert.equal(f.previews.at(-1).request.record.levelList[f.panel._level].Skin,'cq-rts-3');assert.equal(fields(f.panel.$detail,'Level 2 variant').length,0);
    assert.deepEqual(f.store.draftState(),before);assert.equal(f.messages.length,0);
});
