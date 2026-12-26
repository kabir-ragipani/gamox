// Generate versioned game manifest (Phase 5): per-file bytes + sha256,
// version = short hash of all file hashes. SW caches by this version.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root = 'games/strada';
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else {
      const data = fs.readFileSync(p);
      files.push({ url: p.split(path.sep).join('/'), bytes: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') });
    }
  }
})(root);
const version = crypto.createHash('sha256').update(files.map((f) => f.sha256).join('')).digest('hex').slice(0, 12);
const manifest = { game: 'speed-gamox', version, totalBytes: files.reduce((a, f) => a + f.bytes, 0), files };
fs.writeFileSync('assets/game-manifest.json', JSON.stringify(manifest, null, 1));
fs.writeFileSync('assets/strada-precache.json', JSON.stringify({ files: files.map((f) => f.url) }, null, 1));
console.log(`game-manifest v${version} ${files.length} files ${(manifest.totalBytes / 1048576).toFixed(1)} MB`);
