// This is a simulated payment methods screen for demo purposes only.
// No real card data is stored — only safe display metadata.
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { usePaymentMethods, SavedCard } from '../../providers/PaymentMethodsProvider';
import {
  luhn, detectBrand, brandLabel, isExpiryValid, parseExpiry,
  formatCardNumber, formatExpiry,
} from '../../utils/cardValidation';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme/colors';
import { useTranslation } from 'react-i18next';
import Toast from 'react-native-toast-message';

const BRAND_COLOR: Record<string, string> = {
  VISA: '#1A1F71',
  MASTERCARD: '#EB001B',
  UNKNOWN: '#64748B',
};

function CardRow({ card, onRemove, onSetDefault, colors, isDark, t }: {
  card: SavedCard; onRemove: () => void; onSetDefault: () => void;
  colors: any; isDark: boolean; t: (k: string) => string;
}) {
  const brandColor = BRAND_COLOR[card.brand] ?? BRAND_COLOR.UNKNOWN;
  const mm = String(card.expiryMonth).padStart(2, '0');
  const yy = String(card.expiryYear).padStart(2, '0');
  return (
    <View style={[styles.cardRow, { backgroundColor: colors.surface, borderColor: colors.border }, isDark ? Shadows.dark.card : Shadows.light.card]}>
      <View style={[styles.brandBadge, { backgroundColor: brandColor }]}>
        <Text style={styles.brandText}>{brandLabel(card.brand).slice(0, 2).toUpperCase()}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.cardRowTop}>
          <Text style={[styles.cardMasked, { color: colors.text }]}>
            {brandLabel(card.brand)} ••••{card.last4}
          </Text>
          {card.isDefault && (
            <View style={[styles.defaultBadge, { backgroundColor: Colors.primary + '20' }]}>
              <Text style={[styles.defaultText, { color: Colors.primary }]}>{t('defaultCard')}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.cardExpiry, { color: colors.textSecondary }]}>
          {t('expiryDate')} {mm}/{yy}
        </Text>
        <Text style={[styles.cardHolder, { color: colors.textMuted }]}>{card.cardholderName}</Text>
      </View>
      <View style={styles.cardActions}>
        {!card.isDefault && (
          <TouchableOpacity onPress={onSetDefault} style={styles.iconBtn}>
            <Ionicons name="star-outline" size={18} color={Colors.primary} />
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={onRemove} style={styles.iconBtn}>
          <Ionicons name="trash-outline" size={18} color={Colors.error} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function PaymentMethodsScreen({ navigation }: any) {
  const { colors, isDark } = useTheme();
  const { cards, addCard, removeCard, setDefault, loading } = usePaymentMethods();
  const { t } = useTranslation();

  const [showAddModal, setShowAddModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add card form state
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const resetForm = () => {
    setName(''); setNumber(''); setExpiry(''); setCvv(''); setErrors({});
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = t('cardholderNameRequired');

    const raw = number.replace(/\s/g, '');
    if (!raw) errs.number = t('cardNumberRequired');
    else if (raw.length !== 16) errs.number = t('cardNumberInvalid');
    else if (!luhn(raw)) errs.number = t('invalidCardNumber');

    if (!expiry) errs.expiry = t('expiryRequired');
    else if (!/^\d{2}\/\d{2}$/.test(expiry)) errs.expiry = t('expiryInvalid');
    else {
      const parsed = parseExpiry(expiry);
      if (!parsed || parsed.month < 1 || parsed.month > 12) errs.expiry = t('expiryInvalid');
      else if (!isExpiryValid(parsed.month, parsed.year)) errs.expiry = t('cardExpired');
    }

    if (!cvv) errs.cvv = t('cvvRequired');
    else if (cvv.length !== 3) errs.cvv = t('cvvInvalid');

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleAdd = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const raw = number.replace(/\s/g, '');
      const parsed = parseExpiry(expiry)!;
      await addCard({
        cardholderName: name.trim(),
        brand: detectBrand(raw),
        last4: raw.slice(-4),
        expiryMonth: parsed.month,
        expiryYear: parsed.year,
      });
      Toast.show({ type: 'success', text1: t('cardAdded') });
      setShowAddModal(false);
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = (card: SavedCard) => {
    Alert.alert(t('removeCardTitle'), t('removeCardConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('removeCard'), style: 'destructive',
        onPress: async () => {
          await removeCard(card.id);
          Toast.show({ type: 'success', text1: t('cardRemoved') });
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('paymentMethods')}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator color={Colors.primary} style={{ marginTop: 40 }} />
        ) : cards.length === 0 ? (
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name="card-outline" size={32} color={colors.textMuted} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('noSavedCards')}</Text>
            <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>{t('noSavedCardsDesc')}</Text>
          </View>
        ) : (
          cards.map(card => (
            <CardRow
              key={card.id}
              card={card}
              colors={colors}
              isDark={isDark}
              t={t}
              onRemove={() => handleRemove(card)}
              onSetDefault={() => setDefault(card.id)}
            />
          ))
        )}

        <TouchableOpacity
          onPress={() => { resetForm(); setShowAddModal(true); }}
          style={[styles.addBtn, { borderColor: Colors.primary }]}
        >
          <Ionicons name="add-circle-outline" size={18} color={Colors.primary} />
          <Text style={[styles.addBtnText, { color: Colors.primary }]}>{t('addCard')}</Text>
        </TouchableOpacity>

        <View style={[styles.notice, { backgroundColor: Colors.warning + '18', borderColor: Colors.warning + '40' }]}>
          <Ionicons name="information-circle-outline" size={14} color={Colors.warning} />
          <Text style={[styles.noticeText, { color: Colors.warning }]}>{t('simulatedPaymentNotice')}</Text>
        </View>
      </ScrollView>

      {/* Add Card Modal */}
      <Modal visible={showAddModal} transparent animationType="slide">
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => { setShowAddModal(false); resetForm(); }}
        >
          <TouchableOpacity activeOpacity={1} style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('addCard')}</Text>

            <Field label={t('cardholderName')} placeholder={t('cardholderNamePlaceholder')}
              value={name} onChangeText={setName} error={errors.name} colors={colors}
              autoCapitalize="words" autoCorrect={false} />

            {/* Card masks and CVV stay untranslated because they are payment input formats. */}
            <Field label={t('cardNumber')} placeholder="0000 0000 0000 0000"
              value={number} onChangeText={v => setNumber(formatCardNumber(v))}
              error={errors.number} colors={colors} keyboardType="number-pad" maxLength={19}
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
                  error={errors.cvv} colors={colors} keyboardType="number-pad"
                  maxLength={3} secureTextEntry />
              </View>
            </View>

            <TouchableOpacity
              onPress={handleAdd}
              disabled={saving}
              style={[styles.saveBtn, { backgroundColor: Colors.primary, opacity: saving ? 0.8 : 1 }]}
            >
              {saving
                ? <ActivityIndicator color="#FFF" size="small" />
                : <Text style={styles.saveBtnText}>{t('saveCard')}</Text>
              }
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

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderBottomWidth: 1,
  },
  headerTitle: { ...Typography.sectionTitle },
  scroll: { padding: Spacing.xl, gap: Spacing.md, paddingBottom: 40 },

  empty: { alignItems: 'center', paddingVertical: 48, gap: Spacing.md },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { ...Typography.sectionTitle },
  emptyDesc: { ...Typography.body, textAlign: 'center' },

  cardRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    padding: Spacing.lg, borderRadius: BorderRadius.xl, borderWidth: 1,
  },
  brandBadge: { width: 42, height: 30, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  brandText: { color: '#FFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  cardRowTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: 2 },
  cardMasked: { ...Typography.bodyMedium },
  defaultBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.full },
  defaultText: { fontSize: 11, fontWeight: '700' },
  cardExpiry: { ...Typography.caption },
  cardHolder: { ...Typography.caption, marginTop: 1 },
  cardActions: { flexDirection: 'row', gap: 4 },
  iconBtn: { padding: 6 },

  addBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm,
    height: 50, borderRadius: BorderRadius.lg, borderWidth: 1.5, borderStyle: 'dashed',
  },
  addBtnText: { ...Typography.bodyMedium },

  notice: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1,
  },
  noticeText: { ...Typography.caption, flex: 1 },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl, padding: Spacing.xl, paddingBottom: 40, gap: Spacing.sm },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: Spacing.lg },
  sheetTitle: { ...Typography.sectionTitle, marginBottom: Spacing.sm },

  row: { flexDirection: 'row', gap: Spacing.sm },
  half: { flex: 1 },

  fieldGroup: { marginBottom: Spacing.sm },
  fieldLabel: { ...Typography.caption, marginBottom: Spacing.xs },
  fieldWrapper: { flexDirection: 'row', alignItems: 'center', height: 52, borderWidth: 1, borderRadius: BorderRadius.lg, overflow: 'hidden' },
  fieldInput: { flex: 1, ...Typography.body, height: 50, lineHeight: 20, paddingHorizontal: Spacing.lg, paddingVertical: 0, textAlignVertical: 'center', includeFontPadding: false },
  fieldTrailing: { paddingRight: Spacing.lg },
  errText: { ...Typography.caption, color: Colors.error, marginTop: 4 },

  saveBtn: { height: 52, borderRadius: BorderRadius.lg, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.sm },
  saveBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
