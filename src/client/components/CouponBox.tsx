import { FormEvent, useState } from 'react';
import { Sparkles, Tag, Ticket, X } from 'lucide-react';
import { formatTL } from '../../shared/money.js';
import { ActiveCouponSummary, Coupon, CouponRecommendation } from '../../shared/types.js';

interface CouponBoxProps {
  activeCoupon: ActiveCouponSummary | null;
  coupons: Coupon[];
  recommendations: CouponRecommendation[];
  systemTime: string;
  hasItems: boolean;
  onApplyCoupon: (code: string) => void;
  onRemoveCoupon: () => void;
  isBusy: boolean;
}

export function CouponBox({
  activeCoupon,
  coupons,
  recommendations,
  systemTime,
  hasItems,
  onApplyCoupon,
  onRemoveCoupon,
  isBusy
}: CouponBoxProps) {
  const [codeInput, setCodeInput] = useState('');
  const [showAllDetails, setShowAllDetails] = useState(false);

  const bestRec = recommendations.find((r) => r.isBest);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    onApplyCoupon(codeInput);
  };

  return (
    <div className="coupon-box">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <strong style={{ fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Ticket size={15} /> Kupon &amp; Akıllı Öneri
        </strong>
        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
          En fazla 1 kupon (Birleştirilemez)
        </span>
      </div>

      {hasItems && bestRec && (!activeCoupon || activeCoupon.code !== bestRec.code) && (
        <div className="recommendation-card" data-testid="best-coupon-recommendation">
          <div>
            <div style={{ fontWeight: 700, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Sparkles size={13} /> En Avantajlı: <span className="mono">{bestRec.code}</span>
            </div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
              {bestRec.reason}
            </div>
          </div>
          {!activeCoupon && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isBusy}
              onClick={() => {
                setCodeInput(bestRec.code);
                onApplyCoupon(bestRec.code);
              }}
              data-testid="apply-best-coupon-btn"
            >
              Uygula
            </button>
          )}
        </div>
      )}

      {activeCoupon && (
        <div className="active-coupon-pill" data-testid="active-coupon-pill">
          <div>
            <strong className="mono">{activeCoupon.code}</strong> · {activeCoupon.title}
          </div>
          <button
            type="button"
            className="btn btn-danger-ghost btn-sm"
            onClick={onRemoveCoupon}
            disabled={isBusy}
            data-testid="remove-coupon-btn"
            title="Kuponu kaldır"
          >
            <X size={14} /> Kaldır
          </button>
        </div>
      )}

      <form className="coupon-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="coupon-input"
          placeholder="Örn: HOSGELDIN50"
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value)}
          data-testid="coupon-input"
        />
        <button
          type="submit"
          className="btn btn-outline btn-sm"
          disabled={isBusy || !codeInput.trim()}
          data-testid="apply-coupon-btn"
        >
          Uygula
        </button>
      </form>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            Kupon Cüzdanı ({coupons.length} kupon):
          </span>
          {hasItems && (
            <button
              type="button"
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--primary)',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
                padding: 0
              }}
              onClick={() => setShowAllDetails((v) => !v)}
            >
              {showAllDetails ? 'Analizi Gizle' : 'Uygunluk Analizini Gör'}
            </button>
          )}
        </div>

        <div className="wallet-chips">
          {coupons.map((coupon) => {
            const nowMs = Date.parse(systemTime);
            const isExpired = !Number.isNaN(nowMs) && nowMs > Date.parse(coupon.expiresAt);
            const isNotStarted = !Number.isNaN(nowMs) && nowMs < Date.parse(coupon.startsAt);
            const exhausted = coupon.usedCount >= coupon.maxUsage;
            return (
              <button
                key={coupon.code}
                type="button"
                className={`wallet-chip ${isExpired || isNotStarted || exhausted || !coupon.isActive ? 'expired' : ''}`}
                title={`${coupon.description} (Min: ${formatTL(
                  coupon.minCartAmountKurus
                )} | Kullanım: ${coupon.usedCount}/${coupon.maxUsage})`}
                onClick={() => {
                  setCodeInput(coupon.code);
                  onApplyCoupon(coupon.code);
                }}
                disabled={isBusy}
                data-testid={`wallet-coupon-${coupon.code}`}
              >
                <Tag size={10} />
                <span className="mono">{coupon.code}</span>
                {!coupon.isActive && ' (Pasif)'}
                {isExpired && ' (SKT)'}
                {!isExpired && isNotStarted && ' (Başlamadı)'}
                {exhausted && ' (Dolu)'}
              </button>
            );
          })}
        </div>

        {showAllDetails && hasItems && (
          <div className="tax-mini-box" style={{ marginTop: 8, maxHeight: 150, overflowY: 'auto' }}>
            {recommendations.map((rec) => (
              <div key={rec.code} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span>
                  <strong className="mono">{rec.code}</strong>:{' '}
                  <span style={{ color: rec.applicable ? 'var(--emerald)' : 'var(--text-muted)' }}>
                    {rec.applicable ? rec.reason : rec.errorCode ?? 'Uygun değil'}
                  </span>
                </span>
                {rec.applicable && (
                  <strong className="mono" style={{ color: 'var(--emerald)', whiteSpace: 'nowrap' }}>
                    +{formatTL(rec.estimatedSavingsKurus)}
                  </strong>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
