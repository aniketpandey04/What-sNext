import { Platform } from 'react-native';

/** Safe cross-platform light haptic feedback (no-op on web or unsupported devices). */
export async function tapHaptic(style: 'light' | 'success' = 'light'): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const Haptics = await import('expo-haptics');
    if (style === 'success') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Ignore on platforms/simulators without haptics
  }
}
