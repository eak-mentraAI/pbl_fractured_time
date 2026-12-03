# Approve the body cut-outs (P1 · WP-02)

The game shows the 9 full-body pictures as cut-outs on top of the scenes. A tool removed the cream paper around each figure. **Nothing is committed until you say yes.**

1. On the computer, run:
   ```bash
   python3 tools/cut_bodies.py
   ```
2. Open `docs/generated/cutouts_contact_sheet.png`. Each figure is shown on a dark and a light background.
3. For each figure, check: no cream edges or halo, nothing cut off (hands, hair, feet), no holes in clothing.

| ✓ | Figure | File | Notes (what's wrong, if anything) |
|---|---|---|---|
| ✅ | Rowan | r02_rowan_body | |
| ✅ | Morgan | m02_morgan_body | (check under her bent arms) |
| ✅ | Ellis | e02_ellis_body | (a faint light fringe around her curls was seen) |
| ✅ | Jonah | c01_jonah_body | |
| ✅ | Josefa | c03_josefa_body | (check under her arm) |
| ✅ | Tomás | c05_tomas_body | |
| ✅ | Will | c07_will_body | (ground shadow under his feet is kept: OK?) |
| ✅ | Captain Reed | c09_reed_body | |
| ✅ | Teniente Ortiz | c11_ortiz_body | (ground shadow under his feet is kept: OK?) |

**Approved by the student on 3 Dec 2026.** The cut-outs are committed in `art/cutouts/`.

4. (Done.) When every row is ticked, tell the engineer "the cut-outs are approved". They will remove `art/cutouts/` from `.gitignore` and commit them. Until then the game shows portrait cards instead of bodies.
