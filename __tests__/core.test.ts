import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addDaysToKey,
  diffCalendarDays,
  isInsideQuietHours,
  toLocalDateKey,
} from '../src/lib/dates';
import {
  doesTaskOccurOnDate,
  findCarryoverTasks,
  formatRecurrenceLabel,
} from '../src/services/recurrence';
import {
  addMinutesToTime,
  buildReminderDedupeKey,
  buildReminderSchedule,
  resolveQuietHoursShift,
} from '../src/services/reminders';
import { computeDailySummaries, computeStreaks } from '../src/services/streaks';
import { buildPeriodReport, generateSmartSuggestions } from '../src/services/reports';
import { buildAiCoachPayload, requestWeeklyCoach } from '../src/services/aiCoach';
import { parseAndValidateBackup, serializeBackup } from '../src/services/backup';
import {
  DEFAULT_REMINDER_PREFS,
  StreakGraceDay,
  Task,
  TaskInstance,
} from '../src/types/models';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: overrides.id ?? 't1',
    user_id: 'u1',
    title: overrides.title ?? 'Deep Work',
    notes: '',
    priority: 'medium',
    energy_level: 'high',
    estimated_min: 30,
    slot: 'morning',
    is_habit: true,
    reminder_enabled: true,
    sort_order: 0,
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeInstance(overrides: Partial<TaskInstance> = {}): TaskInstance {
  return {
    id: overrides.id ?? `i-${Math.random().toString(36).slice(2)}`,
    task_id: overrides.task_id ?? 't1',
    user_id: 'u1',
    local_date: overrides.local_date ?? '2026-12-19',
    status: overrides.status ?? 'done',
    completed_as_fallback: overrides.completed_as_fallback ?? false,
    actual_min: overrides.actual_min ?? 30,
    completed_at_utc: overrides.completed_at_utc ?? '2026-12-19T08:00:00.000Z',
    created_at: '2026-12-19T08:00:00.000Z',
    updated_at: '2026-12-19T08:00:00.000Z',
  };
}

test('timezone date keys and calendar arithmetic are DST-safe', () => {
  // 2026-12-19T22:00Z is already 2026-12-20 in Asia/Kolkata (+05:30)
  const utcDate = new Date('2026-12-19T22:00:00.000Z');
  assert.equal(toLocalDateKey(utcDate, 'UTC'), '2026-12-19');
  assert.equal(toLocalDateKey(utcDate, 'Asia/Kolkata'), '2026-12-20');
  assert.equal(addDaysToKey('2026-02-28', 1), '2026-03-01');
  assert.equal(diffCalendarDays('2026-12-10', '2026-12-19'), 9);
});

test('quiet hours correctly handles overnight windows', () => {
  const quiet = { enabled: true, start: '22:00', end: '07:00' };
  assert.equal(isInsideQuietHours('23:30', quiet), true);
  assert.equal(isInsideQuietHours('06:15', quiet), true);
  assert.equal(isInsideQuietHours('07:00', quiet), false);
  assert.equal(isInsideQuietHours('14:00', quiet), false);
  assert.deepEqual(resolveQuietHoursShift('23:45', quiet), { effectiveTime: '07:00', shifted: true });
  assert.equal(addMinutesToTime('23:55', 10), '00:05');
});

test('recurrence supports daily, weekly days, monthly clamping, and custom interval', () => {
  const daily = makeTask({
    recurrence_rule: { freq: 'daily', interval: 1, startDate: '2026-01-01' },
  });
  assert.equal(doesTaskOccurOnDate(daily, '2026-12-19'), true);
  assert.equal(doesTaskOccurOnDate(daily, '2025-12-31'), false);

  const weekly = makeTask({
    recurrence_rule: {
      freq: 'weekly',
      interval: 1,
      daysOfWeek: [1, 3, 5], // Mon, Wed, Fri
      startDate: '2026-12-01',
    },
  });
  // 2026-12-19 is Saturday (6), 2026-12-18 is Friday (5)
  assert.equal(doesTaskOccurOnDate(weekly, '2026-12-19'), false);
  assert.equal(doesTaskOccurOnDate(weekly, '2026-12-18'), true);

  const monthly31 = makeTask({
    recurrence_rule: { freq: 'monthly', interval: 1, dayOfMonth: 31, startDate: '2026-01-31' },
  });
  assert.equal(doesTaskOccurOnDate(monthly31, '2026-02-28'), true);
  assert.equal(doesTaskOccurOnDate(monthly31, '2026-02-27'), false);

  const custom3 = makeTask({
    recurrence_rule: { freq: 'custom', interval: 3, startDate: '2026-12-10' },
  });
  assert.equal(doesTaskOccurOnDate(custom3, '2026-12-13'), true);
  assert.equal(doesTaskOccurOnDate(custom3, '2026-12-14'), false);
  assert.equal(formatRecurrenceLabel(custom3.recurrence_rule), 'Every 3 days');
});

