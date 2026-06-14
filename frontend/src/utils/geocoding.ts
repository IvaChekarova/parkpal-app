// Nominatim (OpenStreetMap) reverse geocoder — supports language parameter
// so results come back in Cyrillic when language is 'mk'.

export async function reverseGeocodeLabel(
  lat: number,
  lng: number,
  language: string,
): Promise<string | null> {
  try {
    const lang = language === 'mk' ? 'mk,sr' : 'en';
    const res  = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
      {
        headers: {
          'Accept-Language': lang,
          // Nominatim policy requires a User-Agent
          'User-Agent': 'ParkPal/1.0 (diploma project)',
        },
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const a    = data.address ?? {};
    // Priority: neighbourhood/suburb → city district → municipality → city/town
    return a.suburb ?? a.neighbourhood ?? a.city_district ?? a.municipality ?? a.city ?? a.town ?? null;
  } catch {
    return null;
  }
}
