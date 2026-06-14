import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { reservationApi } from '../../services/api';
import { Header } from '../../components/ui/Header';
import { ReservationCard } from '../../components/reservation/ReservationCard';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import Toast from 'react-native-toast-message';
import { useTranslation } from 'react-i18next';

type TabType = 'ONE_TIME' | 'LONG_TERM';

export default function ReservationsScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [reservations, setReservations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabType>('ONE_TIME');

  useFocusEffect(
    useCallback(() => {
      loadReservations();
    }, [])
  );

  const loadReservations = async () => {
    try {
      setLoading(true);
      const { data } = await reservationApi.getMine();
      setReservations(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async (id: string) => {
    Alert.alert(t('cancelReservation'), t('cancelConfirmMsg'), [
      { text: t('keepIt'), style: 'cancel' },
      {
        text: t('cancel'), style: 'destructive',
        onPress: async () => {
          try {
            await reservationApi.cancel(id);
            Toast.show({ type: 'success', text1: t('reservationCancelled') });
            loadReservations();
          } catch (err: any) {
            Toast.show({ type: 'error', text1: t('failed'), text2: err.message });
          }
        },
      },
    ]);
  };

  const filtered = reservations.filter(r =>
    r.reservationType === tab && (r.status === 'PENDING' || r.status === 'UPCOMING' || r.status === 'ACTIVE')
  );
  const pending = filtered.filter(r => r.status === 'PENDING');
  const active = filtered.filter(r => r.status === 'ACTIVE');
  const upcoming = filtered.filter(r => r.status === 'UPCOMING');

  const renderSection = (title: string, items: any[]) => {
    if (items.length === 0) return null;
    return (
      <View style={styles.section}>
        <View style={[styles.sectionHeader]}>
          <View style={[styles.dot, { backgroundColor: title === t('active') ? Colors.success : Colors.warning }]} />
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
        </View>
        {items.map(r => (
          <ReservationCard
            key={r.id}
            reservation={r}
            onPress={() => navigation.navigate('DigitalTicket', { reservation: r })}
            onCancel={() => handleCancel(r.id)}
          />
        ))}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.headerArea, { borderBottomColor: colors.border }]}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.text }]}>{t('myReservations')}</Text>
          <TouchableOpacity onPress={() => navigation.navigate('History')}>
            <Text style={[styles.historyLink, { color: Colors.primary }]}>{t('history')}</Text>
          </TouchableOpacity>
        </View>

        {/* Tab selector */}
        <View style={[styles.tabs, { backgroundColor: colors.surfaceAlt }]}>
          {(['ONE_TIME', 'LONG_TERM'] as const).map(tabType => (
            <TouchableOpacity
              key={tabType}
              onPress={() => setTab(tabType)}
              style={[styles.tab, tab === tabType && { backgroundColor: colors.surface }]}
            >
              <Text style={[styles.tabText, { color: tab === tabType ? colors.text : colors.textMuted }]}>
                {tabType === 'ONE_TIME' ? t('oneTime') : t('longTerm')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xxxl }} />
      ) : (
        <FlatList
          data={[]}
          renderItem={null}
          ListHeaderComponent={() => (
            <View style={styles.listContent}>
              {renderSection(t('pendingApproval'), pending)}
              {renderSection(t('active'), active)}
              {renderSection(t('upcoming'), upcoming)}
              {pending.length === 0 && active.length === 0 && upcoming.length === 0 && (
                <View style={styles.empty}>
                  <Ionicons name="calendar-outline" size={56} color={colors.textMuted} />
                  <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('noReservations')}</Text>
                  <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                    {t('noReservationsDesc')}
                  </Text>
                  <TouchableOpacity
                    onPress={() => navigation.navigate('Home')}
                    style={[styles.findBtn, { backgroundColor: Colors.primary }]}
                  >
                    <Text style={styles.findBtnText}>{t('findParkingBtn')}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
          style={styles.list}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerArea: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.md, borderBottomWidth: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.md, marginTop: Spacing.sm },
  title: { ...Typography.screenTitle },
  historyLink: { ...Typography.bodyMedium },
  tabs: { flexDirection: 'row', borderRadius: BorderRadius.lg, padding: 4, gap: 4 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: BorderRadius.md, alignItems: 'center' },
  tabText: { ...Typography.bodyMedium },
  list: { flex: 1 },
  listContent: { padding: Spacing.xl },
  section: { marginBottom: Spacing.xl },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: Spacing.md },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sectionTitle: { ...Typography.bodyMedium },
  empty: { alignItems: 'center', paddingTop: 60, gap: Spacing.md },
  emptyTitle: { ...Typography.sectionTitle },
  emptyText: { ...Typography.body, textAlign: 'center' },
  findBtn: { paddingHorizontal: Spacing.xxl, paddingVertical: 14, borderRadius: BorderRadius.lg, marginTop: Spacing.md },
  findBtnText: { color: '#FFF', ...Typography.bodyMedium },
});
