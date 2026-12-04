// Starter line icons for the template — simple strokes on a 24x24 canvas using `currentColor`,
// so they inherit the `color` prop. The prototype shell uses some of these (chevron-down, share,
// screenshot, grid, download, question-mark-circle, moon, sun, visible, cross), so keep those names
// if you replace the set.
//
// The default set is Tabler (icons/tabler → generatedIcons.tsx), whose icons replace any of these
// with the same name; these stay as fallbacks so the shell keeps working if a team swaps the set.
// To bring in your own icon set, run `node scripts/import-svg-icons.mjs <folder-of-svgs>`, which
// writes `generatedIcons.tsx`. Generated icons are added on top of these.
import React from 'react';

export type IconDef = {
  /** Multiplier applied by the importer when an icon was scaled to fit 24x24. 1 = unscaled. */
  strokeFactor: number;
  content: React.ReactNode;
};

const icon = (content: React.ReactNode): IconDef => ({ strokeFactor: 1, content });

export const baseIcons = {
  'arrow-left': icon(<path d="M19 12H5M11 6l-6 6 6 6" />),
  'arrow-right': icon(<path d="M5 12h14M13 6l6 6-6 6" />),
  'chevron-up': icon(<path d="M6 15l6-6 6 6" />),
  'chevron-down': icon(<path d="M6 9l6 6 6-6" />),
  'chevron-left': icon(<path d="M15 6l-6 6 6 6" />),
  'chevron-right': icon(<path d="M9 6l6 6-6 6" />),
  check: icon(<path d="M5 12.5l4.5 4.5L19 7.5" />),
  cross: icon(<path d="M6 6l12 12M18 6L6 18" />),
  plus: icon(<path d="M12 5v14M5 12h14" />),
  minus: icon(<path d="M5 12h14" />),
  search: icon(
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4 4" />
    </>,
  ),
  home: icon(<path d="M4 10.5L12 4l8 6.5V20h-5v-6h-6v6H4z" />),
  user: icon(
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" />
    </>,
  ),
  settings: icon(
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
    </>,
  ),
  bell: icon(
    <>
      <path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z" />
      <path d="M10 20.5h4" />
    </>,
  ),
  heart: icon(<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.3 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z" />),
  'info-circle': icon(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.8v.2" />
    </>,
  ),
  'question-mark-circle': icon(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 16.8v.2" />
    </>,
  ),
  'more-horizontal': icon(<path d="M6 12h.01M12 12h.01M18 12h.01" />),
  share: icon(<path d="M12 15V4M8 7.5L12 4l4 3.5M7 11H5.5v9h13v-9H17" />),
  download: icon(<path d="M12 4v11M8 11l4 4 4-4M5 19.5h14" />),
  screenshot: icon(
    <>
      <path d="M4 8V5.5A1.5 1.5 0 015.5 4H8M16 4h2.5A1.5 1.5 0 0120 5.5V8M20 16v2.5a1.5 1.5 0 01-1.5 1.5H16M8 20H5.5A1.5 1.5 0 014 18.5V16" />
      <circle cx="12" cy="12" r="3" />
    </>,
  ),
  grid: icon(
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
    </>,
  ),
  visible: icon(
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>,
  ),
  sun: icon(
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </>,
  ),
  moon: icon(<path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />),
} satisfies Record<string, IconDef>;

export type BaseIconName = keyof typeof baseIcons;
