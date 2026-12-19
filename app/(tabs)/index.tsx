import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { TaskRow } from '@/components/TaskRow';
import { useToast } from '@/components/ToastProvider';
import { SLOT_LABELS } from '@/data/defaults';
import { getQuoteForDate } from '@/data/motivation';
import { BUILTIN_ROUTINES } from '@/data/routines';
import { formatDisplayDate, getGreeting } from '@/lib/dates';
import { getTasksForDate } from '@/services/recurrence';
import { useAuth } from '@/store/AuthContext';
import { useData } from '@/store/DataContext';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';
import { EnergyLevel, TimeSlot } from '@/types/models';

type EnergyFilter = 'all' | EnergyLevel;
const SLOT_ORDER: TimeSlot[] = ['morning', 'work', 'evening', 'anytime'];

export default function TodayScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { profile, isGuest } = useAuth();
  const { showToast } = useToast();
  const {
    categories,
    tasks,
    todayDateKey,
    pendingSyncCount,
    streaks,
    carryoverItems,
    getSubtasksForTask,
    getInstanceForDate,
    getReflectionForDate,
    addQuickTask,
    toggleTaskCompletion,
    restoreInstance,
    carryOverTaskToToday,
    skipCarryoverTask,
    applyRoutineTemplate,
  } = useData();

  const [quickTitle, setQuickTitle] = useState('');
  const [energyFilter, setEnergyFilter] = useState<EnergyFilter>('all');

  const tz = profile?.timezone;
  const greeting = getGreeting(tz);
  const dateLabel = formatDisplayDate(todayDateKey);
  const quote = getQuoteForDate(todayDateKey);
  const reflection = getReflectionForDate(todayDateKey);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const todayTasks = useMemo(() => {
    const scheduled = getTasksForDate(tasks, todayDateKey);
    if (energyFilter === 'all') return scheduled;
    return scheduled.filter((t) => t.energy_level === energyFilter);
  }, [energyFilter, tasks, todayDateKey]);

  const groupedBySlot = useMemo(() => {
    return SLOT_ORDER.map((slot) => ({
      slot,
      items: todayTasks.filter((t) => t.slot === slot),
    })).filter((g) => g.items.length > 0);
  }, [todayTasks]);

  const completedCount = useMemo(
    () => todayTasks.filter((t) => getInstanceForDate(t.id, todayDateKey)?.status === 'done').length,
    [getInstanceForDate, todayDateKey, todayTasks]
  );

  const progressRatio = todayTasks.length > 0 ? completedCount / todayTasks.length : 0;

  const handleQuickAdd = async () => {
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    setQuickTitle('');
    await addQuickTask(trimmed, energyFilter === 'all' ? 'medium' : energyFilter);
    showToast({ message: `Added "${trimmed}"` });
  };

  const handleToggle = async (taskId: string, title: string, asFallback = false) => {
    const { prevInstance, nextInstance } = await toggleTaskCompletion(taskId, todayDateKey, {
      asFallback,
    });
    const label =
      nextInstance.status === 'done'
        ? asFallback
          ? `Minimum win logged for "${title}"`
          : `Completed "${title}"`
        : `Reopened "${title}"`;
    showToast({
      message: label,
      onUndo: () => {
        void restoreInstance(taskId, todayDateKey, prevInstance);
      },
    });
  };

  const handleApplyRoutine = async (routineId: string, name: string) => {
    const added = await applyRoutineTemplate(routineId);
    showToast({
      message:
        added > 0
          ? `Added ${added} task${added > 1 ? 's' : ''} from ${name}.`
          : `${name} tasks are already in your plan.`,
    });
  };

  return (
    <Screen>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={[typography.label, { color: colors.primary }]}>{dateLabel.toUpperCase()}</Text>
          <Text style={[typography.title, { color: colors.text }]}>
            {greeting}
            {profile?.display_name ? `, ${profile.display_name}` : ''}
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {isGuest
              ? 'Offline-first mode · Saved locally'
              : pendingSyncCount > 0
              ? `Cloud sync · ${pendingSyncCount} pending`
              : 'Synced with Supabase'}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityLabel="Open Focus Timer"
            onPress={() => router.push('/focus')}
            style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="timer-outline" size={20} color={colors.primary} />
          </Pressable>
          <Pressable
            accessibilityLabel="Create new task"
            onPress={() => router.push('/task/new')}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="add" size={24} color={colors.primaryText} />
          </Pressable>
        </View>
      </View>

      {/* Streak & Quote calm banner */}
      <Card muted style={styles.quoteCard}>
        <View style={styles.quoteTop}>
          <View style={[styles.streakPill, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="flame-outline" size={14} color={colors.primary} />
            <Text style={[styles.streakText, { color: colors.primary }]}>
              {streaks.currentStreak}d streak · {profile?.streak_freezes_available ?? 0} freeze
            </Text>
          </View>
          <Pressable onPress={() => router.push('/progress')}>
            <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>
              Stats →
            </Text>
          </Pressable>
        </View>
        <Text style={[typography.body, styles.quoteText, { color: colors.textSecondary }]}>
          “{quote.text}”
        </Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>— {quote.author}</Text>
      </Card>

      {/* Unfinished carryover banner */}
      {carryoverItems.length > 0 ? (
        <Card style={styles.carryCard}>
          <View style={styles.carryHeader}>
            <Ionicons name="arrow-redo-outline" size={18} color={colors.warning} />
            <Text style={[typography.subheading, { color: colors.text, flex: 1 }]}>
              {carryoverItems.length} unfinished task{carryoverItems.length > 1 ? 's' : ''} from earlier
            </Text>
          </View>
          {carryoverItems.slice(0, 2).map((item) => (
            <View key={item.task.id} style={styles.carryItem}>
              <View style={styles.flex}>
                <Text style={[typography.caption, { color: colors.text, fontWeight: '600' }]}>
                  {item.task.title}
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  {item.fromDate} ({item.daysOverdue}d ago)
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  void carryOverTaskToToday(item.task.id, item.fromDate);
                  showToast({ message: `Moved "${item.task.title}" to today.` });
                }}
                style={[styles.carryBtn, { backgroundColor: colors.primarySoft }]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.primary }}>Move</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void skipCarryoverTask(item.task.id, item.fromDate);
                  showToast({ message: `Skipped "${item.task.title}".` });
                }}
                style={[styles.carryBtn, { backgroundColor: colors.surfaceMuted }]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textMuted }}>Skip</Text>
              </Pressable>
            </View>
          ))}
        </Card>
      ) : null}

      {/* Quick-capture bar */}
      <Card style={styles.quickCard}>
        <View style={styles.quickRow}>
          <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
          <TextInput
            value={quickTitle}
            onChangeText={setQuickTitle}
            onSubmitEditing={handleQuickAdd}
            returnKeyType="done"
            placeholder="Quick capture a task or habit..."
            placeholderTextColor={colors.textMuted}
            style={[styles.quickInput, { color: colors.text }]}
          />
          {quickTitle.trim().length > 0 ? (
            <Pressable
              onPress={handleQuickAdd}
              style={[styles.quickSend, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.quickSendText, { color: colors.primaryText }]}>Add</Text>
            </Pressable>
          ) : null}
        </View>
      </Card>

      {/* Progress summary */}
      <Card style={styles.progressCard}>
        <View style={styles.progressHeader}>
          <Text style={[typography.subheading, { color: colors.text }]}>Today's progress</Text>
          <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
            {completedCount}/{todayTasks.length} done ({Math.round(progressRatio * 100)}%)
          </Text>
        </View>
        <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
          <View
            style={[
              styles.progressFill,
              { backgroundColor: colors.primary, width: `${Math.round(progressRatio * 100)}%` },
            ]}
          />
        </View>
      </Card>

      {/* Energy filter */}
      <View style={styles.filters}>
        {(['all', 'low', 'medium', 'high'] as EnergyFilter[]).map((item) => {
          const active = energyFilter === item;
          const label =
            item === 'all' ? 'All' : item === 'low' ? 'Low' : item === 'medium' ? 'Steady' : 'High';
          return (
            <Pressable
              key={item}
              onPress={() => setEnergyFilter(item)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? colors.primarySoft : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color: active ? colors.primary : colors.textSecondary,
                    fontWeight: active ? '600' : '400',
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Routine template strip */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.routineRow}>
        {BUILTIN_ROUTINES.map((routine) => (
          <Pressable
            key={routine.id}
            onPress={() => void handleApplyRoutine(routine.id, routine.name)}
            style={[
              styles.routineChip,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons name="albums-outline" size={14} color={colors.primary} />
            <Text style={[typography.caption, { color: colors.text, fontWeight: '600' }]}>
              + {routine.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Tasks grouped by daily slot */}
      {groupedBySlot.length === 0 ? (
        <Card muted style={styles.emptyCard}>
          <Ionicons name="leaf-outline" size={28} color={colors.primary} />
          <Text style={[typography.heading, { color: colors.text }]}>A calm blank slate</Text>
          <Text style={[typography.body, styles.emptyCopy, { color: colors.textSecondary }]}>
            Add a task above, tap a routine template to load your day in one tap, or press + for recurrence & checklists.
          </Text>
        </Card>
      ) : (
        <View style={styles.groups}>
          {groupedBySlot.map((group) => (
            <View key={group.slot} style={styles.group}>
              <Text style={[typography.label, { color: colors.textMuted }]}>
                {SLOT_LABELS[group.slot].toUpperCase()}
              </Text>
              {group.items.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  category={task.category_id ? categoryById.get(task.category_id) : undefined}
                  subtasks={getSubtasksForTask(task.id)}
                  instance={getInstanceForDate(task.id, todayDateKey)}
                  onToggleDone={() => handleToggle(task.id, task.title, false)}
                  onToggleFallback={
                    task.fallback_title ? () => handleToggle(task.id, task.title, true) : undefined
                  }
                  onStartFocus={() =>
                    router.push({ pathname: '/focus', params: { taskId: task.id } })
                  }
                  onPress={() => router.push(`/task/${task.id}`)}
                />
              ))}
            </View>
          ))}
        </View>
      )}

      {/* Evening Check-in & Journal entry */}
      <Card style={styles.checkinCard}>
        <View style={styles.checkinCopy}>
          <Text style={[typography.subheading, { color: colors.text }]}>
            {reflection ? 'Evening reflection saved' : 'Evening check-in & journal'}
          </Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]} numberOfLines={2}>
            {reflection?.note
              ? `“${reflection.note}”`
              : 'Close the day gently: log your mood, one short note, or use a Streak Freeze.'}
          </Text>
        </View>
        <Button
          label={reflection ? 'Edit note' : 'Check in'}
          variant="secondary"
          onPress={() => router.push('/checkin')}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  headerActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: 6,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quoteCard: {
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  quoteTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  streakText: {
    fontSize: 12,
    fontWeight: '600',
  },
  quoteText: {
    fontStyle: 'italic',
  },
  carryCard: {
    gap: spacing.sm,
  },
  carryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  carryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  carryBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  quickCard: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  quickInput: {
    flex: 1,
    minHeight: 38,
    fontSize: 15,
  },
  quickSend: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  quickSendText: {
    fontSize: 13,
    fontWeight: '600',
  },
  progressCard: {
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressTrack: {
    height: 8,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.full,
  },
  filters: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  filterChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  routineRow: {
    gap: spacing.sm,
  },
  routineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  groups: {
    gap: spacing.md,
  },
  group: {
    gap: spacing.sm,
  },
  emptyCard: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  emptyCopy: {
    textAlign: 'center',
    maxWidth: 360,
  },
  checkinCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  checkinCopy: {
    flex: 1,
    gap: 2,
  },
  flex: {
    flex: 1,
  },
});
