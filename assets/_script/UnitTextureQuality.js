"use strict";

var KEY = "project-cocos.unitTextureQuality";
var levels = ["high", "medium", "low"];
var sizes = { high: 2048, medium: 1024, low: 512 };
var pageNames = ["monster1-0", "monster1-1", "monster2-0", "monster2-1", "monster3-0", "monster3-1", "monster3-2"];
var selected, active, available = false;

function current() {
  if (!selected) {
    try { selected = cc.sys.localStorage.getItem(KEY); } catch (error) { selected = null; }
    if (levels.indexOf(selected) < 0) selected = "high";
  }
  return selected;
}

function set(quality) {
  if (levels.indexOf(quality) < 0 || current() === quality) return;
  try { cc.sys.localStorage.setItem(KEY, quality); } catch (error) { return; }
  selected = quality;
}

function install() {
  if (active) return;
  var resources = cc.resources, manager = cc.assetManager;
  if (!resources || !manager || !resources.getInfoWithPath || !manager.transformPipeline ||
      !manager.utils || !manager.utils.getUrlWithUuid) return;

  // Hold both choices for this launch so shared assets keep one GPU image.
  active = current();
  var environment = require("EnvironmentTextureQuality").install(active);
  available = installUnits(resources, manager) || environment;
}

function installUnits(resources, manager) {
  if (typeof sp === "undefined" || !sp.SkeletonData) return false;
  var rig = sp.SkeletonData.prototype, method = cc.sys.isNative ? "init" : "_getAtlas";
  if (typeof rig[method] !== "function") return false;

  var paths = { medium: {}, low: {} };
  var complete = pageNames.every(function (name) {
    var original = resources.getInfoWithPath("unit-library/" + name.split("-")[0] + "/Units/" + name, cc.Texture2D);
    return !!original && ["medium", "low"].every(function (quality) {
      var variant = resources.getInfoWithPath("unit-textures/" + quality + "/" + name, cc.Texture2D);
      if (!variant) return false;
      var url = manager.utils.getUrlWithUuid(variant.uuid, { isNative: true, nativeExt: ".png" });
      if (url) paths[quality][original.uuid] = url;
      return !!url;
    });
  });
  if (!complete || active === "high") return complete;
  var urls = paths[active], edge = sizes[active], parse = rig[method];
  manager.transformPipeline.append(function (task) {
    task.output = task.input;
    task.input.forEach(function (item) {
      if (item.isNative && item.ext === ".png" && urls[item.uuid]) item.url = urls[item.uuid];
    });
  });

  // Spine's atlas coordinates are authored in the original pixel space. Give
  // the parser that coordinate space while keeping the smaller GPU allocation.
  rig[method] = function () {
    var restored = [];
    (this.textures || []).forEach(function (texture) {
      if (!texture || !urls[texture._uuid || texture.uuid] || texture.width !== edge || texture.height !== edge) return;
      restored.push(texture);
      texture.width = texture.height = sizes.high;
    });
    try { return parse.apply(this, arguments); }
    finally { restored.forEach(function (texture) { texture.width = texture.height = edge; }); }
  };
  return true;
}

exports.install = install;
exports.available = function () { return available; };
exports.current = current;
exports.set = set;
exports.levels = levels;
