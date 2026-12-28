import React, { useState, useEffect } from 'react';
import { Sparkles, Tag, Ticket, Clock, Check, ShoppingCart, Bell, Gift, ArrowRight } from 'lucide-react';
import { Promotion, MenuItem, Coupon, User } from '../types';
import { useTranslation, Language } from '../utils/lang';

interface PromotionsPanelProps {
  promotions: Promotion[];
  menuItems: MenuItem[];
  currentUser: User | null;
  onClaimCoupon: (promo: Promotion) => void;
  onOrderPromoItem: (menuItem: MenuItem, promoPrice: number) => void;
  language: Language;
}

export default function PromotionsPanel({
  promotions,
  menuItems,
  currentUser,
  onClaimCoupon,
  onOrderPromoItem,
  language
}: PromotionsPanelProps) {
  const { t, translateData } = useTranslation(language);
  const [nowTime, setNowTime] = useState<number>(Date.now());

  // Keep countdown timers ticking every second
  useEffect(() => {
    const interval = setInterval(() => {
      setNowTime(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const getRemainingTime = (expiryTimeStr?: string) => {
    if (!expiryTimeStr) return null;
    const expiry = new Date(expiryTimeStr).getTime();
    const diff = expiry - nowTime;
    if (diff <= 0) return 'EXPIRED';

    const secs = Math.floor(diff / 1000) % 60;
    const mins = Math.floor(diff / (1000 * 60)) % 60;
    const hours = Math.floor(diff / (1000 * 60 * 60));

    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m ${secs}s`;
  };

  const isClaimed = (promo: Promotion) => {
    if (!currentUser) return false;
    return (
      currentUser.claimedPromoIds?.includes(promo.id) ||
      promo.claimedBy?.includes(currentUser.email) ||
      false
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-black uppercase tracking-wider text-orange-600 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-orange-500 animate-pulse" />
            {language === 'th' ? 'โปรเด็ดสุดคุ้ม & เมนูพิเศษวันนี้ 🏷️' :
             language === 'zh' ? '今日特惠 & 特色菜品 🏷️' :
             'Hot Deals & Today\'s Specials 🏷️'}
          </h3>
          <p className="text-[10px] text-slate-400 font-semibold">
            {language === 'th' ? 'สแกนรับส่วนลดทันที คูปองใช้ร่วมกับแต้มสะสมได้!' :
             language === 'zh' ? '点击即刻领取特惠，折上折更划算！' :
             'Grab deal coupons and stack them with your loyalty points!'}
          </p>
        </div>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-2.5 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
        {promotions.filter(p => !p.expiryTime || new Date(p.expiryTime).getTime() > nowTime).map((promo) => {
          const linkedItem = menuItems.find(item => item.id === promo.menuItemId);
          const remaining = getRemainingTime(promo.expiryTime);
          const claimed = isClaimed(promo);

          return (
            <div
              key={promo.id}
              className="w-80 bg-white rounded-3xl border border-orange-100 shadow-sm overflow-hidden text-left shrink-0 hover:shadow-md transition-all duration-300 flex flex-col justify-between group"
            >
              {/* Promo Header Image */}
              <div className="h-28 w-full relative bg-slate-50">
                <img
                  src={promo.imageUrl || (linkedItem ? linkedItem.image : 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=500')}
                  alt={promo.title}
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
                
                {/* Floating Tag */}
                <div className="absolute top-2.5 left-2.5 bg-orange-600 text-white font-black text-[9px] px-2 py-0.5 rounded-lg shadow-sm border border-orange-500 flex items-center gap-1 uppercase tracking-wide">
                  <Tag className="w-3 h-3" />
                  <span>{promo.tag || 'PROMO'}</span>
                </div>

                {/* Expiry countdown tag */}
                {remaining && remaining !== 'EXPIRED' && (
                  <div className="absolute top-2.5 right-2.5 bg-red-600 text-white font-extrabold text-[9px] px-2.5 py-0.5 rounded-lg shadow-md flex items-center gap-1 animate-pulse">
                    <Clock className="w-3 h-3" />
                    <span>{remaining}</span>
                  </div>
                )}

                {/* Stall attribution */}
                <div className="absolute bottom-2 left-3 right-3 text-white">
                  <span className="text-[8px] font-bold text-orange-400 uppercase tracking-widest block">
                    {translateData(promo.stallName)}
                  </span>
                  <h4 className="font-extrabold text-[11px] sm:text-xs leading-tight truncate mt-0.5 text-white">
                    {promo.title}
                  </h4>
                </div>
              </div>

              {/* Promo Details */}
              <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                <p className="text-[10px] text-slate-500 leading-relaxed line-clamp-2 font-medium">
                  {promo.description}
                </p>

                {/* Interactive Options based on Promotion Type */}
                <div className="pt-2 border-t border-slate-50 flex items-center justify-between gap-1 mt-1.5">
                  <div className="flex flex-col">
                    {promo.promoPrice ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-black text-orange-600">฿{promo.promoPrice}</span>
                        {promo.originalPrice && (
                          <span className="text-[10px] text-slate-400 line-through font-bold">฿{promo.originalPrice}</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[10px] text-emerald-600 font-extrabold bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Gift className="w-3 h-3" />
                        <span>{language === 'th' ? `ลดเพิ่ม ฿${promo.value}` : `Extra ฿${promo.value} Off`}</span>
                      </span>
                    )}
                  </div>

                  {/* Buttons */}
                  {promo.type === 'coupon' ? (
                    <button
                      id={`btn-promo-claim-${promo.id}`}
                      disabled={claimed}
                      onClick={() => onClaimCoupon(promo)}
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-black cursor-pointer transition-all flex items-center gap-1 ${
                        claimed
                          ? 'bg-slate-100 text-slate-400 border border-slate-200'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-sm hover:shadow-md'
                      }`}
                    >
                      {claimed ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-slate-400" />
                          <span>{language === 'th' ? 'เก็บแล้ว' : 'Claimed'}</span>
                        </>
                      ) : (
                        <>
                          <Ticket className="w-3.5 h-3.5 text-white animate-pulse" />
                          <span>{language === 'th' ? 'เก็บคูปองด่วน' : 'Claim Coupon'}</span>
                        </>
                      )}
                    </button>
                  ) : (
                    linkedItem && (
                      <button
                        id={`btn-promo-order-${promo.id}`}
                        onClick={() => onOrderPromoItem(linkedItem, promo.promoPrice || (linkedItem.price - (promo.value || 0)))}
                        className="px-3.5 py-1.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-[10px] font-black cursor-pointer transition-all shadow-sm hover:shadow-md flex items-center gap-1"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>{language === 'th' ? 'สั่งโปรโมชันนี้' : 'Order Now'}</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {promotions.length === 0 && (
          <div className="w-full bg-white border border-slate-100 p-8 rounded-3xl text-center space-y-2">
            <span className="text-2xl">🎟️</span>
            <p className="text-xs font-bold text-slate-600">
              {language === 'th' ? 'ไม่มีแคมเปญโปรโมชันในขณะนี้' : 'No active promo campaigns'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
