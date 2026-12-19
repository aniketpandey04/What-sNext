import { Platform } from 'react-native';
import { addDaysToKey, timeToMinutes } from '../lib/dates';
import { PlannedReminder } from './reminders';

export interface NotificationPermissionResult {
  granted: boolean;
  platformNote: string;
}

/**
 * Requests local notification permissions on iOS/Android.
 * On Web, returns a calm explanation because browsers only fire timers while open.
 */
export async function requestNotificationPermission(): Promise<NotificationPermissionResult> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const result = await window.Notification.requestPermission();
        return {
          granted: result === 'granted',
          platformNote:
            result === 'granted'
              ? 'Browser alerts enabled while this tab is open.'
              : 'In-app reminders enabled (browser alerts blocked).',
        };
      } catch {
        return { granted: false, platformNote: 'In-app reminders enabled on web.' };
      }
    }
    return { granted: false, platformNote: 'In-app reminders enabled on web.' };
  }

  try {
    const Notifications = await import('expo-notifications');
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) {
      return { granted: true, platformNote: 'Device notifications enabled.' };
    }
    const requested = await Notifications.requestPermissionsAsync();
    return {
      granted: requested.granted,
      platformNote: requested.granted
        ? 'Device notifications enabled.'
        : 'Notifications denied — enable in device settings anytime.',
    };
  } catch {
    return { granted: false, platformNote: 'Notifications unavailable in this runtime.' };
  }
}

/**
 * Synchronizes planned local notifications on native iOS/Android by cancelling
 * previously scheduled app reminders first (prevents duplicates on edit/relaunch).
 */
export async function syncDeviceNotifications(
  reminders: PlannedReminder[],
  now: Date = new Date()
): Promise<{ scheduled: number; skippedWeb: boolean }> {
  if (Platform.OS === 'web') {
    return { scheduled: 0, skippedWeb: true };
  }

  try {
    const Notifications = await import('expo-notifications');
    await Notifications.cancelAllScheduledNotificationsAsync();

    let scheduled = 0;
    for (const item of reminders) {
      const targetMin = timeToMinutes(item.effectiveTime);
      const triggerDate = new Date(now);
      triggerDate.setHours(Math.floor(targetMin / 60), targetMin % 60, 0, 0);

      // If the reminder time is on tomorrow's date key, advance by 1 day
      const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      if (item.localDate === addDaysToKey(todayIso, 1)) {
        triggerDate.setDate(triggerDate.getDate() + 1);
      }

      if (triggerDate.getTime() <= now.getTime() + 15_000) continue;

      await Notifications.scheduleNotificationAsync({
        identifier: item.dedupeKey,
        content: {
          title: item.title,
          body: item.shiftedForQuietHours
            ? `${item.body} (Delivered after quiet hours)`
            : item.body,
          data: {
            dedupeKey: item.dedupeKey,
            type: item.type,
            taskId: item.taskId ?? null,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
        },
      });
      scheduled += 1;
    }

    return { scheduled, skippedWeb: false };
  } catch {
    return { scheduled: 0, skippedWeb: false };
  }
}

/** Schedules a quick snooze notification for +minutesFromNow on native devices. */
export async function scheduleSnoozeNotification(
  title: string,
  body: string,
  minutesFromNow: number
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const Notifications = await import('expo-notifications');
    await Notifications.scheduleNotificationAsync({
      content: { title: `Snoozed: ${title}`, body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(60, minutesFromNow * 60),
      },
    });
    return true;
  } catch {
    return false;
  }
}
