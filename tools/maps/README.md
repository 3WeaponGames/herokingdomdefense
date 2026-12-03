# Map baking

## Battlefield texture quality

Graphics quality updates the loaded textures when the preset is selected in
Settings. High uses the authored map textures. Medium uses 75% of each dimension
and Low uses 50% for generated ground tiles, scenery atlas pages, and large legacy
map sprites. Sprite frames use the authored map coordinates at every preset.

After changing the source map art, rebuild its shipped WebP variants with Python
and Pillow. Run the same command without `--write` to check the existing variants.
Saving a rebaked atlas removes its stale variants. The game uses the original
atlas for that page until the reduced variants are rebuilt.

```powershell
python tools/maps/build-environment-textures.py --write
```

The Android staging tool includes each variant alongside its source texture when
the source is needed in the release.

## Editing and baking maps

In **Tools → Stages → Maps**, select an object layer and use
**Paint blocker** or **Erase blocker**. The resizable round/square brush is
freehand and ignores the placement Snap value. Connected strokes share one
outline; erasing cuts the whole collision area, including imported colliders.
The mask belongs to that layer and moves, rotates and scales with it. Use B/E
to switch between painting and erasing, or Escape to cancel a gesture. Brush
sizes down to 0.25 support fine detail. Undo/redo includes each whole gesture.
Edits remain drafts until Save; opening a map performs no conversion or writes.

`bake-map.cjs` composites the maintained source sprites in a map recipe into four opaque ground tiles and nine transparent terrain groups. Each output stays within a 2048-pixel texture limit. Terrain groups keep their own collision owner and ground anchor in the map prefab.

Preview without changing production assets:

```powershell
node tools/maps/bake-map.cjs tools/maps/stage07/recipe.json
```

Write the production textures explicitly:

```powershell
node tools/maps/bake-map.cjs tools/maps/stage07/recipe.json --write
```

Set `HKD_ARTIFACT_DIR` to an external task folder for previews, logs, reports and texture backups. The default also stays outside the project, under Documents/Codex Artifacts/HeroKingdomDefense/map-bakes. Set `HKD_MAP_BROWSER` if Chromium is installed outside the detected browser locations. The compositor uses an isolated, muted browser session and never launches the game or accesses player storage.

Source sprites under `stage07/source` are maintained production inputs. The map concept itself and generation prompts stay in the external artifact archive. Re-baking does not open or save a Cocos scene or edit player progress. Review transforms and collision shapes in the Maps panel before saving a changed map layout.

After changing a recipe, synchronize the existing prefab's artwork dimensions and ground anchors using its external bake report:

```powershell
node tools/maps/sync-prefab.cjs tools/maps/stage07/recipe.json "$env:HKD_ARTIFACT_DIR/bake-report.json" --write
```

Omit `--write` to inspect the pending sync. This preserves moved terrain roots, colliders, building placements, and unrelated prefab fields. A changed prefab is backed up beside the external report; an unchanged sync writes nothing. `stage07/layout.json` records the reference coordinates, collision footprints and entrance corridors used to author Map07. Later map-editor changes remain in the prefab until explicitly saved.
