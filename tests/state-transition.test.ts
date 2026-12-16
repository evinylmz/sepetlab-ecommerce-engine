import { describe, expect, it } from 'vitest';
import { EcommerceStore, StoreError } from '../src/server/store.js';
import { TEST_CARDS } from '../src/shared/payment-validator.js';

const NOW = new Date('2026-12-11T12:00:00.000Z');

describe('Durum Geçiş (State Transition) ve Sipariş İade Testleri', () => {
  it('Kupon uygulandıktan sonra sepet alt limitin altına düşünce kupon otomatik kalkar', () => {
    const store = new EcommerceStore(() => NOW);

    store.addItem('PRD-03', 2);
    let cart = store.applyCoupon('HOSGELDIN50');
    expect(cart.activeCoupon?.code).toBe('HOSGELDIN50');

    cart = store.updateItemQuantity('PRD-03', 1);
    expect(cart.activeCoupon).toBeNull();
    expect(cart.warnings.length).toBe(1);
  });

  it('OZEL100 aktifken yeni ürün eklenip 500 TL baremi aşılırsa OZEL100 otomatik kaldırılır', () => {
    const store = new EcommerceStore(() => NOW);

    store.addItem('PRD-01', 1);
    let cart = store.applyCoupon('OZEL100');
    expect(cart.activeCoupon?.code).toBe('OZEL100');

    cart = store.addItem('PRD-09', 1);
    expect(cart.thresholdDiscountKurus).toBe(5250);
    expect(cart.activeCoupon).toBeNull();
    expect(cart.warnings.length).toBe(1);
  });

  it('Ödeme başarısız olduğunda stok, kupon sayacı, cüzdan ve sepet korunur', () => {
    const store = new EcommerceStore(() => NOW);

    store.addItem('PRD-07', 1);
    store.updatePreferences({ useLoyaltyPoints: true });
    store.applyCoupon('TEKSEFER75');

    try {
      store.checkout({
        cardHolder: 'Mehmet Yılmaz',
        cardNumber: TEST_CARDS.INSUFFICIENT_FUNDS,
        expiry: '12/28',
        cvv: '452'
      });
      expect.unreachable();
    } catch (err) {
      expect((err as StoreError).code).toBe('PAYMENT_INSUFFICIENT_FUNDS');
    }

    expect(store.getProducts().find((p) => p.id === 'PRD-07')?.stock).toBe(1);
    expect(store.getCoupons().find((c) => c.code === 'TEKSEFER75')?.usedCount).toBe(0);
    expect(store.getCustomerContext().walletBalanceKurus).toBe(12000);
    expect(store.getCart().totalItemCount).toBe(1);
  });

  it('Sipariş İptali & Atomik Rollback: stok, kupon hakkı ve SepetPuan bakiyesi eksiksiz geri alınır', () => {
    const store = new EcommerceStore(() => NOW);

    store.addItem('PRD-07', 1); // 2500 TL -> %20 değil %15 (1500..2999.99) = 375 TL -> 2125 TL
    store.updatePreferences({ useLoyaltyPoints: true }); // 120 TL puan düşer -> 2005 TL
    store.applyCoupon('TEKSEFER75'); // -75 TL -> 2050 net - 120 puan = 1930 TL

    const { order, walletBalanceKurus } = store.checkout({
      cardHolder: 'Ayşe Demir',
      cardNumber: TEST_CARDS.SUCCESS,
      expiry: '12/28',
      cvv: '911'
    });

    expect(order.status).toBe('APPROVED');
    expect(store.getProducts().find((p) => p.id === 'PRD-07')?.stock).toBe(0);
    expect(store.getCoupons().find((c) => c.code === 'TEKSEFER75')?.usedCount).toBe(1);
    // Kazanılan puan: 1930 TL * %2 = 38,60 TL (3860 kr)
    expect(walletBalanceKurus).toBe(3860);

    // İptal et
    const cancelRes = store.cancelOrder(order.orderId);
    expect(cancelRes.order.status).toBe('CANCELLED');
    expect(cancelRes.products.find((p) => p.id === 'PRD-07')?.stock).toBe(1);
    expect(cancelRes.coupons.find((c) => c.code === 'TEKSEFER75')?.usedCount).toBe(0);
    expect(cancelRes.walletBalanceKurus).toBe(12000);

    // Tekrar iptal denemesi -> ORDER_ALREADY_CANCELLED
    try {
      store.cancelOrder(order.orderId);
      expect.unreachable();
    } catch (err) {
      expect((err as StoreError).code).toBe('ORDER_ALREADY_CANCELLED');
    }
  });

  it('Kazanılan puan ikinci siparişte harcanmışsa ilk siparişin iptali suistimal koruması ile engellenir', () => {
    const store = new EcommerceStore(() => NOW);

    // 1. Sipariş: Puan kullanmadan yüksek tutarlı sipariş (kazanılan puan: 2125 * 0.02 = 42,50 TL)
    store.addItem('PRD-07', 1);
    const first = store.checkout({
      cardHolder: 'Ayşe Demir',
      cardNumber: TEST_CARDS.SUCCESS,
      expiry: '12/28',
      cvv: '911'
    });
    // Cüzdan: 120 + 42.50 = 162.50 TL
    expect(first.walletBalanceKurus).toBe(16250);

    // 2. Sipariş: Tüm cüzdan puanını harca (162.50 TL) -> 499.99 - 162.50 = 337.49 TL -> kazanılan 6.75 TL
    store.addItem('PRD-01', 1);
    store.updatePreferences({ useLoyaltyPoints: true });
    store.checkout({
      cardHolder: 'Ayşe Demir',
      cardNumber: TEST_CARDS.SUCCESS,
      expiry: '12/28',
      cvv: '911'
    });
    // Cüzdan: 675 kr, ilk siparişten kazanılan 4250 kr geri çekilirse 675 - 4250 < 0!
    try {
      store.cancelOrder(first.order.orderId);
      expect.unreachable();
    } catch (err) {
      expect((err as StoreError).code).toBe('LOYALTY_POINTS_ALREADY_SPENT');
    }
  });
});
