import { formatDisplayDate } from '../lib/dates';
import { PeriodReport, SmartSuggestion } from './reports';

export interface AiCoachPayload {
  period: PeriodReport['period'];
  tasksDone: number;
  tasksScheduled: number;
  completionRate: number;
  fallbackWins: number;
  timeSpentMin: number;
  currentStreak: number;
  bestDayLabel: string | null;
  worstDayLabel: string | null;
  topSuggestions: string[];
}

export interface AiCoachInsight {
  summary: string;
  encouragement: string;
  nextTinyStep: string;
  source: 'ai' | 'local';
  note?: string;
}

export function buildAiCoachPayload(
  report: PeriodReport,
  currentStreak: number,
  suggestions: SmartSuggestion[]
): AiCoachPayload {
  return {
    period: report.period,
    tasksDone: report.tasksDone,
    tasksScheduled: report.tasksScheduled,
    completionRate: report.completionRate,
    fallbackWins: report.fallbackWins,
    timeSpentMin: report.timeSpentMin,
    currentStreak,
    bestDayLabel: report.bestDay ? formatDisplayDate(report.bestDay.dateKey) : null,
    worstDayLabel: report.worstDay ? formatDisplayDate(report.worstDay.dateKey) : null,
    topSuggestions: suggestions.slice(0, 3).map((s) => `${s.title}: ${s.detail}`),
  };
}

/** Deterministic calm coaching note used offline or before the Edge Function is deployed. */
export function buildLocalCoachInsight(payload: AiCoachPayload, note?: string): AiCoachInsight {
  const summary = `In this ${payload.period} window, you finished ${payload.tasksDone} of ${payload.tasksScheduled} scheduled tasks (${payload.completionRate}%) and invested ${payload.timeSpentMin} min with a ${payload.currentStreak}-day streak.${
    payload.bestDayLabel ? ` Your strongest day was ${payload.bestDayLabel}.` : ''
  }`;

  const encouragement =
    payload.fallbackWins > 0
      ? `You leaned on ${payload.fallbackWins} minimum-viable fallback${
          payload.fallbackWins > 1 ? 's' : ''
        } instead of skipping entirely. That keeps long-term momentum steady.`
      : payload.completionRate >= 80
      ? 'Strong, balanced consistency. Keep the bar realistic so this rhythm lasts for months.'
      : 'Tough days happen to everyone. Coming back to just one small habit protects your identity as someone who shows up.';

  const nextTinyStep =
    payload.topSuggestions[0] ??
    'Pick one 10-minute priority for your strongest time slot tomorrow and attach a 2-minute fallback.';

  return {
    summary,
    encouragement,
    nextTinyStep,
    source: 'local',
    note,
  };
}

/**
 * Invokes the Supabase Edge Function `weekly-coach` if connected & signed in.
 * Falls back gracefully to a calm local summary when offline or unconfigured.
 */
export async function requestWeeklyCoach(
  payload: AiCoachPayload,
  supabaseClient: {
    functions: {
      invoke: (
        name: string,
        opts: { body: Record<string, unknown> }
      ) => Promise<{ data: unknown; error: { message?: string } | null }>;
    };
  } | null,
  isSignedIn: boolean
): Promise<AiCoachInsight> {
  if (!supabaseClient || !isSignedIn) {
    return buildLocalCoachInsight(
      payload,
      'Local preview — sign in with Supabase and deploy weekly-coach for live AI insights.'
    );
  }

  try {
    const { data, error } = await supabaseClient.functions.invoke('weekly-coach', {
      body: payload as unknown as Record<string, unknown>,
    });
    if (error || !data || typeof data !== 'object') {
      return buildLocalCoachInsight(
        payload,
        'Could not reach weekly-coach Edge Function — showing local coaching note instead.'
      );
    }
    const res = data as {
      summary?: string;
      encouragement?: string;
      nextTinyStep?: string;
      source?: 'ai' | 'fallback';
    };
    if (res.summary && res.encouragement && res.nextTinyStep) {
      return {
        summary: res.summary,
        encouragement: res.encouragement,
        nextTinyStep: res.nextTinyStep,
        source: res.source === 'ai' ? 'ai' : 'local',
        note:
          res.source === 'fallback'
            ? 'Edge Function responded with rule-based mode (set GEMINI_API_KEY or OPENAI_API_KEY secret for AI).'
            : undefined,
      };
    }
    return buildLocalCoachInsight(payload);
  } catch {
    return buildLocalCoachInsight(payload, 'Offline right now — showing local coaching note.');
  }
}
