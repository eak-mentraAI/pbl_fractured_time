#!/usr/bin/env python3
"""Estimate how many story words ONE playthrough of docs/script/ shows, per chapter.

It walks a typical path: Rowan, first option of every choice, every QTE and puzzle
succeeds, Jonah rides out safe, the Trevinos trust you. It is an estimate for
budgeting, not the game's real validator.

    python3 tools/script_wordcount.py            # per-chapter table vs the caps
    python3 tools/script_wordcount.py --lines 04 # print the counted lines of one file
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "docs" / "script"
# v3 caps (2 Dec 2026, shorter game): about 25% under the v2 counts. 06 (camp) was merged into 07.
CAPS = {"00": 100, "01": 145, "02": 205, "03": 240, "04": 360, "05": 330, "07": 400, "08": 170}
NAMES = {"00": "Tutorial", "01": "P0 Fracture", "02": "C1 Gonzales", "03": "C2 Bexar", "04": "C3 Alamo",
         "05": "Montage (+Rowan)", "07": "San Jacinto (camp+battle)", "08": "Checkpoint+Protector"}
TRUE = ["gonzales_choice = cannon", "family_trust ≥ 1", "shelter_available", "courier_fate = safe",
        "not confused", "courier_trust ≥ 0", "courier_trust ≥ 1", "intel", "final_choice = help",
        "not interrogated", "montage_choice = wagon or wounded", "companion = courier", "goliad_testimony",
        "courier_plan = leave_alone", "Rowan"]
SKIP_HEAD = ["Ellis only", "Morgan only", "only after Y", "after X or Y", "only if `suspicion", "skipped after",
             "demo only", "DEMO_COLD_OPEN", "OBSERVER", "STRANDED", "PARADOX", "STUCK", "HOME EARLY", "HISTORY CARDS", "RECAP", "Epilogue · Morgan",
             "Epilogue · Ellis", "## TITLE", "## SELECT", "### Rowan", "### Morgan", "### Ellis", "### CONFIRM"]
SPEAK = re.compile(r"^(?P<pre>(\[[^\]]*\]\s*)*)(NARRATION|YOU|LAB ✉|VEGA( ✉)?|COMPANION|[A-ZÁÉ0-9 ]{2,})( \([a-z]+\))?:\s*(?P<t>.+)$")


def cond_ok(pre):
    for c in re.findall(r"\[([^\]]*)\]", pre):
        c = c.strip()
        if c in ("R", "hard", "full only", "lab=M"):
            continue
        if c in ("M", "E", "lab=R", "lab=E", "demo", "if skipped"):
            return False
        if c.startswith("if not "):
            body = c[7:]
            if body in ("confused", "interrogated"):
                continue
            if any(body == t or body in t for t in TRUE):
                return False
            continue
        if c.startswith("if "):
            if not any(t in c for t in TRUE):
                return False
            continue
        if not any(t in c for t in TRUE):
            return False
    return True


def count(path, show=False):
    total, skip_sec, mode, taken_opt, taken_sub, alt_run = 0, False, "open", False, False, False
    h2 = ""
    comp_skip = False  # inside a **Tomás** / **Will** companion block (the counted path has Jonah)
    for raw in path.read_text().split("\n"):
        if raw.startswith("## ") and path.name.startswith("08"):
            h2 = raw  # endings file: count only the checkpoint and the Protector ending
        if raw.startswith("#") or raw.startswith("---"):
            skip_sec = any(k in raw for k in SKIP_HEAD) if raw.startswith("#") else skip_sec
            if path.name.startswith("08") and raw.startswith("#") and not any(k in h2 for k in ("CHECKPOINT", "PROTECTOR")):
                skip_sec = True
            mode, taken_opt, taken_sub, alt_run = "open", False, False, False
            comp_skip = False
            continue
        if skip_sec or not raw.strip():
            alt_run = False if not raw.strip() else alt_run
            continue
        indent = len(raw) - len(raw.lstrip())
        line = raw.strip()
        if "▶ CHOICE" in line or "▶ practice choice" in line:
            taken_opt = False
        if line.startswith("**Jonah**"):
            mode = "open"; comp_skip = False; continue
        if line.startswith("**Tomás**") or line.startswith("**Will**"):
            mode = "skip"; comp_skip = True; continue
        if comp_skip:
            continue
        if indent == 0 and line.startswith("- "):
            body = line[2:]
            taken_sub = False
            if re.match(r"\*\*[ABXY]\b", body) or body.startswith("**Yes**") or body.startswith("**No**"):
                mode = "skip" if taken_opt else "take"; taken_opt = True
                body = ""
            elif body.startswith("✓"):
                mode = "take"; body = re.sub(r"^✓\s*(\([A-Z]\)\s*)?(A:|others:)?\s*", "", body)
                if "others:" in line or "or 🌀" in line:
                    mode = "skip"; body = ""
            elif body[:1] in "✗🌀" or body.startswith("*(") or body.startswith("["):
                mode = "skip"; body = ""
                if line.startswith("- [courier_trust ≥ 0]") or line.startswith("- [companion = courier]"):
                    mode = "take"; body = line.split("]", 1)[1].strip()
            elif re.match(r"(X|Y|B / X / Y):", body):
                mode = "skip"; body = ""
            else:  # list of alternates, e.g. one line per companion: take the first
                if alt_run:
                    continue
                alt_run = True
            line = body
        elif indent >= 2 and line.startswith("- "):
            if taken_sub:
                mode_sub = False
            else:
                mode_sub = True; taken_sub = True
            sub_take = mode_sub
            line = ""  # sub-bullet headers carry no dialogue
            globals()["_sub"] = sub_take
            continue
        elif indent == 0:
            mode = "open" if mode in ("take", "skip") and not line.startswith(("[", "✓")) else mode
            if not line.startswith("-"):
                mode = "open"
        if mode == "skip" or not line:
            continue
        if indent >= 4 and not globals().get("_sub", True):
            continue
        if indent >= 2 and re.match(r"\[(R|M|E|lab=[RME])\]\s+[^A-Z]|\[(R|M|E)\] [A-Z][a-z]", line) and not SPEAK.match(line):
            continue  # indented variant of the line above: the base line was already counted
        m = SPEAK.match(line)
        if not m or not cond_ok(m.group("pre")):
            continue
        n = len(m.group("t").split())
        total += n
        if show:
            print(f"{n:3} {line[:110]}")
    return total


def main():
    if "--lines" in sys.argv:
        key = sys.argv[sys.argv.index("--lines") + 1]
        f = next(ROOT.glob(f"{key}_*.md"))
        print("total", count(f, show=True))
        return
    grand = cap = 0
    for f in sorted(ROOT.glob("0[0-8]_*.md")):
        k = f.name[:2]
        if k not in CAPS:
            continue
        n = count(f)
        grand += n; cap += CAPS[k]
        flag = "" if n <= CAPS[k] else f"  OVER by {n - CAPS[k]}"
        print(f"{NAMES[k]:20} {n:5} / {CAPS[k]}{flag}")
    print(f"{'TOTAL':20} {grand:5} / {cap}  (full game; v3 target about 1,950 story words)")


if __name__ == "__main__":
    main()
