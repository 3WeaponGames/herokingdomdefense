var i;
var cc__extends = __extends;
var cc__decorate = __decorate;
Object.defineProperty(exports, "__esModule", {
  value: true
});
var $z1BaseUI = require("BaseUI");
var $z1Appcfg = require("Appcfg");
var cc__decorator = cc._decorator;
var ccp_ccclass = cc__decorator.ccclass;
var ccp_property = cc__decorator.property;
var def_UITouch = function (t) {
  function _ctor() {
    var e = null !== t && t.apply(this, arguments) || this;
    e.touchNode = null;
    e.needEffect = true;
    e.ndMask = null;
    e.ndAd = null;
    e.touchNodes = [];
    return e;
  }
  cc__extends(_ctor, t);
  _ctor.prototype.onLoad = function () {
    var t = this;
    this.addEvent($z1Appcfg.BaseEventName.blocktouch, this.onBlockTouch);
    this.node.on(cc.Node.EventType.TOUCH_START, function (e) {
      if (t.needEffect) {
        var n;
        if (t.touchNodes.length > 0) {
          (n = t.touchNodes.pop()).active = true;
          n.getComponent(cc.Animation).play();
        } else {
          (n = cc.instantiate(t.touchNode)).active = true;
          n.parent = t.node;
        }
        var i = t.node.convertToNodeSpaceAR(e.getLocation());
        n.setPosition(i);
        t.scheduleOnce(function () {
          n.active = false;
          t.touchNodes.push(n);
        }, .5);
      }
    });
    this.node._touchListener.setSwallowTouches(false);
    this.ndMask.active = false;
    this.ndAd.active = false;
    this.addEvent($z1Appcfg.BaseEventName.ShowTransition, this.onShowTransition);
  };
  _ctor.prototype.onBlockTouch = function (t, owner) {
    this._inputOwners = this._inputOwners || new Set();
    owner = owner || "legacy";
    if (t) this._inputOwners.delete(owner);
    else this._inputOwners.add(owner);
    this.node._touchListener.setSwallowTouches(this._inputOwners.size > 0);
  };
  _ctor.prototype.cancelTransition = function (generation) {
    if (generation !== undefined && generation !== (this._transitionGeneration || 0)) return false;
    this._transitionGeneration = (this._transitionGeneration || 0) + 1;
    cc.Tween.stopAllByTarget(this.ndMask);
    this.ndMask.active = false;
    this.onBlockTouch(true, "transition");
    return true;
  };
  _ctor.prototype.onShowTransition = function (t, e) {
    var n = this;
    var generation = this._transitionGeneration = (this._transitionGeneration || 0) + 1;
    cc.Tween.stopAllByTarget(this.ndMask);
    this.ndMask.active = true;
    var i = this.ndMask.getComponent(cc.Mask).spriteFrame.getOriginalSize();
    this.onBlockTouch(false, "transition");
    var a = 2 * Math.max(cc.winSize.height, cc.winSize.width) / Math.min(i.height, i.width);
    if (t) {
      this.ndMask.setContentSize(i.width * a, i.height * a);
      cc.tween(this.ndMask).to(1, {
        width: 0,
        height: 0
      }).call(function () {
        if (generation === n._transitionGeneration && e) e();
      }).start();
    } else {
      cc.tween(this.ndMask).set({
        width: 0,
        height: 0
      }).to(1, {
        width: i.width * a,
        height: i.height * a
      }).call(function () {
        if (generation !== n._transitionGeneration) return;
        n.ndMask.active = false;
        try { if (e) e(); }
        finally { if (generation === n._transitionGeneration) n.onBlockTouch(true, "transition"); }
      }).start();
    }
  };
  _ctor.prototype.onAdStart = function (t) {
    this.ndAd.active = t;
  };
  _ctor.prototype.showRewardedAdLoading = function (cancel) {
    var owner = this;
    var panel = this.ndAd;
    if (!this._adCancelButton) {
      var language = require("LanguageMgr").LanguageMgr.getInstance();
      var status = panel.getComponentInChildren(cc.Label);
      status.node.setPosition(0, 46);
      language.bindLabel(status, "ui.ad.loading");

      var button = this._adCancelButton = new cc.Node("CancelAdLoading");
      button.parent = panel;
      button.setPosition(0, -62);
      button.setContentSize(216, 86);
      var background = button.addComponent(cc.Graphics);
      background.fillColor = cc.color("#1f3154");
      background.strokeColor = cc.color("#7bb1e0");
      background.lineWidth = 3;
      background.roundRect(-108, -43, 216, 86, 14);
      background.fill();
      background.stroke();
      button.addComponent(cc.Button).transition = cc.Button.Transition.SCALE;

      var caption = new cc.Node("Caption");
      caption.parent = button;
      caption.setContentSize(198, 68);
      var label = caption.addComponent(cc.Label);
      label.fontSize = 32;
      label.lineHeight = 38;
      label.overflow = cc.Label.Overflow.SHRINK;
      label.enableWrapText = false;
      language.bindLabel(label, "loading.cancel");
      button.on(cc.Node.EventType.TOUCH_END, function (event) {
        event.stopPropagation();
        if (owner._cancelAdLoading) owner._cancelAdLoading();
      }, this);
    }
    this._cancelAdLoading = cancel;
    panel.active = true;
    return function () {
      if (owner._cancelAdLoading !== cancel) return;
      owner._cancelAdLoading = null;
      if (cc.isValid(panel, true)) panel.active = false;
    };
  };
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "touchNode", undefined);
  cc__decorate([ccp_property({
    displayName: "是否需要点击特效"
  })], _ctor.prototype, "needEffect", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "ndMask", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "ndAd", undefined);
  return cc__decorate([ccp_ccclass], _ctor);
}($z1BaseUI.default);
exports.default = def_UITouch;
