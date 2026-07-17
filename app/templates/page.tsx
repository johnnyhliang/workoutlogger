import { TemplatesManager } from '../components/TemplatesManager';
import { getWorkoutTemplates, getRecentExerciseKeys, getCustomExercises } from '@/db/queries';
import { program } from '@/lib/program';

export const dynamic = 'force-dynamic';

function prettifyKey(key: string): string {
  return key.replace(/^custom_/, '').split('_').map((p) => (p ? p[0].toUpperCase() + p.slice(1) : p)).join(' ');
}

export default async function TemplatesPage() {
  const [templates, recentKeys, savedCustoms] = await Promise.all([
    getWorkoutTemplates(),
    getRecentExerciseKeys(),
    getCustomExercises(),
  ]);

  // Autocomplete pool: program lifts + saved/recent off-program exercises.
  // Carries keys so a name match reuses the existing exercise's history.
  const programKeys = new Set(
    Object.values(program.workouts).flatMap((w) => w.exercises.flatMap((e) => [e.key, ...(e.swaps ?? [])])),
  );
  const savedName = new Map(savedCustoms.map((e) => [e.key, e.name]));
  const suggestions: { key: string; name: string }[] = [];
  const seenName = new Set<string>();
  for (const o of [
    ...Object.values(program.workouts).flatMap((w) => w.exercises.map((e) => ({ key: e.key, name: e.name }))),
    ...recentKeys.filter((k) => !programKeys.has(k)).map((k) => ({ key: k, name: savedName.get(k) ?? prettifyKey(k) })),
    ...savedCustoms.map((e) => ({ key: e.key, name: e.name })),
  ]) {
    const lower = o.name.toLowerCase();
    if (seenName.has(lower)) continue;
    seenName.add(lower);
    suggestions.push(o);
  }

  return (
    <main className="px-4 pt-6">
      <header className="mb-4 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Presets</h1>
          <p className="text-xs text-[var(--color-muted)] mt-1">
            Reusable workouts. Load any one onto a day from the home screen — editing a day never changes the saved preset.
          </p>
        </div>
        <a
          href="/"
          className="px-2.5 py-1 rounded-lg bg-neutral-900 text-xs text-[var(--color-muted)] hover:text-[var(--color-fg)] border border-[var(--color-border)]"
        >
          Today
        </a>
      </header>
      <TemplatesManager initial={templates} suggestions={suggestions} />
    </main>
  );
}
