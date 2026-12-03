Object.defineProperty(exports, "__esModule", {
  value: true
});
function completeAdSteps(steps) {
  var firstError = null;
  steps.forEach(function (step) {
    try { step(); }
    catch (error) { if (!firstError) firstError = error; console.error(error); }
  });
  if (firstError) throw firstError;
}
exports.SdkMgr = exports.AdType = undefined;
var $z1Config = require("Config");
var $z1AudioMgr = require("AudioMgr");
var $z1BasePlatform = require("BasePlatform");
var $z1LogMgr = require("LogMgr");
var $z1PlatformManager = require("PlatformManager");
var $z1UIMgr = require("UIMgr");
var $z1PlayerMgr = require("PlayerMgr");
var $z1EventMgr = require("EventMgr");
var $z1Appcfg = require("Appcfg");
var $z1AppManager = require("AppManager");
var $z1KinghtFallConfig = require("KinghtFallConfig");
var $z1Main = require("Main");
var $z1TestMode = require("TestMode");
var $z1AdPlacements = require("AdPlacements");
(function (t) {
  t[t.ReissueSign = 0] = "ReissueSign";
  t[t.FreeLotty = 1] = "FreeLotty";
  t[t.Collection = 2] = "Collection";
  t[t.AdFreeTime = 3] = "AdFreeTime";
})(exports.AdType || (exports.AdType = {}));
var exp_SdkMgr = function () {
  function _ctor() {
    this._activeRewardedAd = null;
    this.lastRewardedAd = null;
  }
  _ctor.getInstance = function () {
    null == this.instance && (this.instance = new _ctor());
    return this.instance;
  };
  _ctor.prototype.getRewardedAdPlacements = function () {
    return $z1AdPlacements.RewardedAdPlacements;
  };
  _ctor.prototype._showRewardedAdError = function (key) {
    $z1UIMgr.UIMgr.getInstance().openUI($z1Config.UIID.UITips, -1, "[[loc:" + key + "]]");
  };
  // The fourth argument identifies the reward placement, separately from an SDK ad-unit ID.
  _ctor.prototype.playVideo = function (t, e, n, placementId, presentation) {
    var manager = this;
    placementId = placementId || "legacy.rewarded";
    if (this._activeRewardedAd) {
      // Existing failure hooks can resume gameplay: defer them until the active ad ends.
      n && this._activeRewardedAd.rejectedCallbacks.push(n);
      this._showRewardedAdError("testing.adBusy");
      return false;
    }
    var placement = $z1AdPlacements.RewardedAdPlacements[placementId];
    var simulated = $z1TestMode.TestMode.getInstance().isEnabled();
    var request = {
      placementId: placementId,
      simulated: simulated,
      done: false,
      timer: null,
      paused: false,
      blocked: false,
      adStarted: false,
      rejectedCallbacks: [],
      result: "pending"
    };
    this._activeRewardedAd = request;
    this.lastRewardedAd = request;
    function hideLoading() {
      var hide = request.hideLoading;
      request.hideLoading = null;
      if (hide) hide();
    }
    var finish = function (success, errorKey, cancelled) {
      if (request.done) {
        return;
      }
      request.done = true;
      request.result = cancelled ? "cancelled" : success ? "rewarded" : "failed";
      if (request.timer !== null) {
        clearTimeout(request.timer);
        request.timer = null;
      }
      if (manager._activeRewardedAd === request) {
        manager._activeRewardedAd = null;
      }
      // Release ownership before reward callbacks, which can open or close other UI.
      completeAdSteps([function () {
        if (typeof request.releaseProviderCallback === "function") request.releaseProviderCallback();
      }, hideLoading, function () {
        request.adStarted && $z1EventMgr.EventMgr.getInstance().emit($z1Appcfg.BaseEventName.AdStart, false);
      }, function () {
        request.blocked && $z1EventMgr.EventMgr.getInstance().emit($z1Appcfg.BaseEventName.blocktouch, true, request);
      }, function () {
        request.paused && $z1AudioMgr.AudioMgr.getInstance().resumeAllMusic(request);
      }, function () {
        for (var i = 0; i < request.rejectedCallbacks.length; i++) {
          try {
            request.rejectedCallbacks[i]();
          } catch (error) {
            // A rejected request cannot prevent the active request from delivering its result.
            $z1LogMgr.LogMgr.getInstance().debug(error && error.message || error);
          }
        }
        request.rejectedCallbacks.length = 0;
      }, function () {
        if (!cancelled) $z1EventMgr.EventMgr.getInstance().emit($z1KinghtFallConfig.KinghtFallEventName.PlayVideoSucc, success);
      }, function () {
        if (success) $z1Main.default.instance.onPlayVideo(1);
      }, function () {
        if (success) {
          e && e();
        } else {
          $z1LogMgr.LogMgr.getInstance().debug("Rewarded ad failed: " + placementId);
          try {
            if (!cancelled) manager._showRewardedAdError(errorKey || "testing.adUnavailable");
          } finally {
            n && n();
          }
        }
      }]);
    };
    if (simulated) {
      // Synchronous by design: preserve rewards/analytics without SDK calls or blocking.
      finish(true);
      return true;
    }
    function cancelLoading() {
      if (!request.adStarted) finish(false, null, true);
    }
    function setTimeoutForAd(errorKey) {
      if (request.timer !== null) clearTimeout(request.timer);
      request.timer = setTimeout(function () {
        finish(false, errorKey);
      }, $z1AdPlacements.REWARDED_AD_TIMEOUT_MS);
    }
    try {
      var platform = $z1PlatformManager.PlatformManager.getInstance();
      var deferred = platform.defersRewardedAdShow && platform.defersRewardedAdShow(placementId);
      function beginPlayback() {
        if (request.done) return false;
        if (deferred && presentation && !presentation.isCurrent()) {
          cancelLoading();
          return false;
        }
        hideLoading();
        request.paused = true;
        $z1AudioMgr.AudioMgr.getInstance().pauseAllMusic(request);
        request.blocked = true;
        $z1EventMgr.EventMgr.getInstance().emit($z1Appcfg.BaseEventName.blocktouch, false, request);
        request.adStarted = true;
        $z1EventMgr.EventMgr.getInstance().emit($z1Appcfg.BaseEventName.AdStart, true);
        setTimeoutForAd("testing.adTimeout");
        return true;
      }
      if (deferred) {
        request.hideLoading = presentation && presentation.showLoading ? presentation.showLoading(cancelLoading) :
          $z1UIMgr.UIMgr.getInstance().showRewardedAdLoading(cancelLoading);
        setTimeoutForAd("testing.adUnavailable");
      } else beginPlayback();
      request.releaseProviderCallback = platform.showVideoAd(placement && placement.adUnitId || "", t, function () {
        try {
          finish(true);
        } catch (error) {
          request.callbackError = error;
          throw error;
        }
      }, function () {
        try {
          finish(false, "testing.adUnavailable");
        } catch (error) {
          request.callbackError = error;
          throw error;
        }
      }, placementId, deferred ? beginPlayback : undefined);
    } catch (error) {
      // Do not misreport an exception in a completed game's reward callback as an ad failure.
      if (request.callbackError === error) {
        throw error;
      }
      $z1LogMgr.LogMgr.getInstance().debug(error && error.message || error);
      finish(false, "testing.adUnavailable");
    }
    return true;
  };
  _ctor.prototype.playMultitonVideo = function (t, e, n, o, c, u) {
    if (this._activeRewardedAd) {
      c && this._activeRewardedAd.rejectedCallbacks.push(c);
      return false;
    }
    var manager = this;
    var request = { done: false, paused: false, blocked: false, timer: null, rejectedCallbacks: [] };
    this._activeRewardedAd = request;
    function finish(success, value) {
      if (request.done) return;
      request.done = true;
      clearTimeout(request.timer);
      if (manager._activeRewardedAd === request) manager._activeRewardedAd = null;
      completeAdSteps([function () {
        request.blocked && $z1EventMgr.EventMgr.getInstance().emit($z1Appcfg.BaseEventName.blocktouch, true, request);
      }, function () {
        request.paused && $z1AudioMgr.AudioMgr.getInstance().resumeAllMusic(request);
      }, function () {
        request.rejectedCallbacks.forEach(function (callback) {
          try { callback(); } catch (error) { $z1LogMgr.LogMgr.getInstance().debug(error); }
        });
        request.rejectedCallbacks.length = 0;
      }, function () {
        if (success) { o && o(value); } else { c && c(); }
      }]);
    }
    try {
      request.paused = true;
      $z1AudioMgr.AudioMgr.getInstance().pauseAllMusic(request);
      request.blocked = true;
      $z1EventMgr.EventMgr.getInstance().emit($z1Appcfg.BaseEventName.blocktouch, false, request);
      request.timer = setTimeout(function () { finish(false); }, $z1AdPlacements.REWARDED_AD_TIMEOUT_MS);
      $z1PlatformManager.PlatformManager.getInstance().playMultitonVideo(t, e, n, function (value) { finish(true, value); }, function () { finish(false); }, u);
    } catch (error) {
      if (request.done) throw error;
      finish(false);
    }
    return true;
  };
  _ctor.prototype.showInsert = function (t) {
    var audio = $z1AudioMgr.AudioMgr.getInstance();
    var request = { done: false, paused: false, timer: null };
    function finish() {
      if (request.done) return;
      request.done = true;
      if (request.timer !== null) clearTimeout(request.timer);
      request.timer = null;
      if (request.paused) audio.resumeAllMusic(request);
    }
    try {
      request.paused = true;
      audio.pauseAllMusic(request);
      request.timer = setTimeout(finish, $z1AdPlacements.REWARDED_AD_TIMEOUT_MS);
      $z1PlatformManager.PlatformManager.getInstance().showInsertAd(t, finish);
    } catch (error) {
      finish();
      $z1LogMgr.LogMgr.getInstance().debug(error && error.message || error);
    }
  };
  _ctor.prototype.showBanner = function (t) {
    $z1PlatformManager.PlatformManager.getInstance().showBanner(t);
  };
  _ctor.prototype.hideBanner = function () {
    $z1PlatformManager.PlatformManager.getInstance().hideBanner();
  };
  _ctor.prototype.getNeedOpenSubGame = function () {
    if ($z1PlatformManager.PlatformManager.currentPlatform == $z1BasePlatform.Platform.BYTEDANCE) {
      var t = tt.getLaunchOptionsSync().query.guanka;
      if (t) {
        return t;
      }
    }
    return -1;
  };
  _ctor.prototype.getUserInfo = function (t) {
    $z1PlatformManager.PlatformManager.getInstance().getUserInfo(t);
  };
  _ctor.prototype.requestCheckVersion = function (t) {
    $z1AppManager.IAppManager.requestCheckVersion(t);
  };
  _ctor.prototype.getCheckVersion = function (t) {
    return $z1AppManager.IAppManager.getCheckVersion(t);
  };
  _ctor.prototype.hasVerify = function () {
    return $z1PlatformManager.PlatformManager.getInstance().hasVerify();
  };
  _ctor.prototype.recordScreen = function () {
    $z1PlatformManager.PlatformManager.getInstance().recordVideo();
  };
  _ctor.prototype.pauseRecord = function () {
    $z1PlatformManager.PlatformManager.getInstance().pauseRecord();
  };
  _ctor.prototype.restartRecord = function () {
    $z1PlatformManager.PlatformManager.getInstance().resumeRecord();
  };
  _ctor.prototype.resumeRecord = function () {
    $z1PlatformManager.PlatformManager.getInstance().resumeRecord();
  };
  _ctor.prototype.shareImg = function (t, e) {
    $z1PlatformManager.PlatformManager.getInstance().shareImg(t, e);
  };
  _ctor.prototype.share = function (t, e) {
    $z1PlatformManager.PlatformManager.getInstance().shareVideo(t, e);
  };
  _ctor.prototype.getShare = function () {
    return $z1PlatformManager.PlatformManager.getInstance().canShare();
  };
  _ctor.prototype.stopRecord = function (t, e) {
    $z1PlatformManager.PlatformManager.getInstance().stopRecorderManager(t, e);
  };
  _ctor.prototype.openNotify = function () {
    $z1PlatformManager.PlatformManager.getInstance().openNotify();
  };
  _ctor.prototype.toAppStore = function () {
    $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().getToAppStore() || $z1PlatformManager.PlatformManager.getInstance().toAppStore(function (t) {
      1 == t && $z1PlayerMgr.PlayerMgr.getInstance().getTrackData().setToAppStore();
    });
  };
  _ctor.prototype.getSystem = function () {
    return $z1PlatformManager.PlatformManager.getInstance().getSystem();
  };
  _ctor.prototype.getIsIos = function () {
    return $z1PlatformManager.PlatformManager.getInstance().getSystem() == $z1Config.SystemPlatform.IOS;
  };
  _ctor.prototype.getIsAndroid = function () {
    return $z1PlatformManager.PlatformManager.getInstance().getSystem() == $z1Config.SystemPlatform.ANDROID;
  };
  _ctor.prototype.shark = function (t) {
    undefined === t && (t = 0);
    $z1PlatformManager.PlatformManager.getInstance().shark(t);
  };
  _ctor.prototype.checkShortcut = function (t, e) {
    $z1PlatformManager.PlatformManager.getInstance().checkShortcut(t, e);
  };
  _ctor.prototype.addShortcut = function (t, e) {
    $z1PlatformManager.PlatformManager.getInstance().addShortcut(t, e);
  };
  _ctor.prototype.checkCanOpenSideBar = function (t) {
    $z1PlatformManager.PlatformManager.getInstance().checkCanOpenSideBar(t);
  };
  _ctor.prototype.openSideBar = function (t) {
    $z1PlatformManager.PlatformManager.getInstance().openSideBar(t);
  };
  _ctor.prototype.isFromBroadside = function (t) {
    return $z1PlatformManager.PlatformManager.getInstance().isFromBroadside(t);
  };
  return _ctor;
}();
exports.SdkMgr = exp_SdkMgr;
