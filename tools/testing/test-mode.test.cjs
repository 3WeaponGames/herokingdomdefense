'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../../assets/_script/TestMode.js'), 'utf8');

function emitter() {
  const listeners = new Map();
  return {
    listeners,
    on(type, fn, target) { const list = listeners.get(type) || []; list.push({ fn, target }); listeners.set(type, list); },
    off(type, fn, target) {
      if (!fn) { listeners.delete(type); return; }
      const remaining = (listeners.get(type) || []).filter(item => item.fn !== fn || item.target !== target);
      if (remaining.length) listeners.set(type, remaining); else listeners.delete(type);
    },
    emit(type, event) { (listeners.get(type) || []).slice().forEach(item => item.fn.call(item.target, event)); }
  };
}
function environment(options = {}) {
  const stored = options.storage || new Map(), calls = { reads: 0, writes: 0, bindings: 0 };
  const dom = emitter(), system = emitter(), director = emitter(), game = emitter(), nativeListeners = [];
  let nativeFocused = false, now = 0;
  const scene = { getComponentsInChildren: () => { calls.focusQueries=(calls.focusQueries||0)+1; return nativeFocused ? [{ isFocused: () => true }] : []; } };
  director.getScene = () => scene;
  class Node {
    constructor(name) { this.name = name; this.children = []; this.width = 0; this.height = 0; this.components = []; this.active = true; this.group = 'UI'; }
    setContentSize(width, height) { this.width = width; this.height = height; }
    addChild(node) { node.parent = this; this.children.push(node); }
    addComponent(Type) { const component = new Type(); component.node = this; this.components.push(component); if (Type === Label) this.setContentSize(0, 0); return component; }
  }
  class Label {}
  Label.HorizontalAlign = { CENTER: 1 }; Label.VerticalAlign = { CENTER: 1 }; Label.Overflow = { SHRINK: 2 };
  class Graphics { roundRect() {} fill() {} stroke() {} }
  class Widget { updateAlignment() { this.node.y = this.node.parent.height / 2 - this.top - this.node.height / 2; } }
  Widget.AlignMode = { ALWAYS: 2 };
  const canvas = options.canvas ? { node: new Node('uiRoot') } : null;
  if (canvas) canvas.node.setContentSize(750, 1334);
  const cc = {
    sys: { localStorage: { getItem(key) { calls.reads++; if (options.storageFails) throw new Error('disabled'); return stored.get(key); }, setItem(key, value) { calls.writes++; if (options.storageFails) throw new Error('disabled'); stored.set(key, value); } } },
    director, Director: { EVENT_AFTER_SCENE_LAUNCH: 'scene', EVENT_AFTER_DRAW: 'draw' }, game, systemEvent: system,
    SystemEvent: { EventType: { KEY_DOWN: 'down', KEY_UP: 'up' } },
    EventListener: { KEYBOARD: 6, create: value => value }, eventManager: { addListener: listener => nativeListeners.push(listener) },
    isValid: value => !!value && !value.destroyed, EditBox: class {}, Canvas: { instance: canvas },
    Node, Label, Graphics, Widget, macro: { MAX_ZINDEX: 32767 }, color: function () { return Array.from(arguments); }
  };
  game.EVENT_HIDE = 'hide';
  const document = { activeElement: null };
  const context = {
    cc, exports: {}, performance: { now: () => now }, CC_PREVIEW: !!options.preview, CC_DEBUG: !!options.debug, CC_EDITOR: !!options.editor,
    require(id) {
      if (id === 'UnitTestPanel' && options.panel) return options.panel;
      if (id === 'WaveTestPanel' && options.wave) return options.wave;
      if (id === 'RewardTestPanel' && options.rewards) return options.rewards;
      assert.equal(id, 'LanguageMgr'); return { LanguageMgr: { getInstance: () => ({
      bindLabel(label, key) { calls.bindings++; label.key = key; label.string = 'localized badge'; },
      t(key, values) { assert.equal(key, 'testing.fps'); return '\u00b7 ' + values[0] + ' FPS'; }
    }) } }; }
  };
  if (options.web !== false) {
    context.document = document;
    context.window = { addEventListener: (type, fn) => dom.on(type, fn) };
  }
  vm.runInNewContext(source, context, { filename: 'TestMode.js' });
  return { service: context.exports.TestMode.getInstance(), cc, stored, calls, dom, system, director, game, nativeListeners, document,
    setNativeFocus(value) { nativeFocused = value; },
    draw(milliseconds) { now += milliseconds; director.emit('draw'); } };
}
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }
function press(env, extra = {}) { env.dom.emit('keydown', Object.assign({ key: 'F8', code: 'F8', keyCode: 119 }, extra)); }
function release(env) { env.dom.emit('keyup', { code: 'F8', keyCode: 119 }); }

