# Combat Power tools

The project formula defines the shared hero and unit score, weights, and maintenance rules. [Combat Power](../../docs/COMBAT_POWER.md)

Run the read-only exporter to get current unit and ally-level scores, the solo and group breakdown, and resolved attack timing.

```powershell
node tools/balance/unit-combat-power-roster.cjs --ally-levels --output "$env:USERPROFILE/Documents/Codex Artifacts/HeroKingdomDefense/unit-cp-roster.json"
```

Keep generated exports outside the repository. The existing balancing sheet uses a source snapshot and sheet formulas. Compare its formulas and imported data against the current project formula before relying on its scores. Preserve manual sheet inputs, source row identifiers, and floating unit icons when refreshing its data.
