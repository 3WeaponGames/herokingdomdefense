Object.defineProperty(exports, "__esModule", { value: true });

// AdMob uses the shared Android ad unit. Other adapters can use adUnitId for per-placement overrides.
// These descriptions are developer metadata; player-facing text stays in the language tables.
exports.REWARDED_AD_TIMEOUT_MS = 90000;
var placements = {
  "home.currency.gold": { adUnitId: "", description: "Home gold supply", limit: 10 },
  "home.currency.gems": { adUnitId: "", description: "Home gem supply", limit: 10, rewardAmount: 100 },
  "home.energy.refill": { adUnitId: "", description: "Energy refill", limit: 3 },
  "home.treasure.draw": { adUnitId: "", description: "Treasure draw from home" },
  "home.treasure.repeatDraw": { adUnitId: "", description: "Treasure draw from results" },
  "home.talent.unlock": { adUnitId: "", description: "Talent unlock progress" },
  "home.signIn.extra": { adUnitId: "", description: "Extra daily sign-in reward" },
  "home.signIn.double": { adUnitId: "", description: "Double daily sign-in reward" },
  "home.pass.premium": { adUnitId: "", description: "Unlocked pass rank premium reward" },
  "battle.buff.refresh": { adUnitId: "", description: "Refresh offered battle buffs", limit: 2, perWave: true, silverCost: 10 },
  "battle.buff.takeAll": { adUnitId: "", description: "Take all offered battle buffs", limit: 5, silverCost: 30 },
  "battle.silver.supply": { adUnitId: "", description: "Battle silver supply", limit: 2, endlessLimit: 5, rewardAmount: 4 },
  "battle.hero.revive": { adUnitId: "", description: "Instant hero revival" },
  "battle.retry": { adUnitId: "", description: "Retry defeat with bonus silver", limit: 3, rewardAmount: 4 },
  "battle.victory.double": { adUnitId: "", description: "Double victory settlement" },
  "battle.map.silver": { adUnitId: "", description: "Map silver offer" },
  "battle.map.weapon1": { adUnitId: "", description: "First map weapon upgrade" },
  "battle.map.weapon2": { adUnitId: "", description: "Second map weapon upgrade" },
  "battle.map.horse1": { adUnitId: "", description: "First map horse upgrade" },
  "battle.map.horse2": { adUnitId: "", description: "Second map horse upgrade" },
  "battle.building.branch": { adUnitId: "", description: "Ad-funded building branch upgrade" },
  "battle.offer.confirm": { adUnitId: "", description: "Optional map offer confirmation dialog" }
};
exports.RewardedAdPlacements = placements;
