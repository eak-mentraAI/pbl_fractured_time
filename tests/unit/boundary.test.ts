// src/core and src/content must stay pure (CLAUDE.md, ARCHITECTURE §3, TECH_SPEC §15).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..', 'src');
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}
const BANNED: [RegExp, string][] = [
  [/from ['"]phaser['"]/, 'imports Phaser'],
  [/from ['"]preact/, 'imports Preact'],
  [/from ['"][./]*(?:\.\.\/)+(presentation|systems|storage|offline|app)\//, 'imports the shell'],
  [/\bwindow\./, 'touches window'],
  [/\bdocument\./, 'touches document'],
  [/\bperformance\.now\(/, 'reads the clock'],
  [/\bDate\.now\(|new Date\(/, 'reads the clock'],
  [/Math\.random\(/, 'uses randomness'],
];

describe('pure layers', () => {
  for (const layer of ['core', 'content']) {
    it(`src/${layer} has no Phaser, Preact, DOM, clock or randomness`, () => {
      const problems: string[] = [];
      for (const f of files(join(ROOT, layer))) {
        const raw = readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '');
        // Story text mentions windows ("The window flickers shut"), so ignore what's inside strings
        // for the DOM checks; imports are checked on the raw text.
        const code = raw.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");
        for (const [re, msg] of BANNED) if (re.test(msg.startsWith('imports') ? raw : code)) problems.push(`${f.replace(ROOT, 'src')}: ${msg}`);
      }
      expect(problems).toEqual([]);
    });
  }
  it('the boundary check catches a deliberate Phaser import', () => {
    const fake = "import Phaser from 'phaser';\nexport const x = 1;";
    expect(BANNED.some(([re]) => re.test(fake))).toBe(true);
  });
});
