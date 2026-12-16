import {
  allocateProportionalKurus,
  formatTL,
  fromKurus,
  splitVatFromGrossKurus
} from './money.js';
import {
  BUNDLE_RULES,
  createInitialCampaignToggles,
  INITIAL_WALLET_BALANCE_KURUS
} from './seed-data.js';
import {
  AppliedRuleTrace,
  BundleRule,
  CampaignToggles,
  CartEvaluation,
  CartItemInput,
  ConflictResolutionTrace,
  Coupon,
  CouponRecommendation,
  CustomerContext,
  CustomerTier,
  ErrorCode,
  EvaluatedCartItem,
  Product,
  TaxBreakdownItem,
  ThresholdTier
} from './types.js';

export const THRESHOLD_10_MIN_KURUS = 50000; // 500,00 TL -> %10
export const THRESHOLD_15_MIN_KURUS = 150000; // 1.500,00 TL -> %15
export const THRESHOLD_20_MIN_KURUS = 300000; // 3.000,00 TL -> %20 (maks 750 TL)
export const THRESHOLD_20_MAX_DISCOUNT_KURUS = 75000; // 750,00 TL

// Geriye dönük uyumluluk için takma ad
export const THRESHOLD_MIN_KURUS = THRESHOLD_10_MIN_KURUS;

export const STUDENT_DISCOUNT_RATE = 0.05; // %5
export const STUDENT_DISCOUNT_MAX_KURUS = 15000; // 150,00 TL

export const FREE_SHIPPING_THRESHOLD_KURUS = 75000; // 750,00 TL (Standart / Öğrenci)
export const VIP_FREE_SHIPPING_THRESHOLD_KURUS = 30000; // 300,00 TL (VIP)
export const STANDARD_SHIPPING_KURUS = 4990; // 49,90 TL
export const EXPRESS_SHIPPING_KURUS = 8990; // 89,90 TL
export const EXPRESS_DISCOUNTED_SHIPPING_KURUS = 3990; // 39,90 TL

export const DEFAULT_CUSTOMER_CONTEXT: CustomerContext = {
  tier: 'STANDARD',
  shippingMethod: 'STANDARD',
  useLoyaltyPoints: false,
  walletBalanceKurus: INITIAL_WALLET_BALANCE_KURUS,
  completedOrderCount: 0
};

const TURKISH_CHAR_MAP: Record<string, string> = {
  İ: 'I',
  I: 'I',
  ı: 'I',
  i: 'I',
  Ş: 'S',
  ş: 'S',
  Ğ: 'G',
  ğ: 'G',
  Ü: 'U',
  ü: 'U',
  Ö: 'O',
  ö: 'O',
  Ç: 'C',
  ç: 'C'
};

export function makeCartItemKey(productId: string, variantId?: string): string {
  return variantId ? `${productId}::${variantId}` : productId;
}

export function getFreeShippingThresholdForTier(tier: CustomerTier): number {
  return tier === 'VIP' ? VIP_FREE_SHIPPING_THRESHOLD_KURUS : FREE_SHIPPING_THRESHOLD_KURUS;
}

/**
 * Kupon kodunu temizler, Türkçe karakterleri ASCII büyük harfe dönüştürür
 * ve geçerli formatta değilse null döndürür.
 */
export function normalizeCouponCode(rawCode: unknown): string | null {
  if (typeof rawCode !== 'string') {
    return null;
  }
  const trimmed = rawCode.trim();
  if (!trimmed) {
    return null;
  }
  const mapped = trimmed
    .split('')
    .map((ch) => TURKISH_CHAR_MAP[ch] ?? ch)
    .join('')
    .toUpperCase();

  if (!/^[A-Z0-9_-]{2,32}$/.test(mapped)) {
    return null;
  }
  return mapped;
}

