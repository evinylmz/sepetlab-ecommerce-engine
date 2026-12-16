export type ProductCategory =
  | 'Elektronik'
  | 'Bilgisayar & Tablet'
  | 'Ses & Kulaklık'
  | 'Oyuncu Ekipmanı'
  | 'Aksesuar'
  | 'Akıllı Ev'
  | 'Ev Aletleri'
  | 'Giyim'
  | 'Kitap'
  | 'Kırtasiye';

export type CustomerTier = 'STANDARD' | 'STUDENT' | 'VIP';
export type ShippingMethod = 'STANDARD' | 'EXPRESS';
export type PaymentMethod = 'CARD' | 'BANK_TRANSFER';
export type InstallmentCount = 1 | 3 | 6;
export type CardScheme = 'VISA' | 'MASTERCARD' | 'TROY' | 'OTHER';
export type ThresholdTier = 'NONE' | 'TIER_10' | 'TIER_15' | 'TIER_20';
export type OrderStatus = 'APPROVED' | 'CANCELLED';

export interface ProductVariant {
  id: string;
  label: string;
  priceDeltaKurus: number;
  stock: number;
  sku?: string;
}

export interface ProductReview {
  id: string;
  author: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  description: string;
  category: ProductCategory;
  priceKurus: number;
  originalPriceKurus?: number;
  stock: number;
  isBuy3Pay2: boolean;
  vatRate: 0 | 10 | 20;
  rating: number;
  reviewCount: number;
  specs?: Record<string, string>;
  variants?: ProductVariant[];
  reviews?: ProductReview[];
  badge?: string;
}

export interface CreateProductInput {
  id?: string;
  name: string;
  brand?: string;
  description?: string;
  category: ProductCategory;
  priceKurus: number;
  originalPriceKurus?: number;
  stock: number;
  isBuy3Pay2?: boolean;
  vatRate: 0 | 10 | 20;
  badge?: string;
  specs?: Record<string, string>;
}

export interface UpdateProductInput {
  name?: string;
  brand?: string;
  description?: string;
  category?: ProductCategory;
  priceKurus?: number;
  originalPriceKurus?: number;
  stock?: number;
  isBuy3Pay2?: boolean;
  vatRate?: 0 | 10 | 20;
  badge?: string;
}

export interface BulkDiscountInput {
  category: ProductCategory | 'ALL';
  discountPercent: number;
}

export interface AddReviewInput {
  author: string;
  rating: number;
  comment: string;
}

export interface BundleRule {
  id: string;
  name: string;
  description: string;
  triggerProductId: string;
  discountedProductId: string;
  discountPercent: number;
}

export interface CampaignToggles {
  buy3Pay2Enabled: boolean;
  bundleEnabled: boolean;
  tieredThresholdEnabled: boolean;
  studentDiscountEnabled: boolean;
}

export type CouponType = 'FIXED' | 'PERCENTAGE' | 'CATEGORY_PERCENTAGE' | 'FREE_SHIPPING';

export interface Coupon {
  code: string;
  title: string;
  description: string;
  type: CouponType;
  /** FIXED için kuruş cinsinden tutar, PERCENTAGE/CATEGORY_PERCENTAGE için yüzde (ör. 15 = %15), FREE_SHIPPING için 0 */
  value: number;
  maxDiscountKurus?: number;
  minCartAmountKurus: number;
  targetCategory?: ProductCategory;
  allowedTiers?: CustomerTier[];
  firstOrderOnly?: boolean;
  minItemCount?: number;
  stackableWithAutoCampaigns: boolean;
  startsAt: string;
  expiresAt: string;
  maxUsage: number;
  usedCount: number;
  isActive: boolean;
}

export interface CreateCouponInput {
  code: string;
  title: string;
  description?: string;
  type: CouponType;
  value: number;
  maxDiscountKurus?: number;
  minCartAmountKurus: number;
  targetCategory?: ProductCategory;
  allowedTiers?: CustomerTier[];
  firstOrderOnly?: boolean;
  minItemCount?: number;
  stackableWithAutoCampaigns: boolean;
  startsAt: string;
  expiresAt: string;
  maxUsage: number;
}

