import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { getDeviceTimezone } from '@/lib/dates';
import { clearAllAppStorage, readJSON, STORAGE_KEYS, writeJSON } from '@/lib/storage';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { DEFAULT_REMINDER_PREFS, Profile } from '@/types/models';

interface AuthResult {
  error?: string;
}

interface AuthContextValue {
  loading: boolean;
  isConfigured: boolean;
  isGuest: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string, displayName: string) => Promise<AuthResult>;
  continueAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  deleteAccountAndData: () => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function makeLocalProfile(id = 'local-guest', displayName = 'Guest'): Profile {
  const now = new Date().toISOString();
  return {
    id,
    display_name: displayName,
    timezone: getDeviceTimezone(),
    theme_mode: 'system',
    reminder_prefs: DEFAULT_REMINDER_PREFS,
    streak_freezes_available: 2,
    created_at: now,
    updated_at: now,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadRemoteProfile = useCallback(async (user: User) => {
    if (!supabase) return;
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (data) {
      const merged = data as Profile;
      setProfile(merged);
      await writeJSON(STORAGE_KEYS.PROFILE, merged);
    } else {
      const fallback = makeLocalProfile(
        user.id,
        (user.user_metadata?.display_name as string | undefined) || user.email?.split('@')[0] || 'You'
      );
      setProfile(fallback);
      await writeJSON(STORAGE_KEYS.PROFILE, fallback);
      await supabase.from('profiles').upsert(fallback);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const cachedProfile = await readJSON<Profile | null>(STORAGE_KEYS.PROFILE, null);
      const guestFlag = await readJSON<boolean>(STORAGE_KEYS.GUEST_MODE, false);

      if (!supabase) {
        if (active) {
          setIsGuest(guestFlag);
          setProfile(cachedProfile ?? (guestFlag ? makeLocalProfile() : null));
          setLoading(false);
        }
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;

      if (data.session) {
        setSession(data.session);
        setIsGuest(false);
        if (cachedProfile && cachedProfile.id === data.session.user.id) {
          setProfile(cachedProfile);
        }
        await loadRemoteProfile(data.session.user);
      } else if (guestFlag) {
        setIsGuest(true);
        setProfile(cachedProfile ?? makeLocalProfile());
      }
      if (active) setLoading(false);
    }

    bootstrap().catch(() => {
      if (active) setLoading(false);
    });

    if (!supabase) return;

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        setIsGuest(false);
        await writeJSON(STORAGE_KEYS.GUEST_MODE, false);
        await loadRemoteProfile(nextSession.user);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadRemoteProfile]);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) {
      return { error: 'Cloud sync is not configured yet. Add .env keys or continue offline.' };
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) return { error: error.message };
    return {};
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, displayName: string): Promise<AuthResult> => {
      if (!supabase) {
        return { error: 'Cloud sync is not configured yet. Add .env keys or continue offline.' };
      }
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: displayName.trim() || email.split('@')[0] },
        },
      });
      if (error) return { error: error.message };
      return {};
    },
    []
  );

  const continueAsGuest = useCallback(async () => {
    const localProfile = (await readJSON<Profile | null>(STORAGE_KEYS.PROFILE, null)) ?? makeLocalProfile();
    await writeJSON(STORAGE_KEYS.GUEST_MODE, true);
    await writeJSON(STORAGE_KEYS.PROFILE, localProfile);
    setProfile(localProfile);
    setIsGuest(true);
  }, []);

  const signOut = useCallback(async () => {
    if (supabase && session) {
      await supabase.auth.signOut();
    }
    await writeJSON(STORAGE_KEYS.GUEST_MODE, false);
    setSession(null);
    setIsGuest(false);
    setProfile(null);
  }, [session]);

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!profile) return;
      const updated: Profile = {
        ...profile,
        ...patch,
        updated_at: new Date().toISOString(),
      };
      setProfile(updated);
      await writeJSON(STORAGE_KEYS.PROFILE, updated);
      if (supabase && session?.user) {
        await supabase.from('profiles').upsert(updated);
      }
    },
    [profile, session]
  );

  const deleteAccountAndData = useCallback(async (): Promise<AuthResult> => {
    try {
      if (supabase && session?.user) {
        const { error } = await supabase.rpc('delete_user_account');
        if (error) return { error: error.message };
        await supabase.auth.signOut();
      }
      await clearAllAppStorage();
      setSession(null);
      setIsGuest(false);
      setProfile(null);
      return {};
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Failed to delete account data.' };
    }
  }, [session]);

  const value = useMemo<AuthContextValue>(
    () => ({
      loading,
      isConfigured: isSupabaseConfigured,
      isGuest,
      session,
      user: session?.user ?? null,
      profile,
      signIn,
      signUp,
      continueAsGuest,
      signOut,
      updateProfile,
      deleteAccountAndData,
    }),
    [
      loading,
      isGuest,
      session,
      profile,
      signIn,
      signUp,
      continueAsGuest,
      signOut,
      updateProfile,
      deleteAccountAndData,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
