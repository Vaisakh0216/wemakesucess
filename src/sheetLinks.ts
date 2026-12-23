import type { MouseEvent } from 'react';

/** Links inside a resume preview open in a new tab, so trying one never closes the editor. */
export function openSheetLink(e: MouseEvent) {
  const a = (e.target as Element).closest?.('a[href]');
  const href = a?.getAttribute('href') ?? '';
  if (!/^https?:/i.test(href)) return; // mailto: and tel: open their own app
  e.preventDefault();
  window.open(href, '_blank', 'noopener,noreferrer');
}
