import express, { Express, NextFunction, Request, Response } from 'express';
import {
  AddReviewInput,
  ApiFailure,
  ApiSuccess,
  CreateCouponInput,
  CreateProductInput,
  UpdateProductInput
} from '../shared/types.js';
import { EcommerceStore, StoreError } from './store.js';

function sendSuccess<T>(res: Response, data: T, statusCode = 200): void {
  const payload: ApiSuccess<T> = { success: true, data };
  res.status(statusCode).json(payload);
}

function sendFailure(res: Response, error: StoreError): void {
  const payload: ApiFailure = {
    success: false,
    error: {
      code: error.code,
      message: error.message,
      ...(error.details ? { details: error.details } : {})
    }
  };
  res.status(error.statusCode).json(payload);
}

export function createApp(store: EcommerceStore = new EcommerceStore()): {
  app: Express;
  store: EcommerceStore;
} {
  const app = express();

  app.use(express.json({ limit: '128kb' }));

  // Sağlık ve zaman durumu
  app.get('/api/health', (_req, res) => {
    sendSuccess(res, store.getHealth());
  });

  // Ürün listesi ve paket kuralları
  app.get('/api/products', (_req, res) => {
    sendSuccess(res, {
      products: store.getProducts(),
      bundleRules: store.getBundleRules()
    });
  });

  // Admin: Yeni ürün oluştur
  app.post('/api/products', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Partial<CreateProductInput>;
      const result = store.createProduct(body);
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  });

  // Admin: Ürün güncelle
  app.put('/api/products/:productId', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Partial<UpdateProductInput>;
      const result = store.updateProduct(req.params.productId, body);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  });

  // Admin: Ürün sil
  app.delete('/api/products/:productId', (req, res, next) => {
    try {
      const result = store.deleteProduct(req.params.productId);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  });

  // Admin: Ürün stoğu güncelle
  app.patch('/api/products/:productId/stock', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = store.updateProductStock(req.params.productId, body.stock, body.variantId);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  });

  // Ürün değerlendirme & yorum ekleme
  app.post('/api/products/:productId/reviews', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Partial<AddReviewInput>;
      const result = store.addProductReview(req.params.productId, body);
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  });

  // Admin: Toplu kategori indirimi
  app.post('/api/admin/bulk-discount', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = store.applyBulkDiscount(body.category, body.discountPercent);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  });

  // Favoriler
  app.get('/api/favorites', (_req, res) => {
    sendSuccess(res, { favorites: store.getFavorites() });
  });

  app.post('/api/favorites/:productId', (req, res, next) => {
    try {
      const result = store.toggleFavorite(req.params.productId);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  });

  // Kupon kataloğu
  app.get('/api/coupons', (_req, res) => {
    sendSuccess(res, { coupons: store.getCoupons() });
  });

  // Admin: Yeni kupon oluştur
  app.post('/api/coupons', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Partial<CreateCouponInput>;
      const result = store.createCoupon(body);
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  });

  // Admin: Kupon aktif/pasif yap
  app.patch('/api/coupons/:code/toggle', (req, res, next) => {
    try {
      const result = store.toggleCoupon(req.params.code);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  });

  // Kampanya şalterleri
  app.get('/api/campaigns', (_req, res) => {
    sendSuccess(res, { campaigns: store.getCampaigns() });
  });

  app.patch('/api/campaigns', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = store.updateCampaigns(body);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  });

  // Mevcut sepet
  app.get('/api/cart', (_req, res) => {
    sendSuccess(res, { cart: store.getCart() });
  });

  // Akıllı kupon öneri asistanı
  app.get('/api/cart/recommendations', (_req, res) => {
    sendSuccess(res, { recommendations: store.getCouponRecommendations() });
  });

  // Müşteri segmenti, kargo yöntemi ve SepetPuan tercihleri
  app.put('/api/cart/preferences', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const cart = store.updatePreferences({
        customerTier: body.customerTier,
        shippingMethod: body.shippingMethod,
        useLoyaltyPoints: body.useLoyaltyPoints
      });
      sendSuccess(res, { cart });
    } catch (err) {
      next(err);
    }
  });

  // Sepete ürün ekle (opsiyonel variantId destekli)
  app.post('/api/cart/items', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const cart = store.addItem(body.productId, body.quantity, body.variantId);
      sendSuccess(res, { cart });
    } catch (err) {
      next(err);
    }
  });

  // Sepetteki ürün/varyant miktarını güncelle
  app.put('/api/cart/items/:productId', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const cart = store.updateItemQuantity(req.params.productId, body.quantity);
      sendSuccess(res, { cart });
    } catch (err) {
      next(err);
    }
  });

  // Sepetten ürün/varyant çıkar
  app.delete('/api/cart/items/:productId', (req, res, next) => {
    try {
      const cart = store.removeItem(req.params.productId);
      sendSuccess(res, { cart });
    } catch (err) {
      next(err);
    }
  });

  // Sepeti tamamen temizle
  app.delete('/api/cart', (_req, res, next) => {
    try {
      const cart = store.clearCart();
      sendSuccess(res, { cart });
    } catch (err) {
      next(err);
    }
  });

  // Kupon uygula
  app.post('/api/cart/coupon', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const cart = store.applyCoupon(body.code);
      sendSuccess(res, { cart });
    } catch (err) {
      next(err);
    }
  });

  // Aktif kuponu kaldır
  app.delete('/api/cart/coupon', (_req, res, next) => {
    try {
      const cart = store.removeCoupon();
      sendSuccess(res, { cart });
    } catch (err) {
      next(err);
    }
  });

  // Ödeme simülasyonu
  app.post('/api/checkout', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = store.checkout({
        paymentMethod: body.paymentMethod as 'CARD' | 'BANK_TRANSFER' | undefined,
        cardHolder: body.cardHolder as string | undefined,
        cardNumber: body.cardNumber as string | undefined,
        expiry: body.expiry as string | undefined,
        cvv: body.cvv as string | undefined,
        installments: body.installments as 1 | 3 | 6 | undefined,
        use3DSecure: body.use3DSecure as boolean | undefined,
        otpCode: body.otpCode as string | undefined,
        senderName: body.senderName as string | undefined
      });
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  });

  // Sipariş geçmişi ve iade
  app.get('/api/orders', (_req, res) => {
    sendSuccess(res, { orders: store.getOrders() });
  });

  app.post('/api/orders/:orderId/cancel', (req, res, next) => {
    try {
      const result = store.cancelOrder(req.params.orderId);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  });

  // QA Zaman Makinesi
  app.post('/api/debug/time', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = store.setSimulatedTime(body.isoTime ?? null);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  });

  // Tüm test verilerini sıfırla
  app.post('/api/reset', (_req, res) => {
    store.reset();
    sendSuccess(res, {
      message:
        'Tüm ürünler, stoklar, kuponlar, kampanyalar, favoriler, zaman makinesi, cüzdan, sepet ve siparişler sıfırlandı.',
      products: store.getProducts(),
      bundleRules: store.getBundleRules(),
      coupons: store.getCoupons(),
      campaigns: store.getCampaigns(),
      favorites: store.getFavorites(),
      cart: store.getCart(),
      health: store.getHealth()
    });
  });

  // Tanımsız /api/* rotaları
  app.all('/api/*', (_req, res) => {
    sendFailure(res, new StoreError(404, 'NOT_FOUND', 'İstenen API uç noktası bulunamadı.'));
  });

  // JSON parse hatası ve StoreError yakalayıcı
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof StoreError) {
      sendFailure(res, err);
      return;
    }

    if (err instanceof SyntaxError && 'body' in err) {
      sendFailure(
        res,
        new StoreError(400, 'INVALID_JSON', 'İstek gövdesi geçerli bir JSON formatında değil.')
      );
      return;
    }

    sendFailure(
      res,
      new StoreError(500, 'INTERNAL_ERROR', 'Sunucu tarafında beklenmeyen bir hata oluştu.')
    );
  });

  return { app, store };
}