export interface CouponValidationFailure {
  valid: false;
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

export interface CouponValidationSuccess {
  valid: true;
  coupon: Coupon;
  discountKurus: number;
  shippingDiscountKurus: number;
}

export type CouponValidationResult = CouponValidationSuccess | CouponValidationFailure;

interface StageBaseMetrics {
  evaluatedItems: EvaluatedCartItem[];
  totalItemCount: number;
  grossSubtotalKurus: number;
  buy3Pay2DiscountKurus: number;
  bundleDiscountKurus: number;
  productCampaignDiscountKurus: number;
  afterProductCampaignsTotalKurus: number;
  thresholdTier: ThresholdTier;
  thresholdPercent: number;
  thresholdDiscountKurus: number;
  afterThresholdTotalKurus: number;
  segmentDiscountKurus: number;
  afterAutoDiscountsTotalKurus: number;
  conflictResolutions: ConflictResolutionTrace[];
}

function computeBaseStages(params: {
  items: CartItemInput[];
  productsById: Map<string, Product>;
  campaigns: CampaignToggles;
  bundleRules: BundleRule[];
  customer: CustomerContext;
}): StageBaseMetrics {
  const { items, productsById, campaigns, bundleRules, customer } = params;

  const lineMap = new Map<
    string,
    { productId: string; variantId?: string; quantity: number }
  >();
  const productQuantities = new Map<string, number>();

  for (const input of items) {
    if (input.quantity <= 0) continue;
    const product = productsById.get(input.productId);
    if (!product) continue;

    let resolvedVariantId = input.variantId;
    if (product.variants && product.variants.length > 0) {
      const matched = resolvedVariantId
        ? product.variants.find((v) => v.id === resolvedVariantId)
        : product.variants[0];
      if (!matched) continue;
      resolvedVariantId = matched.id;
    } else {
      resolvedVariantId = undefined;
    }

    const key = makeCartItemKey(product.id, resolvedVariantId);
    const prev = lineMap.get(key);
    if (prev) {
      prev.quantity += input.quantity;
    } else {
      lineMap.set(key, {
        productId: product.id,
        ...(resolvedVariantId ? { variantId: resolvedVariantId } : {}),
        quantity: input.quantity
      });
    }

    productQuantities.set(
      product.id,
      (productQuantities.get(product.id) ?? 0) + input.quantity
    );
  }

  const evaluatedItems: EvaluatedCartItem[] = [];
  const conflictResolutions: ConflictResolutionTrace[] = [];
  let totalItemCount = 0;
  let grossSubtotalKurus = 0;
  let buy3Pay2DiscountKurus = 0;
  let bundleDiscountKurus = 0;

  for (const [itemKey, line] of lineMap.entries()) {
    const product = productsById.get(line.productId);
    if (!product) continue;

    const variant = line.variantId
      ? product.variants?.find((v) => v.id === line.variantId)
      : undefined;

    const unitPriceKurus = product.priceKurus + (variant?.priceDeltaKurus ?? 0);
    const availableStock = variant ? variant.stock : product.stock;
    const grossTotalKurus = unitPriceKurus * line.quantity;

    // Aday 1: 3 Al 2 Öde
    const freeUnitsCandidate =
      campaigns.buy3Pay2Enabled && product.isBuy3Pay2 ? Math.floor(line.quantity / 3) : 0;
    const buy3CandidateKurus = freeUnitsCandidate * unitPriceKurus;

    // Aday 2: Çapraz Paket (Birlikte Al Kazan)
    let bestMatchingBundle: BundleRule | null = null;
    let bundleCandidateKurus = 0;
    if (campaigns.bundleEnabled) {
      for (const rule of bundleRules) {
        if (
          rule.discountedProductId === product.id &&
          (productQuantities.get(rule.triggerProductId) ?? 0) > 0
        ) {
          const candidate = Math.round(grossTotalKurus * (rule.discountPercent / 100));
          if (candidate > bundleCandidateKurus) {
            bundleCandidateKurus = candidate;
            bestMatchingBundle = rule;
          }
        }
      }
    }

    // Best-Deal Çakışma Çözümü
    let appliedProductCampaign: EvaluatedCartItem['appliedProductCampaign'] = 'NONE';
    let appliedBundleName: string | undefined;
    let freeUnits = 0;
    let itemBuy3Discount = 0;
    let itemBundleDiscount = 0;

    if (buy3CandidateKurus > 0 && bundleCandidateKurus > 0 && bestMatchingBundle) {
      const selectBuy3 = buy3CandidateKurus >= bundleCandidateKurus;
      if (selectBuy3) {
        appliedProductCampaign = 'BUY_3_PAY_2';
        freeUnits = freeUnitsCandidate;
        itemBuy3Discount = buy3CandidateKurus;
      } else {
        appliedProductCampaign = 'BUNDLE';
        appliedBundleName = bestMatchingBundle.name;
        itemBundleDiscount = bundleCandidateKurus;
      }
      conflictResolutions.push({
        productId: product.id,
        productName: variant ? `${product.name} (${variant.label})` : product.name,
        buy3Pay2CandidateKurus: buy3CandidateKurus,
        bundleCandidateKurus,
        selectedCampaign: selectBuy3 ? 'BUY_3_PAY_2' : 'BUNDLE',
        selectedDiscountKurus: selectBuy3 ? buy3CandidateKurus : bundleCandidateKurus,
        reason: selectBuy3
          ? `3 Al 2 Öde (${formatTL(buy3CandidateKurus)}) ≥ ${bestMatchingBundle.name} (${formatTL(
              bundleCandidateKurus
            )}) olduğu için müşteri lehine 3 Al 2 Öde seçildi.`
          : `${bestMatchingBundle.name} (${formatTL(bundleCandidateKurus)}) > 3 Al 2 Öde (${formatTL(
              buy3CandidateKurus
            )}) olduğu için müşteri lehine Paket İndirimi seçildi.`
      });
    } else if (buy3CandidateKurus > 0) {
      appliedProductCampaign = 'BUY_3_PAY_2';
      freeUnits = freeUnitsCandidate;
      itemBuy3Discount = buy3CandidateKurus;
    } else if (bundleCandidateKurus > 0 && bestMatchingBundle) {
      appliedProductCampaign = 'BUNDLE';
      appliedBundleName = bestMatchingBundle.name;
      itemBundleDiscount = bundleCandidateKurus;
    }

    const netAfterProductCampaignKurus =
      grossTotalKurus - itemBuy3Discount - itemBundleDiscount;

    totalItemCount += line.quantity;
    grossSubtotalKurus += grossTotalKurus;
    buy3Pay2DiscountKurus += itemBuy3Discount;
    bundleDiscountKurus += itemBundleDiscount;

    evaluatedItems.push({
      itemKey,
      productId: product.id,
      ...(variant ? { variantId: variant.id, variantLabel: variant.label } : {}),
      name: product.name,
      category: product.category,
      vatRate: product.vatRate,
      unitPriceKurus,
      unitPrice: fromKurus(unitPriceKurus),
      quantity: line.quantity,
      stock: availableStock,
      isBuy3Pay2: product.isBuy3Pay2,
      freeUnits,
      buy3Pay2DiscountKurus: itemBuy3Discount,
      buy3Pay2Discount: fromKurus(itemBuy3Discount),
      bundleDiscountKurus: itemBundleDiscount,
      bundleDiscount: fromKurus(itemBundleDiscount),
      appliedProductCampaign,
      ...(appliedBundleName ? { appliedBundleName } : {}),
      grossTotalKurus,
      grossTotal: fromKurus(grossTotalKurus),
      netAfterProductCampaignKurus,
      netAfterProductCampaign: fromKurus(netAfterProductCampaignKurus),
      allocatedFinalNetKurus: netAfterProductCampaignKurus,
      allocatedFinalNet: fromKurus(netAfterProductCampaignKurus)
    });
  }

  const productCampaignDiscountKurus = buy3Pay2DiscountKurus + bundleDiscountKurus;
  const afterProductCampaignsTotalKurus = grossSubtotalKurus - productCampaignDiscountKurus;

  // Aşama 3 — Kademeli Sepet Baremi
  let thresholdTier: ThresholdTier = 'NONE';
  let thresholdPercent = 0;
  let thresholdDiscountKurus = 0;

  if (campaigns.tieredThresholdEnabled) {
    if (afterProductCampaignsTotalKurus >= THRESHOLD_20_MIN_KURUS) {
      thresholdTier = 'TIER_20';
      thresholdPercent = 20;
      thresholdDiscountKurus = Math.min(
        Math.round(afterProductCampaignsTotalKurus * 0.2),
        THRESHOLD_20_MAX_DISCOUNT_KURUS
      );
    } else if (afterProductCampaignsTotalKurus >= THRESHOLD_15_MIN_KURUS) {
      thresholdTier = 'TIER_15';
      thresholdPercent = 15;
      thresholdDiscountKurus = Math.round(afterProductCampaignsTotalKurus * 0.15);
    } else if (afterProductCampaignsTotalKurus >= THRESHOLD_10_MIN_KURUS) {
      thresholdTier = 'TIER_10';
      thresholdPercent = 10;
      thresholdDiscountKurus = Math.round(afterProductCampaignsTotalKurus * 0.1);
    }
  }

  const afterThresholdTotalKurus = afterProductCampaignsTotalKurus - thresholdDiscountKurus;

  // Aşama 4 — Öğrenci Segmenti İndirimi (%5, maks 150 TL; Elektronik ve Kırtasiye)
  let segmentDiscountKurus = 0;
  if (campaigns.studentDiscountEnabled && customer.tier === 'STUDENT' && totalItemCount > 0) {
    const eligibleStage2Kurus = evaluatedItems
      .filter((item) => item.category === 'Elektronik' || item.category === 'Kırtasiye')
      .reduce((sum, item) => sum + item.netAfterProductCampaignKurus, 0);

    if (eligibleStage2Kurus > 0 && afterProductCampaignsTotalKurus > 0) {
      const eligibleNetStage3Kurus = Math.round(
        (eligibleStage2Kurus * afterThresholdTotalKurus) / afterProductCampaignsTotalKurus
      );
      segmentDiscountKurus = Math.min(
        Math.round(eligibleNetStage3Kurus * STUDENT_DISCOUNT_RATE),
        STUDENT_DISCOUNT_MAX_KURUS,
        afterThresholdTotalKurus
      );
    }
  }

  const afterAutoDiscountsTotalKurus = afterThresholdTotalKurus - segmentDiscountKurus;

  return {
    evaluatedItems,
    totalItemCount,
    grossSubtotalKurus,
    buy3Pay2DiscountKurus,
    bundleDiscountKurus,
    productCampaignDiscountKurus,
    afterProductCampaignsTotalKurus,
    thresholdTier,
    thresholdPercent,
    thresholdDiscountKurus,
    afterThresholdTotalKurus,
    segmentDiscountKurus,
    afterAutoDiscountsTotalKurus,
    conflictResolutions
  };
}

/**
 * 14 adımlı deterministik kupon doğrulayıcısı.
 */
export function validateCouponForStages(params: {
  rawCode: string;
  couponsByCode: Map<string, Coupon>;
  existingCouponCode: string | null;
  isApplyingNewCoupon: boolean;
  stages: StageBaseMetrics;
  customer: CustomerContext;
  now: Date;
}): CouponValidationResult {
  const { rawCode, couponsByCode, existingCouponCode, isApplyingNewCoupon, stages, customer, now } =
    params;

  const normalized = normalizeCouponCode(rawCode);
  if (!normalized) {
    return {
      valid: false,
      code: 'INVALID_COUPON_FORMAT',
      message: 'Kupon kodu yalnızca harf, rakam, tire (-) ve alt çizgi (_) içerebilir (2-32 karakter).'
    };
  }

  if (stages.totalItemCount === 0) {
    return {
      valid: false,
      code: 'EMPTY_CART',
      message: 'Boş sepete kupon uygulanamaz. Önce sepetinize ürün ekleyin.'
    };
  }

  if (isApplyingNewCoupon && existingCouponCode !== null) {
    return {
      valid: false,
      code: 'COUPON_ALREADY_APPLIED',
      message: `İki kupon birleştirilemez. Sepette zaten "${existingCouponCode}" kuponu aktif; yeni kupon eklemek için önce mevcut kuponu kaldırın.`,
      details: { activeCouponCode: existingCouponCode }
    };
  }

  const coupon = couponsByCode.get(normalized);
  if (!coupon) {
    return {
      valid: false,
      code: 'COUPON_NOT_FOUND',
      message: `"${normalized}" kodlu bir kupon bulunamadı.`
    };
  }

  if (!coupon.isActive) {
    return {
      valid: false,
      code: 'COUPON_INACTIVE',
      message: `"${coupon.code}" kuponu yönetici tarafından pasife alınmıştır.`
    };
  }

  const nowMs = now.getTime();
  const startsAtMs = Date.parse(coupon.startsAt);
  const expiresAtMs = Date.parse(coupon.expiresAt);

  if (nowMs < startsAtMs) {
    return {
      valid: false,
      code: 'COUPON_NOT_STARTED',
      message: `"${coupon.code}" kuponu henüz aktifleşmedi (Başlangıç: ${coupon.startsAt.slice(0, 10)}).`
    };
  }

  if (nowMs > expiresAtMs) {
    return {
      valid: false,
      code: 'COUPON_EXPIRED',
      message: `"${coupon.code}" kuponunun son kullanma tarihi geçmiştir (${coupon.expiresAt.slice(0, 10)}).`
    };
  }

  if (coupon.usedCount >= coupon.maxUsage) {
    return {
      valid: false,
      code: 'COUPON_USAGE_LIMIT_REACHED',
      message: `"${coupon.code}" kuponunun maksimum kullanım limiti (${coupon.maxUsage}) dolmuştur.`
    };
  }

  if (coupon.allowedTiers && coupon.allowedTiers.length > 0 && !coupon.allowedTiers.includes(customer.tier)) {
    return {
      valid: false,
      code: 'COUPON_TIER_RESTRICTED',
      message: `"${coupon.code}" kuponu yalnızca ${coupon.allowedTiers.join('/')} üyelik segmenti için geçerlidir (Mevcut: ${customer.tier}).`
    };
  }

  if (coupon.firstOrderOnly && customer.completedOrderCount > 0) {
    return {
      valid: false,
      code: 'COUPON_FIRST_ORDER_ONLY',
      message: `"${coupon.code}" yalnızca ilk siparişte kullanılabilir (Tamamlanan sipariş: ${customer.completedOrderCount}).`
    };
  }

  if (coupon.minItemCount !== undefined && stages.totalItemCount < coupon.minItemCount) {
    return {
      valid: false,
      code: 'COUPON_MIN_ITEMS_NOT_MET',
      message: `"${coupon.code}" kuponu için sepette en az ${coupon.minItemCount} adet ürün bulunmalıdır (Mevcut: ${stages.totalItemCount}).`
    };
  }

  const hasAutoCampaign =
    stages.productCampaignDiscountKurus > 0 || stages.thresholdDiscountKurus > 0;
  if (!coupon.stackableWithAutoCampaigns && hasAutoCampaign) {
    return {
      valid: false,
      code: 'COUPON_NOT_COMBINABLE_WITH_CAMPAIGNS',
      message: `"${coupon.code}" kuponu otomatik kampanyalar (3 Al 2 Öde, Paket veya Sepet Baremi) ile birleştirilemez.`
    };
  }

  if (stages.afterAutoDiscountsTotalKurus < coupon.minCartAmountKurus) {
    const missingKurus = coupon.minCartAmountKurus - stages.afterAutoDiscountsTotalKurus;
    return {
      valid: false,
      code: 'COUPON_MIN_AMOUNT_NOT_MET',
      message: `"${coupon.code}" kuponu için otomatik indirimler sonrası tutar en az ${formatTL(
        coupon.minCartAmountKurus
      )} olmalıdır (${formatTL(missingKurus)} daha ürün ekleyin).`,
      details: {
        requiredKurus: coupon.minCartAmountKurus,
        currentKurus: stages.afterAutoDiscountsTotalKurus,
        missingKurus
      }
    };
  }

  let categoryStage2Kurus = 0;
  if (coupon.type === 'CATEGORY_PERCENTAGE') {
    categoryStage2Kurus = stages.evaluatedItems
      .filter((item) => item.category === coupon.targetCategory)
      .reduce((sum, item) => sum + item.netAfterProductCampaignKurus, 0);

    if (categoryStage2Kurus <= 0) {
      return {
        valid: false,
        code: 'COUPON_CATEGORY_NOT_APPLICABLE',
        message: `"${coupon.code}" kuponu yalnızca "${coupon.targetCategory}" kategorisindeki ürünlerde geçerlidir.`
      };
    }
  }

  const freeShippingThreshold = getFreeShippingThresholdForTier(customer.tier);
  if (coupon.type === 'FREE_SHIPPING' && stages.afterAutoDiscountsTotalKurus >= freeShippingThreshold) {
    return {
      valid: false,
      code: 'COUPON_ALREADY_FREE_SHIPPING',
      message: `Sepetiniz ${formatTL(
        freeShippingThreshold
      )} ücretsiz kargo sınırını geçtiği için "${coupon.code}" kuponuna gerek yoktur.`
    };
  }

  let discountKurus = 0;
  let shippingDiscountKurus = 0;

  if (coupon.type === 'FIXED') {
    discountKurus = Math.min(coupon.value, stages.afterAutoDiscountsTotalKurus);
  } else if (coupon.type === 'PERCENTAGE') {
    const raw = Math.round(stages.afterAutoDiscountsTotalKurus * (coupon.value / 100));
    const capped = coupon.maxDiscountKurus !== undefined ? Math.min(raw, coupon.maxDiscountKurus) : raw;
    discountKurus = Math.min(capped, stages.afterAutoDiscountsTotalKurus);
  } else if (coupon.type === 'CATEGORY_PERCENTAGE') {
    const catNetAfterAutoKurus =
      stages.afterProductCampaignsTotalKurus > 0
        ? Math.round(
            (categoryStage2Kurus * stages.afterAutoDiscountsTotalKurus) /
              stages.afterProductCampaignsTotalKurus
          )
        : 0;
    const raw = Math.round(catNetAfterAutoKurus * (coupon.value / 100));
    const capped = coupon.maxDiscountKurus !== undefined ? Math.min(raw, coupon.maxDiscountKurus) : raw;
    discountKurus = Math.min(capped, catNetAfterAutoKurus, stages.afterAutoDiscountsTotalKurus);
  } else if (coupon.type === 'FREE_SHIPPING') {
    discountKurus = 0;
    shippingDiscountKurus =
      customer.shippingMethod === 'EXPRESS'
        ? EXPRESS_SHIPPING_KURUS - EXPRESS_DISCOUNTED_SHIPPING_KURUS
        : STANDARD_SHIPPING_KURUS;
  }

  return {
    valid: true,
    coupon,
    discountKurus,
    shippingDiscountKurus
  };
}

export interface EvaluateCartParams {
  items: CartItemInput[];
  products: Product[];
  coupons: Coupon[];
  activeCouponCode: string | null;
  now?: Date;
  customer?: Partial<CustomerContext>;
  campaigns?: CampaignToggles;
  bundleRules?: BundleRule[];
}

export interface EvaluateCartOutcome {
  evaluation: CartEvaluation;
  resolvedActiveCouponCode: string | null;
}

/**
 * 8 aşamalı kurumsal fiyatlandırma hattını deterministik olarak çalıştırır.
 */
export function evaluateCart(params: EvaluateCartParams): EvaluateCartOutcome {
  const {
    items,
    products,
    coupons,
    activeCouponCode,
    now = new Date(),
    customer: customerOverrides,
    campaigns = createInitialCampaignToggles(),
    bundleRules = BUNDLE_RULES
  } = params;

  const customer: CustomerContext = {
    ...DEFAULT_CUSTOMER_CONTEXT,
    ...customerOverrides
  };

  const productsById = new Map(products.map((p) => [p.id, p]));
  const couponsByCode = new Map(coupons.map((c) => [c.code, c]));

  const stages = computeBaseStages({
    items,
    productsById,
    campaigns,
    bundleRules,
    customer
  });

  const warnings: string[] = [];
  const appliedRules: AppliedRuleTrace[] = [];

  appliedRules.push({
    stage: 1,
    ruleId: 'STAGE_1_GROSS',
    name: 'Brüt Ara Toplam',
    applied: stages.totalItemCount > 0,
    impactKurus: stages.grossSubtotalKurus,
    impact: fromKurus(stages.grossSubtotalKurus),
    reason:
      stages.totalItemCount > 0
        ? `${stages.totalItemCount} adet ürün için brüt toplam ${formatTL(stages.grossSubtotalKurus)}.`
        : 'Sepet boş.'
  });

  const productCampaignReasonParts: string[] = [];
  if (stages.buy3Pay2DiscountKurus > 0) {
    productCampaignReasonParts.push(`3 Al 2 Öde (-${formatTL(stages.buy3Pay2DiscountKurus)})`);
  }
  if (stages.bundleDiscountKurus > 0) {
    productCampaignReasonParts.push(`Çapraz Paket (-${formatTL(stages.bundleDiscountKurus)})`);
  }
  if (stages.conflictResolutions.length > 0) {
    productCampaignReasonParts.push(
      `${stages.conflictResolutions.length} kalemde Best-Deal çakışma çözümü uygulandı`
    );
  }
  appliedRules.push({
    stage: 2,
    ruleId: 'STAGE_2_PRODUCT_CAMPAIGNS',
    name: 'Ürün & Çapraz Paket Kampanyaları',
    applied: stages.productCampaignDiscountKurus > 0,
    impactKurus: -stages.productCampaignDiscountKurus,
    impact: fromKurus(-stages.productCampaignDiscountKurus),
    reason:
      productCampaignReasonParts.length > 0
        ? productCampaignReasonParts.join(' · ')
        : 'Sepette tetiklenen 3 Al 2 Öde veya Çapraz Paket kampanyası yok.'
  });

  const remainingForThresholdDiscountKurus =
    stages.totalItemCount === 0
      ? THRESHOLD_10_MIN_KURUS
      : Math.max(0, THRESHOLD_10_MIN_KURUS - stages.afterProductCampaignsTotalKurus);

  let nextThresholdTargetKurus: number | null = null;
  let remainingForNextThresholdKurus = 0;
  if (stages.totalItemCount === 0 || stages.afterProductCampaignsTotalKurus < THRESHOLD_10_MIN_KURUS) {
    nextThresholdTargetKurus = THRESHOLD_10_MIN_KURUS;
    remainingForNextThresholdKurus = Math.max(
      0,
      THRESHOLD_10_MIN_KURUS - stages.afterProductCampaignsTotalKurus
    );
  } else if (stages.afterProductCampaignsTotalKurus < THRESHOLD_15_MIN_KURUS) {
    nextThresholdTargetKurus = THRESHOLD_15_MIN_KURUS;
    remainingForNextThresholdKurus = THRESHOLD_15_MIN_KURUS - stages.afterProductCampaignsTotalKurus;
  } else if (stages.afterProductCampaignsTotalKurus < THRESHOLD_20_MIN_KURUS) {
    nextThresholdTargetKurus = THRESHOLD_20_MIN_KURUS;
    remainingForNextThresholdKurus = THRESHOLD_20_MIN_KURUS - stages.afterProductCampaignsTotalKurus;
  }

  appliedRules.push({
    stage: 3,
    ruleId: `STAGE_3_THRESHOLD_${stages.thresholdTier}`,
    name: `Kademeli Sepet Baremi (${stages.thresholdPercent > 0 ? `%${stages.thresholdPercent}` : 'Pasif'})`,
    applied: stages.thresholdDiscountKurus > 0,
    impactKurus: -stages.thresholdDiscountKurus,
    impact: fromKurus(-stages.thresholdDiscountKurus),
    reason:
      stages.thresholdDiscountKurus > 0
        ? `Aşama 2 sonrası tutar (${formatTL(
            stages.afterProductCampaignsTotalKurus
          )}) ile %${stages.thresholdPercent} barem indirimi uygulandı (-${formatTL(
            stages.thresholdDiscountKurus
          )}).`
        : !campaigns.tieredThresholdEnabled
          ? 'Yönetici tarafından kademeli sepet baremi kampanyası kapatılmış.'
          : stages.totalItemCount === 0
            ? 'Sepet boş olduğu için uygulanmadı.'
            : `İlk indirim baremine (500,00 TL) ${formatTL(remainingForThresholdDiscountKurus)} kaldı.`
  });

  appliedRules.push({
    stage: 4,
    ruleId: `STAGE_4_SEGMENT_${customer.tier}`,
    name: `Müşteri Segmenti (${customer.tier})`,
    applied: stages.segmentDiscountKurus > 0,
    impactKurus: -stages.segmentDiscountKurus,
    impact: fromKurus(-stages.segmentDiscountKurus),
    reason:
      stages.segmentDiscountKurus > 0
        ? `Öğrenci segmenti için Elektronik/Kırtasiye ürünlerine %5 indirim uygulandı (-${formatTL(
            stages.segmentDiscountKurus
          )}).`
        : customer.tier === 'VIP'
          ? 'VIP segmenti: 300 TL üzeri ücretsiz kargo + %5 SepetPuan kazanımı aktif.'
          : customer.tier === 'STUDENT'
            ? 'Sepette Elektronik/Kırtasiye ürünü yok veya öğrenci indirimi kapalı.'
            : 'Standart müşteri segmenti.'
  });

  let resolvedActiveCouponCode: string | null = activeCouponCode;
  let couponDiscountKurus = 0;
  let shippingDiscountFromCouponKurus = 0;
  let activeCouponSummary: CartEvaluation['activeCoupon'] = null;

  if (activeCouponCode !== null) {
    const validation = validateCouponForStages({
      rawCode: activeCouponCode,
      couponsByCode,
      existingCouponCode: activeCouponCode,
      isApplyingNewCoupon: false,
      stages,
      customer,
      now
    });

    if (validation.valid) {
      couponDiscountKurus = validation.discountKurus;
      shippingDiscountFromCouponKurus = validation.shippingDiscountKurus;
      activeCouponSummary = {
        code: validation.coupon.code,
        title: validation.coupon.title,
        type: validation.coupon.type,
        discountKurus: validation.discountKurus,
        discount: fromKurus(validation.discountKurus)
      };

      appliedRules.push({
        stage: 5,
        ruleId: `STAGE_5_COUPON_${validation.coupon.code}`,
        name: `Kupon (${validation.coupon.code})`,
        applied: true,
        impactKurus: -(validation.discountKurus + validation.shippingDiscountKurus),
        impact: fromKurus(-(validation.discountKurus + validation.shippingDiscountKurus)),
        reason:
          validation.coupon.type === 'FREE_SHIPPING'
            ? `"${validation.coupon.code}" ile kargo indirimi uygulandı (-${formatTL(
                validation.shippingDiscountKurus
              )}).`
            : `"${validation.coupon.code}" kuponu uygulandı (-${formatTL(validation.discountKurus)}).`
      });
    } else {
      resolvedActiveCouponCode = null;
      const autoRemovedMessage = `Sepetteki "${activeCouponCode}" kuponu otomatik olarak kaldırıldı: ${validation.message}`;
      warnings.push(autoRemovedMessage);

      appliedRules.push({
        stage: 5,
        ruleId: 'STAGE_5_COUPON_AUTO_REMOVED',
        name: `Kupon İptal Edildi (${activeCouponCode})`,
        applied: false,
        impactKurus: 0,
        impact: 0,
        reason: validation.message
      });
    }
  } else {
    appliedRules.push({
      stage: 5,
      ruleId: 'STAGE_5_NO_COUPON',
      name: 'Kupon İndirimi',
      applied: false,
      impactKurus: 0,
      impact: 0,
      reason: 'Sepette aktif kupon bulunmuyor.'
    });
  }

  // Aşama 6 — KDV Dağıtımı (%0 Kitap, %10 Giyim/Kırtasiye, %20 Elektronik/Diğer)
  const itemsNetTotalKurus = Math.max(0, stages.afterAutoDiscountsTotalKurus - couponDiscountKurus);
  const itemWeights = stages.evaluatedItems.map((item) => item.netAfterProductCampaignKurus);
  const allocatedNetList = allocateProportionalKurus(itemsNetTotalKurus, itemWeights);

  const vatSums = new Map<0 | 10 | 20, number>();
  stages.evaluatedItems.forEach((item, index) => {
    const allocated = allocatedNetList[index] ?? 0;
    item.allocatedFinalNetKurus = allocated;
    item.allocatedFinalNet = fromKurus(allocated);
    vatSums.set(item.vatRate, (vatSums.get(item.vatRate) ?? 0) + allocated);
  });

  const taxBreakdown: TaxBreakdownItem[] = [];
  for (const vatRate of [0, 10, 20] as const) {
    const gross = vatSums.get(vatRate) ?? 0;
    if (gross > 0) {
      const { netBaseKurus, vatAmountKurus } = splitVatFromGrossKurus(gross, vatRate);
      taxBreakdown.push({
        vatRate,
        netBaseKurus,
        netBase: fromKurus(netBaseKurus),
        vatAmountKurus,
        vatAmount: fromKurus(vatAmountKurus),
        grossTotalKurus: gross,
        grossTotal: fromKurus(gross)
      });
    }
  }
  const totalVatKurus = taxBreakdown.reduce((sum, t) => sum + t.vatAmountKurus, 0);

  appliedRules.push({
    stage: 6,
    ruleId: 'STAGE_6_VAT_BREAKDOWN',
    name: 'KDV Ayrıştırması (%0 / %10 / %20)',
    applied: stages.totalItemCount > 0,
    impactKurus: totalVatKurus,
    impact: fromKurus(totalVatKurus),
    reason:
      stages.totalItemCount > 0
        ? `Dahil toplam KDV: ${formatTL(totalVatKurus)} (${taxBreakdown
            .map((t) => `%${t.vatRate}: ${formatTL(t.vatAmountKurus)}`)
            .join(', ')}).`
        : 'KDV hesaplanacak ürün yok.'
  });

  // Aşama 7 — SepetPuan Kullanımı
  const loyaltyPointsUsedKurus =
    customer.useLoyaltyPoints && stages.totalItemCount > 0
      ? Math.min(Math.max(0, customer.walletBalanceKurus), itemsNetTotalKurus)
      : 0;
  const itemsPayableAfterPointsKurus = itemsNetTotalKurus - loyaltyPointsUsedKurus;

  appliedRules.push({
    stage: 7,
    ruleId: 'STAGE_7_LOYALTY_WALLET',
    name: 'SepetPuan Cüzdanı',
    applied: loyaltyPointsUsedKurus > 0,
    impactKurus: -loyaltyPointsUsedKurus,
    impact: fromKurus(-loyaltyPointsUsedKurus),
    reason:
      loyaltyPointsUsedKurus > 0
        ? `Cüzdandan ${formatTL(loyaltyPointsUsedKurus)} SepetPuan kullanıldı.`
        : `Kullanılabilir puan: ${formatTL(customer.walletBalanceKurus)}.`
  });

  // Aşama 8 — Kargo, Genel Toplam ve Kazanılacak Puan
  const freeShippingThresholdKurus = getFreeShippingThresholdForTier(customer.tier);
  const freeShippingEarned =
    stages.totalItemCount > 0 &&
    (itemsNetTotalKurus >= freeShippingThresholdKurus || shippingDiscountFromCouponKurus > 0);

  let shippingCostKurus = 0;
  let shippingDiscountKurus = 0;
  let shippingReason = 'Sepet boş olduğu için kargo 0,00 TL.';

  if (stages.totalItemCount > 0) {
    if (customer.shippingMethod === 'EXPRESS') {
      if (freeShippingEarned) {
        shippingCostKurus = EXPRESS_DISCOUNTED_SHIPPING_KURUS;
        shippingDiscountKurus = EXPRESS_SHIPPING_KURUS - EXPRESS_DISCOUNTED_SHIPPING_KURUS;
        shippingReason = `Ücretsiz kargo hakkıyla Ekspres Kurye indirimli (${formatTL(
          EXPRESS_DISCOUNTED_SHIPPING_KURUS
        )}) uygulandı.`;
      } else {
        shippingCostKurus = EXPRESS_SHIPPING_KURUS;
        shippingReason = `Ekspres Kurye ücreti (${formatTL(EXPRESS_SHIPPING_KURUS)}) uygulandı.`;
      }
    } else {
      if (freeShippingEarned) {
        shippingCostKurus = 0;
        shippingDiscountKurus = STANDARD_SHIPPING_KURUS;
        shippingReason =
          shippingDiscountFromCouponKurus > 0
            ? `Aktif kupon (${activeCouponSummary?.code}) ile Standart Kargo ücretsiz.`
            : `Net tutar (${formatTL(itemsNetTotalKurus)}) ≥ ${formatTL(
                freeShippingThresholdKurus
              )} olduğu için Standart Kargo ücretsiz.`;
      } else {
        shippingCostKurus = STANDARD_SHIPPING_KURUS;
        shippingReason = `Standart Kargo ücreti (${formatTL(STANDARD_SHIPPING_KURUS)}) uygulandı.`;
      }
    }
  }

  appliedRules.push({
    stage: 8,
    ruleId: `STAGE_8_SHIPPING_${customer.shippingMethod}`,
    name: `Kargo (${customer.shippingMethod === 'EXPRESS' ? 'Ekspres' : 'Standart'})`,
    applied: stages.totalItemCount > 0,
    impactKurus: shippingCostKurus,
    impact: fromKurus(shippingCostKurus),
    reason: shippingReason
  });

  const grandTotalKurus = itemsPayableAfterPointsKurus + shippingCostKurus;
  const totalSavingsKurus =
    stages.productCampaignDiscountKurus +
    stages.thresholdDiscountKurus +
    stages.segmentDiscountKurus +
    couponDiscountKurus +
    shippingDiscountKurus +
    loyaltyPointsUsedKurus;

  const earnedLoyaltyPointsKurus =
    stages.totalItemCount > 0
      ? Math.round(itemsPayableAfterPointsKurus * (customer.tier === 'VIP' ? 0.05 : 0.02))
      : 0;

  const remainingForFreeShippingKurus =
    stages.totalItemCount === 0
      ? freeShippingThresholdKurus
      : freeShippingEarned
        ? 0
        : Math.max(0, freeShippingThresholdKurus - itemsNetTotalKurus);

  return {
    resolvedActiveCouponCode,
    evaluation: {
      items: stages.evaluatedItems,
      totalItemCount: stages.totalItemCount,
      uniqueProductCount: stages.evaluatedItems.length,
      customerTier: customer.tier,
      shippingMethod: customer.shippingMethod,
      useLoyaltyPoints: customer.useLoyaltyPoints,
      walletBalanceKurus: customer.walletBalanceKurus,
      campaigns: { ...campaigns },
      grossSubtotalKurus: stages.grossSubtotalKurus,
      grossSubtotal: fromKurus(stages.grossSubtotalKurus),
      buy3Pay2DiscountKurus: stages.buy3Pay2DiscountKurus,
      buy3Pay2Discount: fromKurus(stages.buy3Pay2DiscountKurus),
      bundleDiscountKurus: stages.bundleDiscountKurus,
      bundleDiscount: fromKurus(stages.bundleDiscountKurus),
      productCampaignDiscountKurus: stages.productCampaignDiscountKurus,
      productCampaignDiscount: fromKurus(stages.productCampaignDiscountKurus),
      afterProductCampaignsTotalKurus: stages.afterProductCampaignsTotalKurus,
      afterProductCampaignsTotal: fromKurus(stages.afterProductCampaignsTotalKurus),
      thresholdTier: stages.thresholdTier,
      thresholdPercent: stages.thresholdPercent,
      thresholdDiscountKurus: stages.thresholdDiscountKurus,
      thresholdDiscount: fromKurus(stages.thresholdDiscountKurus),
      afterThresholdTotalKurus: stages.afterThresholdTotalKurus,
      afterThresholdTotal: fromKurus(stages.afterThresholdTotalKurus),
      segmentDiscountKurus: stages.segmentDiscountKurus,
      segmentDiscount: fromKurus(stages.segmentDiscountKurus),
      afterAutoDiscountsTotalKurus: stages.afterAutoDiscountsTotalKurus,
      afterAutoDiscountsTotal: fromKurus(stages.afterAutoDiscountsTotalKurus),
      activeCoupon: activeCouponSummary,
      couponDiscountKurus,
      couponDiscount: fromKurus(couponDiscountKurus),
      itemsNetTotalKurus,
      itemsNetTotal: fromKurus(itemsNetTotalKurus),
      taxBreakdown,
      totalVatKurus,
      totalVat: fromKurus(totalVatKurus),
      loyaltyPointsUsedKurus,
      loyaltyPointsUsed: fromKurus(loyaltyPointsUsedKurus),
      itemsPayableAfterPointsKurus,
      itemsPayableAfterPoints: fromKurus(itemsPayableAfterPointsKurus),
      shippingCostKurus,
      shippingCost: fromKurus(shippingCostKurus),
      shippingDiscountKurus,
      shippingDiscount: fromKurus(shippingDiscountKurus),
      freeShippingThresholdKurus,
      grandTotalKurus,
      grandTotal: fromKurus(grandTotalKurus),
      totalSavingsKurus,
      totalSavings: fromKurus(totalSavingsKurus),
      earnedLoyaltyPointsKurus,
      earnedLoyaltyPoints: fromKurus(earnedLoyaltyPointsKurus),
      remainingForThresholdDiscountKurus,
      nextThresholdTargetKurus,
      remainingForNextThresholdKurus,
      remainingForFreeShippingKurus,
      conflictResolutions: stages.conflictResolutions,
      appliedRules,
      warnings
    }
  };
}

/**
 * Bir kupon kodunun mevcut sepete uygulanabilirliğini test eder.
 */
export function tryApplyCoupon(params: {
  rawCode: string;
  items: CartItemInput[];
  products: Product[];
  coupons: Coupon[];
  existingCouponCode: string | null;
  now?: Date;
  customer?: Partial<CustomerContext>;
  campaigns?: CampaignToggles;
  bundleRules?: BundleRule[];
}): CouponValidationResult {
  const {
    rawCode,
    items,
    products,
    coupons,
    existingCouponCode,
    now = new Date(),
    customer: customerOverrides,
    campaigns = createInitialCampaignToggles(),
    bundleRules = BUNDLE_RULES
  } = params;

  const customer: CustomerContext = {
    ...DEFAULT_CUSTOMER_CONTEXT,
    ...customerOverrides
  };

  const productsById = new Map(products.map((p) => [p.id, p]));
  const couponsByCode = new Map(coupons.map((c) => [c.code, c]));
  const stages = computeBaseStages({
    items,
    productsById,
    campaigns,
    bundleRules,
    customer
  });

  return validateCouponForStages({
    rawCode,
    couponsByCode,
    existingCouponCode,
    isApplyingNewCoupon: true,
    stages,
    customer,
    now
  });
}

/**
 * Mevcut sepet için tüm kuponları analiz eder, en yüksek kazancı sağlayan kuponu işaretler.
 */
export function recommendCoupons(params: {
  items: CartItemInput[];
  products: Product[];
  coupons: Coupon[];
  now?: Date;
  customer?: Partial<CustomerContext>;
  campaigns?: CampaignToggles;
  bundleRules?: BundleRule[];
}): CouponRecommendation[] {
  const {
    items,
    products,
    coupons,
    now = new Date(),
    customer: customerOverrides,
    campaigns = createInitialCampaignToggles(),
    bundleRules = BUNDLE_RULES
  } = params;

  const customer: CustomerContext = {
    ...DEFAULT_CUSTOMER_CONTEXT,
    ...customerOverrides
  };
  const productsById = new Map(products.map((p) => [p.id, p]));
  const couponsByCode = new Map(coupons.map((c) => [c.code, c]));
  const stages = computeBaseStages({
    items,
    productsById,
    campaigns,
    bundleRules,
    customer
  });

  const list: CouponRecommendation[] = coupons.map((coupon) => {
    const result = validateCouponForStages({
      rawCode: coupon.code,
      couponsByCode,
      existingCouponCode: null,
      isApplyingNewCoupon: false,
      stages,
      customer,
      now
    });

    if (result.valid) {
      const totalGain = result.discountKurus + result.shippingDiscountKurus;
      return {
        code: coupon.code,
        title: coupon.title,
        type: coupon.type,
        applicable: true,
        estimatedSavingsKurus: totalGain,
        estimatedSavings: fromKurus(totalGain),
        isBest: false,
        reason:
          coupon.type === 'FREE_SHIPPING'
            ? `Kargoda ${formatTL(totalGain)} kazandırır.`
            : `Sepette ${formatTL(totalGain)} indirim sağlar.`
      };
    }

    return {
      code: coupon.code,
      title: coupon.title,
      type: coupon.type,
      applicable: false,
      estimatedSavingsKurus: 0,
      estimatedSavings: 0,
      isBest: false,
      reason: result.message,
      errorCode: result.code
    };
  });

  list.sort((a, b) => {
    if (a.applicable !== b.applicable) return a.applicable ? -1 : 1;
    return b.estimatedSavingsKurus - a.estimatedSavingsKurus;
  });

  const best = list.find((item) => item.applicable && item.estimatedSavingsKurus > 0);
  if (best) {
    best.isBest = true;
  }

  return list;
}
