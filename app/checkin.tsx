import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { useToast } from '@/components/ToastProvider';
import { MISSED_DAY_ENCOURAGEMENTS } from '@/data/motivation';
import { useAuth } from '@/store/AuthContext';
import { useData } from '@/store/DataContext';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';
import { Mood } from '@/types/models';

const MOODS: { value: Mood; label: string; icon: string }[] = [
  { value: 'great', label: 'Great', icon: 'sunny-outline' },
  { value: 'good', label: 'Good', icon: 'happy-outline' },
  { value: 'okay', label: 'Okay', icon: 'remove-circle-outline' },
  { value: 'low', label: 'Low', icon: 'cloudy-outline' },
  { value: 'tough', label: 'Tough', icon: 'rainy-outline' },
];

export default function CheckinScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const {
    todayDateKey,
    summaries,
    carryoverItems,
    graceDays,
    getReflectionForDate,
    saveReflection,
    toggleGraceDay,
    carryOverTaskToToday,
  } = useData();

  const existing = getReflectionForDate(todayDateKey);
  const [mood, setMood] = useState<Mood | null>(existing?.mood ?? null);
  const [note, setNote] = useState(existing?.note ?? '');
  const [saving, setSaving] = useState(false);

  const todaySummary = summaries[summaries.length - 1];
  const todayGrace = graceDays.find((g) => g.local_date === todayDateKey);
  const encouragement =
    MISSED_DAY_ENCOURAGEMENTS[todayDateKey.charCodeAt(todayDateKey.length - 1) % MISSED_DAY_ENCOURAGEMENTS.length];

  const handleSave = async () => {
    setSaving(true);
    await saveReflection(todayDateKey, mood, note);
    setSaving(false);
    showToast({ message: 'Daily reflection saved. Rest well.' });
    router.back();
  };

  const handleGrace = async (type: 'skip' | 'freeze') => {
    const res = await toggleGraceDay(todayDateKey, type, 'Evening check-in');
    showToast({ message: res.message });
  };

  return (
    <Screen maxWidth={620}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={[typography.heading, { color: colors.text }]}>Evening Check-in</Text>
        <View style={{ width: 26 }} />
      </View>

      <Card style={styles.section}>
        <Text style={[typography.label, { color: colors.primary }]}>TODAY'S SUMMARY</Text>
        <Text style={[typography.heading, { color: colors.text }]}>
          {todaySummary?.doneCount ?? 0} of {todaySummary?.scheduledCount ?? 0} completed
        </Text>
        <Text style={[typography.body, { color: colors.textSecondary }]}>
          {todaySummary && todaySummary.doneCount > 0
            ? `You showed up today${
                todaySummary.fallbackCount > 0
                  ? ` (including ${todaySummary.fallbackCount} minimum win${todaySummary.fallbackCount > 1 ? 's' : ''})`
                  : ''
              }. Consistency compounds quietly.`
            : encouragement}
        </Text>
      </Card>

      <Card style={styles.section}>
        <Text style={[typography.label, { color: colors.textSecondary }]}>HOW DID TODAY FEEL?</Text>
        <View style={styles.moodRow}>
          {MOODS.map((m) => {
            const active = mood === m.value;
            return (
              <Pressable
                key={m.value}
                onPress={() => setMood(m.value)}
                style={[
                  styles.moodChip,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.surfaceMuted,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={m.icon as keyof typeof Ionicons.glyphMap}
                  size={20}
                  color={active ? colors.primary : colors.textSecondary}
                />
                <Text
                  style={[
                    typography.caption,
                    { color: active ? colors.primary : colors.textSecondary, fontWeight: active ? '600' : '400' },
                  ]}
                >
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[typography.label, styles.mt, { color: colors.textSecondary }]}>
          DAILY REFLECTION / JOURNAL
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="One win, one lesson, or what will make tomorrow calmer..."
          placeholderTextColor={colors.textMuted}
          multiline
          style={[
            styles.journal,
            { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
          ]}
        />
        <Button label="Save reflection" onPress={handleSave} loading={saving} />
      </Card>

      <Card style={styles.section}>
        <Text style={[typography.subheading, { color: colors.text }]}>Need a grace day?</Text>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          Streak freezes available: {profile?.streak_freezes_available ?? 0}. Use one when life gets heavy so a single tough day never resets your momentum.
        </Text>
        <View style={styles.graceRow}>
          <Button
            label={todayGrace?.type === 'freeze' ? 'Remove freeze' : 'Use Streak Freeze'}
            variant="secondary"
            onPress={() => void handleGrace('freeze')}
            style={styles.flex}
          />
          <Button
            label={todayGrace?.type === 'skip' ? 'Remove skip' : 'Planned Skip Day'}
            variant="secondary"
            onPress={() => void handleGrace('skip')}
            style={styles.flex}
          />
        </View>
      </Card>

      {carryoverItems.length > 0 ? (
        <Card style={styles.section}>
          <Text style={[typography.subheading, { color: colors.text }]}>
            Unfinished earlier tasks ({carryoverItems.length})
          </Text>
          {carryoverItems.slice(0, 4).map((item) => (
            <View key={item.task.id} style={styles.carryRow}>
              <View style={styles.flex}>
                <Text style={[typography.body, { color: colors.text }]}>{item.task.title}</Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  From {item.fromDate} ({item.daysOverdue}d ago)
                </Text>
              </View>
              <Button
                label="Carry over"
                variant="secondary"
                onPress={() => {
                  void carryOverTaskToToday(item.task.id, item.fromDate);
                  showToast({ message: `Moved "${item.task.title}" to today.` });
                }}
              />
            </View>
          ))}
        </Card>
      ) : null}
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
  moodRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  moodChip: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  mt: {
    marginTop: spacing.xs,
  },
  journal: {
    minHeight: 110,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  graceRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  carryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  flex: {
    flex: 1,
  },
});
