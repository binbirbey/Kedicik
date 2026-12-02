export type LocateState = {
  busy: boolean;
  error: string;
};

export type LocatedPoint = {
  lat: number;
  lng: number;
  /** Nearest parcel found via TKGM reverse lookup, if any. */
  ada?: string;
  parsel?: string;
  mahalle?: string;
  nitelik?: string;
  alan?: string;
};

interface ReverseResponse {
  coordinates: { lat: number; lng: number } | null;
  geometry: string | null;
  parcelInfo: { adaNo?: string; parselNo?: string; mahalleAd?: string; nitelik?: string; alan?: string } | null;
  source: string;
  note: string;
}

export async function locateMe(): Promise<LocatedPoint> {
  const point = await new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Tarayıcınız konum desteği sunmuyor.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  });
  const lat = point.coords.latitude;
  const lng = point.coords.longitude;
  try {
    const { supabase } = await import('@/lib/supabase/client');
    const { data, error } = await supabase.functions.invoke('parcel-lookup', { body: { mode: 'reverse', lat, lng } });
    if (!error && data && !data.error) {
      const result = data as ReverseResponse;
      if (result.parcelInfo?.adaNo && result.parcelInfo?.parselNo) {
        return {
          lat, lng,
          ada: result.parcelInfo.adaNo,
          parsel: result.parcelInfo.parselNo,
          mahalle: result.parcelInfo.mahalleAd,
          nitelik: result.parcelInfo.nitelik,
          alan: result.parcelInfo.alan,
        };
      }
    }
  } catch {
    // Parcel enrichment is optional; raw coordinates are enough.
  }
  return { lat, lng };
}