test('Preview defaults OFF and initializes hotkeys exactly once', () => {
  const env = environment({ preview: true });
  assert.equal(env.service.isAvailable(), true); assert.equal(env.service.isEnabled(), false);
  env.service.init(); env.service.init();
  assert.equal(env.dom.listeners.get('keydown').length, 1); assert.equal(env.calls.reads, 1);
  assert.equal(env.service.shouldBypassAdLimits(), false);
});
test('F8 toggles once per press, ignores repeats and clears its latch on blur', () => {
  const env = environment({ preview: true }); env.service.init();
  press(env); assert.equal(env.service.isEnabled(), true);
  press(env); press(env, { repeat: true }); assert.equal(env.service.isEnabled(), true);
  release(env); press(env); assert.equal(env.service.isEnabled(), false);
  env.dom.emit('blur'); press(env, { repeat: true }); assert.equal(env.service.isEnabled(), false);
  release(env); press(env); assert.equal(env.service.isEnabled(), true);
  assert.equal(env.service.shouldBypassAdLimits(), true);
});
test('Editable HTML/shadow/native focus and modifiers suppress F8', () => {
  const env = environment({ preview: true }); env.service.init();
  for (const target of [{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { isContentEditable: true }]) {
    press(env, { target }); release(env); assert.equal(env.service.isEnabled(), false);
  }
  press(env, { composedPath: () => [{ isContentEditable: true }] }); release(env);
  env.document.activeElement = { tagName: 'INPUT' }; press(env); release(env); env.document.activeElement = null;
  env.setNativeFocus(true); press(env); release(env); env.setNativeFocus(false);
  for (const modifier of ['ctrlKey', 'altKey', 'metaKey', 'shiftKey', 'isComposing']) { press(env, { [modifier]: true }); release(env); }
  assert.equal(env.service.isEnabled(), false);
  press(env); assert.equal(env.service.isEnabled(), true);
});
test('Development preference survives reload, and blocked storage still allows session toggles', () => {
  const stored = new Map(); const first = environment({ debug: true, storage: stored }); first.service.setEnabled(true);
  assert.equal(stored.get('project-cocos.test-mode'), '1');
  const second = environment({ debug: true, storage: stored }); assert.equal(second.service.isEnabled(), true);
  second.service.setEnabled(false); assert.equal(stored.get('project-cocos.test-mode'), '0');
  const blocked = environment({ preview: true, storageFails: true }); assert.equal(blocked.service.isEnabled(), false);
  assert.equal(blocked.service.toggle(), true);
});
test('Release and editor ignore persisted ON and cannot enable or install listeners', () => {
  for (const flags of [{}, { debug: true, preview: true, editor: true }]) {
    const env = environment(Object.assign({ storage: new Map([['project-cocos.test-mode', '1']]) }, flags));
    assert.equal(env.service.isAvailable(), false); assert.equal(env.service.isEnabled(), false);
    assert.equal(env.service.setEnabled(true), false); assert.equal(env.service.toggle(), false);
    assert.equal(env.service.shouldBypassAdLimits(), false);
    assert.equal(env.calls.reads, 0); assert.equal(env.calls.writes, 0); assert.equal(env.dom.listeners.size, 0);
  }
});
test('Native keydown survives GAD clearing all system KEY_UP listeners', () => {
  const env = environment({ debug: true, web: false }); env.service.init();
  env.system.emit('down', { keyCode: 119 }); env.system.emit('down', { keyCode: 119 }); assert.equal(env.service.isEnabled(), true);
  env.system.off('up'); env.nativeListeners[0].onKeyReleased(119);
  env.system.emit('down', { keyCode: 119 }); assert.equal(env.service.isEnabled(), false);
  env.game.emit('hide'); env.system.emit('down', { keyCode: 119 }); assert.equal(env.service.isEnabled(), true);
});
test('Badge is localized, restores label width, stays inside spare top margin, and has no input handlers', () => {
  const env = environment({ preview: true, canvas: true }); env.service.init();
  assert.equal(env.cc.Canvas.instance.node.children.length, 0);
  env.service.setEnabled(true);
  const badge = env.service._badge, text = badge.children[0], label = text.components[0];
  assert.equal(badge.name, 'DevelopmentTestModeBadge'); assert.equal(badge.width, 440); assert.equal(badge.height, 44);
  assert.equal(text.width, 280); assert.equal(text.height, 44); assert.equal(label.key, 'testing.modeBadge');
  assert.equal(badge.y, 642); assert.equal(badge.components.length, 2); assert.equal(badge.on, undefined);
  env.service.setEnabled(false); assert.equal(badge.active, false);
  env.service.setEnabled(true); assert.equal(env.cc.Canvas.instance.node.children.length, 1);
  badge.destroyed = true; env.director.emit('scene'); assert.notEqual(env.service._badge, badge);
  assert.equal(env.calls.bindings, 2);
});

test('startup defers the saved test badge and FPS sampling until the lobby is ready', () => {
  const env = environment({ preview: true, canvas: true, storage: new Map([['project-cocos.test-mode','1']]) });
  env.service.setStartupActive(true);
  env.service.init(); env.director.emit('scene');
  assert(env.service.isEnabled());
  assert.equal(env.cc.Canvas.instance.node.children.length, 0);
  assert.equal(env.director.listeners.has('draw'), false);
  env.service.setStartupActive(false);
  const badge = env.service._badge;
  assert(badge.active); assert.equal(env.director.listeners.get('draw').length, 1);
  env.service.setStartupActive(true);
  assert.equal(badge.active, false); assert.equal(env.director.listeners.has('draw'), false);
  env.service.setStartupActive(false);
  assert.equal(env.service._badge, badge); assert.equal(env.calls.writes, 0);
});

test('FPS samples completed render frames and updates every half second in Browser and native', () => {
  for (const web of [true, false]) {
    const env = environment({ debug: true, web, canvas: true }); env.service.setEnabled(true);
    const label = env.service._fpsLabel, badge = env.service._badge;
    assert.equal(label.string, '\u00b7 -- FPS');
    assert.equal(badge.children[1].name, 'Fps');
    assert(badge.children[0].x + badge.children[0].width / 2 <= badge.children[1].x - badge.children[1].width / 2);
    env.draw(0);
    for (let i = 0; i < 49; i++) env.draw(10);
    assert.equal(label.string, '\u00b7 -- FPS', 'caption must not be rebuilt on every frame');
    env.draw(10); assert.equal(label.string, '\u00b7 100 FPS');
    for (let i = 0; i < 10; i++) env.draw(50);
    assert.equal(label.string, '\u00b7 20 FPS', 'uses render timing instead of game speed or simulation delta');
    assert.equal(env.calls.bindings, 1, 'FPS sampling does not rebind localization or rebuild the badge');
  }
});

test('FPS detaches while disabled or destroyed, resets after suspended rendering, and never adds duplicate listeners', () => {
  const env = environment({ preview: true, canvas: true }); env.service.init();
  assert.equal(env.director.listeners.has('draw'), false);
  env.service.setEnabled(true); env.service._refreshBadge(); env.service.setEnabled(true);
  assert.equal(env.director.listeners.get('draw').length, 1);
  env.draw(0); env.draw(500); assert.equal(env.service._fpsLabel.string, '\u00b7 2 FPS');
  env.draw(30000); env.draw(500); assert.equal(env.service._fpsLabel.string, '\u00b7 2 FPS', 'background gaps are not counted as gameplay lag');
  env.service.setEnabled(false); assert.equal(env.director.listeners.has('draw'), false);
  env.service.setEnabled(true); assert.equal(env.service._fpsLabel.string, '\u00b7 -- FPS');
  const old = env.service._badge; old.destroyed = true; env.draw(10);
  assert.equal(env.director.listeners.has('draw'), false);
  env.director.emit('scene'); assert.notEqual(env.service._badge, old);
  assert.equal(env.director.listeners.get('draw').length, 1);
  assert.equal(env.service._fpsLabel.string, '\u00b7 -- FPS');
});
function gameplay(env) {
  const target = { node: { active: true, activeInHierarchy: true } };
  env.service.setGameplayTarget(target); env.service.setEnabled(true); return target;
}
function down(env, code, extra = {}) { env.dom.emit('keydown', { code, ...extra }); }
function up(env, code) { env.dom.emit('keyup', { code }); }

test('WASD combines directions at normal speed, cancels opposites, and releases individual keys', () => {
  const env = environment({ preview: true }), target = gameplay(env);
  down(env, 'KeyW'); down(env, 'KeyD'); let input = env.service.readGameplayInput(target);
  assert.ok(Math.abs(input.x - Math.SQRT1_2) < 1e-12); assert.ok(Math.abs(input.y - Math.SQRT1_2) < 1e-12);
  down(env, 'KeyA'); input = env.service.readGameplayInput(target); assert.equal(input.x, 0); assert.equal(input.y, 1);
  up(env, 'KeyW'); up(env, 'KeyA'); input = env.service.readGameplayInput(target); assert.equal(input.x, 1); assert.equal(input.y, 0);
  up(env, 'KeyD'); input = env.service.readGameplayInput(target); assert.equal(input.x, 0); assert.equal(input.y, 0);
});

test('R, F, Escape and Space fire once per press, including across pause input resets', () => {
  const env = environment({ preview: true }), target = gameplay(env);
  for (const [code, action] of [['KeyR', 'rally'], ['KeyF', 'follow'], ['Escape', 'pause'], ['Space', 'build']]) {
    down(env, code); assert.equal(env.service.readGameplayInput(target)[action], true);
    env.service.clearGameplayInput(true); down(env, code); assert.equal(env.service.readGameplayInput(target)[action], false);
    up(env, code); down(env, code); assert.equal(env.service.readGameplayInput(target)[action], true); up(env, code);
  }
});

test('Gameplay controls ignore typing, modifiers, inactive battles, test mode OFF and release builds', () => {
  const env = environment({ preview: true }), target = gameplay(env);
  down(env, 'KeyW', { target: { tagName: 'INPUT' } }); assert.equal(env.service.readGameplayInput(target).y, 0); up(env, 'KeyW');
  down(env, 'KeyW', { ctrlKey: true }); assert.equal(env.service.readGameplayInput(target).y, 0); up(env, 'KeyW');
  down(env, 'KeyW'); env.document.activeElement = { tagName: 'INPUT' }; assert.equal(env.service.readGameplayInput(target), null);
  env.document.activeElement = null; assert.equal(env.service.readGameplayInput(target).y, 0); up(env, 'KeyW');
  target.node.activeInHierarchy = false; down(env, 'Space'); target.node.activeInHierarchy = true;
  assert.equal(env.service.readGameplayInput(target).build, false); up(env, 'Space');
  env.service.setEnabled(false); down(env, 'KeyR'); assert.equal(env.service.readGameplayInput(target), null);
  env.service.setEnabled(true); assert.equal(env.service.readGameplayInput(target).rally, false);
  const releaseEnv = environment(); releaseEnv.service.setGameplayTarget(target); releaseEnv.service.setEnabled(true);
  assert.equal(releaseEnv.service.readGameplayInput(target), null);
});

test('Blur, hide, disabling and changing battle targets clear movement and pending actions', () => {
  const env = environment({ preview: true }), target = gameplay(env);
  for (const clear of [() => env.dom.emit('blur'), () => env.game.emit('hide'), () => env.service.setEnabled(false)]) {
    down(env, 'KeyW'); down(env, 'Space'); clear(); env.service.setEnabled(true);
    const input = env.service.readGameplayInput(target); assert.equal(input.y, 0); assert.equal(input.build, false);
  }
  down(env, 'KeyD'); env.service.removeGameplayTarget(target); assert.equal(env.service.readGameplayInput(target), null);
  const next = gameplay(env); assert.equal(env.service.readGameplayInput(next).x, 0);
});

test('Native numeric WASD and action key releases survive GAD clearing system KEY_UP', () => {
  const env = environment({ debug: true, web: false }), target = gameplay(env);
  env.system.emit('down', { keyCode: 87 }); assert.equal(env.service.readGameplayInput(target).y, 1);
  env.system.off('up'); env.nativeListeners[0].onKeyReleased(87); assert.equal(env.service.readGameplayInput(target).y, 0);
  env.system.emit('down', { keyCode: 32 }); assert.equal(env.service.readGameplayInput(target).build, true);
  env.nativeListeners[0].onKeyReleased(32); env.system.emit('down', { keyCode: 32 });
  assert.equal(env.service.readGameplayInput(target).build, true);
});
test('Idle native gameplay avoids subtree focus discovery while active and opposing keys stay suppressed', () => {
  const env=environment({debug:true,web:false}),target=gameplay(env);env.setNativeFocus(true);
  const before=env.calls.focusQueries||0;
  for(let i=0;i<120;i++){const input=env.service.readGameplayInput(target);assert.equal(input.x,0);assert.equal(input.y,0);assert.equal(input.build,false);}
  assert.equal(env.calls.focusQueries||0,before,'Idle reads must not scan scene descendants');
  for(const movement of [{w:true},{w:true,s:true},{a:true,d:true}]){
    env.service._movement=movement;assert.equal(env.service.readGameplayInput(target),null);assert.deepEqual(Object.keys(env.service._movement),[]);
  }
  for(const action of ['rally','follow','pause','build']){
    env.service._actions={[action]:true};assert.equal(env.service.readGameplayInput(target),null);assert.deepEqual(Object.keys(env.service._actions),[]);
  }
  assert.equal(env.calls.focusQueries,before+7);env.setNativeFocus(false);env.service._movement={d:true};assert.equal(env.service.readGameplayInput(target).x,1);
});
test('F7 opens once per press without changing the F8 preference and retires the panel with its battle', () => {
  let toggles = 0, closes = 0, retired = 0;
  const panel = { toggle(target) {
    toggles++;
    if (target._unitTestPanel) target._unitTestPanel.close();
    else target._unitTestPanel = { close() { closes++; target._unitTestPanel = null; } };
    return true;
  } };
  const env = environment({ preview: true, panel });
  const target = { node: { active: true }, ctrGame: { _unitTest: { dispose() { retired++; } } } };
  env.service.init();
  env.service.setGameplayTarget(target);
  down(env, 'F7', { target: { tagName: 'INPUT' } });
  assert.equal(toggles, 0);
  up(env, 'F7');
  down(env, 'F7'); down(env, 'F7', { repeat: true });
  assert.equal(toggles, 1);
  assert.equal(env.service.isEnabled(), false);
  assert.equal(env.calls.writes, 0);
  up(env, 'F7');
  down(env, 'Escape');
  assert.equal(closes, 1);
  up(env, 'Escape');
  down(env, 'F7');
  env.service.removeGameplayTarget(target);
  assert.equal(closes, 2);
  assert.equal(retired, 1);
});
test('Native F7 releases correctly and a release build cannot open the panel', () => {
  let toggles = 0;
  const panel = { toggle() { toggles++; return true; } };
  const target = { node: { active: true } };
  const native = environment({ debug: true, web: false, panel });
  native.service.init(); native.service.setGameplayTarget(target);
  native.system.emit('down', { keyCode: 118 });
  native.system.emit('down', { keyCode: 118 });
  native.nativeListeners[0].onKeyReleased(118);
  native.system.emit('down', { keyCode: 118 });
  assert.equal(toggles, 2);
  const release = environment({ panel });
  release.service.init(); release.service.setGameplayTarget(target);
  release.service._keyDown({ key: 'F7' });
  assert.equal(toggles, 2);
});
test('F6 opens Stage Saves in the lobby and Wave Adjuster in battle without changing Test Mode', () => {
  let waves = 0, rewards = 0, saves = 0, closed = 0;
  const wave = { toggle(target) {
    waves++;
    target._waveTestPanel = { close() { closed++; target._waveTestPanel = null; } };
    return true;
  } };
  const reward = { toggle(mode, _start, _pause, stageSaves) {
    if (mode._rewardTestPanel) { mode._rewardTestPanel.close(); return true; }
    if (stageSaves) saves++;
    else rewards++;
    mode._rewardTestPanel = { stageSaves, close() { closed++; mode._rewardTestPanel = null; } };
    return true;
  } };
  const env = environment({ preview: true, wave, rewards: reward });
  env.service.init();
  down(env, 'F6'); down(env, 'F6', { repeat: true }); up(env, 'F6');
  assert.equal(saves, 1);
  down(env, 'F6'); up(env, 'F6');
  down(env, 'F5'); up(env, 'F5');
  assert.equal(rewards, 0);
  down(env, 'F4'); down(env, 'F4', { repeat: true }); up(env, 'F4');
  assert.equal(rewards, 1);
  assert.equal(waves, 0);
  down(env, 'Escape'); up(env, 'Escape');
  const target = { node: { active: true } };
  env.service.setGameplayTarget(target);
  down(env, 'F6'); down(env, 'F6', { repeat: true }); up(env, 'F6');
  assert.equal(waves, 1);
  env.service.removeGameplayTarget(target);
  assert.equal(closed, 3);
  assert.equal(env.calls.writes, 0);
  const release = environment({ wave, rewards: reward });
  release.service._keyDown({ keyCode: 115 }); release.service._keyDown({ keyCode: 117 });
  assert.equal(rewards, 1);
  assert.equal(saves, 1);
  assert.equal(waves, 1);
});
test('F6 clears one Endless wave per press through the development shortcut', () => {
  let clears = 0;
  const target = {
    node: { active: true }, _endless: true,
    completeEndlessWaveForTest() { clears++; return true; }
  };
  const preview = environment({ preview: true });
  preview.service.init();
  preview.service.setGameplayTarget(target);
  down(preview, 'F6', { target: { tagName: 'INPUT' } }); up(preview, 'F6');
  assert.equal(clears, 0);
  let consumed = 0;
  down(preview, 'F6', { preventDefault() { consumed++; } });
  down(preview, 'F6', { repeat: true }); up(preview, 'F6');
  assert.equal(clears, 1);
  assert.equal(consumed, 1);
  assert.equal(preview.service.isEnabled(), false);

  const native = environment({ debug: true, web: false });
  native.service.init(); native.service.setGameplayTarget(target);
  native.system.emit('down', { keyCode: 117 });
  native.system.emit('down', { keyCode: 117 });
  native.nativeListeners[0].onKeyReleased(117);
  native.system.emit('down', { keyCode: 117 });
  assert.equal(clears, 3);

  const release = environment();
  release.service.setGameplayTarget(target);
  release.service._keyDown({ code: 'F6' });
  assert.equal(clears, 3);
});
test('native F4 uses key code 115 and leaves the Simulator reload key alone', () => {
  let toggles = 0;
  const native = environment({ debug: true, web: false, rewards: { toggle() { toggles++; return true; } } });
  native.service.init();
  native.system.emit('down', { keyCode: 116 });
  assert.equal(toggles, 0);
  native.system.emit('down', { keyCode: 115 });
  native.system.emit('down', { keyCode: 115 });
  assert.equal(toggles, 1);
  native.nativeListeners[0].onKeyReleased(115);
  native.system.emit('down', { keyCode: 115 });
  assert.equal(toggles, 2);
});
test('the native Debug entry points accept the owning Pause and reject the release APK', () => {
  const opened = [];
  const wave = { toggle: (target, fromPause) => { opened.push(['wave', target, fromPause]); return fromPause; } };
  const rewards = { toggle: (_mode, startScreen, fromPause) => { opened.push(['reward', startScreen, fromPause]); return true; } };
  const { service, calls } = environment({ debug: true, web: false, wave, rewards });
  const pause = { node: { active: true } };
  const dialog = { kind: 'pause', node: pause.node, paused: true, isCurrent: () => true };
  const battle = { node: { active: true }, _battleDialog: dialog, _pauseOwners: new Set([dialog]) };
  assert.equal(service.toggleRewardTesting(), true);
  service.setGameplayTarget(battle);
  assert.equal(service.ownsBattlePause(pause), true);
  assert.equal(service.toggleRewardTesting(null, pause), true);
  assert.equal(service.toggleBattleTesting('wave', pause), true);
  assert.equal(service.toggleBattleTesting('wave', { node: {} }), false);
  battle._pauseOwners.add({});
  assert.equal(service.ownsBattlePause(pause), false);
  assert.deepEqual(opened, [['reward', undefined, false], ['reward', null, true], ['wave', battle, true], ['wave', battle, false]]);
  assert.equal(calls.writes, 0);

  const release = environment({ web: false, wave, rewards }).service;
  release.setGameplayTarget(battle);
  assert.equal(release.toggleRewardTesting(null, pause), false);
  assert.equal(release.toggleBattleTesting('wave', pause), false);
  assert.equal(release.toggle(), false);
  assert.equal(opened.length, 4);
});
test('the lobby reward button is available only in the ready lobby with Test Mode enabled', () => {
  let opened = 0;
  const rewards = { toggle() { opened++; return true; } };
  const { service } = environment({ preview: true, rewards });
  assert.equal(service.showLobbyRewardTesting(), false);
  service.setStartupActive(true);
  service.setEnabled(true);
  assert.equal(service.showLobbyRewardTesting(), false);
  assert.equal(service.toggleRewardTesting(), false);
  service.setStartupActive(false);
  assert.equal(service.showLobbyRewardTesting(), true);
  assert.equal(service.toggleRewardTesting(), true);
  assert.equal(opened, 1);
  const battle = { node: { active: true } };
  service.setGameplayTarget(battle);
  assert.equal(service.showLobbyRewardTesting(), false);
  service.removeGameplayTarget(battle);
  assert.equal(service.showLobbyRewardTesting(), true);
  service.setEnabled(false);
  assert.equal(service.showLobbyRewardTesting(), false);
  assert.equal(environment({ rewards }).service.showLobbyRewardTesting(), false);
});
console.log(passed + ' TestMode checks passed; no SDK calls, rewards, or files written.');
