import { GitCompareArrows, Star, X } from 'lucide-react';
import { formatTL } from '../../shared/money.js';
import { Product } from '../../shared/types.js';

interface CompareModalProps {
  products: Product[];
  onClose: () => void;
  onRemoveFromCompare: (productId: string) => void;
  onAddToCart: (productId: string, qty: number) => void;
}

export function CompareModal({
  products,
  onClose,
  onRemoveFromCompare,
  onAddToCart
}: CompareModalProps) {
  const minPrice = products.length > 0 ? Math.min(...products.map((p) => p.priceKurus)) : 0;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Ürün Karşılaştırma">
      <div className="modal-card" style={{ maxWidth: 920 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <GitCompareArrows size={19} color="var(--primary)" /> Ürün Karşılaştırma ({products.length} / 4)
          </h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Özellik</th>
                {products.map((p) => (
                  <th key={p.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                      <span>{p.name}</span>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        onClick={() => onRemoveFromCompare(p.id)}
                        title="Karşılaştırmadan çıkar"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Marka / Kod</strong></td>
                {products.map((p) => (
                  <td key={p.id} className="mono">{p.brand} · {p.id}</td>
                ))}
              </tr>
              <tr>
                <td><strong>Kategori</strong></td>
                {products.map((p) => (
                  <td key={p.id}>{p.category}</td>
                ))}
              </tr>
              <tr>
                <td><strong>Satış Fiyatı</strong></td>
                {products.map((p) => (
                  <td key={p.id} className="mono">
                    <strong style={{ color: p.priceKurus === minPrice ? 'var(--emerald)' : 'inherit' }}>
                      {formatTL(p.priceKurus)}
                    </strong>
                    {p.priceKurus === minPrice && products.length > 1 && (
                      <span className="tag tag-promo" style={{ marginLeft: 6 }}>En Uygun</span>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td><strong>KDV Oranı</strong></td>
                {products.map((p) => (
                  <td key={p.id} className="mono">%{p.vatRate}</td>
                ))}
              </tr>
              <tr>
                <td><strong>Puan</strong></td>
                {products.map((p) => (
                  <td key={p.id} className="mono">
                    <span className="rating-pill">
                      <Star size={12} fill="currentColor" /> {p.rating.toFixed(1)} ({p.reviewCount})
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td><strong>Stok</strong></td>
                {products.map((p) => (
                  <td key={p.id} className="mono">{p.stock} adet</td>
                ))}
              </tr>
              <tr>
                <td><strong>3 Al 2 Öde</strong></td>
                {products.map((p) => (
                  <td key={p.id}>{p.isBuy3Pay2 ? 'Evet' : 'Hayır'}</td>
                ))}
              </tr>
              <tr>
                <td><strong>Teknik Özellikler</strong></td>
                {products.map((p) => (
                  <td key={p.id} style={{ fontSize: '0.75rem' }}>
                    {p.specs
                      ? Object.entries(p.specs).map(([k, v]) => (
                          <div key={k}>
                            <strong>{k}:</strong> {v}
                          </div>
                        ))
                      : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td><strong>İşlem</strong></td>
                {products.map((p) => (
                  <td key={p.id}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={p.stock === 0}
                      onClick={() => onAddToCart(p.id, 1)}
                    >
                      Sepete Ekle
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
