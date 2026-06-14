import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { Colors, Typography, BorderRadius, Spacing, Shadows } from '../../theme/colors';
import { Badge } from '../ui/Badge';
import { useTranslation } from 'react-i18next';

interface Reservation {
  id: string;
  status: 'PENDING' | 'UPCOMING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  reservationType: 'ONE_TIME' | 'LONG_TERM';
  startTime: string;
  endTime: string;
  totalPrice: number;
  ticketCode: string;
  parkingLocation: { name: string; address: string; city: string };
  payment?: { paymentStatus: string };
}

interface ReservationCardProps {
  reservation: Reservation;
  onPress: () => void;
  onCancel?: () => void;
}

const STATUS_VARIANTS: Record<string, any> = {
  PENDING: 'warning',
  UPCOMING: 'info',
  ACTIVE: 'success',
  COMPLETED: 'default',
  CANCELLED: 'error',
};


export const ReservationCard: React.FC<ReservationCardProps> = ({
  reservation, onPress, onCancel,
}) => {
  const { colors, isDark } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();

  const start = new Date(reservation.startTime);
  const end = new Date(reservation.endTime);
  const statusLabels: Record<string, string> = {
    PENDING: t('pendingApproval'), UPCOMING: t('upcoming'), ACTIVE: t('active'), COMPLETED: t('completed'), CANCELLED: t('cancelled'),
  };
  const statusBadge = { label: statusLabels[reservation.status] ?? reservation.status, variant: STATUS_VARIANTS[reservation.status] };

  const minNoticeMs = reservation.reservationType === 'LONG_TERM' ? 24 * 60 * 60 * 1000 : 30 * 60 * 1000;
  const cancellationDeadline = new Date(start.getTime() - minNoticeMs);
  const canCancel = reservation.status === 'PENDING'
    || (reservation.status === 'UPCOMING' && Date.now() < cancellationDeadline.getTime());
  const showTicket = reservation.status === 'UPCOMING' || reservation.status === 'ACTIVE';

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.92}
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
        isDark ? Shadows.dark.card : Shadows.light.card,
      ]}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={[styles.iconBg, { backgroundColor: Colors.infoLight }]}>
            <Ionicons name={reservation.reservationType === 'LONG_TERM' ? 'calendar-outline' : 'time-outline'} size={18} color={Colors.primary} />
          </View>
          <View>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              {reservation.parkingLocation.name}
            </Text>
            <Text style={[styles.address, { color: colors.textSecondary }]} numberOfLines={1}>
              {reservation.parkingLocation.address}
            </Text>
          </View>
        </View>
        <Badge label={statusBadge.label} variant={statusBadge.variant} small />
      </View>

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      {/* Time info */}
      <View style={styles.timeRow}>
        <View style={styles.timeBlock}>
          <Text style={[styles.timeLabel, { color: colors.textMuted }]}>{t('start')}</Text>
          <Text style={[styles.timeValue, { color: colors.text }]}>{format(start, 'MMM d')}</Text>
          <Text style={[styles.timeSmall, { color: colors.textSecondary }]}>{format(start, 'HH:mm')}</Text>
        </View>
        <Ionicons name="arrow-forward" size={16} color={colors.textMuted} />
        <View style={styles.timeBlock}>
          <Text style={[styles.timeLabel, { color: colors.textMuted }]}>{t('end')}</Text>
          <Text style={[styles.timeValue, { color: colors.text }]}>{format(end, 'MMM d')}</Text>
          <Text style={[styles.timeSmall, { color: colors.textSecondary }]}>{format(end, 'HH:mm')}</Text>
        </View>
        <View style={styles.totalBlock}>
          <Text style={[styles.totalLabel, { color: colors.textMuted }]}>{t('total')}</Text>
          <Text style={[styles.totalValue, { color: colors.text }]}>{formatPrice(reservation.totalPrice)}</Text>
        </View>
      </View>

      {/* Actions */}
      {(canCancel || showTicket) && (
        <View style={styles.actions}>
          {showTicket && (
            <TouchableOpacity
              onPress={onPress}
              style={[styles.actionBtn, { backgroundColor: Colors.primary }]}
            >
              <Ionicons name="qr-code-outline" size={14} color="#FFF" />
              <Text style={styles.actionBtnText}>{t('viewTicket')}</Text>
            </TouchableOpacity>
          )}
          {canCancel && onCancel && (
            <TouchableOpacity
              onPress={onCancel}
              style={[styles.actionBtn, { backgroundColor: 'transparent', borderWidth: 1, borderColor: Colors.error }]}
            >
              <Text style={[styles.actionBtnText, { color: Colors.error }]}>{t('cancel')}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, marginBottom: Spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flex: 1 },
  iconBg: { width: 38, height: 38, borderRadius: BorderRadius.md, alignItems: 'center', justifyContent: 'center' },
  name: { ...Typography.bodyMedium, maxWidth: 180 },
  address: { ...Typography.caption },
  divider: { height: 1, marginVertical: Spacing.md },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timeBlock: { alignItems: 'center', gap: 2 },
  timeLabel: { ...Typography.caption },
  timeValue: { ...Typography.bodyMedium },
  timeSmall: { ...Typography.caption },
  totalBlock: { alignItems: 'flex-end', gap: 4 },
  totalLabel: { ...Typography.caption },
  totalValue: { ...Typography.price },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: BorderRadius.full },
  actionBtnText: { ...Typography.captionMedium, color: '#FFF' },
});
