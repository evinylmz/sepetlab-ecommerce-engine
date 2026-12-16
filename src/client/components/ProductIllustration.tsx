import { FormEvent, useState } from 'react';
import { MessageSquarePlus, Star, X } from 'lucide-react';
import { formatTL } from '../../shared/money.js';
import { AddReviewInput, Product } from '../../shared/types.js';

export function ProductIllustration({ product }: { product: Product }) {
  const colorMap: Record<string, string> = {
    Elektronik: '#4f46e5',
    'Bilgisayar & Tablet': '#2563eb',
    'Ses & Kulaklık': '#7c3aed',
    'Oyuncu Ekipmanı': '#db2777',
    Aksesuar: '#059669',
    'Akıllı Ev': '#0891b2',
    'Ev Aletleri': '#ea580c',
    Giyim: '#0d9488',
    Kitap: '#b45309',
    Kırtasiye: '#d97706'
  };
  const color = colorMap[product.category] ?? '#4f46e5';

  if (
    product.category === 'Oyuncu Ekipmanı' ||
    product.category === 'Ses & Kulaklık' ||
    product.id === 'PRD-01'
  ) {
    return (
      <svg width="62" height="62" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          d="M14 36C14 23.85 22.06 14 32 14C41.94 14 50 23.85 50 36"
          stroke={color}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <rect x="10" y="33" width="10" height="17" rx="5" fill={color} />
        <rect x="44" y="33" width="10" height="17" rx="5" fill={color} />
        <path d="M48 48C48 53 41 55 34 55" stroke={color} strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  if (product.category === 'Kitap' || product.category === 'Kırtasiye') {
    return (
      <svg width="62" height="62" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="16" y="10" width="32" height="44" rx="5" stroke={color} strokeWidth="3.5" />
        <line x1="23" y1="10" x2="23" y2="54" stroke={color} strokeWidth="3" />
        <line x1="29" y1="22" x2="41" y2="22" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        <line x1="29" y1="30" x2="41" y2="30" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        <line x1="29" y1="38" x2="37" y2="38" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (product.category === 'Giyim') {
    return (
      <svg width="62" height="62" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          d="M22 14L12 22L17 30L22 27V50H42V27L47 30L52 22L42 14C40 18 36 20 32 20C28 20 24 18 22 14Z"
          stroke={color}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (product.category === 'Akıllı Ev' || product.category === 'Ev Aletleri') {
    return (
      <svg width="62" height="62" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          d="M12 30L32 13L52 30V51H12V30Z"
          stroke={color}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="37" r="7" stroke={color} strokeWidth="3" />
        <circle cx="32" cy="37" r="2.5" fill={color} />
      </svg>
    );
  }

  if (product.category === 'Aksesuar') {
    return (
      <svg width="62" height="62" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="14" y="20" width="36" height="24" rx="6" stroke={color} strokeWidth="3.5" />
        <circle cx="24" cy="32" r="4" fill={color} />
        <path d="M33 32H43" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
        <path d="M22 44L18 52M42 44L46 52" stroke={color} strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width="62" height="62" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="11" y="15" width="42" height="28" rx="5" stroke={color} strokeWidth="3.5" />
      <path d="M22 49H42M32 43V49" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="32" cy="29" r="5" fill={color} opacity="0.25" />
      <circle cx="32" cy="29" r="2.5" fill={color} />
    </svg>
  );
}

interface ProductDetailModalProps {
  product: Product;
  onClose: () => void;
  onAdd: (productId: string, qty: number, variantId?: string) => void;
  onAddReview: (productId: string, input: AddReviewInput) => Promise<void>;
}

export function ProductDetailModal({
  product,
  onClose,
  onAdd,
  onAddReview
}: ProductDetailModalProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(
    product.variants?.find((v) => v.stock > 0)?.id ?? product.variants?.[0]?.id
  );
  const [author, setAuthor] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const activeVariant = selectedVariantId
    ? product.variants?.find((v) => v.id === selectedVariantId)
    : undefined;
  const displayPrice = product.priceKurus + (activeVariant?.priceDeltaKurus ?? 0);
  const displayStock = activeVariant ? activeVariant.stock : product.stock;

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmittingReview(true);
    try {
      await onAddReview(product.id, { author, rating, comment });
      setAuthor('');
      setComment('');
      setRating(5);
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={product.name}>
      <div className="modal-card" style={{ maxWidth: 640 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="tag tag-category mono">
            {product.id} · {product.brand} · {product.category}
          </span>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="product-visual" style={{ height: 120 }}>
          <ProductIllustration product={product} />
          <span className="product-visual-badge mono">KDV %{product.vatRate}</span>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.16rem' }}>{product.name}</h2>
            <span className="rating-pill mono">
              <Star size={14} fill="currentColor" /> {product.rating.toFixed(1)} ({product.reviewCount})
            </span>
          </div>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            {product.description}
          </p>
        </div>

        {product.variants && product.variants.length > 0 && (
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>Varyant Seçimi:</div>
            <div className="variant-pills">
              {product.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`variant-pill ${selectedVariantId === v.id ? 'active' : ''}`}
                  onClick={() => setSelectedVariantId(v.id)}
                >
                  {v.label} ({v.stock} adet)
                </button>
              ))}
            </div>
          </div>
        )}

        {product.specs && (
          <div className="specs-grid">
            {Object.entries(product.specs).map(([key, val]) => (
              <div key={key} className="spec-box">
                <div style={{ color: 'var(--text-muted)', fontSize: '0.69rem' }}>{key}</div>
                <strong style={{ fontSize: '0.79rem' }}>{val}</strong>
              </div>
            ))}
          </div>
        )}

        <div className="tax-mini-box">
          <div className="summary-row">
            <span>Birim Satış Fiyatı (KDV %{product.vatRate} Dahil)</span>
            <strong className="mono">{formatTL(displayPrice)}</strong>
          </div>
          <div className="summary-row">
            <span>Mevcut Stok</span>
            <strong className="mono">{displayStock} adet</strong>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Kapat
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onAdd(product.id, 1, activeVariant?.id);
              onClose();
            }}
            data-testid="modal-add-btn"
          >
            Sepete 1 Adet Ekle
          </button>
        </div>

        {/* Yorumlar ve Yorum Ekleme */}
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
          <strong style={{ fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <MessageSquarePlus size={15} /> Müşteri Değerlendirmeleri ({product.reviews?.length ?? 0})
          </strong>

          {product.reviews && product.reviews.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10, maxHeight: 130, overflowY: 'auto' }}>
              {product.reviews.map((r) => (
                <div key={r.id} className="spec-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <strong>{r.author}</strong>
                    <span className="rating-pill mono">
                      <Star size={11} fill="currentColor" /> {r.rating}/5
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>{r.comment}</div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleReviewSubmit} className="form-grid">
            <div className="form-field">
              <label>Adınız</label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Örn: Deniz K."
                data-testid="review-author-input"
              />
            </div>
            <div className="form-field">
              <label>Puan (1–5)</label>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                data-testid="review-rating-select"
              >
                <option value={5}>5 Yıldız (Mükemmel)</option>
                <option value={4}>4 Yıldız (Çok İyi)</option>
                <option value={3}>3 Yıldız (Orta)</option>
                <option value={2}>2 Yıldız (Zayıf)</option>
                <option value={1}>1 Yıldız (Kötü)</option>
              </select>
            </div>
            <div className="form-field full">
              <label>Yorumunuz (5–300 karakter)</label>
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Ürün hakkındaki deneyiminiz..."
                data-testid="review-comment-input"
              />
            </div>
            <div className="form-field full" style={{ alignItems: 'flex-end' }}>
              <button
                type="submit"
                className="btn btn-outline btn-sm"
                disabled={isSubmittingReview}
                data-testid="review-submit-btn"
              >
                {isSubmittingReview ? 'Gönderiliyor...' : 'Yorumu Yayınla'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
