import { useState } from 'react';
import { CheckCircle2, Clock, Download, Play, ShieldAlert, Table2 } from 'lucide-react';
import { formatTL } from '../../shared/money.js';
import { evaluateCart, tryApplyCoupon } from '../../shared/rules-engine.js';
import { createInitialCoupons, createInitialProducts } from '../../shared/seed-data.js';
import { CartEvaluation } from '../../shared/types.js';

interface QaInspectorTabProps {
  cart: CartEvaluation;
  systemTime: string;
  simulatedTime: string | null;
  onSetSimulatedTime: (isoTime: string | null) => Promise<void>;
}

interface SelfTestResult {
  id: string;
  technique: string;
  scenario: string;
  expected: string;
  actual: string;
  passed: boolean;
}

function runBuiltInSelfTests(): SelfTestResult[] {
  const products = createInitialProducts();
  const coupons = createInitialCoupons();
  const now = new Date('2026-12-11T12:00:00.000Z');
  const results: SelfTestResult[] = [];

  // 1. BVA-01
  const bva499 = evaluateCart({
    items: [{ productId: 'PRD-01', quantity: 1 }],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'BVA-01',
    technique: 'Sınır Değer',
    scenario: 'Sepet = 499,99 TL (1. barem altı)',
    expected: 'Barem = 0,00 TL',
    actual: `Barem = ${formatTL(bva499.thresholdDiscountKurus)}`,
    passed: bva499.thresholdDiscountKurus === 0
  });

  // 2. BVA-02
  const bva500 = evaluateCart({
    items: [{ productId: 'PRD-02', quantity: 1 }],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'BVA-02',
    technique: 'Sınır Değer',
    scenario: 'Sepet = 500,00 TL (1. barem %10 sınırı)',
    expected: 'Barem = 50,00 TL (%10)',
    actual: `Barem = ${formatTL(bva500.thresholdDiscountKurus)} (%${bva500.thresholdPercent})`,
    passed: bva500.thresholdDiscountKurus === 5000 && bva500.thresholdPercent === 10
  });

  // 3. BVA-03
  const bva1500 = evaluateCart({
    items: [{ productId: 'PRD-12', quantity: 1 }],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'BVA-03',
    technique: 'Sınır Değer',
    scenario: 'Sepet = 1.500,00 TL (2. barem %15 sınırı)',
    expected: 'Barem = 225,00 TL (%15)',
    actual: `Barem = ${formatTL(bva1500.thresholdDiscountKurus)} (%${bva1500.thresholdPercent})`,
    passed: bva1500.thresholdDiscountKurus === 22500 && bva1500.thresholdTier === 'TIER_15'
  });

  // 4. BVA-04
  const bva3000 = evaluateCart({
    items: [{ productId: 'PRD-12', quantity: 2 }],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'BVA-04',
    technique: 'Sınır Değer',
    scenario: 'Sepet = 3.000,00 TL (3. barem %20 sınırı)',
    expected: 'Barem = 600,00 TL (%20)',
    actual: `Barem = ${formatTL(bva3000.thresholdDiscountKurus)} (%${bva3000.thresholdPercent})`,
    passed: bva3000.thresholdDiscountKurus === 60000 && bva3000.thresholdTier === 'TIER_20'
  });

  // 5. BVA-05
  const bvaCap = evaluateCart({
    items: [{ productId: 'PRD-07', quantity: 2 }],
    products: products.map((p) => (p.id === 'PRD-07' ? { ...p, stock: 5 } : p)),
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'BVA-05',
    technique: 'Sınır Değer',
    scenario: 'Sepet = 5.000,00 TL (%20 barem tavanı = 750 TL)',
    expected: 'Barem = 750,00 TL',
    actual: `Barem = ${formatTL(bvaCap.thresholdDiscountKurus)}`,
    passed: bvaCap.thresholdDiscountKurus === 75000
  });

  // 6. BVA-06
  const buy3 = evaluateCart({
    items: [{ productId: 'PRD-04', quantity: 3 }],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'BVA-06',
    technique: 'Kademe + Sınır',
    scenario: '3× PRD-04 -> 750 - 250 = 500 TL -> %10 barem',
    expected: '3Al2Öde: 250 TL, Barem: 50 TL, Kargo: 49,90 TL',
    actual: `3Al2Öde: ${formatTL(buy3.buy3Pay2DiscountKurus)}, Barem: ${formatTL(
      buy3.thresholdDiscountKurus
    )}, Kargo: ${formatTL(buy3.shippingCostKurus)}`,
    passed:
      buy3.buy3Pay2DiscountKurus === 25000 &&
      buy3.thresholdDiscountKurus === 5000 &&
      buy3.shippingCostKurus === 4990
  });

  // 7. BVA-07
  const shipBelow = evaluateCart({
    items: [
      { productId: 'PRD-02', quantity: 1 },
      { productId: 'PRD-04', quantity: 1 },
      { productId: 'PRD-09', quantity: 4 }
    ],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'BVA-07',
    technique: 'Sınır Değer',
    scenario: 'Net ürün toplamı = 742,50 TL (< 750 TL)',
    expected: 'Kargo = 49,90 TL',
    actual: `Net: ${formatTL(shipBelow.itemsNetTotalKurus)}, Kargo: ${formatTL(
      shipBelow.shippingCostKurus
    )}`,
    passed: shipBelow.itemsNetTotalKurus === 74250 && shipBelow.shippingCostKurus === 4990
  });

  // 8. CD-01
  const conflictBuy3 = evaluateCart({
    items: [
      { productId: 'PRD-05', quantity: 1 },
      { productId: 'PRD-04', quantity: 3 }
    ],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'CD-01',
    technique: 'Çakışma Çözümü',
    scenario: 'PRD-05 + 3× PRD-04 (250 TL 3Al2Öde vs 187,50 TL Paket)',
    expected: 'BUY_3_PAY_2 seçilir (250,00 TL)',
    actual: `${conflictBuy3.conflictResolutions[0]?.selectedCampaign ?? 'YOK'} (${formatTL(
      conflictBuy3.productCampaignDiscountKurus
    )})`,
    passed:
      conflictBuy3.conflictResolutions[0]?.selectedCampaign === 'BUY_3_PAY_2' &&
      conflictBuy3.productCampaignDiscountKurus === 25000
  });

  // 9. CD-02
  const conflictBundle = evaluateCart({
    items: [
      { productId: 'PRD-05', quantity: 1 },
      { productId: 'PRD-04', quantity: 5 }
    ],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'CD-02',
    technique: 'Çakışma Çözümü',
    scenario: 'PRD-05 + 5× PRD-04 (250 TL 3Al2Öde vs 312,50 TL Paket)',
    expected: 'BUNDLE seçilir (312,50 TL)',
    actual: `${conflictBundle.conflictResolutions[0]?.selectedCampaign ?? 'YOK'} (${formatTL(
      conflictBundle.productCampaignDiscountKurus
    )})`,
    passed:
      conflictBundle.conflictResolutions[0]?.selectedCampaign === 'BUNDLE' &&
      conflictBundle.productCampaignDiscountKurus === 31250
  });

  // 10. CD-03
  const workBundle = evaluateCart({
    items: [
      { productId: 'PRD-10', quantity: 1 },
      { productId: 'PRD-11', quantity: 1 }
    ],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'CD-03',
    technique: 'Çapraz Paket',
    scenario: 'PRD-10 (900) + PRD-11 (600) -> Mouse %30 (180 TL) + %10 Barem (132 TL)',
    expected: 'Paket: 180 TL, Net: 1.188 TL',
    actual: `Paket: ${formatTL(workBundle.bundleDiscountKurus)}, Net: ${formatTL(
      workBundle.itemsNetTotalKurus
    )}`,
    passed: workBundle.bundleDiscountKurus === 18000 && workBundle.itemsNetTotalKurus === 118800
  });

  // 11. SEG-01
  const studentRes = evaluateCart({
    items: [{ productId: 'PRD-02', quantity: 1 }],
    products,
    coupons,
    activeCouponCode: null,
    customer: { tier: 'STUDENT' },
    now
  }).evaluation;
  results.push({
    id: 'SEG-01',
    technique: 'Segment Kuralı',
    scenario: 'Öğrenci segmenti + 500 TL Elektronik (450 -> %5 = 22,50 TL)',
    expected: 'Segment indirimi = 22,50 TL',
    actual: `Segment indirimi = ${formatTL(studentRes.segmentDiscountKurus)}`,
    passed: studentRes.segmentDiscountKurus === 2250
  });

  // 12. SEG-02
  const vipRes = evaluateCart({
    items: [{ productId: 'PRD-01', quantity: 1 }],
    products,
    coupons,
    activeCouponCode: null,
    customer: { tier: 'VIP' },
    now
  }).evaluation;
  results.push({
    id: 'SEG-02',
    technique: 'Segment Kuralı',
    scenario: 'VIP segmenti + 499,99 TL (≥ 300 TL VIP kargo sınırı)',
    expected: 'Kargo = 0,00 TL, Puan = 25,00 TL',
    actual: `Kargo: ${formatTL(vipRes.shippingCostKurus)}, Puan: ${formatTL(
      vipRes.earnedLoyaltyPointsKurus
    )}`,
    passed: vipRes.shippingCostKurus === 0 && vipRes.earnedLoyaltyPointsKurus === 2500
  });

  // 13. LOY-01
  const loyRes = evaluateCart({
    items: [{ productId: 'PRD-01', quantity: 1 }],
    products,
    coupons,
    activeCouponCode: null,
    customer: { useLoyaltyPoints: true, walletBalanceKurus: 12000 },
    now
  }).evaluation;
  results.push({
    id: 'LOY-01',
    technique: 'Sadakat Cüzdanı',
    scenario: '499,99 TL sepette 120,00 TL SepetPuan kullanımı',
    expected: 'Genel toplam = 429,89 TL',
    actual: `Genel toplam = ${formatTL(loyRes.grandTotalKurus)}`,
    passed: loyRes.loyaltyPointsUsedKurus === 12000 && loyRes.grandTotalKurus === 42989
  });

  // 14. VAT-01: %0 + %10 + %20 KDV ayrıştırması
  const vatRes = evaluateCart({
    items: [
      { productId: 'PRD-68', quantity: 1 }, // %0 Kitap (420 TL)
      { productId: 'PRD-06', quantity: 1 }, // %10 Kırtasiye (120 TL)
      { productId: 'PRD-02', quantity: 1 } // %20 Elektronik (500 TL)
    ],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  const vatSumMatches =
    vatRes.taxBreakdown.reduce((s, t) => s + t.grossTotalKurus, 0) === vatRes.itemsNetTotalKurus &&
    vatRes.taxBreakdown.every((t) => t.netBaseKurus + t.vatAmountKurus === t.grossTotalKurus) &&
    vatRes.taxBreakdown.find((t) => t.vatRate === 0)?.vatAmountKurus === 0;
  results.push({
    id: 'VAT-01',
    technique: 'KDV Dağıtımı',
    scenario: 'Karma %0 (Kitap) + %10 (Kırtasiye) + %20 (Elektronik) kuruşsuz KDV ayrıştırması',
    expected: '3 KDV grubu, 0 kuruş sapma, Kitap KDV = 0 TL',
    actual: vatSumMatches
      ? `Doğrulandı (3 grup, Toplam KDV: ${formatTL(vatRes.totalVatKurus)})`
      : 'Sapma var',
    passed: vatSumMatches && vatRes.taxBreakdown.length === 3
  });

  // 15. VAR-01: Varyant fiyat farkı & ayrı satır
  const varRes = evaluateCart({
    items: [
      { productId: 'PRD-13', variantId: '128-BLK', quantity: 1 },
      { productId: 'PRD-13', variantId: '256-TIT', quantity: 1 }
    ],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'VAR-01',
    technique: 'Varyant Motoru',
    scenario: 'PRD-13 iki farklı kapasite varyantı (+3.500 TL fark) ayrı sepet satırı olarak eklenir',
    expected: '2 satır, Brüt = 73.498,00 TL',
    actual: `${varRes.uniqueProductCount} satır, Brüt = ${formatTL(varRes.grossSubtotalKurus)}`,
    passed: varRes.uniqueProductCount === 2 && varRes.grossSubtotalKurus === 7349800
  });

  // 16. VAR-02: %10 KDV Giyim varyantlı 3 Al 2 Öde
  const giyimRes = evaluateCart({
    items: [{ productId: 'PRD-62', variantId: 'XL-SYH', quantity: 3 }], // 1299 + 50 = 1349 TL × 3 -> 1 bedava (1349 TL)
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'VAR-02',
    technique: 'Varyant + 3Al2Öde',
    scenario: '3× PRD-62 (XL · Siyah = 1.349 TL, %10 KDV) -> 1 adet bedava',
    expected: '3Al2Öde = 1.349,00 TL, KDV Oranı = %10',
    actual: `3Al2Öde = ${formatTL(giyimRes.buy3Pay2DiscountKurus)}, KDV = %${giyimRes.taxBreakdown[0]?.vatRate}`,
    passed: giyimRes.buy3Pay2DiscountKurus === 134900 && giyimRes.taxBreakdown[0]?.vatRate === 10
  });

  // 17. KITAP-01: KITAP30 kategori kuponu
  const kitapCoupon = tryApplyCoupon({
    rawCode: 'KITAP30',
    items: [{ productId: 'PRD-68', quantity: 1 }], // 420 TL >= 250 TL min
    products,
    coupons,
    existingCouponCode: null,
    now
  });
  results.push({
    id: 'CAT-01',
    technique: 'Kategori Kuponu',
    scenario: 'PRD-68 Kitap (420 TL, %0 KDV) üzerine KITAP30 (%30) uygulama',
    expected: 'Geçerli (126,00 TL indirim)',
    actual: kitapCoupon.valid ? `Geçerli (${formatTL(kitapCoupon.discountKurus)})` : kitapCoupon.code,
    passed: kitapCoupon.valid && kitapCoupon.discountKurus === 12600
  });

  // 18. DT-01
  const twoCoupons = tryApplyCoupon({
    rawCode: 'YUZDE15',
    items: [{ productId: 'PRD-02', quantity: 1 }],
    products,
    coupons,
    existingCouponCode: 'HOSGELDIN50',
    now
  });
  results.push({
    id: 'DT-01',
    technique: 'Karar Tablosu',
    scenario: 'Sepette HOSGELDIN50 varken YUZDE15 uygulama',
    expected: 'COUPON_ALREADY_APPLIED',
    actual: twoCoupons.valid ? 'GEÇERLİ' : twoCoupons.code,
    passed: !twoCoupons.valid && twoCoupons.code === 'COUPON_ALREADY_APPLIED'
  });

  // 19. DT-02
  const nonStackable = tryApplyCoupon({
    rawCode: 'OZEL100',
    items: [{ productId: 'PRD-02', quantity: 1 }],
    products,
    coupons,
    existingCouponCode: null,
    now
  });
  results.push({
    id: 'DT-02',
    technique: 'Karar Tablosu',
    scenario: '500 TL %10 aktifken OZEL100 uygulama',
    expected: 'COUPON_NOT_COMBINABLE_WITH_CAMPAIGNS',
    actual: nonStackable.valid ? 'GEÇERLİ' : nonStackable.code,
    passed: !nonStackable.valid && nonStackable.code === 'COUPON_NOT_COMBINABLE_WITH_CAMPAIGNS'
  });

  // 20. DT-03
  const ozelOk = tryApplyCoupon({
    rawCode: 'ozel100',
    items: [{ productId: 'PRD-01', quantity: 1 }],
    products,
    coupons,
    existingCouponCode: null,
    now
  });
  results.push({
    id: 'DT-03',
    technique: 'Karar Tablosu',
    scenario: 'Kampanyasız 499,99 TL sepette "ozel100" uygulama',
    expected: 'Geçerli (100,00 TL)',
    actual: ozelOk.valid ? `Geçerli (${formatTL(ozelOk.discountKurus)})` : ozelOk.code,
    passed: ozelOk.valid && ozelOk.discountKurus === 10000
  });

  // 21. DT-04
  const expired = tryApplyCoupon({
    rawCode: 'ESKIKUPON100',
    items: [{ productId: 'PRD-02', quantity: 1 }],
    products,
    coupons,
    existingCouponCode: null,
    now
  });
  results.push({
    id: 'DT-04',
    technique: 'Karar Tablosu',
    scenario: '2026-12-11 tarihinde ESKIKUPON100 (SKT 2026-05-01) uygulama',
    expected: 'COUPON_EXPIRED',
    actual: expired.valid ? 'GEÇERLİ' : expired.code,
    passed: !expired.valid && expired.code === 'COUPON_EXPIRED'
  });

  // 22. DT-05
  const notStarted = tryApplyCoupon({
    rawCode: 'YAZ2027',
    items: [{ productId: 'PRD-02', quantity: 1 }],
    products,
    coupons,
    existingCouponCode: null,
    now
  });
  results.push({
    id: 'DT-05',
    technique: 'Karar Tablosu',
    scenario: '2026-12-11 tarihinde YAZ2027 (Başlangıç 2027-06-01) uygulama',
    expected: 'COUPON_NOT_STARTED',
    actual: notStarted.valid ? 'GEÇERLİ' : notStarted.code,
    passed: !notStarted.valid && notStarted.code === 'COUPON_NOT_STARTED'
  });

  // 23. DT-06
  const yaz2027Future = tryApplyCoupon({
    rawCode: 'YAZ2027',
    items: [{ productId: 'PRD-02', quantity: 1 }],
    products,
    coupons,
    existingCouponCode: null,
    now: new Date('2027-07-01T12:00:00.000Z')
  });
  results.push({
    id: 'DT-06',
    technique: 'Zaman Makinesi',
    scenario: 'Tarih 2027-07-01 yapıldığında YAZ2027 (%25) uygulanması',
    expected: 'Geçerli (%25 -> 112,50 TL)',
    actual: yaz2027Future.valid ? `Geçerli (${formatTL(yaz2027Future.discountKurus)})` : yaz2027Future.code,
    passed: yaz2027Future.valid && yaz2027Future.discountKurus === 11250
  });

  // 24. DT-07
  const vipRestricted = tryApplyCoupon({
    rawCode: 'VIP250',
    items: [{ productId: 'PRD-12', quantity: 1 }],
    products,
    coupons,
    existingCouponCode: null,
    customer: { tier: 'STANDARD' },
    now
  });
  results.push({
    id: 'DT-07',
    technique: 'Karar Tablosu',
    scenario: 'Standart müşteride VIP250 kuponu denemesi',
    expected: 'COUPON_TIER_RESTRICTED',
    actual: vipRestricted.valid ? 'GEÇERLİ' : vipRestricted.code,
    passed: !vipRestricted.valid && vipRestricted.code === 'COUPON_TIER_RESTRICTED'
  });

  // 25. DT-08
  const firstOrderFail = tryApplyCoupon({
    rawCode: 'ILKSIPARIS60',
    items: [{ productId: 'PRD-02', quantity: 1 }],
    products,
    coupons,
    existingCouponCode: null,
    customer: { completedOrderCount: 1 },
    now
  });
  results.push({
    id: 'DT-08',
    technique: 'Karar Tablosu',
    scenario: 'Daha önce 1 siparişi olan müşteride ILKSIPARIS60 denemesi',
    expected: 'COUPON_FIRST_ORDER_ONLY',
    actual: firstOrderFail.valid ? 'GEÇERLİ' : firstOrderFail.code,
    passed: !firstOrderFail.valid && firstOrderFail.code === 'COUPON_FIRST_ORDER_ONLY'
  });

  // 26. DT-09
  const minItemsFail = tryApplyCoupon({
    rawCode: 'KAMPUS100',
    items: [{ productId: 'PRD-02', quantity: 1 }],
    products,
    coupons,
    existingCouponCode: null,
    customer: { tier: 'STUDENT' },
    now
  });
  results.push({
    id: 'DT-09',
    technique: 'Karar Tablosu',
    scenario: 'Öğrenci segmentinde 1 adet ürünle KAMPUS100 (min 2 adet) denemesi',
    expected: 'COUPON_MIN_ITEMS_NOT_MET',
    actual: minItemsFail.valid ? 'GEÇERLİ' : minItemsFail.code,
    passed: !minItemsFail.valid && minItemsFail.code === 'COUPON_MIN_ITEMS_NOT_MET'
  });

  // 27. BND-04 (Kahve paketi)
  const coffeeBundle = evaluateCart({
    items: [
      { productId: 'PRD-56', quantity: 1 },
      { productId: 'PRD-57', quantity: 1 }
    ],
    products,
    coupons,
    activeCouponCode: null,
    now
  }).evaluation;
  results.push({
    id: 'BND-04',
    technique: 'Çapraz Paket',
    scenario: 'PRD-56 (7.499 TL) + PRD-57 (1.600 TL) -> Süt Köpürtücü %25 (400 TL)',
    expected: 'Paket indirimi = 400,00 TL',
    actual: `Paket indirimi = ${formatTL(coffeeBundle.bundleDiscountKurus)}`,
    passed: coffeeBundle.bundleDiscountKurus === 40000
  });

  // 28. ST-01
  const autoRemoved = evaluateCart({
    items: [{ productId: 'PRD-06', quantity: 1 }],
    products,
    coupons,
    activeCouponCode: 'HOSGELDIN50',
    now
  });
  results.push({
    id: 'ST-01',
    technique: 'Durum Geçişi',
    scenario: 'HOSGELDIN50 varken sepet 120 TL’ye düşünce kuponun otomatik düşmesi',
    expected: 'Otomatik kaldırılır + uyarı',
    actual:
      autoRemoved.resolvedActiveCouponCode === null && autoRemoved.evaluation.warnings.length > 0
        ? 'Otomatik Kaldırıldı'
        : 'Hala Aktif',
    passed:
      autoRemoved.resolvedActiveCouponCode === null && autoRemoved.evaluation.warnings.length === 1
  });

  return results;
}

const DECISION_TABLE_ROWS = [
  { rule: 'R1', c1: 'Evet', c2: 'Yok', c3: 'Evet', c4: 'Evet', c5: 'Evet', c6: 'Evet', outcome: 'Kupon uygulanır (200)' },
  { rule: 'R2', c1: 'Hayır', c2: '-', c3: '-', c4: '-', c5: '-', c6: '-', outcome: 'EMPTY_CART (400)' },
  { rule: 'R3', c1: 'Evet', c2: 'Var', c3: '-', c4: '-', c5: '-', c6: '-', outcome: 'COUPON_ALREADY_APPLIED (409)' },
  { rule: 'R4', c1: 'Evet', c2: 'Yok', c3: 'Hayır', c4: '-', c5: '-', c6: '-', outcome: 'EXPIRED / NOT_STARTED / INACTIVE / LIMIT (409)' },
  { rule: 'R5', c1: 'Evet', c2: 'Yok', c3: 'Evet', c4: 'Hayır (Segment/İlk Sipariş)', c5: '-', c6: '-', outcome: 'TIER_RESTRICTED / FIRST_ORDER_ONLY (409)' },
  { rule: 'R6', c1: 'Evet', c2: 'Yok', c3: 'Evet', c4: 'Evet', c5: 'Hayır (Birleşmez)', c6: '-', outcome: 'NOT_COMBINABLE_WITH_CAMPAIGNS (409)' },
  { rule: 'R7', c1: 'Evet', c2: 'Yok', c3: 'Evet', c4: 'Evet', c5: 'Evet', c6: 'Hayır (Tutar/Adet/Kategori)', outcome: 'MIN_AMOUNT / MIN_ITEMS / CATEGORY (409)' }
];

export function QaInspectorTab({
  cart,
  systemTime,
  simulatedTime,
  onSetSimulatedTime
}: QaInspectorTabProps) {
  const [testResults, setTestResults] = useState<SelfTestResult[] | null>(null);
  const [customDateInput, setCustomDateInput] = useState('2027-07-01');

  const passedCount = testResults ? testResults.filter((r) => r.passed).length : 0;

  const handleDownloadMarkdown = () => {
    const rows = testResults ?? runBuiltInSelfTests();
    const lines = [
      '# SepetLab v3.0 — Otomatik Sınama Raporu',
      '',
      `- Rapor Tarihi: ${new Date().toISOString()}`,
      `- Aktif Sistem Saati: ${systemTime}`,
      `- Başarı Oranı: ${rows.filter((r) => r.passed).length} / ${rows.length}`,
      '',
      '| ID | Teknik | Senaryo | Beklenen | Gerçekleşen | Durum |',
      '| --- | --- | --- | --- | --- | --- |',
      ...rows.map(
        (r) =>
          `| ${r.id} | ${r.technique} | ${r.scenario} | ${r.expected} | ${r.actual} | ${
            r.passed ? 'GEÇTİ' : 'KALDI'
          } |`
      )
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sepetlab-v3-test-raporu.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="qa-grid" data-testid="qa-inspector">
      <section className="panel">
        <div className="panel-header" style={{ marginBottom: 12 }}>
          <h2>
            <Clock size={18} color="var(--primary)" /> Zaman Makinesi (Tarih Simülatörü)
          </h2>
          <span className="tag tag-test mono">
            Aktif Tarih: {systemTime.slice(0, 10)} {simulatedTime ? '(Simüle)' : '(Gerçek)'}
          </span>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          Kuponların başlangıç ve son kullanma tarihlerini (<code>ESKIKUPON100</code>, <code>YAZ2027</code>) canlı mağazada sınamak için sunucu saatini ileri/geri alabilirsiniz.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="wallet-chip"
            onClick={() => void onSetSimulatedTime('2026-04-01T12:00:00.000Z')}
            data-testid="time-2026-04"
          >
            ⏪ 2026-04-01 (ESKIKUPON100 Aktif!)
          </button>
          <button
            type="button"
            className="wallet-chip"
            onClick={() => void onSetSimulatedTime('2027-07-01T12:00:00.000Z')}
            data-testid="time-2027-07"
          >
            ⏩ 2027-07-01 (YAZ2027 Aktif!)
          </button>
          <button
            type="button"
            className="wallet-chip"
            onClick={() => void onSetSimulatedTime(null)}
            data-testid="time-reset"
          >
            🕒 Gerçek Zamana Dön
          </button>

          <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
            <input
              type="date"
              className="select-input mono"
              value={customDateInput}
              onChange={(e) => setCustomDateInput(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => void onSetSimulatedTime(`${customDateInput}T12:00:00.000Z`)}
            >
              Tarihe Git
            </button>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header" style={{ marginBottom: 14 }}>
          <h2>
            <ShieldAlert size={18} color="var(--primary)" /> 8 Aşamalı Canlı Kural &amp; Çakışma İzleyici
          </h2>
          <span className="tag tag-test mono">Toplam: {formatTL(cart.grandTotalKurus)}</span>
        </div>

        <div className="trace-list">
          {cart.appliedRules.map((rule) => (
            <div key={rule.ruleId} className={`trace-card ${rule.applied ? 'applied' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span className="tag tag-category">Aşama {rule.stage}</span>
                <span className={`tag ${rule.applied ? 'tag-promo' : 'tag-warn'}`}>
                  {rule.applied ? 'Uygulandı' : 'Pasif'}
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 4 }}>{rule.name}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{rule.reason}</div>
              <div className="mono" style={{ marginTop: 8, fontWeight: 700, fontSize: '0.82rem' }}>
                Etki: {rule.impactKurus >= 0 ? formatTL(rule.impactKurus) : `-${formatTL(Math.abs(rule.impactKurus))}`}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header" style={{ marginBottom: 14 }}>
          <h2>
            <Table2 size={18} color="var(--primary)" /> Genişletilmiş Kupon Karar Tablosu (14 Adım)
          </h2>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kural</th>
                <th>C1: Sepet Dolu</th>
                <th>C2: Mevcut Kupon</th>
                <th>C3: Aktif/Tarih/Limit</th>
                <th>C4: Segment/İlk Sipariş</th>
                <th>C5: Kampanya Uyumu</th>
                <th>C6: Tutar/Adet/Kat.</th>
                <th>Beklenen Eylem</th>
              </tr>
            </thead>
            <tbody>
              {DECISION_TABLE_ROWS.map((row) => (
                <tr key={row.rule}>
                  <td className="mono">
                    <strong>{row.rule}</strong>
                  </td>
                  <td>{row.c1}</td>
                  <td>{row.c2}</td>
                  <td>{row.c3}</td>
                  <td>{row.c4}</td>
                  <td>{row.c5}</td>
                  <td>{row.c6}</td>
                  <td className="mono">{row.outcome}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header" style={{ marginBottom: 14 }}>
          <h2>
            <CheckCircle2 size={18} color="var(--emerald)" /> Etkileşimli Sınama Laboratuvarı (28 Senaryo)
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleDownloadMarkdown}
              data-testid="download-report-btn"
            >
              <Download size={14} /> Rapor İndir (.md)
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setTestResults(runBuiltInSelfTests())}
              data-testid="run-self-tests-btn"
            >
              <Play size={14} /> 28 Senaryoyu Çalıştır
            </button>
          </div>
        </div>

        {!testResults ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Tüm v3.0 BVA, Best-Deal Çakışma, Varyant, %0/%10/%20 KDV, Segment, Sadakat Puanı, Zaman Makinesi ve Karar Tablosu senaryolarını çalıştırmak için <strong>"28 Senaryoyu Çalıştır"</strong> butonuna tıklayın.
          </div>
        ) : (
          <>
            <div className="toast-banner success" style={{ marginBottom: 12 }}>
              <span>
                Sonuç: <strong>{passedCount} / {testResults.length}</strong> senaryo başarıyla geçti.
              </span>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Teknik</th>
                    <th>Test Senaryosu</th>
                    <th>Beklenen Sonuç</th>
                    <th>Gerçekleşen Sonuç</th>
                    <th>Durum</th>
                  </tr>
                </thead>
                <tbody>
                  {testResults.map((t) => (
                    <tr key={t.id}>
                      <td className="mono">
                        <strong>{t.id}</strong>
                      </td>
                      <td>{t.technique}</td>
                      <td>{t.scenario}</td>
                      <td className="mono">{t.expected}</td>
                      <td className="mono">{t.actual}</td>
                      <td>
                        <span className={`tag ${t.passed ? 'tag-promo' : 'tag-danger'}`}>
                          {t.passed ? 'GEÇTİ' : 'KALDI'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
