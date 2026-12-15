var i;
var cc__extends = __extends;
var cc__decorate = __decorate;
Object.defineProperty(exports, "__esModule", {
  value: true
});
var $z1BaseUI = require("BaseUI");
var $z1SdkMgr = require("SdkMgr");
var cc__decorator = cc._decorator;
var ccp_ccclass = cc__decorator.ccclass;
var ccp_property = cc__decorator.property;
var def_KinghtFallUIVideoTips = function (t) {
  function _ctor() {
    var e = null !== t && t.apply(this, arguments) || this;
    e.labTitle = null;
    e.sprIcon = null;
    e.sprfIconList = [];
    e.labInfo = null;
    e.btnClose = null;
    e.btnVideo = null;
    e.type = 0;
    e.callBack = null;
    e.typeInfo = [{
      name: "[[loc:data.soldiercfg.90001.name]]",
      info: "[[loc:script.kinghtfalluivideotips.text.25]]"
    }, {
      name: "[[loc:data.soldiercfg.90001.name]]",
      info: "[[loc:script.kinghtfalluivideotips.text.25]]"
    }, {
      name: "[[loc:data.soldiercfg.90001.name]]",
      info: "[[loc:script.kinghtfalluivideotips.text.25]]"
    }, {
      name: "[[loc:data.soldiercfg.90001.name]]",
      info: "[[loc:script.kinghtfalluivideotips.text.25]]"
    }, {
      name: "[[loc:script.kinghtfalluivideotips.text.36]]",
      info: "[[loc:script.kinghtfalluivideotips.text.37]]"
    }, {
      name: "[[loc:script.kinghtfalluivideotips.text.39]]",
      info: "[[loc:script.kinghtfalluivideotips.text.40]]"
    }, {
      name: "[[loc:data.goodscfg.2008.name]]",
      info: "[[loc:script.kinghtfalluivideotips.text.43]]"
    }, {
      name: "[[loc:script.kinghtfalluivideotips.text.45]]",
      info: "[[loc:script.kinghtfalluivideotips.text.46]]"
    }, {
      name: "[[loc:script.kinghtfalluivideotips.text.48]]",
      info: "[[loc:script.kinghtfalluivideotips.text.49]]"
    }];
    return e;
  }
  cc__extends(_ctor, t);
  _ctor.prototype.init = function (t, e, placement, details) {
    this.type = t;
    this.callBack = e;
    this.placement = placement;
    this.treasure = details && details.rewards ? details : null;
    this.amount = details && details.amount;
  };
  _ctor.prototype.start = function () {
    var t = this;
    var language = require("LanguageMgr").LanguageMgr.getInstance();
    this.labTitle._manualLocalizedLayout = true;
    this.labTitle.overflow = cc.Label.Overflow.SHRINK;
    this.labTitle.enableWrapText = false;
    this.labTitle.node.setContentSize(518, 90);
    this.labTitle.fontSize = 54;
    this.labTitle.lineHeight = 64;
    this.labInfo._manualLocalizedLayout = true;
    this.labInfo.node.scale = 1;
    this.labInfo.node.color = cc.color("#483a31");
    this.labInfo.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
    this.labInfo.maxWidth = 480;
    this.labInfo.fontSize = 28;
    this.labInfo.lineHeight = 34;
    if (this.treasure) {
      this.showTreasureDetails();
    } else {
      this.labTitle.string = this.T(this.typeInfo[this.type - 1].name);
      this.sprIcon.spriteFrame = this.sprfIconList[this.type - 1];
      if (this.placement === "battle.map.silver" && Number.isFinite(this.amount)) {
        language.bindLabel(this.labInfo, "ui.ad.map.silver", [this.amount]);
      } else {
        language.bindLabel(this.labInfo, this.typeInfo[this.type - 1].info);
      }
    }
    this.setActionLabel(this.btnClose, "loading.cancel");
    this.setActionLabel(this.btnVideo, "ui.ad.watch");
    this.btnClose.on(cc.Node.EventType.TOUCH_END, function () {
      t.finishDecision(t.callBack, false);
    }, this);
    this.btnVideo.on(cc.Node.EventType.TOUCH_END, function () {
      if (t.isclose || t._decisionCompleted || t._decisionPending) return;
      t._decisionPending = true;
      var generation = t._resourceGeneration;
      var current = function () {
        return cc.isValid(t, true) && !t.isclose && generation === t._resourceGeneration &&
          (!t.treasure || t.treasure.isCurrent());
      };
      if (!current()) {
        t.finishDecision(t.callBack, false, generation);
        return;
      }
      $z1SdkMgr.SdkMgr.getInstance().playVideo($z1SdkMgr.AdType.AdFreeTime, function () {
        if (generation === t._resourceGeneration) t._decisionPending = false;
        t.finishDecision(t.callBack, true, generation);
      }, function () {
        if (generation === t._resourceGeneration) t._decisionPending = false;
        if (!current()) t.finishDecision(t.callBack, false, generation);
      }, t.placement || "battle.offer.confirm", { isCurrent: current });
    }, this);
  };
  _ctor.prototype.onClose = function () {
    if (!this._decisionCompleted && this.callBack) this.callBack(false);
  };
  _ctor.prototype.setActionLabel = function (button, key) {
    var label = button.getChildByName("labName").getComponent(cc.Label);
    var icon = button.getChildByName("wg_zy_sp");
    if (icon) icon.x = -76;
    label._manualLocalizedLayout = true;
    label.node.scale = 1;
    label.node.setPosition(icon ? 25 : 0, 0);
    label.node.setContentSize(icon ? 144 : 196, 74);
    label.fontSize = 40;
    label.lineHeight = 48;
    label.enableWrapText = false;
    label.overflow = cc.Label.Overflow.SHRINK;
    require("LanguageMgr").LanguageMgr.getInstance().bindLabel(label, key);
  };
  _ctor.prototype.showTreasureDetails = function () {
    var language = require("LanguageMgr").LanguageMgr.getInstance();
    language.bindLabel(this.labTitle, "ui.ad.treasure.title");
    this.sprIcon.node.active = false;
    this.labInfo.node.setPosition(0, 126);
    this.labInfo.fontSize = 26;
    this.labInfo.lineHeight = 31;
    var remaining = this.treasure.adsRemaining;
    language.bindLabel(this.labInfo, remaining === 1 ? "ui.ad.treasure.details" : "ui.ad.treasure.progress", [remaining]);

    var frame = new cc.Node("PossibleRelics");
    frame.parent = this.sprIcon.node.parent;
    frame.setContentSize(464, 168);
    frame.setPosition(0, -5);
    var view = new cc.Node("View");
    view.parent = frame;
    view.setContentSize(frame.width, frame.height);
    view.addComponent(cc.Mask).type = cc.Mask.Type.RECT;
    var content = new cc.Node("Content");
    content.parent = view;
    content.anchorY = 1;
    content.y = view.height / 2;
    var rewards = [null].concat(this.treasure.rewards);
    content.setContentSize(view.width, Math.max(view.height, rewards.length * 38));
    rewards.forEach(function (reward, index) {
      var row = new cc.Node("Reward");
      row.parent = content;
      row.y = -19 - index * 38;
      row.color = cc.color("#483a31");
      var label = row.addComponent(cc.Label);
      label.fontSize = 23;
      label.lineHeight = 28;
      label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
      label.overflow = cc.Label.Overflow.SHRINK;
      label.enableWrapText = false;
      row.setContentSize(content.width - 8, 36);
      if (!reward) language.bindLabel(label, "ui.ad.treasure.rune");
      else if (reward.conversion) {
        language.bindLabel(label, "ui.ad.treasure.conversion", [reward.name, reward.conversion.amount, reward.conversion.name]);
      } else language.bindLabel(label, reward.name);
    });
    var scroll = frame.addComponent(cc.ScrollView);
    scroll.content = content;
    scroll.horizontal = false;
    scroll.scrollToTop(0);
  };
  cc__decorate([ccp_property(cc.Label)], _ctor.prototype, "labTitle", undefined);
  cc__decorate([ccp_property(cc.Sprite)], _ctor.prototype, "sprIcon", undefined);
  cc__decorate([ccp_property([cc.SpriteFrame])], _ctor.prototype, "sprfIconList", undefined);
  cc__decorate([ccp_property(cc.RichText)], _ctor.prototype, "labInfo", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "btnClose", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "btnVideo", undefined);
  return cc__decorate([ccp_ccclass], _ctor);
}($z1BaseUI.default);
exports.default = def_KinghtFallUIVideoTips;
