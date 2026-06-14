import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../providers/ThemeProvider';
import { useAuth } from '../../providers/AuthProvider';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';

export default function RegisterScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { register } = useAuth();
  const { t } = useTranslation();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'DRIVER' | 'OWNER'>('DRIVER');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = t('fullNameRequired');
    if (!email.trim()) errs.email = t('emailRequired');
    else if (!/\S+@\S+\.\S+/.test(email)) errs.email = t('emailInvalid');
    if (!password) errs.password = t('passwordRequired');
    else if (password.length < 6) errs.password = t('passwordTooShort');
    if (password !== confirmPassword) errs.confirmPassword = t('passwordsNotMatch');
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleRegister = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      await register(fullName.trim(), email.trim().toLowerCase(), password, role);
    } catch (err: any) {
      Alert.alert(t('registerFailed'), err.message);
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
            <View style={[styles.logoCircle, { backgroundColor: Colors.primary }]}>
              <Ionicons name="car-sport" size={32} color="#FFF" />
            </View>
            <Text style={[styles.title, { color: colors.text }]}>{t('register')}</Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>{t('joinToday')}</Text>
          </View>

          <View style={[styles.roleToggle, { backgroundColor: colors.surfaceAlt }]}>
            {(['DRIVER', 'OWNER'] as const).map(r => (
              <TouchableOpacity
                key={r}
                onPress={() => setRole(r)}
                style={[styles.roleBtn, role === r && { backgroundColor: colors.surface }]}
              >
                <Ionicons
                  name={r === 'DRIVER' ? 'car-outline' : 'business-outline'}
                  size={16}
                  color={role === r ? Colors.primary : colors.textMuted}
                />
                <Text style={[styles.roleText, { color: role === r ? colors.text : colors.textMuted }]}>
                  {r === 'DRIVER' ? t('driverRole') : t('parkingOwner')}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Input
              label={t('fullName')}
              placeholder={t('fullNamePlaceholder')}
              value={fullName}
              onChangeText={setFullName}
              icon="person-outline"
              error={errors.fullName}
            />
            <Input
              label={t('email')}
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              icon="mail-outline"
              error={errors.email}
              containerStyle={{ marginTop: Spacing.md }}
            />
            <Input
              label={t('password')}
              placeholder={t('passwordPlaceholder')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              icon="lock-closed-outline"
              error={errors.password}
              containerStyle={{ marginTop: Spacing.md }}
            />
            <Input
              label={t('confirmPassword')}
              placeholder={t('confirmPasswordPlaceholder')}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              icon="shield-checkmark-outline"
              error={errors.confirmPassword}
              containerStyle={{ marginTop: Spacing.md }}
            />

            <Button
              title={t('register')}
              onPress={handleRegister}
              loading={loading}
              style={{ marginTop: Spacing.xl }}
            />
          </View>

          <View style={styles.loginRow}>
            <Text style={[styles.loginText, { color: colors.textSecondary }]}>{t('alreadyHaveAccount')}</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={[styles.loginLink, { color: Colors.primary }]}> {t('signIn')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, padding: Spacing.xl },
  backBtn: { marginBottom: Spacing.lg },
  header: { alignItems: 'center', marginBottom: Spacing.xl },
  logoCircle: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.lg },
  title: { ...Typography.screenTitle },
  sub: { ...Typography.body, marginTop: 4 },
  roleToggle: { flexDirection: 'row', borderRadius: BorderRadius.lg, padding: 4, marginBottom: Spacing.xl, gap: 4 },
  roleBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, borderRadius: BorderRadius.md },
  roleText: { ...Typography.bodyMedium },
  card: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xxl, marginBottom: Spacing.xl },
  loginRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  loginText: { ...Typography.body },
  loginLink: { ...Typography.bodyMedium },
});
