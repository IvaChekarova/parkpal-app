import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { Colors, Typography, BorderRadius, Spacing, Shadows } from '../../theme/colors';
import { Badge } from '../ui/Badge';
import { useTranslation } from 'react-i18next';

interface Parking {
  id: string;
  name: string;
  address: string;
  city: string;
  pricePerHour: number;
  totalSpots: number;
  availableSpots: number;
  parkingType: 'PUBLIC' | 'PRIVATE';
  latitude: number;
  longitude: number;
  averageRating?: number | null;
  images?: { imageUrl: string; isPrimary: boolean }[];
  distance?: number;
}

interface ParkingCardProps {
  parking: Parking;
  onPress: () => void;
  compact?: boolean;
}

function getAvailabilityVariant(available: number): 'full' | 'limited' | 'available' {
  if (available === 0) return 'full';
  if (available <= 5) return 'limited';
  return 'available';
}

function formatDistance(km?: number) {
  if (!km) return null;
  return km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`;
}

export const ParkingCard: React.FC<ParkingCardProps> = ({ parking, onPress }) => {
  const { colors, isDark } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();
  const spots = parking.availableSpots;
  const badgeVariant = getAvailabilityVariant(spots);
  const badgeLabel = spots === 0 ? t('full') : spots <= 5 ? t('onlyLeft', { count: spots }) : t('availableCount', { count: spots });
  const badge = { label: badgeLabel, variant: badgeVariant };
  const primaryImage = parking.images?.find(i => i.isPrimary)?.imageUrl || parking.images?.[0]?.imageUrl;
  const dist = formatDistance(parking.distance);

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.92}
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
        isDark ? Shadows.dark.card : Shadows.light.card,
      ]}
    >
      <View style={styles.imageContainer}>
        {primaryImage ? (
          <Image source={{ uri: primaryImage }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.imagePlaceholder, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="car-outline" size={32} color={colors.textMuted} />
          </View>
        )}
        <View style={styles.badgeOverlay}>
          <Badge label={badge.label} variant={badge.variant} small />
        </View>
      </View>

      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{parking.name}</Text>
          {parking.averageRating && (
            <View style={styles.rating}>
              <Ionicons name="star" size={12} color={Colors.warning} />
              <Text style={[styles.ratingText, { color: colors.textSecondary }]}>
                {parking.averageRating.toFixed(1)}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.row}>
          <Ionicons name="location-outline" size={13} color={colors.textMuted} />
          <Text style={[styles.address, { color: colors.textSecondary }]} numberOfLines={1}>
            {parking.address}, {parking.city}
          </Text>
          {dist && (
            <Text style={[styles.distance, { color: Colors.primary }]}>{dist}</Text>
          )}
        </View>

        <View style={styles.footer}>
          <View style={styles.priceRow}>
            <Text style={[styles.price, { color: colors.text }]}>{formatPrice(parking.pricePerHour)}</Text>
            <Text style={[styles.perHour, { color: colors.textSecondary }]}>{t('perHr')}</Text>
          </View>
          <View style={[styles.typeBadge, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons
              name={parking.parkingType === 'PUBLIC' ? 'business-outline' : 'lock-closed-outline'}
              size={12}
              color={colors.textSecondary}
            />
            <Text style={[styles.typeText, { color: colors.textSecondary }]}>
              {parking.parkingType === 'PUBLIC' ? t('publicType') : t('privateType')}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: Spacing.md,
  },
  imageContainer: { position: 'relative' },
  image: { width: '100%', height: 140 },
  imagePlaceholder: {
    width: '100%', height: 140,
    alignItems: 'center', justifyContent: 'center',
  },
  badgeOverlay: { position: 'absolute', top: 10, left: 10 },
  content: { padding: Spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.xs },
  name: { ...Typography.cardTitle, flex: 1 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { ...Typography.caption },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: Spacing.md },
  address: { ...Typography.caption, flex: 1 },
  distance: { ...Typography.captionMedium },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  price: { ...Typography.price },
  perHour: { ...Typography.caption },
  typeBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full },
  typeText: { ...Typography.caption },
});
