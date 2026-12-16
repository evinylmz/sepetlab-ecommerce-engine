import { Receipt, RotateCcw } from 'lucide-react';
import { formatTL } from '../../shared/money.js';
import { OrderRecord } from '../../shared/types.js';

interface OrdersTabProps {
  orders: OrderRecord[];
  onCancelOrder: (orderId: string) => Promise<void>;
}

export function OrdersTab({ orders, onCancelOrder }: OrdersTabProps) {
  if (orders.length === 0) {
    return (
      <section className="panel empty-state" data-testid="orders-empty">
        <Receipt size={38} style={{ opacity: 0.35, marginBottom: 8 }} />
        <div>Henüz tamamlanmış bir sipariş bulunmuyor.</div>
        <div style={{ fontSize: '0.82rem', marginTop: 4 }}>
          Sepete ürün ekleyip ödeme simülasyonunu tamamladığınızda KDV faturalı siparişleriniz burada listelenir.
        </div>
      </section>
    );
  }

  return (
    <section className="panel" data-testid="orders-list">
      <div className="panel-header" style={{ marginBottom: 14 }}>
        <h2>
          <Receipt size={19} color="var(--primary)" /> Sipariş Geçmişi &amp; İade Yönetimi ({orders.length})
        </h2>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Sipariş / Durum</th>
              <th>Tarih &amp; Segment</th>
              <th>Ürünler</th>
              <th>Kupon / Puan</th>
              <th>KDV &amp; Kazanç</th>
              <th>Ödenen Tutar</th>
              <th>Ödeme &amp; İade</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.orderId} data-testid={`order-row-${order.orderId}`}>
                <td className="mono">
                  <strong>{order.orderId}</strong>
                  <div style={{ marginTop: 4 }}>
                    <span
                      className={`tag ${order.status === 'APPROVED' ? 'tag-promo' : 'tag-danger'}`}
                      data-testid={`order-status-${order.orderId}`}
                    >
                      {order.status === 'APPROVED' ? 'ONAYLANDI' : 'İPTAL EDİLDİ'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 3 }}>
                    {order.paymentSummary.transactionRef}
                  </div>
                </td>
                <td>
                  <div>{new Date(order.createdAt).toLocaleString('tr-TR')}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Segment: <strong>{order.customerTier}</strong> ·{' '}
                    {order.shippingMethod === 'EXPRESS' ? 'Ekspres' : 'Standart'}
                  </div>
                </td>
                <td>
                  {order.items.map((item) => (
                    <div key={item.itemKey}>
                      {item.name}
                      {item.variantLabel ? ` (${item.variantLabel})` : ''} × {item.quantity}
                    </div>
                  ))}
                </td>
                <td className="mono">
                  <div>Kupon: {order.appliedCouponCode ?? '—'}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Harcanan Puan: {formatTL(order.pricing.loyaltyPointsUsedKurus)}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--emerald)' }}>
                    Kazanılan: +{formatTL(order.pricing.earnedLoyaltyPointsKurus)}
                  </div>
                </td>
                <td className="mono">
                  <div>KDV: {formatTL(order.pricing.totalVatKurus)}</div>
                  <div style={{ color: 'var(--emerald)', fontWeight: 700 }}>
                    Kazanç: {formatTL(order.pricing.totalSavingsKurus)}
                  </div>
                </td>
                <td className="mono" style={{ fontWeight: 800 }}>
                  {formatTL(order.pricing.grandTotalKurus)}
                </td>
                <td>
                  <div className="mono" style={{ fontSize: '0.76rem', marginBottom: 6 }}>
                    {order.paymentSummary.method === 'CARD'
                      ? `${order.paymentSummary.maskedCardNumber} (${order.paymentSummary.installments} Taksit)`
                      : `Havale/EFT (${order.paymentSummary.senderName})`}
                  </div>
                  {order.status === 'APPROVED' ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => void onCancelOrder(order.orderId)}
                      data-testid={`cancel-order-${order.orderId}`}
                    >
                      <RotateCcw size={13} /> İptal Et &amp; İade Al
                    </button>
                  ) : (
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      İptal: {order.cancelledAt ? new Date(order.cancelledAt).toLocaleString('tr-TR') : ''}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
