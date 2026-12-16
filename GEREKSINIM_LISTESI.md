# SepetLab v3.0 — Resmi Gereksinim Listesi (Grup 11)

**Ders:** Yazılım Kalitesi ve Sınaması  
**Grup:** Grup 11 (`032490033` Meltem Can, `032490093` Evin Yılmaz, `032390093` Altyn Baktybekova, `032490047` Büşra Dereli)  
**Sistem:** SepetLab v3.0 — E-Ticaret Sepet, Dinamik İndirim, Kupon ve Ödeme Simülasyonu Motoru

---

## 1. Fonksiyonel Gereksinimler (Functional Requirements)

| ID | Modül | Gereksinim Tanımı | Kabul Kriteri / Doğrulama |
| --- | --- | --- | --- |
| **FR-01** | Katalog | Sistem 10 farklı kategoride en az 76 ürün listelemeli, her ürün için marka, KDV oranı (`%0`, `%10`, `%20`), stok ve teknik özellikleri göstermelidir. | `GET /api/products` 76 ürün ve 4 paket kuralı döndürür. |
| **FR-02** | Katalog | Kullanıcı ürünleri kategoriye, anahtar kelimeye, fiyat aralığına (Min–Maks TL), kampanya/stok/favori durumuna göre filtreleyebilmeli ve 5 farklı ölçüte göre sıralayıp sayfalayabilmelidir. | Sayfa boyutu (`12/24/48/Tümü`) ve filtre değişiminde sayfa 1’e sıfırlanır. |
| **FR-03** | Varyantlar | Varyantlı ürünlerde (renk/kapasite/beden) her varyantın ayrı fiyat farkı ve ayrı stoğu olmalı; aynı ürünün farklı varyantları sepette ayrı satır (`productId::variantId`) olarak tutulmalıdır. | Geçersiz varyant `404 VARIANT_NOT_FOUND` döndürür; ödeme/iptal varyant stoğunu günceller. |
| **FR-04** | Favori & Karşılaştırma | Kullanıcı ürünleri favorilere ekleyip çıkarabilmeli ve en fazla 4 ürünü yan yana teknik özellik/fiyat karşılaştırmasına alabilmelidir. | `POST /api/favorites/:id` favori durumunu değiştirir; 5. karşılaştırma seçimi engellenir. |
| **FR-05** | Yorum & Puanlama | Kullanıcı ürün detay modalından `1–5` puan ve `5–300` karakterlik yorum ekleyebilmeli; ürünün ortalama puanı otomatik güncellenmelidir. | Puan `<1` veya `>5` ya da yorum `<5` karakterse `400 INVALID_REVIEW` döner. |
| **FR-06** | Sepet & Stok | Sepete ekleme/güncelleme işlemlerinde miktar `>=1` tam sayı olmalı ve sepetteki kümülatif adet ürün/varyant stoğunu aşamamalıdır. | Stok `0` ise `409 OUT_OF_STOCK`, stok aşımında `409 INSUFFICIENT_STOCK` döner. |
| **FR-07** | Kampanya (3 Al 2 Öde) | `isBuy3Pay2: true` ürünlerde her 3 adet için 1 adet ücretsiz verilmelidir (`floor(qty / 3)`). | `1–2` adette 0, `3–5` adette 1, `6` adette 2 adet bedava uygulanır. |
| **FR-08** | Çapraz Paket | Tetikleyici ve hedef ürün sepette birlikteyse hedef ürün kalemine paket indirimi (`%20–%30`) uygulanmalıdır. | `BND-GAMER`, `BND-WORK`, `BND-STREAMER`, `BND-COFFEE` aktif kampanya şalterine bağlı çalışır. |
| **FR-09** | Çakışma Çözümü (Best-Deal) | Aynı ürün kaleminde hem `3 Al 2 Öde` hem `Çapraz Paket` tetiklenirse ikisi üst üste binmemeli, müşteri lehine yüksek olan seçilmelidir. | Eşitlikte `3 Al 2 Öde` seçilir; seçim gerekçesi `conflictResolutions` alanında raporlanır. |
| **FR-10** | Kademeli Sepet Baremi | Aşama 2 sonrası sepet tutarına göre otomatik kademeli indirim uygulanmalıdır: `500–1.499,99 TL (%10)`, `1.500–2.999,99 TL (%15)`, `>=3.000 TL (%20, maks. 750 TL)`. | `499,99 TL` için `%0`, `500,00 TL` için `%10`, `5.000 TL` için `750,00 TL` tavan uygulanır. |
| **FR-11** | Müşteri Segmenti | `STUDENT` segmentinde `Elektronik` ve `Kırtasiye` ürünlerine `%5` (maks. `150 TL`) indirim; `VIP` segmentinde `300 TL` ücretsiz kargo ve `%5` SepetPuan kazanımı sağlanmalıdır. | Aksesuar/Giyim ürünlerinde öğrenci indirimi tetiklenmez. |
| **FR-12** | Tek Kupon Kuralı | Sepette aktif bir kupon varken ikinci bir kupon uygulanamamalı; sistem mevcut kuponun üzerine yazmak yerine hata vermelidir. | `409 COUPON_ALREADY_APPLIED` döndürülür. |
| **FR-13** | Kupon Doğrulama | Kuponlar 14 adımlı sırayla doğrulanmalıdır (format, boş sepet, aktiflik, başlangıç/bitiş tarihi, kullanım limiti, segment, ilk sipariş, min. adet, kampanya uyumu, min. tutar, kategori/kargo uygunluğu). | Süresi geçmiş kupon `COUPON_EXPIRED`, birleşmeyen kupon kampanya varken `COUPON_NOT_COMBINABLE_WITH_CAMPAIGNS` verir. |
| **FR-14** | Otomatik Kupon İptali | Sepette kupon varken ürün çıkarılması, adet düşürülmesi, zaman değişimi veya kampanya tetiklenmesi nedeniyle kupon koşulu bozulursa kupon otomatik kaldırılmalıdır. | `cart.activeCoupon` sıfırlanır ve `cart.warnings` içinde açıklayıcı bildirim gösterilir. |
| **FR-15** | Akıllı Kupon Önerisi | Sistem mevcut sepete uygun tüm kuponları analiz ederek müşteriye en çok kazandıran kuponu `isBest: true` olarak önermelidir. | `GET /api/cart/recommendations` uygulanabilir kuponları tasarruf sırasına göre listeler. |
| **FR-16** | KDV Ayrıştırması | Kalemlerin net tutarları üzerinden `%0` (Kitap), `%10` (Giyim/Kırtasiye) ve `%20` (diğerleri) KDV matrah ve vergi dağılımı hesaplanmalıdır. | Her grupta `netBaseKurus + vatAmountKurus === grossTotalKurus` eşitliği korunur. |
| **FR-17** | Sadakat Cüzdanı | Müşteri `120,00 TL` başlangıç SepetPuan bakiyesini ödeme toplamından düşebilmeli; başarılı ödemede yeni puan kazanmalıdır. | Kargo ücretsiz sınırı puan düşülmeden önceki net ürün tutarı üzerinden ölçülür. |
| **FR-18** | Kargo Hesaplama | Standart kargo `49,90 TL`, Ekspres Kurye `89,90 TL` olmalı; ücretsiz kargo hakkı kazanıldığında Standart `0,00 TL`, Ekspres `39,90 TL` olarak fiyatlandırılmalıdır. | `KARGO0` kuponu zaten ücretsiz kargo sınırını geçmiş sepetlerde reddedilir (`409`). |
| **FR-19** | Ödeme Simülasyonu | Kredi kartı ödemelerinde Luhn kontrolü, ad-soyad, SKT, CVV (`000` hariç), taksit (`3x >= 300 TL`, `6x >= 600 TL +%6 vade`), isteğe bağlı 3D Secure OTP (`123456`) ve Havale/EFT (`%3` indirim) doğrulanmalıdır. | Başarısız ödemede (`400`/`402`/`409`) stok, kupon sayacı ve cüzdan değişmez. |
| **FR-20** | Sipariş İptali & İade | Onaylı sipariş iptal edildiğinde (`APPROVED -> CANCELLED`) ürün/varyant stokları, kupon kullanım sayacı ve SepetPuan bakiyesi atomik olarak geri alınmalıdır. | Kazanılan puan başka siparişte harcanmışsa `409 LOYALTY_POINTS_ALREADY_SPENT` döner. |
| **FR-21** | Admin Ürün & Stok CRUD | Yönetici yeni ürün ekleyebilmeli, ürün fiyat/stok/bilgisini güncelleyebilmeli veya ürünü silebilmelidir; stok düşüşü sepetteki miktarı otomatik uyarlamalıdır. | `POST/PUT/DELETE /api/products` ve `PATCH /api/products/:id/stock` kalıcı olarak kaydedilir. |
| **FR-22** | Toplu Kategori İndirimi | Yönetici tekil bir kategoriye veya tüm kataloğa `%0–%70` arası toplu indirim uygulayabilmeli, `%0` ile liste fiyatına geri dönebilmelidir. | `%70` üstü veya negatif oran `400 INVALID_BULK_DISCOUNT` verir. |
| **FR-23** | Admin Kupon & Kampanya | Yönetici yeni kupon tanımlayabilmeli, mevcut kuponları aktif/pasif yapabilmeli ve 4 otomatik kampanyanın şalterlerini yönetebilmelidir. | Kupon pasife alınırsa aktif sepetteki kupon otomatik düşer. |
| **FR-24** | QA Laboratuvarı & Zaman Makinesi | Test ekibi sunucu saatini ileri/geri alabilmeli, 8 aşamalı canlı kural izini inceleyebilmeli ve 28 senaryoyu tarayıcıda koşturup `.md` test raporu indirebilmelidir. | `POST /api/debug/time` ile geçmiş/gelecek kupon tarihleri test edilir; `POST /api/reset` her şeyi sıfırlar. |

