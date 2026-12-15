# Combat Power

CP estimates the combat strength of a unit or the equipped hero. Unit Editor cards and the Waves picker use the full-precision score for the selected profile and show it rounded to a whole number. The picker uses a stage-local profile’s own base stats when selected. Gear shows the equipped hero’s account CP. Wave HP and damage multipliers, enemy class, fighting type, counter rules, Wrecker’s building damage bonus, and target priorities carry zero CP weight. That class exclusion covers the 1.5× elite and 2× boss model scales and boss flinch immunity. A profile’s actual stats and abilities contribute regardless of its labels.

Character Appearance model scale carries zero CP weight in the solo, loose-group, and clustered-group encounters. Ice Beetle uses a 1.30× model scale, and its authored combat profile supplies the inputs to each encounter.

Campaign wave tuning changes the HP and damage of spawned enemies through the wave multipliers. A unit with 50 base HP and 10 base damage has 100 HP and 17 damage per hit at 2× health and 1.7× attack, before battle buffs. Ten such units have 1,000 combined HP. The unit profile's solo and group CP still use its base stats.

After the authored finale in Endless, each extra wave scales the finale's HP and attack multipliers and rounds each result to the nearest 0.05. Stage 7 Wave 15 uses 6.2× HP and 4.2× attack.

Stage 8 Frostpine Heights uses flying Gull in place of Larva Leech and the default Skirmisher for every Grave Goby group. Gull has a single-target attack and scores about 27 CP in each of the three encounters. Larva Leech's splash and slow contributed to its scores of 23 solo, 28 in loose groups, and 33 in clustered groups. Grave Goby Skirmisher scores about 22 in each encounter, compared with 23 for Wrecker and 16 for the former Stage 8 Vanguard.

Across Stage 8's 586 scheduled enemies, the replacement profiles raise summed solo CP by 2.4% and lower loose-group and clustered-group CP by 0.5% and 3.7%, respectively. Wider spawn spacing spreads out the larger Gull groups. The combined scaled HP drops about 6% between Waves 11 and 12, down from 21% before the rebalance.

Wreckers default to pursuing the castle. Ground Wreckers use an open route when possible and breach walls when they need to clear a passage. Ranged Wreckers can shoot an exposed wall face from their usual attack range. The Winter Iron Wrecker profile in Stages 11 and 12 prioritizes buildings. The Snow Fairy and Devil Bee profiles used in the campaign also prioritize buildings. Targeting and route choices carry zero CP weight in the solo, loose-group, and clustered-group encounters. Creating a Wrecker from the Profile dropdown copies the source profile’s stats, attack, skills, and timing. The copied profile uses the same CP formulas.

Stages 13 and 14 use Carapace Iron Guardians as their regular melee troops. Carapace Iron's Guardian has 102 HP and scores 24.68 CP in each encounter. Hellgate Behemoth's Wrecker has 128 HP and a splash attack. It scores 25.51 solo, 29.07 against a loose group, and 33.62 against a clustered group. Its 1.70× model scale carries zero CP weight.

Map balance changes unit HP, attack cadence, range and movement speed, and adds or adjusts burn, bleed, slow, life steal and haste. These use the existing damage, control, recovery and support rules. The new Black Goat and Crimson Regent attacks bring the two-phase boss to 293.97 solo CP, 299.05 in a loose group and 305.05 in a clustered group. Winter Iron's Wrecker reaches 78.21, 87.37 and 99.31 CP across the same encounters.

| Stage | Scheduled enemies | Change in summed solo CP | Loose-group CP | Clustered-group CP |
| --- | ---: | ---: | ---: | ---: |
| 11 | 564 | +36.6% | +36.4% | +36.6% |
| 12 | 716 | +45.8% | +45.9% | +45.8% |
| 13 | 601 | +72.8% | +71.6% | +71.0% |
| 14 | 642 | +71.9% | +70.7% | +69.9% |

The table compares the authored rosters before and after Map balance, using base profile CP multiplied by the number of scheduled enemies. Wave multipliers, spawn timing and route placement affect the actual battle.

Wave composition changes encounter pressure through the number of enemies, their profiles and when they reach a defense. For example, Stage 7 Wave 8 trades two Grave Gobies for one Reaper Death and swaps two Skeleton Soldiers for two Corsair Wraiths. At 2.9× HP and 2.7× damage, the wave has 39 enemies and about 2% more combined base HP. The selected profiles still have their own solo and group CP.

