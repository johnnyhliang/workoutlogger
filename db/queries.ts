import { db } from './client';

export type MobilityExercise = { key: string; name: string; reps: string; description: string | null };

const DEFAULT_MOBILITY: MobilityExercise[] = [
  { key: 'band_pull_aparts', name: 'Band Pull-aparts', reps: '50', description: null },
  { key: 'external_rotations', name: 'External Rotations', reps: '20 each side', description: null },
  { key: 'shoulder_dislocates', name: 'Shoulder Dislocates', reps: '10', description: null },
  { key: 'sleeper_stretch', name: 'Sleeper Stretch', reps: '1 min each side', description: null },
  { key: 'deep_squat_hold', name: 'Deep Squat Hold', reps: '60 sec', description: null },
];
import {
  workouts,
  sets,
  meals,
  bodyLog,
  vertLog,
  pickupLog,
  dayNotes,
  customExercises,
  mobilityConfig,
  mealsConfig,
  workoutTemplates,
  dayPlan,
} from './schema';
import { and, desc, eq, lt, sql, inArray } from 'drizzle-orm';
import type { DayKey, Exercise } from '@/lib/program';

export async function getLastFridayType(): Promise<DayKey | null> {
  const rows = await db
    .select({ dayKey: workouts.dayKey })
    .from(workouts)
    .where(inArray(workouts.dayKey, ['lower_power', 'upper_pull']))
    .orderBy(desc(workouts.date), desc(workouts.id))
    .limit(1);
  return (rows[0]?.dayKey as DayKey | undefined) ?? null;
}

export async function getWorkoutForDay(date: string) {
  const rows = await db
    .select()
    .from(workouts)
    .where(eq(workouts.date, date))
    .orderBy(desc(workouts.id))
    .limit(1);
  return rows[0] ?? null;
}

export async function getSetsForWorkout(workoutId: number) {
  return db
    .select()
    .from(sets)
    .where(eq(sets.workoutId, workoutId))
    .orderBy(sets.exerciseKey, sets.setNumber, sets.id);
}

/** All workout rows logged on a given date (a date can hold e.g. a program
 *  workout plus a custom one). */
export async function getWorkoutsForDate(date: string) {
  return db.select().from(workouts).where(eq(workouts.date, date)).orderBy(desc(workouts.id));
}

/** Recent dates that have at least one working set logged, most-recent first.
 *  Used to offer "copy a previous day" onto today. */
export async function getRecentWorkoutDays(
  excludeDate: string,
  limit = 20,
): Promise<{ date: string; setCount: number; dayKeys: string }[]> {
  const res = await db.run(sql`
    SELECT w.date AS date,
           COUNT(CASE WHEN s.is_warmup = 0 THEN s.id END) AS setCount,
           GROUP_CONCAT(DISTINCT w.day_key) AS dayKeys
    FROM workouts w
    LEFT JOIN sets s ON s.workout_id = w.id
    WHERE w.date != ${excludeDate}
    GROUP BY w.date
    HAVING setCount > 0
    ORDER BY w.date DESC
    LIMIT ${limit}
  `);
  return (res.rows as unknown as { date: string; setCount: number; dayKeys: string }[]).map((r) => ({
    date: r.date,
    setCount: Number(r.setCount),
    dayKeys: r.dayKeys ?? '',
  }));
}

/** Every set logged on a date, across all of that date's workout rows, so
 *  nothing is hidden when editing a past day. */
export async function getAllSetsForDate(date: string) {
  return db
    .select({
      id: sets.id,
      workoutId: sets.workoutId,
      exerciseKey: sets.exerciseKey,
      setNumber: sets.setNumber,
      weight: sets.weight,
      reps: sets.reps,
      rpe: sets.rpe,
      isSwap: sets.isSwap,
      isWarmup: sets.isWarmup,
      createdAt: sets.createdAt,
    })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .where(eq(workouts.date, date))
    .orderBy(sets.exerciseKey, sets.setNumber, sets.id);
}

/**
 * For a given exercise_key, return the sets from the most recent prior session
 * (any date strictly before `beforeDate`). Used by the "beat last week" badge.
 */
