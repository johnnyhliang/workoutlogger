import { DateRedirect } from './components/DateRedirect';
import { OverrideRestore } from './components/OverrideRestore';
import { LogoutButton } from './components/LogoutButton';
import { WorkoutExercises, type ExerciseItem } from './components/WorkoutExercises';
import { CustomExerciseSection } from './components/CustomExerciseSection';
import { SleepToggle } from './components/SleepToggle';
import { MobilityChecklist } from './components/MobilityChecklist';
import { DayOverride } from './components/DayOverride';
import { PresetBar } from './components/PresetBar';
import { CopyPreviousDay } from './components/CopyPreviousDay';
import { PickupQuickToggle } from './components/PickupQuickToggle';
import { DayNotes } from './components/DayNotes';
import { program, type DayKey, type Exercise } from '@/lib/program';
import { suggestDayKey, dayLabel } from '@/lib/day-logic';
import {
  getLastFridayType,
  getWorkoutsForDate,
  getAllSetsForDate,
  getLastSessionForExercise,
  getDayNote,
  getCustomExercises,
  getMobilityExercises,
  getActivityStreak,
  getAllTimeBestForExercise,
  getBestVolumeForExercise,
  getRecentExerciseKeys,
  getRecentWorkoutDays,
  getDayPlan,
  getWorkoutTemplates,
} from '@/db/queries';
import type { WorkoutSet } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { pickupLog } from '@/db/schema';

export const dynamic = 'force-dynamic';

const VALID_DAY_KEYS: DayKey[] = ['lower_heavy', 'upper_full', 'lower_power', 'upper_pull'];

function prettifyKey(key: string): string {
  return key
    .replace(/^custom_/, '')
    .split('_')
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : p))
    .join(' ');
}

