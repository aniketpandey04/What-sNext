import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { useAuth } from '@/store/AuthContext';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';

export default function AuthScreen() {
  const { colors } = useTheme();
  const { signIn, signUp, continueAsGuest, isConfigured } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setError('');
    setNotice('');
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Use at least 6 characters for your password.');
      return;
    }

    setSubmitting(true);
    const result =
      mode === 'signin'
        ? await signIn(email, password)
        : await signUp(email, password, displayName);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
    } else if (mode === 'signup') {
      setNotice('Account created. If email confirmation is enabled, check your inbox.');
    }
  };

  return (
    <Screen maxWidth={460}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.wrap}
      >
        <View style={styles.hero}>
          <View style={[styles.logoMark, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="leaf-outline" size={28} color={colors.primary} />
          </View>
          <Text style={[typography.title, { color: colors.text }]}>What'sNext</Text>
          <Text style={[typography.body, styles.subtitle, { color: colors.textSecondary }]}>
            Small daily steps, calm planning, and steady growth in your craft.
          </Text>
        </View>

        <Card style={styles.card}>
          <View style={styles.modeSwitch}>
            {(['signin', 'signup'] as const).map((item) => {
              const active = mode === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => {
                    setMode(item);
                    setError('');
                    setNotice('');
                  }}
                  style={[
                    styles.modeTab,
                    {
                      backgroundColor: active ? colors.primarySoft : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.subheading,
                      { color: active ? colors.primary : colors.textMuted },
                    ]}
                  >
                    {item === 'signin' ? 'Sign in' : 'Create account'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {!isConfigured ? (
            <View style={[styles.banner, { backgroundColor: colors.warningSoft }]}>
              <Text style={[typography.caption, { color: colors.warning }]}>
                Supabase keys are not set yet. Copy .env.example to .env to enable cloud sync,
                or continue in offline mode right now.
              </Text>
            </View>
          ) : null}

          {mode === 'signup' ? (
            <View style={styles.field}>
              <Text style={[typography.label, { color: colors.textSecondary }]}>NAME</Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="How should we greet you?"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
                ]}
              />
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>EMAIL</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>PASSWORD</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
              ]}
            />
          </View>

          {error ? (
            <Text style={[typography.caption, { color: colors.danger }]}>{error}</Text>
          ) : null}
          {notice ? (
            <Text style={[typography.caption, { color: colors.success }]}>{notice}</Text>
          ) : null}

          <Button
            label={mode === 'signin' ? 'Sign in' : 'Create account'}
            onPress={handleSubmit}
            loading={submitting}
          />
          <Button
            label="Continue offline first"
            variant="secondary"
            onPress={continueAsGuest}
          />
        </Card>

        <Text style={[typography.caption, styles.privacyNote, { color: colors.textMuted }]}>
          Your data stays private under Row Level Security. You can export or delete everything anytime.
        </Text>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    gap: spacing.xl,
    paddingTop: spacing.xl,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  logoMark: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  subtitle: {
    textAlign: 'center',
    maxWidth: 340,
  },
  card: {
    gap: spacing.md,
  },
  modeSwitch: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modeTab: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  banner: {
    padding: spacing.md,
    borderRadius: radius.md,
  },
  field: {
    gap: spacing.xs,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  privacyNote: {
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
});
