import {
  Clock,
  Coins,
  FlaskConical,
  Moon,
  Receipt,
  RotateCcw,
  Settings2,
  ShoppingBag,
  ShoppingCart,
  Sun
} from 'lucide-react';
import { formatTL } from '../../shared/money.js';

export type ActiveTab = 'shop' | 'admin' | 'qa' | 'orders';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  cartItemCount: number;
  orderCount: number;
  walletBalanceKurus: number;
  simulatedTime: string | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onResetAll: () => void;
  isResetting: boolean;
}

export function Header({
  activeTab,
  onTabChange,
  cartItemCount,
  orderCount,
  walletBalanceKurus,
  simulatedTime,
  theme,
  onToggleTheme,
  onResetAll,
  isResetting
}: HeaderProps) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <div className="brand-icon">
            <ShoppingBag size={20} />
          </div>
          <div>
            <h1>
              SepetLab <span className="version-pill">v3.0</span>
            </h1>
            <p>76+ Ürün · 10 Kategori · Varyantlı Stok &amp; Kalıcı JSON DB</p>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Ana sekmeler">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'shop' ? 'active' : ''}`}
            onClick={() => onTabChange('shop')}
            data-testid="tab-shop"
          >
            <ShoppingCart size={15} />
            Mağaza &amp; Sepet
            <span className="tab-badge">{cartItemCount}</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'admin' ? 'active' : ''}`}
            onClick={() => onTabChange('admin')}
            data-testid="tab-admin"
          >
            <Settings2 size={15} />
            Kampanya &amp; Admin
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'qa' ? 'active' : ''}`}
            onClick={() => onTabChange('qa')}
            data-testid="tab-qa"
          >
            <FlaskConical size={15} />
            QA Laboratuvarı
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => onTabChange('orders')}
            data-testid="tab-orders"
          >
            <Receipt size={15} />
            Siparişler
            <span className="tab-badge">{orderCount}</span>
          </button>
        </nav>

        <div className="topbar-actions">
          <span className="wallet-pill mono" title="Mevcut SepetPuan Bakiyeniz" data-testid="wallet-badge">
            <Coins size={14} /> {formatTL(walletBalanceKurus)}
          </span>

          {simulatedTime && (
            <span className="time-pill mono" title="Zaman Makinesi Aktif" data-testid="simulated-time-badge">
              <Clock size={13} /> {simulatedTime.slice(0, 10)}
            </span>
          )}

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onToggleTheme}
            aria-label="Tema değiştir"
            data-testid="theme-toggle-btn"
          >
            {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onResetAll}
            disabled={isResetting}
            data-testid="reset-all-btn"
            title="Stokları, kuponları, kampanyaları, zamanı ve siparişleri sıfırlar"
          >
            <RotateCcw size={14} />
            {isResetting ? 'Sıfırlanıyor...' : 'Sıfırla'}
          </button>
        </div>
      </div>

      <div className="campaign-strip">
        <div className="campaign-strip-inner">
          <span className="campaign-pill">🏷️ 3 Al 2 Öde &amp; Çapraz Paket (Best-Deal Çakışma Çözümü)</span>
          <span className="campaign-pill">⚡ Kademeli Barem: 500 TL %10 · 1.500 TL %15 · 3.000 TL %20</span>
          <span className="campaign-pill">🎓 Öğrenciye %5 · VIP 300 TL Ücretsiz Kargo</span>
          <span className="campaign-pill">💳 Taksit, 3D Secure OTP &amp; Havale %3 İndirim</span>
        </div>
      </div>
    </header>
  );
}
