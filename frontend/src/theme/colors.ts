export const Colors = {
  // Primary palette
  primary: '#3B82F6',
  primaryDark: '#2563EB',
  primaryLight: '#60A5FA',
  cyan: '#06B6D4',
  cyanLight: '#22D3EE',

  // Dark theme surfaces
  dark: {
    background: '#0A0E1A',
    surface: '#111827',
    surfaceAlt: '#1A2235',
    surfaceElevated: '#1E2D42',
    card: '#141B2D',
    border: '#1E293B',
    borderLight: '#2D3748',
    text: '#F1F5F9',
    textSecondary: '#94A3B8',
    textMuted: '#475569',
    tabBar: '#0D1322',
    tabBarBorder: '#1A2235',
  },

  // Light theme surfaces
  light: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceAlt: '#F1F5F9',
    surfaceElevated: '#FFFFFF',
    card: '#FFFFFF',
    border: '#E2E8F0',
    borderLight: '#CBD5E1',
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#94A3B8',
    tabBar: '#FFFFFF',
    tabBarBorder: '#E2E8F0',
  },

  // Status colors (theme-agnostic)
  success: '#10B981',
  successLight: '#D1FAE5',
  warning: '#F59E0B',
  warningLight: '#FEF3C7',
  error: '#EF4444',
  errorLight: '#FEE2E2',
  info: '#3B82F6',
  infoLight: '#DBEAFE',

  // Badge colors
  available: '#10B981',
  limited: '#F59E0B',
  full: '#EF4444',
};

export const Typography = {
  screenTitle: { fontSize: 28, fontWeight: '700' as const, letterSpacing: -0.5 },
  sectionTitle: { fontSize: 20, fontWeight: '600' as const, letterSpacing: -0.3 },
  cardTitle: { fontSize: 16, fontWeight: '600' as const },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 22 },
  bodyMedium: { fontSize: 14, fontWeight: '500' as const },
  caption: { fontSize: 12, fontWeight: '400' as const },
  captionMedium: { fontSize: 12, fontWeight: '500' as const },
  button: { fontSize: 16, fontWeight: '600' as const, letterSpacing: 0.2 },
  buttonSmall: { fontSize: 14, fontWeight: '600' as const },
  label: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.8, textTransform: 'uppercase' as const },
  price: { fontSize: 18, fontWeight: '700' as const },
  priceSmall: { fontSize: 14, fontWeight: '700' as const },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const BorderRadius = {
  sm: 6,
  md: 10,
  lg: 16,
  xl: 24,
  full: 999,
};

export const Shadows = {
  dark: {
    card: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 8 },
    button: { shadowColor: '#3B82F6', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6 },
  },
  light: {
    card: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 4 },
    button: { shadowColor: '#3B82F6', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 6 },
  },
};
