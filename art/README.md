# 🎨 Art Folder

Every picture for the game lives here. Full instructions and prompts are in [`../ART_GUIDE.md`](../ART_GUIDE.md).

## The path of a picture

```
 1. Make it         2. Pick the best        3. Save it here            4. Tick it off
 (AI tool)    →     try in drafts/    →     with the right name   →    in ART_GUIDE.md §8
```

1. **Make it** with your AI tool: copy the prompt from [`../ART_PROMPTS.md`](../ART_PROMPTS.md) and upload the reference it lists.
2. **Drop every try into `drafts/`**, named `<final file name>__anything.png` (for example `g01_gonzales_town__try2.png`) so the tools can see it. This folder is your messy desk and is **not** uploaded to GitHub.
3. **Pick the best one**, check it with the checklist at the end of ART_GUIDE.md, then **save it into the right folder** with the exact file name from the checklist.
4. **Ticks ✅ update automatically** in ART_PROMPTS.md. Run `python3 tools/build_art_prompts.py --check` to see anything out of date.

## Which folder?

| Folder | What goes in it | ID starts with | Example |
|---|---|---|---|
| `reference/` | 🔒 **Approved references only.** Don't add, change or delete. | `ref_` | `ref_rowan.png` |
| `drafts/` | All your tries, messy and unfinished | anything | `g01_gonzales_town__try2.png` |
| `characters/` | Girls, supporting characters, select panels, expression sheets | R, M, E, C | `r01_rowan_select.png` |
| `props/` | The Chrono-Compass, pendants, flag, letter… | D | `d02_compass_cracked.png` |
| `scenes/` | Backgrounds and endings | S, P, G, B, A, N, J, X | `g01_gonzales_town.png` |
| `foreground/` | Grass, branches and smoke layers that go in front of scenes | F | `f01_grass.png` |
| `ui/` | Paper textures and small icons | U | `u06_icon_deer.png` |
| `drawings/` | Your own drawings, shown as sketches taped into the journal (any style) | K | `k01_campfire_sketch.png` |

## File name rules

- **Lowercase only, underscores instead of spaces:** `g01_gonzales_town.png` ✅ · `G-01 Gonzales Town.PNG` ❌
- **Start with the ID** from the checklist (drop the dash: `G-01` → `g01`).
- **PNG**, biggest size your tool makes.
- Expression sheets: also save the 4 cropped squares as `r03_rowan_expressions_neutral.png`, `_happy`, `_worried`, `_determined`.

## Replacing a picture

Made a better version? **Save over the old file with the same name**, or a grown-up runs `python3 tools/generate_art.py promote G-01 latest`. Git remembers the old one, so nothing is lost.

## Saving to GitHub

When you've finished a few pictures, ask a grown-up or Claude to commit them, or use GitHub Desktop: write a short note like `Add Rowan select panel and body` and press **Commit**, then **Push**.

## Art pipeline (grown-ups)

The generator makes drafts with the OpenAI Images API. About 6¢ per picture.

1. **Setup (once):** `python3 -m venv .venv && .venv/bin/pip install -r tools/requirements.txt`
2. **Key:** use a **dedicated** OpenAI project key with a hard monthly budget. Export only that one variable for the run, for example
   `OPENAI_API_KEY=$(security find-generic-password -s grace-art-openai -w) .venv/bin/python tools/generate_art.py gen G-01`.
   Never `source` another project's `.env` (that exports every secret in it), and never paste the key into chat, an issue or a commit. `.env.example` shows the only variable needed.
3. **Flow:** `prompt G-01` (free) → `gen G-01 --dry-run` (free) → `gen G-01` (asks before spending, stops at `--max-cost`, default $1) → review the drafts → `promote G-01 latest` → `python3 tools/build_art_prompts.py --check` → commit.
4. **Redo with a fix:** `gen G-01 --add "The flag has no words."`
5. **Records:** every API call is logged in `art/drafts/_generation_log.jsonl` (local only); every promoted final is recorded in `art/manifest.jsonl` (committed).
6. **Privacy:** reference pictures and prompts are uploaded to OpenAI and may be kept for up to about 30 days. They're stylised characters; never upload photos of real people.

