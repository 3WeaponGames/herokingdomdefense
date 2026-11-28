var i;
var cc__extends = __extends;
var cc__decorate = __decorate;
Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.GuildCfg = exports.DirPos = undefined;
var r;
var $z1BaseUI = require("BaseUI");
var $z1Appcfg = require("Appcfg");
var $z1EventMgr = require("EventMgr");
var cc__decorator = cc._decorator;
var ccp_ccclass = cc__decorator.ccclass;
var ccp_property = cc__decorator.property;
(function (t) {
  t[t.TopRight = 0] = "TopRight";
  t[t.TopLeft = 1] = "TopLeft";
  t[t.BottomLeft = 2] = "BottomLeft";
  t[t.BottomRight = 3] = "BottomRight";
})(r = exports.DirPos || (exports.DirPos = {}));
exports.GuildCfg = function () {
  this.clickType = 0;
  this.distNode = null;
  this.distCamera = null;
  this.tipstring = null;
  this.deviationTips = new cc.Vec2(0, 0);
  this.deviationTipsAll = null;
  this.showAni = false;
  this.dir = r.TopRight;
  this.isWeek = false;
  this.lightType = 0;
  this.showHand = 0;
  this.deviationHead = new cc.Vec2(0, 0);
  this.delay = .1;
  this.startNode = null;
  this.deviationStart = new cc.Vec2(0, 0);
  this.deviationEnd = new cc.Vec2(0, 0);
  this.endNode = null;
  this.moveTime = 1;
  this.hideMask = false;
  this.addSize = new cc.Size(0, 0);
  this.callBack = null;
  this.finishMoveEnd = false;
};
var def_UIGuide = function (t) {
  function _ctor() {
    var e = null !== t && t.apply(this, arguments) || this;
    e.mask = null;
    e.hand = null;
    e.ndArr = null;
    e.tipBg = null;
    e.tipText = null;
    e.spAni = null;
    e.dismissButton = null;
    e.distNode = null;
    e.dirPos = r.TopRight;
    e.canClose = false;
    return e;
  }
  cc__extends(_ctor, t);
  _ctor.prototype.init = function (t) {
    this._releaseGuideInput();
    this.cfg = t;
    // UIMgr owns input while loading. Only an instantiated guide owns its reveal.
    var owner = {}, released = false;
    this._releaseGuideInput = function () {
      if (released) return;
      released = true;
      $z1EventMgr.EventMgr.getInstance().emit($z1Appcfg.BaseEventName.blocktouch, true, owner);
    };
    $z1EventMgr.EventMgr.getInstance().emit($z1Appcfg.BaseEventName.blocktouch, false, owner);
  };
  _ctor.prototype._releaseGuideInput = function () {};
  _ctor.prototype.release = function (force) {
    try { this._releaseGuideInput(); if (this.cfg && this.cfg.onClosed) this.cfg.onClosed(); }
    finally { t.prototype.release.call(this, force); }
  };
  _ctor.prototype.clickTouch = function (t) {
    var e;
    var n = this;
    var releaseInput = this._releaseGuideInput;
    this.hand.active = false;
    this.tipBg.active = false;
    this.cfg = t;
    t.dir && (this.dirPos = t.dir);
    this.distNode = t.distNode;
    if (t.distNode) {
      var i = this.distNode.convertToWorldSpaceAR(cc.Vec3.ZERO);
      t.distCamera && (i = t.distCamera.getWorldToScreenPoint(i));
      var a = this.mask.node.parent.convertToNodeSpaceAR(i);
      this.mask.node.setPosition(a);
      this.mask.node.setContentSize(900, 900);
      e = t.distNode.getContentSize();
    } else {
      e = new cc.Size(0, 0);
      this.mask.node.setPosition(cc.Vec3.ZERO);
      this.mask.node.setContentSize(0, 0);
    }
    this.mask.node.active = true;
    this.scheduleOnce(function () {
      if (0 == t.lightType) {
        n.mask.type = cc.Mask.Type.ELLIPSE;
      } else {
        n.mask.type = cc.Mask.Type.RECT;
      }
    }, .01);
    if (t.isWeek && t.hideMask) {
      this.mask.node.active = false;
      this.scheduleOnce(function () {
        n.canClose = true;
        releaseInput();
      }, .1);
      this.showHand();
      this.showTip(t.tipstring);
    } else if (t.distNode) {
      cc.tween(this.mask.node).to(.7, {
        width: e.width + this.cfg.addSize.width,
        height: e.height + this.cfg.addSize.height
      }).call(function () {
        n.showHand();
        n.showTip(t.tipstring);
      }).delay(.1).call(function () {
        n.canClose = true;
        releaseInput();
      }).start();
    } else {
      this.showHand();
      this.showTip(t.tipstring);
      releaseInput();
      this.scheduleOnce(function () {
        n.canClose = true;
      }, .7);
    }
  };
  _ctor.prototype.moveTouch = function (t) {
    var e = this;
    var releaseInput = this._releaseGuideInput;
    if (t.startNode && t.endNode) {
      this.schedule(function () {
        if (e.cfg.finishMoveEnd) {
          e.unscheduleAllCallbacks();
          e.closeUI();
        }
      });
      if (t.hideMask) {
        this.mask.node.active = false;
      } else {
        this.mask.node.active = true;
      }
      var n = t.startNode.convertToWorldSpaceAR(t.deviationStart);
      var i = t.endNode.convertToWorldSpaceAR(t.deviationEnd);
      var a = this.hand.parent.convertToNodeSpaceAR(n);
      var o = this.hand.parent.convertToNodeSpaceAR(i);
      this.hand.setPosition(a);
      this.hand.active = true;
      this.moveTween = cc.tween(this.hand).set({
        position: cc.v3(a)
      }).to(t.moveTime, {
        position: new cc.Vec3(o.x, o.y)
      }).delay(.5).union().repeatForever();
      this.moveTween.start();
      if (t.hideMask) {
        this.showHand();
        this.showTip(t.tipstring);
        releaseInput();
      } else {
        var r;
        var s;
        var h;
        var g;
        if (0 == t.lightType) {
          this.mask.type = cc.Mask.Type.ELLIPSE;
        } else {
          this.mask.type = cc.Mask.Type.RECT;
        }
        r = Math.min(a.x - t.startNode.width / 2, o.x - t.endNode.width / 2);
        s = Math.max(a.x + t.startNode.width / 2, o.x + t.endNode.width / 2);
        h = Math.min(a.y - t.startNode.height / 2, o.y - t.endNode.height / 2);
        g = Math.max(a.y + t.startNode.height / 2, o.y + t.endNode.height / 2);
        var u = cc.v2((r + s) / 2, (h + g) / 2);
        this.mask.node.setPosition(u);
        var d = new cc.Size(Math.abs(s - r), Math.abs(g - h));
        cc.tween(this.mask.node).to(.7, {
          width: d.width + this.cfg.addSize.width,
          height: d.height + this.cfg.addSize.height
        }).call(function () {
          e.showHand();
          e.showTip(t.tipstring);
        }).delay(.1).call(function () {
          releaseInput();
        }).start();
      }
    } else {
      this.closeUI();
    }
  };
  _ctor.prototype.start = function () {
    var t = this;
    (!this.cfg.delay || this.cfg.delay < .1) && (this.cfg.delay = .1);
    this.scheduleOnce(function () {
      if (0 == t.cfg.clickType) {
        t.clickTouch(t.cfg);
      } else {
        t.moveTouch(t.cfg);
      }
    }, this.cfg.delay);
    this.node.on(cc.Node.EventType.TOUCH_START, function (e) {
      if (t.canClose && !t.isclose && !t.cfg.actionText) {
        if (t.cfg.isWeek || !t.mask.node.active) {
          return void t.resolvePress(true);
        }
        if ((t.distNode || t.cfg.startNode) && (0 != t.cfg.clickType ? t.cfg.startNode.getBoundingBoxToWorld() : t.distNode.getBoundingBoxToWorld()).contains(e.getLocation())) {
          t.resolvePress(0 == t.cfg.clickType);
        }
      }
    }, this);
    this.mask.node.getChildByName("bg").on(cc.Node.EventType.TOUCH_START, function (e) {
      if (t.canClose && !t.isclose && !t.cfg.actionText) {
        if (t.cfg.isWeek || !t.mask.node.active) {
          return void t.resolvePress(true);
        }
        if (t.distNode && t.distNode.getBoundingBoxToWorld().contains(e.getLocation())) {
          t.resolvePress(true);
        }
      }
    }, this);
    if (this.dismissButton) {
      this.dismissButton.on(cc.Node.EventType.TOUCH_START, function (event) { event.stopPropagation(); }, this);
      this.dismissButton.on(cc.Node.EventType.TOUCH_END, this.dismissGuide, this);
    }
  };
  _ctor.prototype.dismissGuide = function (event) {
    event.stopPropagation();
    if (this.isclose || this._decisionCompleted || !this.cfg.onDismiss || this.cfg.onDismiss() === false) return;
    this.canClose = false;
    this.finishDecision(null, false);
  };
  _ctor.prototype.resolvePress = function (close) {
    if (this.isclose || this._decisionCompleted) return;
    if (close && this.cfg.onComplete && this.cfg.onComplete() === false) return;
    var guide = this;
    function resolve() {
      if (guide.cfg.callBack) guide.cfg.callBack();
      else guide.node._touchListener.setSwallowTouches(false);
    }
    if (close) {
      this.canClose = false;
      this.finishDecision(resolve);
    } else if (!this.isclose) resolve();
  };
  _ctor.prototype.showHand = function () {
    var t = this.mask.node.getPosition();
    t.addSelf(this.cfg.deviationHead);
    switch (this.cfg.showHand) {
      case 1:
        this.hand.active = true;
        this.ndArr.active = false;
        this.hand.setPosition(t);
        break;
      case 2:
        this.hand.active = false;
        this.ndArr.active = true;
        this.ndArr.setPosition(t);
    }
  };
  _ctor.prototype.showAction = function (text) {
    if (!text) {
      if (this.actionLabel) this.actionLabel.node.parent.active = false;
      return;
    }
    if (!this.actionLabel) {
      var button = new cc.Node("Tutorial action"), width = 230, height = 52;
      button.parent = this.tipBg;
      var fill = button.addComponent(cc.Graphics);
      fill.fillColor = cc.color("#ffdc56");
      fill.strokeColor = cc.color("#423015");
      fill.lineWidth = 3;
      fill.roundRect(-width / 2, -height / 2, width, height, 12);
      fill.fill();
      fill.stroke();
      var caption = new cc.Node("Caption");
      caption.parent = button;
      var label = caption.addComponent(cc.Label);
      label.fontSize = 26;
      label.enableBold = true;
      label.enableWrapText = false;
      label.overflow = cc.Label.Overflow.SHRINK;
      label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
      label.verticalAlign = cc.Label.VerticalAlign.CENTER;
      caption.color = cc.color("#30210c");
      caption.setContentSize(width - 14, height);
      button.setContentSize(width, height);
      button.on(cc.Node.EventType.TOUCH_START, function (event) { event.stopPropagation(); });
      button.on(cc.Node.EventType.TOUCH_END, function (event) {
        event.stopPropagation();
        if (this.canClose && this.cfg.actionText) this.resolvePress(true);
      }, this);
      this.actionLabel = label;
    }
    var action = this.actionLabel.node.parent;
    action.setPosition(0, -this.tipBg.height / 2 + (this.cfg.actionBelowTip ? -36 : 40));
    action.active = true;
    require("LanguageMgr").LanguageMgr.getInstance().bindLabel(this.actionLabel, text);
  };
  _ctor.prototype.showTip = function (t) {
    if (t && t.length > 0) {
      this.tipBg.active = true;
      if (this.cfg.deviationTipsAll) {
        this.tipBg.setPosition(this.cfg.deviationTipsAll);
      } else {
        var e = this.mask.node.getPosition();
        e.addSelf(this.cfg.deviationTips);
        this.tipBg.setPosition(e);
      }
      this.tipText.string = t;
      this.showAction(this.cfg.actionText);
      if (this.dismissButton) this.dismissButton.active = !!this.cfg.onDismiss;
      if (this.cfg.showAni) {
        this.spAni.node.active = true;
        this.spAni.setAnimation(0, "idle", true);
      } else {
        this.spAni.node.active = false;
      }
    } else {
      this.tipBg.active = false;
    }
  };
  _ctor.prototype.update = function () {
    if (!this.cfg || this.isclose) return;
    var visible = require("TutorialFlow").visible;
    if (this.cfg.isCurrent && !this.cfg.isCurrent() || this.distNode && !visible(this.distNode)) this.closeUI();
  };
  cc__decorate([ccp_property(cc.Mask)], _ctor.prototype, "mask", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "hand", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "ndArr", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "tipBg", undefined);
  cc__decorate([ccp_property(cc.RichText)], _ctor.prototype, "tipText", undefined);
  cc__decorate([ccp_property(sp.Skeleton)], _ctor.prototype, "spAni", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "dismissButton", undefined);
  return cc__decorate([ccp_ccclass], _ctor);
}($z1BaseUI.default);
exports.default = def_UIGuide;
