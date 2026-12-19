import { addDaysToKey, dayOfWeekFromKey, isInsideQuietHours, timeToMinutes } from '../lib/dates';
import { QuietHours, ReminderLog, ReminderPrefs, Task } from '../types/models';
import { doesTaskOccurOnDate } from './recurrence';

export type ReminderType = 'task' | 'morning' | 'evening' | 'weekly_review' | 'monthly_plan';

export interface PlannedReminder {
  dedupeKey: string;
  type: ReminderType;
  title: string;
  body: string;
  localDate: string;
  originalTime: string;
  effectiveTime: string;
  shiftedForQuietHours: boolean;
  taskId?: string;
}

/**
 * Deterministic deduplication key ensures editing/relaunching the app never
 * creates duplicate notifications for the same event & local date.
 */
export function buildReminderDedupeKey(
  type: ReminderType,
  entityId: string,
  localDate: string,
  hhmm: string
): string {
  return `${type}:${entityId}:${localDate}:${hhmm}`;
}

/**
 * If a reminder falls inside the user's Quiet Hours window, defer it to the
 * end of quiet hours so non-critical nudges never interrupt sleep.
 */
export function resolveQuietHoursShift(
  hhmm: string,
  quiet: QuietHours
): { effectiveTime: string; shifted: boolean } {
  if (!isInsideQuietHours(hhmm, quiet)) {
    return { effectiveTime: hhmm, shifted: false };
  }
  return { effectiveTime: quiet.end, shifted: true };
}

/** Adds minutes to an "HH:mm" wall-clock time (used for snooze). */
export function addMinutesToTime(hhmm: string, minutesToAdd: number): string {
  const total = (timeToMinutes(hhmm) + minutesToAdd + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Builds the deduplicated reminder schedule for `todayKey` (plus tomorrow morning
 * preview when relevant), applying Quiet Hours and notification preferences.
 */
export function buildReminderSchedule(
  tasks: Task[],
  prefs: ReminderPrefs,
  todayKey: string,
  existingLogs: ReminderLog[] = []
): PlannedReminder[] {
  if (!prefs.notifications_enabled) return [];

  const delivered = new Set(existingLogs.map((l) => l.dedupe_key));
  const planned: PlannedReminder[] = [];
  const pushIfNew = (item: Omit<PlannedReminder, 'effectiveTime' | 'shiftedForQuietHours'>) => {
    const dedupeKey = item.dedupeKey;
    if (delivered.has(dedupeKey)) return;
    if (planned.some((p) => p.dedupeKey === dedupeKey)) return;
    const { effectiveTime, shifted } = resolveQuietHoursShift(item.originalTime, prefs.quiet_hours);
    planned.push({
      ...item,
      effectiveTime,
      shiftedForQuietHours: shifted,
    });
  };

  if (prefs.morning_enabled) {
    pushIfNew({
      dedupeKey: buildReminderDedupeKey('morning', 'daily', todayKey, prefs.morning_time),
      type: 'morning',
      title: "Today's plan is ready",
      body: 'Take 1 minute to review your top focus and pick a calm pace.',
      localDate: todayKey,
      originalTime: prefs.morning_time,
    });
  }

  if (prefs.evening_enabled) {
    pushIfNew({
      dedupeKey: buildReminderDedupeKey('evening', 'daily', todayKey, prefs.evening_time),
      type: 'evening',
      title: 'Evening check-in',
      body: 'Celebrate today’s progress, log a short note, and carry over anything left.',
      localDate: todayKey,
      originalTime: prefs.evening_time,
    });
  }

  if (prefs.weekly_review_enabled && dayOfWeekFromKey(todayKey) === prefs.weekly_review_day) {
    pushIfNew({
      dedupeKey: buildReminderDedupeKey('weekly_review', 'weekly', todayKey, prefs.weekly_review_time),
      type: 'weekly_review',
      title: 'Weekly review',
      body: 'Check your trends, best days, and adjust next week’s habits.',
      localDate: todayKey,
      originalTime: prefs.weekly_review_time,
    });
  }

  const dom = Number(todayKey.split('-')[2]);
  if (prefs.monthly_plan_enabled && dom === prefs.monthly_plan_day) {
    pushIfNew({
      dedupeKey: buildReminderDedupeKey('monthly_plan', 'monthly', todayKey, prefs.monthly_plan_time),
      type: 'monthly_plan',
      title: 'Monthly planning',
      body: 'Set your focus goals for the new month and prune low-value tasks.',
      localDate: todayKey,
      originalTime: prefs.monthly_plan_time,
    });
  }

  for (const task of tasks) {
    if (!task.reminder_enabled || !task.scheduled_time || task.deleted_at) continue;
    if (!doesTaskOccurOnDate(task, todayKey)) continue;
    pushIfNew({
      dedupeKey: buildReminderDedupeKey('task', task.id, todayKey, task.scheduled_time),
      type: 'task',
      title: task.title,
      body: task.fallback_title
        ? `Scheduled for ${task.scheduled_time}. Busy? Try "${task.fallback_title}".`
        : `Scheduled for ${task.scheduled_time} (${task.estimated_min} min).`,
      localDate: todayKey,
      originalTime: task.scheduled_time,
      taskId: task.id,
    });
  }

  // Also preview tomorrow's morning nudge when today's list is quiet
  if (planned.length === 0 && prefs.morning_enabled) {
    const tomorrow = addDaysToKey(todayKey, 1);
    pushIfNew({
      dedupeKey: buildReminderDedupeKey('morning', 'daily', tomorrow, prefs.morning_time),
      type: 'morning',
      title: "Tomorrow's plan",
      body: 'Fresh start ready when you are.',
      localDate: tomorrow,
      originalTime: prefs.morning_time,
    });
  }

  return planned.sort((a, b) => a.effectiveTime.localeCompare(b.effectiveTime));
}
