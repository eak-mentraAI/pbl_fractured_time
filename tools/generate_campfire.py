#!/usr/bin/env python3
"""One picture only: the pencil campfire sketch for the secret journal page (D22).

Uses the OpenAI Images API with the three girls' approved pictures as references (read only).
Drafts land in art/drafts/. Nothing in the game changes until a draft is used:

    python3 tools/generate_campfire.py              # show the prompt; free, sends nothing
    python3 tools/generate_campfire.py --send       # make one draft (about $0.10)
    python3 tools/generate_campfire.py --use 1      # put draft v1 in the game

The key is OPENAI_API_KEY, from the environment or this project's own .env (ignored by git).
"""
import argparse
import base64
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DRAFTS = ROOT / "art" / "drafts"
FINAL = ROOT / "art" / "drawings" / "k01_campfire_sketch.png"
REFS = [ROOT / "art" / "reference" / f"ref_{n}.png" for n in ("rowan", "morgan", "ellis")]
MODEL = os.environ.get("ART_MODEL", "gpt-image-2.6-sunburst")

PROMPT = """A page from a traveler's sketchbook: a loose graphite pencil drawing, made by hand by one of the friends in it. NOT colored. Only gray pencil on plain warm cream paper.

SCENE: night on the Texas prairie, 1836. Three friends sit close together around a small campfire, having fun and finally safe. They are laughing at a story. Behind them, only lightly sketched: one live oak, a low line of hills and a few stars.

Use the three reference images ONLY for who the girls are: face, hair and clothes. Ignore the references' color, paint, animals, backgrounds, panels and writing.
- ROWAN (first reference), left: 13, long wavy hair worn half-up with thin braids, freckles, hooded shawl with leaf embroidery, round deer-antler pendant. She hugs her knees and laughs softly.
- MORGAN (second reference), center, behind the fire: 14, messy high bun with loose strands, freckles, neckerchief, rolled sleeves, leather vest. She is telling the story with both arms thrown wide and a huge grin.
- ELLIS (third reference), right: 13, very big, long, loose curly hair worn fully down, freckles, jacket, neckerchief, star pin, satchel beside her. She leans back on one hand, laughing, and points at Morgan.

DRAWING STYLE: real pencil on paper. Uneven line weight, sketchy repeated strokes, visible construction lines, simple cross-hatching for the shadows, a few smudges and eraser marks, edges that fade out unfinished. Warm and a little imperfect, like a talented teenager's sketchbook. Firelight is shown by leaving the paper bare.

Exactly three people, each with two arms and two hands. Keep all three and the fire well inside the middle of the picture, with empty paper at the left and right edges.

NO color, no watercolor, no ink wash, no digital shading, no words, letters, numbers, signature, border, tape or photo of a desk. No weapons, no modern objects."""


def api_key():
    key = os.environ.get("OPENAI_API_KEY")
    env = ROOT / ".env"
    if not key and env.exists():
        m = re.search(r"^\s*(?:export\s+)?OPENAI_API_KEY\s*=\s*[\"']?([^\"'\s#]+)", env.read_text(), re.M)
        key = m and m.group(1)
    if not key:
        raise SystemExit("OPENAI_API_KEY is not set. Copy .env.example to .env and put the key there.")
    return key


def send():
    import requests

    key = api_key()
    files = [("image[]", (r.name, r.read_bytes(), "image/png")) for r in REFS]
    data = {"model": MODEL, "prompt": PROMPT, "size": "1536x1024", "quality": "high", "n": "1", "output_format": "png"}
    resp = requests.post("https://api.openai.com/v1/images/edits", headers={"Authorization": f"Bearer {key}"},
                         data=data, files=files, timeout=(15, 600))
    if resp.status_code != 200:
        raise SystemExit(f"API error {resp.status_code}: " + re.sub(r"(sk-|org-|proj_)\S+", "[redacted]", resp.text[:600]))
    body = resp.json()
    DRAFTS.mkdir(parents=True, exist_ok=True)
    used = [int(m.group(1)) for f in DRAFTS.glob("k01_campfire_sketch__v*.png") if (m := re.search(r"__v(\d+)", f.name))]
    out = DRAFTS / f"k01_campfire_sketch__v{max(used, default=0) + 1}.png"
    out.write_bytes(base64.b64decode(body["data"][0]["b64_json"]))
    print(f"wrote {out.relative_to(ROOT)}  usage: {body.get('usage')}")


def use(n, patch, out):
    from PIL import Image, ImageDraw, ImageFilter, ImageOps

    gray = Image.open(DRAFTS / f"k01_campfire_sketch__v{n}.png").convert("L")
    # Cover a small spot (such as a made-up signature) with the grass beside it: x,y,w,h,dx,dy
    if patch:
        x, y, w, h, dx, dy = (int(v) for v in patch.split(","))
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).rectangle((8, 8, w - 9, h - 9), fill=255)
        gray.paste(gray.crop((x + dx, y + dy, x + dx + w, y + dy + h)), (x, y), mask.filter(ImageFilter.GaussianBlur(4)))
    # Level out the paper tone, so the picture is gray pencil over one cream color.
    paper = gray.resize((gray.width // 8, gray.height // 8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(12))
    tones = sorted(paper.tobytes())
    white = tones[len(tones) // 2]
    dark = sorted(gray.tobytes())[gray.width * gray.height // 100]   # the darkest 1% becomes full pencil
    page = ImageOps.colorize(gray.point(lambda v: max(0, min(255, round((v - dark) * 255 / (white - dark))))), black="#2b2622", white="#f4ead2")
    # 4:3 like the journal page: add blank paper above and below, so nobody's hands are cut off.
    page = ImageOps.pad(page, (1200, 900), Image.LANCZOS, color="#f4ead2")
    for top in (30, 829):   # soften the two joins
        strip = page.crop((0, top, 1200, top + 41)).filter(ImageFilter.GaussianBlur(10))
        m = Image.new("L", (1200, 41), 0)
        ImageDraw.Draw(m).rectangle((0, 12, 1200, 28), fill=255)
        page.paste(strip, (0, top), m.filter(ImageFilter.GaussianBlur(5)))
    page.save(out, optimize=True)
    print(f"wrote {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--send", action="store_true")
    ap.add_argument("--use", type=int, metavar="N")
    ap.add_argument("--patch", metavar="X,Y,W,H,DX,DY", help="with --use: cover a spot with paper from DX,DY away")
    ap.add_argument("--out", type=Path, default=FINAL, help="with --use: write somewhere else, to look first")
    a = ap.parse_args()
    if a.send:
        send()
    elif a.use:
        use(a.use, a.patch, a.out)
    else:
        print(PROMPT, "\n\nreferences:", *[r.relative_to(ROOT) for r in REFS if r.exists()])
