# Texas: Fractured Time — agent brief

A short illustrated history adventure with science puzzles, built for a middle-school project. Offline iPad PWA. The art is made by a student; the rules and script are reviewed by her parent and teachers.

## Read these first, in this order

1. [`docs/tech/IMPLEMENTATION_PLAN.md`](docs/tech/IMPLEMENTATION_PLAN.md) — what to build next and when it's done
2. [`docs/tech/TECH_SPEC.md`](docs/tech/TECH_SPEC.md) — required behaviour
3. [`docs/tech/ARCHITECTURE.md`](docs/tech/ARCHITECTURE.md) — code structure and types
4. [`docs/GAME_STATE.md`](docs/GAME_STATE.md) — the gameplay rules contract (design lock v3: shorter game, two parts)
5. [`docs/script/`](docs/script/README.md) — dialogue and the picture for each beat (v3 shorter-game pass, matched to rules v3; the rules win where they differ)

## Which document wins

User decisions in `TODO.md` §0 → `docs/GAME_STATE.md` → the content pack in `src/content/` (the script's source of truth since the game was built; `docs/script/` is the archived draft) → tech docs → spec v0.3 in `docs/design/` → `ART_GUIDE.md` for looks. Fix the losing document in the same change.

## Hard rules

- **Never edit or regenerate anything in `art/reference/`.** Never change how the three girls look. Do not run `tools/generate_art.py`.
- **Don't rewrite story text or change rules.** If something looks wrong or contradictory, stop and ask.
- **`src/core` and `src/content` are pure.** No Phaser, Preact, DOM, clock or randomness.
- **The story graph is written once.** Character differences are data, not copied nodes.
- **Offline means offline.** No runtime network requests, CDNs, remote fonts or analytics.
- **Audience is middle school, PG.** No injuries shown, no dangerous how-to detail. Science puzzle text is copied exactly from GAME_STATE.md §5c.
- **Reachability is proved by walking legal inputs**, never by setting state by hand in a test.
- Source art in `art/` is read-only to the build. Outputs go to `public/assets/` (ignored by git).
- No secrets in the repo.

## Commands (after WP-01)

| Command | Does |
|---|---|
| `npm run dev` | Dev server |
| `npm run check` | Typecheck, lint, unit tests, validate. Must pass before every commit. |
| `npm run validate` | Narrative validation over the real content |
| `npm run assets` | Build shipped images from `art/` |
| `npm run graph` | Story graph to `docs/generated/` |
| `npm run e2e` | Playwright runs |
| `npm run export-script` | Readable script and the screen-words list to `docs/generated/` |
| `npm run assets:index` | Fast: only rewrites `src/content/generated/assets.ts` (runs before typecheck, test and validate) |
| `npm run check:build` | Checks a built `dist/` (precache revisions, size, no dev pages, CSP) |
| `npm run check:fresh` | Runs `npm ci && npm run check` in a clean copy of what git tracks |

## Working style

- One work package per branch and pull request. Don't commit to `main`.
- Plain language in docs and UI text: the art maker and reviewers include a middle schooler.
- Steps that need a person (real iPad, cut-out approval, teacher review) are marked 🧑 in the plan. Prepare a checklist and hand over; don't mark them done yourself.
