var callbackName = "hkdOnAdMobRewardedResult";
var bridge = "org/cocos2dx/javascript/HkdAdMobRewarded";
var placements = require("AdPlacements").RewardedAdPlacements;
var nextRequestId = 0;
var mode;
var privacyOptionsRequired = false;

function getMode() {
  if (typeof cc === "undefined" || !cc.sys || !cc.sys.isNative || cc.sys.os !== cc.sys.OS_ANDROID ||
      typeof window === "undefined" || typeof jsb === "undefined" || !jsb.reflection) return "";
  if (mode === undefined) {
    try {
      mode = jsb.reflection.callStaticMethod(bridge, "getRewardedAdMode", "()Ljava/lang/String;") || "";
    } catch (error) {
      mode = "";
    }
  }
  return mode;
}

function usesLiveAdUnit() {
  return getMode() === "live";
}

function handles(placementId) {
  if (!Object.prototype.hasOwnProperty.call(placements, placementId)) return false;
  var currentMode = getMode();
  return currentMode === "demo" || currentMode === "live";
}

function preload() {
  if (!getMode()) return;
  window.hkdOnAdMobPrivacyOptionsChanged = function (required) {
    privacyOptionsRequired = required === true;
  };
  try {
    jsb.reflection.callStaticMethod(bridge, "preloadRewardedAd", "()V");
  } catch (error) {
    console.warn("Could not preload a rewarded ad", error);
  }
}

exports.tryShow = function (placementId, onRewarded, onFailure, onReady) {
  if (!handles(placementId)) return null;
  var requestId = ++nextRequestId;
  var opening = false;
  function release() {
    if (window[callbackName] !== onResult) return;
    delete window[callbackName];
    try {
      jsb.reflection.callStaticMethod(bridge, "cancelRewardedAd", "(I)V", requestId);
    } catch (error) {
      console.warn("Could not cancel the rewarded ad", error);
    }
  }
  function onResult(id, result) {
    if (id !== requestId || window[callbackName] !== onResult) return;
    if (result === "ready") {
      if (opening) return;
      opening = true;
      var started = false;
      try {
        if ((!onReady || onReady() !== false) && window[callbackName] === onResult) {
          started = jsb.reflection.callStaticMethod(bridge, "presentRewardedAd", "(I)Z", requestId);
        }
      } catch (error) {
        console.warn("Could not open the rewarded ad", error);
      }
      if (started !== true && window[callbackName] === onResult) {
        release();
        if (onFailure) onFailure();
      }
      return;
    }
    delete window[callbackName];
    var callback = result === true ? onRewarded : onFailure;
    if (callback) callback();
  }

  window[callbackName] = onResult;
  var started = false;
  try {
    started = jsb.reflection.callStaticMethod(bridge, "showRewardedAd", "(ILjava/lang/String;)Z", requestId, placementId);
  } catch (error) {
    delete window[callbackName];
    throw error;
  }
  if (started !== true) onResult(requestId, false);
  return release;
};

exports.handles = handles;
exports.usesLiveAdUnit = usesLiveAdUnit;
exports.preload = preload;
exports.privacyOptionsRequired = function () { return privacyOptionsRequired; };
exports.showPrivacyOptions = function () {
  if (privacyOptionsRequired) jsb.reflection.callStaticMethod(bridge, "showPrivacyOptions", "()V");
};
