import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  Dimensions, ActivityIndicator, Animated, PanResponder, Platform,
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '../../providers/ThemeProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { parkingApi } from '../../services/api';
import { ParkingCard } from '../../components/parking/ParkingCard';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme/colors';
import { useTranslation } from 'react-i18next';
import { darkMapStyle } from '../../theme/mapStyle';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_MIN = 120;
const SHEET_MID = SCREEN_HEIGHT * 0.45;
const SHEET_MAX = SCREEN_HEIGHT * 0.85;

export default function SearchResultsScreen({ route, navigation }: any) {
  const { colors, isDark } = useTheme();
  const { formatPrice } = useCurrency();
  const { t } = useTranslation();
  const params = route.params || {};

  const [parkings, setParkings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const mapRef = useRef<MapView>(null);

  const sheetY = useRef(new Animated.Value(SCREEN_HEIGHT - SHEET_MID)).current;
  const lastY = useRef(SCREEN_HEIGHT - SHEET_MID);

  // Use search location coords if available, otherwise default to Skopje centre.
  const initialRegion = {
    latitude:  params.location?.latitude  ?? 41.9981,
    longitude: params.location?.longitude ?? 21.4254,
    latitudeDelta:  0.05,
    longitudeDelta: 0.05,
  };

  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 5,
    onPanResponderMove: (_, g) => {
      const newY = lastY.current + g.dy;
      if (newY >= SCREEN_HEIGHT - SHEET_MAX && newY <= SCREEN_HEIGHT - SHEET_MIN) {
        sheetY.setValue(newY);
      }
    },
    onPanResponderRelease: (_, g) => {
      const current = lastY.current + g.dy;
      let target: number;
      if (g.vy > 0.5) target = SCREEN_HEIGHT - SHEET_MIN;
      else if (g.vy < -0.5) target = SCREEN_HEIGHT - SHEET_MAX;
      else if (current < SCREEN_HEIGHT - (SHEET_MID + SHEET_MAX) / 2) target = SCREEN_HEIGHT - SHEET_MAX;
      else if (current < SCREEN_HEIGHT - (SHEET_MIN + SHEET_MID) / 2) target = SCREEN_HEIGHT - SHEET_MID;
      else target = SCREEN_HEIGHT - SHEET_MIN;
      lastY.current = target;
      Animated.spring(sheetY, { toValue: target, useNativeDriver: false, tension: 80, friction: 12 }).start();
    },
  });

  useEffect(() => {
    loadResults();
  }, []);

  const loadResults = async () => {
    try {
      setLoading(true);
      const query: any = {};

      if (params.searchType === 'LONG_TERM') {
        query.type = 'PRIVATE';
        query.reservationType = 'LONG_TERM';
      } else if (params.parkingType && params.parkingType !== 'ALL') {
        query.type = params.parkingType;
      }

      if (params.location?.latitude) {
        query.lat = params.location.latitude;
        query.lng = params.location.longitude;
      } else {
        query.query = params.location?.name || '';
      }

      const { data } = await parkingApi.search(query);
      const results: any[] = Array.isArray(data) ? data : [];
      setParkings(results);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  // Once both the map is ready AND results are loaded, nudge the region by an
  // imperceptible amount. This forces the native map layer to commit the
  // markers so the price tags appear immediately without user interaction.
  useEffect(() => {
    if (!mapReady || parkings.length === 0) return;
    const id = setTimeout(() => {
      mapRef.current?.animateToRegion(
        { ...initialRegion, latitudeDelta: initialRegion.latitudeDelta + 0.0001 },
        1,
      );
    }, 50);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, parkings.length]);

  const getAvailabilityColor = (p: any) => {
    const ratio = p.availableSpots / p.totalSpots;
    if (ratio === 0) return Colors.error;
    if (ratio < 0.3) return Colors.warning;
    return Colors.success;
  };

  const handleMarkerPress = (p: any) => {
    setSelected(p.id);
    mapRef.current?.animateToRegion({ latitude: p.latitude, longitude: p.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 300);
    // Expand sheet a bit
    lastY.current = SCREEN_HEIGHT - SHEET_MID;
    Animated.spring(sheetY, { toValue: SCREEN_HEIGHT - SHEET_MID, useNativeDriver: false }).start();
  };

  const formatSummary = () => {
    const loc = params.location?.name || params.location || t('nearby');
    if (params.searchType === 'LONG_TERM') {
      const from = params.fromDate ? format(new Date(params.fromDate), 'MMM d') : '';
      const to = params.toDate ? format(new Date(params.toDate), 'MMM d') : '';
      return `${t('longTermSummary')} · ${loc}${from ? ` · ${from}–${to}` : ''}`;
    }
    const dateStr = params.date ? format(new Date(params.date), 'MMM d') : '';
    return `${t('oneTimeSummary')} · ${loc}${dateStr ? ` · ${dateStr}` : ''}`;
  };

  return (
    <View style={styles.container}>
      {/* Map */}
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={initialRegion}
        customMapStyle={isDark ? darkMapStyle : []}
        showsUserLocation
        onMapReady={() => setMapReady(true)}
      >
        {parkings.map(p => (
          <Marker key={p.id} coordinate={{ latitude: p.latitude, longitude: p.longitude }} onPress={() => handleMarkerPress(p)}>
            <View style={[styles.marker, { backgroundColor: selected === p.id ? Colors.primary : getAvailabilityColor(p), borderColor: selected === p.id ? '#fff' : 'transparent' }]}>
              <Text style={styles.markerText}>{formatPrice(p.pricePerHour)}/h</Text>
            </View>
          </Marker>
        ))}
      </MapView>

      {/* Back button */}
      <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.backBtn, { backgroundColor: colors.surface }]}>
        <Ionicons name="arrow-back" size={20} color={colors.text} />
      </TouchableOpacity>

      {/* Summary pill */}
      <View style={[styles.summaryPill, { backgroundColor: colors.surface }]}>
        <Ionicons name="search" size={14} color={Colors.primary} />
        <Text style={[styles.summaryText, { color: colors.text }]}>{formatSummary()}</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Search', params)}>
          <Text style={[styles.editText, { color: Colors.primary }]}>{t('editSearch')}</Text>
        </TouchableOpacity>
      </View>

      {/* Bottom sheet */}
      <Animated.View style={[styles.sheet, { backgroundColor: colors.surface, top: sheetY }]} {...panResponder.panHandlers}>
        <View style={[styles.handle, { backgroundColor: colors.border }]} />

        <View style={styles.sheetHeader}>
          <Text style={[styles.sheetTitle, { color: colors.text }]}>
            {loading ? t('searching') : t(parkings.length === 1 ? 'parkingsFound_one' : 'parkingsFound_other', { count: parkings.length })}
          </Text>
          <TouchableOpacity style={[styles.filterBtn, { borderColor: colors.border }]}>
            <Ionicons name="options-outline" size={16} color={colors.text} />
            <Text style={[styles.filterText, { color: colors.text }]}>{t('filter')}</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator color={Colors.primary} style={{ marginTop: 40 }} />
        ) : parkings.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="car-outline" size={48} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('noResults')}</Text>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{t('adjustSearch')}</Text>
          </View>
        ) : (
          <FlatList
            data={selected ? [parkings.find(p => p.id === selected), ...parkings.filter(p => p.id !== selected)].filter(Boolean) : parkings}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <ParkingCard
                parking={item}
                onPress={() => navigation.navigate('ParkingDetails', { parking: item, searchParams: params })}
                compact
                highlighted={selected === item.id}
              />
            )}
            contentContainerStyle={{ paddingHorizontal: Spacing.xl, paddingBottom: 40 }}
            showsVerticalScrollIndicator={false}
          />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
  backBtn: { position: 'absolute', top: 56, left: Spacing.xl, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, elevation: 4 },
  summaryPill: { position: 'absolute', top: 56, left: 64, right: Spacing.xl, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.full, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, elevation: 4 },
  summaryText: { flex: 1, ...Typography.caption },
  editText: { ...Typography.captionMedium },
  marker: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: BorderRadius.full, borderWidth: 2 },
  markerText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, elevation: 8 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: Spacing.md, marginBottom: Spacing.sm },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md },
  sheetTitle: { ...Typography.sectionTitle },
  filterBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: Spacing.md, paddingVertical: 6, borderRadius: BorderRadius.full, borderWidth: 1 },
  filterText: { ...Typography.caption },
  empty: { alignItems: 'center', paddingTop: 40, gap: Spacing.md },
  emptyTitle: { ...Typography.sectionTitle },
  emptyText: { ...Typography.body, textAlign: 'center' },
});
