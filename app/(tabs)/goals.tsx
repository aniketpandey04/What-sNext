import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { useToast } from '@/components/ToastProvider';
import { useData } from '@/store/DataContext';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';

export default function GoalsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { goals, tasks, instances, categories, saveGoal, deleteGoal, addQuickTask } = useData();

  const [title, setTitle] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [quickTaskDraft, setQuickTaskDraft] = useState<Record<string, string>>({});

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const handleCreateGoal = async () => {
    if (!title.trim()) return;
    await saveGoal({
      title,
      target_date: targetDate.trim() || null,
    });
    setTitle('');
    setTargetDate('');
    showToast({ message: 'Goal created. Break it into small daily steps!' });
  };

  const handleAddStep = async (goalId: string) => {
    const step = (quickTaskDraft[goalId] ?? '').trim();
    if (!step) return;
    await addQuickTask(step, 'medium', goalId);
    setQuickTaskDraft((prev) => ({ ...prev, [goalId]: '' }));
    showToast({ message: `Linked "${step}" to goal.` });
  };

  return (
    <Screen>
      <Text style={[typography.title, { color: colors.text }]}>Goals</Text>
      <Text style={[typography.caption, { color: colors.textSecondary }]}>
        Turn big long-term ambitions into small repeatable actions you can complete today.
      </Text>

      <Card style={styles.formCard}>
        <Text style={[typography.label, { color: colors.textSecondary }]}>NEW LONG-TERM GOAL</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="e.g., Become strong in system design"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
          ]}
        />
        <View style={styles.formRow}>
          <TextInput
            value={targetDate}
            onChangeText={setTargetDate}
            placeholder="Target YYYY-MM-DD (optional)"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              styles.flex,
              { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
            ]}
          />
          <Button label="Add goal" onPress={handleCreateGoal} />
        </View>
      </Card>

      {goals.length === 0 ? (
        <Card muted style={styles.emptyCard}>
          <Ionicons name="flag-outline" size={28} color={colors.primary} />
          <Text style={[typography.heading, { color: colors.text }]}>No goals yet</Text>
          <Text style={[typography.body, { color: colors.textSecondary, textAlign: 'center' }]}>
            Create 1–3 focused goals above so your daily tasks connect to long-term growth.
          </Text>
        </Card>
      ) : (
        goals.map((goal) => {
          const linked = tasks.filter((t) => t.goal_id === goal.id);
          const doneIds = new Set(instances.filter((i) => i.status === 'done').map((i) => i.task_id));
          const doneCount = linked.filter((t) => doneIds.has(t.id)).length;
          const pct = linked.length > 0 ? Math.round((doneCount / linked.length) * 100) : 0;
          const cat = goal.category_id ? categoryById.get(goal.category_id) : undefined;

          return (
            <Card key={goal.id} style={styles.goalCard}>
              <View style={styles.goalTop}>
                <View style={styles.flex}>
                  <View style={styles.goalMeta}>
                    {cat ? <View style={[styles.dot, { backgroundColor: cat.color }]} /> : null}
                    <Text style={[typography.caption, { color: colors.textMuted }]}>
                      {goal.target_date ? `Target ${goal.target_date}` : 'Open-ended'}
                    </Text>
                  </View>
                  <Text style={[typography.heading, { color: colors.text }]}>{goal.title}</Text>
                </View>
                <Pressable onPress={() => void deleteGoal(goal.id)} hitSlop={10}>
                  <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                </Pressable>
              </View>

              <View style={styles.progressRow}>
                <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                  <View
                    style={[styles.fill, { backgroundColor: colors.primary, width: `${pct}%` }]}
                  />
                </View>
                <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
                  {pct}% ({doneCount}/{linked.length})
                </Text>
              </View>

              {linked.map((task) => (
                <Pressable
                  key={task.id}
                  onPress={() => router.push(`/task/${task.id}`)}
                  style={styles.linkedRow}
                >
                  <Ionicons
                    name={doneIds.has(task.id) ? 'checkmark-circle' : 'ellipse-outline'}
                    size={16}
                    color={doneIds.has(task.id) ? colors.success : colors.textMuted}
                  />
                  <Text style={[typography.caption, { color: colors.text, flex: 1 }]}>
                    {task.title}
                  </Text>
                </Pressable>
              ))}

              <View style={styles.formRow}>
                <TextInput
                  value={quickTaskDraft[goal.id] ?? ''}
                  onChangeText={(v) => setQuickTaskDraft((prev) => ({ ...prev, [goal.id]: v }))}
                  onSubmitEditing={() => void handleAddStep(goal.id)}
                  placeholder="Add smaller task for this goal..."
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    styles.flex,
                    { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
                  ]}
                />
                <Button
                  label="Link"
                  variant="secondary"
                  onPress={() => void handleAddStep(goal.id)}
                />
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  formCard: {
    gap: spacing.sm,
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  emptyCard: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  goalCard: {
    gap: spacing.sm,
  },
  goalTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  goalMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  track: {
    flex: 1,
    height: 8,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.full,
  },
  linkedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 2,
  },
  flex: {
    flex: 1,
  },
});
