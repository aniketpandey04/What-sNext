import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { buildDefaultCategories } from '@/data/defaults';
import { BUILTIN_ROUTINES } from '@/data/routines';
import { todayKey } from '@/lib/dates';
import { tapHaptic } from '@/lib/haptics';
import { generateId } from '@/lib/ids';
import { enqueueMutation, readJSON, STORAGE_KEYS, writeJSON } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { flushOutbox } from '@/lib/sync';
import { parseAndValidateBackup, serializeBackup } from '@/services/backup';
import { BadgeStatus, evaluateBadges } from '@/services/badges';
import { syncDeviceNotifications } from '@/services/notifications';
import { CarryoverItem, findCarryoverTasks } from '@/services/recurrence';
import { buildReminderSchedule, PlannedReminder } from '@/services/reminders';
import {
  CompletionBreakdown,
  computeCompletionBreakdowns,
  computeDailySummaries,
  computeStreaks,
  DaySummary,
  StreakStats,
} from '@/services/streaks';
import { useAuth } from '@/store/AuthContext';
import {
  Category,
  DailyReflection,
  DEFAULT_REMINDER_PREFS,
  EnergyLevel,
  FocusMode,
  FocusSession,
  Goal,
  GoalStatus,
  GraceType,
  Mood,
  Priority,
  RecurrenceRule,
  ReminderLog,
  StreakGraceDay,
  Subtask,
  SyncTable,
  Task,
  TaskInstance,
  TimeSlot,
} from '@/types/models';

export interface SaveTaskInput {
  id?: string;
  title: string;
  notes?: string;
  category_id?: string | null;
  goal_id?: string | null;
  priority: Priority;
  energy_level: EnergyLevel;
  estimated_min: number;
  scheduled_date?: string | null;
  scheduled_time?: string | null;
  slot: TimeSlot;
  is_habit: boolean;
  fallback_title?: string | null;
  fallback_min?: number | null;
  recurrence_rule?: RecurrenceRule | null;
  reminder_enabled?: boolean;
}

export interface SaveGoalInput {
  id?: string;
  title: string;
  description?: string;
  category_id?: string | null;
  target_date?: string | null;
  status?: GoalStatus;
}

interface DataContextValue {
  ready: boolean;
  syncing: boolean;
  pendingSyncCount: number;
  categories: Category[];
  goals: Goal[];
  tasks: Task[];
  subtasks: Subtask[];
  instances: TaskInstance[];
  focusSessions: FocusSession[];
  reflections: DailyReflection[];
  graceDays: StreakGraceDay[];
  todayDateKey: string;
  summaries: DaySummary[];
  streaks: StreakStats;
  byCategory: CompletionBreakdown[];
  byHabit: CompletionBreakdown[];
  carryoverItems: CarryoverItem[];
  plannedReminders: PlannedReminder[];
  badgeStatuses: BadgeStatus[];
  getSubtasksForTask: (taskId: string) => Subtask[];
  getInstanceForDate: (taskId: string, dateKey: string) => TaskInstance | undefined;
  getReflectionForDate: (dateKey: string) => DailyReflection | undefined;
  addQuickTask: (title: string, energyLevel?: EnergyLevel, goalId?: string | null) => Promise<Task>;
  saveTask: (input: SaveTaskInput) => Promise<Task>;
  deleteTask: (taskId: string) => Promise<Task | null>;
  restoreTask: (task: Task) => Promise<void>;
  toggleTaskCompletion: (
    taskId: string,
    dateKey: string,
    options?: { asFallback?: boolean }
  ) => Promise<{ prevInstance: TaskInstance | null; nextInstance: TaskInstance }>;
  restoreInstance: (taskId: string, dateKey: string, prev: TaskInstance | null) => Promise<void>;
  addSubtask: (taskId: string, title: string) => Promise<Subtask>;
  toggleSubtask: (subtaskId: string) => Promise<void>;
  deleteSubtask: (subtaskId: string) => Promise<void>;
  addCategory: (name: string, color: string) => Promise<Category>;
  carryOverTaskToToday: (taskId: string, fromDate: string) => Promise<void>;
  skipCarryoverTask: (taskId: string, fromDate: string) => Promise<void>;
  applyRoutineTemplate: (routineId: string) => Promise<number>;
  logFocusSession: (input: {
    taskId?: string | null;
    mode: FocusMode;
    durationMin: number;
    startedAtUtc: string;
    endedAtUtc: string;
  }) => Promise<FocusSession>;
  saveGoal: (input: SaveGoalInput) => Promise<Goal>;
  deleteGoal: (goalId: string) => Promise<void>;
  saveReflection: (dateKey: string, mood: Mood | null, note: string) => Promise<DailyReflection>;
  toggleGraceDay: (
    dateKey: string,
    type: GraceType,
    reason?: string
  ) => Promise<{ ok: boolean; message: string }>;
  exportBackupJson: () => string;
  importBackupJson: (rawJson: string) => Promise<{ ok: boolean; message: string }>;
  syncNow: () => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { profile, user, isGuest, updateProfile } = useAuth();
  const ownerId = user?.id ?? profile?.id ?? 'local-guest';
  const tz = profile?.timezone;
  const todayDateKey = todayKey(tz);

  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [instances, setInstances] = useState<TaskInstance[]>([]);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [reflections, setReflections] = useState<DailyReflection[]>([]);
  const [graceDays, setGraceDays] = useState<StreakGraceDay[]>([]);
  const [reminderLogs, setReminderLogs] = useState<ReminderLog[]>([]);

