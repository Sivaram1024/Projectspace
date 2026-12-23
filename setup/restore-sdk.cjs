// Packaging utility only. Restores the exact SDK files bundled in the supplied project.
// Run with Node after npm ci. No changes to source, package manifests or the lockfile.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const sdk = path.join(root, 'node_modules', '@microsoft', 'power-apps');
const pkg = path.join(sdk, 'package.json');
if (!fs.existsSync(pkg)) throw new Error('Run npm ci in the PlaceTrack folder first.');
if (JSON.parse(fs.readFileSync(pkg, 'utf8')).version !== '1.2.7') {
  throw new Error('The supplied SDK files belong to @microsoft/power-apps 1.2.7.');
}
const entries = [
  {
    "file": "dist/data/powerAppsData.js",
    "stock": "fa81f5f4c5c23ea6568c4daeb31d63ce4d46ad204b52c508e006b89fad83cf0f",
    "original": "a970d518e89c95fc1e6746ea0646b76e15f3562914ae764973783c07a213fcd0"
  },
  {
    "file": "dist/data/powerAppsData.d.ts",
    "stock": "4fed965d8203ca730967635df84b43de0dec2282f4005e05475283b1fdfc19fd",
    "original": "4cd6a23b50326edc4e734c437f8897f5257d6150ee945d5e5e0620be27e53887"
  },
  {
    "file": "dist/internal/data/core/runtime/powerDataSourcesInfoProvider.js",
    "stock": "346342cd7aeb5a031bde5ba566ffb2a34c1f0a4ddde48c8982391123459cbaed",
    "original": "e175dfa419361f438edbda9a3f5f2d63a694d801d847b6d2f94bd0cf7b6434f6"
  }
];
function digest(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
const changed = [];
for (const {file, stock, original} of entries) {
  const source = path.join(__dirname, 'power-apps', file);
  const target = path.join(sdk, file);
  if (digest(source) !== original) throw new Error('Original copy differs for ' + file);
  const current = digest(target);
  if (current === original) continue;
  if (current !== stock) throw new Error('Unexpected local edits in ' + target + '. Nothing copied.');
  changed.push({source, target, original});
}
for (const {source, target, original} of changed) {
  fs.copyFileSync(source, target);
  if (digest(target) !== original) throw new Error('Copy check failed for ' + target);
}
console.log('PlaceTrack SDK files verified. Restored ' + changed.length + ' files.');
