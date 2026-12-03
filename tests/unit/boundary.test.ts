// src/core and src/content must stay pure (CLAUDE.md, ARCHITECTURE §3, TECH_SPEC §15),
// and runtime code must not name a remote URL (offline means offline).
// Each rule is proved twice: the real source passes, and a planted fixture fails —
// once with this file's own scan and once with the project's ESLint config.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { CSP } from '../../src/offline/csp';

const REPO = join(import.meta.dirname, '..', '..');
const ROOT = join(REPO, 'src');
function files(dir: string, ext = /\.ts$/): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p, ext) : ext.test(p) ? [p] : [];
  });
}

/** Checked on the raw text (an import names its module inside a string). */
const IMPORT_RULES: [RegExp, string][] = [
  [/\bfrom\s*['"](?:phaser|preact)(?:\/[^'"]*)?['"]/, 'imports Phaser or Preact'],
  [/\bimport\s*['"](?:phaser|preact)(?:\/[^'"]*)?['"]/, 'imports Phaser or Preact for side effects'],
  [/\bfrom\s*['"][./]*(?:\.\.\/)+(?:presentation|systems|storage|offline|app)\//, 'imports the shell'],
  [/\bimport\s*['"][./]*(?:\.\.\/)+(?:presentation|systems|storage|offline|app)\//, 'imports the shell'],
];
/** Checked with strings blanked out (story text mentions windows: "The window flickers shut"). */
const CODE_RULES: [RegExp, string][] = [
  [/\bimport\s*\(/, 'loads a module at run time (dynamic import)'],
  [/\bglobalThis\b/, 'touches globalThis'],
  [/\bwindow\./, 'touches window'],
  [/\bdocument\./, 'touches document'],
  [/\bperformance\.now\(/, 'reads the clock'],
  [/\bDate\.now\(|new Date\(/, 'reads the clock'],
  [/Math\.random\(/, 'uses randomness'],
];

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const blankStrings = (s: string) => s.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");

/** Problems with one pure-layer source file. */
function pureProblems(text: string): string[] {
  const raw = stripComments(text);
  const code = blankStrings(raw);
  const out: string[] = [];
  for (const [re, msg] of IMPORT_RULES) if (re.test(raw)) out.push(msg);
  for (const [re, msg] of CODE_RULES) if (re.test(code)) out.push(msg);
  return out;
}

/** A remote URL anywhere in runtime code, in a plain or template string. */
function remoteUrlProblems(text: string): string[] {
  const raw = stripComments(text);
  const strings = raw.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) ?? [];
  return strings.filter((s) => /\b(?:https?|wss?):\/\//i.test(s)).map((s) => `remote URL ${s.slice(0, 60)}`);
}

/** Planted fixtures: each must be caught. */
const PURE_FIXTURES: Record<string, string> = {
  'static Phaser import': "import Phaser from 'phaser';\nexport const x = Phaser;",
  'side-effect Phaser import': "import 'phaser';\nexport const x = 1;",
  'dynamic Phaser import': "export const load = () => import('phaser');",
  'dynamic shell import': "export const load = () => import('../../presentation/stage/StageScene');",
  'globalThis.window': 'export const w = globalThis.window;',
  'side-effect Preact import': "import 'preact/hooks';\nexport const x = 1;",
  'shell import': "import { x } from '../../app/Director';\nexport const y = x;",
  'window access': 'export const w = window.innerWidth;',
  'clock': 'export const t = Date.now();',
  'randomness': 'export const r = Math.random();',
};
const URL_FIXTURES: Record<string, string> = {
  'plain string URL': "export const u = 'https://example.com/a.png';",
  'template-string URL': 'const host = "example.com";\nexport const u = `https://${host}/font.woff2`;',
};

describe('pure layers', () => {
  for (const layer of ['core', 'content']) {
    it(`src/${layer} has no Phaser, Preact, DOM, clock or randomness`, () => {
      const problems = files(join(ROOT, layer)).flatMap((f) =>
        pureProblems(readFileSync(f, 'utf8')).map((m) => `${f.replace(ROOT, 'src')}: ${m}`),
      );
      expect(problems).toEqual([]);
    });
  }

  for (const [name, src] of Object.entries(PURE_FIXTURES)) {
    it(`the scan catches a planted ${name}`, () => {
      expect(pureProblems(src)).not.toEqual([]);
    });
  }

  it('story text that mentions a window is not a problem', () => {
    expect(pureProblems("export const l = 'The window flickers shut.';")).toEqual([]);
  });
});

describe('offline: no remote URLs at runtime', () => {
  it('src/ names no remote URL in any string', () => {
    const problems = files(ROOT, /\.(ts|tsx)$/).flatMap((f) =>
      remoteUrlProblems(readFileSync(f, 'utf8')).map((m) => `${f.replace(ROOT, 'src')}: ${m}`),
    );
    expect(problems).toEqual([]);
  });
  for (const [name, src] of Object.entries(URL_FIXTURES)) {
    it(`the scan catches a planted ${name}`, () => {
      expect(remoteUrlProblems(src)).not.toEqual([]);
    });
  }
});

describe('ESLint enforces the same rules', () => {
  const eslint = new ESLint({ cwd: REPO });
  const lint = async (text: string, file: string) => {
    const [r] = await eslint.lintText(text, { filePath: join(REPO, file) });
    return (r?.messages ?? []).filter((m) => m.severity === 2).map((m) => `${m.ruleId}: ${m.message}`);
  };
  for (const [name, src] of Object.entries(PURE_FIXTURES)) {
    it(`lint rejects a planted ${name} in src/core`, async () => {
      expect(await lint(src, 'src/core/__fixture__.ts')).not.toEqual([]);
    }, 30_000);
  }
  for (const [name, src] of Object.entries(URL_FIXTURES)) {
    it(`lint rejects a planted ${name} in src/app`, async () => {
      expect(await lint(src, 'src/app/__fixture__.ts')).not.toEqual([]);
    }, 30_000);
  }
});

describe('Content-Security-Policy has one source', () => {
  it('index.html carries exactly the CSP from src/offline/csp.ts', () => {
    const html = readFileSync(join(REPO, 'index.html'), 'utf8');
    const metas = [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/g)].map((m) => m[1]);
    expect(metas).toEqual([CSP]);
  });
  it('the CSP blocks every request that leaves the origin', () => {
    for (const part of CSP.split(';').map((s) => s.trim())) expect(part).not.toMatch(/https?:|\*/);
    expect(CSP).toMatch(/default-src 'self'/);
  });
});