export interface CartItemInput {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface CustomerContext {
  tier: CustomerTier;
  shippingMethod: ShippingMethod;
  useLoyaltyPoints: boolean;
  walletBalanceKurus: number;
  completedOrderCount: number;
}

export interface EvaluatedCartItem {
  itemKey: string;
  productId: string;
  variantId?: string;
  variantLabel?: string;
  name: string;
  category: ProductCategory;
  vatRate: 0 | 10 | 20;
  unitPriceKurus: number;
  unitPrice: number;
  quantity: number;
  stock: number;
  isBuy3Pay2: boolean;
  freeUnits: number;
  buy3Pay2DiscountKurus: number;
  buy3Pay2Discount: number;
  bundleDiscountKurus: number;
  bundleDiscount: number;
  appliedProductCampaign: 'NONE' | 'BUY_3_PAY_2' | 'BUNDLE';
  appliedBundleName?: string;
  grossTotalKurus: number;
  grossTotal: number;
  netAfterProductCampaignKurus: number;
  netAfterProductCampaign: number;
  allocatedFinalNetKurus: number;
  allocatedFinalNet: number;
}

export interface ConflictResolutionTrace {
  productId: string;
  productName: string;
  buy3Pay2CandidateKurus: number;
  bundleCandidateKurus: number;
  selectedCampaign: 'BUY_3_PAY_2' | 'BUNDLE';
  selectedDiscountKurus: number;
  reason: string;
}

export interface TaxBreakdownItem {
  vatRate: 0 | 10 | 20;
  netBaseKurus: number;
  netBase: number;
  vatAmountKurus: number;
  vatAmount: number;
  grossTotalKurus: number;
  grossTotal: number;
}

export interface AppliedRuleTrace {
  stage: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  ruleId: string;
  name: string;
  applied: boolean;
  impactKurus: number;
  impact: number;
  reason: string;
}

export interface CouponRecommendation {
  code: string;
  title: string;
  type: CouponType;
  applicable: boolean;
  estimatedSavingsKurus: number;
  estimatedSavings: number;
  isBest: boolean;
  reason: string;
  errorCode?: ErrorCode;
}

export type ErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_JSON'
  | 'INVALID_QUANTITY'
  | 'PRODUCT_NOT_FOUND'
  | 'PRODUCT_ALREADY_EXISTS'
  | 'INVALID_PRODUCT_CONFIG'
  | 'VARIANT_NOT_FOUND'
  | 'INVALID_BULK_DISCOUNT'
  | 'INVALID_REVIEW'
  | 'CART_ITEM_NOT_FOUND'
  | 'OUT_OF_STOCK'
  | 'INSUFFICIENT_STOCK'
  | 'EMPTY_CART'
  | 'INVALID_COUPON_FORMAT'
  | 'INVALID_COUPON_CONFIG'
  | 'COUPON_ALREADY_EXISTS'
  | 'COUPON_ALREADY_APPLIED'
  | 'COUPON_NOT_FOUND'
  | 'COUPON_INACTIVE'
  | 'COUPON_NOT_STARTED'
  | 'COUPON_EXPIRED'
  | 'COUPON_USAGE_LIMIT_REACHED'
  | 'COUPON_TIER_RESTRICTED'
  | 'COUPON_FIRST_ORDER_ONLY'
  | 'COUPON_MIN_ITEMS_NOT_MET'
  | 'COUPON_NOT_COMBINABLE_WITH_CAMPAIGNS'
  | 'COUPON_MIN_AMOUNT_NOT_MET'
  | 'COUPON_CATEGORY_NOT_APPLICABLE'
  | 'COUPON_ALREADY_FREE_SHIPPING'
  | 'NO_ACTIVE_COUPON'
  | 'INVALID_CARD_HOLDER'
  | 'INVALID_CARD_NUMBER'
  | 'CARD_EXPIRED'
  | 'INVALID_CVV'
  | 'INVALID_INSTALLMENTS'
  | 'INSTALLMENT_MIN_AMOUNT_NOT_MET'
  | 'INVALID_OTP_CODE'
  | 'PAYMENT_3DS_FAILED'
  | 'INVALID_SENDER_NAME'
  | 'PAYMENT_INSUFFICIENT_FUNDS'
  | 'PAYMENT_DECLINED_BY_BANK'
  | 'ORDER_NOT_FOUND'
  | 'ORDER_ALREADY_CANCELLED'
  | 'LOYALTY_POINTS_ALREADY_SPENT'
  | 'INVALID_TIME_FORMAT'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

export interface ActiveCouponSummary {
  code: string;
  title: string;
  type: CouponType;
  discountKurus: number;
  discount: number;
}

export interface CartEvaluation {
  items: EvaluatedCartItem[];
  totalItemCount: number;
  uniqueProductCount: number;
  customerTier: CustomerTier;
  shippingMethod: ShippingMethod;
  useLoyaltyPoints: boolean;
  walletBalanceKurus: number;
  campaigns: CampaignToggles;
  grossSubtotalKurus: number;
  grossSubtotal: number;
  buy3Pay2DiscountKurus: number;
  buy3Pay2Discount: number;
  bundleDiscountKurus: number;
  bundleDiscount: number;
  productCampaignDiscountKurus: number;
  productCampaignDiscount: number;
  afterProductCampaignsTotalKurus: number;
  afterProductCampaignsTotal: number;
  thresholdTier: ThresholdTier;
  thresholdPercent: number;
  thresholdDiscountKurus: number;
  thresholdDiscount: number;
  afterThresholdTotalKurus: number;
  afterThresholdTotal: number;
  segmentDiscountKurus: number;
  segmentDiscount: number;
  afterAutoDiscountsTotalKurus: number;
  afterAutoDiscountsTotal: number;
  activeCoupon: ActiveCouponSummary | null;
  couponDiscountKurus: number;
  couponDiscount: number;
  itemsNetTotalKurus: number;
  itemsNetTotal: number;
  taxBreakdown: TaxBreakdownItem[];
  totalVatKurus: number;
  totalVat: number;
  loyaltyPointsUsedKurus: number;
  loyaltyPointsUsed: number;
  itemsPayableAfterPointsKurus: number;
  itemsPayableAfterPoints: number;
  shippingCostKurus: number;
  shippingCost: number;
  shippingDiscountKurus: number;
  shippingDiscount: number;
  freeShippingThresholdKurus: number;
  grandTotalKurus: number;
  grandTotal: number;
  totalSavingsKurus: number;
  totalSavings: number;
  earnedLoyaltyPointsKurus: number;
  earnedLoyaltyPoints: number;
  remainingForThresholdDiscountKurus: number;
  nextThresholdTargetKurus: number | null;
  remainingForNextThresholdKurus: number;
  remainingForFreeShippingKurus: number;
  conflictResolutions: ConflictResolutionTrace[];
  appliedRules: AppliedRuleTrace[];
  warnings: string[];
}

export interface OrderRecord {
  orderId: string;
  status: OrderStatus;
  createdAt: string;
  cancelledAt?: string;
  customerTier: CustomerTier;
  shippingMethod: ShippingMethod;
  items: EvaluatedCartItem[];
  appliedCouponCode: string | null;
  pricing: {
    grossSubtotalKurus: number;
    grossSubtotal: number;
    buy3Pay2DiscountKurus: number;
    buy3Pay2Discount: number;
    bundleDiscountKurus: number;
    bundleDiscount: number;
    thresholdDiscountKurus: number;
    thresholdDiscount: number;
    segmentDiscountKurus: number;
    segmentDiscount: number;
    couponDiscountKurus: number;
    couponDiscount: number;
    loyaltyPointsUsedKurus: number;
    loyaltyPointsUsed: number;
    bankTransferDiscountKurus: number;
    bankTransferDiscount: number;
    installmentFeeKurus: number;
    installmentFee: number;
    shippingCostKurus: number;
    shippingCost: number;
    totalVatKurus: number;
    totalVat: number;
    taxBreakdown: TaxBreakdownItem[];
    grandTotalKurus: number;
    grandTotal: number;
    totalSavingsKurus: number;
    totalSavings: number;
    earnedLoyaltyPointsKurus: number;
    earnedLoyaltyPoints: number;
  };
  paymentSummary: {
    method: PaymentMethod;
    cardHolder?: string;
    maskedCardNumber?: string;
    cardScheme?: CardScheme;
    expiry?: string;
    installments: InstallmentCount;
    monthlyInstallmentKurus?: number;
    used3DSecure?: boolean;
    senderName?: string;
    status: 'APPROVED';
    transactionRef: string;
  };
}

export interface CheckoutInput {
  paymentMethod?: PaymentMethod;
  cardHolder?: string;
  cardNumber?: string;
  expiry?: string;
  cvv?: string;
  installments?: InstallmentCount;
  use3DSecure?: boolean;
  otpCode?: string;
  senderName?: string;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
