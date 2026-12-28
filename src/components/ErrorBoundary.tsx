import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare props: { children: React.ReactNode };
  state: ErrorBoundaryState;

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = 'ระบบเกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล กรุณาลองรีเฟรชหน้าเว็บหรือเข้าสู่ระบบใหม่อีกครั้ง';
      if (this.state.errorMessage.includes('PERMISSION_DENIED') || this.state.errorMessage.includes('Missing or insufficient permissions')) {
        friendlyMsg = 'ไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้ในฐานข้อมูล (PERMISSION_DENIED) กรุณาตรวจสอบบัญชีผู้ใช้งานหรือสิทธิ์เข้าถึง';
      }

      return (
        <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-black text-slate-900">KINRAI @ VU - พบข้อผิดพลาด</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{friendlyMsg}</p>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>โหลดหน้าใหม่</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
