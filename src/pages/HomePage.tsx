import React, {useMemo, useRef} from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Headphones,
  Plus,
  Sparkles,
} from 'lucide-react';
import {BookCover} from '../components/BookCover';
import {PWAInstallButton} from '../components/PWAInstallButton';
import {useApp} from '../context/AppContext';

export const HomePage: React.FC = () => {
  const {
    t,
    books,
    positions,
    sessions,
    streakDays,
    totalMinutesRead,
    totalLocationsRead,
    importEpubFiles,
    importStarterBook,
    openBookReader,
    setActiveTab,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const recentBooks = useMemo(() => {
    return [...books]
      .sort((a, b) => (b.lastOpenedAt ?? b.addedAt) - (a.lastOpenedAt ?? a.addedAt))
      .slice(0, 6);
  }, [books]);

  const activeBook = recentBooks[0] ?? null;
  const activePos = activeBook ? positions[activeBook.id] : undefined;
  const completedCount = useMemo(() => books.filter((b) => b.completed).length, [books]);

  // Last 7 days reading minutes bar chart
  const last7Days = useMemo(() => {
    const out: Array<{label: string; date: string; minutes: number}> = [];
    const map = new Map(sessions.map((s) => [s.date, s]));
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      const row = map.get(key);
      out.push({
        label: d.toLocaleDateString(undefined, {weekday: 'short'}),
        date: key,
        minutes: row ? Math.round(row.secondsRead / 60) : 0,
      });
    }
    return out;
  }, [sessions]);

  const maxDayMin = Math.max(15, ...last7Days.map((d) => d.minutes));

  return (
    <div className="space-y-8">
      <input
        ref={fileInputRef}
        type="file"
        accept=".epub,application/epub+zip"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void importEpubFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Hero / Continue Reading Anchor */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-8 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[var(--accent-emerald)]">{t.tagline}</p>
            <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight">
              {t.home.welcomeTitle}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[var(--text-secondary)]">
              {t.home.welcomeSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--accent-emerald-hover)] transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t.common.importBook}</span>
            </button>
          </div>
        </div>

        {/* Continue Reading Card */}
        <div className="mt-6 border-t border-[var(--border-subtle)] pt-6">
          <h2 className="text-xs font-semibold tracking-wide text-[var(--text-muted)]">
            {t.home.continueReading}
          </h2>

          {activeBook ? (
            <div className="mt-3 flex flex-col sm:flex-row items-start sm:items-center gap-5">
              <BookCover
                coverDataUrl={activeBook.coverDataUrl}
                title={activeBook.title}
                author={activeBook.author}
                className="w-24 h-36 sm:w-28 sm:h-40 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <h3 className="font-display text-xl font-semibold leading-snug">
                  {activeBook.title}
                </h3>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {activeBook.author} · {activeBook.category}
                </p>
                {activePos?.chapterTitle && (
                  <p className="mt-1 text-xs text-[var(--text-muted)] truncate">
                    {activePos.chapterTitle}
                  </p>
                )}

                <div className="mt-4 max-w-md">
                  <div className="flex items-center justify-between text-xs font-mono-num text-[var(--text-muted)] mb-1.5">
                    <span>{Math.round(activePos?.percentage ?? 0)}%</span>
                    <span>
                      {activeBook.spineCount} {t.common.chapters}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                    <div
                      className="h-full bg-[var(--accent-emerald)] transition-all"
                      style={{width: `${Math.round(activePos?.percentage ?? 0)}%`}}
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => openBookReader(activeBook.id)}
                    className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-emerald-hover)]"
                  >
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    <span>{t.common.openReader}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('audio')}
                    className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-surface-muted)]"
                  >
                    <Headphones className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                    <span>{t.common.listen}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-3 rounded-2xl bg-[var(--bg-surface-muted)] p-5 sm:p-6">
              <h3 className="font-display text-lg font-semibold">{t.home.noActiveBook}</h3>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-xl">
                {t.home.noActiveBookDesc}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void importStarterBook()}
                  className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-emerald-hover)]"
                >
                  <Sparkles className="h-4 w-4 text-[#D8B254]" aria-hidden="true" />
                  <span>{t.home.loadSampleBook}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-surface-muted)]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t.common.importBook}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Reading Tracker KPIs + 7-Day Activity */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{t.home.readingTracker}</h2>
          <span className="text-xs text-[var(--text-muted)] font-mono-num">
            {books.length} {books.length === 1 ? 'book' : 'books'}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>{t.home.dayStreak}</span>
              <Flame className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono-num text-2xl font-semibold">{streakDays}</p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>{t.home.totalMinutes}</span>
              <Clock className="h-4 w-4 text-[var(--accent-emerald)]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono-num text-2xl font-semibold">
              {totalMinutesRead} {t.common.minutesShort}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>{t.home.booksFinished}</span>
              <CheckCircle2 className="h-4 w-4 text-[var(--accent-emerald)]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono-num text-2xl font-semibold">{completedCount}</p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>{t.home.locationsRead}</span>
              <BookOpen className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono-num text-2xl font-semibold">{totalLocationsRead}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h3 className="text-sm font-semibold">{t.home.weeklyActivity}</h3>
          <div className="mt-4 grid grid-cols-7 gap-2 items-end h-28">
            {last7Days.map((day) => {
              const heightPct = Math.max(8, Math.round((day.minutes / maxDayMin) * 100));
              return (
                <div key={day.date} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                    {day.minutes > 0 ? `${day.minutes}m` : ''}
                  </span>
                  <div className="w-full max-w-[36px] flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-lg transition-all ${
                        day.minutes > 0
                          ? 'bg-[var(--accent-emerald)]'
                          : 'bg-[var(--bg-surface-muted)]'
                      }`}
                      style={{height: `${heightPct}%`}}
                    />
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Recently Opened Grid */}
      {recentBooks.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">{t.home.recentlyRead}</h2>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className="text-xs font-medium text-[var(--accent-emerald)] hover:underline min-h-[36px]"
            >
              {t.nav.library}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {recentBooks.map((book) => {
              const pct = Math.round(positions[book.id]?.percentage ?? 0);
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => openBookReader(book.id)}
                  className="group text-left flex flex-col"
                >
                  <BookCover
                    coverDataUrl={book.coverDataUrl}
                    title={book.title}
                    author={book.author}
                    className="w-full aspect-[2/3] group-hover:scale-[1.02] transition-transform"
                  />
                  <p className="mt-2 text-sm font-semibold leading-snug line-clamp-2">
                    {book.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)] truncate font-mono-num">
                    {book.author} · {pct}%
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
