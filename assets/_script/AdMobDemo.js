var callbackName = "hkdOnAdMobDemoResult";
var nextRequestId = 0;

function isDemoBuild() {
  if (typeof cc === "undefined" || !cc.sys || !cc.sys.isNative || cc.sys.os !== cc.sys.OS_ANDROID ||
      typeof window === "undefined" || typeof jsb === "undefined" || !jsb.reflection) return false;
  var packageName = jsb.reflection.callStaticMethod("org/cocos2dx/lib/Cocos2dxHelper", "getPackageName", "()Ljava/lang/String;");
  return typeof packageName === "string" && /\.admobtest$/.test(packageName);
}

exports.tryShow = function (placementId, onRewarded, onFailure) {
  if (placementId !== "home.energy.refill" || !isDemoBuild()) return null;
  var requestId = ++nextRequestId;
  function release() {
    if (window[callbackName] === onResult) delete window[callbackName];
  }
  function onResult(id, earned) {
    if (id !== requestId || window[callbackName] !== onResult) return;
    release();
    var callback = earned === true ? onRewarded : onFailure;
    if (callback) callback();
  }

  window[callbackName] = onResult;
  var started = false;
  try {
    started = jsb.reflection.callStaticMethod("org/cocos2dx/javascript/HkdAdMobRewarded", "showEnergyRefill", "(I)Z", requestId);
  } catch (error) {
    release();
    throw error;
  }
  if (started !== true) onResult(requestId, false);
  return release;
};