  const queueAndSync = useCallback(
    async (table: SyncTable, recordId: string, payload: Record<string, unknown>) => {
      if (isGuest || !user?.id || !supabase) return;
      await enqueueMutation({
        id: generateId(),
        table,
        operation: 'upsert',
        recordId,
        payload,
        createdAt: new Date().toISOString(),
      });
      setPendingSyncCount((c) => c + 1);
      const res = await flushOutbox(user.id);
      setPendingSyncCount(res.remaining);
    },
    [isGuest, user?.id]
  );

  useEffect(() => {
    let active = true;
    async function load() {
      const [
        savedCats,
        savedGoals,
        savedTasks,
        savedSubs,
        savedInst,
        savedFocus,
        savedRefs,
        savedGrace,
        savedLogs,
      ] = await Promise.all([
        readJSON<Category[]>(STORAGE_KEYS.CATEGORIES, []),
        readJSON<Goal[]>(STORAGE_KEYS.GOALS, []),
        readJSON<Task[]>(STORAGE_KEYS.TASKS, []),
        readJSON<Subtask[]>(STORAGE_KEYS.SUBTASKS, []),
        readJSON<TaskInstance[]>(STORAGE_KEYS.INSTANCES, []),
        readJSON<FocusSession[]>(STORAGE_KEYS.FOCUS_SESSIONS, []),
        readJSON<DailyReflection[]>(STORAGE_KEYS.REFLECTIONS, []),
        readJSON<StreakGraceDay[]>(STORAGE_KEYS.GRACE_DAYS, []),
        readJSON<ReminderLog[]>(STORAGE_KEYS.REMINDER_LOGS, []),
      ]);

      let nextCats = savedCats;
      if (nextCats.length === 0) {
        nextCats = buildDefaultCategories(ownerId);
        await writeJSON(STORAGE_KEYS.CATEGORIES, nextCats);
      }

      if (!active) return;
      setCategories(nextCats);
      setGoals(savedGoals);
      setTasks(savedTasks);
      setSubtasks(savedSubs);
      setInstances(savedInst);
      setFocusSessions(savedFocus);
      setReflections(savedRefs);
      setGraceDays(savedGrace);
      setReminderLogs(savedLogs);
      setReady(true);

      if (!isGuest && user?.id && supabase) {
        setSyncing(true);
        await flushOutbox(user.id);
        const [
          catsRes,
          goalsRes,
          tasksRes,
          subsRes,
          instRes,
          focusRes,
          refRes,
          graceRes,
        ] = await Promise.all([
          supabase.from('categories').select('*').is('deleted_at', null),
          supabase.from('goals').select('*').is('deleted_at', null),
          supabase.from('tasks').select('*').is('deleted_at', null),
          supabase.from('subtasks').select('*').is('deleted_at', null),
          supabase.from('task_instances').select('*'),
          supabase.from('focus_sessions').select('*'),
          supabase.from('daily_reflections').select('*'),
          supabase.from('streak_grace_days').select('*'),
        ]);
        if (active) {
          if (catsRes.data && catsRes.data.length > 0) {
            setCategories(catsRes.data as Category[]);
            await writeJSON(STORAGE_KEYS.CATEGORIES, catsRes.data);
          }
          if (goalsRes.data) {
            setGoals(goalsRes.data as Goal[]);
            await writeJSON(STORAGE_KEYS.GOALS, goalsRes.data);
          }
          if (tasksRes.data) {
            setTasks(tasksRes.data as Task[]);
            await writeJSON(STORAGE_KEYS.TASKS, tasksRes.data);
          }
          if (subsRes.data) {
            setSubtasks(subsRes.data as Subtask[]);
            await writeJSON(STORAGE_KEYS.SUBTASKS, subsRes.data);
          }
          if (instRes.data) {
            setInstances(instRes.data as TaskInstance[]);
            await writeJSON(STORAGE_KEYS.INSTANCES, instRes.data);
          }
          if (focusRes.data) {
            setFocusSessions(focusRes.data as FocusSession[]);
            await writeJSON(STORAGE_KEYS.FOCUS_SESSIONS, focusRes.data);
          }
          if (refRes.data) {
            setReflections(refRes.data as DailyReflection[]);
            await writeJSON(STORAGE_KEYS.REFLECTIONS, refRes.data);
          }
          if (graceRes.data) {
            setGraceDays(graceRes.data as StreakGraceDay[]);
            await writeJSON(STORAGE_KEYS.GRACE_DAYS, graceRes.data);
          }
          setSyncing(false);
        }
      }
    }

    if (profile || isGuest || user) {
      load().catch(() => {
        if (active) {
          setReady(true);
          setSyncing(false);
        }
      });
    } else {
      setReady(true);
    }

    return () => {
      active = false;
    };
  }, [isGuest, ownerId, profile?.id, user?.id]);

