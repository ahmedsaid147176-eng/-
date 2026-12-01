import React, { useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<'android' | 'ios'>(isIOS ? 'ios' : 'android');

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setActiveTab(isIOS ? 'ios' : 'android');
        setShowGuide(true);
      }
      return;
    }
    setActiveTab(isIOS ? 'ios' : isAndroid ? 'android' : 'android');
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 text-white font-medium hover:bg-emerald-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 min-h-[42px] ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2 text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isInstallable ? 'تثبيت التطبيق' : 'نزّل التطبيق'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">تثبيت «العب مع عيلتك» كتطبيق</h3>
                  <p className="text-xs text-slate-500">يعمل بدون إنترنت وبملء الشاشة على موبايلك</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="إغلاق"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('android')}
                className={`py-2 px-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'android'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                أندرويد (Android)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ios')}
                className={`py-2 px-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'ios'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                آيفون وآيباد (iOS)
              </button>
            </div>

            {activeTab === 'android' ? (
              <div className="mt-5 space-y-3 text-sm text-slate-700 leading-relaxed">
                {isInstallable ? (
                  <button
                    type="button"
                    onClick={install}
                    className="w-full min-h-[48px] rounded-xl bg-emerald-700 text-white font-semibold hover:bg-emerald-800 flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>اضغط هنا للتثبيت المباشر الآن</span>
                  </button>
                ) : (
                  <ol className="space-y-3">
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        1
                      </span>
                      <span>افتح الموقع من متصفح <strong>Google Chrome</strong> على هاتفك الأندرويد.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        2
                      </span>
                      <span>اضغط على أيقونة القائمة <strong>(⋮)</strong> في أعلى زاوية المتصفح.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        3
                      </span>
                      <span>اختر <strong>«تثبيت التطبيق»</strong> أو <strong>«إضافة إلى الشاشة الرئيسية»</strong> وسيظهر كأيقونة تطبيق أصلية.</span>
                    </li>
                  </ol>
                )}
              </div>
            ) : (
              <ol className="mt-5 space-y-3 text-sm text-slate-700 leading-relaxed">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    1
                  </span>
                  <span>افتح الموقع باستخدام متصفح <strong>Safari</strong> على الآيفون أو الآيباد.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    2
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    اضغط على زر المشاركة <Share className="w-4 h-4 text-emerald-700 inline" /> في أسفل الشاشة.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    3
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    انزل للأسفل واختر <PlusSquare className="w-4 h-4 text-emerald-700 inline" /> <strong>«إضافة إلى الصفحة الرئيسية»</strong> (Add to Home Screen).
                  </span>
                </li>
              </ol>
            )}

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                <CheckCircle2 className="w-4 h-4" />
                <span>بدون تحميل من المتجر وبحجم خفيف</span>
              </span>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold hover:bg-slate-200 transition-colors"
              >
                فهمت
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
