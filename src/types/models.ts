export type ThemeMode = 'system' | 'light' | 'dark';

export type Priority = 'low' | 'medium' | 'high';
export type EnergyLevel = 'low' | 'medium' | 'high';
export type TimeSlot = 'morning' | 'work' | 'evening' | 'anytime';
export type GoalStatus = 'active' | 'completed' | 'paused' | 'archived';
export type TaskInstanceStatus = 'pending' | 'done' | 'skipped' | 'carried_over';
export type Mood = 'great' | 'good' | 'okay' | 'low' | 'tough';
export type GraceType = 'skip' | 'freeze';
export type FocusMode = 'pomodoro' | 'custom' | 'stopwatch';

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface RecurrenceRule {
  freq: RecurrenceFrequency;
  interval: number; // e.g., every 1 day, every 3 days for custom
  daysOfWeek?: number[]; // 0 = Sunday ... 6 = Saturday
  dayOfMonth?: number; // 1 ... 31
  startDate: string; // YYYY-MM-DD in user's local timezone
  endDate?: string | null; // YYYY-MM-DD optional
}

export interface QuietHours {
  enabled: boolean;
  start: string; // "HH:mm" e.g. "22:00"
  end: string; // "HH:mm" e.g. "07:00"
}

export interface ReminderPrefs {
  notifications_enabled: boolean;
  morning_enabled: boolean;
  morning_time: string;
  evening_enabled: boolean;
  evening_time: string;
  weekly_review_enabled: boolean;
  weekly_review_day: number; // 0-6
  weekly_review_time: string;
  monthly_plan_enabled: boolean;
  monthly_plan_day: number; // 1-28
  monthly_plan_time: string;
  quiet_hours: QuietHours;
}

export interface Profile {
  id: string;
  display_name: string;
  timezone: string;
  theme_mode: ThemeMode;
  reminder_prefs: ReminderPrefs;
  streak_freezes_available: number;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  color: string;
  icon: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Goal {
  id: string;
  user_id: string;
  category_id?: string | null;
  title: string;
  description: string;
  target_date?: string | null;
  status: GoalStatus;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Task {
  id: string;
  user_id: string;
  goal_id?: string | null;
  category_id?: string | null;
  title: string;
  notes: string;
  priority: Priority;
  energy_level: EnergyLevel;
  estimated_min: number;
  scheduled_date?: string | null; // YYYY-MM-DD for one-off tasks
  scheduled_time?: string | null; // HH:mm wall-clock time
  slot: TimeSlot;
  is_habit: boolean;
  fallback_title?: string | null; // Minimum viable 2-min fallback
  fallback_min?: number | null;
  recurrence_rule?: RecurrenceRule | null;
  reminder_enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Subtask {
  id: string;
  task_id: string;
  user_id: string;
  title: string;
  is_done: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface TaskInstance {
  id: string;
  task_id: string;
  user_id: string;
  local_date: string; // YYYY-MM-DD
  scheduled_at_utc?: string | null;
  status: TaskInstanceStatus;
  completed_as_fallback: boolean;
  actual_min: number;
  completed_at_utc?: string | null;
  carried_from_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RoutineTemplate {
  id: string;
  user_id: string;
  name: string;
  slot: TimeSlot;
  task_ids: string[];
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface FocusSession {
  id: string;
  user_id: string;
  task_instance_id?: string | null;
  task_id?: string | null;
  mode: FocusMode;
  duration_min: number;
  started_at_utc: string;
  ended_at_utc?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DailyReflection {
  id: string;
  user_id: string;
  local_date: string;
  mood?: Mood | null;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface StreakGraceDay {
  id: string;
  user_id: string;
  local_date: string;
  type: GraceType;
  reason: string;
  created_at: string;
  updated_at: string;
}

export interface ReminderLog {
  id: string;
  user_id: string;
  dedupe_key: string;
  scheduled_for_utc: string;
  delivered_at_utc?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Badge {
  id: string;
  user_id: string;
  code: string;
  unlocked_at_utc: string;
  created_at: string;
  updated_at: string;
}

export type SyncTable =
  | 'profiles'
  | 'categories'
  | 'goals'
  | 'tasks'
  | 'subtasks'
  | 'task_instances'
  | 'routine_templates'
  | 'focus_sessions'
  | 'daily_reflections'
  | 'streak_grace_days'
  | 'reminder_logs'
  | 'badges';

export interface OutboxMutation {
  id: string;
  table: SyncTable;
  operation: 'upsert' | 'delete';
  recordId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export const DEFAULT_REMINDER_PREFS: ReminderPrefs = {
  notifications_enabled: true,
  morning_enabled: true,
  morning_time: '07:30',
  evening_enabled: true,
  evening_time: '21:00',
  weekly_review_enabled: true,
  weekly_review_day: 0,
  weekly_review_time: '18:00',
  monthly_plan_enabled: true,
  monthly_plan_day: 1,
  monthly_plan_time: '09:00',
  quiet_hours: {
    enabled: true,
    start: '22:00',
    end: '07:00',
  },
};
