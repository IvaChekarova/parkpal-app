import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { Colors, Typography, Spacing } from '../../theme/colors';

interface HeaderProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightIcon?: string;
  onRightPress?: () => void;
  rightBadge?: number;
  locationText?: string;
  showLogo?: boolean;
  transparent?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  title, showBack, onBack, rightIcon, onRightPress, rightBadge,
  locationText, showLogo, transparent,
}) => {
  const { colors } = useTheme();

  return (
    <View style={[
      styles.header,
      { backgroundColor: transparent ? 'transparent' : colors.surface },
      !transparent && { borderBottomWidth: 1, borderBottomColor: colors.border },
    ]}>
      <View style={styles.left}>
        {showBack && (
          <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.7}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </TouchableOpacity>
        )}
        {showLogo && (
          <View style={styles.logo}>
            <View style={[styles.logoIcon, { backgroundColor: Colors.primary }]}>
              <Ionicons name="car-sport" size={16} color="#FFF" />
            </View>
            <Text style={[styles.logoText, { color: colors.text }]}>ParkPal</Text>
          </View>
        )}
        {title && !showLogo && (
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        )}
      </View>

      <View style={styles.center}>
        {locationText && (
          <TouchableOpacity style={[styles.locationPill, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="location" size={12} color={Colors.primary} />
            <Text style={[styles.locationText, { color: colors.textSecondary }]} numberOfLines={1}>
              {locationText}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.right}>
        {rightIcon && (
          <TouchableOpacity onPress={onRightPress} style={styles.iconBtn} activeOpacity={0.7}>
            <View style={[styles.iconBg, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name={rightIcon as any} size={20} color={colors.text} />
              {!!rightBadge && rightBadge > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{rightBadge > 99 ? '99+' : rightBadge}</Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    height: 60,
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flex: 1 },
  center: { flex: 1, alignItems: 'center' },
  right: { flex: 1, alignItems: 'flex-end' },
  backBtn: { padding: 4 },
  logo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoIcon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  logoText: { fontSize: 18, fontWeight: '700', letterSpacing: -0.5 },
  title: { ...Typography.sectionTitle },
  locationPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, maxWidth: 140,
  },
  locationText: { ...Typography.caption },
  iconBtn: {},
  iconBg: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute', top: -4, right: -4,
    minWidth: 16, height: 16, borderRadius: 8,
    backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#FFF', fontSize: 10, fontWeight: '700' },
});
