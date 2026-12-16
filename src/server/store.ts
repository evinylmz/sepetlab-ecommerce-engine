import fs from 'node:fs';
import path from 'node:path';
import { allocateProportionalKurus, formatTL, fromKurus } from '../shared/money.js';
import { validateAndSimulatePayment } from '../shared/payment-validator.js';
import {
  evaluateCart,
  makeCartItemKey,
  normalizeCouponCode,
  recommendCoupons,
  tryApplyCoupon
} from '../shared/rules-engine.js';
import {
  BUNDLE_RULES,
  createInitialCampaignToggles,
  createInitialCoupons,
  createInitialProducts,
  INITIAL_WALLET_BALANCE_KURUS
} from '../shared/seed-data.js';
import {
  AddReviewInput,
  BundleRule,
  CampaignToggles,
  CartEvaluation,
  CartItemInput,
  CheckoutInput,
  Coupon,
  CouponRecommendation,
  CreateCouponInput,
  CreateProductInput,
  CustomerContext,
  CustomerTier,
  ErrorCode,
  OrderRecord,
  Product,
  ProductCategory,
  ProductReview,
  ShippingMethod,
  UpdateProductInput
} from '../shared/types.js';

export class StoreError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'StoreError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function couponErrorToStatus(code: ErrorCode): number {
  switch (code) {
    case 'EMPTY_CART':
    case 'INVALID_COUPON_FORMAT':
      return 400;
    case 'COUPON_NOT_FOUND':
      return 404;
    default:
      return 409;
  }
}

export const VALID_CATEGORIES: ProductCategory[] = [
  'Elektronik',
  'Bilgisayar & Tablet',
  'Ses & Kulaklık',
  'Oyuncu Ekipmanı',
  'Aksesuar',
  'Akıllı Ev',
  'Ev Aletleri',
  'Giyim',
  'Kitap',
  'Kırtasiye'
];

const VALID_TIERS: CustomerTier[] = ['STANDARD', 'STUDENT', 'VIP'];
const VALID_SHIPPING_METHODS: ShippingMethod[] = ['STANDARD', 'EXPRESS'];

interface PersistedStoreSnapshot {
  schemaVersion: 3;
  products: Product[];
  coupons: Coupon[];
  bundleRules: BundleRule[];
  campaigns: CampaignToggles;
  cartItems: CartItemInput[];
  activeCouponCode: string | null;
  customerTier: CustomerTier;
  shippingMethod: ShippingMethod;
  useLoyaltyPoints: boolean;
  walletBalanceKurus: number;
  favorites: string[];
  orders: OrderRecord[];
  orderSequence: number;
  simulatedNowIso: string | null;
}

export interface EcommerceStoreOptions {
  nowProvider?: () => Date;
  persistencePath?: string;
}

export class EcommerceStore {
  private products: Product[] = [];
  private coupons: Coupon[] = [];
  private bundleRules: BundleRule[] = [];
  private campaigns: CampaignToggles = createInitialCampaignToggles();
  private cartItems: CartItemInput[] = [];
  private activeCouponCode: string | null = null;
  private customerTier: CustomerTier = 'STANDARD';
  private shippingMethod: ShippingMethod = 'STANDARD';
  private useLoyaltyPoints = false;
  private walletBalanceKurus = INITIAL_WALLET_BALANCE_KURUS;
  private favorites: string[] = [];
  private orders: OrderRecord[] = [];
  private orderSequence = 1001;
  private simulatedNowIso: string | null = null;
  private pendingWarnings: string[] = [];
  private nowProvider: () => Date;
  private readonly persistencePath?: string;

  constructor(nowProviderOrOptions: (() => Date) | EcommerceStoreOptions = () => new Date()) {
    if (typeof nowProviderOrOptions === 'function') {
      this.nowProvider = nowProviderOrOptions;
      this.persistencePath = undefined;
    } else {
      this.nowProvider = nowProviderOrOptions.nowProvider ?? (() => new Date());
      this.persistencePath = nowProviderOrOptions.persistencePath;
    }

    if (this.persistencePath && this.tryLoadFromDisk()) {
      return;
    }
    this.reset();
  }

  private tryLoadFromDisk(): boolean {
    if (!this.persistencePath || !fs.existsSync(this.persistencePath)) {
      return false;
    }
    try {
      const raw = fs.readFileSync(this.persistencePath, 'utf-8');
      const data = JSON.parse(raw) as Partial<PersistedStoreSnapshot>;
      if (
        data.schemaVersion !== 3 ||
        !Array.isArray(data.products) ||
        !Array.isArray(data.coupons)
      ) {
        return false;
      }
      this.products = data.products;
      this.coupons = data.coupons;
      this.bundleRules = Array.isArray(data.bundleRules)
        ? data.bundleRules
        : BUNDLE_RULES.map((b) => ({ ...b }));
      this.campaigns = data.campaigns ?? createInitialCampaignToggles();
      this.cartItems = Array.isArray(data.cartItems) ? data.cartItems : [];
      this.activeCouponCode = data.activeCouponCode ?? null;
      this.customerTier = data.customerTier ?? 'STANDARD';
      this.shippingMethod = data.shippingMethod ?? 'STANDARD';
      this.useLoyaltyPoints = Boolean(data.useLoyaltyPoints);
      this.walletBalanceKurus =
        typeof data.walletBalanceKurus === 'number'
          ? data.walletBalanceKurus
          : INITIAL_WALLET_BALANCE_KURUS;
      this.favorites = Array.isArray(data.favorites) ? data.favorites : [];
      this.orders = Array.isArray(data.orders) ? data.orders : [];
      this.orderSequence = typeof data.orderSequence === 'number' ? data.orderSequence : 1001;
      this.simulatedNowIso = data.simulatedNowIso ?? null;
      this.pendingWarnings = [];
      return true;
    } catch {
      return false;
    }
  }

  private persist(): void {
    if (!this.persistencePath) {
      return;
    }
    const snapshot: PersistedStoreSnapshot = {
      schemaVersion: 3,
      products: this.products,
      coupons: this.coupons,
      bundleRules: this.bundleRules,
      campaigns: this.campaigns,
      cartItems: this.cartItems,
      activeCouponCode: this.activeCouponCode,
      customerTier: this.customerTier,
      shippingMethod: this.shippingMethod,
      useLoyaltyPoints: this.useLoyaltyPoints,
      walletBalanceKurus: this.walletBalanceKurus,
      favorites: this.favorites,
      orders: this.orders,
      orderSequence: this.orderSequence,
      simulatedNowIso: this.simulatedNowIso
    };
    const dir = path.dirname(this.persistencePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.persistencePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.persistencePath);
  }

  public setNowProvider(provider: () => Date): void {
    this.nowProvider = provider;
  }

  public getNow(): Date {
    if (this.simulatedNowIso !== null) {
      return new Date(this.simulatedNowIso);
    }
    return this.nowProvider();
  }

  public reset(): void {
    this.products = createInitialProducts();
    this.coupons = createInitialCoupons();
    this.bundleRules = BUNDLE_RULES.map((b) => ({ ...b }));
    this.campaigns = createInitialCampaignToggles();
    this.cartItems = [];
    this.activeCouponCode = null;
    this.customerTier = 'STANDARD';
    this.shippingMethod = 'STANDARD';
    this.useLoyaltyPoints = false;
    this.walletBalanceKurus = INITIAL_WALLET_BALANCE_KURUS;
    this.favorites = [];
    this.orders = [];
    this.orderSequence = 1001;
    this.simulatedNowIso = null;
    this.pendingWarnings = [];
    this.persist();
  }

