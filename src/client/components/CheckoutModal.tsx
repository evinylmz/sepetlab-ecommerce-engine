import { FormEvent, useState } from 'react';
import { Building2, CheckCircle2, CreditCard, Lock, ShieldCheck, X } from 'lucide-react';
import { formatTL } from '../../shared/money.js';
import {
  BANK_TRANSFER_DISCOUNT_RATE,
  detectCardScheme,
  INSTALLMENT_3_MIN_KURUS,
  INSTALLMENT_6_FEE_RATE,
  INSTALLMENT_6_MIN_KURUS,
  normalizeCardNumber,
  TEST_CARDS,
  VALID_3DS_OTP
} from '../../shared/payment-validator.js';
import {
  CartEvaluation,
  CheckoutInput,
  InstallmentCount,
  OrderRecord,
  PaymentMethod
} from '../../shared/types.js';

interface CheckoutModalProps {
  cart: CartEvaluation;
  onClose: () => void;
  onSubmitCheckout: (input: CheckoutInput) => Promise<OrderRecord>;
}

function formatCardSpacing(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function CheckoutModal({ cart, onClose, onSubmitCheckout }: CheckoutModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CARD');
  const [cardHolder, setCardHolder] = useState('Ayşe Yılmaz');
  const [cardNumber, setCardNumber] = useState(formatCardSpacing(TEST_CARDS.SUCCESS));
  const [expiry, setExpiry] = useState('12/28');
  const [cvv, setCvv] = useState('452');
  const [installments, setInstallments] = useState<InstallmentCount>(1);
  const [use3DSecure, setUse3DSecure] = useState(false);
  const [otpCode, setOtpCode] = useState(VALID_3DS_OTP);
  const [senderName, setSenderName] = useState('Ayşe Yılmaz');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null);

  const normalizedDigits = normalizeCardNumber(cardNumber);
  const detectedScheme = normalizedDigits.length >= 4 ? detectCardScheme(normalizedDigits) : 'OTHER';

  const bankTransferDiscountKurus =
    paymentMethod === 'BANK_TRANSFER'
      ? Math.round(cart.itemsPayableAfterPointsKurus * BANK_TRANSFER_DISCOUNT_RATE)
      : 0;

  const installmentFeeKurus =
    paymentMethod === 'CARD' && installments === 6
      ? Math.round(cart.grandTotalKurus * INSTALLMENT_6_FEE_RATE)
      : 0;

  const previewFinalPayableKurus =
    paymentMethod === 'BANK_TRANSFER'
      ? Math.max(0, cart.grandTotalKurus - bankTransferDiscountKurus)
      : cart.grandTotalKurus + installmentFeeKurus;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const payload: CheckoutInput =
        paymentMethod === 'BANK_TRANSFER'
          ? { paymentMethod: 'BANK_TRANSFER', senderName }
          : {
              paymentMethod: 'CARD',
              cardHolder,
              cardNumber,
              expiry,
              cvv,
              installments,
              use3DSecure,
              ...(use3DSecure ? { otpCode } : {})
            };
      const order = await onSubmitCheckout(payload);
      setCompletedOrder(order);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ödeme sırasında bir hata oluştu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Ödeme Simülasyonu">
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.12rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            {completedOrder ? (
              <>
                <CheckCircle2 size={21} color="var(--emerald)" /> Siparişiniz Onaylandı
              </>
            ) : (
              <>
                <CreditCard size={19} color="var(--primary)" /> Ödeme &amp; Fatura Simülasyonu
              </>
            )}
          </h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {completedOrder ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="order-receipt">
            <div className="toast-banner success" style={{ marginBottom: 0 }}>
              <span>
                Sipariş: <strong className="mono">{completedOrder.orderId}</strong> · Ref:{' '}
                <strong className="mono">{completedOrder.paymentSummary.transactionRef}</strong>
              </span>
            </div>

            <div className="panel" style={{ boxShadow: 'none', padding: 14 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>Fatura Kalemleri</div>
              {completedOrder.items.map((item) => (
                <div
                  key={item.itemKey}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.82rem',
                    padding: '3px 0'
                  }}
                >
                  <span>
                    {item.name}
                    {item.variantLabel ? ` (${item.variantLabel})` : ''} × {item.quantity} (KDV %{item.vatRate})
                  </span>
                  <span className="mono">{formatTL(item.allocatedFinalNetKurus)}</span>
                </div>
              ))}
              <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '8px 0' }} />

              {completedOrder.pricing.bankTransferDiscountKurus > 0 && (
                <div className="summary-row discount" style={{ fontSize: '0.82rem' }}>
                  <span>Havale %3 Ek İndirim</span>
                  <span className="mono">-{formatTL(completedOrder.pricing.bankTransferDiscountKurus)}</span>
                </div>
              )}

              {completedOrder.pricing.installmentFeeKurus > 0 && (
                <div className="summary-row" style={{ fontSize: '0.82rem' }}>
                  <span>6 Taksit Vade Farkı (+%6)</span>
                  <span className="mono">+{formatTL(completedOrder.pricing.installmentFeeKurus)}</span>
                </div>
              )}

              <div className="summary-row" style={{ fontSize: '0.82rem' }}>
                <span>Toplam KDV (Fiyata Dahil)</span>
                <span className="mono">{formatTL(completedOrder.pricing.totalVatKurus)}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, marginTop: 6 }}>
                <span>Ödenen Genel Toplam</span>
                <span className="mono">{formatTL(completedOrder.pricing.grandTotalKurus)}</span>
              </div>

              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 8 }}>
                {completedOrder.paymentSummary.method === 'CARD' ? (
                  <>
                    Kart: <span className="mono">{completedOrder.paymentSummary.maskedCardNumber}</span> (
                    {completedOrder.paymentSummary.cardScheme}) · {completedOrder.paymentSummary.installments} Taksit
                    {completedOrder.paymentSummary.used3DSecure ? ' · 3D Secure Doğrulandı' : ''}
                  </>
                ) : (
                  <>Havale/EFT · Gönderen: {completedOrder.paymentSummary.senderName}</>
                )}
              </div>

              {completedOrder.pricing.earnedLoyaltyPointsKurus > 0 && (
                <div className="savings-banner" style={{ marginTop: 10 }}>
                  Cüzdanınıza +{formatTL(completedOrder.pricing.earnedLoyaltyPointsKurus)} SepetPuan eklendi!
                </div>
              )}
            </div>

            <button type="button" className="btn btn-primary" onClick={onClose}>
              Mağazaya Dön
            </button>
          </div>
        ) : (
          <>
            <div className="segmented-control two-col">
              <button
                type="button"
                className={`seg-btn ${paymentMethod === 'CARD' ? 'active' : ''}`}
                onClick={() => {
                  setPaymentMethod('CARD');
                  setErrorMsg(null);
                }}
                data-testid="pay-method-CARD"
              >
                <CreditCard size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Kredi / Banka Kartı
              </button>
              <button
                type="button"
                className={`seg-btn ${paymentMethod === 'BANK_TRANSFER' ? 'active' : ''}`}
                onClick={() => {
                  setPaymentMethod('BANK_TRANSFER');
                  setErrorMsg(null);
                }}
                data-testid="pay-method-BANK_TRANSFER"
              >
                <Building2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Havale / EFT (%3 İndirim)
              </button>
            </div>

            {errorMsg && (
              <div className="toast-banner error" style={{ marginBottom: 0 }} data-testid="checkout-error">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="form-grid">
              {paymentMethod === 'CARD' ? (
                <>
                  <div className="form-field full">
                    <div className="credit-card-preview">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', opacity: 0.9 }}>
                        <span>SANAL POS · {detectedScheme}</span>
                        <ShieldCheck size={17} />
                      </div>
                      <div className="mono" style={{ fontSize: '1.16rem', letterSpacing: '0.1em', fontWeight: 700 }}>
                        {cardNumber || '•••• •••• •••• ••••'}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                        <div>
                          <div style={{ fontSize: '0.66rem', opacity: 0.72 }}>KART SAHİBİ</div>
                          <div style={{ fontWeight: 600 }}>{cardHolder.toUpperCase() || 'AD SOYAD'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: '0.66rem', opacity: 0.72 }}>SKT / CVV</div>
                          <div className="mono" style={{ fontWeight: 600 }}>
                            {expiry || 'AA/YY'} · {cvv || '•••'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="form-field full">
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                      Hızlı Test Kartları:
                    </div>
                    <div className="wallet-chips">
                      <button
                        type="button"
                        className="wallet-chip"
                        onClick={() => setCardNumber(formatCardSpacing(TEST_CARDS.SUCCESS))}
                        data-testid="preset-card-success"
                      >
                        ✅ Başarılı (...0003)
                      </button>
                      <button
                        type="button"
                        className="wallet-chip"
                        onClick={() => setCardNumber(formatCardSpacing('9792000000000003'))}
                        data-testid="preset-card-troy"
                      >
                        🇹🇷 Troy Kart (9792...)
                      </button>
                      <button
                        type="button"
                        className="wallet-chip expired"
                        onClick={() => setCardNumber(formatCardSpacing(TEST_CARDS.INSUFFICIENT_FUNDS))}
                        data-testid="preset-card-insufficient"
                      >
                        💸 Yetersiz Bakiye (...0011)
                      </button>
                      <button
                        type="button"
                        className="wallet-chip expired"
                        onClick={() => setCardNumber(formatCardSpacing(TEST_CARDS.BANK_DECLINED))}
                        data-testid="preset-card-declined"
                      >
                        🚫 Banka Reddi (...0029)
                      </button>
                      <button
                        type="button"
                        className="wallet-chip expired"
                        onClick={() => setCardNumber('4543 6000 0000 0004')}
                        data-testid="preset-card-invalid-luhn"
                      >
                        ⚠️ Geçersiz Luhn (...0004)
                      </button>
                    </div>
                  </div>

                  <div className="form-field full">
                    <label htmlFor="cardHolder">Kart Sahibi (Ad Soyad)</label>
                    <input
                      id="cardHolder"
                      type="text"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                      data-testid="card-holder-input"
                    />
                  </div>

                  <div className="form-field full">
                    <label htmlFor="cardNumber">Kart Numarası (16 Hane)</label>
                    <input
                      id="cardNumber"
                      type="text"
                      className="mono"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardSpacing(e.target.value))}
                      data-testid="card-number-input"
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="expiry">Son Kullanma Tarihi (AA/YY)</label>
                    <input
                      id="expiry"
                      type="text"
                      className="mono"
                      value={expiry}
                      onChange={(e) => setExpiry(e.target.value)}
                      data-testid="card-expiry-input"
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="cvv">CVV</label>
                    <input
                      id="cvv"
                      type="text"
                      className="mono"
                      maxLength={3}
                      value={cvv}
                      onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 3))}
                      data-testid="card-cvv-input"
                    />
                  </div>

                  <div className="form-field full">
                    <label>Taksit Seçeneği</label>
                    <div className="segmented-control">
                      <button
                        type="button"
                        className={`seg-btn ${installments === 1 ? 'active' : ''}`}
                        onClick={() => setInstallments(1)}
                        data-testid="inst-1"
                      >
                        Tek Çekim
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${installments === 3 ? 'active' : ''}`}
                        onClick={() => setInstallments(3)}
                        data-testid="inst-3"
                        title={`Minimum ${formatTL(INSTALLMENT_3_MIN_KURUS)}`}
                      >
                        3 Taksit (%0 · ≥300₺)
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${installments === 6 ? 'active' : ''}`}
                        onClick={() => setInstallments(6)}
                        data-testid="inst-6"
                        title={`Minimum ${formatTL(INSTALLMENT_6_MIN_KURUS)} (+%6 vade)`}
                      >
                        6 Taksit (+%6 · ≥600₺)
                      </button>
                    </div>
                  </div>

                  <div className="form-field full">
                    <label className="loyalty-toggle" style={{ cursor: 'pointer', background: 'var(--primary-soft)', borderColor: 'rgba(99, 102, 241, 0.25)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Lock size={14} /> 3D Secure SMS OTP Doğrulaması (Geçerli Kod: 123456)
                      </span>
                      <input
                        type="checkbox"
                        checked={use3DSecure}
                        onChange={(e) => setUse3DSecure(e.target.checked)}
                        data-testid="use-3ds-checkbox"
                      />
                    </label>
                  </div>

                  {use3DSecure && (
                    <div className="form-field full">
                      <label htmlFor="otpCode">6 Haneli 3D Secure Doğrulama Kodu</label>
                      <input
                        id="otpCode"
                        type="text"
                        className="mono"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        data-testid="otp-input"
                      />
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="form-field full">
                    <div className="toast-banner success" style={{ marginBottom: 0 }}>
                      <span>
                        Havale / EFT ile net ürün tutarında <strong>%3 Ek İndirim</strong> (
                        <span className="mono">-{formatTL(bankTransferDiscountKurus)}</span>) kazanırsınız!
                      </span>
                    </div>
                  </div>
                  <div className="form-field full">
                    <label htmlFor="senderName">Havale Gönderen Ad Soyad</label>
                    <input
                      id="senderName"
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      data-testid="sender-name-input"
                    />
                  </div>
                  <div className="form-field full">
                    <div className="tax-mini-box mono">
                      <div>Alıcı IBAN: TR42 0006 2000 0000 1234 5678 90</div>
                      <div>Alıcı Unvan: SepetLab Teknoloji A.Ş.</div>
                    </div>
                  </div>
                </>
              )}

              <div
                className="form-field full"
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: '1px solid var(--border)',
                  paddingTop: 12,
                  marginTop: 4
                }}
              >
                <div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Tahsil Edilecek {installments > 1 && paymentMethod === 'CARD' ? `(${installments} Taksit)` : ''}
                  </div>
                  <div className="mono" style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                    {formatTL(previewFinalPayableKurus)}
                  </div>
                </div>
                <button
                  type="submit"
                  className="btn btn-emerald"
                  disabled={isSubmitting}
                  data-testid="confirm-payment-btn"
                >
                  {isSubmitting ? 'İşleniyor...' : 'Ödemeyi Onayla'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
