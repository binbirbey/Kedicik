# visitor-ping

Kayıtsız (giriş yapmamış) ziyaretçilerin "buradayım" sinyali. Site istatistikleri haritasında gri nokta olarak görünür.

- İstemci 60 sn'de bir `{ visitorId }` yollar (tarayıcıda saklanan rastgele UUID).
- Yaklaşık konum IP'den çıkarılır (varsayılan servis: `https://ipwho.is/{ip}`); `GEOIP_URL_TEMPLATE` ile değiştirilebilir.
- Yalnızca Türkiye (TR) konumları haritaya yazılır; koordinat ~11 km'ye yuvarlanır; **IP hiçbir yerde saklanmaz**.
- Kayıtlar 3 dakikadan eskiyse "çevrimiçi" sayılmaz; 1 günden eskileri zaman zaman silinir.

```
supabase functions deploy visitor-ping
# isteğe bağlı: supabase secrets set GEOIP_URL_TEMPLATE="https://ornek-servis/json/{ip}"
```
