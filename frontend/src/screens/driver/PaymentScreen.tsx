// SIMULATED PAYMENT ONLY — no real card data is sent to backend or stored anywhere.
// Demo cards when entering new: 4242 4242 4242 4242 → success | 4000 0000 0000 0002 → failure
import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, ActivityIndicator, KeyboardAvoidingView, Platform,
  Modal, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { usePaymentMethods, SavedCard } from '../../providers/PaymentMethodsProvider';
import { useNotifications } from '../../providers/NotificationProvider';
import { useAuth } from '../../providers/AuthProvider';
import { reservationApi, notificationApi } from '../../services/api';
import {
  luhn, detectBrand, brandLabel, isExpiryValid, parseExpiry,
  formatCardNumber, formatExpiry, simulatePaymentResult,
} from '../../utils/cardValidation';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme/colors';
import Toast from 'react-native-toast-message';
import { useTranslation } from 'react-i18next';

const BRAND_COLOR: Record<string, string> = {
  VISA: '#1A1F71',
  MASTERCARD: '#EB001B',
  UNKNOWN: '#64748B',
};

type PayMode = 'saved' | 'new';

export default function PaymentScreen({ route, navigation }: any) {
  const { parking, reservationType, startTime, endTime, chargedHours, days, totalPrice } = route.params;
  const { colors, isDark } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();
  const { cards, addCard } = usePaymentMethods();
  const { refetch: refetchNotifications } = useNotifications();
  const { user } = useAuth();

  // ── Payment mode ──────────────────────────────────────────────
  const [mode, setMode] = useState<PayMode>('new');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    const def = cards.find(c => c.isDefault) ?? cards[0];
    if (def) { setMode('saved'); setSelectedId(def.id); }
  }, [cards.length]);

  const selectedCard = cards.find(c => c.id === selectedId) ?? null;

  // ── New card form ─────────────────────────────────────────────
  const [cardholderName, setCardholderName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [saveCard, setSaveCard] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [processing, setProcessing] = useState(false);

  const start = new Date(startTime);
  const end   = new Date(endTime);
  const isOneTime = reservationType === 'ONE_TIME';
  // Long-term is approval-gated: collect the card now, but defer the charge
  // until the owner approves. No simulated charge happens on this screen.
  const isRequest = !isOneTime && !!parking.owner?.id && parking.owner.id !== user?.id;

  // ── Validation ────────────────────────────────────────────────
  const validateNew = (): boolean => {
    const errs: Record<string, string> = {};
    if (!cardholderName.trim()) errs.name = t('cardholderNameRequired');

    const raw = cardNumber.replace(/\s/g, '');
    if (!raw) errs.card = t('cardNumberRequired');
    else if (raw.length !== 16) errs.card = t('cardNumberInvalid');
    else if (!luhn(raw)) errs.card = t('invalidCardNumber');

    if (!expiry) errs.expiry = t('expiryRequired');
    else if (!/^\d{2}\/\d{2}$/.test(expiry)) errs.expiry = t('expiryInvalid');
    else {
      const p = parseExpiry(expiry);
      if (!p || p.month < 1 || p.month > 12) errs.expiry = t('expiryInvalid');
      else if (!isExpiryValid(p.month, p.year)) errs.expiry = t('cardExpired');
    }

    if (!cvv) errs.cvv = t('cvvRequired');
    else if (cvv.length !== 3) errs.cvv = t('cvvInvalid');

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // ── Pay ───────────────────────────────────────────────────────
  const handlePay = async () => {
    if (mode === 'new' && !validateNew()) return;
    setProcessing(true);

    // Card metadata to remember which card to charge (no full number stored)
    const raw = cardNumber.replace(/\s/g, '');
    const cardBrand = mode === 'new' ? detectBrand(raw) : (selectedCard?.brand ?? null);
    const cardLast4 = mode === 'new' ? raw.slice(-4) : (selectedCard?.last4 ?? null);

    // Request mode (long-term): no charge now — defer to owner approval.
    if (!isRequest) {
      // Determine simulated outcome
      const paid = mode === 'new' ? simulatePaymentResult(raw) : true;
      await new Promise(r => setTimeout(r, 1800));

      if (!paid) {
        setProcessing(false);
        notificationApi.paymentFailed().catch(() => {}); // fire-and-forget
        refetchNotifications();
        Toast.show({ type: 'error', text1: t('paymentFailed'), text2: t('paymentFailedDesc') });
        return;
      }
    }

    // Optionally save new card (only metadata — no full number stored)
    if (mode === 'new' && saveCard) {
      const p = parseExpiry(expiry)!;
      await addCard({
        cardholderName: cardholderName.trim(),
        brand: detectBrand(raw),
        last4: raw.slice(-4),
        expiryMonth: p.month,
        expiryYear: p.year,
      });
    }

    try {
      const { data } = await reservationApi.create({
        parkingLocationId: parking.id,
        reservationType,
        startTime,
        endTime,
        cardBrand: cardBrand ?? undefined,
        cardLast4: cardLast4 ?? undefined,
      });
      refetchNotifications();
      if (data.status === 'PENDING') {
        Toast.show({ type: 'success', text1: t('requestSentTitle'), text2: t('requestSentDesc') });
      } else {
        Toast.show({ type: 'success', text1: t('paymentSuccess'), text2: `${t('reservationCode')}: ${data.ticketCode}` });
      }
      navigation.replace('DigitalTicket', { reservation: data });
    } catch (err: any) {
      const message = err.message === 'Your account is suspended. Please contact support.'
        ? t('accountSuspendedMessage')
        : err.message;
      Toast.show({ type: 'error', text1: t('reservationFailed'), text2: message });
    } finally {
      setProcessing(false);
    }
  };

  const shadow = isDark ? Shadows.dark.card : Shadows.light.card;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.headerBar, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} disabled={processing}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('payment')}</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

          {/* ── Summary ───────────────────────────────────────────── */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow]}>
            <View style={styles.summaryTop}>
              <View style={[styles.parkingIcon, { backgroundColor: Colors.infoLight }]}>
                <Ionicons name="car-outline" size={20} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.parkingName, { color: colors.text }]} numberOfLines={1}>{parking.name}</Text>
                <Text style={[styles.parkingAddr, { color: colors.textSecondary }]} numberOfLines={1}>
                  {parking.address}, {parking.city}
                </Text>
              </View>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            {isOneTime ? (
              <>
                <SRow label={t('date')}             value={format(start, 'MMM d, yyyy')} colors={colors} />
                <SRow label={t('startTime')}         value={format(start, 'HH:mm')}       colors={colors} />
                <SRow label={t('endTime')}           value={format(end,   'HH:mm')}       colors={colors} />
                <SRow label={t('chargedHoursLabel')} value={`${chargedHours}h`}           colors={colors} />
              </>
            ) : (
              <>
                <SRow label={t('from')}     value={format(start, 'MMM d, yyyy')} colors={colors} />
                <SRow label={t('to')}       value={format(end,   'MMM d, yyyy')} colors={colors} />
                <SRow label={t('daysLabel')} value={`${days}`}                  colors={colors} />
              </>
            )}
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <SRow label={t('total')} value={formatPrice(totalPrice)} colors={colors} bold />
          </View>

          {/* ── Payment method ────────────────────────────────────── */}
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('paymentMethod')}</Text>

          {mode === 'saved' && selectedCard ? (
            <>
              <TouchableOpacity
                onPress={() => setShowPicker(true)}
                style={[styles.savedCardRow, { backgroundColor: colors.surface, borderColor: colors.border }, shadow]}
              >
                <View style={[styles.brandBadge, { backgroundColor: BRAND_COLOR[selectedCard.brand] ?? BRAND_COLOR.UNKNOWN }]}>
                  <Text style={styles.brandText}>{brandLabel(selectedCard.brand).slice(0, 2).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardMasked, { color: colors.text }]}>
                    {brandLabel(selectedCard.brand)} ••••{selectedCard.last4}
                  </Text>
                  <Text style={[styles.cardExp, { color: colors.textSecondary }]}>
                    {t('expiryDate')} {String(selectedCard.expiryMonth).padStart(2, '0')}/{String(selectedCard.expiryYear).padStart(2, '0')}
                  </Text>
                </View>
                <Text style={[styles.changeText, { color: Colors.primary }]}>{t('changeCard')}</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setMode('new')} style={styles.altLink}>
                <Ionicons name="add-circle-outline" size={15} color={Colors.primary} />
                <Text style={[styles.altLinkText, { color: Colors.primary }]}>{t('addNewCard')}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow]}>
              {cards.length > 0 && (
                <TouchableOpacity onPress={() => setMode('saved')} style={styles.altLink}>
                  <Ionicons name="card-outline" size={15} color={Colors.primary} />
                  <Text style={[styles.altLinkText, { color: Colors.primary }]}>{t('useSavedCard')}</Text>
                </TouchableOpacity>
              )}

              <Field label={t('cardholderName')} placeholder={t('cardholderNamePlaceholder')}
                value={cardholderName} onChangeText={setCardholderName}
                error={errors.name} colors={colors} autoCapitalize="words" autoCorrect={false} />

              {/* Card masks and CVV stay untranslated because they are payment input formats. */}
              <Field label={t('cardNumber')} placeholder="0000 0000 0000 0000"
                value={cardNumber} onChangeText={v => setCardNumber(formatCardNumber(v))}
                error={errors.card} colors={colors} keyboardType="number-pad" maxLength={19}
                trailing={<Ionicons name="card-outline" size={16} color={colors.textMuted} />} />

              <View style={styles.row}>
                <View style={styles.half}>
                  <Field label={t('expiryDate')} placeholder="MM/YY"
                    value={expiry} onChangeText={v => setExpiry(formatExpiry(v))}
                    error={errors.expiry} colors={colors} keyboardType="number-pad" maxLength={5} />
                </View>
                <View style={styles.half}>
                  <Field label="CVV" placeholder="000"
                    value={cvv} onChangeText={v => setCvv(v.replace(/\D/g, '').slice(0, 3))}
                    error={errors.cvv} colors={colors} keyboardType="number-pad" maxLength={3} secureTextEntry />
                </View>
              </View>

              <View style={styles.saveRow}>
                <Text style={[styles.saveLabel, { color: colors.text }]}>{t('saveThisCard')}</Text>
                <Switch
                  value={saveCard}
                  onValueChange={setSaveCard}
                  trackColor={{ false: colors.border, true: Colors.primary + '80' }}
                  thumbColor={saveCard ? Colors.primary : colors.textMuted}
                />
              </View>
            </View>
          )}

          {/* ── Notice ────────────────────────────────────────────── */}
          <View style={[styles.notice, { backgroundColor: Colors.warning + '18', borderColor: Colors.warning + '40' }]}>
            <Ionicons name="information-circle-outline" size={14} color={Colors.warning} />
            <Text style={[styles.noticeText, { color: Colors.warning }]}>
              {isRequest ? t('deferredChargeNotice') : t('simulatedPaymentNotice')}
            </Text>
          </View>

          {/* ── Pay button ────────────────────────────────────────── */}
          <TouchableOpacity
            onPress={handlePay}
            disabled={processing}
            activeOpacity={0.85}
            style={[styles.payBtn, { backgroundColor: Colors.primary, opacity: processing ? 0.85 : 1 }]}
          >
            {processing ? (
              <>
                <ActivityIndicator color="#FFF" size="small" />
                <Text style={styles.payBtnText}>{isRequest ? t('submittingRequest') : t('processingPayment')}</Text>
              </>
            ) : (
              <>
                <Ionicons name={isRequest ? 'send-outline' : 'lock-closed'} size={16} color="#FFF" />
                <Text style={styles.payBtnText}>
                  {isRequest ? t('submitReservationRequest') : `${t('payNow')} · ${formatPrice(totalPrice)}`}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ── Card picker modal ─────────────────────────────────────── */}
      <Modal visible={showPicker} transparent animationType="slide">
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setShowPicker(false)}>
          <TouchableOpacity activeOpacity={1} style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('selectCard')}</Text>

            {cards.map(card => (
              <TouchableOpacity
                key={card.id}
                onPress={() => { setSelectedId(card.id); setMode('saved'); setShowPicker(false); }}
                style={[
                  styles.pickerRow,
                  { borderColor: selectedId === card.id ? Colors.primary : colors.border },
                  { backgroundColor: selectedId === card.id ? Colors.primary + '10' : colors.surfaceAlt },
                ]}
              >
                <View style={[styles.brandBadge, { backgroundColor: BRAND_COLOR[card.brand] ?? BRAND_COLOR.UNKNOWN }]}>
                  <Text style={styles.brandText}>{brandLabel(card.brand).slice(0, 2).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardMasked, { color: colors.text }]}>
                    {brandLabel(card.brand)} ••••{card.last4}
                  </Text>
                  <Text style={[styles.cardExp, { color: colors.textSecondary }]}>
                    {String(card.expiryMonth).padStart(2, '0')}/{String(card.expiryYear).padStart(2, '0')}
                  </Text>
                </View>
                {card.isDefault && (
                  <View style={[styles.defaultBadge, { backgroundColor: Colors.primary + '20' }]}>
                    <Text style={[styles.defaultText, { color: Colors.primary }]}>{t('defaultCard')}</Text>
                  </View>
                )}
                {selectedId === card.id && <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />}
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              onPress={() => { setMode('new'); setShowPicker(false); }}
              style={[styles.pickerRow, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
            >
              <View style={[styles.brandBadge, { backgroundColor: colors.border }]}>
                <Ionicons name="add" size={18} color={colors.textMuted} />
              </View>
              <Text style={[styles.cardMasked, { color: colors.text }]}>{t('addNewCard')}</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

function Field({ label, placeholder, value, onChangeText, error, colors, trailing, ...rest }: any) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
      <View style={[styles.fieldWrapper, { backgroundColor: colors.surfaceAlt, borderColor: error ? Colors.error : colors.border }]}>
        <TextInput
          style={[styles.fieldInput, { color: colors.text }]}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          value={value}
          onChangeText={onChangeText}
          {...rest}
        />
        {trailing && <View style={styles.fieldTrailing}>{trailing}</View>}
      </View>
      {error && <Text style={styles.errText}>{error}</Text>}
    </View>
  );
}

function SRow({ label, value, colors, bold = false }: any) {
  return (
    <View style={styles.sRow}>
      <Text style={[styles.sLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.sValue, { color: colors.text }, bold && styles.sBold]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderBottomWidth: 1,
  },
  headerTitle: { ...Typography.sectionTitle },
  scroll: { padding: Spacing.xl, gap: Spacing.md, paddingBottom: 40 },

  card: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xl },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginBottom: Spacing.md },
  parkingIcon: { width: 40, height: 40, borderRadius: BorderRadius.md, alignItems: 'center', justifyContent: 'center' },
  parkingName: { ...Typography.bodyMedium },
  parkingAddr: { ...Typography.caption, marginTop: 2 },
  divider: { height: 1, marginVertical: Spacing.md },
  sRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 },
  sLabel: { ...Typography.body },
  sValue: { ...Typography.bodyMedium },
  sBold: { fontSize: 18, fontWeight: '700', color: Colors.primary },

  sectionLabel: { ...Typography.caption, letterSpacing: 0.5, textTransform: 'uppercase' },

  savedCardRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    padding: Spacing.lg, borderRadius: BorderRadius.xl, borderWidth: 1,
  },
  brandBadge: { width: 42, height: 30, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  brandText: { color: '#FFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  cardMasked: { ...Typography.bodyMedium },
  cardExp: { ...Typography.caption, marginTop: 2 },
  changeText: { ...Typography.bodyMedium },
  defaultBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.full },
  defaultText: { fontSize: 11, fontWeight: '700' },

  altLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: Spacing.xs },
  altLinkText: { ...Typography.bodyMedium },

  row: { flexDirection: 'row', gap: Spacing.sm },
  half: { flex: 1 },
  fieldGroup: { marginBottom: Spacing.sm },
  fieldLabel: { ...Typography.caption, marginBottom: Spacing.xs },
  fieldWrapper: { flexDirection: 'row', alignItems: 'center', height: 52, borderWidth: 1, borderRadius: BorderRadius.lg, overflow: 'hidden' },
  fieldInput: { flex: 1, ...Typography.body, height: 50, lineHeight: 20, paddingHorizontal: Spacing.lg, paddingVertical: 0, textAlignVertical: 'center', includeFontPadding: false },
  fieldTrailing: { paddingRight: Spacing.lg },
  errText: { ...Typography.caption, color: Colors.error, marginTop: 4 },

  saveRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Spacing.sm },
  saveLabel: { ...Typography.body },

  notice: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1,
  },
  noticeText: { ...Typography.caption, flex: 1 },

  payBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, height: 54, borderRadius: BorderRadius.lg,
  },
  payBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl, padding: Spacing.xl, paddingBottom: 40, gap: Spacing.sm },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: Spacing.md },
  sheetTitle: { ...Typography.sectionTitle, marginBottom: Spacing.sm },
  pickerRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    padding: Spacing.lg, borderRadius: BorderRadius.xl, borderWidth: 1,
  },
});
