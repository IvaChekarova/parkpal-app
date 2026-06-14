import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { useAuth } from '../../providers/AuthProvider';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import { useTranslation } from 'react-i18next';

export default function LoginScreen({ navigation }: any) {
  const { colors, isDark } = useTheme();
  const { login } = useAuth();
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!email.trim()) errs.email = t('emailRequired');
    else if (!/\S+@\S+\.\S+/.test(email)) errs.email = t('emailInvalid');
    if (!password) errs.password = t('passwordRequired');
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleLogin = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password);
    } catch (err: any) {
      Alert.alert(t('loginFailed'), err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* Logo */}
          <View style={styles.logoSection}>
            <View style={[styles.logoCircle, { backgroundColor: Colors.primary }]}>
              <Ionicons name="car-sport" size={40} color="#FFF" />
            </View>
            <Text style={[styles.logoText, { color: colors.text }]}>ParkPal</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{t('tagline')}</Text>
          </View>

          {/* Form */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.formTitle, { color: colors.text }]}>{t('welcomeBack')}</Text>

            <Input
              label={t('email')}
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              icon="mail-outline"
              error={errors.email}
            />

            <Input
              label={t('password')}
              placeholder={t('passwordLoginPlaceholder')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              icon="lock-closed-outline"
              error={errors.password}
              containerStyle={{ marginTop: Spacing.md }}
            />

            <TouchableOpacity
              onPress={() => navigation.navigate('ForgotPassword')}
              style={styles.forgotBtn}
            >
              <Text style={[styles.forgotText, { color: Colors.primary }]}>{t('forgotPassword')}</Text>
            </TouchableOpacity>

            <Button
              title={t('login')}
              onPress={handleLogin}
              loading={loading}
              style={{ marginTop: Spacing.md }}
            />
          </View>

          {/* Register link */}
          <View style={styles.registerRow}>
            <Text style={[styles.registerText, { color: colors.textSecondary }]}>
              {t('dontHaveAccount')}
            </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Register')}>
              <Text style={[styles.registerLink, { color: Colors.primary }]}> {t('signUp')}</Text>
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
  scroll: { flexGrow: 1, padding: Spacing.xl, justifyContent: 'center' },
  logoSection: { alignItems: 'center', marginBottom: Spacing.xxxl },
  logoCircle: {
    width: 80, height: 80, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  logoText: { fontSize: 32, fontWeight: '800', letterSpacing: -1 },
  subtitle: { ...Typography.body, marginTop: 4 },
  card: {
    borderRadius: BorderRadius.xl, borderWidth: 1,
    padding: Spacing.xxl, marginBottom: Spacing.xl,
  },
  formTitle: { ...Typography.sectionTitle, marginBottom: Spacing.xl },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: Spacing.xl },
  line: { flex: 1, height: 1 },
  orText: { ...Typography.caption },
  googleBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    height: 50, borderRadius: BorderRadius.lg, borderWidth: 1,
  },
  googleText: { ...Typography.bodyMedium },
  forgotBtn:   { alignSelf: 'flex-end', marginTop: Spacing.sm },
  forgotText:  { ...Typography.caption },
  registerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  registerText: { ...Typography.body },
  registerLink: { ...Typography.bodyMedium },
});
