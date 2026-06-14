import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Platform, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { useAuth } from '../../providers/AuthProvider';
import { useCurrency } from '../../providers/CurrencyProvider';
import { useNotifications } from '../../providers/NotificationProvider';
import { useFocusEffect } from '@react-navigation/native';
import { parkingApi } from '../../services/api';
import { Header } from '../../components/ui/Header';
import { ParkingCard } from '../../components/parking/ParkingCard';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme/colors';
import { useTranslation } from 'react-i18next';
import { reverseGeocodeLabel } from '../../utils/geocoding';

const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#0A0E1A' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#746855' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0A0E1A' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1A2235' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#212A37' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#9ca5b3' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0D1B2A' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#111827' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#111827' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#1E293B' }] },
];

const SKOPJE = { latitude: 41.9981, longitude: 21.4254, latitudeDelta: 0.05, longitudeDelta: 0.05 };

export default function HomeScreen({ navigation }: any) {
  const { colors, isDark } = useTheme();
  useAuth();
  const { formatPrice } = useCurrency();
  const { t, i18n } = useTranslation();
  const { unreadCount, refetch: refetchNotifications } = useNotifications();
  const mapRef = useRef<MapView>(null);

  useFocusEffect(React.useCallback(() => {
    refetchNotifications();
  }, [refetchNotifications]));

  const [parkings, setParkings] = useState<any[]>([]);
  const [nearbyParkings, setNearbyParkings] = useState<any[]>([]);
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [cityName, setCityName] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadParkings();
    loadLocationAndNearby();
  }, []);

  const loadParkings = async () => {
    try {
      const { data } = await parkingApi.getAll();
      setParkings(data);
    } catch (e) {
      console.error('Failed to load parkings:', e);
    }
  };

  const loadLocationAndNearby = async () => {
    setLoading(true);
    let lat = SKOPJE.latitude;
    let lng = SKOPJE.longitude;

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = loc.coords.latitude;
        lng = loc.coords.longitude;
        setUserLocation({ latitude: lat, longitude: lng });

        try {
          const label = await reverseGeocodeLabel(lat, lng, i18n.language);
          setCityName(label || 'Skopje');
        } catch {
          setCityName('Skopje');
        }
      } else {
        setUserLocation({ latitude: lat, longitude: lng });
        setCityName('Skopje');
      }
    } catch {
      setUserLocation({ latitude: lat, longitude: lng });
      setCityName('Skopje');
    }

    try {
      const { data } = await parkingApi.getNearby(lat, lng);
      setNearbyParkings(
        data.slice(0, 3).map((p: any) => ({ ...p, distance: p.distanceKm }))
      );
    } catch (e) {
      console.error('Failed to load nearby parkings:', e);
    } finally {
      setLoading(false);
    }
  };

  const centerOnUser = () => {
    if (userLocation && mapRef.current) {
      mapRef.current.animateToRegion(
        { ...userLocation, latitudeDelta: 0.02, longitudeDelta: 0.02 },
        800
      );
    }
  };

  const getMarkerColor = (status: string, available: number) => {
    if (status === 'FULL' || available === 0) return Colors.error;
    if (status === 'LIMITED' || available <= 5) return Colors.warning;
    return Colors.success;
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <Header
        showLogo
        locationText={cityName || t('findingLocation')}
        rightIcon="notifications-outline"
        onRightPress={() => navigation.navigate('Notifications')}
        rightBadge={unreadCount}
      />

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Map */}
        <View style={styles.mapContainer}>
          <MapView
            ref={mapRef}
            style={styles.map}
            provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
            initialRegion={SKOPJE}
            customMapStyle={isDark ? DARK_MAP_STYLE : []}
            showsUserLocation
            showsMyLocationButton={false}
          >
            {parkings.map(parking => (
              <Marker
                key={parking.id}
                coordinate={{ latitude: parking.latitude, longitude: parking.longitude }}
                onPress={() => navigation.navigate('ParkingDetails', { parking })}
              >
                <View style={[
                  styles.markerBubble,
                  { backgroundColor: getMarkerColor(parking.availabilityStatus, parking.availableSpots) },
                ]}>
                  <Text style={styles.markerText}>{formatPrice(parking.pricePerHour)}/h</Text>
                </View>
              </Marker>
            ))}
          </MapView>

          {/* Recenter button */}
          <TouchableOpacity
            style={[styles.recenterBtn, { backgroundColor: colors.surface }, isDark ? Shadows.dark.card : Shadows.light.card]}
            onPress={centerOnUser}
          >
            <Ionicons name="navigate" size={18} color={Colors.primary} />
          </TouchableOpacity>

          {/* Floating search bar */}
          <TouchableOpacity
            style={[styles.searchBar, { backgroundColor: colors.surface }, isDark ? Shadows.dark.card : Shadows.light.card]}
            onPress={() => navigation.navigate('Search')}
            activeOpacity={0.95}
          >
            <Ionicons name="search" size={18} color={Colors.primary} />
            <Text style={[styles.searchText, { color: colors.textMuted }]}>{t('searchParking')}</Text>
          </TouchableOpacity>
        </View>

        {/* Nearby section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('nearbyParking')}</Text>
          </View>

          {loading ? (
            <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
          ) : (
            nearbyParkings.map(parking => (
              <ParkingCard
                key={parking.id}
                parking={parking}
                onPress={() => navigation.navigate('ParkingDetails', { parking })}
              />
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  mapContainer: { height: 320, position: 'relative' },
  map: { flex: 1 },
  markerBubble: {
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 4,
  },
  markerText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  recenterBtn: {
    position: 'absolute', right: Spacing.lg, bottom: 70,
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
  },
  searchBar: {
    position: 'absolute', bottom: Spacing.lg, left: Spacing.lg, right: Spacing.lg,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    height: 52, borderRadius: BorderRadius.lg, paddingHorizontal: Spacing.lg,
  },
  searchText: { flex: 1, ...Typography.body },
  searchFilter: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  section: { padding: Spacing.xl },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.lg },
  sectionTitle: { ...Typography.sectionTitle },
  seeAll: { ...Typography.bodyMedium },
});
