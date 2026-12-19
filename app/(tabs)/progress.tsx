import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { ConsistencyHeatmap, TrendBarChart } from '@/components/Charts';
import { useToast } from '@/components/ToastProvider';
import { formatDisplayDate } from '@/lib/dates';
import {
  AiCoachInsight,
  buildAiCoachPayload,
  requestWeeklyCoach,
} from '@/services/aiCoach';
import { supabase } from '@/lib/supabase';
import {
  buildPeriodReport,
  generateSmartSuggestions,
  ReportPeriod,
} from '@/services/reports';
import { useAuth } from '@/store/AuthContext';
import { useData } from '@/store/DataContext';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';

export default function ProgressScreen() {
  const { colors } = useTheme();
  const { profile, user, isGuest } = useAuth();
  const { showToast } = useToast();
  const {
    tasks,
    instances,
    focusSessions,
    summaries,
    streaks,
    byCategory,
    byHabit,
    graceDays,
    badgeStatuses,
    todayDateKey,
    toggleGraceDay,
  } = useData();

  const [period, setPeriod] = useState<ReportPeriod>('weekly');
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachInsight, setCoachInsight] = useState<AiCoachInsight | null>(null);

  const report = useMemo(
    () => buildPeriodReport(period, summaries, focusSessions, todayDateKey),
    [focusSessions, period, summaries, todayDateKey]
  );

  const suggestions = useMemo(
    () => generateSmartSuggestions(tasks, instances, report),
    [instances, report, tasks]
  );

  const todayGrace = graceDays.find((g) => g.local_date === todayDateKey);

  const handleGrace = async (type: 'freeze' | 'skip') => {
    const res = await toggleGraceDay(todayDateKey, type, 'Progress screen');
    showToast({ message: res.message });
  };

  const handleAskCoach = async () => {
    setCoachLoading(true);
    const payload = buildAiCoachPayload(report, streaks.currentStreak, suggestions);
    const insight = await requestWeeklyCoach(payload, supabase, Boolean(user && !isGuest));
    setCoachInsight(insight);
    setCoachLoading(false);
  };

  return (
    <Screen>
      <Text style={[typography.title, { color: colors.text }]}>Progress</Text>

      {/* Streak & Grace Overview */}
      <View style={styles.statGrid}>
        <Card style={styles.statCard}>
          <Ionicons name="flame-outline" size={20} color={colors.primary} />
          <Text style={[styles.statValue, { color: colors.text }]}>{streaks.currentStreak}</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>Current streak</Text>
        </Card>
        <Card style={styles.statCard}>
          <Ionicons name="trophy-outline" size={20} color={colors.warning} />
          <Text style={[styles.statValue, { color: colors.text }]}>{streaks.longestStreak}</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>Longest streak</Text>
        </Card>
        <Card style={styles.statCard}>
          <Ionicons name="snow-outline" size={20} color="#5C90C4" />
          <Text style={[styles.statValue, { color: colors.text }]}>
            {profile?.streak_freezes_available ?? 0}
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>Freezes left</Text>
        </Card>
      </View>

      <Card style={styles.section}>
        <View style={styles.rowBetween}>
          <Text style={[typography.subheading, { color: colors.text }]}>91-day consistency heatmap</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {streaks.totalActiveDays} active days
          </Text>
        </View>
        <ConsistencyHeatmap summaries={summaries} />
        <View style={styles.graceRow}>
          <Button
            label={todayGrace?.type === 'freeze' ? 'Remove freeze' : 'Freeze today'}
            variant="secondary"
            onPress={() => void handleGrace('freeze')}
            style={styles.flex}
          />
          <Button
            label={todayGrace?.type === 'skip' ? 'Remove skip' : 'Skip day'}
            variant="secondary"
            onPress={() => void handleGrace('skip')}
            style={styles.flex}
          />
        </View>
      </Card>

      {/* Auto Reports */}
      <Card style={styles.section}>
        <View style={styles.periodRow}>
          {(['daily', 'weekly', 'monthly'] as ReportPeriod[]).map((item) => {
            const active = period === item;
            return (
              <Pressable
                key={item}
                onPress={() => setPeriod(item)}
                style={[
                  styles.periodChip,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.surfaceMuted,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.caption,
                    { color: active ? colors.primary : colors.textSecondary, fontWeight: active ? '600' : '400' },
                  ]}
                >
                  {item.charAt(0).toUpperCase() + item.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpi}>
            <Text style={[typography.heading, { color: colors.text }]}>{report.completionRate}%</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>Completion</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={[typography.heading, { color: colors.text }]}>
              {report.tasksDone}/{report.tasksScheduled}
            </Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>Tasks done</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={[typography.heading, { color: colors.text }]}>{report.timeSpentMin}m</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>Time invested</Text>
          </View>
        </View>

        <TrendBarChart points={report.trend} />

        {report.bestDay ? (
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            Best day: <Text style={{ fontWeight: '600', color: colors.success }}>{formatDisplayDate(report.bestDay.dateKey)}</Text>{' '}
            ({Math.round(report.bestDay.completionRate * 100)}%)
            {report.worstDay
              ? ` · Lightest: ${formatDisplayDate(report.worstDay.dateKey)} (${Math.round(report.worstDay.completionRate * 100)}%)`
              : ''}
          </Text>
        ) : null}

        <View style={[styles.encourageBox, { backgroundColor: colors.primarySoft }]}>
          <Text style={[typography.caption, { color: colors.primary }]}>{report.encouragement}</Text>
        </View>
      </Card>

      {/* Completion % breakdowns */}
      {byCategory.length > 0 ? (
        <Card style={styles.section}>
          <Text style={[typography.subheading, { color: colors.text }]}>Category consistency (30d)</Text>
          {byCategory.map((item) => (
            <View key={item.id} style={styles.barItem}>
              <View style={styles.rowBetween}>
                <Text style={[typography.caption, { color: colors.text }]}>{item.label}</Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  {item.rate}% ({item.completed}/{item.scheduled})
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                <View
                  style={[
                    styles.fill,
                    { backgroundColor: item.color ?? colors.primary, width: `${item.rate}%` },
                  ]}
                />
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      {byHabit.length > 0 ? (
        <Card style={styles.section}>
          <Text style={[typography.subheading, { color: colors.text }]}>Habit completion (30d)</Text>
          {byHabit.slice(0, 6).map((item) => (
            <View key={item.id} style={styles.barItem}>
              <View style={styles.rowBetween}>
                <Text style={[typography.caption, { color: colors.text }]} numberOfLines={1}>
                  {item.label}
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>{item.rate}%</Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                <View style={[styles.fill, { backgroundColor: colors.primary, width: `${item.rate}%` }]} />
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      {/* Smart Suggestions + Optional AI Weekly Coach */}
      <Card style={styles.section}>
        <Text style={[typography.subheading, { color: colors.text }]}>Smart suggestions</Text>
        {suggestions.map((s) => (
          <View
            key={s.id}
            style={[styles.suggestionBox, { backgroundColor: colors.surfaceMuted }]}
          >
            <Text style={[typography.caption, { color: colors.text, fontWeight: '600' }]}>
              {s.title}
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>{s.detail}</Text>
          </View>
        ))}

        <Button
          label={coachInsight ? 'Refresh AI Weekly Coach' : 'Ask AI Weekly Coach'}
          variant="secondary"
          loading={coachLoading}
          onPress={() => void handleAskCoach()}
        />

        {coachInsight ? (
          <View style={[styles.suggestionBox, { backgroundColor: colors.primarySoft, gap: 6 }]}>
            <Text style={[typography.caption, { color: colors.primary, fontWeight: '700' }]}>
              {coachInsight.source === 'ai' ? 'AI WEEKLY COACH' : 'COACH SUMMARY (LOCAL)'}
            </Text>
            <Text style={[typography.caption, { color: colors.text }]}>{coachInsight.summary}</Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {coachInsight.encouragement}
            </Text>
            <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>
              Next tiny step: {coachInsight.nextTinyStep}
            </Text>
            {coachInsight.note ? (
              <Text style={[typography.caption, { color: colors.textMuted, fontSize: 11 }]}>
                {coachInsight.note}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Card>

      {/* Milestone Badges */}
      <Card style={styles.section}>
        <Text style={[typography.subheading, { color: colors.text }]}>Milestones & badges</Text>
        <View style={styles.badgeGrid}>
          {badgeStatuses.map((b) => (
            <View
              key={b.code}
              style={[
                styles.badgeItem,
                {
                  backgroundColor: b.unlocked ? colors.primarySoft : colors.surfaceMuted,
                  borderColor: b.unlocked ? colors.primary : colors.border,
                  opacity: b.unlocked ? 1 : 0.72,
                },
              ]}
            >
              <Ionicons
                name={b.icon as keyof typeof Ionicons.glyphMap}
                size={20}
                color={b.unlocked ? colors.primary : colors.textMuted}
              />
              <Text style={[typography.caption, { color: colors.text, fontWeight: '600', textAlign: 'center' }]}>
                {b.title}
              </Text>
              <Text style={[typography.caption, { color: colors.textMuted, fontSize: 11 }]}>
                {b.unlocked ? 'Unlocked' : b.progressText}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.md,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
  },
  section: {
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  graceRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  periodRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  periodChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  kpiRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  kpi: {
    flex: 1,
    alignItems: 'center',
  },
  encourageBox: {
    padding: spacing.md,
    borderRadius: radius.md,
  },
  barItem: {
    gap: 4,
  },
  track: {
    height: 7,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.full,
  },
  suggestionBox: {
    padding: spacing.md,
    borderRadius: radius.md,
    gap: 2,
  },
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  badgeItem: {
    width: '31%',
    minWidth: 96,
    alignItems: 'center',
    gap: 3,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  flex: {
    flex: 1,
  },
});
