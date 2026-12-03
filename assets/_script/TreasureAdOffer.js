"use strict";
var AdMob = require("AdMob");
var Data = require("KinghtFallDataMgr").KinghtFallDataMgr;
var GameConfig = require("KinghtFallConfig");
var Config = require("Config");
var UIMgr = require("UIMgr").UIMgr;

exports.confirm = function (owner, player, box, request, placement) {
  if (!AdMob.usesLiveAdUnit()) return false;
  var data = Data.getInstance();
  var progress = player.getUserData().getShopInfo(box.ID) || { video: 0, time: 0 };
  var guarantee = Number(progress.time) + 1 >= box.GuarantNumber;
  var banner = data.getBannerCfg(guarantee ? box.GuarantBanner : box.Banner);
  var rewards = new Map();
  banner.forEach(function (entry) {
    if (!(parseFloat(entry.Weight) > 0)) return;
    var relic = data.getTreasureCfgById(entry.RewardID);
    var good = relic && data.getGoodsCfgById(relic.goodID);
    if (!good || !good.name) return;
    var conversion = relic.Conversion && data.getGoodsCfgById(relic.Conversion[0]);
    rewards.set(entry.RewardID, {
      name: good.name,
      conversion: conversion && { name: conversion.name, amount: relic.Conversion[1] }
    });
  });
  var ui = UIMgr.getInstance();
  if (!rewards.size) {
    request.cancel();
    ui.openUI(Config.UIID.UITips, Config.UIID.UINONE, "[[loc:testing.adUnavailable]]");
    return true;
  }
  ui.openUIWithOwner(GameConfig.KinghtFallUIID.UIVideoTips, owner.uid || Config.UIID.UINONE, {
    parent: owner,
    isCurrent: request.isUI,
    onCancel: request.cancel
  }, 0, function (earned) {
    if (earned) request.earn();
    else request.cancel();
  }, placement, {
    isCurrent: request.isUI,
    adsRemaining: Math.max(1, box.VedioCount - progress.video),
    rewards: Array.from(rewards.values())
  });
  return true;
};