  public getProducts(): Product[] {
    return this.products.map((p) => structuredClone(p));
  }

  public getCoupons(): Coupon[] {
    return this.coupons.map((c) => ({ ...c }));
  }

  public getBundleRules(): BundleRule[] {
    return this.bundleRules.map((b) => ({ ...b }));
  }

  public getCampaigns(): CampaignToggles {
    return { ...this.campaigns };
  }

  public getFavorites(): string[] {
    return [...this.favorites];
  }

  public getOrders(): OrderRecord[] {
    return this.orders.map((o) => structuredClone(o));
  }

  public getCustomerContext(): CustomerContext {
    return {
      tier: this.customerTier,
      shippingMethod: this.shippingMethod,
      useLoyaltyPoints: this.useLoyaltyPoints,
      walletBalanceKurus: this.walletBalanceKurus,
      completedOrderCount: this.orders.filter((o) => o.status === 'APPROVED').length
    };
  }

  public getCart(): CartEvaluation {
    const prevCoupon = this.activeCouponCode;
    const outcome = evaluateCart({
      items: this.cartItems,
      products: this.products,
      coupons: this.coupons,
      activeCouponCode: this.activeCouponCode,
      now: this.getNow(),
      customer: this.getCustomerContext(),
      campaigns: this.campaigns,
      bundleRules: this.bundleRules
    });
    this.activeCouponCode = outcome.resolvedActiveCouponCode;

    if (prevCoupon !== this.activeCouponCode) {
      this.persist();
    }

    if (this.pendingWarnings.length > 0) {
      outcome.evaluation.warnings.unshift(...this.pendingWarnings);
      this.pendingWarnings = [];
    }

    return outcome.evaluation;
  }

  public getCouponRecommendations(): CouponRecommendation[] {
    return recommendCoupons({
      items: this.cartItems,
      products: this.products,
      coupons: this.coupons,
      now: this.getNow(),
      customer: this.getCustomerContext(),
      campaigns: this.campaigns,
      bundleRules: this.bundleRules
    });
  }

  public toggleFavorite(productId: unknown): { favorites: string[]; isFavorite: boolean } {
    if (typeof productId !== 'string' || productId.trim() === '') {
      throw new StoreError(400, 'INVALID_INPUT', 'Geçerli bir productId gönderilmelidir.');
    }
    const cleanId = productId.trim();
    const exists = this.products.some((p) => p.id === cleanId);
    if (!exists) {
      throw new StoreError(404, 'PRODUCT_NOT_FOUND', `"${cleanId}" kodlu ürün bulunamadı.`);
    }

    const idx = this.favorites.indexOf(cleanId);
    let isFavorite = false;
    if (idx === -1) {
      this.favorites.push(cleanId);
      isFavorite = true;
    } else {
      this.favorites.splice(idx, 1);
      isFavorite = false;
    }
    this.persist();
    return { favorites: this.getFavorites(), isFavorite };
  }

  public addProductReview(
    productId: unknown,
    input: Partial<AddReviewInput>
  ): { review: ProductReview; product: Product; products: Product[] } {
    if (typeof productId !== 'string' || productId.trim() === '') {
      throw new StoreError(400, 'INVALID_INPUT', 'Geçerli bir productId gönderilmelidir.');
    }
    const product = this.products.find((p) => p.id === productId.trim());
    if (!product) {
      throw new StoreError(404, 'PRODUCT_NOT_FOUND', `"${productId}" kodlu ürün bulunamadı.`);
    }

    const author = typeof input.author === 'string' ? input.author.trim() : '';
    const comment = typeof input.comment === 'string' ? input.comment.trim() : '';
    const rating = input.rating;

    if (author.length < 2 || author.length > 50) {
      throw new StoreError(
        400,
        'INVALID_REVIEW',
        'Yorum yazarı adı 2 ile 50 karakter arasında olmalıdır.'
      );
    }
    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new StoreError(
        400,
        'INVALID_REVIEW',
        'Değerlendirme puanı 1 ile 5 arasında bir tam sayı olmalıdır.'
      );
    }
    if (comment.length < 5 || comment.length > 300) {
      throw new StoreError(
        400,
        'INVALID_REVIEW',
        'Yorum metni 5 ile 300 karakter arasında olmalıdır.'
      );
    }

    const review: ProductReview = {
      id: `REV-${Date.now().toString().slice(-6)}`,
      author,
      rating: rating as 1 | 2 | 3 | 4 | 5,
      comment,
      createdAt: this.getNow().toISOString()
    };

    if (!product.reviews) {
      product.reviews = [];
    }
    product.reviews.unshift(review);

    const prevTotalScore = product.rating * product.reviewCount;
    product.reviewCount += 1;
    product.rating = Number(((prevTotalScore + rating) / product.reviewCount).toFixed(1));

