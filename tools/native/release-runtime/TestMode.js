"use strict";

function noop() {}
function disabled() { return false; }

// Keep the hooks called by gameplay while leaving out panel, keyboard and storage code.
var mode = Object.freeze({
  init: noop,
  isAvailable: disabled,
  isEnabled: disabled,
  showLobbyRewardTesting: disabled,
  shouldBypassAdLimits: disabled,
  toggle: disabled,
  toggleRewardTesting: disabled,
  toggleStageSaves: disabled,
  toggleBattleTesting: disabled,
  ownsBattlePause: disabled,
  setStartupActive: noop,
  clearGameplayInput: noop,
  setGameplayTarget: noop,
  removeGameplayTarget: noop,
  readGameplayInput: function () { return null; }
});

exports.TestMode = { getInstance: function () { return mode; } };
