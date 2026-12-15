var BattleSounds = require("BattleSounds");
var BattleMusic = require("BattleMusic");
var EnemyStageProfiles = require("EnemyStageProfiles");
var UnitCombatPower = require("UnitCombatPower");
var battleHudModule;
var GameplayAdOwner = require("GameplayAdOwner");
var AdLimits = require("RewardedAdLimits");
var AdPlacements = require("AdPlacements").RewardedAdPlacements;
var i;
var cc__extends = __extends;
var cc__decorate = __decorate;
Object.defineProperty(exports, "__esModule", {
  value: true
});
var $z1BasePlatform = require("BasePlatform");
var $z1BaseUI = require("BaseUI");
var $z1Appcfg = require("Appcfg");
var $z1PlatformSetting = require("PlatformSetting");
var $z1AudioMgr = require("AudioMgr");
var $z1SdkMgr = require("SdkMgr");
var $z1UIMgr = require("UIMgr");
var $z1Utils = require("Utils");
var $z1Config = require("Config");
var $z1GameTrackDataEvent = require("GameTrackDataEvent");
var $z1PlayerMgr = require("PlayerMgr");
var $z1UIGuide = require("UIGuide");
var $z1KinghtFallConfig = require("KinghtFallConfig");
var $z1KinghtFallTextConfig = require("KinghtFallTextConfig");
var $z1KinghtFallEnum = require("KinghtFallEnum");
var $z1KinghtFallDataMgr = require("KinghtFallDataMgr");
var $z1KinghtFallPlayerMgr = require("KinghtFallPlayerMgr");
var $z1KinghtFallModle = require("KinghtFallModle");
var $z1KinghtFallGameCtrl = require("KinghtFallGameCtrl");
var $z1KinghtFallGameCtrlData = require("KinghtFallGameCtrlData");
var $z1KinghtFallGameEffect = require("KinghtFallGameEffect");
var $z1KinghtFallGameUICtrl = require("KinghtFallGameUICtrl");
var TestMode = require("TestMode").TestMode;
var cc__decorator = cc._decorator;
var ccp_ccclass = cc__decorator.ccclass;
var ccp_property = cc__decorator.property;
function resolveEnemyPictogram(settings, id) {
  var number = Number(id);
  // Only the three original boss records share the transforming boss prefab.
  // Independent monster records use their own default appearance and role.
  var form = number >= 90010 && number <= 90012 ? number - 90009 : 'default';
  var key = 'enemy:' + id + ':' + form;
  var typeId = settings && settings.unitTypeAssignments && settings.unitTypeAssignments[key];
  return settings && settings.unitTypes && settings.unitTypes[typeId] || null;
}
function tintUpcomingEnemyIndicator(node, rank) {
  var tint = cc.color(rank === "boss" ? "#c12a2a" : rank === "elite" ? "#ff852e" : "#ffd34d");
  node.color = tint;
  node.getChildByName("ndArr").color = tint;
  node.getChildByName("wg_zd_drsl").color = tint;
}
// Keep the complete enemy indicator clear of HUD controls and earlier indicators.
// Candidate edges are bounded and deterministic; this is UI placement, not movement.
function placeEnemyIndicator(target, footprint, bounds, obstacles, gap) {
  var clamp = function (value, min, max) { return Math.max(min, Math.min(max, value)); };
  var x = clamp(target.x, bounds.minX, bounds.maxX), y = clamp(target.y, bounds.minY, bounds.maxY);
  var forbidden = obstacles.map(function (rect) { var spacing=rect.indicator?gap:Math.max(12,gap);return {
    minX: rect.minX - spacing - footprint.maxX, maxX: rect.maxX + spacing - footprint.minX,
    minY: rect.minY - spacing - footprint.maxY, maxY: rect.maxY + spacing - footprint.minY
  }; });
  var xs = [x, bounds.minX, bounds.maxX], ys = [y, bounds.minY, bounds.maxY];
  forbidden.forEach(function (rect) {
    [rect.minX, rect.maxX].forEach(function (value) { if (value >= bounds.minX && value <= bounds.maxX) xs.push(value); });
    [rect.minY, rect.maxY].forEach(function (value) { if (value >= bounds.minY && value <= bounds.maxY) ys.push(value); });
  });
  var best = { x: x, y: y }, bestOverlap = Infinity, bestDistance = Infinity;
  xs.forEach(function (px) { ys.forEach(function (py) {
    var overlap = 0;
    forbidden.forEach(function (rect) {
      if (px > rect.minX + 0.001 && px < rect.maxX - 0.001 && py > rect.minY + 0.001 && py < rect.maxY - 0.001) {
        overlap += Math.min(px - rect.minX, rect.maxX - px) * Math.min(py - rect.minY, rect.maxY - py);
      }
    });
    var distance = (px - target.x) * (px - target.x) + (py - target.y) * (py - target.y);
    if (overlap < bestOverlap || overlap === bestOverlap && distance < bestDistance) {
      best = { x: px, y: py }; bestOverlap = overlap; bestDistance = distance;
    }
  }); });
  return best;
}
function enemyIndicatorSpriteRect(node) {
  var sprite = node.getComponent(cc.Sprite), frame = sprite && sprite.spriteFrame;
  if (!sprite || sprite.trim !== false || !frame || !frame.getRect || !frame.getOriginalSize || !frame.getOffset) return null;
  var rect = frame.getRect(), original = frame.getOriginalSize(), offset = frame.getOffset();
  if (!original.width || !original.height) return null;
  var sx = node.width / original.width, sy = node.height / original.height;
  return {
    x: -node.width * node.anchorX + (original.width / 2 + offset.x - rect.width / 2) * sx,
    y: -node.height * node.anchorY + (original.height / 2 + offset.y - rect.height / 2) * sy,
    width: rect.width * sx, height: rect.height * sy
  };
}
function enemyIndicatorBounds(node, ui, ignored, compact) {
  var rect = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  var painted = compact && enemyIndicatorSpriteRect(node);
  var caption = compact && node.getChildByName("labName"), count = compact && node.getChildByName("labNum");
  function include(point) {
    rect.minX = Math.min(rect.minX, point.x); rect.maxX = Math.max(rect.maxX, point.x);
    rect.minY = Math.min(rect.minY, point.y); rect.maxY = Math.max(rect.maxY, point.y);
  }
  function visit(current) {
    if (!current || current === ignored || current === caption || current === count) return;
    var visual = current === node && painted;
    var left = visual ? visual.x : -current.anchorX * current.width;
    var bottom = visual ? visual.y : -current.anchorY * current.height;
    var right = left + (visual ? visual.width : current.width), top = bottom + (visual ? visual.height : current.height);
    [[left, bottom], [right, bottom], [left, top], [right, top]].forEach(function (point) {
      include(ui.convertToNodeSpaceAR(current.convertToWorldSpaceAR(cc.v2(point[0], point[1]))));
    });
    current.children.forEach(function (child) { if (child.active) visit(child); });
  }
  visit(node);
  return rect;
}
function enemyIndicatorFootprint(node, ui, compact) {
  var arrow = node.getChildByName("ndArr");
  var origin = ui.convertToNodeSpaceAR(node.convertToWorldSpaceAR(cc.v2(0, 0)));
  var footprint = enemyIndicatorBounds(node, ui, arrow, compact);
  if (arrow && !compact) {
    // Reserve every arrow rotation, including when the arrow was hidden last frame.
    var center = ui.convertToNodeSpaceAR(arrow.convertToWorldSpaceAR(cc.v2(0, 0)));
    var ax = ui.convertToNodeSpaceAR(arrow.convertToWorldSpaceAR(cc.v2(1, 0)));
    var ay = ui.convertToNodeSpaceAR(arrow.convertToWorldSpaceAR(cc.v2(0, 1)));
    var sx = Math.hypot(ax.x - center.x, ax.y - center.y), sy = Math.hypot(ay.x - center.x, ay.y - center.y);
    var left = -arrow.width * arrow.anchorX, bottom = -arrow.height * arrow.anchorY, width = arrow.width, height = arrow.height;
    var painted = enemyIndicatorSpriteRect(arrow);
    if (painted) { left = painted.x; bottom = painted.y; width = painted.width; height = painted.height; }
    // The arrow texture has large transparent corners. Reserve its painted extent.
    var radius = Math.hypot(Math.max(Math.abs(left), Math.abs(left + width)) * sx, Math.max(Math.abs(bottom), Math.abs(bottom + height)) * sy);
    footprint.minX = Math.min(footprint.minX, center.x - radius); footprint.maxX = Math.max(footprint.maxX, center.x + radius);
    footprint.minY = Math.min(footprint.minY, center.y - radius); footprint.maxY = Math.max(footprint.maxY, center.y + radius);
  }
  footprint.minX -= origin.x; footprint.maxX -= origin.x; footprint.minY -= origin.y; footprint.maxY -= origin.y;
  return footprint;
}
function reserveEnemyIndicator(target, footprint, obstacles, viewport, gap, edge) {
  var bounds = { minX: -246, maxX: 246, minY: -442, maxY: 442 };
  if (viewport) bounds = { minX: viewport.minX - footprint.minX + 16, maxX: viewport.maxX - footprint.maxX - 16,
    minY: viewport.minY - footprint.minY + 16, maxY: viewport.maxY - footprint.maxY - 16 };
  if (edge === "left") bounds.maxX = bounds.minX;
  if (edge === "right") bounds.minX = bounds.maxX;
  var position = placeEnemyIndicator(target, footprint, bounds, obstacles, gap);
  obstacles.push({ indicator: true, minX: position.x + footprint.minX, maxX: position.x + footprint.maxX,
    minY: position.y + footprint.minY, maxY: position.y + footprint.maxY });
  return position;
}
function positionEnemyIndicator(node, target, x, y) {
  node.setPosition(x, y);
  var arrow = node.getChildByName("ndArr");
  if (arrow) {
    var dx = target.x - x, dy = target.y - y;
    arrow.active = dx * dx + dy * dy > 0.001;
    if (arrow.active) arrow.angle = 180 * Math.atan2(dy, dx) / Math.PI - 90;
  }
}
function upcomingSpawnUnits(entries) {
  var totals = new Map();
  entries.forEach(function (entry) {
    var id = Number(entry && entry.id), count = Number(entry && entry.num);
    if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(count) || count <= 0) return;
    var unit = totals.get(id);
    if (unit) unit.num += count;
    else totals.set(id, { id: id, num: count });
  });
  return Array.from(totals.values());
}
function upcomingIndicatorGroups(markers, spawnGroups, powerFor) {
  var remaining = new Map(markers.map(function (marker) { return [String(marker.spawnId), marker]; }));
  var groups = [];
  function addGroup(key, members) {
    var portraitCount = 0, unitIds = new Set();
    members.forEach(function (marker, order) {
      marker.groupOrder = order;
      portraitCount += marker.units.length;
      marker.units.forEach(function (unit) { unitIds.add(unit.id); });
      if (members.length === 1 && marker.units.length === 1) return;
      marker.power = powerFor(marker.unit.id);
      for (var i = 1; i < marker.units.length; i++) {
        var unit = marker.units[i], power = powerFor(unit.id);
        if (power > marker.power) {
          marker.unit = unit;
          marker.power = power;
        }
      }
    });
    if (members.length > 1) members.sort(function (a, b) { return b.power - a.power || a.groupOrder - b.groupOrder; });
    groups.push({ key: key, members: members, portraitCount: portraitCount, unitIds: Array.from(unitIds) });
  }
  (Array.isArray(spawnGroups) ? spawnGroups : []).forEach(function (ids, index) {
    if (!Array.isArray(ids)) return;
    var members = [];
    ids.forEach(function (id) {
      var key = String(id), marker = remaining.get(key);
      if (marker) {
        members.push(marker);
        remaining.delete(key);
      }
    });
    if (members.length) addGroup("group:" + index, members);
  });
  remaining.forEach(function (marker, id) { addGroup("spawn:" + id, [marker]); });
  return groups;
}
function scaleUpcomingPortrait(record, scale) {
  var previous = record._upcomingScale || 1;
  if (scale === previous) return;
  var node = record.ndItem;
  var authored = record._upcomingBaseScale || (record._upcomingBaseScale = { x: node.scaleX, y: node.scaleY });
  node.scaleX = authored.x * scale;
  node.scaleY = authored.y * scale;
  record._upcomingScale = scale;
}
var def_KinghtFallUIGame = function (t) {
  function _ctor() {
    var e = null !== t && t.apply(this, arguments) || this;
    e.ndCtrGame = null;
    e.ctrEffect = null;
    e.ctrUI = null;
    e.ndEnemyIcon = null;
    e.ndCoin = null;
    e.ndBuildCoin = null;
    e.ndLevelInfo = null;
    e.btnStartFight = null;
    e.btnAddCoin = null;
    e.btnAgg = null;
    e.btnFollow = null;
    e.btnSuspend = null;
    e.btnRevive = null;
    e.btnReviveBreak = null;
    e.btnBuildInfo = null;
    e.ndTask = null;
    e.btnTest = null;
    e.speed = 1;
    e.ctrGame = null;
    e.levelId = 1;
    e.canStart = true;
    e.canBreak = true;
    e.spIdx = 0;
    e.isPauset = true;
    e.enemyIconInfo = {};
    return e;
  }
  var n;
  cc__extends(_ctor, t);
  n = _ctor;
  _ctor.prototype.init = function (levelId, freshEntry, restartSetup, waveTest) {
    this.levelId = levelId;
    this._freshEntry = freshEntry || null;
    this._endless = !!freshEntry && freshEntry.mode === "endless";
    this._endlessRun = null;
    this._restartPending = false;
    this._restartSetup = restartSetup ? JSON.parse(JSON.stringify(restartSetup)) : null;
    this._restartWaveTest = waveTest || null;
  };
  _ctor.prototype.onLoad = function () {
    n.instance = this;
    if (this.btnAgg) require("FollowButtonArtwork").install(this.btnAgg);
    if (this.btnFollow) require("FollowButtonArtwork").install(this.btnFollow);
    this.ndEnemyIcon.active = false;
    this.ndBuildCoin.active = false;
    this.btnStartFight.active = false;
    this.btnAgg.active = false;
    if (this.btnFollow) this.btnFollow.active = false;
    this.btnBuildInfo.active = true;
    this.ndTask.getChildByName("ndAni").active = false;
    if (this.ctrUI && this.ctrUI.node && cc.view) require("BattleHud").install(this);
  };
  _ctor.prototype.start = function () {
    var t = this;
    var entry = this._freshEntry, levelId = this.levelId, started = false;
    var data = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance();
    var config = data.getLevelCfgById(levelId);
    if (!config) {
      if (entry) $z1UIMgr.UIMgr.getInstance().cancelOpenTransition(entry.transition);
      this._freshEntry = null;
      this.closeUI();
      return;
    }
    TestMode.getInstance().setGameplayTarget(this);
    this.playPlanningMusic();
    this.btnAgg.getChildByName("ndTag1").active = true;
    this.btnAgg.getChildByName("ndTag2").active = false;
    var game = this.ndCtrGame.getComponent($z1KinghtFallGameCtrl.default);
    var stageAssets=this._stageAssets=require("StageAssetWarmup").create(this,data.data,config);
    stageAssets.run().then(function (prefab) {
      if (started || t.isclose || t._freshEntry !== entry) return;
      started = true;
      function prepareMap() {
        game._stageAssets=stageAssets;
        if (entry) {
          t.ctrGame = game;
          game.initData(levelId, t._endless);
          t.initBtnEvent();
          t.initEvent();
        } else {
          t.ctrGame=game;game.initData(levelId);
          t.initBtnEvent();t.initEvent();
          if(t._restartSetup&&t._restartSetup.treasureAddTime)game.gameData.treasureAddTime=JSON.parse(JSON.stringify(t._restartSetup.treasureAddTime));
          t._restartSetup=null;t.initView();
        }
        // Align the map parent before physics captures the bodies' world positions.
        var widget = t.ndCtrGame.getComponent(cc.Widget);
        if (widget) widget.updateAlignment();
        var map = cc.instantiate(prefab);
        map.setParent(t.ndCtrGame);
        game.initMap(map);
        t.ctrEffect.initData(game.ndUI);
        game.gameData.upMap();
        game.onLateUpdate(0);
        if (t._battleHud) require("BattleHud").mountTaskSpeaker(t);
        t.initBtnView();
        t.ctrUI.ndGuide.setParent(game.ndUI);
        if (!entry && game.loadGame()) {
          if (t._restartWaveTest) game.gameData.setWaveTest(t._restartWaveTest);
          t.onRestart(false);
        }
        t._restartWaveTest = null;
        game.gameData.initCom();
        if (BattleSounds.start) BattleSounds.start(game);
        if (entry) t.initView();
      }
      if (t._endless) {
        var endless = require("EndlessWaves"), survival = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance();
        var rewardAsset = stageAssets.assets["gad_configs/GameJsonCfg:json"];
        var settings = rewardAsset && rewardAsset.json.wallDefenseRewards;
        function eligible() {
          var user = survival.getUserData(), reserved = user.data.wallDefenseAdmission;
          return !t.isclose && t._freshEntry === entry && endless.unlocked(config, user) &&
            (!entry.admissionId || reserved && reserved.id === entry.admissionId && !reserved.used);
        }
        var admission = null;
        if (!settings) throw Error("Missing Endless reward settings");
        try {
          if (eligible() && survival.retryRewardRecovery() && eligible()) {
            prepareMap();
            admission = survival.admitWallDefense(entry.cost, eligible);
          }
        } catch (error) { console.error('Could not start Endless', error && (error.stack || error.message) || String(error)); }
        if (t.isclose) return;
        t._freshEntry = null;
        if (!admission) {
          $z1UIMgr.UIMgr.getInstance().cancelOpenTransition(entry.transition);
          t.closeUI();
          return;
        }
        var receipt = survival.getUserData().data.wallDefenseReceipt;
        t._endlessRun = game.gameData.endlessRun = new endless.Run(levelId, admission, receipt ? receipt.sequence : 0, settings);
        $z1AudioMgr.AudioMgr.getInstance().playEffectFree($z1KinghtFallConfig.KinghtFallAudioId.set_of, undefined, undefined, { game: game });
      } else if (entry) {
        var player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance();
        var checkpoint = player.getGameData(), admitted = false;
        try {
          // initData credits the first wave's silver achievement. Stage that
          // credit, the stamina cost and a resumable checkpoint in one journal.
          if (checkpoint.readyForNewBattle()) admitted = player.purchase([
            { id: $z1KinghtFallEnum.KinghtFallEnumGoodsCfg.stamina, num: entry.cost }
          ], function () {
            player.getUserData().setStage(levelId);
            prepareMap();
            return checkpoint.setCheckpoint(game.getCheckpoint());
          }, function () {
            return !t.isclose && t._freshEntry === entry && !checkpoint.hasSave(levelId) && levelId <= player.getUserData().getMaxStage();
          });
        } catch (error) { console.error('Could not start battle', error && (error.stack || error.message) || String(error)); }
        t._freshEntry = null;
        if (!admitted) {
          $z1UIMgr.UIMgr.getInstance().cancelOpenTransition(entry.transition);
          t.closeUI();
          return;
        }
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.guide3);
        $z1AudioMgr.AudioMgr.getInstance().playEffectFree($z1KinghtFallConfig.KinghtFallAudioId.set_of, undefined, undefined, { game: t.ctrGame });
      } else prepareMap();
      stageAssets.reveal();
      t.sendEvent($z1Appcfg.BaseEventName.ShowTransition, false, function () {
        if (t.isclose) return;
        if (stageAssets.finishReveal) stageAssets.finishReveal();
        t.isPauset = false;
        if (t.ctrGame.setAudioPaused) t.ctrGame.setAudioPaused(false);
        t.startGuide();
      });
    }).catch(function(error){
      if(t.isclose)return;
      console.error("Could not prepare battle stage", error && error.stack || error);
      stageAssets.dispose();
      require("ResourceMgr").ResourceMgr.getInstance().showRuntimeRecovery(error,function(){if(!t.isclose)t.start();},function(){t.closeUI();});
    });
  };
  _ctor.prototype.playPlanningMusic = function () {
    var config = this.ctrGame && this.ctrGame.gameData && this.ctrGame.gameData.levelCfg ||
      $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getLevelCfgById(this.levelId);
    var audio = $z1KinghtFallConfig.KinghtFallAudioId;
    var id = audio[BattleMusic.planning(config)];
    $z1AudioMgr.AudioMgr.getInstance().playMusic(id, $z1KinghtFallConfig.KinghtFallParameter.BGMusic);
  };
  _ctor.prototype.playBattleMusic = function (boss) {
    var data = this.ctrGame && this.ctrGame.gameData;
    if (!data) return;
    var config = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().data;
    var id = $z1KinghtFallConfig.KinghtFallAudioId[BattleMusic.battle(data, config, !!boss)];
    $z1AudioMgr.AudioMgr.getInstance().playMusic(id, $z1KinghtFallConfig.KinghtFallParameter.BGMusic);
  };
  _ctor.prototype.initBtnEvent = function () {
    var t = this;
    this.ctrUI.setMoveFunc(this.moveFun.bind(this));
    this.btnStartFight.on(cc.Node.EventType.TOUCH_END, function () {
      t._pressStartBattle();
    });
    this.btnAddCoin.on(cc.Node.EventType.TOUCH_END, function () {
      var game = t.ctrGame;
      if (!t.btnAddCoin.activeInHierarchy || game.gameStatus !== $z1KinghtFallModle.KinghtFallGameStage.Prepare ||
          !AdLimits.remaining(game.gameData.businessAdd, "battle.silver.supply", game.gameData)) return;
      var offer = GameplayAdOwner.begin(game, t), showCoins = false;
      if (!offer) return;
      $z1SdkMgr.SdkMgr.getInstance().playVideo($z1SdkMgr.AdType.AdFreeTime, function () {
        offer.finish(function (current) {
        if (!showCoins || !current()) return;
        var e = cc.v2(t.ndCoin.position.x + t.ndCoin.children[0].x, t.ndCoin.position.y + t.ndCoin.children[0].y);
        var n = t.btnAddCoin.convertToWorldSpaceAR(cc.v2(0, 0));
        var i = t.ctrUI.node.convertToNodeSpaceAR(n);
        var a = function () {
          var n = cc.instantiate(t.ndCoin.children[0]);
          n.active = true;
          n.scale = .5;
          n.setParent(t.ctrUI.node);
          var a = cc.v2();
          cc.Vec2.random(a, 40);
          cc.tween(n).set({ position: cc.v3(i.x, i.y, 0) }).by(.2, { position: cc.v3(a.x, a.y, 0) }).to(1, { position: cc.v3(e.x, e.y, 0), scale: 1 }).call(function () { n.destroy(); }).start();
        };
        for (var o = 0; o < 10; o++) { if (!current()) return; a(); }
        }, function () {
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.button_coin);
        if (!offer.isCurrent()) return;
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.pay_button_coin_Y, $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getUserData().getMaxStage());
        if (!offer.isCurrent()) return;
        if (!game.grantAdSilver("battle.silver.supply")) return;
        if (!offer.isCurrent()) return;
        t.initView();
        if (offer.isCurrent()) t.refreshSilverAd();
        showCoins = offer.isCurrent();
        });
      }, function () {
        offer.cancel();
      }, "battle.silver.supply");
    });
    this.btnAgg.on(cc.Node.EventType.TOUCH_END, this.rallyCommand, this);
    if (this.btnFollow) this.btnFollow.on(cc.Node.EventType.TOUCH_END, this.followCommand, this);
    this.btnSuspend.on(cc.Node.EventType.TOUCH_END, this.openPause, this);
    this.btnReviveBreak.on(cc.Node.EventType.TOUCH_END, function () {
      t.btnReviveBreak.active = false;
      t.btnRevive.active = false;
    });
    this.btnBuildInfo.on(cc.Node.EventType.TOUCH_END, function () {
      t.sendEvent($z1KinghtFallConfig.KinghtFallEventName.PlayVideoSucc, false);
      t.openUI($z1KinghtFallConfig.KinghtFallUIID.UIBuildAtlas);
    });
    var collect = this._battleHud && this._battleHud.collectButton;
    (collect || this.ndTask).on(collect ? "click" : cc.Node.EventType.TOUCH_END, function () {
      if (collect && (!collect.activeInHierarchy || t.ctrGame.gameStatus !== $z1KinghtFallModle.KinghtFallGameStage.Prepare)) return;
      t.sendEvent($z1KinghtFallConfig.KinghtFallEventName.PlayVideoSucc, false);
      t.getTask();
    });
    require("RewardedAdCaption").show(this.btnRevive, "ui.ad.reward.revive", undefined, { hide: ["wg_zy_sp", "labName"] });
    this.btnRevive.on(cc.Node.EventType.TOUCH_END, function () {
      var game = t.ctrGame, hero = game.ctrPlay, offer = GameplayAdOwner.begin(game, t);
      if (!offer) return;
      $z1SdkMgr.SdkMgr.getInstance().playVideo($z1SdkMgr.AdType.AdFreeTime, function () {
        offer.finish(function () {}, function () {
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.hero_revive);
        if (!offer.isCurrent()) return;
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.pay_hero_revive_Y, $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getUserData().getMaxStage());
        if (!offer.isCurrent()) return;
        t.onReviveShow(0);
        if (offer.isCurrent()) hero.onReborn();
        });
      }, function () {
        offer.cancel();
      }, "battle.hero.revive");
    });
    this.btnTest.active = false;
    this.btnTest.getComponentInChildren(cc.Label).string = require("LanguageMgr").LanguageMgr.getInstance().t("format.multiplier", [1]);
    this.btnTest.on(cc.Node.EventType.TOUCH_END, function () {
      if (t.canBreak) {
        var e = [1, 1.5, 2];
        t.spIdx++;
        t.spIdx >= e.length && (t.spIdx = 0);
        t.setChangeSpeed(e[t.spIdx]);
        t.btnTest.getComponentInChildren(cc.Label).string = require("LanguageMgr").LanguageMgr.getInstance().t("format.multiplier", [e[t.spIdx]]);
      }
    });
  };
  _ctor.prototype._refreshArmyButtons = function () {
    this.btnAgg.getChildByName("labNum").getComponent(cc.Label).string = this.T($z1KinghtFallTextConfig.KinghtFallTextConfig.Game04);
    this.btnAgg.getChildByName("ndTag1").active = true;
    this.btnAgg.getChildByName("ndTag2").active = false;
    if (!this.btnFollow) return;
    this.btnFollow.active = this.btnAgg.active;
    this.btnFollow.getChildByName("labNum").getComponent(cc.Label).string = this.T($z1KinghtFallTextConfig.KinghtFallTextConfig.Game05);
    var active = !!this.ctrGame && this.ctrGame.isAgg;
    this.btnFollow.getChildByName("ndTag1").active = !active;
    this.btnFollow.getChildByName("ndTag2").active = active;
  };
  _ctor.prototype.rallyCommand = function () {
    this.sendEvent($z1KinghtFallConfig.KinghtFallEventName.PlayVideoSucc, false);
    $z1AudioMgr.AudioMgr.getInstance().playEffectFree($z1KinghtFallConfig.KinghtFallAudioId.set_of, undefined, undefined, { game: this.ctrGame });
    this.ctrGame.rallyCommand();
    this._refreshArmyButtons();
  };
  _ctor.prototype.followCommand = function () {
    this.sendEvent($z1KinghtFallConfig.KinghtFallEventName.PlayVideoSucc, false);
    this.ctrGame.followCommand();
    this._refreshArmyButtons();
  };
  _ctor.prototype.beginBattleDialog = function (kind) {
    if (this._enemyGuide) require("EnemyGuide").close(this, kind === "end");
    var ui = this, game = this.ctrGame, data = game.gameData, epoch = game._combatEpoch, round = data.round;
    if (this._battleDialog && this._battleDialog.kind === kind && this._battleDialog.isCurrent()) return null;
    this.cancelBattleDialog();
    var dialog = this._battleDialog = { kind: kind, paused: false };
    dialog.isCurrent = function () {
      return ui._battleDialog === dialog && !ui.isclose && cc.isValid(ui, true) && ui.ctrGame === game &&
        game.gameData === data && game._combatEpoch === epoch && data.round === round;
    };
    return dialog;
  };
  _ctor.prototype.finishBattleDialog = function (dialog) {
    if (!dialog || this._battleDialog !== dialog) return;
    this._battleDialog = null;
    if (dialog.paused) {
      if (!this.isclose && cc.isValid(this, true)) this.onPauseGame(false, dialog);
      else if (this._pauseOwners) this._pauseOwners.delete(dialog);
    }
  };
  _ctor.prototype.cancelBattleDialog = function () {
    if (this._waveTestPanel) this._waveTestPanel.close();
    var dialog = this._battleDialog;
    if (!dialog) return;
    try { this.finishBattleDialog(dialog); }
    finally {
      try { if (dialog.request) dialog.request.cancel(); }
      finally { if (dialog.node && cc.isValid(dialog.node, true)) $z1UIMgr.UIMgr.getInstance().closeUI(dialog.node); }
    }
  };
  _ctor.prototype.openBattleDialog = function (dialog, id, onOpened, first, second, third, fourth, fifth) {
    var ui = this;
    var endlessResult = this._endlessRun && id === $z1KinghtFallConfig.KinghtFallUIID.UIEndlessResult;
    dialog.request = $z1UIMgr.UIMgr.getInstance().openUIWithOwner(id, this.uid, {
      parent: this,
      recoveryCancelAllowed: dialog.kind === 'pause' || !!endlessResult,
      isCurrent: dialog.isCurrent,
      onCancel: function () {
        if (endlessResult && dialog.isCurrent()) ui.closeUI();
        else ui.finishBattleDialog(dialog);
      },
      onOpened: function (node) { dialog.node = node; if (onOpened) onOpened(node); }
    }, first, second, third, fourth, fifth);
  };
  _ctor.prototype.openPause = function () {
    if (!this.canBreak) return;
    var self = this, dialog = this.beginBattleDialog('pause');
    if (!dialog) return;
    dialog.paused = true;
    this.onPauseGame(true, dialog);
    this.openBattleDialog(dialog, $z1KinghtFallConfig.KinghtFallUIID.UISuspend, null, function (mode) {
      return self.restartPausedBattle(dialog, mode);
    }, function () {
      if (!dialog.isCurrent()) return false;
      if (self._endless) return self.onGameOver(false, undefined, "quit");
      if (self.ctrGame.saveGame() === false) return false;
      self.closeUI();
    }, function () { self.finishBattleDialog(dialog); }, null, {
      mode: self._endless ? "endless" : "campaign", canRestartWave: function () { return self.isWaveInProgress(); }, stageTitle: function () {
        var title = self.ndLevelInfo && self.ndLevelInfo.getChildByName("labName");
        var stageName = title ? title.getComponent(cc.Label).string : self.T(self.ctrGame.gameData.levelCfg.Name);
        return self._endless ? self.T("lobby.endless") + " · " + stageName : stageName;
      }
    });
  };
  _ctor.prototype.isWaveInProgress = function () {
    return !!this.ctrGame && (this.ctrGame.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.Fight ||
      this.ctrGame.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.Transition);
  };
  _ctor.prototype.completeEndlessWaveForTest = function () {
    if (!this._endless || !TestMode.getInstance().isAvailable() ||
        def_KinghtFallUIGame.instance !== this || this.isclose || this.isPauset || !this.canBreak ||
        this._battleDialog || this._enemyGuide || this._unitTestPanel || this._restartPending) return false;
    var game = this.ctrGame, data = game && game.gameData, run = this._endlessRun;
    if (!cc.isValid(game, true) || game._restartRetired || game._battleSettlement ||
        !data || !data.endless || !run || data.endlessRun !== run || run.result || data._roundCompleted) return false;
    if (game.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.Prepare) {
      if (!this.canStart || !this.btnStartFight || !this.btnStartFight.activeInHierarchy) return false;
      var epoch = game._combatEpoch, round = data.round;
      this.startRoundGame();
      if (this.isclose || this.ctrGame !== game || game.gameData !== data || game._combatEpoch !== epoch || data.round !== round) return false;
    }
    if (!this.isWaveInProgress()) return false;
    data.completeWaveForTest();
    return true;
  };
  _ctor.prototype.ownsPausedWaveTest = function (dialog) {
    return !this._endless && TestMode.getInstance().isAvailable() && dialog && dialog === this._battleDialog &&
      dialog.kind === "wave-test" && dialog.isCurrent() && dialog.paused &&
      this._pauseOwners && this._pauseOwners.has(dialog) && this.canBreak && !this._restartPending;
  };
  _ctor.prototype.finishPausedTestVictory = function (dialog, finish) {
    // The result dialog replaces F6 while the battle is still paused.
    dialog.paused = false;
    try { finish(); }
    finally {
      if (this._battleDialog === dialog) dialog.paused = true;
      else this._pauseOwners.delete(dialog);
    }
  };
  _ctor.prototype.preparePausedTestClear = function (dialog, saveToProgress) {
    var player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance();
    var testProgress = require("RewardTestProgress");
    if (saveToProgress === false) testProgress.start(player);
    else if (testProgress.active()) throw Error("Use F4 to return to saved progress before saving a clear.");
    return player.getGameData().readyForNewBattle() && dialog.isCurrent();
  };
  _ctor.prototype.completePausedWaveForTest = function (dialog, saveToProgress) {
    if (!this.ownsPausedWaveTest(dialog) || !this.isWaveInProgress()) return false;
    var game = this.ctrGame, data = game.gameData;
    if (game._restartRetired || game._battleSettlement || data._roundCompleted) return false;
    if (!this.preparePausedTestClear(dialog, saveToProgress)) return false;

    if (data.round === data.levelCfg.WaveCfg.length) {
      this.finishPausedTestVictory(dialog, function () { data.completeWaveForTest(); });
    } else {
      data.completeWaveForTest();
    }
    // Let the normal update retry any save that delayed the transition.
    if (this._battleDialog === dialog) this._waveTestPanel.close();
    return true;
  };
  _ctor.prototype.clearPausedStageForTest = function (dialog, stars, saveToProgress) {
    if (!this.ownsPausedWaveTest(dialog)) return false;
    var game = this.ctrGame, data = game.gameData;
    var phases = $z1KinghtFallModle.KinghtFallGameStage;
    if (game._restartRetired || game._battleSettlement ||
        game.gameStatus !== phases.Prepare && !this.isWaveInProgress()) return false;
    var mask = require("StageStarsCore").maskForStars(data.levelCfg, stars);
    if (mask === null) throw Error("This stage cannot award that number of stars.");
    if (!this.preparePausedTestClear(dialog, saveToProgress)) return false;
    var ui = this;
    this.finishPausedTestVictory(dialog, function () { ui.onGameOver(true, mask); });
    return this._battleDialog !== dialog;
  };
  _ctor.prototype.restartPausedBattle = function (dialog, mode, waveTest) {
    if (!dialog || !dialog.isCurrent() || this._restartPending) return false;
    mode = mode || "stage";
    if (mode !== "stage" && mode !== "wave" || mode === "wave" && !this.isWaveInProgress()) return false;
    var player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance();
    var manager = $z1UIMgr.UIMgr.getInstance(), ids = $z1KinghtFallConfig.KinghtFallUIID;
    var game = this.ctrGame, stage = game.gameData.levelCfg.Level;
    var entry = null, setup = null, test = null;
    if (this._endless) {
      var run = this._endlessRun;
      if (mode !== "stage" || !run || run.result || !player.retryRewardRecovery()) return false;
      var reserved = player.getUserData().data.wallDefenseAdmission;
      if (!reserved || reserved.id !== run.admissionId || reserved.used) return false;
      entry = { mode: "endless", cost: reserved.cost, admissionId: reserved.id };
    } else {
      var record = player.getGameData();
      test = mode === "wave" ? (waveTest === undefined ? game.gameData._waveTest : waveTest) : null;
      if (!record.readyForNewBattle() || !dialog.isCurrent()) return false;
      if (dialog.kind === "end") {
        // The result paid out the wave rewards and closed this admission.
        // Use fresh entry so the new charge and checkpoint are saved together.
        var settlement = game._battleSettlement;
        if (mode !== "stage" || !settlement || settlement.isWin || settlement.stage !== stage ||
            !record.completeSettlement(settlement) || record.hasSave(stage)) return false;
        var cost = parseInt($z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getParamsCfgById($z1KinghtFallEnum.KinghtFallEnumParameterCfg.StaminaCost), 10);
        if (!Number.isSafeInteger(cost) || cost < 0) return false;
        if (player.getUserData().getPowerNum() < cost) {
          manager.openUIWithOwner(ids.UIAddStrength, this.uid, { parent: this, isCurrent: dialog.isCurrent });
          return false;
        }
        entry = { cost: cost };
      } else {
        var snapshot = game.getRestartCheckpoint(mode);
        // Save the replacement checkpoint before tearing down this battle.
        if (!snapshot || record.setCheckpoint(snapshot) === false) return false;
        setup = snapshot.restartSetup;
      }
    }
    this._restartPending = true;
    game._restartRetired = true;
    game._combatEpoch++;
    game.gameStatus = $z1KinghtFallModle.KinghtFallGameStage.End;
    this.canStart = this.canBreak = false;
    dialog.paused = false; // Closing the old dialog must never resume this run.
    this._stopTestMovement();
    var generation = manager._campaignRestartGeneration = (manager._campaignRestartGeneration || 0) + 1;
    // Recreate the entire game prefab. Typed barracks, actors, queues, timers,
    // projectiles and callbacks belong to the discarded controller, not the new run.
    this.cache = false;
    var previousNode = this.node;
    if (manager.uichace && manager.uichace.get(this.uid) === this) manager.uichace.delete(this.uid);
    manager.closeUI(previousNode);
    function reopen() {
      if (manager._campaignRestartGeneration !== generation) return;
      // Node destruction is deferred. The old controller clears global visual
      // overrides in onDestroy, so wait until teardown really finishes before
      // a cached replacement prefab starts requesting its appearances.
      if (cc.isValid(previousNode)) { cc.director.once(cc.Director.EVENT_AFTER_DRAW, reopen); return; }
      var args = [$z1KinghtFallConfig.KinghtFallUIID.UIGame, $z1KinghtFallConfig.KinghtFallUIID.UIHome, {
        isCurrent: function () { return manager._campaignRestartGeneration === generation; },
        onCancel: function () {
          if (!entry || manager._campaignRestartGeneration !== generation) return;
          var home = manager.getUIById($z1KinghtFallConfig.KinghtFallUIID.UIHome);
          if (home && home.node) home.node.active = true;
        },
        onOpened: function () {
          // The old game's onClose reveals Home. Match regular campaign entry
          // once the replacement opens so its HUD cannot show through the map.
          var home = manager.getUIById($z1KinghtFallConfig.KinghtFallUIID.UIHome);
          if (home && home.node) home.node.active = false;
        }
      }, stage, entry, setup];
      if (test) args.push(test);
      manager.openUIWithOwner.apply(manager, args);
    }
    cc.director.once(cc.Director.EVENT_AFTER_DRAW, reopen);
    return true;
  };
  _ctor.prototype.onClose = function () {
    GameplayAdOwner.cancel(this);
    if (this._endless && this._freshEntry) {
      $z1UIMgr.UIMgr.getInstance().cancelOpenTransition(this._freshEntry.transition);
      this._freshEntry = null;
    }
    if (!this._restartPending && this._endlessRun && !this._endlessRun.result) this.finishEndless("quit");
    if(this._stageAssets){if(this._stageAssets.retire)this._stageAssets.retire();else this._stageAssets.dispose();this._stageAssets=null;}
    if (this.ctrGame) $z1AudioMgr.AudioMgr.getInstance().stopOwnedEffects(this.ctrGame);
    if (this.ctrGame && BattleSounds.dispose) BattleSounds.dispose(this.ctrGame);
    if (this.ctrGame && this.ctrGame._unitVoices) require("UnitVoices").dispose(this.ctrGame);
    $z1AudioMgr.AudioMgr.getInstance().setChannelGain($z1KinghtFallConfig.KinghtFallParameter.BGMusic, 1);
    if (this._enemyGuide) require("EnemyGuide").close(this, true);
    if (this._battleHud) require("BattleHud").dispose(this);
    this.cancelBattleDialog();
    this._stopTestMovement();
    TestMode.getInstance().removeGameplayTarget(this);
    // Restart replaces the battle directly; revealing Home starts lobby music
    // and exposes its HUD during the deferred teardown.
    if (!this._restartPending) {
      var home=$z1UIMgr.UIMgr.getInstance().getUIById($z1KinghtFallConfig.KinghtFallUIID.UIHome);
      if(home&&home.node)home.node.active=true;
    }
  };
  _ctor.prototype.onDestroy = function () {
    GameplayAdOwner.cancel(this);
    if(this._stageAssets){if(this._stageAssets.retire)this._stageAssets.retire();else this._stageAssets.dispose();this._stageAssets=null;}
    if (this._enemyGuide) require("EnemyGuide").close(this, true);
    if (this._battleHud) require("BattleHud").dispose(this);
    if (this.btnAgg) require("FollowButtonArtwork").dispose(this.btnAgg);
    if (this.btnFollow) require("FollowButtonArtwork").dispose(this.btnFollow);
    try {
      // Scene destruction can bypass onClose. A deliberate restart keeps its admission.
      if (!this._restartPending && this._endlessRun && !this._endlessRun.result) this.finishEndless("quit");
    } finally {
      try { this.cancelBattleDialog(); }
      finally { t.prototype.onDestroy.call(this); }
    }
  };
  _ctor.prototype.onEnable = function () {
    if (this.ctrGame) TestMode.getInstance().setGameplayTarget(this);
    require("LanguageMgr").LanguageMgr.getInstance().onChange(this._refreshStartBattleCaption, this);
  };
  _ctor.prototype.onDisable = function () {
    GameplayAdOwner.cancel(this);
    if (this._enemyGuide) require("EnemyGuide").close(this);
    this._stopTestMovement();
    TestMode.getInstance().removeGameplayTarget(this);
    require("LanguageMgr").LanguageMgr.getInstance().offChange(this._refreshStartBattleCaption, this);
  };
  _ctor.prototype.onRestart = function (t) {
    if (this._endless) return false;
    if (!$z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getGameData().readyForNewBattle()) return false;
    GameplayAdOwner.cancel(this);
    if (this._enemyGuide) require("EnemyGuide").close(this, true);
    this.cancelBattleDialog();
    this.btnBuildInfo.active = true;
    this.canBreak = true;
    this.onPauseGame(false);
    this.ctrGame.onRestart(t);
    if (BattleSounds.start) BattleSounds.start(this.ctrGame);
    this.ctrUI.setRevive(0);
    this.initView();
    this.initBtnView();
    this.btnAgg.active = false;
    if (this.btnFollow) this.btnFollow.active = false;
    this.btnAgg.getChildByName("ndTag1").active = true;
    this.btnAgg.getChildByName("ndTag2").active = false;
    var e = this.ctrGame.gameData.getBulidList();
    for (var n = 0; n < e.length; n++) {
      var i = e[n];
      if (i.buildCfg.enumValue == $z1KinghtFallEnum.KinghtFallEnumBuildEnum.Barracks && i.getLevel() >= 1) {
        this.btnAgg.active = true;
        this._refreshArmyButtons();
        break;
      }
    }
    this.ctrGame.gameData.setLight(false);
    this.ctrUI.ndLight.active = false;
    this.ctrGame.setMapBrightness(255);
  };
  _ctor.prototype.initEvent = function () {
    var t = this;
    this.addEvent($z1Appcfg.BaseEventName.CloseUI, this.onCloseUI);
    this.addEvent($z1KinghtFallConfig.KinghtFallEventName.NewbieGuide, this.startGuide);
    this.addEvent($z1KinghtFallConfig.KinghtFallEventName.GamePause, this.onPauseGame);
    this.addEvent($z1KinghtFallConfig.KinghtFallEventName.RoundEnd, this.endRoundGame);
    this.addEvent($z1KinghtFallConfig.KinghtFallEventName.GameOver, this.onGameOver);
    this.addEvent($z1KinghtFallConfig.KinghtFallEventName.GameRestart, this.onRestart);
    this.addEvent($z1KinghtFallConfig.KinghtFallEventName.ReviveShow, this.onReviveShow);
    this.addEvent($z1KinghtFallConfig.KinghtFallEventName.BuildingLevelUp, function () {
      t.ctrGame.gameData.upMap();
      t.initBtnView();
      if (t.ctrGame.gameData.baseBuild.getLevel() >= 1) {
        n.instance.ctrUI.setGuide(null);
        t.scheduleOnce(function () {
          $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.guide6);
          t.startGuide();
        }, 1);
      }
    });
  };
  _ctor.prototype.setChangeSpeed = function (t) {
    this.speed = t;
    this.ctrGame.onChangeSpeed();
  };
  _ctor.prototype.initBtnView = function () {
    var guide = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getGuideData();
    this.btnStartFight.active = this.ctrGame.gameData.baseBuild.getLevel() >= 1 && !require("TutorialFlow").openingHouse(this, guide);
    this._refreshStartBattleHand();
    this.btnAddCoin.active = this.ctrGame.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.Prepare && this.ctrGame.gameData.baseBuild.getLevel() >= 1;
    this.refreshSilverAd();
    var next = this.ctrGame.gameData.getWaveAt(this.ctrGame.gameData.round + 1);
    if (next) {
      this.btnStartFight.getChildByName("labNum").getComponent(cc.Label).string = "+" + next.StartSliver;
    } else {
      this.btnStartFight.children[1].x = 0;
      this.btnStartFight.children[2].active = false;
      this.btnStartFight.children[3].active = false;
    }
    this._refreshStartBattleCaption();
    var i = this.ctrGame.gameData.getBulidList();
    this.btnAgg.active = false;
    if (this.btnFollow) this.btnFollow.active = false;
    for (var n = 0; n < i.length; n++) {
      var a;
      if ((a = i[n]).buildCfg.enumValue == $z1KinghtFallEnum.KinghtFallEnumBuildEnum.Barracks && a.getLevel() >= 1) {
        this.btnAgg.active = true;
        this._refreshArmyButtons();
        break;
      }
    }
  };
  _ctor.prototype.refreshSilverAd = function () {
    var data = this.ctrGame.gameData, placement = "battle.silver.supply", button = this.btnAddCoin;
    require("RewardedAdCaption").show(button, "ui.ad.reward.silver", [AdPlacements[placement].rewardAmount], {
      height: 44, y: button.height * (.5 - button.anchorY) + 5, hide: ["lay1"]
    });
    AdLimits.show(button, placement, AdLimits.remaining(data.businessAdd, placement, data), false, data);
  };
  _ctor.prototype._refreshStartBattleHand = function () {
    var hand = this.btnStartFight.getChildByName("ndHead");
    if (!hand) return;
    var data = this.ctrGame.gameData;
    var guideTargetsButton = this._tutorialOpen && this._tutorialOpen.target === this.btnStartFight;
    hand.active = data.levelCfg.Level === 1 && data.round <= 3 && !guideTargetsButton &&
      !data.getBulidList().some(function (building) {
        var cost = building.getSell();
        return cost != -1 && cost <= data.coin;
      });
  };
  _ctor.prototype._refreshStartBattleCaption = function () {
    if (!this.ctrGame || !this.btnStartFight) return;
    var language = require("LanguageMgr").LanguageMgr.getInstance();
    var english = language.getCurrentLanguage() === "en";
    var button = this.btnStartFight, children = button.children;
    var fitter = button.getComponent("PaddedTextBackground");
    var next = this.ctrGame.gameData.getWaveAt(this.ctrGame.gameData.round + 1);
    if (fitter) fitter.enabled = !english;
    children[1].active = !english;
    children[2].active = children[3].active = !english && !!next;
    if (english) {
      button.setContentSize(294, 111);
      children[0].setPosition(0, 0);
      if (!this._completionReward) {
        var node = new cc.Node("completionReward");
        node.parent = button;
        node.setAnchorPoint(.5, .5);
        node.scale = .5;
        var label = node.addComponent(cc.Label);
        label.fontSize = 52;
        label.lineHeight = 60;
        label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        label.verticalAlign = cc.Label.VerticalAlign.CENTER;
        label.overflow = cc.Label.Overflow.RESIZE_HEIGHT;
        label.enableWrapText = true;
        node.width = 720;
        var outline = node.addComponent(cc.LabelOutline);
        outline.color = cc.Color.BLACK;
        outline.width = 3;
        this._completionReward = label;
      }
      this._completionReward.node.y = -button.height / 2 - 28;
      this._completionReward.node.active = !!next;
      if (next) this._completionReward.string = language.t("format.battle.waveCompletionSilver", [next.StartSliver]);
    } else {
      if (this._completionReward) this._completionReward.node.active = false;
      if (fitter) fitter.invalidate();
    }
  };
  _ctor.prototype.onPauseGame = function (t, owner) {
    var e = this;
    if (!this._pauseOwners) this._pauseOwners = new Set();
    if (owner) {
      if (t) this._pauseOwners.add(owner);
      else this._pauseOwners.delete(owner);
    } else this._legacyGamePause = !!t;
    t = !!this._legacyGamePause || this._pauseOwners.size > 0;
    if (t) { TestMode.getInstance().clearGameplayInput(true); this._stopTestMovement(); }
    this.isPauset = t;
    if (this.ctrGame.setAudioPaused) this.ctrGame.setAudioPaused(t);
    this.scheduleOnce(function () {
      if (e.isPauset !== t) return;
      if (t) {
        e.ctrGame.onPauseGame();
        e.sendEvent($z1KinghtFallConfig.KinghtFallEventName.PlayVideoSucc, false);
      } else {
        e.ctrGame.onResumeGame();
      }
    });
  };
  _ctor.prototype.finishEndless = function (reason) {
    var player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance();
    var treasures = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getTreasureCfg();
    this._endlessRun.finish(reason, player, treasures);
  };
  _ctor.prototype.onGameOver = function (t, testChallengeMask, endReason) {
    var e = this, dialog = this.beginBattleDialog('end');
    if (!dialog) return;
    if (BattleSounds.dispose) BattleSounds.dispose(this.ctrGame);
    if (this.ctrGame._unitVoices) require("UnitVoices").dispose(this.ctrGame);
    this.ctrGame.gameStatus = $z1KinghtFallModle.KinghtFallGameStage.End;
    this.ctrGame.moveFun(null);
    this.ctrGame.onPauseGame();
    this.canBreak = false;
    this.ctrUI.setRevive(0);
    if (this._endlessRun) {
      dialog.paused = true;
      this.onPauseGame(true, dialog);
      this.finishEndless(endReason || "defeat");
    }
    this.scheduleOnce(function () {
      if (!dialog.isCurrent()) return;
      if (e._endlessRun) {
        var run = e._endlessRun, player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance();
        e.openBattleDialog(dialog, $z1KinghtFallConfig.KinghtFallUIID.UIEndlessResult, null, endReason === "quit", {
          getResult: function () { return run.getResult(player); },
          exit: function () { if (dialog.isCurrent()) e.closeUI(); }
        });
      } else if (t) {
        e.openBattleDialog(dialog, $z1KinghtFallConfig.KinghtFallUIID.UIGameEnd, null, t, testChallengeMask);
      } else {
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.fail_X_Y, e.ctrGame.gameData.levelCfg.Level + "_" + e.ctrGame.gameData.round);
        e.openBattleDialog(dialog, $z1KinghtFallConfig.KinghtFallUIID.UIGameBack, null, function (accepted) {
          if (!dialog.isCurrent() || dialog.decided) return;
          dialog.decided = true;
          var n = accepted && e.ctrGame.grantAdSilver("battle.retry");
          if (n) {
            $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.game_revive);
            $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.pay_game_revive_Y, $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getUserData().getMaxStage());
            $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getMissionData().addAchNum($z1KinghtFallEnum.KinghtFallEnumAchiEnum.GetSliver, n);
            e.onRestart(false);
          } else {
            e.openBattleDialog(dialog, $z1KinghtFallConfig.KinghtFallUIID.UIGameEnd, null, t);
          }
        }, function () {
          return dialog.isCurrent() && !dialog.decided ? AdLimits.remaining(e.ctrGame.gameData.businessAdd, "battle.retry") : 0;
        });
      }
    }, 1);
    return true;
  };
  _ctor.prototype.onReviveShow = function (t) {
    this.ctrGame.gameStatus != $z1KinghtFallModle.KinghtFallGameStage.End && this.ctrUI.setRevive(t);
  };
  _ctor.prototype.moveFun = function (t) {
    this.ctrGame.gameStatus != $z1KinghtFallModle.KinghtFallGameStage.End && this.ctrGame.moveFun(t);
  };
  _ctor.prototype._pressStartBattle = function () {
    if (this.isclose || !this.canStart || this.ctrGame.gameStatus !== $z1KinghtFallModle.KinghtFallGameStage.Prepare) return;
    var guide = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getGuideData();
    if (require("TutorialFlow").openingHouse(this, guide)) return;
    this.sendEvent($z1KinghtFallConfig.KinghtFallEventName.PlayVideoSucc, false);
    $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.guide8);
    this.startRoundGame();
    if (guide.getGuideTips(2)) return;
    for (var id in this.enemyIconInfo) {
      if (!Object.prototype.hasOwnProperty.call(this.enemyIconInfo, id)) continue;
      var enemy = this.enemyIconInfo[id];
      if (enemy.tagNode && enemy.ndItem && enemy.ndItem.active) { this.ctrUI.setGuide(enemy.tagNode); break; }
    }
  };
  _ctor.prototype.startRoundGame = function () {
    if (this._waveTestPanel) this._waveTestPanel.close();
    if (this._unitTestPanel) this._unitTestPanel.close();
    if (this.ctrGame._unitTest) this.ctrGame._unitTest.dispose();
    if (this.ctrGame.captureWaveStart) this.ctrGame.captureWaveStart();
    if (BattleSounds.wave) BattleSounds.wave(this.ctrGame, "start");
    var t = this, game = this.ctrGame, data = game.gameData;
    var generation = this._resourceGeneration, epoch = game._combatEpoch, round = data.round;
    var phases = $z1KinghtFallModle.KinghtFallGameStage;
    function ownsDusk() {
      // Wave completion can start its own transition before this tween ends.
      return !t.isclose && t.canBreak && cc.isValid(t, true) && t._resourceGeneration === generation &&
        t.ctrGame === game && cc.isValid(game, true) && game.gameData === data &&
        game._combatEpoch === epoch && data.round === round && game.gameStatus === phases.Transition;
    }
    if (this._enemyGuide) require("EnemyGuide").close(this);
    var nightStrength = $z1KinghtFallConfig.KinghtFallParameter.BattleNightStrength;
    this.btnBuildInfo.active = false;
    this.btnStartFight.active = false;
    this.btnAddCoin.active = false;
    this.ctrUI.ndLight.active = true;
    game.gameStatus = phases.Transition;
    // Planning portraits belong to the preview, never to the spawn queue that
    // continues draining during combat. Hide them before the transition starts.
    this._expandedUpcomingGroup = null;
    Object.keys(this.enemyIconInfo).forEach(function (key) {
      var record = t.enemyIconInfo[key]; record.tag = false; record.ndItem.active = false;
      if (record.groupToggle) record.groupToggle.node.active = false;
    });
    if (this._enemyGuideMarkersBound) require("EnemyGuide").update(this);
    this.playBattleMusic();
    cc.tween(this.ctrUI.ndLight).set({
      opacity: 0
    }).to(.5, {
      opacity: Math.round(255 * nightStrength)
    }, {
      onUpdate: function (e, n) {
        if (!ownsDusk()) return;
        game.setMapBrightness(Math.round(255 - 99 * nightStrength * n));
      }
    }).call(function () {
      if (!ownsDusk()) return;
      game.setMapBrightness(Math.round(255 - 99 * nightStrength));
      game.gameStatus = phases.Fight;
      t.initView();
    }).start();
    this.ctrGame.ctrPlay.ndRange.active = true;
    this.ctrGame.gameData.getBulidList().forEach(function (t) {
      t.buildInfo && t.startRoundGame();
    });
    this.ctrGame.gameData.startRoundGame();
  };
  _ctor.prototype.endRoundGame = function () {
    if (this.ctrGame.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.End) return;
    var t = this;
    var dialog = this.beginBattleDialog('perk');
    if (!dialog) return;
    if (this.ctrGame.gameData.captureMillIncome) this.ctrGame.gameData.captureMillIncome();
    if (BattleSounds.wave) BattleSounds.wave(this.ctrGame, "clear");
    var nightStrength = $z1KinghtFallConfig.KinghtFallParameter.BattleNightStrength;
    this.btnBuildInfo.active = true;
    this.canBreak = false;
    this.playPlanningMusic();
    this.ctrGame.gameStatus = $z1KinghtFallModle.KinghtFallGameStage.Transition;
    this.scheduleOnce(function () {
      if (!dialog.isCurrent()) return;
      t.ctrGame.gameStatus = $z1KinghtFallModle.KinghtFallGameStage.Prepare;
      dialog.paused = true;
      t.onPauseGame(true, dialog);
      t.openBattleDialog(dialog, $z1KinghtFallConfig.KinghtFallUIID.UIBuff, function () {
        var game = t.ctrGame;
        game.ctrPlay.ndRange.active = false;
        game.gameData.setLight(false);
        cc.tween(t.ctrUI.ndLight).set({
          opacity: Math.round(255 * nightStrength)
        }).to(.5, {
          opacity: 0
        }, {
          onUpdate: function (e, n) {
            if (!t.isclose && t.ctrGame === game && game.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.Prepare)
              game.setMapBrightness(Math.round(255 - 99 * nightStrength * (1 - n)));
          }
        }).call(function () {
          if (!t.isclose && t.ctrGame === game && game.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.Prepare) {
            game.setMapBrightness(255);
            t.ctrUI.ndLight.active = false;
          }
        }).start();
      }, function (e) {
        if (!dialog.isCurrent()) return;
        t.finishBattleDialog(dialog);
        t.canBreak = true;
        t.ctrGame.ctrPlay.ctrPlayAni.setLevelUp();
        var game = t.ctrGame, data = game.gameData, generation = t._resourceGeneration;
        var upgradeAudio = new Set(), previousUpgradeAudio = game._upgradeAudioQueue;
        game._upgradeAudioQueue = upgradeAudio;
        try {
          for (var n = 0; n < e.length; n++) {
            var i = e[n];
            data.addGameBuff(i);
          }
          game.endRoundGame();
        } finally {
          game._upgradeAudioQueue = previousUpgradeAudio;
        }
        // Wave cleanup advances the combat epoch. Start recovery afterward so
        // the revive completion belongs to the battle the hero will enter.
        if (require("KinghtFallUIGame").default.instance === t && !t.isclose &&
            t._resourceGeneration === generation && t.ctrGame === game && game.gameData === data) {
          game.ctrPlay.endRoundGame();
        }
        var a = 0;
        a += t.ctrGame.gameData.addTime[$z1KinghtFallGameCtrlData.KinghtFallTimeType.KillSoldier2];
        var o = t.ctrGame.gameData.getGameBuff($z1KinghtFallEnum.KinghtFallEnumBuffCfg.Buff04);
        o && (a += o.Pamer[0]);
        if (a > 0) {
          t.ctrGame.gameData.coin += a;
          $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getMissionData().addAchNum($z1KinghtFallEnum.KinghtFallEnumAchiEnum.GetSliver, a);
        }
        t.initView();
        t.ctrGame.gameData.upMap();
        t.initBtnView();
        t.ctrGame.saveGame();
        t.startGuide();
        // Upgrade presentation belongs to the committed roster after wave cleanup.
        if (upgradeAudio.size && require("KinghtFallUIGame").default.instance === t && !t.isclose &&
            cc.isValid(t, true) && t.node && cc.isValid(t.node, true) && t.node.activeInHierarchy !== false &&
            t._resourceGeneration === generation && t.ctrGame === game && cc.isValid(game, true) &&
            game.node && cc.isValid(game.node, true) && game.node.activeInHierarchy !== false && game.gameData === data) {
          upgradeAudio.forEach(function (building) {
            if (cc.isValid(building, true) && building.node && cc.isValid(building.node, true) &&
                building.node.activeInHierarchy !== false && building.enabled !== false && !building.isDestroyed && building._playUpgradeAudio) building._playUpgradeAudio();
          });
        }
      });
    }, 1);
  };
  _ctor.prototype.initView = function () {
    var data = this.ctrGame.gameData;
    if (this.ctrGame.gameStatus == $z1KinghtFallModle.KinghtFallGameStage.Fight) {
      var e = this.ctrGame.gameData.getBulidList();
      var next = data.getWaveAt(data.round + 1);
      var n = next && next.StartSliver || 0;
      for (var i = 0; i < e.length; i++) {
        var a = e[i];
        switch (a.buildCfg.enumValue) {
          case $z1KinghtFallEnum.KinghtFallEnumBuildEnum.Mill:
            a.getIsWork() && (n += a.getGetCoin());
            break;
          case $z1KinghtFallEnum.KinghtFallEnumBuildEnum.PrivateHouse:
            a.getIsWork() && (n += a.getGetCoin());
        }
      }
      this.ndCoin.getChildByName("labNum").getComponent(cc.Label).string = this.ctrGame.gameData.coin + "(+" + n + ")";
    } else {
      this.ndCoin.getChildByName("labNum").getComponent(cc.Label).string = "" + this.ctrGame.gameData.coin;
    }
    this.ndLevelInfo.getChildByName("labName").getComponent(cc.Label).string = this.T(this.ctrGame.gameData.levelCfg.Name);
    this.ndLevelInfo.getChildByName("labOrder").getComponent(cc.Label).string = this._endless
      ? require("LanguageMgr").LanguageMgr.getInstance().t("endless.wave", [data.round])
      : $z1Utils.Utils.StringFormat(this.T($z1KinghtFallTextConfig.KinghtFallTextConfig.HomeBattle02), data.round + "/" + data.levelCfg.WaveCfg.length);
    var task = data.taskInfo, current = data.hasActiveTask();
    if (current) {
      if (task.stage === 0 && data.structureTaskReady(task.index)) task.stage = 1;
      var id = task.list[task.index];
      var description = (typeof id === "string" && Array.isArray(task.targets) &&
        require("BattleTaskObjectives").descriptionToken(id, task.targets[task.index], task.progress)) ||
        $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getGameTaskEnem(id).Name;
      this.ndTask.getChildByName("labName").getComponent(cc.Label).string = this.T(description);
    }
    var collect = this._battleHud ? this._battleHud.collectButton : this.ndTask.getChildByName("labGet");
    collect.active = current && task.stage == 1;
    this.ndTask.getChildByName("labNoFinish").active = current && task.stage == 0;
    if (this._battleHud) require("BattleHud").updateTasks(this, task, current);
    else this.ndTask.active = current;
  };
  _ctor.prototype.lateUpdate = function (t) {
    if (this._waveTestPanel) this._waveTestPanel.layout();
    if (this._unitTestPanel) this._unitTestPanel.layout();
    if (this._enemyGuide || this._enemyGuideMarkersBound) require("EnemyGuide").update(this);
    this.isPauset || this.ctrGame.onLateUpdate(t);
    this._fitBuildingsButton();
    if (this._battleHud) require("BattleHud").layout(this, t);
    this._layoutBattleFooter();
    var hero = this.ctrGame && this.ctrGame.ctrPlay;
    if (hero && hero._styleRuntime) require("HeroSkillHUD").layout(hero, hero._styleRuntime);
  };
  _ctor.prototype._layoutBattleFooter = function () {
    if (!battleHudModule) battleHudModule = require("BattleHud");
    battleHudModule.layoutFooter(this);
  };
  _ctor.prototype._bindEnemyGuide = function (record) {
    require("EnemyGuide").bind(this, record);
  };
  _ctor.prototype._loadEnemyPictogram = function (record, id) {
    var manager = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance();
    var cfg = manager.getSoldierCfgById(id), type = resolveEnemyPictogram(manager.data && manager.data.GameTools, cfg.ProfileBaseID || id);
    if (cfg.loadIcon && cfg.loadIcon.indexOf("@icon/") === 0) type = { icon: cfg.loadIcon, tint: type && type.tint || "#ffffff" };
    var icon = record.ndItem.getChildByName("sprIcon");
    if (!icon) return;
    var sprite = icon.getComponent(cc.Sprite), request = record._iconRequest = (record._iconRequest || 0) + 1;
    if (!record._iconBox) record._iconBox = { width: icon.width, height: icon.height };
    function done(frame, custom) {
      if (!frame || record._iconRequest !== request || record.id !== id || !cc.isValid(record.ndItem)) return;
      if (cc.Sprite.SizeMode) sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
      sprite.spriteFrame = frame;
      var box = record._iconBox, rect = frame.getOriginalSize && frame.getOriginalSize();
      var ratio = custom && rect && rect.width && rect.height ? Math.min(box.width / rect.width, box.height / rect.height) : 0;
      icon.width = ratio ? rect.width * ratio : box.width;
      icon.height = ratio ? rect.height * ratio : box.height;
      if (cc.color) icon.color = cc.color(custom && type.tint || "#ffffff");
    }
    var self = this;
    function original() { self.loadSpriteFrame($z1KinghtFallConfig.KinghtFallBundelName.Enemy, "icon/" + cfg.loadIcon, function (frame) { done(frame, false); }); }
    if (!type || !type.icon) return original();
    if (type.icon.indexOf("@icon/") === 0 && cc.resources) {
      // Use the same guarded/retrying loader as the other battle artwork. An
      // imported head has no legacy `icon/@icon/...` fallback asset.
      if (cfg.loadIcon && cfg.loadIcon.indexOf("@icon/") === 0) this.loadSpriteFrame("resources", type.icon.slice(6), function (frame) { done(frame, true); });
      else cc.resources.load(type.icon.slice(6), cc.SpriteFrame, function (error, frame) { if (record._iconRequest !== request) return; if (error || !frame) original(); else done(frame, true); });
    } else this.loadSpriteFrame($z1KinghtFallConfig.KinghtFallBundelName.Enemy, "icon/" + type.icon, function (frame) { if (frame) done(frame, true); else original(); });
  };
  _ctor.prototype._enemyIndicatorObstacles = function (placingAdvisor) {
    var ui = this.ctrUI.node;
    var hero = this.ctrGame && this.ctrGame.ctrPlay, skill = hero && hero._skillHUD;
    var obstacles = [this.btnBuildInfo, !placingAdvisor && this.ndTask, this.btnSuspend, this.ndCoin, this.ndLevelInfo,
      this.btnStartFight, this.btnAddCoin, this.btnAgg, this.btnFollow, skill && skill.button, placingAdvisor && this.ctrUI.ndRod].filter(function (node) {
      return node && cc.isValid(node) && node.active && node.activeInHierarchy !== false;
    }).map(function (node) { return enemyIndicatorBounds(node, ui); });
    var advisor = this._battleHud && this._battleHud.advisorIndicator;
    if (!placingAdvisor && advisor && advisor.node.activeInHierarchy) obstacles.push(advisor.bounds);
    return obstacles;
  };
  _ctor.prototype._fitBuildingsButton = function () {
    if (this._battleHud) return;
    var button = this.btnBuildInfo;
    if (!button || !button.parent || !button.active) return;
    var caption = button.getChildByName("labNum"), label = caption && caption.getComponent(cc.Label);
    if (!caption || !label) return;
    var visible = cc.view.getVisibleSize(), origin = cc.view.getVisibleOrigin();
    var safe = cc.sys.getSafeAreaRect ? cc.sys.getSafeAreaRect() : { x: origin.x, y: origin.y, width: visible.width, height: visible.height };
    var signature = [safe.x, safe.y, safe.width, safe.height, button.parent.width, button.parent.height,
      button.scaleX, button.scaleY, caption.width, caption.height, label.string, label.fontSize].join(":");
    if (signature === this._buildCaptionBoundsSignature) return;
    if (this._buildInfoBaseX === undefined) this._buildInfoBaseX = button.x;
    if (label._forceUpdateRenderData) label._forceUpdateRenderData();
    button.x = this._buildInfoBaseX;
    var parent = button.parent, left = parent.convertToNodeSpaceAR(cc.v2(safe.x, safe.y));
    var right = parent.convertToNodeSpaceAR(cc.v2(safe.x + safe.width, safe.y + safe.height));
    var rect = enemyIndicatorBounds(button, parent), padding = 12;
    var low = Math.min(left.x, right.x) + padding - (rect.minX - button.x);
    var high = Math.max(left.x, right.x) - padding - (rect.maxX - button.x);
    button.x = low <= high ? Math.max(low, Math.min(high, this._buildInfoBaseX)) : (low + high) / 2;
    this._buildCaptionBoundsSignature = signature;
  };
  _ctor.prototype._placeEnemyIndicator = function (node, target, obstacles, viewport, placementTarget, gap, edge) {
    var footprint = enemyIndicatorFootprint(node, this.ctrUI.node);
    var position = reserveEnemyIndicator(placementTarget || target, footprint, obstacles, viewport, gap === undefined ? 12 : gap, edge);
    positionEnemyIndicator(node, target, position.x, position.y);
    return obstacles[obstacles.length - 1];
  };
  _ctor.prototype._showUpcomingPortrait = function (record, unit, ids, level) {
    var item = record.ndItem;
    if (record.id !== unit.id) {
      record.id = unit.id;
      var config = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().data;
      tintUpcomingEnemyIndicator(item, EnemyStageProfiles.enemyClass(unit.id, config, level));
      item.getChildByName("sprIcon").getComponent(cc.Sprite).spriteFrame = null;
      this._loadEnemyPictogram(record, unit.id);
    }
    var count = item.getChildByName("labNum").getComponent(cc.Label), text = String(unit.num);
    if (count.string !== text) {
      count.string = text;
      count.enableWrapText = false;
      count.overflow = cc.Label.Overflow.NONE;
      count._forceUpdateRenderData();
      item.getChildByName("wg_zd_drsl").width = Math.max(38, count.node.width * Math.abs(count.node.scaleX) + 10);
    }
    record._guideLive = false;
    record._guideIds = ids;
    record.tag = true;
    if (this._bindEnemyGuide) this._bindEnemyGuide(record);
  };
  _ctor.prototype._showUpcomingSpawn = function (marker, level, expanded, ids) {
    var record = marker.record, item = record.ndItem, self = this;
    this._showUpcomingPortrait(record, marker.unit, ids, level);

    var units = expanded ? marker.units.filter(function (unit) { return unit !== marker.unit; }) : [];
    var extraCount = units.length, rows = Math.ceil(extraCount / 2);
    var firstRowY = -82, rowSpacing = 64, columnSpacing = 76;
    var caption = item.getChildByName("labName");
    if (caption.y !== record._upcomingCaptionLayoutY) record._upcomingCaptionY = caption.y;
    var captionTop = caption.height * (1 - caption.anchorY) * Math.abs(caption.scaleY);
    caption.y = rows ? firstRowY - (rows - 1) * rowSpacing - 40 - captionTop : record._upcomingCaptionY;
    record._upcomingCaptionLayoutY = caption.y;
    if (!extraCount && !record._additionalPortraits) return;
    var extras = record._additionalPortraits || (record._additionalPortraits = []);
    units.forEach(function (unit, index) {
      var portrait = extras[index];
      if (!portrait) {
        var badge = cc.instantiate(self.ndEnemyIcon);
        badge.name = "UpcomingEnemyType";
        badge.getChildByName("ndArr").active = false;
        badge.getChildByName("labName").active = false;
        var rect = enemyIndicatorSpriteRect(badge);
        if (rect) {
          var sprite = badge.getComponent(cc.Sprite);
          sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
          sprite.trim = true;
          badge.setContentSize(rect.width, rect.height);
        }
        badge.scaleX = badge.scaleY = .7;
        badge.setParent(item);
        portrait = extras[index] = { ndItem: badge };
      }
      var row = Math.floor(index / 2), columns = Math.min(2, extraCount - row * 2);
      portrait.ndItem.setPosition((index % 2 - (columns - 1) / 2) * columnSpacing, firstRowY - row * rowSpacing);
      self._showUpcomingPortrait(portrait, unit, ids, level);
      portrait.ndItem.active = true;
    });
    for (var index = extraCount; index < extras.length; index++) {
      extras[index].tag = false;
      extras[index].ndItem.active = false;
    }
  };
  _ctor.prototype._upcomingGroupToggle = function (record) {
    if (record.groupToggle) return record.groupToggle;
    var self = this, node = new cc.Node("UpcomingWaveGroupToggle");
    node.active = false;
    node.setContentSize(70, 50);
    node.setParent(this.ctrUI.node);
    node.zIndex = 1;
    var caption = new cc.Node("Count");
    caption.setParent(node); caption.setContentSize(node.width, node.height);
    var label = caption.addComponent(cc.Label);
    label.fontSize = 26; label.lineHeight = 32;
    label.enableBold = true; label.enableWrapText = false; label.overflow = cc.Label.Overflow.CLAMP;
    label.horizontalAlign = cc.Label.HorizontalAlign.CENTER; label.verticalAlign = cc.Label.VerticalAlign.CENTER;
    var outline = caption.addComponent(cc.LabelOutline);
    outline.color = cc.Color.BLACK; outline.width = 2;
    var toggle = record.groupToggle = { node: node, label: label, visible: false, key: null };
    node.addComponent(cc.BlockInputEvents);
    node.on(cc.Node.EventType.TOUCH_END, function (event) {
      if (event) event.stopPropagation();
      if (!toggle.visible || !record.tag || self.isPauset || self.isclose ||
          self.ctrGame.gameStatus !== $z1KinghtFallModle.KinghtFallGameStage.Prepare) return;
      if (event && event.getLocation && event.getStartLocation) {
        var end = event.getLocation(), start = event.getStartLocation();
        if (Math.hypot(end.x - start.x, end.y - start.y) > 16) return;
      }
      self._expandedUpcomingGroup = self._expandedUpcomingGroup === toggle.key ? null : toggle.key;
    });
    return toggle;
  };
  _ctor.prototype._placeUpcomingGroup = function (group, side, placementTarget, viewport, obstacles) {
    var fromLeft = side === "left", direction = fromLeft ? 1 : -1;
    var portraitGap = 10, toggleGap = 4;
    var portraits = group.visible, head = portraits[0];
    var toggle = this._upcomingGroupToggle(head.record), count = group.portraitCount - 1;
    var ui = this.ctrUI.node;
    var width = 0;
    var shapes = portraits.map(function (marker, index) {
      var node = marker.record.ndItem, scale = marker.record._upcomingScale || 1;
      node.getChildByName("labName").active = index === 0;
      var outer = enemyIndicatorFootprint(node, ui), body = enemyIndicatorFootprint(node, ui, true);
      outer.minX /= scale; outer.maxX /= scale; outer.minY /= scale; outer.maxY /= scale;
      body.minX /= scale; body.maxX /= scale;
      width += body.maxX - body.minX;
      return { body: body, outer: outer };
    });
    // Pack adjacent portraits by their painted bodies and reserve arrow room at the ends.
    var first = shapes[0], last = shapes[shapes.length - 1];
    width += fromLeft ? first.body.minX - first.outer.minX + last.outer.maxX - last.body.maxX
      : first.outer.maxX - first.body.maxX + last.body.minX - last.outer.minX;
    var available = viewport.maxX - viewport.minX - 32 - toggle.node.width - toggleGap - portraitGap * (portraits.length - 1);
    var bottom = Math.min.apply(null, shapes.map(function (shape) { return shape.outer.minY; }));
    var top = Math.max.apply(null, shapes.map(function (shape) { return shape.outer.maxY; }));
    var scale = Math.min(1, Math.max(1, available) / width,
      Math.max(1, viewport.maxY - viewport.minY - 32) / (top - bottom));
    var cursor = scale * (fromLeft ? first.body.minX : first.body.maxX);
    var halfToggleWidth = toggle.node.width / 2, halfToggleHeight = toggle.node.height / 2;
    var footprint = { minX: Infinity, maxX: -Infinity, minY: -halfToggleHeight, maxY: halfToggleHeight };
    var offsets = shapes.map(function (shape, index) {
      var body = shape.body, outer = shape.outer;
      var x = cursor - scale * (fromLeft ? body.minX : body.maxX);
      footprint.minX = Math.min(footprint.minX, x + outer.minX * scale);
      footprint.maxX = Math.max(footprint.maxX, x + outer.maxX * scale);
      footprint.minY = Math.min(footprint.minY, outer.minY * scale);
      footprint.maxY = Math.max(footprint.maxY, outer.maxY * scale);
      cursor += direction * ((body.maxX - body.minX) * scale + (index + 1 === shapes.length ? toggleGap : portraitGap));
      return x;
    });
    var toggleX = cursor + direction * halfToggleWidth;
    footprint.minX = Math.min(footprint.minX, toggleX - halfToggleWidth);
    footprint.maxX = Math.max(footprint.maxX, toggleX + halfToggleWidth);
    var position = reserveEnemyIndicator(placementTarget, footprint, obstacles, viewport, 2, side);
    portraits.forEach(function (marker, index) {
      var record = marker.record;
      scaleUpcomingPortrait(record, scale);
      positionEnemyIndicator(record.ndItem, marker.target, position.x + offsets[index], position.y);
    });
    toggle.key = group.key;
    toggle.visible = true;
    var text = group.expanded ? (fromLeft ? "\u2039" : "\u203a") : (fromLeft ? "+" + count + " \u203a" : "\u2039 +" + count);
    if (toggle.label.string !== text) toggle.label.string = text;
    toggle.node.setPosition(position.x + toggleX, position.y);
  };
  _ctor.prototype._placeUpcomingEnemyIndicators = function (portraitGroups, obstacles) {
    var self = this;
    if (!portraitGroups.length) return;
    var ui = this.ctrUI.node, width = ui.width || 750, height = ui.height || 1334;
    var viewport = { minX: -width / 2, maxX: width / 2, minY: -height / 2, maxY: height / 2 }, groups = {};
    if (cc.view) {
      var size = cc.view.getVisibleSize(), origin = cc.view.getVisibleOrigin();
      var safe = cc.sys && cc.sys.getSafeAreaRect ? cc.sys.getSafeAreaRect() : { x: origin.x, y: origin.y, width: size.width, height: size.height };
      var a = ui.convertToNodeSpaceAR(cc.v2(Math.max(origin.x, safe.x), Math.max(origin.y, safe.y)));
      var b = ui.convertToNodeSpaceAR(cc.v2(Math.min(origin.x + size.width, safe.x + safe.width), Math.min(origin.y + size.height, safe.y + safe.height)));
      viewport = { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) };
    }
    var centerX = (viewport.minX + viewport.maxX) / 2, centerY = (viewport.minY + viewport.maxY) / 2;
    var rod = this.ctrUI.ndRod;
    if (rod && rod.active && rod.activeInHierarchy !== false) obstacles.push(enemyIndicatorBounds(rod, ui));
    portraitGroups.forEach(function (group) {
      var side = group.members[0].target.x < centerX ? "left" : "right";
      (groups[side] || (groups[side] = [])).push(group);
    });
    Object.keys(groups).forEach(function (side) {
      var x = side === "left" ? viewport.minX : viewport.maxX;
      groups[side].sort(function (a, b) { return Math.abs(b.members[0].target.y - centerY) - Math.abs(a.members[0].target.y - centerY); });
      groups[side].forEach(function (group) {
        var head = group.members[0], target = { x: x, y: head.target.y };
        if (group.portraitCount > 1) self._placeUpcomingGroup(group, side, target, viewport, obstacles);
        else {
          var node = head.record.ndItem;
          node.getChildByName("labName").active = true;
          scaleUpcomingPortrait(head.record, 1);
          self._placeEnemyIndicator(node, head.target, obstacles, viewport, target, 2, side);
        }
      });
    });
  };
  _ctor.prototype._updateOffscreenEnemies = function (obstacles) {
    var game = this.ctrGame, ui = this.ctrUI.node, camera = game.camera || cc.Camera.main;
    if (game.gameStatus !== $z1KinghtFallModle.KinghtFallGameStage.Fight) return;
    if (!camera || !game.gameData.getEnemyList) return;
    var nodeMethods = cc.Node && cc.Node.prototype, cameraMethods = cc.Camera && cc.Camera.prototype;
    var projection = null;
    // Creator's stock 2D point helpers rebuild these same matrices on every
    // call. Reuse them for this pass, while keeping the three transforms in
    // their original order. Other camera and UI implementations keep their
    // public point-conversion path.
    if (cc.ENGINE_VERSION === "2.4.13" && cameraMethods && camera.node && !camera.node.is3DNode &&
        camera.getWorldToScreenPoint === cameraMethods.getWorldToScreenPoint &&
        typeof camera.getWorldToScreenMatrix2D === "function" && camera.getWorldToScreenMatrix2D === cameraMethods.getWorldToScreenMatrix2D &&
        nodeMethods && Object.getPrototypeOf(ui) === nodeMethods && !ui.is3DNode &&
        ui.convertToNodeSpaceAR === nodeMethods.convertToNodeSpaceAR &&
        typeof ui.getWorldMatrix === "function" && ui.getWorldMatrix === nodeMethods.getWorldMatrix &&
        typeof cc.Mat4 === "function" && typeof cc.Mat4.invert === "function" && cc.Vec2 && typeof cc.Vec2.transformMat4 === "function") {
      var matrices = this._enemyIndicatorMatrices || (this._enemyIndicatorMatrices = {
        worldToScreen: new cc.Mat4(), uiWorld: new cc.Mat4(), screenToUi: new cc.Mat4(),
        zero: cc.v2(0, 0), world: cc.v2(0, 0), screen: cc.v2(0, 0)
      });
      ui.getWorldMatrix(matrices.uiWorld);
      if (cc.Mat4.invert(matrices.screenToUi, matrices.uiWorld)) {
        camera.getWorldToScreenMatrix2D(matrices.worldToScreen);
        projection = matrices;
      }
    }
    var size = cc.view.getVisibleSize(), origin = cc.view.getVisibleOrigin();
    var a = ui.convertToNodeSpaceAR(cc.v2(origin.x, origin.y));
    var b = ui.convertToNodeSpaceAR(cc.v2(origin.x + size.width, origin.y + size.height));
    var viewport = { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) };
    var center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, groups = {}, self = this;
    // At the 750-unit design width, ignore enemies up to 150 units beyond the
    // edge when a visible enemy is within 225 units. Measure after projection
    // so zoom and aspect ratio follow the area the player can actually see.
    var shortSide = Math.min(viewport.maxX - viewport.minX, viewport.maxY - viewport.minY);
    var edgeRange = shortSide * .2, nearbyRange = shortSide * .3, buffer = shortSide * .04;
    var cellSize = nearbyRange + buffer, visible = {}, candidates = [];
    var suppressed = this._nearbyEnemyIndicators || (this._nearbyEnemyIndicators = new WeakMap());
    game.gameData.getEnemyList().forEach(function (enemy) {
      if (enemy._isPooled || !cc.isValid(enemy.node, true) || !enemy.node.activeInHierarchy || enemy.isDead()) { suppressed.delete(enemy.node); return; }
      var target;
      if (projection && !enemy.node.is3DNode && enemy.node.convertToWorldSpaceAR === nodeMethods.convertToWorldSpaceAR) {
        var world = enemy.node.convertToWorldSpaceAR(projection.zero, projection.world);
        cc.Vec2.transformMat4(projection.screen, world, projection.worldToScreen);
        target = cc.Vec2.transformMat4(cc.v2(0, 0), projection.screen, projection.screenToUi);
      } else {
        var screen = camera.getWorldToScreenPoint(enemy.node.convertToWorldSpaceAR(cc.v2(0, 0)));
        target = ui.convertToNodeSpaceAR(screen);
      }
      if (target.x >= viewport.minX && target.x <= viewport.maxX && target.y >= viewport.minY && target.y <= viewport.maxY) {
        var key = Math.floor(target.x / cellSize) + ":" + Math.floor(target.y / cellSize);
        (visible[key] || (visible[key] = [])).push(target);
        suppressed.delete(enemy.node);
      } else candidates.push({ enemy: enemy, target: target });
    });
    candidates.forEach(function (candidate) {
      var enemy = candidate.enemy, target = candidate.target, extra = suppressed.has(enemy.node) ? buffer : 0;
      var outsideX = Math.max(viewport.minX - target.x, 0, target.x - viewport.maxX);
      var outsideY = Math.max(viewport.minY - target.y, 0, target.y - viewport.maxY);
      var nearby = false, radius = nearbyRange + extra;
      if (outsideX * outsideX + outsideY * outsideY <= (edgeRange + extra) * (edgeRange + extra)) {
        // Only visible enemies provide context; never hide a whole offscreen
        // chain. Buckets avoid comparing every pair in a large battle.
        var cellX = Math.floor(target.x / cellSize), cellY = Math.floor(target.y / cellSize);
        for (var x = cellX - 1; x <= cellX + 1 && !nearby; x++) {
          for (var y = cellY - 1; y <= cellY + 1 && !nearby; y++) {
            var neighbors = visible[x + ":" + y] || [];
            nearby = neighbors.some(function (point) {
              var dx = target.x - point.x, dy = target.y - point.y;
              return dx * dx + dy * dy <= radius * radius;
            });
          }
        }
      }
      if (nearby) { suppressed.set(enemy.node, true); return; }
      suppressed.delete(enemy.node);
      var dx = target.x - center.x, dy = target.y - center.y;
      var sector = Math.floor((Math.atan2(dy, dx) + Math.PI + Math.PI / 8) / (Math.PI / 4)) % 8;
      var group = groups[sector] || (groups[sector] = { ids: [], count: 0, x: 0, y: 0, nearest: Infinity });
      if (group.ids.indexOf(enemy.cfg.ID) < 0) group.ids.push(enemy.cfg.ID);
      group.count++; group.x += target.x; group.y += target.y;
      var distance = dx * dx + dy * dy;
      if (distance < group.nearest) { group.nearest = distance; group.id = enemy.cfg.ID; }
    });
    // Eight directional groups bound HUD work even for large waves. Counts
    // include only enemies that still need an offscreen alert.
    Object.keys(groups).forEach(function (sector) {
      var group = groups[sector], key = "live:" + sector, record = self.enemyIconInfo[key];
      if (!record) {
        record = self.enemyIconInfo[key] = { id: 0, ndItem: cc.instantiate(self.ndEnemyIcon), tag: false };
        record.ndItem.setParent(ui); record.ndItem.zIndex = 100;
      }
      if (record.id !== group.id) {
        record.id = group.id;
        var config = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getSoldierCfgById(group.id), id = group.id;
        self._loadEnemyPictogram(record, id);
      }
      record._guideLive = true; record._guideIds = group.ids;
      record.ndItem.getChildByName("labName").active = false;
      var count = record.ndItem.getChildByName("labNum").getComponent(cc.Label);
      if (record.count !== group.count) {
        record.count = group.count;
        count.string = "" + group.count;
        count.enableWrapText = false; count.overflow = cc.Label.Overflow.NONE;
        count._forceUpdateRenderData();
        record.ndItem.getChildByName("wg_zd_drsl").width = Math.max(38, count.node.width * Math.abs(count.node.scaleX) + 10);
      }
      self._placeEnemyIndicator(record.ndItem, { x: group.x / group.count, y: group.y / group.count }, obstacles, viewport);
      record.tag = true;
    });
  };
  _ctor.prototype._stopTestMovement = function () {
    if (this._testKeyboardMoving && this.ctrGame) this.ctrGame.moveFun(null);
    this._testKeyboardMoving = false;
    if (this.ctrUI && this.ctrUI.setKeyboardMoving) this.ctrUI.setKeyboardMoving(false);
  };
  _ctor.prototype._updateTestControls = function () {
    var mode = TestMode.getInstance(), input = mode.readGameplayInput(this);
    if (this._enemyGuide) {
      if (input && input.pause) require("EnemyGuide").close(this);
      this._stopTestMovement(); mode.clearGameplayInput(true); return;
    }
    if (!input || !this.ctrGame || !this.ctrGame.ctrPlay ||
        this.ctrGame.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.End) {
      this._stopTestMovement(); return;
    }
    var manager = $z1UIMgr.UIMgr.getInstance(), pause = null, blocked = !!manager.isopening, guide = false;
    var self = this, layers = $z1Appcfg.OrderLayer;
    manager.uistatck.forEach(function (ui, id) {
      if (ui === self || !ui.node || !ui.node.active || !ui.node.activeInHierarchy || ui.isclose) return;
      if (id === $z1KinghtFallConfig.KinghtFallUIID.UISuspend) { pause = ui; return; }
      if (id === $z1Config.UIID.UITouch) {
        if (ui.ndMask && ui.ndMask.active || ui.ndAd && ui.ndAd.active) blocked = true;
      } else if (ui.layer === layers.guide && !self.isPauset) {
        guide = true; // Movement/build tutorials deliberately keep gameplay running.
      } else if (ui.layer === layers.pop || ui.layer === layers.pop2 || ui.layer === layers.guide || ui.layer === layers.Log) blocked = true;
    });
    if (input.pause && !blocked && !guide) {
      this._stopTestMovement();
      if (pause) pause.resumeGame();
      else if (!this.isPauset && this.canBreak) this.openPause();
      return;
    }
    if (blocked || pause || this.isPauset || this.ctrGame.ctrPlay.isDead()) {
      this._stopTestMovement(); mode.clearGameplayInput(true); return;
    }
    if (input.follow && this.btnFollow && this.btnFollow.active && this.btnFollow.activeInHierarchy) this.followCommand();
    if (input.rally && this.btnAgg.active && this.btnAgg.activeInHierarchy) this.rallyCommand();
    if (input.build) this.ctrGame.testInstantBuild();
    if (this.isPauset) { this._stopTestMovement(); return; }
    if (input.x || input.y) {
      if (this.ctrUI && this.ctrUI.setKeyboardMoving) this.ctrUI.setKeyboardMoving(true);
      this.moveFun(cc.v2(input.x, input.y)); this._testKeyboardMoving = true;
    } else this._stopTestMovement();
  };
  _ctor.prototype.update = function (t) {
    this._updateTestControls();
    if (!this.isPauset) {
      if (this._endlessRun && this.ctrGame.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.Fight) this._endlessRun.tick(t);
      t = Math.min(t, .1);
      this.ctrUI.upGuide();
      this.ctrGame.onUpdate(t * this.speed);
    }
    // Position controls and paint current combat state before enemy indicators
    // reserve their HUD space. The paused path still hides skill input.
    this._layoutBattleFooter();
    if(this.ctrGame&&this.ctrGame.ctrPlay&&this.ctrGame.ctrPlay._styleRuntime)require("HeroSkillHUD").update(this.ctrGame.ctrPlay,this.ctrGame.ctrPlay._styleRuntime);
    if (!this.isPauset) {
      var self = this, data = this.ctrGame.gameData, portraitGroups = [];
      Object.keys(this.enemyIconInfo).forEach(function (key) {
        var record = self.enemyIconInfo[key];
        record.tag = false;
        if (record.groupToggle) record.groupToggle.visible = false;
      });
      var indicatorObstacles = this._enemyIndicatorObstacles();
      if (this.ctrGame.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.Prepare && data.baseBuild.getLevel() >= 1) {
        var queue = data.enemyQueue || {}, path = this.ctrGame.ndPath, camera = this.ctrGame.camera || cc.Camera.main;
        var upcomingMarkers = [];
        Object.keys(queue).forEach(function (spawnId) {
          var units = upcomingSpawnUnits(queue[spawnId]);
          if (!units.length) return;
          var record = self.enemyIconInfo[spawnId];
          if (!record) {
            var spawn = path.getChildByName("ndEnemy" + spawnId);
            if (!spawn) return;
            record = self.enemyIconInfo[spawnId] = { id: 0, tagNode: spawn, ndItem: cc.instantiate(self.ndEnemyIcon) };
            record.ndItem.setParent(self.ctrUI.node);
            record.ndItem.setSiblingIndex(0);
          }
          var world = path.convertToWorldSpaceAR(record.tagNode.getPosition());
          var target = self.ctrUI.node.convertToNodeSpaceAR(camera.getWorldToScreenPoint(world));
          upcomingMarkers.push({ spawnId: spawnId, record: record, target: target, units: units, unit: units[0] });
        });
        // A new wave or a wave-test edit replaces the planning queue.
        if (this._upcomingPowerQueue !== queue) {
          this._upcomingPowerQueue = queue;
          this._upcomingPowerById = new Map();
        }
        var powers = this._upcomingPowerById;
        portraitGroups = upcomingIndicatorGroups(upcomingMarkers, data.levelCfg && data.levelCfg.SpawnGroups, function (id) {
          if (!powers.has(id)) {
            var manager = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance();
            var cp = UnitCombatPower.calculate(manager.getSoldierCfgById(id), undefined, {
              settings: manager.data && manager.data.GameTools,
              lookup: function (unitId) { return manager.getSoldierCfgById(unitId); }
            }).cp;
            powers.set(id, Number.isFinite(cp) ? cp : -1);
          }
          return powers.get(id);
        });
      }
      if (this._upcomingPortraitRound !== data.round || !portraitGroups.some(function (group) {
        return group.portraitCount > 1 && group.key === self._expandedUpcomingGroup;
      })) this._expandedUpcomingGroup = null;
      this._upcomingPortraitRound = data.round;
      portraitGroups.forEach(function (group) {
        group.expanded = group.key === self._expandedUpcomingGroup;
        group.visible = group.expanded ? group.members : [group.members[0]];
        group.visible.forEach(function (marker) {
          self._showUpcomingSpawn(marker, data.levelCfg, group.expanded, group.unitIds);
        });
      });
      this._placeUpcomingEnemyIndicators(portraitGroups, indicatorObstacles);
      this._updateOffscreenEnemies(indicatorObstacles);
      Object.keys(this.enemyIconInfo).forEach(function (key) {
        var record = self.enemyIconInfo[key];
        record.ndItem.active = record.tag;
        if (record.groupToggle) record.groupToggle.node.active = record.tag && record.groupToggle.visible;
      });
    }
  };
  _ctor.prototype.onCloseUI = function (t) {
    var e = this;
    if (t == $z1Config.UIID.UIGuide) {
      this.sendEvent($z1KinghtFallConfig.KinghtFallEventName.PlayVideoSucc, false);
      this.scheduleOnce(function () {
        e.startGuide();
      });
    }
  };
  _ctor.prototype.startGuide = function (tip) {
    if (this._endless) return;
    var flow = require("TutorialFlow");
    if (!flow.active(this) || $z1PlatformSetting.PlatformSetting.currentPlatform === $z1BasePlatform.Platform.WEB_LINK) return;
    if (this._battleHud) require("BattleHud").layout(this);
    if (!this._pendingGuideTips) this._pendingGuideTips = new Set();
    if (Number.isInteger(tip) && tip >= 7 && tip <= 11) this._pendingGuideTips.add(tip);
    if (this._tutorialOpen) return;
    var guide = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getGuideData();
    if (flow.eliteWave(this, guide)) return;
    var group = guide.getGroupId(), step = guide.getStepId(), rows = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getGuideCfgById(group);
    if (group === 2 && rows[step]) {
      if (this.ctrGame.gameStatus !== $z1KinghtFallModle.KinghtFallGameStage.Prepare) return;
      var main = this.ctrGame.gameData.baseBuild, level = main && main.getLevel();
      // Edited maps and resumed checkpoints may already have their main hall.
      // Never require a later upgrade merely to finish the construction lesson.
      if (step === 1 && level >= 1) {
        if (flow.state(guide, 2, 2)) return this.startGuide();
        return;
      }
      if (step >= 2 && !(level >= 1)) return;
      var cfg = flow.config(rows[step]), ui = this, house = step >= 2 && flow.openingHouse(this, guide);
      function pauseForGuide(pause) {
        ui.isPauset = pause || !!ui._legacyGamePause || !!(ui._pauseOwners && ui._pauseOwners.size);
        if (ui.ctrGame.setAudioPaused) ui.ctrGame.setAudioPaused(ui.isPauset);
      }
      function restoreStartBattleHand() {
        if (step === 3 && flow.active(ui) && ui.ctrGame.gameStatus === $z1KinghtFallModle.KinghtFallGameStage.Prepare) {
          ui._refreshStartBattleHand();
        }
      }
      cfg.onCancel = function () {
        pauseForGuide(false);
        if (flow.visible(house)) ui.ctrUI.setGuide(house);
        restoreStartBattleHand();
      };
      switch (step) {
        case 0:
          cfg.distNode = this.ndCoin; cfg.addSize = new cc.Size(40, 0); cfg.lightType = 1;
          break;
        case 1:
          var field = main && (main.getPurchaseField ? main.getPurchaseField() : main.ndLockList && main.ndLockList[level]);
          if (!flow.visible(field)) return;
          cfg.distNode = field; cfg.distCamera = this.ctrGame.camera;
          cfg.callBack = function () { if (flow.active(ui)) ui.ctrUI.setGuide(field); };
          break;
        case 2:
          if (!house) { if (flow.state(guide, group, step + 1)) this.startGuide(); return; }
          cfg.distNode = house; cfg.distCamera = this.ctrGame.camera;
          cfg.hideMask = true;
          cfg.actionText = "tutorial.buildHouse.action";
          cfg.callBack = function () { if (flow.active(ui) && flow.visible(house)) ui.ctrUI.setGuide(house); };
          break;
        case 3:
          if (house) {
            pauseForGuide(false);
            this.ctrUI.setGuide(house);
            return;
          }
          this.ctrUI.setGuide(null);
          this.btnStartFight.active = true;
          cfg.lightType = 1; cfg.distNode = this.btnStartFight;
          cfg.isWeek = false; cfg.hideMask = false; cfg.showHand = 1;
          cfg.onClosed = restoreStartBattleHand;
          cfg.callBack = function () { if (flow.active(ui)) ui._pressStartBattle(); };
          break;
      }
      if (flow.present(this, guide, group, step, rows, cfg)) {
        if (step === 3) this._refreshStartBattleHand();
        pauseForGuide(step === 0 || step === 2);
        var track = ["guide4", "guide5", "guide7"][step];
        if (track) $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId[track]);
      }
      return;
    }
    // Building help waits for the current battle decision instead of covering
    // the perk/tutorial dialog or being discarded by a competing UI request.
    if (this._battleDialog || this.ctrGame.gameStatus !== $z1KinghtFallModle.KinghtFallGameStage.Prepare) return;
    for (var id of this._pendingGuideTips) {
      if (guide.getGuideTips(id)) { this._pendingGuideTips.delete(id); continue; }
      var row = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getGuideCfgById(id)[0];
      if (!row) { this._pendingGuideTips.delete(id); continue; }
      var cfg = flow.config(row);
      if (id === 11) {
        cfg.distNode = flow.visible(this.btnAgg) ? this.btnAgg : flow.visible(this.btnFollow) ? this.btnFollow : null;
        if (!cfg.distNode) { cfg.isWeek = true; cfg.hideMask = true; }
      }
      if (flow.tip(this, guide, id, cfg)) {
        var track = { 7: "guide12", 8: "guide10", 9: "guide11", 10: "guide13", 11: "guide14" }[id];
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId[track]);
      }
      return;
    }
  };
  _ctor.prototype.aniBtnAddCoin = function () {
    var data = this.ctrGame.gameData;
    if (AdLimits.remaining(data.businessAdd, "battle.silver.supply", data)) {
      var t = this.btnAddCoin.getComponent(cc.Animation);
      t.play(t.defaultClip.name);
    }
  };
  _ctor.prototype.getTask = function (silent) {
    var data = this.ctrGame.gameData, info = data.taskInfo;
    if (data.hasActiveTask() && 1 == info.stage) {
      var t = info.reward[info.index];
      var multiplier = info.rewardMultiplier === undefined ? this.ctrGame.gameData.levelCfg.InGameCoefficient : info.rewardMultiplier;
      var player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance();
      var checkpoint = this.ctrGame.getCheckpoint();
      var taskIndex = checkpoint.taskList.index;
      checkpoint.taskList.index++;
      checkpoint.taskList.stage = 0;
      checkpoint.taskList.claimedRound = data.round;
      var counted = Array.isArray(info.targets);
      if (counted) {
        checkpoint.taskList.progress = 0;
        delete checkpoint.taskList.waveIntact;
        delete checkpoint.taskList.scoredRound;
      }
      var record = player.getGameData();
      var silver = t.id === $z1KinghtFallEnum.KinghtFallEnumGoodsCfg.SilverCoin;
      if (counted && !player.restorePendingRewards()) return false;
      if (silver) {
        checkpoint.coin += t.num;
        if (record.setCheckpoint(checkpoint) === false) return false;
        this.ctrGame.gameData.coin = checkpoint.coin;
      } else {
        if (counted && typeof info.list[taskIndex] === "string" || data.structureTaskReady(taskIndex)) {
          var saved = record.getTaskInfo(checkpoint.levelNum);
          // A task may become ready while an earlier checkpoint write is
          // blocked. Persist readiness before starting its reward journal.
          if ((!saved || saved.index === taskIndex && saved.stage !== 1) && this.ctrGame.saveGame() === false) return false;
        }
        var granted = player.claimRewards([t], multiplier, null, function () {
          return record.setCheckpoint(checkpoint);
        }, function () {
          var saved = record.data;
          return saved.levelNum === checkpoint.levelNum && saved.taskList && saved.taskList.index === taskIndex && saved.taskList.stage === 1;
        });
        var committedTask = record.getTaskInfo(checkpoint.levelNum);
        // A durable journal may still be retrying individual target writes. Its
        // installed checkpoint is authoritative and must not leave this task claimable.
        if (!granted && !(committedTask && committedTask.index === taskIndex + 1 && committedTask.stage === checkpoint.taskList.stage &&
            committedTask.claimedRound === checkpoint.taskList.claimedRound)) return false;
      }
      info.index = checkpoint.taskList.index;
      info.stage = checkpoint.taskList.stage;
      info.claimedRound = checkpoint.taskList.claimedRound;
      if (counted) {
        info.progress = 0;
        delete info.waveIntact;
        delete info.scoredRound;
      }
      if (silent === true) return true;
      if (silver) {
        var e = this.ndCoin;
        var n = cc.v2(e.position.x + e.children[0].x, e.position.y + e.children[0].y);
        var i = this.ndTask.convertToWorldSpaceAR(cc.v2(0, 0));
        var a = this.ctrUI.node.convertToNodeSpaceAR(i);
        var o = function () {
          var t = cc.instantiate(e.children[0]);
          t.active = true;
          t.scale = .5;
          t.setParent(r.ctrUI.node);
          var i = cc.v2();
          cc.Vec2.random(i, 40);
          cc.tween(t).set({
            position: cc.v3(a.x, a.y, 0)
          }).by(.2, {
            position: cc.v3(i.x, i.y, 0)
          }).to(1, {
            position: cc.v3(n.x, n.y, 0),
            scale: 1
          }).call(function () {
            t.destroy();
          }).start();
        };
        var r = this;
        for (var s = 0; s < 10; s++) {
          o();
        }
      }
      var l = this._battleHud ? this._battleHud.rewardHint : this.ndTask.getChildByName("ndAni");
      var c = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getGoodsCfgById(t.id);
      this.loadSpriteFrame($z1KinghtFallConfig.KinghtFallBundelName.IconGood, c.icon, function (t) {
        l.getChildByName("sprIcon").getComponent(cc.Sprite).spriteFrame = t;
      });
      var amount = silver ? t.num : t.num * multiplier;
      l.getChildByName("labNum").getComponent(cc.Label).string = "+" + amount;
      l.active = true;
      cc.tween(l).set({
        y: 40
      }).to(.5, {
        y: 80
      }).call(function () {
        l.active = false;
      }).start();
      this.initView();
      return true;
    }
    return false;
  };
  _ctor.prototype.addTask = function (t) {
    this.ctrGame.gameData.taskInfo.index >= this.ctrGame.gameData.taskInfo.list.length || this.ctrGame.gameData.taskInfo.list[this.ctrGame.gameData.taskInfo.index] == t && (this.ctrGame.gameData.taskInfo.stage = 1, this.initView(), this.ctrGame.saveGame());
  };
  _ctor.prototype.changeFollowMode = function (t) {
    var e = this;
    var n = function () {
      $z1KinghtFallConfig.KinghtFallParameter.FollowMode = t;
      $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getUserData().setFollowMode();
      switch ($z1KinghtFallConfig.KinghtFallParameter.FollowMode) {
        case 1:
          e.btnAgg.getChildByName("ndTag1").active = true;
          e.btnAgg.getChildByName("ndTag2").active = false;
          e.btnAgg.getChildByName("labNum").getComponent(cc.Label).string = e.T($z1KinghtFallTextConfig.KinghtFallTextConfig.Game04);
          break;
        case 2:
          e.btnAgg.getChildByName("ndTag1").active = !e.ctrGame.isAgg;
          e.btnAgg.getChildByName("ndTag2").active = e.ctrGame.isAgg;
          e.btnAgg.getChildByName("labNum").getComponent(cc.Label).string = e.T($z1KinghtFallTextConfig.KinghtFallTextConfig.Game05);
      }
    };
    var changed = $z1KinghtFallConfig.KinghtFallParameter.FollowMode != t;
    if (changed) this.ctrGame.clearArmyOrder();
    n();
    if (changed && t === 2) this.ctrGame.enterSelectiveFollow();
  };
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "btnFollow", undefined);
  _ctor.instance = null;
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "入口信息"
  })], _ctor.prototype, "ndCtrGame", undefined);
  cc__decorate([ccp_property({
    type: $z1KinghtFallGameEffect.default,
    tooltip: "玩家"
  })], _ctor.prototype, "ctrEffect", undefined);
  cc__decorate([ccp_property({
    type: $z1KinghtFallGameUICtrl.default,
    tooltip: "操作界面"
  })], _ctor.prototype, "ctrUI", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "入口信息"
  })], _ctor.prototype, "ndEnemyIcon", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "货币信息"
  })], _ctor.prototype, "ndCoin", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "货币信息"
  })], _ctor.prototype, "ndBuildCoin", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "关卡信息"
  })], _ctor.prototype, "ndLevelInfo", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "开始战斗"
  })], _ctor.prototype, "btnStartFight", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "加金币"
  })], _ctor.prototype, "btnAddCoin", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "集合"
  })], _ctor.prototype, "btnAgg", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "暂停"
  })], _ctor.prototype, "btnSuspend", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "复活"
  })], _ctor.prototype, "btnRevive", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "复活"
  })], _ctor.prototype, "btnReviveBreak", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "暂停"
  })], _ctor.prototype, "btnBuildInfo", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "任务"
  })], _ctor.prototype, "ndTask", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "暂停"
  })], _ctor.prototype, "btnTest", undefined);
  return n = cc__decorate([ccp_ccclass], _ctor);
}($z1BaseUI.default);
exports.default = def_KinghtFallUIGame;
