import React, { useState } from 'react';
import { Gift, Sparkles, Star, Check, Award, Coins, ArrowRight, Lock, HelpCircle, Ticket, Heart } from 'lucide-react';
import { User, Coupon } from '../types';
import { useTranslation, Language } from '../utils/lang';

interface PointsRewardsDashboardProps {
  currentUser: User | null;
  onUpdateUser: (updatedUser: User) => void;
  onOpenLogin: () => void;
  language: Language;
}

const VOUCHER_OPTIONS = [
  { id: 'v_5', value: 5, cost: 50, title: { th: 'คูปองส่วนลด 5 บาท', en: '5 Baht Discount Voucher', zh: '5 泰铢优惠券' } },
  { id: 'v_15', value: 15, cost: 130, title: { th: 'คูปองส่วนลด 15 บาท', en: '15 Baht Discount Voucher', zh: '15 泰铢优惠券' } },
  { id: 'v_30', value: 30, cost: 250, title: { th: 'คูปองส่วนลด 30 บาท', en: '30 Baht Discount Voucher', zh: '30 泰铢优惠券' } },
  { id: 'v_drink', value: 20, cost: 160, title: { th: 'คูปองเครื่องดื่มฟรี (มูลค่า 20บ.)', en: 'Free Drink Voucher (Val. 20B)', zh: '免费饮料券 (值 20B)' } }
];

