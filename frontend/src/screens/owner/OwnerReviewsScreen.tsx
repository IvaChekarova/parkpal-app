import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '../../providers/ThemeProvider';
import { reviewApi } from '../../services/api';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme/colors';
import { useTranslation } from 'react-i18next';

function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map(s => (
        <Ionicons
          key={s}
          name={s <= rating ? 'star' : 'star-outline'}
          size={size}
          color={Colors.warning}
        />
      ))}
    </View>
  );
}

export default function OwnerReviewsScreen({ navigation }: any) {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    reviewApi.getOwnerReviews()
      .then(({ data }) => setReviews(Array.isArray(data) ? data : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []));

  const avgRating = reviews.length > 0
    ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
    : null;

  const renderItem = ({ item: r }: any) => (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, isDark ? Shadows.dark.card : Shadows.light.card]}>
      <View style={styles.cardTop}>
        <View style={styles.cardLeft}>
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
        <Stars rating={r.rating} />
      </View>

      {r.comment ? (
        <Text style={[styles.comment, { color: colors.textSecondary }]}>{r.comment}</Text>
      ) : null}

      <Text style={[styles.date, { color: colors.textMuted }]}>
        {format(new Date(r.createdAt), 'dd MMM yyyy')}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('reviews')}</Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 48 }} />
      ) : reviews.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="star-outline" size={56} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('noReviewsYet')}</Text>
          <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>{t('noReviewsDesc')}</Text>
        </View>
      ) : (
        <FlatList
          data={reviews}
          keyExtractor={r => r.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: Spacing.xl, gap: Spacing.md }}
          ListHeaderComponent={
            avgRating !== null ? (
              <View style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Stars rating={Math.round(avgRating)} size={22} />
                <Text style={[styles.summaryScore, { color: colors.text }]}>
                  {avgRating % 1 === 0 ? Math.round(avgRating) : avgRating.toFixed(1)} / 5
                </Text>
                <Text style={[styles.summaryCount, { color: colors.textSecondary }]}>
                  {t('reviewsCount', { count: reviews.length })}
                </Text>
              </View>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderBottomWidth: 1,
  },
  title: { ...Typography.sectionTitle },

  summary: {
    alignItems: 'center', gap: Spacing.sm, padding: Spacing.xl,
    borderRadius: BorderRadius.xl, borderWidth: 1, marginBottom: Spacing.md,
  },
  summaryScore: { fontSize: 28, fontWeight: '700' },
  summaryCount: { ...Typography.body },

  card: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.lg },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm },
  cardLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '700', fontSize: 15 },
  userName: { ...Typography.bodyMedium },
  parkingName: { ...Typography.caption, marginTop: 1 },
  comment: { ...Typography.body, marginBottom: Spacing.sm },
  date: { ...Typography.caption },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, paddingBottom: 60 },
  emptyTitle: { ...Typography.sectionTitle },
  emptyDesc: { ...Typography.body, textAlign: 'center', paddingHorizontal: Spacing.xxxl },
});
