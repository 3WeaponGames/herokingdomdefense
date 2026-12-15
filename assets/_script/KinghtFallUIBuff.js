var i;
var cc__extends = __extends;
var cc__decorate = __decorate;
var cc__spreadArrays = __spreadArrays;
Object.defineProperty(exports, "__esModule", {
  value: true
});
var $z1BasePlatform = require("BasePlatform");
var $z1BaseUI = require("BaseUI");
var $z1Appcfg = require("Appcfg");
var $z1PlatformSetting = require("PlatformSetting");
var $z1Utils = require("Utils");
var $z1GameTrackDataEvent = require("GameTrackDataEvent");
var $z1PlayerMgr = require("PlayerMgr");
var $z1UIGuide = require("UIGuide");
var $z1KinghtFallConfig = require("KinghtFallConfig");
var $z1KinghtFallTextConfig = require("KinghtFallTextConfig");
var $z1KinghtFallDataMgr = require("KinghtFallDataMgr");
var $z1KinghtFallPlayerMgr = require("KinghtFallPlayerMgr");
var $z1KinghtFallUIGame = require("KinghtFallUIGame");
var cc__decorator = cc._decorator;
var ccp_ccclass = cc__decorator.ccclass;
var ccp_property = cc__decorator.property;

function perkDetailLabel(button, name, y, fontSize) {
  var node = button.getChildByName(name);
  if (node) return node.getComponent(cc.Label);
  node = new cc.Node(name);
  node.setParent(button);
  node.setPosition(0, y);
  var label = node.addComponent(cc.Label);
  label.fontSize = fontSize;
  label.lineHeight = fontSize + 3;
  label.isBold = true;
  label.overflow = cc.Label.Overflow.SHRINK;
  label.enableWrapText = false;
  label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
  label.verticalAlign = cc.Label.VerticalAlign.CENTER;
  node.setContentSize(button.width - 20, fontSize + 9);
  var outline = node.addComponent(cc.LabelOutline);
  outline.width = 2;
  outline.color = cc.Color.BLACK;
  return label;
}

