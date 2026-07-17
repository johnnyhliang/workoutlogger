'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { copyWorkoutFromDate } from '@/app/actions';
import { useEscapeKey } from '@/lib/hooks';

type Day = { date: string; setCount: number; label: string };

export function CopyPreviousDay({
  date,
  days,
  hasSetsToday,
}: {
  date: string;
  days: Day[];
  hasSetsToday: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  useEscapeKey(open, () => setOpen(false));

  if (days.length === 0) return null;

  function copy(sourceDate: string, label: string) {
    if (hasSetsToday && !confirm(`Copy "${label}" (${sourceDate}) onto today? Sets that match will be overwritten.`)) {
      return;
    }
    startTransition(async () => {
      await copyWorkoutFromDate(sourceDate, date);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <div className="mb-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={pending}
        className="w-full py-2 rounded-xl border border-dashed border-[var(--color-border)] text-xs text-[var(--color-muted)] hover:text-[var(--color-fg)]"
      >
        {pending ? 'Copying…' : open ? 'Close' : '↧ Copy a previous day'}
      </button>

      {open && (
        <div className="mt-2 rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] p-2">
          <p className="text-[11px] uppercase tracking-wide text-[var(--color-muted)] px-1 pb-1.5 pt-0.5">
            Copies sets, reps & weights onto today
          </p>
          <ul className="flex flex-col">
            {days.map((d) => (
              <li key={d.date}>
                <button
                  type="button"
                  onClick={() => copy(d.date, d.label)}
                  disabled={pending}
                  className="w-full flex items-center justify-between gap-2 px-2 py-2 rounded-lg text-left text-sm hover:bg-neutral-900"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{d.label}</span>
                    <span className="text-[var(--color-muted)] tabular-nums"> · {d.date}</span>
                  </span>
                  <span className="text-xs text-[var(--color-muted)] shrink-0 tabular-nums">
                    {d.setCount} set{d.setCount === 1 ? '' : 's'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
