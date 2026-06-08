import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, Alert, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../../providers/ThemeProvider';
import { useAuth } from '../../providers/AuthProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { changeLanguage } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme/colors';

type ModalType = 'currency' | 'language' | 'theme' | 'support' | 'privacy' | null;

const CURRENCIES = ['EUR', 'MKD', 'USD'] as const;
const LANGUAGES = [
  { code: 'en', label: 'English', abbr: 'EN' },
  { code: 'mk', label: 'Македонски', abbr: 'MK' },
];

export default function ProfileScreen({ navigation }: any) {
  const { colors, theme, setTheme, isDark } = useTheme();
  const { t } = useTranslation();
  const { user, logout, updateUser } = useAuth();
  const { currency, setCurrency, formatPrice } = useCurrency();
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') { Alert.alert(t('permissionNeeded'), t('photoAccessPermission')); return; }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, aspect: [1, 1], quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setUploadingImage(true);
      try {
        const imageUrl = result.assets[0].uri;
        await api.post('/users/me/profile-image', { imageUrl });
        updateUser({ profileImageUrl: imageUrl });
      } catch (e) {
        Alert.alert(t('error'), t('failedToUpdateProfileImage'));
      } finally {
        setUploadingImage(false);
      }
    }
  };

  const handleLogout = () => {
    Alert.alert(t('logoutTitle'), t('logoutMessage'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('logout'), style: 'destructive', onPress: logout },
    ]);
  };

  const settingsRows = [
    { icon: 'notifications-outline', label: t('notifications'), value: t('notificationsOn'), onPress: () => {} },
    { icon: 'cash-outline', label: t('currency'), value: currency, onPress: () => setActiveModal('currency') },
    { icon: 'language-outline', label: t('language'), value: t('currentLanguageName'), onPress: () => setActiveModal('language') },
    { icon: 'moon-outline', label: t('theme'), value: isDark ? t('dark') : t('light'), onPress: () => setActiveModal('theme') },
    { icon: 'shield-outline', label: t('privacy'), onPress: () => setActiveModal('privacy') },
    { icon: 'help-circle-outline', label: t('support'), onPress: () => setActiveModal('support') },
    { icon: 'card-outline', label: t('paymentMethods'), onPress: () => navigation.navigate('PaymentMethods') },
  ];

  const initials = user?.fullName?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'PP';

  const renderModal = () => (
    <Modal visible={!!activeModal} transparent animationType="slide">
      <TouchableOpacity style={styles.overlay} onPress={() => setActiveModal(null)} activeOpacity={1}>
        <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          {activeModal === 'currency' && (
            <>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('selectCurrency')}</Text>
              {CURRENCIES.map(c => (
                <TouchableOpacity
                  key={c}
                  onPress={() => { setCurrency(c); setActiveModal(null); }}
                  style={[styles.optionRow, { borderBottomColor: colors.border }]}
                >
                  <Text style={[styles.optionText, { color: colors.text }]}>{c}</Text>
                  {currency === c && <Ionicons name="checkmark" size={20} color={Colors.primary} />}
                </TouchableOpacity>
              ))}
            </>
          )}

          {activeModal === 'language' && (
            <>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('selectLanguage')}</Text>
              {LANGUAGES.map(l => (
                <TouchableOpacity
                  key={l.code}
                  onPress={() => { changeLanguage(l.code as any); setActiveModal(null); }}
                  style={[styles.optionRow, { borderBottomColor: colors.border }]}
                >
                  <View style={[styles.langBadge, { backgroundColor: colors.surfaceAlt }]}>
                    <Text style={[styles.langAbbr, { color: colors.text }]}>{l.abbr}</Text>
                  </View>
                  <Text style={[styles.optionText, { color: colors.text }]}>{l.label}</Text>
                </TouchableOpacity>
              ))}
            </>
          )}

          {activeModal === 'theme' && (
            <>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('selectTheme')}</Text>
              {(['dark', 'light'] as const).map(themeOption => (
                <TouchableOpacity
                  key={themeOption}
                  onPress={() => { setTheme(themeOption); setActiveModal(null); }}
                  style={[styles.optionRow, { borderBottomColor: colors.border }]}
                >
                  <View style={styles.optionLeft}>
                    <Ionicons name={themeOption === 'dark' ? 'moon-outline' : 'sunny-outline'} size={18} color={colors.text} />
                    <Text style={[styles.optionText, { color: colors.text }]}>{themeOption === 'dark' ? t('dark') : t('light')}</Text>
                  </View>
                  {theme === themeOption && <Ionicons name="checkmark" size={20} color={Colors.primary} />}
                </TouchableOpacity>
              ))}
            </>
          )}

          {activeModal === 'support' && (
            <>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('support')}</Text>
              <View style={[styles.supportEmail, { backgroundColor: colors.surfaceAlt }]}>
                <Ionicons name="mail-outline" size={16} color={Colors.primary} />
                <Text style={[styles.supportEmailText, { color: colors.text }]}>support@parkpal.app</Text>
              </View>
              <Text style={[styles.modalBody, { color: colors.textSecondary }]}>{t('helpText')}</Text>
            </>
          )}

          {activeModal === 'privacy' && (
            <>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('privacy')}</Text>
              <Text style={[styles.modalBody, { color: colors.textSecondary }]}>{t('privacyText')}</Text>
            </>
          )}

          <TouchableOpacity onPress={() => setActiveModal(null)} style={[styles.closeBtn, { borderColor: colors.border }]}>
            <Text style={[styles.closeBtnText, { color: colors.text }]}>{t('close')}</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('profile')}</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Avatar section */}
        <View style={styles.avatarSection}>
          <TouchableOpacity onPress={handlePickImage} style={styles.avatarWrapper}>
            {user?.profileImageUrl ? (
              <Image source={{ uri: user.profileImageUrl }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatarFallback, { backgroundColor: Colors.primary }]}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
            )}
            <View style={[styles.avatarEdit, { backgroundColor: Colors.primary }]}>
              <Ionicons name="camera" size={14} color="#FFF" />
            </View>
          </TouchableOpacity>

          <Text style={[styles.userName, { color: colors.text }]}>{user?.fullName}</Text>
          <Text style={[styles.userEmail, { color: colors.textSecondary }]}>{user?.email}</Text>
          <View style={[styles.roleBadge, { backgroundColor: Colors.infoLight }]}>
            <Ionicons
              name={user?.role === 'DRIVER' ? 'car-outline' : user?.role === 'OWNER' ? 'business-outline' : 'settings-outline'}
              size={13}
              color={Colors.primary}
            />
            <Text style={[styles.roleText, { color: Colors.primary }]}>
              {user?.role === 'DRIVER' ? t('driverBadge') : user?.role === 'OWNER' ? t('ownerBadge') : t('adminBadge')}
            </Text>
          </View>
        </View>

        {/* Settings */}
        <View style={[styles.settingsCard, { backgroundColor: colors.surface, borderColor: colors.border }, isDark ? Shadows.dark.card : Shadows.light.card]}>
          {settingsRows.map((row, idx) => (
            <TouchableOpacity
              key={row.label}
              onPress={row.onPress}
              style={[styles.settingRow, idx < settingsRows.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}
            >
              <View style={styles.settingLeft}>
                <View style={[styles.settingIcon, { backgroundColor: colors.surfaceAlt }]}>
                  <Ionicons name={row.icon as any} size={18} color={Colors.primary} />
                </View>
                <Text style={[styles.settingLabel, { color: colors.text }]}>{row.label}</Text>
              </View>
              <View style={styles.settingRight}>
                {row.value && <Text style={[styles.settingValue, { color: colors.textMuted }]}>{row.value}</Text>}
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </View>
            </TouchableOpacity>
          ))}
        </View>


        {/* Admin shortcut */}
        {user?.role === 'ADMIN' && (
          <TouchableOpacity
            onPress={() => navigation.navigate('AdminDashboard')}
            style={[styles.ownerCard, { backgroundColor: Colors.warning + '15', borderColor: Colors.warning + '30', marginTop: Spacing.sm }]}
          >
            <Ionicons name="settings-outline" size={22} color={Colors.warning} />
            <Text style={[styles.ownerText, { color: Colors.warning }]}>{t('adminDashboardLink')}</Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.warning} />
          </TouchableOpacity>
        )}

        {/* Logout */}
        <TouchableOpacity
          onPress={handleLogout}
          style={[styles.logoutBtn, { borderColor: Colors.error + '40' }]}
        >
          <Ionicons name="log-out-outline" size={20} color={Colors.error} />
          <Text style={[styles.logoutText, { color: Colors.error }]}>{t('logout')}</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {renderModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderBottomWidth: 1 },
  headerTitle: { ...Typography.screenTitle },
  avatarSection: { alignItems: 'center', paddingVertical: Spacing.xxxl },
  avatarWrapper: { position: 'relative', marginBottom: Spacing.lg },
  avatar: { width: 90, height: 90, borderRadius: 45 },
  avatarFallback: { width: 90, height: 90, borderRadius: 45, alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { color: '#FFF', fontSize: 32, fontWeight: '700' },
  avatarEdit: { position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  userName: { ...Typography.sectionTitle },
  userEmail: { ...Typography.body, marginTop: 2 },
  roleBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 6, borderRadius: BorderRadius.full, marginTop: Spacing.sm },
  roleText: { ...Typography.captionMedium },
  settingsCard: { marginHorizontal: Spacing.xl, borderRadius: BorderRadius.xl, borderWidth: 1, overflow: 'hidden', marginBottom: Spacing.xl },
  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.lg },
  settingLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  settingIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  settingLabel: { ...Typography.body },
  settingRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  settingValue: { ...Typography.caption },
  ownerCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginHorizontal: Spacing.xl, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  ownerText: { flex: 1, ...Typography.bodyMedium },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginHorizontal: Spacing.xl, marginTop: Spacing.xl, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  logoutText: { ...Typography.bodyMedium },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: { borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl, padding: Spacing.xl, paddingBottom: 40, gap: Spacing.sm },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: Spacing.lg },
  modalTitle: { ...Typography.sectionTitle, marginBottom: Spacing.sm },
  modalBody: { ...Typography.body, lineHeight: 24 },
  supportEmail: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.lg, marginBottom: Spacing.md },
  supportEmailText: { ...Typography.bodyMedium },
  optionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: Spacing.lg, borderBottomWidth: 1 },
  optionLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  optionText: { ...Typography.body, flex: 1 },
  langBadge: { width: 36, height: 28, borderRadius: 6, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  langAbbr: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  closeBtn: { alignItems: 'center', paddingVertical: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginTop: Spacing.md },
  closeBtnText: { ...Typography.bodyMedium },
});
