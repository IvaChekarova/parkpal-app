import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Typography, BorderRadius, Spacing } from '../../theme/colors';

type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'default' | 'available' | 'limited' | 'full';

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  small?: boolean;
}

const BADGE_COLORS: Record<BadgeVariant, { bg: string; text: string }> = {
  success: { bg: '#D1FAE5', text: '#065F46' },
  warning: { bg: '#FEF3C7', text: '#92400E' },
  error: { bg: '#FEE2E2', text: '#991B1B' },
  info: { bg: '#DBEAFE', text: '#1E40AF' },
  default: { bg: '#F1F5F9', text: '#475569' },
  available: { bg: '#D1FAE5', text: '#065F46' },
  limited: { bg: '#FEF3C7', text: '#92400E' },
  full: { bg: '#FEE2E2', text: '#991B1B' },
};

export const Badge: React.FC<BadgeProps> = ({ label, variant = 'default', small = false }) => {
  const { bg, text } = BADGE_COLORS[variant];
  return (
    <View style={[styles.badge, { backgroundColor: bg }, small && styles.small]}>
      <Text style={[styles.text, { color: text }, small && styles.smallText]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    alignSelf: 'flex-start',
  },
  small: { paddingHorizontal: 8, paddingVertical: 3 },
  text: { ...Typography.captionMedium },
  smallText: { fontSize: 11 },
});
