'use client';

import { ExerciseCard } from './ExerciseCard';
import { usePersistedKeys } from '@/lib/hooks';
import type { WorkoutSet } from '@/db/schema';
import type { Exercise, DayKey } from '@/lib/program';

export type ExerciseItem = {
  exercise: Exercise;
  existingSets: WorkoutSet[];
  lastSession: { date: string; sets: WorkoutSet[] } | null;
  allTimeBest: { weight: number | null; reps: number } | null;
  bestVolume: number | null;
};

/**
 * Renders the day's exercise cards and lets the user drop ones they aren't
 * doing. Hiding is per-date and persisted locally, so it applies equally to
 * today and to editing a past day. Cards with logged sets can't be hidden —
 * ExerciseCard only offers the minus while nothing is saved, so no data is
 * ever hidden behind it.
 */
export function WorkoutExercises({
  date,
  dayKey,
  items,
}: {
  date: string;
  dayKey: DayKey | 'custom';
  items: ExerciseItem[];
}) {
  const [hidden, setHidden] = usePersistedKeys(`lt_hidden_${date}`, []);

  const visible = items.filter((it) => !hidden.includes(it.exercise.key));
  const hiddenCount = items.length - visible.length;

  return (
    <>
      {visible.map((it) => (
        <ExerciseCard
          key={it.exercise.key}
          exercise={it.exercise}
          date={date}
          dayKey={dayKey}
          existingSets={it.existingSets}
          lastSession={it.lastSession}
          allTimeBest={it.allTimeBest}
          bestVolume={it.bestVolume}
          onDismiss={() =>
            setHidden((h) => (h.includes(it.exercise.key) ? h : [...h, it.exercise.key]))
          }
        />
      ))}

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setHidden(() => [])}
          className="w-full py-1.5 mb-3 rounded-lg border border-dashed border-[var(--color-border)] text-xs text-[var(--color-muted)] hover:text-[var(--color-fg)]"
        >
          {hiddenCount} removed — bring back
        </button>
      )}
    </>
  );
}
