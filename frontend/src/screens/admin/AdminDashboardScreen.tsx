import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { adminApi } from '../../services/api';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import { useTranslation } from 'react-i18next';

export default function AdminDashboardScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(useCallback(() => { load(); }, []));

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await adminApi.getStats();
      setStats(data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const StatCard = ({ icon, label, value, color, sub }: any) => (
    <View style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.statIcon, { backgroundColor: (color || Colors.primary) + '20' }]}>
        <Ionicons name={icon} size={20} color={color || Colors.primary} />
      </View>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
      {sub && <Text style={[styles.statSub, { color: color || Colors.primary }]}>{sub}</Text>}
    </View>
  );

  const NavRow = ({ icon, label, badge, onPress, color }: any) => (
    <TouchableOpacity onPress={onPress} style={[styles.navRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.navIcon, { backgroundColor: (color || Colors.primary) + '15' }]}>
        <Ionicons name={icon} size={20} color={color || Colors.primary} />
      </View>
      <Text style={[styles.navLabel, { color: colors.text }]}>{label}</Text>
      {badge !== undefined && badge > 0 && (
        <View style={[styles.badge, { backgroundColor: Colors.error }]}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      )}
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('adminPanel')}</Text>
        <View style={{ width: 22 }} />
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 60 }} />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.greeting}>
            <Text style={[styles.greetText, { color: colors.text }]}>{t('platformOverview')}</Text>
            <Text style={[styles.greetSub, { color: colors.textSecondary }]}>{t('adminControlPanel')}</Text>
          </View>

          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('platformStats').toUpperCase()}</Text>
          <View style={styles.statsGrid}>
            <StatCard icon="people-outline" label={t('totalUsers')} value={stats?.totalUsers ?? 0} />
            <StatCard icon="business-outline" label={t('parkings')} value={stats?.totalParkings ?? 0} color={Colors.cyan} />
            <StatCard icon="calendar-outline" label={t('reservations')} value={stats?.totalReservations ?? 0} color={Colors.success} />
            <StatCard icon="hourglass-outline" label={t('pending')} value={stats?.pendingParkings ?? 0} color={Colors.warning} sub={t('needReview')} />
          </View>

          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('management').toUpperCase()}</Text>
          <View style={styles.navList}>
            <NavRow icon="person-outline" label={t('users')} onPress={() => navigation.navigate('AdminUsers')} />
            <NavRow icon="business-outline" label={t('parkingListings')} badge={stats?.pendingParkings} onPress={() => navigation.navigate('AdminParkings')} color={Colors.cyan} />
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
  greeting: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.xl, paddingBottom: Spacing.md },
  greetText: { ...Typography.sectionTitle },
  greetSub: { ...Typography.body, marginTop: 4 },
  sectionLabel: { ...Typography.caption, letterSpacing: 0.8, paddingHorizontal: Spacing.xl, marginTop: Spacing.xl, marginBottom: Spacing.md },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.xl, gap: Spacing.md },
  statCard: { width: '47%', padding: Spacing.lg, borderRadius: BorderRadius.xl, borderWidth: 1, alignItems: 'flex-start', gap: Spacing.sm },
  statIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  statValue: { ...Typography.sectionTitle },
  statLabel: { ...Typography.caption },
  statSub: { ...Typography.caption, fontWeight: '600' },
  navList: { paddingHorizontal: Spacing.xl, gap: Spacing.sm },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg, borderRadius: BorderRadius.xl, borderWidth: 1 },
  navIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  navLabel: { flex: 1, ...Typography.body },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: BorderRadius.full },
  badgeText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
});
