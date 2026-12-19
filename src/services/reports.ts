import { addDaysToKey, formatDisplayDate } from '../lib/dates';
import { FocusSession, Task, TaskInstance, TimeSlot } from '../types/models';
import { DaySummary } from './streaks';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly';

export interface PeriodReport {
  period: ReportPeriod;
  daysCovered: number;
  tasksDone: number;
  tasksScheduled: number;
  fallbackWins: number;
  completionRate: number; // 0..100
  timeSpentMin: number;
  focusMinutes: number;
  bestDay: DaySummary | null;
  worstDay: DaySummary | null;
  trend: { label: string; value: number; dateKey: string }[];
  encouragement: string;
}

export interface SmartSuggestion {
  id: string;
  title: string;
  detail: string;
  tone: 'positive' | 'tip' | 'gentle';
}

export function buildPeriodReport(
  period: ReportPeriod,
  summaries: DaySummary[],
  focusSessions: FocusSession[],
  todayDateKey: string
): PeriodReport {
  const daysCovered = period === 'daily' ? 1 : period === 'weekly' ? 7 : 30;
  const slice = summaries.slice(-daysCovered);
  const startKey = addDaysToKey(todayDateKey, -(daysCovered - 1));

  const tasksDone = slice.reduce((acc, d) => acc + d.doneCount, 0);
  const tasksScheduled = slice.reduce((acc, d) => acc + d.scheduledCount, 0);
  const fallbackWins = slice.reduce((acc, d) => acc + d.fallbackCount, 0);
  const timeSpentMin = slice.reduce((acc, d) => acc + d.minutesLogged, 0);

  const focusMinutes = focusSessions
    .filter((f) => f.started_at_utc.slice(0, 10) >= startKey)
    .reduce((acc, f) => acc + f.duration_min, 0);

  const withSchedule = slice.filter((d) => d.scheduledCount > 0);
  const bestDay =
    withSchedule.length > 0
      ? withSchedule.slice().sort((a, b) => b.completionRate - a.completionRate || b.doneCount - a.doneCount)[0]
      : null;
  const worstDay =
    withSchedule.length > 1
      ? withSchedule.slice().sort((a, b) => a.completionRate - b.completionRate || a.doneCount - b.doneCount)[0]
      : null;

  const completionRate =
    tasksScheduled > 0 ? Math.round((tasksDone / tasksScheduled) * 100) : 0;

  const trend = slice.slice(-14).map((d) => ({
    label: formatDisplayDate(d.dateKey).split(',')[0] ?? d.dateKey.slice(8),
    value: Math.round(d.completionRate * 100),
    dateKey: d.dateKey,
  }));

  const encouragement =
    tasksDone === 0
      ? 'Every long streak starts with a single small checkmark. Pick one easy win today.'
      : completionRate >= 85
      ? 'Remarkable consistency! Protect your rest so this pace stays sustainable.'
      : completionRate >= 60
      ? 'Steady, realistic progress beats perfection every time. Keep showing up.'
      : 'Tough stretch? Lean on your 2-minute fallbacks to keep momentum alive without guilt.';

  return {
    period,
    daysCovered,
    tasksDone,
    tasksScheduled,
    fallbackWins,
    completionRate,
    timeSpentMin,
    focusMinutes,
    bestDay,
    worstDay,
    trend,
    encouragement,
  };
}

/**
 * Generates behavior-based smart suggestions from completion history without
 * requiring an external AI service.
 */
export function generateSmartSuggestions(
  tasks: Task[],
  instances: TaskInstance[],
  report: PeriodReport
): SmartSuggestion[] {
  const suggestions: SmartSuggestion[] = [];
  const taskById = new Map(tasks.map((t) => [t.id, t]));

  // 1. Best time slot based on completed instances
  const slotCounts = new Map<TimeSlot, number>();
  for (const inst of instances) {
    if (inst.status !== 'done') continue;
    const task = taskById.get(inst.task_id);
    if (!task) continue;
    slotCounts.set(task.slot, (slotCounts.get(task.slot) ?? 0) + 1);
  }
  const topSlot = Array.from(slotCounts.entries()).sort((a, b) => b[1] - a[1])[0];
  if (topSlot && topSlot[1] >= 2) {
    suggestions.push({
      id: 'best-slot',
      title: `Your strongest window: ${topSlot[0]}`,
      detail: `You complete the most tasks in your ${topSlot[0]} slot (${topSlot[1]} wins). Consider scheduling your highest-priority task there.`,
      tone: 'positive',
    });
  }

  // 2. Tasks frequently missed or skipped
  const missedCount = new Map<string, number>();
  for (const inst of instances) {
    if (inst.status === 'skipped' || inst.status === 'carried_over') {
      missedCount.set(inst.task_id, (missedCount.get(inst.task_id) ?? 0) + 1);
    }
  }
  const hardestTaskEntry = Array.from(missedCount.entries()).sort((a, b) => b[1] - a[1])[0];
  if (hardestTaskEntry) {
    const task = taskById.get(hardestTaskEntry[0]);
    if (task) {
      suggestions.push({
        id: 'shrink-task',
        title: `Make "${task.title}" lighter`,
        detail: task.fallback_title
          ? `It slipped ${hardestTaskEntry[1]} times recently. On busy days, aim strictly for "${task.fallback_title}".`
          : `It slipped ${hardestTaskEntry[1]} times recently. Adding a 2-minute fallback makes it easier to stay consistent.`,
        tone: 'gentle',
      });
    }
  }

  // 3. Fallback wins appreciation
  if (report.fallbackWins > 0) {
    suggestions.push({
      id: 'fallback-wins',
      title: `${report.fallbackWins} minimum win${report.fallbackWins > 1 ? 's' : ''} kept you going`,
      detail: 'Scaling down on low-energy days prevents all-or-nothing quitting. That is how long-term strength is built.',
      tone: 'positive',
    });
  }

  // 4. Peak completion hour from timestamps
  const hourCounts = new Map<number, number>();
  for (const inst of instances) {
    if (inst.status !== 'done' || !inst.completed_at_utc) continue;
    const hr = new Date(inst.completed_at_utc).getHours();
    hourCounts.set(hr, (hourCounts.get(hr) ?? 0) + 1);
  }
  const peakHour = Array.from(hourCounts.entries()).sort((a, b) => b[1] - a[1])[0];
  if (peakHour && peakHour[1] >= 3) {
    suggestions.push({
      id: 'peak-hour',
      title: `Peak momentum around ${String(peakHour[0]).padStart(2, '0')}:00`,
      detail: 'Most of your checkmarks happen in this hour. Guard it as distraction-free focus time.',
      tone: 'tip',
    });
  }

  if (suggestions.length === 0) {
    suggestions.push({
      id: 'getting-started',
      title: 'Keep logging for tailored insights',
      detail: 'Complete a few tasks across different time slots and we will spot your best focus windows automatically.',
      tone: 'tip',
    });
  }

  return suggestions;
}

/**
 * Optional AI summary hook — kept client-key-free by design. Wire this to a
 * Supabase Edge Function (`supabase.functions.invoke('weekly-coach')`) later
 * to generate personalized AI coaching without exposing API keys.
 */
export function buildAiPromptPreview(report: PeriodReport): string {
  return `Summarize my ${report.period} consistency gently: ${report.tasksDone}/${report.tasksScheduled} tasks (${report.completionRate}%), ${report.fallbackWins} minimum wins, ${report.timeSpentMin} min invested. Give 1 encouragement and 1 tiny adjustment.`;
}