export default function PointsRewardsDashboard({
  currentUser,
  onUpdateUser,
  onOpenLogin,
  language
}: PointsRewardsDashboardProps) {
  const { translateData } = useTranslation(language);
  const todayStr = new Date().toISOString().slice(0, 10);
  const dailyClaimed = Boolean(
    currentUser &&
      (currentUser.dailyPointsClaimedDate === todayStr ||
        localStorage.getItem(`vu_points_daily_claimed_${currentUser.email}_${todayStr}`) === 'true')
  );
  const [claimMessage, setClaimMessage] = useState<string | null>(null);
  const [justRedeemed, setJustRedeemed] = useState<string | null>(null);

  // Synthesize custom sound effects using Web Audio API
  const playSound = (type: 'claim' | 'redeem' | 'error') => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      if (type === 'claim') {
        // Joyful double beep
        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(523.25, audioCtx.currentTime); // C5
        gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
        oscillator.start();
        
        const osc2 = audioCtx.createOscillator();
        const gain2 = audioCtx.createGain();
        osc2.connect(gain2);
        gain2.connect(audioCtx.destination);
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(659.25, audioCtx.currentTime + 0.1); // E5
        gain2.gain.setValueAtTime(0.1, audioCtx.currentTime + 0.1);
        osc2.start();
        
        oscillator.stop(audioCtx.currentTime + 0.15);
        osc2.stop(audioCtx.currentTime + 0.3);
      } else if (type === 'redeem') {
        // Coin drop chime
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(783.99, audioCtx.currentTime); // G5
        gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
        oscillator.start();
        
        const osc2 = audioCtx.createOscillator();
        const gain2 = audioCtx.createGain();
        osc2.connect(gain2);
        gain2.connect(audioCtx.destination);
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(987.77, audioCtx.currentTime + 0.08); // B5
        gain2.gain.setValueAtTime(0.12, audioCtx.currentTime + 0.08);
        osc2.start();
        
        oscillator.stop(audioCtx.currentTime + 0.12);
        osc2.stop(audioCtx.currentTime + 0.28);
      } else {
        // Low alert buzz
        oscillator.type = 'sawtooth';
        oscillator.frequency.setValueAtTime(150, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.15, audioCtx.currentTime);
        oscillator.start();
        oscillator.stop(audioCtx.currentTime + 0.25);
      }
    } catch (e) {
      // Audio fallback
    }
  };

  const handleClaimDaily = () => {
    if (!currentUser) return;
    if (dailyClaimed) {
      playSound('error');
      return;
    }

    // Award random points between 15 and 35
    const pointsWon = Math.floor(15 + Math.random() * 21);
    const updatedUser: User = {
      ...currentUser,
      points: (currentUser.points || 0) + pointsWon,
      dailyPointsClaimedDate: todayStr,
    };

    onUpdateUser(updatedUser);
    localStorage.setItem(`vu_points_daily_claimed_${currentUser.email}_${todayStr}`, 'true');
    playSound('claim');

    const msg = language === 'th' ? `🎉 ยินดีด้วย! คุณได้รับ +${pointsWon} แต้มนำโชคสำเร็จแล้ว!` :
                language === 'zh' ? `🎉 恭喜获得 +${pointsWon} 每日好运积分！` :
                `🎉 Success! You claimed +${pointsWon} lucky points!`;
    setClaimMessage(msg);
    setTimeout(() => setClaimMessage(null), 4000);
  };

  const handleRedeemVoucher = (voucher: typeof VOUCHER_OPTIONS[0]) => {
    if (!currentUser) return;

    if (currentUser.points < voucher.cost) {
      playSound('error');
      setClaimMessage(
        language === 'th' ? 'ขออภัย แต้มสะสมของคุณไม่เพียงพอสำหรับการแลกรางวัลนี้' :
        language === 'zh' ? '抱歉，您的积分不足以兑换此优惠券' :
        'Sorry, you do not have enough points to redeem this voucher.'
      );
      setTimeout(() => setClaimMessage(null), 3500);
      return;
    }

    const uniqueCode = `VU-VCH-${voucher.value}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newCoupon: Coupon = {
      id: `coupon_${Date.now()}`,
      code: uniqueCode,
      value: voucher.value,
      costPoints: voucher.cost,
      redeemedAt: new Date().toISOString(),
      used: false
    };

    const updatedUser: User = {
      ...currentUser,
      points: currentUser.points - voucher.cost,
      coupons: [...(currentUser.coupons || []), newCoupon]
    };

    onUpdateUser(updatedUser);
    playSound('redeem');
    setJustRedeemed(voucher.id);
    setTimeout(() => setJustRedeemed(null), 2500);
  };

  const availableCoupons = currentUser?.coupons?.filter(c => !c.used) || [];

  return (
    <div id="points-rewards-center" className="space-y-5">
      {/* 1. Header Point State / Lock Screen */}
      {!currentUser ? (
        <div className="bg-white border border-slate-100 rounded-3xl p-6 text-center space-y-4 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-orange-100/30 rounded-full blur-xl -mr-6 -mt-6"></div>
          <div className="w-14 h-14 bg-orange-50 text-orange-500 rounded-full flex items-center justify-center mx-auto text-2xl">
            <Lock className="w-6 h-6 text-orange-500" />
          </div>
          <div className="space-y-1">
            <h4 className="font-extrabold text-slate-800 text-sm">
              {language === 'th' ? 'เข้าสู่ระบบเพื่อสะสมแต้มแลกอาหารฟรี!' :
               language === 'zh' ? '登录解锁积分商城与每日礼遇' :
               'Sign In to Unlock VU Points Center!'}
            </h4>
            <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
              {language === 'th' ? 'สะสมคะแนนจากการสั่งซื้ออาหาร เมนูปกติ หรือโหวตเมนูพิเศษ แล้วใช้แต้มแลกคูปองส่วนลดสูงสุด 30 บาทได้ทันที' :
               language === 'zh' ? '下单、参与每日菜品投票、预订皆可快速攒积分，积分直接兑换无门槛美食立减金！' :
               'Earn points on every order, daily login, or special vote, and redeem them for vouchers up to ฿30 off!'}
            </p>
          </div>
          <button
            id="btn-points-unlock-login"
            onClick={onOpenLogin}
            className="px-5 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-extrabold text-xs rounded-xl shadow-md hover:shadow-orange-500/20 active:scale-95 transition-all cursor-pointer"
          >
            🔑 {language === 'th' ? 'เข้าสู่ระบบเลยตอนนี้' : language === 'zh' ? '一键登录' : 'Sign In Now'}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Active Points Wallet Card */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-850 to-orange-950 text-white rounded-3xl p-5 border border-slate-800 shadow-xl relative overflow-hidden">
            {/* Ambient blur */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500/10 rounded-full blur-2xl"></div>
            <div className="absolute -left-6 -bottom-6 w-24 h-24 bg-amber-500/5 rounded-full blur-xl"></div>

            <div className="flex justify-between items-start">
              <div className="space-y-1">
                <span className="text-[9px] bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full font-black uppercase tracking-wider">
                  KINRAI @ VU LOYALTY CLUB 🌟
                </span>
                <p className="text-[10px] text-slate-400 font-bold">{language === 'th' ? 'คะแนนสะสมทั้งหมดของคุณ' : language === 'zh' ? '我的总积分' : 'Your KINRAI @ VU Points'}</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-amber-400 tracking-tight">{currentUser.points || 0}</span>
                  <span className="text-xs text-slate-300 font-extrabold">pts</span>
                </div>
                {/* Cash conversion equivalent */}
                <p className="text-[10px] text-emerald-400 font-bold">
                  ≈ ฿{((currentUser.points || 0) / 10).toFixed(2)} {language === 'th' ? 'ใช้เป็นส่วนลดอาหารได้' : 'Cash discount value'}
                </p>
              </div>

              {/* Daily Claim Box */}
              <button
                id="btn-claim-daily-points"
                disabled={dailyClaimed}
                onClick={handleClaimDaily}
                className={`px-4 py-3 rounded-2xl flex flex-col items-center justify-center text-center border transition-all active:scale-95 cursor-pointer ${
                  dailyClaimed
                    ? 'bg-slate-800/40 border-slate-700 text-slate-500 cursor-not-allowed'
                    : 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/10'
                }`}
              >
                <Gift className={`w-5 h-5 ${dailyClaimed ? 'text-slate-500' : 'text-slate-950 animate-bounce'}`} />
                <span className="text-[10px] font-black mt-1">
                  {dailyClaimed ? (language === 'th' ? 'เช็คอินแล้ว' : 'Claimed') : (language === 'th' ? 'รับแต้มประจำวัน' : 'Claim Daily')}
                </span>
              </button>
            </div>

            {/* Display Daily claim notification message */}
            {claimMessage && (
              <div className="mt-4 p-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-bold rounded-xl animate-in slide-in-from-top-1">
                {claimMessage}
              </div>
            )}
          </div>

          {/* 2. Earning Rules Card */}
          <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl space-y-2.5">
            <h4 className="text-[11px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-orange-500" />
              <span>{language === 'th' ? 'วิธีสะสมแต้มง่ายๆ (VU Points Engine)' : 'How to Earn Points'}</span>
            </h4>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/50 flex flex-col items-center">
                <span className="text-lg">🍲</span>
                <span className="text-[10px] font-extrabold text-slate-800 block mt-1">{language === 'th' ? 'สั่งอาหาร' : 'Order Meal'}</span>
                <span className="text-[9px] text-orange-600 font-bold">10% Cash Back</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/50 flex flex-col items-center">
                <span className="text-lg">🗳️</span>
                <span className="text-[10px] font-extrabold text-slate-800 block mt-1">{language === 'th' ? 'ร่วมโหวตเมนู' : 'Vote Menu'}</span>
                <span className="text-[9px] text-orange-600 font-bold">+5 Points</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/50 flex flex-col items-center">
                <span className="text-lg">⚡</span>
                <span className="text-[10px] font-extrabold text-slate-800 block mt-1">{language === 'th' ? 'สั่งจองพิเศษ' : 'Pre-order'}</span>
                <span className="text-[9px] text-orange-600 font-bold">+10 Points</span>
              </div>
            </div>
          </div>

          {/* 3. Redeem Rewards Shop shelf */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-slate-850 flex items-center gap-1.5">
                <Ticket className="w-4 h-4 text-orange-500" />
                <span>{language === 'th' ? 'แลกส่วนลดอาหารสุดคุ้ม' : language === 'zh' ? '积分换美食立减金' : 'Redeem Vouchers'}</span>
              </h3>
              <span className="text-[10px] text-slate-400 font-bold">10 pts = ฿1</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {VOUCHER_OPTIONS.map((v) => {
                const canRedeem = currentUser.points >= v.cost;
                const isRedeemedJustNow = justRedeemed === v.id;

                return (
                  <div
                    key={v.id}
                    className={`bg-white border rounded-2xl p-3 flex justify-between items-center transition-all ${
                      isRedeemedJustNow 
                        ? 'border-emerald-400 bg-emerald-50/10' 
                        : canRedeem 
                          ? 'border-slate-100 hover:border-orange-200 hover:shadow-sm' 
                          : 'border-slate-100 opacity-75'
                    }`}
                  >
                    <div className="space-y-1 pr-2">
                      <h4 className="font-extrabold text-slate-800 text-xs sm:text-sm">
                        {v.title[language] || v.title.en}
                      </h4>
                      <p className="text-[10px] text-slate-400 flex items-center gap-1 font-bold">
                        <span>🌟</span>
                        <span>{language === 'th' ? `ใช้ ${v.cost} คะแนน` : `Costs ${v.cost} pts`}</span>
                      </p>
                    </div>

                    <button
                      id={`btn-redeem-${v.id}`}
                      onClick={() => handleRedeemVoucher(v)}
                      className={`px-3 py-1.5 rounded-xl font-black text-[10px] transition-all active:scale-95 shrink-0 cursor-pointer ${
                        isRedeemedJustNow
                          ? 'bg-emerald-500 text-white'
                          : canRedeem
                            ? 'bg-slate-900 text-amber-400 hover:bg-slate-800'
                            : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {isRedeemedJustNow ? (
                        <span className="flex items-center gap-0.5"><Check className="w-3 h-3" /> {language === 'th' ? 'แลกแล้ว' : 'Done'}</span>
                      ) : (
                        <span>{language === 'th' ? 'แลกเลย' : 'Redeem'}</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Active Coupons Shelf */}
          {availableCoupons.length > 0 && (
            <div className="space-y-2.5 pt-1 border-t border-slate-100">
              <h4 className="text-[11px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Award className="w-4 h-4 text-emerald-500 animate-pulse" />
                <span>{language === 'th' ? `คูปองที่มีของคุณ (${availableCoupons.length})` : `My Available Coupons (${availableCoupons.length})`}</span>
              </h4>
              <div className="flex flex-col gap-2">
                {availableCoupons.map((c) => (
                  <div
                    key={c.id}
                    className="bg-emerald-50/30 border border-emerald-100 rounded-xl p-3 flex justify-between items-center"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-black text-sm">
                        ฿{c.value}
                      </div>
                      <div className="leading-tight">
                        <span className="text-[9px] text-emerald-700 font-extrabold uppercase bg-emerald-100/50 px-1.5 py-0.5 rounded">
                          ACTIVE DISCOUNT
                        </span>
                        <p className="font-bold text-xs text-slate-800 mt-1">CODE: {c.code}</p>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 italic font-semibold">
                      {language === 'th' ? 'ใช้ลดที่ตระกร้าอาหาร' : 'Select at checkout'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  );
}
