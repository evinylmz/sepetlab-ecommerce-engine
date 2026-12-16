const tlFormatter = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

/**
 * TL tutarını kayan nokta hatası olmadan tam sayı Kuruş değerine çevirir.
 */
export function toKurus(tl: number): number {
  if (!Number.isFinite(tl)) {
    throw new Error(`Geçersiz parasal değer: ${tl}`);
  }
  return Math.round((tl + Number.EPSILON) * 100);
}

/**
 * Tam sayı Kuruş değerini 2 ondalıklı TL sayısına çevirir.
 */
export function fromKurus(kurus: number): number {
  if (!Number.isFinite(kurus)) {
    throw new Error(`Geçersiz kuruş değeri: ${kurus}`);
  }
  return Number((kurus / 100).toFixed(2));
}

/**
 * Kuruş tutarını Türkçe para birimi biçiminde döndürür (ör. "499,99 TL").
 */
export function formatTL(kurus: number): string {
  return `${tlFormatter.format(fromKurus(kurus))} TL`;
}

/**
 * Toplam kuruş tutarını verilen ağırlıklara göre en büyük kalan yöntemiyle
 * kuruş sapması olmadan (toplam === totalKurus) dağıtır.
 */
export function allocateProportionalKurus(totalKurus: number, weights: number[]): number[] {
  if (weights.length === 0) {
    return [];
  }
  if (totalKurus <= 0) {
    return weights.map(() => 0);
  }
  const weightSum = weights.reduce((acc, w) => acc + Math.max(0, w), 0);
  if (weightSum <= 0) {
    return weights.map((_, i) => (i === 0 ? totalKurus : 0));
  }

  const exactShares = weights.map((w) => (totalKurus * Math.max(0, w)) / weightSum);
  const floored = exactShares.map((s) => Math.floor(s));
  let remainder = totalKurus - floored.reduce((acc, v) => acc + v, 0);

  const rankedIndices = exactShares
    .map((s, idx) => ({ idx, frac: s - (floored[idx] ?? 0) }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder && i < rankedIndices.length; i++) {
    const target = rankedIndices[i];
    if (target) {
      floored[target.idx] = (floored[target.idx] ?? 0) + 1;
    }
  }

  return floored;
}

/**
 * KDV dahil tutarı (grossKurus) matrah ve KDV tutarına ayırır.
 * netBaseKurus + vatAmountKurus === grossKurus garantisi sağlar.
 */
export function splitVatFromGrossKurus(
  grossKurus: number,
  vatRate: number
): { netBaseKurus: number; vatAmountKurus: number } {
  if (grossKurus <= 0) {
    return { netBaseKurus: 0, vatAmountKurus: 0 };
  }
  const netBaseKurus = Math.round((grossKurus * 100) / (100 + vatRate));
  const vatAmountKurus = grossKurus - netBaseKurus;
  return { netBaseKurus, vatAmountKurus };
}
