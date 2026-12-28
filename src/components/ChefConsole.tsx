import React, { useEffect, useRef, useState } from 'react';
import { ChefHat, Check, Clock, TrendingUp, RefreshCw, Volume2, Plus, Users, Utensils, Award, Sliders, ToggleLeft, ToggleRight, Minus, Megaphone, Trash2, Tag, Gift, Bell, Sparkles, Loader2 } from 'lucide-react';
import { Order, OrderStatus, MenuItem, Promotion } from '../types';
import { useTranslation, Language } from '../utils/lang';
import TranslatedNoteBadge from './TranslatedNoteBadge';
import { generateAiPromoCopy } from '../utils/aiClient';
import {
  createClientRequestId,
  formatAiRecoveryErrorMessage,
  isAbortError,
} from '../utils/aiRequestHelper';

interface ChefConsoleProps {
  orders: Order[];
  menuItems: MenuItem[];
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  onSimulateIncomingOrder: (randomItem: MenuItem) => void;
  onUpdateStock: (menuItemId: string, newStock: number) => void;
  onToggleAvailability: (menuItemId: string, available: boolean) => void;
  onSaveNoteTranslation?: (
    orderId: string,
    cartItemId: string,
    translatedNote: string,
    noteLanguage: string,
    noteAllergenAlert: string
  ) => void;
  language: Language;
  activePromotions?: Promotion[];
  onBroadcastPromotion?: (promo: Promotion) => void;
  onDeletePromotion?: (id: string) => void;
}

