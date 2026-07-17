'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';

/**
 * Restores a day override saved in localStorage when the user lands on a
 * `?d=...` URL that lost the `override` param (e.g. tapping "Today" in the nav,
 * browser back, or reopening the PWA). Without this the server recomputes the
 * auto-detected day and silently drops the user's chosen workout.
 */
export function OverrideRestore() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    const d = search.get('d');
    if (!d || search.get('override')) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(`override_${d}`);
    } catch {}
    if (!saved) return;
    const params = new URLSearchParams(search);
    params.set('override', saved);
    router.replace(`${pathname}?${params.toString()}`);
  }, [pathname, router, search]);

  return null;
}
