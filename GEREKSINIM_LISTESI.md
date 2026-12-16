# SepetLab v3.0 — Sistem, Donanım ve Yazılım Gereksinimleri Listesi (Grup 11)

**Ders:** Yazılım Kalitesi ve Sınaması  
**Grup:** Grup 11 (`032490033` Meltem Can · `032490093` Evin Yılmaz · `032390093` Altyn Baktybekova · `032490047` Büşra Dereli)  
**Sistem:** SepetLab v3.0 — E-Ticaret Sepet, Dinamik İndirim, Kupon ve Ödeme Simülasyonu Motoru

---

## 1. Donanımsal Gereksinimler (Hardware Requirements)

Projenin başka bir grup tarafından kurulup test edilebilmesi için gereken minimum ve önerilen donanım özellikleri aşağıdadır:

| Bileşen | Minimum Gereksinim | Önerilen Gereksinim | Açıklama |
| --- | --- | --- | --- |
| **İşlemci (CPU)** | Çift Çekirdekli x64 / ARM64 (1.8 GHz+) | 4+ Çekirdekli Intel Core i3/i5, AMD Ryzen 3/5 veya Apple Silicon (M1+) | Vite TypeScript derlemesi ve Vitest test koşumu için |
| **Bellek (RAM)** | **2 GB** (en az ~512 MB boş bellek) | **4 GB – 8 GB+** | Node.js geliştirme sunucusu, Vite HMR ve modern tarayıcı için |
| **Depolama (Disk)** | **300 MB** boş alan | **500 MB+** SSD boş alan | Kaynak kod (~200 KB), `node_modules` bağımlılıkları (~180 MB), üretim derlemesi (`dist/`) ve `data/store-db.json` için |
| **Ekran Çözünürlüğü** | `1024 × 768` piksel | `1366 × 768` veya `1920 × 1080` (Full HD) | Masaüstü/tablet/mobil duyarlı (responsive) arayüz testleri için |
| **Giriş Aygıtları** | Klavye ve Fare / Dokunmatik | Klavye ve Fare | Form doğrulama, varyant ve sepet etkileşimleri için |

---

## 2. Yazılımsal Ortam ve İşletim Sistemi Gereksinimleri

