import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EcommerceStore, StoreError, VALID_CATEGORIES } from '../src/server/store.js';
import { TEST_CARDS } from '../src/shared/payment-validator.js';
import { evaluateCart } from '../src/shared/rules-engine.js';
import { createInitialCoupons, createInitialProducts } from '../src/shared/seed-data.js';

const NOW = new Date('2026-12-11T12:00:00.000Z');

describe('Katalog Bütünlüğü, Varyant Motoru, Admin CRUD ve JSON DB Kalıcılığı (v3.0)', () => {
  it('Katalogda 76 ürün, 10 kategori, benzersiz ID ve tutarlı varyant stok toplamı bulunur', () => {
    const products = createInitialProducts();
    expect(products).toHaveLength(76);

    const ids = new Set(products.map((p) => p.id));
    expect(ids.size).toBe(76);

    const categories = new Set(products.map((p) => p.category));
    for (const cat of VALID_CATEGORIES) {
      expect(categories.has(cat)).toBe(true);
    }

    for (const p of products) {
      expect([0, 10, 20]).toContain(p.vatRate);
      if (p.variants && p.variants.length > 0) {
        const variantSum = p.variants.reduce((sum, v) => sum + v.stock, 0);
        expect(p.stock).toBe(variantSum);
      }
    }
  });

  it('Karma %0 (Kitap) + %10 (Giyim) + %20 (Elektronik) KDV dağılımı kuruş sapmasız çalışır', () => {
    const products = createInitialProducts();
    const coupons = createInitialCoupons();

    const { evaluation } = evaluateCart({
      items: [
        { productId: 'PRD-68', quantity: 1 }, // 420 TL (%0 KDV)
        { productId: 'PRD-62', variantId: 'M-ANT', quantity: 1 }, // 1299 TL (%10 KDV)
        { productId: 'PRD-02', quantity: 1 } // 500 TL (%20 KDV)
      ],
      products,
      coupons,
      activeCouponCode: null,
      now: NOW
    });

    expect(evaluation.taxBreakdown).toHaveLength(3);
    const vat0 = evaluation.taxBreakdown.find((t) => t.vatRate === 0);
    expect(vat0?.vatAmountKurus).toBe(0);
    expect(vat0?.netBaseKurus).toBe(vat0?.grossTotalKurus);

    const sumGross = evaluation.taxBreakdown.reduce((s, t) => s + t.grossTotalKurus, 0);
    expect(sumGross).toBe(evaluation.itemsNetTotalKurus);
  });

  it('Varyantlı üründe farklı varyantlar ayrı sepet satırı açar ve ödeme/iptalde varyant stoğu senkron kalır', () => {
    const store = new EcommerceStore(() => NOW);

    // PRD-13: 128-BLK (34.999 TL, stok 5) ve 256-TIT (38.499 TL, stok 4)
    store.addItem('PRD-13', 1, '128-BLK');
    const cart = store.addItem('PRD-13', 2, '256-TIT');
    expect(cart.uniqueProductCount).toBe(2);
    expect(cart.totalItemCount).toBe(3);

    // Olmayan varyant reddi -> VARIANT_NOT_FOUND
    try {
      store.addItem('PRD-13', 1, 'NON-EXISTENT');
      expect.unreachable();
    } catch (err) {
      expect((err as StoreError).code).toBe('VARIANT_NOT_FOUND');
    }

    // Ödeme yap -> 128-BLK: 4, 256-TIT: 2 kalmalı (toplam stok 11 -> 8)
    const { order } = store.checkout({
      paymentMethod: 'CARD',
      cardHolder: 'Emre Yilmaz',
      cardNumber: TEST_CARDS.SUCCESS,
      expiry: '12/28',
      cvv: '452'
    });
    const afterPayPrd13 = store.getProducts().find((p) => p.id === 'PRD-13')!;
    expect(afterPayPrd13.variants?.find((v) => v.id === '128-BLK')?.stock).toBe(4);
    expect(afterPayPrd13.variants?.find((v) => v.id === '256-TIT')?.stock).toBe(2);
    expect(afterPayPrd13.stock).toBe(8);

    // Siparişi iptal et -> stoklar 5 ve 4'e (toplam 11) geri dönmeli
    store.cancelOrder(order.orderId);
    const afterCancelPrd13 = store.getProducts().find((p) => p.id === 'PRD-13')!;
    expect(afterCancelPrd13.variants?.find((v) => v.id === '128-BLK')?.stock).toBe(5);
    expect(afterCancelPrd13.variants?.find((v) => v.id === '256-TIT')?.stock).toBe(4);
    expect(afterCancelPrd13.stock).toBe(11);
  });

  it('Admin Ürün CRUD (Oluştur, Güncelle, Sil) ve Toplu Kategori İndirimi doğru çalışır', () => {
    const store = new EcommerceStore(() => NOW);

    const created = store.createProduct({
      name: 'Yeni Test Monitörü',
      brand: 'LabScreen',
      category: 'Bilgisayar & Tablet',
      priceKurus: 400000,
      stock: 10,
      vatRate: 20,
      isBuy3Pay2: false
    });
    expect(created.products).toHaveLength(77);

    store.addItem(created.product.id, 4);
    const updated = store.updateProduct(created.product.id, {
      priceKurus: 350000,
      stock: 2
    });
    expect(updated.cart.items[0]?.quantity).toBe(2);
    expect(updated.cart.warnings.length).toBe(1);

    // Toplu %20 Kitap indirimi -> 5 kitaba uygulanır; sonra %0 ile liste fiyatına döner
    const bulk = store.applyBulkDiscount('Kitap', 20);
    expect(bulk.updatedCount).toBe(5);
    const kitap = bulk.products.find((p) => p.id === 'PRD-68')!;
    expect(kitap.originalPriceKurus).toBe(42000);
    expect(kitap.priceKurus).toBe(33600);

    const restored = store.applyBulkDiscount('Kitap', 0);
    expect(restored.products.find((p) => p.id === 'PRD-68')?.priceKurus).toBe(42000);

    // Ürün silme -> sepetteki ürün otomatik çıkarılır
    const deleted = store.deleteProduct(created.product.id);
    expect(deleted.products).toHaveLength(76);
    expect(deleted.cart.totalItemCount).toBe(0);
    expect(deleted.cart.warnings.length).toBe(1);
  });

  it('Yorum ekleme sınır değerleri (puan 1..5, yorum >= 5 karakter) ve favori toggle çalışır', () => {
    const store = new EcommerceStore(() => NOW);

    const fav1 = store.toggleFavorite('PRD-01');
    expect(fav1.isFavorite).toBe(true);
    expect(fav1.favorites).toContain('PRD-01');

    // Geçersiz puan (0 veya 6) -> INVALID_REVIEW
    expect(() =>
      store.addProductReview('PRD-01', { author: 'Ali', rating: 0, comment: 'Geçersiz puan' })
    ).toThrowError(StoreError);
    expect(() =>
      store.addProductReview('PRD-01', { author: 'Ali', rating: 6, comment: 'Geçersiz puan' })
    ).toThrowError(StoreError);

    // Geçerli yorum (puan 1 ve 5)
    const rev = store.addProductReview('PRD-01', {
      author: 'Deniz Kara',
      rating: 5,
      comment: 'Çok kaliteli ürün, kesinlikle tavsiye ederim.'
    });
    expect(rev.product.reviewCount).toBe(143);
    expect(rev.review.rating).toBe(5);
  });

  it('Kalıcı JSON Veritabanı: değişiklikler diskten yeniden başlatmada korunur', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sepetlab-db-'));
    const dbFile = path.join(tempDir, 'store-db.json');

    try {
      const store1 = new EcommerceStore({ nowProvider: () => NOW, persistencePath: dbFile });
      store1.addItem('PRD-02', 2);
      store1.applyCoupon('HOSGELDIN50');
      store1.toggleFavorite('PRD-68');
      store1.createProduct({
        name: 'Kalıcı Disk Ürünü',
        category: 'Kitap',
        priceKurus: 25000,
        stock: 5,
        vatRate: 0
      });

      expect(fs.existsSync(dbFile)).toBe(true);

      // İkinci store örneği aynı dosyadan yüklemeli
      const store2 = new EcommerceStore({ nowProvider: () => NOW, persistencePath: dbFile });
      expect(store2.getProducts()).toHaveLength(77);
      expect(store2.getFavorites()).toContain('PRD-68');
      const loadedCart = store2.getCart();
      expect(loadedCart.totalItemCount).toBe(2);
      expect(loadedCart.activeCoupon?.code).toBe('HOSGELDIN50');
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('Varyantlı üründe updateProduct ve updateProductStock toplam/varyant stok değişmezini (invariant) korur', () => {
    const store = new EcommerceStore(() => NOW);

    // PRD-13 varyantlı ürün toplam stok güncellemesi: tek varyantı sıfırlayıp tümünü ilkine yığmamalı
    const updated = store.updateProduct('PRD-13', { stock: 30 });
    const prd13A = updated.product;
    expect(prd13A.stock).toBe(30);
    expect(prd13A.variants?.reduce((sum, v) => sum + v.stock, 0)).toBe(30);
    expect(prd13A.variants?.every((v) => v.stock > 0)).toBe(true);

    const stocked = store.updateProductStock('PRD-13', 15);
    expect(stocked.product.stock).toBe(15);
    expect(stocked.product.variants?.reduce((sum, v) => sum + v.stock, 0)).toBe(15);
    expect(stocked.product.variants?.filter((v) => v.stock > 0).length).toBeGreaterThan(1);

    // Belirli bir varyant (256-TIT) stoğu güncellenince sepet miktarı varyant stoğuna sıkıştırılır
    store.addItem('PRD-13', 3, '256-TIT');
    const varUpdated = store.updateProductStock('PRD-13', 2, '256-TIT');
    const targetVar = varUpdated.product.variants?.find((v) => v.id === '256-TIT');
    expect(targetVar?.stock).toBe(2);
    expect(varUpdated.product.stock).toBe(
      varUpdated.product.variants?.reduce((sum, v) => sum + v.stock, 0)
    );
    expect(varUpdated.cart.items[0]?.quantity).toBe(2);
    expect(varUpdated.cart.warnings.length).toBe(1);
  });
});
