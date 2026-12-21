# Bookshelf visual reference

The bookshelf homepage (bookshelf ticket 12) takes its styling from a mockup
the author supplied during design, titled "Folio — My Novels (Populated)". The
mockup sets the visual direction only. Its wording, its Folio branding and its
exact set of buttons were not adopted: The Novel Way keeps its own name, labels,
search placeholder, Trash link and card actions menu.

The original image is not stored in the repository. To keep it with this
record, save it as `docs/design/bookshelf-reference.png`.

## What the reference shows

- **Header:** a compact white bar with a thin bottom hairline. A small
  rounded-square brand mark and the name sit at the left, a rounded pill search
  field with a magnifier sits in the centre, and a settings gear sits at the
  right.
- **Heading row:** "My Novels" is a small, bold serif heading. A small
  "Import novel" text action with an icon is aligned at the upper right of the
  content area.
- **Grid:** five upright covers in each desktop row, about 2:3, with even gaps
  and generous outer margins on a pale, cool background. The first tile is
  "Start New Novel": an empty cover of the same size with a centred plus and
  its label beneath.
- **Covers:** white, with a thin low-contrast border and slightly rounded
  corners. A short coloured stroke near the top-left corner varies between
  cards (navy, olive, grey). A dark serif title is left-aligned near the
  vertical middle, and a small category label sits at the bottom-left.
- **Metadata beneath:** a bold sans-serif title, then muted lines for words and
  percentage, and for the edit date.

## What was adopted

| Reference element                                      | The Novel Way                                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Compact white header, hairline, brand at left          | Full-width header bar aligned to the page column; the ✦ mark becomes a filled rounded square   |
| Central pill search with magnifier                     | Same pill field with an inline SVG magnifier; it keeps the 44px touch height                   |
| Small heading with a quiet import action               | Smaller serif `h1`; Import novel and Trash become quiet text actions, still 44px targets       |
| White upright covers, thin border, slight rounding     | `--surface` covers with a 2:3 ratio, a `--hairline` border and `--radius-small`                |
| Short coloured stroke                                  | Replaces the former bookmark ribbon; cool and warm tones use `--cover-cool` and `--cover-warm` |
| Title beneath the cover                                | A caption repeats the title beneath the cover (`aria-hidden`, so the link name is not doubled) |
| Same-sized Start New Novel tile with its label beneath | Same layout; the plus is on the tile and the label is beneath it                               |
| Spacious multi-column grid                             | `auto-fill` columns of at least 9.5rem: six on a 1280px desktop, two at 360px                  |

## What was not adopted

- The Folio name, the settings gear and any app-wide settings (see the
  bookshelf spec's out-of-scope list).
- The "Novel" label on each cover, and the reference's metadata wording. The
  shelf keeps "N words · P% of goal" and "Last edited …".
- The cool grey page background. The shelf keeps The Novel Way's warm cream
  `--background` and its green `--accent`.
- Covers without visible actions. The card actions menu stays in the cover's
  top-right corner, quiet but always visible, so Trash is still discoverable.

## Rendered checks

Captured by `tests/browser/bookshelf-layout.spec.ts` in Chromium:

- `bookshelf-desktop.png`: 1280px, six columns, with a long title, a custom
  cover and cards without goals.
- `bookshelf-phone.png`: 360px, two columns, no horizontal scrolling.
- `bookshelf-menu.png`: an open card menu with keyboard focus visible.
