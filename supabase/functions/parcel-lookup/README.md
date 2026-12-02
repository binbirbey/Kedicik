# parcel-lookup

TKGM (parsel) + adres geocoding Edge Function'ı.

## Modlar
- `ilListe`, `ilceListe`, `mahalleListe`: TKGM idari liste
- `lookup` (varsayılan): il/ilçe/mahalle + ada/parsel
- `reverse`: koordinattan parsel
- `geocode`: adres -> koordinat (harita odaklama)
- `addressToParcel`: sokak/cadde + kapı no -> koordinat -> TKGM ada/parsel + çevre parsel adayları

## Opsiyonel ticari geocoder (kapı no doğruluğu için)
`GOOGLE_MAPS_API_KEY` tanımlıysa `addressToParcel` önce Google Geocoding API'yi dener,
sonuç yoksa OpenStreetMap'e (Nominatim/Photon) düşer. Anahtar tanımlı değilse yalnızca OSM kullanılır.

```
supabase secrets set GOOGLE_MAPS_API_KEY=<anahtar>
supabase functions deploy parcel-lookup
```

Anahtarı yalnızca sunucu tarafında (secret) tut; istemci koduna veya `.env` dosyasına koyma.
Google Cloud'da Geocoding API'yi etkinleştir ve anahtarı kısıtla; kullanım ücretlidir.
