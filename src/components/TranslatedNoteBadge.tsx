import React, { useEffect, useRef, useState } from 'react';
import { Languages, Loader2, AlertTriangle, Sparkles } from 'lucide-react';
import { CartItem } from '../types';
import { Language } from '../utils/lang';
import { translateOrderNote } from '../utils/translator';
import { formatAiRecoveryErrorMessage } from '../utils/aiRequestHelper';

interface TranslatedNoteBadgeProps {
  orderId: string;
  item: CartItem;
  language: Language;
  onSaveTranslation?: (
    orderId: string,
    cartItemId: string,
    translatedNote: string,
    noteLanguage: string,
    noteAllergenAlert: string
  ) => void;
}

export default function TranslatedNoteBadge({
  orderId,
  item,
  language,
  onSaveTranslation,
}: TranslatedNoteBadgeProps) {
  const [localTranslated, setLocalTranslated] = useState<string | undefined>(item.translatedNote);
  const [localLang, setLocalLang] = useState<string | undefined>(item.noteLanguage);
  const [localAlert, setLocalAlert] = useState<string | undefined>(item.noteAllergenAlert);
  const [isTranslating, setIsTranslating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const translateSeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      translateSeqRef.current += 1;
    };
  }, []);

  useEffect(() => {
    translateSeqRef.current += 1;
    setIsTranslating(false);
    setErrorMsg(null);
    setLocalTranslated(item.translatedNote);
    setLocalLang(item.noteLanguage);
    setLocalAlert(item.noteAllergenAlert);
  }, [item.translatedNote, item.noteLanguage, item.noteAllergenAlert, item.notes]);

  const runTranslation = async () => {
    const trimmed = item.notes.trim();
    if (!trimmed) return;
    const reqSeq = ++translateSeqRef.current;
    setIsTranslating(true);
    setErrorMsg(null);
    try {
      const res = await translateOrderNote(trimmed, item.menuItem.name);
      if (!mountedRef.current || reqSeq !== translateSeqRef.current) return;
      setLocalTranslated(res.translatedThai);
      setLocalLang(res.detectedLanguage);
      setLocalAlert(res.allergenAlert || undefined);
      onSaveTranslation?.(
        orderId,
        item.id,
        res.translatedThai,
        res.detectedLanguage,
        res.allergenAlert || ''
      );
    } catch (err) {
      if (!mountedRef.current || reqSeq !== translateSeqRef.current) return;
      setErrorMsg(formatAiRecoveryErrorMessage(err, 'แปลภาษาไม่สำเร็จ'));
    } finally {
      if (mountedRef.current && reqSeq === translateSeqRef.current) {
        setIsTranslating(false);
      }
    }
  };

  if (!item.notes) return null;

  const isSameAsOriginal =
    localTranslated && localTranslated.trim() === item.notes.trim() && localLang === 'Thai';

  return (
    <div className="space-y-1.5 mt-1">
      {/* Original Customer Note */}
      <div className="flex items-start justify-between gap-2 bg-amber-50 border border-amber-200/70 rounded-lg px-2.5 py-1.5">
        <p className="text-[11px] text-amber-800 italic leading-snug">
          💡 {item.notes}
        </p>

        {!localTranslated && !isTranslating && (
          <button
            type="button"
            onClick={runTranslation}
            className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold text-orange-600 hover:text-orange-700 bg-white border border-orange-200 px-1.5 py-0.5 rounded-md cursor-pointer transition-colors"
            title="แปลหมายเหตุเป็นภาษาไทยด้วย AI"
          >
            <Sparkles className="w-3 h-3" />
            <span>{language === 'th' ? 'แปลไทย' : 'AI → TH'}</span>
          </button>
        )}
      </div>

      {/* Loading Indicator */}
      {isTranslating && (
        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
          <Loader2 className="w-3 h-3 animate-spin text-orange-500 shrink-0" />
          <span>กำลังแปลหมายเหตุเป็นภาษาไทยให้แม่ค้า (AI)...</span>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && !isTranslating && (
        <div className="flex items-center justify-between gap-2 text-[10px] text-red-600 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
          <span className="truncate">{errorMsg}</span>
          <button
            type="button"
            onClick={runTranslation}
            className="font-bold underline shrink-0 cursor-pointer"
          >
            ลองใหม่
          </button>
        </div>
      )}

      {/* Translated Thai Kitchen Note */}
      {localTranslated && !isSameAsOriginal && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold text-emerald-700 flex items-center gap-1">
              <Languages className="w-3.5 h-3.5 shrink-0" />
              <span>ถึงครัว (แปลโดย AI):</span>
            </span>
            {localLang && (
              <span className="text-[9px] font-bold bg-white text-emerald-700 border border-emerald-200 px-1.5 py-0.2 rounded">
                {localLang} → ไทย
              </span>
            )}
          </div>
          <p className="text-xs font-extrabold text-slate-900 leading-snug">
            🇹🇭 {localTranslated}
          </p>
        </div>
      )}

      {/* Allergen / Dietary Alert */}
      {localAlert && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] font-extrabold text-red-700">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-600" />
          <span>{localAlert}</span>
        </div>
      )}
    </div>
  );
}
