'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { availableParallelism } = require('node:os');
const { spawnSync } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
const { run: runTests } = require('node:test');
const { spec } = require('node:test/reporters');
const root = path.resolve(__dirname, '../..');
function walk(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(item => {
    const file = path.join(dir, item.name);
    return item.isDirectory() ? walk(file) : [file];
  });
}
function discoverTests() {
  return ['tools', 'packages/localization-editor/test', 'packages/game-data-editor/test', 'packages/game-data-editor/testing']
    .flatMap(walk).filter(file => /(?:\.test\.c?js|test\.js)$/.test(file)).sort();
}
async function run() {
  process.chdir(root);
  const files = discoverTests();
  const checks = [
    'tools/localization/test-migrated-runtime.cjs',
    'tools/localization/audit-project.cjs',
    'tools/localization/audit-art-coverage.cjs',
    'tools/navigation/audit-authored-routes.cjs',
    'tools/testing/audit-assets.cjs'
  ];
  // Pass the file list to Node directly. Windows cannot launch a command
  // with the complete list as separate arguments.
  console.log(`\nRunning --test (${files.length} files)`);
  const tests = runTests({ files, concurrency: Math.min(availableParallelism(), 4) });
  let passed = false;
  tests.on('test:summary', summary => { if (!summary.file) passed = summary.success; });
  try {
    await pipeline(tests, new spec(), process.stdout, { end: false });
  } catch (error) {
    passed = false;
    console.error(error.message);
  }
  let failed = passed ? 0 : 1;
  for (const file of checks) {
    console.log(`\nRunning ${file}`);
    const result = spawnSync(process.execPath, [file], { cwd: root, stdio: 'inherit' });
    if (result.error || result.signal || result.status !== 0) {
      failed++;
      if (result.error) console.error(result.error.message);
    }
  }
  const total = checks.length + 1;
  console.log(`\n${total - failed}/${total} check groups passed.`);
  process.exitCode = failed ? 1 : 0;
}
module.exports = { discoverTests };
if (require.main === module) run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
