import { useCallback, useEffect, useMemo, useState } from 'react';
import { GitCompareArrows, X } from 'lucide-react';
import { api, ApiClientError } from './api.js';
import { AdminStudioTab } from './components/AdminStudioTab.js';
import { CartPanel } from './components/CartPanel.js';
import { CheckoutModal } from './components/CheckoutModal.js';
import { CompareModal } from './components/CompareModal.js';
import { ActiveTab, Header } from './components/Header.js';
import { OrdersTab } from './components/OrdersTab.js';
import { ProductGrid } from './components/ProductGrid.js';
import { QaInspectorTab } from './components/QaInspectorTab.js';
import {
  AddReviewInput,
  BulkDiscountInput,
  BundleRule,
  CampaignToggles,
  CartEvaluation,
  CheckoutInput,
  Coupon,
  CouponRecommendation,
  CreateCouponInput,
  CreateProductInput,
  CustomerTier,
  OrderRecord,
  Product,
  ShippingMethod,
  UpdateProductInput
} from '../shared/types.js';

interface BannerMessage {
  type: 'error' | 'success';
  text: string;
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [activeTab, setActiveTab] = useState<ActiveTab>('shop');
  const [products, setProducts] = useState<Product[]>([]);
  const [bundleRules, setBundleRules] = useState<BundleRule[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignToggles | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [cart, setCart] = useState<CartEvaluation | null>(null);
  const [recommendations, setRecommendations] = useState<CouponRecommendation[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [systemTime, setSystemTime] = useState<string>(new Date().toISOString());
  const [simulatedTime, setSimulatedTime] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [isCartBusy, setIsCartBusy] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [banner, setBanner] = useState<BannerMessage | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const refreshRecommendations = useCallback(async () => {
    try {
      const recRes = await api.getRecommendations();
      setRecommendations(recRes.recommendations);
    } catch {
      // ignore auxiliary fetch error
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [healthRes, prodRes, couponRes, campRes, favRes, cartRes, recRes, orderRes] =
        await Promise.all([
          api.getHealth(),
          api.getProducts(),
          api.getCoupons(),
          api.getCampaigns(),
          api.getFavorites(),
          api.getCart(),
          api.getRecommendations(),
          api.getOrders()
        ]);
      setSystemTime(healthRes.systemTime);
      setSimulatedTime(healthRes.simulatedTime);
      setProducts(prodRes.products);
      setBundleRules(prodRes.bundleRules);
      setCoupons(couponRes.coupons);
      setCampaigns(campRes.campaigns);
      setFavorites(favRes.favorites);
      setCart(cartRes.cart);
      setRecommendations(recRes.recommendations);
      setOrders(orderRes.orders);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Veriler yüklenirken hata oluştu.'
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const showError = (err: unknown) => {
    if (err instanceof ApiClientError) {
      setBanner({ type: 'error', text: `[${err.code}] ${err.message}` });
    } else if (err instanceof Error) {
      setBanner({ type: 'error', text: err.message });
    } else {
      setBanner({ type: 'error', text: 'Beklenmeyen bir hata oluştu.' });
    }
  };

  const handleAddToCart = async (productId: string, quantity: number, variantId?: string) => {
    setBanner(null);
    setBusyProductId(productId);
    try {
      const res = await api.addToCart(productId, quantity, variantId);
      setCart(res.cart);
      await refreshRecommendations();
    } catch (err) {
      showError(err);
    } finally {
      setBusyProductId(null);
    }
  };

  const handleApplyPreset = async (
    items: Array<{ productId: string; quantity: number }>,
    label: string
  ) => {
    setBanner(null);
    setIsCartBusy(true);
    try {
      await api.clearCart();
      let latestCart: CartEvaluation | null = null;
      for (const item of items) {
        const res = await api.addToCart(item.productId, item.quantity);
        latestCart = res.cart;
      }
      if (latestCart) setCart(latestCart);
      await refreshRecommendations();
      setBanner({ type: 'success', text: `"${label}" test sepeti yüklendi.` });
    } catch (err) {
      showError(err);
    } finally {
      setIsCartBusy(false);
    }
  };

  const handleUpdateQty = async (itemKey: string, nextQty: number) => {
    setBanner(null);
    setIsCartBusy(true);
    try {
      const res = await api.updateCartItem(itemKey, nextQty);
      setCart(res.cart);
      await refreshRecommendations();
    } catch (err) {
      showError(err);
    } finally {
      setIsCartBusy(false);
    }
  };

  const handleRemoveItem = async (itemKey: string) => {
    setBanner(null);
    setIsCartBusy(true);
    try {
      const res = await api.removeCartItem(itemKey);
      setCart(res.cart);
      await refreshRecommendations();
    } catch (err) {
      showError(err);
    } finally {
      setIsCartBusy(false);
    }
  };

  const handleClearCart = async () => {
    setBanner(null);
    setIsCartBusy(true);
    try {
      const res = await api.clearCart();
      setCart(res.cart);
      await refreshRecommendations();
    } catch (err) {
      showError(err);
    } finally {
      setIsCartBusy(false);
    }
  };

  const handleApplyCoupon = async (code: string) => {
    setBanner(null);
    setIsCartBusy(true);
    try {
      const res = await api.applyCoupon(code);
      setCart(res.cart);
      await refreshRecommendations();
      setBanner({ type: 'success', text: `"${res.cart.activeCoupon?.code}" kuponu sepete uygulandı.` });
    } catch (err) {
      showError(err);
    } finally {
      setIsCartBusy(false);
    }
  };

  const handleRemoveCoupon = async () => {
    setBanner(null);
    setIsCartBusy(true);
    try {
      const res = await api.removeCoupon();
      setCart(res.cart);
      await refreshRecommendations();
    } catch (err) {
      showError(err);
    } finally {
      setIsCartBusy(false);
    }
  };

  const handleUpdatePreferences = async (prefs: {
    customerTier?: CustomerTier;
    shippingMethod?: ShippingMethod;
    useLoyaltyPoints?: boolean;
  }) => {
    setBanner(null);
    setIsCartBusy(true);
    try {
      const res = await api.updatePreferences(prefs);
      setCart(res.cart);
      await refreshRecommendations();
    } catch (err) {
      showError(err);
    } finally {
      setIsCartBusy(false);
    }
  };

  const handleToggleFavorite = async (productId: string) => {
    try {
      const res = await api.toggleFavorite(productId);
      setFavorites(res.favorites);
    } catch (err) {
      showError(err);
    }
  };

  const handleToggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 4) {
        setBanner({ type: 'error', text: 'En fazla 4 ürünü aynı anda karşılaştırabilirsiniz.' });
        return prev;
      }
      return [...prev, productId];
    });
  };

  const handleAddReview = async (productId: string, input: AddReviewInput) => {
    setBanner(null);
    try {
      const res = await api.addProductReview(productId, input);
      setProducts(res.products);
      setBanner({ type: 'success', text: 'Değerlendirmeniz başarıyla yayınlandı.' });
    } catch (err) {
      showError(err);
    }
  };

  const handleCheckout = async (input: CheckoutInput): Promise<OrderRecord> => {
    const res = await api.checkout(input);
    setCart(res.cart);
    const [prodRes, couponRes, orderRes, recRes] = await Promise.all([
      api.getProducts(),
      api.getCoupons(),
      api.getOrders(),
      api.getRecommendations()
    ]);
    setProducts(prodRes.products);
    setCoupons(couponRes.coupons);
    setOrders(orderRes.orders);
    setRecommendations(recRes.recommendations);
    return res.order;
  };

  const handleCancelOrder = async (orderId: string) => {
    setBanner(null);
    try {
      const res = await api.cancelOrder(orderId);
      setProducts(res.products);
      setCoupons(res.coupons);
      setCart(res.cart);
      const [orderRes, recRes] = await Promise.all([api.getOrders(), api.getRecommendations()]);
      setOrders(orderRes.orders);
      setRecommendations(recRes.recommendations);
      setBanner({
        type: 'success',
        text: `${orderId} numaralı sipariş iptal edildi; stok, kupon ve SepetPuan iadesi tamamlandı.`
      });
    } catch (err) {
      showError(err);
    }
  };

  const handleUpdateCampaigns = async (partial: Partial<CampaignToggles>) => {
    setBanner(null);
    try {
      const res = await api.updateCampaigns(partial);
      setCampaigns(res.campaigns);
      setCart(res.cart);
      await refreshRecommendations();
    } catch (err) {
      showError(err);
    }
  };

  const handleCreateCoupon = async (input: CreateCouponInput) => {
    setBanner(null);
    try {
      const res = await api.createCoupon(input);
      setCoupons(res.coupons);
      await refreshRecommendations();
      setBanner({ type: 'success', text: `"${res.coupon.code}" kuponu oluşturuldu.` });
    } catch (err) {
      showError(err);
    }
  };

  const handleToggleCoupon = async (code: string) => {
    setBanner(null);
    try {
      const res = await api.toggleCoupon(code);
      setCoupons(res.coupons);
      setCart(res.cart);
      await refreshRecommendations();
    } catch (err) {
      showError(err);
    }
  };

  const handleUpdateStock = async (productId: string, stock: number) => {
    setBanner(null);
    try {
      const res = await api.updateProductStock(productId, stock);
      setProducts(res.products);
      setCart(res.cart);
      await refreshRecommendations();
      setBanner({ type: 'success', text: `${productId} stoğu ${stock} olarak güncellendi.` });
    } catch (err) {
      showError(err);
    }
  };

  const handleCreateProduct = async (input: CreateProductInput) => {
    setBanner(null);
    try {
      const res = await api.createProduct(input);
      setProducts(res.products);
      setBanner({
        type: 'success',
        text: `"${res.product.name}" (${res.product.id}) kataloğa eklendi.`
      });
    } catch (err) {
      showError(err);
    }
  };

  const handleUpdateProduct = async (productId: string, input: UpdateProductInput) => {
    setBanner(null);
    try {
      const res = await api.updateProduct(productId, input);
      setProducts(res.products);
      setCart(res.cart);
      await refreshRecommendations();
      setBanner({ type: 'success', text: `${productId} güncellendi.` });
    } catch (err) {
      showError(err);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setBanner(null);
    try {
      const res = await api.deleteProduct(productId);
      setProducts(res.products);
      setCart(res.cart);
      setCompareIds((prev) => prev.filter((id) => id !== productId));
      setFavorites((prev) => prev.filter((id) => id !== productId));
      await refreshRecommendations();
      setBanner({ type: 'success', text: `${productId} katalogdan silindi.` });
    } catch (err) {
      showError(err);
    }
  };

  const handleApplyBulkDiscount = async (input: BulkDiscountInput) => {
    setBanner(null);
    try {
      const res = await api.applyBulkDiscount(input);
      setProducts(res.products);
      setCart(res.cart);
      await refreshRecommendations();
      setBanner({
        type: 'success',
        text: `${res.updatedCount} ürüne toplu %${input.discountPercent} fiyat güncellemesi uygulandı.`
      });
    } catch (err) {
      showError(err);
    }
  };

  const handleSetSimulatedTime = async (isoTime: string | null) => {
    setBanner(null);
    try {
      const res = await api.setSimulatedTime(isoTime);
      setSimulatedTime(res.simulatedTime);
      setSystemTime(res.currentTime);
      setCart(res.cart);
      await refreshRecommendations();
      setBanner({
        type: 'success',
        text: res.simulatedTime
          ? `Zaman Makinesi aktif: ${res.currentTime.slice(0, 10)}`
          : 'Gerçek sistem saatine dönüldü.'
      });
    } catch (err) {
      showError(err);
    }
  };

  const handleResetAll = async () => {
    setBanner(null);
    setIsResetting(true);
    try {
      const res = await api.resetAll();
      setProducts(res.products);
      setBundleRules(res.bundleRules);
      setCoupons(res.coupons);
      setCampaigns(res.campaigns);
      setFavorites(res.favorites);
      setCompareIds([]);
      setCart(res.cart);
      setOrders([]);
      setSimulatedTime(res.health.simulatedTime);
      setSystemTime(res.health.systemTime);
      await refreshRecommendations();
      setBanner({
        type: 'success',
        text: 'Tüm katalog, stoklar, kuponlar, kampanyalar, favoriler, cüzdan ve sipariş geçmişi sıfırlandı.'
      });
    } catch (err) {
      showError(err);
    } finally {
      setIsResetting(false);
    }
  };

  const comparedProducts = useMemo(
    () => products.filter((p) => compareIds.includes(p.id)),
    [products, compareIds]
  );

  return (
    <div className="app-shell">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        cartItemCount={cart?.totalItemCount ?? 0}
        orderCount={orders.length}
        walletBalanceKurus={cart?.walletBalanceKurus ?? 12000}
        simulatedTime={simulatedTime}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onResetAll={handleResetAll}
        isResetting={isResetting}
      />

      <main className="main-content">
        {banner && (
          <div className={`toast-banner ${banner.type}`} role="alert" data-testid="global-banner">
            <span>{banner.text}</span>
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: 'transparent', padding: 2 }}
              onClick={() => setBanner(null)}
              aria-label="Bildirimi kapat"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {loading || !cart || !campaigns ? (
          <div className="panel empty-state">Uygulama yükleniyor...</div>
        ) : (
          <>
            {activeTab === 'shop' && (
              <div className="shop-layout">
                <ProductGrid
                  products={products}
                  bundleRules={bundleRules}
                  cartItems={cart.items}
                  favorites={favorites}
                  compareIds={compareIds}
                  onAddToCart={handleAddToCart}
                  onApplyPreset={handleApplyPreset}
                  onToggleFavorite={handleToggleFavorite}
                  onToggleCompare={handleToggleCompare}
                  onAddReview={handleAddReview}
                  busyProductId={busyProductId}
                />
                <CartPanel
                  cart={cart}
                  coupons={coupons}
                  recommendations={recommendations}
                  systemTime={systemTime}
                  onUpdateQty={handleUpdateQty}
                  onRemoveItem={handleRemoveItem}
                  onClearCart={handleClearCart}
                  onApplyCoupon={handleApplyCoupon}
                  onRemoveCoupon={handleRemoveCoupon}
                  onUpdatePreferences={handleUpdatePreferences}
                  onOpenCheckout={() => setIsCheckoutOpen(true)}
                  isBusy={isCartBusy}
                />
              </div>
            )}

            {activeTab === 'admin' && (
              <AdminStudioTab
                campaigns={campaigns}
                coupons={coupons}
                products={products}
                onUpdateCampaigns={handleUpdateCampaigns}
                onCreateCoupon={handleCreateCoupon}
                onToggleCoupon={handleToggleCoupon}
                onUpdateStock={handleUpdateStock}
                onCreateProduct={handleCreateProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onApplyBulkDiscount={handleApplyBulkDiscount}
              />
            )}

            {activeTab === 'qa' && (
              <QaInspectorTab
                cart={cart}
                systemTime={systemTime}
                simulatedTime={simulatedTime}
                onSetSimulatedTime={handleSetSimulatedTime}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersTab orders={orders} onCancelOrder={handleCancelOrder} />
            )}
          </>
        )}
      </main>

      {compareIds.length > 0 && activeTab === 'shop' && (
        <div className="compare-tray" data-testid="compare-tray">
          <span style={{ fontSize: '0.8rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <GitCompareArrows size={15} color="var(--primary)" /> {compareIds.length} / 4 Ürün Seçildi
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setIsCompareOpen(true)}
            data-testid="open-compare-btn"
          >
            Karşılaştır
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setCompareIds([])}
          >
            Temizle
          </button>
        </div>
      )}

      {isCompareOpen && (
        <CompareModal
          products={comparedProducts}
          onClose={() => setIsCompareOpen(false)}
          onRemoveFromCompare={(id) =>
            setCompareIds((prev) => prev.filter((item) => item !== id))
          }
          onAddToCart={(id, qty) => void handleAddToCart(id, qty)}
        />
      )}

      {isCheckoutOpen && cart && (
        <CheckoutModal
          cart={cart}
          onClose={() => setIsCheckoutOpen(false)}
          onSubmitCheckout={handleCheckout}
        />
      )}

      <footer className="app-footer">
        <strong>Yazılım Kalitesi ve Sınaması</strong> · <strong>Grup 11</strong> (032490033 Meltem
        Can · 032490093 Evin Yılmaz · 032390093 Altyn Baktybekova · 032490047 Büşra Dereli)
      </footer>
    </div>
  );
}
