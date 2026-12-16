import { FormEvent, useState } from 'react';
import { Boxes, Percent, PlusCircle, Settings2, Ticket, Trash2 } from 'lucide-react';
import { formatTL, fromKurus, toKurus } from '../../shared/money.js';
import {
  BulkDiscountInput,
  CampaignToggles,
  Coupon,
  CouponType,
  CreateCouponInput,
  CreateProductInput,
  Product,
  ProductCategory,
  UpdateProductInput
} from '../../shared/types.js';

interface AdminStudioTabProps {
  campaigns: CampaignToggles;
  coupons: Coupon[];
  products: Product[];
  onUpdateCampaigns: (partial: Partial<CampaignToggles>) => Promise<void>;
  onCreateCoupon: (input: CreateCouponInput) => Promise<void>;
  onToggleCoupon: (code: string) => Promise<void>;
  onUpdateStock: (productId: string, stock: number) => Promise<void>;
  onCreateProduct: (input: CreateProductInput) => Promise<void>;
  onUpdateProduct: (productId: string, input: UpdateProductInput) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onApplyBulkDiscount: (input: BulkDiscountInput) => Promise<void>;
}

const ALL_CATEGORIES: ProductCategory[] = [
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

export function AdminStudioTab({
  campaigns,
  coupons,
  products,
  onUpdateCampaigns,
  onCreateCoupon,
  onToggleCoupon,
  onUpdateStock,
  onCreateProduct,
  onUpdateProduct,
  onDeleteProduct,
  onApplyBulkDiscount
}: AdminStudioTabProps) {
  // Kupon formu
  const [code, setCode] = useState('BAHAR20');
  const [title, setTitle] = useState('Bahar %20 İndirim Kuponu');
  const [type, setType] = useState<CouponType>('PERCENTAGE');
  const [valueInput, setValueInput] = useState('20');
  const [minAmountTL, setMinAmountTL] = useState('250');
  const [targetCategory, setTargetCategory] = useState<ProductCategory>('Elektronik');
  const [stackable, setStackable] = useState(true);
  const [maxUsage, setMaxUsage] = useState('25');
  const [startsAt, setStartsAt] = useState('2026-01-01');
  const [expiresAt, setExpiresAt] = useState('2028-12-31');

  // Yeni Ürün formu
  const [prodName, setProdName] = useState('');
  const [prodBrand, setProdBrand] = useState('SepetLab Pro');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('Elektronik');
  const [prodPriceTL, setProdPriceTL] = useState('750');
  const [prodStock, setProdStock] = useState('15');
  const [prodVat, setProdVat] = useState<0 | 10 | 20>(20);
  const [prodBuy3, setProdBuy3] = useState(false);

  // Toplu İndirim formu
  const [bulkCategory, setBulkCategory] = useState<ProductCategory | 'ALL'>('Kitap');
  const [bulkPercent, setBulkPercent] = useState('20');

  // Satır içi düzenleme taslakları
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [productFilter, setProductFilter] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const handleCreateCouponSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const numericVal = Number(valueInput);
      const parsedMin = Number(minAmountTL);
      const parsedMaxUsage = Number.parseInt(maxUsage, 10);
      const value =
        type === 'FIXED' ? toKurus(numericVal) : type === 'FREE_SHIPPING' ? 0 : Math.round(numericVal);
      await onCreateCoupon({
        code,
        title,
        type,
        value,
        minCartAmountKurus: Number.isFinite(parsedMin) ? toKurus(parsedMin) : -1,
        ...(type === 'CATEGORY_PERCENTAGE' ? { targetCategory } : {}),
        stackableWithAutoCampaigns: stackable,
        startsAt: `${startsAt}T00:00:00.000Z`,
        expiresAt: `${expiresAt}T23:59:59.999Z`,
        maxUsage: Number.isNaN(parsedMaxUsage) ? 0 : parsedMaxUsage
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateProductSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const parsedPrice = Number(prodPriceTL);
      const parsedStock = Number.parseInt(prodStock, 10);
      await onCreateProduct({
        name: prodName,
        brand: prodBrand,
        category: prodCategory,
        priceKurus: Number.isFinite(parsedPrice) ? toKurus(parsedPrice) : 0,
        stock: Number.isNaN(parsedStock) ? -1 : parsedStock,
        vatRate: prodVat,
        isBuy3Pay2: prodBuy3
      });
      setProdName('');
    } finally {
      setIsBusy(false);
    }
  };

  const handleBulkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const parsedBulk = Number.parseInt(bulkPercent, 10);
      await onApplyBulkDiscount({
        category: bulkCategory,
        discountPercent: Number.isNaN(parsedBulk) ? -1 : parsedBulk
      });
      setPriceDrafts({});
    } finally {
      setIsBusy(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    const q = productFilter.trim().toLocaleLowerCase('tr-TR');
    return (
      q === '' ||
      p.id.toLocaleLowerCase('tr-TR').includes(q) ||
      p.name.toLocaleLowerCase('tr-TR').includes(q) ||
      p.category.toLocaleLowerCase('tr-TR').includes(q)
    );
  });

  return (
    <div className="admin-grid" data-testid="admin-studio">
      <div className="two-col-panels">
        {/* Kampanya Şalterleri */}
        <section className="panel">
          <div className="panel-header" style={{ marginBottom: 14 }}>
            <h2>
              <Settings2 size={18} color="var(--primary)" /> Dinamik Kampanya Şalterleri
            </h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(
              [
                {
                  key: 'buy3Pay2Enabled',
                  label: '3 Al 2 Öde Kampanyası',
                  desc: 'Seçili ürünlerde her 3 adetten 1’ini ücretsiz yapar.'
                },
                {
                  key: 'bundleEnabled',
                  label: 'Birlikte Al Kazan (4 Çapraz Paket)',
                  desc: 'Oyuncu, Çalışma, Yayıncı ve Kahve paket indirimleri.'
                },
                {
                  key: 'tieredThresholdEnabled',
                  label: 'Kademeli Sepet Baremi (%10 / %15 / %20)',
                  desc: '500 TL, 1.500 TL ve 3.000 TL otomatik sepet indirimleri.'
                },
                {
                  key: 'studentDiscountEnabled',
                  label: 'Öğrenci Segmenti (%5 Ek İndirim)',
                  desc: 'Öğrenci modunda Elektronik ve Kırtasiye ürünlerine %5.'
                }
              ] as const
            ).map((item) => (
              <label key={item.key} className="toggle-row" style={{ cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{item.label}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={campaigns[item.key]}
                  onChange={(e) => void onUpdateCampaigns({ [item.key]: e.target.checked })}
                  data-testid={`toggle-${item.key}`}
                />
              </label>
            ))}
          </div>

          {/* Toplu Kategori İndirimi */}
          <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Percent size={16} color="var(--amber)" /> Toplu Kategori İndirimi Motoru
            </h3>
            <form onSubmit={handleBulkSubmit} className="form-grid">
              <div className="form-field">
                <label>Hedef Kategori</label>
                <select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value as ProductCategory | 'ALL')}
                  data-testid="bulk-category-select"
                >
                  <option value="ALL">Tüm Katalog ({products.length} Ürün)</option>
                  {ALL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label>İndirim % (0 = Liste Fiyatı)</label>
                <input
                  type="number"
                  min={0}
                  max={70}
                  className="mono"
                  value={bulkPercent}
                  onChange={(e) => setBulkPercent(e.target.value)}
                  data-testid="bulk-percent-input"
                />
              </div>
              <div className="form-field full">
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={isBusy}
                  data-testid="bulk-apply-btn"
                >
                  Toplu Fiyat İndirimini Uygula
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Yeni Ürün Ekleme Formu */}
        <section className="panel">
          <div className="panel-header" style={{ marginBottom: 14 }}>
            <h2>
              <PlusCircle size={18} color="var(--emerald)" /> Yeni Ürün Ekle (Katalog CRUD)
            </h2>
          </div>

          <form onSubmit={handleCreateProductSubmit} className="form-grid">
            <div className="form-field full">
              <label>Ürün Adı (3–100 karakter)</label>
              <input
                type="text"
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Örn: Akıllı Grafik Çizim Tableti"
                data-testid="admin-prod-name"
              />
            </div>

            <div className="form-field">
              <label>Marka</label>
              <input
                type="text"
                value={prodBrand}
                onChange={(e) => setProdBrand(e.target.value)}
                data-testid="admin-prod-brand"
              />
            </div>

            <div className="form-field">
              <label>Kategori</label>
              <select
                value={prodCategory}
                onChange={(e) => {
                  const cat = e.target.value as ProductCategory;
                  setProdCategory(cat);
                  setProdVat(cat === 'Kitap' ? 0 : cat === 'Giyim' || cat === 'Kırtasiye' ? 10 : 20);
                }}
                data-testid="admin-prod-category"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label>Satış Fiyatı (TL)</label>
              <input
                type="number"
                step="0.01"
                className="mono"
                value={prodPriceTL}
                onChange={(e) => setProdPriceTL(e.target.value)}
                data-testid="admin-prod-price"
              />
            </div>

            <div className="form-field">
              <label>Başlangıç Stoğu</label>
              <input
                type="number"
                className="mono"
                value={prodStock}
                onChange={(e) => setProdStock(e.target.value)}
                data-testid="admin-prod-stock"
              />
            </div>

            <div className="form-field">
              <label>KDV Oranı</label>
              <select
                value={prodVat}
                onChange={(e) => setProdVat(Number(e.target.value) as 0 | 10 | 20)}
                data-testid="admin-prod-vat"
              >
                <option value={20}>%20 (Genel)</option>
                <option value={10}>%10 (Giyim / Kırtasiye)</option>
                <option value={0}>%0 (Kitap İstisnası)</option>
              </select>
            </div>

            <div className="form-field" style={{ justifyContent: 'flex-end' }}>
              <label className="toggle-row" style={{ cursor: 'pointer', padding: '7px 10px' }}>
                <span>3 Al 2 Öde</span>
                <input
                  type="checkbox"
                  checked={prodBuy3}
                  onChange={(e) => setProdBuy3(e.target.checked)}
                />
              </label>
            </div>

            <div className="form-field full">
              <button
                type="submit"
                className="btn btn-emerald"
                disabled={isBusy}
                data-testid="admin-create-prod-btn"
              >
                <PlusCircle size={15} /> Yeni Ürünü Kataloğa Ekle
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Yeni Kupon Oluşturma Formu */}
      <section className="panel">
        <div className="panel-header" style={{ marginBottom: 14 }}>
          <h2>
            <PlusCircle size={18} color="var(--primary)" /> Yeni Kupon Oluştur
          </h2>
        </div>

        <form onSubmit={handleCreateCouponSubmit} className="form-grid">
          <div className="form-field">
            <label>Kupon Kodu</label>
            <input
              type="text"
              className="mono"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              data-testid="admin-coupon-code"
            />
          </div>

          <div className="form-field">
            <label>Kupon Başlığı</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              data-testid="admin-coupon-title"
            />
          </div>

          <div className="form-field">
            <label>İndirim Türü</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as CouponType)}
              data-testid="admin-coupon-type"
            >
              <option value="FIXED">Sabit Tutar (TL)</option>
              <option value="PERCENTAGE">Yüzde (%)</option>
              <option value="CATEGORY_PERCENTAGE">Kategori Yüzde (%)</option>
              <option value="FREE_SHIPPING">Ücretsiz Kargo</option>
            </select>
          </div>

          <div className="form-field">
            <label>{type === 'FIXED' ? 'İndirim (TL)' : type === 'FREE_SHIPPING' ? 'Değer (0)' : 'Oran (%)'}</label>
            <input
              type="number"
              className="mono"
              value={type === 'FREE_SHIPPING' ? '0' : valueInput}
              disabled={type === 'FREE_SHIPPING'}
              onChange={(e) => setValueInput(e.target.value)}
              data-testid="admin-coupon-value"
            />
          </div>

          <div className="form-field">
            <label>Min. Sepet Tutarı (TL)</label>
            <input
              type="number"
              className="mono"
              value={minAmountTL}
              onChange={(e) => setMinAmountTL(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label>Maks. Kullanım Limiti</label>
            <input
              type="number"
              className="mono"
              value={maxUsage}
              onChange={(e) => setMaxUsage(e.target.value)}
            />
          </div>

          {type === 'CATEGORY_PERCENTAGE' && (
            <div className="form-field full">
              <label>Hedef Kategori</label>
              <select
                value={targetCategory}
                onChange={(e) => setTargetCategory(e.target.value as ProductCategory)}
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-field">
            <label>Başlangıç Tarihi</label>
            <input type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </div>

          <div className="form-field">
            <label>Son Kullanma Tarihi</label>
            <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </div>

          <div className="form-field full">
            <label className="toggle-row" style={{ cursor: 'pointer' }}>
              <span>Otomatik kampanyalarla birleşebilir</span>
              <input
                type="checkbox"
                checked={stackable}
                onChange={(e) => setStackable(e.target.checked)}
              />
            </label>
          </div>

          <div className="form-field full">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isBusy}
              data-testid="admin-create-coupon-btn"
            >
              <PlusCircle size={15} /> Kuponu Sisteme Ekle
            </button>
          </div>
        </form>
      </section>

      {/* Kupon Yönetimi */}
      <section className="panel">
        <div className="panel-header" style={{ marginBottom: 14 }}>
          <h2>
            <Ticket size={18} color="var(--primary)" /> Kupon Kataloğu &amp; Durum Yönetimi ({coupons.length})
          </h2>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kod</th>
                <th>Başlık / Kısıtlar</th>
                <th>Tür &amp; Değer</th>
                <th>Min. Sepet</th>
                <th>Kullanım</th>
                <th>Tarih Aralığı</th>
                <th>Durum</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.code}>
                  <td className="mono">
                    <strong>{c.code}</strong>
                  </td>
                  <td>
                    <div>{c.title}</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      {c.allowedTiers ? `Segment: ${c.allowedTiers.join(', ')} · ` : ''}
                      {c.firstOrderOnly ? 'İlk Sipariş · ' : ''}
                      {c.minItemCount ? `Min ${c.minItemCount} adet · ` : ''}
                      {c.stackableWithAutoCampaigns ? 'Kampanyayla Birleşir' : 'Birleşmez'}
                    </div>
                  </td>
                  <td className="mono">
                    {c.type === 'FIXED'
                      ? formatTL(c.value)
                      : c.type === 'FREE_SHIPPING'
                        ? 'Kargo Bedava'
                        : `%${c.value}`}
                  </td>
                  <td className="mono">{formatTL(c.minCartAmountKurus)}</td>
                  <td className="mono">
                    {c.usedCount} / {c.maxUsage}
                  </td>
                  <td className="mono" style={{ fontSize: '0.74rem' }}>
                    {c.startsAt.slice(0, 10)} → {c.expiresAt.slice(0, 10)}
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`btn btn-sm ${c.isActive ? 'btn-emerald' : 'btn-outline'}`}
                      onClick={() => void onToggleCoupon(c.code)}
                      data-testid={`toggle-coupon-${c.code}`}
                    >
                      {c.isActive ? 'Aktif (Pasife Al)' : 'Pasif (Aktifleştir)'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Ürün Katalog, Fiyat ve Stok Yönetimi */}
      <section className="panel">
        <div className="panel-header" style={{ marginBottom: 14 }}>
          <h2>
            <Boxes size={18} color="var(--primary)" /> Ürün Kataloğu, Fiyat &amp; Stok Yönetimi ({products.length})
          </h2>
          <input
            type="text"
            className="select-input"
            placeholder="Ürün veya kategori filtrele..."
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            data-testid="admin-product-filter"
          />
        </div>

        <div className="data-table-wrap" style={{ maxHeight: 460, overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Kod</th>
                <th>Ürün / Kategori / KDV</th>
                <th>Fiyat Güncelle (TL)</th>
                <th>Stok Güncelle</th>
                <th>Sil</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((p) => {
                const stockDraft = stockDrafts[p.id] ?? String(p.stock);
                const priceDraft = priceDrafts[p.id] ?? String(fromKurus(p.priceKurus));
                return (
                  <tr key={p.id}>
                    <td className="mono">
                      <strong>{p.id}</strong>
                    </td>
                    <td>
                      <div>
                        <strong>{p.name}</strong>
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        {p.brand} · {p.category} · KDV %{p.vatRate} · Mevcut:{' '}
                        <span className="mono">{formatTL(p.priceKurus)}</span> ({p.stock} adet)
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                        <input
                          type="number"
                          step="0.01"
                          className="price-mini-input"
                          value={priceDraft}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          data-testid={`price-input-${p.id}`}
                        />
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            const parsed = Number(priceDraft);
                            void onUpdateProduct(p.id, {
                              priceKurus: Number.isFinite(parsed) ? toKurus(parsed) : -1
                            }).then(() => {
                              setPriceDrafts((prev) => {
                                const next = { ...prev };
                                delete next[p.id];
                                return next;
                              });
                            });
                          }}
                          data-testid={`price-save-${p.id}`}
                        >
                          Kaydet
                        </button>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          className="qty-mini mono"
                          value={stockDraft}
                          onChange={(e) =>
                            setStockDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          data-testid={`stock-input-${p.id}`}
                        />
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            void onUpdateStock(p.id, Number.parseInt(stockDraft, 10)).then(() => {
                              setStockDrafts((prev) => {
                                const next = { ...prev };
                                delete next[p.id];
                                return next;
                              });
                            });
                          }}
                          data-testid={`stock-save-${p.id}`}
                        >
                          Stok
                        </button>
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        onClick={() => void onDeleteProduct(p.id)}
                        title="Ürünü sil"
                        data-testid={`delete-prod-${p.id}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
