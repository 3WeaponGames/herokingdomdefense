'use strict';

// Rebuild the published enemy icons from their current models. The original
// command and sprite addresses remain usable by existing editor and game data.
const fs = require('node:fs');
const path = require('node:path');
const Units = require('../../packages/game-data-editor/lib/unit-assets');
const Records = require('../../packages/game-data-editor/lib/unit-records');
const PNG = require('../../packages/hkd-characters/lib/png-atlas');
const Transaction = require('../../packages/hkd-characters/lib/asset-transaction');
const Portrait = require('./render-model-portrait.cjs');

function plan(root) {
  root = path.resolve(root);
  const files = new Map(), reads = new Map(), portraits = [];
  const read = file => {
    const absolute = path.resolve(root, file);
    if (!reads.has(absolute)) reads.set(absolute, fs.readFileSync(absolute));
    return reads.get(absolute);
  };
  const config = JSON.parse(read('assets/KinghtFallConfig/GameJsonCfg.json').toString('utf8'));
  read('assets/resources/characters/catalog.json');
  const documents = { A: { data: config } };
  const allyIcons = new Set(Object.values(config.AllyCfg || {}).map(unit => unit.loadIcon));
  const units = new Map();
  for (const unit of Object.values(config.SoldierCfg)) {
    if (!/^@icon\/icons\/(?:enemy-heads|monster-roster)\/[a-z\d/-]+$/.test(unit.loadIcon) || units.has(unit.loadIcon)) continue;
    if (allyIcons.has(unit.loadIcon)) throw new Error('Enemy icon is shared with an ally: ' + unit.loadIcon);
    units.set(unit.loadIcon, unit);
  }
  for (const [icon, unit] of units) {
    const relative = 'assets/resources/' + icon.slice(6) + '.png';
    const original = read(relative), { width, height } = PNG.decode(original);
    read(relative + '.meta');
    const prefab = Records.boss(unit.ID) || Records.boss(unit.BehaviorTemplate) ? 'ItemEnemy10' : unit.prefab;
    if (!/^[a-z\d_-]+$/i.test(prefab)) throw new Error('Invalid portrait model for enemy ' + unit.ID);
    read('assets/KinghtFallEnemy/' + prefab + '.prefab');
    const description = Units.describe(root, { type: 'enemy', id: unit.ID, battleSpace: true, noRuntime: true, noShared: true, documents });
    for (const layer of description.layers) {
      const json = JSON.parse(read(layer.source).toString('utf8'));
      const atlas = read(layer.source.replace(/\.json$/i, '.atlas')).toString('utf8');
      read(layer.source + '.meta');
      if (JSON.stringify(json) !== JSON.stringify(layer.json) || atlas !== layer.atlas) {
        throw new Error('Portrait model changed while preparing enemy ' + unit.ID);
      }
    }
    const image = Portrait.render(description, read, width, height);
    if (!image.rgba.some((value, i) => i % 4 === 3 && value > 0)) throw new Error('Empty portrait for enemy ' + unit.ID);
    const bytes = PNG.encode(image);
    if (!original.equals(bytes)) files.set(relative, bytes);
    portraits.push({ unitId: unit.ID, file: relative, model: description.layers.map(layer => layer.source) });
  }
  return { files, reads, portraits };
}

function generate(root) {
  const { files, reads, portraits } = plan(root);
  const transaction = Transaction.commit(root, files, reads, portraits[0]?.file);
  return { checked: portraits.length, ...transaction };
}

module.exports = { generate, plan };
if (require.main === module) console.log(JSON.stringify(generate(path.resolve(__dirname, '../..')), null, 2));
