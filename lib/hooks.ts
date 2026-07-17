'use client';

import { useEffect, useState } from 'react';

/**
 * A string-key selection persisted to localStorage, so a user's picked (but
 * not-yet-logged) exercises survive navigation / app backgrounding. `always`
 * keys (e.g. exercises that already have logged sets in the DB) are always
 * merged in so nothing with real data can be hidden.
 */
export function usePersistedKeys(
  storageKey: string,
  always: string[],
): [string[], (updater: (prev: string[]) => string[]) => void] {
  const [keys, setKeys] = useState<string[]>(always);

  // Hydrate from storage on mount, unioned with the always-on keys.
  useEffect(() => {
    let stored: string[] = [];
    try {
      stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    } catch {}
    setKeys([...new Set([...always, ...stored])]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, always.join(',')]);

  const update = (updater: (prev: string[]) => string[]) => {
    setKeys((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  return [keys, update];
}

export function useEscapeKey(active: boolean, handler: () => void) {
  useEffect(() => {
    if (!active) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        handler();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, handler]);
}
