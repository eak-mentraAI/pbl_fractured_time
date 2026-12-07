// The companion guide "How we made this game" (owner's request, 7 Dec 2026), opened from the title screen.
// The pages are pictures made from docs/guide/guide.html by `npm run guide`, so they work offline and
// look the same on every screen. The PDF itself can be saved from here too.
import { Modal } from './Overlays';
import type { UiModel } from './model';
import { GUIDE } from './text';

/** Number of pages in public/guide/ (tools/make_guide.mjs checks this). */
export const GUIDE_PAGES = 9;
export const GUIDE_PDF = 'guide/how_fractured_time_was_made.pdf';

export function GuideViewer({ m, onClose }: { m: UiModel; onClose: () => void }) {
  return (
    <Modal m={m} z={10} title={GUIDE.heading} onClose={onClose} testid="guide" class="guide-modal">
      <p class="guide-save">
        <a href={GUIDE_PDF} download data-testid="guide-pdf" class="menu-btn">
          {GUIDE.save}
        </a>
      </p>
      <div class="guide-pages">
        {Array.from({ length: GUIDE_PAGES }, (_, k) => (
          <figure class="guide-fig" key={k}>
            <img
              class="guide-page"
              src={`guide/page-${k + 1}.webp`}
              alt={GUIDE.pageAlt(k + 1, GUIDE_PAGES)}
              width={1632}
              height={2112}
              loading={k < 2 ? 'eager' : 'lazy'}
              data-testid={`guide-page-${k + 1}`}
            />
            <figcaption class="guide-num">{GUIDE.pageNum(k + 1, GUIDE_PAGES)}</figcaption>
          </figure>
        ))}
      </div>
    </Modal>
  );
}
