import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { useToast } from '@/components/ToastProvider';
import { DURATION_PRESETS, ENERGY_LABELS, PRIORITY_LABELS, SLOT_LABELS } from '@/data/defaults';
import { useData } from '@/store/DataContext';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';
import { EnergyLevel, Priority, RecurrenceFrequency, RecurrenceRule, TimeSlot } from '@/types/models';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function TaskEditorScreen() {
  const { id, goalId: paramGoalId } = useLocalSearchParams<{ id: string; goalId?: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const {
    categories,
    goals,
    tasks,
    getSubtasksForTask,
    saveTask,
    deleteTask,
    restoreTask,
    addSubtask,
    toggleSubtask,
    deleteSubtask,
    todayDateKey,
  } = useData();

  const isNew = !id || id === 'new';
  const existingTask = useMemo(
    () => (isNew ? undefined : tasks.find((t) => t.id === id)),
    [id, isNew, tasks]
  );

  const [title, setTitle] = useState(existingTask?.title ?? '');
  const [notes, setNotes] = useState(existingTask?.notes ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(
    existingTask?.category_id ?? categories[0]?.id ?? null
  );
  const [goalId, setGoalId] = useState<string | null>(
    existingTask?.goal_id ?? (paramGoalId || null)
  );
  const [priority, setPriority] = useState<Priority>(existingTask?.priority ?? 'medium');
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>(
    existingTask?.energy_level ?? 'medium'
  );
  const [estimatedMin, setEstimatedMin] = useState<number>(existingTask?.estimated_min ?? 25);
  const [scheduledDate, setScheduledDate] = useState<string>(
    existingTask?.scheduled_date ?? todayDateKey
  );
  const [scheduledTime, setScheduledTime] = useState<string>(existingTask?.scheduled_time ?? '');
  const [slot, setSlot] = useState<TimeSlot>(existingTask?.slot ?? 'anytime');
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(
    existingTask?.reminder_enabled ?? false
  );
  const [isHabit, setIsHabit] = useState<boolean>(existingTask?.is_habit ?? false);
  const [fallbackTitle, setFallbackTitle] = useState(existingTask?.fallback_title ?? '');
  const [fallbackMin, setFallbackMin] = useState(String(existingTask?.fallback_min ?? 2));

  // Recurrence state
  const existingRule = existingTask?.recurrence_rule ?? null;
  const [freq, setFreq] = useState<'none' | RecurrenceFrequency>(existingRule?.freq ?? 'none');
  const [interval, setInterval] = useState(String(existingRule?.interval ?? 1));
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(existingRule?.daysOfWeek ?? [1, 3, 5]);
  const [dayOfMonth, setDayOfMonth] = useState(
    String(existingRule?.dayOfMonth ?? Number(todayDateKey.split('-')[2]))
  );

  const [draftSubtasks, setDraftSubtasks] = useState<string[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const existingSubtasks = existingTask ? getSubtasksForTask(existingTask.id) : [];

  const toggleDow = (d: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)
    );
  };

  const buildRecurrence = (): RecurrenceRule | null => {
    if (freq === 'none') return null;
    const safeInterval = Math.max(1, Number(interval) || 1);
    return {
      freq,
      interval: safeInterval,
      daysOfWeek: freq === 'weekly' ? (daysOfWeek.length > 0 ? daysOfWeek : [1]) : undefined,
      dayOfMonth: freq === 'monthly' ? Math.min(31, Math.max(1, Number(dayOfMonth) || 1)) : undefined,
      startDate: existingRule?.startDate ?? (scheduledDate || todayDateKey),
    };
  };

  const handleAddSubtask = async () => {
    const trimmed = newSubtask.trim();
    if (!trimmed) return;
    if (existingTask) {
      await addSubtask(existingTask.id, trimmed);
    } else {
      setDraftSubtasks((prev) => [...prev, trimmed]);
    }
    setNewSubtask('');
  };

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Please enter a task title.');
      return;
    }
    if (scheduledTime.trim() && !/^\d{2}:\d{2}$/.test(scheduledTime.trim())) {
      setError('Use HH:mm format for time (for example 06:30 or 18:00).');
      return;
    }
    if (scheduledDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate.trim())) {
      setError('Use YYYY-MM-DD format for date.');
      return;
    }
    setError('');
    setSaving(true);
    const saved = await saveTask({
      id: existingTask?.id,
      title,
      notes,
      category_id: categoryId,
      goal_id: goalId,
      priority,
      energy_level: energyLevel,
      estimated_min: estimatedMin,
      scheduled_date: scheduledDate.trim() || todayDateKey,
      scheduled_time: scheduledTime.trim() || null,
      slot,
      is_habit: isHabit || freq !== 'none',
      fallback_title: fallbackTitle.trim() || null,
      fallback_min: Number(fallbackMin) || 2,
      recurrence_rule: buildRecurrence(),
      reminder_enabled: reminderEnabled,
    });

    if (isNew && draftSubtasks.length > 0) {
      for (const item of draftSubtasks) {
        await addSubtask(saved.id, item);
      }
    }

    setSaving(false);
    router.back();
  };

  const handleDelete = async () => {
    if (!existingTask) return;
    const removed = await deleteTask(existingTask.id);
    router.back();
    if (removed) {
      showToast({
        message: `Deleted "${removed.title}"`,
        onUndo: () => {
          void restoreTask(removed);
        },
      });
    }
  };

  return (
    <Screen maxWidth={680}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={[typography.heading, { color: colors.text }]}>
          {isNew ? 'New task' : 'Edit task'}
        </Text>
        {!isNew && existingTask ? (
          <Pressable
            onPress={() => router.push({ pathname: '/focus', params: { taskId: existingTask.id } })}
            hitSlop={10}
          >
            <Ionicons name="timer-outline" size={24} color={colors.primary} />
          </Pressable>
        ) : (
          <View style={{ width: 26 }} />
        )}
      </View>

      <Card style={styles.section}>
        <Text style={[typography.label, { color: colors.textSecondary }]}>TITLE</Text>
        <TextInput
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            if (error) setError('');
          }}
          placeholder="e.g., Practice React Native for 45 min"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
          ]}
        />
        {error ? <Text style={[typography.caption, { color: colors.danger }]}>{error}</Text> : null}

        <Text style={[typography.label, styles.mt, { color: colors.textSecondary }]}>NOTES</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Context, links, or definition of done..."
          placeholderTextColor={colors.textMuted}
          multiline
          style={[
            styles.input,
            styles.multiline,
            { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
          ]}
        />
      </Card>

      <Card style={styles.section}>
        <Text style={[typography.label, { color: colors.textSecondary }]}>SCHEDULE & REMINDER</Text>
        <View style={styles.fallbackRow}>
          <View style={styles.flex}>
            <Text style={[typography.caption, { color: colors.textMuted }]}>Date (YYYY-MM-DD)</Text>
            <TextInput
              value={scheduledDate}
              onChangeText={setScheduledDate}
              placeholder={todayDateKey}
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
              ]}
            />
          </View>
          <View style={styles.timeCol}>
            <Text style={[typography.caption, { color: colors.textMuted }]}>Time (HH:mm)</Text>
            <TextInput
              value={scheduledTime}
              onChangeText={setScheduledTime}
              placeholder="06:30"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
              ]}
            />
          </View>
        </View>

        <View style={styles.switchRow}>
          <Text style={[typography.body, { color: colors.text }]}>Remind me at scheduled time</Text>
          <Switch value={reminderEnabled} onValueChange={setReminderEnabled} />
        </View>

        <Text style={[typography.label, styles.mt, { color: colors.textSecondary }]}>REPEAT</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {(['none', 'daily', 'weekly', 'monthly', 'custom'] as const).map((item) => {
            const active = freq === item;
            return (
              <Pressable
                key={item}
                onPress={() => setFreq(item)}
                style={[
                  styles.chip,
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
                  {item === 'none' ? 'One-time' : item.charAt(0).toUpperCase() + item.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {freq === 'weekly' ? (
          <View style={styles.daysRow}>
            {DAYS.map((label, idx) => {
              const active = daysOfWeek.includes(idx);
              return (
                <Pressable
                  key={idx}
                  onPress={() => toggleDow(idx)}
                  style={[
                    styles.dayBtn,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceMuted,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: active ? colors.primaryText : colors.textSecondary,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {freq === 'monthly' ? (
          <View style={styles.fallbackRow}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Day of month (1–31):</Text>
            <TextInput
              value={dayOfMonth}
              onChangeText={setDayOfMonth}
              keyboardType="number-pad"
              style={[
                styles.input,
                styles.minInput,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
              ]}
            />
          </View>
        ) : null}

        {freq === 'custom' || freq === 'daily' ? (
          <View style={styles.fallbackRow}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Every N days:</Text>
            <TextInput
              value={interval}
              onChangeText={setInterval}
              keyboardType="number-pad"
              style={[
                styles.input,
                styles.minInput,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
              ]}
            />
          </View>
        ) : null}
      </Card>

      <Card style={styles.section}>
        <Text style={[typography.label, { color: colors.textSecondary }]}>CATEGORY</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {categories.map((cat) => {
            const active = categoryId === cat.id;
            return (
              <Pressable
                key={cat.id}
                onPress={() => setCategoryId(cat.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.surfaceMuted,
                    borderColor: active ? cat.color : colors.border,
                  },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: cat.color }]} />
                <Text
                  style={[
                    typography.caption,
                    { color: active ? colors.text : colors.textSecondary, fontWeight: active ? '600' : '400' },
                  ]}
                >
                  {cat.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {goals.length > 0 ? (
          <>
            <Text style={[typography.label, styles.mt, { color: colors.textSecondary }]}>
              LINK TO LONG-TERM GOAL
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              <Pressable
                onPress={() => setGoalId(null)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: !goalId ? colors.primarySoft : colors.surfaceMuted,
                    borderColor: !goalId ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: !goalId ? colors.primary : colors.textSecondary }]}>
                  None
                </Text>
              </Pressable>
              {goals.map((g) => {
                const active = goalId === g.id;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => setGoalId(g.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.surfaceMuted,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: active ? colors.primary : colors.textSecondary }]}>
                      {g.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : null}

        <Text style={[typography.label, styles.mt, { color: colors.textSecondary }]}>PRIORITY</Text>
        <View style={styles.chipsRow}>
          {(['low', 'medium', 'high'] as Priority[]).map((item) => {
            const active = priority === item;
            return (
              <Pressable
                key={item}
                onPress={() => setPriority(item)}
                style={[
                  styles.chipFlex,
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
                  {PRIORITY_LABELS[item]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[typography.label, styles.mt, { color: colors.textSecondary }]}>ENERGY LEVEL</Text>
        <View style={styles.chipsRow}>
          {(['low', 'medium', 'high'] as EnergyLevel[]).map((item) => {
            const active = energyLevel === item;
            return (
              <Pressable
                key={item}
                onPress={() => setEnergyLevel(item)}
                style={[
                  styles.chipFlex,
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
                  {ENERGY_LABELS[item]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[typography.label, styles.mt, { color: colors.textSecondary }]}>TIME SLOT</Text>
        <View style={styles.chipsRow}>
          {(['morning', 'work', 'evening', 'anytime'] as TimeSlot[]).map((item) => {
            const active = slot === item;
            return (
              <Pressable
                key={item}
                onPress={() => setSlot(item)}
                style={[
                  styles.chipFlex,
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
                  {SLOT_LABELS[item]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[typography.label, styles.mt, { color: colors.textSecondary }]}>
          ESTIMATED DURATION ({estimatedMin} MIN)
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {DURATION_PRESETS.map((min) => {
            const active = estimatedMin === min;
            return (
              <Pressable
                key={min}
                onPress={() => setEstimatedMin(min)}
                style={[
                  styles.chip,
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
                  {min}m
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Card>

      <Card style={styles.section}>
        <View style={styles.switchRow}>
          <View style={styles.switchCopy}>
            <Text style={[typography.subheading, { color: colors.text }]}>Track as consistency habit</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Add a tiny 2-minute fallback so hard days keep your momentum alive.
            </Text>
          </View>
          <Switch value={isHabit || freq !== 'none'} onValueChange={setIsHabit} />
        </View>

        <Text style={[typography.label, styles.mt, { color: colors.textSecondary }]}>
          MINIMUM VIABLE FALLBACK (OPTIONAL)
        </Text>
        <View style={styles.fallbackRow}>
          <TextInput
            value={fallbackTitle}
            onChangeText={setFallbackTitle}
            placeholder="e.g., 5-min stretch or read 2 pages"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              styles.flex,
              { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
            ]}
          />
          <TextInput
            value={fallbackMin}
            onChangeText={setFallbackMin}
            keyboardType="number-pad"
            placeholder="2"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              styles.minInput,
              { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
            ]}
          />
        </View>
      </Card>

      <Card style={styles.section}>
        <Text style={[typography.label, { color: colors.textSecondary }]}>SUB-TASKS / CHECKLIST</Text>
        {existingSubtasks.map((sub) => (
          <View key={sub.id} style={styles.subtaskRow}>
            <Pressable onPress={() => toggleSubtask(sub.id)} hitSlop={8}>
              <Ionicons
                name={sub.is_done ? 'checkbox' : 'square-outline'}
                size={22}
                color={sub.is_done ? colors.success : colors.textMuted}
              />
            </Pressable>
            <Text
              style={[
                typography.body,
                styles.flex,
                {
                  color: sub.is_done ? colors.textMuted : colors.text,
                  textDecorationLine: sub.is_done ? 'line-through' : 'none',
                },
              ]}
            >
              {sub.title}
            </Text>
            <Pressable onPress={() => deleteSubtask(sub.id)} hitSlop={8}>
              <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}

        {draftSubtasks.map((label, idx) => (
          <View key={`${label}-${idx}`} style={styles.subtaskRow}>
            <Ionicons name="square-outline" size={22} color={colors.textMuted} />
            <Text style={[typography.body, styles.flex, { color: colors.text }]}>{label}</Text>
            <Pressable
              onPress={() => setDraftSubtasks((prev) => prev.filter((_, i) => i !== idx))}
              hitSlop={8}
            >
              <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}

        <View style={styles.fallbackRow}>
          <TextInput
            value={newSubtask}
            onChangeText={setNewSubtask}
            onSubmitEditing={handleAddSubtask}
            placeholder="Add a checklist step..."
            placeholderTextColor={colors.textMuted}
            returnKeyType="done"
            style={[
              styles.input,
              styles.flex,
              { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
            ]}
          />
          <Button label="Add" variant="secondary" onPress={handleAddSubtask} />
        </View>
      </Card>

      <View style={styles.actions}>
        <Button label={isNew ? 'Create task' : 'Save changes'} onPress={handleSave} loading={saving} />
        {!isNew ? (
          <Button label="Delete task" variant="danger" onPress={handleDelete} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  section: {
    gap: spacing.sm,
  },
  mt: {
    marginTop: spacing.xs,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
  },
  multiline: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  chipFlex: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  dayBtn: {
    flex: 1,
    aspectRatio: 1,
    maxWidth: 44,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  switchCopy: {
    flex: 1,
    gap: 2,
  },
  fallbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  timeCol: {
    width: 112,
  },
  minInput: {
    width: 68,
    textAlign: 'center',
  },
  subtaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  flex: {
    flex: 1,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
