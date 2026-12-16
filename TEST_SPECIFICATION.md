# SepetLab v3.0 — Yazılım Kalitesi ve Sınaması Test Şartnamesi

Bu belge, projeyi test edecek akran grubu için **SepetLab v3.0** sisteminin tüm iş kurallarını, **Sınır Değer Analizi (BVA)** ve **Denklik Payı (EP)** sınıflarını, **Karar Tablosunu (Decision Table)**, **Durum Geçiş Diyagramını (State Transition)**, **REST API Sözleşmesini** ve **Hata Kodları Sözlüğünü** tanımlar.

---

## 1. Kategori ve KDV Oranları (EP Sınıfları)

| Kategori | Ürün Sayısı | KDV Oranı | Özel Kurallar |
| --- | --- | --- | --- |
| `Kitap` | 5 (`PRD-68`..`PRD-72`) | **`%0`** | `KITAP30` kuponu hedefi |
| `Giyim` | 6 (`PRD-62`..`PRD-67`) | **`%10`** | Varyantlı (`beden/renk`), `GIYIM150` hedefi |
| `Kırtasiye` | 5 (`PRD-06`, `PRD-73`..`PRD-76`) | **`%10`** | `STUDENT` %5 indirimine dahil |
| `Elektronik` | 12 | **`%20`** | `STUDENT` %5 indirimine dahil, `ELEKTRONIK20` hedefi |
| `Bilgisayar & Tablet` | 8 | **`%20`** | Varyantlı modeller (`PRD-20`, `PRD-22`) |
| `Ses & Kulaklık` | 7 | **`%20`** | `BND-STREAMER` tetikleyicisi (`PRD-31`) |
| `Oyuncu Ekipmanı` | 8 | **`%20`** | 1.500 TL barem testi (`PRD-12`) |
| `Aksesuar` | 11 | **`%20`** | Çakışma ve sınır test ürünleri (`PRD-03`, `PRD-04`, `PRD-09`, `PRD-10`) |
| `Akıllı Ev` | 7 | **`%20`** | `3 Al 2 Öde` akıllı priz/LED şerit |
| `Ev Aletleri` | 6 | **`%20`** | `BND-COFFEE` paketi (`PRD-56`, `PRD-57`) |

---

## 2. 8 Aşamalı Deterministik Fiyatlandırma Hattı

1. **Aşama 1 — Brüt Ara Toplam (`grossSubtotalKurus`)**:
   - Varyantlı ürünlerde `itemKey = "${productId}::${variantId}"`.
   - Birim fiyat: `unitPriceKurus = product.priceKurus + (variant?.priceDeltaKurus ?? 0)`.
   - `grossSubtotalKurus = ∑ (unitPriceKurus × quantity)`.
2. **Aşama 2 — Ürün & Çapraz Paket Kampanyaları + Best-Deal Çakışma Çözümü**:
   - `3 Al 2 Öde` (`campaigns.buy3Pay2Enabled`): `freeUnits = Math.floor(quantity / 3)`, aday indirim = `freeUnits × unitPriceKurus`.
   - `Çapraz Paket` (`campaigns.bundleEnabled`): Sepette tetikleyici ürün (`productQuantities.get(triggerProductId) > 0`) varsa hedef kalemde `Math.round(grossTotalKurus × discountPercent / 100)`.
   - **Best-Deal Çakışma Kuralı**: Bir kalem hem `3 Al 2 Öde` hem `Paket` hakkı kazanırsa iki indirim üst üste binmez; yüksek olan seçilir (`buy3 >= bundle` ise `BUY_3_PAY_2`, aksi halde `BUNDLE`) ve `conflictResolutions` listesine kaydedilir.
   - Kalan tutar: `afterProductCampaignsTotalKurus`.
3. **Aşama 3 — Kademeli Sepet Baremi (`campaigns.tieredThresholdEnabled`)**:
   - `< 50.000` kr (`< 500,00 TL`): `%0` (`NONE`)
   - `50.000 .. 149.999` kr (`500,00 – 1.499,99 TL`): `%10` (`TIER_10`)
   - `150.000 .. 299.999` kr (`1.500,00 – 2.999,99 TL`): `%15` (`TIER_15`)
   - `>= 300.000` kr (`>= 3.000,00 TL`): `%20` (`TIER_20`), **maksimum indirim tavanı `75.000` kr (`750,00 TL`)**.
   - Kalan tutar: `afterThresholdTotalKurus`.
