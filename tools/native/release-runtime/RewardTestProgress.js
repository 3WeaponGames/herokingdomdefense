"use strict";

exports.active = function () { return false; };
exports.prepareStartup = function () { return false; };
exports.start = function () { throw Error("Test profiles are unavailable in this build."); };
