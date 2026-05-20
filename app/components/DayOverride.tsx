'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import type { DayKey } from '@/lib/program';
import { dayLabel } from '@/lib/day-logic';

const ALL: DayKey[] = ['lower_heavy', 'upper_full', 'lower_power', 'upper_pull'];

export function DayOverride({ current }: { current: DayKey | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  // Derive value from live URL so the select reflects the change immediately
  const liveOverride = (search.get('override') as DayKey | null) ?? current ?? '';

  function pick(k: string) {
    const d = search.get('d') ?? '';
    if (k === 'custom') {
      router.push(`/custom?d=${d}`);
      return;
    }
    const params = new URLSearchParams(search);
    if (k) {
      params.set('override', k);
      try { localStorage.setItem(`override_${d}`, k); } catch {}
    } else {
      params.delete('override');
      try { localStorage.removeItem(`override_${d}`); } catch {}
    }
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <select
      value={liveOverride}
      onChange={(e) => pick(e.target.value)}
      className="bg-neutral-900 border border-[var(--color-border)] rounded-md px-2 py-1 text-sm"
    >
      <option value="">— pick a day —</option>
      {ALL.map((k) => (
        <option key={k} value={k}>
          {dayLabel(k)}
        </option>
      ))}
      <option value="custom">Custom (off-program)…</option>
    </select>
  );
}