4. **Aşama 4 — Müşteri Segmenti İndirimi (`campaigns.studentDiscountEnabled`)**:
   - `customerTier === 'STUDENT'` ise `Elektronik` ve `Kırtasiye` kalemlerinin Aşama 3 sonrası orantılı net payına `%5` (maks. `15.000` kr = `150,00 TL`).
   - Kalan tutar: `afterAutoDiscountsTotalKurus`.
5. **Aşama 5 — 14 Adımlı Kupon Motoru**:
   - `FIXED`: `Math.min(value, afterAutoDiscountsTotalKurus)`
   - `PERCENTAGE`: `Math.min(Math.round(afterAutoDiscountsTotalKurus * value / 100), maxDiscountKurus, afterAutoDiscountsTotalKurus)`
   - `CATEGORY_PERCENTAGE`: Hedef kategorinin Aşama 4 sonrası orantılı net payı üzerinden `%value` (tavanlı).
   - `FREE_SHIPPING`: Ürün indirimi `0`, kargo indirimi uygulanır.
   - Net ürün tutarı: `itemsNetTotalKurus = afterAutoDiscountsTotalKurus - couponDiscountKurus`.
6. **Aşama 6 — KDV Ayrıştırması (`taxBreakdown`)**:
   - `itemsNetTotalKurus` kalemlere Aşama 2 sonrası ağırlıklarıyla `allocateProportionalKurus` kullanılarak kuruş sapmasız dağıtılır; `%0`, `%10` ve `%20` grupları için `netBaseKurus + vatAmountKurus === grossTotalKurus` sağlanır.
7. **Aşama 7 — Sadakat Cüzdanı (`SepetPuan`)**:
   - Başlangıç bakiyesi `12.000` kr (`120,00 TL`). `useLoyaltyPoints === true` ise `loyaltyPointsUsedKurus = Math.min(walletBalanceKurus, itemsNetTotalKurus)`.
8. **Aşama 8 — Kargo, Ödeme ve Kazanılan Puan**:
   - Ücretsiz kargo eşiği (`itemsNetTotalKurus` üzerinden): `VIP` için `300,00 TL`, `STANDARD`/`STUDENT` için `750,00 TL`.
   - `STANDARD`: `49,90 TL` (ücretsiz hakta `0,00 TL`). `EXPRESS`: `89,90 TL` (ücretsiz hakta `39,90 TL`).
   - Kazanılan puan: Ödenen net ürün tutarı üzerinden `VIP` için `%5`, diğerleri için `%2`.

---

## 3. Karar Tablosu (14 Adımlı Kupon Doğrulama Matrisi)

Doğrulama her zaman soldan sağa deterministik sırayla yürütülür:

| Kural | C1: Format Geçerli | C2: Sepet Dolu | C3: Mevcut Kupon | C4: Aktif & Tarih & Limit | C5: Segment & İlk Sipariş & Min Adet | C6: Kampanya Uyumu | C7: Min Tutar & Kat/Kargo | Sistem Eylemi / Hata Kodu |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **R1** | Hayır | — | — | — | — | — | — | `400 INVALID_COUPON_FORMAT` |
| **R2** | Evet | Hayır | — | — | — | — | — | `400 EMPTY_CART` |
| **R3** | Evet | Evet | Var | — | — | — | — | `409 COUPON_ALREADY_APPLIED` *(İki kupon birleştirilemez)* |
| **R4** | Evet | Evet | Yok | Tanımsız | — | — | — | `404 COUPON_NOT_FOUND` |
| **R5** | Evet | Evet | Yok | Pasif / Başlamamış / SKT Geçmiş / Limit Dolu | — | — | — | `409 COUPON_INACTIVE` / `NOT_STARTED` / `EXPIRED` / `USAGE_LIMIT_REACHED` |
| **R6** | Evet | Evet | Yok | Geçerli | Segment / İlk Sipariş / Min Adet Hatalı | — | — | `409 COUPON_TIER_RESTRICTED` / `FIRST_ORDER_ONLY` / `MIN_ITEMS_NOT_MET` |
| **R7** | Evet | Evet | Yok | Geçerli | Geçerli | Birleşmez & Oto Kampanya Var | — | `409 COUPON_NOT_COMBINABLE_WITH_CAMPAIGNS` |
| **R8** | Evet | Evet | Yok | Geçerli | Geçerli | Uyumlu | `< minCartAmount` | `409 COUPON_MIN_AMOUNT_NOT_MET` |
| **R9** | Evet | Evet | Yok | Geçerli | Geçerli | Uyumlu | Hedef Kategori Yok / Zaten Ücretsiz Kargo | `409 COUPON_CATEGORY_NOT_APPLICABLE` / `ALREADY_FREE_SHIPPING` |
| **R10** | Evet | Evet | Yok | Geçerli | Geçerli | Uyumlu | Tümü Sağlıyor | **`200 OK` — Kupon uygulanır ve indirim hesaplanır** |

