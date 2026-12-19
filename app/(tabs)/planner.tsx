import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { TaskRow } from '@/components/TaskRow';
import { useToast } from '@/components/ToastProvider';
import { SLOT_LABELS } from '@/data/defaults';
import { addDaysToKey, dayOfWeekFromKey, formatDisplayDate } from '@/lib/dates';
import { getTasksForDate } from '@/services/recurrence';
import { useData } from '@/store/DataContext';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';
import { TimeSlot } from '@/types/models';

type PlannerView = 'day' | 'week' | 'month';
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const SLOTS: TimeSlot[] = ['morning', 'work', 'evening', 'anytime'];

export default function PlannerScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const {
    categories,
    tasks,
    todayDateKey,
    getSubtasksForTask,
    getInstanceForDate,
    toggleTaskCompletion,
    restoreInstance,
  } = useData();

  const [view, setView] = useState<PlannerView>('day');
  const [selectedDate, setSelectedDate] = useState(todayDateKey);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const dayTasks = useMemo(() => getTasksForDate(tasks, selectedDate), [selectedDate, tasks]);

  const weekDates = useMemo(() => {
    const startOffset = -dayOfWeekFromKey(selectedDate);
    return Array.from({ length: 7 }, (_, i) => addDaysToKey(selectedDate, startOffset + i));
  }, [selectedDate]);

  const monthCells = useMemo(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    const firstKey = `${y}-${String(m).padStart(2, '0')}-01`;
    const leadingBlanks = dayOfWeekFromKey(firstKey);
    const totalDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells: (string | null)[] = Array.from({ length: leadingBlanks }, () => null);
    for (let d = 1; d <= totalDays; d += 1) {
      cells.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [selectedDate]);

  const monthLabel = useMemo(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(Date.UTC(y, m - 1, 1))
    );
  }, [selectedDate]);

  const handleToggle = async (taskId: string, title: string) => {
    const { prevInstance, nextInstance } = await toggleTaskCompletion(taskId, selectedDate);
    showToast({
      message:
        nextInstance.status === 'done'
          ? `Completed "${title}"`
          : `Reopened "${title}"`,
      onUndo: () => {
        void restoreInstance(taskId, selectedDate, prevInstance);
      },
    });
  };

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Text style={[typography.title, { color: colors.text }]}>Planner</Text>
        <Pressable
          onPress={() => setSelectedDate(todayDateKey)}
          style={[styles.todayBtn, { backgroundColor: colors.primarySoft }]}
        >
          <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>Today</Text>
        </Pressable>
      </View>

      <View style={styles.switchRow}>
        {(['day', 'week', 'month'] as PlannerView[]).map((item) => {
          const active = view === item;
          return (
            <Pressable
              key={item}
              onPress={() => setView(item)}
              style={[
                styles.switchChip,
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
                {item.charAt(0).toUpperCase() + item.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Date navigator */}
      <Card style={styles.navCard}>
        <Pressable
          onPress={() =>
            setSelectedDate(addDaysToKey(selectedDate, view === 'month' ? -30 : view === 'week' ? -7 : -1))
          }
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <Text style={[typography.subheading, { color: colors.text }]}>
          {view === 'month' ? monthLabel : formatDisplayDate(selectedDate)}
        </Text>
        <Pressable
          onPress={() =>
            setSelectedDate(addDaysToKey(selectedDate, view === 'month' ? 30 : view === 'week' ? 7 : 1))
          }
          hitSlop={10}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </Pressable>
      </Card>

      {view === 'week' ? (
        <View style={styles.weekGrid}>
          {weekDates.map((dKey) => {
            const count = getTasksForDate(tasks, dKey).length;
            const active = dKey === selectedDate;
            const isToday = dKey === todayDateKey;
            return (
              <Pressable
                key={dKey}
                onPress={() => setSelectedDate(dKey)}
                style={[
                  styles.weekCell,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.surface,
                    borderColor: active ? colors.primary : isToday ? colors.primarySoft : colors.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: colors.textMuted, fontSize: 11 }]}>
                  {WEEKDAYS[dayOfWeekFromKey(dKey)]}
                </Text>
                <Text
                  style={[
                    typography.subheading,
                    { color: active ? colors.primary : colors.text },
                  ]}
                >
                  {Number(dKey.slice(8))}
                </Text>
                <View
                  style={[
                    styles.countDot,
                    { backgroundColor: count > 0 ? colors.primary : 'transparent' },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {view === 'month' ? (
        <Card style={styles.monthCard}>
          <View style={styles.monthHeaderRow}>
            {WEEKDAYS.map((w, idx) => (
              <Text
                key={idx}
                style={[typography.caption, styles.monthWeekday, { color: colors.textMuted }]}
              >
                {w}
              </Text>
            ))}
          </View>
          <View style={styles.monthGrid}>
            {monthCells.map((cell, idx) => {
              if (!cell) return <View key={`blank-${idx}`} style={styles.monthCell} />;
              const count = getTasksForDate(tasks, cell).length;
              const active = cell === selectedDate;
              const isToday = cell === todayDateKey;
              return (
                <Pressable
                  key={cell}
                  onPress={() => setSelectedDate(cell)}
                  style={[
                    styles.monthCell,
                    {
                      backgroundColor: active
                        ? colors.primary
                        : isToday
                        ? colors.primarySoft
                        : 'transparent',
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: active || isToday ? '700' : '400',
                      color: active ? colors.primaryText : colors.text,
                    }}
                  >
                    {Number(cell.slice(8))}
                  </Text>
                  <View
                    style={[
                      styles.monthDot,
                      {
                        backgroundColor:
                          count === 0
                            ? 'transparent'
                            : active
                            ? colors.primaryText
                            : colors.primary,
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        </Card>
      ) : null}

      {/* Schedule list for selected date */}
      <Text style={[typography.label, { color: colors.textMuted }]}>
        SCHEDULE FOR {formatDisplayDate(selectedDate).toUpperCase()} ({dayTasks.length})
      </Text>

      {dayTasks.length === 0 ? (
        <Card muted>
          <Text style={[typography.body, { color: colors.textSecondary, textAlign: 'center' }]}>
            No tasks scheduled for this day.
          </Text>
        </Card>
      ) : (
        <View style={styles.slotsList}>
          {SLOTS.map((slot) => {
            const slotItems = dayTasks.filter((t) => t.slot === slot);
            if (slotItems.length === 0) return null;
            return (
              <View key={slot} style={styles.slotGroup}>
                <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>
                  {SLOT_LABELS[slot]}
                </Text>
                {slotItems.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    category={task.category_id ? categoryById.get(task.category_id) : undefined}
                    subtasks={getSubtasksForTask(task.id)}
                    instance={getInstanceForDate(task.id, selectedDate)}
                    onToggleDone={() => handleToggle(task.id, task.title)}
                    onStartFocus={() =>
                      router.push({ pathname: '/focus', params: { taskId: task.id } })
                    }
                    onPress={() => router.push(`/task/${task.id}`)}
                  />
                ))}
              </View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
  },
  todayBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  switchRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  switchChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  weekGrid: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  weekCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  countDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 2,
  },
  monthCard: {
    gap: spacing.sm,
    padding: spacing.md,
  },
  monthHeaderRow: {
    flexDirection: 'row',
  },
  monthWeekday: {
    flex: 1,
    textAlign: 'center',
    fontWeight: '600',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  monthCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  monthDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  slotsList: {
    gap: spacing.md,
  },
  slotGroup: {
    gap: spacing.sm,
  },
});
