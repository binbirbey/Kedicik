/**
 * Belediye rayiç bedel ve imar durumu sorgu rehberi.
 *
 * ÖNEMLİ: Türkiye'de ada/parsel ile rayiç bedel veren tek bir resmi servis yoktur.
 * - İmar durumu: Bakanlığın e-Plan servisi tüm ülke için il/ilçe/mahalle/ada/parsel ile sorgu sunar (bilgi amaçlıdır).
 *   Ayrıca bazı belediyeler e-Devlet üzerinden "İmar Durum Bilgisi Sorgulama" veya kendi e-İmar sayfasını sunar.
 * - Rayiç bedel (arsa m² birim değeri): belediye bazlıdır ve e-Devlet'te mahalle + cadde/sokak + yıl ile sorgulanır, ada/parselle değil.
 *   Ada/parsel bazlı "Emlak Vergisi Bildirim Sureti / Rayiç Bedel" yalnızca malik girişiyle alınır.
 *
 * Aşağıdaki kayıtlar e-Devlet Kapısı (turkiye.gov.tr) arama sonuçlarında DOĞRULANAN hizmetlerdir.
 * Listede olmayan belediye "sunmuyor" demek değildir, yalnızca "bu rehberde doğrulanmadı" demektir.
 * Yeni doğrulanan belediyeleri MUNICIPAL_SERVICES listesine ekleyerek kapsamı genişletebilirsiniz.
 */

export const NATIONAL_SERVICES = {
  ePlan: { title: 'e-Plan İmar Durum Sorgulaması (Çevre, Şehircilik ve İklim Değişikliği Bakanlığı)', url: 'https://e-plan.gov.tr/e-plan/html/imarDurumu.html' },
  parcel: { title: 'TKGM Parsel Sorgu (parsel, yüzölçümü, konum)', url: 'https://parselsorgu.tkgm.gov.tr/' },
  edevletMunicipal: { title: 'e-Devlet Belediye Hizmetleri', url: 'https://www.turkiye.gov.tr/belediyeler' },
} as const;

export const PROVINCES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya', 'Ardahan', 'Artvin', 'Aydın',
  'Balıkesir', 'Bartın', 'Batman', 'Bayburt', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı',
  'Çorum', 'Denizli', 'Diyarbakır', 'Düzce', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun',
  'Gümüşhane', 'Hakkari', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul', 'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars',
  'Kastamonu', 'Kayseri', 'Kırıkkale', 'Kırklareli', 'Kırşehir', 'Kilis', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa',
  'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Osmaniye', 'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop',
  'Sivas', 'Şanlıurfa', 'Şırnak', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak',
] as const;

export type MunicipalServiceKind = 'imar' | 'eimar' | 'arsaDeger';

export const SERVICE_LABELS: Record<MunicipalServiceKind, string> = {
  imar: 'İmar Durum Bilgisi Sorgulama (e-Devlet)',
  eimar: 'e-İmar (e-Devlet)',
  arsaDeger: 'Arsa Metrekare Birim Değeri (rayiç) Sorgulama (e-Devlet)',
};

export interface MunicipalService {
  province: string;
  /** İlçe adı; '*' tüm ili kapsayan (büyükşehir) hizmet. */
  district: string;
  kind: MunicipalServiceKind;
  name: string;
  url: string;
}

const T = (slug: string) => `https://www.turkiye.gov.tr/${slug}`;
const imar = (province: string, district: string, slug: string): MunicipalService => ({ province, district, kind: 'imar', name: `${district} Belediyesi`, url: T(slug) });
const eimar = (province: string, district: string, slug: string): MunicipalService => ({ province, district, kind: 'eimar', name: `${district} Belediyesi`, url: T(slug) });

