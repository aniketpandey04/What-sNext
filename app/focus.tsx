import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { useToast } from '@/components/ToastProvider';
import { useData } from '@/store/DataContext';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';
import { FocusMode } from '@/types/models';

const PRESETS = [
  { id: 'pomodoro', label: 'Pomodoro 25m', mode: 'pomodoro' as FocusMode, minutes: 25 },
  { id: 'sprint', label: 'Sprint 15m', mode: 'custom' as FocusMode, minutes: 15 },
  { id: 'deep', label: 'Deep 50m', mode: 'custom' as FocusMode, minutes: 50 },
  { id: 'stopwatch', label: 'Stopwatch', mode: 'stopwatch' as FocusMode, minutes: 0 },
];

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function FocusScreen() {
  const params = useLocalSearchParams<{ taskId?: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { tasks, focusSessions, logFocusSession } = useData();

  const [selectedPresetId, setSelectedPresetId] = useState('pomodoro');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(params.taskId ?? null);
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const startedAtRef = useRef<string | null>(null);
  const tickBaseRef = useRef<number | null>(null);
  const baseElapsedRef = useRef(0);

  const preset = useMemo(
    () => PRESETS.find((p) => p.id === selectedPresetId) ?? PRESETS[0],
    [selectedPresetId]
  );

  const targetSec = preset.mode === 'stopwatch' ? 0 : preset.minutes * 60;
  const displaySec =
    preset.mode === 'stopwatch' ? elapsedSec : Math.max(0, targetSec - elapsedSec);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [selectedTaskId, tasks]
  );

  const handleFinish = async (autoFinished = false) => {
    setRunning(false);
    const totalMinutes = Math.max(1, Math.round(elapsedSec / 60));
    const startedAtUtc = startedAtRef.current ?? new Date(Date.now() - elapsedSec * 1000).toISOString();
    const endedAtUtc = new Date().toISOString();

    await logFocusSession({
      taskId: selectedTaskId,
      mode: preset.mode,
      durationMin: autoFinished && preset.minutes > 0 ? preset.minutes : totalMinutes,
      startedAtUtc,
      endedAtUtc,
    });

    showToast({
      message: selectedTask
        ? `Logged ${autoFinished && preset.minutes > 0 ? preset.minutes : totalMinutes} min for "${selectedTask.title}".`
        : `Focus session logged (${totalMinutes} min).`,
    });

    setElapsedSec(0);
    baseElapsedRef.current = 0;
    startedAtRef.current = null;
    tickBaseRef.current = null;
  };

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      if (tickBaseRef.current === null) return;
      const delta = (Date.now() - tickBaseRef.current) / 1000;
      const next = baseElapsedRef.current + delta;
      setElapsedSec(next);
      if (targetSec > 0 && next >= targetSec) {
        clearInterval(id);
        void handleFinish(true);
      }
    }, 500);
    return () => clearInterval(id);
  }, [running, targetSec]);

  const togglePlay = () => {
    if (running) {
      setRunning(false);
      baseElapsedRef.current = elapsedSec;
      tickBaseRef.current = null;
    } else {
      if (!startedAtRef.current) startedAtRef.current = new Date().toISOString();
      tickBaseRef.current = Date.now();
      setRunning(true);
    }
  };

  const reset = () => {
    setRunning(false);
    setElapsedSec(0);
    baseElapsedRef.current = 0;
    tickBaseRef.current = null;
    startedAtRef.current = null;
  };

  const totalFocusTodayMin = useMemo(() => {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    return focusSessions
      .filter((s) => s.started_at_utc.startsWith(todayPrefix))
      .reduce((acc, s) => acc + s.duration_min, 0);
  }, [focusSessions]);

  const progress =
    targetSec > 0 ? Math.min(1, elapsedSec / targetSec) : Math.min(1, elapsedSec / 3600);

  return (
    <Screen maxWidth={600}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={[typography.heading, { color: colors.text }]}>Focus Timer</Text>
        <View style={{ width: 26 }} />
      </View>

      <View style={styles.presetRow}>
        {PRESETS.map((item) => {
          const active = item.id === selectedPresetId;
          return (
            <Pressable
              key={item.id}
              disabled={running}
              onPress={() => {
                setSelectedPresetId(item.id);
                reset();
              }}
              style={[
                styles.presetChip,
                {
                  backgroundColor: active ? colors.primarySoft : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                  opacity: running && !active ? 0.5 : 1,
                },
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  { color: active ? colors.primary : colors.textSecondary, fontWeight: active ? '600' : '400' },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Card style={styles.timerCard}>
        <Text style={[typography.label, { color: colors.primary }]}>
          {preset.mode === 'stopwatch' ? 'ELAPSED TIME' : 'TIME REMAINING'}
        </Text>
        <Text style={[styles.clock, { color: colors.text }]}>{formatClock(displaySec)}</Text>
        <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
          <View
            style={[
              styles.fill,
              { backgroundColor: colors.primary, width: `${Math.round(progress * 100)}%` },
            ]}
          />
        </View>
        {selectedTask ? (
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            Working on: {selectedTask.title}
          </Text>
        ) : (
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            Pick a task below to log time directly to it.
          </Text>
        )}

        <View style={styles.controls}>
          <Button
            label={running ? 'Pause' : elapsedSec > 0 ? 'Resume' : 'Start focus'}
            onPress={togglePlay}
            style={styles.flex}
          />
          {elapsedSec >= 30 ? (
            <Button
              label="Log now"
              variant="secondary"
              onPress={() => void handleFinish(false)}
            />
          ) : null}
          {elapsedSec > 0 ? (
            <Button label="Reset" variant="ghost" onPress={reset} />
          ) : null}
        </View>
      </Card>

      <Card style={styles.section}>
        <Text style={[typography.label, { color: colors.textSecondary }]}>LINK TO TASK</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.taskChips}>
          <Pressable
            onPress={() => setSelectedTaskId(null)}
            style={[
              styles.taskChip,
              {
                backgroundColor: !selectedTaskId ? colors.primarySoft : colors.surfaceMuted,
                borderColor: !selectedTaskId ? colors.primary : colors.border,
              },
            ]}
          >
            <Text style={[typography.caption, { color: !selectedTaskId ? colors.primary : colors.textSecondary }]}>
              General focus
            </Text>
          </Pressable>
          {tasks.slice(0, 12).map((t) => {
            const active = selectedTaskId === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setSelectedTaskId(t.id)}
                style={[
                  styles.taskChip,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.surfaceMuted,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[typography.caption, { color: active ? colors.primary : colors.textSecondary }]}
                  numberOfLines={1}
                >
                  {t.title}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Card>

      <Card muted style={styles.summary}>
        <Ionicons name="time-outline" size={20} color={colors.primary} />
        <Text style={[typography.body, { color: colors.textSecondary }]}>
          Logged today: <Text style={{ color: colors.text, fontWeight: '700' }}>{totalFocusTodayMin} min</Text> across{' '}
          {focusSessions.length} total session{focusSessions.length === 1 ? '' : 's'}.
        </Text>
      </Card>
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
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  presetChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  timerCard: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  clock: {
    fontSize: 64,
    fontWeight: '700',
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  track: {
    width: '100%',
    height: 8,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.full,
  },
  controls: {
    width: '100%',
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  section: {
    gap: spacing.sm,
  },
  taskChips: {
    gap: spacing.sm,
  },
  taskChip: {
    maxWidth: 200,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
