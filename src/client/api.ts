import {
  AddReviewInput,
  ApiResponse,
  BundleRule,
  BulkDiscountInput,
  CampaignToggles,
  CartEvaluation,
  CheckoutInput,
  Coupon,
  CouponRecommendation,
  CreateCouponInput,
  CreateProductInput,
  CustomerTier,
  OrderRecord,
  Product,
  ProductReview,
  ShippingMethod,
  UpdateProductInput
} from '../shared/types.js';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {})
    },
    ...options
  });

  const payload = (await response.json()) as ApiResponse<T>;
  if (!payload.success) {
    throw new ApiClientError(payload.error.code, payload.error.message, response.status);
  }
  return payload.data;
}

export const api = {
  getHealth: () =>
    request<{
      status: 'ok';
      systemTime: string;
      simulatedTime: string | null;
      persistenceEnabled: boolean;
    }>('/api/health'),
  getProducts: () => request<{ products: Product[]; bundleRules: BundleRule[] }>('/api/products'),
  createProduct: (input: CreateProductInput) =>
    request<{ product: Product; products: Product[] }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(input)
    }),
  updateProduct: (productId: string, input: UpdateProductInput) =>
    request<{ product: Product; products: Product[]; cart: CartEvaluation }>(
      `/api/products/${encodeURIComponent(productId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(input)
      }
    ),
  deleteProduct: (productId: string) =>
    request<{ deletedProductId: string; products: Product[]; cart: CartEvaluation }>(
      `/api/products/${encodeURIComponent(productId)}`,
      {
        method: 'DELETE'
      }
    ),
  updateProductStock: (productId: string, stock: number) =>
    request<{ product: Product; products: Product[]; cart: CartEvaluation }>(
      `/api/products/${encodeURIComponent(productId)}/stock`,
      {
        method: 'PATCH',
        body: JSON.stringify({ stock })
      }
    ),
  addProductReview: (productId: string, input: AddReviewInput) =>
    request<{ review: ProductReview; product: Product; products: Product[] }>(
      `/api/products/${encodeURIComponent(productId)}/reviews`,
      {
        method: 'POST',
        body: JSON.stringify(input)
      }
    ),
  applyBulkDiscount: (input: BulkDiscountInput) =>
    request<{ updatedCount: number; products: Product[]; cart: CartEvaluation }>(
      '/api/admin/bulk-discount',
      {
        method: 'POST',
        body: JSON.stringify(input)
      }
    ),
  getFavorites: () => request<{ favorites: string[] }>('/api/favorites'),
  toggleFavorite: (productId: string) =>
    request<{ favorites: string[]; isFavorite: boolean }>(
      `/api/favorites/${encodeURIComponent(productId)}`,
      {
        method: 'POST'
      }
    ),
  getCoupons: () => request<{ coupons: Coupon[] }>('/api/coupons'),
  createCoupon: (input: CreateCouponInput) =>
    request<{ coupon: Coupon; coupons: Coupon[] }>('/api/coupons', {
      method: 'POST',
      body: JSON.stringify(input)
    }),
  toggleCoupon: (code: string) =>
    request<{ coupon: Coupon; coupons: Coupon[]; cart: CartEvaluation }>(
      `/api/coupons/${encodeURIComponent(code)}/toggle`,
      {
        method: 'PATCH'
      }
    ),
  getCampaigns: () => request<{ campaigns: CampaignToggles }>('/api/campaigns'),
  updateCampaigns: (campaigns: Partial<CampaignToggles>) =>
    request<{ campaigns: CampaignToggles; cart: CartEvaluation }>('/api/campaigns', {
      method: 'PATCH',
      body: JSON.stringify(campaigns)
    }),
  getCart: () => request<{ cart: CartEvaluation }>('/api/cart'),
  getRecommendations: () =>
    request<{ recommendations: CouponRecommendation[] }>('/api/cart/recommendations'),
  updatePreferences: (prefs: {
    customerTier?: CustomerTier;
    shippingMethod?: ShippingMethod;
    useLoyaltyPoints?: boolean;
  }) =>
    request<{ cart: CartEvaluation }>('/api/cart/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs)
    }),
  getOrders: () => request<{ orders: OrderRecord[] }>('/api/orders'),
  cancelOrder: (orderId: string) =>
    request<{
      order: OrderRecord;
      products: Product[];
      coupons: Coupon[];
      walletBalanceKurus: number;
      cart: CartEvaluation;
    }>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST'
    }),
  addToCart: (productId: string, quantity: number, variantId?: string) =>
    request<{ cart: CartEvaluation }>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity, ...(variantId ? { variantId } : {}) })
    }),
  updateCartItem: (itemKey: string, quantity: number) =>
    request<{ cart: CartEvaluation }>(`/api/cart/items/${encodeURIComponent(itemKey)}`, {
      method: 'PUT',
      body: JSON.stringify({ quantity })
    }),
  removeCartItem: (itemKey: string) =>
    request<{ cart: CartEvaluation }>(`/api/cart/items/${encodeURIComponent(itemKey)}`, {
      method: 'DELETE'
    }),
  clearCart: () =>
    request<{ cart: CartEvaluation }>('/api/cart', {
      method: 'DELETE'
    }),
  applyCoupon: (code: string) =>
    request<{ cart: CartEvaluation }>('/api/cart/coupon', {
      method: 'POST',
      body: JSON.stringify({ code })
    }),
  removeCoupon: () =>
    request<{ cart: CartEvaluation }>('/api/cart/coupon', {
      method: 'DELETE'
    }),
  checkout: (input: CheckoutInput) =>
    request<{ order: OrderRecord; cart: CartEvaluation; walletBalanceKurus: number }>(
      '/api/checkout',
      {
        method: 'POST',
        body: JSON.stringify(input)
      }
    ),
  setSimulatedTime: (isoTime: string | null) =>
    request<{ simulatedTime: string | null; currentTime: string; cart: CartEvaluation }>(
      '/api/debug/time',
      {
        method: 'POST',
        body: JSON.stringify({ isoTime })
      }
    ),
  resetAll: () =>
    request<{
      products: Product[];
      bundleRules: BundleRule[];
      coupons: Coupon[];
      campaigns: CampaignToggles;
      favorites: string[];
      cart: CartEvaluation;
      health: {
        status: 'ok';
        systemTime: string;
        simulatedTime: string | null;
        persistenceEnabled: boolean;
      };
    }>('/api/reset', {
      method: 'POST'
    })
};
