import React, { useState, useEffect, useRef } from 'react';
import { X, Plus, Minus, ShoppingBag, Languages, Sparkles, AlertTriangle, Loader2 } from 'lucide-react';
import { MenuItem, SelectedOption } from '../types';
import { useTranslation, Language } from '../utils/lang';
import { translateOrderNote, NoteTranslationResult } from '../utils/translator';
import { formatAiRecoveryErrorMessage } from '../utils/aiRequestHelper';

export interface NoteTranslationMeta {
  translatedNote?: string;
  noteLanguage?: string;
  noteAllergenAlert?: string;
}

interface CustomizerModalProps {
  item: MenuItem | null;
  onClose: () => void;
  onAddToCart: (
    item: MenuItem,
    quantity: number,
    selectedOptions: SelectedOption[],
    notes: string,
    translationMeta?: NoteTranslationMeta
  ) => void;
  language: Language;
}

export default function CustomizerModal({ item, onClose, onAddToCart, language }: CustomizerModalProps) {
  const { t, translateData } = useTranslation(language);
  const [quantity, setQuantity] = useState(1);
  const [selectedOptions, setSelectedOptions] = useState<SelectedOption[]>([]);
  const [notes, setNotes] = useState('');
  const [totalPrice, setTotalPrice] = useState(0);

  // AI Translation Preview State
  const [translationResult, setTranslationResult] = useState<NoteTranslationResult | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const translateSeqRef = useRef(0);

  // Initialize and reset selections when item changes
  useEffect(() => {
    translateSeqRef.current += 1;
    if (!item) return;

    setQuantity(1);
    setNotes('');
    setTranslationResult(null);
    setTranslationError(null);
    setIsTranslating(false);

    // Pre-select required options if they exist
    const defaultOptions: SelectedOption[] = [];
    item.customization?.forEach((cust) => {
      if (cust.required && cust.options.length > 0) {
        defaultOptions.push({
          categoryTitle: cust.title,
          name: cust.options[0].name,
          price: cust.options[0].price
        });
      }
    });
    setSelectedOptions(defaultOptions);
  }, [item]);

  // Recalculate price
  useEffect(() => {
    if (!item) return;
    const basePrice = item.price;
    const optionsPrice = selectedOptions.reduce((sum, opt) => sum + opt.price, 0);
    setTotalPrice((basePrice + optionsPrice) * quantity);
  }, [item, selectedOptions, quantity]);

  if (!item) return null;

  const handleManualTranslate = async () => {
    const trimmed = notes.trim();
    if (!trimmed) return;
    const reqSeq = ++translateSeqRef.current;
    setIsTranslating(true);
    setTranslationError(null);
    try {
      const res = await translateOrderNote(trimmed, item.name);
      if (reqSeq !== translateSeqRef.current) return;
      setTranslationResult(res);
    } catch (err) {
      if (reqSeq !== translateSeqRef.current) return;
      setTranslationError(formatAiRecoveryErrorMessage(err, 'Translation failed'));
    } finally {
      if (reqSeq === translateSeqRef.current) {
        setIsTranslating(false);
      }
    }
  };

  const handleOptionChange = (categoryTitle: string, isRequired: boolean, optionName: string, optionPrice: number) => {
    if (isRequired) {
      // Replace existing choice for this category
      setSelectedOptions((prev) => {
        const filtered = prev.filter((opt) => opt.categoryTitle !== categoryTitle);
        return [...filtered, { categoryTitle, name: optionName, price: optionPrice }];
      });
    } else {
      // Toggle optional choices
      setSelectedOptions((prev) => {
        const foundIndex = prev.findIndex((opt) => opt.categoryTitle === categoryTitle && opt.name === optionName);
        if (foundIndex > -1) {
          return prev.filter((_, i) => i !== foundIndex);
        } else {
          return [...prev, { categoryTitle, name: optionName, price: optionPrice }];
        }
      });
    }
  };

  const isOptionSelected = (categoryTitle: string, optionName: string) => {
    return selectedOptions.some((opt) => opt.categoryTitle === categoryTitle && opt.name === optionName);
  };

  const handleConfirm = () => {
    const meta: NoteTranslationMeta | undefined = translationResult?.isForeign
      ? {
          translatedNote: translationResult.translatedThai,
          noteLanguage: translationResult.detectedLanguage,
          noteAllergenAlert: translationResult.allergenAlert || undefined,
        }
      : translationResult?.allergenAlert
      ? {
          noteLanguage: translationResult.detectedLanguage,
          noteAllergenAlert: translationResult.allergenAlert,
        }
      : undefined;

    onAddToCart(item, quantity, selectedOptions, notes, meta);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-opacity">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header / Banner */}
        <div className="relative h-48 sm:h-56 bg-slate-100 shrink-0">
          <img
            src={item.image}
            alt={translateData(item.name)}
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
          <button
            id="btn-close-customizer"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 bg-black/50 hover:bg-black/70 text-white rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-5 text-white">
            <span className="text-xs text-orange-400 font-bold uppercase tracking-wider">{translateData(item.stallName)}</span>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{translateData(item.name)}</h2>
            <p className="text-xs text-slate-200 line-clamp-1 mt-1">{translateData(item.description)}</p>
          </div>
        </div>

        {/* Modal Scrollable Options */}
        <div className="p-5 overflow-y-auto space-y-6 flex-1 text-slate-800">
          {item.customization?.map((cust) => (
            <div key={cust.title} className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                <h4 className="font-bold text-slate-800 text-sm sm:text-base flex items-center gap-1.5">
                  {translateData(cust.title)}
                  {cust.required && (
                    <span className="text-[10px] bg-red-100 text-red-600 px-1.5 py-0.5 rounded font-semibold uppercase">
                      {t('custom.required')}
                    </span>
                  )}
                </h4>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {cust.options.map((opt) => {
                  const selected = isOptionSelected(cust.title, opt.name);
                  return (
                    <button
                      key={opt.name}
                      id={`opt-${cust.title}-${opt.name}`}
                      type="button"
                      onClick={() => handleOptionChange(cust.title, cust.required, opt.name, opt.price)}
                      className={`flex items-center justify-between p-3.5 rounded-xl border text-left transition-all ${
                        selected
                          ? 'border-orange-500 bg-orange-50/50 text-orange-600 ring-2 ring-orange-500/10'
                          : 'border-slate-200 hover:border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                          selected ? 'border-orange-500 bg-orange-500' : 'border-slate-300 bg-white'
                        }`}>
                          {selected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                        <span className="text-xs sm:text-sm font-semibold">{translateData(opt.name)}</span>
                      </div>
                      {opt.price > 0 && (
                        <span className="text-xs font-bold text-orange-600 bg-orange-100/50 px-2 py-0.5 rounded-lg">
                          +{opt.price} ฿
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Notes for Chef + AI Cross-Language Translator */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="notes-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <span>{t('custom.special_instructions')}</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded-md normal-case">
                  <Languages className="w-3 h-3" />
                  {language === 'th' ? 'แปลภาษาด้วย AI เมื่อกดปุ่ม' : language === 'zh' ? '点击按钮由 AI 翻译给厨师' : 'Click to AI Translate'}
                </span>
              </label>

              {notes.trim() && (
                <button
                  type="button"
                  onClick={handleManualTranslate}
                  disabled={isTranslating}
                  className="text-[10px] font-bold text-orange-600 hover:text-orange-700 bg-orange-50 hover:bg-orange-100 px-2 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isTranslating ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>{language === 'th' ? 'แปลไทย (AI)' : language === 'zh' ? 'AI 翻译成泰语' : 'Translate to Thai'}</span>
                </button>
              )}
            </div>

            <input
              id="notes-input"
              type="text"
              placeholder={
                language === 'th'
                  ? 'เช่น ไม่ใส่ผักชี, No coriander, 不要香菜...'
                  : language === 'zh'
                  ? '例如：不要香菜、少油、花生过敏（AI将自动译成泰语）'
                  : 'e.g., No cilantro, less oil, peanut allergy (AI translates for chef)'
              }
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-all text-slate-800"
            />

            {/* Live AI Translation Feedback */}
            {isTranslating && (
              <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500 shrink-0" />
                <span>
                  {language === 'th'
                    ? 'กำลังแปลหมายเหตุเป็นภาษาไทยให้แม่ค้า...'
                    : language === 'zh'
                    ? '正在用 AI 翻译成泰语给档口厨师...'
                    : 'Translating note into Thai for the stall cook...'}
                </span>
              </div>
            )}

            {!isTranslating && translationError && (
              <div className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {translationError}
              </div>
            )}

            {!isTranslating && translationResult && (
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-1.5 animate-in fade-in duration-150">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold text-emerald-700 flex items-center gap-1">
                    <Languages className="w-3.5 h-3.5" />
                    {language === 'th'
                      ? 'ข้อความที่จะส่งถึงครัว (ไทย):'
                      : language === 'zh'
                      ? '将发送给厨师的泰语备注：'
                      : 'Thai kitchen note for chef:'}
                  </span>
                  <span className="text-[9px] font-bold bg-white text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded">
                    {translationResult.detectedLanguage} → ไทย
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-800">
                  “{translationResult.translatedThai}”
                </p>
                {translationResult.allergenAlert && (
                  <p className="text-[11px] font-extrabold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-600" />
                    <span>{translationResult.allergenAlert}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer / Summary & Actions */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-100 shrink-0 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">{t('cart.quantity')}</span>
            <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
              <button
                id="btn-qty-dec"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="p-2 hover:bg-slate-50 text-slate-600 rounded-lg transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 font-black text-slate-800 text-sm sm:text-base">{quantity}</span>
              <button
                id="btn-qty-inc"
                onClick={() => setQuantity((q) => q + 1)}
                className="p-2 hover:bg-slate-50 text-slate-600 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            id="btn-add-to-cart-confirm"
            onClick={handleConfirm}
            className="w-full py-3.5 bg-orange-500 hover:bg-orange-600 text-white rounded-2xl font-extrabold flex items-center justify-center gap-2 shadow-lg hover:shadow-orange-500/25 transition-all text-sm sm:text-base active:scale-98"
          >
            <ShoppingBag className="w-5 h-5 text-white" />
            <span>{t('custom.add_to_cart')} • ฿{totalPrice}</span>
          </button>
        </div>

      </div>
    </div>
  );
}
