var i;
var cc__extends = __extends;
var cc__decorate = __decorate;
Object.defineProperty(exports, "__esModule", {
  value: true
});
var $z1BaseUI = require("BaseUI");
var $z1AudioMgr = require("AudioMgr");
var $z1LogMgr = require("LogMgr");
var $z1PoolMgr = require("PoolMgr");
var $z1UIMgr = require("UIMgr");
var $z1Utils = require("Utils");
var $z1GameTrackDataEvent = require("GameTrackDataEvent");
var $z1PlayerMgr = require("PlayerMgr");
var $z1KinghtFallConfig = require("KinghtFallConfig");
var $z1KinghtFallTextConfig = require("KinghtFallTextConfig");
var $z1KinghtFallEnum = require("KinghtFallEnum");
var $z1KinghtFallDataMgr = require("KinghtFallDataMgr");
var $z1KinghtFallPlayerMgr = require("KinghtFallPlayerMgr");
var $z1KinghtFallModle = require("KinghtFallModle");
var $z1KinghtFallUtilLayout = require("KinghtFallUtilLayout");
var $z1KinghtFallItemGood = require("KinghtFallItemGood");
var $z1KinghtFallItemTreasure = require("KinghtFallItemTreasure");
var EarnedAds = require("GlobalAdReward");
var TreasureAdOffer = require("TreasureAdOffer");
var $z1EventMgr = require("EventMgr");
var cc__decorator = cc._decorator;
var ccp_ccclass = cc__decorator.ccclass;
var ccp_property = cc__decorator.property;
var def_KinghtFallUITreasureReward = function (t) {
  function _ctor() {
    var e = null !== t && t.apply(this, arguments) || this;
    e.ndCtr = null;
    e.labTime = null;
    e.spAni = null;
    e.ndLight = null;
    e.btnClose = null;
    e.btnOne = null;
    e.btnVideo = null;
    e.btnTen = null;
    e.bgOpacity = 230;
    e.getSkillList = [];
    e.type = 0;
    e.cfgBox = null;
    e.index = 0;
    e.canAni = false;
    e.time = 0;
    e._rewardGeneration = 0;
    return e;
  }
  cc__extends(_ctor, t);
  _ctor.prototype.init = function (e, n) {
    t.prototype.init.call(this);
    this.getSkillList = e;
    this.type = n;
  };
  _ctor.prototype.onLoad = function () {
    var t = this;
    this.spAni.setCompleteListener(function () {
      "start" == t.spAni.animation && (t.canAni = true);
    });
  };
  _ctor.prototype.start = function () {
    var t = this;
    this.ndCtr.init(this.getSkillList.length);
    this.ndLight.x = this.ndLight.width + cc.winSize.width;
    this.stareAni();
    this.cfgBox = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getBoxCfgById($z1KinghtFallEnum.KinghtFallEnumShopEnum.Treasure);
    var caption = this.btnVideo.getChildByName("labDay");
    caption.setPosition(0, 22);
    caption.setContentSize(408, 78);
    var label = caption.getComponent(cc.Label);
    label._manualLocalizedLayout = true;
    label.overflow = cc.Label.Overflow.SHRINK;
    label.enableWrapText = false;
    require("LanguageMgr").LanguageMgr.getInstance().bindLabel(label, "ui.ad.watch");
    this.initBtnListener();
    var e = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getGoodsCfgById(this.cfgBox.Cost[0]);
    this.loadSpriteFrame($z1KinghtFallConfig.KinghtFallBundelName.IconGood, e.icon, function (e) {
      t.btnOne.getChildByName("Layout").getChildByName("sprIcon").getComponent(cc.Sprite).spriteFrame = e;
    });
    this.btnOne.getChildByName("Layout").getChildByName("labNum").getComponent(cc.Label).string = $z1KinghtFallModle.default.getInstance().numberFomat(this.cfgBox.Cost[1]);
    var n = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getGoodsCfgById(this.cfgBox.Cost10[0]);
    this.loadSpriteFrame($z1KinghtFallConfig.KinghtFallBundelName.IconGood, n.icon, function (e) {
      t.btnTen.getChildByName("Layout").getChildByName("sprIcon").getComponent(cc.Sprite).spriteFrame = e;
    });
    this.btnTen.getChildByName("Layout").getChildByName("labNum").getComponent(cc.Label).string = $z1KinghtFallModle.default.getInstance().numberFomat(this.cfgBox.Cost10[1]);
    this.upView();
  };
  _ctor.prototype.initBtnListener = function () {
    var t = this;
    this.btnClose.on(cc.Node.EventType.TOUCH_END, function () {
      t.closeUI();
    }, this);
    this.btnOne.on(cc.Node.EventType.TOUCH_END, function () {
      var e = {
        id: t.cfgBox.Cost[0],
        num: t.cfgBox.Cost[1]
      };
      if ($z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().trySub([e], true)) {
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.box_draw1);
        t.getReward(1, 1, [e]);
      }
    }, this);
    this.btnTen.on(cc.Node.EventType.TOUCH_END, function () {
      var e = {
        id: t.cfgBox.Cost10[0],
        num: t.cfgBox.Cost10[1]
      };
      if ($z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().trySub([e], true)) {
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.box_draw10);
        t.getReward(10, 2, [e]);
      }
    }, this);
    this.btnVideo.on(cc.Node.EventType.TOUCH_END, function () {
      var pending = EarnedAds.get(t, "_treasureAdReward");
      if (pending) { pending.retry(); return; }
      var player = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance(), box = EarnedAds.clone(t.cfgBox), stage = player.getUserData().getMaxStage(), tracked = false;
      var emit = EarnedAds.events(function (name, value) { $z1EventMgr.EventMgr.getInstance().emit(name, value); });
      var request = EarnedAds.create(t, "_treasureAdReward", player, function () {
        if (!tracked) { tracked = true;
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.box_1);
        $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().youmengTrack($z1GameTrackDataEvent.TrackId.pay_box_1_Y, stage); }
        var before = player.pendingRewardJournal, result = player.drawTreasures(box, 1, [], true);
        if (result) return { done: true, value: result };
        return player.pendingRewardJournal && player.pendingRewardJournal !== before ? { done: true, show: false } : false;
      }, function (result, current) { return t.showDrawResult(result, { current: current, emit: emit }); }, function (result) {
        if (!result || !result.pending) {
          emit($z1KinghtFallConfig.KinghtFallEventName.UpdateRedPoint, 8);
          emit($z1KinghtFallConfig.KinghtFallEventName.TreasureUpdate);
        }
        emit($z1KinghtFallConfig.KinghtFallEventName.TreasureUpdate2);
      });
      var placement = "home.treasure.repeatDraw";
      if (request) TreasureAdOffer.confirm(t, player, box, request, placement);
    }, this);
  };
  _ctor.prototype.upView = function (presentation) {
    var t = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().getUserData().getShopInfo($z1KinghtFallEnum.KinghtFallEnumShopEnum.Treasure);
    t || (t = {
      id: $z1KinghtFallEnum.KinghtFallEnumShopEnum.Treasure,
      time: 0,
      video: 0
    });
    this.labTime.string = $z1Utils.Utils.StringFormat(this.T($z1KinghtFallTextConfig.KinghtFallTextConfig.HomeTrea05), this.cfgBox.GuarantNumber - t.time);
    this.btnVideo.getChildByName("Layout").getChildByName("labNum").getComponent(cc.Label).string = t.video + "/" + this.cfgBox.VedioCount;
    if (presentation) presentation.emit($z1KinghtFallConfig.KinghtFallEventName.TreasureUpdate2);
    else this.sendEvent($z1KinghtFallConfig.KinghtFallEventName.TreasureUpdate2);
  };
  _ctor.prototype.update = function (t) {
    var e = this;
    if (this.canAni && (this.time -= t, this.time <= 0)) {
      if (this.index == this.getSkillList.length) {
        this.canAni = false;
        this.btnClose.active = true;
        this.btnOne.active = 1 == this.type;
        this.btnTen.active = 2 == this.type;
        this.btnVideo.active = 3 == this.type;
        return void (this.labTime.node.active = true);
      }
      this.time = this.aniNormal(this.index);
      this.index++;
      if (this.index == this.getSkillList.length) {
        this.time = 1;
        this.ndLight.active = true;
        cc.tween(this.ndLight).set({
          position: cc.v3((this.ndLight.width + cc.winSize.width) / 2)
        }).to(1, {
          position: cc.v3(-(this.ndLight.width + cc.winSize.width) / 2)
        }).call(function () {
          e.canAni = false;
          e.ndLight.active = false;
        }).start();
      }
    }
  };
  _ctor.prototype.aniNormal = function (t) {
    switch ($z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance().getGoodsCfgById(this.getSkillList[this.index].item.id).type) {
      case $z1KinghtFallEnum.KinghtFallEnumGoodType.Type01:
        return this.aniNormal1(t);
      case $z1KinghtFallEnum.KinghtFallEnumGoodType.Type02:
        return this.aniNormal2(t);
    }
  };
  _ctor.prototype.aniNormal1 = function (t) {
    var e = this;
    var generation = this._rewardGeneration;
    var n = function (n) {
      n.setParent(e.ndCtr.node);
      var i = e.ndCtr.getPos(t);
      n.setPosition(i);
      n.active = true;
      n.setScale(1.5);
      n.getComponent($z1KinghtFallItemGood.default).initView(e.getSkillList[t].item);
      cc.tween(n).set({
        opacity: 0
      }).to(.3, {
        opacity: 255
      }).start();
    };
    var i = $z1PoolMgr.PoolMgr.getInstance().getNode($z1KinghtFallConfig.KinghtFallPoolName.ItemGood);
    if (i) {
      n(i);
    } else {
      this.loadPrefab($z1KinghtFallConfig.KinghtFallBundelName.IconGood, $z1KinghtFallConfig.KinghtFallPrefabName.ItemGood, function (t) {
        if (generation !== e._rewardGeneration) return;
        i = $z1PoolMgr.PoolMgr.getInstance().getNodeFromPrefab($z1KinghtFallConfig.KinghtFallPoolName.ItemGood, t, 10);
        n(i);
      });
    }
    return .1;
  };
  _ctor.prototype.aniNormal2 = function (t) {
    var e = this;
    var generation = this._rewardGeneration;
    var n = function (n) {
      n.setParent(e.ndCtr.node);
      var i = e.ndCtr.getPos(t);
      n.setPosition(i);
      n.active = true;
      n.setScale(1);
      var item = e.getSkillList[t].item, data = $z1KinghtFallDataMgr.KinghtFallDataMgr.getInstance();
      n.getComponent($z1KinghtFallItemTreasure.default).initView(item);
      n.getComponent($z1KinghtFallItemTreasure.default).setNew(e.getSkillList[t].isNew);
      var relic = data.getTreasureCfgById(data.getGoodsCfgById(item.id).itemID);
      if (relic) n.on(cc.Node.EventType.TOUCH_END, e.openRelicDetails.bind(e, relic));
      cc.tween(n).set({
        opacity: 0
      }).to(.3, {
        opacity: 255
      }).start();
    };
    this.loadPrefab($z1KinghtFallConfig.KinghtFallBundelName.IconGood, $z1KinghtFallConfig.KinghtFallPrefabName.ItemTreasure, function (t) {
      if (generation !== e._rewardGeneration) return;
      n(cc.instantiate(t));
    });
    return .1;
  };
  _ctor.prototype.openRelicDetails = function (relic, event) {
    if (event) event.stopPropagation();
    var current = this._relicDetailNode && cc.isValid(this._relicDetailNode, true) && this._relicDetailNode.getComponent($z1BaseUI.default);
    if (!relic || this.isclose || this._relicDetailOpening || current && !current.isclose) return;
    var result = this, generation = this._rewardGeneration, resource = this.resourceOptions(this._resourceGeneration);
    this._relicDetailOpening = true;
    this._relicDetailRequest = $z1UIMgr.UIMgr.getInstance().openUIWithOwner($z1KinghtFallConfig.KinghtFallUIID.UITreasureInfo, this.uid, {
      parent: this,
      isCurrent: function () { return resource.isCurrent() && generation === result._rewardGeneration; },
      onCancel: function () { result._relicDetailOpening = false; result._relicDetailRequest = null; },
      onOpened: function (node) {
        result._relicDetailOpening = false;
        result._relicDetailRequest = null;
        result._relicDetailNode = node;
        node.zIndex = Math.min(cc.macro.MAX_ZINDEX, result.node.zIndex + 1);
      }
    }, relic, true);
  };
  _ctor.prototype.closeRelicDetails = function () {
    var request = this._relicDetailRequest, node = this._relicDetailNode;
    this._relicDetailRequest = this._relicDetailNode = null;
    this._relicDetailOpening = false;
    if (request && !request.finished) request.cancel();
    if (node && cc.isValid(node, true)) $z1UIMgr.UIMgr.getInstance().closeUI(node);
  };
  _ctor.prototype.onClose = function () {
    this.closeRelicDetails();
  };
  _ctor.prototype.onDestroy = function () {
    try { this.onClose(); }
    finally { t.prototype.onDestroy.call(this); }
  };
  _ctor.prototype.getReward = function (count, type, costs, video) {
    var result = $z1KinghtFallPlayerMgr.KinghtFallPlayerMgr.getInstance().drawTreasures(this.cfgBox, count, costs || [], video);
    if (!result) return;
    this.showDrawResult(result);
  };
  _ctor.prototype.showDrawResult = function (result, presentation) {
    var current = presentation && presentation.current;
    if (current && !current()) return false;
    if (result.pending) { this.upView(presentation); return; }
    this.closeRelicDetails();
    if (current && !current()) return false;
    var a = result.rewards;
    var self = this;
    if (presentation) {
      presentation.emit($z1KinghtFallConfig.KinghtFallEventName.UpdateRedPoint, 8);
      presentation.emit($z1KinghtFallConfig.KinghtFallEventName.TreasureUpdate);
    } else {
      this.sendEvent($z1KinghtFallConfig.KinghtFallEventName.UpdateRedPoint, 8);
      this.sendEvent($z1KinghtFallConfig.KinghtFallEventName.TreasureUpdate);
    }
    if (current && !current()) return false;
    this.upView(presentation);
    if (current && !current()) return false;
    this.getSkillList = a;
    this._rewardGeneration++;
    this.ndCtr.init(this.getSkillList.length);
    this.ndCtr.node.destroyAllChildren();
    this.ndCtr.node.removeAllChildren();
    this.scheduleOnce(function () { self.stareAni(); });
    return !current || current();
  };
  _ctor.prototype.stareAni = function () {
    this.spAni.setAnimation(0, "start", false);
    this.spAni.addAnimation(0, "idle", true);
    $z1AudioMgr.AudioMgr.getInstance().playEffectFree($z1KinghtFallConfig.KinghtFallAudioId.item_reward);
    this.index = 0;
    this.ndCtr.node.y = 0;
    this.btnClose.active = false;
    this.btnOne.active = false;
    this.btnVideo.active = false;
    this.btnTen.active = false;
    this.labTime.node.active = false;
  };
  cc__decorate([ccp_property($z1KinghtFallUtilLayout.KinghtFallUtilLayout)], _ctor.prototype, "ndCtr", undefined);
  cc__decorate([ccp_property({
    type: cc.RichText,
    tooltip: "保底次数"
  })], _ctor.prototype, "labTime", undefined);
  cc__decorate([ccp_property({
    type: sp.Skeleton,
    tooltip: "关闭"
  })], _ctor.prototype, "spAni", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "关闭"
  })], _ctor.prototype, "ndLight", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "关闭"
  })], _ctor.prototype, "btnClose", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "抽一次"
  })], _ctor.prototype, "btnOne", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "抽一次"
  })], _ctor.prototype, "btnVideo", undefined);
  cc__decorate([ccp_property({
    type: cc.Node,
    tooltip: "抽一次"
  })], _ctor.prototype, "btnTen", undefined);
  return cc__decorate([ccp_ccclass], _ctor);
}($z1BaseUI.default);
exports.default = def_KinghtFallUITreasureReward;
