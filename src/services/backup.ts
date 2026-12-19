import {
  Category,
  DailyReflection,
  FocusSession,
  Goal,
  Profile,
  StreakGraceDay,
  Subtask,
  Task,
  TaskInstance,
} from '../types/models';

export const BACKUP_SCHEMA_VERSION = 1;

export interface AppBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  profile: Profile | null;
  categories: Category[];
  goals: Goal[];
  tasks: Task[];
  subtasks: Subtask[];
  instances: TaskInstance[];
  focusSessions: FocusSession[];
  reflections: DailyReflection[];
  graceDays: StreakGraceDay[];
}

export function serializeBackup(data: Omit<AppBackupPayload, 'schemaVersion' | 'exportedAt'>): string {
  const payload: AppBackupPayload = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    ...data,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateBackup(
  rawJson: string
): { ok: true; data: AppBackupPayload } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as Partial<AppBackupPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Backup file must be a JSON object.' };
    }
    if (typeof parsed.schemaVersion !== 'number' || parsed.schemaVersion < 1) {
      return { ok: false, error: 'Missing or invalid backup schemaVersion.' };
    }
    if (!Array.isArray(parsed.tasks) || !Array.isArray(parsed.categories)) {
      return { ok: false, error: 'Backup is missing required tasks or categories arrays.' };
    }
    return {
      ok: true,
      data: {
        schemaVersion: parsed.schemaVersion,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
        profile: parsed.profile ?? null,
        categories: parsed.categories,
        goals: Array.isArray(parsed.goals) ? parsed.goals : [],
        tasks: parsed.tasks,
        subtasks: Array.isArray(parsed.subtasks) ? parsed.subtasks : [],
        instances: Array.isArray(parsed.instances) ? parsed.instances : [],
        focusSessions: Array.isArray(parsed.focusSessions) ? parsed.focusSessions : [],
        reflections: Array.isArray(parsed.reflections) ? parsed.reflections : [],
        graceDays: Array.isArray(parsed.graceDays) ? parsed.graceDays : [],
      },
    };
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please paste a valid backup export.' };
  }
}
