import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator,
  Alert, Modal, TextInput, ScrollView, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { adminApi } from '../../services/api';
import { Badge } from '../../components/ui/Badge';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import Toast from 'react-native-toast-message';

type Filter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

const REJECT_PRESETS = [
  'Images do not clearly show a parking space.',
  'Address could not be verified.',
  'Duplicate listing.',
  'Insufficient photo quality.',
];

export default function AdminParkingsScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { formatPrice } = useCurrency();
  const [parkings, setParkings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('PENDING');

  // Rejection modal state
  const [rejectTarget, setRejectTarget] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useFocusEffect(useCallback(() => { load(); }, []));

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await adminApi.getParkings();
      setParkings(data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const handleApprove = (id: string, name: string) => {
    Alert.alert('Approve Listing', `"${name}" will go live and appear in search results.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve', onPress: async () => {
          try {
            await adminApi.approveParking(id);
            Toast.show({ type: 'success', text1: 'Listing approved' });
            load();
          } catch { Toast.show({ type: 'error', text1: 'Failed to approve' }); }
        },
      },
    ]);
  };

  const openRejectModal = (id: string) => {
    setRejectTarget(id);
    setRejectReason('');
  };

  const confirmReject = async () => {
    if (!rejectTarget) return;
    try {
      await adminApi.rejectParking(rejectTarget, rejectReason.trim() || undefined);
      Toast.show({ type: 'success', text1: 'Listing rejected' });
      setRejectTarget(null);
      load();
    } catch {
      Toast.show({ type: 'error', text1: 'Failed to reject' });
    }
  };

  const statusVariant: any = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'error' };
  const filtered = filter === 'ALL' ? parkings : parkings.filter(p => (p.approvalStatus || 'PENDING') === filter);

  const renderItem = ({ item: p }: any) => {
    const isPending = !p.approvalStatus || p.approvalStatus === 'PENDING';
    const images: any[] = p.images || [];

    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {/* Header */}
        <View style={styles.cardTop}>
          <View style={styles.cardInfo}>
            <Text style={[styles.cardName, { color: colors.text }]} numberOfLines={1}>{p.name}</Text>
            <Text style={[styles.cardAddress, { color: colors.textSecondary }]} numberOfLines={1}>
              {p.address}, {p.city}
            </Text>
            <View style={styles.ownerRow}>
              <Ionicons name="person-outline" size={12} color={colors.textMuted} />
              <Text style={[styles.ownerText, { color: colors.textMuted }]}>{p.owner?.fullName || 'Unknown owner'}</Text>
            </View>
          </View>
          <Badge label={p.approvalStatus || 'PENDING'} variant={statusVariant[p.approvalStatus || 'PENDING']} small />
        </View>

        {/* Info row */}
        <View style={[styles.infoRow, { borderTopColor: colors.border }]}>
          <InfoChip icon="cash-outline" text={`${formatPrice(p.pricePerHour)}/hr`} colors={colors} />
          <InfoChip icon="car-outline" text={`${p.totalSpots} spots`} colors={colors} />
          <InfoChip icon="time-outline" text={`${p.opensAt}–${p.closesAt}`} colors={colors} />
        </View>

        {/* Images */}
        {images.length > 0 && (
          <View style={styles.imageSection}>
            <Text style={[styles.imagesLabel, { color: colors.textMuted }]}>
              {images.length} photo{images.length !== 1 ? 's' : ''} submitted
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.imageRow}
            >
              {images.map((img: any, i: number) => (
                <View key={i} style={styles.imgWrap}>
                  <Image
                    source={{ uri: img.imageUrl }}
                    style={styles.img}
                    resizeMode="cover"
                  />
                  {img.isPrimary && (
                    <View style={styles.primaryBadge}>
                      <Text style={styles.primaryText}>Cover</Text>
                    </View>
                  )}
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {images.length === 0 && isPending && (
          <View style={[styles.noImages, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="image-outline" size={16} color={colors.textMuted} />
            <Text style={[styles.noImagesText, { color: colors.textMuted }]}>No images submitted</Text>
          </View>
        )}

        {/* Actions */}
        {isPending && (
          <View style={[styles.actions, { borderTopColor: colors.border }]}>
            <TouchableOpacity
              onPress={() => handleApprove(p.id, p.name)}
              style={[styles.actionBtn, { backgroundColor: Colors.success + '15' }]}
            >
              <Ionicons name="checkmark-circle-outline" size={16} color={Colors.success} />
              <Text style={[styles.actionText, { color: Colors.success }]}>Approve</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => openRejectModal(p.id)}
              style={[styles.actionBtn, { backgroundColor: Colors.error + '15' }]}
            >
              <Ionicons name="close-circle-outline" size={16} color={Colors.error} />
              <Text style={[styles.actionText, { color: Colors.error }]}>Reject</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Parking Listings</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={[styles.filters, { backgroundColor: colors.surfaceAlt }]}>
        {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map(f => (
          <TouchableOpacity
            key={f}
            onPress={() => setFilter(f)}
            style={[styles.filterChip, filter === f && { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.filterText, { color: filter === f ? colors.text : colors.textMuted }]}>
              {f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 60 }} />
      ) : filtered.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="business-outline" size={56} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>No listings</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: Spacing.xl, gap: Spacing.md }}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <Text style={[styles.count, { color: colors.textSecondary }]}>{filtered.length} listing{filtered.length !== 1 ? 's' : ''}</Text>
          }
        />
      )}

      {/* Rejection reason modal */}
      <Modal visible={!!rejectTarget} transparent animationType="slide">
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setRejectTarget(null)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[styles.sheet, { backgroundColor: colors.surface }]}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <Text style={[styles.sheetTitle, { color: colors.text }]}>Reject Listing</Text>
            <Text style={[styles.sheetSub, { color: colors.textSecondary }]}>
              Select a reason or write your own. The owner will see this message.
            </Text>

            {/* Preset reasons */}
            <View style={styles.presets}>
              {REJECT_PRESETS.map(preset => (
                <TouchableOpacity
                  key={preset}
                  onPress={() => setRejectReason(preset)}
                  style={[
                    styles.preset,
                    {
                      borderColor: rejectReason === preset ? Colors.primary : colors.border,
                      backgroundColor: rejectReason === preset ? Colors.primary + '10' : colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text style={[styles.presetText, { color: rejectReason === preset ? Colors.primary : colors.text }]}>
                    {preset}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={[styles.reasonInput, { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              placeholder="Or write a custom reason..."
              placeholderTextColor={colors.textMuted}
              value={rejectReason}
              onChangeText={setRejectReason}
              multiline
              numberOfLines={3}
            />

            <View style={styles.sheetActions}>
              <TouchableOpacity
                onPress={() => setRejectTarget(null)}
                style={[styles.sheetBtn, { backgroundColor: colors.surfaceAlt }]}
              >
                <Text style={[styles.sheetBtnText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmReject}
                style={[styles.sheetBtn, { backgroundColor: Colors.error }]}
              >
                <Text style={[styles.sheetBtnText, { color: '#FFF' }]}>Confirm Reject</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

function InfoChip({ icon, text, colors }: { icon: string; text: string; colors: any }) {
  return (
    <View style={styles.infoItem}>
      <Ionicons name={icon as any} size={13} color={Colors.primary} />
      <Text style={[styles.infoText, { color: colors.textSecondary }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderBottomWidth: 1,
  },
  title: { ...Typography.sectionTitle },
  filters: { flexDirection: 'row', margin: Spacing.xl, borderRadius: BorderRadius.lg, padding: 4 },
  filterChip: { flex: 1, paddingVertical: 8, borderRadius: BorderRadius.md, alignItems: 'center' },
  filterText: { ...Typography.caption },
  count: { ...Typography.caption, marginBottom: Spacing.sm },

  card: { borderRadius: BorderRadius.xl, borderWidth: 1, overflow: 'hidden' },
  cardTop: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between',
    padding: Spacing.lg, paddingBottom: Spacing.md,
  },
  cardInfo: { flex: 1, marginRight: Spacing.md },
  cardName: { ...Typography.bodyMedium },
  cardAddress: { ...Typography.caption, marginTop: 2 },
  ownerRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  ownerText: { ...Typography.caption },

  infoRow: { flexDirection: 'row', gap: Spacing.lg, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.md },
  infoItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  infoText: { ...Typography.caption },

  imageSection: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  imagesLabel: { ...Typography.caption, marginBottom: Spacing.sm },
  imageRow: { gap: Spacing.sm },
  imgWrap: { position: 'relative' },
  img: { width: 110, height: 80, borderRadius: BorderRadius.md },
  primaryBadge: {
    position: 'absolute', bottom: 4, left: 4,
    backgroundColor: Colors.primary, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4,
  },
  primaryText: { color: '#FFF', fontSize: 9, fontWeight: '700' },

  noImages: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginHorizontal: Spacing.lg, marginBottom: Spacing.md,
    padding: Spacing.md, borderRadius: BorderRadius.md,
  },
  noImagesText: { ...Typography.caption },

  actions: { flexDirection: 'row', gap: Spacing.md, padding: Spacing.md, borderTopWidth: 1 },
  actionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg,
  },
  actionText: { ...Typography.captionMedium },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md },
  emptyTitle: { ...Typography.sectionTitle },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl,
    padding: Spacing.xl, paddingBottom: 40,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: Spacing.lg },
  sheetTitle: { ...Typography.sectionTitle, marginBottom: 4 },
  sheetSub: { ...Typography.caption, marginBottom: Spacing.lg },

  presets: { gap: Spacing.sm, marginBottom: Spacing.md },
  preset: { padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1 },
  presetText: { ...Typography.caption },

  reasonInput: {
    borderWidth: 1, borderRadius: BorderRadius.lg,
    padding: Spacing.md, ...Typography.body,
    minHeight: 80, textAlignVertical: 'top', marginBottom: Spacing.lg,
  },
  sheetActions: { flexDirection: 'row', gap: Spacing.md },
  sheetBtn: { flex: 1, height: 50, borderRadius: BorderRadius.lg, alignItems: 'center', justifyContent: 'center' },
  sheetBtnText: { ...Typography.bodyMedium },
});