| Katman | Gereksinim | Açıklama |
| --- | --- | --- |
| **İşletim Sistemi** | **Windows 10 / 11 (64-bit)**, **macOS 12+**, veya **Linux (Ubuntu 20.04+ / Debian / Fedora)** | `BASLAT.bat` tek tıkla başlatıcısı Windows içindir; tüm sistemlerde terminal üzerinden `npm run dev` ile çalışır. |
| **Çalışma Zamanı (Runtime)** | **Node.js `>= 18.0.0`** *(Önerilen: **v22.x LTS**)* | Backend Express sunucusu, Vite ve test koşucusu için zorunludur. ([nodejs.org](https://nodejs.org)) |
| **Paket Yöneticisi** | **npm `>= 9.0.0`** *(Node.js ile birlikte gelir)* | `npm install` ile bağımlılıkların kurulması için gereklidir. |
| **Web Tarayıcısı** | **Google Chrome 110+**, **Microsoft Edge 110+**, **Mozilla Firefox 115+** veya **Safari 16+** | ES2022, Flexbox/CSS Grid ve CSS Custom Properties (Dark Mode) desteği için. |
| **Veritabanı / Harici Servis** | **Gerekmez (Sıfır Kurulum)** | MySQL, PostgreSQL, MongoDB veya Docker kurulumu gerekmez. Veriler proje içindeki `data/store-db.json` dosyasında atomik olarak saklanır. |
| **Ek Araç (Opsiyonel)** | **cURL** veya **Postman / Insomnia** (REST API testleri için) | Doğrudan REST API uç noktalarını test etmek isteyen ekipler için. |

---

## 3. Ağ ve Port Gereksinimleri

| Öğe | Gereksinim | Açıklama |
| --- | --- | --- |
| **İnternet Bağlantısı** | Yalnızca ilk kurulumda (`npm install`) | Bağımlılıklar indirildikten sonra uygulama tamamen **çevrimdışı (localhost)** çalışır. *(Not: Arayüzdeki Google Fonts yüklenemese bile sistem fontlarına otomatik düşer.)* |
| **Yerel Port** | **TCP `3000`** *(Varsayılan)* | Hem React arayüzü hem Express REST API tek porttan (`http://localhost:3000`) sunulur. Port doluysa `PORT=4000 npm run dev` ile değiştirilebilir. |
| **Güvenlik Duvarı** | `127.0.0.1` / `localhost` loopback izni | Yerel test ve `supertest` API entegrasyon testlerinin port açabilmesi için gereklidir. |

---

## 4. Proje NPM Bağımlılıkları (Yazılım Bileşenleri)

Tüm paketler `npm install` komutuyla tek seferde otomatik kurulur; C++ derleyicisi (node-gyp) gerektiren native eklenti **yoktur**.

### Çalışma Zamanı Bağımlılıkları (`dependencies`)

| Paket | Sürüm | Görevi |
| --- | --- | --- |
| `express` | `^4.21.2` | REST API sunucusu ve HTTP yönlendirme |
| `react` | `^18.3.1` | Kullanıcı arayüzü bileşen motoru |
| `react-dom` | `^18.3.1` | Tarayıcı DOM işleyici |
| `lucide-react` | `^0.468.0` | Arayüz vektörel ikon seti |

### Geliştirme ve Sınama Bağımlılıkları (`devDependencies`)

| Paket | Sürüm | Görevi |
| --- | --- | --- |
| `typescript` | `^5.7.2` | Statik tip denetimi (`npm run typecheck`) |
| `vite` | `^6.0.5` | Hızlı geliştirme sunucusu ve üretim derleyicisi (`npm run build`) |
| `@vitejs/plugin-react` | `^4.3.4` | React Fast Refresh / JSX derleme eklentisi |
| `tsx` | `^4.19.2` | TypeScript sunucu çalıştırıcısı |
| `vitest` | `^2.1.8` | Birim, BVA/EP, Karar Tablosu ve Durum Geçiş test koşucusu (`npm test`) |
| `@vitest/coverage-v8` | `^2.1.8` | V8 kod kapsam (coverage) raporlayıcısı (`npm run test:coverage`) |
| `supertest` | `^7.0.0` | HTTP REST API uçtan uca entegrasyon test aracı |

---

## 5. Fonksiyonel ve Fonksiyonel Olmayan İş Gereksinimleri Özeti

Sistemin test edilecek davranışsal kuralları aşağıda özetlenmiştir (ayrıntılı BVA, Karar Tablosu ve API sözleşmesi için [TEST_SPECIFICATION.md](./TEST_SPECIFICATION.md) belgesine bakınız):

| ID | Modül | Gereksinim Tanımı | Kabul Kriteri / Doğrulama |
| --- | --- | --- | --- |
| **FR-01** | Katalog | 10 kategoride 76 ürün, marka, KDV (`%0`, `%10`, `%20`), stok, teknik özellik ve varyantlar | `GET /api/products` 76 ürün ve 4 paket kuralı döner. |
| **FR-02** | Filtre & Sayfalama | Kategori, arama, Min–Maks fiyat, kampanya/stok/favori filtresi, 5 sıralama ve `12/24/48/Tümü` sayfalama | Filtre değişiminde sayfa 1’e döner; favori/karşılaştırma (`maks 4`) çalışır. |
| **FR-03** | Varyant & Stok | Varyantlı ürünlerde ayrı fiyat farkı ve stok takibi (`productId::variantId`) | Stok `0` ise `409 OUT_OF_STOCK`, stok aşımında `409 INSUFFICIENT_STOCK` döner. |
| **FR-04** | Kampanya & Best-Deal | `3 Al 2 Öde` ile 4 Çapraz Paket aynı kalemde çakışırsa yüksek indirim seçilir | Çakışma gerekçesi `conflictResolutions` alanında gösterilir. |
| **FR-05** | Kademeli Sepet Baremi | Aşama 2 sonrası tutara göre `%10` (`500 TL+`), `%15` (`1.500 TL+`), `%20` (`3.000 TL+`, maks. `750 TL`) | `499,99 TL` %0, `500,00 TL` %10, `5.000 TL` tavan `750,00 TL` uygulanır. |
| **FR-06** | Segment & Puan | `STUDENT` (%5 Elektronik/Kırtasiye, maks. 150 TL), `VIP` (300 TL ücretsiz kargo + %5 SepetPuan) | Başlangıç cüzdanı `120,00 TL`’dir; kargo eşiği puan öncesi tutardan ölçülür. |
| **FR-07** | 14 Adımlı Kupon Motoru | Tek kupon kuralı (iki kupon birleştirilemez), tarih/limit/segment/ilk sipariş/min. adet kontrolleri | Çakışan ikinci kupon `409 COUPON_ALREADY_APPLIED` verir; sepet bozulunca kupon otomatik düşer. |
| **FR-08** | Ödeme & İade | Luhn kart kontrolü, taksit (`3x`/`6x`), 3D Secure OTP (`123456`), Havale `%3` indirim ve sipariş iptali | Başarısız ödemede state değişmez; iptalde stok/kupon/puan atomik iade edilir. |
| **FR-09** | Admin & Zaman Makinesi | Ürün CRUD, toplu kategori indirimi (`%0–%70`), kupon oluşturma/pasife alma ve tarih simülasyonu | `POST /api/debug/time` tarih değiştirir; `POST /api/reset` her şeyi sıfırlar. |
| **NFR-01** | Parasal & Veri Güvenliği | Tam sayı Kuruş aritmetiği, atomik JSON DB (`data/store-db.json`), sıkı JSON/XSS doğrulaması | Kayan nokta hatası ve kuruş sapması oluşmaz; geçersiz tipler `400` ile reddedilir. |
