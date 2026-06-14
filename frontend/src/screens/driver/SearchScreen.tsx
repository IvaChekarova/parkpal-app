import React, { useState, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Platform, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Location from 'expo-location';
import { format } from 'date-fns';
import { mk as mkLocale } from 'date-fns/locale';
import { useTheme } from '../../providers/ThemeProvider';
import { parkingApi } from '../../services/api';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import { useTranslation } from 'react-i18next';
import { reverseGeocodeLabel } from '../../utils/geocoding';

type SearchType = 'ONE_TIME' | 'LONG_TERM';
type ParkingTypeFilter = 'ALL' | 'PUBLIC' | 'PRIVATE';
type PickerField = 'date' | 'fromDate' | 'toDate' | null;

// Each entry carries both language labels and coordinates for accurate searching
const POPULAR = [
  { en: 'Centar',      mk: 'Центар',       lat: 41.9961, lng: 21.4314 },
  { en: 'Debar Maalo', mk: 'Дебар Маало',  lat: 42.0017, lng: 21.4178 },
  { en: 'Karposh',     mk: 'Карпош',       lat: 42.0050, lng: 21.3900 },
  { en: 'Aerodrom',    mk: 'Аеродром',     lat: 41.9835, lng: 21.4690 },
  { en: 'Kisela Voda', mk: 'Кисела Вода',  lat: 41.9680, lng: 21.4510 },
];

function nextDay(offset = 1): Date {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(0, 0, 0, 0);
  return d;
}

export default function SearchScreen({ navigation, route }: any) {
  const { colors, isDark } = useTheme();
  const { t, i18n } = useTranslation();
  const dateLocale = i18n.language === 'mk' ? mkLocale : undefined;
  const initial = route.params || {};

  const [searchType, setSearchType] = useState<SearchType>(initial.searchType || 'ONE_TIME');
  const [location, setLocation] = useState<string>(initial.location?.name || '');
  const [selectedLocation, setSelectedLocation] = useState<any>(initial.location || null);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [parkingType, setParkingType] = useState<ParkingTypeFilter>(initial.parkingType || 'ALL');
  const [date, setDate] = useState<Date>(() => initial.date ? new Date(initial.date) : nextDay());
  const [fromDate, setFromDate] = useState<Date>(() => initial.fromDate ? new Date(initial.fromDate) : nextDay());
  const [toDate, setToDate] = useState<Date>(() => initial.toDate ? new Date(initial.toDate) : nextDay(8));
  const [picker, setPicker] = useState<PickerField>(null);

  const timer = useRef<any>(null);

  // ── Location input ────────────────────────────────────────────
  const handleLocationChange = (text: string) => {
    setLocation(text);
    setSelectedLocation(null);
    clearTimeout(timer.current);
    if (text.length < 2) { setSuggestions([]); return; }
    timer.current = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const { data } = await parkingApi.getSuggestions(text);
        setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
      } catch {
        setSuggestions([]);
      } finally {
        setLoadingSuggestions(false);
      }
    }, 300);
  };

  const selectSuggestion = (s: any) => {
    setSelectedLocation(s);
    setLocation(s.name);
    setSuggestions([]);
  };

  const selectPopular = (item: typeof POPULAR[0]) => {
    const label = i18n.language === 'mk' ? item.mk : item.en;
    setLocation(label);
    // Pass coordinates so the search is accurate regardless of display language
    setSelectedLocation({ name: item.en, latitude: item.lat, longitude: item.lng });
    setSuggestions([]);
  };

  // ── Current location ──────────────────────────────────────────
  const handleUseLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(t('permissionNeeded'), t('locationPermissionMessage'));
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const name = await reverseGeocodeLabel(loc.coords.latitude, loc.coords.longitude, i18n.language) || t('currentLocation');
      setLocation(name);
      setSelectedLocation({ name, latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      setSuggestions([]);
    } catch {
      Alert.alert(t('locationError'), t('couldNotGetLocation'));
    }
  };

  // ── Validation ────────────────────────────────────────────────
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const fromDay = new Date(fromDate); fromDay.setHours(0, 0, 0, 0);
  const toDay = new Date(toDate); toDay.setHours(0, 0, 0, 0);
  const days = Math.round((toDay.getTime() - fromDay.getTime()) / 86400000);

  const isValid = (() => {
    if (!location.trim()) return false;
    if (searchType === 'ONE_TIME') {
      const d = new Date(date); d.setHours(0, 0, 0, 0);
      return d >= today;
    }
    return fromDay >= today && toDay > fromDay && days >= 1 && days <= 30;
  })();

  // ── Search ────────────────────────────────────────────────────
  const handleSearch = () => {
    if (!isValid) return;
    const loc = selectedLocation || { name: location.trim() };
    const params: any = { location: loc, parkingType, searchType };
    if (searchType === 'ONE_TIME') {
      params.date = date.toISOString();
    } else {
      params.fromDate = fromDate.toISOString();
      params.toDate = toDate.toISOString();
    }
    navigation.replace('SearchResults', params);
  };

  // ── Picker helpers ────────────────────────────────────────────
  const pickerValue = (): Date => {
    if (picker === 'fromDate') return fromDate;
    if (picker === 'toDate') return toDate;
    return date;
  };

  const pickerMinDate = (): Date => {
    if (picker === 'toDate') { const m = new Date(fromDate); m.setDate(m.getDate() + 1); return m; }
    return new Date();
  };

  const onPickerChange = (_: any, selected?: Date) => {
    if (!selected) { setPicker(null); return; }
    if (picker === 'date') setDate(selected);
    else if (picker === 'fromDate') setFromDate(selected);
    else if (picker === 'toDate') setToDate(selected);
    if (Platform.OS === 'android') setPicker(null);
  };

  // ── Field row ─────────────────────────────────────────────────
  const FieldRow = ({ label, value, onPress }: any) => (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={[styles.fieldRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <Ionicons name="calendar-outline" size={18} color={Colors.primary} />
      <View style={styles.fieldContent}>
        <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>{label}</Text>
        <Text style={[styles.fieldValue, { color: colors.text }]}>{value}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>{t('findParking')}</Text>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.closeBtn, { backgroundColor: colors.surface }]}
        >
          <Ionicons name="close" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      {/* Type toggle */}
      <View style={[styles.toggle, { backgroundColor: colors.surfaceAlt }]}>
        {(['ONE_TIME', 'LONG_TERM'] as const).map(type => (
          <TouchableOpacity
            key={type}
            onPress={() => setSearchType(type)}
            style={[styles.toggleBtn, searchType === type && { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.toggleText, { color: searchType === type ? Colors.primary : colors.textMuted }]}>
              {type === 'ONE_TIME' ? t('oneTime') : t('longTerm')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* WHERE */}
        <View style={styles.group}>
          <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>{t('where').toUpperCase()}</Text>

          <View style={[styles.locationInput, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="location-outline" size={18} color={Colors.primary} />
            <TextInput
              style={[styles.locationText, { color: colors.text }]}
              placeholder={t('cityAreaOrName')}
              placeholderTextColor={colors.textMuted}
              value={location}
              onChangeText={handleLocationChange}
              autoCapitalize="words"
            />
            {loadingSuggestions && <ActivityIndicator size="small" color={Colors.primary} />}
            {location.length > 0 && !loadingSuggestions && (
              <TouchableOpacity onPress={() => { setLocation(''); setSuggestions([]); setSelectedLocation(null); }}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {/* Use current location */}
          <TouchableOpacity onPress={handleUseLocation} style={styles.useLocBtn} activeOpacity={0.7}>
            <Ionicons name="navigate" size={14} color={Colors.primary} />
            <Text style={[styles.useLocText, { color: Colors.primary }]}>{t('useCurrentLocation')}</Text>
          </TouchableOpacity>

          {/* Fixed suggestions/popular container */}
          <View style={[styles.suggestionsBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {location.length < 2 || selectedLocation !== null ? (
              /* Popular areas */
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={[styles.boxHeader, { borderBottomColor: colors.border }]}>
                  <Ionicons name="flame-outline" size={12} color={colors.textMuted} />
                  <Text style={[styles.boxHeaderText, { color: colors.textMuted }]}>{t('popularAreas')}</Text>
                </View>
                {POPULAR.map((item, i) => (
                  <TouchableOpacity
                    key={item.en}
                    onPress={() => selectPopular(item)}
                    style={[styles.suggestionRow, i < POPULAR.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
                  >
                    <Ionicons name="location" size={14} color={Colors.primary} />
                    <Text style={[styles.suggestionName, { color: colors.text }]}>
                      {i18n.language === 'mk' ? item.mk : item.en}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : loadingSuggestions ? (
              <View style={styles.boxCenter}>
                <ActivityIndicator color={Colors.primary} />
              </View>
            ) : suggestions.length === 0 ? (
              <View style={styles.boxCenter}>
                <Text style={[styles.noResults, { color: colors.textMuted }]}>{t('noResultsFor', { query: location })}</Text>
              </View>
            ) : (
              /* Parking suggestions */
              <ScrollView showsVerticalScrollIndicator={false} nestedScrollEnabled>
                {suggestions.map((s, i) => (
                  <TouchableOpacity
                    key={s.id || i}
                    onPress={() => selectSuggestion(s)}
                    style={[styles.suggestionRow, i < suggestions.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
                  >
                    <Ionicons name="business" size={14} color={Colors.primary} />
                    <View style={styles.suggestionInfo}>
                      <Text style={[styles.suggestionName, { color: colors.text }]}>{s.name}</Text>
                      <Text style={[styles.suggestionSub, { color: colors.textMuted }]}>{s.address}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        </View>

        {/* WHEN */}
        <View style={styles.group}>
          <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>{t('when').toUpperCase()}</Text>

          {searchType === 'ONE_TIME' ? (
            <FieldRow
              label={t('date')}
              value={format(date, 'EEE, MMM d, yyyy', { locale: dateLocale })}
              onPress={() => setPicker('date')}
            />
          ) : (
            <>
              <FieldRow
                label={t('fromDate')}
                value={format(fromDate, 'EEE, MMM d, yyyy', { locale: dateLocale })}
                onPress={() => setPicker('fromDate')}
              />
              <FieldRow
                label={t('toDate')}
                value={format(toDate, 'EEE, MMM d, yyyy', { locale: dateLocale })}
                onPress={() => setPicker('toDate')}
              />
              {days > 0 && (
                <Text style={[styles.daysHint, { color: days > 30 ? Colors.error : colors.textMuted }]}>
                  {days > 30 ? t('maxDaysWarning', { count: days }) : t('daysSelectedHint', { count: days })}
                </Text>
              )}
            </>
          )}
        </View>

        {/* PARKING TYPE — hidden for LONG_TERM (always private) */}
        {searchType === 'ONE_TIME' && (
          <View style={styles.group}>
            <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>{t('parkingType').toUpperCase()}</Text>
            <View style={styles.typeRow}>
              {(['ALL', 'PUBLIC', 'PRIVATE'] as const).map(ptype => (
                <TouchableOpacity
                  key={ptype}
                  onPress={() => setParkingType(ptype)}
                  style={[
                    styles.typeChip,
                    {
                      borderColor: parkingType === ptype ? Colors.primary : colors.border,
                      backgroundColor: parkingType === ptype ? Colors.primary + '15' : colors.surface,
                    },
                  ]}
                >
                  <Text style={[styles.typeChipText, { color: parkingType === ptype ? Colors.primary : colors.textSecondary }]}>
                    {ptype === 'ALL' ? t('all') : ptype === 'PUBLIC' ? t('public') : t('private')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
        <TouchableOpacity
          onPress={handleSearch}
          disabled={!isValid}
          activeOpacity={0.85}
          style={[styles.searchBtn, { backgroundColor: isValid ? Colors.primary : colors.surfaceAlt }]}
        >
          <Ionicons name="search" size={18} color={isValid ? '#FFF' : colors.textMuted} />
          <Text style={[styles.searchBtnText, { color: isValid ? '#FFF' : colors.textMuted }]}>
            {searchType === 'LONG_TERM' ? t('searchLongTermParking') : t('searchParkingBtn')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Picker panel */}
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
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            minimumDate={pickerMinDate()}
            onChange={onPickerChange}
            textColor={isDark ? '#FFFFFF' : '#000000'}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.lg, borderBottomWidth: 1,
  },
  title: { ...Typography.screenTitle },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  toggle: { flexDirection: 'row', margin: Spacing.xl, borderRadius: BorderRadius.lg, padding: 4 },
  toggleBtn: { flex: 1, paddingVertical: 10, borderRadius: BorderRadius.md, alignItems: 'center' },
  toggleText: { ...Typography.bodyMedium },
  scroll: { flex: 1, paddingHorizontal: Spacing.xl },
  group: { marginBottom: Spacing.xl },
  groupLabel: { ...Typography.caption, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: Spacing.sm },
  locationInput: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    height: 54, paddingHorizontal: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm,
  },
  locationText: { flex: 1, ...Typography.body, height: 52, lineHeight: 20, paddingVertical: 0, textAlignVertical: 'center', includeFontPadding: false },
  useLocBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: Spacing.sm, marginBottom: Spacing.sm },
  useLocText: { ...Typography.bodyMedium },
  suggestionsBox: {
    height: 192, borderRadius: BorderRadius.lg, borderWidth: 1, overflow: 'hidden',
  },
  boxHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md, borderBottomWidth: StyleSheet.hairlineWidth,
  },
  boxHeaderText: { ...Typography.caption },
  suggestionRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    paddingHorizontal: Spacing.lg, paddingVertical: 14,
  },
  suggestionInfo: { flex: 1 },
  suggestionName: { ...Typography.bodyMedium },
  suggestionSub: { ...Typography.caption, marginTop: 1 },
  boxCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  noResults: { ...Typography.body },
  fieldRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm,
  },
  fieldContent: { flex: 1 },
  fieldLabel: { ...Typography.caption, marginBottom: 2 },
  fieldValue: { ...Typography.bodyMedium },
  daysHint: { ...Typography.caption, marginTop: -2, paddingHorizontal: 2 },
  typeRow: { flexDirection: 'row', gap: Spacing.sm },
  typeChip: { flex: 1, paddingVertical: 10, borderRadius: BorderRadius.lg, borderWidth: 1, alignItems: 'center' },
  typeChipText: { ...Typography.bodyMedium },
  footer: { paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderTopWidth: 1 },
  searchBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, padding: 16, borderRadius: BorderRadius.lg,
  },
  searchBtnText: { ...Typography.bodyMedium },
  pickerPanel: { borderTopWidth: 1, alignItems: 'center' },
  doneBar: {
    flexDirection: 'row', justifyContent: 'flex-end', width: '100%',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.sm, borderBottomWidth: 1,
  },
  doneText: { ...Typography.bodyMedium },
});
