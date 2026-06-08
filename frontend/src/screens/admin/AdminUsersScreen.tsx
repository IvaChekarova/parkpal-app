import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator,
  TextInput, Modal, Alert, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import Toast from 'react-native-toast-message';
import { useTheme } from '../../providers/ThemeProvider';
import { adminApi } from '../../services/api';
import { Badge } from '../../components/ui/Badge';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';

type RoleFilter = 'ALL' | 'DRIVER' | 'OWNER' | 'ADMIN';

const ROLE_FILTERS: RoleFilter[] = ['ALL', 'DRIVER', 'OWNER', 'ADMIN'];
const roleVariant: any = { DRIVER: 'info', OWNER: 'success', ADMIN: 'warning' };
const statusVariant: any = { ACTIVE: 'success', SUSPENDED: 'error' };

export default function AdminUsersScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [users, setUsers] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');

  useFocusEffect(useCallback(() => { load(); }, []));

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await adminApi.getUsers();
      setUsers(data);
      setSelectedUser((current: any) => current ? data.find((u: any) => u.id === current.id) ?? null : null);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const filterLabel = (filter: RoleFilter) => {
    if (filter === 'ALL') return t('all');
    if (filter === 'DRIVER') return t('drivers');
    if (filter === 'OWNER') return t('owners');
    return t('admins');
  };

  const roleLabel = (role: string) => {
    if (role === 'DRIVER') return t('driverBadge');
    if (role === 'OWNER') return t('ownerBadge');
    return t('adminBadge');
  };

  const statusLabel = (status?: string) => status === 'SUSPENDED' ? t('suspended') : t('active');

  const filtered = users.filter(u => {
    const query = search.trim().toLowerCase();
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    const matchesSearch = !query
      || u.fullName?.toLowerCase().includes(query)
      || u.email?.toLowerCase().includes(query)
      || u.role?.toLowerCase().includes(query)
      || roleLabel(u.role).toLowerCase().includes(query);
    return matchesRole && matchesSearch;
  });

  const updateStatus = (user: any) => {
    const nextStatus = user.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    Alert.alert(
      nextStatus === 'SUSPENDED' ? t('suspendUser') : t('activateUser'),
      nextStatus === 'SUSPENDED' ? t('suspendUserConfirm') : t('activateUserConfirm'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: nextStatus === 'SUSPENDED' ? t('suspendUser') : t('activateUser'),
          style: nextStatus === 'SUSPENDED' ? 'destructive' : 'default',
          onPress: async () => {
            try {
              const { data } = await adminApi.updateUserStatus(user.id, nextStatus);
              setUsers(prev => prev.map(u => u.id === user.id ? { ...u, status: data.status } : u));
              setSelectedUser((current: any) => current?.id === user.id ? { ...current, status: data.status } : current);
              Toast.show({ type: 'success', text1: statusLabel(data.status) });
            } catch (err: any) {
              Toast.show({ type: 'error', text1: t('failed'), text2: err.message });
            }
          },
        },
      ]
    );
  };

  const renderStats = (u: any) => (
    <View style={styles.statsRow}>
      <Stat icon="calendar-outline" value={u.stats?.totalReservations ?? u._count?.reservations ?? 0} label={t('reservations')} colors={colors} />
      {(u.role === 'OWNER' || u.role === 'ADMIN') && (
        <Stat icon="business-outline" value={u.stats?.totalListings ?? u._count?.parkings ?? 0} label={t('listings')} colors={colors} />
      )}
    </View>
  );

  const renderItem = ({ item: u }: any) => (
    <TouchableOpacity
      onPress={() => setSelectedUser(u)}
      activeOpacity={0.85}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <View style={styles.cardRow}>
        <View style={[styles.avatar, { backgroundColor: Colors.primary + '20' }]}>
          <Text style={[styles.avatarText, { color: Colors.primary }]}>
            {u.fullName?.[0]?.toUpperCase() || '?'}
          </Text>
        </View>
        <View style={styles.info}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{u.fullName}</Text>
          <Text style={[styles.email, { color: colors.textSecondary }]} numberOfLines={1}>{u.email}</Text>
          <Text style={[styles.date, { color: colors.textMuted }]}>
            {t('joined')} {format(new Date(u.createdAt), 'dd MMM yyyy')}
          </Text>
        </View>
        <View style={styles.badges}>
          <Badge label={roleLabel(u.role)} variant={roleVariant[u.role] || 'info'} small />
          <Badge label={statusLabel(u.status)} variant={statusVariant[u.status || 'ACTIVE']} small />
        </View>
      </View>
      {renderStats(u)}
    </TouchableOpacity>
  );

  const renderDetailsModal = () => {
    if (!selectedUser) return null;
    const u = selectedUser;
    const stats = u.stats ?? {};
    const canShowListings = u.role === 'OWNER' || u.role === 'ADMIN';

    return (
      <Modal visible transparent animationType="slide">
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setSelectedUser(null)}>
          <TouchableOpacity activeOpacity={1} style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={styles.sheetTop}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('userDetails')}</Text>
              <TouchableOpacity onPress={() => setSelectedUser(null)} style={[styles.closeBtn, { backgroundColor: colors.surfaceAlt }]}>
                <Ionicons name="close" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.detailHeader}>
                <View style={[styles.detailAvatar, { backgroundColor: Colors.primary + '20' }]}>
                  <Text style={[styles.detailAvatarText, { color: Colors.primary }]}>{u.fullName?.[0]?.toUpperCase() || '?'}</Text>
                </View>
                <View style={styles.detailIdentity}>
                  <Text style={[styles.detailName, { color: colors.text }]}>{u.fullName}</Text>
                  <Text style={[styles.email, { color: colors.textSecondary }]}>{u.email}</Text>
                  <View style={styles.detailBadges}>
                    <Badge label={roleLabel(u.role)} variant={roleVariant[u.role] || 'info'} small />
                    <Badge label={statusLabel(u.status)} variant={statusVariant[u.status || 'ACTIVE']} small />
                  </View>
                </View>
              </View>

              <InfoRow label={t('joined')} value={format(new Date(u.createdAt), 'dd MMM yyyy')} colors={colors} />
              <InfoRow label={t('reservations')} value={String(stats.totalReservations ?? u._count?.reservations ?? 0)} colors={colors} />
              <InfoRow label={t('completedFilter')} value={String(stats.completedReservations ?? 0)} colors={colors} />
              <InfoRow label={t('cancelledFilter')} value={String(stats.cancelledReservations ?? 0)} colors={colors} />

              {canShowListings && (
                <>
                  <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('listings')}</Text>
                  <InfoRow label={t('all')} value={String(stats.totalListings ?? u._count?.parkings ?? 0)} colors={colors} />
                  <InfoRow label={t('approved')} value={String(stats.approvedListings ?? 0)} colors={colors} />
                  <InfoRow label={t('inReview')} value={String(stats.pendingListings ?? 0)} colors={colors} />
                  <InfoRow label={t('rejectedLabel')} value={String(stats.rejectedListings ?? 0)} colors={colors} />
                </>
              )}

              <TouchableOpacity
                onPress={() => updateStatus(u)}
                style={[styles.statusAction, { backgroundColor: u.status === 'SUSPENDED' ? Colors.success + '15' : Colors.error + '15' }]}
              >
                <Ionicons
                  name={u.status === 'SUSPENDED' ? 'checkmark-circle-outline' : 'ban-outline'}
                  size={18}
                  color={u.status === 'SUSPENDED' ? Colors.success : Colors.error}
                />
                <Text style={[styles.statusActionText, { color: u.status === 'SUSPENDED' ? Colors.success : Colors.error }]}>
                  {u.status === 'SUSPENDED' ? t('activateUser') : t('suspendUser')}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('users')}</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={[styles.searchBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="search-outline" size={16} color={colors.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder={t('searchUsers')}
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <View style={[styles.filters, { backgroundColor: colors.surfaceAlt }]}>
        {ROLE_FILTERS.map(filter => (
          <TouchableOpacity
            key={filter}
            onPress={() => setRoleFilter(filter)}
            style={[styles.filterChip, roleFilter === filter && { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.filterText, { color: roleFilter === filter ? colors.text : colors.textMuted }]}>
              {filterLabel(filter)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: Spacing.xl, gap: Spacing.md }}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <Text style={[styles.count, { color: colors.textSecondary }]}>{filtered.length} {t('users')}</Text>
          }
        />
      )}

      {renderDetailsModal()}
    </SafeAreaView>
  );
}

function Stat({ icon, value, label, colors }: { icon: string; value: number; label: string; colors: any }) {
  return (
    <View style={[styles.stat, { backgroundColor: colors.surfaceAlt }]}>
      <Ionicons name={icon as any} size={13} color={Colors.primary} />
      <Text style={[styles.statText, { color: colors.textSecondary }]}>{value} {label}</Text>
    </View>
  );
}

function InfoRow({ label, value, colors }: { label: string; value: string; colors: any }) {
  return (
    <View style={[styles.infoRow, { borderBottomColor: colors.border }]}>
      <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.lg, borderBottomWidth: 1 },
  title: { ...Typography.screenTitle },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, height: 54, marginHorizontal: Spacing.xl, marginTop: Spacing.xl, paddingHorizontal: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  searchInput: { flex: 1, ...Typography.body, height: 52, lineHeight: 20, paddingVertical: 0, textAlignVertical: 'center', includeFontPadding: false },
  filters: { flexDirection: 'row', marginHorizontal: Spacing.xl, marginTop: Spacing.md, borderRadius: BorderRadius.lg, padding: 4 },
  filterChip: { flex: 1, paddingVertical: 8, borderRadius: BorderRadius.md, alignItems: 'center' },
  filterText: { ...Typography.caption },
  count: { ...Typography.caption, marginBottom: Spacing.sm },
  card: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.lg },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '700', fontSize: 18 },
  info: { flex: 1 },
  name: { ...Typography.bodyMedium },
  email: { ...Typography.caption, marginTop: 2 },
  date: { ...Typography.caption, marginTop: 2 },
  badges: { alignItems: 'flex-end', gap: 6 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.md },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: BorderRadius.md },
  statText: { ...Typography.caption },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '86%', borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl, padding: Spacing.xl, paddingBottom: 40 },
  sheetTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.lg },
  sheetTitle: { ...Typography.sectionTitle },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  detailHeader: { flexDirection: 'row', gap: Spacing.md, marginBottom: Spacing.lg },
  detailAvatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  detailAvatarText: { fontWeight: '700', fontSize: 22 },
  detailIdentity: { flex: 1 },
  detailName: { ...Typography.sectionTitle },
  detailBadges: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm },
  sectionLabel: { ...Typography.captionMedium, marginTop: Spacing.lg, marginBottom: Spacing.xs },
  infoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: Spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  infoLabel: { ...Typography.body },
  infoValue: { ...Typography.bodyMedium },
  statusAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, marginTop: Spacing.xl, height: 50, borderRadius: BorderRadius.lg },
  statusActionText: { ...Typography.bodyMedium },
});
