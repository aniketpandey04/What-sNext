export interface ThemeColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  shadow: string;
}

// Calm, minimal palette inspired by stone, sage, and warm paper.
export const lightColors: ThemeColors = {
  background: '#F6F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#EFF2EE',
  border: '#E2E6E0',
  text: '#1D2621',
  textSecondary: '#4E5D55',
  textMuted: '#7C8B82',
  primary: '#2F6F5E',
  primarySoft: '#E3EFEA',
  primaryText: '#FFFFFF',
  success: '#2E7D5B',
  successSoft: '#E2F2EA',
  warning: '#B7791F',
  warningSoft: '#FBF1DC',
  danger: '#B84A4A',
  dangerSoft: '#F9E6E6',
  shadow: '#1D2621',
};

export const darkColors: ThemeColors = {
  background: '#111614',
  surface: '#19211D',
  surfaceMuted: '#222C27',
  border: '#2B3731',
  text: '#EBF0ED',
  textSecondary: '#B3C0B8',
  textMuted: '#7F8F86',
  primary: '#5BA992',
  primarySoft: '#1D332C',
  primaryText: '#0E1714',
  success: '#5EB68C',
  successSoft: '#1C3227',
  warning: '#D8A24A',
  warningSoft: '#342A18',
  danger: '#DC7575',
  dangerSoft: '#361E1E',
  shadow: '#000000',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  full: 999,
} as const;

export const typography = {
  title: { fontSize: 26, fontWeight: '700' as const, letterSpacing: -0.4 },
  heading: { fontSize: 19, fontWeight: '600' as const, letterSpacing: -0.2 },
  subheading: { fontSize: 15, fontWeight: '600' as const },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 22 },
  caption: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.3 },
};
