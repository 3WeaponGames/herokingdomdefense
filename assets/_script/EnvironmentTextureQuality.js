"use strict";

var FOLDER = "environment-textures/";
var VARIANT = /\/([0-9a-f-]{36})_(\d+)x(\d+)$/;
var NATIVE_IMAGE = /^\.(?:png|jpe?g|webp)$/;

function install(quality) {
  var resources = cc.resources, manager = cc.assetManager;
  var frame = cc.SpriteFrame && cc.SpriteFrame.prototype;
  // The Canvas renderer reads source pixels from the authored SpriteFrame rect.
  if ((cc.game && cc.game.renderType === cc.game.RENDER_TYPE_CANVAS) ||
      (cc.sys.capabilities && cc.sys.capabilities.webp === false) ||
      !frame || !frame._checkRect || !frame._calculateUV || !resources.getDirWithPath) return false;

  var variants = resources.getDirWithPath(FOLDER + (quality === "high" ? "medium" : quality), cc.Texture2D);
  if (quality === "high") return variants.length > 0;

  var replacements = Object.create(null);
  variants.forEach(function (variant) {
    var source = VARIANT.exec(variant.path);
    if (!source) return;
    var url = manager.utils.getUrlWithUuid(variant.uuid, { isNative: true, nativeExt: ".webp" });
    if (url) replacements[source[1]] = { width: +source[2], height: +source[3], url: url };
  });
  if (!Object.keys(replacements).length) return false;

  manager.transformPipeline.append(function (task) {
    task.output = task.input;
    task.input.forEach(function (item) {
      var replacement = replacements[item.uuid];
      if (replacement && item.isNative && NATIVE_IMAGE.test(item.ext)) {
        item.url = replacement.url;
        item.ext = ".webp";
      }
    });
  });

  // Use source pixels for frame bounds and UVs, then restore the GPU image size.
  function inSourcePixels(method, owner, args, texture) {
    var source = texture && replacements[texture._uuid];
    if (!source || texture.width >= source.width || texture.height >= source.height) return method.apply(owner, args);
    var width = texture.width, height = texture.height;
    texture.packable = false;
    texture.width = source.width;
    texture.height = source.height;
    try { return method.apply(owner, args); }
    finally { texture.width = width; texture.height = height; }
  }

  var checkRect = frame._checkRect, calculateUV = frame._calculateUV;
  frame._checkRect = function (texture) { return inSourcePixels(checkRect, this, arguments, texture); };
  frame._calculateUV = function () { return inSourcePixels(calculateUV, this, arguments, this._texture); };
  return true;
}

exports.install = install;
