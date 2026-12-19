import { addDaysToKey } from '../lib/dates';
import { Category, StreakGraceDay, Task, TaskInstance } from '../types/models';
import { doesTaskOccurOnDate } from './recurrence';

export type DayStatus =
  | 'done_full'
  | 'done_partial'
  | 'done_fallback'
  | 'grace_skip'
  | 'grace_freeze'
  | 'missed'
  | 'empty';

export interface DaySummary {
  dateKey: string;
  scheduledCount: number;
  doneCount: number;
  fallbackCount: number;
  completionRate: number; // 0..1
  status: DayStatus;
  minutesLogged: number;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  graceDaysUsed: number;
  keepsAliveToday: boolean;
}

export interface CompletionBreakdown {
  id: string;
  label: string;
  color?: string;
  completed: number;
  scheduled: number;
  rate: number; // 0..100
}

/**
 * Classifies each day over the trailing `lookbackDays` window so streaks,
 * heatmaps, and reports all share one consistent source of truth.
 */
export function computeDailySummaries(
  tasks: Task[],
  instances: TaskInstance[],
  graceDays: StreakGraceDay[],
  todayDateKey: string,
  lookbackDays = 91
): DaySummary[] {
  const instanceByKey = new Map<string, TaskInstance>();
  for (const inst of instances) {
    instanceByKey.set(`${inst.task_id}:${inst.local_date}`, inst);
  }
  const graceByDate = new Map(graceDays.map((g) => [g.local_date, g]));

  const summaries: DaySummary[] = [];
  for (let i = lookbackDays - 1; i >= 0; i -= 1) {
    const dateKey = addDaysToKey(todayDateKey, -i);
    const dayTasks = tasks.filter((t) => doesTaskOccurOnDate(t, dateKey));
    const grace = graceByDate.get(dateKey);

    let doneCount = 0;
    let fallbackCount = 0;
    let minutesLogged = 0;

    for (const task of dayTasks) {
      const inst = instanceByKey.get(`${task.id}:${dateKey}`);
      if (inst?.status === 'done') {
        doneCount += 1;
        if (inst.completed_as_fallback) fallbackCount += 1;
        minutesLogged += inst.actual_min || (inst.completed_as_fallback ? task.fallback_min ?? 2 : task.estimated_min);
      }
    }

    // Also count completions on tasks whose scheduled_date moved or was logged ad-hoc
    if (dayTasks.length === 0) {
      for (const inst of instances) {
        if (inst.local_date === dateKey && inst.status === 'done') {
          doneCount += 1;
          if (inst.completed_as_fallback) fallbackCount += 1;
          minutesLogged += inst.actual_min;
        }
      }
    }

    const scheduledCount = Math.max(dayTasks.length, doneCount);
    const completionRate = scheduledCount > 0 ? doneCount / scheduledCount : 0;

    let status: DayStatus = 'empty';
    if (grace?.type === 'freeze' && doneCount === 0) {
      status = 'grace_freeze';
    } else if (grace?.type === 'skip' && doneCount === 0) {
      status = 'grace_skip';
    } else if (scheduledCount === 0) {
      status = 'empty';
    } else if (doneCount === scheduledCount && fallbackCount === doneCount && doneCount > 0) {
      status = 'done_fallback';
    } else if (doneCount === scheduledCount && doneCount > 0) {
      status = 'done_full';
    } else if (doneCount > 0) {
      status = 'done_partial';
    } else if (dateKey < todayDateKey) {
      status = 'missed';
    }

    summaries.push({
      dateKey,
      scheduledCount,
      doneCount,
      fallbackCount,
      completionRate,
      status,
      minutesLogged,
    });
  }

  return summaries;
}

function isStreakKeeping(status: DayStatus): boolean {
  return (
    status === 'done_full' ||
    status === 'done_partial' ||
    status === 'done_fallback' ||
    status === 'grace_skip' ||
    status === 'grace_freeze'
  );
}