export const MUNICIPAL_SERVICES: MunicipalService[] = [
  imar('Adana', 'Çukurova', 'cukurova-belediyesi-imar-durum-sorgulama-v3'),
  imar('İstanbul', 'Esenyurt', 'esenyurt-belediyesi-imar-durum-sorgulama-v3'),
  imar('İstanbul', 'Bağcılar', 'bagcilar-belediyesi-imar-durum-sorgulama'),
  imar('İstanbul', 'Büyükçekmece', 'buyukcekmece-belediyesi-imar-durum-sorgulama'),
  imar('İstanbul', 'Şişli', 'sisli-belediyesi-imar-durum-sorgulama'),
  imar('İstanbul', 'Bahçelievler', 'bahcelievler-belediyesi-imar-durum-sorgulama'),
  imar('Tekirdağ', 'Ergene', 'ergene-belediyesi-imar-durum-sorgulama'),
  imar('Ankara', 'Çankaya', 'cankaya-belediyesi-imar-durum-sorgulama'),
  imar('Bursa', 'İnegöl', 'inegol-belediyesi-imar-durum-sorgulama'),
  imar('Sakarya', 'Sapanca', 'sapanca-belediyesi-imar-durum-sorgulama-v3'),
  imar('Sakarya', 'Adapazarı', 'adapazari-belediyesi-imar-durum-sorgulama'),
  imar('Ordu', 'Altınordu', 'altinordu-belediyesi-imar-durum-sorgulama-v3'),

  eimar('Gaziantep', 'Şahinbey', 'belnet-6436'),
  eimar('Sakarya', 'Karasu', 'e-imar-7022'),
  eimar('Sakarya', 'Serdivan', 'serdivan-belediyesi-ebelediye-7940'),
  eimar('İstanbul', 'Bahçelievler', 'e-imar-6406'),
  eimar('İstanbul', 'Sultanbeyli', 'e-imar-7069'),
  eimar('İstanbul', 'Sancaktepe', 'e-imar-6435'),
  eimar('İstanbul', 'Sultangazi', 'belnet-6437'),
  eimar('İstanbul', 'Esenler', 'esenler-belediyesi-eimar-9093'),
  eimar('Muğla', 'Menteşe', 'mentese-belediyesi-eimar-7934'),
  eimar('Muğla', 'Köyceğiz', 'koycegiz-belediysi-eimar-7935'),
  eimar('Kocaeli', 'Körfez', 'e-imar-7008'),
  eimar('Kocaeli', 'Gebze', 'e-imar-6330'),
  eimar('Kocaeli', 'Kartepe', 'kartepe-belediyesi-eimar-8775'),
  eimar('Kocaeli', 'Çayırova', 'cayirova-belediyesi-eimar-8528'),
  eimar('Kocaeli', 'Gölcük', 'golcuk-belediyesi-eimar-7748'),
  eimar('İzmir', 'Gaziemir', 'e-imar-7111'),
  eimar('İzmir', 'Buca', 'buca-belediyesi-e-imar-6730'),
  eimar('İzmir', 'Bayraklı', 'e-imar-6685'),
  eimar('Trabzon', 'Akçaabat', 'e-imar-6655'),
  eimar('Ankara', 'Çankaya', 'cankaya-belediyesi-eimar-8477'),
  eimar('Ankara', 'Pursaklar', 'imar-yonetim-sistemi-6123'),
  eimar('Ankara', '*', 'abb-eimar-8705'),
  eimar('Çanakkale', 'Gelibolu', 'gelibolu-belediyesi-eimar-8530'),
  eimar('Çanakkale', 'Çanakkale', 'canakkale-belediyesi-eimar-8585'),
  eimar('Ordu', 'Altınordu', 'e-imar-7209'),
  eimar('Ordu', 'Ünye', 'e-imar-7419'),
  eimar('Manisa', 'Soma', 'e-imar-7465'),
  eimar('Manisa', 'Şehzadeler', 'e-imar-6362'),
  eimar('Malatya', 'Battalgazi', 'battalgazi-belediyesi-eimar-8511'),
  eimar('Bursa', 'Karacabey', 'karacabey-belediyesi-eimar-8446'),
  eimar('Kahramanmaraş', 'Onikişubat', 'onikisubat-belediyesi-eimar-8308'),
  eimar('Adıyaman', 'Adıyaman', 'adiyaman-belediyesi-eimar-8587'),
  eimar('Isparta', 'Isparta', 'isparta-belediyesi-eimar-8131'),
  eimar('Uşak', 'Uşak', 'imar-yonetim-sistemi-6244'),
  eimar('Çorum', 'Çorum', 'e-imar-6506'),
  eimar('Konya', 'Ilgın', 'e-imar-7210'),
  { province: 'Van', district: '*', kind: 'imar', name: 'Van Büyükşehir Belediyesi (kendi portalı)', url: 'https://cbs.van.bel.tr/imardurumu/' },

  { province: 'Kütahya', district: 'Tavşanlı', kind: 'arsaDeger', name: 'Tavşanlı Belediyesi', url: T('kutahya-tavsanli-belediyesi-arsa-rayic-degeri-sorgulama-v3') },
];

/** Karşılaştırma için: küçük harf, aksansız, boşluksuz. */
export function normalizeName(value: string): string {
  return value
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/\s+(ilçesi|belediyesi|merkez)$/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function edevletSearchUrl(query: string): string {
  return `https://www.turkiye.gov.tr/arama?aranan=${encodeURIComponent(query.trim())}`;
}

export interface MunicipalLookup {
  /** Seçilen ilçeye ait doğrulanmış hizmetler (veya tüm ili kapsayanlar). */
  forDistrict: MunicipalService[];
  /** Aynı ilde, başka ilçelerde doğrulanmış hizmetler. */
  otherInProvince: MunicipalService[];
}

export function lookupMunicipal(province: string, district: string, kinds: MunicipalServiceKind[]): MunicipalLookup {
  const p = normalizeName(province);
  const d = normalizeName(district);
  const inProvince = MUNICIPAL_SERVICES.filter((item) => kinds.includes(item.kind) && normalizeName(item.province) === p);
  const forDistrict = inProvince.filter((item) => item.district === '*' || (d !== '' && normalizeName(item.district) === d));
  return { forDistrict, otherInProvince: inProvince.filter((item) => !forDistrict.includes(item)) };
}

export interface ProvinceCoverage {
  province: string;
  imarCount: number;
  arsaDegerCount: number;
  verified: boolean;
}

/** 81 il için kapsama özeti: hangi ilde kaç doğrulanmış belediye hizmeti var. */
export function provinceCoverage(): ProvinceCoverage[] {
  return PROVINCES.map((province) => {
    const key = normalizeName(province);
    const items = MUNICIPAL_SERVICES.filter((item) => normalizeName(item.province) === key);
    const imarCount = new Set(items.filter((i) => i.kind !== 'arsaDeger').map((i) => normalizeName(i.district))).size;
    const arsaDegerCount = new Set(items.filter((i) => i.kind === 'arsaDeger').map((i) => normalizeName(i.district))).size;
    return { province, imarCount, arsaDegerCount, verified: imarCount + arsaDegerCount > 0 };
  });
}

export function buildAddressText(parts: { city: string; district: string; neighborhood: string; ada: string; parsel: string }): string {
  return [parts.city, parts.district, parts.neighborhood].filter(Boolean).join(' / ') + (parts.ada || parts.parsel ? ` · Ada ${parts.ada || '-'} · Parsel ${parts.parsel || '-'}` : '');
}
