'use client';

import { useState, useTransition } from 'react';
import { ExerciseCard } from './ExerciseCard';
import type { WorkoutSet } from '@/db/schema';
import type { Exercise } from '@/lib/program';
import { usePersistedKeys } from '@/lib/hooks';
import { saveCustomExercise } from '@/app/actions';

function toExercise(key: string, name: string): Exercise {
  return { key, name, sets: 3, reps: '8–12' };
}

function slugify(name: string) {
  return 'custom_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function prettify(key: string) {
  return key.replace(/^custom_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function CustomExerciseSection({
  date,
  options,
  existingSets,
}: {
  date: string;
  /** Recently-used + saved off-program exercises for one-tap re-add. */
  options: { key: string; name: string }[];
  existingSets: WorkoutSet[];
}) {
  const existingKeys = [...new Set(existingSets.map((s) => s.exerciseKey))];
  const [activeKeys, setActiveKeys] = usePersistedKeys(`lt_extra_${date}`, existingKeys);
  const [showPicker, setShowPicker] = useState(false);
  const [customName, setCustomName] = useState('');
  const [, startTransition] = useTransition();

  const setsByKey = new Map<string, WorkoutSet[]>();
  for (const s of existingSets) {
    const arr = setsByKey.get(s.exerciseKey) ?? [];
    arr.push(s);
    setsByKey.set(s.exerciseKey, arr);
  }

  const nameByKey = new Map(options.map((o) => [o.key, o.name]));
  const nameForKey = (key: string) => nameByKey.get(key) ?? prettify(key);
  const available = options.filter((o) => !activeKeys.includes(o.key));

  function addExisting(key: string) {
    setActiveKeys((ks) => (ks.includes(key) ? ks : [...ks, key]));
    setCustomName('');
  }

  function addNew() {
    const name = customName.trim();
    if (!name) return;
    // Reuse an existing option if the name matches, else mint + remember it.
    const match = options.find((o) => o.name.toLowerCase() === name.toLowerCase());
    const key = match?.key ?? slugify(name);
    if (!match) {
      startTransition(() => saveCustomExercise({ key, name }));
    }
    addExisting(key);
  }

  const hasContent = activeKeys.length > 0 || showPicker;

  return (
    <div className={hasContent ? 'mt-2' : 'mt-2 mb-3'}>
      {activeKeys.map((key) => (
        <ExerciseCard
          key={key}
          exercise={toExercise(key, nameForKey(key))}
          date={date}
          dayKey="custom"
          existingSets={setsByKey.get(key) ?? []}
          lastSession={null}
          autoLoadStats
          onDismiss={() => setActiveKeys((ks) => ks.filter((k) => k !== key))}
        />
      ))}

      {showPicker ? (
        <div className="rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] p-4 mb-3">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold">Add off-program exercise</p>
            <button type="button" onClick={() => setShowPicker(false)} className="text-xs text-[var(--color-muted)]">Done</button>
          </div>

          {available.length > 0 && (
            <>
              <p className="text-[11px] uppercase tracking-wide text-[var(--color-muted)] mb-1.5">Recent</p>
              <div className="flex flex-wrap gap-2 mb-3">
                {available.slice(0, 20).map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    onClick={() => addExisting(o.key)}
                    className="px-3 py-1.5 rounded-full bg-neutral-900 border border-[var(--color-border)] text-sm active:bg-neutral-800"
                  >
                    + {o.name}
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="New exercise name…"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addNew(); if (e.key === 'Escape') setShowPicker(false); }}
              list="custom-ex-suggestions"
              autoFocus
              className="flex-1 h-9 px-3 rounded-lg bg-neutral-900 border border-[var(--color-border)] text-sm outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <datalist id="custom-ex-suggestions">
              {options.map((o) => <option key={o.key} value={o.name} />)}
            </datalist>
            <button
              type="button"
              onClick={addNew}
              disabled={!customName.trim()}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 text-black text-sm font-semibold disabled:opacity-30"
            >
              Add
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowPicker(true)}
          className="w-full py-2 mb-3 rounded-xl border border-dashed border-[var(--color-border)] text-xs text-[var(--color-muted)]"
        >
          + add off-program exercise
        </button>
      )}
    </div>
  );
}