    this.persist();
    return {
      review,
      product: structuredClone(product),
      products: this.getProducts()
    };
  }

  public createProduct(input: Partial<CreateProductInput>): {
    product: Product;
    products: Product[];
  } {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (name.length < 3 || name.length > 100) {
      throw new StoreError(
        400,
        'INVALID_PRODUCT_CONFIG',
        'Ürün adı 3 ile 100 karakter arasında olmalıdır.'
      );
    }

    if (
      typeof input.category !== 'string' ||
      !VALID_CATEGORIES.includes(input.category as ProductCategory)
    ) {
      throw new StoreError(400, 'INVALID_PRODUCT_CONFIG', 'Geçerli bir ürün kategorisi seçilmelidir.');
    }

    if (
      typeof input.priceKurus !== 'number' ||
      !Number.isInteger(input.priceKurus) ||
      input.priceKurus < 100 ||
      input.priceKurus > 50000000
    ) {
      throw new StoreError(
        400,
        'INVALID_PRODUCT_CONFIG',
        'Ürün fiyatı 1,00 TL (100 kuruş) ile 500.000,00 TL arasında tam kuruş olmalıdır.'
      );
    }

    if (input.vatRate !== 0 && input.vatRate !== 10 && input.vatRate !== 20) {
      throw new StoreError(
        400,
        'INVALID_PRODUCT_CONFIG',
        'KDV oranı yalnızca 0, 10 veya 20 olabilir.'
      );
    }

    if (
      typeof input.stock !== 'number' ||
      !Number.isInteger(input.stock) ||
      input.stock < 0 ||
      input.stock > 10000
    ) {
      throw new StoreError(
        400,
        'INVALID_PRODUCT_CONFIG',
        'Stok 0 ile 10.000 arasında bir tam sayı olmalıdır.'
      );
    }

    let productId = '';
    if (typeof input.id === 'string' && input.id.trim() !== '') {
      const candidate = input.id.trim().toUpperCase();
      if (!/^[A-Z0-9_-]{3,20}$/.test(candidate)) {
        throw new StoreError(
          400,
          'INVALID_PRODUCT_CONFIG',
          'Ürün kodu 3-20 karakterli harf/rakam/tire formatında olmalıdır.'
        );
      }
      if (this.products.some((p) => p.id === candidate)) {
        throw new StoreError(
          409,
          'PRODUCT_ALREADY_EXISTS',
          `"${candidate}" kodlu ürün zaten mevcut.`
        );
      }
      productId = candidate;
    } else {
      let seq = this.products.length + 1;
      do {
        productId = `PRD-${String(seq).padStart(2, '0')}`;
        seq += 1;
      } while (this.products.some((p) => p.id === productId));
    }

    const newProduct: Product = {
      id: productId,
      name,
      brand:
        typeof input.brand === 'string' && input.brand.trim().length >= 2
          ? input.brand.trim()
          : 'SepetLab Select',
      description:
        typeof input.description === 'string' && input.description.trim()
          ? input.description.trim()
          : `${name} (${input.category})`,
      category: input.category as ProductCategory,
      priceKurus: input.priceKurus,
      ...(typeof input.originalPriceKurus === 'number' &&
      input.originalPriceKurus > input.priceKurus
        ? { originalPriceKurus: input.originalPriceKurus }
        : {}),
      stock: input.stock,
      isBuy3Pay2: Boolean(input.isBuy3Pay2),
      vatRate: input.vatRate,
      rating: 5.0,
      reviewCount: 0,
      ...(input.badge ? { badge: input.badge.trim() } : input.isBuy3Pay2 ? { badge: '3 Al 2 Öde' } : {}),
      ...(input.specs ? { specs: input.specs } : {})
    };

    this.products.unshift(newProduct);
    this.persist();
    return {
      product: structuredClone(newProduct),
      products: this.getProducts()
    };
  }

  public updateProduct(
    productId: unknown,
    input: Partial<UpdateProductInput>
  ): { product: Product; products: Product[]; cart: CartEvaluation } {
    if (typeof productId !== 'string' || productId.trim() === '') {
      throw new StoreError(400, 'INVALID_INPUT', 'Geçerli bir productId gönderilmelidir.');
    }
    const product = this.products.find((p) => p.id === productId.trim());
    if (!product) {
      throw new StoreError(404, 'PRODUCT_NOT_FOUND', `"${productId}" kodlu ürün bulunamadı.`);
    }

    if (input.name !== undefined) {
      if (typeof input.name !== 'string' || input.name.trim().length < 3 || input.name.trim().length > 100) {
        throw new StoreError(400, 'INVALID_PRODUCT_CONFIG', 'Ürün adı 3-100 karakter olmalıdır.');
      }
      product.name = input.name.trim();
    }
    if (input.brand !== undefined) {
      if (typeof input.brand !== 'string' || input.brand.trim().length < 2) {
        throw new StoreError(400, 'INVALID_PRODUCT_CONFIG', 'Marka en az 2 karakter olmalıdır.');
      }
      product.brand = input.brand.trim();
    }
    if (input.description !== undefined) {
      if (typeof input.description !== 'string' || input.description.trim().length < 3) {
        throw new StoreError(400, 'INVALID_PRODUCT_CONFIG', 'Açıklama en az 3 karakter olmalıdır.');
      }
      product.description = input.description.trim();
    }
    if (input.category !== undefined) {
      if (
        typeof input.category !== 'string' ||
        !VALID_CATEGORIES.includes(input.category as ProductCategory)
      ) {
        throw new StoreError(400, 'INVALID_PRODUCT_CONFIG', 'Geçersiz kategori.');
      }
      product.category = input.category as ProductCategory;
    }
    if (input.priceKurus !== undefined) {
      if (
        typeof input.priceKurus !== 'number' ||
        !Number.isInteger(input.priceKurus) ||
        input.priceKurus < 100 ||
        input.priceKurus > 50000000
      ) {
        throw new StoreError(400, 'INVALID_PRODUCT_CONFIG', 'Geçersiz ürün fiyatı.');
      }
      product.priceKurus = input.priceKurus;
      if (input.originalPriceKurus === undefined) {
        delete product.originalPriceKurus;
      }
    }
    if (input.vatRate !== undefined) {
      if (input.vatRate !== 0 && input.vatRate !== 10 && input.vatRate !== 20) {
        throw new StoreError(400, 'INVALID_PRODUCT_CONFIG', 'KDV oranı 0, 10 veya 20 olmalıdır.');
      }
      product.vatRate = input.vatRate;
    }
    if (input.isBuy3Pay2 !== undefined) {
      if (typeof input.isBuy3Pay2 !== 'boolean') {
        throw new StoreError(400, 'INVALID_PRODUCT_CONFIG', 'isBuy3Pay2 boolean olmalıdır.');
      }
      product.isBuy3Pay2 = input.isBuy3Pay2;
    }
    if (input.stock !== undefined) {
      if (
        typeof input.stock !== 'number' ||
        !Number.isInteger(input.stock) ||
        input.stock < 0 ||
        input.stock > 10000
      ) {
        throw new StoreError(400, 'INVALID_PRODUCT_CONFIG', 'Stok 0-10000 tam sayı olmalıdır.');
      }
      this.syncProductTotalStock(product, input.stock);
    }

    this.persist();
    return {
      product: structuredClone(product),
      products: this.getProducts(),
      cart: this.getCart()
    };
  }

  public deleteProduct(productId: unknown): {
    deletedProductId: string;
    products: Product[];
    cart: CartEvaluation;
  } {
    if (typeof productId !== 'string' || productId.trim() === '') {
      throw new StoreError(400, 'INVALID_INPUT', 'Geçerli bir productId gönderilmelidir.');
    }
    const cleanId = productId.trim();
    const index = this.products.findIndex((p) => p.id === cleanId);
    if (index === -1) {
      throw new StoreError(404, 'PRODUCT_NOT_FOUND', `"${cleanId}" kodlu ürün bulunamadı.`);
    }

    const removed = this.products[index]!;
    this.products.splice(index, 1);

    const beforeLen = this.cartItems.length;
    this.cartItems = this.cartItems.filter((item) => item.productId !== cleanId);
    if (this.cartItems.length < beforeLen) {
      this.pendingWarnings.push(
        `"${removed.name}" katalogdan silindiği için sepetinizden çıkarıldı.`
      );
    }

    this.favorites = this.favorites.filter((fid) => fid !== cleanId);
    this.persist();

    return {
      deletedProductId: cleanId,
      products: this.getProducts(),
      cart: this.getCart()
    };
  }

  public applyBulkDiscount(
    category: unknown,
    discountPercent: unknown
  ): { updatedCount: number; products: Product[]; cart: CartEvaluation } {
    if (
      typeof category !== 'string' ||
      (category !== 'ALL' && !VALID_CATEGORIES.includes(category as ProductCategory))
    ) {
      throw new StoreError(
        400,
        'INVALID_BULK_DISCOUNT',
        'Geçerli bir kategori veya "ALL" seçilmelidir.'
      );
    }

    if (
      typeof discountPercent !== 'number' ||
      !Number.isInteger(discountPercent) ||
      discountPercent < 0 ||
      discountPercent > 70
    ) {
      throw new StoreError(
        400,
        'INVALID_BULK_DISCOUNT',
        'Toplu indirim oranı %0 ile %70 arasında bir tam sayı olmalıdır.'
      );
    }

    let updatedCount = 0;
    for (const product of this.products) {
      if (category !== 'ALL' && product.category !== category) {
        continue;
      }

      const listPrice = product.originalPriceKurus ?? product.priceKurus;
      if (discountPercent === 0) {
        product.priceKurus = listPrice;
        delete product.originalPriceKurus;
      } else {
        product.originalPriceKurus = listPrice;
        product.priceKurus = Math.max(
          100,
          Math.round((listPrice * (100 - discountPercent)) / 100)
        );
      }
      updatedCount += 1;
    }

    this.persist();
    return {
      updatedCount,
      products: this.getProducts(),
      cart: this.getCart()
    };
  }

  private syncProductTotalStock(product: Product, newTotalStock: number): void {
    if (!product.variants || product.variants.length === 0) {
      product.stock = newTotalStock;
      this.clampCartQuantityForProduct(product.id, product.name, newTotalStock);
      return;
    }

    if (newTotalStock === 0) {
      for (const variant of product.variants) {
        variant.stock = 0;
      }
      product.stock = 0;
    } else {
      const hasPositive = product.variants.some((v) => v.stock > 0);
      const weights = hasPositive
        ? product.variants.map((v) => (v.stock > 0 ? v.stock : 0))
        : product.variants.map(() => 1);
      const allocated = allocateProportionalKurus(newTotalStock, weights);
      product.variants.forEach((variant, idx) => {
        variant.stock = allocated[idx] ?? 0;
      });
      product.stock = newTotalStock;
    }

    this.cartItems = this.cartItems.filter((item) => {
      if (item.productId !== product.id) {
        return true;
      }
      const variant = product.variants?.find((v) => v.id === item.variantId);
      const label = variant ? ` (${variant.label})` : '';
      if (!variant || variant.stock === 0) {
        this.pendingWarnings.push(
          `"${product.name}${label}" stoğu 0'a çekildiği için sepetinizden otomatik çıkarıldı.`
        );
        return false;
      }
      if (item.quantity > variant.stock) {
        item.quantity = variant.stock;
        this.pendingWarnings.push(
          `"${product.name}${label}" stoğu ${variant.stock} adet olarak güncellendiği için sepet miktarınız ${variant.stock} adede düşürüldü.`
        );
      }
      return true;
    });
  }

  private clampCartQuantityForProduct(productId: string, productName: string, stock: number): void {
    const cartIndex = this.cartItems.findIndex((i) => i.productId === productId);
    if (cartIndex !== -1) {
      const cartItem = this.cartItems[cartIndex];
      if (cartItem && cartItem.quantity > stock) {
        if (stock === 0) {
          this.cartItems.splice(cartIndex, 1);
          this.pendingWarnings.push(
            `"${productName}" stoğu 0'a çekildiği için sepetinizden otomatik çıkarıldı.`
          );
        } else {
          cartItem.quantity = stock;
          this.pendingWarnings.push(
            `"${productName}" stoğu ${stock} adet olarak güncellendiği için sepet miktarınız ${stock} adede düşürüldü.`
          );
        }
      }
    }
  }

  public updatePreferences(input: {
    customerTier?: unknown;
    shippingMethod?: unknown;
    useLoyaltyPoints?: unknown;
  }): CartEvaluation {
    if (input.customerTier !== undefined) {
      if (
        typeof input.customerTier !== 'string' ||
        !VALID_TIERS.includes(input.customerTier as CustomerTier)
      ) {
        throw new StoreError(
          400,
          'INVALID_INPUT',
          'Geçersiz müşteri segmenti. Geçerli değerler: STANDARD, STUDENT, VIP.'
        );
      }
      this.customerTier = input.customerTier as CustomerTier;
    }

    if (input.shippingMethod !== undefined) {
      if (
        typeof input.shippingMethod !== 'string' ||
        !VALID_SHIPPING_METHODS.includes(input.shippingMethod as ShippingMethod)
      ) {
        throw new StoreError(
          400,
          'INVALID_INPUT',
          'Geçersiz kargo yöntemi. Geçerli değerler: STANDARD, EXPRESS.'
        );
      }
      this.shippingMethod = input.shippingMethod as ShippingMethod;
    }

    if (input.useLoyaltyPoints !== undefined) {
      if (typeof input.useLoyaltyPoints !== 'boolean') {
        throw new StoreError(400, 'INVALID_INPUT', 'useLoyaltyPoints boolean olmalıdır.');
      }
      this.useLoyaltyPoints = input.useLoyaltyPoints;
    }

    this.persist();
    return this.getCart();
  }

  public updateCampaigns(input: Partial<Record<keyof CampaignToggles, unknown>>): {
    campaigns: CampaignToggles;
    cart: CartEvaluation;
  } {
    const keys: Array<keyof CampaignToggles> = [
      'buy3Pay2Enabled',
      'bundleEnabled',
      'tieredThresholdEnabled',
      'studentDiscountEnabled'
    ];

    for (const key of keys) {
      if (input[key] !== undefined) {
        if (typeof input[key] !== 'boolean') {
          throw new StoreError(400, 'INVALID_INPUT', `${key} boolean olmalıdır.`);
        }
        this.campaigns[key] = input[key] as boolean;
      }
    }

    this.persist();
    return {
      campaigns: this.getCampaigns(),
      cart: this.getCart()
    };
  }

  public createCoupon(rawInput: Partial<CreateCouponInput>): {
    coupon: Coupon;
    coupons: Coupon[];
  } {
    const normalized = normalizeCouponCode(rawInput.code);
    if (!normalized) {
      throw new StoreError(
        400,
        'INVALID_COUPON_FORMAT',
        'Kupon kodu yalnızca harf, rakam, tire (-) ve alt çizgi (_) içerebilir (2-32 karakter).'
      );
    }

    if (this.coupons.some((c) => c.code === normalized)) {
      throw new StoreError(
        409,
        'COUPON_ALREADY_EXISTS',
        `"${normalized}" kodlu kupon zaten mevcut.`
      );
    }

    if (
      typeof rawInput.title !== 'string' ||
      rawInput.title.trim().length < 3 ||
      rawInput.title.trim().length > 80
    ) {
      throw new StoreError(
        400,
        'INVALID_COUPON_CONFIG',
        'Kupon başlığı 3-80 karakter uzunluğunda olmalıdır.'
      );
    }

    const type = rawInput.type;
    if (
      type !== 'FIXED' &&
      type !== 'PERCENTAGE' &&
      type !== 'CATEGORY_PERCENTAGE' &&
      type !== 'FREE_SHIPPING'
    ) {
      throw new StoreError(400, 'INVALID_COUPON_CONFIG', 'Geçersiz kupon türü.');
    }

    if (typeof rawInput.value !== 'number' || !Number.isInteger(rawInput.value)) {
      throw new StoreError(400, 'INVALID_COUPON_CONFIG', 'Kupon değeri tam sayı olmalıdır.');
    }

    if (type === 'FIXED' && (rawInput.value < 100 || rawInput.value > 500000)) {
      throw new StoreError(
        400,
        'INVALID_COUPON_CONFIG',
        'Sabit indirim kuponu 1,00 TL (100 kuruş) ile 5.000,00 TL (500.000 kuruş) arasında olmalıdır.'
      );
    }

    if (
      (type === 'PERCENTAGE' || type === 'CATEGORY_PERCENTAGE') &&
      (rawInput.value < 1 || rawInput.value > 90)
    ) {
      throw new StoreError(
        400,
        'INVALID_COUPON_CONFIG',
        'Yüzde kupon oranı %1 ile %90 arasında olmalıdır.'
      );
    }

    if (type === 'CATEGORY_PERCENTAGE') {
      if (
        typeof rawInput.targetCategory !== 'string' ||
        !VALID_CATEGORIES.includes(rawInput.targetCategory as ProductCategory)
      ) {
        throw new StoreError(
          400,
          'INVALID_COUPON_CONFIG',
          'Kategori kuponu için geçerli bir hedef kategori seçilmelidir.'
        );
      }
    }

    if (
      typeof rawInput.minCartAmountKurus !== 'number' ||
      !Number.isInteger(rawInput.minCartAmountKurus) ||
      rawInput.minCartAmountKurus < 0
    ) {
      throw new StoreError(
        400,
        'INVALID_COUPON_CONFIG',
        'Minimum sepet tutarı 0 veya daha büyük tam sayı olmalıdır.'
      );
    }

    if (
      typeof rawInput.maxUsage !== 'number' ||
      !Number.isInteger(rawInput.maxUsage) ||
      rawInput.maxUsage < 1
    ) {
      throw new StoreError(
        400,
        'INVALID_COUPON_CONFIG',
        'Maksimum kullanım limiti en az 1 olmalıdır.'
      );
    }

    const startsMs = Date.parse(String(rawInput.startsAt ?? ''));
    const expiresMs = Date.parse(String(rawInput.expiresAt ?? ''));
    if (Number.isNaN(startsMs) || Number.isNaN(expiresMs) || expiresMs <= startsMs) {
      throw new StoreError(
        400,
        'INVALID_COUPON_CONFIG',
        'Bitiş tarihi geçerli bir ISO tarih olmalı ve başlangıç tarihinden sonra olmalıdır.'
      );
    }

    if (rawInput.maxDiscountKurus !== undefined) {
      if (
        typeof rawInput.maxDiscountKurus !== 'number' ||
        !Number.isSafeInteger(rawInput.maxDiscountKurus) ||
        rawInput.maxDiscountKurus < 100
      ) {
        throw new StoreError(
          400,
          'INVALID_COUPON_CONFIG',
          'Maksimum indirim tavanı en az 100 kuruş (1,00 TL) tam sayı olmalıdır.'
        );
      }
    }

    if (rawInput.minItemCount !== undefined) {
      if (
        typeof rawInput.minItemCount !== 'number' ||
        !Number.isSafeInteger(rawInput.minItemCount) ||
        rawInput.minItemCount < 1 ||
        rawInput.minItemCount > 1000
      ) {
        throw new StoreError(
          400,
          'INVALID_COUPON_CONFIG',
          'Minimum ürün adedi 1 ile 1000 arasında tam sayı olmalıdır.'
        );
      }
    }

    let cleanedAllowedTiers: CustomerTier[] | undefined;
    if (rawInput.allowedTiers !== undefined) {
      if (
        !Array.isArray(rawInput.allowedTiers) ||
        !rawInput.allowedTiers.every(
          (t) => typeof t === 'string' && VALID_TIERS.includes(t as CustomerTier)
        )
      ) {
        throw new StoreError(
          400,
          'INVALID_COUPON_CONFIG',
          'allowedTiers geçerli segment değerlerinden (STANDARD, STUDENT, VIP) oluşmalıdır.'
        );
      }
      if (rawInput.allowedTiers.length > 0) {
        cleanedAllowedTiers = [...new Set(rawInput.allowedTiers as CustomerTier[])];
      }
    }

    if (rawInput.firstOrderOnly !== undefined && typeof rawInput.firstOrderOnly !== 'boolean') {
      throw new StoreError(
        400,
        'INVALID_COUPON_CONFIG',
        'firstOrderOnly alanı boolean (true/false) olmalıdır.'
      );
    }

    if (
      rawInput.stackableWithAutoCampaigns !== undefined &&
      typeof rawInput.stackableWithAutoCampaigns !== 'boolean'
    ) {
      throw new StoreError(
        400,
        'INVALID_COUPON_CONFIG',
        'stackableWithAutoCampaigns alanı boolean (true/false) olmalıdır.'
      );
    }

    const newCoupon: Coupon = {
      code: normalized,
      title: rawInput.title.trim(),
      description:
        typeof rawInput.description === 'string' && rawInput.description.trim()
          ? rawInput.description.trim()
          : `${rawInput.title.trim()} (Özel tanımlı kupon)`,
      type,
      value: type === 'FREE_SHIPPING' ? 0 : rawInput.value,
      ...(rawInput.maxDiscountKurus !== undefined
        ? { maxDiscountKurus: rawInput.maxDiscountKurus }
        : {}),
      minCartAmountKurus: rawInput.minCartAmountKurus,
      ...(type === 'CATEGORY_PERCENTAGE' && rawInput.targetCategory
        ? { targetCategory: rawInput.targetCategory }
        : {}),
      ...(cleanedAllowedTiers ? { allowedTiers: cleanedAllowedTiers } : {}),
      ...(rawInput.firstOrderOnly ? { firstOrderOnly: true } : {}),
      ...(rawInput.minItemCount !== undefined ? { minItemCount: rawInput.minItemCount } : {}),
      stackableWithAutoCampaigns:
        typeof rawInput.stackableWithAutoCampaigns === 'boolean'
          ? rawInput.stackableWithAutoCampaigns
          : true,
      startsAt: new Date(startsMs).toISOString(),
      expiresAt: new Date(expiresMs).toISOString(),
      maxUsage: rawInput.maxUsage,
      usedCount: 0,
      isActive: true
    };

    this.coupons.unshift(newCoupon);
    this.persist();
    return {
      coupon: { ...newCoupon },
      coupons: this.getCoupons()
    };
  }

  public toggleCoupon(rawCode: unknown): {
    coupon: Coupon;
    coupons: Coupon[];
    cart: CartEvaluation;
  } {
    const normalized = normalizeCouponCode(rawCode);
    if (!normalized) {
      throw new StoreError(400, 'INVALID_COUPON_FORMAT', 'Geçersiz kupon kodu formatı.');
    }
    const coupon = this.coupons.find((c) => c.code === normalized);
    if (!coupon) {
      throw new StoreError(404, 'COUPON_NOT_FOUND', `"${normalized}" kuponu bulunamadı.`);
    }

    coupon.isActive = !coupon.isActive;
    const cart = this.getCart();
    this.persist();
    return {
      coupon: { ...coupon },
      coupons: this.getCoupons(),
      cart
    };
  }

  public updateProductStock(
    productId: unknown,
    stock: unknown,
    variantId?: unknown
  ): {
    product: Product;
    products: Product[];
    cart: CartEvaluation;
  } {
    if (typeof productId !== 'string' || productId.trim() === '') {
      throw new StoreError(400, 'INVALID_INPUT', 'Geçerli bir productId gönderilmelidir.');
    }
    if (typeof stock !== 'number' || !Number.isInteger(stock) || stock < 0 || stock > 1000) {
      throw new StoreError(
        400,
        'INVALID_QUANTITY',
        'Stok değeri 0 ile 1000 arasında bir tam sayı olmalıdır.'
      );
    }
    if (variantId !== undefined && variantId !== null && typeof variantId !== 'string') {
      throw new StoreError(400, 'INVALID_INPUT', 'variantId metin (string) olmalıdır.');
    }

    const product = this.products.find((p) => p.id === productId.trim());
    if (!product) {
      throw new StoreError(404, 'PRODUCT_NOT_FOUND', `"${productId}" kodlu ürün bulunamadı.`);
    }

    if (typeof variantId === 'string' && variantId.trim() !== '') {
      const cleanVariantId = variantId.trim();
      if (!product.variants || product.variants.length === 0) {
        throw new StoreError(
          404,
          'VARIANT_NOT_FOUND',
          `"${product.name}" ürününde varyant tanımlı değildir.`
        );
      }
      const targetVariant = product.variants.find((v) => v.id === cleanVariantId);
      if (!targetVariant) {
        throw new StoreError(
          404,
          'VARIANT_NOT_FOUND',
          `"${product.name}" ürünü için "${cleanVariantId}" varyantı bulunamadı.`
        );
      }
      targetVariant.stock = stock;
      product.stock = product.variants.reduce((sum, v) => sum + v.stock, 0);

      this.cartItems = this.cartItems.filter((item) => {
        if (item.productId !== product.id || item.variantId !== targetVariant.id) {
          return true;
        }
        if (stock === 0) {
          this.pendingWarnings.push(
            `"${product.name} (${targetVariant.label})" stoğu 0'a çekildiği için sepetinizden otomatik çıkarıldı.`
          );
          return false;
        }
        if (item.quantity > stock) {
          item.quantity = stock;
          this.pendingWarnings.push(
            `"${product.name} (${targetVariant.label})" stoğu ${stock} adet olarak güncellendiği için sepet miktarınız ${stock} adede düşürüldü.`
          );
        }
        return true;
      });
    } else {
      this.syncProductTotalStock(product, stock);
    }

    this.persist();
    return {
      product: structuredClone(product),
      products: this.getProducts(),
      cart: this.getCart()
    };
  }

  public setSimulatedTime(isoTime: unknown): {
    simulatedTime: string | null;
    currentTime: string;
    cart: CartEvaluation;
  } {
    if (isoTime === null || isoTime === '') {
      this.simulatedNowIso = null;
      this.persist();
      return {
        simulatedTime: null,
        currentTime: this.getNow().toISOString(),
        cart: this.getCart()
      };
    }

    if (typeof isoTime !== 'string') {
      throw new StoreError(
        400,
        'INVALID_TIME_FORMAT',
        'Tarih değeri ISO 8601 metni veya null olmalıdır.'
      );
    }

    const parsedMs = Date.parse(isoTime);
    if (Number.isNaN(parsedMs)) {
      throw new StoreError(400, 'INVALID_TIME_FORMAT', `"${isoTime}" geçerli bir tarih formatı değil.`);
    }

    this.simulatedNowIso = new Date(parsedMs).toISOString();
    this.persist();
    return {
      simulatedTime: this.simulatedNowIso,
      currentTime: this.getNow().toISOString(),
      cart: this.getCart()
    };
  }

  public addItem(productId: unknown, quantity: unknown, variantId?: unknown): CartEvaluation {
    if (typeof productId !== 'string' || productId.trim() === '') {
      throw new StoreError(
        400,
        'INVALID_INPUT',
        'Geçerli bir productId string değeri gönderilmelidir.'
      );
    }
    if (
      typeof quantity !== 'number' ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 10000
    ) {
      throw new StoreError(
        400,
        'INVALID_QUANTITY',
        'Miktar (quantity) 1 ile 10.000 arasında bir tam sayı olmalıdır.'
      );
    }
    if (variantId !== undefined && variantId !== null && typeof variantId !== 'string') {
      throw new StoreError(400, 'INVALID_INPUT', 'variantId metin (string) olmalıdır.');
    }

    const product = this.products.find((p) => p.id === productId.trim());
    if (!product) {
      throw new StoreError(404, 'PRODUCT_NOT_FOUND', `"${productId}" kodlu ürün bulunamadı.`);
    }

    let resolvedVariantId: string | undefined;
    let availableStock = product.stock;
    let displayName = product.name;

    if (product.variants && product.variants.length > 0) {
      const requestedVariant =
        typeof variantId === 'string' && variantId.trim() !== ''
          ? product.variants.find((v) => v.id === variantId.trim())
          : product.variants.find((v) => v.stock > 0) ?? product.variants[0];

      if (!requestedVariant) {
        throw new StoreError(
          404,
          'VARIANT_NOT_FOUND',
          `"${product.name}" ürünü için "${variantId}" varyantı bulunamadı.`
        );
      }
      resolvedVariantId = requestedVariant.id;
      availableStock = requestedVariant.stock;
      displayName = `${product.name} (${requestedVariant.label})`;
    } else if (typeof variantId === 'string' && variantId.trim() !== '') {
      throw new StoreError(
        404,
        'VARIANT_NOT_FOUND',
        `"${product.name}" ürününde varyant tanımlı değildir.`
      );
    }

    if (availableStock <= 0) {
      throw new StoreError(
        409,
        'OUT_OF_STOCK',
        `"${displayName}" ürünü tükenmiştir (Stok: 0).`,
        { productId: product.id, ...(resolvedVariantId ? { variantId: resolvedVariantId } : {}), availableStock: 0 }
      );
    }

    const targetKey = makeCartItemKey(product.id, resolvedVariantId);
    const existing = this.cartItems.find(
      (item) => makeCartItemKey(item.productId, item.variantId) === targetKey
    );
    const currentQuantity = existing ? existing.quantity : 0;
    const nextQuantity = currentQuantity + quantity;

    if (nextQuantity > availableStock) {
      throw new StoreError(
        409,
        'INSUFFICIENT_STOCK',
        `"${displayName}" için maksimum ${availableStock} adet eklenebilir (Sepette: ${currentQuantity}, İstenen: +${quantity}).`,
        {
          productId: product.id,
          ...(resolvedVariantId ? { variantId: resolvedVariantId } : {}),
          availableStock,
          currentQuantity,
          requestedQuantity: quantity
        }
      );
    }

    if (existing) {
      existing.quantity = nextQuantity;
    } else {
      this.cartItems.push({
        productId: product.id,
        ...(resolvedVariantId ? { variantId: resolvedVariantId } : {}),
        quantity
      });
    }

    this.persist();
    return this.getCart();
  }

  private findCartItemIndex(itemKeyOrProductId: string): number {
    const exactIndex = this.cartItems.findIndex(
      (item) => makeCartItemKey(item.productId, item.variantId) === itemKeyOrProductId
    );
    if (exactIndex !== -1) {
      return exactIndex;
    }
    if (!itemKeyOrProductId.includes('::')) {
      return this.cartItems.findIndex((item) => item.productId === itemKeyOrProductId);
    }
    return -1;
  }

  public updateItemQuantity(itemKeyOrProductId: unknown, quantity: unknown): CartEvaluation {
    if (typeof itemKeyOrProductId !== 'string' || itemKeyOrProductId.trim() === '') {
      throw new StoreError(400, 'INVALID_INPUT', 'Geçerli bir ürün/kalem anahtarı gönderilmelidir.');
    }
    if (
      typeof quantity !== 'number' ||
      !Number.isSafeInteger(quantity) ||
      quantity < 0 ||
      quantity > 10000
    ) {
      throw new StoreError(
        400,
        'INVALID_QUANTITY',
        'Miktar (quantity) 0 ile 10.000 arasında bir tam sayı olmalıdır.'
      );
    }

    const cleanKey = itemKeyOrProductId.trim();
    const baseProductId = cleanKey.split('::')[0] ?? cleanKey;
    const product = this.products.find((p) => p.id === baseProductId);
    if (!product) {
      throw new StoreError(404, 'PRODUCT_NOT_FOUND', `"${baseProductId}" kodlu ürün bulunamadı.`);
    }

    const itemIndex = this.findCartItemIndex(cleanKey);
    if (itemIndex === -1) {
      throw new StoreError(
        404,
        'CART_ITEM_NOT_FOUND',
        `"${product.name}" ürünü sepetinizde bulunmamaktadır.`
      );
    }

    if (quantity === 0) {
      this.cartItems.splice(itemIndex, 1);
      this.persist();
      return this.getCart();
    }

    const target = this.cartItems[itemIndex]!;
    const variant = target.variantId
      ? product.variants?.find((v) => v.id === target.variantId)
      : undefined;
    const availableStock = variant ? variant.stock : product.stock;

    if (quantity > availableStock) {
      throw new StoreError(
        409,
        'INSUFFICIENT_STOCK',
        `"${product.name}${variant ? ` (${variant.label})` : ''}" için stok sınırı ${availableStock} adettir.`,
        { productId: product.id, availableStock, requestedQuantity: quantity }
      );
    }

    target.quantity = quantity;
    this.persist();
    return this.getCart();
  }

  public removeItem(itemKeyOrProductId: unknown): CartEvaluation {
    if (typeof itemKeyOrProductId !== 'string' || itemKeyOrProductId.trim() === '') {
      throw new StoreError(400, 'INVALID_INPUT', 'Geçerli bir ürün/kalem anahtarı gönderilmelidir.');
    }
    const cleanKey = itemKeyOrProductId.trim();
    const itemIndex = this.findCartItemIndex(cleanKey);
    if (itemIndex === -1) {
      throw new StoreError(
        404,
        'CART_ITEM_NOT_FOUND',
        `"${cleanKey}" ürünü sepetinizde bulunmamaktadır.`
      );
    }

    this.cartItems.splice(itemIndex, 1);
    this.persist();
    return this.getCart();
  }

  public clearCart(): CartEvaluation {
    this.cartItems = [];
    this.activeCouponCode = null;
    this.persist();
    return this.getCart();
  }

  public applyCoupon(rawCode: unknown): CartEvaluation {
    if (typeof rawCode !== 'string') {
      throw new StoreError(400, 'INVALID_COUPON_FORMAT', 'Kupon kodu metin (string) olmalıdır.');
    }

    const validation = tryApplyCoupon({
      rawCode,
      items: this.cartItems,
      products: this.products,
      coupons: this.coupons,
      existingCouponCode: this.activeCouponCode,
      now: this.getNow(),
      customer: this.getCustomerContext(),
      campaigns: this.campaigns,
      bundleRules: this.bundleRules
    });

    if (!validation.valid) {
      throw new StoreError(
        couponErrorToStatus(validation.code),
        validation.code,
        validation.message,
        validation.details
      );
    }

    this.activeCouponCode = validation.coupon.code;
    this.persist();
    return this.getCart();
  }

  public removeCoupon(): CartEvaluation {
    if (this.activeCouponCode === null) {
      throw new StoreError(400, 'NO_ACTIVE_COUPON', 'Sepette kaldırılacak aktif bir kupon bulunmuyor.');
    }
    this.activeCouponCode = null;
    this.persist();
    return this.getCart();
  }

  public checkout(input: Partial<CheckoutInput>): {
    order: OrderRecord;
    cart: CartEvaluation;
    walletBalanceKurus: number;
  } {
    const now = this.getNow();
    const previousCouponCode = this.activeCouponCode;

    const outcome = evaluateCart({
      items: this.cartItems,
      products: this.products,
      coupons: this.coupons,
      activeCouponCode: this.activeCouponCode,
      now,
      customer: this.getCustomerContext(),
      campaigns: this.campaigns,
      bundleRules: this.bundleRules
    });

    if (outcome.evaluation.totalItemCount === 0) {
      throw new StoreError(400, 'EMPTY_CART', 'Boş sepet ile ödeme yapılamaz.');
    }

    if (previousCouponCode !== null && outcome.resolvedActiveCouponCode === null) {
      const recheck = tryApplyCoupon({
        rawCode: previousCouponCode,
        items: this.cartItems,
        products: this.products,
        coupons: this.coupons,
        existingCouponCode: null,
        now,
        customer: this.getCustomerContext(),
        campaigns: this.campaigns,
        bundleRules: this.bundleRules
      });
      const failureCode: ErrorCode = !recheck.valid ? recheck.code : 'COUPON_EXPIRED';
      const failureMsg = !recheck.valid
        ? recheck.message
        : (outcome.evaluation.warnings[0] ??
          `"${previousCouponCode}" kuponu geçerliliğini yitirdi; sepet tutarı güncellendi.`);

      this.activeCouponCode = null;
      this.persist();
      throw new StoreError(couponErrorToStatus(failureCode), failureCode, failureMsg);
    }

    for (const item of outcome.evaluation.items) {
      const product = this.products.find((p) => p.id === item.productId);
      if (!product) {
        throw new StoreError(404, 'PRODUCT_NOT_FOUND', `"${item.productId}" ürünü artık mevcut değil.`);
      }
      const variant = item.variantId
        ? product.variants?.find((v) => v.id === item.variantId)
        : undefined;
      const availableStock = variant ? variant.stock : product.stock;

      if (availableStock < item.quantity) {
        throw new StoreError(
          409,
          availableStock === 0 ? 'OUT_OF_STOCK' : 'INSUFFICIENT_STOCK',
          `"${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ''}" için yeterli stok kalmadı (Mevcut: ${availableStock}, Sepet: ${item.quantity}).`
        );
      }
    }

    const paymentResult = validateAndSimulatePayment(input, now, {
      grandTotalKurus: outcome.evaluation.grandTotalKurus,
      itemsPayableAfterPointsKurus: outcome.evaluation.itemsPayableAfterPointsKurus
    });

    if (!paymentResult.ok) {
      let status = 400;
      if (
        paymentResult.code === 'PAYMENT_INSUFFICIENT_FUNDS' ||
        paymentResult.code === 'PAYMENT_DECLINED_BY_BANK' ||
        paymentResult.code === 'PAYMENT_3DS_FAILED'
      ) {
        status = 402;
      } else if (paymentResult.code === 'INSTALLMENT_MIN_AMOUNT_NOT_MET') {
        status = 409;
      }
      throw new StoreError(status, paymentResult.code, paymentResult.message);
    }

    // Atomik stok düşümü (varyant varsa varyanttan düş, ana ürün stoğunu senkronize et)
    for (const item of outcome.evaluation.items) {
      const product = this.products.find((p) => p.id === item.productId);
      if (!product) continue;
      if (item.variantId && product.variants) {
        const variant = product.variants.find((v) => v.id === item.variantId);
        if (variant) {
          variant.stock -= item.quantity;
        }
        product.stock = product.variants.reduce((sum, v) => sum + v.stock, 0);
      } else {
        product.stock -= item.quantity;
      }
    }

    if (outcome.evaluation.activeCoupon) {
      const coupon = this.coupons.find((c) => c.code === outcome.evaluation.activeCoupon?.code);
      if (coupon) {
        coupon.usedCount += 1;
      }
    }

    const netPaidItemsKurus = Math.max(
      0,
      outcome.evaluation.itemsPayableAfterPointsKurus - paymentResult.bankTransferDiscountKurus
    );
    const earnedLoyaltyPointsKurus = Math.round(
      netPaidItemsKurus * (this.customerTier === 'VIP' ? 0.05 : 0.02)
    );
    this.walletBalanceKurus =
      this.walletBalanceKurus -
      outcome.evaluation.loyaltyPointsUsedKurus +
      earnedLoyaltyPointsKurus;

    const totalSavingsKurus =
      outcome.evaluation.totalSavingsKurus + paymentResult.bankTransferDiscountKurus;

    const orderId = `ORD-${this.orderSequence++}`;
    const order: OrderRecord = {
      orderId,
      status: 'APPROVED',
      createdAt: now.toISOString(),
      customerTier: this.customerTier,
      shippingMethod: this.shippingMethod,
      items: structuredClone(outcome.evaluation.items),
      appliedCouponCode: outcome.evaluation.activeCoupon?.code ?? null,
      pricing: {
        grossSubtotalKurus: outcome.evaluation.grossSubtotalKurus,
        grossSubtotal: outcome.evaluation.grossSubtotal,
        buy3Pay2DiscountKurus: outcome.evaluation.buy3Pay2DiscountKurus,
        buy3Pay2Discount: outcome.evaluation.buy3Pay2Discount,
        bundleDiscountKurus: outcome.evaluation.bundleDiscountKurus,
        bundleDiscount: outcome.evaluation.bundleDiscount,
        thresholdDiscountKurus: outcome.evaluation.thresholdDiscountKurus,
        thresholdDiscount: outcome.evaluation.thresholdDiscount,
        segmentDiscountKurus: outcome.evaluation.segmentDiscountKurus,
        segmentDiscount: outcome.evaluation.segmentDiscount,
        couponDiscountKurus: outcome.evaluation.couponDiscountKurus,
        couponDiscount: outcome.evaluation.couponDiscount,
        loyaltyPointsUsedKurus: outcome.evaluation.loyaltyPointsUsedKurus,
        loyaltyPointsUsed: outcome.evaluation.loyaltyPointsUsed,
        bankTransferDiscountKurus: paymentResult.bankTransferDiscountKurus,
        bankTransferDiscount: fromKurus(paymentResult.bankTransferDiscountKurus),
        installmentFeeKurus: paymentResult.installmentFeeKurus,
        installmentFee: fromKurus(paymentResult.installmentFeeKurus),
        shippingCostKurus: outcome.evaluation.shippingCostKurus,
        shippingCost: outcome.evaluation.shippingCost,
        totalVatKurus: outcome.evaluation.totalVatKurus,
        totalVat: outcome.evaluation.totalVat,
        taxBreakdown: structuredClone(outcome.evaluation.taxBreakdown),
        grandTotalKurus: paymentResult.finalPayableKurus,
        grandTotal: fromKurus(paymentResult.finalPayableKurus),
        totalSavingsKurus,
        totalSavings: fromKurus(totalSavingsKurus),
        earnedLoyaltyPointsKurus,
        earnedLoyaltyPoints: fromKurus(earnedLoyaltyPointsKurus)
      },
      paymentSummary: {
        method: paymentResult.method,
        ...(paymentResult.cardHolder ? { cardHolder: paymentResult.cardHolder } : {}),
        ...(paymentResult.maskedCardNumber
          ? { maskedCardNumber: paymentResult.maskedCardNumber }
          : {}),
        ...(paymentResult.cardScheme ? { cardScheme: paymentResult.cardScheme } : {}),
        ...(paymentResult.formattedExpiry ? { expiry: paymentResult.formattedExpiry } : {}),
        installments: paymentResult.installments,
        ...(paymentResult.monthlyInstallmentKurus !== undefined
          ? { monthlyInstallmentKurus: paymentResult.monthlyInstallmentKurus }
          : {}),
        ...(paymentResult.used3DSecure !== undefined
          ? { used3DSecure: paymentResult.used3DSecure }
          : {}),
        ...(paymentResult.senderName ? { senderName: paymentResult.senderName } : {}),
        status: 'APPROVED',
        transactionRef: `TRX-${orderId}-${now.getTime().toString().slice(-6)}`
      }
    };

    this.orders.unshift(order);
    this.cartItems = [];
    this.activeCouponCode = null;
    this.useLoyaltyPoints = false;
    this.persist();

    return {
      order,
      cart: this.getCart(),
      walletBalanceKurus: this.walletBalanceKurus
    };
  }

  public cancelOrder(orderId: unknown): {
    order: OrderRecord;
    products: Product[];
    coupons: Coupon[];
    walletBalanceKurus: number;
    cart: CartEvaluation;
  } {
    if (typeof orderId !== 'string' || orderId.trim() === '') {
      throw new StoreError(400, 'INVALID_INPUT', 'Geçerli bir sipariş numarası gönderilmelidir.');
    }

    const order = this.orders.find((o) => o.orderId === orderId.trim());
    if (!order) {
      throw new StoreError(404, 'ORDER_NOT_FOUND', `"${orderId}" numaralı sipariş bulunamadı.`);
    }

    if (order.status === 'CANCELLED') {
      throw new StoreError(
        409,
        'ORDER_ALREADY_CANCELLED',
        `"${order.orderId}" numaralı sipariş zaten iptal edilmiştir.`
      );
    }

    const nextWallet =
      this.walletBalanceKurus +
      order.pricing.loyaltyPointsUsedKurus -
      order.pricing.earnedLoyaltyPointsKurus;

    if (nextWallet < 0) {
      throw new StoreError(
        409,
        'LOYALTY_POINTS_ALREADY_SPENT',
        `Bu siparişten kazanılan ${formatTL(
          order.pricing.earnedLoyaltyPointsKurus
        )} SepetPuan başka bir siparişte harcandığı için otomatik iade yapılamaz.`
      );
    }

    order.status = 'CANCELLED';
    order.cancelledAt = this.getNow().toISOString();
    this.walletBalanceKurus = nextWallet;

    for (const item of order.items) {
      const product = this.products.find((p) => p.id === item.productId);
      if (!product) continue;
      if (item.variantId && product.variants) {
        const variant = product.variants.find((v) => v.id === item.variantId);
        if (variant) {
          variant.stock += item.quantity;
        }
        product.stock = product.variants.reduce((sum, v) => sum + v.stock, 0);
      } else {
        product.stock += item.quantity;
      }
    }

    if (order.appliedCouponCode) {
      const coupon = this.coupons.find((c) => c.code === order.appliedCouponCode);
      if (coupon && coupon.usedCount > 0) {
        coupon.usedCount -= 1;
      }
    }

    this.persist();
    return {
      order: structuredClone(order),
      products: this.getProducts(),
      coupons: this.getCoupons(),
      walletBalanceKurus: this.walletBalanceKurus,
      cart: this.getCart()
    };
  }

  public getHealth(): {
    status: 'ok';
    systemTime: string;
    simulatedTime: string | null;
    persistenceEnabled: boolean;
    formattedSample: string;
  } {
    return {
      status: 'ok',
      systemTime: this.getNow().toISOString(),
      simulatedTime: this.simulatedNowIso,
      persistenceEnabled: Boolean(this.persistencePath),
      formattedSample: formatTL(50000)
    };
  }
}
