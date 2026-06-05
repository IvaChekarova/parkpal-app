import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { useNotifications } from '../../providers/NotificationProvider';
import { ownerApi } from '../../services/api';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import { useTranslation } from 'react-i18next';

function fmtRating(r: number): string {
  return r % 1 === 0 ? String(Math.round(r)) : r.toFixed(1);
}

export default function OwnerDashboardScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();
  const { unreadCount, refetch: refetchNotifications } = useNotifications();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(useCallback(() => {
    load();
    refetchNotifications();
  }, [refetchNotifications]));

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await ownerApi.getStats();
      setStats(data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const StatCard = ({ icon, label, value, color }: any) => (
    <View style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.statIcon, { backgroundColor: (color || Colors.primary) + '20' }]}>
        <Ionicons name={icon} size={22} color={color || Colors.primary} />
      </View>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );

  const QuickAction = ({ icon, label, onPress, color }: any) => (
    <TouchableOpacity onPress={onPress} style={[styles.quickAction, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.qaIcon, { backgroundColor: (color || Colors.primary) + '15' }]}>
        <Ionicons name={icon} size={22} color={color || Colors.primary} />
      </View>
      <Text style={[styles.qaLabel, { color: colors.text }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        {navigation.canGoBack() ? (
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 22 }} />
        )}
        <Text style={[styles.title, { color: colors.text }]}>{t('ownerDashboard')}</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Notifications')} style={styles.notificationBtn}>
          <Ionicons name="notifications-outline" size={22} color={colors.text} />
          {unreadCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 60 }} />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Greeting */}
          <View style={styles.greeting}>
            <Text style={[styles.greetText, { color: colors.text }]}>{t('ownerGreeting')}</Text>
            <Text style={[styles.greetSub, { color: colors.textSecondary }]}>{t('ownerGreetingSub')}</Text>
          </View>

          {/* Stats grid */}
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('overviewSection').toUpperCase()}</Text>
          <View style={styles.statsGrid}>
            <StatCard icon="business-outline"  label={t('activeListings')} value={stats?.activeListings ?? 0} />
            <StatCard icon="calendar-outline"  label={t('totalBookings')}  value={stats?.totalReservations ?? 0} color={Colors.cyan} />
            <StatCard icon="cash-outline"      label={t('estEarnings')}    value={formatPrice(stats?.totalEarnings ?? 0)} color={Colors.success} />
            <StatCard icon="star-outline"      label={t('avgRating')}      value={stats?.avgRating != null ? `${fmtRating(Number(stats.avgRating))} / 5` : t('noRating')} color={Colors.warning} />
          </View>

          {/* Pending review banner */}
          {(stats?.pendingListings ?? 0) > 0 && (
            <TouchableOpacity
              onPress={() => navigation.navigate('OwnerListings')}
              style={[styles.pendingBanner, { backgroundColor: Colors.warning + '18', borderColor: Colors.warning + '40' }]}
            >
              <Ionicons name="time-outline" size={16} color={Colors.warning} />
              <Text style={[styles.pendingText, { color: Colors.warning }]}>
                {t('pendingReviewBanner', { count: stats.pendingListings })}
              </Text>
              <Ionicons name="chevron-forward" size={14} color={Colors.warning} />
            </TouchableOpacity>
          )}

          {/* Quick actions */}
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('manageSection').toUpperCase()}</Text>
          <View style={styles.actions}>
            <QuickAction icon="add-circle-outline" label={t('addNewParking')}   onPress={() => navigation.navigate('AddParking')} />
            <QuickAction icon="list-outline"       label={t('myListings')}      onPress={() => navigation.navigate('OwnerListings')} />
            <QuickAction icon="receipt-outline"    label={t('ownerReservations')} onPress={() => navigation.navigate('OwnerReservations')} color={Colors.cyan} />
            <QuickAction icon="star-outline"       label={t('reviews')}           onPress={() => navigation.navigate('OwnerReviews')}       color={Colors.warning} />
          </View>


          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.lg, borderBottomWidth: 1 },
  title: { ...Typography.screenTitle },
  notificationBtn: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute', top: -8, right: -8,
    minWidth: 16, height: 16, borderRadius: 8,
    backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#FFF', fontSize: 10, fontWeight: '700' },
  greeting: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.xl, paddingBottom: Spacing.lg },
  greetText: { ...Typography.sectionTitle },
  greetSub: { ...Typography.body, marginTop: 4 },
  sectionTitle: { ...Typography.caption, letterSpacing: 0.8, paddingHorizontal: Spacing.xl, marginTop: Spacing.xl, marginBottom: Spacing.md },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.xl, gap: Spacing.md },
  statCard: { width: '47%', padding: Spacing.lg, borderRadius: BorderRadius.xl, borderWidth: 1, alignItems: 'flex-start', gap: Spacing.sm },
  statIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statValue: { ...Typography.sectionTitle },
  statLabel: { ...Typography.caption },
  pendingBanner: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    marginHorizontal: Spacing.xl, marginTop: Spacing.lg,
    padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1,
  },
  pendingText: { ...Typography.caption, flex: 1 },
  actions: { paddingHorizontal: Spacing.xl, gap: Spacing.sm },
  quickAction: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg, borderRadius: BorderRadius.xl, borderWidth: 1 },
  qaIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  qaLabel: { flex: 1, ...Typography.body },
});
