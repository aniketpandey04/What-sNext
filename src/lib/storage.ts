import AsyncStorage from '@react-native-async-storage/async-storage';
import { OutboxMutation } from '@/types/models';

const PREFIX = 'consistency.v1.';
export const STORAGE_KEYS = {
  PROFILE: `${PREFIX}profile`,
  GUEST_MODE: `${PREFIX}guest_mode`,
  OUTBOX: `${PREFIX}outbox`,
  CATEGORIES: `${PREFIX}categories`,
  GOALS: `${PREFIX}goals`,
  TASKS: `${PREFIX}tasks`,
  SUBTASKS: `${PREFIX}subtasks`,
  INSTANCES: `${PREFIX}instances`,
  ROUTINES: `${PREFIX}routines`,
  FOCUS_SESSIONS: `${PREFIX}focus_sessions`,
  REFLECTIONS: `${PREFIX}reflections`,
  GRACE_DAYS: `${PREFIX}grace_days`,
  REMINDER_LOGS: `${PREFIX}reminder_logs`,
  BADGES: `${PREFIX}badges`,
  LAST_SYNC_AT: `${PREFIX}last_sync_at`,
} as const;

export async function readJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJSON<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export async function getOutbox(): Promise<OutboxMutation[]> {
  return readJSON<OutboxMutation[]>(STORAGE_KEYS.OUTBOX, []);
}

export async function enqueueMutation(mutation: OutboxMutation): Promise<void> {
  const queue = await getOutbox();
  // Deduplicate pending mutations for the same (table, recordId) so latest state wins.
  const filtered = queue.filter(
    (item) => !(item.table === mutation.table && item.recordId === mutation.recordId)
  );
  filtered.push(mutation);
  await writeJSON(STORAGE_KEYS.OUTBOX, filtered);
}

export async function replaceOutbox(mutations: OutboxMutation[]): Promise<void> {
  await writeJSON(STORAGE_KEYS.OUTBOX, mutations);
}

/** Wipes all local app data (used on account deletion or reset). */
export async function clearAllAppStorage(): Promise<void> {
  const keys = Object.values(STORAGE_KEYS);
  await AsyncStorage.multiRemove(keys);
}
