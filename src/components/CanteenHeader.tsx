import React from 'react';
import { Search, Utensils, MapPin, Sparkles, Bell, ShoppingBag } from 'lucide-react';
import { FoodStall, User } from '../types';
import { useTranslation, Language } from '../utils/lang';

interface CanteenHeaderProps {
  stalls: FoodStall[];
  selectedStallId: string | null;
  onSelectStall: (id: string | null) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  categories: string[];
  notificationsCount: number;
  onOpenNotifications: () => void;
  currentView: 'student' | 'chef';
  onChangeView: (view: 'student' | 'chef') => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  currentUser: User | null;
  onOpenLogin: () => void;
  onLogout: () => void;
  onOpenPoints?: () => void;
  cartCount?: number;
  onOpenCart?: () => void;
  competitionDemoMode?: boolean;
  onToggleCompetitionDemoMode?: () => void;
}

export default function CanteenHeader({
  stalls,
  selectedStallId,
  onSelectStall,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  categories,
  notificationsCount,
  onOpenNotifications,
  currentView,
  onChangeView,
  language,
  onLanguageChange,
  currentUser,
  onOpenLogin,
  onLogout,
  onOpenPoints,
  cartCount = 0,
  onOpenCart,
  competitionDemoMode = false,
  onToggleCompetitionDemoMode
}: CanteenHeaderProps) {
  const { t, translateData } = useTranslation(language);

  // Thai Alphabetical Sorting for Stalls based on current language
  const sortedStalls = [...stalls].sort((a, b) => {
    const nameA = translateData(a.name);
    const nameB = translateData(b.name);
    return nameA.localeCompare(nameB, language === 'th' ? 'th' : 'en');
  });

  // Thai Alphabetical Sorting for Categories (putting 'ทั้งหมด' or 'All' first)
  const sortedCategories = [...categories].sort((a, b) => {
    if (a === 'ทั้งหมด' || a === 'All') return -1;
    if (b === 'ทั้งหมด' || b === 'All') return 1;
    const catA = translateData(a);
    const catB = translateData(b);
    return catA.localeCompare(catB, language === 'th' ? 'th' : 'en');
  });

  return (
    <header className="bg-white text-slate-800 shadow-sm border-b border-slate-100 relative overflow-hidden shrink-0">
      {/* Subtle brand background accent */}
      <div className="absolute top-0 right-0 w-48 h-48 bg-orange-500/5 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none"></div>

      <div className="px-4 pt-3 pb-3 relative z-10 space-y-3">
        {/* Row 1: Brand Logo & User Profile / Login & Notifications */}
        <div className="flex items-center justify-between gap-2">
          {/* Logo Brand */}
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-orange-500 text-white font-extrabold flex items-center justify-center shadow-md border border-white ring-2 ring-orange-100 shrink-0">
              <span className="text-sm tracking-tighter">VU</span>
            </div>
            <div>
              <div className="flex items-center gap-1">
                <span className="text-[9px] font-bold text-orange-600 tracking-wide uppercase">
                  {t('app.desc')}
                </span>
                <span className="text-[9px] text-slate-400 font-bold flex items-center gap-0.5">
                  <MapPin className="w-2.5 h-2.5 text-orange-500" />
                  {translateData('ม.วงษ์ชวลิตกุล')}
                </span>
              </div>
              <h1 className="text-sm font-black text-slate-850 tracking-tight leading-none">
                {t('app.title')} <span className="text-orange-500">{t('app.subtitle')}</span>
              </h1>
            </div>
          </div>

          {/* User Profile & Actions */}
          <div className="flex items-center gap-1.5">
            {currentUser ? (
              <div className="flex items-center gap-1.5 bg-slate-50 p-0.5 pr-2 rounded-xl border border-slate-200 shadow-xs">
                <button
                  id="btn-header-profile-points"
                  onClick={onOpenPoints}
                  className="flex items-center gap-1.5 hover:bg-slate-100 p-0.5 rounded-lg transition-all text-left cursor-pointer"
                  title={language === 'th' ? 'คลิกดูสะสมแต้ม/คูปองส่วนลด' : 'Click to view loyalty points/vouchers'}
                >
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.name}
                    className="w-6 h-6 rounded-lg object-cover border border-slate-200"
                    referrerPolicy="no-referrer"
                  />
                  <div className="text-left leading-tight flex flex-col justify-center">
                    <p className="text-[8.5px] text-orange-600 font-black leading-none">฿{currentUser.balance.toFixed(2)}</p>
                    <p className="text-[7.5px] text-amber-600 font-extrabold flex items-center gap-0.5 leading-none mt-0.5 animate-pulse">
                      <span>🌟</span>
                      <span>{currentUser.points || 0} pts</span>
                    </p>
                  </div>
                </button>
                <button
                  id="btn-header-logout"
                  onClick={onLogout}
                  className="ml-1 px-1 py-0.5 bg-slate-200/50 hover:bg-red-500 hover:text-white rounded text-[8px] font-bold text-slate-500 transition-colors"
                  title={t('login.logout')}
                >
                  {language === 'th' ? 'ออก' : language === 'zh' ? '退出' : 'Out'}
                </button>
              </div>
            ) : (
              <button
                id="btn-header-login"
                onClick={onOpenLogin}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-[10px] font-bold rounded-lg shadow-sm transition-all"
              >
                <span>🔑</span>
                <span>{language === 'th' ? 'เข้าสู่ระบบ' : language === 'zh' ? '登录' : 'Sign In'}</span>
              </button>
            )}

            {/* Shopping cart/bag trigger (Full Sandbox only) */}
            {!competitionDemoMode && (
              <button
                id="btn-header-cart-toggle"
                onClick={onOpenCart}
                className={`relative p-1.5 rounded-lg transition-all border flex items-center justify-center cursor-pointer ${
                  cartCount > 0
                    ? 'bg-orange-500 hover:bg-orange-600 text-white border-orange-500 shadow-md scale-105 shadow-orange-500/20'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
                title={language === 'th' ? 'ดูตะกร้าสินค้า' : 'View Cart'}
              >
                <ShoppingBag className={`w-4 h-4 ${cartCount > 0 ? 'text-white animate-pulse' : 'text-orange-500'}`} />
                {cartCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-4.5 h-4.5 bg-red-500 text-white border-2 border-white rounded-full text-[8.5px] font-black flex items-center justify-center animate-bounce shadow-sm">
                    {cartCount}
                  </span>
                )}
              </button>
            )}

            {/* Notification center trigger */}
            <button
              id="btn-notifications-toggle"
              onClick={onOpenNotifications}
              className="relative p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors border border-slate-200 text-slate-700 cursor-pointer"
            >
              <Bell className="w-4 h-4 text-orange-500" />
              {notificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white rounded-full text-[8px] font-black flex items-center justify-center animate-bounce">
                  {notificationsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Row 2: Double Switchers for Language and View modes side-by-side */}
        <div className="grid grid-cols-2 gap-2">
          {/* Language selection block */}
          <div className="flex bg-slate-100 p-0.5 rounded-lg items-center gap-0.5 border border-slate-200/60 shadow-inner">
            {(['th', 'en', 'zh'] as Language[]).map((lang) => (
              <button
                key={lang}
                id={`btn-lang-${lang}`}
                onClick={() => onLanguageChange(lang)}
                className={`flex-1 py-1 flex items-center justify-center text-[9px] font-extrabold rounded-md transition-all ${
                  language === lang
                    ? 'bg-orange-500 text-white shadow font-black scale-[1.02]'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                {lang === 'th' ? 'TH 🇹🇭' : lang === 'en' ? 'EN 🇺🇸' : 'ZH 🇨🇳'}
              </button>
            ))}
          </div>

          {/* Student/Chef role selection block */}
          <div className="flex bg-slate-100 p-0.5 rounded-lg items-center gap-0.5 border border-slate-200/60 shadow-inner">
            <button
              id="btn-view-student"
              onClick={() => onChangeView('student')}
              className={`flex-1 py-1 rounded-md text-[9px] font-extrabold transition-all whitespace-nowrap ${
                currentView === 'student'
                  ? 'bg-orange-500 text-white shadow font-black scale-[1.02]'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              🎓 {t('view.student_short')}
            </button>
            <button
              id="btn-view-chef"
              onClick={() => onChangeView('chef')}
              className={`flex-1 py-1 rounded-md text-[9px] font-extrabold transition-all whitespace-nowrap ${
                currentView === 'chef'
                  ? 'bg-orange-500 text-white shadow font-black scale-[1.02]'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              🏪 {t('view.chef_short')}
            </button>
          </div>
        </div>

        {/* Competition Demo Mode Status Strip */}
        {onToggleCompetitionDemoMode && (
          <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-[10px]">
            <div className="flex items-center gap-1.5 text-slate-600 font-semibold min-w-0 truncate">
              <span className="font-black text-orange-600 shrink-0">
                {competitionDemoMode ? 'V6 DEMO MODE' : 'FULL SANDBOX'}
              </span>
              <span className="text-slate-300">·</span>
              <span className="truncate">
                {competitionDemoMode
                  ? 'Reservation-first Core (Synthetic Demo)'
                  : 'Full Prototype Mode (Gacha / Promos / Wallet)'}
              </span>
            </div>
            <button
              id="btn-toggle-competition-mode"
              type="button"
              onClick={onToggleCompetitionDemoMode}
              className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-orange-50 hover:text-orange-600 shrink-0 cursor-pointer"
            >
              {competitionDemoMode ? 'เปิดโหมดเต็ม' : 'กลับสู่ Demo V6'}
            </button>
          </div>
        )}

        {currentView === 'student' && (
          <div className="space-y-2.5 pt-1">
            {/* Search Input Box */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                id="search-menu-input"
                type="text"
                placeholder={t('search.placeholder')}
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 text-slate-800 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs placeholder:text-slate-400 transition-all border border-slate-200 shadow-sm"
              />
            </div>

            {/* Stalls filter horizontal bar */}
            <div className="space-y-1">
              <p className="text-[9px] font-bold uppercase tracking-wider text-orange-600 flex items-center gap-1">
                <Sparkles className="w-3 h-3 animate-pulse" /> {t('stalls.recommended')}
              </p>
              <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
                <button
                  id="btn-stall-all"
                  onClick={() => onSelectStall(null)}
                  className={`px-3 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap transition-all border shrink-0 ${
                    selectedStallId === null
                      ? 'bg-orange-500 text-white shadow border-orange-500'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  🏫 {t('stalls.all')}
                </button>
                {sortedStalls.map((stall) => (
                  <button
                    key={stall.id}
                    id={`btn-stall-${stall.id}`}
                    onClick={() => onSelectStall(stall.id)}
                    className={`px-3 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap flex items-center gap-1 transition-all border shrink-0 ${
                      selectedStallId === stall.id
                        ? 'bg-orange-500 text-white shadow border-orange-500 font-bold'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    <span>{translateData(stall.name)}</span>
                    <span className="bg-orange-100 text-orange-700 text-[8px] px-1 py-0.2 rounded-full font-black">
                      ★ {stall.rating}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Categories filter horizontal bar (Full Sandbox only) */}
            {!competitionDemoMode && (
              <div className="flex items-center gap-1 pt-1.5 border-t border-slate-100 overflow-x-auto pb-1 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
                <span className="text-[10px] text-slate-400 font-bold whitespace-nowrap mr-1.5 flex items-center gap-0.5 shrink-0">
                  <Utensils className="w-3 h-3 text-orange-500" /> {t('category.label')}
                </span>
                {sortedCategories.map((category) => (
                  <button
                    key={category}
                    id={`btn-category-${category}`}
                    onClick={() => onSelectCategory(category)}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-semibold transition-all whitespace-nowrap border shrink-0 ${
                      selectedCategory === category
                        ? 'bg-orange-500 text-white shadow border-orange-500'
                        : 'text-slate-600 hover:text-orange-600 hover:bg-orange-50 border-slate-200'
                    }`}
                  >
                    {category === 'ทั้งหมด' ? t('category.all') : translateData(category)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {currentView === 'chef' && (
          <div className="mt-1 bg-orange-50/50 border border-orange-100 p-2.5 rounded-xl flex items-start gap-2 animate-in fade-in">
            <span className="text-sm shrink-0">👨‍🍳</span>
            <div className="text-[10px] text-slate-600 space-y-0.5">
              <p className="font-extrabold text-orange-600 leading-tight">{t('chef.dashboard')}</p>
              <p className="leading-snug">
                {language === 'th' ? 'แผงจำลองการตัดเงินผ่าน QR Code และส่งคลื่นเสียงอัจฉริยะเมื่ออาหารเสร็จสิ้น!' :
                 language === 'en' ? 'Simulate live order status updates, PromptPay claims and sound alerts.' :
                 '实时订单出餐状态联动测试，支持声音提示。'}
              </p>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