export default async function Today({
  searchParams,
}: {
  searchParams: Promise<{ d?: string; w?: string; override?: string }>;
}) {
  const params = await searchParams;
  const date = params.d;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return <DateRedirect />;

  const weekday = (params.w ?? '').toLowerCase();
  const override = params.override && (VALID_DAY_KEYS as string[]).includes(params.override)
    ? (params.override as DayKey)
    : null;

  const [lastFridayType, todayPickups, dayNote, customExercises, mobilityExercises, streak, plan, templates, dateWorkouts, allSets, recentKeys, recentDays] =
    await Promise.all([
      getLastFridayType(),
      db.select().from(pickupLog).where(eq(pickupLog.date, date)),
      getDayNote(date),
      getCustomExercises(),
      getMobilityExercises(),
      getActivityStreak(),
      getDayPlan(date),
      getWorkoutTemplates(),
      getWorkoutsForDate(date),
      getAllSetsForDate(date),
      getRecentExerciseKeys(),
      getRecentWorkoutDays(date),
    ]);
  const templateOpts = templates.map((t) => ({ id: t.id, name: t.name }));

  // Label each recent day for the "copy a previous day" picker.
  const recentDayOpts = recentDays.map((d) => {
    const keys = d.dayKeys.split(',').filter(Boolean);
    const programKey = keys.find((k) => (VALID_DAY_KEYS as string[]).includes(k)) as DayKey | undefined;
    return {
      date: d.date,
      setCount: d.setCount,
      label: programKey ? dayLabel(programKey) : 'Off-program',
    };
  });

  // Off-program exercise options for quick re-add: saved custom library +
  // recently-used non-program keys, most-recent first, de-duplicated.
  const allProgramKeys = new Set(
    Object.values(program.workouts).flatMap((w) => w.exercises.flatMap((e) => [e.key, ...(e.swaps ?? [])])),
  );
  const savedNameByKey = new Map(customExercises.map((e) => [e.key, e.name]));
  const customOptions: { key: string; name: string }[] = [];
  const seenOpt = new Set<string>();
  for (const k of recentKeys) {
    if (allProgramKeys.has(k) || seenOpt.has(k)) continue;
    seenOpt.add(k);
    customOptions.push({ key: k, name: savedNameByKey.get(k) ?? prettifyKey(k) });
  }
  for (const e of customExercises) {
    if (seenOpt.has(e.key)) continue;
    seenOpt.add(e.key);
    customOptions.push({ key: e.key, name: e.name });
  }

  // Day precedence: explicit override → the program day actually logged on this
  // date (so past days show what was really done) → calendar auto-detect.
  const loggedProgramDayKey =
    (dateWorkouts.find((w) => (VALID_DAY_KEYS as string[]).includes(w.dayKey))?.dayKey ?? null) as DayKey | null;
  const dayKey: DayKey | null = override ?? loggedProgramDayKey ?? suggestDayKey(weekday, lastFridayType);

  // A loaded preset supersedes the program day. Only show the bare rest-day view
  // when there is genuinely nothing on this date.
  if (!dayKey && !plan && allSets.length === 0) {
    return (
      <main className="px-4 pt-6">
        <OverrideRestore />
        <Header date={date} weekday={weekday} dayKey={null} streak={streak} />
        <p className="text-[var(--color-muted)] text-sm mb-4">
          Rest day — pickup or recovery. Load a preset or pick a workout below if you want to lift anyway.
        </p>
        <PresetBar date={date} plan={null} templates={templateOpts} hasProgramDay={false} />
        <CopyPreviousDay date={date} days={recentDayOpts} hasSetsToday={false} />
        <div className="rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] p-4 mb-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">Override:</span>
            <DayOverride current={null} />
          </div>
        </div>
        <PickupQuickToggle date={date} today={todayPickups} />
        <DayNotes date={date} initial={dayNote} />
      </main>
    );
  }

  const setsByEx = new Map<string, WorkoutSet[]>();
  for (const s of allSets) {
    const arr = setsByEx.get(s.exerciseKey) ?? [];
    arr.push(s);
    setsByEx.set(s.exerciseKey, arr);
  }

  // Effective workout: a loaded preset (day plan) overrides the program day.
  // A date with logged sets but no program day (e.g. an old custom-only day)
  // still renders so its sets can be edited.
  const effectiveDayKey: DayKey | 'custom' = plan ? (plan.dayKey as DayKey | 'custom') : (dayKey ?? 'custom');
  const heading = plan ? plan.label : (dayKey ? dayLabel(dayKey) : 'Logged workout');
  const exercises: Exercise[] = plan
    ? plan.exercises
    : dayKey
      ? program.workouts[dayKey].exercises
      : [];
  const primaryWorkout =
    dateWorkouts.find((w) => w.dayKey === effectiveDayKey) ?? dateWorkouts[0] ?? null;

  // Logged-today summary so the user always knows their state at a glance.
  const workingSets = allSets.filter((s) => s.isWarmup === 0);
  const loggedExerciseCount = new Set(workingSets.map((s) => s.exerciseKey)).size;
  const programKeys = new Set(exercises.flatMap((e) => [e.key, ...(e.swaps ?? [])]));
  const extraSets = allSets.filter((s) => !programKeys.has(s.exerciseKey));

  // Beat-last-week + PRs: resolve the active key per exercise (default, or the
  // swap the user already logged), then fetch last session + best set + best vol.
  const activeKeys = exercises.map((ex) => {
    const setsForDefault = setsByEx.get(ex.key);
    if (setsForDefault && setsForDefault.length > 0) return ex.key;
    for (const [k, v] of setsByEx) {
      if (v[0]?.isSwap === 1 && (ex.swaps ?? []).includes(k)) return k;
    }
    return ex.key;
  });
  const [lastSessions, allTimeBests, bestVolumes] = await Promise.all([
    Promise.all(activeKeys.map((k) => getLastSessionForExercise(k, date))),
    Promise.all(activeKeys.map((k) => getAllTimeBestForExercise(k, date))),
    Promise.all(activeKeys.map((k) => getBestVolumeForExercise(k, date))),
  ]);

  const exerciseItems: ExerciseItem[] = exercises.map((ex, i) => ({
    exercise: ex,
    // Sets for the active key (default, or a swap the user already logged)
    existingSets: (() => {
      const def = setsByEx.get(ex.key) ?? [];
      if (def.length > 0) return def;
      for (const [k, v] of setsByEx) {
        if (v[0]?.isSwap === 1 && (ex.swaps ?? []).includes(k)) return v;
      }
      return [];
    })(),
    lastSession: lastSessions[i],
    allTimeBest: allTimeBests[i],
    bestVolume: bestVolumes[i],
  }));

  // Autocomplete pool for anywhere an exercise name is typed. Carries keys so a
  // name match reuses the existing exercise (and its history) instead of
  // minting a duplicate. Deduped by lower-cased name.
  const exerciseSuggestions: { key: string; name: string }[] = [];
  const seenName = new Set<string>();
  for (const o of [
    ...Object.values(program.workouts).flatMap((w) => w.exercises.map((e) => ({ key: e.key, name: e.name }))),
    ...customOptions,
  ]) {
    const lower = o.name.toLowerCase();
    if (seenName.has(lower)) continue;
    seenName.add(lower);
    exerciseSuggestions.push(o);
  }

  return (
    <main className="px-4 pt-6">
      <OverrideRestore />
      <Header date={date} weekday={weekday} dayKey={dayKey} title={heading} streak={streak} />

      <div
        className={`mb-3 rounded-xl px-3 py-2 text-xs border ${
          workingSets.length > 0
            ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
            : 'bg-neutral-900 border-[var(--color-border)] text-[var(--color-muted)]'
        }`}
      >
        {workingSets.length > 0
          ? `Logged today: ${workingSets.length} set${workingSets.length === 1 ? '' : 's'} across ${loggedExerciseCount} exercise${loggedExerciseCount === 1 ? '' : 's'}.`
          : 'Nothing logged yet today — tap Log on a set to start.'}
      </div>

      <PresetBar
        date={date}
        plan={plan ? { label: plan.label, exercises: plan.exercises, sourceTemplateId: plan.sourceTemplateId } : null}
        templates={templateOpts}
        hasProgramDay={!!dayKey}
        suggestions={exerciseSuggestions}
      />

      {!plan && (
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs text-[var(--color-muted)]">Override day</span>
          <DayOverride current={dayKey} />
        </div>
      )}

      <CopyPreviousDay date={date} days={recentDayOpts} hasSetsToday={workingSets.length > 0} />

      <WorkoutExercises date={date} dayKey={effectiveDayKey} items={exerciseItems} />

      <CustomExerciseSection date={date} options={customOptions} existingSets={extraSets} />

      <SleepToggle date={date} dayKey={effectiveDayKey} initial={primaryWorkout?.sleptOk} />
      <PickupQuickToggle date={date} today={todayPickups} />
      <DayNotes date={date} initial={dayNote} />
      <MobilityChecklist date={date} exercises={mobilityExercises} />
    </main>
  );
}

