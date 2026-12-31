import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'title' | 'sheet';
}

export function PWAInstallButton({ variant = 'sheet' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'title'
      ? 'min-h-[52px] px-5 rounded-2xl bg-white/92 text-slate-900 font-display text-base font-bold tracking-tight shadow-[0_8px_20px_rgba(15,23,42,0.22)] border border-white/80 hover:bg-white active:scale-95 transition-transform flex items-center justify-center gap-2 whitespace-nowrap'
      : 'w-full min-h-[48px] px-4 rounded-2xl bg-sky-600 text-white text-sm font-semibold shadow-sm hover:bg-sky-700 active:scale-95 transition-transform flex items-center justify-center gap-2 whitespace-nowrap';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <Download className="w-4 h-4 shrink-0" />
        <span>{isInstallable ? 'Install App' : 'Get Android App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-5"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install Pixel Sandbox"
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white text-slate-900 shadow-2xl border border-slate-200 p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Pixel Sandbox icon"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-2xl shadow-sm border border-slate-200 shrink-0"
                />
                <div>
                  <h3 className="font-display text-lg font-bold leading-tight">Install Pixel Sandbox</h3>
                  <p className="text-xs text-slate-500">Fullscreen & works offline</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-slate-700 space-y-2 list-decimal list-inside leading-relaxed">
                <li>Tap the <strong>Share</strong> button in Safari.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch fullscreen like an app.</li>
              </ol>
            ) : (
              <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
                <div>
                  <div className="font-semibold text-slate-900 mb-1">Build your standalone .apk file</div>
                  <ol className="space-y-1 list-decimal list-inside text-slate-600 text-xs leading-relaxed">
                    <li>Click <strong>GitHub</strong> in AI Studio to push this project.</li>
                    <li>Open the <strong>Actions</strong> tab on GitHub.</li>
                    <li>Open <strong>Build Android APK</strong> and download <strong>PixelSandbox-APK</strong>.</li>
                    <li>Extract and tap <strong>PixelSandbox.apk</strong> on Android to install.</li>
                  </ol>
                </div>
                <div className="pt-2.5 border-t border-slate-200/80">
                  <div className="font-semibold text-slate-900 mb-1">Or install right now (no APK wait)</div>
                  <p className="text-slate-600 text-xs leading-relaxed">
                    In Chrome on Android, tap <strong>⋮ Menu → Install app</strong> for the exact same fullscreen game with this icon and offline play.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:scale-95 transition-transform"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
