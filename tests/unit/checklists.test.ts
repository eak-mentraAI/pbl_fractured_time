// Every 🧑 step in the implementation plan has a tick-list in docs/checklists (FIX-10).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');
const plan = readFileSync(join(ROOT, 'docs/tech/IMPLEMENTATION_PLAN.md'), 'utf8');
const lists = readdirSync(join(ROOT, 'docs/checklists'))
  .map((f) => readFileSync(join(ROOT, 'docs/checklists', f), 'utf8'))
  .join('\n');

describe('hand-over checklists', () => {
  it('cover every 🧑 work package and milestone exit in the plan', () => {
    const owners = new Set<string>();
    let current = '';
    for (const line of plan.split('\n')) {
      const h = line.match(/^### (WP-\d+)/) ?? line.match(/\*\*(M\d) exit:\*\*/);
      if (h) current = h[1]!.startsWith('M') ? `${h[1]} exit` : h[1]!;
      if (line.includes('🧑') && current) owners.add(current);
      const exit = line.match(/\*\*(M\d) exit:\*\*.*🧑/);
      if (exit) owners.add(`${exit[1]} exit`);
    }
    expect(owners.size).toBeGreaterThan(5);
    const missing = [...owners].filter((o) => !lists.includes(o));
    expect(missing).toEqual([]);
  });
});