---

## 2. Fonksiyonel Olmayan Gereksinimler (Non-Functional Requirements)

| ID | Alan | Gereksinim Tanımı |
| --- | --- | --- |
| **NFR-01** | Parasal Doğruluk | Tüm parasal işlemler kayan nokta (`IEEE 754`) hatalarını önlemek için tam sayı Kuruş (`1 TL = 100 kuruş`) üzerinden yürütülür; orantılı dağıtımlarda kuruş sapması oluşmaz. |
| **NFR-02** | Veri Kalıcılığı | Mağaza durumu (`data/store-db.json`) geçici dosyaya yazılıp atomik `renameSync` ile diske kaydedilir; bozuk/eksik dosya durumunda sistem güvenli başlangıç verileriyle açılır. |
| **NFR-03** | Girdi Güvenliği & Tip Denetimi | Tüm REST uç noktaları sıkı tip kontrolü uygular; bozuk JSON (`400 INVALID_JSON`), string/ondalıklı miktar ve XSS/SQLi biçimli kupon kodları (`400 INVALID_COUPON_FORMAT`) reddedilir. |
| **NFR-04** | Tutarlı API Zarfı | Tüm API yanıtları `{ success: true, data }` veya `{ success: false, error: { code, message } }` biçiminde standart JSON zarfı döner. |
| **NFR-05** | Test Edilebilirlik & Kurulum | Proje tek `npm install` ve `npm run dev` komutuyla harici veritabanı/Docker gerektirmeden kurulabilir; 7 otomatik test dosyasıyla doğrulanır. |
