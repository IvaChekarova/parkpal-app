import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { ownerApi } from '../../services/api';
import { Badge } from '../../components/ui/Badge';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import Toast from 'react-native-toast-message';
import { useTranslation } from 'react-i18next';

const REJECTION_REASON_KEYS = [
  'rejectReasonImages',
  'rejectReasonAddress',
  'rejectReasonDuplicate',
  'rejectReasonMissingInfo',
];

const REJECTION_REASON_ALIASES: Record<string, string> = {
  'Images do not clearly show the parking space.': 'rejectReasonImages',
  'Images do not clearly show a parking space.': 'rejectReasonImages',
  'Сликите не го прикажуваат јасно паркинг местото.': 'rejectReasonImages',
  'Address could not be verified.': 'rejectReasonAddress',
  'Адресата не може да се потврди.': 'rejectReasonAddress',
  'Duplicate listing.': 'rejectReasonDuplicate',
  'Дупликат листинг.': 'rejectReasonDuplicate',
  'Missing required information.': 'rejectReasonMissingInfo',
  'Недостасуваат потребни информации.': 'rejectReasonMissingInfo',
  'Insufficient photo quality.': 'rejectReasonMissingInfo',
};

export default function OwnerListingsScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();
  const [parkings, setParkings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(useCallback(() => { load(); }, []));

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await ownerApi.getParkings();
      setParkings(data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const handleToggle = async (id: string, isActive: boolean) => {
    Alert.alert(
      isActive ? t('pauseListingTitle') : t('activateListingTitle'),
      isActive ? t('pauseListingMsg') : t('activateListingMsg'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: isActive ? t('pauseListing') : t('activateListing'),
          onPress: async () => {
            try {
              await ownerApi.toggleActive(id);
              Toast.show({ type: 'success', text1: isActive ? t('listingPaused') : t('listingActivated') });
              load();
            } catch {
              Toast.show({ type: 'error', text1: t('failedToUpdate') });
            }
          },
        },
      ]
    );
  };

  const getStatusVariant = (p: any) => {
    if (p.approvalStatus === 'PENDING')  return 'info';
    if (p.approvalStatus === 'REJECTED') return 'error';
    if (!p.isActive)                     return 'default';
    return 'success';
  };

  const getStatusLabel = (p: any) => {
    if (p.approvalStatus === 'PENDING')  return t('inReview');
    if (p.approvalStatus === 'REJECTED') return t('rejectedLabel');
    if (!p.isActive)                     return t('paused');
    return t('active');
  };

  const formatRejectionReason = (reason?: string) => {
    if (!reason) return '';
    const key = REJECTION_REASON_KEYS.includes(reason) ? reason : REJECTION_REASON_ALIASES[reason];
    return key ? t(key) : reason;
  };

  const renderItem = ({ item: p }: any) => (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.cardHeader}>
        <View style={styles.cardTitle}>
          <Text style={[styles.cardName, { color: colors.text }]} numberOfLines={1}>{p.name}</Text>
          <Text style={[styles.cardAddress, { color: colors.textSecondary }]} numberOfLines={1}>{p.address}</Text>
        </View>
        <Badge label={getStatusLabel(p)} variant={getStatusVariant(p)} small />
      </View>

      <View style={[styles.infoRow]}>
        <View style={styles.infoItem}>
          <Ionicons name="cash-outline" size={14} color={Colors.primary} />
          <Text style={[styles.infoText, { color: colors.textSecondary }]}>{formatPrice(p.pricePerHour)}{t('perHr')}</Text>
        </View>
        <View style={styles.infoItem}>
          <Ionicons name="car-outline" size={14} color={Colors.primary} />
          <Text style={[styles.infoText, { color: colors.textSecondary }]}>{p.totalSpots} {t('spots')}</Text>
        </View>
        <View style={styles.infoItem}>
          <Ionicons name="time-outline" size={14} color={Colors.primary} />
          <Text style={[styles.infoText, { color: colors.textSecondary }]}>{p.opensAt}–{p.closesAt}</Text>
        </View>
      </View>

      {p.approvalStatus === 'REJECTED' && p.rejectionReason && (
        <View style={[styles.rejectionBox, { backgroundColor: Colors.error + '10', borderColor: Colors.error + '30' }]}>
          <Ionicons name="alert-circle-outline" size={16} color={Colors.error} />
          <View style={styles.rejectionTextWrap}>
            <Text style={[styles.rejectionLabel, { color: Colors.error }]}>{t('reasonForRejection')}</Text>
            <Text style={[styles.rejectionText, { color: colors.textSecondary }]}>{formatRejectionReason(p.rejectionReason)}</Text>
          </View>
        </View>
      )}

      <View style={[styles.cardActions, { borderTopColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.navigate('AddParking', { parking: p })} style={styles.actionBtn}>
          <Ionicons name="create-outline" size={16} color={Colors.primary} />
          <Text style={[styles.actionText, { color: Colors.primary }]}>{t('edit')}</Text>
        </TouchableOpacity>
        {p.approvalStatus === 'APPROVED' && (
          <>
            <View style={[styles.actionDivider, { backgroundColor: colors.border }]} />
            <TouchableOpacity onPress={() => handleToggle(p.id, p.isActive)} style={styles.actionBtn}>
              <Ionicons name={p.isActive ? 'pause-circle-outline' : 'play-circle-outline'} size={16} color={p.isActive ? Colors.warning : Colors.success} />
              <Text style={[styles.actionText, { color: p.isActive ? Colors.warning : Colors.success }]}>{p.isActive ? t('pauseListing') : t('activateListing')}</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('myListings')}</Text>
        <TouchableOpacity onPress={() => navigation.navigate('AddParking')} style={[styles.addBtn, { backgroundColor: Colors.primary }]}>
          <Ionicons name="add" size={20} color="#FFF" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 60 }} />
      ) : parkings.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="business-outline" size={56} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('noListingsYet')}</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('noListingsDesc')}</Text>
          <TouchableOpacity onPress={() => navigation.navigate('AddParking')} style={[styles.addFirst, { backgroundColor: Colors.primary }]}>
            <Text style={styles.addFirstText}>{t('addParkingSpace')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={parkings}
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
  addBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: BorderRadius.xl, borderWidth: 1, overflow: 'hidden' },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', padding: Spacing.lg, paddingBottom: Spacing.md },
  cardTitle: { flex: 1, marginRight: Spacing.md },
  cardName: { ...Typography.bodyMedium },
  cardAddress: { ...Typography.caption, marginTop: 2 },
  infoRow: { flexDirection: 'row', gap: Spacing.xl, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  infoItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  infoText: { ...Typography.caption },
  rejectionBox: {
    flexDirection: 'row', gap: Spacing.sm,
    marginHorizontal: Spacing.lg, marginBottom: Spacing.lg,
    padding: Spacing.md, borderRadius: BorderRadius.md, borderWidth: 1,
  },
  rejectionTextWrap: { flex: 1, gap: 2 },
  rejectionLabel: { ...Typography.captionMedium },
  rejectionText: { ...Typography.caption },
  cardActions: { flexDirection: 'row', borderTopWidth: 1 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: Spacing.md },
  actionText: { ...Typography.captionMedium },
  actionDivider: { width: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xxxl, gap: Spacing.md },
  emptyTitle: { ...Typography.sectionTitle },
  emptyText: { ...Typography.body, textAlign: 'center' },
  addFirst: { paddingHorizontal: Spacing.xxl, paddingVertical: 14, borderRadius: BorderRadius.lg, marginTop: Spacing.md },
  addFirstText: { color: '#FFF', ...Typography.bodyMedium },
});
