import { describe, expect, it } from 'vitest';
import { EcommerceStore, StoreError } from '../src/server/store.js';
import { evaluateCart, tryApplyCoupon } from '../src/shared/rules-engine.js';
import { createInitialCoupons, createInitialProducts } from '../src/shared/seed-data.js';

const NOW = new Date('2026-12-11T12:00:00.000Z');

describe('Sınır Değer Analizi (BVA) ve Denklik Payları (EP) v2.0', () => {
  it('Kademeli Sepet Baremi sınırları: 499,99 (%0), 500,00 (%10), 1.499,99 (%10), 1.500,00 (%15), 3.000,00 (%20), maks 750 TL', () => {
    const baseProducts = createInitialProducts();
    const coupons = createInitialCoupons();

    const p149999 = {
      id: 'P-149999',
      name: '1499.99',
      brand: 'TestBrand',
      description: 'Test',
      category: 'Elektronik' as const,
      priceKurus: 149999,
      stock: 5,
      isBuy3Pay2: false,
      vatRate: 20 as const,
      rating: 5,
      reviewCount: 0
    };
    const p299999 = {
      id: 'P-299999',
      name: '2999.99',
      brand: 'TestBrand',
      description: 'Test',
      category: 'Elektronik' as const,
      priceKurus: 299999,
      stock: 5,
      isBuy3Pay2: false,
      vatRate: 20 as const,
      rating: 5,
      reviewCount: 0
    };
    const products = [...baseProducts, p149999, p299999];

    const r499 = evaluateCart({
      items: [{ productId: 'PRD-01', quantity: 1 }],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(r499.thresholdTier).toBe('NONE');
    expect(r499.thresholdDiscountKurus).toBe(0);

    const r500 = evaluateCart({
      items: [{ productId: 'PRD-02', quantity: 1 }],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(r500.thresholdTier).toBe('TIER_10');
    expect(r500.thresholdDiscountKurus).toBe(5000);

    const r1499 = evaluateCart({
      items: [{ productId: 'P-149999', quantity: 1 }],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(r1499.thresholdTier).toBe('TIER_10');

    const r1500 = evaluateCart({
      items: [{ productId: 'PRD-12', quantity: 1 }],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(r1500.thresholdTier).toBe('TIER_15');
    expect(r1500.thresholdDiscountKurus).toBe(22500);

    const r2999 = evaluateCart({
      items: [{ productId: 'P-299999', quantity: 1 }],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(r2999.thresholdTier).toBe('TIER_15');

    const r3000 = evaluateCart({
      items: [{ productId: 'PRD-12', quantity: 2 }],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(r3000.thresholdTier).toBe('TIER_20');
    expect(r3000.thresholdDiscountKurus).toBe(60000);

    // 5.000 TL %20 = 1.000 TL -> tavan 750 TL (75000 kr)
    const r5000 = evaluateCart({
      items: [{ productId: 'PRD-07', quantity: 2 }],
      products: products.map((p) => (p.id === 'PRD-07' ? { ...p, stock: 5 } : p)),
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(r5000.thresholdTier).toBe('TIER_20');
    expect(r5000.thresholdDiscountKurus).toBe(75000);
  });

  it('3 Al 2 Öde miktar sınırları: 1..6 adet ve 3× PRD-04 sınır geçişi', () => {
    const products = createInitialProducts();
    const coupons = createInitialCoupons();

    const cases = [
      { qty: 1, expectedFree: 0 },
      { qty: 2, expectedFree: 0 },
      { qty: 3, expectedFree: 1 },
      { qty: 4, expectedFree: 1 },
      { qty: 5, expectedFree: 1 },
      { qty: 6, expectedFree: 2 }
    ];

    for (const c of cases) {
      const res = evaluateCart({
        items: [{ productId: 'PRD-03', quantity: c.qty }],
        products,
        coupons,
        activeCouponCode: null,
        now: NOW
      }).evaluation;
      expect(res.items[0]?.freeUnits).toBe(c.expectedFree);
    }

    const prd04x3 = evaluateCart({
      items: [{ productId: 'PRD-04', quantity: 3 }],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    }).evaluation;
    expect(prd04x3.afterProductCampaignsTotalKurus).toBe(50000);
    expect(prd04x3.thresholdDiscountKurus).toBe(5000);
    expect(prd04x3.itemsNetTotalKurus).toBe(45000);
  });

  it('VIP ücretsiz kargo sınırı (299,99 TL vs 300,00 TL) ve Ekspres Kargo ücretleri', () => {
    const coupons = createInitialCoupons();
    const products = [
      ...createInitialProducts(),
      {
        id: 'P-29999',
        name: '299.99',
        brand: 'TestBrand',
        description: 'Test',
        category: 'Aksesuar' as const,
        priceKurus: 29999,
        stock: 5,
        isBuy3Pay2: false,
        vatRate: 20 as const,
        rating: 5,
        reviewCount: 0
      },
      {
        id: 'P-30000',
        name: '300.00',
        brand: 'TestBrand',
        description: 'Test',
        category: 'Aksesuar' as const,
        priceKurus: 30000,
        stock: 5,
        isBuy3Pay2: false,
        vatRate: 20 as const,
        rating: 5,
        reviewCount: 0
      }
    ];

    const vipBelow = evaluateCart({
      items: [{ productId: 'P-29999', quantity: 1 }],
      products,
      coupons,
      activeCouponCode: null,
      customer: { tier: 'VIP', shippingMethod: 'STANDARD' },
      now: NOW
    }).evaluation;
    expect(vipBelow.shippingCostKurus).toBe(4990);

    const vipExact = evaluateCart({
      items: [{ productId: 'P-30000', quantity: 1 }],
      products,
      coupons,
      activeCouponCode: null,
      customer: { tier: 'VIP', shippingMethod: 'STANDARD' },
      now: NOW
    }).evaluation;
    expect(vipExact.shippingCostKurus).toBe(0);

    // Ekspres kargo: ücretsiz kargo hakkı yoksa 89,90 TL, varsa 39,90 TL
    const expressPaid = evaluateCart({
      items: [{ productId: 'P-29999', quantity: 1 }],
      products,
      coupons,
      activeCouponCode: null,
      customer: { tier: 'VIP', shippingMethod: 'EXPRESS' },
      now: NOW
    }).evaluation;
    expect(expressPaid.shippingCostKurus).toBe(8990);

    const expressDiscounted = evaluateCart({
      items: [{ productId: 'P-30000', quantity: 1 }],
      products,
      coupons,
      activeCouponCode: null,
      customer: { tier: 'VIP', shippingMethod: 'EXPRESS' },
      now: NOW
    }).evaluation;
    expect(expressDiscounted.shippingCostKurus).toBe(3990);
  });

  it('Öğrenci %5 indirimi sadece Elektronik ve Kırtasiye’ye uygulanır ve maks 150 TL tavanına uyar', () => {
    const products = createInitialProducts();
    const coupons = createInitialCoupons();

    // Sadece Aksesuar (PRD-10: 900 TL) -> Öğrenci indirimi 0 TL
    const onlyAccessory = evaluateCart({
      items: [{ productId: 'PRD-10', quantity: 1 }],
      products,
      coupons,
      activeCouponCode: null,
      customer: { tier: 'STUDENT' },
      now: NOW
    }).evaluation;
    expect(onlyAccessory.segmentDiscountKurus).toBe(0);

    // Yüksek tutarlı Elektronik (2× PRD-07 = 5000 TL -> %20 barem 750 -> 4250 TL -> %5 = 212.50 -> tavan 150 TL)
    const cappedStudent = evaluateCart({
      items: [{ productId: 'PRD-07', quantity: 2 }],
      products: products.map((p) => (p.id === 'PRD-07' ? { ...p, stock: 5 } : p)),
      coupons,
      activeCouponCode: null,
      customer: { tier: 'STUDENT' },
      now: NOW
    }).evaluation;
    expect(cappedStudent.segmentDiscountKurus).toBe(15000);
  });

  it('Kupon son kullanma tarihi milisaniye sınırları ve stok sınırları', () => {
    const products = createInitialProducts();
    const coupons = createInitialCoupons();
    const expiryMs = Date.parse('2026-05-01T23:59:59.999Z');

    const exactBoundary = tryApplyCoupon({
      rawCode: 'ESKIKUPON100',
      items: [{ productId: 'PRD-01', quantity: 1 }],
      products,
      coupons,
      existingCouponCode: null,
      now: new Date(expiryMs)
    });
    expect(exactBoundary.valid).toBe(true);

    const after1ms = tryApplyCoupon({
      rawCode: 'ESKIKUPON100',
      items: [{ productId: 'PRD-01', quantity: 1 }],
      products,
      coupons,
      existingCouponCode: null,
      now: new Date(expiryMs + 1)
    });
    expect(after1ms.valid).toBe(false);
    if (!after1ms.valid) expect(after1ms.code).toBe('COUPON_EXPIRED');

    const store = new EcommerceStore(() => NOW);
    expect(() => store.addItem('PRD-08', 1)).toThrowError(StoreError);
    store.addItem('PRD-05', 3);
    expect(() => store.addItem('PRD-05', 1)).toThrowError(StoreError);
  });
});
