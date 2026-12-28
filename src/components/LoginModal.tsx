import React, { useState, useEffect } from 'react';
import { X, User as UserIcon, Shield, Coins, Sparkles, LogIn, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { User } from '../types';
import { useTranslation, Language } from '../utils/lang';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  onUpdateProfile: (updates: Partial<User>) => Promise<void> | void;
  language: Language;
}

export default function LoginModal({
  isOpen,
  onClose,
  currentUser,
  onUpdateProfile,
  language
}: LoginModalProps) {
  const { t } = useTranslation(language);

  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Profile fields (editable after Google sign-in)
  const [name, setName] = useState('');
  const [role, setRole] = useState<'student' | 'personnel' | 'guest'>('student');
  const [studentId, setStudentId] = useState('');
  const [topUpAmount, setTopUpAmount] = useState<number>(500);

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name || '');
      setRole(currentUser.role || 'student');
      setStudentId(currentUser.studentId || '');
      setTopUpAmount(currentUser.balance ?? 500);
    }
    setAuthError(null);
    setSaveSuccess(false);
  }, [currentUser, isOpen]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบด้วย Google ได้';
      setAuthError(
        msg.includes('popup-closed-by-user')
          ? (language === 'th' ? 'คุณปิดหน้าต่างเข้าสู่ระบบก่อนเสร็จสิ้น กรุณาลองใหม่อีกครั้ง' : 'Sign-in popup was closed. Please try again.')
          : msg
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !name.trim()) return;
    setIsSavingProfile(true);
    setAuthError(null);
    setSaveSuccess(false);
    try {
      await onUpdateProfile({
        name: name.trim(),
        role,
        studentId: studentId.trim() || undefined,
        balance: Math.max(0, Math.min(50000, Number(topUpAmount) || 0)),
      });
      setSaveSuccess(true);
      setTimeout(() => {
        setSaveSuccess(false);
        onClose();
      }, 900);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลโปรไฟล์ได้');
    } finally {
      setIsSavingProfile(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="absolute inset-0" onClick={onClose}></div>

      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-200">
        {/* Banner header with VU styling */}
        <div className="bg-orange-500 p-6 text-white relative">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl -mr-10 -mt-10"></div>

          <button
            id="btn-close-login"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 hover:bg-white/15 text-white/90 hover:text-white rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-orange-600 font-extrabold flex items-center justify-center shadow-md">
              <span className="text-lg">VU</span>
            </div>
            <div>
              <h3 className="text-lg font-bold tracking-tight">
                {currentUser
                  ? (language === 'th' ? 'โปรไฟล์ & กระเป๋าเงิน VU' : 'VU Profile & Wallet')
                  : t('login.title')}
              </h3>
              <p className="text-xs text-amber-100/90">KINRAI @ VU • Firebase Cloud Sync</p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {authError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-2 text-xs text-red-700 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {saveSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2 text-xs text-emerald-700 font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{language === 'th' ? 'บันทึกข้อมูลลงฐานข้อมูลกลางเรียบร้อย!' : 'Profile saved to Firestore!'}</span>
            </div>
          )}

          {!currentUser ? (
            <div className="space-y-5">
              <div className="bg-orange-50/70 border border-orange-100 rounded-2xl p-4 space-y-2 text-center">
                <div className="w-12 h-12 rounded-2xl bg-orange-500 text-white flex items-center justify-center mx-auto shadow-md">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-black text-slate-800">
                  {language === 'th'
                    ? 'เข้าสู่ระบบด้วยบัญชี Google เพื่อเชื่อมต่อฐานข้อมูลกลาง'
                    : language === 'zh'
                    ? '使用 Google 账号登录以同步云端食堂数据'
                    : 'Sign in with Google for Live Canteen Sync'}
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {language === 'th'
                    ? 'ระบบจะบันทึกประวัติออเดอร์ คะแนนสะสม คูปอง ผลโหวต และยอดสต็อกอาหารแบบเรียลไทม์ข้ามอุปกรณ์ผ่าน Firebase Firestore'
                    : 'Orders, VU Wallet balance, loyalty points, votes, and live stall stock sync across devices in real time.'}
                </p>
              </div>

              <button
                id="btn-google-signin"
                type="button"
                disabled={isSigningIn}
                onClick={() => void handleGoogleSignIn()}
                className="w-full py-3.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-2xl font-extrabold text-sm flex items-center justify-center gap-3 shadow-lg transition-all cursor-pointer active:scale-98"
              >
                {isSigningIn ? (
                  <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
                ) : (
                  <LogIn className="w-5 h-5 text-amber-400" />
                )}
                <span>
                  {isSigningIn
                    ? (language === 'th' ? 'กำลังเข้าสู่ระบบ Google...' : 'Signing in with Google...')
                    : (language === 'th' ? 'เข้าสู่ระบบด้วย Google (@vu.ac.th / Gmail)' : 'Continue with Google')}
                </span>
              </button>

              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                {language === 'th'
                  ? 'บัญชีใหม่จะได้รับกระเป๋าเงินจำลองเริ่มต้น ฿500 และ +100 แต้มสะสมอัตโนมัติ'
                  : 'New accounts automatically start with ฿500 virtual VU Wallet credit and 100 points.'}
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-11 h-11 rounded-full object-cover border-2 border-white shadow-sm shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-800 truncate">{currentUser.email}</p>
                  <p className="text-[10px] text-emerald-600 font-bold">
                    ✓ {language === 'th' ? 'เชื่อมต่อ Firebase Auth แล้ว' : 'Authenticated via Firebase'}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase block">
                  {t('login.name')}
                </label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    id="input-login-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase block">
                    {t('login.role')}
                  </label>
                  <select
                    id="select-login-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'student' | 'personnel' | 'guest')}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-orange-500 text-xs sm:text-sm"
                  >
                    <option value="student">{t('view.student_short')}</option>
                    <option value="personnel">{language === 'th' ? 'บุคลากร (Staff)' : 'Staff'}</option>
                    <option value="guest">{language === 'th' ? 'บุคคลทั่วไป (Guest)' : 'Guest'}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase block">
                    {t('login.student_id')}
                  </label>
                  <div className="relative">
                    <Shield className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                    <input
                      id="input-login-sid"
                      type="text"
                      placeholder="e.g. 66010928"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-orange-500 text-xs sm:text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase flex items-center justify-between">
                  <span>{t('login.balance_init')}</span>
                  <span className="text-orange-600 font-bold bg-orange-50 px-2 py-0.5 rounded-full text-[10px]">
                    ฿{topUpAmount} THB
                  </span>
                </label>
                <div className="relative">
                  <Coins className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    id="input-login-balance"
                    type="number"
                    min="0"
                    max="5000"
                    value={topUpAmount}
                    onChange={(e) => setTopUpAmount(Math.max(0, Math.min(5000, parseInt(e.target.value, 10) || 0)))}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-orange-500 text-sm"
                  />
                </div>
              </div>

              <button
                id="btn-login-submit"
                type="submit"
                disabled={isSavingProfile}
                className="w-full py-3 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white rounded-2xl font-extrabold flex items-center justify-center gap-2 shadow-lg transition-all text-sm cursor-pointer"
              >
                {isSavingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{language === 'th' ? 'บันทึกโปรไฟล์ลงฐานข้อมูล' : 'Save Profile'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
