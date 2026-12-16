import { describe, expect, it } from 'vitest';
import { EcommerceStore, StoreError } from '../src/server/store.js';

const NOW = new Date('2026-12-11T12:00:00.000Z');

describe('Admin Stüdyosu ve Zaman Makinesi Testleri', () => {
  it('Admin yeni kupon oluşturabilir ve geçersiz konfigürasyonlar reddedilir', () => {
    const store = new EcommerceStore(() => NOW);

    // Başarılı kupon oluşturma
    const created = store.createCoupon({
      code: 'bahar30',
      title: 'Bahar %30 İndirim',
      type: 'PERCENTAGE',
      value: 30,
      minCartAmountKurus: 20000,
      stackableWithAutoCampaigns: true,
      startsAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2028-01-01T00:00:00.000Z',
      maxUsage: 10
    });
    expect(created.coupon.code).toBe('BAHAR30');

    // Aynı kod tekrar oluşturulamaz
    try {
      store.createCoupon({
        code: 'BAHAR30',
        title: 'Tekrar',
        type: 'FIXED',
        value: 1000,
        minCartAmountKurus: 0,
        stackableWithAutoCampaigns: true,
        startsAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2028-01-01T00:00:00.000Z',
        maxUsage: 5
      });
      expect.unreachable();
    } catch (err) {
      expect((err as StoreError).code).toBe('COUPON_ALREADY_EXISTS');
    }

    // %95 indirim veya bitiş < başlangıç reddedilir
    expect(() =>
      store.createCoupon({
        code: 'HATALI95',
        title: 'Geçersiz Oran',
        type: 'PERCENTAGE',
        value: 95,
        minCartAmountKurus: 0,
        stackableWithAutoCampaigns: true,
        startsAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2028-01-01T00:00:00.000Z',
        maxUsage: 5
      })
    ).toThrowError(StoreError);
  });

  it('Kupon pasife alındığında aktif sepetteki kupon otomatik düşer', () => {
    const store = new EcommerceStore(() => NOW);

    store.addItem('PRD-02', 1);
    let cart = store.applyCoupon('HOSGELDIN50');
    expect(cart.activeCoupon?.code).toBe('HOSGELDIN50');

    const toggled = store.toggleCoupon('HOSGELDIN50');
    expect(toggled.coupon.isActive).toBe(false);
    expect(toggled.cart.activeCoupon).toBeNull();
    expect(toggled.cart.warnings.length).toBe(1);
  });

  it('Stok düşürüldüğünde sepetteki miktar yeni stok sınırına indirilir ve uyarı üretilir', () => {
    const store = new EcommerceStore(() => NOW);

    store.addItem('PRD-03', 5);
    const updated = store.updateProductStock('PRD-03', 2);
    expect(updated.cart.items[0]?.quantity).toBe(2);
    expect(updated.cart.warnings[0]).toContain('2 adede düşürüldü');

    // Stok 0 yapılınca sepetten çıkarılır
    const zeroed = store.updateProductStock('PRD-03', 0);
    expect(zeroed.cart.items).toHaveLength(0);
    expect(zeroed.cart.warnings[0]).toContain('otomatik çıkarıldı');
  });

  it('Kampanya şalterleri kapatıldığında ilgili indirimler anında devre dışı kalır', () => {
    const store = new EcommerceStore(() => NOW);
    store.addItem('PRD-03', 3); // 450 - 150 = 300 TL

    expect(store.getCart().buy3Pay2DiscountKurus).toBe(15000);

    const toggled = store.updateCampaigns({ buy3Pay2Enabled: false });
    expect(toggled.cart.buy3Pay2DiscountKurus).toBe(0);
    expect(toggled.cart.itemsNetTotalKurus).toBe(45000);
  });

  it('Zaman Makinesi ile geçmişte ESKIKUPON100, gelecekte YAZ2027 aktifleşir', () => {
    const store = new EcommerceStore(() => NOW);
    store.addItem('PRD-02', 1);

    // 2026-12-11'de ESKIKUPON100 süresi geçmiş
    expect(() => store.applyCoupon('ESKIKUPON100')).toThrowError(StoreError);

    // 2026-04-01'e git -> ESKIKUPON100 geçerli
    store.setSimulatedTime('2026-04-01T12:00:00.000Z');
    const cartPast = store.applyCoupon('ESKIKUPON100');
    expect(cartPast.activeCoupon?.code).toBe('ESKIKUPON100');

    // 2027-07-01'e git -> ESKIKUPON100 otomatik düşer, YAZ2027 geçerli olur
    const timeFuture = store.setSimulatedTime('2027-07-01T12:00:00.000Z');
    expect(timeFuture.cart.activeCoupon).toBeNull();
    expect(timeFuture.cart.warnings.length).toBe(1);

    const cartFuture = store.applyCoupon('YAZ2027');
    expect(cartFuture.activeCoupon?.code).toBe('YAZ2027');

    // Geçersiz tarih formatı hatası
    expect(() => store.setSimulatedTime('not-a-date')).toThrowError(StoreError);
  });

  it('checkout anında kupon geçersizleşirse COUPON_EXPIRED yerine gerçek hata kodunu (COUPON_NOT_STARTED) fırlatır', () => {
    let clock = new Date('2027-07-01T12:00:00.000Z');
    const store = new EcommerceStore(() => clock);

    store.addItem('PRD-02', 1);
    store.applyCoupon('YAZ2027');

    // Saati başlangıç tarihinden öncesine çekerek checkout çağrısını sına
    clock = new Date('2026-12-11T12:00:00.000Z');
    try {
      store.checkout({
        paymentMethod: 'BANK_TRANSFER',
        senderName: 'Evin Yilmaz'
      });
      expect.unreachable();
    } catch (err) {
      expect((err as StoreError).code).toBe('COUPON_NOT_STARTED');
    }
  });

  it('createCoupon geçersiz opsiyonel alanları (maxDiscountKurus, minItemCount, allowedTiers) reddeder', () => {
    const store = new EcommerceStore(() => NOW);
    const base = {
      title: 'Test Kuponu',
      type: 'PERCENTAGE' as const,
      value: 15,
      minCartAmountKurus: 10000,
      stackableWithAutoCampaigns: true,
      startsAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2028-01-01T00:00:00.000Z',
      maxUsage: 5
    };

    expect(() =>
      store.createCoupon({ ...base, code: 'BADMAX1', maxDiscountKurus: -50 })
    ).toThrowError(StoreError);
    expect(() =>
      store.createCoupon({ ...base, code: 'BADMINITEM', minItemCount: 0 })
    ).toThrowError(StoreError);
    expect(() =>
      store.createCoupon({ ...base, code: 'BADTIER', allowedTiers: ['UNKNOWN' as never] })
    ).toThrowError(StoreError);
  });
});
