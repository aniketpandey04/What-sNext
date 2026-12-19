import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatRecurrenceLabel } from '@/services/recurrence';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';
import { Category, Subtask, Task, TaskInstance } from '@/types/models';

interface TaskRowProps {
  task: Task;
  category?: Category;
  subtasks: Subtask[];
  instance?: TaskInstance;
  onToggleDone: () => void;
  onToggleFallback?: () => void;
  onStartFocus?: () => void;
  onPress: () => void;
}

export function TaskRow({
  task,
  category,
  subtasks,
  instance,
  onToggleDone,
  onToggleFallback,
  onStartFocus,
  onPress,
}: TaskRowProps) {
  const { colors } = useTheme();
  const isDone = instance?.status === 'done';
  const isFallbackDone = isDone && Boolean(instance?.completed_as_fallback);
  const doneSubs = subtasks.filter((s) => s.is_done).length;

  const priorityColor =
    task.priority === 'high'
      ? colors.danger
      : task.priority === 'medium'
      ? colors.warning
      : colors.textMuted;

  const energyIcon =
    task.energy_level === 'high'
      ? 'flash-outline'
      : task.energy_level === 'low'
      ? 'leaf-outline'
      : 'radio-button-on-outline';

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: isDone ? colors.successSoft : colors.border,
          opacity: isDone ? 0.78 : 1,
        },
      ]}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isDone }}
        onPress={onToggleDone}
        hitSlop={10}
        style={[
          styles.checkbox,
          {
            borderColor: isDone ? (isFallbackDone ? colors.warning : colors.success) : colors.border,
            backgroundColor: isDone ? (isFallbackDone ? colors.warning : colors.success) : 'transparent',
          },
        ]}
      >
        {isDone ? (
          <Ionicons name={isFallbackDone ? 'remove' : 'checkmark'} size={15} color="#FFFFFF" />
        ) : null}
      </Pressable>

      <Pressable style={styles.content} onPress={onPress}>
        <View style={styles.titleRow}>
          <Text
            style={[
              typography.subheading,
              styles.title,
              {
                color: isDone ? colors.textMuted : colors.text,
                textDecorationLine: isDone ? 'line-through' : 'none',
              },
            ]}
            numberOfLines={2}
          >
            {task.title}
          </Text>
          {task.scheduled_time ? (
            <View style={[styles.timeBadge, { backgroundColor: colors.surfaceMuted }]}>
              <Text style={[styles.timeText, { color: colors.textSecondary }]}>
                {task.scheduled_time}
              </Text>
            </View>
          ) : null}
          {task.is_habit ? (
            <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
              <Text style={[styles.badgeText, { color: colors.primary }]}>Habit</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.meta}>
          {category ? (
            <View style={styles.metaItem}>
              <View style={[styles.dot, { backgroundColor: category.color }]} />
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                {category.name}
              </Text>
            </View>
          ) : null}

          <View style={styles.metaItem}>
            <View style={[styles.dot, { backgroundColor: priorityColor }]} />
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {task.priority}
            </Text>
          </View>

          <View style={styles.metaItem}>
            <Ionicons name={energyIcon} size={12} color={colors.textMuted} />
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {instance?.actual_min ? `${instance.actual_min}/${task.estimated_min}m` : `${task.estimated_min}m`}
            </Text>
          </View>

          {task.recurrence_rule ? (
            <View style={styles.metaItem}>
              <Ionicons name="repeat-outline" size={12} color={colors.textMuted} />
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                {formatRecurrenceLabel(task.recurrence_rule)}
              </Text>
            </View>
          ) : null}

          {task.reminder_enabled && task.scheduled_time ? (
            <Ionicons name="notifications-outline" size={12} color={colors.primary} />
          ) : null}

          {subtasks.length > 0 ? (
            <View style={styles.metaItem}>
              <Ionicons name="checkbox-outline" size={12} color={colors.textMuted} />
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                {doneSubs}/{subtasks.length}
              </Text>
            </View>
          ) : null}

          {isFallbackDone ? (
            <Text style={[typography.caption, { color: colors.warning, fontWeight: '600' }]}>
              Min win
            </Text>
          ) : null}
        </View>

        {task.fallback_title && !isDone && onToggleFallback ? (
          <Pressable
            onPress={onToggleFallback}
            hitSlop={6}
            style={[styles.fallbackChip, { backgroundColor: colors.warningSoft }]}
          >
            <Ionicons name="sparkles-outline" size={12} color={colors.warning} />
            <Text style={[styles.fallbackText, { color: colors.warning }]} numberOfLines={1}>
              2-min fallback: {task.fallback_title} ({task.fallback_min ?? 2}m)
            </Text>
          </Pressable>
        ) : null}
      </Pressable>

      {!isDone && onStartFocus ? (
        <Pressable
          accessibilityLabel={`Start focus timer for ${task.title}`}
          onPress={onStartFocus}
          hitSlop={8}
          style={[styles.focusBtn, { backgroundColor: colors.surfaceMuted }]}
        >
          <Ionicons name="timer-outline" size={18} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  content: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    flexShrink: 1,
    marginRight: spacing.xs,
  },
  timeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  timeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  fallbackChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    marginTop: 2,
  },
  fallbackText: {
    fontSize: 12,
    fontWeight: '500',
  },
  focusBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
