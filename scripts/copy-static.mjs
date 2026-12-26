// Copy runtime static trees into dist after `vite build` (not bundled).
import fs from 'node:fs';
for (const dir of ['assets', 'games', 'packages']) {
  fs.cpSync(dir, `dist/${dir}`, { recursive: true });
  console.log('copied', dir, '-> dist/' + dir);
}
fs.copyFileSync('sw.js', 'dist/sw.js');
console.log('copied sw.js -> dist/sw.js');
