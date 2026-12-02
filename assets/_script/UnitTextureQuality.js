"use strict";

var KEY = "project-cocos.unitTextureQuality";
var levels = ["high", "medium", "low"];
var sizes = { high: 2048, medium: 1024, low: 512 };
var pageNames = ["monster1-0", "monster1-1", "monster2-0", "monster2-1", "monster3-0", "monster3-1", "monster3-2"];
var imageExtension = /^\.(?:png|jpe?g|webp)$/;
var textures = Object.create(null);
var manager, selected, status = "ready";

function current() {
  if (!selected) {
    try { selected = cc.sys.localStorage.getItem(KEY); } catch (error) { selected = null; }
    if (levels.indexOf(selected) < 0) selected = "high";
  }
  return selected;
}

function matches(image, source) {
  return image && image.width === source.width && image.height === source.height;
}

function discard(image) {
  if (image && typeof image.close === "function") image.close();
}

function isOriginalMapImage(page, source, image) {
  return page.environment && source === page.high && image &&
    Number.isInteger(image.width) && Number.isInteger(image.height) && image.width > 0 && image.height > 0;
}

function useOriginalDimensions(page, source, image) {
  if (matches(image, source) || !isOriginalMapImage(page, source, image)) return;
  // Repacking a map can resize its original atlas while keeping the texture UUID.
  page.width = source.width = image.width;
  page.height = source.height = image.height;
  page.medium = page.low = source;
  page.originalOnly = true;
}

function readImage(page, source, flipY, premultiplyAlpha) {
  return new Promise(function (resolve, reject) {
    manager.loadAny({ url: source.url, ext: source.ext, __flipY__: flipY, __premultiplyAlpha__: premultiplyAlpha },
      function (error, image) {
        if (error) return reject(error);
        if (matches(image, source) || isOriginalMapImage(page, source, image)) return resolve(image);
        discard(image);
        reject(new Error("Unexpected graphics texture size: " + source.url));
      });
  });
}

function upload(texture, image, source, page) {
  // The existing GPU texture is shared by SpriteFrames and live Spine rigs.
  texture.packable = false;
  useOriginalDimensions(page, source, image);
  texture._nativeAsset = image;
  if (!matches(texture, source)) throw new Error("Graphics texture upload did not complete: " + source.url);
  if (page.originalOnly) {
    // Existing frames may have cached UVs using the obsolete atlas dimensions.
    manager.assets.forEach(function (asset) {
      if (asset instanceof cc.SpriteFrame && asset._texture === texture && cc.isValid(asset, true)) asset._calculateUV();
    });
  }
}

async function commit(quality, targets, images) {
  var updated = [];
  try {
    targets.forEach(function (row) {
      var prepared = images.get(row.texture);
      images.delete(row.texture);
      updated.push(row);
      upload(row.texture, prepared.image, row.source, row.page);
    });
    cc.sys.localStorage.setItem(KEY, quality);
    selected = quality;
  } catch (error) {
    await Promise.all(updated.map(async function (row) {
      var texture = row.texture, source = row.page[current()];
      if (!cc.isValid(texture, true)) return;
      try {
        var image = await readImage(row.page, source, texture._flipY, texture._premultiplyAlpha);
        if (cc.isValid(texture, true)) upload(texture, image, source, row.page);
        else discard(image);
      } catch (restoreError) { cc.warn("Could not restore graphics texture", restoreError); }
    }));
    throw error;
  }
}

async function set(quality) {
  if (levels.indexOf(quality) < 0 || quality === current() || status === "applying" || !available()) return false;
  status = "applying";
  var images = new Map();
  try {
    // An asset may finish loading or leave its scene while downloads are in flight.
    // Take the final inventory and upload it together before publishing the preset.
    for (;;) {
      var targets = [];
      Object.keys(textures).forEach(function (id) {
        var page = textures[id], texture = manager.assets.get(id), source = page[quality];
        if (page.high && texture && texture.loaded && cc.isValid(texture, true) && !matches(texture, source)) {
          targets.push({ texture: texture, page: page, source: source });
        }
      });
      var missing = targets.filter(function (row) {
        var prepared = images.get(row.texture);
        return !prepared || prepared.source !== row.source;
      });
      if (!missing.length) {
        await commit(quality, targets, images);
        status = "ready";
        return true;
      }
      var failure;
      await Promise.all(missing.map(async function (row) {
        var texture = row.texture;
        try {
          var image = await readImage(row.page, row.source, texture._flipY, texture._premultiplyAlpha);
          var previous = images.get(texture);
          if (previous && previous.image !== image) discard(previous.image);
          images.set(texture, { source: row.source, image: image });
        }
        catch (error) { failure = error; }
      }));
      if (failure) throw failure;
    }
  } catch (error) {
    status = "failed";
    cc.warn("Could not apply graphics quality", error);
    return false;
  } finally { images.forEach(function (prepared) { discard(prepared.image); }); }
}

