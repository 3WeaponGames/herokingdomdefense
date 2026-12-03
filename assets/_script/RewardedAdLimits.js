"use strict";

var placements = require("AdPlacements").RewardedAdPlacements;

function limit(placement, battle) {
  var rule = placements[placement];
  return battle && battle.endless && rule.endlessLimit || rule.limit;
}

function remaining(uses, placement, battle) {
  var max = limit(placement, battle);
  if (placements[placement].perWave) {
    if (!battle || !Number.isSafeInteger(battle.round) || battle.round < 1) return 0;
    if (!uses || uses[placement + ".wave"] !== battle.round) return max;
  }
  var count = uses && uses[placement];
  return Math.max(0, max - (Number.isSafeInteger(count) && count > 0 ? count : 0));
}

exports.remaining = remaining;
exports.use = function (uses, placement, battle) {
  var left = remaining(uses, placement, battle);
  if (!left) return false;
  uses[placement] = limit(placement, battle) - left + 1;
  if (placements[placement].perWave) uses[placement + ".wave"] = battle.round;
  return true;
};

function showCounter(button, text, enabled, daily, wide) {
  var node = button.getChildByName("AdUsesRemaining");
  if (!node) {
    node = new cc.Node("AdUsesRemaining");
    node.parent = button;
    var label = node.addComponent(cc.Label);
    label.fontSize = 27;
    label.lineHeight = 30;
    label.overflow = cc.Label.Overflow.SHRINK;
    label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
    label.verticalAlign = cc.Label.VerticalAlign.CENTER;
    label.enableWrapText = false;
    node.setContentSize(104, 30);
    var outline = node.addComponent(cc.LabelOutline);
    outline.width = 2;
    outline.color = cc.Color.BLACK;
  }
  node.setPosition(button.width * (.5 - button.anchorX), -button.height * button.anchorY - 16);
  node.width = wide ? button.width : 104;
  var count = node.getComponent(cc.Label);
  if (count.string !== text) count.string = text;
  var control = button.getComponent(cc.Button);
  if (control) {
    control.enableAutoGrayEffect = !daily;
    control.interactable = daily || enabled;
  }
  if (daily || !control) {
    var background = button.getComponent(cc.Sprite);
    if (background) background.setState(enabled ? cc.Sprite.State.NORMAL : cc.Sprite.State.GRAY);
  }
}

exports.show = function (button, placement, left, daily, battle) {
  showCounter(button, left + "/" + limit(placement, battle), left > 0, daily, false);
};
exports.showPrice = function (button, text, enabled) {
  showCounter(button, text, enabled, false, true);
};

exports.explainDailyLimit = function (owner) {
  owner.openUI(require("Config").UIID.UITips, owner.T("ui.ad.dailyExhausted"));
};
