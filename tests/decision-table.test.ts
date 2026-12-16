import { describe, expect, it } from 'vitest';
import { evaluateCart, recommendCoupons, tryApplyCoupon } from '../src/shared/rules-engine.js';
import { createInitialCoupons, createInitialProducts } from '../src/shared/seed-data.js';

const NOW = new Date('2026-12-11T12:00:00.000Z');

describe('Karar Tablosu, Best-Deal Çakışma Çözümü ve Akıllı Öneri Testleri', () => {
  it('Best-Deal Çakışma Çözümü: PRD-05 + PRD-04 kaleminde 3 Al 2 Öde vs Paket %25 üst üste binmez, yüksek olan seçilir', () => {
    const products = createInitialProducts();
    const coupons = createInitialCoupons();

    // 1 adet PRD-04 + PRD-05 -> sadece Paket (%25 of 250 = 62,50 TL)
    const bundleOnly = evaluateCart({
      items: [
        { productId: 'PRD-05', quantity: 1 },
        { productId: 'PRD-04', quantity: 1 }
      ],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(bundleOnly.bundleDiscountKurus).toBe(6250);
    expect(bundleOnly.buy3Pay2DiscountKurus).toBe(0);
    expect(bundleOnly.conflictResolutions).toHaveLength(0);

    // 3 adet PRD-04 + PRD-05 -> 3 Al 2 Öde (250 TL) vs Paket (187,50 TL) -> 3 Al 2 Öde seçilir
    const buy3Wins = evaluateCart({
      items: [
        { productId: 'PRD-05', quantity: 1 },
        { productId: 'PRD-04', quantity: 3 }
      ],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(buy3Wins.buy3Pay2DiscountKurus).toBe(25000);
    expect(buy3Wins.bundleDiscountKurus).toBe(0);
    expect(buy3Wins.conflictResolutions[0]?.selectedCampaign).toBe('BUY_3_PAY_2');

    // 5 adet PRD-04 + PRD-05 -> 3 Al 2 Öde (250 TL) vs Paket (312,50 TL) -> Paket seçilir
    const bundleWins = evaluateCart({
      items: [
        { productId: 'PRD-05', quantity: 1 },
        { productId: 'PRD-04', quantity: 5 }
      ],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(bundleWins.buy3Pay2DiscountKurus).toBe(0);
    expect(bundleWins.bundleDiscountKurus).toBe(31250);
    expect(bundleWins.conflictResolutions[0]?.selectedCampaign).toBe('BUNDLE');
  });

  it('BND-WORK: PRD-10 + PRD-11 sepetteyken Mouse’a %30 paket indirimi uygulanır', () => {
    const products = createInitialProducts();
    const coupons = createInitialCoupons();

    const res = evaluateCart({
      items: [
        { productId: 'PRD-10', quantity: 1 },
        { productId: 'PRD-11', quantity: 1 }
      ],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(res.bundleDiscountKurus).toBe(18000);
    expect(res.afterProductCampaignsTotalKurus).toBe(132000);
    expect(res.thresholdDiscountKurus).toBe(13200);
    expect(res.itemsNetTotalKurus).toBe(118800);
  });

  it('Tek kupon, pasif, tarih, limit, kampanya birleşmezliği ve kategori karar kuralları', () => {
    const products = createInitialProducts();
    const coupons = createInitialCoupons();

    const empty = tryApplyCoupon({
      rawCode: 'HOSGELDIN50',
      items: [],
      products,
      coupons,
      existingCouponCode: null,
      now: NOW
    });
    expect(!empty.valid && empty.code).toBe('EMPTY_CART');

    const twoCoupons = tryApplyCoupon({
      rawCode: 'YUZDE15',
      items: [{ productId: 'PRD-02', quantity: 1 }],
      products,
      coupons,
      existingCouponCode: 'HOSGELDIN50',
      now: NOW
    });
    expect(!twoCoupons.valid && twoCoupons.code).toBe('COUPON_ALREADY_APPLIED');

    const ozelBlocked = tryApplyCoupon({
      rawCode: 'OZEL100',
      items: [{ productId: 'PRD-02', quantity: 1 }],
      products,
      coupons,
      existingCouponCode: null,
      now: NOW
    });
    expect(!ozelBlocked.valid && ozelBlocked.code).toBe('COUPON_NOT_COMBINABLE_WITH_CAMPAIGNS');

    const ozelOk = tryApplyCoupon({
      rawCode: 'ozel100',
      items: [{ productId: 'PRD-01', quantity: 1 }],
      products,
      coupons,
      existingCouponCode: null,
      now: NOW
    });
    expect(ozelOk.valid && ozelOk.discountKurus).toBe(10000);

    const wrongCat = tryApplyCoupon({
      rawCode: 'ELEKTRONIK20',
      items: [{ productId: 'PRD-06', quantity: 4 }],
      products,
      coupons,
      existingCouponCode: null,
      now: NOW
    });
    expect(!wrongCat.valid && wrongCat.code).toBe('COUPON_CATEGORY_NOT_APPLICABLE');
  });

  it('Üyelik segmenti (VIP250), ilk sipariş (ILKSIPARIS60) ve min ürün adedi (KAMPUS100) kuralları', () => {
    const products = createInitialProducts();
    const coupons = createInitialCoupons();

    // VIP250 standart müşteriye kapalı, VIP'e açık
    const stdVip = tryApplyCoupon({
      rawCode: 'VIP250',
      items: [{ productId: 'PRD-12', quantity: 1 }],
      products,
      coupons,
      existingCouponCode: null,
      customer: { tier: 'STANDARD' },
      now: NOW
    });
    expect(!stdVip.valid && stdVip.code).toBe('COUPON_TIER_RESTRICTED');

    const vipOk = tryApplyCoupon({
      rawCode: 'VIP250',
      items: [{ productId: 'PRD-12', quantity: 1 }],
      products,
      coupons,
      existingCouponCode: null,
      customer: { tier: 'VIP' },
      now: NOW
    });
    expect(vipOk.valid && vipOk.discountKurus).toBe(25000);

    // ILKSIPARIS60 ikinci siparişte reddedilir
    const secondOrder = tryApplyCoupon({
      rawCode: 'ILKSIPARIS60',
      items: [{ productId: 'PRD-02', quantity: 1 }],
      products,
      coupons,
      existingCouponCode: null,
      customer: { completedOrderCount: 1 },
      now: NOW
    });
    expect(!secondOrder.valid && secondOrder.code).toBe('COUPON_FIRST_ORDER_ONLY');

    // KAMPUS100 minItemCount: 2
    const campusOneItem = tryApplyCoupon({
      rawCode: 'KAMPUS100',
      items: [{ productId: 'PRD-02', quantity: 1 }],
      products,
      coupons,
      existingCouponCode: null,
      customer: { tier: 'STUDENT' },
      now: NOW
    });
    expect(!campusOneItem.valid && campusOneItem.code).toBe('COUPON_MIN_ITEMS_NOT_MET');

    const campusTwoItems = tryApplyCoupon({
      rawCode: 'KAMPUS100',
      items: [
        { productId: 'PRD-02', quantity: 1 },
        { productId: 'PRD-06', quantity: 1 }
      ],
      products,
      coupons,
      existingCouponCode: null,
      customer: { tier: 'STUDENT' },
      now: NOW
    });
    expect(campusTwoItems.valid && campusTwoItems.discountKurus).toBe(10000);
  });

  it('Akıllı Kupon Öneri Asistanı en yüksek indirimi sağlayan kuponu isBest olarak işaretler', () => {
    const products = createInitialProducts();
    const coupons = createInitialCoupons();

    // VIP müşteri + PRD-12 (1500 TL -> %15 = 1275 TL net): VIP250 (250 TL) en iyi kupon olmalı!
    const recs = recommendCoupons({
      items: [{ productId: 'PRD-12', quantity: 1 }],
      products,
      coupons,
      customer: { tier: 'VIP' },
      now: NOW
    });

    const best = recs.find((r) => r.isBest);
    expect(best?.code).toBe('VIP250');
    expect(best?.estimatedSavingsKurus).toBe(25000);
  });
});