---

## 4. Sınır Değer Analizi (BVA) ve Denklik Payı (EP) Tablosu

| Modül / Kural | Geçersiz Alt Sınır | Geçerli Alt Sınır | Geçerli Üst / Ara Sınır | Geçersiz Üst Sınır | Referans Ürün / Test |
| --- | --- | --- | --- | --- | --- |
| **1. Sepet Baremi (%10)** | `499,99 TL` (`%0`) | `500,00 TL` (`%10 = 50 TL`) | `1.499,99 TL` (`%10`) | — | `PRD-01`, `PRD-02` |
| **2. Sepet Baremi (%15)** | `1.499,99 TL` (`%10`) | `1.500,00 TL` (`%15 = 225 TL`) | `2.999,99 TL` (`%15`) | — | `PRD-12` |
| **3. Sepet Baremi (%20)** | `2.999,99 TL` (`%15`) | `3.000,00 TL` (`%20 = 600 TL`) | `5.000,00 TL` (**Tavan: `750,00 TL`**) | — | `2× PRD-12`, `2× PRD-07` |
| **3 Al 2 Öde Adedi** | `0`, `-1`, `1.5` (`400`) | `1`, `2` (`0 bedava`), `3` (`1 bedava`) | `5` (`1 bedava`), `6` (`2 bedava`) | `stok + 1` (`409`) | `PRD-03`, `PRD-04` |
| **Ücretsiz Kargo (Std/Öğr)** | `749,99 TL` (`49,90 TL`) | `750,00 TL` (`0,00 TL`) | `> 750,00 TL` (`0,00 TL`) | — | `tests/bva-ep.test.ts` |
| **Ücretsiz Kargo (VIP)** | `299,99 TL` (`49,90 TL`) | `300,00 TL` (`0,00 TL`) | `> 300,00 TL` (`0,00 TL`) | — | `VIP` segmenti |
| **Kupon SKT Sınırı** | — | `expiresAt - 1ms` (`200`), `expiresAt` (`200`) | — | `expiresAt + 1ms` (`409 COUPON_EXPIRED`) | `ESKIKUPON100` |
| **Taksit Alt Limitleri** | `< 300 TL` (3 Taksit `409`), `< 600 TL` (6 Taksit `409`) | `300,00 TL` (3 Taksit `%0`), `600,00 TL` (6 Taksit `+%6`) | — | `2`, `4`, `12` (`400 INVALID_INSTALLMENTS`) | `payment-validator.ts` |
| **Yorum Puanı (Rating)** | `0` (`400 INVALID_REVIEW`) | `1` (`201`) | `5` (`201`) | `6`, `4.5` (`400 INVALID_REVIEW`) | `POST /api/products/:id/reviews` |
| **Toplu İndirim (%)** | `-1` (`400`) | `0` (Liste fiyatına dönüş), `1` | `70` (`200`) | `71` (`400 INVALID_BULK_DISCOUNT`) | `POST /api/admin/bulk-discount` |

---

## 5. Durum Geçiş (State Transition) Diyagramı