export async function getLastSessionForExercise(
  exerciseKey: string,
  beforeDate: string,
) {
  const last = await db
    .select({ workoutId: sets.workoutId, date: workouts.date })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .where(
      and(
        eq(sets.exerciseKey, exerciseKey),
        eq(sets.isWarmup, 0),
        sql`${workouts.date} < ${beforeDate}`,
      ),
    )
    .orderBy(desc(workouts.date), desc(sets.id))
    .limit(1);
  if (!last[0]) return null;
  const rows = await db
    .select()
    .from(sets)
    .where(
      and(
        eq(sets.workoutId, last[0].workoutId),
        eq(sets.exerciseKey, exerciseKey),
        eq(sets.isWarmup, 0),
      ),
    )
    .orderBy(sets.setNumber, sets.id);
  return { date: last[0].date, sets: rows };
}

export async function getProteinForDay(date: string) {
  const entries = await db
    .select()
    .from(meals)
    .where(eq(meals.date, date))
    .orderBy(desc(meals.id));
  const total = entries.reduce((s, e) => s + e.proteinG, 0);
  return { total, entries };
}

export async function getProteinForRange(startDate: string, endDate: string) {
  const rows = await db
    .select({
      date: meals.date,
      total: sql<number>`SUM(${meals.proteinG})`,
    })
    .from(meals)
    .where(and(sql`${meals.date} >= ${startDate}`, sql`${meals.date} <= ${endDate}`))
    .groupBy(meals.date)
    .orderBy(meals.date);
  return rows;
}

export async function getBodyLog(limit = 50) {
  return db.select().from(bodyLog).orderBy(desc(bodyLog.date), desc(bodyLog.id)).limit(limit);
}

export async function getVertLog(limit = 50) {
  return db.select().from(vertLog).orderBy(desc(vertLog.date), desc(vertLog.id)).limit(limit);
}

export async function getPickupLog(limit = 50) {
  return db
    .select()
    .from(pickupLog)
    .orderBy(desc(pickupLog.date), desc(pickupLog.id))
    .limit(limit);
}

export async function getDayNote(date: string): Promise<string | null> {
  const rows = await db.select().from(dayNotes).where(eq(dayNotes.date, date)).limit(1);
  return rows[0]?.note ?? null;
}

export async function getCustomExercises() {
  return db.select().from(customExercises).orderBy(customExercises.name);
}

export async function getMobilityExercises(): Promise<MobilityExercise[]> {
  const rows = await db.select().from(mobilityConfig).limit(1);
  if (!rows[0]) return DEFAULT_MOBILITY;
  try {
    return JSON.parse(rows[0].exercises) as MobilityExercise[];
  } catch {
    return DEFAULT_MOBILITY;
  }
}

export type ProteinPreset = { label: string; protein: number; source: string };

const DEFAULT_PRESETS: ProteinPreset[] = [
  { label: '3 eggs', protein: 21, source: 'eggs' },
  { label: '4 eggs', protein: 28, source: 'eggs' },
  { label: 'Chicken (palm)', protein: 35, source: 'chicken' },
  { label: 'Beef (palm)', protein: 35, source: 'beef' },
  { label: 'Fish (palm)', protein: 30, source: 'fish' },
  { label: 'Greek yogurt cup', protein: 20, source: 'yogurt' },
  { label: 'Cottage cheese cup', protein: 25, source: 'yogurt' },
  { label: 'Whey shake', protein: 25, source: 'shake' },
  { label: 'Tuna can', protein: 30, source: 'fish' },
];

export async function getMealsConfig(): Promise<{ presets: ProteinPreset[]; goalG: number }> {
  const rows = await db.select().from(mealsConfig).limit(1);
  if (!rows[0]) return { presets: DEFAULT_PRESETS, goalG: 180 };
  try {
    return { presets: JSON.parse(rows[0].presets) as ProteinPreset[], goalG: rows[0].goalG };
  } catch {
    return { presets: DEFAULT_PRESETS, goalG: 180 };
  }
}

export async function getActivityStreak(): Promise<number> {
  const result = await db.run(sql`
    SELECT DISTINCT date FROM (
      SELECT date FROM workouts INNER JOIN sets ON sets.workout_id = workouts.id
      UNION SELECT date FROM meals
      UNION SELECT date FROM body_log
      UNION SELECT date FROM vert_log
      UNION SELECT date FROM pickup_log
    ) ORDER BY date DESC
  `);
  const dates = (result.rows as unknown as { date: string }[]).map(r => r.date);
  const today = new Date().toLocaleDateString('en-CA');
  let streak = 0;
  let cursor = new Date(today);
  for (const date of dates) {
    const cursorStr = cursor.toLocaleDateString('en-CA');
    if (date === cursorStr) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (date < cursorStr) {
      break;
    }
  }
  return streak;
}

