var i;
var cc__extends = __extends;
var cc__decorate = __decorate;
Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.KinghtFallCommerceType = undefined;
var r;
var $z1Utils = require("Utils");
var SilverOfferSchedule = require("SilverOfferSchedule");
var cc__decorator = cc._decorator;
var ccp_ccclass = cc__decorator.ccclass;
var ccp_property = cc__decorator.property;
(function (t) {
  t[t.Silver = 0] = "Silver";
  t[t.Weapon = 1] = "Weapon";
  t[t.Horse = 2] = "Horse";
})(r = exports.KinghtFallCommerceType || (exports.KinghtFallCommerceType = {}));
var def_KinghtFallCommerce = function (t) {
  function _ctor() {
    var e = null !== t && t.apply(this, arguments) || this;
    e.ndType = r.Silver;
    e.sprPro = null;
    e.spAni = null;
    e.keepTime = 0;
    e.coinNum = 0;
    e.standTimeMax = 1.5;
    SilverOfferSchedule.apply(e);
    return e;
  }
  cc__extends(_ctor, t);
  _ctor.prototype.init = function (t) {
    this.keepTime = 0;
    this.sprPro.fillRange = 0;
    this.ndType == r.Silver && (this.coinNum = $z1Utils.Utils.randomRang(6, 13));
    switch (this.ndType) {
      case r.Weapon:
      case r.Horse:
        this.spAni.setSkin("vip" + t);
    }
  };
  _ctor.prototype.getInClick = function (t, e) {
    var node = this.node;
    if (!node.active) return false;
    var inside = t.x >= node.x - node.width * node.anchorX && t.x <= node.x + node.width * (1 - node.anchorX) &&
      t.y >= node.y - node.height * node.anchorY && t.y <= node.y + node.height * (1 - node.anchorY);
    if (this._waitingForOfferExit) {
      if (!inside) this._waitingForOfferExit = false;
      return false;
    }
    if (inside) {
      this.keepTime += e;
      if (this.keepTime >= this.standTimeMax) {
        this.keepTime = 0;
        this.sprPro.fillRange = 0;
        return true;
      }
    } else {
      this.keepTime = Math.max(0, this.keepTime - e);
    }
    this.sprPro.fillRange = this.keepTime / this.standTimeMax;
    return false;
  };
  _ctor.prototype.requireExitBeforeNextOffer = function () {
    this._waitingForOfferExit = true;
  };
  cc__decorate([ccp_property({
    type: cc.Enum(r),
    tooltip: "商业化类型"
  })], _ctor.prototype, "ndType", undefined);
  cc__decorate([ccp_property({ type: cc.Integer, min: 0 })], _ctor.prototype, "silverOfferCount", undefined);
  cc__decorate([ccp_property({ type: cc.Integer, min: 1 })], _ctor.prototype, "silverFirstWave", undefined);
  cc__decorate([ccp_property({ type: cc.Integer, min: 1 })], _ctor.prototype, "silverWaveInterval", undefined);
  cc__decorate([ccp_property({
    type: cc.Sprite,
    tooltip: "商业化类型"
  })], _ctor.prototype, "sprPro", undefined);
  cc__decorate([ccp_property({
    type: sp.Skeleton,
    tooltip: "动画"
  })], _ctor.prototype, "spAni", undefined);
  return cc__decorate([ccp_ccclass], _ctor);
}(cc.Component);
exports.default = def_KinghtFallCommerce;