```mermaid
stateDiagram-v2
    [*] --> BosSepet
    BosSepet --> DoluSepet: Ürün Ekle (stok >= miktar)
    DoluSepet --> KuponluSepet: Kupon Uygula (14 kural OK)
    KuponluSepet --> DoluSepet: Kaldır / Tutar Düşüşü / Kampanya Çakışması / Tarih Değişimi (Otomatik İptal)
    DoluSepet --> DoluSepet: Başarısız Ödeme (400/402 - State Korunur)
    KuponluSepet --> KuponluSepet: Başarısız Ödeme (400/402 - State Korunur)
    DoluSepet --> OnayliSiparis: Başarılı Ödeme (201 - Stok & Puan Güncellenir)
    KuponluSepet --> OnayliSiparis: Başarılı Ödeme (201 - Kupon Sayacı +1)
    OnayliSiparis --> IptalEdilmisSiparis: Sipariş İptal (Stok + Kupon + Puan İadesi)
    OnayliSiparis --> OnayliSiparis: Puan Harcandıysa İade Engeli (409 LOYALTY_POINTS_ALREADY_SPENT)
```

---

## 6. REST API Sözleşmesi

Tüm yanıtlar standart zarf yapısında döner:
- Başarı: `{ "success": true, "data": { ... } }`
- Hata: `{ "success": false, "error": { "code": "...", "message": "...", "details"?: { ... } } }`

| Grup | Metot & Yol | Açıklama |
| --- | --- | --- |
| **Sistem** | `GET /api/health` | Sunucu durumu, aktif/simüle saat ve kalıcı DB bilgisi |
| **Sistem** | `POST /api/reset` | Tüm verileri ve `data/store-db.json` dosyasını başlangıca sıfırlar |
| **Sistem** | `POST /api/debug/time` | `{ isoTime: string \| null }` ile Zaman Makinesi saatini ayarlar |
| **Ürünler** | `GET /api/products` | 76 ürün + 4 çapraz paket kuralı listesi |
| **Ürünler** | `POST /api/products` | Admin: Yeni ürün ekler (`201`) |
| **Ürünler** | `PUT /api/products/:productId` | Admin: Ürün bilgilerini/fiyatını/stoğunu günceller |
| **Ürünler** | `DELETE /api/products/:productId` | Admin: Ürünü siler ve varsa sepetten çıkarır |
| **Ürünler** | `PATCH /api/products/:productId/stock` | Admin: Stok günceller ve sepetteki miktarı senkronlar |
| **Ürünler** | `POST /api/products/:productId/reviews` | `{ author, rating, comment }` ürün yorumu ekler (`201`) |
| **Admin** | `POST /api/admin/bulk-discount` | `{ category, discountPercent }` toplu kategori indirimi |
| **Favoriler** | `GET /api/favorites` & `POST /api/favorites/:productId` | Favori ürün listesi ve ekle/çıkar |
| **Kampanya** | `GET /api/campaigns` & `PATCH /api/campaigns` | 4 otomatik kampanya şalterini okur/günceller |
| **Kuponlar** | `GET /api/coupons` | Tüm kuponları ve kalan kullanım sayılarını listeler |
| **Kuponlar** | `POST /api/coupons` & `PATCH /api/coupons/:code/toggle` | Admin: Yeni kupon oluşturur (`201`) / aktif-pasif yapar |
| **Sepet** | `GET /api/cart` & `GET /api/cart/recommendations` | 8 aşamalı sepet özeti ve en avantajlı kupon analizi |
| **Sepet** | `PUT /api/cart/preferences` | `{ customerTier, shippingMethod, useLoyaltyPoints }` |
| **Sepet** | `POST /api/cart/items` | `{ productId, quantity, variantId? }` |
| **Sepet** | `PUT /api/cart/items/:itemKey` & `DELETE /api/cart/items/:itemKey` | Kalem miktarı günceller (`0` ise siler) veya kalemi kaldırır |
| **Sepet** | `DELETE /api/cart` | Sepeti tamamen temizler |
| **Sepet** | `POST /api/cart/coupon` & `DELETE /api/cart/coupon` | `{ code }` kupon uygular veya aktif kuponu kaldırır |
| **Ödeme** | `POST /api/checkout` | Kart (taksit/3DS) veya Havale/EFT ödemesi (`201`) |
| **Sipariş** | `GET /api/orders` & `POST /api/orders/:orderId/cancel` | Sipariş geçmişi ve atomik iptal/iade |

