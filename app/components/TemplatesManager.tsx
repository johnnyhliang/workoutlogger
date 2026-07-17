'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Exercise } from '@/lib/program';
import type { TemplateSummary } from '@/db/queries';
import { saveTemplate, deleteTemplate } from '@/app/actions';
import { useEscapeKey } from '@/lib/hooks';

// New off-program exercises share the `custom_` key space used everywhere else,
// so the same exercise added from any screen keeps one history.
function slugify(name: string): string {
  return 'custom_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

type DraftRow = { name: string; sets: string; reps: string; notes: string };

function blankRow(): DraftRow {
  return { name: '', sets: '3', reps: '8', notes: '' };
}

function toRows(exercises: Exercise[]): DraftRow[] {
  return exercises.map((e) => ({
    name: e.name,
    sets: String(e.sets),
    reps: e.reps,
    notes: e.notes ?? '',
  }));
}

function toExercises(rows: DraftRow[], known: { key: string; name: string }[] = []): Exercise[] {
  const seen = new Set<string>();
  const out: Exercise[] = [];
  for (const r of rows) {
    const name = r.name.trim();
    if (!name) continue;
    // Reuse a known exercise's key on a case-insensitive name match so the
    // template points at the same history; otherwise mint a custom key.
    const match = known.find((k) => k.name.toLowerCase() === name.toLowerCase());
    let key = match?.key ?? (slugify(name) || 'custom_exercise');
    let n = 2;
    const base = key;
    while (seen.has(key)) key = `${base}_${n++}`;
    seen.add(key);
    out.push({
      key,
      name: match?.name ?? name,
      sets: Math.max(1, Number(r.sets) || 1),
      reps: r.reps.trim() || '8',
      ...(r.notes.trim() ? { notes: r.notes.trim() } : {}),
    });
  }
  return out;
}

export function TemplatesManager({
  initial,
  suggestions = [],
}: {
  initial: TemplateSummary[];
  /** Known exercises offered as autocomplete on each exercise row. */
  suggestions?: { key: string; name: string }[];
}) {
  const router = useRouter();
  const [templates, setTemplates] = useState<TemplateSummary[]>(initial);
  const [editingId, setEditingId] = useState<number | 'new' | null>(null);
  const [name, setName] = useState('');
  const [rows, setRows] = useState<DraftRow[]>([blankRow()]);
  const [pending, startTransition] = useTransition();

  useEscapeKey(editingId !== null, () => setEditingId(null));

  function openNew() {
    setEditingId('new');
    setName('');
    setRows([blankRow()]);
  }

  function openEdit(t: TemplateSummary) {
    setEditingId(t.id);
    setName(t.name);
    setRows(t.exercises.length ? toRows(t.exercises) : [blankRow()]);
  }

  function updateRow(idx: number, field: keyof DraftRow, val: string) {
    setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
  }
  function addRow() {
    setRows((rs) => [...rs, blankRow()]);
  }
  function removeRow(idx: number) {
    setRows((rs) => (rs.length === 1 ? rs : rs.filter((_, i) => i !== idx)));
  }
  function moveRow(idx: number, dir: -1 | 1) {
    setRows((rs) => {
      const j = idx + dir;
      if (j < 0 || j >= rs.length) return rs;
      const next = [...rs];
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });
  }

  function save() {
    const trimmed = name.trim();
    const exercises = toExercises(rows, suggestions);
    if (!trimmed || exercises.length === 0) return;
    const id = editingId === 'new' ? undefined : (editingId as number);
    startTransition(async () => {
      const savedId = await saveTemplate({ id, name: trimmed, exercises });
      setTemplates((ts) => {
        const summary: TemplateSummary = { id: savedId, name: trimmed, exercises, updatedAt: Date.now() };
        const exists = ts.some((t) => t.id === savedId);
        return exists ? ts.map((t) => (t.id === savedId ? summary : t)) : [...ts, summary];
      });
      setEditingId(null);
      router.refresh();
    });
  }

  function remove(id: number, tName: string) {
    if (!confirm(`Delete preset "${tName}"? This won't touch any logged workouts.`)) return;
    startTransition(async () => {
      await deleteTemplate(id);
      setTemplates((ts) => ts.filter((t) => t.id !== id));
      if (editingId === id) setEditingId(null);
      router.refresh();
    });
  }

  return (
    <>
      <datalist id="template-ex-suggestions">
        {suggestions.map((s) => <option key={s.key} value={s.name} />)}
      </datalist>

      {editingId === null && (
        <button
          type="button"
          onClick={openNew}
          className="w-full py-2.5 mb-4 rounded-xl bg-emerald-500 text-black font-semibold text-sm"
        >
          + New preset
        </button>
      )}

      {editingId !== null && (
        <div className="rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] p-4 mb-4 flex flex-col gap-3">
          <input
            type="text"
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            placeholder="Preset name (e.g. Push A, Leg Power)"
            className="w-full bg-neutral-900 rounded-lg px-3 py-2 font-semibold outline-none focus:ring-1 focus:ring-emerald-500"
          />

          <div className="flex flex-col gap-2">
            {rows.map((r, idx) => (
              <div key={idx} className="rounded-xl bg-neutral-950 border border-[var(--color-border)] p-2.5 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-5 text-xs text-[var(--color-muted)] tabular-nums">{idx + 1}.</span>
                  <input
                    type="text"
                    value={r.name}
                    onChange={(e) => updateRow(idx, 'name', e.target.value)}
                    placeholder="Exercise name"
                    list="template-ex-suggestions"
                    className="flex-1 bg-neutral-900 rounded-md px-2.5 py-1.5 text-sm outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                  <div className="flex flex-col">
                    <button type="button" onClick={() => moveRow(idx, -1)} disabled={idx === 0} className="text-[var(--color-muted)] disabled:opacity-20 leading-none text-xs" aria-label="Move up">▲</button>
                    <button type="button" onClick={() => moveRow(idx, 1)} disabled={idx === rows.length - 1} className="text-[var(--color-muted)] disabled:opacity-20 leading-none text-xs" aria-label="Move down">▼</button>
                  </div>
                  <button type="button" onClick={() => removeRow(idx)} aria-label="Remove" className="text-[var(--color-muted)] hover:text-[var(--color-bad)] px-1">×</button>
                </div>
                <div className="flex items-center gap-2 pl-7">
                  <label className="text-xs text-[var(--color-muted)]">Sets</label>
                  <input
                    type="number" inputMode="numeric" min={1} value={r.sets}
                    onChange={(e) => updateRow(idx, 'sets', e.target.value)}
                    className="w-14 bg-neutral-900 rounded-md px-2 py-1 text-sm text-center tabular-nums outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                  <label className="text-xs text-[var(--color-muted)]">Reps</label>
                  <input
                    type="text" value={r.reps}
                    onChange={(e) => updateRow(idx, 'reps', e.target.value)}
                    placeholder="8 / 8-12 / max"
                    className="w-24 bg-neutral-900 rounded-md px-2 py-1 text-sm outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <input
                  type="text" value={r.notes}
                  onChange={(e) => updateRow(idx, 'notes', e.target.value)}
                  placeholder="Notes / cues (optional)"
                  className="ml-7 bg-neutral-900 rounded-md px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addRow}
            className="w-full text-xs text-[var(--color-muted)] py-1.5 rounded-lg border border-dashed border-[var(--color-border)]"
          >
            + add exercise
          </button>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingId(null)} className="px-3 py-1.5 text-sm text-[var(--color-muted)]">Cancel</button>
            <button
              type="button"
              onClick={save}
              disabled={pending || !name.trim() || toExercises(rows, suggestions).length === 0}
              className="px-4 py-1.5 rounded-lg bg-emerald-500 text-black text-sm font-semibold disabled:opacity-30"
            >
              Save preset
            </button>
          </div>
        </div>
      )}

      {templates.length === 0 && editingId === null ? (
        <p className="text-sm text-[var(--color-muted)] italic">No presets yet. Tap &ldquo;+ New preset&rdquo; to build one.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {templates.map((t) => (
            <li key={t.id} className="rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{t.name}</p>
                  <p className="text-xs text-[var(--color-muted)] truncate">
                    {t.exercises.length} exercise{t.exercises.length === 1 ? '' : 's'} · {t.exercises.map((e) => e.name).join(', ')}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button type="button" onClick={() => openEdit(t)} className="text-[var(--color-muted)] hover:text-[var(--color-fg)] text-sm" aria-label="Edit">✎</button>
                  <button type="button" onClick={() => remove(t.id, t.name)} disabled={pending} className="text-[var(--color-muted)] hover:text-[var(--color-bad)] text-sm" aria-label="Delete">×</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
