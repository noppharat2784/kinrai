import React, { useState, useEffect } from 'react';
import { Sparkles, Play, RotateCw, ShoppingBag, Utensils, QrCode } from 'lucide-react';
import { MenuItem } from '../types';
import { useTranslation, Language } from '../utils/lang';

interface FoodSlotMachineProps {
  menuItems: MenuItem[];
  onSelectItem: (item: MenuItem) => void;
  onExpressOrder: (item: MenuItem) => void;
  language: Language;
}

export default function FoodSlotMachine({
  menuItems,
  onSelectItem,
  onExpressOrder,
  language
}: FoodSlotMachineProps) {
  const { t, translateData } = useTranslation(language);
  const [isSpinning, setIsSpinning] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [rollCount, setRollCount] = useState(0);

  // Filter only in-stock/available items to prevent recommending finished dishes
  const availableItems = menuItems.filter((item) => item.available && (item.stock === undefined || item.stock > 0));

  // Synthesize custom sound effects using Web Audio API (highly reliable and self-contained!)
  const playBeep = (freq: number, type: 'sine' | 'square' | 'triangle' | 'sawtooth' = 'sine', duration: number = 0.08) => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.type = type;
      oscillator.frequency.setValueAtTime(freq, audioCtx.currentTime);

      gainNode.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      oscillator.start();
      oscillator.stop(audioCtx.currentTime + duration);
    } catch (e) {
      // Audio context may be blocked initially, catch gracefully
    }
  };

  const startSpinning = () => {
    if (availableItems.length === 0 || isSpinning) return;

    setIsSpinning(true);
    setSelectedItem(null);
    let currentRoll = 0;
    const maxRolls = 18; // total times to alternate
    let delay = 60; // start fast

    const roll = () => {
      currentRoll++;
      const randomIndex = Math.floor(Math.random() * availableItems.length);
      const tempItem = availableItems[randomIndex];
      setSelectedItem(tempItem);

      // Play arcade roll sound
      playBeep(400 + (currentRoll * 35), 'triangle', 0.06);

      if (currentRoll < maxRolls) {
        // Slow down toward the end for dramatic suspense!
        if (currentRoll > maxRolls - 6) delay += 75;
        else if (currentRoll > maxRolls - 3) delay += 140;

        setTimeout(roll, delay);
      } else {
        // Stopped!
        setIsSpinning(false);
        // Play final jackpot sound
        setTimeout(() => playBeep(523.25, 'sine', 0.15), 50); // C5
        setTimeout(() => playBeep(659.25, 'sine', 0.15), 150); // E5
        setTimeout(() => playBeep(783.99, 'sine', 0.25), 250); // G5
      }
    };

    roll();
  };

  return (
    <div id="food-slot-gacha" className="bg-white border border-slate-100 rounded-3xl p-6 shadow-xl flex flex-col md:flex-row items-center gap-6 relative overflow-hidden">
      {/* Visual background accents */}
      <div className="absolute top-0 left-0 w-32 h-32 bg-orange-100/40 rounded-full blur-2xl -z-10"></div>
      <div className="absolute bottom-0 right-0 w-32 h-32 bg-amber-100/40 rounded-full blur-2xl -z-10"></div>

      {/* Decorative Slot Machine Side lever/Arm for Desktop */}
      <div className="hidden lg:block absolute -right-1 top-1/2 -translate-y-1/2 w-6 h-28 bg-slate-100 rounded-l-2xl border-l border-y border-slate-200">
        <div className={`w-3 h-16 bg-gradient-to-b from-slate-300 to-slate-400 mx-auto rounded-full transition-transform duration-300 ${isSpinning ? 'translate-y-6 scale-y-75' : ''}`} />
        <div className={`absolute -right-2 top-0 w-5 h-5 rounded-full bg-orange-500 shadow-md transition-transform duration-300 ${isSpinning ? 'translate-y-20' : ''}`} />
      </div>

      {/* Machine Display Panel */}
      <div className="w-full md:w-2/5 flex flex-col items-center justify-center bg-slate-900 rounded-2xl p-5 border-4 border-orange-500 text-center relative shadow-inner min-h-[220px]">
        {/* Blinking lights decoration */}
        <div className="absolute top-1.5 inset-x-4 flex justify-between">
          <span className={`w-1.5 h-1.5 rounded-full ${isSpinning ? 'bg-orange-500 animate-ping' : 'bg-orange-400'}`} />
          <span className={`w-1.5 h-1.5 rounded-full ${isSpinning ? 'bg-amber-400 animate-ping delay-100' : 'bg-amber-300'}`} />
          <span className={`w-1.5 h-1.5 rounded-full ${isSpinning ? 'bg-yellow-400 animate-ping delay-200' : 'bg-yellow-300'}`} />
          <span className={`w-1.5 h-1.5 rounded-full ${isSpinning ? 'bg-orange-500 animate-ping delay-300' : 'bg-orange-400'}`} />
        </div>

        {selectedItem ? (
          <div className="space-y-3.5 animate-in zoom-in-95 duration-150">
            <div className="w-24 h-24 rounded-full overflow-hidden mx-auto border-2 border-orange-400 shadow-lg bg-slate-800">
              <img
                src={selectedItem.image}
                alt={translateData(selectedItem.name)}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] bg-orange-500/20 text-orange-400 px-2 py-0.5 rounded font-extrabold tracking-wide uppercase">
                {translateData(selectedItem.stallName)}
              </span>
              <h4 className="font-extrabold text-white text-sm sm:text-base line-clamp-1">
                {translateData(selectedItem.name)}
              </h4>
              <p className="text-amber-400 font-black text-sm">฿{selectedItem.price}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 py-6">
            <span className="text-4xl block animate-bounce">🎰</span>
            <div className="space-y-0.5">
              <h4 className="font-black text-slate-100 text-sm">
                {language === 'th' ? 'หิวไหม? ให้วงล้อนำโชคเลือกให้!' :
                 language === 'zh' ? '饿了吗？让幸运大轮盘带你发现美味！' :
                 'Hungry? Let Gacha pick your meal!'}
              </h4>
              <p className="text-[10px] text-slate-400 max-w-xs leading-relaxed">
                {language === 'th' ? 'สุ่มเลือกอาหารจานเด่นที่มีพร้อมขายทันที ไม่ต้องคิดเยอะ' :
                 language === 'zh' ? '智能推荐当前有现货的名气档口热卖，省心免烦恼。' :
                 'Roll through instock local specials instantly.'}
              </p>
            </div>
          </div>
        )}

        {/* Bottom lights */}
        <div className="absolute bottom-1.5 inset-x-4 flex justify-between">
          <span className={`w-1.5 h-1.5 rounded-full ${isSpinning ? 'bg-orange-500 animate-ping delay-300' : 'bg-orange-400'}`} />
          <span className={`w-1.5 h-1.5 rounded-full ${isSpinning ? 'bg-yellow-400 animate-ping delay-200' : 'bg-yellow-300'}`} />
          <span className={`w-1.5 h-1.5 rounded-full ${isSpinning ? 'bg-amber-400 animate-ping delay-100' : 'bg-amber-300'}`} />
          <span className={`w-1.5 h-1.5 rounded-full ${isSpinning ? 'bg-orange-500 animate-ping' : 'bg-orange-400'}`} />
        </div>
      </div>

      {/* Info Panel & Interactive Control Buttons */}
      <div className="flex-1 space-y-4">
        <div className="space-y-1">
          <h3 className="font-black text-base text-slate-800 flex items-center gap-1.5">
            <Sparkles className="w-5 h-5 text-orange-500 animate-pulse" />
            <span>
              {language === 'th' ? 'ระบบสุ่มหาเมนูอร่อย (Food Slot Gacha)' :
               language === 'zh' ? '美味转盘 (Food Randomizer Gacha)' :
               'Food Randomizer Gacha'}
            </span>
          </h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            {language === 'th' ? 'สุ่มสแกนเมนูยอดฮิตใน KINRAI @ VU มหาวิทยาลัยวงษ์ชวลิตกุล สะดวก รวดเร็ว สุ่มเจอปุ๊บกดสั่งได้ปั๊บ!' :
             language === 'zh' ? '一键趣味转出 KINRAI @ VU 智慧食堂中的人气热销产品，中奖即可光速点餐！' :
             'Get random recommendations of available foods inside KINRAI @ VU. Simply spin & order!'}
          </p>
        </div>

        {/* Spin trigger action */}
        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            id="btn-spin-slot"
            disabled={isSpinning || availableItems.length === 0}
            onClick={startSpinning}
            className={`px-5 py-3 rounded-2xl font-black text-xs flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer ${
              isSpinning 
                ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white border border-orange-400'
            }`}
          >
            {isSpinning ? (
              <>
                <RotateCw className="w-4 h-4 animate-spin text-slate-400" />
                <span>{language === 'th' ? 'กำลังสุ่มเลือก...' : language === 'zh' ? '正在智能挑选...' : 'Spinning...'}</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-white" />
                <span>{language === 'th' ? 'หมุนสุ่มวงล้อเลย!' : language === 'zh' ? '立即趣味摇号！' : 'Spin the Wheel!'}</span>
              </>
            )}
          </button>

          {/* Quick Action options upon stopping */}
          {selectedItem && !isSpinning && (
            <div className="flex gap-2 animate-in fade-in slide-in-from-left-3 duration-200">
              {/* Option 1: View options / standard customizer */}
              <button
                id="btn-slot-custom-order"
                onClick={() => onSelectItem(selectedItem)}
                className="px-4 py-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold rounded-2xl text-xs flex items-center gap-1.5 transition-all shadow-sm active:scale-95"
              >
                <ShoppingBag className="w-4 h-4 text-orange-500" />
                <span>{language === 'th' ? 'ปรับแต่งเมนู' : language === 'zh' ? '选口味定制' : 'Customize'}</span>
              </button>

              {/* Option 2: Express instant PromptPay pay shortcut */}
              <button
                id="btn-slot-express-pay"
                onClick={() => onExpressOrder(selectedItem)}
                className="px-4 py-3 bg-slate-900 hover:bg-slate-800 text-amber-400 border border-slate-800 font-black rounded-2xl text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95"
                title="สแกนจ่ายทันทีด่วนด้วยพร้อมเพย์"
              >
                <QrCode className="w-4 h-4 text-amber-400" />
                <span>{language === 'th' ? 'ด่วน! สแกนจ่ายทันที' : language === 'zh' ? '闪电！直接扫码付' : 'Express Pay'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
