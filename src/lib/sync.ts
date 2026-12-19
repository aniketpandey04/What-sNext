import { supabase } from '@/lib/supabase';
import { getOutbox, replaceOutbox, STORAGE_KEYS, writeJSON } from '@/lib/storage';
import { OutboxMutation } from '@/types/models';

export interface SyncFlushResult {
  synced: number;
  remaining: number;
  error?: string;
}

/**
 * Flushes queued offline mutations to Supabase idempotently using upsert.
 * Safe to call repeatedly; failed mutations remain in the outbox for retry.
 */
export async function flushOutbox(userId: string | null): Promise<SyncFlushResult> {
  if (!supabase || !userId) {
    const queue = await getOutbox();
    return { synced: 0, remaining: queue.length };
  }

  const queue = await getOutbox();
  if (queue.length === 0) {
    return { synced: 0, remaining: 0 };
  }

  const failed: OutboxMutation[] = [];
  let synced = 0;
  let lastError: string | undefined;

  for (const mutation of queue) {
    try {
      const payload: Record<string, unknown> =
        mutation.table === 'profiles'
          ? { ...mutation.payload, id: userId }
          : { ...mutation.payload, user_id: userId };

      const { error } = await supabase.from(mutation.table).upsert(payload as never);
      if (error) {
        lastError = error.message;
        failed.push(mutation);
      } else {
        synced += 1;
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : 'Network error';
      failed.push(mutation);
    }
  }

  await replaceOutbox(failed);
  if (synced > 0) {
    await writeJSON(STORAGE_KEYS.LAST_SYNC_AT, new Date().toISOString());
  }
  return { synced, remaining: failed.length, error: lastError };
}
