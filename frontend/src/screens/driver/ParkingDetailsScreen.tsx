import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, Linking, Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format } from 'date-fns';
import { mk as mkLocale } from 'date-fns/locale';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { reviewApi } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme/colors';
import { useTranslation } from 'react-i18next';

type BookingType = 'ONE_TIME' | 'LONG_TERM';
type PickerField = 'date' | 'startTime' | 'endTime' | 'fromDate' | 'toDate' | null;

const AMENITY_ICONS: Record<string, string> = {
  Security: 'shield-checkmark-outline',
  'EV Charging': 'flash-outline',
  Covered: 'umbrella-outline',
  CCTV: 'videocam-outline',
  Verified: 'checkmark-circle-outline',
  '24/7': 'time-outline',
};

function combineDateAndTime(d: Date, t: Date): Date {
  const result = new Date(d);
  result.setHours(t.getHours(), t.getMinutes(), 0, 0);
  return result;
}

function nextDay(offset = 1): Date {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(0, 0, 0, 0);
  return d;
}

function timeAt(h: number, m = 0): Date {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function nextQuarterHour(from = new Date()): Date {
  const result = new Date(from);
  result.setSeconds(0, 0);
  result.setMinutes(Math.ceil((result.getMinutes() + 1) / 15) * 15);
  return result;
}

export default function ParkingDetailsScreen({ route, navigation }: any) {
  const { parking: initialParking } = route.params;
  const { colors, isDark } = useTheme();
  const { formatPrice } = useCurrency();
  const insets = useSafeAreaInsets();
  const [parking] = useState(initialParking);
  const { t, i18n } = useTranslation();
  const dateLocale = i18n.language === 'mk' ? mkLocale : undefined;

  // ONE_TIME fields
  const [date, setDate] = useState<Date>(() => nextDay());
  const [startTime, setStartTime] = useState<Date>(() => timeAt(10));
  const [endTime, setEndTime] = useState<Date>(() => timeAt(12));

  // LONG_TERM fields
  const [fromDate, setFromDate] = useState<Date>(() => nextDay());
  const [toDate, setToDate] = useState<Date>(() => nextDay(8));

  const [bookingType, setBookingType] = useState<BookingType>('ONE_TIME');
  const [picker, setPicker] = useState<PickerField>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [hasAttempted, setHasAttempted] = useState(false);
  const [reviews, setReviews] = useState<any[]>([]);

  useEffect(() => {
    reviewApi.getByParking(parking.id)
      .then(({ data }) => setReviews(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, [parking.id]);

  const isPublic = parking.parkingType === 'PUBLIC';
  const isOneTime = isPublic || bookingType === 'ONE_TIME';

  // ── Live price calc ───────────────────────────────────────────
  const startFull = combineDateAndTime(date, startTime);
  const endFull = combineDateAndTime(date, endTime);
  const durationMin = Math.max(0, Math.round((endFull.getTime() - startFull.getTime()) / 60000));
  const chargedHours = durationMin > 0 ? Math.ceil(durationMin / 60) : 0;
  const oneTimeTotal = chargedHours * parking.pricePerHour;

  const fromDay = new Date(fromDate); fromDay.setHours(0, 0, 0, 0);
  const toDay = new Date(toDate); toDay.setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((toDay.getTime() - fromDay.getTime()) / 86400000));
  const dailyPrice = parking.pricePerHour * 8;
  const longTermTotal = days * dailyPrice;

  // ── Working hours text ────────────────────────────────────────
  const workingHoursText = (): string => {
    const opens = parking.opensAt || '08:00';
    const closes = parking.closesAt || '22:00';
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const sel = new Date(date); sel.setHours(0, 0, 0, 0);
    if (sel.getTime() === today.getTime()) {
      const now = new Date();
      const [oh, om] = opens.split(':').map(Number);
      if (now.getHours() * 60 + now.getMinutes() > oh * 60 + om) {
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        return t('workingHoursFromText', { time: `${hh}:${mm}`, closes });
      }
    }
    return t('workingHoursText', { opens, closes });
  };

  // ── Validation ────────────────────────────────────────────────
  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if ((parking.availableSpots ?? 0) === 0) {
      errs.general = t('noSpotsError');
      setErrors(errs);
      return false;
    }

    if (isOneTime) {
      const now = new Date();
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const selDay = new Date(date); selDay.setHours(0, 0, 0, 0);

      const maxDay = new Date(today); maxDay.setDate(maxDay.getDate() + 5);

      if (selDay < today) {
        errs.date = t('pastDateError');
      } else if (selDay > maxDay) {
        errs.date = t('maxAdvanceError', { days: 5 });
      }

      const start = combineDateAndTime(date, startTime);
      const end = combineDateAndTime(date, endTime);

      if (!errs.date && selDay.getTime() === today.getTime() && start <= now) {
        errs.startTime = t('pastStartError');
      }

      if (end <= start) {
        errs.endTime = t('endAfterStartError');
      } else {
        const dur = Math.round((end.getTime() - start.getTime()) / 60000);
        if (dur < 30) {
          errs.endTime = t('minDurationError');
        } else if (dur > 360) {
          errs.endTime = t('maxDurationError');
        } else {
          const opens = parking.opensAt || '08:00';
          const closes = parking.closesAt || '22:00';
          const [oh, om] = opens.split(':').map(Number);
          const [ch, cm] = closes.split(':').map(Number);
          const openMin = oh * 60 + om;
          const closeMin = ch * 60 + cm;
          const startMin = start.getHours() * 60 + start.getMinutes();
          const endMin = end.getHours() * 60 + end.getMinutes();
          if (startMin < openMin || endMin > closeMin) {
            errs.hours = t('outsideHoursError', { opens, closes });
          }
        }
      }
    } else {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const from = new Date(fromDate); from.setHours(0, 0, 0, 0);
      const to = new Date(toDate); to.setHours(0, 0, 0, 0);

      if (from < today) errs.fromDate = t('fromDatePastError');
      if (to <= from) {
        errs.toDate = t('toDateAfterFromError');
      } else {
        const d = Math.round((to.getTime() - from.getTime()) / 86400000);
        if (d < 1) errs.toDate = t('minOneDayError');
        else if (d > 30) errs.toDate = t('maxDaysError');
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // ── Reserve — navigate to Payment screen ─────────────────────
  const handleReserve = () => {
    setHasAttempted(true);
    if (!validate()) return;
    setPicker(null);

    let startISO: string;
    let endISO: string;

    if (isOneTime) {
      startISO = combineDateAndTime(date, startTime).toISOString();
      endISO = combineDateAndTime(date, endTime).toISOString();
    } else {
      const s = new Date(fromDate); s.setHours(0, 0, 0, 0);
      const e = new Date(toDate); e.setHours(23, 59, 0, 0);
      startISO = s.toISOString();
      endISO = e.toISOString();
    }

    // Long-term still goes through the card screen so the driver picks the card
    // to be charged — but the charge is deferred until the owner approves.
    navigation.navigate('Payment', {
      parking,
      reservationType: isOneTime ? 'ONE_TIME' : 'LONG_TERM',
      startTime: startISO,
      endTime: endISO,
      chargedHours,
      days,
      totalPrice: isOneTime ? oneTimeTotal : longTermTotal,
    });
  };

  // ── Maps ──────────────────────────────────────────────────────
  const openInMaps = () => {
    const url = Platform.OS === 'ios'
      ? `maps://app?daddr=${parking.latitude},${parking.longitude}`
      : `google.navigation:q=${parking.latitude},${parking.longitude}`;
    Linking.openURL(url).catch(() =>
      Linking.openURL(`https://maps.google.com/?daddr=${parking.latitude},${parking.longitude}`)
    );
  };

  // ── Picker helpers ────────────────────────────────────────────
  const pickerValue = (): Date => {
    if (picker === 'date') return date;
    if (picker === 'startTime') return combineDateAndTime(date, startTime);
    if (picker === 'endTime') return combineDateAndTime(date, endTime);
    if (picker === 'fromDate') return fromDate;
    if (picker === 'toDate') return toDate;
    return new Date();
  };

  const pickerMode = (): 'date' | 'time' =>
    picker === 'startTime' || picker === 'endTime' ? 'time' : 'date';

  const pickerMinDate = (): Date | undefined => {
    if (picker === 'date' || picker === 'fromDate') return new Date();
    if (picker === 'toDate') return nextDay(Math.max(1, Math.ceil((fromDate.getTime() - Date.now()) / 86400000) + 1));
    return undefined;
  };

  // One-time bookings can be made at most 5 days in advance
  const pickerMaxDate = (): Date | undefined => {
    if (picker === 'date') {
      const max = new Date(); max.setDate(max.getDate() + 5);
      return max;
    }
    return undefined;
  };

  // Snap a time to the nearest 15-minute mark (00, 15, 30, 45).
  // Safety net for Android (where minuteInterval is unreliable) and default values.
  const snapTo15 = (d: Date): Date => {
    const snapped = new Date(d);
    snapped.setMinutes(Math.round(d.getMinutes() / 15) * 15, 0, 0);
    return snapped;
  };

  const onPickerChange = (_: any, selected?: Date) => {
    if (!selected) { setPicker(null); return; }
    if (picker === 'date') {
      setDate(selected);

      const selectedDay = new Date(selected);
      selectedDay.setHours(0, 0, 0, 0);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (selectedDay.getTime() === today.getTime()) {
        const nextStart = nextQuarterHour();
        const currentStart = combineDateAndTime(selected, startTime);
        if (currentStart <= nextStart) {
          const nextEnd = new Date(nextStart.getTime() + 30 * 60 * 1000);
          setStartTime(nextStart);
          setEndTime(nextEnd);
        }
      }
    }
    else if (picker === 'startTime') setStartTime(snapTo15(selected));
    else if (picker === 'endTime') setEndTime(snapTo15(selected));
    else if (picker === 'fromDate') setFromDate(selected);
    else if (picker === 'toDate') setToDate(selected);
    if (Platform.OS === 'android') setPicker(null);
    if (hasAttempted) setTimeout(validate, 0);
  };

  // ── Availability badge ────────────────────────────────────────
  const spots = parking.availableSpots ?? 0;
  const ab = spots === 0
    ? { label: t('full'), variant: 'full' as const }
    : spots <= 5
    ? { label: t('onlyLeft', { count: spots }), variant: 'limited' as const }
    : { label: t('availableCount', { count: spots }), variant: 'available' as const };

  const primaryImage = parking.images?.find((i: any) => i.isPrimary)?.imageUrl || parking.images?.[0]?.imageUrl;
  const features = parking.amenities?.slice(0, 3) || [];

  // ── Field row ─────────────────────────────────────────────────
  const FieldRow = ({ icon, label, value, onPress, error }: any) => (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={[styles.fieldRow, { backgroundColor: colors.surfaceAlt, borderColor: error ? Colors.error : colors.border }]}
    >
      <Ionicons name={icon} size={18} color={error ? Colors.error : Colors.primary} />
      <View style={styles.fieldContent}>
        <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>{label}</Text>
        <Text style={[styles.fieldValue, { color: colors.text }]}>{value}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['bottom']}>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* ── Hero ──────────────────────────────────────────────── */}
        <View style={styles.hero}>
          {primaryImage
            ? <Image source={{ uri: primaryImage }} style={styles.heroImage} resizeMode="cover" />
            : <View style={[styles.heroPlaceholder, { backgroundColor: colors.surfaceAlt }]}>
                <Ionicons name="car-outline" size={60} color={colors.textMuted} />
              </View>
          }
          <View style={styles.heroOverlay} />

          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={[styles.backBtn, { backgroundColor: 'rgba(0,0,0,0.5)', top: insets.top + 12 }]}
          >
            <Ionicons name="chevron-back" size={22} color="#FFF" />
          </TouchableOpacity>

          <View style={styles.heroInfo}>
            <Text style={styles.heroName}>{parking.name}</Text>
            <View style={styles.heroRow}>
              <Ionicons name="location-outline" size={14} color="rgba(255,255,255,0.8)" />
              <Text style={styles.heroAddress}>{parking.address}, {parking.city}</Text>
            </View>
          </View>
        </View>

        <View style={styles.content}>

          {/* ── Quick info ─────────────────────────────────────── */}
          <View style={styles.quickInfo}>
            {[
              { label: t('priceHr'), value: formatPrice(parking.pricePerHour), icon: 'pricetag-outline' },
              { label: t('availableLabel'), value: `${spots}`, icon: 'car-outline' },
              { label: t('typeLabel'), value: parking.parkingType === 'PUBLIC' ? t('publicType') : t('privateType'), icon: 'business-outline' },
            ].map(item => (
              <View key={item.label} style={[styles.infoCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Ionicons name={item.icon as any} size={20} color={Colors.primary} />
                <Text style={[styles.infoValue, { color: colors.text }]}>{item.value}</Text>
                <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{item.label}</Text>
              </View>
            ))}
          </View>

          <View style={styles.row}><Badge label={ab.label} variant={ab.variant} /></View>

          {/* ── Features ───────────────────────────────────────── */}
          {features.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('features')}</Text>
              <View style={styles.chips}>
                {features.map((f: string) => (
                  <View key={f} style={[styles.chip, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                    <Ionicons name={(AMENITY_ICONS[f] || 'checkmark-outline') as any} size={14} color={Colors.primary} />
                    <Text style={[styles.chipText, { color: colors.text }]}>{f}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* ── Description ────────────────────────────────────── */}
          {parking.description && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('about')}</Text>
              <Text style={[styles.description, { color: colors.textSecondary }]}>{parking.description}</Text>
            </View>
          )}

          {/* ── Reviews ────────────────────────────────────────── */}
          {reviews.length > 0 && (
            <View style={styles.section}>
              <View style={styles.reviewsHeader}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('reviews')}</Text>
                <View style={styles.avgRow}>
                  <Ionicons name="star" size={14} color={Colors.warning} />
                  <Text style={[styles.avgText, { color: colors.text }]}>
                    {(() => { const a = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length; return a % 1 === 0 ? Math.round(a) : a.toFixed(1); })()}
                  </Text>
                  <Text style={[styles.reviewCount, { color: colors.textMuted }]}>
                    ({reviews.length})
                  </Text>
                </View>
              </View>
              {reviews.slice(0, 3).map(r => (
                <View key={r.id} style={[styles.reviewCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <View style={styles.reviewTop}>
                    <Text style={[styles.reviewerName, { color: colors.text }]}>{r.user?.fullName || t('driverFallback')}</Text>
                    <View style={styles.reviewStars}>
                      {[1,2,3,4,5].map(s => (
                        <Ionicons key={s} name={s <= r.rating ? 'star' : 'star-outline'} size={12} color={Colors.warning} />
                      ))}
                    </View>
                  </View>
                  {r.comment ? (
                    <Text style={[styles.reviewComment, { color: colors.textSecondary }]}>{r.comment}</Text>
                  ) : null}
                  <Text style={[styles.reviewDate, { color: colors.textMuted }]}>
                    {format(new Date(r.createdAt), 'dd MMM yyyy')}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* ── Booking Card ────────────────────────────────────── */}
          <View style={[styles.bookingCard, { backgroundColor: colors.surface, borderColor: colors.border }, isDark ? Shadows.dark.card : Shadows.light.card]}>

            <Text style={[styles.bookingTitle, { color: colors.text }]}>{t('bookYourSpot')}</Text>

            {/* Booking type toggle — PRIVATE only */}
            {!isPublic && (
              <View style={[styles.toggle, { backgroundColor: colors.surfaceAlt }]}>
                {(['ONE_TIME', 'LONG_TERM'] as const).map(btype => (
                  <TouchableOpacity
                    key={btype}
                    onPress={() => { setBookingType(btype); setErrors({}); setHasAttempted(false); }}
                    style={[styles.toggleBtn, bookingType === btype && { backgroundColor: colors.surface }]}
                  >
                    <Text style={[styles.toggleText, { color: bookingType === btype ? Colors.primary : colors.textMuted }]}>
                      {btype === 'ONE_TIME' ? t('oneTime') : t('longTerm')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* General error */}
            {errors.general && (
              <View style={[styles.errorBanner, { backgroundColor: Colors.error + '18' }]}>
                <Ionicons name="warning-outline" size={15} color={Colors.error} />
                <Text style={[styles.errorBannerText, { color: Colors.error }]}>{errors.general}</Text>
              </View>
            )}

            {/* ── ONE_TIME fields ─────────────────────────────── */}
            {isOneTime && (
              <>
                <Text style={[styles.hoursHint, { color: colors.textMuted }]}>{workingHoursText()}</Text>

                <FieldRow
                  icon="calendar-outline"
                  label={t('date')}
                  value={format(date, 'EEE, MMM d, yyyy', { locale: dateLocale })}
                  onPress={() => setPicker('date')}
                  error={!!errors.date}
                />
                {errors.date && <Text style={styles.errText}>{errors.date}</Text>}

                <View style={styles.timeRow}>
                  <View style={styles.half}>
                    <FieldRow
                      icon="time-outline"
                      label={t('startTime')}
                      value={format(startTime, 'HH:mm')}
                      onPress={() => setPicker('startTime')}
                      error={!!errors.startTime}
                    />
                  </View>
                  <View style={styles.half}>
                    <FieldRow
                      icon="time-outline"
                      label={t('endTime')}
                      value={format(endTime, 'HH:mm')}
                      onPress={() => setPicker('endTime')}
                      error={!!errors.endTime}
                    />
                  </View>
                </View>
                {(errors.startTime || errors.endTime || errors.hours) && (
                  <Text style={styles.errText}>{errors.startTime || errors.endTime || errors.hours}</Text>
                )}

                {/* ONE_TIME summary */}
                <View style={[styles.summary, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <SummaryRow label={t('durationLabel')} value={durationMin > 0 ? `${Math.floor(durationMin / 60)}h ${durationMin % 60}m` : '—'} colors={colors} />
                  <SummaryRow label={t('priceHr')} value={formatPrice(parking.pricePerHour)} colors={colors} />
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  <SummaryRow label={t('estimatedTotal')} value={formatPrice(oneTimeTotal)} colors={colors} bold total />
                </View>
              </>
            )}

            {/* ── LONG_TERM fields ────────────────────────────── */}
            {!isOneTime && (
              <>
                <FieldRow
                  icon="calendar-outline"
                  label={t('fromDate')}
                  value={format(fromDate, 'EEE, MMM d, yyyy', { locale: dateLocale })}
                  onPress={() => setPicker('fromDate')}
                  error={!!errors.fromDate}
                />
                {errors.fromDate && <Text style={styles.errText}>{errors.fromDate}</Text>}

                <FieldRow
                  icon="calendar-outline"
                  label={t('toDate')}
                  value={format(toDate, 'EEE, MMM d, yyyy', { locale: dateLocale })}
                  onPress={() => setPicker('toDate')}
                  error={!!errors.toDate}
                />
                {errors.toDate && <Text style={styles.errText}>{errors.toDate}</Text>}

                {/* LONG_TERM summary */}
                <View style={[styles.summary, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <SummaryRow label={t('daysLabel')} value={days > 0 ? `${days}` : '—'} colors={colors} />
                  <SummaryRow label={t('dailyRate')} value={`${formatPrice(dailyPrice)}/${t('dayUnit')}`} colors={colors} />
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  <SummaryRow label={t('estimatedTotal')} value={formatPrice(longTermTotal)} colors={colors} bold total />
                </View>
              </>
            )}

            {/* ── Actions ─────────────────────────────────────── */}
            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.mapBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                onPress={openInMaps}
              >
                <Ionicons name="navigate-outline" size={20} color={Colors.primary} />
              </TouchableOpacity>

              <Button
                title={t('reserveSpot')}
                onPress={handleReserve}
                disabled={spots === 0}
                style={styles.reserveBtn}
                fullWidth={false}
              />
            </View>
          </View>

        </View>
      </ScrollView>

      {/* ── Picker panel ─────────────────────────────────────────── */}
      {picker !== null && (
        <View style={[styles.pickerPanel, { backgroundColor: isDark ? Colors.dark.surfaceAlt : '#FFFFFF', borderTopColor: colors.border }]}>
          {Platform.OS === 'ios' && (
            <TouchableOpacity
              onPress={() => setPicker(null)}
              style={[styles.doneBar, { borderBottomColor: colors.border }]}
            >
              <Text style={[styles.doneText, { color: Colors.primary }]}>{t('done')}</Text>
            </TouchableOpacity>
          )}
          <DateTimePicker
            value={pickerValue()}
            mode={pickerMode()}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            minimumDate={pickerMinDate()}
            maximumDate={pickerMaxDate()}
            onChange={onPickerChange}
            textColor={isDark ? '#FFFFFF' : '#000000'}
            minuteInterval={15}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

function SummaryRow({ label, value, colors, bold = false, total = false }: any) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, { color: bold ? colors.text : colors.textSecondary }, bold && { fontWeight: '600' }]}>
        {label}
      </Text>
      <Text style={[total ? styles.totalPrice : styles.summaryValue, { color: total ? Colors.primary : colors.text }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },

  // Hero
  hero: { height: 260, position: 'relative' },
  heroImage: { width: '100%', height: '100%' },
  heroPlaceholder: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  heroOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.35)' },
  backBtn: { position: 'absolute', left: 16, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  heroInfo: { position: 'absolute', bottom: 16, left: 16, right: 16 },
  heroName: { color: '#FFF', fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  heroAddress: { color: 'rgba(255,255,255,0.8)', fontSize: 13 },

  // Content
  content: { padding: Spacing.xl },
  quickInfo: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.lg },
  infoCard: { flex: 1, alignItems: 'center', gap: 4, padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1 },
  infoValue: { ...Typography.bodyMedium, textAlign: 'center' },
  infoLabel: { ...Typography.caption, textAlign: 'center' },
  row: { marginBottom: Spacing.lg },
  section: { marginBottom: Spacing.lg },
  sectionTitle: { ...Typography.bodyMedium, marginBottom: Spacing.sm },
  reviewsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.md },
  avgRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  avgText: { ...Typography.bodyMedium },
  reviewCount: { ...Typography.caption },
  reviewCard: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.md, marginBottom: Spacing.sm },
  reviewTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  reviewerName: { ...Typography.captionMedium },
  reviewStars: { flexDirection: 'row', gap: 2 },
  reviewComment: { ...Typography.caption, marginBottom: 4, lineHeight: 18 },
  reviewDate: { ...Typography.caption },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: BorderRadius.full, borderWidth: 1 },
  chipText: { ...Typography.caption },
  description: { ...Typography.body },

  // Booking card
  bookingCard: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xl, marginBottom: Spacing.xl },
  bookingTitle: { ...Typography.sectionTitle, marginBottom: Spacing.md },
  toggle: { flexDirection: 'row', borderRadius: BorderRadius.lg, padding: 4, marginBottom: Spacing.lg },
  toggleBtn: { flex: 1, paddingVertical: 10, borderRadius: BorderRadius.md, alignItems: 'center' },
  toggleText: { ...Typography.bodyMedium },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.md, marginBottom: Spacing.md },
  errorBannerText: { ...Typography.caption, flex: 1 },
  hoursHint: { ...Typography.caption, marginBottom: Spacing.md },
  fieldRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm,
  },
  fieldContent: { flex: 1 },
  fieldLabel: { ...Typography.caption, marginBottom: 2 },
  fieldValue: { ...Typography.bodyMedium },
  timeRow: { flexDirection: 'row', gap: Spacing.sm },
  half: { flex: 1 },
  errText: { color: Colors.error, ...Typography.caption, marginTop: -2, marginBottom: Spacing.sm },
  summary: { borderRadius: BorderRadius.md, padding: Spacing.lg, gap: Spacing.sm, borderWidth: 1, marginTop: Spacing.sm, marginBottom: Spacing.lg },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { ...Typography.body },
  summaryValue: { ...Typography.bodyMedium },
  divider: { height: 1, marginVertical: 4 },
  totalPrice: { fontSize: 20, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'center' },
  mapBtn: { width: 50, height: 50, borderRadius: BorderRadius.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  reserveBtn: { flex: 1 },

  // Picker
  pickerPanel: { borderTopWidth: 1, alignItems: 'center' },
  doneBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.sm, borderBottomWidth: 1 },
  doneText: { ...Typography.bodyMedium },
});