export default function ChefConsole({
  orders,
  menuItems,
  onUpdateStatus,
  onSimulateIncomingOrder,
  onUpdateStock,
  onToggleAvailability,
  onSaveNoteTranslation,
  language,
  activePromotions = [],
  onBroadcastPromotion,
  onDeletePromotion
}: ChefConsoleProps) {
  const { t, translateData } = useTranslation(language);
  const [selectedStallFilter, setSelectedStallFilter] = useState<string>('ทั้งหมด');
  const [showProfitDetails, setShowProfitDetails] = useState<boolean>(false);
  const [showStockManager, setShowStockManager] = useState<boolean>(true);

  // Campaign Form State Variables
  const [showCampaignHub, setShowCampaignHub] = useState<boolean>(false);
  const [promoTitle, setPromoTitle] = useState<string>('');
  const [promoDescription, setPromoDescription] = useState<string>('');
  const [promoType, setPromoType] = useState<'discount' | 'coupon' | 'limited_offer'>('discount');
  const [selectedMenuItemId, setSelectedMenuItemId] = useState<string>('');
  const [discountValue, setDiscountValue] = useState<number>(10);
  const [promoPriceInput, setPromoPriceInput] = useState<number>(35);
  const [promoDuration, setPromoDuration] = useState<number>(30); // in minutes
  const [isGeneratingPromo, setIsGeneratingPromo] = useState<boolean>(false);
  const [promoAiError, setPromoAiError] = useState<string | null>(null);

  const promoAbortRef = useRef<AbortController | null>(null);
  const promoSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      promoAbortRef.current?.abort();
    };
  }, []);

  const handleAiGeneratePromo = async () => {
    const linkedItem = menuItems.find(item => item.id === selectedMenuItemId);
    promoAbortRef.current?.abort();
    const controller = new AbortController();
    promoAbortRef.current = controller;
    const reqSeq = ++promoSeqRef.current;

    setIsGeneratingPromo(true);
    setPromoAiError(null);
    try {
      const result = await generateAiPromoCopy(
        {
          itemName: linkedItem?.name,
          stallName: linkedItem?.stallName || (selectedStallFilter !== 'ทั้งหมด' ? selectedStallFilter : 'โรงอาหาร ม.วงษ์ชวลิตกุล'),
          originalPrice: linkedItem?.price,
          promoPrice: promoPriceInput,
          promoType,
          discountValue,
          language,
        },
        { signal: controller.signal, clientRequestId: createClientRequestId('promo') }
      );
      if (reqSeq !== promoSeqRef.current) return;
      if (result.title) setPromoTitle(result.title);
      if (result.description) setPromoDescription(result.description);
    } catch (err) {
      if (reqSeq !== promoSeqRef.current || isAbortError(err)) return;
      setPromoAiError(formatAiRecoveryErrorMessage(err, 'ไม่สามารถสร้างข้อความด้วย AI ได้'));
    } finally {
      if (promoAbortRef.current === controller) {
        promoAbortRef.current = null;
      }
      if (reqSeq === promoSeqRef.current) {
        setIsGeneratingPromo(false);
      }
    }
  };

  const handleLaunchPromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onBroadcastPromotion) return;

    const linkedItem = menuItems.find(item => item.id === selectedMenuItemId);
    if ((promoType === 'discount' || promoType === 'limited_offer') && !linkedItem) {
      alert(language === 'th' ? 'กรุณาเลือกเมนูอาหารที่ต้องการจัดโปรโมชั่น' : 'Please select a menu item for promotion.');
      return;
    }

    if (!promoTitle.trim()) {
      alert(language === 'th' ? 'กรุณากรอกชื่อหัวข้อโปรโมชั่น' : 'Please enter promotion title.');
      return;
    }

    const defaultImages: Record<string, string> = {
      discount: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=500',
      coupon: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&q=80&w=500',
      limited_offer: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&q=80&w=500'
    };

    const newPromo: Promotion = {
      id: `promo_${Date.now()}`,
      title: promoTitle.trim(),
      description: promoDescription.trim() || (linkedItem ? linkedItem.description : ''),
      stallName: linkedItem ? linkedItem.stallName : (selectedStallFilter !== 'ทั้งหมด' ? selectedStallFilter : 'โรงอาหาร ม.วงษ์ชวลิตกุล'),
      type: promoType,
      value: discountValue,
      originalPrice: linkedItem ? linkedItem.price : undefined,
      promoPrice: (promoType === 'discount' || promoType === 'limited_offer') && linkedItem ? promoPriceInput : undefined,
      menuItemId: linkedItem ? linkedItem.id : undefined,
      imageUrl: linkedItem ? linkedItem.image : defaultImages[promoType],
      tag: promoType === 'limited_offer' ? '⚡ นาทีทอง ⚡' : promoType === 'coupon' ? `คูปอง ฿${discountValue}` : `ลด ฿${discountValue}`,
      claimedBy: [],
      expiryTime: promoType === 'limited_offer' 
        ? new Date(Date.now() + promoDuration * 60 * 1000).toISOString() 
        : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours default
      code: promoType === 'coupon' ? `VU${Math.floor(100 + Math.random() * 900)}` : undefined
    };

    onBroadcastPromotion(newPromo);

    // Reset Form
    setPromoTitle('');
    setPromoDescription('');
    setSelectedMenuItemId('');
    
    // Auto collapse form after successful launch
    alert(language === 'th' ? '📢 ส่งบรอดแคสต์โปรโมชั่นและแจ้งเตือนพุชสำเร็จ!' : '📢 Promotion broadcasted and push notification sent!');
  };

  const uniqueStalls = ['ทั้งหมด', ...Array.from(new Set(menuItems.map((item) => item.stallName)))];

  // Filter orders
  const activeOrders = orders.filter((order) => {
    const matchesStall = selectedStallFilter === 'ทั้งหมด' || order.stallName === selectedStallFilter;
    const isActive = order.paymentStatus === 'paid' && order.status !== 'completed' && order.status !== 'cancelled';
    return matchesStall && isActive;
  });

  const completedOrdersCount = orders.filter((o) => o.status === 'completed').length;
  
  // Calculate revenue of completed/paid orders
  const totalRevenue = orders
    .filter((o) => o.status === 'completed' || o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + o.totalAmount, 0);

  // Profit Margins (60% profit, 40% ingredient cost)
  const estMarginPercent = 60; 
  const estProfit = (totalRevenue * estMarginPercent) / 100;
  const estCost = totalRevenue - estProfit;

  // At-A-Glance Quick Prep Summarizer (Huge Numbers!)
  const preparationSummary = activeOrders.reduce((acc, order) => {
    order.items.forEach((item) => {
      const name = item.menuItem.name;
      acc[name] = (acc[name] || 0) + item.quantity;
    });
    return acc;
  }, {} as Record<string, number>);

  const triggerRandomOrder = () => {
    // Pick a random menu item of currently selected stall, or any if 'ทั้งหมด'
    const candidates = selectedStallFilter === 'ทั้งหมด' 
      ? menuItems 
      : menuItems.filter(item => item.stallName === selectedStallFilter);
    
    if (candidates.length === 0) return;
    const randomIndex = Math.floor(Math.random() * candidates.length);
    onSimulateIncomingOrder(candidates[randomIndex]);
  };

  const getStatusLabelTranslated = (status: OrderStatus) => {
    switch (status) {
      case 'pending': 
        return language === 'th' ? 'ออเดอร์เข้าใหม่' : 
               language === 'zh' ? '新进订单' : 
               'New Order';
      case 'cooking': 
        return language === 'th' ? 'กำลังปรุงอาหาร...' : 
               language === 'zh' ? '正在制作...' : 
               'Cooking...';
      case 'ready': 
        return language === 'th' ? 'พร้อมเสิร์ฟ!' : 
               language === 'zh' ? '已烹熟等取!' : 
               'Ready!';
      case 'completed': 
        return language === 'th' ? 'เสร็จสิ้นเสิร์ฟแล้ว' : 
               language === 'zh' ? '交付完成' : 
               'Completed';
      default: return status;
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen text-slate-800 p-4 sm:p-6 pb-20">
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* Statistics Bar - Re-architected for gorgeous mobile-first density and legibility */}
        <div className="space-y-3">
          {/* Main Revenue Banner (Full width) */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-950 text-white p-5 rounded-2xl flex flex-col justify-between shadow-lg relative overflow-hidden group border border-slate-800">
            <div className="absolute top-0 right-0 w-24 h-24 bg-orange-500 opacity-15 rounded-full blur-xl"></div>
            <div className="flex items-center justify-between relative z-10">
              <div>
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-black">
                  {language === 'th' ? '💰 รายได้รวมจำลอง & กำไรสุทธิ' : 'Simulated Revenue & Profit'}
                </p>
                <h4 className="text-3xl font-black text-amber-400 mt-1">฿{totalRevenue.toLocaleString()}</h4>
              </div>
              <button 
                id="btn-chef-toggle-profit"
                onClick={() => setShowProfitDetails(!showProfitDetails)}
                className="text-[10px] font-black uppercase tracking-wider bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-xl border border-white/10 text-slate-200 cursor-pointer transition-all active:scale-95 shrink-0"
              >
                {showProfitDetails ? '▲ ปิดแผง' : '▼ วิเคราะห์กำไร'}
              </button>
            </div>

            {/* Togglable Net Profit Margin Analysis */}
            {showProfitDetails && (
              <div className="mt-4 pt-3.5 border-t border-white/10 space-y-2.5 text-xs text-slate-300 animate-in slide-in-from-top-2 duration-150 relative z-10">
                <div className="flex justify-between">
                  <span>💵 {language === 'th' ? 'ยอดขายทั้งหมด:' : 'Gross Sales:'}</span>
                  <span className="font-extrabold text-white">฿{totalRevenue}</span>
                </div>
                <div className="flex justify-between">
                  <span>🌾 {language === 'th' ? 'ต้นทุนวัตถุดิบเฉลี่ย (40%):' : 'Ingredient Cost (40%):'}</span>
                  <span className="text-red-400 font-bold">-฿{estCost}</span>
                </div>
                <div className="flex justify-between border-t border-dashed border-white/5 pt-2 text-amber-300 font-black text-[13px]">
                  <span>📈 {language === 'th' ? `กำไรสุทธิ (${estMarginPercent}%):` : `Net Profit Margin (${estMarginPercent}%):`}</span>
                  <span className="text-emerald-400">฿{estProfit}</span>
                </div>
              </div>
            )}
          </div>

          {/* Sub Stats Row (2 columns) */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white border border-slate-100 shadow-xs p-4 rounded-2xl flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center text-xl font-bold shrink-0">
                👨‍🍳
              </div>
              <div className="min-w-0">
                <p className="text-[9px] text-slate-400 uppercase tracking-widest font-black truncate">
                  {language === 'th' ? 'ปรุงอยู่' : 'Active Queue'}
                </p>
                <h4 className="text-base font-black text-orange-600 truncate mt-0.5">
                  {activeOrders.length} {language === 'th' ? 'ออเดอร์' : 'orders'}
                </h4>
              </div>
            </div>

            <div className="bg-white border border-slate-100 shadow-xs p-4 rounded-2xl flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl font-bold shrink-0">
                ✅
              </div>
              <div className="min-w-0">
                <p className="text-[9px] text-slate-400 uppercase tracking-widest font-black truncate">
                  {language === 'th' ? 'ส่งมอบแล้ว' : 'Served'}
                </p>
                <h4 className="text-base font-black text-emerald-600 truncate mt-0.5">
                  {completedOrdersCount} {language === 'th' ? 'จาน' : 'dishes'}
                </h4>
              </div>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-orange-100 shadow-sm">
          <div className="space-y-1">
            <h3 className="font-black text-base flex items-center gap-2">
              <ChefHat className="w-6 h-6 text-orange-500" />
              <span>
                {language === 'th' ? 'แผงควบคุมหลักสำหรับร้านค้า ม.วงษ์ฯ' : language === 'zh' ? '翁查瓦里库大学食堂店家后厨控制台' : 'Chef Console, Vongchavalitkul University'}
              </span>
            </h3>
            <p className="text-xs text-slate-500">
              {language === 'th' ? 'แผงครัวควบคุมด่วนสำหรับจัดการสต็อก และตอบรับออเดอร์อย่างเรียบง่าย' : language === 'zh' ? '极简大字号设计：用于高效调整食材库存、快速烹饪出单。' : 'High contrast layout designed for busy chefs to manage stocks & respond quickly.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              id="btn-chef-simulate-order"
              onClick={triggerRandomOrder}
              className="px-4 py-2.5 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white rounded-2xl text-xs font-bold flex items-center gap-1.5 transition-all shadow active:scale-95 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>
                {language === 'th' ? 'รับออเดอร์จำลองจากนศ.' : language === 'zh' ? '接收学生模拟单' : 'Simulate Student Order'}
              </span>
            </button>
          </div>
        </div>

        {/* Stall Filter Selectors */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-none">
          <span className="text-xs text-slate-400 shrink-0 flex items-center gap-1 font-bold uppercase">
            <Utensils className="w-3.5 h-3.5 text-orange-500" /> {language === 'th' ? 'เลือกดูแผงร้าน:' : language === 'zh' ? '选择档口:' : 'Select Stall:'}
          </span>
          {uniqueStalls.map((stallName) => (
            <button
              key={stallName}
              id={`btn-chef-stall-${stallName.replace(/\s+/g, '')}`}
              onClick={() => setSelectedStallFilter(stallName)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-black whitespace-nowrap transition-all ${
                selectedStallFilter === stallName
                  ? 'bg-orange-500 text-white shadow-md border border-orange-400'
                  : 'bg-white text-slate-600 hover:text-orange-600 hover:bg-orange-50 border border-slate-200'
              }`}
            >
              {stallName === 'ทั้งหมด' 
                ? (language === 'th' ? 'ทั้งหมด' : language === 'zh' ? '全部' : 'All') 
                : translateData(stallName)}
            </button>
          ))}
        </div>

        {/* Live At-A-Glance Preparation summary block */}
        {activeOrders.length > 0 && (
          <div className="bg-orange-500 text-white p-5 rounded-3xl shadow-md border border-orange-400 space-y-3.5">
            <div className="flex justify-between items-center">
              <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-300 animate-spin" style={{ animationDuration: '8s' }} />
                <span>
                  {language === 'th' ? '📊 รายการอาหารที่กำลังค้างเตรียมปรุงด่วน (สรุปย่อตัวเลขใหญ่)' :
                   language === 'zh' ? '📊 后厨待做菜品实时大字统计 (极速核对)' :
                   'At-A-Glance Prep Sums'}
                </span>
              </h3>
              <span className="bg-black/20 text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider">
                {language === 'th' ? 'รวมในคิว' : 'In Queue'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {Object.entries(preparationSummary).map(([itemName, count]) => (
                <div key={itemName} className="bg-white/10 rounded-2xl p-3 border border-white/10 flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 font-black text-lg flex items-center justify-center shrink-0">
                    {count}
                  </div>
                  <span className="text-xs font-black line-clamp-2 text-orange-50">
                    {translateData(itemName)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Campaign & Promotion Broadcast Hub */}
        <div className="bg-white border border-slate-100 shadow-sm rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-50 pb-3">
            <h3 className="font-black text-sm sm:text-base flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-orange-500 animate-bounce" />
              <span>
                {language === 'th' ? '📢 จัดการแคมเปญ & แจ้งเตือนโปรเด็ด (Specials & Broadcast Hub)' :
                 language === 'zh' ? '📢 专属特惠营销 & 消息推送控制台' :
                 'Campaign Broadcast & Push Hub'}
              </span>
            </h3>
            <button
              id="btn-toggle-campaign-hub"
              onClick={() => setShowCampaignHub(!showCampaignHub)}
              className="text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-100 px-3 py-1.5 rounded-xl cursor-pointer transition-all"
            >
              {showCampaignHub ? (language === 'th' ? '▲ ซ่อนศูนย์โปรฯ' : '▲ Hide') : (language === 'th' ? '▼ บรอดแคสต์โปรโมชั่น' : '▼ Expand')}
            </button>
          </div>

          {showCampaignHub && (
            <div className="space-y-5 animate-in fade-in duration-200">
              {/* Form to Create New Promotion */}
              <form onSubmit={handleLaunchPromo} className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="text-xs font-extrabold text-orange-600 flex items-center gap-1">
                    <Plus className="w-4 h-4" />
                    <span>{language === 'th' ? 'สร้างแคมเปญโปรด่วนประจำวัน' : 'Create Daily Special / Discount Promo'}</span>
                  </h4>
                  <button
                    id="btn-chef-ai-promo-copy"
                    type="button"
                    disabled={isGeneratingPromo}
                    onClick={() => void handleAiGeneratePromo()}
                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-amber-400 rounded-xl text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                  >
                    {isGeneratingPromo ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>{isGeneratingPromo ? 'กำลังคิด...' : 'ให้ AI ช่วยคิดข้อความ'}</span>
                  </button>
                </div>

                {promoAiError && (
                  <div className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5">
                    {promoAiError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Select Promotion Type */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{language === 'th' ? 'ประเภทโปรโมชั่น' : 'Type'}</label>
                    <div className="grid grid-cols-3 gap-1 bg-white p-0.5 rounded-xl border border-slate-200">
                      {(['discount', 'coupon', 'limited_offer'] as const).map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setPromoType(type)}
                          className={`py-1 text-[9px] font-extrabold rounded-lg transition-all ${
                            promoType === type
                              ? 'bg-orange-500 text-white shadow-sm'
                              : 'text-slate-600 hover:text-slate-800'
                          }`}
                        >
                          {type === 'discount' ? (language === 'th' ? 'ลดราคา' : 'Discount') :
                           type === 'coupon' ? (language === 'th' ? 'คูปอง' : 'Coupon') :
                           (language === 'th' ? 'นาทีทอง' : 'Flash Sale')}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Select MenuItem */}
                  {(promoType === 'discount' || promoType === 'limited_offer') && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{language === 'th' ? 'เลือกเมนูที่ร่วมรายการ' : 'Select Food Item'}</label>
                      <select
                        id="select-promo-item"
                        value={selectedMenuItemId}
                        onChange={(e) => {
                          setSelectedMenuItemId(e.target.value);
                          const item = menuItems.find(it => it.id === e.target.value);
                          if (item) {
                            setPromoTitle(language === 'th' ? `${item.name} ลดแหลกท้าชิม! 💥` : `${item.name} Promo Deal! 💥`);
                            setPromoDescription(language === 'th' ? `จัดโปรพิเศษลดจุใจ ทานคุ้มอร่อยเร็วจาก ${item.stallName}!` : `Get exclusive special price for ${item.name} at ${item.stallName}!`);
                            setPromoPriceInput(Math.max(10, item.price - 10));
                          }
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500 cursor-pointer"
                      >
                        <option value="">-- {language === 'th' ? 'เลือกเมนูอาหาร' : 'Choose food item'} --</option>
                        {menuItems
                          .filter(item => selectedStallFilter === 'ทั้งหมด' || item.stallName === selectedStallFilter)
                          .map(item => (
                            <option key={item.id} value={item.id}>
                              {translateData(item.name)} (฿{item.price})
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  {/* Coupon Value */}
                  {promoType === 'coupon' && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{language === 'th' ? 'มูลค่าคูปองส่วนลด (บาท)' : 'Coupon Value (฿)'}</label>
                      <input
                        id="input-promo-coupon-value"
                        type="number"
                        min="5"
                        max="100"
                        value={discountValue}
                        onChange={(e) => setDiscountValue(Number(e.target.value))}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500"
                        placeholder="15"
                      />
                    </div>
                  )}
                </div>

                {/* Form fields: Title, description, prices, times */}
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{language === 'th' ? 'หัวข้อโปรโมชั่น' : 'Promotion Title'}</label>
                      <input
                        id="input-promo-title"
                        type="text"
                        required
                        value={promoTitle}
                        onChange={(e) => setPromoTitle(e.target.value)}
                        placeholder={language === 'th' ? 'ข้าวมันไก่ผสมสูตรด่วนลด฿10!' : 'Special combo discount deal!'}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{language === 'th' ? 'คำอธิบายสั้นๆ' : 'Short Description'}</label>
                      <input
                        id="input-promo-desc"
                        type="text"
                        value={promoDescription}
                        onChange={(e) => setPromoDescription(e.target.value)}
                        placeholder={language === 'th' ? 'สั่งผ่านระบบ VU Pay รับโปรด่วนพร้อมเสียงพุช!' : 'Order via app to claim.'}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Promo Price */}
                    {(promoType === 'discount' || promoType === 'limited_offer') && (
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          {language === 'th' ? 'ราคาโปรโมชั่นพิเศษ (บาท)' : 'Promotional Price (฿)'}
                        </label>
                        <input
                          id="input-promo-price"
                          type="number"
                          required
                          value={promoPriceInput}
                          onChange={(e) => setPromoPriceInput(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500"
                        />
                      </div>
                    )}

                    {/* Duration in Minutes for Flash Sale */}
                    {promoType === 'limited_offer' && (
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{language === 'th' ? 'ระยะเวลานาทีทอง (นาที)' : 'Flash Sale Duration (mins)'}</label>
                        <select
                          id="select-promo-duration"
                          value={promoDuration}
                          onChange={(e) => setPromoDuration(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500 cursor-pointer"
                        >
                          <option value="5">5 {language === 'th' ? 'นาที' : 'mins'}</option>
                          <option value="15">15 {language === 'th' ? 'นาที' : 'mins'}</option>
                          <option value="30">30 {language === 'th' ? 'นาที' : 'mins'}</option>
                          <option value="60">60 {language === 'th' ? 'นาที' : 'mins'}</option>
                          <option value="120">120 {language === 'th' ? 'นาที' : 'mins'}</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  id="btn-promo-submit-broadcast"
                  type="submit"
                  className="w-full py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-extrabold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-98 cursor-pointer"
                >
                  <Megaphone className="w-4 h-4 text-white" />
                  <span>
                    {language === 'th' ? '📢 ส่งบรอดแคสต์ + ยิงแจ้งเตือนพุช (Push Alert!)' :
                     language === 'zh' ? '📢 立即发起特惠 & 推送全员通知' :
                     '📢 Launch Campaign & Push Alert!'}
                  </span>
                </button>
              </form>

              {/* Active Campaigns Management List */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h4 className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-orange-500" />
                  <span>{language === 'th' ? 'แคมเปญโปรโมชั่นที่กำลังเปิดอยู่' : 'Currently Active Campaigns'}</span>
                </h4>

                <div className="space-y-2">
                  {activePromotions.length === 0 ? (
                    <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl text-center text-slate-400 text-[11px] font-bold">
                      {language === 'th' ? 'ยังไม่มีโปรโมชั่นค้างบรอดแคสต์ในขณะนี้' : 'No active campaigns listed for this session'}
                    </div>
                  ) : (
                    activePromotions.map((promo) => (
                      <div key={promo.id} className="p-3 bg-white border border-slate-150 rounded-xl flex items-center justify-between gap-3 shadow-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-base shrink-0">
                            {promo.type === 'coupon' ? '🎟️' : promo.type === 'limited_offer' ? '⚡' : '🏷️'}
                          </span>
                          <div className="min-w-0">
                            <h5 className="font-extrabold text-[11px] text-slate-800 truncate">{promo.title}</h5>
                            <p className="text-[9px] text-slate-400 font-bold truncate">
                              {translateData(promo.stallName)} • {promo.type.toUpperCase()}
                            </p>
                          </div>
                        </div>

                        {onDeletePromotion && (
                          <button
                            id={`btn-chef-delete-promo-${promo.id}`}
                            onClick={() => onDeletePromotion(promo.id)}
                            className="p-1.5 text-slate-300 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors cursor-pointer animate-in fade-in"
                            title={language === 'th' ? 'ยุติโปรโมชั่น' : 'End Promotion'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>
          )}
        </div>

        {/* Live Stock Level and Availability Controller */}
        <div className="bg-white border border-slate-100 shadow-sm rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-50 pb-3">
            <h3 className="font-black text-sm sm:text-base flex items-center gap-2">
              <Sliders className="w-5 h-5 text-orange-500" />
              <span>
                {language === 'th' ? '📦 จัดการวัตถุดิบ & สต็อกสินค้าของร้านค้า (Real-time Stock Manager)' :
                 language === 'zh' ? '📦 食材库存 & 是否架上实时编辑器' :
                 'Live Stock & Availability Editor'}
              </span>
            </h3>
            <button
              id="btn-toggle-stock-manager"
              onClick={() => setShowStockManager(!showStockManager)}
              className="text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-100 px-3 py-1.5 rounded-xl cursor-pointer transition-all"
            >
              {showStockManager ? (language === 'th' ? '▲ ซ่อนแผงสต็อก' : '▲ Hide') : (language === 'th' ? '▼ เปิดแผงสต็อก' : '▼ Show')}
            </button>
          </div>

          {showStockManager && (
            <div className="flex flex-col gap-3">
              {menuItems
                .filter(item => selectedStallFilter === 'ทั้งหมด' || item.stallName === selectedStallFilter)
                .map((item) => {
                  const currentStock = item.stock ?? 10;
                  const maxStock = item.maxStock ?? 20;
                  const isLow = currentStock <= 3;
                  const isZero = currentStock <= 0;

                  return (
                    <div 
                      key={item.id}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3.5 transition-colors ${
                        !item.available || isZero
                          ? 'bg-slate-50 border-slate-200 opacity-80' 
                          : isLow 
                            ? 'bg-red-50/50 border-red-100' 
                            : 'bg-white border-slate-100 hover:border-slate-200 shadow-xs'
                      }`}
                    >
                      {/* Left: Food Info */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-100 border border-slate-100">
                          <img src={item.image} alt="" className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <h4 className="font-extrabold text-[13px] text-slate-800 truncate leading-snug">
                            {translateData(item.name)}
                          </h4>
                          <p className="text-[10px] text-slate-400 truncate font-semibold">
                            {translateData(item.stallName)}
                          </p>
                          <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                            <span className="text-xs font-black text-orange-500">฿{item.price}</span>
                            <span className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-md ${
                              !item.available || isZero
                                ? 'bg-slate-200 text-slate-500'
                                : isLow
                                  ? 'bg-red-500 text-white animate-pulse font-black'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-100/60'
                            }`}>
                              {!item.available || isZero
                                ? (language === 'th' ? 'หมด' : 'SOLD OUT')
                                : (language === 'th' ? `เหลือ ${currentStock} จาน` : `In Stock: ${currentStock}`)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        {/* Adjuster buttons */}
                        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200/50">
                          <button
                            id={`btn-stock-dec-${item.id}`}
                            disabled={currentStock <= 0}
                            onClick={() => onUpdateStock(item.id, currentStock - 1)}
                            className="w-7 h-7 rounded-md bg-white border border-slate-200/30 hover:bg-slate-50 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer transition-all active:scale-95 text-xs font-black shadow-xs"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-black text-slate-800">
                            {currentStock}
                          </span>
                          <button
                            id={`btn-stock-inc-${item.id}`}
                            disabled={currentStock >= maxStock}
                            onClick={() => onUpdateStock(item.id, currentStock + 1)}
                            className="w-7 h-7 rounded-md bg-white border border-slate-200/30 hover:bg-slate-50 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer transition-all active:scale-95 text-xs font-black shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Availability Toggle button */}
                        <button
                          id={`btn-toggle-availability-${item.id}`}
                          onClick={() => onToggleAvailability(item.id, !item.available)}
                          className={`flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[10px] font-black cursor-pointer transition-all active:scale-95 ${
                            item.available
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-100'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-500 border-slate-200'
                          }`}
                        >
                          {item.available ? (
                            <>
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                              <span>{language === 'th' ? 'เปิดขายอยู่' : 'Active'}</span>
                            </>
                          ) : (
                            <>
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                              <span>{language === 'th' ? 'ปิดหน้าร้าน' : 'Hidden'}</span>
                            </>
                          )}
                        </button>
                      </div>

                    </div>
                  );
                })}
            </div>
          )}
        </div>

        {/* Orders Queue Grid */}
        <div className="space-y-3">
          <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-1.5">
            <span>⏱️</span>
            <span>
              {language === 'th' ? 'คิวที่รอจัดปรุงเตรียมอาหาร' : language === 'zh' ? '当前排队烹熟的配单' : 'Orders Waiting in Queue'}
            </span>
          </h3>

          <div className="flex flex-col gap-4">
            {activeOrders.length === 0 ? (
              <div className="col-span-full bg-white p-12 text-center rounded-3xl border border-dashed border-slate-200 text-slate-500 space-y-3.5 shadow-sm">
                <span className="text-4xl block">📦</span>
                <div>
                  <p className="font-bold text-slate-700 text-sm">
                    {language === 'th' ? 'ไม่มีออเดอร์จองอาหารในร้านขณะนี้' : language === 'zh' ? '目前您的店铺下没有挂起订单' : 'No reservation orders in queue for this stall'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {language === 'th' ? 'เมื่อนักศึกษา "สั่งอาหารและชำระเงินผ่าน QR Code" รายการจะไหลมาโผล่ตรงนี้ทันทีแบบเรียลไทม์!' :
                     language === 'zh' ? '当学生在前端“确认下单并支付 QR Code”后，订单会瞬间同步显示在此处！' :
                     'When students "order and pay via PromptPay QR Code", it will immediately stream here live!'}
                  </p>
                </div>
              </div>
            ) : (
              activeOrders.map((order) => (
                <div
                  key={order.id}
                  id={`chef-order-card-${order.id}`}
                  className="bg-white border-2 border-slate-100 rounded-3xl overflow-hidden flex flex-col justify-between hover:border-orange-100 transition-colors shadow-md"
                >
                  {/* Header card with status color */}
                  <div className={`p-4 flex justify-between items-start text-white ${
                    order.status === 'pending' ? 'bg-orange-500' : 'bg-amber-500'
                  }`}>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider block bg-black/10 px-1.5 py-0.5 rounded-full w-max mb-1">
                        {order.queueNumber}
                      </span>
                      <h4 className="font-extrabold text-sm sm:text-base leading-tight truncate max-w-[150px]">
                        {translateData(order.stallName)}
                      </h4>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-black block">฿{order.totalAmount}</span>
                      <span className="text-[10px] font-medium opacity-90 block mt-0.5">
                        {getStatusLabelTranslated(order.status)}
                      </span>
                    </div>
                  </div>

                  {/* Items & Options details */}
                  <div className="p-4 flex-1 space-y-3">
                    {/* Delivery Info Banner */}
                    <div className={`p-2 rounded-xl text-[11px] font-bold ${
                      order.deliveryType === 'delivery'
                        ? 'bg-orange-50 text-orange-700 border border-orange-100'
                        : 'bg-slate-50 text-slate-500 border border-slate-100'
                    }`}>
                      {order.deliveryType === 'delivery' ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1">
                            <span>🛵</span>
                            <span className="uppercase tracking-wide text-[9px] text-orange-600">{language === 'th' ? 'ระบบ VU หิ้วให้' : language === 'zh' ? '同学帮带/帮跑腿' : 'VU Carry Delivery Service'}</span>
                            <span className="ml-auto text-[9px] bg-orange-500 text-white px-1 rounded font-extrabold">+฿{order.deliveryFee || 15}</span>
                          </div>
                          <p className="text-slate-700 font-medium">
                            <span className="text-slate-400 font-bold">{language === 'th' ? 'พิกัดจัดส่ง: ' : language === 'zh' ? '送达地点: ' : 'Deliver to: '}</span>
                            {order.deliveryLocation || '-'}
                          </p>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-slate-500">
                          <span>🚶</span>
                          <span>{language === 'th' ? 'ไปรับที่ร้านด้วยตัวเอง' : language === 'zh' ? '到店自提' : 'Self Pick-up at Stall'}</span>
                        </div>
                      )}
                    </div>

                    <div className="divide-y divide-slate-100">
                      {order.items.map((item) => (
                        <div key={item.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                          <div className="flex justify-between text-xs sm:text-sm">
                            <span className="font-bold text-slate-800">
                              {translateData(item.menuItem.name)} <span className="text-orange-600 font-black">x {item.quantity}</span>
                            </span>
                          </div>
                          {item.selectedOptions.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {item.selectedOptions.map((opt) => (
                                <span
                                  key={opt.name}
                                  className="bg-slate-100 text-slate-600 text-[9px] px-1.5 py-0.5 rounded font-semibold border border-slate-200"
                                >
                                  {translateData(opt.name)}
                                </span>
                              ))}
                            </div>
                          )}
                          {item.notes && (
                            <TranslatedNoteBadge
                              orderId={order.id}
                              item={item}
                              language={language}
                              onSaveTranslation={onSaveNoteTranslation}
                            />
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Ordering timestamp */}
                    <div className="h-px bg-slate-100" />
                    <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {language === 'th' ? 'สั่งเวลา: ' : language === 'zh' ? '下单时间: ' : 'Order Time: '}
                        {new Date(order.createdAt).toLocaleTimeString(language === 'th' ? 'th-TH' : language === 'zh' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        {language === 'th' ? ' น.' : ''}
                      </span>
                      <span className="bg-orange-50 px-2 py-0.5 rounded text-orange-700 font-semibold">
                        ~{order.items.reduce((s, i) => s + (i.menuItem.prepTime * i.quantity), 0)} {t('menu.prep_time')}
                      </span>
                    </div>
                  </div>

                  {/* Status action trigger - Huge click targets */}
                  <div className="p-4 bg-slate-50 border-t border-slate-100 shrink-0">
                    {order.status === 'pending' && (
                      <button
                        id={`btn-chef-start-${order.id}`}
                        onClick={() => onUpdateStatus(order.id, 'cooking')}
                        className="w-full py-3 bg-orange-500 hover:bg-orange-600 text-white font-black rounded-2xl text-xs flex items-center justify-center gap-1.5 transition-all shadow active:scale-95 cursor-pointer"
                      >
                        <span>
                          {language === 'th' ? '🔥 เริ่มปรุงอาหาร (Cooking)' : language === 'zh' ? '🔥 开始烹饪 (Cooking)' : '🔥 Start Cooking'}
                        </span>
                      </button>
                    )}

                    {order.status === 'cooking' && (
                      <button
                        id={`btn-chef-ready-${order.id}`}
                        onClick={() => onUpdateStatus(order.id, 'ready')}
                        className="w-full py-3 bg-green-500 hover:bg-green-600 text-white font-black rounded-2xl text-xs flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95 ring-2 ring-green-400/50 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4 animate-bounce" />
                        <span>
                          {language === 'th' ? '🔔 ปรุงเสร็จแล้ว (ส่งเสียง+แจ้งเตือน!)' : 
                           language === 'zh' ? '🔔 烹饪完成 (播送语音+推送!)' : 
                           '🔔 Ready (Sound & Alert!)'}
                        </span>
                      </button>
                    )}

                    {order.status === 'ready' && (
                      <button
                        id={`btn-chef-complete-${order.id}`}
                        onClick={() => onUpdateStatus(order.id, 'completed')}
                        className="w-full py-3 bg-slate-200 hover:bg-slate-300 text-slate-700 font-black rounded-2xl text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>
                          {language === 'th' ? 'ส่งมอบอาหารให้ลูกค้าเสร็จสิ้น' : language === 'zh' ? '完成交货并销单' : 'Deliver Order & Finish Queue'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
