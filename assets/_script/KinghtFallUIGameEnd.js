var i;
var cc__extends = __extends;
var cc__decorate = __decorate;
Object.defineProperty(exports, "__esModule", {
  value: true
});
var $z1BaseUI = require("BaseUI");
var $z1AudioMgr = require("AudioMgr");
var $z1PoolMgr = require("PoolMgr");
var $z1SdkMgr = require("SdkMgr");
var $z1UIMgr = require("UIMgr");
var $z1Config = require("Config");
var $z1GameTrackDataEvent = require("GameTrackDataEvent");
var $z1PlayerMgr = require("PlayerMgr");
var $z1KinghtFallConfig = require("KinghtFallConfig");
var $z1KinghtFallEnum = require("KinghtFallEnum");
var $z1KinghtFallDataMgr = require("KinghtFallDataMgr");
var $z1KinghtFallPlayerMgr = require("KinghtFallPlayerMgr");
var $z1KinghtFallModle = require("KinghtFallModle");
var $z1KinghtFallUtilLayout = require("KinghtFallUtilLayout");
var $z1KinghtFallItemGood = require("KinghtFallItemGood");
var $z1KinghtFallUIGame = require("KinghtFallUIGame");
var EarnedAds = require("GlobalAdReward");
var cc__decorator = cc._decorator;
var ccp_ccclass = cc__decorator.ccclass;
var ccp_property = cc__decorator.property;
function defeatLabel(parent, name, key, size, display, params) {
  var node = new cc.Node(name);
  node.parent = parent;
  var label = node.addComponent(cc.Label);
  label._localizedFontRole = display ? "display" : "body";
  if (display) label._uiTypography = { fontRole: "display", outlineWidth: 3, outlineColor: "#122230", shadowDepth: 2 };
  label.fontSize = size;
  label.lineHeight = size + 7;
  label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
  label.verticalAlign = cc.Label.VerticalAlign.CENTER;
  label.overflow = cc.Label.Overflow.SHRINK;
  label.enableWrapText = true;
  require("LanguageMgr").LanguageMgr.getInstance().bindLabel(label, key, params);
  return node;
}
var def_KinghtFallUIGameEnd = function (t) {
  function _ctor() {
    var e = null !== t && t.apply(this, arguments) || this;
    e.spAni = null;
    e.ndReward = null;
    e.btnBreak = null;
    e.btnNewGame = null;
    e.btnVideo = null;
    e.isWin = false;
    e.getSkillList = [];
    e.index = 0;
    e.canAni = false;
    e.time = 0;
    return e;
  }
  cc__extends(_ctor, t);
  _ctor.prototype.lateUpdate = function () {
    require("BattleResultTitle").sync(this, this.spAni, this.btnBreak, this.isWin);
    this._layoutRewards();
    if (this._defeatActions && this._defeatActions.panel.active && !this.isclose) this._layoutDefeatActions();
  };
  _ctor.prototype._layoutRewards = function () {
    if (!this._rewardNodes || !this.node || this.isclose) return;
    var layout = require("BattleRewardLayout"), count = Math.max(this.getSkillList.length, this._rewardNodes.length), rects = [];
    for (var i = 0; i < count; i++) {
      var node = this._rewardNodes[i], item = node && node.getComponent($z1KinghtFallItemGood.default);
      var label = item && item.labNum, outline = label && cc.LabelOutline && label.node.getComponent(cc.LabelOutline);
      rects.push(node ? layout.measure(node, label, outline && outline.width) : { minX: -47.5, maxX: 47.5, minY: -47.5, maxY: 47.5 });
    }
    var maximum = Math.max(200, Math.min(660, (this.node.width || 750) - 80));
    var signature = JSON.stringify([maximum, rects]);
    if (signature === this._rewardLayoutSignature) return;
    this._rewardLayoutSignature = signature;
    var result = layout.arrange(rects, maximum, 28);
    this.ndReward.node.setContentSize(result.width, result.height);
    this._rewardNodes.forEach(function (node, index) { if (node) node.setPosition(result.positions[index]); });
  };
  _ctor.prototype.init = function (e, testChallengeMask) {
    t.prototype.init.call(this);
    this.isWin = e;
    this._testChallengeMask = testChallengeMask;
  };
  _ctor.prototype.start = function () {
    var t = this;
    this.initData();
    var controller = $z1KinghtFallUIGame.default.instance.ctrGame;
    this.settlement = controller._battleSettlement || $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getGameData().beginSettlement(this.getSkillList, controller.gameData.levelCfg.Level, this.challengeMask, this.isWin);
    controller._battleSettlement = this.settlement;
    if (this.isWin && cc.view) require("StageStarPresentation").showResult(this, controller.gameData.levelCfg, this.settlement.challengeMask);
    this.finished = false;
    this.adPending = false;
    this.ndReward.init(this.getSkillList.length);
    this.initBtnView(false);
    this.initBtnEvent();
    $z1AudioMgr.AudioMgr.getInstance().stopMusic($z1KinghtFallConfig.KinghtFallParameter.BGMusic);
    if (this.isWin) {
      $z1AudioMgr.AudioMgr.getInstance().playEffectFree($z1KinghtFallConfig.KinghtFallAudioId.game_success, undefined, undefined, { owner: this, game: this });
      var e = this.spAni.setAnimation(0, "victory_appear", false);
      this.spAni.addAnimation(0, "victory_idle", true);
      this.spAni.setTrackCompleteListener(e, function () {
        t.canAni = true;
      });
    } else {
      $z1AudioMgr.AudioMgr.getInstance().playEffectFree($z1KinghtFallConfig.KinghtFallAudioId.game_fail, undefined, undefined, { owner: this, game: this });
      e = this.spAni.setAnimation(0, "fail_appear", false);
      this.spAni.addAnimation(0, "fail_idle", true);
      this.spAni.setTrackCompleteListener(e, function () {
        t.canAni = true;
      });
    }
  };
  _ctor.prototype.onClose = function () {
    $z1AudioMgr.AudioMgr.getInstance().stopOwnedEffects(this);
  };
  _ctor.prototype.onDestroy = function () {
    try { this.onClose(); }
    finally { t.prototype.onDestroy.call(this); }
  };
  _ctor.prototype.initData = function () {
    var t;
    var e = this;
    var controller = $z1KinghtFallUIGame.default.instance.ctrGame;
    var n = controller.gameData.levelCfg;
    var testClear = this.isWin && Number.isInteger(this._testChallengeMask);
    var i = testClear ? n.WaveCfg.length : controller.gameData.round;
    this.getSkillList = [];
    this.challengeMask = 0;
    var a = function (t, n) {
      var i = true;
      for (var a = 0; a < e.getSkillList.length; a++) {
        var o = e.getSkillList[a];
        if (o.id == t) {
          o.num += n;
          i = false;
          break;
        }
      }
      if (i) {
        var r = new $z1KinghtFallModle.KinghtFallRewardItem();
        r.id = t;
        r.num = n;
        e.getSkillList.push(r);
      }
    };
    for (var o = 0; o < i; o++) {
      var r = n.WaveCfg[o];
      for (var s = 0; s < r.WaveReward.length; s++) {
        var l = r.WaveReward[s];
        var c = l[1];
        if (l[0] == $z1KinghtFallEnum.KinghtFallEnumGoodsCfg.Coin) {
          var h = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getUserData().getTreasureLevel($z1KinghtFallEnum.KinghtFallEnumTreasureEnum.EmblemOfWealth);
          if (h) {
            var g = null === (t = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getTreasureCfgById($z1KinghtFallEnum.KinghtFallEnumTreasureEnum.EmblemOfWealth).levelInfo[h.level - 1]) || undefined === t ? undefined : t.param;
            g && (c += Math.floor(c * g[0]));
          }
        }
        a(l[0], c);
      }
    }
    if (testClear) {
      this.challengeMask = this._testChallengeMask;
    } else if (this.isWin) {
      var u = 0;
      var d = controller.gameTag;
      for (var p = $z1KinghtFallEnum.KinghtFallEnumLevelChalType.Pass; p < $z1KinghtFallEnum.KinghtFallEnumLevelChalType.MAX; p++) {
        1 != d[p] && (u += 1 << p - 1);
      }
      this.challengeMask = u;
    }
  };
  _ctor.prototype.update = function (t) {
    if (this.canAni && (this.time -= t, this.time <= 0)) {
      if (this.index == this.getSkillList.length) {
        this.canAni = false;
        return void this.initBtnView(true);
      }
      var e = this.getSkillList[this.index];
      this.time = this.aniNormal(e, this.index);
      this.index++;
      this.index == this.getSkillList.length && (this.time = 1);
    }
  };
  _ctor.prototype.initBtnView = function (visible) {
    this.btnBreak.active = visible;
    this.btnVideo.active = visible && this.isWin;
    this.btnNewGame.active = false;
    if (visible && this.isWin) this.btnBreak.x = -this.btnVideo.x;
    if (visible && !this.isWin) {
      this._showDefeatActions();
      this._layoutDefeatActions();
    }
    if (this._defeatActions) this._defeatActions.panel.active = visible && !this.isWin;
  };
  _ctor.prototype._showDefeatActions = function () {
    if (this._defeatActions) return;
    var panel = new cc.Node("DefeatActions");
    panel.parent = this.btnBreak.parent;
    var tip = defeatLabel(panel, "StrengthTip", "battle.defeat.strengthTip", 30, false);
    tip.color = cc.color("#fff3dc");
    var blue = this.btnBreak.getComponent(cc.Sprite).spriteFrame;
    var green = this.btnNewGame.getComponent(cc.Sprite).spriteFrame;
    var handlers = this._defeatHandlers;
    var buttons = ["equipment", "lobby", "restart"].map(function (action, index) {
      var node = new cc.Node(action);
      node.parent = panel;
      var sprite = node.addComponent(cc.Sprite);
      sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
      sprite.type = cc.Sprite.Type.SLICED;
      sprite.spriteFrame = index === 0 ? green : blue;
      var button = node.addComponent(require("BaseButton").BaseButton);
      button.transition = cc.Button.Transition.SCALE;
      button.zoomScale = .96;
      node.on(cc.Node.EventType.TOUCH_END, handlers[action]);
      return { node: node, caption: defeatLabel(node, "Caption", "battle.defeat." + action, 28, true) };
    });
    var cost = parseInt($z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getParamsCfgById($z1KinghtFallEnum.KinghtFallEnumParameterCfg.StaminaCost), 10);
    var costLabel = defeatLabel(buttons[2].node, "EnergyCost", "battle.defeat.energyCost", 20, false, [cost]);
    costLabel.color = cc.color("#153750");
    this._defeatActions = { panel: panel, tip: tip, buttons: buttons, costLabel: costLabel, cost: cost };
  };
  _ctor.prototype._layoutDefeatActions = function () {
    var view = this._defeatActions, parent = this.btnBreak.parent;
    var origin = cc.view.getVisibleOrigin(), size = cc.view.getVisibleSize();
    var safe = cc.sys.getSafeAreaRect ? cc.sys.getSafeAreaRect() : { x: origin.x, y: origin.y, width: size.width, height: size.height };
    var min = parent.convertToNodeSpaceAR(cc.v2(Math.max(origin.x, safe.x), Math.max(origin.y, safe.y)));
    var max = parent.convertToNodeSpaceAR(cc.v2(Math.min(origin.x + size.width, safe.x + safe.width), Math.min(origin.y + size.height, safe.y + safe.height)));
    var availableWidth = Math.max(1, max.x - min.x - 48);
    var width = Math.max(240, Math.min(660, availableWidth));
    var rewards = this.ndReward.node, rewardsBottom = rewards.y - rewards.height * rewards.anchorY * Math.abs(rewards.scaleY);
    var center = (min.x + max.x) / 2, top = Math.min(-parent.height / 2, rewardsBottom) - 18, bottom = min.y + 30;
    var tipHeight = 88, buttonHeight = 86, gap = 12, continueGap = 24;
    var controlsHeight = tipHeight + gap + buttonHeight + continueGap;
    var scale = Math.min(1, availableWidth / Math.max(width, this.btnBreak.width),
      Math.max(1, top - bottom) / (controlsHeight + this.btnBreak.height));
    var signature = [width, center, top, scale, this.btnBreak.height].join(":");
    if (signature === view.signature) return;
    view.signature = signature;
    view.panel.setPosition(center, top);
    view.panel.setScale(scale);
    view.tip.setContentSize(width, tipHeight);
    view.tip.setPosition(0, -tipHeight / 2);
    var buttonWidth = (width - 2 * gap) / 3;
    view.buttons.forEach(function (entry, index) {
      entry.node.setContentSize(buttonWidth, buttonHeight);
      entry.node.setPosition((index - 1) * (buttonWidth + gap), -tipHeight - gap - buttonHeight / 2);
      entry.caption.setContentSize(buttonWidth - 18, index === 2 ? 42 : buttonHeight - 12);
      entry.caption.y = index === 2 ? 14 : 1;
    });
    view.costLabel.setContentSize(buttonWidth - 18, 25);
    view.costLabel.y = -20;
    this.btnBreak.setScale(scale);
    this.btnBreak.setPosition(center, top - (controlsHeight + this.btnBreak.height / 2) * scale);
  };
  _ctor.prototype.aniNormal = function (t, e) {
    var n = this;
    var i = function (i) {
      i.setParent(n.ndReward.node);
      var a = n.ndReward.getPos(e);
      i.setPosition(a);
      i.active = true;
      i.setScale(1);
      i.getComponent($z1KinghtFallItemGood.default).initView(t);
      if (!n._rewardNodes) n._rewardNodes = [];
      n._rewardNodes[e] = i;
      n._rewardLayoutSignature = null;
      n._layoutRewards();
      cc.tween(i).set({
        opacity: 0
      }).to(.3, {
        opacity: 255
      }).start();
    };
    var a = $z1PoolMgr.PoolMgr.getInstance().getNode($z1KinghtFallConfig.KinghtFallPoolName.ItemGood);
    if (a) {
      i(a);
    } else {
      this.loadPrefab($z1KinghtFallConfig.KinghtFallBundelName.IconGood, $z1KinghtFallConfig.KinghtFallPrefabName.ItemGood, function (t) {
        a = $z1PoolMgr.PoolMgr.getInstance().getNodeFromPrefab($z1KinghtFallConfig.KinghtFallPoolName.ItemGood, t, 10);
        i(a);
      });
    }
    return .15;
  };
  _ctor.prototype.initBtnEvent = function () {
    var t = this;
    var manager = $z1UIMgr.UIMgr.getInstance(), fromId = this.fromId;
    var battleUI = manager.getUIById(fromId), battleNode = battleUI && battleUI.node;
    var battleGeneration = battleUI && battleUI._resourceGeneration, controller = battleUI && battleUI.ctrGame;
    var epoch = controller && controller._combatEpoch, battleData = controller && controller.gameData;
    function ownsBattle() {
      return battleUI && !battleUI.isclose && manager.getUIById(fromId) === battleUI && battleUI.node === battleNode &&
          battleUI._resourceGeneration === battleGeneration && battleUI.ctrGame === controller &&
          (!controller || controller._combatEpoch === epoch && controller.gameData === battleData) &&
          (!cc.isValid || cc.isValid(battleUI, true) && cc.isValid(battleNode, true));
    }
    function closeBattle() { if (ownsBattle()) manager.closeUI(battleNode); }
    function canChoose() { return !t.isclose && !t.finished && !t.adPending; }
    function returnToLobby() {
      if (!canChoose()) return false;
      t.finished = true;
      closeBattle();
      if (!t.isclose) t.closeUI();
      return true;
    }
    this.btnBreak.on(cc.Node.EventType.TOUCH_END, returnToLobby, this);
    this.btnVideo.on(cc.Node.EventType.TOUCH_END, function () {
      if (t.isclose || t.finished) return;
      var pending = EarnedAds.get(t, "_victoryAdReward");
      if (pending) { pending.retry(); return; }
      if (t.adPending) return;
      var player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance(), game = player.getGameData();
      var settlement = EarnedAds.clone(t.settlement), stage = player.getUserData().getMaxStage(), tracked = false;
      t.adPending = true;
      var request = EarnedAds.create(t, "_victoryAdReward", player, function () {
        var receipt = player.getUserData().data.battleSettlement, pending = game.data.pendingSettlement;
        // Keep settleBattle's exact newer-run/receipt gate. An obsolete offer
        // finishes silently rather than retaining an earned retry forever.
        if (game.data.levelNum >= 0 || !receipt || receipt.id !== settlement.id || pending && pending.id !== settlement.id) return { done: true, show: false };
        if (game.settleBattle(settlement, 2) === false) return false;
        if (!tracked) {
          tracked = true;
          $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.win_double);
          $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.pay_win_double_Y, stage);
        }
        return { done: true };
      }, function (_, current) {
        t.finished = true;
        t.adPending = false;
        closeBattle();
        if (current()) t.closeUI();
      }, function () { if (request.isUI()) t.adPending = false; });
      if (!request) { t.adPending = false; return; }
      function cancel() { request.cancel(); if (!request.earned && request.isUI()) t.adPending = false; }
      try { $z1SdkMgr.SdkMgr.getInstance().playVideo($z1SdkMgr.AdType.AdFreeTime, request.earn, cancel, "battle.victory.double"); }
      catch (error) { cancel(); throw error; }
    }, this);
    if (!this.isWin) this._defeatHandlers = {
      equipment: function () {
        if (!canChoose() || !ownsBattle()) return;
        var home = manager.getUIById($z1KinghtFallConfig.KinghtFallUIID.UIHome);
        var tab = home && !home.isclose && home.togCon && home.togCon.toggleItems[0];
        if (!tab) return;
        if (!home.isLock(0)) returnToLobby();
        tab.isChecked = true;
        home.showView(tab);
      },
      lobby: returnToLobby,
      restart: function () {
        if (!canChoose() || !ownsBattle()) return;
        var dialog = battleUI._battleDialog;
        if (!dialog || dialog.node !== t.node || !dialog.isCurrent()) return;
        var player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance(), cost = t._defeatActions.cost;
        if (player.getUserData().getPowerNum() < cost) {
          manager.openUI($z1KinghtFallConfig.KinghtFallUIID.UIAddStrength, $z1Config.UIID.UINONE);
          return;
        }
        t.finished = true;
        if (!battleUI.restartPausedBattle(dialog, "stage", undefined, { cost: cost })) t.finished = false;
      }
    };
  };
  cc__decorate([ccp_property(sp.Skeleton)], _ctor.prototype, "spAni", undefined);
  cc__decorate([ccp_property($z1KinghtFallUtilLayout.KinghtFallUtilLayout)], _ctor.prototype, "ndReward", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "兑换码"
  })], _ctor.prototype, "btnBreak", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "兑换码"
  })], _ctor.prototype, "btnNewGame", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "兑换码"
  })], _ctor.prototype, "btnVideo", undefined);
  return cc__decorate([ccp_ccclass], _ctor);
}($z1BaseUI.default);
exports.default = def_KinghtFallUIGameEnd;
