import { INITIAL_CATALOG_PRODUCTS } from './catalog-data.js';
import { BundleRule, CampaignToggles, Coupon, Product } from './types.js';

export const INITIAL_WALLET_BALANCE_KURUS = 12000; // 120,00 TL SepetPuan

export const BUNDLE_RULES: BundleRule[] = [
  {
    id: 'BND-GAMER',
    name: 'Oyuncu Ekipman Paketi',
    description:
      'Mekanik Oyuncu Klavyesi (PRD-05) ile Ergonomik Bilek Desteği (PRD-04) birlikte alınırsa Bilek Desteğinde %25 indirim!',
    triggerProductId: 'PRD-05',
    discountedProductId: 'PRD-04',
    discountPercent: 25
  },
  {
    id: 'BND-WORK',
    name: 'Ergonomik Çalışma Paketi',
    description:
      'Laptop Standı (PRD-10) ile Sessiz Kablosuz Mouse (PRD-11) birlikte alınırsa Mouse’ta %30 indirim!',
    triggerProductId: 'PRD-10',
    discountedProductId: 'PRD-11',
    discountPercent: 30
  },
  {
    id: 'BND-STREAMER',
    name: 'Yayıncı & Podcast Paketi',
    description:
      'USB Kondenser Mikrofon (PRD-31) ile 4K60 Capture Card (PRD-36) birlikte alınırsa Capture Card’da %20 indirim!',
    triggerProductId: 'PRD-31',
    discountedProductId: 'PRD-36',
    discountPercent: 20
  },
  {
    id: 'BND-COFFEE',
    name: 'Ev Baristası Kahve Paketi',
    description:
      'Espresso Makinesi (PRD-56) ile Süt Köpürtücü (PRD-57) birlikte alınırsa Köpürtücüde %25 indirim!',
    triggerProductId: 'PRD-56',
    discountedProductId: 'PRD-57',
    discountPercent: 25
  }
];

export function createInitialCampaignToggles(): CampaignToggles {
  return {
    buy3Pay2Enabled: true,
    bundleEnabled: true,
    tieredThresholdEnabled: true,
    studentDiscountEnabled: true
  };
}

export function createInitialProducts(): Product[] {
  return structuredClone(INITIAL_CATALOG_PRODUCTS);
}

export function createInitialCoupons(): Coupon[] {
  return [
    {
      code: 'HOSGELDIN50',
      title: '50 TL Hoş Geldin İndirimi',
      description: '200 TL ve üzeri sepetlerde 50 TL sabit indirim. Otomatik kampanyalarla birleşir.',
      type: 'FIXED',
      value: 5000,
      minCartAmountKurus: 20000,
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 100,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'YUZDE15',
      title: 'Sepette Ekstra %15 İndirim',
      description: '400 TL ve üzeri alışverişlerde %15 indirim (maks. 300 TL). Kampanyalarla birleşir.',
      type: 'PERCENTAGE',
      value: 15,
      maxDiscountKurus: 30000,
      minCartAmountKurus: 40000,
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 100,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'ELEKTRONIK20',
      title: 'Elektronikte %20 İndirim',
      description: '300 TL ve üzeri sepetlerde sadece Elektronik ürünlerine %20 indirim (maks. 400 TL).',
      type: 'CATEGORY_PERCENTAGE',
      value: 20,
      maxDiscountKurus: 40000,
      minCartAmountKurus: 30000,
      targetCategory: 'Elektronik',
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 50,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'KITAP30',
      title: 'Kitaplarda %30 İndirim',
      description: '250 TL ve üzeri sepetlerde sadece Kitap (%0 KDV) ürünlerine %30 indirim (maks. 300 TL).',
      type: 'CATEGORY_PERCENTAGE',
      value: 30,
      maxDiscountKurus: 30000,
      minCartAmountKurus: 25000,
      targetCategory: 'Kitap',
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 100,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'GIYIM150',
      title: 'Giyimde %15 Ek İndirim',
      description: '800 TL ve üzeri sepetlerde sadece Giyim ürünlerine %15 indirim (maks. 500 TL).',
      type: 'CATEGORY_PERCENTAGE',
      value: 15,
      maxDiscountKurus: 50000,
      minCartAmountKurus: 80000,
      targetCategory: 'Giyim',
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 100,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'OZEL100',
      title: '100 TL Özel Kupon (Birleşmez)',
      description: '250 TL üzeri sepetlerde 100 TL indirim. Otomatik kampanyalarla BİRLEŞTİRİLEMEZ!',
      type: 'FIXED',
      value: 10000,
      minCartAmountKurus: 25000,
      stackableWithAutoCampaigns: false,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 50,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'TEKSEFER75',
      title: '75 TL Tek Kullanımlık Kupon',
      description: '150 TL üzeri sepetlerde 75 TL indirim. Toplam kullanım limiti: 1 adet.',
      type: 'FIXED',
      value: 7500,
      minCartAmountKurus: 15000,
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 1,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'KARGO0',
      title: 'Ücretsiz Kargo Kuponu',
      description: '100 TL üzeri sepetlerde standart kargoyu sıfırlar (ücretsiz kargo baremi altındaysa).',
      type: 'FREE_SHIPPING',
      value: 0,
      minCartAmountKurus: 10000,
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 100,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'ILKSIPARIS60',
      title: 'İlk Siparişe 60 TL İndirim',
      description: '200 TL üzeri ilk siparişlerde geçerlidir (completedOrderCount === 0).',
      type: 'FIXED',
      value: 6000,
      minCartAmountKurus: 20000,
      firstOrderOnly: true,
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 100,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'VIP250',
      title: 'VIP Üyelere 250 TL İndirim',
      description: 'Yalnızca VIP müşteri segmentinde ve 1.000 TL üzeri sepetlerde geçerlidir.',
      type: 'FIXED',
      value: 25000,
      minCartAmountKurus: 100000,
      allowedTiers: ['VIP'],
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 100,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'KAMPUS100',
      title: 'Öğrencilere 100 TL İndirim',
      description: 'Öğrenci segmentinde, en az 2 ürün ve 300 TL üzeri sepetlerde geçerlidir.',
      type: 'FIXED',
      value: 10000,
      minCartAmountKurus: 30000,
      allowedTiers: ['STUDENT'],
      minItemCount: 2,
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2028-12-31T23:59:59.999Z',
      maxUsage: 100,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'ESKIKUPON100',
      title: 'Süresi Geçmiş Kupon (100 TL)',
      description: 'Son kullanma tarihi 01.05.2026 tarihinde dolmuş test kuponu.',
      type: 'FIXED',
      value: 10000,
      minCartAmountKurus: 10000,
      stackableWithAutoCampaigns: true,
      startsAt: '2025-01-01T00:00:00.000Z',
      expiresAt: '2026-05-01T23:59:59.999Z',
      maxUsage: 100,
      usedCount: 0,
      isActive: true
    },
    {
      code: 'YAZ2027',
      title: 'Henüz Başlamamış Kupon (%25)',
      description: 'Başlangıç tarihi 01.06.2027 olan ileri tarihli test kuponu.',
      type: 'PERCENTAGE',
      value: 25,
      minCartAmountKurus: 20000,
      stackableWithAutoCampaigns: true,
      startsAt: '2027-06-01T00:00:00.000Z',
      expiresAt: '2027-09-01T23:59:59.999Z',
      maxUsage: 100,
      usedCount: 0,
      isActive: true
    }
  ];
}
