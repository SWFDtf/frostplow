import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const label = isInstallable
    ? isAndroid
      ? 'Install Android App'
      : 'Install App'
    : isIOS
      ? 'Add to Home Screen'
      : 'Install on Android';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        data-testid="pwa-install-btn"
        className={`flex items-center justify-center gap-2 rounded-lg border border-[#74c6e8]/50 font-semibold text-[#dbeeff] bg-[#1b2b40] hover:bg-[#243954] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm'
        }`}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3v12" />
          <path d="m7 10 5 5 5-5" />
          <path d="M5 20h14" />
        </svg>
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-auto"
          style={{ backgroundColor: 'rgba(11, 18, 29, 0.78)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
        >
          <div
            className="w-full max-w-sm rounded-2xl p-6 border border-[#f5c258]/40 shadow-2xl"
            style={{ backgroundColor: 'rgba(20, 29, 43, 0.98)' }}
          >
            <h3
              id="install-guide-title"
              className="font-display text-xl font-bold text-[#fbf6ec]"
            >
              {isIOS ? 'Install on iPhone / iPad' : 'Install Frost & Plow on Android'}
            </h3>

            {isIOS ? (
              <ol className="mt-3 space-y-2 text-sm text-[#c5d4e4] list-decimal list-inside">
                <li>
                  Tap the <strong className="text-[#fbf6ec]">Share</strong> button in Safari.
                </li>
                <li>
                  Scroll down and tap{' '}
                  <strong className="text-[#fbf6ec]">Add to Home Screen</strong>.
                </li>
                <li>
                  Launch <strong className="text-[#f5c258]">Frost&amp;Plow</strong> full-screen anytime — even offline.
                </li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2 text-sm text-[#c5d4e4] list-decimal list-inside">
                <li>
                  Open this game in <strong className="text-[#fbf6ec]">Chrome for Android</strong>.
                </li>
                <li>
                  Tap the <strong className="text-[#fbf6ec]">Menu (⋮)</strong> icon in the top corner.
                </li>
                <li>
                  Tap <strong className="text-[#f5c258]">Install app</strong> or{' '}
                  <strong className="text-[#f5c258]">Add to Home screen</strong> for full-screen offline play &amp; haptics.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full py-2.5 px-4 rounded-lg font-semibold text-sm text-[#1a140a] bg-[#f5c258] hover:bg-[#fbd176] transition-colors cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 px-3 py-1 rounded-md border border-[#f5c258]/50 text-xs font-semibold text-[#fbf6ec] shadow-lg whitespace-nowrap pointer-events-none"
      style={{ backgroundColor: 'rgba(30, 42, 61, 0.95)' }}
    >
      Offline Play Active · Progress Saved Locally
    </div>
  );
}