function route(manager) {
  manager.transformPipeline.append(function (task) {
    task.output = task.input;
    task.input.forEach(function (item) {
      var page = textures[item.uuid];
      if (!page || !item.isNative || !imageExtension.test(item.ext)) return;
      if (!page.high) page.high = { url: item.url, ext: item.ext, width: page.width, height: page.height };
      var source = page[current()];
      item.options.textureQualityPage = page;
      item.options.textureQualitySource = source;
      item.url = source.url;
      item.ext = source.ext;
    });
  });

  function finishCurrent(page, options, complete, source) {
    source = source || page[current()];
    readImage(page, source, options.__flipY__, options.__premultiplyAlpha__).then(function (image) {
      useOriginalDimensions(page, source, image);
      if (source === page[current()]) complete(null, image);
      else { discard(image); finishCurrent(page, options, complete); }
    }, function (error) {
      if (source === page[current()]) complete(error);
      else finishCurrent(page, options, complete);
    });
  }

  // A preload or decode may have started under the previous preset.
  var parse = manager.parser.parse;
  manager.parser.parse = function (id, file, type, options, complete) {
    var page = options && options.textureQualityPage;
    if (!page) return parse.apply(this, arguments);
    return parse.call(this, id, file, type, options, function (error, image) {
      var source = page[current()], requested = options.textureQualitySource;
      if (!error && requested === source && matches(image, source)) complete(null, image);
      else if (error && requested === source) complete(error);
      else {
        // A decoded result can be cached under the texture UUID. Confirm the
        // size of a mismatched original through its direct native URL.
        var verifyOriginal = page.environment && !error && requested === page.high && !matches(image, requested);
        finishCurrent(page, options, complete, verifyOriginal ? requested : source);
      }
    });
  };
}

function installUnits(resources, manager) {
  if (!resources.getInfoWithPath || typeof sp === "undefined" || !sp.SkeletonData) return;
  var rig = sp.SkeletonData.prototype, method = cc.sys.isNative ? "init" : "_getAtlas";
  if (typeof rig[method] !== "function") return;

  var pages = Object.create(null);
  pageNames.forEach(function (name) {
    var original = resources.getInfoWithPath("unit-library/" + name.split("-")[0] + "/Units/" + name, cc.Texture2D);
    if (!original) return;
    var page = { width: sizes.high, height: sizes.high };
    var complete = ["medium", "low"].every(function (quality) {
      var variant = resources.getInfoWithPath("unit-textures/" + quality + "/" + name, cc.Texture2D);
      if (!variant) return false;
      var url = manager.utils.getUrlWithUuid(variant.uuid, { isNative: true, nativeExt: ".png" });
      if (url) page[quality] = { url: url, ext: ".png", width: sizes[quality], height: sizes[quality] };
      return !!url;
    });
    if (complete) textures[original.uuid] = pages[original.uuid] = page;
  });
  if (!Object.keys(pages).length) return;

  var parse = rig[method];
  rig[method] = function () {
    var restored = [];
    (this.textures || []).forEach(function (texture) {
      var page = texture && pages[texture._uuid || texture.uuid];
      if (!page || matches(texture, page)) return;
      restored.push([texture, texture.width, texture.height]);
      texture.width = texture.height = sizes.high;
    });
    try { return parse.apply(this, arguments); }
    finally { restored.forEach(function (row) { row[0].width = row[1]; row[0].height = row[2]; }); }
  };
}

function install() {
  if (manager) return;
  var resources = cc.resources, assetManager = cc.assetManager;
  if (!resources || !assetManager || !assetManager.assets || !assetManager.loadAny || !assetManager.transformPipeline ||
      !assetManager.parser || !assetManager.parser.parse || !assetManager.utils || !assetManager.utils.getUrlWithUuid ||
      (cc.game && cc.game.renderType === cc.game.RENDER_TYPE_CANVAS)) return;
  manager = assetManager;
  require("EnvironmentTextureQuality").install(resources, manager, textures);
  installUnits(resources, manager);
  if (available()) route(manager);
}

function available() { return Object.keys(textures).length > 0; }

exports.install = install;
exports.available = available;
exports.current = current;
exports.set = set;
exports.status = function () { return status; };
exports.levels = levels;
