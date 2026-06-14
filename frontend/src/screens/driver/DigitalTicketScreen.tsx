import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { Ionicons } from '@expo/vector-icons';
import { format, differenceInDays } from 'date-fns';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { reservationApi, iotApi } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme/colors';
import Toast from 'react-native-toast-message';
import { useTranslation } from 'react-i18next';

const STATUS_BADGE: Record<string, { label: string; variant: any }> = {
  PENDING:   { label: 'pendingApproval', variant: 'warning' },
  UPCOMING:  { label: 'upcoming',  variant: 'info'    },
  ACTIVE:    { label: 'active',    variant: 'success' },
  COMPLETED: { label: 'completed', variant: 'default' },
  CANCELLED: { label: 'cancelled', variant: 'error'   },
};

export default function DigitalTicketScreen({ route, navigation }: any) {
  const { reservation } = route.params;
  const { colors, isDark } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();
  const [gateLoading, setGateLoading] = useState(false);

  const parking = reservation.parkingLocation;
  const isLongTerm = reservation.reservationType === 'LONG_TERM';
  const start = new Date(reservation.startTime);
  const end = new Date(reservation.endTime);
  const durationMin = Math.round((end.getTime() - start.getTime()) / 60000);
  const days = differenceInDays(end, start);

  const statusBadgeRaw = STATUS_BADGE[reservation.status] ?? STATUS_BADGE.UPCOMING;
  const statusBadge = { label: t(statusBadgeRaw.label), variant: statusBadgeRaw.variant };

  // ── Cancellation eligibility ──────────────────────────────────
  const minNoticeMs = isLongTerm ? 24 * 60 * 60 * 1000 : 30 * 60 * 1000;
  const cancellationDeadline = new Date(start.getTime() - minNoticeMs);
  const isPending = reservation.status === 'PENDING';
  // A pending request can always be withdrawn (no payment taken yet)
  const canCancel = isPending || (reservation.status === 'UPCOMING' && Date.now() < cancellationDeadline.getTime());

  const deadlineLabel = isLongTerm
    ? format(cancellationDeadline, 'dd MMM yyyy, HH:mm')
    : format(cancellationDeadline, 'HH:mm, dd MMM');

  const cancelStatusText = () => {
    if (reservation.status === 'ACTIVE') return t('reservationAlreadyActive');
    if (reservation.status === 'COMPLETED') return t('reservationCompletedText');
    if (reservation.status === 'CANCELLED') return t('reservationCancelled');
    return t('cancellationPeriodExpired');
  };

  // ── QR value ──────────────────────────────────────────────────
  const qrValue = reservation.ticketCode;

  // ── Actions ───────────────────────────────────────────────────
  const handleOpenGate = async () => {
    setGateLoading(true);
    try {
      const isExit = reservation.status === 'ACTIVE';
      const { data } = isExit
        ? await iotApi.openExitGate(reservation.ticketCode)
        : await iotApi.openEntryGate(reservation.ticketCode);
      Toast.show({
        type: 'success',
        text1: isExit ? t('exitGateOpened') : t('gateOpened'),
        text2: data.message,
      });
      navigation.goBack();
    } catch (err: any) {
      Toast.show({ type: 'error', text1: t('gateNotOpened'), text2: err.message });
    } finally {
      setGateLoading(false);
    }
  };

  const handleCancel = () => {
    Alert.alert(
      isPending ? t('withdrawRequest') : t('cancelReservation'),
      isPending ? t('withdrawRequestConfirm') : t('cancelConfirmRefund'),
      [
        { text: t('keepReservation'), style: 'cancel' },
        {
          text: isPending ? t('withdraw') : t('cancelReservation'),
          style: 'destructive',
          onPress: async () => {
            try {
              await reservationApi.cancel(reservation.id);
              Toast.show({
                type: 'success',
                text1: isPending ? t('requestWithdrawn') : t('reservationCancelled'),
                text2: isPending ? t('notCharged') : t('refundInitiated'),
              });
              navigation.goBack();
            } catch (err: any) {
              Toast.show({ type: 'error', text1: t('cancellationFailed'), text2: err.message });
            }
          },
        },
      ]
    );
  };

  const openInMaps = () => {
    const url = Platform.OS === 'ios'
      ? `maps://app?daddr=${parking.latitude},${parking.longitude}`
      : `google.navigation:q=${parking.latitude},${parking.longitude}`;
    Linking.openURL(url).catch(() =>
      Linking.openURL(`https://maps.google.com/?daddr=${parking.latitude},${parking.longitude}`)
    );
  };

  // ── Detail grid ───────────────────────────────────────────────
  const detailItems = isLongTerm
    ? [
        { label: t('from'),        value: format(start, 'MMM d, yyyy') },
        { label: t('to'),          value: format(end,   'MMM d, yyyy') },
        { label: t('daysLabel'),   value: `${days}` },
        { label: t('dailyRate'),   value: `${formatPrice(parking?.pricePerHour * 8)}/day` },
        { label: t('total'),       value: formatPrice(reservation.totalPrice) },
        { label: t('typeLabel'),   value: t('longTerm') },
      ]
    : [
        { label: t('date'),        value: format(start, 'MMM d, yyyy') },
        { label: t('durationLabel'), value: `${Math.floor(durationMin / 60)}h ${durationMin % 60}m` },
        { label: t('start'),       value: format(start, 'HH:mm') },
        { label: t('end'),         value: format(end,   'HH:mm') },
        { label: t('total'),       value: formatPrice(reservation.totalPrice) },
        { label: t('typeLabel'),   value: t('oneTime') },
      ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.headerBar, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('digitalTicket')}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Ticket card */}
        <View style={[styles.ticketCard, { backgroundColor: colors.surface, borderColor: colors.border }, isDark ? Shadows.dark.card : Shadows.light.card]}>

          <View style={styles.ticketTop}>
            <View style={styles.ticketHeader}>
              <View style={[styles.logoMini, { backgroundColor: Colors.primary }]}>
                <Ionicons name="car-sport" size={16} color="#FFF" />
              </View>
              <Text style={[styles.ticketBrand, { color: colors.text }]}>ParkPal</Text>
            </View>
            <Badge label={statusBadge.label} variant={statusBadge.variant} />
          </View>

          <Text style={[styles.parkingName, { color: colors.text }]}>{parking?.name}</Text>
          <View style={styles.addressRow}>
            <Ionicons name="location-outline" size={14} color={colors.textMuted} />
            <Text style={[styles.parkingAddress, { color: colors.textSecondary }]}>
              {parking?.address}{parking?.city ? `, ${parking.city}` : ''}
            </Text>
          </View>

          {/* Dashed separator */}
          <View style={styles.dashedContainer}>
            <View style={[styles.semiCircleLeft,  { backgroundColor: colors.background }]} />
            <View style={[styles.dashedLine, { borderColor: colors.border }]} />
            <View style={[styles.semiCircleRight, { backgroundColor: colors.background }]} />
          </View>

          {/* QR code — hidden while awaiting owner approval */}
          {isPending ? (
            <View style={styles.qrContainer}>
              <View style={[styles.pendingBox, { backgroundColor: Colors.warning + '15', borderColor: Colors.warning + '40' }]}>
                <Ionicons name="hourglass-outline" size={36} color={Colors.warning} />
                <Text style={[styles.pendingTitle, { color: colors.text }]}>{t('awaitingApprovalTitle')}</Text>
                <Text style={[styles.pendingBody, { color: colors.textSecondary }]}>{t('awaitingApprovalBody')}</Text>
              </View>
            </View>
          ) : (
            <View style={styles.qrContainer}>
              <View style={[styles.qrWrapper, { backgroundColor: '#FFFFFF' }]}>
                <QRCode
                  value={qrValue || reservation.ticketCode}
                  size={200}
                  backgroundColor="#FFFFFF"
                  color="#000000"
                />
              </View>
              <Text style={[styles.scanText, { color: colors.textSecondary }]}>
                {t('showQrAtEntrance')}
              </Text>
            </View>
          )}

          {/* Ticket code */}
          {!isPending && (
            <View style={[styles.codeBox, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.codeLabel, { color: colors.textMuted }]}>{t('reservationCode')}</Text>
              <Text style={[styles.code, { color: colors.text }]}>{reservation.ticketCode}</Text>
            </View>
          )}

          {/* Detail grid */}
          <View style={styles.detailGrid}>
            {detailItems.map(item => (
              <View key={item.label} style={styles.detailItem}>
                <Text style={[styles.detailLabel, { color: colors.textMuted }]}>{item.label}</Text>
                <Text style={[styles.detailValue, { color: colors.text }]}>{item.value}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ── Cancellation info ────────────────────────────────── */}
        {reservation.status === 'UPCOMING' && (
          <View style={[styles.cancellationBox, {
            backgroundColor: canCancel ? Colors.infoLight : colors.surfaceAlt,
            borderColor: canCancel ? Colors.primary + '40' : colors.border,
          }]}>
            <Ionicons
              name={canCancel ? 'time-outline' : 'close-circle-outline'}
              size={16}
              color={canCancel ? Colors.primary : colors.textMuted}
            />
            <Text style={[styles.cancellationText, { color: canCancel ? Colors.primary : colors.textMuted }]}>
              {canCancel
                ? t('cancellationAvailableUntil', { deadline: deadlineLabel })
                : t('cancellationPeriodExpired')}
            </Text>
          </View>
        )}

        {/* ── Action buttons ───────────────────────────────────── */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.mapBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={openInMaps}
          >
            <Ionicons name="navigate-outline" size={18} color={Colors.primary} />
            <Text style={[styles.mapBtnText, { color: Colors.primary }]}>{t('viewOnMap')}</Text>
          </TouchableOpacity>

          {reservation.status === 'UPCOMING' && (
            <Button
              title={gateLoading ? t('openingGate') : t('openEntryGate')}
              onPress={handleOpenGate}
              loading={gateLoading}
            />
          )}

          {reservation.status === 'ACTIVE' && (
            <Button
              title={gateLoading ? t('openingGate') : t('openExitGate')}
              onPress={handleOpenGate}
              loading={gateLoading}
            />
          )}

          {canCancel && (
            <Button title={t('cancelReservation')} onPress={handleCancel} variant="danger" />
          )}

          {reservation.status !== 'UPCOMING' && reservation.status !== 'CANCELLED' && (
            <View style={[styles.statusBanner, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.statusBannerText, { color: colors.textMuted }]}>
                {cancelStatusText()}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderBottomWidth: 1 },
  headerTitle: { ...Typography.sectionTitle },
  scroll: { padding: Spacing.xl, gap: Spacing.lg, paddingBottom: 40 },
  ticketCard: { borderRadius: BorderRadius.xl, borderWidth: 1, overflow: 'hidden' },
  ticketTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.xl, paddingBottom: Spacing.md },
  ticketHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoMini: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  ticketBrand: { fontSize: 16, fontWeight: '700' },
  parkingName: { ...Typography.sectionTitle, paddingHorizontal: Spacing.xl },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: Spacing.xl, marginTop: 4, marginBottom: Spacing.lg },
  parkingAddress: { ...Typography.caption },
  dashedContainer: { flexDirection: 'row', alignItems: 'center', marginVertical: Spacing.md },
  semiCircleLeft:  { width: 20, height: 40, borderTopRightRadius: 20, borderBottomRightRadius: 20 },
  dashedLine: { flex: 1, borderTopWidth: 1.5, borderStyle: 'dashed' },
  semiCircleRight: { width: 20, height: 40, borderTopLeftRadius: 20, borderBottomLeftRadius: 20 },
  qrContainer: { alignItems: 'center', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.xl },
  qrWrapper: { padding: 16, borderRadius: BorderRadius.lg },
  scanText: { ...Typography.caption, textAlign: 'center', marginTop: Spacing.md },
  pendingBox: { alignItems: 'center', gap: Spacing.sm, padding: Spacing.xl, borderRadius: BorderRadius.lg, borderWidth: 1, width: '100%' },
  pendingTitle: { ...Typography.cardTitle, textAlign: 'center' },
  pendingBody: { ...Typography.caption, textAlign: 'center' },
  codeBox: { marginHorizontal: Spacing.xl, padding: Spacing.md, borderRadius: BorderRadius.md, alignItems: 'center', marginBottom: Spacing.lg },
  codeLabel: { ...Typography.caption, marginBottom: 4 },
  code: { fontSize: 22, fontWeight: '800', letterSpacing: 4 },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: Spacing.xl, gap: Spacing.lg },
  detailItem: { width: '45%' },
  detailLabel: { ...Typography.caption, marginBottom: 2 },
  detailValue: { ...Typography.bodyMedium },
  cancellationBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  cancellationText: { ...Typography.caption, flex: 1 },
  actions: { gap: Spacing.sm },
  mapBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: BorderRadius.lg, borderWidth: 1 },
  mapBtnText: { ...Typography.bodyMedium },
  statusBanner: { height: 50, borderRadius: BorderRadius.lg, alignItems: 'center', justifyContent: 'center' },
  statusBannerText: { ...Typography.caption },
});
