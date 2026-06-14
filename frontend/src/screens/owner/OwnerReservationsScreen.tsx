import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { ownerApi } from '../../services/api';
import { Badge } from '../../components/ui/Badge';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import { useTranslation } from 'react-i18next';
import Toast from 'react-native-toast-message';

export default function OwnerReservationsScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();
  const selectedReservationId = route.params?.reservationId;
  const [reservations, setReservations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);

  useFocusEffect(useCallback(() => { load(); }, []));

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await ownerApi.getReservations();
      setReservations(data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const handleApprove = async (id: string) => {
    setActingId(id);
    try {
      await ownerApi.approveReservation(id);
      Toast.show({ type: 'success', text1: t('reservationApprovedToast') });
      await load();
    } catch (err: any) {
      Toast.show({ type: 'error', text1: t('actionFailed'), text2: err.message });
    } finally { setActingId(null); }
  };

  const handleReject = async (id: string) => {
    setActingId(id);
    try {
      await ownerApi.rejectReservation(id);
      Toast.show({ type: 'success', text1: t('reservationRejectedToast') });
      await load();
    } catch (err: any) {
      Toast.show({ type: 'error', text1: t('actionFailed'), text2: err.message });
    } finally { setActingId(null); }
  };

  const statusVariant: any = { PENDING: 'warning', UPCOMING: 'info', ACTIVE: 'success', COMPLETED: 'success', CANCELLED: 'error' };
  const statusLabel: any = { PENDING: t('pendingApproval'), UPCOMING: t('upcoming'), ACTIVE: t('active'), COMPLETED: t('completed'), CANCELLED: t('cancelled') };

  const renderItem = ({ item: r }: any) => {
    const isSelected = r.id === selectedReservationId;
    return (
    <View style={[
      styles.card,
      {
        backgroundColor: isSelected ? Colors.primary + '08' : colors.surface,
        borderColor: isSelected ? Colors.primary : colors.border,
      },
    ]}>
      <View style={styles.cardTop}>
        <View style={styles.userInfo}>
          <View style={[styles.avatar, { backgroundColor: Colors.primary + '20' }]}>
            <Text style={[styles.avatarText, { color: Colors.primary }]}>
              {r.user?.fullName?.[0]?.toUpperCase() || '?'}
            </Text>
          </View>
          <View>
            <Text style={[styles.userName, { color: colors.text }]}>{r.user?.fullName}</Text>
            <Text style={[styles.parkingName, { color: colors.textSecondary }]}>{r.parkingLocation?.name}</Text>
          </View>
        </View>
        <Badge label={statusLabel[r.status] ?? r.status} variant={statusVariant[r.status] || 'info'} small />
      </View>

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      <View style={styles.details}>
        <View style={styles.detailRow}>
          <Ionicons name="calendar-outline" size={13} color={colors.textMuted} />
          <Text style={[styles.detailText, { color: colors.textSecondary }]}>
            {format(new Date(r.startTime), 'dd MMM yyyy, HH:mm')} → {format(new Date(r.endTime), 'HH:mm')}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="repeat-outline" size={13} color={colors.textMuted} />
          <Text style={[styles.detailText, { color: colors.textSecondary }]}>{r.reservationType === 'ONE_TIME' ? t('oneTime') : t('longTerm')}</Text>
        </View>
        <View style={[styles.detailRow, styles.priceRow]}>
          <Text style={[styles.price, { color: Colors.primary }]}>{formatPrice(r.totalPrice)}</Text>
        </View>
        {r.status === 'PENDING' && r.payment?.cardLast4 && (
          <View style={styles.detailRow}>
            <Ionicons name="card-outline" size={13} color={colors.textMuted} />
            <Text style={[styles.detailText, { color: colors.textSecondary }]}>
              {t('cardToCharge')}: {r.payment.cardBrand || t('card')} •••• {r.payment.cardLast4}
            </Text>
          </View>
        )}
      </View>

      {r.status === 'PENDING' && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: Colors.error + '15', borderColor: Colors.error + '40' }]}
            onPress={() => handleReject(r.id)}
            disabled={actingId === r.id}
          >
            <Ionicons name="close" size={15} color={Colors.error} />
            <Text style={[styles.actionText, { color: Colors.error }]}>{t('decline')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: Colors.success + '15', borderColor: Colors.success + '40' }]}
            onPress={() => handleApprove(r.id)}
            disabled={actingId === r.id}
          >
            {actingId === r.id ? (
              <ActivityIndicator size="small" color={Colors.success} />
            ) : (
              <>
                <Ionicons name="checkmark" size={15} color={Colors.success} />
                <Text style={[styles.actionText, { color: Colors.success }]}>{t('approve')}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
    );
  };

  const orderedReservations = selectedReservationId
    ? [...reservations].sort((a, b) => Number(b.id === selectedReservationId) - Number(a.id === selectedReservationId))
    : reservations;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('ownerReservations')}</Text>
        <View style={{ width: 22 }} />
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 60 }} />
      ) : orderedReservations.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="receipt-outline" size={56} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('noOwnerReservations')}</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('noOwnerReservationsDesc')}</Text>
        </View>
      ) : (
        <FlatList
          data={orderedReservations}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: Spacing.xl, gap: Spacing.md }}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.lg, borderBottomWidth: 1 },
  title: { ...Typography.screenTitle },
  card: { borderRadius: BorderRadius.xl, borderWidth: 1, overflow: 'hidden', padding: Spacing.lg },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.md },
  userInfo: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '700', fontSize: 16 },
  userName: { ...Typography.bodyMedium },
  parkingName: { ...Typography.caption },
  divider: { height: 1, marginBottom: Spacing.md },
  details: { gap: Spacing.sm },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailText: { ...Typography.caption },
  priceRow: { justifyContent: 'space-between', marginTop: Spacing.sm },
  price: { ...Typography.bodyMedium },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: BorderRadius.md, borderWidth: 1 },
  actionText: { ...Typography.captionMedium },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xxxl, gap: Spacing.md },
  emptyTitle: { ...Typography.sectionTitle },
  emptyText: { ...Typography.body, textAlign: 'center' },
});
