import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert,
  KeyboardAvoidingView, Platform, Image, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../../providers/ThemeProvider';
import { ownerApi } from '../../services/api';
import { useTranslation } from 'react-i18next';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import Toast from 'react-native-toast-message';

const MIN_IMAGES = 3;
const MAX_IMAGES = 8;
const SKOPJE = { latitude: 41.9981, longitude: 21.4254 };

function timeToDate(hhmm: string): Date {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  const d = new Date();
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

function dateToTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const DARK_MAP = [
  { elementType: 'geometry', stylers: [{ color: '#0A0E1A' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1A2235' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0D1B2A' }] },
];

export default function AddEditParkingScreen({ route, navigation }: any) {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();
  const editing = route.params?.parking;
  const mapRef = useRef<MapView>(null);

  const [form, setForm] = useState({
    name:         editing?.name         || '',
    description:  editing?.description  || '',
    address:      editing?.address      || '',
    city:         editing?.city         || 'Skopje',
    pricePerHour: editing?.pricePerHour?.toString() || '',
    totalSpots:   editing?.totalSpots?.toString()   || '',
    opensAt:      editing?.opensAt      || '08:00',
    closesAt:     editing?.closesAt     || '22:00',
  });

  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(
    editing ? { latitude: editing.latitude, longitude: editing.longitude } : null
  );

  const [images, setImages] = useState<string[]>(
    editing?.images?.map((i: any) => i.imageUrl) || []
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [geocoding, setGeocoding] = useState(false);
  const [geocodeError, setGeocodeError] = useState('');
  const [picker, setPicker] = useState<'opens' | 'closes' | null>(null);
  const [loading, setLoading] = useState(false);
  const [existingParkings, setExistingParkings] = useState<any[]>([]);

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }));

  // Load existing listings for frontend duplicate check
  useEffect(() => {
    if (!editing) {
      ownerApi.getParkings()
        .then(({ data }) => setExistingParkings(Array.isArray(data) ? data : []))
        .catch(() => {});
    }
  }, []);

  // ── Geocoding ──────────────────────────────────────────────────
  const handleGeocode = async () => {
    if (!form.address.trim()) { setGeocodeError('Enter an address first.'); return; }
    setGeocoding(true);
    setGeocodeError('');
    try {
      const results = await Location.geocodeAsync(
        `${form.address.trim()}, ${form.city.trim() || 'Skopje'}, North Macedonia`
      );
      if (results.length > 0) {
        const { latitude, longitude } = results[0];
        setCoords({ latitude, longitude });
        mapRef.current?.animateToRegion(
          { latitude, longitude, latitudeDelta: 0.005, longitudeDelta: 0.005 }, 600
        );
      } else {
        setGeocodeError(t('addressNotFound'));
        if (!coords) setCoords(SKOPJE);
      }
    } catch {
      setGeocodeError(t('geocodingFailed'));
      if (!coords) setCoords(SKOPJE);
    } finally {
      setGeocoding(false);
    }
  };

  // ── Image picker ───────────────────────────────────────────────
  const pickImage = async () => {
    if (images.length >= MAX_IMAGES) {
      Alert.alert('', t('photoLimitReached', { count: MAX_IMAGES }));
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('', t('photoPermissionNeeded'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, aspect: [16, 9], quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setImages(prev => [...prev, result.assets[0].uri]);
    }
  };

  // ── Validation ─────────────────────────────────────────────────
  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.name.trim())    e.name    = t('parkingNameRequired');
    if (!form.address.trim()) e.address = t('ownerAddressRequired');
    if (!form.city.trim())    e.city    = t('ownerCityRequired');
    if (!form.pricePerHour || isNaN(Number(form.pricePerHour)) || Number(form.pricePerHour) <= 0)
      e.pricePerHour = t('validPriceRequired');
    if (!form.totalSpots || isNaN(Number(form.totalSpots)) || Number(form.totalSpots) < 1)
      e.totalSpots = t('validSpotsRequired');
    if (form.opensAt >= form.closesAt)
      e.hours = t('closingAfterOpening');
    if (!coords)
      e.location = t('setLocationOnMap');
    if (images.length < MIN_IMAGES)
      e.images = t('minImagesRequired', { count: MIN_IMAGES });

    // Frontend duplicate check (against already-loaded listings)
    if (!editing && form.address.trim() && form.city.trim()) {
      const normAddr = form.address.toLowerCase().trim().replace(/\s+/g, ' ');
      const normCity = form.city.toLowerCase().trim();
      const dup = existingParkings.find(p =>
        p.address?.toLowerCase().trim().replace(/\s+/g, ' ') === normAddr &&
        p.city?.toLowerCase().trim() === normCity
      );
      if (dup) e.address = t('yourDuplicateAddress');
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // ── Submit ─────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const payload = {
        name:        form.name.trim(),
        description: form.description.trim(),
        address:     form.address.trim(),
        city:        form.city.trim(),
        latitude:    coords!.latitude,
        longitude:   coords!.longitude,
        pricePerHour: parseFloat(form.pricePerHour),
        totalSpots:   parseInt(form.totalSpots),
        opensAt:     form.opensAt,
        closesAt:    form.closesAt,
        parkingType: 'PRIVATE',
        amenities:   [],
        images,
      };
      if (editing) {
        await ownerApi.updateParking(editing.id, payload);
        Toast.show({ type: 'success', text1: t('listingUpdated') });
      } else {
        await ownerApi.createParking(payload);
        Toast.show({ type: 'success', text1: t('listingSubmittedTitle'), text2: t('pendingAdminReview') });
      }
      navigation.goBack();
    } catch (err: any) {
      const message = err.message === 'Your account is suspended. Please contact support.'
        ? t('accountSuspendedMessage')
        : err.message;
      Toast.show({ type: 'error', text1: t('error'), text2: message });
    } finally {
      setLoading(false);
    }
  };

  // ── Time picker handler ────────────────────────────────────────
  const onPickerChange = (_: any, selected?: Date) => {
    if (Platform.OS === 'android') setPicker(null);
    if (!selected) return;
    if (picker === 'opens')  set('opensAt',  dateToTime(selected));
    if (picker === 'closes') set('closesAt', dateToTime(selected));
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{editing ? t('editParkingTitle') : t('addParkingTitle')}</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >

          {/* ── Basic Info ─────────────────────────────────────── */}
          <SectionLabel text={t('basicInfoSection').toUpperCase()} colors={colors} first />
          <Input
            label={t('parkingNameLabel')}
            value={form.name}
            onChangeText={v => set('name', v)}
            error={errors.name}
            placeholder={t('parkingNamePlaceholder')}
            containerStyle={styles.inputSpacing}
          />
          <Input
            label={t('descriptionOptional')}
            value={form.description}
            onChangeText={v => set('description', v)}
            placeholder={t('descriptionPlaceholder')}
            multiline
            numberOfLines={3}
            containerStyle={styles.inputSpacing}
          />

          {/* ── Location ───────────────────────────────────────── */}
          <SectionLabel text={t('locationSection').toUpperCase()} colors={colors} />
          <Input
            label={t('addressLabel')}
            value={form.address}
            onChangeText={v => set('address', v)}
            error={errors.address}
            placeholder={t('addressPlaceholder')}
            containerStyle={styles.inputSpacing}
          />
          {/* Place names stay untranslated. */}
          <Input
            label={t('cityLabel')}
            value={form.city}
            onChangeText={v => set('city', v)}
            error={errors.city}
            placeholder="Skopje"
            containerStyle={styles.inputSpacing}
          />

          <TouchableOpacity
            onPress={handleGeocode}
            disabled={geocoding}
            style={[styles.geocodeBtn, { backgroundColor: Colors.primary + '15', borderColor: Colors.primary + '40' }]}
          >
            {geocoding
              ? <ActivityIndicator size="small" color={Colors.primary} />
              : <Ionicons name="location-outline" size={16} color={Colors.primary} />
            }
            <Text style={[styles.geocodeBtnText, { color: Colors.primary }]}>
              {geocoding ? t('findingLocationBtn') : t('findOnMap')}
            </Text>
          </TouchableOpacity>

          {geocodeError ? <Text style={styles.errText}>{geocodeError}</Text> : null}
          {errors.location ? <Text style={styles.errText}>{errors.location}</Text> : null}

          {coords && (
            <View style={[styles.mapWrap, { marginTop: Spacing.sm }]}>
              <MapView
                ref={mapRef}
                style={styles.map}
                provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
                initialRegion={{ ...coords, latitudeDelta: 0.005, longitudeDelta: 0.005 }}
                customMapStyle={isDark ? DARK_MAP : []}
              >
                <Marker
                  coordinate={coords}
                  draggable
                  onDragEnd={e => setCoords(e.nativeEvent.coordinate)}
                  pinColor={Colors.primary}
                />
              </MapView>
              <View style={styles.mapHint}>
                <Text style={styles.mapHintText}>{t('dragPinHint')}</Text>
              </View>
            </View>
          )}

          {/* ── Pricing & Capacity ─────────────────────────────── */}
          <SectionLabel text={t('pricingSection').toUpperCase()} colors={colors} />
          <View style={styles.row}>
            <View style={styles.half}>
              <Input
                label={t('pricePerHourLabel')}
                value={form.pricePerHour}
                onChangeText={v => set('pricePerHour', v)}
                error={errors.pricePerHour}
                placeholder="0.00"
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.half}>
              <Input
                label={t('totalSpotsLabel')}
                value={form.totalSpots}
                onChangeText={v => set('totalSpots', v)}
                error={errors.totalSpots}
                placeholder={t('totalSpotsPlaceholder')}
                keyboardType="number-pad"
              />
            </View>
          </View>

          {/* ── Working Hours ──────────────────────────────────── */}
          <SectionLabel text={t('workingHoursSection').toUpperCase()} colors={colors} />
          {errors.hours && <Text style={[styles.errText, { marginTop: -Spacing.sm }]}>{errors.hours}</Text>}
          <View style={[styles.row, { marginTop: Spacing.sm }]}>
            <View style={styles.half}>
              <Text style={[styles.timeLabel, { color: colors.textSecondary }]}>{t('opensAt')}</Text>
              <TouchableOpacity
                onPress={() => setPicker('opens')}
                style={[styles.timeBtn, { backgroundColor: colors.surface, borderColor: picker === 'opens' ? Colors.primary : colors.border }]}
              >
                <Ionicons name="time-outline" size={16} color={Colors.primary} />
                <Text style={[styles.timeValue, { color: colors.text }]}>{form.opensAt}</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.half}>
              <Text style={[styles.timeLabel, { color: colors.textSecondary }]}>{t('closesAt')}</Text>
              <TouchableOpacity
                onPress={() => setPicker('closes')}
                style={[styles.timeBtn, { backgroundColor: colors.surface, borderColor: picker === 'closes' ? Colors.primary : colors.border }]}
              >
                <Ionicons name="time-outline" size={16} color={Colors.primary} />
                <Text style={[styles.timeValue, { color: colors.text }]}>{form.closesAt}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Photos ─────────────────────────────────────────── */}
          <SectionLabel text={`${t('photosSection').toUpperCase()}  ${images.length}/${MAX_IMAGES}`} colors={colors} />

          <View style={[styles.imageHintBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Ionicons name="information-circle-outline" size={15} color={colors.textMuted} />
            <Text style={[styles.imageHintText, { color: colors.textSecondary }]}>
              {t('imageUploadHint')}
            </Text>
          </View>

          {errors.images && <Text style={styles.errText}>{errors.images}</Text>}

          <View style={styles.imageGrid}>
            {images.map((uri, idx) => (
              <View key={idx} style={styles.thumbWrap}>
                <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
                {idx === 0 && (
                  <View style={styles.coverBadge}>
                    <Text style={styles.coverText}>{t('coverLabel')}</Text>
                  </View>
                )}
                <TouchableOpacity
                  onPress={() => setImages(prev => prev.filter((_, i) => i !== idx))}
                  style={styles.removeBtn}
                  hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                >
                  <Ionicons name="close-circle" size={20} color={Colors.error} />
                </TouchableOpacity>
              </View>
            ))}

            {images.length < MAX_IMAGES && (
              <TouchableOpacity
                onPress={pickImage}
                style={[styles.addImageBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <Ionicons name="camera-outline" size={24} color={colors.textMuted} />
                <Text style={[styles.addImageText, { color: colors.textMuted }]}>{t('addPhotoLabel')}</Text>
              </TouchableOpacity>
            )}
          </View>

          <Text style={[styles.imageReqText, { color: colors.textMuted }]}>
            {t('minPhotosReq', { count: MIN_IMAGES })}
          </Text>

          {/* ── Notice ─────────────────────────────────────────── */}
          {!editing && (
            <View style={[styles.notice, { backgroundColor: Colors.primary + '10', borderColor: Colors.primary + '30' }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color={Colors.primary} />
              <Text style={[styles.noticeText, { color: colors.text }]}>
                {t('listingReviewNotice')}
              </Text>
            </View>
          )}

          <View style={{ marginTop: Spacing.xl }}>
            <Button
              title={editing ? t('saveChanges') : t('submitForReview')}
              onPress={handleSave}
              loading={loading}
            />
          </View>
          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ── Time picker panel (iOS) ─────────────────────────────── */}
      {picker !== null && (
        <View style={[styles.pickerPanel, {
          backgroundColor: isDark ? Colors.dark.surfaceAlt : '#FFFFFF',
          borderTopColor: colors.border,
        }]}>
          {Platform.OS === 'ios' && (
            <TouchableOpacity
              onPress={() => setPicker(null)}
              style={[styles.doneBar, { borderBottomColor: colors.border }]}
            >
              <Text style={[styles.doneText, { color: Colors.primary }]}>{t('done')}</Text>
            </TouchableOpacity>
          )}
          <DateTimePicker
            value={timeToDate(picker === 'opens' ? form.opensAt : form.closesAt)}
            mode="time"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={onPickerChange}
            textColor={isDark ? '#FFFFFF' : '#000000'}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

function SectionLabel({ text, colors, first }: { text: string; colors: any; first?: boolean }) {
  return (
    <Text style={[styles.sectionLabel, { color: colors.textSecondary }, first && { marginTop: 0 }]}>
      {text}
    </Text>
  );
}

const THUMB = 96;

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderBottomWidth: 1,
  },
  title: { ...Typography.sectionTitle },
  scroll: { padding: Spacing.xl, paddingBottom: 40 },

  sectionLabel: {
    ...Typography.caption, letterSpacing: 0.8, textTransform: 'uppercase',
    marginTop: Spacing.xxl, marginBottom: Spacing.md, color: '#94A3B8',
  },
  inputSpacing: { marginBottom: Spacing.md },
  row: { flexDirection: 'row', gap: Spacing.md },
  half: { flex: 1 },

  // Geocoding
  geocodeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    paddingVertical: 12, paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm,
  },
  geocodeBtnText: { ...Typography.bodyMedium },
  errText: { ...Typography.caption, color: Colors.error, marginBottom: Spacing.sm },

  // Map
  mapWrap: { borderRadius: BorderRadius.xl, overflow: 'hidden', marginBottom: Spacing.md, position: 'relative' },
  map: { height: 220 },
  mapHint: {
    position: 'absolute', bottom: 8, left: 8, right: 8,
    backgroundColor: 'rgba(0,0,0,0.52)', paddingVertical: 4, paddingHorizontal: 10, borderRadius: BorderRadius.lg,
  },
  mapHintText: { color: '#FFF', fontSize: 11, textAlign: 'center' },

  // Time pickers
  timeLabel: { ...Typography.captionMedium, marginBottom: 6 },
  timeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    height: 52, paddingHorizontal: 14, borderRadius: BorderRadius.md, borderWidth: 1.5,
  },
  timeValue: { ...Typography.body },

  // Images
  imageHintBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm,
    padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.md,
  },
  imageHintText: { ...Typography.caption, flex: 1, lineHeight: 18 },
  imageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  thumbWrap: { width: THUMB, height: THUMB, position: 'relative' },
  thumb: { width: THUMB, height: THUMB, borderRadius: BorderRadius.lg },
  coverBadge: {
    position: 'absolute', bottom: 4, left: 4,
    backgroundColor: Colors.primary, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4,
  },
  coverText: { color: '#FFF', fontSize: 9, fontWeight: '700' },
  removeBtn: { position: 'absolute', top: -6, right: -6 },
  addImageBtn: {
    width: THUMB, height: THUMB, borderRadius: BorderRadius.lg,
    borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  addImageText: { fontSize: 11 },
  imageReqText: { ...Typography.caption, marginTop: Spacing.sm, marginBottom: Spacing.sm },

  // Notice
  notice: {
    flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm,
    padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginTop: Spacing.xl,
  },
  noticeText: { ...Typography.caption, flex: 1, lineHeight: 18 },

  // iOS picker panel
  pickerPanel: { borderTopWidth: 1, alignItems: 'center' },
  doneBar: {
    flexDirection: 'row', justifyContent: 'flex-end', width: '100%',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.sm, borderBottomWidth: 1,
  },
  doneText: { ...Typography.bodyMedium },
});