Stage 10 Wave 10 fields 59 enemies with 4,827 combined base HP. Its 4.9× health and 4.15× attack multipliers affect spawned enemies in battle. The roster sums to about 1,510 solo CP, 1,568 loose-group CP and 1,636 clustered-group CP.

## Encounter weights

| Encounter | Weight | Maximum extra opponents | Allies at radius 200 | Splash density | Pierce alignment per extra hit | Chain availability per jump | Volley occupancy |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| Solo | 50% | 0 | 0 | 0 | 0 | 0 | 0 |
| Loose group | 35% | 2 | 1.5 | 1 at radius 100 | 35% | 50% | 55% |
| Clustered group | 15% | 4 | 3 | 2 at radius 90 | 60% | 75% | 80% |

```text
pressure = reach × (primary DPS + extra-hit DPS + damage-over-time DPS)
         + skill damage and support + control + reflection
encounter CP = sqrt(effective HP × pressure) × access
CP = sqrt(0.50 × solo CP² + 0.35 × loose CP² + 0.15 × clustered CP²)
```

The reference combatant has 40 HP, deals 10 DPS, moves at 100 world units per second, and has a one-second attack cooldown plus a 0.4-second windup. Skill uptime uses a 30-second window.

## Attack cadence and reach

Primary DPS is damage per landed hit times the effective release rate. Hero expected damage also includes the critical-hit multiplier weighted by critical chance. Melee units wait for both the clip and the cooldown after contact. Ranged controllers that start the cooldown at attack start can overlap windup and cooldown. The hero and legacy healer/haste controllers that reset on contact can start again when their post-hit cooldown is ready. Saved gameplay timing and playback determine windup. A paused release yields zero attack DPS. When a rig is unavailable to the caller, the saved windup still applies and the clip gate uses zero duration. [CombatCadence.js](../assets/_script/CombatCadence.js), [AttackCadence.js](../assets/_script/AttackCadence.js)

```text
lead = max(0, attack range − 50)
opening seconds = clamp(lead / 100 − lead / projectile speed, 0, 3)
reach = 1 + opening seconds / 2
access = clamp(1 + (move speed − reference speed) / (5 × reference speed), 0.90, 1.20)
       × (1 + min(0.05, 0.02 × search range / 220))
       × flight factor
```

Melee and instantaneous beams have zero travel time. Ranged CP reads the saved projectile speed and applicable profile inheritance, then uses the controller speed if available or 500 world units per second. Flight adds 8%. Units use reference speed 100. The hero uses the starting mount’s speed as the reference and gets reach credit from the equipped weapon without counting its range again as search.

## Campaign tower and castle combat

The table lists the current authored campaign stats. A preferred target takes 1.2× the hit damage. At the edge of a Cannon blast, damage falls to 25% of the center value. Sniper bolts can hit up to 2, 3, 3, or 4 targets by tier and apply the bonus separately to each ranged enemy they pierce. Structure stats carry zero weight in hero and unit CP across solo, loose-group, and clustered-group encounters.

| Building | Damage per hit, tiers 1–4 | Attacks per second, tiers 1–4 | Range, tiers 1–4 | Projectile speed | Target order within range |
| --- | --- | --- | --- | --- | --- |
| Arrow Tower | 16, 20, 24, 28 | 1, 1.1, 1.2, 1.3 | 300, 325, 350, 375 | 700 | Nearest flying enemies, then nearest ground enemies |
| Cannon Tower | 16, 24, 32, 40 | 0.6, 0.65, 0.7, 0.75 | 275, 300, 325, 350 | 450 | Nearest ground melee enemies, then nearest other ground enemies |
| Sniper Tower | 20, 30, 40, 50 | 0.6, 0.65, 0.7, 0.75 | 450, 500, 550, 600 | 1,800 | Farthest ranged enemies, then farthest other enemies |
| Castle Keep | 18, 28, 33, 52 | 0.6, 0.7, 0.7, 0.8 | 400, 425, 450, 475 | 700 | Nearest enemies |

A tier 1 Arrow Tower deals 19.2 damage to a lone flying enemy. A tier 2 volley with one flying target and one ground target deals 24 and 20 damage respectively. A tier 1 Cannon deals 19.2 damage to a melee enemy at the center and 4 to a ranged ground enemy at the edge. A tier 1 Sniper bolt piercing a melee enemy and a ranged enemy deals 20 and 24 damage respectively. The tier 4 Keep delivers 41.6 DPS against one enemy and 83.2 total DPS against two before talents, relics, perks, or enemy defenses.

