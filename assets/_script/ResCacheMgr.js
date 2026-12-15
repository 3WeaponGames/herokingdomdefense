var cc__extends = __extends;
Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.ResCacheMgr = undefined;
var $z1BaseMgr = require("BaseMgr");
var $z1TimeUtils = require("TimeUtils");
var $z1UIUtils = require("UIUtils");
var $z1ResourceMgr = require("ResourceMgr");
var exp_ResCacheMgr = function (t) {
  function _ctor() {
    var e = t.call(this) || this;
    e.temporaryCache = [];
    e.permanentCache = [];
    e.isStartDecRef = false;
    e.permanentCacheKeyMap = new Map();
    return e;
  }
  cc__extends(_ctor, t);
  _ctor.getInstance = function () {
    null == this.instance && (this.instance = new _ctor());
    return this.instance;
  };
  _ctor.prototype.init = function () {
    this.startDecRef();
  };
  _ctor.prototype.startDecRef = function () {
    if (!this.isStartDecRef) {
      this.isStartDecRef = true;
      $z1UIUtils.UIUtils.schedule(this.autoRelease, this, 1);
    }
  };
  _ctor.prototype.autoRelease = function () {
    var now = $z1TimeUtils.TimeUtils.GetTimeBySecond(), failure;
    // Both caches can index the same asset. Expire temporary credits first so
    // the permanent index drops entries when their last reference goes away.
    var caches = [this.temporaryCache, this.permanentCache];
    for (var group = 0; group < caches.length; group++) {
      var cache = caches[group];
      for (var index = cache.length - 1; index >= 0; index--) {
        var entry = cache[index], asset = entry && entry.asset;
        if (group === 0 && cc.isValid(asset) && asset.refCount > 0 && now - entry.releaseTime >= entry.cacheTime && entry.defCount > 0) {
          var credits = entry.defCount;
          entry.defCount = 0;
          for (var credit = 0; credit < credits && asset.refCount > 0; credit++) {
            try { asset.decRef(); } catch (error) { if (!failure) failure = error; }
          }
        }
        if (cc.isValid(asset) && !(asset.refCount <= 0)) continue;
        cache.splice(index, 1);
        if (entry && entry.releaseDependency) {
          try { entry.releaseDependency(); } catch (error) { if (!failure) failure = error; }
        }
      }
    }
    if (failure) console.error("Could not release an expired resource", failure);
  };
  _ctor.prototype.refreshTime = function (t) {
    var e = $z1TimeUtils.TimeUtils.GetTimeBySecond();
    for (var n = 0; n < t.length; n++) {
      for (var i = 0; i < this.temporaryCache.length; i++) {
        var a = t[n];
        var o = this.temporaryCache[i];
        if (a.cachekey == o.cachekey && a.type == o.type && (!a.asset || a.asset === o.asset)) {
          this.temporaryCache[i].releaseTime = e;
          this.temporaryCache[i].defCount += a.defCount;
          this.temporaryCache[i].canRelease = false;
          break;
        }
      }
    }
  };
  _ctor.prototype.addAssets = function (t, e) {
    if (t && t.asset) {
      var n = e ? this.temporaryCache : this.permanentCache;
      var i = this.isExistKey(t.cachekey, t.type, n, t.asset);
      if (-1 == i) {
        n.push(t);
      } else {
        // A cache hit or concurrent load must not erase pending owner releases.
        n[i].cacheTime = Math.max(n[i].cacheTime, t.cacheTime);
      }
    }
  };
  _ctor.prototype.addAssetKeyToMap = function (t, e, n, i, asset) {
    var a = this.permanentCacheKeyMap.get(t);
    var o = new $z1ResourceMgr.ResCacheKey(e, n, i, asset);
    if (a && a.length > 0) {
      a.push(o);
    } else {
      var r = [];
      r.push(o);
      this.permanentCacheKeyMap.set(t, r);
    }
  };
  _ctor.prototype.releaseAssetsFromMap = function (owner) {
    var acquisitions = this.permanentCacheKeyMap.get(owner);
    this.permanentCacheKeyMap.delete(owner);
    if (!acquisitions || !acquisitions.length) return;

    var cache = this.permanentCache, byAsset = new Map(), retired = new Set(), errors = [];
    for (var entry of cache) {
      if (!entry) continue;
      var group = byAsset.get(entry.asset);
      if (!group) byAsset.set(entry.asset, group = []);
      group.push(entry);
    }
    for (var acquisition of acquisitions) {
      var matches = acquisition.asset ? byAsset.get(acquisition.asset) : cache;
      if (!matches) continue;
      for (var record of matches) {
        if (!record || retired.has(record) || record.cachekey !== acquisition.cachekey || record.type !== acquisition.type) continue;
        try { record.asset.decRef(); } catch (error) { errors.push(error); }
        if (record.asset.refCount <= 0) {
          retired.add(record);
          if (record.releaseDependency) {
            try { record.releaseDependency(); } catch (error) { errors.push(error); }
          }
        }
        break;
      }
    }
    var next = 0;
    for (var retained of cache) {
      if (!retired.has(retained)) cache[next++] = retained;
    }
    cache.length = next;
    if (errors.length) throw errors[0];
  };
  _ctor.prototype.getAssets = function (bundle, path, type, temporary) {
    var key = bundle + "/" + path;
    var name = cc.js.getClassName(type);
    var first = temporary ? this.temporaryCache : this.permanentCache;
    var second = temporary ? this.permanentCache : this.temporaryCache;
    for (var group = 0; group < 2; group++) {
      var entries = group ? second : first;
      for (var i = entries.length - 1; i >= 0; i--) {
        var entry = entries[i];
        if (entry.cachekey === key && entry.type === name && cc.isValid(entry.asset) && !(entry.asset.refCount <= 0)) return entry;
      }
    }
    return null;
  };
  _ctor.prototype.isExistKey = function (t, e, n, asset) {
    for (var i = 0; i < n.length; i++) {
      var a = n[i];
      if (a && a.cachekey == t && a.type == e && (!asset || a.asset === asset)) {
        return i;
      }
    }
    return -1;
  };
  _ctor.prototype.visitAsset = function (t, e) {
    if (t._uuid) {
      e.push(t._uuid);
    } else if (t instanceof cc.SpriteFrame) {
      var n;
      var i = t;
      if (i._original) {
        (n = i._original._texture) && e.push(n._uuid);
      } else {
        (n = i.getTexture()) && e.push(n._uuid);
      }
    }
  };
  _ctor.prototype.visitComponent = function (t, e) {
    var n = Object.getOwnPropertyNames(t);
    for (var i = 0; i < n.length; i++) {
      var a = n[i];
      if ("node" !== a && "__eventTargets" !== a) {
        var o = t[a];
        if (o instanceof cc.NodePool) {
          this.visitNodePool(o, e);
        } else if ("object" == typeof o && o) {
          if (Array.isArray(o)) {
            for (var r = 0; r < o.length; r++) {
              (l = o[r]) instanceof cc.Asset && this.visitAsset(l, e);
            }
          } else if (o.constructor && o.constructor !== Object) {
            o instanceof cc.Asset && this.visitAsset(o, e);
          } else {
            var s = Object.getOwnPropertyNames(o);
            for (r = 0; r < s.length; r++) {
              var l;
              (l = o[s[r]]) instanceof cc.Asset && this.visitAsset(l, e);
            }
          }
        }
      }
    }
  };
  _ctor.prototype.visitNode = function (t, e) {
    for (var n = 0; n < t._components.length; n++) {
      this.visitComponent(t._components[n], e);
    }
    for (n = 0; n < t._children.length; n++) {
      this.visitNode(t._children[n], e);
    }
  };
  _ctor.prototype.visitNodePool = function (t, e) {
    var n = t._pool;
    for (var i = 0; i < n.length; i++) {
      var a = n[i];
      this.visitNode(a, e);
    }
  };
  _ctor.instance = null;
  return _ctor;
}($z1BaseMgr.default);
exports.ResCacheMgr = exp_ResCacheMgr;
