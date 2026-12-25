// Deploy dist/ to the gh-pages branch (GitHub Pages legacy branch deploy).
// Used until the gh token gains `workflow` scope for Actions deploy
// (see docs/workflows/ + docs/ARCHITECTURE.md). No secrets involved:
// uses the existing git remote credentials.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });
if (!fs.existsSync('dist/apps/tv/index.html')) {
  console.error('dist/ missing — run npm run build first');
  process.exit(1);
}
const remote = execSync('git remote get-url origin').toString().trim();
const tmp = fs.mkdtempSync(path.join(process.cwd(), '.deploy-')); // dist is ~94MB; /tmp may be small
fs.cpSync('dist', tmp, { recursive: true });
fs.writeFileSync(path.join(tmp, '.nojekyll'), '');
run('git init -q -b gh-pages', tmp);
run('git add -A', tmp);
run(
  'git -c user.name="Kabir Ragipani" -c user.email="kabirragipani@gmail.com" ' +
    'commit -q -m "Deploy GAMOX to GitHub Pages"',
  tmp,
);
run(`git push -f ${remote} gh-pages`, tmp);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('Deployed dist/ -> gh-pages branch');