The new common tower perks add 20% of base damage to their respective tower types, and the rare perks add 35%. When both apply, a base hit of 20 becomes 31 before target bonuses and falloff. Armed Harvest raises Mill bomb and scarecrow damage by 50%. Reinforced Walls adds 100% of base wall HP. Rapid Reinforcements halves the Barracks replacement interval after any relic modifier. Tower and Mill damage, wall HP, and Barracks replacement time carry zero weight in unit and hero CP.

Quick Cast reduces the active hero skill cooldown by 25% at common rarity or 40% at rare rarity. The two bonuses add together. A 12-second skill has a 9-second cooldown with the common perk, 7.2 seconds with the rare perk, and 4.2 seconds with both. These battle perks affect the active run. Gear CP uses the equipped hero’s base cooldown across solo, loose-group, and clustered-group benchmarks.

Refreshing the offered Battle Perks costs 2 Silver per refresh, with up to three refreshes per wave. The first two refreshes draw from the normal eligible pool. The third paid refresh, reached after spending 6 Silver, guarantees at least one Epic or Legendary perk if the pool has one available. Paid refreshes count toward the same wave's guarantee after a resume. Claim All costs 5 Silver. The prices, refresh limit, and rarity guarantee carry zero CP weight in solo, loose-group, and clustered-group encounters.

After all eligible regular perks are claimed, the common perks Tower Reinforcements, Army Training, and Hero Training return each wave. Every copy adds 10% of base maximum HP and damage to its group. With two Tower Reinforcements copies, a Cannon Tower with 200 base HP and 20 base damage reaches 240 HP and 24 damage before its melee bonus. These run bonuses carry zero weight in solo, loose-group, and clustered-group CP.

Each extra Endless wave adds 15% of the finale’s HP multiplier and 8% of its damage multiplier. In Stage 7, those additions are 0.8325 and 0.316 per wave before rounding to the nearest 0.05. Both grow faster than the 0.1 that each repeatable perk adds to its group’s base stat multiplier.

## Extra hits and on-hit effects

Hero hits can trigger enemy hit reactions and authored control effects. Allied troops, towers, the Keep, and mill defenses deal damage and show a brief white flash on surviving enemies. The flash carries zero CP weight. Troop attacks score their direct damage, extra hits, and self-healing from Life Steal. Target effects on saved troop attacks contribute zero status DPS and control in every encounter. Enemy attacks retain their authored effects against defenders.

For a troop with 100 HP, 10 damage, one attack per second, a 90-unit splash radius, 50% edge damage, and 10% Life Steal, CP is 32.42 solo, 40.61 in a loose group, and 50.66 in a clustered group. Adding a saved 10% Poison for 4 seconds and a 25% Slow for 3 seconds gives the same troop scores. An enemy with those same stats and effects reaches 35.20, 44.43, and 55.69 CP respectively.

- **Splash** uses the encounter density multiplied by `(radius / reference radius)²` and capped by available opponents. The primary takes full damage. Additional hits use the mean of the linear falloff over the blast area, `(1 + 2 × edge damage fraction) / 3`. The original bonus-splash controller uses its own damage, radius, and extra-target cap.
- **Pierce** credits successive extra hits at `alignment^hitIndex`, starting at index 1 after the first hit. The same two-hit attack gains about 10% blended CP when all other stats are equal.
- **Chain** uses `jumpChance = encounter chance × min(1, chain range / 160)`. Each successive hit uses `(jumpChance × (1 − damage lost per jump))^hitIndex`. Three hits with the default range and 25% damage loss add about 15% CP in isolation. Solo CP counts the initial hit.
- **Volley** uses the encounter occupancy times the smaller of the spare projectile count and the available extra targets. This leaves room for missiles without a target.
- **Poison, Burn, and Bleed** use weighted hit damage × the effect’s damage fraction per second × `min(1, releases per second × duration)` × 75% realization. Repeat applications refresh that status. The solo and group benchmarks use unit targets that can flinch and estimate a 0.17-second movement pause using the largest tick uptime across active damage effects. The player hero and bosses take periodic damage and show the status tint while continuing to move. Burn’s ability to affect buildings and Wrecker’s building multiplier receive zero separate credit.
- **Slow** scores its strength and uptime against expected hit targets. Movement control is worth 30% of reference DPS per fully controlled target. Overlapping slows use the stronger estimate, and the pause discounts time already slowed.
- **Life Steal and unit regeneration** add effective HP. Recovery is the smaller of 50% of base HP and six seconds of recovery at 60% utilization. For Life Steal, only likely HP removed by direct hits contributes. Damage-over-time ticks never feed that recovery.

