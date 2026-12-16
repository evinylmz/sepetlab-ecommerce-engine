# SepetLab v3.0 — Büyük E-Ticaret Mağazası, Dinamik İndirim & Kupon Motoru

> **Yazılım Kalitesi ve Sınaması** dersi grup projesi kapsamında; **karar tablosu (Decision Table)**, **sınır değer analizi (BVA)**, **denklik paylarına ayırma (EP)**, **durum geçiş (State Transition)** ve **REST API kara kutu / beyaz kutu sınama** tekniklerine uygun olarak geliştirilmiş deterministik e-ticaret sepet, kampanya, kupon ve ödeme simülasyonu platformudur.

---

## Ders & Grup Künyesi

| Bilgi | Değer |
| --- | --- |
| **Ders Adı** | Yazılım Kalitesi ve Sınaması |
| **Proje Adı** | SepetLab v3.0 — E-Ticaret Sepet ve Dinamik İndirim/Kupon Motoru |
| **Grup Numarası** | **GRUP 11** |
| **Grup Üyeleri** | `032490033` — Meltem Can · `032490093` — Evin Yılmaz · `032390093` — Altyn Baktybekova · `032490047` — Büşra Dereli |
| **Proje Geliştirme / Teslim** | 11–18 Aralık 2026 (Son Teslim: **18 Aralık 2026, 23:59**) |
| **Akran Testi / Rapor Teslimi** | 21–27 Aralık 2026 (Rapor Teslimi: **26 Aralık 2026, 23:59**) |
| **Teslim Arşivi Adı** | `Grup11 SepetLab.zip` |
| **GitHub Deposu** | [https://github.com/evinylmz/sepetlab-ecommerce-engine](https://github.com/evinylmz/sepetlab-ecommerce-engine) |
| **Teknoloji Yığını** | TypeScript, Node.js, Express 4, React 18, Vite 6, Vitest 2, Supertest |

---

## Zorunlu Teslim Kalemleri Özeti

1. **Kaynak Kod**: `src/shared/`, `src/server/`, `src/client/`, `tests/` ve kök yapılandırma dosyaları (`package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`).
2. **Kurulum Bilgileri**: Aşağıdaki [Kurulum ve Çalıştırma](#kurulum-ve-çalıştırma) bölümünde adım adım verilmiştir (`npm install` → `npm run dev`).
3. **Kısa Kullanım Açıklaması**: Tarayıcıda açılan `http://localhost:3000` adresinde;
   - **Mağaza & Sepet** sekmesinden 76 ürün arasında filtreleme/sayfalama yapabilir, varyantlı ürünleri sepete ekleyip segment/kargo/SepetPuan seçebilir, kupon ve ödeme simülasyonunu deneyebilirsiniz.
   - **Kampanya & Admin** sekmesinden kampanya şalterlerini açıp kapatabilir, toplu kategori indirimi uygulayabilir, yeni ürün ve kupon tanımlayabilirsiniz.
   - **QA Laboratuvarı** sekmesinden **Zaman Makinesi** ile tarihi değiştirebilir, 8 aşamalı kural izini görebilir ve 28 otomatik senaryoyu çalıştırıp `.md` rapor indirebilirsiniz.
   - **Siparişler** sekmesinden onaylı siparişleri iptal ederek stok/kupon/puan iadesini test edebilirsiniz.
4. **Gereksinim Listesi**: Projeyi çalıştırmak için gereken **Donanım, İşletim Sistemi, Yazılım Ortamı, Port ve Bağımlılık Gereksinimleri** ile fonksiyonel gereksinimler [GEREKSINIM_LISTESI.md](./GEREKSINIM_LISTESI.md) dosyasında detaylandırılmıştır.

---

## Donanım ve Sistem Gereksinimleri (Özet)

| Bileşen | Minimum | Önerilen |
| --- | --- | --- |
| **İşlemci (CPU)** | Çift Çekirdekli 1.8 GHz+ (x64 / ARM64) | 4+ Çekirdekli Intel i3/i5, Ryzen 3/5 veya Apple Silicon |
| **Bellek (RAM)** | 2 GB | 4 GB – 8 GB+ |
| **Disk Alanı** | 300 MB boş alan (`node_modules` + build için) | 500 MB+ SSD |
| **İşletim Sistemi** | Windows 10/11, macOS 12+ veya Linux (Ubuntu 20.04+) | Windows 10/11 (tek tıkla `BASLAT.bat` desteği) |
| **Yazılım Ortamı** | **Node.js `>= 18.0.0`** + **npm `>= 9.0.0`** | **Node.js v22 LTS** |
| **Tarayıcı** | Chrome 110+, Edge 110+, Firefox 115+, Safari 16+ | Güncel Chrome / Edge |
| **Veritabanı / Port** | Harici DB / Docker **gerekmez** · Port `3000` | Yerleşik `data/store-db.json` |

> Tüm donanımsal, yazılımsal ve ağ gereksinimlerinin tam listesi için [GEREKSINIM_LISTESI.md](./GEREKSINIM_LISTESI.md) dosyasına bakınız.

---

## İçindekiler

- [Projenin Amacı ve Temel Yetenekler](#projenin-amacı-ve-temel-yetenekler)
- [Sistem Mimarisi ve Klasör Yapısı](#sistem-mimarisi-ve-klasör-yapısı)
- [Kurulum ve Çalıştırma](#kurulum-ve-çalıştırma)
- [Test ve Kapsam Raporu Komutları](#test-ve-kapsam-raporu-komutları)
- [Test Grupları İçin Hızlı Başvuru Tabloları](#test-grupları-için-hızlı-başvuru-tabloları)
- [Örnek REST API İstekleri](#örnek-rest-api-istekleri)
- [Detaylı Test Şartnamesi](#detaylı-test-şartnamesi)

---

## Projenin Amacı ve Temel Yetenekler

Koca bir e-ticaret sitesinin statik sayfaları yerine doğrudan **karmaşık iş kurallarının doğruluğuna ve test edilebilirliğine** odaklanır:

1. **Sıfır Kayan Nokta Hatası (Tam Sayı Kuruş Aritmetiği)**: Tüm parasal hesaplamalar `1 TL = 100 kuruş` olarak tam sayı üzerinden yapılır (`src/shared/money.ts`), kuruş dağılımları en büyük kalan yöntemiyle sıfır sapmayla paylaştırılır.
2. **76 Ürün, 10 Kategori & Varyant Motoru**:
   - `Elektronik`, `Bilgisayar & Tablet`, `Ses & Kulaklık`, `Oyuncu Ekipmanı`, `Aksesuar`, `Akıllı Ev`, `Ev Aletleri` (**%20 KDV**); `Giyim`, `Kırtasiye` (**%10 KDV**); `Kitap` (**%0 KDV**).
   - Telefon, laptop, tablet, SSD, koltuk, laptop kılıfı ve giyim ürünlerinde renk/beden/kapasite bazlı ayrı stok ve fiyat farkı (`PRD-XX::VARIANT_ID`).
   - Sayfalama (`12 / 24 / 48 / Tümü`), Min–Maks fiyat filtresi, 5 sıralama modu, favoriler, yan yana 4 ürün karşılaştırma ve yorum/puanlama.
3. **8 Aşamalı Fiyatlandırma & Best-Deal Çakışma Çözümleyicisi** (`src/shared/rules-engine.ts`):
   - **3 Al 2 Öde** + **4 Çapraz Paket ("Birlikte Al Kazan")** aynı kalemde çakışırsa üst üste binmez; müşteri lehine yüksek olan seçilir ve gerekçesi arayüzde gösterilir.
   - **3 Kademeli Sepet Baremi**: `500,00 TL (%10)`, `1.500,00 TL (%15)`, `3.000,00 TL (%20, maks. 750,00 TL tavan)`.
   - **Müşteri Segmentleri**: `STANDARD`, `STUDENT` (%5 Elektronik/Kırtasiye indirimi, maks. 150 TL), `VIP` (300 TL üzeri ücretsiz kargo + %5 SepetPuan).
   - **14 Adımlı Kupon Motoru**: Tek kupon kuralı (*iki kupon birleştirilemez*), Türkçe karakter normalizasyonu, segment/ilk sipariş/minimum adet kısıtları, sepet değişiminde otomatik kupon iptali ve **Akıllı Kupon Öneri Asistanı**.
4. **Ödeme Simülasyonu, KDV Faturası & Atomik Sipariş İptali**:
   - Luhn (Mod 10) kart doğrulaması, kart şeması algılama (`VISA`, `MASTERCARD`, `TROY`), taksit kuralları (`1 / 3 / 6`), **3D Secure OTP (`123456`)** ve **Havale/EFT (%3 ek indirim)**.
   - Başarısız ödemede stok/kupon/cüzdan korunur; onaylı sipariş iptal edildiğinde stok, kupon hakkı ve SepetPuan atomik olarak geri alınır (puan suistimal koruması dahil).
5. **Kalıcı JSON Veritabanı, Admin Stüdyosu & QA Zaman Makinesi**:
   - Sunucu durumu `data/store-db.json` dosyasına atomik (`tmp` + `rename`) olarak kaydedilir.
   - Admin sekmesinden **Ürün Ekle/Güncelle/Sil**, **Toplu Kategori İndirimi (`%0–%70`)**, kupon oluşturma/pasife alma, stok güncelleme ve kampanya şalterleri yönetilir.
   - **QA Laboratuvarı** sekmesinde sunucu tarihini ileri/geri alma (**Zaman Makinesi**), 8 aşamalı canlı kural izleyici, **28 senaryoluk tarayıcı içi otomatik test koşturucu** ve `.md` rapor indirme bulunur.

---

## Sistem Mimarisi ve Klasör Yapısı

```mermaid
flowchart LR
    UI["React 18 Arayüzü (src/client)"] -->|JSON REST API| API["Express 4 API (src/server/app.ts)"]
    API --> STORE["EcommerceStore (src/server/store.ts)"]
    STORE --> ENGINE["8 Aşamalı Kural Motoru (src/shared/rules-engine.ts)"]
    STORE --> PAY["Ödeme Doğrulayıcı (src/shared/payment-validator.ts)"]
    STORE <-->|Atomik Kayıt| DB[("data/store-db.json")]
    ENGINE --> MONEY["Kuruş & KDV Aritmetiği (src/shared/money.ts)"]
```

```text
├── index.html
├── BASLAT.bat
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── README.md
├── GEREKSINIM_LISTESI.md
├── TEST_SPECIFICATION.md
├── src/
│   ├── shared/
│   │   ├── types.ts                  # Tüm domain ve API tipleri, ErrorCode listesi
│   │   ├── money.ts                  # Kuruş dönüşümü, orantılı dağıtım ve KDV ayrıştırması
│   │   ├── catalog-data.ts           # 76 ürün, 10 kategori, varyantlar ve teknik özellikler
│   │   ├── seed-data.ts              # 4 çapraz paket kuralı ve 13 başlangıç kuponu
│   │   ├── rules-engine.ts           # 8 aşamalı fiyatlandırma, Best-Deal ve 14 adımlı kupon motoru
│   │   └── payment-validator.ts      # Luhn, kart şeması, taksit, 3DS OTP ve Havale/EFT
│   ├── server/
│   │   ├── store.ts                  # Bellek + Kalıcı JSON DB mağaza ve Admin/İade mantığı
│   │   ├── app.ts                    # Express REST API rotaları ve JSON hata yakalayıcı
│   │   └── index.ts                  # Vite middleware + production statik sunucu (Port 3000)
│   └── client/
│       ├── App.tsx                   # Ana uygulama durumu, tema ve sekme yönetimi
│       ├── api.ts                    # Tip güvenli REST istemcisi
│       ├── styles.css                # Aydınlık / Karanlık (Dark Mode) tasarım sistemi
│       └── components/
│           ├── Header.tsx            # Sekmeler, SepetPuan rozeti, Zaman rozeti, Sıfırla
│           ├── ProductGrid.tsx       # 10 kategori, fiyat filtresi, varyant hapları, sayfalama
│           ├── ProductIllustration.tsx # Kategori SVG görselleri, Detay & Yorum modalı
│           ├── CompareModal.tsx      # 4 ürüne kadar yan yana karşılaştırma modalı
│           ├── CartPanel.tsx         # Segment/kargo seçici, barem çubukları, 8 aşamalı özet
│           ├── CouponBox.tsx         # Akıllı kupon öneri asistanı ve test cüzdanı
│           ├── CheckoutModal.tsx     # Kart/Taksit/3DS OTP ve Havale ödeme simülasyonu
│           ├── AdminStudioTab.tsx    # Kampanya şalterleri, toplu indirim, Ürün & Kupon CRUD
│           ├── QaInspectorTab.tsx    # Zaman Makinesi, Karar Tablosu, 28 test koşturucu
│           └── OrdersTab.tsx         # KDV faturalı sipariş geçmişi ve iptal/iade
└── tests/
    ├── money-and-helpers.test.ts
    ├── bva-ep.test.ts
    ├── decision-table.test.ts
    ├── state-transition.test.ts
    ├── admin-and-timetravel.test.ts
    ├── catalog-variants-persistence.test.ts
    └── api.integration.test.ts
```

---

## Kurulum ve Çalıştırma

> **Gereksinim:** Node.js 18+ (önerilen v22)

### Yöntem 1 — Tek Tıkla Başlatma (Windows)

1. `Grup11 SepetLab.zip` arşivini bir klasöre çıkartın (**Not:** `index.html` dosyası tam yığın React + Express uygulaması olduğu için doğrudan ZIP içinden çift tıklayarak açılmaz; mutlaka sunucu ile çalıştırılmalıdır).
2. Klasördeki **`BASLAT.bat`** dosyasına çift tıklayın. Gerekirse `npm install` otomatik çalıştırılır, sunucu başlatılır ve tarayıcıda `http://localhost:3000` otomatik açılır.

### Yöntem 2 — Terminal Üzerinden Kurulum

```bash
# (İsteğe bağlı) GitHub üzerinden klonlamak için:
git clone https://github.com/evinylmz/sepetlab-ecommerce-engine.git
cd sepetlab-ecommerce-engine

# 1. Bağımlılıkları yükleyin
npm install

# 2. Geliştirme sunucusunu başlatın (Hem REST API hem React arayüzü tek portta)
npm run dev
```

Tarayıcıdan `http://localhost:3000` adresine gidin.

Üretim (production) derlemesi ve başlatma:

```bash
npm run build
NODE_ENV=production npm start
```

> **Not:** Sunucuyu ve test verilerini tek tıkla ilk haline döndürmek için arayüzün sağ üstündeki **Sıfırla** butonunu veya `POST /api/reset` uç noktasını kullanabilirsiniz.

---

## Test ve Kapsam Raporu Komutları

```bash
# TypeScript sıkı tip kontrolü
npm run typecheck

# Tüm test paketini çalıştır (7 dosya: birim, BVA/EP, karar tablosu, durum geçişi, kalıcılık, API)
npm test

# V8 kod kapsama (coverage) raporu üret (coverage/ klasörüne HTML rapor çıkarır)
npm run test:coverage
```

---

## Test Grupları İçin Hızlı Başvuru Tabloları

### 1. Sanal POS Test Kartları ve 3D Secure

Tüm geçerli kartlar **Luhn (Mod 10)** algoritmasından geçer. Geçerli 3D Secure test OTP kodu: **`123456`**.

| Senaryo | Kart Numarası | Şema | Beklenen Sonuç |
| --- | --- | --- | --- |
| Başarılı Ödeme (Varsayılan) | `4543 6000 0000 0003` | `VISA` | `201 Created` — Stok/puan güncellenir |
| Başarılı Ödeme (Yerli Kart) | `9792 0000 0000 0003` | `TROY` | `201 Created` (`cardScheme: "TROY"`) |
| Yetersiz Bakiye Simülasyonu | `4543 6000 0000 0011` | `VISA` | `402 PAYMENT_INSUFFICIENT_FUNDS` |
| Banka / 3D Reddi Simülasyonu | `4543 6000 0000 0029` | `VISA` | `402 PAYMENT_DECLINED_BY_BANK` |
| Geçersiz Luhn Kontrol Basamağı | `4543 6000 0000 0004` | `—` | `400 INVALID_CARD_NUMBER` |

### 2. Başlangıç Kuponları (13 Adet)

| Kod | Tür | İndirim | Min. Sepet | Kampanyayla Birleşir | Özel Kısıt / Test Amacı |
| --- | --- | --- | --- | --- | --- |
| `HOSGELDIN50` | Sabit | `50,00 TL` | `200,00 TL` | Evet | Standart sabit indirim (`hoşgeldin50` normalizasyonu) |
| `YUZDE15` | Yüzde | `%15` (Maks `300 TL`) | `400,00 TL` | Evet | Maksimum indirim tavanı testi |
| `ELEKTRONIK20` | Kategori | `%20` (Maks `400 TL`) | `300,00 TL` | Evet | Sadece `Elektronik` kategorisi |
| `KITAP30` | Kategori | `%30` (Maks `300 TL`) | `250,00 TL` | Evet | Sadece `Kitap` (`%0 KDV`) kategorisi |
| `GIYIM150` | Kategori | `%15` (Maks `500 TL`) | `800,00 TL` | Evet | Sadece `Giyim` (`%10 KDV`) kategorisi |
| `OZEL100` | Sabit | `100,00 TL` | `250,00 TL` | **Hayır** | `3 Al 2 Öde`, Paket veya Barem aktifken reddedilir |
| `TEKSEFER75` | Sabit | `75,00 TL` | `150,00 TL` | Evet | `maxUsage = 1` (1 başarılı ödeme sonrası limit dolar) |
| `KARGO0` | Ücretsiz Kargo | `49,90 TL` / `50 TL` | `100,00 TL` | Evet | Sepet ücretsiz kargo sınırını geçtiyse reddedilir |
| `ILKSIPARIS60` | Sabit | `60,00 TL` | `200,00 TL` | Evet | `firstOrderOnly: true` (2. siparişte reddedilir) |
| `VIP250` | Sabit | `250,00 TL` | `1.000,00 TL` | Evet | Sadece `VIP` segmentinde geçerli |
| `KAMPUS100` | Sabit | `100,00 TL` | `300,00 TL` | Evet | Sadece `STUDENT` segmenti ve `minItemCount: 2` |
| `ESKIKUPON100` | Sabit | `100,00 TL` | `100,00 TL` | Evet | **Süresi Geçmiş** (`2026-05-01T23:59:59.999Z`) |
| `YAZ2027` | Yüzde | `%25` | `200,00 TL` | Evet | **Başlamamış** (`2027-06-01T00:00:00.000Z`) |

### 3. Çapraz Paket Kuralları (4 Adet)

| Paket Kodu | Tetikleyen Ürün | İndirimli Ürün | İndirim |
| --- | --- | --- | --- |
| `BND-GAMER` | `PRD-05` (Oyuncu Klavyesi) | `PRD-04` (Bilek Desteği) | `%25` *(3 Al 2 Öde ile Best-Deal yarışına girer)* |
| `BND-WORK` | `PRD-10` (Laptop Standı) | `PRD-11` (Kablosuz Mouse) | `%30` |
| `BND-STREAMER` | `PRD-31` (USB Mikrofon) | `PRD-36` (Capture Card) | `%20` |
| `BND-COFFEE` | `PRD-56` (Espresso Makinesi) | `PRD-57` (Süt Köpürtücü) | `%25` |

---

## Örnek REST API İstekleri

```bash
# 1. Varyantlı ürün ekle (NovaPhone 15 Pro - 256 GB Titanyum)
curl -X POST http://localhost:3000/api/cart/items \
  -H "Content-Type: application/json" \
  -d '{"productId":"PRD-13","variantId":"256-TIT","quantity":1}'

# 2. Türkçe karakterli kupon kodu uygula (otomatik normalize edilir)
curl -X POST http://localhost:3000/api/cart/coupon \
  -H "Content-Type: application/json" \
  -d '{"code":" hoşgeldin50 "}'

# 3. Zaman Makinesi ile geleceğe git (YAZ2027 kuponunu aktifleştir)
curl -X POST http://localhost:3000/api/debug/time \
  -H "Content-Type: application/json" \
  -d '{"isoTime":"2027-07-01T12:00:00.000Z"}'

# 4. Tüm verileri ilk duruma sıfırla
curl -X POST http://localhost:3000/api/reset
```

---

## Detaylı Test Şartnamesi

8 aşamalı fiyatlandırma formülleri, **Tam Karar Tablosu**, **Sınır Değer Analizi (BVA)** ve **Denklik Payı (EP)** tabloları, **Durum Geçiş Diyagramı**, tüm **REST API Sözleşmesi** ve **Hata Kodları Sözlüğü** için [TEST_SPECIFICATION.md](./TEST_SPECIFICATION.md) belgesine başvurun.
