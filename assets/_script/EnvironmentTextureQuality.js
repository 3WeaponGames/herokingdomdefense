"use strict";

var FOLDER = "environment-textures/";
var VARIANT = /\/([0-9a-f-]{36})_(\d+)x(\d+)$/;
var SCALE = { medium: .75, low: .5 };

function install(resources, manager, textures) {
  var frame = cc.SpriteFrame && cc.SpriteFrame.prototype;
  if ((cc.sys.capabilities && cc.sys.capabilities.webp === false) ||
      !frame || !frame._checkRect || !frame._calculateUV || !resources.getDirWithPath) return;

  var maps = Object.create(null);
  Object.keys(SCALE).forEach(function (quality) {
    resources.getDirWithPath(FOLDER + quality, cc.Texture2D).forEach(function (variant) {
      var source = VARIANT.exec(variant.path);
      if (!source) return;
      var width = +source[2], height = +source[3], page = maps[source[1]];
      if (!page) page = maps[source[1]] = { width: width, height: height, environment: true };
      if (page.width !== width || page.height !== height) return;
      var url = manager.utils.getUrlWithUuid(variant.uuid, { isNative: true, nativeExt: ".webp" });
      if (url) page[quality] = { url: url, ext: ".webp",
        width: Math.max(1, Math.round(width * SCALE[quality])), height: Math.max(1, Math.round(height * SCALE[quality])) };
    });
  });
  Object.keys(maps).forEach(function (id) {
    var page = maps[id];
    if (page.medium && page.low) textures[id] = page;
    else delete maps[id];
  });
  if (!Object.keys(maps).length) return;

  // Use source pixels for frame bounds and UVs, including after a live upload.
  function inSourcePixels(method, owner, args, texture) {
    var source = texture && maps[texture._uuid];
    if (!source || !source.high) return method.apply(owner, args);
    var width = texture.width, height = texture.height;
    // Dynamic atlas copies would keep the old pixels after a preset change.
    texture.packable = false;
    texture.width = source.width;
    texture.height = source.height;
    try { return method.apply(owner, args); }
    finally { texture.width = width; texture.height = height; }
  }

  var checkRect = frame._checkRect, calculateUV = frame._calculateUV;
  frame._checkRect = function (texture) { return inSourcePixels(checkRect, this, arguments, texture); };
  frame._calculateUV = function () { return inSourcePixels(calculateUV, this, arguments, this._texture); };
}

exports.install = install;