## Unit skills and transformations

Authored skills can act alongside a basic attack. The first cast uses its authored delay or the cast interval when the delay is blank. A delay of 0 starts ready. With a separate delay, the skill stays ready until an eligible target is in range and starts the repeat cooldown when the effect lands. The 30-second reference window assumes eligible targets according to each encounter’s coverage. It counts casts from the first delay at the authored interval, and clips the final cast’s duration at the end of the window. Ally coverage is capped by the target limit and available allies, with density scaled by `(radius / 200)²`. Opposing coverage includes the primary target plus nearby opponents and discounts the primary when the skill radius falls short of the attacker’s operating range.

| Skill | CP contribution |
| --- | --- |
| Heal nearby allies | Expected recipients × reference HP × heal percent × casts per second × 60% useful healing |
| Attack speed boost | Extra delivered DPS using the reference windup and faster cooldown |
| Damage boost | Additional reference DPS during active uptime |
| Move speed boost | Additional movement during active uptime, priced at 30% of reference DPS |
| Weaken opposing attacks | Prevented reference DPS, with overlapping native damage cuts capped at 100% |
| Attack speed debuff | Prevented DPS using the reference windup and slower cooldown |
| Move speed debuff | Movement control using strength, recipient coverage, and uptime |
| Transform opponents | Prevented reference DPS while the affected units' basic attacks are disabled or directed at their allies |

Ally-only skills have no recipients in the solo case. Independent attack debuffs reduce the remaining output after other denials. Native healing and haste use their actual release rate. A disabled native skill earns zero.

Transform opponents uses the same recipient coverage and uptime in the solo, loose-group, and clustered-group encounters. Keeping the target's normal attacks gives no basic attack denial credit. Troops with disabled attacks start wandering near the point of transformation. Temporary HP, wandering, form damage, and friendly-fire damage carry zero separate credit because their impact depends on the affected actors and battle position. When the target survives using a temporary pool, it returns with the same fraction of its pre-transform current HP as the fraction left in that pool. Reaching zero HP in the temporary pool defeats the unit.

Orc Shaman starts ready on every profile and has a 10-second cooldown. With targets in range, the benchmark counts casts at 0, 10, and 20 seconds. Its 2.25-second transformation covers 22.5% of the window, up from 15% with the former 10-second opening delay. The default Mystic profile rises from 49.64 to 50.74 solo CP and from 49.83 to 51.02 CP in both group encounters. The single-target limit caps both group scores at the same value.

Self-transformation scores each available form. A health trigger spends `1 − threshold` of the first form’s effective HP, then adds the next form’s full effective HP. A time trigger spends `delay × reference DPS` and earns the replacement only if the first form survives that amount. Each phase’s pressure, including its own reach and access, is weighted by the HP spent in that phase. The calculation follows valid additional forms and stops at a missing or repeated form. This also covers the original timed boss forms.

## Hero Gear CP

```text
Gear CP = round(10 × blended combat CP) + round(4 × passive HP regenerated per second)
```

The base combat score uses the equipped gear, account upgrade credit, and the selected weapon’s actual skill settings. A restricted eligible talent or relic contributes 20% of its authored amount to the account estimate. Eligible unrestricted upgrades contribute 100%. Directly supported army stat proxies retain their existing account credit. Ownership and gameplay eligibility are separate. Economy, buildings’ independent upgrades, and unactivated run perks carry zero hero CP weight. The flat bonus gives exactly 1 additional Gear CP per 0.25 HP/s of passive regeneration. The default combat estimate leaves passive regeneration out of effective HP.

| Equipped weapon | Benchmarked mechanics |
| --- | --- |
| Bow | Stationary charge between shots affects damage, range, and projectile speed. Volley uses its release delay, arrow count, authored range, and expected extra targets. |
| Sword | Time to build Combat Stacks, its available uptime and defense, tenacity, Battle Cry attack bonuses, arc size, and knockback. |
| Spear | Movement and rest affect average momentum. Spear Barrage uses its authored hit schedule, area, movement scaling, and attack-rate scaling. |
| Staff | Beam warmup, sustained attack ticks, movement slow, expected marks, burst radius and damage, Crystal Orb bonus, and the active’s one-second attack recovery. |
| Axe | Missing-HP attack bonuses, Blood Cleave’s damage and radius, Life Steal, and the health sacrificed during the cast. The benchmark assumes 65% current HP before the sacrifice. |
| Hammer and shield | Nearby ally protection, shield capacity, duration, and recast rate. Taunt can use leftover shield capacity to protect allies. |

