import React, { useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { useToast } from '@/components/ToastProvider';
import { COMMON_TIMEZONES } from '@/data/motivation';
import { requestNotificationPermission, scheduleSnoozeNotification } from '@/services/notifications';
import { useAuth } from '@/store/AuthContext';
import { useData } from '@/store/DataContext';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';
import { DEFAULT_REMINDER_PREFS, ReminderPrefs, ThemeMode } from '@/types/models';

export default function SettingsScreen() {
  const { colors, mode, setMode } = useTheme();
  const { profile, user, isGuest, isConfigured, signOut, deleteAccountAndData, updateProfile } = useAuth();
  const { plannedReminders, pendingSyncCount, syncing, syncNow, exportBackupJson, importBackupJson } = useData();
  const { showToast } = useToast();

  const [deleting, setDeleting] = useState(false);
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [backupPreview, setBackupPreview] = useState('');

  const prefs: ReminderPrefs = profile?.reminder_prefs ?? DEFAULT_REMINDER_PREFS;

  const handleThemeChange = async (next: ThemeMode) => {
    await setMode(next);
    if (profile) await updateProfile({ theme_mode: next });
  };

  const updatePrefs = async (patch: Partial<ReminderPrefs>) => {
    if (!profile) return;
    await updateProfile({
      reminder_prefs: {
        ...prefs,
        ...patch,
      },
    });
  };

  const updateQuietHours = async (patch: Partial<ReminderPrefs['quiet_hours']>) => {
    await updatePrefs({
      quiet_hours: {
        ...prefs.quiet_hours,
        ...patch,
      },
    });
  };

  const handleEnableNotifications = async () => {
    const res = await requestNotificationPermission();
    showToast({ message: res.platformNote });
  };

  const handleSnoozeTest = async () => {
    const ok = await scheduleSnoozeNotification("What'sNext check-in", '10-minute snooze test', 10);
    showToast({
      message: ok
        ? 'Snoozed reminder set for 10 minutes from now.'
        : 'Snooze queued (on web, keep the tab open for alerts).',
    });
  };

  const handleExportBackup = async () => {
    const json = exportBackupJson();
    setBackupPreview(json);

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `whatsnext-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      showToast({ message: 'Backup JSON downloaded.' });
      return;
    }

    try {
      await Share.share({ message: json, title: "What'sNext Backup" });
    } catch {
      showToast({ message: 'Backup generated below.' });
    }
  };

  const handleImportBackup = async () => {
    const res = await importBackupJson(importText);
    showToast({ message: res.message });
    if (res.ok) {
      setImportText('');
      setShowImport(false);
    }
  };

  const confirmDeleteAccount = () => {
    const runDelete = async () => {
      setDeleting(true);
      const res = await deleteAccountAndData();
      setDeleting(false);
      if (res.error) showToast({ message: res.error });
    };

    if (Platform.OS === 'web') {
      const ok =
        typeof window !== 'undefined' &&
        window.confirm('Delete your account and all local & synced data permanently? This cannot be undone.');
      if (ok) void runDelete();
      return;
    }

    Alert.alert(
      'Delete account & data',
      'This permanently removes all your tasks, streaks, reflections, and cloud data. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete everything', style: 'destructive', onPress: () => void runDelete() },
      ]
    );
  };

  return (
    <Screen>
      <Text style={[typography.title, { color: colors.text }]}>Settings</Text>

      {/* Appearance */}
      <Card style={styles.section}>
        <Text style={[typography.subheading, { color: colors.text }]}>Appearance</Text>
        <View style={styles.row}>
          {(['system', 'light', 'dark'] as ThemeMode[]).map((option) => {
            const active = mode === option;
            return (
              <Pressable
                key={option}
                onPress={() => void handleThemeChange(option)}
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
                  {option.charAt(0).toUpperCase() + option.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* Timezone */}
      <Card style={styles.section}>
        <Text style={[typography.subheading, { color: colors.text }]}>Timezone</Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          Current: {profile?.timezone ?? 'UTC'} (keeps streaks safe across travel & DST)
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tzRow}>
          {COMMON_TIMEZONES.map((tz) => {
            const active = (profile?.timezone ?? 'UTC') === tz;
            return (
              <Pressable
                key={tz}
                onPress={() => void updateProfile({ timezone: tz })}
                style={[
                  styles.tzChip,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.surfaceMuted,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: active ? colors.primary : colors.textSecondary }]}>
                  {tz}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Card>

      {/* Reminders & Quiet Hours */}
      <Card style={styles.section}>
        <View style={styles.switchRow}>
          <Text style={[typography.subheading, { color: colors.text }]}>Notifications & Reminders</Text>
          <Switch
            value={prefs.notifications_enabled}
            onValueChange={(v) => void updatePrefs({ notifications_enabled: v })}
          />
        </View>

        <View style={styles.switchRow}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>Morning "Today's plan"</Text>
          <View style={styles.inlineRight}>
            <TextInput
              value={prefs.morning_time}
              onChangeText={(v) => void updatePrefs({ morning_time: v })}
              style={[styles.timeInput, { color: colors.text, borderColor: colors.border }]}
            />
            <Switch
              value={prefs.morning_enabled}
              onValueChange={(v) => void updatePrefs({ morning_enabled: v })}
            />
          </View>
        </View>

        <View style={styles.switchRow}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>Evening check-in</Text>
          <View style={styles.inlineRight}>
            <TextInput
              value={prefs.evening_time}
              onChangeText={(v) => void updatePrefs({ evening_time: v })}
              style={[styles.timeInput, { color: colors.text, borderColor: colors.border }]}
            />
            <Switch
              value={prefs.evening_enabled}
              onValueChange={(v) => void updatePrefs({ evening_enabled: v })}
            />
          </View>
        </View>

        <View style={styles.switchRow}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>Weekly review reminder</Text>
          <Switch
            value={prefs.weekly_review_enabled}
            onValueChange={(v) => void updatePrefs({ weekly_review_enabled: v })}
          />
        </View>

        <View style={styles.switchRow}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>Monthly planning reminder</Text>
          <Switch
            value={prefs.monthly_plan_enabled}
            onValueChange={(v) => void updatePrefs({ monthly_plan_enabled: v })}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <Text style={[typography.caption, { color: colors.text, fontWeight: '600' }]}>
            Quiet hours (DND)
          </Text>
          <Switch
            value={prefs.quiet_hours.enabled}
            onValueChange={(v) => void updateQuietHours({ enabled: v })}
          />
        </View>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text style={[typography.caption, { color: colors.textMuted }]}>Start</Text>
            <TextInput
              value={prefs.quiet_hours.start}
              onChangeText={(v) => void updateQuietHours({ start: v })}
              style={[styles.timeInputFull, { color: colors.text, borderColor: colors.border }]}
            />
          </View>
          <View style={styles.flex}>
            <Text style={[typography.caption, { color: colors.textMuted }]}>End</Text>
            <TextInput
              value={prefs.quiet_hours.end}
              onChangeText={(v) => void updateQuietHours({ end: v })}
              style={[styles.timeInputFull, { color: colors.text, borderColor: colors.border }]}
            />
          </View>
        </View>

        <View style={styles.row}>
          <Button
            label="Request permission"
            variant="secondary"
            onPress={() => void handleEnableNotifications()}
            style={styles.flex}
          />
          <Button
            label="Test 10m snooze"
            variant="secondary"
            onPress={() => void handleSnoozeTest()}
            style={styles.flex}
          />
        </View>

        {plannedReminders.length > 0 ? (
          <View style={[styles.previewBox, { backgroundColor: colors.surfaceMuted }]}>
            <Text style={[typography.caption, { color: colors.text, fontWeight: '600' }]}>
              Deduplicated schedule today ({plannedReminders.length})
            </Text>
            {plannedReminders.slice(0, 4).map((r) => (
              <Text key={r.dedupeKey} style={[typography.caption, { color: colors.textSecondary }]}>
                • {r.effectiveTime} — {r.title}
                {r.shiftedForQuietHours ? ' (after quiet hours)' : ''}
              </Text>
            ))}
          </View>
        ) : null}
      </Card>

      {/* Backup & Export */}
      <Card style={styles.section}>
        <Text style={[typography.subheading, { color: colors.text }]}>Backup & Export</Text>
        <View style={styles.row}>
          <Button
            label="Export JSON"
            variant="secondary"
            onPress={() => void handleExportBackup()}
            style={styles.flex}
          />
          <Button
            label={showImport ? 'Cancel import' : 'Import JSON'}
            variant="secondary"
            onPress={() => setShowImport((v) => !v)}
            style={styles.flex}
          />
        </View>
        {showImport ? (
          <View style={styles.section}>
            <TextInput
              value={importText}
              onChangeText={setImportText}
              placeholder="Paste exported JSON backup here..."
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.jsonInput, { color: colors.text, borderColor: colors.border }]}
            />
            <Button label="Restore backup" onPress={() => void handleImportBackup()} />
          </View>
        ) : null}
        {backupPreview ? (
          <Text style={[typography.caption, { color: colors.textMuted }]} numberOfLines={3}>
            Latest export preview: {backupPreview.slice(0, 140)}...
          </Text>
        ) : null}
      </Card>

      {/* Account & Sync */}
      <Card style={styles.section}>
        <Text style={[typography.subheading, { color: colors.text }]}>Account & Sync</Text>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {isGuest
            ? 'Guest mode (offline local storage only).'
            : `Signed in as ${user?.email ?? 'account user'}`}
        </Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          Supabase: {isConfigured ? 'Configured' : 'Not configured (.env empty)'} · Pending queue: {pendingSyncCount}
        </Text>
        <View style={styles.row}>
          {!isGuest && isConfigured ? (
            <Button
              label="Sync now"
              variant="secondary"
              loading={syncing}
              onPress={() => void syncNow()}
              style={styles.flex}
            />
          ) : null}
          <Button label="Sign out" variant="secondary" onPress={signOut} style={styles.flex} />
        </View>
      </Card>

      {/* Privacy & Deletion */}
      <Card style={styles.section}>
        <Text style={[typography.subheading, { color: colors.danger }]}>Privacy & Data</Text>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          One-tap deletion removes your account and wipes all stored data from this device and Supabase.
        </Text>
        <Button
          label="Delete account & all data"
          variant="danger"
          loading={deleting}
          onPress={confirmDeleteAccount}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  inlineRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  chip: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  tzRow: {
    gap: spacing.sm,
  },
  tzChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  timeInput: {
    width: 68,
    minHeight: 34,
    borderWidth: 1,
    borderRadius: radius.sm,
    textAlign: 'center',
    fontSize: 13,
  },
  timeInputFull: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 14,
  },
  divider: {
    height: 1,
    marginVertical: spacing.xs,
  },
  previewBox: {
    padding: spacing.md,
    borderRadius: radius.md,
    gap: 3,
  },
  jsonInput: {
    minHeight: 110,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    fontSize: 12,
    textAlignVertical: 'top',
  },
  flex: {
    flex: 1,
  },
});
