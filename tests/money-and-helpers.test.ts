import { describe, expect, it } from 'vitest';
import {
  allocateProportionalKurus,
  formatTL,
  fromKurus,
  splitVatFromGrossKurus,
  toKurus
} from '../src/shared/money.js';
import {
  detectCardScheme,
  maskCardNumber,
  normalizeCardNumber,
  parseExpiry,
  passesLuhnCheck,
  TEST_CARDS,
  VALID_3DS_OTP,
  validateAndSimulatePayment
} from '../src/shared/payment-validator.js';
import { normalizeCouponCode } from '../src/shared/rules-engine.js';

describe('Parasal Hesaplama, Orantılı Dağıtım ve KDV Ayrıştırması', () => {
  it('kayan nokta birikim hatası olmadan 0.1 + 0.2 TL değerini tam 30 kuruşa çevirir', () => {
    expect(toKurus(0.1 + 0.2)).toBe(30);
    expect(toKurus(499.99)).toBe(49999);
    expect(toKurus(500.0)).toBe(50000);
    expect(fromKurus(49999)).toBe(499.99);
  });

  it('geçersiz parasal değerlerde hata fırlatır', () => {
    expect(() => toKurus(Number.NaN)).toThrow();
    expect(() => toKurus(Number.POSITIVE_INFINITY)).toThrow();
    expect(() => fromKurus(Number.NaN)).toThrow();
  });

  it('formatTL Türkçe para birimi biçiminde çıktı üretir', () => {
    expect(formatTL(49999)).toBe('499,99 TL');
    expect(formatTL(0)).toBe('0,00 TL');
  });

  it('allocateProportionalKurus toplam tutarı kuruş sapması olmadan dağıtır', () => {
    const shares = allocateProportionalKurus(100, [1, 1, 1]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
    expect(shares).toEqual([34, 33, 33]);
  });

  it('splitVatFromGrossKurus matrah + KDV = brüt toplamını tam kuruşuna kadar korur', () => {
    const vat20 = splitVatFromGrossKurus(12000, 20);
    expect(vat20.netBaseKurus).toBe(10000);
    expect(vat20.vatAmountKurus).toBe(2000);

    const vat10 = splitVatFromGrossKurus(5555, 10);
    expect(vat10.netBaseKurus + vat10.vatAmountKurus).toBe(5555);
  });
});

describe('Kupon Kodu Normalizasyonu', () => {
  it('boşlukları temizler ve Türkçe karakterleri ASCII büyük harfe dönüştürür', () => {
    expect(normalizeCouponCode('  hoşgeldin50  ')).toBe('HOSGELDIN50');
    expect(normalizeCouponCode('İndirim_20-şğüöç')).toBe('INDIRIM_20-SGUOC');
  });

  it('geçersiz karakter, çok kısa veya string olmayan girdilerde null döndürür', () => {
    expect(normalizeCouponCode('')).toBeNull();
    expect(normalizeCouponCode('   ')).toBeNull();
    expect(normalizeCouponCode('A')).toBeNull();
    expect(normalizeCouponCode('<script>alert(1)</script>')).toBeNull();
    expect(normalizeCouponCode(12345)).toBeNull();
  });
});

describe('Ödeme Doğrulama, Kart Şeması, Taksit, 3DS OTP ve Havale', () => {
  const fixedNow = new Date('2026-12-11T12:00:00.000Z');

  it('kart şemalarını (VISA, MASTERCARD, TROY) doğru algılar', () => {
    expect(detectCardScheme('4543600000000003')).toBe('VISA');
    expect(detectCardScheme('5400120000000001')).toBe('MASTERCARD');
    expect(detectCardScheme('9792000000000003')).toBe('TROY');
  });

  it('tanımlı simülasyon kartları Luhn kontrolünden geçer', () => {
    expect(passesLuhnCheck(TEST_CARDS.SUCCESS)).toBe(true);
    expect(passesLuhnCheck(TEST_CARDS.INSUFFICIENT_FUNDS)).toBe(true);
    expect(passesLuhnCheck(TEST_CARDS.BANK_DECLINED)).toBe(true);
    expect(passesLuhnCheck('9792000000000003')).toBe(true);
    expect(passesLuhnCheck('4543600000000004')).toBe(false);
  });

  it('kart numarası normalizasyonu ve maskeleme doğru çalışır', () => {
    expect(normalizeCardNumber('4543-6000 0000-0003')).toBe('4543600000000003');
    expect(maskCardNumber('4543600000000003')).toBe('**** **** **** 0003');
  });

  it('son kullanma tarihi sınırlarını doğru ayırt eder', () => {
    expect(parseExpiry('12/26')).toEqual({ month: 12, year: 2026, formatted: '12/26' });
    expect(parseExpiry('13/26')).toBeNull();

    const currentMonthOk = validateAndSimulatePayment(
      {
        cardHolder: 'Ahmet Demir',
        cardNumber: TEST_CARDS.SUCCESS,
        expiry: '12/26',
        cvv: '123'
      },
      fixedNow
    );
    expect(currentMonthOk.ok).toBe(true);

    const prevMonthExpired = validateAndSimulatePayment(
      {
        cardHolder: 'Ahmet Demir',
        cardNumber: TEST_CARDS.SUCCESS,
        expiry: '11/26',
        cvv: '123'
      },
      fixedNow
    );
    expect(prevMonthExpired.ok).toBe(false);
    if (!prevMonthExpired.ok) expect(prevMonthExpired.code).toBe('CARD_EXPIRED');
  });

  it('taksit alt sınırlarını ve 6 taksit +%6 vade farkını doğru hesaplar', () => {
    const fail3 = validateAndSimulatePayment(
      {
        cardHolder: 'Ali Kaya',
        cardNumber: TEST_CARDS.SUCCESS,
        expiry: '12/28',
        cvv: '452',
        installments: 3
      },
      fixedNow,
      { grandTotalKurus: 29999, itemsPayableAfterPointsKurus: 29999 }
    );
    expect(fail3.ok).toBe(false);
    if (!fail3.ok) expect(fail3.code).toBe('INSTALLMENT_MIN_AMOUNT_NOT_MET');

    const ok6 = validateAndSimulatePayment(
      {
        cardHolder: 'Ali Kaya',
        cardNumber: TEST_CARDS.SUCCESS,
        expiry: '12/28',
        cvv: '452',
        installments: 6
      },
      fixedNow,
      { grandTotalKurus: 100000, itemsPayableAfterPointsKurus: 100000 }
    );
    expect(ok6.ok).toBe(true);
    if (ok6.ok) {
      expect(ok6.installmentFeeKurus).toBe(6000);
      expect(ok6.finalPayableKurus).toBe(106000);
    }
  });

  it('3D Secure OTP doğrulaması ve Havale %3 indirimini doğru uygular', () => {
    const wrongOtp = validateAndSimulatePayment(
      {
        cardHolder: 'Ali Kaya',
        cardNumber: TEST_CARDS.SUCCESS,
        expiry: '12/28',
        cvv: '452',
        use3DSecure: true,
        otpCode: '999999'
      },
      fixedNow
    );
    expect(wrongOtp.ok).toBe(false);
    if (!wrongOtp.ok) expect(wrongOtp.code).toBe('PAYMENT_3DS_FAILED');

    const ok3ds = validateAndSimulatePayment(
      {
        cardHolder: 'Ali Kaya',
        cardNumber: TEST_CARDS.SUCCESS,
        expiry: '12/28',
        cvv: '452',
        use3DSecure: true,
        otpCode: VALID_3DS_OTP
      },
      fixedNow
    );
    expect(ok3ds.ok).toBe(true);

    const bankOk = validateAndSimulatePayment(
      {
        paymentMethod: 'BANK_TRANSFER',
        senderName: 'Zeynep Aksoy'
      },
      fixedNow,
      { grandTotalKurus: 104990, itemsPayableAfterPointsKurus: 100000 }
    );
    expect(bankOk.ok).toBe(true);
    if (bankOk.ok) {
      expect(bankOk.bankTransferDiscountKurus).toBe(3000);
      expect(bankOk.finalPayableKurus).toBe(101990);
    }
  });
});
