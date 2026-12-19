import { addDaysToKey, dayOfWeekFromKey, diffCalendarDays } from '../lib/dates';
import { RecurrenceRule, Task, TaskInstance } from '../types/models';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Returns the clamped day-of-month for a given YYYY-MM-DD key so monthly
 * recurrence on the 31st lands on Feb 28/29 instead of disappearing.
 */
function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

/**
 * Evaluates whether a task (one-off or recurring) should appear on a given
 * local calendar date key ("YYYY-MM-DD"), purely in calendar space (DST-safe).
 */
export function doesTaskOccurOnDate(task: Task, dateKey: string): boolean {
  if (task.deleted_at) return false;

  const rule = task.recurrence_rule;
  if (!rule) {
    if (task.scheduled_date) {
      return task.scheduled_date === dateKey;
    }
    // Unscheduled habits appear daily by default
    return task.is_habit;
  }

  if (dateKey < rule.startDate) return false;
  if (rule.endDate && dateKey > rule.endDate) return false;

  const interval = Math.max(1, Math.floor(rule.interval || 1));
  const diffDays = diffCalendarDays(rule.startDate, dateKey);

  switch (rule.freq) {
    case 'daily':
      return diffDays % interval === 0;
    case 'custom':
      return diffDays % interval === 0;
    case 'weekly': {
      const weekIdx = Math.floor(diffDays / 7);
      if (weekIdx % interval !== 0) return false;
      const dow = dayOfWeekFromKey(dateKey);
      const allowed = rule.daysOfWeek && rule.daysOfWeek.length > 0
        ? rule.daysOfWeek
        : [dayOfWeekFromKey(rule.startDate)];
      return allowed.includes(dow);
    }
    case 'monthly': {
      const [sy, sm] = rule.startDate.split('-').map(Number);
      const [ty, tm, td] = dateKey.split('-').map(Number);
      const monthsDiff = (ty - sy) * 12 + (tm - sm);
      if (monthsDiff < 0 || monthsDiff % interval !== 0) return false;
      const desiredDay = rule.dayOfMonth ?? Number(rule.startDate.split('-')[2]);
      const clampedDay = Math.min(desiredDay, daysInMonth(ty, tm));
      return td === clampedDay;
    }
    default:
      return false;
  }
}

/** Formats a human-readable recurrence summary for task cards and editor. */
export function formatRecurrenceLabel(rule?: RecurrenceRule | null): string {
  if (!rule) return 'One-time';
  const interval = Math.max(1, Math.floor(rule.interval || 1));
  switch (rule.freq) {
    case 'daily':
      return interval === 1 ? 'Daily' : `Every ${interval} days`;
    case 'custom':
      return interval === 1 ? 'Every day' : `Every ${interval} days`;
    case 'weekly': {
      const days = (rule.daysOfWeek ?? [])
        .slice()
        .sort((a, b) => a - b)
        .map((d) => WEEKDAY_SHORT[d] ?? '')
        .filter(Boolean);
      const dayText = days.length > 0 ? days.join(', ') : 'weekly';
      return interval === 1 ? `Weekly (${dayText})` : `Every ${interval} wks (${dayText})`;
    }
    case 'monthly': {
      const dom = rule.dayOfMonth ?? Number(rule.startDate.split('-')[2]);
      return interval === 1 ? `Monthly (day ${dom})` : `Every ${interval} mos (day ${dom})`;
    }
  }
}

export interface CarryoverItem {
  task: Task;
  fromDate: string;
  daysOverdue: number;
}

/**
 * Finds unfinished one-off tasks scheduled strictly before `todayDateKey`
 * (within the last `lookbackDays`) so the user can carry them over or skip.
 */
export function findCarryoverTasks(
  tasks: Task[],
  instances: TaskInstance[],
  todayDateKey: string,
  lookbackDays = 14
): CarryoverItem[] {
  const earliest = addDaysToKey(todayDateKey, -lookbackDays);
  const doneLookup = new Set(
    instances
      .filter((i) => i.status === 'done' || i.status === 'skipped' || i.status === 'carried_over')
      .map((i) => `${i.task_id}:${i.local_date}`)
  );

  const items: CarryoverItem[] = [];
  for (const task of tasks) {
    if (task.deleted_at || task.recurrence_rule || !task.scheduled_date) continue;
    if (task.scheduled_date >= todayDateKey || task.scheduled_date < earliest) continue;
    if (doneLookup.has(`${task.id}:${task.scheduled_date}`)) continue;
    items.push({
      task,
      fromDate: task.scheduled_date,
      daysOverdue: diffCalendarDays(task.scheduled_date, todayDateKey),
    });
  }

  return items.sort((a, b) => a.fromDate.localeCompare(b.fromDate));
}

/** Lists tasks scheduled for a given date sorted by slot order then wall-clock time. */
export function getTasksForDate(tasks: Task[], dateKey: string): Task[] {
  const slotRank = { morning: 0, work: 1, evening: 2, anytime: 3 } as const;
  return tasks
    .filter((t) => doesTaskOccurOnDate(t, dateKey))
    .sort((a, b) => {
      const slotDiff = slotRank[a.slot] - slotRank[b.slot];
      if (slotDiff !== 0) return slotDiff;
      if (a.scheduled_time && b.scheduled_time) {
        return a.scheduled_time.localeCompare(b.scheduled_time);
      }
      if (a.scheduled_time) return -1;
      if (b.scheduled_time) return 1;
      return a.sort_order - b.sort_order;
    });
}
