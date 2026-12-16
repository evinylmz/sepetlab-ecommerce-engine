import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  GitCompareArrows,
  Heart,
  PackagePlus,
  Search,
  Sparkles,
  Star,
  Zap
} from 'lucide-react';
import { formatTL, toKurus } from '../../shared/money.js';
import { makeCartItemKey } from '../../shared/rules-engine.js';
import {
  AddReviewInput,
  BundleRule,
  EvaluatedCartItem,
  Product,
  ProductCategory
} from '../../shared/types.js';
import { ProductDetailModal, ProductIllustration } from './ProductIllustration.js';

interface ProductGridProps {
  products: Product[];
  bundleRules: BundleRule[];
  cartItems: EvaluatedCartItem[];
  favorites: string[];
  compareIds: string[];
  onAddToCart: (productId: string, quantity: number, variantId?: string) => void;
  onApplyPreset: (items: Array<{ productId: string; quantity: number }>, label: string) => void;
  onToggleFavorite: (productId: string) => void;
  onToggleCompare: (productId: string) => void;
  onAddReview: (productId: string, input: AddReviewInput) => Promise<void>;
  busyProductId: string | null;
}

const CATEGORIES: Array<'Tümü' | ProductCategory> = [
  'Tümü',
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

type PromoFilter = 'ALL' | 'IN_STOCK' | 'BUY3' | 'BUNDLE' | 'DISCOUNTED' | 'FAVORITES';
type SortMode = 'DEFAULT' | 'PRICE_ASC' | 'PRICE_DESC' | 'RATING_DESC' | 'NAME_ASC';

export function ProductGrid({
  products,
  bundleRules,
  cartItems,
  favorites,
  compareIds,
  onAddToCart,
  onApplyPreset,
  onToggleFavorite,
  onToggleCompare,
  onAddReview,
  busyProductId
}: ProductGridProps) {
  const [selectedCategory, setSelectedCategory] = useState<'Tümü' | ProductCategory>('Tümü');
  const [promoFilter, setPromoFilter] = useState<PromoFilter>('ALL');
  const [sortOrder, setSortOrder] = useState<SortMode>('DEFAULT');
  const [searchQuery, setSearchQuery] = useState('');
  const [minPriceTL, setMinPriceTL] = useState('');
  const [maxPriceTL, setMaxPriceTL] = useState('');
  const [pageSize, setPageSize] = useState<number>(12);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [detailProductId, setDetailProductId] = useState<string | null>(null);

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set('Tümü', products.length);
    for (const p of products) {
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    }
    return counts;
  }, [products]);

  const bundleProductIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of bundleRules) {
      set.add(r.triggerProductId);
      set.add(r.discountedProductId);
    }
    return set;
  }, [bundleRules]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cartItems) {
      map.set(item.itemKey, item.quantity);
    }
    return map;
  }, [cartItems]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    const minKurus = minPriceTL.trim() !== '' ? toKurus(Math.max(0, Number(minPriceTL) || 0)) : null;
    const maxKurus = maxPriceTL.trim() !== '' ? toKurus(Math.max(0, Number(maxPriceTL) || 0)) : null;

    const list = products.filter((product) => {
      const catOk = selectedCategory === 'Tümü' || product.category === selectedCategory;
      const promoOk =
        promoFilter === 'ALL'
          ? true
          : promoFilter === 'IN_STOCK'
            ? product.stock > 0
            : promoFilter === 'BUY3'
              ? product.isBuy3Pay2
              : promoFilter === 'BUNDLE'
                ? bundleProductIds.has(product.id)
                : promoFilter === 'DISCOUNTED'
                  ? Boolean(product.originalPriceKurus && product.originalPriceKurus > product.priceKurus)
                  : favoriteSet.has(product.id);

      const searchOk =
        q === '' ||
        product.name.toLocaleLowerCase('tr-TR').includes(q) ||
        product.brand.toLocaleLowerCase('tr-TR').includes(q) ||
        product.id.toLocaleLowerCase('tr-TR').includes(q) ||
        product.description.toLocaleLowerCase('tr-TR').includes(q);

      const minOk = minKurus === null || product.priceKurus >= minKurus;
      const maxOk = maxKurus === null || product.priceKurus <= maxKurus;

      return catOk && promoOk && searchOk && minOk && maxOk;
    });

    if (sortOrder === 'PRICE_ASC') {
      return [...list].sort((a, b) => a.priceKurus - b.priceKurus);
    }
    if (sortOrder === 'PRICE_DESC') {
      return [...list].sort((a, b) => b.priceKurus - a.priceKurus);
    }
    if (sortOrder === 'RATING_DESC') {
      return [...list].sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    }
    if (sortOrder === 'NAME_ASC') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'tr-TR'));
    }
    return list;
  }, [
    products,
    selectedCategory,
    promoFilter,
    sortOrder,
    searchQuery,
    minPriceTL,
    maxPriceTL,
    bundleProductIds,
    favoriteSet
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, promoFilter, sortOrder, searchQuery, minPriceTL, maxPriceTL, pageSize]);

  const effectivePageSize = pageSize <= 0 ? Math.max(1, filteredProducts.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * effectivePageSize;
    return filteredProducts.slice(start, start + effectivePageSize);
  }, [filteredProducts, safePage, effectivePageSize]);

  const detailProduct = useMemo(
    () => (detailProductId ? products.find((p) => p.id === detailProductId) ?? null : null),
    [products, detailProductId]
  );

  const getDesiredQty = (productId: string) => quantities[productId] ?? 1;

  const getActiveVariant = (product: Product) => {
    if (!product.variants || product.variants.length === 0) return undefined;
    const chosenId = selectedVariants[product.id];
    return (
      (chosenId ? product.variants.find((v) => v.id === chosenId) : undefined) ??
      product.variants.find((v) => v.stock > 0) ??
      product.variants[0]
    );
  };

  return (
    <section aria-label="Ürün Kataloğu">
      <div className="filters-bar">
        <div className="category-pills">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`category-pill ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
              data-testid={`cat-pill-${cat}`}
            >
              {cat} ({categoryCounts.get(cat) ?? 0})
            </button>
          ))}
        </div>

        <div className="filters-top">
          <div className="search-sort-group" style={{ flex: 1 }}>
            <div className="search-wrap" style={{ flex: 1, minWidth: 210 }}>
              <Search size={14} />
              <input
                type="text"
                className="search-input"
                placeholder="Ürün, marka veya kod ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                data-testid="product-search"
              />
            </div>

            <select
              className="select-input"
              value={promoFilter}
              onChange={(e) => setPromoFilter(e.target.value as PromoFilter)}
              aria-label="Özellik filtresi"
              data-testid="promo-filter-select"
            >
              <option value="ALL">Tüm Ürünler</option>
              <option value="IN_STOCK">Sadece Stoktakiler</option>
              <option value="BUY3">3 Al 2 Öde Kampanyalı</option>
              <option value="BUNDLE">Çapraz Paket Ürünleri</option>
              <option value="DISCOUNTED">İndirimli Ürünler</option>
              <option value="FAVORITES">Favorilerim ({favorites.length})</option>
            </select>

            <select
              className="select-input"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortMode)}
              aria-label="Sıralama"
            >
              <option value="DEFAULT">Varsayılan Sıra</option>
              <option value="PRICE_ASC">Fiyat: Artan</option>
              <option value="PRICE_DESC">Fiyat: Azalan</option>
              <option value="RATING_DESC">En Yüksek Puan</option>
              <option value="NAME_ASC">İsim (A–Z)</option>
            </select>
          </div>
        </div>

        <div className="price-filter-row">
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Fiyat Aralığı (TL):
          </span>
          <input
            type="number"
            min={0}
            placeholder="Min TL"
            className="price-mini-input"
            value={minPriceTL}
            onChange={(e) => setMinPriceTL(e.target.value)}
            data-testid="min-price-input"
          />
          <span style={{ color: 'var(--text-muted)' }}>–</span>
          <input
            type="number"
            min={0}
            placeholder="Maks TL"
            className="price-mini-input"
            value={maxPriceTL}
            onChange={(e) => setMaxPriceTL(e.target.value)}
            data-testid="max-price-input"
          />
          <button
            type="button"
            className="wallet-chip"
            onClick={() => {
              setMinPriceTL('');
              setMaxPriceTL('');
            }}
          >
            Tümü
          </button>
          <button
            type="button"
            className="wallet-chip"
            onClick={() => {
              setMinPriceTL('0');
              setMaxPriceTL('500');
            }}
          >
            0–500 TL
          </button>
          <button
            type="button"
            className="wallet-chip"
            onClick={() => {
              setMinPriceTL('500');
              setMaxPriceTL('2500');
            }}
          >
            500–2.500 TL
          </button>
          <button
            type="button"
            className="wallet-chip"
            onClick={() => {
              setMinPriceTL('2500');
              setMaxPriceTL('');
            }}
          >
            2.500+ TL
          </button>
        </div>

        <div className="preset-strip">
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4
            }}
          >
            <Zap size={13} color="var(--primary)" /> Hızlı Test Sepeti Şablonları:
          </span>
          <button
            type="button"
            className="wallet-chip"
            onClick={() => onApplyPreset([{ productId: 'PRD-01', quantity: 1 }], '499,99 TL Alt Sınır')}
            data-testid="preset-bva-499"
          >
            499,99 TL Sınır
          </button>
          <button
            type="button"
            className="wallet-chip"
            onClick={() => onApplyPreset([{ productId: 'PRD-12', quantity: 1 }], '1.500 TL %15 Barem')}
            data-testid="preset-bva-1500"
          >
            1.500 TL (%15 Barem)
          </button>
          <button
            type="button"
            className="wallet-chip"
            onClick={() =>
              onApplyPreset(
                [
                  { productId: 'PRD-05', quantity: 1 },
                  { productId: 'PRD-04', quantity: 3 }
                ],
                'Oyuncu Paketi Çakışma (3Al2Öde vs %25)'
              )
            }
            data-testid="preset-conflict"
          >
            Best-Deal Çakışma Testi
          </button>
          <button
            type="button"
            className="wallet-chip"
            onClick={() =>
              onApplyPreset(
                [
                  { productId: 'PRD-68', quantity: 1 },
                  { productId: 'PRD-06', quantity: 2 },
                  { productId: 'PRD-02', quantity: 1 }
                ],
                'Karma KDV (%0 + %10 + %20)'
              )
            }
            data-testid="preset-mixed-vat"
          >
            Karma KDV (%0 + %10 + %20)
          </button>
        </div>
      </div>

      {paginatedProducts.length === 0 ? (
        <div className="panel empty-state">Arama ve filtre kriterlerinize uygun ürün bulunamadı.</div>
      ) : (
        <div className="product-grid">
          {paginatedProducts.map((product) => {
            const activeVariant = getActiveVariant(product);
            const displayPriceKurus = product.priceKurus + (activeVariant?.priceDeltaKurus ?? 0);
            const displayStock = activeVariant ? activeVariant.stock : product.stock;
            const itemKey = makeCartItemKey(product.id, activeVariant?.id);
            const inCart = cartQtyMap.get(itemKey) ?? 0;
            const remainingStock = Math.max(0, displayStock - inCart);
            const desiredQty = getDesiredQty(product.id);
            const isOutOfStock = displayStock === 0;
            const isBusy = busyProductId === product.id;
            const isFav = favoriteSet.has(product.id);
            const isCompared = compareSet.has(product.id);
            const discountPct =
              product.originalPriceKurus && product.originalPriceKurus > product.priceKurus
                ? Math.round(
                    ((product.originalPriceKurus - product.priceKurus) /
                      product.originalPriceKurus) *
                      100
                  )
                : 0;

            return (
              <article
                key={product.id}
                className={`product-card ${isOutOfStock ? 'out-of-stock' : ''}`}
                data-testid={`product-card-${product.id}`}
              >
                <div>
                  <div
                    className="product-visual"
                    onClick={() => setDetailProductId(product.id)}
                    title="Detayları, teknik özellikleri ve yorumları görmek için tıklayın"
                  >
                    <ProductIllustration product={product} />
                    <button
                      type="button"
                      className={`icon-action-btn ${isFav ? 'fav-active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(product.id);
                      }}
                      title={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                      aria-label="Favori"
                      data-testid={`fav-btn-${product.id}`}
                    >
                      <Heart size={14} fill={isFav ? 'currentColor' : 'none'} />
                    </button>

                    <span className="product-visual-badge mono">KDV %{product.vatRate}</span>

                    <button
                      type="button"
                      className={`compare-toggle-btn ${isCompared ? 'active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleCompare(product.id);
                      }}
                      data-testid={`compare-btn-${product.id}`}
                    >
                      <GitCompareArrows size={11} />
                      {isCompared ? 'Seçili' : 'Karşılaştır'}
                    </button>
                  </div>

                  <div className="brand-rating-row">
                    <span>
                      <strong>{product.brand}</strong> · <span className="mono">{product.id}</span>
                    </span>
                    <span className="rating-pill mono">
                      <Star size={12} fill="currentColor" /> {product.rating.toFixed(1)} (
                      {product.reviewCount})
                    </span>
                  </div>

                  <div className="product-meta" style={{ marginTop: 6 }}>
                    <span className="tag tag-category">{product.category}</span>
                    {product.isBuy3Pay2 && (
                      <span className="tag tag-promo">
                        <Sparkles size={11} /> 3 Al 2 Öde
                      </span>
                    )}
                    {!product.isBuy3Pay2 && product.badge && (
                      <span
                        className={`tag ${
                          isOutOfStock
                            ? 'tag-danger'
                            : displayStock <= 3
                              ? 'tag-warn'
                              : 'tag-test'
                        }`}
                      >
                        {product.badge}
                      </span>
                    )}
                  </div>

                  <h3 className="product-title" onClick={() => setDetailProductId(product.id)}>
                    {product.name}
                  </h3>
                  <p className="product-desc">{product.description}</p>

                  {product.variants && product.variants.length > 0 && (
                    <div className="variant-pills">
                      {product.variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          className={`variant-pill ${activeVariant?.id === v.id ? 'active' : ''}`}
                          onClick={() =>
                            setSelectedVariants((prev) => ({ ...prev, [product.id]: v.id }))
                          }
                          data-testid={`variant-${product.id}-${v.id}`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="product-footer">
                  <div className="price-stock-row">
                    <div>
                      <span className="price-text mono">{formatTL(displayPriceKurus)}</span>
                      {discountPct > 0 && product.originalPriceKurus && (
                        <>
                          <span className="price-old mono">
                            {formatTL(product.originalPriceKurus + (activeVariant?.priceDeltaKurus ?? 0))}
                          </span>
                          <span className="discount-badge mono">-%{discountPct}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      className={`stock-text ${
                        displayStock === 0
                          ? 'stock-zero'
                          : displayStock <= 3
                            ? 'stock-low'
                            : 'stock-ok'
                      }`}
                    >
                      {displayStock === 0 ? 'Tükendi (Stok: 0)' : `Stok: ${displayStock} adet`}
                    </span>

                    {inCart > 0 && (
                      <span className="cart-item-sub">
                        Sepette: <strong>{inCart}</strong> (Kalan: {remainingStock})
                      </span>
                    )}
                  </div>

                  <div className="add-controls">
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, displayStock + 5)}
                      value={desiredQty}
                      onChange={(e) => {
                        const parsed = Number.parseInt(e.target.value, 10);
                        setQuantities((prev) => ({
                          ...prev,
                          [product.id]: Number.isNaN(parsed) ? 1 : parsed
                        }));
                      }}
                      className="qty-mini mono"
                      aria-label={`${product.name} miktarı`}
                      data-testid={`qty-input-${product.id}`}
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ flex: 1 }}
                      disabled={isBusy}
                      onClick={() => onAddToCart(product.id, desiredQty, activeVariant?.id)}
                      data-testid={`add-btn-${product.id}`}
                    >
                      <PackagePlus size={15} />
                      {isOutOfStock ? 'Tükendi (Dene)' : isBusy ? 'Ekleniyor...' : 'Sepete Ekle'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Sayfalama Çubuğu */}
      <div className="pagination-bar" data-testid="pagination-bar">
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Toplam <strong className="mono">{filteredProducts.length}</strong> ürün · Sayfa{' '}
          <strong className="mono">
            {safePage} / {totalPages}
          </strong>
        </div>

        <div className="page-buttons">
          <select
            className="select-input"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            aria-label="Sayfa başına ürün"
            data-testid="page-size-select"
          >
            <option value={12}>12 / Sayfa</option>
            <option value={24}>24 / Sayfa</option>
            <option value={48}>48 / Sayfa</option>
            <option value={0}>Tümü ({filteredProducts.length})</option>
          </select>

          <button
            type="button"
            className="page-btn"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            data-testid="prev-page-btn"
          >
            <ChevronLeft size={15} />
          </button>

          {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
            <button
              key={pageNum}
              type="button"
              className={`page-btn mono ${safePage === pageNum ? 'active' : ''}`}
              onClick={() => setCurrentPage(pageNum)}
              data-testid={`page-btn-${pageNum}`}
            >
              {pageNum}
            </button>
          ))}

          <button
            type="button"
            className="page-btn"
            disabled={safePage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            data-testid="next-page-btn"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {detailProduct && (
        <ProductDetailModal
          product={detailProduct}
          onClose={() => setDetailProductId(null)}
          onAdd={onAddToCart}
          onAddReview={onAddReview}
        />
      )}
    </section>
  );
}