Clearing Stage 7 makes every equipment upgrade available up to the slot’s configured maximum. Solo, loose-group, and clustered-group Gear CP use the actual equipped levels, so an available upgrade contributes once purchased.

A relic’s first copy unlocks level 1. Level 2 costs one fragment and level 3 costs three. Gear CP uses the effect at the relic’s owned level in each encounter.

Extra copies convert to Gold once the player has enough fragments for every remaining upgrade. Each duplicate pays 10,000 Gold for Common (green), 100,000 for Rare (blue), 1,000,000 for Epic (purple), and 10,000,000 for Legendary (orange). The payout carries zero Gear CP weight in solo, loose-group, and clustered-group encounters.

The hero’s reference window starts with the active skill ready. Casts consume the modeled basic-attack lock time. Average movement, health, and target retention make this a repeatable comparison across loadouts. Hero defense models conditional reduction, absorption, invulnerability, and recovery as useful durability. Reflection uses remaining incoming ranged damage. Relic cleave, piercing, and Thunder receive group-only credit using their limits and hit geometry. Echo uses its release interval. Permanent slow adds movement control. Revival saves attack time only if the benchmark predicts a downed hero.

The Bruiser’s Skull Charm starts at 6% life steal at level 1 and rises evenly to 10% at level 25. A landed hit that removes 100 enemy HP heals the Bruiser by 6 HP at level 1, up to missing health. Gear CP counts the expected healing from eligible basic hits and Blood Cleave as recovery. With starting gear and no owned upgrades, the benchmark estimates 1.47 HP/s in solo combat, 1.57 HP/s in a loose group and 1.72 HP/s in a clustered group. The default displayed Gear CP for that loadout is 600.

Fighter Food recovers 0.2% of maximum health per second at level 1 and reaches 5% at level 25. Its recovery timer keeps running through Fighter attacks. At 100 maximum HP, level 1 Food restores 0.2 HP per second during uninterrupted attacks against a single enemy or a group. This bonus is part of the passive HP-per-second term in Gear CP.

Guardian Shield starts at 10% damage reduction and rises evenly to 20% at level 25. At level 1, an incoming hit of 100 deals 90 damage before other modifiers or shield absorption. CP accounts for that reduction through effective HP in all three encounters. With starting gear and no owned upgrades, Guardian scores approximately 48 in solo combat, 51 in a loose group, and 53 in a clustered group.

Mystic’s Staff starts at 9 damage and gains 1.5 per upgrade, reaching 10.5 at level 2 and 82.5 at level 50. CP applies the fractional damage to both the beam and active skill estimates. With a level 50 Staff and otherwise starting gear, Mystic scores approximately 193 in solo combat, 205 in a loose group, and 216 in a clustered group.

## Desert Kingdom reference

These are rounded scores for the default profiles. Custom profiles can change their base CP.

| Unit | Solo CP | Blended CP |
| --- | ---: | ---: |
| Purple Scorpion | 13 | 13 |
| Larva Knight | 14 | 14 |
| Carrion Bird | 15 | 15 |
| Worm Poison | 16 | 16 |
| Green Cactus | 17 | 17 |
| Blood Beetle | 18 | 18 |
| Black Plague | 21 | 23 |
| Evilmass Knight | 34 | 34 |
| Worm Lightning | 42 | 48 |
| Plague Doctor | 115 | 132 |

## Maintaining the formula

Update this document in the same change as any CP rule, combat stat or default, skill, on-hit effect, attack pattern, gear or relic effect that affects CP. Update its scoring rule or documented exclusion, assumptions, and affected examples. Keep the common weights and exclusions consistent across the hero and unit implementations. [CombatPower.js](../assets/_script/CombatPower.js), [UnitCombatPower.js](../assets/_script/UnitCombatPower.js), [HeroSkillPower.js](../assets/_script/HeroSkillPower.js)

Check solo and group behavior, published and draft profiles, and timing or range changes with focused tests. Generate updated unit scores with the read-only exporter. [Roster exporter](../tools/balance/README.md)
