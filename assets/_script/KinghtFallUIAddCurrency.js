var i;
var cc__extends = __extends;
var cc__decorate = __decorate;
Object.defineProperty(exports, "__esModule", {
  value: true
});
var $z1BaseUI = require("BaseUI");
var $z1AudioMgr = require("AudioMgr");
var $z1SdkMgr = require("SdkMgr");
var $z1Utils = require("Utils");
var $z1GameTrackDataEvent = require("GameTrackDataEvent");
var $z1PlayerMgr = require("PlayerMgr");
var $z1KinghtFallConfig = require("KinghtFallConfig");
var $z1KinghtFallTextConfig = require("KinghtFallTextConfig");
var $z1KinghtFallEnum = require("KinghtFallEnum");
var $z1KinghtFallDataMgr = require("KinghtFallDataMgr");
var $z1KinghtFallPlayerMgr = require("KinghtFallPlayerMgr");
var $z1KinghtFallModle = require("KinghtFallModle");
var EarnedAds = require("GlobalAdReward");
var AdLimits = require("RewardedAdLimits");
var AdPlacements = require("AdPlacements").RewardedAdPlacements;
var cc__decorator = cc._decorator;
var ccp_ccclass = cc__decorator.ccclass;
var ccp_property = cc__decorator.property;
var def_KinghtFallUIAddCurrency = function (t) {
  function _ctor() {
    var e = null !== t && t.apply(this, arguments) || this;
    e.labTitle1 = null;
    e.sprIcon = null;
    e.sprFrames = [];
    e.labNum = null;
    e.btnClose = null;
    e.btnReward = null;
    e.goldNum = 0;
    return e;
  }
  cc__extends(_ctor, t);
  _ctor.prototype.init = function (t, e, n) {
    this.goodId = t;
    this.call = e;
    this.callFail = n;
    this._adRewardPending = false;
  };
  _ctor.prototype.start = function () {
    var t = this;
    var e = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getGoodsCfgById(this.goodId);
    this.labTitle1.string = $z1Utils.Utils.StringFormat(this.T($z1KinghtFallTextConfig.KinghtFallTextConfig.CommerName01), this.T(e.name));
    switch (this.goodId) {
      case $z1KinghtFallEnum.KinghtFallEnumGoodsCfg.Coin:
        var n = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getParamsCfgById($z1KinghtFallEnum.KinghtFallEnumParameterCfg.GoldSupply);
        var i = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getUserData().getMaxStage();
        var a = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getLevelCfgById2(i);
        this.goldNum = Math.round(parseInt(n) * a.GoldSupplyCoefficient);
        this.sprIcon.spriteFrame = this.sprFrames[0];
        this._adPlacement = "home.currency.gold";
        break;
      case $z1KinghtFallEnum.KinghtFallEnumGoodsCfg.Diamond:
        this._adPlacement = "home.currency.gems";
        this.goldNum = AdPlacements[this._adPlacement].rewardAmount;
        this.sprIcon.spriteFrame = this.sprFrames[1];
    }
    this.labNum.string = $z1KinghtFallModle.default.getInstance().numberFomat(this.goldNum);
    require("RewardedAdCaption").show(this.btnReward, "ui.ad.reward.amount", [this.goldNum, e.name], { hide: ["Layout"] });
    this.updateAdLimit();
    this.addEvent($z1KinghtFallConfig.KinghtFallEventName.DailyUpdate, this.updateAdLimit);
    this.btnClose.on(cc.Node.EventType.TOUCH_END, function () {
      t.callFail && t.callFail();
      t.closeUI();
    }, this);
    this.btnReward.on(cc.Node.EventType.TOUCH_END, function () {
      if (t.isclose || !t._adPlacement) return;
      var pending = EarnedAds.get(t, "_currencyAdReward");
      if (pending) { pending.retry(); return; }
      if (t._adRewardPending) { t.completeAdReward(); return; }
      var player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance(), good = t.goodId, amount = t.goldNum, call = t.call;
      var placement = t._adPlacement, rewards = call ? [] : [{ id: good, num: amount }];
      if (!player.getDailyData().remainingRewardedAds(placement)) {
        t.updateAdLimit();
        AdLimits.explainDailyLimit(t);
        return;
      }
      var position = call ? null : EarnedAds.point(t.sprIcon.node.convertToWorldSpaceAR(cc.Vec2.ZERO));
      var stage = player.getUserData().getMaxStage(), gold = placement === "home.currency.gold";
      var request = EarnedAds.createDaily(t, "_currencyAdReward", player, placement, rewards, position, !call && function () {
        var track = $z1PlayerMgr.PlayerMgr.getInstance().getTrackData(), ids = $z1GameTrackDataEvent.TrackId;
        track.youmengTrack(gold ? ids.gold : ids.diamond);
        track.youmengTrack(gold ? ids.pay_gold_Y : ids.pay_diamond_Y, stage);
      }, function (_value, current) {
        t._adRewardPending = false;
        $z1AudioMgr.AudioMgr.getInstance().playEffect($z1KinghtFallConfig.KinghtFallAudioId.gold_reward);
        if (current() && call) call(amount);
        if (current()) t.closeUI();
      });
      if (request) $z1SdkMgr.SdkMgr.getInstance().playVideo($z1SdkMgr.AdType.AdFreeTime, request.earn, request.cancel, good === $z1KinghtFallEnum.KinghtFallEnumGoodsCfg.Coin ? "home.currency.gold" : "home.currency.gems");
      else t.updateAdLimit();
    }, this);
  };
  _ctor.prototype.updateAdLimit = function () {
    if (!this._adPlacement) return;
    var daily = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getDailyData();
    AdLimits.show(this.btnReward, this._adPlacement, daily.remainingRewardedAds(this._adPlacement), true);
  };
  _ctor.prototype.completeAdReward = function () {
    var request = EarnedAds.get(this, "_currencyAdReward");
    if (request) return request.retry();
    if (!this._adRewardPending) return false;
    var player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance();
    var placement = this.goodId === $z1KinghtFallEnum.KinghtFallEnumGoodsCfg.Coin ? "home.currency.gold" : "home.currency.gems";
    if (!player.grantDailyAdRewards(placement, [{ id: this.goodId, num: this.goldNum }], this.sprIcon.node.convertToWorldSpaceAR(cc.Vec2.ZERO))) return false;
    this._adRewardPending = false;
    $z1AudioMgr.AudioMgr.getInstance().playEffect($z1KinghtFallConfig.KinghtFallAudioId.gold_reward);
    this.closeUI();
    return true;
  };
  cc__decorate([ccp_property(cc.Label)], _ctor.prototype, "labTitle1", undefined);
  cc__decorate([ccp_property(cc.Sprite)], _ctor.prototype, "sprIcon", undefined);
  cc__decorate([ccp_property([cc.SpriteFrame])], _ctor.prototype, "sprFrames", undefined);
  cc__decorate([ccp_property(cc.Label)], _ctor.prototype, "labNum", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "btnClose", undefined);
  cc__decorate([ccp_property(cc.Node)], _ctor.prototype, "btnReward", undefined);
  return cc__decorate([ccp_ccclass], _ctor);
}($z1BaseUI.default);
exports.default = def_KinghtFallUIAddCurrency;
