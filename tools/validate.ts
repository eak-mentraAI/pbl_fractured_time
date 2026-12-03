// npm run validate — narrative validation over the real content (GAME_STATE §11, TECH_SPEC §15).
// --partial: only static checks (for use while chapters are still being transcribed).
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pack } from '../src/content/index';
import { checkStructure } from '../src/core/structure';
import { runNarrativeChecks } from '../src/core/walker';

const ROOT = join(import.meta.dirname, '..');

export function artAssetIds(): Set<string> {
  const ids = new Set<string>();
  for (const dir of ['scenes', 'foreground', 'characters', 'props', 'ui', 'cutouts']) {
    const p = join(ROOT, 'art', dir);
    if (!existsSync(p)) continue;
    for (const f of readdirSync(p)) if (f.endsWith('.png')) ids.add(f.replace(/\.png$/, ''));
  }
  return ids;
}

const partial = process.argv.includes('--partial');
const issues = checkStructure(pack, artAssetIds());
let failed = false;
if (issues.length) {
  failed = true;
  console.log(`✗ ${issues.length} structure issue(s):`);
  for (const i of issues) console.log(`  ${i.node}: ${i.msg}`);
} else console.log(`✓ structure: ${Object.keys(pack.nodes).length} nodes, assets, speakers, line lengths, options`);

if (!partial && !failed) {
  const report = runNarrativeChecks(pack);
  for (const line of report.lines) console.log(line);
  if (report.failed) failed = true;
}
console.log('\nReminder (check 17, manual): run the device checklist on the real iPad (speech, controller, offline install).');
process.exit(failed ? 1 : 0);
