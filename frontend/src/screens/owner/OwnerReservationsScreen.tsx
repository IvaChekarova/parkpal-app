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

export default function OwnerReservationsScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();
  const [reservations, setReservations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(useCallback(() => { load(); }, []));

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await ownerApi.getReservations();
      setReservations(data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const statusVariant: any = { UPCOMING: 'info', ACTIVE: 'success', COMPLETED: 'success', CANCELLED: 'error' };
  const statusLabel: any = { UPCOMING: t('upcoming'), ACTIVE: t('active'), COMPLETED: t('completed'), CANCELLED: t('cancelled') };

  const renderItem = ({ item: r }: any) => (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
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
        <Badge label={statusLabel[r.status] ?? r.status} variant={statusVariant[r.status] || 'info'} size="sm" />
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
      </View>
    </View>
  );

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
      ) : reservations.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="receipt-outline" size={56} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('noOwnerReservations')}</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('noOwnerReservationsDesc')}</Text>
        </View>
      ) : (
        <FlatList
          data={reservations}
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
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xxxl, gap: Spacing.md },
  emptyTitle: { ...Typography.sectionTitle },
  emptyText: { ...Typography.body, textAlign: 'center' },
});