---

## 7. Hata Kodları ve HTTP Durum Kodları Sözlüğü

- **`400 Bad Request`**: `INVALID_INPUT`, `INVALID_JSON`, `INVALID_QUANTITY`, `EMPTY_CART`, `INVALID_COUPON_FORMAT`, `INVALID_COUPON_CONFIG`, `INVALID_PRODUCT_CONFIG`, `INVALID_BULK_DISCOUNT`, `INVALID_REVIEW`, `NO_ACTIVE_COUPON`, `INVALID_CARD_HOLDER`, `INVALID_CARD_NUMBER`, `CARD_EXPIRED`, `INVALID_CVV`, `INVALID_INSTALLMENTS`, `INVALID_OTP_CODE`, `INVALID_SENDER_NAME`, `INVALID_TIME_FORMAT`
- **`402 Payment Required`**: `PAYMENT_INSUFFICIENT_FUNDS`, `PAYMENT_DECLINED_BY_BANK`, `PAYMENT_3DS_FAILED`
- **`404 Not Found`**: `PRODUCT_NOT_FOUND`, `VARIANT_NOT_FOUND`, `CART_ITEM_NOT_FOUND`, `COUPON_NOT_FOUND`, `ORDER_NOT_FOUND`, `NOT_FOUND`
- **`409 Conflict`**: `OUT_OF_STOCK`, `INSUFFICIENT_STOCK`, `PRODUCT_ALREADY_EXISTS`, `COUPON_ALREADY_EXISTS`, `COUPON_ALREADY_APPLIED`, `COUPON_INACTIVE`, `COUPON_NOT_STARTED`, `COUPON_EXPIRED`, `COUPON_USAGE_LIMIT_REACHED`, `COUPON_TIER_RESTRICTED`, `COUPON_FIRST_ORDER_ONLY`, `COUPON_MIN_ITEMS_NOT_MET`, `COUPON_NOT_COMBINABLE_WITH_CAMPAIGNS`, `COUPON_MIN_AMOUNT_NOT_MET`, `COUPON_CATEGORY_NOT_APPLICABLE`, `COUPON_ALREADY_FREE_SHIPPING`, `INSTALLMENT_MIN_AMOUNT_NOT_MET`, `ORDER_ALREADY_CANCELLED`, `LOYALTY_POINTS_ALREADY_SPENT`

---

## 8. Akran Test Grubu İçin Önerilen Test Kontrol Listesi

1. **BVA Baremleri**: `PRD-01` (`499,99 TL`) vs `PRD-02` (`500,00 TL`), `PRD-12` (`1.500,00 TL`), `2× PRD-12` (`3.000,00 TL`), `2× PRD-07` (`750,00 TL` tavan).
2. **Best-Deal Çakışma**: `PRD-05 + 3× PRD-04` (3 Al 2 Öde kazanır) vs `PRD-05 + 5× PRD-04` (Paket %25 kazanır).
3. **Varyantlı Stok & Sepet**: `PRD-13` (iki farklı kapasite) veya `PRD-62` (farklı beden) ekleyip ödeme ve sipariş iptalinde varyant stoklarının doğruluğunu gözlemleme.
4. **Tek Kupon & Otomatik İptal**: `HOSGELDIN50` varken `YUZDE15` deneme (`409`); `OZEL100` varken sepeti `500 TL` üzerine çıkarıp kuponun otomatik düşmesini doğrulama.
5. **Zaman Makinesi**: `QA Laboratuvarı` sekmesinden `2026-04-01` (`ESKIKUPON100`) ve `2027-07-01` (`YAZ2027`) testlerini uygulama.
6. **Ödeme & İade Rollback**: `...0011` kartıyla hata alıp stok/puan değişmediğini doğrulama; `...0003` kartıyla ödeme yapıp ardından siparişi iptal ederek stok/kupon/puan iadesini kontrol etme.
