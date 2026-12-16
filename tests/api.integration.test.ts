import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app.js';
import { EcommerceStore } from '../src/server/store.js';
import { TEST_CARDS, VALID_3DS_OTP } from '../src/shared/payment-validator.js';

const NOW = new Date('2026-12-11T12:00:00.000Z');

describe('REST API Entegrasyon Testleri v3.0', () => {
  it('Ürünleri (76 adet), 4 paket kuralını, 13 kuponu ve sağlık durumunu döner', async () => {
    const { app } = createApp(new EcommerceStore(() => NOW));

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.success).toBe(true);

    const products = await request(app).get('/api/products');
    expect(products.status).toBe(200);
    expect(products.body.data.products).toHaveLength(76);
    expect(products.body.data.bundleRules).toHaveLength(4);

    const coupons = await request(app).get('/api/coupons');
    expect(coupons.status).toBe(200);
    expect(coupons.body.data.coupons).toHaveLength(13);
  });

  it('Uçtan uca v3.0 akışı: varyantlı ürün -> tercihler -> öneri -> kupon -> 3DS ödeme -> sipariş iptali -> sıfırlama', async () => {
    const { app } = createApp(new EcommerceStore(() => NOW));

    const prefRes = await request(app)
      .put('/api/cart/preferences')
      .send({ customerTier: 'VIP', useLoyaltyPoints: true });
    expect(prefRes.status).toBe(200);

    // Varyantlı ürün ekle (PRD-62 XL-SYH: 1349 TL -> %10 barem -> 1214,10 TL)
    const addVar = await request(app)
      .post('/api/cart/items')
      .send({ productId: 'PRD-62', variantId: 'XL-SYH', quantity: 1 });
    expect(addVar.status).toBe(200);
    expect(addVar.body.data.cart.items[0].itemKey).toBe('PRD-62::XL-SYH');

    const recRes = await request(app).get('/api/cart/recommendations');
    expect(recRes.status).toBe(200);
    const best = recRes.body.data.recommendations.find((r: { isBest: boolean }) => r.isBest);
    expect(best.code).toBe('VIP250');

    const couponRes = await request(app).post('/api/cart/coupon').send({ code: 'VIP250' });
    expect(couponRes.status).toBe(200);

    const payRes = await request(app).post('/api/checkout').send({
      paymentMethod: 'CARD',
      cardHolder: 'Zeynep Kaya',
      cardNumber: TEST_CARDS.SUCCESS,
      expiry: '12/28',
      cvv: '321',
      installments: 3,
      use3DSecure: true,
      otpCode: VALID_3DS_OTP
    });
    expect(payRes.status).toBe(201);
    const orderId = payRes.body.data.order.orderId as string;

    const cancelRes = await request(app).post(`/api/orders/${orderId}/cancel`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.order.status).toBe('CANCELLED');

    const resetRes = await request(app).post('/api/reset');
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.products).toHaveLength(76);
  });

  it('Admin Ürün CRUD, Toplu İndirim, Favori ve Yorum HTTP uç noktaları çalışır', async () => {
    const { app } = createApp(new EcommerceStore(() => NOW));

    const favRes = await request(app).post('/api/favorites/PRD-68');
    expect(favRes.status).toBe(200);
    expect(favRes.body.data.isFavorite).toBe(true);

    const reviewRes = await request(app)
      .post('/api/products/PRD-68/reviews')
      .send({ author: 'Mert Can', rating: 5, comment: 'Harika kaynak kitap.' });
    expect(reviewRes.status).toBe(201);

    const createProd = await request(app).post('/api/products').send({
      name: 'API Test Ürünü',
      category: 'Kitap',
      priceKurus: 15000,
      stock: 8,
      vatRate: 0
    });
    expect(createProd.status).toBe(201);
    const createdId = createProd.body.data.product.id as string;

    const updProd = await request(app)
      .put(`/api/products/${createdId}`)
      .send({ priceKurus: 18000 });
    expect(updProd.status).toBe(200);
    expect(updProd.body.data.product.priceKurus).toBe(18000);

    const bulkRes = await request(app)
      .post('/api/admin/bulk-discount')
      .send({ category: 'Kitap', discountPercent: 10 });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.data.updatedCount).toBe(6);

    const delProd = await request(app).delete(`/api/products/${createdId}`);
    expect(delProd.status).toBe(200);
    expect(delProd.body.data.products).toHaveLength(76);
  });

  it('Sıkı girdi doğrulama: bozuk JSON, geçersiz tipler, XSS/SQLi metinleri, 404 rotalar', async () => {
    const { app } = createApp(new EcommerceStore(() => NOW));

    const badJson = await request(app)
      .post('/api/cart/items')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('INVALID_JSON');

    const floatQty = await request(app)
      .post('/api/cart/items')
      .send({ productId: 'PRD-01', quantity: 1.5 });
    expect(floatQty.status).toBe(400);
    expect(floatQty.body.error.code).toBe('INVALID_QUANTITY');

    await request(app).post('/api/cart/items').send({ productId: 'PRD-01', quantity: 1 });
    const xssCoupon = await request(app)
      .post('/api/cart/coupon')
      .send({ code: "'; DROP TABLE coupons;--" });
    expect(xssCoupon.status).toBe(400);
    expect(xssCoupon.body.error.code).toBe('INVALID_COUPON_FORMAT');

    const unknownRoute = await request(app).get('/api/non-existent');
    expect(unknownRoute.status).toBe(404);
    expect(unknownRoute.body.error.code).toBe('NOT_FOUND');

    const badPayMethod = await request(app)
      .post('/api/checkout')
      .send({ paymentMethod: 'CRYPTO' });
    expect(badPayMethod.status).toBe(400);
    expect(badPayMethod.body.error.code).toBe('INVALID_INPUT');
  });
});
