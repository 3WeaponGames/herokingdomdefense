"use strict";

// The form is a renderer attached to the original actor and combat lease.
function begin(owner, game, setting, current) {
  var stage = game && game._stageAssets, options = stage && stage.options;
  var config = options && options.config, parent = owner.node;
  var art = owner.ctrPlayAni ? owner.ctrPlayAni.node : owner.body || owner.spAni && owner.spAni.node;
  if (!config || !cc.isValid(art, true) || art === parent || owner._opposingForm) return null;
  var skills = require("./EnemySkills");
  var unit = skills.form(config.SoldierCfg, config.GameTools, setting.unitId);
  if (!unit) return null;
  var bundle = options.names && options.names.Enemy || require("KinghtFallConfig").KinghtFallBundelName.Enemy;
  var prefab = stage.assets[bundle + "/" + unit.prefab + ":prefab"];
  var source = prefab && prefab.data && prefab.data.getComponentsInChildren(sp.Skeleton).find(function (renderer) {
    return renderer.skeletonData;
  });
  if (!source) return null;

  var node = new cc.Node("Transformed unit"), renderer = node.addComponent(sp.Skeleton);
  node.setPosition(source.node.x, source.node.y);
  node.scaleY = source.node.scaleY;
  node.angle = source.node.angle;
  renderer.skeletonData = source.skeletonData;
  renderer.premultipliedAlpha = source.premultipliedAlpha;
  if (source.defaultSkin) renderer.setSkin(source.defaultSkin);
  var healthMode = skills.polymorphValue(setting, "healthMode");
  var state = {
    parent: parent, node: node, renderer: renderer, art: art, opacity: art.opacity, scaleX: source.node.scaleX,
    temporaryHp: healthMode === "form" ? unit.Health : healthMode === "custom" ? setting.temporaryHp : undefined,
    attackMode: skills.polymorphValue(setting, "attackMode"),
    attackDamage: skills.polymorphValue(setting, "damageMode") === "form" ? unit.AttackDamage : undefined,
    heroMovement: skills.polymorphValue(setting, "heroMovement"),
    attackClock: 0
  };
  owner._opposingForm = state;
  node.setParent(parent);
  if (!current() || owner._opposingForm !== state || node.parent !== parent) {
    clear(owner, state);
    return null;
  }
  state.idle = renderer.findAnimation("idle") ? "idle" : null;
  state.move = renderer.findAnimation("move") ? "move" : state.idle;
  if (!state.idle && !state.move) {
    clear(owner, state);
    return null;
  }
  state.attackClip = renderer.findAnimation("attack") ? "attack" : null;
  art.opacity = 0;
  state.hidden = true;
  return state;
}

function pose(owner, moving) {
  var state = owner._opposingForm;
  if (!state) return;
  var hero = owner.ctrPlayAni, original = hero ? hero.spAniMa : owner.spAni;
  var left = hero ? original && original.node.scaleX < 0 : owner._visualLeft;
  state.node.scaleX = state.scaleX * (left ? -1 : 1);
  if (original) state.renderer.timeScale = original.timeScale;
  if (moving !== undefined) state.moving = moving;
  if (state.attacking) return;
  var clip = state.moving && state.move || state.idle || state.move;
  if (state.clip !== clip) {
    state.clip = clip;
    state.renderer.setAnimation(0, clip, true);
  }
}

function attackPose(owner) {
  var state = owner._opposingForm;
  if (!state || !state.attackClip || state.attacking) return;
  state.clip = state.attackClip;
  var track = state.renderer.setAnimation(0, state.attackClip, false);
  if (track && owner._opposingForm === state && state.renderer.setTrackCompleteListener) {
    state.attacking = true;
    state.renderer.setTrackCompleteListener(track, function () { state.attacking = false; });
  }
}

function updateHpBar(owner) {
  var bar = owner.ctrHp || owner.hpctrl;
  if (!owner._isPooled && cc.isValid(bar, true)) bar.setHp(owner.hp, owner.hpMax);
}

function applyHealth(owner, state) {
  if (!(Number.isFinite(state.temporaryHp) && state.temporaryHp > 0)) return;
  state.originalHp = owner.hp;
  state.originalMax = owner.hpMax;
  owner.hpMax = owner.hp = state.temporaryHp;
  updateHpBar(owner);
}

function attackDamage(owner) {
  var damage = owner._opposingForm && owner._opposingForm.attackDamage;
  return Number.isFinite(damage) && damage >= 0 ? damage : owner.attack;
}

function randomDirection() {
  var angle = Math.random() * Math.PI * 2;
  return cc.v2(Math.cos(angle), Math.sin(angle));
}

