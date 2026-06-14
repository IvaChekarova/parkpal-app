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

export default function ForgotPasswordScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [email, setEmail]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [sent, setSent]         = useState(false);
  const [error, setError]       = useState('');
  const [token, setToken]       = useState('');
  const [tokenError, setTokenError] = useState('');

  const handleSend = async () => {
    if (!email.trim()) { setError(t('emailRequired')); return; }
    if (!/\S+@\S+\.\S+/.test(email)) { setError(t('emailInvalid')); return; }
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: email.trim().toLowerCase() });
      setSent(true);
    } catch {
      // Show success regardless to avoid enumeration
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.header}>
            <View style={[styles.iconCircle, { backgroundColor: Colors.primary + '20' }]}>
              <Ionicons name="lock-open-outline" size={32} color={Colors.primary} />
            </View>
            <Text style={[styles.title, { color: colors.text }]}>{t('forgotPassword')}</Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              {t('forgotPasswordSub')}
            </Text>
          </View>

          {sent ? (
            <View style={{ gap: Spacing.md }}>
              <View style={[styles.successCard, { backgroundColor: Colors.success + '15', borderColor: Colors.success + '40' }]}>
                <Ionicons name="checkmark-circle-outline" size={32} color={Colors.success} />
                <Text style={[styles.successTitle, { color: Colors.success }]}>{t('resetEmailSentTitle')}</Text>
                <Text style={[styles.successBody, { color: colors.textSecondary }]}>{t('resetEmailSentBody')}</Text>
              </View>

              {/* Paste token from the web page to go straight to the reset screen */}
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.tokenLabel, { color: colors.text }]}>{t('haveResetCode')}</Text>
                <Text style={[styles.tokenSub, { color: colors.textSecondary }]}>{t('haveResetCodeSub')}</Text>
                <Input
                  label={t('resetCode')}
                  placeholder="paste-your-code-here"
                  value={token}
                  onChangeText={text => { setToken(text.trim()); setTokenError(''); }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  icon="key-outline"
                  error={tokenError}
                  containerStyle={{ marginTop: Spacing.md }}
                />
                <Button
                  title={t('continueWithCode')}
                  onPress={() => {
                    if (!token) { setTokenError(t('resetCodeRequired')); return; }
                    navigation.navigate('ResetPassword', { token });
                  }}
                  style={{ marginTop: Spacing.lg }}
                />
              </View>

              <TouchableOpacity onPress={() => navigation.navigate('Login')} style={styles.backToLogin}>
                <Text style={[styles.backToLoginText, { color: Colors.primary }]}>{t('backToLogin')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Input
                label={t('email')}
                placeholder="you@example.com"
                value={email}
                onChangeText={text => { setEmail(text); setError(''); }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                icon="mail-outline"
                error={error}
              />
              <Button
                title={t('sendResetLink')}
                onPress={handleSend}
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
  safe:          { flex: 1 },
  flex:          { flex: 1 },
  scroll:        { flexGrow: 1, padding: Spacing.xl },
  backBtn:       { marginBottom: Spacing.lg },
  header:        { alignItems: 'center', marginBottom: Spacing.xxl },
  iconCircle:    { width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.lg },
  title:         { ...Typography.screenTitle, textAlign: 'center' },
  sub:           { ...Typography.body, textAlign: 'center', marginTop: 8, paddingHorizontal: Spacing.lg },
  card:          { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xxl },
  successCard:   { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xxl, alignItems: 'center', gap: Spacing.md },
  successTitle:  { ...Typography.sectionTitle },
  successBody:   { ...Typography.body, textAlign: 'center' },
  backToLogin:     { alignSelf: 'center', marginTop: Spacing.sm },
  backToLoginText: { ...Typography.bodyMedium },
  tokenLabel:      { ...Typography.bodyMedium },
  tokenSub:        { ...Typography.caption, marginTop: 4 },
});
