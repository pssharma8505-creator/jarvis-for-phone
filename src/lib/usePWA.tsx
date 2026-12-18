import React, { useEffect, useState } from 'react';
import { blendHex, withAlpha, type Palette } from './theme';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export const PWAInstallButton: React.FC<{
  pal: Palette;
  compact?: boolean;
}> = ({ pal, compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const canDirectInstall = isInstallable;
  const label = compact ? 'INSTALL' : 'INSTALL MOBILE APP';

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (canDirectInstall) {
            void install();
          } else {
            setShowGuide(true);
          }
        }}
        title="Install J.A.R.V.I.S as a standalone mobile or desktop app"
        className={
          compact
            ? 'min-h-[36px] px-2.5 py-1 text-[9.5px] font-bold tracking-[0.14em] cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5'
            : 'w-full min-h-[44px] px-3 py-2 text-[10.5px] font-bold tracking-[0.14em] cursor-pointer flex items-center justify-between gap-2'
        }
        style={{
          color: pal.PRI,
          backgroundColor: blendHex(pal.PRI, 0.12, pal.BG),
          border: `1px solid ${withAlpha(pal.PRI, 0.55)}`,
        }}
      >
        <span>{label}</span>
        {!compact && (
          <span
            className="text-[9px] font-hud-mono"
            style={{ color: canDirectInstall ? pal.GREEN : pal.TEXT_MED }}
          >
            {canDirectInstall ? 'READY' : isIOS ? 'IOS GUIDE' : 'PWA'}
          </span>
        )}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0, 4, 8, 0.78)' }}
          onClick={() => setShowGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] p-5 flex flex-col gap-3"
            style={{
              backgroundColor: pal.PANEL,
              border: `1px solid ${pal.PRI}`,
              boxShadow: `0 0 32px ${withAlpha(pal.PRI, 0.2)}`,
            }}
          >
            <div className="text-[12px] font-bold tracking-[0.18em]" style={{ color: pal.WHITE }}>
              INSTALL MOBILE APP
            </div>
            <div className="text-[12.5px] leading-relaxed" style={{ color: pal.TEXT }}>
              {isIOS
                ? 'On iPhone or iPad Safari: tap the Share button in the browser bar, then select "Add to Home Screen".'
                : 'Open your browser menu (three dots) and choose "Install app" or "Add to Home screen" to launch J.A.R.V.I.S full-screen.'}
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="min-h-[44px] w-full text-[10.5px] font-bold tracking-[0.16em] cursor-pointer"
              style={{
                backgroundColor: pal.PRI_GHO,
                color: pal.PRI,
                border: `1px solid ${pal.PRI}`,
              }}
            >
              CLOSE
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{ pal: Palette }> = ({ pal }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="fixed top-[56px] left-1/2 -translate-x-1/2 z-50 px-3 py-1 text-[10px] font-semibold tracking-[0.14em] whitespace-nowrap"
      style={{
        backgroundColor: blendHex(pal.AMB, 0.18, pal.BG),
        color: pal.AMB,
        border: `1px solid ${withAlpha(pal.AMB, 0.65)}`,
      }}
    >
      OFFLINE MODE · CACHED INTERFACE ACTIVE
    </div>
  );
};
