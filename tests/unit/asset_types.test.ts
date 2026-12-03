// A misspelled picture name must be a compile error, not something only the validator notices
// (FIX-1, review 05-F9). Compiles small in-memory fixtures against the real schema with the
// project's own tsconfig and checks which lines the compiler rejects.
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');
const FIXTURE = join(ROOT, 'tests', 'unit', '__asset_fixture__.ts');

function compile(source: string): { line: number; code: number; text: string }[] {
  const cfgPath = join(ROOT, 'tsconfig.json');
  const parsed = ts.getParsedCommandLineOfConfigFile(cfgPath, {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => {
      throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    },
  });
  if (!parsed) throw new Error('could not read tsconfig.json');
  const host = ts.createCompilerHost(parsed.options);
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (name, lang, onError, create) =>
    name === FIXTURE ? ts.createSourceFile(name, source, lang) : getSourceFile(name, lang, onError, create);
  const fileExists = host.fileExists.bind(host);
  host.fileExists = (name) => name === FIXTURE || fileExists(name);
  const readFile = host.readFile.bind(host);
  host.readFile = (name) => (name === FIXTURE ? source : readFile(name));
  const program = ts.createProgram({ rootNames: [FIXTURE], options: { ...parsed.options, noEmit: true }, host });
  return ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file?.fileName === FIXTURE)
    .map((d) => ({
      line: d.file!.getLineAndCharacterOfPosition(d.start ?? 0).line + 1,
      code: d.code,
      text: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
    }));
}

const HEADER = `import type { CharacterDef, Puzzle, StageSpec } from '../../src/content/schema';\n`;

describe('picture names are typed', () => {
  it('real picture names and stage markers compile', () => {
    const src =
      HEADER +
      `export const a: StageSpec = { bg: 'a01_alamo_outside', fg: 'f03_smoke', propCard: 'd09_letter', cast: [{ asset: 'T1', at: 'left' }, { asset: 'c14_refugee_family', at: 'right' }] };\n` +
      `export const b: StageSpec = { bg: 'CURRENT', cast: [{ asset: 'COMPANION', at: 'center' }] };\n` +
      `export const c: StageSpec = { bg: 'EPILOGUE' };\n` +
      // A cut-out is a valid name whether or not art/cutouts/ is present (portrait card fallback).
      `export const d: StageSpec = { bg: 'p01_research_site', cast: [{ asset: 'c01_jonah_body', at: 'right' }] };\n`;
    expect(compile(src)).toEqual([]);
  }, 60_000);

  it('a misspelled picture name is a type error in every art field', () => {
    const lines = [
      `export const bg: StageSpec = { bg: 'a01_alamo_outsde' };`,
      `export const fg: StageSpec = { bg: 'a01_alamo_outside', fg: 'f03_smok' };`,
      `export const cast: StageSpec = { bg: 'a01_alamo_outside', cast: [{ asset: 'c01_jona_body', at: 'left' }] };`,
      `export const prop: StageSpec = { bg: 'a01_alamo_outside', propCard: 'd09_leter' };`,
      `export const pic: Pick<Puzzle, 'picture'> = { picture: 'd12_voltaic_pil' };`,
      `export const art: Pick<CharacterDef, 'selectArt'> = { selectArt: 'r01_rowan_selec' };`,
    ];
    const errors = compile(HEADER + lines.join('\n') + '\n');
    // One error on each fixture line (line 1 is the import), all "not assignable" (TS2322, or
    // TS2820 when the compiler also suggests the right spelling).
    expect(errors.map((e) => e.line)).toEqual(lines.map((_, i) => i + 2));
    expect(errors.filter((e) => e.code !== 2322 && e.code !== 2820)).toEqual([]);
  }, 60_000);
});
