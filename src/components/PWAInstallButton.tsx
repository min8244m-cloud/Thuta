import React, {useState} from 'react';
import {Download, RefreshCw, WifiOff, X} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {t} = useApp();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-emerald)] text-white font-medium transition-colors hover:bg-[var(--accent-emerald-hover)] whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[40px] px-3 py-2 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>{t.common.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 min-h-[40px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.common.installApp}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold">Install THUTA&apos;S LIBRARY</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t.common.close}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[var(--text-secondary)] list-decimal list-inside">
                <li>Tap the Share button in Safari&apos;s toolbar.</li>
                <li>Scroll down and tap &ldquo;Add to Home Screen&rdquo;.</li>
                <li>Launch THUTA&apos;S LIBRARY offline anytime.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[var(--accent-emerald)] text-white text-sm font-medium"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const {t} = useApp();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--accent-gold-soft)] px-4 py-2 text-xs font-medium text-[var(--text-primary)]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
      <span className="truncate">{t.common.offlineNotice}</span>
    </div>
  );
};

export const SwUpdateBanner: React.FC<{
  needRefresh: boolean;
  onUpdate: () => void;
  onDismiss: () => void;
}> = ({needRefresh, onUpdate, onDismiss}) => {
  const {t} = useApp();
  if (!needRefresh) return null;

  return (
    <div className="fixed top-4 right-4 z-50 flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 shadow-lg">
      <RefreshCw className="h-4 w-4 text-[var(--accent-emerald)]" aria-hidden="true" />
      <span className="text-xs font-medium">{t.common.updateReady}</span>
      <button
        type="button"
        onClick={onUpdate}
        className="rounded-lg bg-[var(--accent-emerald)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-emerald-hover)] whitespace-nowrap"
      >
        {t.common.reloadNow}
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t.common.close}
        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};