/** Best single-session total volume (Σ weight×reps over working sets) before a
 *  date. Returns null if never done. */
export async function getBestVolumeForExercise(exerciseKey: string, beforeDate: string): Promise<number | null> {
  const rows = await db
    .select({
      workoutId: sets.workoutId,
      vol: sql<number>`COALESCE(SUM(${sets.weight} * ${sets.reps}), 0)`,
    })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .where(and(eq(sets.exerciseKey, exerciseKey), eq(sets.isWarmup, 0), lt(workouts.date, beforeDate)))
    .groupBy(sets.workoutId);
  if (!rows.length) return null;
  const best = Math.max(...rows.map((r) => r.vol ?? 0));
  return best > 0 ? best : null;
}

/** Distinct exercise keys ever logged, most-recently-used first. Used to offer
 *  quick re-add of off-program exercises. */
export async function getRecentExerciseKeys(limit = 80): Promise<string[]> {
  const rows = await db
    .selectDistinct({ key: sets.exerciseKey })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .orderBy(desc(sql`${workouts.date}`))
    .limit(limit);
  return rows.map((r) => r.key);
}

export async function getAllTimeBestForExercise(exerciseKey: string, beforeDate: string): Promise<{ weight: number | null; reps: number } | null> {
  const rows = await db
    .select({ weight: sets.weight, reps: sets.reps })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .where(and(eq(sets.exerciseKey, exerciseKey), eq(sets.isWarmup, 0), lt(workouts.date, beforeDate)))
    .orderBy(desc(sets.weight), desc(sets.reps))
    .limit(1);
  if (!rows[0]) return null;
  return { weight: rows[0].weight, reps: rows[0].reps };
}

// ── Preset templates & day plans ────────────────────────────────────────────

export type TemplateSummary = {
  id: number;
  name: string;
  exercises: Exercise[];
  updatedAt: number;
};

function parseExercises(json: string): Exercise[] {
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? (arr as Exercise[]) : [];
  } catch {
    return [];
  }
}

export async function getWorkoutTemplates(): Promise<TemplateSummary[]> {
  const rows = await db.select().from(workoutTemplates).orderBy(workoutTemplates.name);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    exercises: parseExercises(r.exercises),
    updatedAt: r.updatedAt,
  }));
}

export async function getWorkoutTemplate(id: number): Promise<TemplateSummary | null> {
  const rows = await db.select().from(workoutTemplates).where(eq(workoutTemplates.id, id)).limit(1);
  const r = rows[0];
  if (!r) return null;
  return { id: r.id, name: r.name, exercises: parseExercises(r.exercises), updatedAt: r.updatedAt };
}

export type DayPlan = {
  date: string;
  dayKey: string;
  label: string;
  exercises: Exercise[];
  sourceTemplateId: number | null;
};

export async function getDayPlan(date: string): Promise<DayPlan | null> {
  const rows = await db.select().from(dayPlan).where(eq(dayPlan.date, date)).limit(1);
  const r = rows[0];
  if (!r) return null;
  return {
    date: r.date,
    dayKey: r.dayKey,
    label: r.label,
    exercises: parseExercises(r.exercises),
    sourceTemplateId: r.sourceTemplateId,
  };
}

export async function getExerciseHistory(exerciseKey: string, limit = 20) {
  // Returns one row per workout containing the exercise: top set + total volume.
  return db
    .select({
      workoutId: sets.workoutId,
      date: workouts.date,
      topWeight: sql<number | null>`MAX(${sets.weight})`,
      maxRepsAtTop: sql<number>`MAX(${sets.reps})`,
      totalReps: sql<number>`SUM(${sets.reps})`,
      totalVolume: sql<number>`COALESCE(SUM(${sets.weight} * ${sets.reps}), 0)`,
    })
    .from(sets)
    .innerJoin(workouts, eq(sets.workoutId, workouts.id))
    .where(and(eq(sets.exerciseKey, exerciseKey), eq(sets.isWarmup, 0)))
    .groupBy(sets.workoutId, workouts.date)
    .orderBy(desc(workouts.date))
    .limit(limit);
}
