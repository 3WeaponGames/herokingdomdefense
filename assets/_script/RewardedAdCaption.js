"use strict";

var LanguageMgr = require("LanguageMgr").LanguageMgr;

// Use the existing hit target. Only the text and its bounds change.
exports.show = function (parent, rewardKey, params, options) {
  options = options || {};
  var node = parent.getChildByName("RewardedAdCaption");
  if (!node) {
    node = new cc.Node("RewardedAdCaption");
    node.parent = parent;
    var label = node.addComponent(cc.Label);
    label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
    label.verticalAlign = cc.Label.VerticalAlign.CENTER;
    label.overflow = cc.Label.Overflow.SHRINK;
    label.enableWrapText = false;
    label._localizedFontRole = "body";
    var outline = node.addComponent(cc.LabelOutline);
    outline.width = 2;
    outline.color = cc.Color.BLACK;
  }
  var width = options.width || parent.width - 12;
  var height = options.height || parent.height - 8;
  var x = options.x === undefined ? parent.width * (.5 - parent.anchorX) : options.x;
  var y = options.y === undefined ? parent.height * (.5 - parent.anchorY) : options.y;
  node.setPosition(x, y);
  node.setContentSize(width, height);
  node.active = true;
  var caption = node.getComponent(cc.Label);
  var lines = rewardKey ? 2 : 1;
  caption.fontSize = Math.min(options.fontSize || 36, Math.floor(height / (1.2 * lines)));
  caption.lineHeight = Math.ceil(caption.fontSize * 1.15);
  var language = LanguageMgr.getInstance();
  if (rewardKey) {
    language.bindLabel(caption, "ui.ad.watchWithReward", [language.formatToken(rewardKey, params)]);
  } else {
    language.bindLabel(caption, "ui.ad.watch");
  }
  (options.hide || []).forEach(function (name) {
    var child = parent.getChildByName(name);
    if (child) child.active = false;
  });
  return node;
};