function heroDirection(owner, input, dt) {
  var state = owner._opposingForm;
  if (state.heroMovement !== "wander" || !(dt > 0)) return input;
  state.wanderTime = (state.wanderTime || 0) - dt;
  if (state.wanderTime <= 0) {
    state.wanderDirection = randomDirection();
    state.wanderTime = .75;
  }
  return state.wanderDirection;
}

function wanderTroop(owner, game, dt) {
  var state = owner._opposingForm, navigation = require("./KinghtFallNavigation");
  var position = navigation.positionOf(owner.node, game);
  if (!state.wanderOrigin) {
    navigation.reset(owner);
    state.wanderOrigin = position;
  }
  var origin = state.wanderOrigin;
  if (!state.wanderGoal) {
    var direction = randomDirection(), radius = 60;
    var x = direction.x * radius, y = direction.y * radius;
    var goal = cc.v2(origin.x + x, origin.y + y);
    // Turn across the area if the next waypoint is already underfoot.
    state.wanderGoal = cc.Vec2.distance(position, goal) < 20 ? cc.v2(origin.x - x, origin.y - y) : goal;
  }
  var movement = navigation.moveTo(owner, game, state.wanderGoal, dt);
  if (movement.arrived || movement.blocked) state.wanderGoal = null;
  return movement;
}

function attackAlly(owner, game, dt) {
  var state = owner._opposingForm;
  if (!state || owner._hitReactionPlaying) return false;
  pose(owner);
  if (owner._opposingForm !== state || state.attackMode !== "allies") return false;
  var rate = owner.getAttSpeed();
  if (!(rate > 0 && Number.isFinite(rate))) return false;
  state.attackClock = Math.min(1, state.attackClock + dt * rate);
  if (state.attackClock < 1) return false;

  var navigation = require("./KinghtFallNavigation"), awareness = require("./AllyAwareness");
  var data = game.gameData, epoch = game._combatEpoch;
  var origin = navigation.positionOf(owner.node, game);
  var range = owner.getAttackRange ? owner.getAttackRange() : owner.attackRange;
  if (!(range > 0 && Number.isFinite(range))) return false;
  var target, point;
  for (var candidate of [game.ctrPlay].concat(data.getSoldierList())) {
    if (candidate === owner || !awareness.alive(candidate) || !candidate.onAttacked) continue;
    var position = navigation.positionOf(candidate.node, game);
    var distance = cc.Vec2.distance(origin, position);
    if (distance > range || target && distance === range) continue;
    range = distance;
    target = candidate;
    point = position;
  }
  if (!target) return false;
  var targetNode = target.node, targetGeneration = targetNode._combatGeneration;
  state.attackClock = 0;
  owner.setLeft(owner.ctrPlayAni ? point.x - origin.x : point.x < origin.x);
  if (owner._opposingForm !== state || !awareness.alive(target)) return false;
  attackPose(owner);
  if (owner._opposingForm !== state || !awareness.alive(target)) return false;
  var damage = owner.getAttack(target);
  if (Number.isFinite(damage) && damage > 0 && owner._opposingForm === state && game.gameData === data && game._combatEpoch === epoch && target.node === targetNode &&
      targetNode._combatGeneration === targetGeneration && awareness.alive(target)) target.onAttacked(damage, owner);
  return true;
}

function clear(owner, state) {
  if (owner._opposingForm === state) {
    delete owner._opposingForm;
    if (state.wanderOrigin && owner.node === state.parent) require("./KinghtFallNavigation").reset(owner);
    var restoreHealth = owner.node === state.parent && state.originalMax !== undefined;
    var generation = state.parent._combatGeneration;
    if (restoreHealth) {
      var fraction = Math.max(0, Math.min(1, owner.hp / state.temporaryHp));
      owner.hpMax = state.originalMax;
      owner.hp = owner.isDead() || owner._isPooled ? 0 : state.originalHp * fraction;
    }
    if (state.hidden && owner.node === state.parent && cc.isValid(state.art, true) && state.art.opacity === 0) {
      state.art.opacity = state.opacity;
    }
    if (restoreHealth && owner.node === state.parent && state.parent._combatGeneration === generation && !owner._opposingForm) updateHpBar(owner);
  }
  if (cc.isValid(state.node, true)) state.node.destroy();
}

exports.begin = begin;
exports.pose = pose;
exports.attackPose = attackPose;
exports.applyHealth = applyHealth;
exports.attackDamage = attackDamage;
exports.heroDirection = heroDirection;
exports.wanderTroop = wanderTroop;
exports.attackAlly = attackAlly;
exports.clear = clear;
