import React from 'react';
import { Clock, Star, Plus, QrCode } from 'lucide-react';
import { MenuItem } from '../types';
import { useTranslation, Language } from '../utils/lang';

interface MenuCardProps {
  key?: React.Key;
  item: MenuItem;
  onSelectItem: (item: MenuItem) => void;
  onExpressOrder?: (item: MenuItem) => void;
  language: Language;
  viewMode?: 'grid' | 'list';
}

export default function MenuCard({
  item,
  onSelectItem,
  onExpressOrder,
  language,
  viewMode = 'list'
}: MenuCardProps) {
  const { t, translateData } = useTranslation(language);

  const isOutOfStock = item.stock !== undefined && item.stock <= 0;

  if (viewMode === 'list') {
    // Beautiful, spacious, highly-readable List View layout
    return (
      <div
        id={`menu-card-list-${item.id}`}
        className="bg-white rounded-2xl shadow-sm hover:shadow-md transition-all duration-300 border border-slate-100/80 p-3.5 flex gap-4 select-none relative"
      >
        {/* Left Side: Content & Actions */}
        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div className="space-y-1.5">
            {/* Row 1: Stall Badge & Rating */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="bg-orange-50 text-orange-600 text-[9px] font-black px-2 py-0.5 rounded-md tracking-wide max-w-[150px] truncate">
                🏪 {translateData(item.stallName)}
              </span>
              <div className="flex items-center gap-0.5 text-amber-500 font-extrabold text-[10px]">
                <Star className="w-3 h-3 fill-amber-400 stroke-amber-400" />
                <span>{item.rating}</span>
              </div>
            </div>

            {/* Menu Title - Spacious and clear for Thai characters */}
            <h3 className="font-extrabold text-slate-850 text-sm sm:text-base leading-snug hover:text-orange-500 transition-colors">
              {translateData(item.name)}
            </h3>

            {/* Description - comfortable line height, 2 lines max */}
            <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
              {translateData(item.description)}
            </p>

            {/* Prep Time & Stock Indicators */}
            <div className="flex items-center gap-3 pt-1 flex-wrap">
              <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-orange-400" /> ~{item.prepTime} {t('menu.prep_time')}
              </span>

              {/* Remaining stock indicator */}
              <div className="text-[10px] font-extrabold">
                {item.stock !== undefined ? (
                  item.stock === 0 ? (
                    <span className="text-red-500 bg-red-50 px-1.5 py-0.5 rounded">
                      ⚠️ {language === 'th' ? 'หมดชั่วคราว' : language === 'zh' ? '售罄' : 'Sold out'}
                    </span>
                  ) : item.stock <= 3 ? (
                    <span className="text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded animate-pulse">
                      ⚡ {language === 'th' ? `ด่วน! เหลืออีก ${item.stock} จาน` : language === 'zh' ? `仅剩 ${item.stock} 份` : `Only ${item.stock} left`}
                    </span>
                  ) : (
                    <span className="text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                      ✅ {language === 'th' ? `พร้อมปรุง: ${item.stock} จาน` : language === 'zh' ? `余 ${item.stock}` : `${item.stock} left`}
                    </span>
                  )
                ) : null}
              </div>
            </div>
          </div>

          {/* Pricing and Action Button footer */}
          <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="leading-none">
              <span className="text-[8px] text-slate-400 block uppercase font-bold tracking-wider">{t('menu.price_label')}</span>
              <span className="text-base sm:text-lg font-black text-orange-500">
                ฿{item.price}
              </span>
            </div>

            {item.available && !isOutOfStock ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  id={`btn-add-item-${item.id}`}
                  onClick={() => onSelectItem(item)}
                  className="px-3.5 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-[11px] font-black flex items-center gap-1 transition-all shadow-sm hover:shadow active:scale-95 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('menu.order_btn')}</span>
                </button>
                
                {onExpressOrder && (
                  <button
                    id={`btn-express-pay-${item.id}`}
                    onClick={() => onExpressOrder(item)}
                    className="p-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 rounded-xl transition-all shadow-sm hover:shadow active:scale-95 cursor-pointer flex items-center justify-center"
                    title={language === 'th' ? 'สแกนจ่ายทันที' : 'Express Pay'}
                  >
                    <QrCode className="w-4.5 h-4.5" />
                  </button>
                )}
              </div>
            ) : (
              <span className="px-2.5 py-1 bg-slate-100 text-slate-400 rounded-xl text-[10px] font-black shrink-0 border border-slate-200/50">
                {t('menu.out_of_stock')}
              </span>
            )}
          </div>
        </div>

        {/* Right Side: Food Image Thumbnail */}
        <div className="w-24 h-24 sm:w-28 sm:h-28 overflow-hidden rounded-2xl bg-slate-50 relative shrink-0 shadow-inner border border-slate-100">
          <img
            src={item.image}
            alt={translateData(item.name)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>
    );
  }

  // Improved, more spacious Grid View layout for high density
  return (
    <div
      id={`menu-card-grid-${item.id}`}
      className="bg-white rounded-2xl shadow-sm hover:shadow-md transition-all duration-300 border border-slate-100/80 flex flex-col overflow-hidden group select-none relative"
    >
      {/* Food Image and Overlay Badges */}
      <div className="relative h-28 w-full overflow-hidden bg-slate-50">
        <img
          src={item.image}
          alt={translateData(item.name)}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          referrerPolicy="no-referrer"
        />
        {/* Stall Name Tag */}
        <span className="absolute top-1.5 left-1.5 bg-slate-900/80 backdrop-blur-md text-[8px] text-white font-extrabold px-1.5 py-0.5 rounded shadow-sm max-w-[100px] truncate">
          {translateData(item.stallName)}
        </span>
        {/* Rating Overlay */}
        <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5 bg-white/95 backdrop-blur-sm text-orange-700 px-1 py-0.2 rounded text-[8px] font-black shadow-sm">
          <Star className="w-2.5 h-2.5 fill-orange-500 stroke-orange-500" />
          <span>{item.rating}</span>
        </div>
      </div>

      {/* Card Content */}
      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-1">
          {/* Menu Title */}
          <h3 className="font-extrabold text-slate-800 text-xs sm:text-sm leading-snug line-clamp-1 group-hover:text-orange-500 transition-colors">
            {translateData(item.name)}
          </h3>

          {/* Description */}
          <p className="text-[10px] text-slate-500 line-clamp-1 leading-normal">
            {translateData(item.description)}
          </p>

          {/* Prep Time & Stock Indicators */}
          <div className="flex flex-col gap-0.5 pt-0.5">
            <span className="text-[9px] text-slate-400 font-semibold flex items-center gap-0.5">
              <Clock className="w-2.5 h-2.5 text-orange-400" /> ~{item.prepTime} {t('menu.prep_time')}
            </span>

            {/* Remaining stock indicator */}
            <div className="text-[9px] font-bold">
              {item.stock !== undefined ? (
                item.stock === 0 ? (
                  <span className="text-red-500">
                    ⚠️ {language === 'th' ? 'หมด' : language === 'zh' ? '售罄' : 'Sold out'}
                  </span>
                ) : item.stock <= 3 ? (
                  <span className="text-amber-500 animate-pulse">
                    ⚡ {language === 'th' ? `เหลือ ${item.stock}` : language === 'zh' ? `仅剩 ${item.stock}` : `Only ${item.stock}`}
                  </span>
                ) : (
                  <span className="text-emerald-600">
                    ✅ {language === 'th' ? `${item.stock} จาน` : language === 'zh' ? `余 ${item.stock}` : `${item.stock} left`}
                  </span>
                )
              ) : null}
            </div>
          </div>
        </div>

        {/* Pricing and Action Button footer */}
        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-1">
          <div className="leading-none">
            <span className="text-[7px] text-slate-400 block uppercase tracking-wider font-bold">{t('menu.price_label')}</span>
            <span className="text-xs sm:text-sm font-black text-orange-500">
              ฿{item.price}
            </span>
          </div>

          {item.available && !isOutOfStock ? (
            <div className="flex items-center gap-1 shrink-0">
              <button
                id={`btn-add-item-${item.id}`}
                onClick={() => onSelectItem(item)}
                className="px-2 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-[9px] font-bold flex items-center gap-0.5 transition-all shadow-sm active:scale-95 cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>{t('menu.order_btn')}</span>
              </button>
              
              {onExpressOrder && (
                <button
                  id={`btn-express-pay-${item.id}`}
                  onClick={() => onExpressOrder(item)}
                  className="p-1 bg-slate-900 hover:bg-slate-800 text-amber-400 rounded-lg transition-all shadow-sm active:scale-95 cursor-pointer"
                  title={language === 'th' ? 'สแกนจ่ายทันที' : 'Express Pay'}
                >
                  <QrCode className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <span className="px-1.5 py-1 bg-slate-100 text-slate-400 rounded-lg text-[8px] font-semibold shrink-0">
              {t('menu.out_of_stock')}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
