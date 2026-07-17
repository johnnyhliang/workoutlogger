'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Exercise } from '@/lib/program';
import { loadPreset, clearDayPlan, setDayPlanExercises } from '@/app/actions';
import { useEscapeKey } from '@/lib/hooks';

// New off-program exercises share the `custom_` key space used everywhere else,
// so the same exercise added from any screen keeps one history.
function slugify(name: string): string {
  return 'custom_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

type PlanInfo = {
  label: string;
  exercises: Exercise[];
  sourceTemplateId: number | null;
} | null;

export function PresetBar({
  date,
  plan,
  templates,
  hasProgramDay,
  suggestions = [],
}: {
  date: string;
  plan: PlanInfo;
  templates: { id: number; name: string }[];
  hasProgramDay: boolean;
  /** Known exercises offered as autocomplete when adding to the day. */
  suggestions?: { key: string; name: string }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [addName, setAddName] = useState('');

  useEscapeKey(editing, () => setEditing(false));

  function clearOverride() {
    try {
      localStorage.removeItem(`override_${date}`);
    } catch {}
  }

  function pickPreset(id: string) {
    if (!id) return;
    clearOverride(); // a loaded preset supersedes any saved program override
    startTransition(async () => {
      await loadPreset(date, Number(id));
      router.refresh();
    });
  }

  function reset() {
    startTransition(async () => {
      await clearDayPlan(date);
      router.refresh();
    });
  }

  function removeExercise(key: string) {
    if (!plan) return;
    const next = plan.exercises.filter((e) => e.key !== key);
    startTransition(async () => {
      await setDayPlanExercises(date, next);
      router.refresh();
    });
  }

  function addExercise() {
    const name = addName.trim();
    if (!name || !plan) return;
    // Match a known exercise ignoring case so it keeps its existing key (and
    // therefore its history); otherwise mint a new custom key.
    const known = suggestions.find((s) => s.name.toLowerCase() === name.toLowerCase());
    const key = known?.key ?? slugify(name);
    if (plan.exercises.some((e) => e.key === key)) {
      setAddName('');
      return;
    }
    const next: Exercise[] = [...plan.exercises, { key, name: known?.name ?? name, sets: 3, reps: '8–12' }];
    startTransition(async () => {
      await setDayPlanExercises(date, next);
      setAddName('');
      router.refresh();
    });
  }

  return (
    <div className="rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] p-3 mb-3">
      {plan ? (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wide text-[var(--color-muted)]">Preset loaded</p>
            <p className="font-semibold truncate">{plan.label}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              disabled={pending}
              className="text-xs px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-[var(--color-border)] text-[var(--color-muted)]"
            >
              {editing ? 'Done' : 'Edit'}
            </button>
            <button
              type="button"
              onClick={reset}
              disabled={pending}
              className="text-xs px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-[var(--color-border)] text-[var(--color-muted)]"
            >
              {hasProgramDay ? 'Reset to program' : 'Clear'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-[var(--color-muted)]">Load a preset workout</span>
          <div className="flex items-center gap-2">
            <select
              value=""
              onChange={(e) => pickPreset(e.target.value)}
              disabled={pending}
              className="bg-neutral-900 border border-[var(--color-border)] rounded-md px-2 py-1 text-sm max-w-[9rem]"
            >
              <option value="">— preset —</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <a
              href="/templates"
              className="text-xs px-2 py-1.5 rounded-lg bg-neutral-900 border border-[var(--color-border)] text-[var(--color-muted)]"
            >
              Manage
            </a>
          </div>
        </div>
      )}

      {plan && editing && (
        <div className="mt-3 border-t border-[var(--color-border)] pt-3">
          <p className="text-[11px] uppercase tracking-wide text-[var(--color-muted)] mb-2">
            Today only — the &ldquo;{plan.label}&rdquo; preset stays unchanged
          </p>
          <ul className="flex flex-col gap-1.5 mb-2">
            {plan.exercises.map((ex) => (
              <li key={ex.key} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{ex.name}</span>
                <button
                  type="button"
                  onClick={() => removeExercise(ex.key)}
                  disabled={pending}
                  aria-label={`Remove ${ex.name}`}
                  className="text-[var(--color-muted)] hover:text-[var(--color-bad)] px-2"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <input
              type="text"
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addExercise(); }}
              placeholder="Add exercise for today…"
              list="preset-add-suggestions"
              className="flex-1 h-9 px-3 rounded-lg bg-neutral-900 border border-[var(--color-border)] text-sm outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <datalist id="preset-add-suggestions">
              {suggestions.map((s) => <option key={s.key} value={s.name} />)}
            </datalist>
            <button
              type="button"
              onClick={addExercise}
              disabled={pending || !addName.trim()}
              className="px-3 rounded-lg bg-emerald-500 text-black text-sm font-semibold disabled:opacity-30"
            >
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