test('carryover detects unfinished past one-off tasks only', () => {
  const tasks: Task[] = [
    makeTask({ id: 'past-open', recurrence_rule: null, is_habit: false, scheduled_date: '2026-12-17' }),
    makeTask({ id: 'past-done', recurrence_rule: null, is_habit: false, scheduled_date: '2026-12-18' }),
    makeTask({ id: 'recurring', recurrence_rule: { freq: 'daily', interval: 1, startDate: '2026-12-01' } }),
  ];
  const instances: TaskInstance[] = [
    makeInstance({ task_id: 'past-done', local_date: '2026-12-18', status: 'done' }),
  ];
  const carryover = findCarryoverTasks(tasks, instances, '2026-12-19');
  assert.equal(carryover.length, 1);
  assert.equal(carryover[0].task.id, 'past-open');
  assert.equal(carryover[0].daysOverdue, 2);
});

test('reminders deduplicate already-delivered keys and shift quiet-hours nudges', () => {
  const task = makeTask({
    id: 'late-task',
    title: 'Night journal',
    scheduled_time: '23:30',
    reminder_enabled: true,
    recurrence_rule: { freq: 'daily', interval: 1, startDate: '2026-12-01' },
  });
  const morningKey = buildReminderDedupeKey('morning', 'daily', '2026-12-19', DEFAULT_REMINDER_PREFS.morning_time);
  const schedule = buildReminderSchedule(
    [task],
    DEFAULT_REMINDER_PREFS,
    '2026-12-19',
    [
      {
        id: 'log-1',
        user_id: 'u1',
        dedupe_key: morningKey,
        scheduled_for_utc: '2026-12-19T07:30:00Z',
        created_at: '2026-12-19T00:00:00Z',
        updated_at: '2026-12-19T00:00:00Z',
      },
    ]
  );

  assert.equal(schedule.some((r) => r.dedupeKey === morningKey), false);
  const taskReminder = schedule.find((r) => r.taskId === 'late-task');
  if (!taskReminder) assert.fail('Expected task reminder to be scheduled');
  assert.equal(taskReminder.shiftedForQuietHours, true);
  assert.equal(taskReminder.effectiveTime, '07:00');
});

test('streaks preserve continuity across grace freeze days and incomplete today', () => {
  const habit = makeTask({
    id: 'h1',
    recurrence_rule: { freq: 'daily', interval: 1, startDate: '2026-12-10' },
  });
  const instances: TaskInstance[] = [
    makeInstance({ task_id: 'h1', local_date: '2026-12-15', status: 'done' }),
    makeInstance({ task_id: 'h1', local_date: '2026-12-16', status: 'done' }),
    // 2026-12-17 is frozen
    makeInstance({ task_id: 'h1', local_date: '2026-12-18', status: 'done', completed_as_fallback: true }),
    // 2026-12-19 (today) still pending — must NOT break streak
  ];
  const graceDays: StreakGraceDay[] = [
    {
      id: 'g1',
      user_id: 'u1',
      local_date: '2026-12-17',
      type: 'freeze',
      reason: 'Travel',
      created_at: '2026-12-17T00:00:00Z',
      updated_at: '2026-12-17T00:00:00Z',
    },
  ];
  const summaries = computeDailySummaries([habit], instances, graceDays, '2026-12-19', 10);
  const stats = computeStreaks(summaries, '2026-12-19');
  assert.equal(stats.currentStreak, 4);
  assert.equal(stats.longestStreak, 4);
  assert.equal(stats.graceDaysUsed, 1);

  const report = buildPeriodReport('weekly', summaries, [], '2026-12-19');
  assert.equal(report.fallbackWins, 1);
  const suggestions = generateSmartSuggestions([habit], instances, report);
  assert.ok(suggestions.length >= 1);
});

test('backup export and import validation round-trips safely', () => {
  const raw = serializeBackup({
    profile: null,
    categories: [],
    goals: [],
    tasks: [makeTask({ id: 'export-1' })],
    subtasks: [],
    instances: [],
    focusSessions: [],
    reflections: [],
    graceDays: [],
  });
  const ok = parseAndValidateBackup(raw);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.data.tasks[0].id, 'export-1');

  const bad = parseAndValidateBackup('{"notValid": true}');
  assert.equal(bad.ok, false);
});

test('optional AI weekly coach falls back cleanly when offline or unconfigured', async () => {
  const habit = makeTask({
    id: 'c1',
    recurrence_rule: { freq: 'daily', interval: 1, startDate: '2026-12-12' },
  });
  const summaries = computeDailySummaries([habit], [makeInstance({ task_id: 'c1', local_date: '2026-12-18' })], [], '2026-12-19', 7);
  const report = buildPeriodReport('weekly', summaries, [], '2026-12-19');
  const suggestions = generateSmartSuggestions([habit], [], report);
  const payload = buildAiCoachPayload(report, 1, suggestions);

  const localRes = await requestWeeklyCoach(payload, null, false);
  assert.equal(localRes.source, 'local');
  assert.ok(localRes.summary.includes('weekly'));
  assert.ok(localRes.nextTinyStep.length > 0);
});
