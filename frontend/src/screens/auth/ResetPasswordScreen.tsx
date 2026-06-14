import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { api } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import { useTranslation } from 'react-i18next';

// ── Password strength (same logic as RegisterScreen) ──────────────────────────
function analyzePassword(pwd: string) {
  return {
    hasLength:  pwd.length >= 8,
    hasUpper:   /[A-Z]/.test(pwd),
    hasNumber:  /[0-9]/.test(pwd),
    hasSpecial: /[^A-Za-z0-9]/.test(pwd),
  };
}

type StrengthLevel = 'weak' | 'medium' | 'strong';

function getStrengthLevel(checks: ReturnType<typeof analyzePassword>): StrengthLevel {
  const score = Object.values(checks).filter(Boolean).length;
  if (score === 4) return 'strong';
  if (score >= 2) return 'medium';
  return 'weak';
}

const STRENGTH_COLOR: Record<StrengthLevel, string> = {
  weak: Colors.error, medium: Colors.warning, strong: Colors.success,
};
const STRENGTH_FILL: Record<StrengthLevel, number> = {
  weak: 1, medium: 2, strong: 3,
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function ResetPasswordScreen({ route, navigation }: any) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  // Token comes from deep link: parkpal://reset-password?token=xxxxx
  const token: string = route?.params?.token ?? '';

  const [password, setPassword]         = useState('');
  const [confirmPassword, setConfirm]   = useState('');
  const [loading, setLoading]           = useState(false);
  const [done, setDone]                 = useState(false);
  const [errors, setErrors]             = useState<Record<string, string>>({});

  const checks  = analyzePassword(password);
  const level   = getStrengthLevel(checks);
  const color   = STRENGTH_COLOR[level];
  const fill    = STRENGTH_FILL[level];

  const missing = [
    !checks.hasLength  && t('passwordMissingLength'),
    !checks.hasUpper   && t('passwordMissingUpper'),
    !checks.hasNumber  && t('passwordMissingNumber'),
    !checks.hasSpecial && t('passwordMissingSpecial'),
  ].filter(Boolean) as string[];

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!password)            errs.password = t('passwordRequired');
    else if (level === 'weak') errs.password = t('passwordTooWeak');
    if (password !== confirmPassword) errs.confirm = t('passwordsNotMatch');
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleReset = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
    } catch (err: any) {
      setErrors({ general: err.message ?? t('resetFailed') });
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={48} color={Colors.error} />
          <Text style={[styles.errorText, { color: colors.text }]}>{t('invalidResetLink')}</Text>
          <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')}>
            <Text style={[styles.link, { color: Colors.primary }]}>{t('requestNewLink')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

          <TouchableOpacity onPress={() => navigation.navigate('Login')} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.header}>
            <View style={[styles.iconCircle, { backgroundColor: Colors.primary + '20' }]}>
              <Ionicons name="key-outline" size={32} color={Colors.primary} />
            </View>
            <Text style={[styles.title, { color: colors.text }]}>{t('resetPassword')}</Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>{t('resetPasswordSub')}</Text>
          </View>

          {done ? (
            <View style={[styles.successCard, { backgroundColor: Colors.success + '15', borderColor: Colors.success + '40' }]}>
              <Ionicons name="checkmark-circle-outline" size={40} color={Colors.success} />
              <Text style={[styles.successTitle, { color: Colors.success }]}>{t('passwordResetSuccess')}</Text>
              <Text style={[styles.successBody, { color: colors.textSecondary }]}>{t('passwordResetSuccessBody')}</Text>
              <Button
                title={t('login')}
                onPress={() => navigation.navigate('Login')}
                style={{ marginTop: Spacing.lg, width: '100%' }}
              />
            </View>
          ) : (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>

              {errors.general && (
                <View style={[styles.errorBanner, { backgroundColor: Colors.error + '15', borderColor: Colors.error + '40' }]}>
                  <Ionicons name="alert-circle-outline" size={16} color={Colors.error} />
                  <Text style={[styles.errorBannerText, { color: Colors.error }]}>{errors.general}</Text>
                </View>
              )}

              <Input
                label={t('newPassword')}
                placeholder={t('passwordPlaceholder')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                icon="lock-closed-outline"
                error={errors.password}
              />

              {/* Password strength bar */}
              {password.length > 0 && (
                <View style={styles.strengthWrap}>
                  <View style={styles.strengthBars}>
                    {[0, 1, 2].map(i => (
                      <View
                        key={i}
                        style={[styles.strengthSegment, { backgroundColor: i < fill ? color : colors.surfaceAlt }]}
                      />
                    ))}
                  </View>
                  <Text style={[styles.strengthLabel, { color }]}>
                    {t(`password${level.charAt(0).toUpperCase() + level.slice(1)}`)}
                  </Text>
                  {missing.length > 0 && (
                    <View style={styles.missingWrap}>
                      {missing.map((m, i) => (
                        <View key={i} style={styles.missingRow}>
                          <Ionicons name="close-circle-outline" size={13} color={colors.textMuted} />
                          <Text style={[styles.missingText, { color: colors.textMuted }]}>{m}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              )}

              <Input
                label={t('confirmPassword')}
                placeholder={t('confirmPasswordPlaceholder')}
                value={confirmPassword}
                onChangeText={setConfirm}
                secureTextEntry
                icon="shield-checkmark-outline"
                error={errors.confirm}
                containerStyle={{ marginTop: Spacing.md }}
              />

              <Button
                title={t('resetPassword')}
                onPress={handleReset}
                loading={loading}
                style={{ marginTop: Spacing.xl }}
              />
            </View>
          )}

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:           { flex: 1 },
  flex:           { flex: 1 },
  scroll:         { flexGrow: 1, padding: Spacing.xl },
  center:         { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.lg, padding: Spacing.xxl },
  backBtn:        { marginBottom: Spacing.lg },
  header:         { alignItems: 'center', marginBottom: Spacing.xxl },
  iconCircle:     { width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.lg },
  title:          { ...Typography.screenTitle, textAlign: 'center' },
  sub:            { ...Typography.body, textAlign: 'center', marginTop: 8, paddingHorizontal: Spacing.lg },
  card:           { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xxl },
  errorBanner:    { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.md, borderWidth: 1, marginBottom: Spacing.lg },
  errorBannerText:{ ...Typography.caption, flex: 1 },
  strengthWrap:   { marginTop: Spacing.sm, gap: Spacing.xs },
  strengthBars:   { flexDirection: 'row', gap: 4 },
  strengthSegment:{ flex: 1, height: 4, borderRadius: 2 },
  strengthLabel:  { ...Typography.captionMedium },
  missingWrap:    { gap: 3, marginTop: 2 },
  missingRow:     { flexDirection: 'row', alignItems: 'center', gap: 5 },
  missingText:    { ...Typography.caption },
  successCard:    { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xxl, alignItems: 'center', gap: Spacing.md },
  successTitle:   { ...Typography.sectionTitle },
  successBody:    { ...Typography.body, textAlign: 'center' },
  errorText:      { ...Typography.sectionTitle, textAlign: 'center' },
  link:           { ...Typography.bodyMedium },
});