/**
 * Computes current & longest streak. Grace days (skip/freeze) preserve continuity
 * without breaking motivation, and an incomplete *today* never prematurely resets
 * yesterday's streak.
 */
export function computeStreaks(summaries: DaySummary[], todayDateKey: string): StreakStats {
  let longest = 0;
  let running = 0;
  let totalActiveDays = 0;
  let graceDaysUsed = 0;

  for (const day of summaries) {
    if (day.status === 'grace_skip' || day.status === 'grace_freeze') {
      graceDaysUsed += 1;
      if (running > 0) {
        running += 1;
      }
      continue;
    }

    if (day.doneCount > 0) {
      totalActiveDays += 1;
      running += 1;
      if (running > longest) longest = running;
    } else if (day.dateKey === todayDateKey) {
      // Do not break streak before today ends
      continue;
    } else if (day.status === 'missed') {
      running = 0;
    } else {
      // Empty non-scheduled day neither increments nor breaks
      continue;
    }
  }

  // Current streak walks backwards from today (skipping incomplete today)
  let current = 0;
  let keepsAliveToday = false;
  for (let i = summaries.length - 1; i >= 0; i -= 1) {
    const day = summaries[i];
    if (day.dateKey === todayDateKey) {
      if (day.doneCount > 0 || day.status === 'grace_skip' || day.status === 'grace_freeze') {
        keepsAliveToday = true;
        current += 1;
      }
      continue;
    }
    if (day.status === 'empty') continue;
    if (isStreakKeeping(day.status)) {
      current += 1;
    } else {
      break;
    }
  }

  if (current > longest) longest = current;

  return {
    currentStreak: current,
    longestStreak: longest,
    totalActiveDays,
    graceDaysUsed,
    keepsAliveToday,
  };
}

/** Completion % per habit/task and per category over the trailing `days` window. */
export function computeCompletionBreakdowns(
  tasks: Task[],
  instances: TaskInstance[],
  categories: Category[],
  todayDateKey: string,
  days = 30
): { byCategory: CompletionBreakdown[]; byHabit: CompletionBreakdown[] } {
  const instanceSet = new Map<string, TaskInstance>();
  for (const inst of instances) {
    instanceSet.set(`${inst.task_id}:${inst.local_date}`, inst);
  }

  const catTotals = new Map<string, { completed: number; scheduled: number }>();
  const habitItems: CompletionBreakdown[] = [];

  for (const task of tasks) {
    if (task.deleted_at) continue;
    let scheduled = 0;
    let completed = 0;

    for (let i = 0; i < days; i += 1) {
      const key = addDaysToKey(todayDateKey, -i);
      if (!doesTaskOccurOnDate(task, key)) continue;
      scheduled += 1;
      if (instanceSet.get(`${task.id}:${key}`)?.status === 'done') {
        completed += 1;
      }
    }

    if (task.category_id) {
      const prev = catTotals.get(task.category_id) ?? { completed: 0, scheduled: 0 };
      catTotals.set(task.category_id, {
        completed: prev.completed + completed,
        scheduled: prev.scheduled + scheduled,
      });
    }

    if (task.is_habit && scheduled > 0) {
      habitItems.push({
        id: task.id,
        label: task.title,
        completed,
        scheduled,
        rate: Math.round((completed / scheduled) * 100),
      });
    }
  }

  const byCategory: CompletionBreakdown[] = categories
    .filter((c) => !c.deleted_at)
    .map((cat) => {
      const stats = catTotals.get(cat.id) ?? { completed: 0, scheduled: 0 };
      return {
        id: cat.id,
        label: cat.name,
        color: cat.color,
        completed: stats.completed,
        scheduled: stats.scheduled,
        rate: stats.scheduled > 0 ? Math.round((stats.completed / stats.scheduled) * 100) : 0,
      };
    })
    .filter((c) => c.scheduled > 0)
    .sort((a, b) => b.rate - a.rate);

  habitItems.sort((a, b) => b.rate - a.rate);

  return { byCategory, byHabit: habitItems };
}
