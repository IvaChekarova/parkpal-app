import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator,
  Modal, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { reservationApi, reviewApi } from '../../services/api';
import { Badge } from '../../components/ui/Badge';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import Toast from 'react-native-toast-message';

type Filter = 'ALL' | 'COMPLETED' | 'CANCELLED';

export default function ReservationHistoryScreen({ navigation }: any) {
  const { colors, isDark } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();
  const [reservations, setReservations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('ALL');

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState<any | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useFocusEffect(useCallback(() => { load(); }, []));

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await reservationApi.getMine();
      setReservations(data.filter((r: any) => r.status === 'COMPLETED' || r.status === 'CANCELLED'));
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const openReview = (r: any) => {
    setReviewTarget(r);
    setRating(0);
    setComment('');
  };

  const submitReview = async () => {
    if (rating === 0) {
      Toast.show({ type: 'error', text1: t('selectRating') });
      return;
    }
    setSubmitting(true);
    try {
      await reviewApi.create({
        reservationId: reviewTarget.id,
        rating,
        comment: comment.trim() || undefined,
      });
      Toast.show({ type: 'success', text1: t('reviewSubmitted') });
      setReviewTarget(null);
      load(); // refresh so "Reviewed" badge appears
    } catch (err: any) {
      Toast.show({ type: 'error', text1: t('failed'), text2: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = reservations.filter(r => filter === 'ALL' || r.status === filter);

  const renderItem = ({ item: r }: any) => {
    const isReviewed = !!r.review;
    return (
      <TouchableOpacity
        onPress={() => navigation.navigate('DigitalTicket', { reservation: r })}
        style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <View style={styles.cardTop}>
          <View style={styles.cardInfo}>
            <Text style={[styles.cardName, { color: colors.text }]} numberOfLines={1}>{r.parkingLocation?.name}</Text>
            <Text style={[styles.cardAddress, { color: colors.textSecondary }]} numberOfLines={1}>{r.parkingLocation?.address}</Text>
          </View>
          <Badge
            label={r.status === 'COMPLETED' ? t('completedFilter') : t('cancelledFilter')}
            variant={r.status === 'COMPLETED' ? 'success' : 'error'}
            small
          />
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.cardBottom}>
          <View style={styles.metaRow}>
            <Ionicons name="calendar-outline" size={13} color={colors.textMuted} />
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>
              {format(new Date(r.startTime), 'dd MMM yyyy')}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={13} color={colors.textMuted} />
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>
              {format(new Date(r.startTime), 'HH:mm')} – {format(new Date(r.endTime), 'HH:mm')}
            </Text>
          </View>
          <View style={styles.priceRow}>
            <Text style={[styles.price, { color: colors.text }]}>{formatPrice(r.totalPrice)}</Text>
            <View style={styles.bottomRight}>
              {r.status === 'CANCELLED' && (
                <Badge
                  label={r.payment?.paymentStatus === 'REFUNDED' ? t('refunded') : t('noRefund')}
                  variant={r.payment?.paymentStatus === 'REFUNDED' ? 'info' : 'default'}
                  small
                />
              )}
              {r.status === 'COMPLETED' && (
                isReviewed ? (
                  <View style={styles.reviewedRow}>
                    <Ionicons name="star" size={12} color={Colors.warning} />
                    <Text style={[styles.reviewedText, { color: colors.textMuted }]}>{t('reviewed')}</Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={e => { e.stopPropagation?.(); openReview(r); }}
                    style={[styles.reviewBtn, { backgroundColor: Colors.primary + '15', borderColor: Colors.primary + '40' }]}
                  >
                    <Ionicons name="star-outline" size={13} color={Colors.primary} />
                    <Text style={[styles.reviewBtnText, { color: Colors.primary }]}>{t('leaveReview')}</Text>
                  </TouchableOpacity>
                )
              )}
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('history')}</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={[styles.filters, { backgroundColor: colors.surfaceAlt }]}>
        {(['ALL', 'COMPLETED', 'CANCELLED'] as const).map(f => (
          <TouchableOpacity
            key={f}
            onPress={() => setFilter(f)}
            style={[styles.filterChip, filter === f && { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.filterText, { color: filter === f ? colors.text : colors.textMuted }]}>
              {f === 'ALL' ? t('allFilter') : f === 'COMPLETED' ? t('completedFilter') : t('cancelledFilter')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 60 }} />
      ) : filtered.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="document-outline" size={56} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('noHistoryYet')}</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('noHistoryDesc')}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: Spacing.xl, gap: Spacing.md }}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* ── Review Modal ─────────────────────────────────────────── */}
      <Modal visible={!!reviewTarget} transparent animationType="slide">
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setReviewTarget(null)}
        >
          <TouchableOpacity activeOpacity={1} style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('leaveReview')}</Text>
            <Text style={[styles.sheetParking, { color: colors.textSecondary }]}>
              {reviewTarget?.parkingLocation?.name}
            </Text>

            {/* Star selector */}
            <Text style={[styles.ratingLabel, { color: colors.textSecondary }]}>{t('yourRating')}</Text>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map(s => (
                <TouchableOpacity key={s} onPress={() => setRating(s)}>
                  <Ionicons
                    name={s <= rating ? 'star' : 'star-outline'}
                    size={38}
                    color={s <= rating ? Colors.warning : colors.textMuted}
                  />
                </TouchableOpacity>
              ))}
            </View>

            {/* Comment */}
            <Text style={[styles.ratingLabel, { color: colors.textSecondary }]}>{t('addComment')}</Text>
            <TextInput
              style={[styles.commentInput, { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              placeholder={t('commentPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={comment}
              onChangeText={setComment}
              multiline
              numberOfLines={3}
            />

            <TouchableOpacity
              onPress={submitReview}
              disabled={submitting || rating === 0}
              style={[styles.submitBtn, {
                backgroundColor: rating > 0 ? Colors.primary : colors.surfaceAlt,
                opacity: submitting ? 0.8 : 1,
              }]}
            >
              {submitting
                ? <ActivityIndicator color="#FFF" size="small" />
                : <Text style={[styles.submitText, { color: rating > 0 ? '#FFF' : colors.textMuted }]}>
                    {t('submitReview')}
                  </Text>
              }
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.lg, borderBottomWidth: 1 },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { ...Typography.screenTitle },
  filters: { flexDirection: 'row', margin: Spacing.xl, borderRadius: BorderRadius.lg, padding: 4, gap: 4 },
  filterChip: { flex: 1, paddingVertical: 8, borderRadius: BorderRadius.md, alignItems: 'center' },
  filterText: { ...Typography.captionMedium },
  card: { borderRadius: BorderRadius.xl, borderWidth: 1, overflow: 'hidden', padding: Spacing.lg },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: Spacing.md },
  cardInfo: { flex: 1, marginRight: Spacing.md },
  cardName: { ...Typography.bodyMedium },
  cardAddress: { ...Typography.caption, marginTop: 2 },
  divider: { height: 1, marginBottom: Spacing.md },
  cardBottom: { gap: Spacing.sm },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { ...Typography.caption },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.sm },
  price: { ...Typography.bodyMedium },
  bottomRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  reviewBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: BorderRadius.full, borderWidth: 1,
  },
  reviewBtnText: { ...Typography.caption, fontWeight: '600' },
  reviewedRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reviewedText: { ...Typography.caption },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xxxl, gap: Spacing.md },
  emptyTitle: { ...Typography.sectionTitle },
  emptyText: { ...Typography.body, textAlign: 'center' },

  // Review Modal
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl, padding: Spacing.xl, paddingBottom: 40 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: Spacing.lg },
  sheetTitle: { ...Typography.sectionTitle, marginBottom: 4 },
  sheetParking: { ...Typography.body, marginBottom: Spacing.xl },
  ratingLabel: { ...Typography.captionMedium, marginBottom: Spacing.sm },
  stars: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.xl },
  commentInput: {
    borderWidth: 1, borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, ...Typography.body,
    minHeight: 80, textAlignVertical: 'top', marginBottom: Spacing.lg,
  },
  submitBtn: { height: 52, borderRadius: BorderRadius.lg, alignItems: 'center', justifyContent: 'center' },
  submitText: { ...Typography.bodyMedium },
});
