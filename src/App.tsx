import {App as CapApp} from '@capacitor/app';
import {Capacitor} from '@capacitor/core';
import React, {useEffect} from 'react';
import {
  Bookmark,
  BookOpen,
  Headphones,
  Home,
  Library,
  Map as MapIcon,
  Moon,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import {EpubReaderView} from './components/EpubReaderView';
import {PersistentPlayer} from './components/PersistentPlayer';
import {
  OfflineIndicator,
  PWAInstallButton,
  SwUpdateBanner,
} from './components/PWAInstallButton';
import {AppProvider, useApp} from './context/AppContext';
import {AudioProvider, useAudio} from './context/AudioContext';
import {AudioPage} from './pages/AudioPage';
import {BookmarksPage} from './pages/BookmarksPage';
import {HomePage} from './pages/HomePage';
import {LibraryPage} from './pages/LibraryPage';
import {RoadmapPage} from './pages/RoadmapPage';
import {SettingsPage} from './pages/SettingsPage';
import type {NavTab} from './types/library';

const MainShell: React.FC<{
  swNeedRefresh: boolean;
  onSwUpdate: () => void;
  onSwDismiss: () => void;
}> = ({swNeedRefresh, onSwUpdate, onSwDismiss}) => {
  const {
    ready,
    activeTab,
    setActiveTab,
    activeReaderBookId,
    closeBookReader,
    settings,
    setTheme,
    setLanguage,
    t,
    toasts,
    dismissToast,
  } = useApp();

  const {track, playerExpanded, setPlayerExpanded} = useAudio();

  // Android Hardware Back Navigation
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = CapApp.addListener('backButton', () => {
      if (playerExpanded) {
        setPlayerExpanded(false);
        return;
      }
      if (activeReaderBookId) {
        closeBookReader();
        return;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return;
      }
      void CapApp.exitApp();
    });
    return () => {
      listener.then((h) => h.remove()).catch(() => {});
    };
  }, [
    activeReaderBookId,
    activeTab,
    closeBookReader,
    playerExpanded,
    setActiveTab,
    setPlayerExpanded,
  ]);

  const navItems: Array<{id: NavTab; label: string; Icon: typeof Home}> = [
    {id: 'home', label: t.nav.home, Icon: Home},
    {id: 'library', label: t.nav.library, Icon: Library},
    {id: 'roadmap', label: t.nav.roadmap, Icon: MapIcon},
    {id: 'audio', label: t.nav.audio, Icon: Headphones},
    {id: 'bookmarks', label: t.nav.bookmarks, Icon: Bookmark},
    {id: 'settings', label: t.nav.settings, Icon: Settings},
  ];

  const cycleTheme = () => {
    const next =
      settings.theme === 'light' ? 'dark' : settings.theme === 'dark' ? 'amoled' : 'light';
    void setTheme(next);
  };

  if (!ready) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <div className="text-center space-y-3">
          <BookOpen className="mx-auto h-9 w-9 text-[var(--accent-emerald)]" aria-hidden="true" />
          <p className="font-display text-xl font-semibold">THUTA&apos;S LIBRARY</p>
          <p className="text-xs text-[var(--text-muted)]">{t.common.loading}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="p-5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B533C] text-[#D8B254]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="font-display text-base font-bold tracking-tight whitespace-nowrap">
              {t.appName}
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Primary navigation">
          {navItems.map(({id, label, Icon}) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full min-h-[46px] flex items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--border-subtle)] space-y-3">
          <PWAInstallButton compact />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cycleTheme}
              aria-label="Switch theme"
              className="flex-1 min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] text-xs font-medium hover:bg-[var(--bg-surface-muted)]"
            >
              {settings.theme === 'light' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
              <span className="capitalize">{settings.theme}</span>
            </button>
            <button
              type="button"
              onClick={() => void setLanguage(settings.language === 'en' ? 'my' : 'en')}
              className="flex-1 min-h-[40px] rounded-xl border border-[var(--border-subtle)] text-xs font-medium hover:bg-[var(--bg-surface-muted)]"
            >
              {settings.language === 'en' ? 'မြန်မာ' : 'EN'}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Mobile Top Header */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-4 min-h-14 py-1.5 pt-safe">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B533C] text-[#D8B254] shrink-0">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display text-sm font-bold tracking-tight truncate">
              {t.appName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={cycleTheme}
              aria-label="Switch theme"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)]"
            >
              {settings.theme === 'light' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void setLanguage(settings.language === 'en' ? 'my' : 'en')}
              className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] px-2.5 text-xs font-medium"
            >
              {settings.language === 'en' ? 'MY' : 'EN'}
            </button>
          </div>
        </header>

        <OfflineIndicator />

        <main
          className={`flex-1 mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8 ${
            track ? 'pb-48 lg:pb-24' : 'pb-28 lg:pb-10'
          }`}
        >
          {activeTab === 'home' && <HomePage />}
          {activeTab === 'library' && <LibraryPage />}
          {activeTab === 'roadmap' && <RoadmapPage />}
          {activeTab === 'audio' && <AudioPage />}
          {activeTab === 'bookmarks' && <BookmarksPage />}
          {activeTab === 'settings' && <SettingsPage />}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-6 h-16 items-center">
          {navItems.map(({id, label, Icon}) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  active ? 'text-[var(--accent-emerald)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[10px] font-medium truncate max-w-full">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Persistent Audio Player (when not inside reader) */}
      {!activeReaderBookId && <PersistentPlayer />}

      {/* EPUB Reader Overlay */}
      {activeReaderBookId && <EpubReaderView />}

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed top-16 lg:top-4 right-4 z-50 space-y-2 max-w-sm w-[calc(100vw-2rem)]">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role="status"
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg bg-[var(--bg-surface)] ${
                toast.type === 'error'
                  ? 'border-red-500/40 text-red-500'
                  : toast.type === 'success'
                    ? 'border-[var(--accent-emerald)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-primary)]'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label={t.common.close}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <SwUpdateBanner
        needRefresh={swNeedRefresh}
        onUpdate={onSwUpdate}
        onDismiss={onSwDismiss}
      />
    </div>
  );
};

export default function App({
  swNeedRefresh = false,
  onSwUpdate = () => {},
  onSwDismiss = () => {},
}: {
  swNeedRefresh?: boolean;
  onSwUpdate?: () => void;
  onSwDismiss?: () => void;
}) {
  return (
    <AppProvider>
      <AudioProvider>
        <MainShell
          swNeedRefresh={swNeedRefresh}
          onSwUpdate={onSwUpdate}
          onSwDismiss={onSwDismiss}
        />
      </AudioProvider>
    </AppProvider>
  );
}
