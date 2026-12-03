Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.KinghtFallBuildInfo = undefined;
var $z1KinghtFallEnum = require("KinghtFallEnum");
var $z1KinghtFallUIGame = require("KinghtFallUIGame");
var RelicRuntime = require("RelicRuntime");
var RelicBattle = require("RelicBattle");
var exp_KinghtFallBuildInfo = function () {
  function _ctor(t, e, pointId) {
    this.canUpgrade = false;
    this.standTime = 0;
    this.hp = 0;
    this.hpMax = 0;
    this.BuildID = t;
    this.pointId = pointId;
    this.standTime = 0;
    this.cfg = e;
    var kinds = $z1KinghtFallEnum.KinghtFallEnumBuildEnum, castle = t == kinds.CastleCenter;
    var ui = $z1KinghtFallUIGame.default.instance, game = ui && ui.ctrGame, data = game && game.gameData;
    var stage = data && data.levelCfg;
    if (castle && stage && (stage.Level === 1 || stage.Level === 2)) this.levelCap = 3;
    if (e) {
      if (e.BranchBuild && e.BranchBuild.length > 0) {
        if (castle) {
          this.canUpgrade = !this.levelCap || e.level < this.levelCap;
        } else {
          var hallLevel = data.getBaseLevel();
          this.canUpgrade = hallLevel > e.level;
          // Stage 1 teaches the first house upgrade before the Hall upgrade.
          var task = data.taskInfo;
          if (t == kinds.PrivateHouse && stage && stage.Level === 1 && e.level === 1 && hallLevel === 1 &&
              task && data.hasActiveTask() && Number(task.list[task.index]) === $z1KinghtFallEnum.KinghtFallEnumInGameTaskEnum.UpgradeHome) {
            this.canUpgrade = true;
          }
        }
      } else {
        this.canUpgrade = false;
      }
      this.initBuffData();
    } else {
      this.canUpgrade = true;
    }
  }
  _ctor.prototype.initBuffData = function () {
    if (this.cfg) {
      var t = 1;
      var data = $z1KinghtFallUIGame.default.instance.ctrGame.gameData;
      if (this.BuildID == $z1KinghtFallEnum.KinghtFallEnumBuildEnum.Wall) {
        var reinforced = data.getGameBuff(50067);
        if (reinforced) t += reinforced.Pamer[0];
      }
      if (this.BuildID == $z1KinghtFallEnum.KinghtFallEnumBuildEnum.ArrowTower) {
        t += data.addTime && data.addTime.TowerMaxHp || 0;
        var e = $z1KinghtFallUIGame.default.instance.ctrGame.gameData.getGameBuff($z1KinghtFallEnum.KinghtFallEnumBuffCfg.Buff39);
        e && (t += e.Pamer[0]);
        var n = $z1KinghtFallUIGame.default.instance.ctrGame.gameData.getGameBuff($z1KinghtFallEnum.KinghtFallEnumBuffCfg.Buff55);
        n && (t += n.Pamer[0]);
      }
      var o = $z1KinghtFallUIGame.default.instance.ctrGame.gameData.getGameBuff($z1KinghtFallEnum.KinghtFallEnumBuffCfg.Buff46);
      o && (t -= o.Pamer[1]);
      var r = $z1KinghtFallUIGame.default.instance.ctrGame.gameData.getGameBuff($z1KinghtFallEnum.KinghtFallEnumBuffCfg.Buff48);
      if (r) {
        switch (this.BuildID) {
          case $z1KinghtFallEnum.KinghtFallEnumBuildEnum.Wall:
            t += r.Pamer[0];
            break;
          case $z1KinghtFallEnum.KinghtFallEnumBuildEnum.CastleCenter:
            t -= r.Pamer[1];
        }
      }
      var s = $z1KinghtFallUIGame.default.instance.ctrGame.gameData.talentAdd[$z1KinghtFallEnum.KinghtFallEnumTalentCfg.TalenType09];
      if (s) {
        for (var l = 0; l < s.length; l++) {
          t += s[l][0];
        }
      }
      this.BuildID == $z1KinghtFallEnum.KinghtFallEnumBuildEnum.Wall && $z1KinghtFallUIGame.default.instance.ctrGame.gameData.treasureAdd[$z1KinghtFallEnum.KinghtFallEnumTreasureEnum.FortDurableStone] && (t += $z1KinghtFallUIGame.default.instance.ctrGame.gameData.treasureAdd[$z1KinghtFallEnum.KinghtFallEnumTreasureEnum.FortDurableStone][0]);
      if (this.BuildID == $z1KinghtFallEnum.KinghtFallEnumBuildEnum.CastleCenter) t += RelicRuntime.value(RelicRuntime.current(), 120032);
      this.hpMax = this.cfg.Hp * t;
      // Rebuild from authored HP before adding the point's saved growth.
      this._relicGrowthHp = 0;
      RelicBattle.applyEconomicGrowth(RelicRuntime.current(), this, this.pointId, false);
      this.hp = this.hpMax;
    }
  };
  return _ctor;
}();
exports.KinghtFallBuildInfo = exp_KinghtFallBuildInfo;
