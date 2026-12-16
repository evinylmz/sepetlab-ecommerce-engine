import {
  AlertTriangle,
  Coins,
  CreditCard,
  GitCompareArrows,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  Truck,
  UserCheck
} from 'lucide-react';
import { formatTL } from '../../shared/money.js';
import { THRESHOLD_20_MIN_KURUS } from '../../shared/rules-engine.js';
import {
  CartEvaluation,
  Coupon,
  CouponRecommendation,
  CustomerTier,
  ShippingMethod
} from '../../shared/types.js';
import { CouponBox } from './CouponBox.js';

interface CartPanelProps {
  cart: CartEvaluation;
  coupons: Coupon[];
  recommendations: CouponRecommendation[];
  systemTime: string;
  onUpdateQty: (itemKey: string, nextQty: number) => void;
  onRemoveItem: (itemKey: string) => void;
  onClearCart: () => void;
  onApplyCoupon: (code: string) => void;
  onRemoveCoupon: () => void;
  onUpdatePreferences: (prefs: {
    customerTier?: CustomerTier;
    shippingMethod?: ShippingMethod;
    useLoyaltyPoints?: boolean;
  }) => void;
  onOpenCheckout: () => void;
  isBusy: boolean;
}

export function CartPanel({
  cart,
  coupons,
  recommendations,
  systemTime,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onApplyCoupon,
  onRemoveCoupon,
  onUpdatePreferences,
  onOpenCheckout,
  isBusy
}: CartPanelProps) {
  const tierProgressPct = Math.min(
    100,
    Math.round((cart.afterProductCampaignsTotalKurus / THRESHOLD_20_MIN_KURUS) * 100)
  );
  const shippingPct = Math.min(
    100,
    Math.round((cart.itemsNetTotalKurus / cart.freeShippingThresholdKurus) * 100)
  );

  return (
    <aside className="panel cart-sticky" aria-label="Sepet Özeti" data-testid="cart-panel">
      <div className="panel-header">
        <h2>
          <ShoppingCart size={19} /> Sepetim ({cart.totalItemCount} ürün)
        </h2>
        {cart.items.length > 0 && (
          <button
            type="button"
            className="btn btn-danger-ghost btn-sm"
            onClick={onClearCart}
            disabled={isBusy}
            data-testid="clear-cart-btn"
          >
            <Trash2 size={14} /> Temizle
          </button>
        )}
      </div>

      {/* Müşteri Segmenti & Kargo Seçimi */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div
          style={{
            fontSize: '0.74rem',
            fontWeight: 700,
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: 5
          }}
        >
          <UserCheck size={13} /> Müşteri Segmenti
        </div>
        <div className="segmented-control">
          {(
            [
              { id: 'STANDARD', label: 'Standart' },
              { id: 'STUDENT', label: 'Öğrenci (%5)' },
              { id: 'VIP', label: 'VIP (300₺ Kargo)' }
            ] as const
          ).map((tier) => (
            <button
              key={tier.id}
              type="button"
              className={`seg-btn ${cart.customerTier === tier.id ? 'active' : ''}`}
              disabled={isBusy}
              onClick={() => onUpdatePreferences({ customerTier: tier.id })}
              data-testid={`tier-${tier.id}`}
            >
              {tier.label}
            </button>
          ))}
        </div>

        <div
          style={{
            fontSize: '0.74rem',
            fontWeight: 700,
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: 5
          }}
        >
          <Truck size={13} /> Teslimat Seçeneği
        </div>
        <div className="segmented-control two-col">
          <button
            type="button"
            className={`seg-btn ${cart.shippingMethod === 'STANDARD' ? 'active' : ''}`}
            disabled={isBusy}
            onClick={() => onUpdatePreferences({ shippingMethod: 'STANDARD' })}
            data-testid="ship-STANDARD"
          >
            Standart (49,90 TL)
          </button>
          <button
            type="button"
            className={`seg-btn ${cart.shippingMethod === 'EXPRESS' ? 'active' : ''}`}
            disabled={isBusy}
            onClick={() => onUpdatePreferences({ shippingMethod: 'EXPRESS' })}
            data-testid="ship-EXPRESS"
          >
            Ekspres Kurye (89,90 TL)
          </button>
        </div>
      </div>

      {cart.warnings.length > 0 && (
        <div className="toast-banner warning" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              {cart.warnings.map((w, idx) => (
                <div key={idx}>{w}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {cart.conflictResolutions.length > 0 && (
        <div className="toast-banner success" style={{ marginBottom: 0 }} data-testid="conflict-banner">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <GitCompareArrows size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Best-Deal Çakışma Çözümü:</strong>
              {cart.conflictResolutions.map((c) => (
                <div key={c.productId} style={{ fontSize: '0.78rem' }}>
                  {c.productName}: {c.reason}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {cart.items.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div className="progress-card">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Kademeli Sepet Baremi (500₺ %10 · 1500₺ %15 · 3000₺ %20)</span>
              <strong>{cart.thresholdPercent > 0 ? `%${cart.thresholdPercent} Aktif` : 'Pasif'}</strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${tierProgressPct}%` }} />
            </div>
            {cart.nextThresholdTargetKurus !== null && (
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                {formatTL(cart.nextThresholdTargetKurus)} kademesi için{' '}
                <strong className="mono">{formatTL(cart.remainingForNextThresholdKurus)}</strong> kaldı
              </span>
            )}
          </div>

          <div className="progress-card">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Ücretsiz Kargo ({formatTL(cart.freeShippingThresholdKurus)} sınırı)</span>
              <strong>
                {cart.remainingForFreeShippingKurus === 0
                  ? 'Hak Kazanıldı!'
                  : `${formatTL(cart.remainingForFreeShippingKurus)} kaldı`}
              </strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${shippingPct}%` }} />
            </div>
          </div>
        </div>
      )}

      {cart.items.length === 0 ? (
        <div className="empty-state">
          <ShoppingCart size={34} style={{ opacity: 0.35, marginBottom: 8 }} />
          <div>Sepetiniz şu an boş.</div>
          <div style={{ fontSize: '0.78rem', marginTop: 4 }}>
            Sol taraftan ürün, varyant veya hazır test şablonu seçerek motoru deneyebilirsiniz.
          </div>
        </div>
      ) : (
        <div className="cart-items-list">
          {cart.items.map((item) => (
            <div
              key={item.itemKey}
              className="cart-item-row"
              data-testid={`cart-item-${item.itemKey}`}
            >
              <div className="cart-item-top">
                <div>
                  <div className="cart-item-name">
                    {item.name}
                    {item.variantLabel && (
                      <span
                        className="tag tag-test"
                        style={{ marginLeft: 6, fontSize: '0.67rem' }}
                      >
                        {item.variantLabel}
                      </span>
                    )}
                  </div>
                  <div className="cart-item-sub mono">
                    {formatTL(item.unitPriceKurus)} × {item.quantity} · KDV %{item.vatRate}
                    {item.appliedProductCampaign === 'BUY_3_PAY_2' && (
                      <span style={{ color: 'var(--emerald)', fontWeight: 700 }}>
                        {' '}
                        · {item.freeUnits} bedava (-{formatTL(item.buy3Pay2DiscountKurus)})
                      </span>
                    )}
                    {item.appliedProductCampaign === 'BUNDLE' && (
                      <span style={{ color: 'var(--emerald)', fontWeight: 700 }}>
                        {' '}
                        · {item.appliedBundleName} (-{formatTL(item.bundleDiscountKurus)})
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  onClick={() => onRemoveItem(item.itemKey)}
                  disabled={isBusy}
                  aria-label={`${item.name} ürününü kaldır`}
                  data-testid={`remove-item-${item.itemKey}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="cart-item-bottom">
                <div className="stepper">
                  <button
                    type="button"
                    onClick={() => onUpdateQty(item.itemKey, item.quantity - 1)}
                    disabled={isBusy}
                    aria-label="Adet azalt"
                    data-testid={`dec-${item.itemKey}`}
                  >
                    <Minus size={13} />
                  </button>
                  <span className="mono">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => onUpdateQty(item.itemKey, item.quantity + 1)}
                    disabled={isBusy}
                    aria-label="Adet artır"
                    data-testid={`inc-${item.itemKey}`}
                  >
                    <Plus size={13} />
                  </button>
                </div>

                <div className="mono" style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                  {formatTL(item.netAfterProductCampaignKurus)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <CouponBox
        activeCoupon={cart.activeCoupon}
        coupons={coupons}
        recommendations={recommendations}
        systemTime={systemTime}
        hasItems={cart.items.length > 0}
        onApplyCoupon={onApplyCoupon}
        onRemoveCoupon={onRemoveCoupon}
        isBusy={isBusy}
      />

      {cart.walletBalanceKurus > 0 && cart.items.length > 0 && (
        <label className="loyalty-toggle" style={{ cursor: 'pointer' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <Coins size={15} /> SepetPuan Kullan (Bakiye: {formatTL(cart.walletBalanceKurus)})
          </span>
          <input
            type="checkbox"
            checked={cart.useLoyaltyPoints}
            disabled={isBusy}
            onChange={(e) => onUpdatePreferences({ useLoyaltyPoints: e.target.checked })}
            data-testid="loyalty-checkbox"
          />
        </label>
      )}

      <div className="summary-lines">
        <div className="summary-row">
          <span>Brüt Ara Toplam</span>
          <span className="mono" data-testid="summary-gross">
            {formatTL(cart.grossSubtotalKurus)}
          </span>
        </div>

        {cart.buy3Pay2DiscountKurus > 0 && (
          <div className="summary-row discount">
            <span>3 Al 2 Öde İndirimi</span>
            <span className="mono" data-testid="summary-buy3pay2">
              -{formatTL(cart.buy3Pay2DiscountKurus)}
            </span>
          </div>
        )}

        {cart.bundleDiscountKurus > 0 && (
          <div className="summary-row discount">
            <span>Çapraz Paket İndirimi</span>
            <span className="mono" data-testid="summary-bundle">
              -{formatTL(cart.bundleDiscountKurus)}
            </span>
          </div>
        )}

        {cart.thresholdDiscountKurus > 0 && (
          <div className="summary-row discount">
            <span>Sepet Baremi (%{cart.thresholdPercent})</span>
            <span className="mono" data-testid="summary-threshold">
              -{formatTL(cart.thresholdDiscountKurus)}
            </span>
          </div>
        )}

        {cart.segmentDiscountKurus > 0 && (
          <div className="summary-row discount">
            <span>Öğrenci Segmenti (%5)</span>
            <span className="mono" data-testid="summary-segment">
              -{formatTL(cart.segmentDiscountKurus)}
            </span>
          </div>
        )}

        {cart.couponDiscountKurus > 0 && (
          <div className="summary-row discount">
            <span>Kupon ({cart.activeCoupon?.code})</span>
            <span className="mono" data-testid="summary-coupon">
              -{formatTL(cart.couponDiscountKurus)}
            </span>
          </div>
        )}

        {cart.loyaltyPointsUsedKurus > 0 && (
          <div className="summary-row discount">
            <span>SepetPuan İndirimi</span>
            <span className="mono" data-testid="summary-points">
              -{formatTL(cart.loyaltyPointsUsedKurus)}
            </span>
          </div>
        )}

        <div className="summary-row">
          <span>Kargo ({cart.shippingMethod === 'EXPRESS' ? 'Ekspres' : 'Standart'})</span>
          <span className="mono" data-testid="summary-shipping">
            {cart.items.length === 0
              ? formatTL(0)
              : cart.shippingCostKurus === 0
                ? 'Ücretsiz (0,00 TL)'
                : formatTL(cart.shippingCostKurus)}
          </span>
        </div>

        <div className="summary-row total">
          <span>Ödenecek Toplam</span>
          <span className="mono" data-testid="summary-grand-total">
            {formatTL(cart.grandTotalKurus)}
          </span>
        </div>

        {cart.taxBreakdown.length > 0 && (
          <div className="tax-mini-box">
            <div style={{ fontWeight: 700 }}>KDV Fatura Dağılımı (Fiyata Dahil):</div>
            {cart.taxBreakdown.map((t) => (
              <div key={t.vatRate} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  %{t.vatRate} KDV (Matrah: {formatTL(t.netBaseKurus)})
                </span>
                <strong className="mono">{formatTL(t.vatAmountKurus)}</strong>
              </div>
            ))}
          </div>
        )}

        {cart.totalSavingsKurus > 0 && (
          <div className="savings-banner">
            Toplam Kazanç: <span className="mono">{formatTL(cart.totalSavingsKurus)}</span>
            {cart.earnedLoyaltyPointsKurus > 0 && (
              <span> · +{formatTL(cart.earnedLoyaltyPointsKurus)} Puan Kazanılacak</span>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        className="btn btn-emerald"
        style={{ width: '100%', padding: '11px 16px', fontSize: '0.95rem' }}
        disabled={cart.items.length === 0 || isBusy}
        onClick={onOpenCheckout}
        data-testid="checkout-open-btn"
      >
        <CreditCard size={17} />
        Ödemeye Geç ({formatTL(cart.grandTotalKurus)})
      </button>
    </aside>
  );
}
