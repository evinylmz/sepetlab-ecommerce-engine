import { formatTL } from './money.js';
import {
  CardScheme,
  CheckoutInput,
  ErrorCode,
  InstallmentCount,
  PaymentMethod
} from './types.js';

export const TEST_CARDS = {
  SUCCESS: '4543600000000003',
  INSUFFICIENT_FUNDS: '4543600000000011',
  BANK_DECLINED: '4543600000000029'
} as const;

export const VALID_3DS_OTP = '123456';
export const INSTALLMENT_3_MIN_KURUS = 30000; // 300,00 TL
export const INSTALLMENT_6_MIN_KURUS = 60000; // 600,00 TL
export const INSTALLMENT_6_FEE_RATE = 0.06; // +%6 vade farkı
export const BANK_TRANSFER_DISCOUNT_RATE = 0.03; // %3 havale indirimi

/**
 * 16 haneli kredi kartı numarasını Luhn (Mod 10) algoritması ile doğrular.
 */
export function passesLuhnCheck(digits: string): boolean {
  if (!/^\d{16}$/.test(digits)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardScheme(digits: string): CardScheme {
  if (digits.startsWith('9792')) return 'TROY';
  if (digits.startsWith('4')) return 'VISA';
  const firstTwo = Number(digits.slice(0, 2));
  const firstFour = Number(digits.slice(0, 4));
  if ((firstTwo >= 51 && firstTwo <= 55) || (firstFour >= 2221 && firstFour <= 2720)) {
    return 'MASTERCARD';
  }
  return 'OTHER';
}

export function normalizeCardNumber(raw: string): string {
  return raw.replace(/[\s-]+/g, '');
}

export function maskCardNumber(digits: string): string {
  return `**** **** **** ${digits.slice(-4)}`;
}

export function parseExpiry(rawExpiry: string): { month: number; year: number; formatted: string } | null {
  const match = rawExpiry.trim().match(/^(\d{2})\/(\d{2}|\d{4})$/);
  if (!match) {
    return null;
  }
  const month = Number(match[1]);
  const rawYear = match[2] ?? '';
  if (month < 1 || month > 12) {
    return null;
  }
  const year = rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear);
  const formatted = `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`;
  return { month, year, formatted };
}

function validatePersonName(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (
    trimmed.length < 5 ||
    trimmed.length > 60 ||
    !trimmed.includes(' ') ||
    !/^[a-zA-ZçğıöşüÇĞİÖŞÜ\s]+$/.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

export interface PaymentValidationSuccess {
  ok: true;
  method: PaymentMethod;
  installments: InstallmentCount;
  installmentFeeKurus: number;
  bankTransferDiscountKurus: number;
  finalPayableKurus: number;
  monthlyInstallmentKurus?: number;
  cardHolder?: string;
  normalizedCardNumber?: string;
  maskedCardNumber?: string;
  cardScheme?: CardScheme;
  formattedExpiry?: string;
  used3DSecure?: boolean;
  senderName?: string;
}

export interface PaymentValidationError {
  ok: false;
  code: ErrorCode;
  message: string;
}

export function validateAndSimulatePayment(
  input: Partial<CheckoutInput>,
  now: Date = new Date(),
  amounts?: {
    grandTotalKurus: number;
    itemsPayableAfterPointsKurus: number;
  }
): PaymentValidationSuccess | PaymentValidationError {
  const baseGrandTotalKurus = amounts?.grandTotalKurus ?? 50000;
  const baseItemsAfterPointsKurus = amounts?.itemsPayableAfterPointsKurus ?? baseGrandTotalKurus;
  if (
    input.paymentMethod !== undefined &&
    input.paymentMethod !== 'CARD' &&
    input.paymentMethod !== 'BANK_TRANSFER'
  ) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Geçersiz ödeme yöntemi. Yalnızca CARD veya BANK_TRANSFER seçilebilir.'
    };
  }
  const method: PaymentMethod = input.paymentMethod ?? 'CARD';

  if (method === 'BANK_TRANSFER') {
    const senderName = validatePersonName(input.senderName);
    if (!senderName) {
      return {
        ok: false,
        code: 'INVALID_SENDER_NAME',
        message: 'Havale / EFT gönderen ad ve soyad bilgisi en az 5 karakter ve yalnızca harf olmalıdır.'
      };
    }

    const bankTransferDiscountKurus = Math.round(
      baseItemsAfterPointsKurus * BANK_TRANSFER_DISCOUNT_RATE
    );
    const finalPayableKurus = Math.max(0, baseGrandTotalKurus - bankTransferDiscountKurus);

    return {
      ok: true,
      method: 'BANK_TRANSFER',
      installments: 1,
      installmentFeeKurus: 0,
      bankTransferDiscountKurus,
      finalPayableKurus,
      senderName
    };
  }

  // Kredi Kartı Akışı
  const cardHolder = validatePersonName(input.cardHolder);
  if (!cardHolder) {
    return {
      ok: false,
      code: 'INVALID_CARD_HOLDER',
      message: 'Kart sahibi ad ve soyad bilgisi yalnızca harflerden oluşmalı ve en az 5 karakter olmalıdır.'
    };
  }

  if (typeof input.cardNumber !== 'string') {
    return {
      ok: false,
      code: 'INVALID_CARD_NUMBER',
      message: '16 haneli geçerli bir kart numarası giriniz.'
    };
  }
  const digits = normalizeCardNumber(input.cardNumber);
  if (!/^\d{16}$/.test(digits) || !passesLuhnCheck(digits)) {
    return {
      ok: false,
      code: 'INVALID_CARD_NUMBER',
      message: 'Kart numarası 16 haneli olmalı ve Luhn algoritması doğrulamasından geçmelidir.'
    };
  }

  if (typeof input.expiry !== 'string') {
    return {
      ok: false,
      code: 'CARD_EXPIRED',
      message: 'Son kullanma tarihi AA/YY formatında girilmelidir.'
    };
  }
  const parsedExpiry = parseExpiry(input.expiry);
  if (!parsedExpiry) {
    return {
      ok: false,
      code: 'CARD_EXPIRED',
      message: 'Son kullanma tarihi geçersiz (AA/YY formatında, ay 01-12 arası olmalıdır).'
    };
  }
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (
    parsedExpiry.year < currentYear ||
    (parsedExpiry.year === currentYear && parsedExpiry.month < currentMonth)
  ) {
    return {
      ok: false,
      code: 'CARD_EXPIRED',
      message: 'Kartınızın son kullanma tarihi geçmiştir.'
    };
  }

  if (typeof input.cvv !== 'string') {
    return {
      ok: false,
      code: 'INVALID_CVV',
      message: '3 haneli CVV güvenlik kodu zorunludur.'
    };
  }
  const trimmedCvv = input.cvv.trim();
  if (!/^\d{3}$/.test(trimmedCvv) || trimmedCvv === '000') {
    return {
      ok: false,
      code: 'INVALID_CVV',
      message: 'CVV kodu 3 haneli bir sayı olmalı ve "000" olmamalıdır.'
    };
  }

  // Taksit kuralları
  const installments = (input.installments ?? 1) as InstallmentCount;
  if (installments !== 1 && installments !== 3 && installments !== 6) {
    return {
      ok: false,
      code: 'INVALID_INSTALLMENTS',
      message: 'Geçersiz taksit seçeneği. Yalnızca 1 (Tek Çekim), 3 veya 6 taksit seçilebilir.'
    };
  }
  if (installments === 3 && baseGrandTotalKurus < INSTALLMENT_3_MIN_KURUS) {
    return {
      ok: false,
      code: 'INSTALLMENT_MIN_AMOUNT_NOT_MET',
      message: `3 taksit seçeneği için sepet tutarı en az ${formatTL(INSTALLMENT_3_MIN_KURUS)} olmalıdır.`
    };
  }
  if (installments === 6 && baseGrandTotalKurus < INSTALLMENT_6_MIN_KURUS) {
    return {
      ok: false,
      code: 'INSTALLMENT_MIN_AMOUNT_NOT_MET',
      message: `6 taksit seçeneği için sepet tutarı en az ${formatTL(INSTALLMENT_6_MIN_KURUS)} olmalıdır.`
    };
  }

  // 3D Secure OTP Kontrolü
  const use3DSecure = Boolean(input.use3DSecure);
  if (use3DSecure) {
    const otp = typeof input.otpCode === 'string' ? input.otpCode.trim() : '';
    if (!/^\d{6}$/.test(otp)) {
      return {
        ok: false,
        code: 'INVALID_OTP_CODE',
        message: '3D Secure doğrulama kodu 6 haneli sayı olmalıdır (Test OTP: 123456).'
      };
    }
    if (otp !== VALID_3DS_OTP) {
      return {
        ok: false,
        code: 'PAYMENT_3DS_FAILED',
        message: '3D Secure SMS doğrulama kodu hatalı! İşlem reddedildi (Geçerli test kodu: 123456).'
      };
    }
  }

  // Simülasyon Test Kartları
  if (digits === TEST_CARDS.INSUFFICIENT_FUNDS) {
    return {
      ok: false,
      code: 'PAYMENT_INSUFFICIENT_FUNDS',
      message: 'Ödeme reddedildi: Kartınızda yeterli bakiye bulunmamaktadır.'
    };
  }
  if (digits === TEST_CARDS.BANK_DECLINED) {
    return {
      ok: false,
      code: 'PAYMENT_DECLINED_BY_BANK',
      message: 'Ödeme banka / 3D Secure güvenlik kontrolü tarafından reddedildi.'
    };
  }

  const installmentFeeKurus =
    installments === 6 ? Math.round(baseGrandTotalKurus * INSTALLMENT_6_FEE_RATE) : 0;
  const finalPayableKurus = baseGrandTotalKurus + installmentFeeKurus;
  const monthlyInstallmentKurus = Math.round(finalPayableKurus / installments);

  return {
    ok: true,
    method: 'CARD',
    installments,
    installmentFeeKurus,
    bankTransferDiscountKurus: 0,
    finalPayableKurus,
    monthlyInstallmentKurus,
    cardHolder,
    normalizedCardNumber: digits,
    maskedCardNumber: maskCardNumber(digits),
    cardScheme: detectCardScheme(digits),
    formattedExpiry: parsedExpiry.formatted,
    used3DSecure: use3DSecure
  };
}
