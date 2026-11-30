"use strict";
var LanguageMgr = require("LanguageMgr").LanguageMgr;
var Startup = require("StartupPresentation");

function isF4(event) { return event && (event.keyCode === 115 || event.code === "F4" || event.key === "F4"); }
function isF6(event) { return event && (event.keyCode === 117 || event.code === "F6" || event.key === "F6"); }

var StartScreen = cc.Class({
  extends: cc.Component,
  properties: {
    content: { default: null, type: cc.Node },
    prompt: { default: null, type: cc.Label },
    catalog: { default: null, type: cc.JsonAsset }
  },

  onLoad: function () {
    this._resetProgressPage = require("ProgressReset").openIfRequested();
    if (this._resetProgressPage) return;
    require("UnitTextureQuality").install();
    this._resumeSavedProgress = require("RewardTestProgress").prepareStartup();
    this._starting = false;
    Startup.start(this, cc);
    this._requestGeneration = 0;
    cc.debug.setDisplayStats(false);
    // Only title-screen copy and typefaces are needed here. Player data,
    // platform services and game resources initialize in the loading scene.
    LanguageMgr.getInstance().setCatalog(this.catalog.json);
    this.node.on(cc.Node.EventType.TOUCH_END, this.beginLoading, this);
    cc.systemEvent.on(cc.SystemEvent.EventType.KEY_DOWN, this.onKeyDown, this);
    cc.systemEvent.on(cc.SystemEvent.EventType.KEY_UP, this.onKeyUp, this);
    cc.view.on("canvas-resize", this.fitContent, this);
    cc.view.on("design-resolution-changed", this.fitContent, this);
    this.fitContent();
    this._pulse = cc.tween(this.prompt.node)
      .to(.9, { opacity: 175 }, { easing: "sineInOut" })
      .to(.9, { opacity: 255 }, { easing: "sineInOut" })
      .union().repeatForever().start();
  },

  start: function () {
    if (this._resumeSavedProgress) this.beginLoading();
  },

  fitContent: function () {
    Startup.fit(this.content, cc);
  },

  onKeyDown: function (event) {
    if (!event || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    var stageSaves = isF6(event);
    if (stageSaves || isF4(event)) {
      var latch = stageSaves ? "_f6Down" : "_f4Down";
      if (this[latch] || this._starting || event.shiftKey || event.isComposing) return;
      this[latch] = true;
      var mode = require("TestMode").TestMode.getInstance();
      if ((stageSaves ? mode.toggleStageSaves(this) : mode.toggleRewardTesting(this)) && event.preventDefault) event.preventDefault();
      return;
    }
    if (event.keyCode === cc.macro.KEY.enter || event.keyCode === cc.macro.KEY.space) this.beginLoading();
  },

  onKeyUp: function (event) {
    if (isF4(event)) this._f4Down = false;
    if (isF6(event)) this._f6Down = false;
  },

  beginLoading: function () {
    if (this._resetProgressPage) return;
    if (this._starting || this._saveSlotPanel || !cc.isValid(this, true)) return;
    this._starting = true;
    if (this._pulse) this._pulse.stop();
    this.prompt.node.opacity = 255;
    this.prompt.string = LanguageMgr.getInstance().t("start.opening");
    Startup.carry(this, cc);
    var self = this, generation = ++this._requestGeneration;
    var failed = function (error) {
      if (!error || !cc.isValid(self, true) || self._requestGeneration !== generation) return;
      if (Startup.restore) Startup.restore(self, cc);
      self._starting = false;
      self.prompt.string = LanguageMgr.getInstance().t("start.retry");
      cc.error("Could not open the loading scene", error);
    };
    try {
      if (cc.director.loadScene("loading", failed) === false) failed(new Error("Loading scene is unavailable"));
    } catch (error) { failed(error); }
  },

  onDestroy: function () {
    ++this._requestGeneration;
    if (this._saveSlotPanel) this._saveSlotPanel.close();
    if (this._pulse) this._pulse.stop();
    this.node.off(cc.Node.EventType.TOUCH_END, this.beginLoading, this);
    cc.systemEvent.off(cc.SystemEvent.EventType.KEY_DOWN, this.onKeyDown, this);
    cc.systemEvent.off(cc.SystemEvent.EventType.KEY_UP, this.onKeyUp, this);
    cc.view.off("canvas-resize", this.fitContent, this);
    cc.view.off("design-resolution-changed", this.fitContent, this);
  }
});

module.exports = StartScreen;
