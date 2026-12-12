import { useSyncExternalStore } from 'react';
import { track } from './analytics';
import { isMarket, type MarketId } from './shared/resume';

/** The visitor's chosen job market (India or UAE). New resumes start in it; each resume can switch later. */
const KEY = 'wms.market';
const subs = new Set<() => void>();

function read(): MarketId | null {
  try {
    const v = localStorage.getItem(KEY);
    return isMarket(v) ? v : null;
  } catch {
    return null;
  }
}

/** Ad links can pre-select a market: ?market=ae (or uae) / ?market=in. */
function fromUrl(): MarketId | null {
  if (typeof location === 'undefined') return null;
  const q = (new URLSearchParams(location.search).get('market') ?? '').toLowerCase();
  return q === 'ae' || q === 'uae' ? 'ae' : q === 'in' || q === 'india' ? 'in' : null;
}

let chosen: MarketId | null = typeof window === 'undefined' ? null : read();
const url = typeof window === 'undefined' ? null : fromUrl();
if (url && url !== chosen) {
  // Later, not now: analytics imports this module (through cloud), so at this point it may not
  // have finished loading, and calling track() here crashed the whole page on ?market= links.
  setTimeout(() => track('market_chosen', { m: url, via: 'url' }), 0);
  chosen = url;
  try {
    localStorage.setItem(KEY, url);
  } catch {
    /* private mode */
  }
}

/** null until the visitor has picked one. */
export const chosenMarket = () => chosen;
/** The market for new resumes: the visitor's choice, else India. */
export const currentMarket = (): MarketId => chosen ?? 'in';

export function setMarket(m: MarketId, via: string) {
  if (chosen !== m) track('market_chosen', { m, via });
  chosen = m;
  try {
    localStorage.setItem(KEY, m);
  } catch {
    /* private mode */
  }
  subs.forEach((f) => f());
}

export function useMarket(): MarketId | null {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => chosen,
    () => null,
  );
}
