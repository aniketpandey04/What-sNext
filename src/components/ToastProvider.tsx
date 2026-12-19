import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, typography } from '@/theme/tokens';

interface ToastOptions {
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
  durationMs?: number;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => void;
  dismissToast: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const translateY = useRef(new Animated.Value(80)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 80, duration: 180, useNativeDriver: true }),
    ]).start(() => setToast(null));
  }, [opacity, translateY]);

  const showToast = useCallback(
    (options: ToastOptions) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setToast(options);
      translateY.setValue(40);
      opacity.setValue(0);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: 0, friction: 8, useNativeDriver: true }),
      ]).start();

      timerRef.current = setTimeout(() => {
        dismissToast();
      }, options.durationMs ?? 5000);
    },
    [dismissToast, opacity, translateY]
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleUndo = () => {
    const fn = toast?.onUndo;
    dismissToast();
    fn?.();
  };

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      <View style={styles.root}>
        {children}
        {toast ? (
          <Animated.View
            pointerEvents="box-none"
            style={[
              styles.container,
              {
                bottom: Math.max(insets.bottom, spacing.md) + 64,
                opacity,
                transform: [{ translateY }],
              },
            ]}
          >
            <View
              style={[
                styles.toast,
                {
                  backgroundColor: colors.text,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.message, { color: colors.background }]} numberOfLines={2}>
                {toast.message}
              </Text>
              {toast.onUndo ? (
                <Pressable onPress={handleUndo} hitSlop={8}>
                  <Text style={[styles.undo, { color: colors.primarySoft }]}>
                    {toast.undoLabel ?? 'Undo'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    alignItems: 'center',
    zIndex: 999,
  },
  toast: {
    width: '100%',
    maxWidth: 520,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    elevation: 6,
  },
  message: {
    ...typography.caption,
    fontWeight: '500',
    flex: 1,
  },
  undo: {
    ...typography.subheading,
    fontSize: 13,
  },
});
