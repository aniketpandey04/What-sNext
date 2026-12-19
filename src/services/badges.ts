import { BadgeDef, BADGE_DEFS } from '../data/motivation';
import { DailyReflection, FocusSession, TaskInstance } from '../types/models';
import { StreakStats } from './streaks';

export interface BadgeStatus extends BadgeDef {
  unlocked: boolean;
  progressText: string;
}

export function evaluateBadges(
  streaks: StreakStats,
  instances: TaskInstance[],
  focusSessions: FocusSession[],
  reflections: DailyReflection[]
): BadgeStatus[] {
  const totalDone = instances.filter((i) => i.status === 'done').length;
  const fallbackWins = instances.filter((i) => i.status === 'done' && i.completed_as_fallback).length;
  const totalFocusMin = focusSessions.reduce((acc, s) => acc + s.duration_min, 0);
  const reflectionDays = reflections.filter((r) => r.note.trim().length > 0 || r.mood).length;

  return BADGE_DEFS.map((def) => {
    switch (def.code) {
      case 'first_step':
        return { ...def, unlocked: totalDone >= 1, progressText: `${Math.min(totalDone, 1)}/1 task` };
      case 'streak_7':
        return {
          ...def,
          unlocked: streaks.longestStreak >= 7,
          progressText: `${Math.min(streaks.longestStreak, 7)}/7 days`,
        };
      case 'streak_30':
        return {
          ...def,
          unlocked: streaks.longestStreak >= 30,
          progressText: `${Math.min(streaks.longestStreak, 30)}/30 days`,
        };
      case 'streak_100':
        return {
          ...def,
          unlocked: streaks.longestStreak >= 100,
          progressText: `${Math.min(streaks.longestStreak, 100)}/100 days`,
        };
      case 'focus_60':
        return {
          ...def,
          unlocked: totalFocusMin >= 60,
          progressText: `${Math.min(totalFocusMin, 60)}/60 min`,
        };
      case 'fallback_hero':
        return {
          ...def,
          unlocked: fallbackWins >= 3,
          progressText: `${Math.min(fallbackWins, 3)}/3 min wins`,
        };
      case 'reflection_7':
        return {
          ...def,
          unlocked: reflectionDays >= 7,
          progressText: `${Math.min(reflectionDays, 7)}/7 notes`,
        };
      default:
        return { ...def, unlocked: false, progressText: '0/1' };
    }
  });
}