var def_KinghtFallUIBuff = function (t) {
  function _ctor() {
    var e = null !== t && t.apply(this, arguments) || this;
    e.ndItem = null;
    e.ndParent = null;
    e.sprfIconList = [];
    e.sprfBgList = [];
    e.ndTitle = null;
    e.btnRefresh = null;
    e.btnGetAll = null;
    e.callBack = null;
    e.ndItemList = [];
    e.canOutBuff = [];
    e.minQua = 3;
    e.selInfo = [];
    e.isAni = false;
    return e;
  }
  cc__extends(_ctor, t);
  _ctor.prototype._nativeFrame = function (frame) {
    if (!frame || !cc.sys.isNative) return frame;
    var original = frame._original;
    var texture = original ? original._texture : frame.getTexture();
    // JSB can retain blank regions in its dynamic UI atlas after battle/UI
    // transitions. Keep this small modal on the original artwork textures.
    texture.packable = false;
    if (!original) return frame;
    if (!this._nativeSpriteFrames) this._nativeSpriteFrames = new Map();
    if (this._nativeSpriteFrames.has(frame)) return this._nativeSpriteFrames.get(frame);
    var rect = frame.getRect();
    rect.x = original._x; rect.y = original._y;
    // Do not reset a shared source frame: other live UIs may still use its
    // packed UVs/material. Each modal owns only these small frame wrappers.
    var copy = new cc.SpriteFrame(texture, rect, frame.isRotated(), frame.getOffset(), frame.getOriginalSize());
    ["insetLeft", "insetRight", "insetTop", "insetBottom"].forEach(function (key) { copy[key] = frame[key]; });
    this._nativeSpriteFrames.set(frame, copy);
    return copy;
  };
  _ctor.prototype.onLoad = function () {
    t.prototype.onLoad.call(this);
    if (!cc.sys.isNative) return;
    var self = this;
    this.node.getComponentsInChildren(cc.Sprite).forEach(function (sprite) {
      sprite.spriteFrame = self._nativeFrame(sprite.spriteFrame);
    });
  };
  _ctor.prototype.onDestroy = function () {
    if (this._nativeSpriteFrames) {
      this._nativeSpriteFrames.forEach(function (frame) { frame.destroy(); });
      this._nativeSpriteFrames.clear();
    }
    t.prototype.onDestroy.call(this);
  };
  _ctor.prototype.init = function (t) {
    this.callBack = t;
  };
  _ctor.prototype.canChoosePerk = function () {
    return !this.isAni && !this.isclose && !this._decisionPending && !this._decisionCompleted && cc.isValid(this);
  };
  _ctor.prototype.canRerollPerks = function () {
    // A three-card offer already contains every perk in a smaller pool.
    return !this._repeatablePerkPool && this.canOutBuff.length > 3;
  };
  _ctor.prototype.requestPerkChoice = function (choice, success) {
    if (!this.canChoosePerk()) return;
    if (choice === "refresh" && !this.canRerollPerks()) return;
    if (choice === "takeAll" && this.selInfo.length < 2) return;
    var ui = $z1KinghtFallUIGame.default.instance, game = ui && ui.ctrGame;
    if (!game || ui.isclose || game._restartRetired) return;
    var data = game.gameData, cost = game.perkSilverCost(choice);
    if (!cost || !(data.coin >= cost)) return;
    if (choice === "refresh" && !game.perkRefreshesRemaining()) return;
    var self = this, generation = this._resourceGeneration, epoch = game._combatEpoch, round = data.round, attempted = false;
    function current() {
      return !self.isclose && !self._decisionCompleted && generation === self._resourceGeneration && cc.isValid(self, true) &&
        $z1KinghtFallUIGame.default.instance === ui && !ui.isclose && ui.ctrGame === game &&
        !game._restartRetired && game._combatEpoch === epoch && game.gameData === data && data.round === round;
    }
    success(function () {
      if (attempted || !current()) return false;
      attempted = true;
      var pending = self._decisionPending;
      self._decisionPending = true;
      try { return game.spendSilverOnPerk(choice) && current(); }
      finally { if (self._resourceGeneration === generation) self._decisionPending = pending; }
    });
  };
  _ctor.prototype.start = function () {
    var t = this;
    this.initData();
    if (this.canOutBuff.length === 0) {
      var emptyGeneration = this._resourceGeneration;
      this._decisionPending = true;
      this.scheduleOnce(function () {
        if (t.isclose || t._resourceGeneration !== emptyGeneration) return;
        if (!t._endless) {
          var guide = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getGuideData();
          if (guide.getGroupId() === 3 && !require("TutorialFlow").state(guide, 4, 0)) return;
        }
        t.finishDecision(t.callBack, [], emptyGeneration);
      }, 0);
      return;
    }
    this.onRefreshBuff();
    this.initBtnView();
    this.ndItem.active = false;
    var e = function (e) {
      var i = cc.instantiate(n.ndItem);
      i.parent = n.ndParent;
      i.active = true;
      i.setPosition(0, 0);
      n.ndItemList[e] = i;
      n.showItem(e);
      i.on(cc.Node.EventType.TOUCH_END, function () {
        t.clickItem(e);
      }, n);
    };
    var n = this;
    for (var i = 0; i < 3; i++) {
      e(i);
    }
    this.btnRefresh.on(cc.Node.EventType.TOUCH_END, function () {
      if (!t.btnRefresh.getComponent(cc.Button).interactable) return;
      t.requestPerkChoice("refresh", function (commit) {
        if (!commit()) return;
        $z1KinghtFallUIGame.default.instance.initView();
        t.onRefreshBuff();
        t.initBtnView();
        for (var e = 0; e < 3; e++) {
          t.showItem(e);
        }
        t.showAni();
      });
    }, this);
    this.btnGetAll.on(cc.Node.EventType.TOUCH_END, function () {
      if (!t.btnGetAll.getComponent(cc.Button).interactable) return;
      t.requestPerkChoice("takeAll", function (commit) {
        t.isAni = true;
        t._decisionPending = true;
        var selected = t.selInfo.slice(), generation = t._resourceGeneration;
        for (var e = 0; e < t.ndItemList.length; e++) {
          var n = t.ndItemList[e];
          if (0 == e) {
            cc.tween(n).to(.1, {
              scale: 1.2
            }).delay(.1).call(function () {
              if (commit()) t.finishDecision(t.callBack, selected, generation);
              else if (!t.isclose && generation === t._resourceGeneration && cc.isValid(t, true)) {
                t.isAni = false;
                t._decisionPending = false;
                t.initBtnView();
              }
            }).start();
          } else {
            cc.tween(n).to(.1, {
              scale: 1.2
            }).delay(.1).start();
          }
        }
      });
    }, this);
    this.showAni();
    this.startGuide();
  };
  _ctor.prototype.initData = function () {
    var manager = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance();
    var data = $z1KinghtFallUIGame.default.instance.ctrGame.gameData;
    var claimed = new Set(data.buffList.map(function (perk) { return Number(perk.id); }));
    var enabled = require("GameToolsOverrides").perkEnabled;
    var regular = [], repeatable = [];
    this._endless = data.endless;
    function unlocked(requirement) {
      var talents = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getUserData().getTalent();
      return talents.some(function (entry) {
        var talent = entry && entry.isLock && manager.getTalentLevelCfgById(entry.id);
        return talent && talent.kindID == requirement;
      });
    }
    manager.getBuffCfgList().forEach(function (perk) {
      var repeats = perk.Repeatable === true;
      if (!(perk.Weight > 0) || !enabled(perk.ID) || (!repeats && claimed.has(perk.ID)) ||
          (perk.Unlock && !unlocked(perk.Unlock))) return;
      (repeats ? repeatable : regular).push({ id: perk.ID, qua: perk.Quality, weight: perk.Weight });
    });
    this._repeatablePerkPool = regular.length === 0 && repeatable.length > 0;
    this.canOutBuff = this._repeatablePerkPool ? repeatable : regular;
  };
  _ctor.prototype.showAni = function () {
    var t = this;
    this.isAni = true;
    cc.tween(this.ndTitle).set({
      scale: 0
    }).to(.06, {
      scale: 1
    }).start();
    for (var e = 0; e < 3; e++) {
      var n = this.ndItemList[e];
      cc.tween(n).set({
        scale: 0
      }).to(.06 + .18 * e, {
        scale: 1
      }).to(.06, {
        scale: 1.2
      }).to(.06, {
        scale: 1
      }).start();
    }
    cc.tween(this.btnRefresh.parent).set({
      scale: 0
    }).delay(.53).to(.06, {
      scale: 1
    }).to(.06, {
      scale: 1.2
    }).to(.06, {
      scale: 1
    }).call(function () {
      t.isAni = false;
    }).start();
  };
  _ctor.prototype.initEvent = function () {
    this.addEvent($z1KinghtFallConfig.KinghtFallEventName.NewbieGuide, this.startGuide);
    this.addEvent($z1Appcfg.BaseEventName.CloseUI, this.startGuide);
  };
  _ctor.prototype.showPerkOption = function (button, choice) {
    var game = $z1KinghtFallUIGame.default.instance.ctrGame, data = game.gameData;
    var refresh = choice === "refresh", price = game.perkSilverCost(choice);
    var left = refresh ? game.perkRefreshesRemaining() : 0;
    var fitter = button.getComponent("PaddedTextBackground");
    if (fitter) fitter.enabled = false;
    // Keep the prefab's button dimensions when the localized captions change.
    button.setContentSize(224, 92);
    var caption = button.getChildByName("labName");
    caption.active = true;
    caption.setPosition(0, 18);
    var action = caption.getComponent(cc.Label);
    action._manualLocalizedLayout = true;
    action.fontSize = 72;
    action.lineHeight = 78;
    action.overflow = cc.Label.Overflow.SHRINK;
    action.enableWrapText = false;
    caption.setContentSize((button.width - 20) / caption.scaleX, 46 / caption.scaleY);
    button.getChildByName("wg_zy_sp").active = false;
    var language = require("LanguageMgr").LanguageMgr.getInstance();
    language.bindLabel(perkDetailLabel(button, "SilverPrice", -19, 27), "format.perk.silverPrice", [price]);
    if (refresh) {
      var remaining = perkDetailLabel(button, "RefreshesLeft", -button.height / 2 - 16, 23);
      var attemptsKey = left === 1 ? "format.perk.refreshesLeft.one" : "format.perk.refreshesLeft";
      language.bindLabel(remaining, attemptsKey, [left]);
      var timing = perkDetailLabel(button, "GuaranteeTiming", button.height / 2 + 20, 21);
      var untilGuarantee = game.perkRefreshesUntilGuarantee();
      timing.node.active = untilGuarantee <= left && this.canOutBuff.some(function (perk) {
        return perk.qua >= this.minQua && perk.weight > 0;
      }, this);
      if (untilGuarantee === 0) {
        language.bindLabel(timing, "ui.perk.guaranteedThisRoll");
      } else {
        var timingKey = untilGuarantee === 1 ? "format.perk.guaranteeAfterAttempts.one" : "format.perk.guaranteeAfterAttempts";
        language.bindLabel(timing, timingKey, [untilGuarantee]);
      }
    }
    var control = button.getComponent(cc.Button);
    control.enableAutoGrayEffect = true;
    control.interactable = data.coin >= price && (!refresh || left > 0);
  };
  _ctor.prototype.initBtnView = function () {
    this.btnRefresh.active = this.canRerollPerks();
    this.btnGetAll.active = this.selInfo.length > 1;
    if (this.btnGetAll.active) this.showPerkOption(this.btnGetAll, "takeAll");
    if (!this.btnRefresh.active) return;
    this.showPerkOption(this.btnRefresh, "refresh");
    var t = this.btnRefresh.getChildByName("layout1").getChildByName("labQue").getComponent(cc.Label);
    switch (this.minQua) {
      case 2:
        t.node.color = new cc.Color().fromHEX("#1FDDFF");
        t.string = require("LanguageMgr").LanguageMgr.getInstance().t("format.perk.minimumQuality", [this.T($z1KinghtFallTextConfig.KinghtFallTextConfig.GameBuff02)]);
        break;
      case 3:
        t.node.color = new cc.Color().fromHEX("#e95cff");
        t.string = require("LanguageMgr").LanguageMgr.getInstance().t("format.perk.minimumQuality", [this.T($z1KinghtFallTextConfig.KinghtFallTextConfig.GameBuff03)]);
    }
    this._layoutRerollGuarantee();
  };
  _ctor.prototype.lateUpdate = function () {
    this._layoutRerollGuarantee();
  };
  _ctor.prototype._layoutRerollGuarantee = function () {
    if (!this.btnRefresh || !this.btnRefresh.active) return;
    var node = this.btnRefresh.getChildByName("layout1"), timing = this.btnRefresh.getChildByName("GuaranteeTiming");
    node.active = !!(timing && timing.active);
    if (!node.active) return;
    var layout = node.getComponent(cc.Layout);
    var rarity = node.getChildByName("labQue"), caption = node.children[0], suffix = node.children[2];
    var english = require("LanguageMgr").LanguageMgr.getInstance().getCurrentLanguage() === "en";
    suffix.active = !english;
    var children = english ? [caption, rarity] : [caption, rarity, suffix];
    var labels = children.map(function (child) { return child.getComponent(cc.Label); });
    var signature = [english, this.btnRefresh.width].concat(labels.map(function (label) {
      return [label.string, label.node.width, label.node.height, label.overflow, label.enableWrapText].join(":");
    })).join(":");
    if (signature === this._guaranteeLayoutSignature) return;
    labels.forEach(function (label) {
      label.fontSize = english ? 52 : 67;
      label.lineHeight = english ? 58 : 78;
      label.overflow = cc.Label.Overflow.NONE;
      label.enableWrapText = false;
      label._forceUpdateRenderData();
      label.node.y = 0;
    });
    layout.type = cc.Layout.Type.HORIZONTAL;
    layout.spacingX = english ? 10 : 0;
    node.height = Math.max.apply(null, children.map(function (child) { return child.height; }));
    layout.updateLayout();
    node.scale = Math.min(.5, this.btnRefresh.width / Math.max(1, node.width));
    node.x = 0;
    node.y = timing.y + timing.height / 2 + 2 + node.height * Math.abs(node.scaleY) / 2;
    this._guaranteeLayoutSignature = signature;
  };
  _ctor.prototype.onRefreshBuff = function () {
    var e = this;
    var game = $z1KinghtFallUIGame.default.instance.ctrGame;
    var n = cc__spreadArrays(this.canOutBuff);
    this.selInfo = [];
    var i = function (t) {
      e.selInfo.push(t);
      for (var i = 0; i < n.length; i++) {
        if (n[i].id == t) {
          n.splice(i, 1);
          break;
        }
      }
    };
    if (game.perkRefreshesUntilGuarantee() === 0) {
      var epicOrBetter = n.filter(function (perk) { return perk.qua >= e.minQua; });
      var guaranteed = $z1Utils.Utils.weight_rand(epicOrBetter);
      if (guaranteed) i(guaranteed.id);
    }
    for (; this.selInfo.length < 3 && n.length > 0;) {
      var selected = $z1Utils.Utils.weight_rand(n);
      if (!selected) break;
      i(selected.id);
    }
    this.selInfo.sort(function () {
      return Math.random() - .5;
    });
  };
  _ctor.prototype.showItem = function (t) {
    var e = this.ndItemList[t];
    // A reroll keeps the panel alive, so BaseUI's panel-generation guard alone
    // cannot stop an older icon load from replacing the newly offered perk.
    var request = e._perkIconRequest = (e._perkIconRequest || 0) + 1;
    var selected = this.selInfo[t], itemIndex = t, generation = this._resourceGeneration;
    if (this.selInfo[t]) {
      var n = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getBuffCfgById(this.selInfo[t]);
      var i = e.getChildByName("spAniBg").getComponent(sp.Skeleton);
      var a = e.getChildByName("spAniIcon");
      var o = e.getChildByName("sprIcon").getComponent(cc.Sprite);
      var s = e.getChildByName("labInfo").getComponent(cc.RichText);
      e.getChildByName("sprBg").getComponent(cc.Sprite).spriteFrame = this._nativeFrame(this.sprfBgList[n.Quality - 1]);
      e.getChildByName("sprIocnBg").getComponent(cc.Sprite).spriteFrame = this._nativeFrame(this.sprfIconList[n.Quality - 1]);
      switch (n.Quality) {
        case 1:
        case 2:
          i.node.active = false;
          a.active = false;
          break;
        case 3:
          i.node.active = true;
          i.setSkin("zise");
          a.active = true;
          break;
        case 4:
          i.node.active = true;
          i.setSkin("jinse");
          a.active = true;
      }
      this.loadSpriteFrame($z1KinghtFallConfig.KinghtFallBundelName.IconBuff, n.Image, function (t) {
        if (this.isclose || generation !== this._resourceGeneration || this.ndItemList[itemIndex] !== e ||
            e._perkIconRequest !== request || this.selInfo[itemIndex] !== selected ||
            cc.isValid && (!cc.isValid(this, true) || !cc.isValid(e, true) || !cc.isValid(o, true) ||
              o.node && !cc.isValid(o.node, true))) return;
        o.spriteFrame = this._nativeFrame(t);
      }.bind(this));
      var l = [];
      for (var c = 0; c < n.Pamer.length; c++) {
        if (n.isPerecentage && n.isPerecentage[c]) {
          l.push(Math.ceil(1e4 * n.Pamer[c] / 100) + "%");
        } else {
          l.push("" + n.Pamer[c]);
        }
      }
      s.string = require("LanguageMgr").LanguageMgr.getInstance().format("<b><outline color=#000000 width=4>{0}</outline></b>", [$z1Utils.Utils.StringFormat.apply($z1Utils.Utils, cc__spreadArrays([n.Describe], l))]);
    } else {
      e.active = false;
    }
  };
  _ctor.prototype.clickItem = function (t) {
    var e = this;
    if (this.canChoosePerk() && this.selInfo[t] !== undefined) {
      this.isAni = true;
      this._decisionPending = true;
      var selected = this.selInfo[t], generation = this._resourceGeneration;
      for (var n = 0; n < this.ndItemList.length; n++) {
        var i = this.ndItemList[n];
        if (t == n) {
          cc.tween(i).to(.1, {
            scale: 1.2
          }).delay(.1).call(function () {
            e.finishDecision(e.callBack, [selected], generation);
          }).start();
        } else {
          cc.tween(i).to(.1, {
            scaleX: 0
          }).start();
        }
      }
    }
  };
  _ctor.prototype.startGuide = function () {
    if (this._endless) return;
    var flow = require("TutorialFlow");
    if (!flow.active(this) || this._tutorialOpen) return;
    if ($z1PlatformSetting.PlatformSetting.currentPlatform != $z1BasePlatform.Platform.WEB_LINK) {
      var t = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getGuideData().getGroupId();
      var e = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getGuideCfgById(t);
      if (!(e.length <= 0)) {
        var n;
        var i = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getGuideData().getStepId();
        var a = e[i];
        if (!a) return;
        switch (t) {
          case 3:
            (n = new $z1UIGuide.GuildCfg()).isWeek = !!a.Close;
            n.showHand = a.Finger;
            n.hideMask = !a.Mask;
            n.tipstring = a.Describe;
            n.showAni = !!a.ShowKing;
            switch (i) {
              case 0:
                n.distNode = this.ndParent;
                n.deviationTipsAll = cc.v2(0, a.Offset || 0);
                n.lightType = 1;
                $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.guide9);
            }
        }
        if (n) {
          flow.present(this, $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getGuideData(), t, i, e, n);
        }
      }
    }
  };
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "ndItem", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "ndParent", undefined);
  cc__decorate([ccp_property([cc.SpriteFrame])], _ctor.prototype, "sprfIconList", undefined);
  cc__decorate([ccp_property([cc.SpriteFrame])], _ctor.prototype, "sprfBgList", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "ndTitle", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "btnRefresh", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "btnGetAll", undefined);
  return cc__decorate([ccp_ccclass], _ctor);
}($z1BaseUI.default);
exports.default = def_KinghtFallUIBuff;
