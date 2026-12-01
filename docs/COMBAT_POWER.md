# Combat Power

CP estimates the combat strength of a unit or the equipped hero. Unit Editor cards and the Waves picker use the full-precision score for the selected profile and show it rounded to a whole number. The picker uses a stage-local profile’s own base stats when selected. Gear shows the equipped hero’s account CP. Wave HP and damage multipliers, enemy class, fighting type, counter rules, Wrecker’s building damage bonus, and target priorities carry zero CP weight. That class exclusion covers the 1.5× elite and 2× boss model scales and boss flinch immunity. A profile’s actual stats and abilities contribute regardless of its labels.

Campaign wave tuning changes the HP and damage of spawned enemies through the wave multipliers. A unit with 50 base HP and 10 base damage has 100 HP and 17 damage per hit at 2× health and 1.7× attack, before battle buffs. Ten such units have 1,000 combined HP. The unit profile's solo and group CP still use its base stats.

Wave composition changes encounter pressure through the number of enemies, their profiles and when they reach a defense. For example, Stage 7 Wave 8 trades two Grave Gobies for one Reaper Death and swaps two Skeleton Soldiers for two Corsair Wraiths. At 2.9× HP and 2.7× damage, the wave has 39 enemies and about 2% more combined base HP. The selected profiles still have their own solo and group CP.

Stage 10 Wave 10 replaces eight normal enemies with five elite reinforcements and sends part of the wave along the northern and southern routes from the east entrance. At 3.9× HP and 3.7× damage, the 53 enemies have 21% more combined base HP than the previous 56. Summing the unchanged profile scores across the roster gives about 10% more CP in each of the solo, loose group, and clustered group encounters. Arrival times and routes affect the encounter in play.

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

## Extra hits and on-hit effects

- **Splash** uses the encounter density multiplied by `(radius / reference radius)²` and capped by available opponents. The primary takes full damage. Additional hits use the mean of the linear falloff over the blast area, `(1 + 2 × edge damage fraction) / 3`. The original bonus-splash controller uses its own damage, radius, and extra-target cap.
- **Pierce** credits successive extra hits at `alignment^hitIndex`, starting at index 1 after the first hit. The same two-hit attack gains about 10% blended CP when all other stats are equal.
- **Chain** uses `jumpChance = encounter chance × min(1, chain range / 160)`. Each successive hit uses `(jumpChance × (1 − damage lost per jump))^hitIndex`. Three hits with the default range and 25% damage loss add about 15% CP in isolation. Solo CP counts the initial hit.
- **Volley** uses the encounter occupancy times the smaller of the spare projectile count and the available extra targets. This leaves room for missiles without a target.
- **Poison, Burn, and Bleed** use weighted hit damage × the effect’s damage fraction per second × `min(1, releases per second × duration)` × 75% realization. Repeat applications refresh that status. The solo and group benchmarks use unit targets that can flinch and estimate a 0.17-second movement pause using the largest tick uptime across active damage effects. The player hero and bosses take periodic damage and show the status tint while continuing to move. Burn’s ability to affect buildings and Wrecker’s building multiplier receive zero separate credit.
- **Slow** scores its strength and uptime against expected hit targets. Movement control is worth 30% of reference DPS per fully controlled target. Overlapping slows use the stronger estimate, and the pause discounts time already slowed.
- **Life Steal and unit regeneration** add effective HP. Recovery is the smaller of 50% of base HP and six seconds of recovery at 60% utilization. For Life Steal, only likely HP removed by direct hits contributes. Damage-over-time ticks never feed that recovery.

## Unit skills and transformations

Authored skills can act alongside a basic attack. Their timers start at the authored interval. Each cast inside the reference window gets credit for the useful portion of its duration. Ally coverage is capped by the target limit and available allies, with density scaled by `(radius / 200)²`. Opposing coverage includes the primary target plus nearby opponents and discounts the primary when the skill radius falls short of the attacker’s operating range.

| Skill | CP contribution |
| --- | --- |
| Heal nearby allies | Expected recipients × reference HP × heal percent × casts per second × 60% useful healing |
| Attack speed boost | Extra delivered DPS using the reference windup and faster cooldown |
| Damage boost | Additional reference DPS during active uptime |
| Move speed boost | Additional movement during active uptime, priced at 30% of reference DPS |
| Weaken opposing attacks | Prevented reference DPS, with overlapping native damage cuts capped at 100% |
| Attack speed debuff | Prevented DPS using the reference windup and slower cooldown |
| Move speed debuff | Movement control using strength, recipient coverage, and uptime |
| Transform opponents | Prevented attacks during polymorph uptime |

Ally-only skills have no recipients in the solo case. Independent attack debuffs reduce the remaining output after other denials. Native healing and haste use their actual release rate. A disabled native skill earns zero.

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

The hero’s reference window starts with the active skill ready. Casts consume the modeled basic-attack lock time. Average movement, health, and target retention make this a repeatable comparison across loadouts. Hero defense models conditional reduction, absorption, invulnerability, and recovery as useful durability. Reflection uses remaining incoming ranged damage. Relic cleave, piercing, and Thunder receive group-only credit using their limits and hit geometry. Echo uses its release interval. Permanent slow adds movement control. Revival saves attack time only if the benchmark predicts a downed hero.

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