  const activeCategories = useMemo(
    () => categories.filter((c) => !c.deleted_at).sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );
  const activeGoals = useMemo(
    () => goals.filter((g) => !g.deleted_at).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [goals]
  );
  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.deleted_at).sort((a, b) => a.sort_order - b.sort_order),
    [tasks]
  );

  // Derived consistency analytics
  const summaries = useMemo(
    () => computeDailySummaries(activeTasks, instances, graceDays, todayDateKey, 91),
    [activeTasks, graceDays, instances, todayDateKey]
  );
  const streaks = useMemo(() => computeStreaks(summaries, todayDateKey), [summaries, todayDateKey]);
  const { byCategory, byHabit } = useMemo(
    () => computeCompletionBreakdowns(activeTasks, instances, activeCategories, todayDateKey, 30),
    [activeCategories, activeTasks, instances, todayDateKey]
  );
  const carryoverItems = useMemo(
    () => findCarryoverTasks(activeTasks, instances, todayDateKey, 14),
    [activeTasks, instances, todayDateKey]
  );
  const reminderPrefs = profile?.reminder_prefs ?? DEFAULT_REMINDER_PREFS;
  const plannedReminders = useMemo(
    () => buildReminderSchedule(activeTasks, reminderPrefs, todayDateKey, reminderLogs),
    [activeTasks, reminderLogs, reminderPrefs, todayDateKey]
  );
  const badgeStatuses = useMemo(
    () => evaluateBadges(streaks, instances, focusSessions, reflections),
    [focusSessions, instances, reflections, streaks]
  );

  // Sync native local notifications whenever planned reminders change
  useEffect(() => {
    if (!ready) return;
    void syncDeviceNotifications(plannedReminders);
  }, [plannedReminders, ready]);

  const getSubtasksForTask = useCallback(
    (taskId: string) =>
      subtasks
        .filter((s) => s.task_id === taskId && !s.deleted_at)
        .sort((a, b) => a.sort_order - b.sort_order),
    [subtasks]
  );

  const getInstanceForDate = useCallback(
    (taskId: string, dateKey: string) =>
      instances.find((i) => i.task_id === taskId && i.local_date === dateKey),
    [instances]
  );

  const getReflectionForDate = useCallback(
    (dateKey: string) => reflections.find((r) => r.local_date === dateKey),
    [reflections]
  );

  const saveTask = useCallback(
    async (input: SaveTaskInput): Promise<Task> => {
      const now = new Date().toISOString();
      const existing = input.id ? tasks.find((t) => t.id === input.id) : undefined;
      const task: Task = existing
        ? {
            ...existing,
            title: input.title.trim(),
            notes: input.notes?.trim() ?? '',
            category_id: input.category_id ?? null,
            goal_id: input.goal_id ?? null,
            priority: input.priority,
            energy_level: input.energy_level,
            estimated_min: Math.max(0, input.estimated_min),
            scheduled_date: input.scheduled_date ?? existing.scheduled_date ?? todayDateKey,
            scheduled_time: input.scheduled_time?.trim() || null,
            slot: input.slot,
            is_habit: input.is_habit,
            fallback_title: input.fallback_title?.trim() || null,
            fallback_min: input.fallback_title?.trim() ? Math.max(1, input.fallback_min ?? 2) : null,
            recurrence_rule: input.recurrence_rule ?? null,
            reminder_enabled: Boolean(input.reminder_enabled),
            updated_at: now,
            deleted_at: null,
          }
        : {
            id: generateId(),
            user_id: ownerId,
            goal_id: input.goal_id ?? null,
            category_id: input.category_id ?? activeCategories[0]?.id ?? null,
            title: input.title.trim(),
            notes: input.notes?.trim() ?? '',
            priority: input.priority,
            energy_level: input.energy_level,
            estimated_min: Math.max(0, input.estimated_min),
            scheduled_date: input.scheduled_date ?? todayDateKey,
            scheduled_time: input.scheduled_time?.trim() || null,
            slot: input.slot,
            is_habit: input.is_habit,
            fallback_title: input.fallback_title?.trim() || null,
            fallback_min: input.fallback_title?.trim() ? Math.max(1, input.fallback_min ?? 2) : null,
            recurrence_rule: input.recurrence_rule ?? null,
            reminder_enabled: Boolean(input.reminder_enabled),
            sort_order: activeTasks.length,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          };

      const next = existing ? tasks.map((t) => (t.id === task.id ? task : t)) : [...tasks, task];
      setTasks(next);
      await writeJSON(STORAGE_KEYS.TASKS, next);
      await queueAndSync('tasks', task.id, task as unknown as Record<string, unknown>);
      return task;
    },
    [activeCategories, activeTasks.length, ownerId, queueAndSync, tasks, todayDateKey]
  );

  const addQuickTask = useCallback(
    async (title: string, energyLevel: EnergyLevel = 'medium', goalId: string | null = null) =>
      saveTask({
        title,
        goal_id: goalId,
        priority: 'medium',
        energy_level: energyLevel,
        estimated_min: 15,
        scheduled_date: todayDateKey,
        slot: 'anytime',
        is_habit: false,
      }),
    [saveTask, todayDateKey]
  );

  const deleteTask = useCallback(
    async (taskId: string): Promise<Task | null> => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return null;
      const now = new Date().toISOString();
      const softDeleted: Task = { ...target, deleted_at: now, updated_at: now };
      const next = tasks.map((t) => (t.id === taskId ? softDeleted : t));
      setTasks(next);
      await writeJSON(STORAGE_KEYS.TASKS, next);
      await queueAndSync('tasks', softDeleted.id, softDeleted as unknown as Record<string, unknown>);
      return target;
    },
    [queueAndSync, tasks]
  );

  const restoreTask = useCallback(
    async (task: Task) => {
      const restored: Task = { ...task, deleted_at: null, updated_at: new Date().toISOString() };
      const next = tasks.map((t) => (t.id === task.id ? restored : t));
      setTasks(next);
      await writeJSON(STORAGE_KEYS.TASKS, next);
      await queueAndSync('tasks', restored.id, restored as unknown as Record<string, unknown>);
    },
    [queueAndSync, tasks]
  );

  const toggleTaskCompletion = useCallback(
    async (taskId: string, dateKey: string, options?: { asFallback?: boolean }) => {
      const now = new Date().toISOString();
      const existing = instances.find((i) => i.task_id === taskId && i.local_date === dateKey) ?? null;
      const asFallback = Boolean(options?.asFallback);
      const markDone =
        !existing || existing.status !== 'done' || (asFallback && !existing.completed_as_fallback);

      const nextInstance: TaskInstance = existing
        ? {
            ...existing,
            status: markDone ? 'done' : 'pending',
            completed_as_fallback: markDone ? asFallback : false,
            completed_at_utc: markDone ? now : null,
            updated_at: now,
          }
        : {
            id: generateId(),
            task_id: taskId,
            user_id: ownerId,
            local_date: dateKey,
            status: 'done',
            completed_as_fallback: asFallback,
            actual_min: 0,
            completed_at_utc: now,
            created_at: now,
            updated_at: now,
          };

      const nextList = existing
        ? instances.map((i) => (i.id === existing.id ? nextInstance : i))
        : [...instances, nextInstance];

      setInstances(nextList);
      await writeJSON(STORAGE_KEYS.INSTANCES, nextList);
      await queueAndSync('task_instances', nextInstance.id, nextInstance as unknown as Record<string, unknown>);
      void tapHaptic(markDone ? 'success' : 'light');
      return { prevInstance: existing, nextInstance };
    },
    [instances, ownerId, queueAndSync]
  );

  const restoreInstance = useCallback(
    async (taskId: string, dateKey: string, prev: TaskInstance | null) => {
      const now = new Date().toISOString();
      if (!prev) {
        const current = instances.find((i) => i.task_id === taskId && i.local_date === dateKey);
        const nextList = instances.filter((i) => !(i.task_id === taskId && i.local_date === dateKey));
        setInstances(nextList);
        await writeJSON(STORAGE_KEYS.INSTANCES, nextList);
        if (current) {
          const reverted: TaskInstance = {
            ...current,
            status: 'pending',
            completed_as_fallback: false,
            completed_at_utc: null,
            updated_at: now,
          };
          await queueAndSync('task_instances', reverted.id, reverted as unknown as Record<string, unknown>);
        }
        return;
      }
      const nextList = instances.map((i) => (i.id === prev.id ? { ...prev, updated_at: now } : i));
      setInstances(nextList);
      await writeJSON(STORAGE_KEYS.INSTANCES, nextList);
      await queueAndSync('task_instances', prev.id, { ...prev, updated_at: now } as unknown as Record<string, unknown>);
    },
    [instances, queueAndSync]
  );

  const carryOverTaskToToday = useCallback(
    async (taskId: string, fromDate: string) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;
      const now = new Date().toISOString();
      const moved: Task = { ...task, scheduled_date: todayDateKey, updated_at: now };
      const nextTasks = tasks.map((t) => (t.id === taskId ? moved : t));
      setTasks(nextTasks);
      await writeJSON(STORAGE_KEYS.TASKS, nextTasks);
      await queueAndSync('tasks', moved.id, moved as unknown as Record<string, unknown>);

      const carryInst: TaskInstance = {
        id: generateId(),
        task_id: taskId,
        user_id: ownerId,
        local_date: fromDate,
        status: 'carried_over',
        completed_as_fallback: false,
        actual_min: 0,
        carried_from_date: fromDate,
        created_at: now,
        updated_at: now,
      };
      const existingFrom = instances.find((i) => i.task_id === taskId && i.local_date === fromDate);
      const nextInst = existingFrom
        ? instances.map((i) => (i.id === existingFrom.id ? { ...i, status: 'carried_over' as const, updated_at: now } : i))
        : [...instances, carryInst];
      setInstances(nextInst);
      await writeJSON(STORAGE_KEYS.INSTANCES, nextInst);
      await queueAndSync('task_instances', carryInst.id, carryInst as unknown as Record<string, unknown>);
    },
    [instances, ownerId, queueAndSync, tasks, todayDateKey]
  );

  const skipCarryoverTask = useCallback(
    async (taskId: string, fromDate: string) => {
      const now = new Date().toISOString();
      const existing = instances.find((i) => i.task_id === taskId && i.local_date === fromDate);
      const skipped: TaskInstance = existing
        ? { ...existing, status: 'skipped', updated_at: now }
        : {
            id: generateId(),
            task_id: taskId,
            user_id: ownerId,
            local_date: fromDate,
            status: 'skipped',
            completed_as_fallback: false,
            actual_min: 0,
            created_at: now,
            updated_at: now,
          };
      const nextInst = existing
        ? instances.map((i) => (i.id === existing.id ? skipped : i))
        : [...instances, skipped];
      setInstances(nextInst);
      await writeJSON(STORAGE_KEYS.INSTANCES, nextInst);
      await queueAndSync('task_instances', skipped.id, skipped as unknown as Record<string, unknown>);
    },
    [instances, ownerId, queueAndSync]
  );

  const applyRoutineTemplate = useCallback(
    async (routineId: string): Promise<number> => {
      const routine = BUILTIN_ROUTINES.find((r) => r.id === routineId);
      if (!routine) return 0;
      const existingTitles = new Set(activeTasks.map((t) => t.title.toLowerCase()));
      let added = 0;
      for (const seed of routine.tasks) {
        if (existingTitles.has(seed.title.toLowerCase())) continue;
        await saveTask({
          title: seed.title,
          estimated_min: seed.estimated_min,
          priority: seed.priority,
          energy_level: seed.energy_level,
          scheduled_date: todayDateKey,
          scheduled_time: seed.scheduled_time,
          slot: routine.slot,
          is_habit: seed.is_habit,
          fallback_title: seed.fallback_title,
          fallback_min: seed.fallback_min,
          recurrence_rule: seed.is_habit
            ? { freq: 'daily', interval: 1, startDate: todayDateKey }
            : null,
          reminder_enabled: true,
        });
        added += 1;
      }
      void tapHaptic('success');
      return added;
    },
    [activeTasks, saveTask, todayDateKey]
  );

  const logFocusSession = useCallback(
    async (input: {
      taskId?: string | null;
      mode: FocusMode;
      durationMin: number;
      startedAtUtc: string;
      endedAtUtc: string;
    }): Promise<FocusSession> => {
      const now = new Date().toISOString();
      const session: FocusSession = {
        id: generateId(),
        user_id: ownerId,
        task_id: input.taskId ?? null,
        mode: input.mode,
        duration_min: Math.max(1, Math.round(input.durationMin)),
        started_at_utc: input.startedAtUtc,
        ended_at_utc: input.endedAtUtc,
        created_at: now,
        updated_at: now,
      };
      const nextSessions = [session, ...focusSessions];
      setFocusSessions(nextSessions);
      await writeJSON(STORAGE_KEYS.FOCUS_SESSIONS, nextSessions);
      await queueAndSync('focus_sessions', session.id, session as unknown as Record<string, unknown>);

      // Add focus minutes onto today's task instance
      if (input.taskId) {
        const existing = instances.find(
          (i) => i.task_id === input.taskId && i.local_date === todayDateKey
        );
        const updatedInst: TaskInstance = existing
          ? {
              ...existing,
              actual_min: (existing.actual_min || 0) + session.duration_min,
              updated_at: now,
            }
          : {
              id: generateId(),
              task_id: input.taskId,
              user_id: ownerId,
              local_date: todayDateKey,
              status: 'pending',
              completed_as_fallback: false,
              actual_min: session.duration_min,
              created_at: now,
              updated_at: now,
            };
        const nextInst = existing
          ? instances.map((i) => (i.id === existing.id ? updatedInst : i))
          : [...instances, updatedInst];
        setInstances(nextInst);
        await writeJSON(STORAGE_KEYS.INSTANCES, nextInst);
        await queueAndSync('task_instances', updatedInst.id, updatedInst as unknown as Record<string, unknown>);
      }

      void tapHaptic('success');
      return session;
    },
    [focusSessions, instances, ownerId, queueAndSync, todayDateKey]
  );

  const saveGoal = useCallback(
    async (input: SaveGoalInput): Promise<Goal> => {
      const now = new Date().toISOString();
      const existing = input.id ? goals.find((g) => g.id === input.id) : undefined;
      const goal: Goal = existing
        ? {
            ...existing,
            title: input.title.trim(),
            description: input.description?.trim() ?? '',
            category_id: input.category_id ?? null,
            target_date: input.target_date ?? null,
            status: input.status ?? existing.status,
            updated_at: now,
          }
        : {
            id: generateId(),
            user_id: ownerId,
            category_id: input.category_id ?? activeCategories[0]?.id ?? null,
            title: input.title.trim(),
            description: input.description?.trim() ?? '',
            target_date: input.target_date ?? null,
            status: input.status ?? 'active',
            created_at: now,
            updated_at: now,
            deleted_at: null,
          };
      const next = existing ? goals.map((g) => (g.id === goal.id ? goal : g)) : [goal, ...goals];
      setGoals(next);
      await writeJSON(STORAGE_KEYS.GOALS, next);
      await queueAndSync('goals', goal.id, goal as unknown as Record<string, unknown>);
      return goal;
    },
    [activeCategories, goals, ownerId, queueAndSync]
  );

  const deleteGoal = useCallback(
    async (goalId: string) => {
      const target = goals.find((g) => g.id === goalId);
      if (!target) return;
      const now = new Date().toISOString();
      const soft: Goal = { ...target, deleted_at: now, updated_at: now };
      const next = goals.map((g) => (g.id === goalId ? soft : g));
      setGoals(next);
      await writeJSON(STORAGE_KEYS.GOALS, next);
      await queueAndSync('goals', soft.id, soft as unknown as Record<string, unknown>);
    },
    [goals, queueAndSync]
  );

  const saveReflection = useCallback(
    async (dateKey: string, mood: Mood | null, note: string): Promise<DailyReflection> => {
      const now = new Date().toISOString();
      const existing = reflections.find((r) => r.local_date === dateKey);
      const item: DailyReflection = existing
        ? { ...existing, mood, note: note.trim(), updated_at: now }
        : {
            id: generateId(),
            user_id: ownerId,
            local_date: dateKey,
            mood,
            note: note.trim(),
            created_at: now,
            updated_at: now,
          };
      const next = existing
        ? reflections.map((r) => (r.id === existing.id ? item : r))
        : [...reflections, item];
      setReflections(next);
      await writeJSON(STORAGE_KEYS.REFLECTIONS, next);
      await queueAndSync('daily_reflections', item.id, item as unknown as Record<string, unknown>);
      return item;
    },
    [ownerId, queueAndSync, reflections]
  );

  const toggleGraceDay = useCallback(
    async (
      dateKey: string,
      type: GraceType,
      reason = ''
    ): Promise<{ ok: boolean; message: string }> => {
      const existing = graceDays.find((g) => g.local_date === dateKey);
      if (existing) {
        const next = graceDays.filter((g) => g.local_date !== dateKey);
        setGraceDays(next);
        await writeJSON(STORAGE_KEYS.GRACE_DAYS, next);
        if (existing.type === 'freeze' && profile) {
          await updateProfile({
            streak_freezes_available: (profile.streak_freezes_available ?? 0) + 1,
          });
        }
        return { ok: true, message: 'Grace day removed.' };
      }

      if (type === 'freeze') {
        const available = profile?.streak_freezes_available ?? 0;
        if (available <= 0) {
          return {
            ok: false,
            message: 'No Streak Freezes left right now. You can still use a planned Skip Day.',
          };
        }
        await updateProfile({ streak_freezes_available: available - 1 });
      }

      const now = new Date().toISOString();
      const item: StreakGraceDay = {
        id: generateId(),
        user_id: ownerId,
        local_date: dateKey,
        type,
        reason,
        created_at: now,
        updated_at: now,
      };
      const next = [...graceDays, item];
      setGraceDays(next);
      await writeJSON(STORAGE_KEYS.GRACE_DAYS, next);
      await queueAndSync('streak_grace_days', item.id, item as unknown as Record<string, unknown>);
      void tapHaptic('success');
      return {
        ok: true,
        message:
          type === 'freeze'
            ? 'Streak Freeze applied — take care and come back refreshed.'
            : 'Skip day logged — rest protects consistency.',
      };
    },
    [graceDays, ownerId, profile, queueAndSync, updateProfile]
  );

  const addSubtask = useCallback(
    async (taskId: string, title: string): Promise<Subtask> => {
      const now = new Date().toISOString();
      const count = subtasks.filter((s) => s.task_id === taskId && !s.deleted_at).length;
      const item: Subtask = {
        id: generateId(),
        task_id: taskId,
        user_id: ownerId,
        title: title.trim(),
        is_done: false,
        sort_order: count,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      const next = [...subtasks, item];
      setSubtasks(next);
      await writeJSON(STORAGE_KEYS.SUBTASKS, next);
      await queueAndSync('subtasks', item.id, item as unknown as Record<string, unknown>);
      return item;
    },
    [ownerId, queueAndSync, subtasks]
  );

  const toggleSubtask = useCallback(
    async (subtaskId: string) => {
      const target = subtasks.find((s) => s.id === subtaskId);
      if (!target) return;
      const updated: Subtask = {
        ...target,
        is_done: !target.is_done,
        updated_at: new Date().toISOString(),
      };
      const next = subtasks.map((s) => (s.id === subtaskId ? updated : s));
      setSubtasks(next);
      await writeJSON(STORAGE_KEYS.SUBTASKS, next);
      await queueAndSync('subtasks', updated.id, updated as unknown as Record<string, unknown>);
      void tapHaptic('light');
    },
    [queueAndSync, subtasks]
  );

  const deleteSubtask = useCallback(
    async (subtaskId: string) => {
      const target = subtasks.find((s) => s.id === subtaskId);
      if (!target) return;
      const now = new Date().toISOString();
      const updated: Subtask = { ...target, deleted_at: now, updated_at: now };
      const next = subtasks.map((s) => (s.id === subtaskId ? updated : s));
      setSubtasks(next);
      await writeJSON(STORAGE_KEYS.SUBTASKS, next);
      await queueAndSync('subtasks', updated.id, updated as unknown as Record<string, unknown>);
    },
    [queueAndSync, subtasks]
  );

  const addCategory = useCallback(
    async (name: string, color: string): Promise<Category> => {
      const now = new Date().toISOString();
      const item: Category = {
        id: generateId(),
        user_id: ownerId,
        name: name.trim(),
        color,
        icon: 'ellipse-outline',
        sort_order: categories.length,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      const next = [...categories, item];
      setCategories(next);
      await writeJSON(STORAGE_KEYS.CATEGORIES, next);
      await queueAndSync('categories', item.id, item as unknown as Record<string, unknown>);
      return item;
    },
    [categories, ownerId, queueAndSync]
  );

  const exportBackupJson = useCallback(() => {
    return serializeBackup({
      profile,
      categories,
      goals,
      tasks,
      subtasks,
      instances,
      focusSessions,
      reflections,
      graceDays,
    });
  }, [categories, focusSessions, goals, graceDays, instances, profile, reflections, subtasks, tasks]);

  const importBackupJson = useCallback(
    async (rawJson: string): Promise<{ ok: boolean; message: string }> => {
      const parsed = parseAndValidateBackup(rawJson);
      if (!parsed.ok) return { ok: false, message: parsed.error };
      const d = parsed.data;
      setCategories(d.categories);
      setGoals(d.goals);
      setTasks(d.tasks);
      setSubtasks(d.subtasks);
      setInstances(d.instances);
      setFocusSessions(d.focusSessions);
      setReflections(d.reflections);
      setGraceDays(d.graceDays);
      await Promise.all([
        writeJSON(STORAGE_KEYS.CATEGORIES, d.categories),
        writeJSON(STORAGE_KEYS.GOALS, d.goals),
        writeJSON(STORAGE_KEYS.TASKS, d.tasks),
        writeJSON(STORAGE_KEYS.SUBTASKS, d.subtasks),
        writeJSON(STORAGE_KEYS.INSTANCES, d.instances),
        writeJSON(STORAGE_KEYS.FOCUS_SESSIONS, d.focusSessions),
        writeJSON(STORAGE_KEYS.REFLECTIONS, d.reflections),
        writeJSON(STORAGE_KEYS.GRACE_DAYS, d.graceDays),
      ]);
      if (d.profile) {
        await updateProfile({
          timezone: d.profile.timezone,
          reminder_prefs: d.profile.reminder_prefs,
          streak_freezes_available: d.profile.streak_freezes_available,
        });
      }
      return {
        ok: true,
        message: `Restored ${d.tasks.length} tasks and ${d.goals.length} goals from backup.`,
      };
    },
    [updateProfile]
  );

  const syncNow = useCallback(async () => {
    if (isGuest || !user?.id || !supabase) return;
    setSyncing(true);
    const res = await flushOutbox(user.id);
    setPendingSyncCount(res.remaining);
    setSyncing(false);
  }, [isGuest, user?.id]);

  const value = useMemo<DataContextValue>(
    () => ({
      ready,
      syncing,
      pendingSyncCount,
      categories: activeCategories,
      goals: activeGoals,
      tasks: activeTasks,
      subtasks,
      instances,
      focusSessions,
      reflections,
      graceDays,
      todayDateKey,
      summaries,
      streaks,
      byCategory,
      byHabit,
      carryoverItems,
      plannedReminders,
      badgeStatuses,
      getSubtasksForTask,
      getInstanceForDate,
      getReflectionForDate,
      addQuickTask,
      saveTask,
      deleteTask,
      restoreTask,
      toggleTaskCompletion,
      restoreInstance,
      addSubtask,
      toggleSubtask,
      deleteSubtask,
      addCategory,
      carryOverTaskToToday,
      skipCarryoverTask,
      applyRoutineTemplate,
      logFocusSession,
      saveGoal,
      deleteGoal,
      saveReflection,
      toggleGraceDay,
      exportBackupJson,
      importBackupJson,
      syncNow,
    }),
    [
      ready,
      syncing,
      pendingSyncCount,
      activeCategories,
      activeGoals,
      activeTasks,
      subtasks,
      instances,
      focusSessions,
      reflections,
      graceDays,
      todayDateKey,
      summaries,
      streaks,
      byCategory,
      byHabit,
      carryoverItems,
      plannedReminders,
      badgeStatuses,
      getSubtasksForTask,
      getInstanceForDate,
      getReflectionForDate,
      addQuickTask,
      saveTask,
      deleteTask,
      restoreTask,
      toggleTaskCompletion,
      restoreInstance,
      addSubtask,
      toggleSubtask,
      deleteSubtask,
      addCategory,
      carryOverTaskToToday,
      skipCarryoverTask,
      applyRoutineTemplate,
      logFocusSession,
      saveGoal,
      deleteGoal,
      saveReflection,
      toggleGraceDay,
      exportBackupJson,
      importBackupJson,
      syncNow,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error('useData must be used within DataProvider');
  }
  return ctx;
}