function Header({
  date,
  weekday,
  dayKey,
  title,
  streak,
}: {
  date: string;
  weekday: string;
  dayKey: DayKey | null;
  title?: string;
  streak: number;
}) {
  const cap = weekday ? weekday[0].toUpperCase() + weekday.slice(1) : '';
  const WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const shift = (days: number) => {
    const d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() + days);
    const iso = d.toISOString().slice(0, 10);
    return `/?d=${iso}&w=${WD[d.getDay()]}`;
  };
  return (
    <header className="mb-4 flex items-start justify-between">
      <div>
        <div className="flex items-center gap-1.5 text-xs text-[var(--color-muted)] tabular-nums">
          <a href={shift(-1)} aria-label="Previous day" className="px-1.5 py-0.5 -ml-1.5 rounded hover:bg-neutral-900 hover:text-[var(--color-fg)]">‹</a>
          <span>{cap} · {date}</span>
          <a href={shift(1)} aria-label="Next day" className="px-1.5 py-0.5 rounded hover:bg-neutral-900 hover:text-[var(--color-fg)]">›</a>
          <a href="/" className="ml-1 px-1.5 py-0.5 rounded hover:bg-neutral-900 hover:text-[var(--color-fg)] underline decoration-dotted">today</a>
          {streak >= 2 && <span className="ml-1 text-orange-400 font-medium">{streak}d</span>}
        </div>
        <h1 className="text-3xl font-bold tracking-tight">
          {title ?? (dayKey ? dayLabel(dayKey) : 'Rest Day')}
        </h1>
      </div>
      <nav className="flex gap-2 pt-1 shrink-0">
        <a href="/templates" className="px-2.5 py-1 rounded-lg bg-neutral-900 text-xs text-[var(--color-muted)] hover:text-[var(--color-fg)] border border-[var(--color-border)]">Presets</a>
        <a href={`/custom?d=${date}`} className="px-2.5 py-1 rounded-lg bg-neutral-900 text-xs text-[var(--color-muted)] hover:text-[var(--color-fg)] border border-[var(--color-border)]">Custom</a>
        <a href="/plates" className="px-2.5 py-1 rounded-lg bg-neutral-900 text-xs text-[var(--color-muted)] hover:text-[var(--color-fg)] border border-[var(--color-border)]">Plates</a>
        <a href="/guide" className="px-2.5 py-1 rounded-lg bg-neutral-900 text-xs text-[var(--color-muted)] hover:text-[var(--color-fg)] border border-[var(--color-border)]">Guide</a>
        <LogoutButton />
      </nav>
    </header>
  );
}
